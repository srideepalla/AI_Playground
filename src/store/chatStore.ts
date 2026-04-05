import {create} from 'zustand';
import {ChatMessage, ChatSessionMeta, InferenceMetrics, AttachedMedia} from './types';
import {parseThinkingOutput} from '../bridge/mnn';
import {v4 as uuid} from 'uuid';

const TAG = '[CHAT-STORE]';

// Simple uuid fallback if uuid package not available
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

interface ChatState {
  /** All sessions metadata */
  sessions: ChatSessionMeta[];

  /** Messages for the currently active session */
  messages: ChatMessage[];

  /** Active session ID */
  activeSessionId: string | null;

  /** Active model info */
  activeModelId: string | null;
  activeModelName: string;

  /** True while model is generating (streaming) */
  isGenerating: boolean;

  /** Current streaming session ID (used to match token events) */
  generatingSessionId: string | null;
}

interface ChatActions {
  /** Start a new empty chat for the given model */
  startNewChat: (modelId: string, modelName: string, sessionId: string) => void;

  /** Resume an existing chat session */
  resumeSession: (sessionMeta: ChatSessionMeta, messages: ChatMessage[]) => void;

  /** Add a user message */
  addUserMessage: (content: string, media?: AttachedMedia[]) => ChatMessage;

  /** Add an empty assistant message that will be filled by streaming tokens */
  addAssistantPlaceholder: () => ChatMessage;

  /**
   * Append a streaming token to the last assistant message.
   * Handles <think>...</think> splitting on-the-fly.
   */
  appendToken: (token: string) => void;

  /** Finalise the last assistant message with metrics */
  finaliseAssistantMessage: (metrics: InferenceMetrics) => void;

  /** Mark generation as stopped / errored */
  cancelGeneration: () => void;

  /** Set generated image path on last assistant message */
  setGeneratedImage: (path: string) => void;

  /** Toggle thinking section visibility */
  toggleThinking: (messageId: string) => void;

  clearMessages: () => void;
  loadSessions: (sessions: ChatSessionMeta[]) => void;
  removeSession: (sessionId: string) => void;
  setGenerating: (generating: boolean, sessionId?: string) => void;
}

