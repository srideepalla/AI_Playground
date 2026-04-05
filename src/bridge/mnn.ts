/**
 * TypeScript bridge to the MnnLlmModule React Native native module.
 *
 * Two usage patterns:
 *  1. Direct NativeModule calls — for model management, config, benchmarks, ASR
 *  2. OpenAI client via localhost:8080 — highest-performance path for streaming generation
 *     (JS thread never blocked; start the API server first with MnnAPI.startApiServer())
 */

import {NativeModules, NativeEventEmitter, EmitterSubscription} from 'react-native';

const {MnnLlm} = NativeModules;

if (!MnnLlm) {
  throw new Error(
    'MnnLlm native module not found. Ensure libmnnllmapp.so is built ' +
    'and MnnLlmPackage is registered in MainApplication.kt.',
  );
}

const emitter = new NativeEventEmitter(MnnLlm);

// ─── Types ────────────────────────────────────────────────────────────────────

export interface LoadModelResult {
  sessionId: string;
  /** The backend MNN actually used: 'qnn'=NPU (QNN AOT), '3'=OpenCL, '0'=CPU, ''=Auto/unknown */
  actualBackend: string;
}

export interface GenerateResult {
  text: string;
  promptTokens: number;
  decodeTokens: number;
  /** Prompt processing latency in milliseconds */
  prefillMs: number;
  /** Token generation latency in milliseconds */
  decodeMs: number;
}

export interface BenchmarkParams {
  /** 0=CPU, 3=OpenCL, 9=Vulkan, 14=QNN */
  backend: number;
  backendType?: string;
  threads?: number;
  useMmap?: boolean;
  /** Power mode: 0=Normal, 1=High, 2=Low */
  power?: number;
  /** Precision: 0=Normal, 1=High(FP32), 2=Low(FP16/INT8) */
  precision?: number;
  nPrompt?: number;
  nGenerate?: number;
  nRepeat?: number;
}

export interface BenchmarkResult {
  prefillSpeed: number;   // tokens/sec
  decodeSpeed: number;    // tokens/sec
  prefillTimeMs: number;
  decodeTimeMs: number;
  peakMemoryMB: number;
  backend: string;
  modelName: string;
}

export interface BenchmarkProgress {
  progress: number;
  status: string;
  iteration: number;
  totalIterations: number;
}

export interface DownloadProgressEvent {
  modelId: string;
  /** 0–100 */
  progress: number;
  speedInfo: string;
  savedBytes: number;
  totalBytes: number;
  stage: string;
  currentFile: string;
}

export interface DownloadFinishedEvent {
  modelId: string;
  localPath: string;
}

export interface DownloadFailedEvent {
  modelId: string;
  error: string;
}

export interface LocalModelInfo {
  id: string;
  name: string;
  localPath: string;
  configPath: string;
}

export interface TokenEvent {
  sessionId: string;
  token: string;
}

export interface SpeechEvent {
  text: string;
}

/** Backend integer codes matching MNN backend enum */
export const Backend = {
  CPU: 0,
  OpenCL: 3,
  Vulkan: 9,
  QNN: 14,
} as const;

export type BackendType = (typeof Backend)[keyof typeof Backend];

// ─── MNN API ──────────────────────────────────────────────────────────────────

const TAG = '[MNN-BRIDGE]';

