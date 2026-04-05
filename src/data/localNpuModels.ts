/**
 * localNpuModels.ts
 *
 * Static market entries for custom hardware-specific models that are NOT
 * listed in the remote Alibaba market JSON (meta.alicdn.com/…/model_market.json).
 *
 * These are injected into the market model list at load time — they behave
 * identically to remote-fetched models: same download flow, same chat navigation,
 * same MnnAPI.downloadModel() path.
 *
 * NAMING RULE: modelId / huggingFaceRepo last-segment determine the on-disk
 * folder name. The Kotlin QNN detection in MnnLlmModule uses the embedded
 * backend_type in config.json (not the folder name) so the folder does not
 * need to contain "qnn" — but the "QNN" tag on the model object DOES matter
 * for UI display (NPU badge, hardware warning, etc.).
 */

import {MarketModel} from '../store/types';

/** 1.94 GB expressed in bytes (binary: 1.94 × 1024³) */
const FILE_SIZE_QWEN3B_NPU = 2_083_059_138;

/**
 * Qwen 3B — AOT-compiled static graph for Snapdragon 8 Elite / Hexagon V79 NPU.
 * Hosted at: https://huggingface.co/srideepchand/LocalAI-Qwen3B-NPU
 * Total repo size: ~1.94 GB
 *
 * Verified file manifest (as of 2026-04-05):
 *
 *   REQUIRED FOR INFERENCE (all 5 must be present after download):
 *   llm.mnn           626 kB   — AOT-compiled V79 NPU static graph (XET/LFS)
 *   llm.mnn.weight    1.93 GB  — Quantized weights (XET/LFS, primary DL time)
 *   tokenizer.mtok    4.1  MB  — MNN tokenizer vocabulary (XET/LFS)
 *   config.json       502  B   — MNN session config. MUST contain "backend_type": 14
 *                                for automatic NPU detection in MnnLlmModule.kt.
 *   llm_config.json   2.98 kB  — LLM architecture config (layers, hidden size, etc.)
 *
 *   ALSO PRESENT (downloaded automatically, not directly used at inference time):
 *   llm.mnn.json      1.26 MB  — Human-readable JSON export of the .mnn graph
 *   export_args.json  1.09 kB  — AOT compilation arguments (metadata)
 *   .gitattributes    1.67 kB  — Git LFS / XET pointer config (not downloaded)
 *
 * ⚠️  VERIFY: Open config.json in the HF repo and confirm it contains
 *     "backend_type": 14  (or "backend_type": "14").
 *     Without this, MnnLlmModule.kt's auto-detection will not fire and the
 *     model will fall back to CPU unless the user manually selects Backend 14
 *     in the app's Advanced settings before loading.
 *
 * Only compatible with Snapdragon 8 Elite (SM8750) and above.
 * On any other SOC, MNN will throw a backend init error at model load time.
 */
export const QWEN3B_NPU_QNN: MarketModel = {
  id:              'Qwen3B-NPU-QNN',
  name:            'Qwen3B-NPU-QNN',
  description:     'Qwen 3B AOT-compiled for Snapdragon 8 Elite (V79 NPU). On-device inference with zero cloud dependency. Requires SM8750 hardware.',
  vendor:          'Qwen',
  // 'NPU' modality so the NPU filter shows it; 'Think' because it is a reasoning model
  tags:            ['Think', 'NPU', 'QNN'],
  modality:        'NPU',
  // size_gb = 3.0  (parameter count in billions — NOT download size)
  // file_size = actual bytes on disk
  sizeBytes:       FILE_SIZE_QWEN3B_NPU,
  isDownloaded:    false,
  downloadStatus:  'not_started',
  source:          'huggingface',
  // Only HuggingFace — no ModelScope mirror for this custom build
  huggingFaceRepo: 'srideepchand/LocalAI-Qwen3B-NPU',
  modelScopeRepo:  '',
};

/**
 * All custom local NPU models.
 * Prepended to the remote market list in ModelMarketScreen so they always
 * appear at the top and survive re-fetches without duplication guards.
 */
export const LOCAL_NPU_MODELS: MarketModel[] = [QWEN3B_NPU_QNN];
