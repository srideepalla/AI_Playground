import {create} from 'zustand';
import MnnAPI from '../bridge/mnn';

const TAG = '[SESSION-STORE]';

interface SessionState {
  activeSessionId: string | null;
  isModelLoaded: boolean;
  isModelLoading: boolean;
  loadError: string | null;
  loadedModelPath: string | null;
  loadedModelName: string | null;
  thinkingEnabled: boolean;

  // ── Sampler / generation ─────────────────────────────────────────────────
  backendType: string;
  /** What MNN actually used after loading (from Kotlin promise result).
   *  '14'=NPU, '3'=OpenCL, '0'=CPU, ''=unknown/auto */
  actualBackendType: string;
  temperature: number;
  topP: number;
  topK: number;
  minP: number;
  samplerType: string;
  maxNewTokens: number;
  systemPrompt: string;
  nGram: number;
  nGramFactor: number;
  penalty: number;

  // ── Advanced ──────────────────────────────────────────────────────────────
  precision: string;
  threadNum: number;
  useMmap: boolean;
}

interface SessionActions {
  loadModel: (modelPath: string, modelName: string) => Promise<string>;
  unloadModel: () => Promise<void>;
  resetChat: () => Promise<string | null>;
  setThinkingEnabled: (enable: boolean) => Promise<void>;
  updateConfig: (config: Record<string, unknown>) => Promise<void>;
  setSystemPrompt: (prompt: string) => Promise<void>;
  setMaxNewTokens: (max: number) => Promise<void>;
}