export const useChatStore = create<ChatState & ChatActions>((set, get) => ({
  sessions: [],
  messages: [],
  activeSessionId: null,
  activeModelId: null,
  activeModelName: '',
  isGenerating: false,
  generatingSessionId: null,

  startNewChat: (modelId, modelName, sessionId) => {
    console.log(`${TAG} startNewChat modelId="${modelId}" modelName="${modelName}" sessionId=${sessionId}`);
    const meta: ChatSessionMeta = {
      sessionId,
      modelId,
      modelName,
      createdAt: Date.now(),
      lastMessageAt: Date.now(),
    };
    set(state => ({
      activeSessionId: sessionId,
      activeModelId: modelId,
      activeModelName: modelName,
      messages: [],
      sessions: [meta, ...state.sessions.filter(s => s.sessionId !== sessionId)],
      isGenerating: false,
      generatingSessionId: null,
    }));
  },

  resumeSession: (sessionMeta, messages) => {
    console.log(`${TAG} resumeSession sessionId=${sessionMeta.sessionId} msgCount=${messages.length}`);
    set({
      activeSessionId: sessionMeta.sessionId,
      activeModelId: sessionMeta.modelId,
      activeModelName: sessionMeta.modelName,
      messages,
      isGenerating: false,
      generatingSessionId: null,
    });
  },

  addUserMessage: (content, media) => {
    console.log(`${TAG} addUserMessage len=${content.length} mediaCount=${media?.length ?? 0}`);
    const msg: ChatMessage = {
      id: genId(),
      role: 'user',
      content,
      media,
      timestamp: Date.now(),
    };
    set(state => {
      const sessionId = state.activeSessionId;
      const updatedSessions = state.sessions.map(s =>
        s.sessionId === sessionId
          ? {...s, lastMessageAt: Date.now(), firstMessage: s.firstMessage ?? content.slice(0, 60)}
          : s,
      );
      return {messages: [...state.messages, msg], sessions: updatedSessions};
    });
    return msg;
  },

  addAssistantPlaceholder: () => {
    console.log(`${TAG} addAssistantPlaceholder (streaming begins)`);
    const msg: ChatMessage = {
      id: genId(),
      role: 'assistant',
      content: '',
      thinkingContent: undefined,
      thinkingExpanded: true,
      timestamp: Date.now(),
      isGenerating: true,
    };
    set(state => ({messages: [...state.messages, msg]}));
    return msg;
  },

  appendToken: (token: string) => {
    // intentionally no per-token log — too spammy; track in finalise instead
    set(state => {
      if (!state.messages.length) return state;
      const msgs = [...state.messages];
      const last = msgs[msgs.length - 1];
      if (last.role !== 'assistant') return state;

      // Accumulate raw text (includes <think> tags)
      const rawContent = last.content + token;

      // Parse thinking content on-the-fly
      const inThink = rawContent.includes('<think>') && !rawContent.includes('</think>');
      const closedThink = rawContent.includes('<think>') && rawContent.includes('</think>');

      let displayContent = rawContent;
      let thinkingContent = last.thinkingContent;

      if (closedThink) {
        const parsed = parseThinkingOutput(rawContent);
        displayContent = parsed.answer;
        thinkingContent = parsed.thinking ?? thinkingContent;
      } else if (inThink) {
        // Still accumulating thinking — show everything after <think> as thinking text
        const thinkStart = rawContent.indexOf('<think>') + 7;
        thinkingContent = rawContent.slice(thinkStart);
        displayContent = '';
      }

      msgs[msgs.length - 1] = {
        ...last,
        content: displayContent,
        thinkingContent,
        isGenerating: true,
      };
      return {messages: msgs};
    });
  },

  finaliseAssistantMessage: (metrics: InferenceMetrics) => {
    console.log(`${TAG} finaliseAssistantMessage prefillMs=${metrics.prefillMs.toFixed(0)} decodeMs=${metrics.decodeMs.toFixed(0)} promptTok=${metrics.promptTokens} decodeTok=${metrics.decodeTokens}`);
    set(state => {
      if (!state.messages.length) return state;
      const msgs = [...state.messages];
      const last = msgs[msgs.length - 1];
      if (last.role !== 'assistant') return state;

      // Calculate speeds
      const prefillSpeed = metrics.promptTokens && metrics.prefillMs
        ? Math.round((metrics.promptTokens / metrics.prefillMs) * 1000)
        : undefined;
      const decodeSpeed = metrics.decodeTokens && metrics.decodeMs
        ? Math.round((metrics.decodeTokens / metrics.decodeMs) * 1000)
        : undefined;

      // Compute thinking duration
      let thinkingDurationSec: number | undefined;
      if (last.thinkingContent) {
        // Approximate: prefill time covers thinking phase
        thinkingDurationSec = Math.round(metrics.prefillMs / 1000);
      }

      msgs[msgs.length - 1] = {
        ...last,
        metrics: {...metrics, prefillSpeed, decodeSpeed},
        thinkingDurationSec,
        isGenerating: false,
      };
      return {messages: msgs, isGenerating: false, generatingSessionId: null};
    });
  },

  cancelGeneration: () => {
    console.log(`${TAG} cancelGeneration`);
    set(state => {
      if (!state.messages.length) return {isGenerating: false, generatingSessionId: null};
      const msgs = [...state.messages];
      const last = msgs[msgs.length - 1];
      if (last.role === 'assistant' && last.isGenerating) {
        msgs[msgs.length - 1] = {...last, isGenerating: false};
      }
      return {messages: msgs, isGenerating: false, generatingSessionId: null};
    });
  },

  setGeneratedImage: (path: string) => {
    set(state => {
      if (!state.messages.length) return state;
      const msgs = [...state.messages];
      const last = msgs[msgs.length - 1];
      if (last.role === 'assistant') {
        msgs[msgs.length - 1] = {...last, generatedImagePath: path, isGenerating: false};
      }
      return {messages: msgs};
    });
  },

  toggleThinking: (messageId: string) => {
    set(state => ({
      messages: state.messages.map(m =>
        m.id === messageId ? {...m, thinkingExpanded: !m.thinkingExpanded} : m,
      ),
    }));
  },

  clearMessages: () => set({messages: []}),

  loadSessions: sessions => set({sessions}),

  removeSession: sessionId =>
    set(state => ({sessions: state.sessions.filter(s => s.sessionId !== sessionId)})),

  setGenerating: (generating, sessionId) =>
    set({isGenerating: generating, generatingSessionId: sessionId ?? null}),
}));
