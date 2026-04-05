import {create} from 'zustand';
import {ModelInfo, MarketModel, DownloadStatus} from './types';

const TAG = '[MODEL-STORE]';

interface ModelState {
  /** Models already downloaded on device */
  localModels: ModelInfo[];

  /** Models available from the market */
  marketModels: MarketModel[];

  /** Currently selected market source */
  marketSource: 'huggingface' | 'modelscope';

  /** Market filter state */
  filterModality: string | null;
  filterVendor: string | null;
  filterSearch: string;

  isLoadingLocal: boolean;
  isLoadingMarket: boolean;
  marketError: string | null;
}

interface ModelActions {
  setLocalModels: (models: ModelInfo[]) => void;
  addLocalModel: (model: ModelInfo) => void;
  removeLocalModel: (modelId: string) => void;

  setMarketModels: (models: MarketModel[]) => void;
  setMarketSource: (source: 'huggingface' | 'modelscope') => void;

  updateDownloadStatus: (modelId: string, status: DownloadStatus, progress?: number) => void;
  markDownloaded: (modelId: string, localPath: string) => void;

  setFilterModality: (modality: string | null) => void;
  setFilterVendor: (vendor: string | null) => void;
  setFilterSearch: (query: string) => void;
  clearFilters: () => void;

  setLoadingLocal: (v: boolean) => void;
  setLoadingMarket: (v: boolean) => void;
  setMarketError: (err: string | null) => void;

  /** Filtered market models based on current filter state */
  filteredMarketModels: () => MarketModel[];
}

export const useModelStore = create<ModelState & ModelActions>((set, get) => ({
  localModels: [],
  marketModels: [],
  marketSource: 'modelscope',
  filterModality: null,
  filterVendor: null,
  filterSearch: '',
  isLoadingLocal: false,
  isLoadingMarket: false,
  marketError: null,

  setLocalModels: models => {
    console.log(`${TAG} setLocalModels count=${models.length}`, models.map(m => m.name));
    set({localModels: models});
  },

  addLocalModel: model => {
    console.log(`${TAG} addLocalModel id="${model.id}" name="${model.name}"`);
    set(state => ({
      localModels: [model, ...state.localModels.filter(m => m.id !== model.id)],
    }));
  },

  removeLocalModel: modelId => {
    console.log(`${TAG} removeLocalModel id="${modelId}"`);
    set(state => ({localModels: state.localModels.filter(m => m.id !== modelId)}));
  },

  setMarketModels: models => {
    console.log(`${TAG} setMarketModels count=${models.length} sample=`, models.slice(0, 3).map(m => m.name));
    set({marketModels: models});
  },

  setMarketSource: source => set({marketSource: source}),

  updateDownloadStatus: (modelId, status, progress) => {
    console.log(`${TAG} updateDownloadStatus id="${modelId}" status=${status} progress=${progress ?? '-'}`);
    return set(state => ({
      marketModels: state.marketModels.map(m =>
        m.id === modelId
          ? {
              ...m,
              downloadStatus: status,
              downloadProgress: progress ?? m.downloadProgress,
            }
          : m,
      ),
      localModels: state.localModels.map(m =>
        m.id === modelId
          ? {
              ...m,
              downloadStatus: status,
              downloadProgress: progress ?? m.downloadProgress,
            }
          : m,
      ),
    }));
  },

  markDownloaded: (modelId, localPath) =>
    set(state => {
      const marketModel = state.marketModels.find(m => m.id === modelId);
      const localModel: ModelInfo = {
        ...(marketModel ?? {id: modelId, name: modelId, tags: [], isDownloaded: true, downloadStatus: 'completed'}),
        isDownloaded: true,
        downloadStatus: 'completed',
        downloadProgress: 100,
        localPath,
        configPath: `${localPath}/config.json`,
      };
      return {
        marketModels: state.marketModels.map(m =>
          m.id === modelId
            ? {...m, isDownloaded: true, downloadStatus: 'completed', downloadProgress: 100, localPath}
            : m,
        ),
        localModels: [localModel, ...state.localModels.filter(m => m.id !== modelId)],
      };
    }),

  setFilterModality: modality => set({filterModality: modality}),
  setFilterVendor: vendor => set({filterVendor: vendor}),
  setFilterSearch: query => set({filterSearch: query}),
  clearFilters: () => set({filterModality: null, filterVendor: null, filterSearch: ''}),

  setLoadingLocal: v => set({isLoadingLocal: v}),
  setLoadingMarket: v => set({isLoadingMarket: v}),
  setMarketError: err => set({marketError: err}),

  filteredMarketModels: () => {
    const {marketModels, filterModality, filterVendor, filterSearch} = get();
    return marketModels.filter(m => {
      if (filterModality && m.modality !== filterModality) return false;
      if (filterVendor && m.vendor !== filterVendor) return false;
      if (filterSearch) {
        const q = filterSearch.toLowerCase();
        if (!m.name.toLowerCase().includes(q) && !m.description?.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  },
}));