export const MnnAPI = {
  // ── Model lifecycle ────────────────────────────────────────────────────────

  loadModel: (modelPath: string, config?: Record<string, unknown>): Promise<LoadModelResult> => {
    console.log(`${TAG} loadModel path="${modelPath}" config=`, JSON.stringify(config ?? {}));
    return MnnLlm.loadModel(modelPath, JSON.stringify(config ?? {}))
      .then((r: LoadModelResult) => {
        console.log(`${TAG} loadModel OK sessionId=${r.sessionId} actualBackend=${r.actualBackend}`);
        return r;
      })
      .catch((e: any) => { console.error(`${TAG} loadModel FAIL:`, e?.message ?? e); throw e; });
  },

  releaseSession: (sessionId: string): Promise<void> => {
    console.log(`${TAG} releaseSession sessionId=${sessionId}`);
    return MnnLlm.releaseSession(sessionId)
      .then(() => console.log(`${TAG} releaseSession OK`))
      .catch((e: any) => { console.error(`${TAG} releaseSession FAIL:`, e?.message ?? e); throw e; });
  },

  resetSession: (sessionId: string): Promise<string> => {
    console.log(`${TAG} resetSession sessionId=${sessionId}`);
    return MnnLlm.resetSession(sessionId)
      .then((newId: string) => { console.log(`${TAG} resetSession OK newId=${newId}`); return newId; })
      .catch((e: any) => { console.error(`${TAG} resetSession FAIL:`, e?.message ?? e); throw e; });
  },

  // ── Text generation ────────────────────────────────────────────────────────

  generate: (
    sessionId: string,
    prompt: string,
    keepHistory = true,
  ): Promise<GenerateResult> => {
    console.log(`${TAG} generate sessionId=${sessionId} promptLen=${prompt.length} keepHistory=${keepHistory}`);
    const t0 = Date.now();
    return MnnLlm.generate(sessionId, prompt, keepHistory)
      .then((r: GenerateResult) => {
        console.log(`${TAG} generate OK wallMs=${Date.now()-t0} prefillMs=${r.prefillMs.toFixed(0)} decodeMs=${r.decodeMs.toFixed(0)} promptTok=${r.promptTokens} decodeTok=${r.decodeTokens} prefillSpd=${r.promptTokens&&r.prefillMs?(r.promptTokens/r.prefillMs*1000).toFixed(1):'-'} decodeSpd=${r.decodeTokens&&r.decodeMs?(r.decodeTokens/r.decodeMs*1000).toFixed(1):'-'} tok/s`);
        return r;
      })
      .catch((e: any) => { console.error(`${TAG} generate FAIL:`, e?.message ?? e); throw e; });
  },

  stopGeneration: (sessionId: string): void => {
    console.log(`${TAG} stopGeneration sessionId=${sessionId}`);
    MnnLlm.stopGeneration(sessionId);
  },

  /**
   * Generate an image from a text prompt using a diffusion model.
   * Returns the absolute path to the generated PNG file on the device.
   */
  generateDiffusion: (
    sessionId: string,
    prompt: string,
    iterNum = 20,
    randomSeed = 42,
  ): Promise<string> => {
    console.log(`${TAG} generateDiffusion sessionId=${sessionId} promptLen=${prompt.length} iterNum=${iterNum}`);
    return MnnLlm.generateDiffusion(sessionId, prompt, iterNum, randomSeed)
      .then((path: string) => { console.log(`${TAG} generateDiffusion OK path=${path}`); return path; })
      .catch((e: any) => { console.error(`${TAG} generateDiffusion FAIL:`, e?.message ?? e); throw e; });
  },

  // ── Configuration ──────────────────────────────────────────────────────────

  updateConfig: (sessionId: string, config: Record<string, unknown>): Promise<void> => {
    console.log(`${TAG} updateConfig sessionId=${sessionId}`, JSON.stringify(config));
    return MnnLlm.updateConfig(sessionId, JSON.stringify(config));
  },

  setSystemPrompt: (sessionId: string, prompt: string): Promise<void> => {
    console.log(`${TAG} setSystemPrompt sessionId=${sessionId} promptLen=${prompt.length}`);
    return MnnLlm.setSystemPrompt(sessionId, prompt);
  },

  setMaxNewTokens: (sessionId: string, max: number): Promise<void> => {
    console.log(`${TAG} setMaxNewTokens sessionId=${sessionId} max=${max}`);
    return MnnLlm.setMaxNewTokens(sessionId, max);
  },

  setThinkingMode: (sessionId: string, enable: boolean): Promise<void> => {
    console.log(`${TAG} setThinkingMode sessionId=${sessionId} enable=${enable}`);
    return MnnLlm.setThinkingMode(sessionId, enable);
  },

  getDebugInfo: (sessionId: string): Promise<string> => {
    console.log(`${TAG} getDebugInfo sessionId=${sessionId}`);
    return MnnLlm.getDebugInfo(sessionId)
      .then((info: string) => { console.log(`${TAG} debugInfo:`, info); return info; });
  },

  dumpConfig: (sessionId: string): Promise<string> =>
    MnnLlm.dumpConfig(sessionId),

  // ── Benchmark ──────────────────────────────────────────────────────────────

  runBenchmark: (modelPath: string, params: BenchmarkParams): Promise<BenchmarkResult> => {
    console.log(`${TAG} runBenchmark path="${modelPath}" params=`, JSON.stringify(params));
    return MnnLlm.runBenchmark(modelPath, params)
      .then((r: BenchmarkResult) => {
        console.log(`${TAG} runBenchmark OK prefill=${r.prefillSpeed.toFixed(1)} decode=${r.decodeSpeed.toFixed(1)} tok/s mem=${r.peakMemoryMB.toFixed(0)}MB`);
        return r;
      })
      .catch((e: any) => { console.error(`${TAG} runBenchmark FAIL:`, e?.message ?? e); throw e; });
  },

  stopBenchmark: (): Promise<void> => {
    console.log(`${TAG} stopBenchmark`);
    return MnnLlm.stopBenchmark();
  },

  // ── ASR (Speech recognition) ───────────────────────────────────────────────

  initAsr: (): Promise<void> => { console.log(`${TAG} initAsr`); return MnnLlm.initAsr(); },
  startListening: (): Promise<void> => { console.log(`${TAG} startListening`); return MnnLlm.startListening(); },
  stopListening: (): Promise<void> => { console.log(`${TAG} stopListening`); return MnnLlm.stopListening(); },
  setAsrMuted: (muted: boolean): Promise<void> => { console.log(`${TAG} setAsrMuted muted=${muted}`); return MnnLlm.setAsrMuted(muted); },
  releaseAsr: (): Promise<void> => { console.log(`${TAG} releaseAsr`); return MnnLlm.releaseAsr(); },

  // ── OpenAI API server ──────────────────────────────────────────────────────

  startApiServer: (port = 8080): Promise<void> => {
    console.log(`${TAG} startApiServer port=${port}`);
    return MnnLlm.startApiServer(port);
  },
  stopApiServer: (): Promise<void> => {
    console.log(`${TAG} stopApiServer`);
    return MnnLlm.stopApiServer();
  },

  // ── Local model discovery ──────────────────────────────────────────────────

  scanLocalModels: (): Promise<LocalModelInfo[]> => {
    const available = typeof MnnLlm.scanLocalModels === 'function';
    console.log(`${TAG} scanLocalModels available=${available}`);
    if (!available) {
      console.warn(`${TAG} scanLocalModels not in APK — rebuild required`);
      return Promise.resolve([]);
    }
    return MnnLlm.scanLocalModels()
      .then((models: LocalModelInfo[]) => {
        console.log(`${TAG} scanLocalModels found ${models.length} model(s):`, models.map(m => m.name));
        return models;
      })
      .catch((e: any) => { console.error(`${TAG} scanLocalModels FAIL:`, e?.message ?? e); return []; });
  },

  // ── Model download ─────────────────────────────────────────────────────────

  /**
   * Start downloading a model.
   * @param modelId  Source-prefixed repo path, e.g. "HuggingFace/taobao-mnn/Qwen3.5-0.8B-MNN"
   *                 or "ModelScope/MNN/Qwen3.5-0.8B-MNN"
   */
  downloadModel: (modelId: string): Promise<void> => {
    console.log(`${TAG} downloadModel modelId="${modelId}"`);
    return MnnLlm.downloadModel(modelId)
      .then(() => console.log(`${TAG} downloadModel started OK`))
      .catch((e: any) => { console.error(`${TAG} downloadModel FAIL:`, e?.message ?? e); throw e; });
  },

  pauseModelDownload: (modelId: string): Promise<void> => {
    console.log(`${TAG} pauseModelDownload modelId="${modelId}"`);
    return MnnLlm.pauseModelDownload(modelId);
  },

  deleteModelDownload: (modelId: string): Promise<void> => {
    console.log(`${TAG} deleteModelDownload modelId="${modelId}"`);
    return MnnLlm.deleteModelDownload(modelId);
  },

  getDownloadedModelPath: (modelId: string): Promise<string | null> => {
    console.log(`${TAG} getDownloadedModelPath modelId="${modelId}"`);
    return MnnLlm.getDownloadedModelPath(modelId)
      .then((p: string | null) => { console.log(`${TAG} getDownloadedModelPath result="${p}"`); return p; });
  },

  onModelDownloadStart: (cb: (e: {modelId: string}) => void): EmitterSubscription =>
    emitter.addListener('onModelDownloadStart', cb),

  onModelDownloadProgress: (cb: (e: DownloadProgressEvent) => void): EmitterSubscription =>
    emitter.addListener('onModelDownloadProgress', cb),

  onModelDownloadFinished: (cb: (e: DownloadFinishedEvent) => void): EmitterSubscription =>
    emitter.addListener('onModelDownloadFinished', cb),

  onModelDownloadFailed: (cb: (e: DownloadFailedEvent) => void): EmitterSubscription =>
    emitter.addListener('onModelDownloadFailed', cb),

  onModelDownloadPaused: (cb: (e: {modelId: string}) => void): EmitterSubscription =>
    emitter.addListener('onModelDownloadPaused', cb),

  onModelDownloadRemoved: (cb: (e: {modelId: string}) => void): EmitterSubscription =>
    emitter.addListener('onModelDownloadRemoved', cb),

  // ── Audio output ───────────────────────────────────────────────────────────

  enableAudioOutput: (sessionId: string, enable: boolean): Promise<void> => {
    console.log(`${TAG} enableAudioOutput sessionId=${sessionId} enable=${enable}`);
    return MnnLlm.enableAudioOutput(sessionId, enable);
  },

  // ── Event subscriptions ────────────────────────────────────────────────────

  /**
   * Subscribe to streaming token events during generation.
   * Returns an EmitterSubscription — call .remove() to unsubscribe.
   */
  onToken: (callback: (event: TokenEvent) => void): EmitterSubscription =>
    emitter.addListener('onToken', callback),

  onGenerateComplete: (callback: (event: {sessionId: string}) => void): EmitterSubscription =>
    emitter.addListener('onGenerateComplete', callback),

  /**
   * Subscribe to speech recognition results.
   */
  onSpeechRecognized: (callback: (event: SpeechEvent) => void): EmitterSubscription =>
    emitter.addListener('onSpeechRecognized', callback),

  onSpeechDetected: (callback: () => void): EmitterSubscription =>
    emitter.addListener('onSpeechDetected', callback),

  onBenchmarkProgress: (callback: (event: BenchmarkProgress) => void): EmitterSubscription =>
    emitter.addListener('onBenchmarkProgress', callback),
};

// ─── Thinking output parser ───────────────────────────────────────────────────

/**
 * Parse DeepSeek-R1 / QwQ thinking output.
 * Returns { thinking, answer } separated from the raw output.
 */
export function parseThinkingOutput(raw: string): {thinking: string | null; answer: string} {
  const match = raw.match(/<think>([\s\S]*?)<\/think>/);
  if (!match) return {thinking: null, answer: raw.trim()};
  const thinking = match[1].trim();
  const answer = raw.replace(/<think>[\s\S]*?<\/think>/, '').trim();
  return {thinking: thinking || null, answer};
}

export default MnnAPI;
