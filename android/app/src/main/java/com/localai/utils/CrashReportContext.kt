package com.localai.utils

/** Stub: no-op crash reporting context (Firebase Crashlytics not included). */
object CrashReportContext {
    fun updateCurrentActivity(activityName: String) {}
    fun updateAppInForeground(inForeground: Boolean) {}
    fun updateModelId(modelId: String?) {}
    fun updateSessionId(sessionId: String?) {}
    fun updateBenchmarkState(state: String) {}
    fun updateBenchmarkModelId(modelId: String?) {}
    fun updateBenchmarkBackend(backend: String) {}
    fun updateBenchmarkNPrompt(n: Int) {}
    fun updateBenchmarkNGenerate(n: Int) {}
    fun updateBenchmarkNRepeat(n: Int) {}
    fun updateBenchmarkKvCache(enabled: Boolean) {}
    fun setLlmConfig(configJson: String?) {}
    fun setLlmConfigFromFile(configPath: String?) {}
    fun setBenchmarkState(state: String) {}
    fun setCurrentModel(modelId: String?, sessionType: String = "") {}
    fun setBenchmarkContext(
        modelId: String? = null,
        backend: String? = null,
        nPrompt: Int = 0,
        nGenerate: Int = 0,
        nRepeat: Int = 0,
        kvCache: String? = null
    ) {}
    fun setCurrentActivity(activityName: String) {}
    fun setAppInForeground(inForeground: Boolean) {}
}