export const useSessionStore = create<SessionState & SessionActions>((set, get) => ({
  activeSessionId: null,
  isModelLoaded: false,
  isModelLoading: false,
  loadError: null,
  loadedModelPath: null,
  loadedModelName: null,
  thinkingEnabled: false,

  // '' = Auto — let the model's own config.json determine backend (matches MNN Chat default).
  // MNN Chat uses backendType=null which defers to config.json; forcing 'cpu' on a
  // GPU-optimized model causes 3-10x slowdown. User can override in Settings.
  backendType: '',
  actualBackendType: '',
  temperature: 0.6,
  topP: 0.95,
  topK: 20,
  minP: 0.05,
  samplerType: 'mixed',
  maxNewTokens: 2048,
  systemPrompt: 'You are a helpful assistant.',
  nGram: 8,
  nGramFactor: 1.02,
  penalty: 1.02,

  precision: 'low',
  threadNum: 4,
  useMmap: false,

  loadModel: async (modelPath, modelName) => {
    const {activeSessionId} = get();
    console.log(`${TAG} loadModel START name="${modelName}" path="${modelPath}"`);

    if (activeSessionId) {
      console.log(`${TAG} loadModel releasing existing session=${activeSessionId}`);
      try { await MnnAPI.releaseSession(activeSessionId); } catch (_) {}
    }

    set({isModelLoading: true, loadError: null});

    try {
      // Only send the fields that genuinely need to override model's config.json.
      // Do NOT send use_mmap/memory/precision here — the model's own config is best.
      const config = {
        backend_type: get().backendType,
        temperature: get().temperature,
        top_p: get().topP,
        topK: get().topK,
        minP: get().minP,
        sampler_type: get().samplerType,
        max_new_tokens: get().maxNewTokens,
        system_prompt: get().systemPrompt,
        n_gram: get().nGram,
        ngram_factor: get().nGramFactor,
        penalty: get().penalty,
        precision: get().precision,
        thread_num: get().threadNum,
        use_mmap: get().useMmap,
      };
      console.log(`${TAG} loadModel config=`, JSON.stringify(config));

      const result = await MnnAPI.loadModel(modelPath, config);
      console.log(`${TAG} loadModel SUCCESS sessionId=${result.sessionId} actualBackend=${result.actualBackend}`);

      set({
        activeSessionId: result.sessionId,
        isModelLoaded: true,
        isModelLoading: false,
        loadedModelPath: modelPath,
        loadedModelName: modelName,
        loadError: null,
        actualBackendType: result.actualBackend,
      });

      return result.sessionId;
    } catch (e: any) {
      console.error(`${TAG} loadModel FAILED:`, e?.message ?? e);
      set({isModelLoading: false, loadError: e?.message ?? 'Failed to load model'});
      throw e;
    }
  },

  unloadModel: async () => {
    const {activeSessionId, loadedModelName} = get();
    if (!activeSessionId) { console.log(`${TAG} unloadModel — nothing loaded`); return; }
    console.log(`${TAG} unloadModel model="${loadedModelName}" session=${activeSessionId}`);
    try { await MnnAPI.releaseSession(activeSessionId); } catch (_) {}
    set({activeSessionId: null, isModelLoaded: false, loadedModelPath: null, loadedModelName: null, actualBackendType: ''});
    console.log(`${TAG} unloadModel done`);
  },

  resetChat: async () => {
    const {activeSessionId} = get();
    if (!activeSessionId) { console.log(`${TAG} resetChat — no active session`); return null; }
    console.log(`${TAG} resetChat oldSession=${activeSessionId}`);
    try {
      const newId = await MnnAPI.resetSession(activeSessionId);
      set({activeSessionId: newId});
      console.log(`${TAG} resetChat newSession=${newId}`);
      return newId;
    } catch (e) {
      console.error(`${TAG} resetChat FAILED:`, e);
      return null;
    }
  },

  setThinkingEnabled: async (enable) => {
    const {activeSessionId} = get();
    console.log(`${TAG} setThinkingEnabled enable=${enable} session=${activeSessionId ?? 'none'}`);
    if (activeSessionId) await MnnAPI.setThinkingMode(activeSessionId, enable);
    set({thinkingEnabled: enable});
  },

  updateConfig: async (config) => {
    const {activeSessionId} = get();
    console.log(`${TAG} updateConfig session=${activeSessionId ?? 'none'}`, JSON.stringify(config));
    if (activeSessionId) await MnnAPI.updateConfig(activeSessionId, config);
    const updates: Partial<SessionState> = {};
    if ('temperature' in config) updates.temperature = config.temperature as number;
    if ('top_p' in config) updates.topP = config.top_p as number;
    if ('topK' in config) updates.topK = config.topK as number;
    if ('minP' in config) updates.minP = config.minP as number;
    if ('max_new_tokens' in config) updates.maxNewTokens = config.max_new_tokens as number;
    if ('backend_type' in config) updates.backendType = config.backend_type as string;
    if ('sampler_type' in config) updates.samplerType = config.sampler_type as string;
    if ('precision' in config) updates.precision = config.precision as string;
    if ('thread_num' in config) updates.threadNum = config.thread_num as number;
    if ('use_mmap' in config) updates.useMmap = config.use_mmap as boolean;
    if ('n_gram' in config) updates.nGram = config.n_gram as number;
    if ('ngram_factor' in config) updates.nGramFactor = config.ngram_factor as number;
    if ('penalty' in config) updates.penalty = config.penalty as number;
    set(updates);
    console.log(`${TAG} updateConfig applied`, JSON.stringify(updates));
  },

  setSystemPrompt: async (prompt) => {
    const {activeSessionId} = get();
    console.log(`${TAG} setSystemPrompt session=${activeSessionId ?? 'none'} len=${prompt.length}`);
    if (activeSessionId) await MnnAPI.setSystemPrompt(activeSessionId, prompt);
    set({systemPrompt: prompt});
  },

  setMaxNewTokens: async (max) => {
    const {activeSessionId} = get();
    console.log(`${TAG} setMaxNewTokens session=${activeSessionId ?? 'none'} max=${max}`);
    if (activeSessionId) await MnnAPI.setMaxNewTokens(activeSessionId, max);
    set({maxNewTokens: max});
  },
}));
