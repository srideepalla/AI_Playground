package com.localai.mnn

import android.content.Intent
import android.util.Log
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.localai.api.openai.service.OpenAIService
import com.localai.asr.AsrService
import com.localai.audio.AudioChunksPlayer
import com.localai.llm.AudioDataListener
import com.localai.benchmark.BenchmarkCallback
import com.localai.benchmark.BenchmarkProgress
import com.localai.benchmark.BenchmarkResult
import com.localai.benchmark.BenchmarkService
import com.localai.benchmark.RuntimeParameters
import com.localai.benchmark.TestParameters
import com.localai.llm.ChatService
import com.localai.llm.DiffusionSession
import com.localai.llm.GenerateProgressListener
import com.localai.llm.LlmSession
import com.localai.model.ModelTypeUtils
import com.localai.modelsettings.ModelConfig
import com.localai.qnn.QnnModule
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import com.alibaba.mls.api.download.DownloadInfo
import com.alibaba.mls.api.download.DownloadListener
import com.alibaba.mls.api.download.ModelDownloadManager
import kotlinx.coroutines.*
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * React Native Native Module that bridges JavaScript to the MNN LLM inference backend.
 *
 * Architecture:
 *   RN JS  →  NativeModules.MnnLlm.*  →  this module  →  ChatService/LlmSession  →  JNI  →  libmnnllmapp.so
 *
 * Token streaming is done via DeviceEventManagerModule events (onToken).
 * For higher-throughput use cases, start the OpenAI API server and communicate via localhost:8080.
 */
class MnnLlmModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName() = "MnnLlm"

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    // Active LLM sessions keyed by sessionId
    private val sessions = ConcurrentHashMap<String, LlmSession>()

    // Active diffusion sessions keyed by sessionId
    private val diffusionSessions = ConcurrentHashMap<String, DiffusionSession>()

    // Per-session cancellation flags
    private val cancelFlags = ConcurrentHashMap<String, Boolean>()

    // ASR service (one at a time)
    private var asrService: AsrService? = null

    // Audio output player for omni/TTS models
    private var audioPlayer: AudioChunksPlayer? = null

    // Model download manager (singleton from framework)
    private val downloadManager: ModelDownloadManager by lazy {
        ModelDownloadManager.getInstance(reactApplicationContext).also { mgr ->
            mgr.addListener(object : DownloadListener {
                override fun onDownloadStart(modelId: String) {
                    Log.d("MnnLlmModule", "onDownloadStart modelId=$modelId")
                    sendEvent("onModelDownloadStart", Arguments.createMap().apply {
                        putString("modelId", modelId)
                    })
                }
                override fun onDownloadProgress(modelId: String, info: DownloadInfo) {
                    val pct = (info.progress * 100).toInt().coerceIn(0, 100)
                    sendEvent("onModelDownloadProgress", Arguments.createMap().apply {
                        putString("modelId", modelId)
                        putInt("progress", pct)
                        putString("speedInfo", info.speedInfo)
                        putDouble("savedBytes", info.savedSize.toDouble())
                        putDouble("totalBytes", info.totalSize.toDouble())
                        putString("stage", info.progressStage)
                        putString("currentFile", info.currentFile ?: "")
                    })
                }
                override fun onDownloadFinished(modelId: String, path: String) {
                    Log.d("MnnLlmModule", "onDownloadFinished modelId=$modelId path=$path")
                    sendEvent("onModelDownloadFinished", Arguments.createMap().apply {
                        putString("modelId", modelId)
                        putString("localPath", path)
                    })
                }
                override fun onDownloadFailed(modelId: String, e: Exception) {
                    Log.e("MnnLlmModule", "onDownloadFailed modelId=$modelId", e)
                    sendEvent("onModelDownloadFailed", Arguments.createMap().apply {
                        putString("modelId", modelId)
                        putString("error", e.message ?: "Unknown error")
                    })
                }
                override fun onDownloadPaused(modelId: String) {
                    Log.d("MnnLlmModule", "onDownloadPaused modelId=$modelId")
                    sendEvent("onModelDownloadPaused", Arguments.createMap().apply {
                        putString("modelId", modelId)
                    })
                }
                override fun onDownloadFileRemoved(modelId: String) {
                    sendEvent("onModelDownloadRemoved", Arguments.createMap().apply {
                        putString("modelId", modelId)
                    })
                }
            })
        }
    }

    // ─── MODEL LIFECYCLE ──────────────────────────────────────────────────────

    @ReactMethod
    fun loadModel(modelPath: String, configJson: String, promise: Promise) {
        scope.launch {
            try {
                // modelPath is the full path to config.json
                // e.g. /data/user/0/com.localai/files/.mnnmodels/Qwen3.5-0.8B-MNN/config.json
                val configFile = java.io.File(modelPath)
                val (modelId, configFilePath) = if (configFile.isFile) {
                    // Path already points to config.json — use parent dir name as ID
                    Pair(configFile.parentFile?.name ?: configFile.nameWithoutExtension, modelPath)
                } else {
                    // Path points to a directory — append config.json
                    Pair(configFile.name, "$modelPath/config.json")
                }

                Log.d("MnnLlmModule", "loadModel modelId=$modelId configFilePath=$configFilePath")

                // Parse user-supplied config overrides (backend_type, temperature, etc.)
                val configOverrides: Map<String, Any> = try {
                    val type = object : TypeToken<Map<String, Any>>() {}.type
                    Gson().fromJson(configJson, type) ?: emptyMap()
                } catch (ignored: Exception) { emptyMap() }

                val backendType = (configOverrides["backend_type"] as? String)
                    ?.takeIf { it.isNotBlank() }

                // ── QNN detection — BEFORE writing custom_config ─────────────
                //
                // A QNN AOT-compiled model is identified by its llm_model path starting
                // with "qnn/" (e.g. "qnn/llm.mnn") OR by a "qnn/" subdirectory in the
                // model folder. This is the format produced by generate_llm_qnn.py.
                //
                // NOTE: "backend_type" in the QNN config is "cpu" — that is CORRECT and
                // intentional. MNN_FORWARD_CPU = 0; the integer 14 is MNN_MEMORY_AHARDWAREBUFFER
                // (a memory type, not a backend). Never put 14 in backend_type — it causes
                // MNN to use a memory mode flag as a backend selector, silently running CPU.
                // The QNN execution path is triggered by the model binary format (qnn/llm.mnn),
                // not by a backend_type integer.
                val modelDir = java.io.File(configFilePath).parent ?: ""
                val qnnDirExists  = java.io.File(modelDir, "qnn").exists()
                val configRaw     = try { java.io.File(configFilePath).readText() } catch (_: Exception) { "" }
                val llmModelIsQnn = configRaw.contains("\"llm_model\"") &&
                    (configRaw.contains("\"qnn/") || configRaw.contains("qnn/llm.mnn"))
                val nameHint      = modelId.lowercase().contains("qnn")
                val needsQnn      = qnnDirExists || llmModelIsQnn || nameHint

                // ── Write custom_config.json ───────────────────────────────────
                val customConfigPath = ModelConfig.getExtraConfigFile(modelId)
                try {
                    val overrideMap = configOverrides.toMutableMap()
                    overrideMap.remove("system_prompt")
                    if (needsQnn) {
                        // QNN models must use thread_num=1 (NPU doesn't use CPU threads).
                        // Do NOT touch backend_type — the model's own config_qnn.json sets
                        // it to "cpu" which is the correct value for MNN's QNN AOT path.
                        overrideMap["thread_num"] = 1
                        Log.i("MnnLlmModule", "loadModel QNN model — forcing thread_num=1, preserving backend_type")
                    } else {
                        val btVal = overrideMap["backend_type"] as? String
                        if (btVal.isNullOrBlank()) overrideMap.remove("backend_type")
                    }
                    val customFile = java.io.File(customConfigPath)
                    customFile.parentFile?.mkdirs()
                    customFile.writeText(Gson().toJson(overrideMap))
                    Log.d("MnnLlmModule", "loadModel wrote custom_config=$customConfigPath keys=${overrideMap.keys}")
                } catch (e: Exception) {
                    Log.w("MnnLlmModule", "loadModel: failed to write custom_config", e)
                }

                // ── Diffusion model path ──────────────────────────────────────
                if (ModelTypeUtils.isDiffusionModel(modelId)) {
                    Log.d("MnnLlmModule", "loadModel detected DIFFUSION model: $modelId configFilePath=$configFilePath")
                    val sessionId = UUID.randomUUID().toString()
                    val diffConfigFile = java.io.File(configFilePath)
                    val diffusionDir = if (diffConfigFile.isFile) diffConfigFile.parent ?: configFilePath else configFilePath
                    val requiredFiles = listOf("text_encoder.mnn", "unet.mnn", "vae_decoder.mnn")
                    val missing = requiredFiles.filter { !java.io.File(diffusionDir, it).exists() }
                    if (missing.isNotEmpty()) {
                        promise.reject("LOAD_ERROR",
                            "Diffusion model incomplete — missing files: ${missing.joinToString()}.\n" +
                            "Please delete and re-download the model.")
                        return@launch
                    }
                    val diffSession = DiffusionSession(modelId = modelId, sessionId = sessionId, configPath = diffusionDir)
                    diffSession.load()
                    diffusionSessions[sessionId] = diffSession
                    promise.resolve(Arguments.createMap().apply {
                        putString("sessionId", sessionId)
                        putString("actualBackend", "0")
                    })
                    return@launch
                }

                // ── QNN / NPU init (must happen before createLlmSession) ──────
                if (needsQnn) {
                    Log.i("MnnLlmModule", "loadModel QNN required — qnnDir=$qnnDirExists llmModelIsQnn=$llmModelIsQnn nameHint=$nameHint userOverride=$backendType")
                    if (!QnnModule.deviceSupported()) {
                        val soc = android.os.Build.SOC_MODEL ?: "unknown"
                        promise.reject("QNN_NOT_SUPPORTED",
                            "This model requires Snapdragon 8 Elite or newer. SOC: $soc")
                        return@launch
                    }
                    val qnnReady = QnnModule.loadQnnLibs(reactApplicationContext)
                    if (!qnnReady) {
                        promise.reject("QNN_INIT_FAILED",
                            "QNN libs failed: ${QnnModule.lastInitError}\n" +
                            "See Logcat tag 'QnnModule' for details.")
                        return@launch
                    }
                    Log.i("MnnLlmModule", "loadModel QNN libs ready ✓")
                }

                // sessionBackendType: what to pass to createLlmSession.
                // For QNN models, pass null — the model's own config_qnn.json has
                // "backend_type": "cpu" which is correct (QNN path is format-driven,
                // not backend_type integer). Never pass "14" — that's MNN_MEMORY_AHARDWAREBUFFER.
                // For non-QNN, pass the user setting (or null for auto).
                val sessionBackendType = if (needsQnn) null else backendType

                // reportedBackend: sent back to JS for the debug overlay.
                // "qnn" = NPU via QNN AOT binary, otherwise pass user setting (may be empty).
                val reportedBackend = if (needsQnn) "qnn" else (backendType ?: "")

                // ── LLM model path ────────────────────────────────────────────
                val session = ChatService.provide().createLlmSession(
                    modelId = modelId,
                    modelDir = configFilePath,
                    sessionIdParam = UUID.randomUUID().toString(),
                    chatDataItemList = null,
                    supportOmni = false,
                    backendType = sessionBackendType,
                    useCustomConfig = true
                )

                session.setKeepHistory(true)
                session.load()
                sessions[session.sessionId] = session
                cancelFlags[session.sessionId] = false

                val systemPrompt = configOverrides["system_prompt"] as? String
                if (!systemPrompt.isNullOrBlank()) {
                    try { session.updateSystemPrompt(systemPrompt) } catch (ignored: Exception) {}
                }

                // Resolve with sessionId + the backend that was actually used.
                // JS stores this as actualBackendType so the debug overlay can show
                // "NPU" / "OpenCL" / "CPU" instead of "AUTO".
                promise.resolve(Arguments.createMap().apply {
                    putString("sessionId", session.sessionId)
                    putString("actualBackend", reportedBackend)
                })
            } catch (e: Throwable) {
                // Catch Throwable (not just Exception) to handle JVM-converted native errors
                // e.g. null-deref in JNI becomes NPE with null message → "Unknown error"
                Log.e("MnnLlmModule", "loadModel FAILED path=$modelPath class=${e.javaClass.name} msg=${e.message}", e)
                promise.reject("LOAD_ERROR", e.message ?: "${e.javaClass.simpleName}: null", e)
            }
        }
    }

    @ReactMethod
    fun releaseSession(sessionId: String, promise: Promise) {
        val diffSession = diffusionSessions.remove(sessionId)
        if (diffSession != null) {
            scope.launch {
                try { diffSession.release(); promise.resolve(null) }
                catch (e: Exception) { promise.reject("RELEASE_ERROR", e.message, e) }
            }
            return
        }
        val session = sessions.remove(sessionId)
        cancelFlags.remove(sessionId)
        if (session != null) {
            scope.launch {
                try { session.release(); promise.resolve(null) }
                catch (e: Exception) { promise.reject("RELEASE_ERROR", e.message, e) }
            }
        } else {
            promise.reject("NO_SESSION", "Session not found: $sessionId")
        }
    }

    @ReactMethod
    fun resetSession(sessionId: String, promise: Promise) {
        val session = sessions[sessionId] ?: return promise.reject("NO_SESSION", "Not found")
        scope.launch {
            try {
                val newId = session.reset()
                sessions.remove(sessionId)
                cancelFlags.remove(sessionId)
                sessions[newId] = session
                cancelFlags[newId] = false
                promise.resolve(newId)
            } catch (e: Exception) {
                promise.reject("RESET_ERROR", e.message, e)
            }
        }
    }

    // ─── TEXT GENERATION ──────────────────────────────────────────────────────

    @ReactMethod
    fun generate(sessionId: String, prompt: String, keepHistory: Boolean, promise: Promise) {
        val session = sessions[sessionId] ?: return promise.reject("NO_SESSION", "Not found")
        cancelFlags[sessionId] = false
        scope.launch {
            try {
                val fullText = StringBuilder()
                // Batch tokens for 80 ms to reduce React Native bridge crossings.
                // Per-token events cause noticeable display lag (JS bridge + React re-render).
                // Batching reduces bridge crossings from ~50/s to ~12/s while keeping display smooth.
                val tokenBatch = StringBuilder()
                val lastFlushMs = LongArray(1) { System.currentTimeMillis() }
                val FLUSH_INTERVAL_MS = 80L
                val metrics = session.generate(
                    prompt = prompt,
                    params = mapOf("keepHistory" to keepHistory),
                    progressListener = object : GenerateProgressListener {
                        override fun onProgress(progress: String?): Boolean {
                            if (progress == null) {
                                // EOS — flush remaining buffered tokens before stopping
                                if (tokenBatch.isNotEmpty()) {
                                    sendEvent("onToken", Arguments.createMap().apply {
                                        putString("sessionId", sessionId)
                                        putString("token", tokenBatch.toString())
                                    })
                                    tokenBatch.clear()
                                }
                                return false
                            }
                            fullText.append(progress)
                            tokenBatch.append(progress)
                            val now = System.currentTimeMillis()
                            if (now - lastFlushMs[0] >= FLUSH_INTERVAL_MS) {
                                sendEvent("onToken", Arguments.createMap().apply {
                                    putString("sessionId", sessionId)
                                    putString("token", tokenBatch.toString())
                                })
                                tokenBatch.clear()
                                lastFlushMs[0] = now
                            }
                            return cancelFlags[sessionId] ?: false  // false=continue, true=stop
                        }
                    }
                )
                // Safety flush: send any tokens remaining after generate() completes
                if (tokenBatch.isNotEmpty()) {
                    sendEvent("onToken", Arguments.createMap().apply {
                        putString("sessionId", sessionId)
                        putString("token", tokenBatch.toString())
                    })
                }
                sendEvent("onGenerateComplete", Arguments.createMap().apply {
                    putString("sessionId", sessionId)
                })
                promise.resolve(Arguments.createMap().apply {
                    putString("text", fullText.toString())
                    putInt("promptTokens", (metrics["prompt_len"] as? Long)?.toInt() ?: 0)
                    putInt("decodeTokens", (metrics["decode_len"] as? Long)?.toInt() ?: 0)
                    putDouble("prefillMs", ((metrics["prefill_time"] as? Long) ?: 0L) / 1000.0)
                    putDouble("decodeMs", ((metrics["decode_time"] as? Long) ?: 0L) / 1000.0)
                })
            } catch (e: Exception) {
                promise.reject("GENERATE_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun stopGeneration(sessionId: String) {
        cancelFlags[sessionId] = true
    }

    // ─── DIFFUSION GENERATION ─────────────────────────────────────────────────

    @ReactMethod
    fun generateDiffusion(sessionId: String, prompt: String, iterNum: Int, randomSeed: Int, promise: Promise) {
        val session = diffusionSessions[sessionId]
            ?: return promise.reject("NO_SESSION", "Diffusion session not found: $sessionId")

        scope.launch {
            try {
                // Output image lands in app cache dir
                val cacheDir = reactApplicationContext.cacheDir
                cacheDir.mkdirs()
                val outputPath = "${cacheDir}/diffusion_${sessionId}_${System.currentTimeMillis()}.png"

                val params = mapOf<String, Any>(
                    "output" to outputPath,
                    "iterNum" to iterNum,
                    "randomSeed" to randomSeed
                )

                session.generate(prompt, params, object : GenerateProgressListener {
                    override fun onProgress(progress: String?): Boolean {
                        if (progress != null) {
                            sendEvent("onDiffusionProgress", Arguments.createMap().apply {
                                putString("sessionId", sessionId)
                                putString("status", progress)
                            })
                        }
                        return false // false = continue
                    }
                })

                Log.d("MnnLlmModule", "generateDiffusion complete outputPath=$outputPath")
                promise.resolve(outputPath)
            } catch (e: Throwable) {
                Log.e("MnnLlmModule", "generateDiffusion FAILED sessionId=$sessionId class=${e.javaClass.name} msg=${e.message}", e)
                promise.reject("DIFFUSION_ERROR", e.message ?: "${e.javaClass.simpleName}: null", e)
            }
        }
    }

    // ─── CONFIGURATION ────────────────────────────────────────────────────────

    @ReactMethod
    fun updateConfig(sessionId: String, configJson: String, promise: Promise) {
        val session = sessions[sessionId] ?: return promise.reject("NO_SESSION", "Not found")
        scope.launch {
            try { session.updateConfig(configJson); promise.resolve(null) }
            catch (e: Exception) { promise.reject("CONFIG_ERROR", e.message, e) }
        }
    }

    @ReactMethod
    fun setSystemPrompt(sessionId: String, prompt: String, promise: Promise) {
        val session = sessions[sessionId] ?: return promise.reject("NO_SESSION", "Not found")
        scope.launch {
            try { session.updateSystemPrompt(prompt); promise.resolve(null) }
            catch (e: Exception) { promise.reject("CONFIG_ERROR", e.message, e) }
        }
    }

    @ReactMethod
    fun setMaxNewTokens(sessionId: String, maxTokens: Int, promise: Promise) {
        val session = sessions[sessionId] ?: return promise.reject("NO_SESSION", "Not found")
        scope.launch {
            try { session.updateMaxNewTokens(maxTokens); promise.resolve(null) }
            catch (e: Exception) { promise.reject("CONFIG_ERROR", e.message, e) }
        }
    }

    @ReactMethod
    fun setThinkingMode(sessionId: String, enable: Boolean, promise: Promise) {
        val session = sessions[sessionId] ?: return promise.reject("NO_SESSION", "Not found")
        scope.launch {
            try { session.updateThinking(enable); promise.resolve(null) }
            catch (e: Exception) { promise.reject("CONFIG_ERROR", e.message, e) }
        }
    }

    @ReactMethod
    fun getDebugInfo(sessionId: String, promise: Promise) {
        val session = sessions[sessionId] ?: return promise.reject("NO_SESSION", "Not found")
        promise.resolve(session.debugInfo)
    }

    @ReactMethod
    fun dumpConfig(sessionId: String, promise: Promise) {
        val session = sessions[sessionId] ?: return promise.reject("NO_SESSION", "Not found")
        promise.resolve(session.dumpConfig())
    }

    // ─── BENCHMARK ────────────────────────────────────────────────────────────

    @ReactMethod
    fun runBenchmark(modelPath: String, params: ReadableMap, promise: Promise) {
        scope.launch {
            val service = BenchmarkService()
            try {
                // Normalize absolute paths so ModelConfig.getDefaultConfigFile can resolve them.
                // If modelPath is an absolute FS path, prefix with "local/" which the ModelConfig
                // handler strips back off and looks for config.json inside that directory.
                val normalizedId = if (modelPath.startsWith("/")) "local/$modelPath" else modelPath

                val initialized = service.initializeModel(
                    modelId = normalizedId,
                    backendType = params.getString("backendType") ?: "cpu"
                )
                if (!initialized) {
                    promise.reject("BENCH_INIT", "Failed to init model for benchmark")
                    return@launch
                }

                val backend = if (params.hasKey("backend")) params.getInt("backend") else 0
                val threads = if (params.hasKey("threads")) params.getInt("threads") else 4
                val nPrompt = if (params.hasKey("nPrompt")) params.getInt("nPrompt") else 64
                val nGenerate = if (params.hasKey("nGenerate")) params.getInt("nGenerate") else 128
                val nRepeat = if (params.hasKey("nRepeat")) params.getInt("nRepeat") else 3
                val runtimeParams = RuntimeParameters(
                    backends = listOf(backend),
                    threads = listOf(threads),
                    useMmap = params.hasKey("useMmap") && params.getBoolean("useMmap"),
                    power = listOf(if (params.hasKey("power")) params.getInt("power") else 0),
                    precision = listOf(if (params.hasKey("precision")) params.getInt("precision") else 2),
                    memory = listOf(2)
                )
                val testParams = TestParameters(
                    nPrompt = listOf(nPrompt),
                    nGenerate = listOf(nGenerate),
                    nPrompGen = listOf(Pair(nPrompt, nGenerate)),
                    nRepeat = listOf(nRepeat)
                )

                service.runBenchmark(
                    context = reactApplicationContext,
                    modelId = normalizedId,
                    runtimeParams = runtimeParams,
                    testParams = testParams,
                    callback = object : BenchmarkCallback {
                        override fun onProgress(progress: BenchmarkProgress) {
                            sendEvent("onBenchmarkProgress", Arguments.createMap().apply {
                                putDouble("progress", progress.progress.toDouble())
                                putString("status", progress.statusMessage)
                                putInt("iteration", progress.currentIteration)
                                putInt("totalIterations", progress.totalIterations)
                            })
                        }
                        override fun onComplete(result: BenchmarkResult) {
                            val ti = result.testInstance
                            val prefillSpeeds = ti.getTokensPerSecond(ti.nPrompt, ti.prefillUs)
                            val decodeSpeeds = ti.getTokensPerSecond(ti.nGenerate, ti.decodeUs)
                            promise.resolve(Arguments.createMap().apply {
                                putDouble("prefillSpeed", ti.getAvgUs(prefillSpeeds))
                                putDouble("decodeSpeed", ti.getAvgUs(decodeSpeeds))
                                putDouble("prefillTimeMs", (ti.prefillUs.average()) / 1000.0)
                                putDouble("decodeTimeMs", (ti.decodeUs.average()) / 1000.0)
                                putDouble("peakMemoryMB", 0.0)
                                putInt("backend", ti.backend)
                                putString("modelName", ti.modelType)
                                putBoolean("success", result.success)
                            })
                        }
                        override fun onBenchmarkError(errorCode: Int, message: String) =
                            promise.reject("BENCH_ERROR", message)
                    }
                )
            } catch (e: Exception) {
                promise.reject("BENCH_ERROR", e.message, e)
            } finally {
                service.release()
            }
        }
    }

    @ReactMethod
    fun stopBenchmark(promise: Promise) {
        // BenchmarkService is per-call; stopping is handled via session cancellation
        promise.resolve(null)
    }

    // ─── MODEL DOWNLOAD ───────────────────────────────────────────────────────

    @ReactMethod
    fun downloadModel(modelId: String, promise: Promise) {
        Log.d("MnnLlmModule", "downloadModel modelId=$modelId")
        try {
            downloadManager.startDownload(modelId)
            promise.resolve(null)
        } catch (e: Exception) {
            Log.e("MnnLlmModule", "downloadModel FAILED", e)
            promise.reject("DOWNLOAD_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun pauseModelDownload(modelId: String, promise: Promise) {
        Log.d("MnnLlmModule", "pauseModelDownload modelId=$modelId")
        try {
            downloadManager.pauseDownload(modelId)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("DOWNLOAD_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun deleteModelDownload(modelId: String, promise: Promise) {
        Log.d("MnnLlmModule", "deleteModelDownload modelId=$modelId")
        try {
            downloadManager.deleteModel(modelId)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("DELETE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getDownloadedModelPath(modelId: String, promise: Promise) {
        try {
            val file = downloadManager.getDownloadedFile(modelId)
            Log.d("MnnLlmModule", "getDownloadedModelPath modelId=$modelId path=${file?.absolutePath}")
            promise.resolve(file?.absolutePath)
        } catch (e: Exception) {
            promise.reject("DOWNLOAD_ERROR", e.message, e)
        }
    }

    // ─── LOCAL MODEL DISCOVERY ────────────────────────────────────────────────

    @ReactMethod
    fun scanLocalModels(promise: Promise) {
        scope.launch {
            try {
                val results = Arguments.createArray()
                val scanPaths = listOf(
                    "/data/local/tmp/mnn_models",
                    "${reactApplicationContext.filesDir}/.mnnmodels",
                    "${reactApplicationContext.filesDir}/.mnnmodels/builtin"
                )
                for (basePath in scanPaths) {
                    val dir = java.io.File(basePath)
                    if (!dir.exists() || !dir.isDirectory) continue
                    for (modelDir in dir.listFiles() ?: emptyArray()) {
                        if (!modelDir.isDirectory) continue
                        val configFile = java.io.File(modelDir, "config.json")
                        if (!configFile.exists()) continue
                        val map = Arguments.createMap()
                        map.putString("id", modelDir.absolutePath)
                        map.putString("name", modelDir.name)
                        map.putString("localPath", modelDir.absolutePath)
                        map.putString("configPath", configFile.absolutePath)
                        results.pushMap(map)
                    }
                }
                promise.resolve(results)
            } catch (e: Exception) {
                promise.reject("SCAN_ERROR", e.message, e)
            }
        }
    }

    // ─── ASR (SPEECH RECOGNITION) ─────────────────────────────────────────────

    @ReactMethod
    fun initAsr(promise: Promise) {
        scope.launch {
            try {
                val activity = currentActivity ?: reactApplicationContext.currentActivity
                    ?: throw IllegalStateException("No activity available")
                asrService = AsrService(activity).also { asr ->
                    asr.onRecognizeText = { text ->
                        sendEvent("onSpeechRecognized", Arguments.createMap().apply {
                            putString("text", text)
                        })
                    }
                    asr.onSpeechDetected = {
                        sendEvent("onSpeechDetected", Arguments.createMap())
                    }
                    asr.initRecognizer()
                }
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("ASR_INIT", e.message, e)
            }
        }
    }

    @ReactMethod
    fun startListening(promise: Promise) {
        asrService?.startRecord()
        promise.resolve(null)
    }

    @ReactMethod
    fun stopListening(promise: Promise) {
        asrService?.stopRecord()
        promise.resolve(null)
    }

    @ReactMethod
    fun setAsrMuted(muted: Boolean, promise: Promise) {
        asrService?.setMuted(muted)
        promise.resolve(null)
    }

    @ReactMethod
    fun releaseAsr(promise: Promise) {
        asrService?.stopRecord()
        asrService = null
        promise.resolve(null)
    }

    // ─── OPENAI API SERVER ────────────────────────────────────────────────────

    @ReactMethod
    fun startApiServer(port: Int, promise: Promise) {
        try {
            val intent = Intent(reactApplicationContext, OpenAIService::class.java).apply {
                action = "START"
                putExtra("port", port)
            }
            reactApplicationContext.startForegroundService(intent)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("SERVER_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun stopApiServer(promise: Promise) {
        try {
            val intent = Intent(reactApplicationContext, OpenAIService::class.java).apply {
                action = "STOP"
            }
            reactApplicationContext.startService(intent)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("SERVER_ERROR", e.message, e)
        }
    }

    // ─── AUDIO OUTPUT (Omni/TTS models) ──────────────────────────────────────

    @ReactMethod
    fun enableAudioOutput(sessionId: String, enable: Boolean, promise: Promise) {
        val session = sessions[sessionId] ?: return promise.reject("NO_SESSION", "Not found")
        scope.launch {
            try {
                if (enable) {
                    val player = AudioChunksPlayer()
                    audioPlayer = player
                    session.setAudioDataListener(object : AudioDataListener {
                        override fun onAudioData(data: FloatArray, isEnd: Boolean): Boolean {
                            scope.launch {
                                player.playChunk(data)
                                if (isEnd) player.endChunk()
                            }
                            return true
                        }
                    })
                    session.setEnableAudioOutput(true)
                } else {
                    session.setEnableAudioOutput(false)
                    session.setAudioDataListener(null)
                    audioPlayer?.destroy()
                    audioPlayer = null
                }
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("AUDIO_ERROR", e.message, e)
            }
        }
    }

    // ─── EVENTS ───────────────────────────────────────────────────────────────

    private fun sendEvent(name: String, params: WritableMap) {
        reactApplicationContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(name, params)
    }

    // Required boilerplate for RN EventEmitter
    @ReactMethod fun addListener(eventName: String) {}
    @ReactMethod fun removeListeners(count: Int) {}

    // ─── CLEANUP ──────────────────────────────────────────────────────────────

    override fun invalidate() {
        super.invalidate()
        scope.cancel()
        sessions.values.forEach {
            try { it.release() } catch (ignored: Exception) {}
        }
        sessions.clear()
        cancelFlags.clear()
        asrService?.stopRecord()
        asrService = null
        audioPlayer?.destroy()
        audioPlayer = null
    }
}
