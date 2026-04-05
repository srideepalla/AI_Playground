/** Shared data types used across stores and components */

export type MessageRole = 'user' | 'assistant';

export interface InferenceMetrics {
  prefillMs: number;
  decodeMs: number;
  promptTokens: number;
  decodeTokens: number;
  prefillSpeed?: number;   // tokens/sec derived
  decodeSpeed?: number;    // tokens/sec derived
}

export interface AttachedMedia {
  type: 'image' | 'video' | 'audio';
  uri: string;
  name?: string;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  /** Chain-of-thought from <think>…</think> (R1 models only) */
  thinkingContent?: string;
  /** Thinking collapsed/expanded state */
  thinkingExpanded?: boolean;
  /** Duration the model spent thinking (seconds) */
  thinkingDurationSec?: number;
  /** Attached images/audio/video */
  media?: AttachedMedia[];
  /** Path to generated image (diffusion/Sana output) */
  generatedImagePath?: string;
  /** Performance metrics from inference */
  metrics?: InferenceMetrics;
  timestamp: number;
  /** True while tokens are streaming in */
  isGenerating?: boolean;
}

export interface ChatSessionMeta {
  sessionId: string;
  modelId: string;
  modelName: string;
  createdAt: number;
  lastMessageAt: number;
  firstMessage?: string;
}

export type DownloadStatus =
  | 'not_started'
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'failed';

export interface ModelInfo {
  id: string;
  name: string;
  description?: string;
  sizeBytes?: number;
  sizeMB?: number;
  tags: string[];
  localPath?: string;
  isDownloaded: boolean;
  downloadStatus: DownloadStatus;
  downloadProgress?: number;   // 0–100
  /** vendor: Qwen, Gemma, Llama, etc. */
  vendor?: string;
  /** modality: llm, vision, audio, diffusion */
  modality?: string;
  configPath?: string;
}

export interface MarketModel extends ModelInfo {
  downloadUrl?: string;
  huggingFaceRepo?: string;
  modelScopeRepo?: string;
  source: 'huggingface' | 'modelscope';
}
