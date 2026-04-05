import React, {useCallback, useEffect} from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  ScrollView,
  Alert,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import MnnAPI from '../bridge/mnn';
import {useModelStore} from '../store/modelStore';
import {MarketModel} from '../store/types';
import LoadingSpinner from '../components/common/LoadingSpinner';
import {Colors} from '../theme/colors';
import {LOCAL_NPU_MODELS} from '../data/localNpuModels';

// ─── Constants ────────────────────────────────────────────────────────────────

// 'NPU' added — routes to NpuModelCard and shows hardware-specific section
const MODALITIES = ['All', 'LLM', 'Vision', 'Audio', 'Diffusion', 'TTS', 'ASR', 'NPU'];
const VENDORS    = ['All', 'Qwen', 'Gemma', 'Llama', 'DeepSeek', 'Phi', 'Baichuan', 'Yi'];

// ─── Filter bar ───────────────────────────────────────────────────────────────

function FilterBar() {
  const {filterModality, filterVendor, filterSearch,
         setFilterModality, setFilterVendor, setFilterSearch} = useModelStore();

  return (
    <View style={filterStyles.container}>
      <View style={filterStyles.searchRow}>
        <Icon name="search" size={18} color={Colors.textHint} style={filterStyles.searchIcon} />
        <TextInput
          style={filterStyles.searchInput}
          value={filterSearch}
          onChangeText={setFilterSearch}
          placeholder="Search models..."
          placeholderTextColor={Colors.textHint}
        />
        {filterSearch ? (
          <TouchableOpacity onPress={() => setFilterSearch('')}>
            <Icon name="close" size={18} color={Colors.textHint} />
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={filterStyles.chips}>
        {MODALITIES.map(m => {
          const active = (m === 'All' && !filterModality) || m === filterModality;
          return (
            <TouchableOpacity
              key={m}
              style={[filterStyles.chip, active && filterStyles.chipActive, m === 'NPU' && filterStyles.chipNpu]}
              onPress={() => setFilterModality(m === 'All' ? null : m)}>
              {m === 'NPU' && (
                <Icon name="memory" size={11} color={active ? '#F59E0B' : Colors.textSecondary} style={{marginRight: 3}} />
              )}
              <Text style={[filterStyles.chipText, active && filterStyles.chipTextActive, m === 'NPU' && filterStyles.chipTextNpu]}>
                {m}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={filterStyles.chips}>
        {VENDORS.map(v => {
          const active = (v === 'All' && !filterVendor) || v === filterVendor;
          return (
            <TouchableOpacity
              key={v}
              style={[filterStyles.chip, active && filterStyles.chipActive]}
              onPress={() => setFilterVendor(v === 'All' ? null : v)}>
              <Text style={[filterStyles.chipText, active && filterStyles.chipTextActive]}>
                {v}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const filterStyles = StyleSheet.create({
  container: {backgroundColor: Colors.background, paddingBottom: 4},
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 10,
    paddingHorizontal: 10,
    height: 38,
    backgroundColor: Colors.surfaceVariant,
    borderRadius: 10,
  },
  searchIcon: {marginRight: 6},
  searchInput: {flex: 1, fontSize: 14, color: Colors.textPrimary},
  chips: {paddingLeft: 10, marginBottom: 4},
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: Colors.surfaceVariant,
    marginRight: 6,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  chipActive: {backgroundColor: Colors.tagBackground, borderColor: Colors.primary},
  chipNpu: {borderColor: '#F59E0B22'},
  chipText: {fontSize: 12, color: Colors.textSecondary},
  chipTextActive: {color: Colors.primary, fontWeight: '600'},
  chipTextNpu: {color: '#B45309'},
});

// ─── NPU Section Banner ───────────────────────────────────────────────────────
// Shown as the FlatList header when the NPU filter is active or NPU models
// are present in the visible list.

function NpuSectionBanner() {
  return (
    <View style={npuBannerStyles.container}>
      <View style={npuBannerStyles.iconWrap}>
        <Icon name="memory" size={20} color="#F59E0B" />
      </View>
      <View style={npuBannerStyles.text}>
        <Text style={npuBannerStyles.title}>Experimental NPU Models</Text>
        <Text style={npuBannerStyles.subtitle}>
          AOT-compiled for Qualcomm Hexagon DSP. Requires matching Snapdragon hardware.
        </Text>
      </View>
    </View>
  );
}

const npuBannerStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 12,
    marginBottom: 6,
    padding: 12,
    backgroundColor: '#FFFBEB',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 10,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {flex: 1},
  title: {fontSize: 13, fontWeight: '700', color: '#92400E', marginBottom: 2},
  subtitle: {fontSize: 11, color: '#B45309', lineHeight: 16},
});

// ─── NPU Model Card ───────────────────────────────────────────────────────────
// Distinctive card for NPU/QNN models — amber border, hardware badge,
// Snapdragon compatibility note. Download flow is identical to regular cards.

function NpuModelCard({model, onAction}: {model: MarketModel; onAction: () => void}) {
  const sizeLabel = model.sizeBytes ? formatFileSize(model.sizeBytes) : null;
  const isDownloading = model.downloadStatus === 'downloading';
  const isDone = model.isDownloaded;
  const progress = model.downloadProgress ?? 0;

  const actionLabel = isDone ? 'Chat' : isDownloading ? 'Pause' : 'Download';
  const actionIcon  = isDone ? 'chat-bubble-outline' : isDownloading ? 'pause' : 'file-download';

  return (
    <View style={npuCardStyles.card}>
      {/* Header row */}
      <View style={npuCardStyles.header}>
        <View style={npuCardStyles.iconWrap}>
          <Icon name="memory" size={22} color="#F59E0B" />
        </View>
        <View style={npuCardStyles.info}>
          <View style={npuCardStyles.nameRow}>
            <Text style={npuCardStyles.name} numberOfLines={1}>{model.name}</Text>
            <View style={npuCardStyles.badge}>
              <Text style={npuCardStyles.badgeText}>NPU</Text>
            </View>
          </View>
          {model.description ? (
            <Text style={npuCardStyles.desc} numberOfLines={2}>{model.description}</Text>
          ) : null}
        </View>
        {sizeLabel ? <Text style={npuCardStyles.size}>{sizeLabel}</Text> : null}
      </View>

      {/* Hardware requirement pill */}
      <View style={npuCardStyles.hwRow}>
        <Icon name="developer-board" size={12} color="#92400E" />
        <Text style={npuCardStyles.hwText}>Snapdragon 8 Elite (SM8750 · V79 required)</Text>
      </View>

      {/* Tags */}
      <View style={npuCardStyles.tags}>
        {model.tags.filter(t => t !== 'QNN').slice(0, 5).map(tag => (
          <View key={tag} style={npuCardStyles.tag}>
            <Text style={npuCardStyles.tagText}>{tag}</Text>
          </View>
        ))}
      </View>

      {/* Download progress */}
      {isDownloading && (
        <View style={npuCardStyles.progressRow}>
          <View style={npuCardStyles.progressTrack}>
            <View style={[npuCardStyles.progressFill, {width: `${progress}%`}]} />
          </View>
          <Text style={npuCardStyles.progressText}>{progress}%</Text>
        </View>
      )}

      {/* Footer */}
      <View style={npuCardStyles.footer}>
        {isDone && (
          <View style={npuCardStyles.doneBadge}>
            <Icon name="check-circle" size={14} color={Colors.success} />
            <Text style={npuCardStyles.doneText}>Downloaded</Text>
          </View>
        )}
        <View style={{flex: 1}} />
        <TouchableOpacity
          style={[npuCardStyles.actionBtn, isDone && npuCardStyles.actionBtnChat]}
          onPress={onAction}
          activeOpacity={0.8}>
          <Icon name={actionIcon} size={15} color="#fff" style={{marginRight: 5}} />
          <Text style={npuCardStyles.actionText}>{actionLabel}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const npuCardStyles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    padding: 14,
    marginHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    elevation: 2,
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  header: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {flex: 1},
  nameRow: {flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3, flexWrap: 'wrap'},
  name: {fontSize: 14, fontWeight: '700', color: '#78350F'},
  badge: {
    backgroundColor: '#F59E0B',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  badgeText: {fontSize: 10, fontWeight: '800', color: '#fff', letterSpacing: 0.5},
  desc: {fontSize: 12, color: '#92400E', lineHeight: 17},
  size: {fontSize: 12, color: '#B45309', marginLeft: 6},
  hwRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  hwText: {fontSize: 11, color: '#92400E', fontWeight: '500'},
  tags: {flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 8},
  tag: {backgroundColor: '#FDE68A', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2},
  tagText: {fontSize: 11, color: '#92400E'},
  progressRow: {flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8},
  progressTrack: {flex: 1, height: 4, backgroundColor: '#FDE68A', borderRadius: 2, overflow: 'hidden'},
  progressFill: {height: '100%', backgroundColor: '#F59E0B', borderRadius: 2},
  progressText: {fontSize: 11, color: '#B45309', minWidth: 32},
  footer: {flexDirection: 'row', alignItems: 'center', marginTop: 10},
  doneBadge: {flexDirection: 'row', alignItems: 'center', gap: 4},
  doneText: {fontSize: 12, color: Colors.success},
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: '#F59E0B',
  },
  actionBtnChat: {backgroundColor: Colors.primary},
  actionText: {color: '#fff', fontSize: 13, fontWeight: '600'},
});

// ─── Standard Model Card ──────────────────────────────────────────────────────

function MarketModelCard({model, onAction}: {model: MarketModel; onAction: () => void}) {
  const sizeLabel = model.sizeBytes ? formatFileSize(model.sizeBytes) : null;
  const isDownloading = model.downloadStatus === 'downloading';
  const isDone = model.isDownloaded;
  const progress = model.downloadProgress ?? 0;

  const actionLabel = isDone ? 'Chat' : isDownloading ? 'Pause' : 'Download';
  const actionIcon = isDone ? 'chat-bubble-outline' : isDownloading ? 'pause' : 'file-download';
  const actionColor = isDone ? Colors.primary : isDownloading ? Colors.warning : Colors.primary;

  return (
    <View style={mCardStyles.card}>
      <View style={mCardStyles.header}>
        <View style={mCardStyles.info}>
          <Text style={mCardStyles.name} numberOfLines={2}>{model.name}</Text>
          {model.description ? (
            <Text style={mCardStyles.desc} numberOfLines={2}>{model.description}</Text>
          ) : null}
        </View>
        {sizeLabel ? <Text style={mCardStyles.size}>{sizeLabel}</Text> : null}
      </View>

      <View style={mCardStyles.tags}>
        {model.tags.slice(0, 5).map(tag => (
          <View key={tag} style={mCardStyles.tag}>
            <Text style={mCardStyles.tagText}>{tag}</Text>
          </View>
        ))}
      </View>

      {isDownloading && (
        <View style={mCardStyles.progressRow}>
          <View style={[mCardStyles.progressTrack]}>
            <View style={[mCardStyles.progressFill, {width: `${progress}%`}]} />
          </View>
          <Text style={mCardStyles.progressText}>{progress}%</Text>
        </View>
      )}

      <View style={mCardStyles.footer}>
        {isDone && (
          <View style={mCardStyles.doneBadge}>
            <Icon name="check-circle" size={14} color={Colors.success} />
            <Text style={mCardStyles.doneText}>Downloaded</Text>
          </View>
        )}
        <View style={{flex: 1}} />
        <TouchableOpacity
          style={[mCardStyles.actionBtn, {backgroundColor: actionColor}]}
          onPress={onAction}
          activeOpacity={0.8}>
          <Icon name={actionIcon} size={15} color="#fff" style={{marginRight: 5}} />
          <Text style={mCardStyles.actionText}>{actionLabel}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const mCardStyles = StyleSheet.create({
  card: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 14,
    marginHorizontal: 12,
    marginBottom: 8,
    elevation: 2,
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  header: {flexDirection: 'row', alignItems: 'flex-start'},
  info: {flex: 1},
  name: {fontSize: 14, fontWeight: '600', color: Colors.textPrimary, marginBottom: 3},
  desc: {fontSize: 12, color: Colors.textSecondary, lineHeight: 18},
  size: {fontSize: 12, color: Colors.textHint, marginLeft: 8},
  tags: {flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 8},
  tag: {backgroundColor: Colors.tagBackground, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2},
  tagText: {fontSize: 11, color: Colors.tagText},
  progressRow: {flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8},
  progressTrack: {flex: 1, height: 4, backgroundColor: Colors.divider, borderRadius: 2, overflow: 'hidden'},
  progressFill: {height: '100%', backgroundColor: Colors.primary, borderRadius: 2},
  progressText: {fontSize: 11, color: Colors.textSecondary, minWidth: 32},
  footer: {flexDirection: 'row', alignItems: 'center', marginTop: 10},
  doneBadge: {flexDirection: 'row', alignItems: 'center', gap: 4},
  doneText: {fontSize: 12, color: Colors.success},
  actionBtn: {flexDirection: 'row', alignItems: 'center', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7},
  actionText: {color: '#fff', fontSize: 13, fontWeight: '600'},
});

// ─── Source switcher ──────────────────────────────────────────────────────────

function SourceSwitcher() {
  const {marketSource, setMarketSource} = useModelStore();
  return (
    <View style={srcStyles.row}>
      {(['huggingface', 'modelscope'] as const).map(src => (
        <TouchableOpacity
          key={src}
          style={[srcStyles.btn, marketSource === src && srcStyles.btnActive]}
          onPress={() => setMarketSource(src)}>
          <Text style={[srcStyles.text, marketSource === src && srcStyles.textActive]}>
            {src === 'huggingface' ? 'HuggingFace' : 'ModelScope'}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const srcStyles = StyleSheet.create({
  row: {flexDirection: 'row', padding: 8, gap: 8},
  btn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Colors.surfaceVariant,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  btnActive: {backgroundColor: Colors.tagBackground, borderColor: Colors.primary},
  text: {fontSize: 13, color: Colors.textSecondary},
  textActive: {color: Colors.primary, fontWeight: '600'},
});

// ─── Market JSON parser ───────────────────────────────────────────────────────

const MARKET_URL = 'https://meta.alicdn.com/data/mnn/apis/model_market.json';

/** Matches MNN Chat's FileUtils.formatFileSize — bytes → "X.XX GB" / "X.XX MB" */
function formatFileSize(bytes: number): string {
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;
  const kb = 1024;
  if (bytes >= gb) {return `${(bytes / gb).toFixed(2)} GB`;}
  if (bytes >= mb) {return `${(bytes / mb).toFixed(2)} MB`;}
  if (bytes >= kb) {return `${(bytes / kb).toFixed(2)} KB`;}
  return `${bytes} B`;
}

/**
 * Maps market JSON tags to a modality string used by the filter bar.
 * 'NPU' modality is returned when the model's tags include 'NPU' — this
 * routes it to NpuModelCard and the hardware-specific section.
 */
function inferModality(tags: string[]): string {
  if (tags.some(t => t === 'NPU'))       return 'NPU';
  if (tags.some(t => t === 'ImageGen'))  return 'Diffusion';
  if (tags.some(t => t === 'AudioGen'))  return 'TTS';
  if (tags.some(t => t === 'Audio'))     return 'Audio';
  if (tags.some(t => t === 'Vision' || t === 'Video')) return 'Vision';
  return 'LLM';
}

function parseMarketModels(raw: any[]): any[] {
  return raw.map((item: any) => {
    const tags: string[] = [...(item.tags ?? []), ...(item.extra_tags ?? [])];
    const modality = inferModality(item.tags ?? []);
    // NOTE: `size_gb` in the JSON is model parameter count in billions (e.g. 3.0 = 3B params),
    // NOT file size. Actual file size in bytes is `file_size`.
    const sizeBytes: number = item.file_size ?? 0;
    const sources = item.sources ?? {};
    return {
      id: item.modelName,
      name: item.modelName,
      description: item.description ?? '',
      vendor: item.vendor ?? '',
      tags,
      modality,
      sizeBytes,
      isDownloaded: false,
      downloadStatus: 'not_started',
      source: 'huggingface',
      huggingFaceRepo: sources.HuggingFace ?? '',
      modelScopeRepo: sources.ModelScope ?? '',
    };
  });
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

/** Build the source-prefixed model ID the download manager expects */
function buildDownloadId(model: MarketModel, source: 'huggingface' | 'modelscope'): string {
  if (source === 'modelscope' && model.modelScopeRepo) {
    return `ModelScope/${model.modelScopeRepo}`;
  }
  return `HuggingFace/${model.huggingFaceRepo}`;
}

export default function ModelMarketScreen() {
  const navigation = useNavigation<any>();
  const {filteredMarketModels, updateDownloadStatus, markDownloaded, isLoadingMarket, marketError, marketSource, filterModality} =
    useModelStore();

  // ── Download event subscriptions ──────────────────────────────────────────

  useEffect(() => {
    console.log('[MARKET] subscribing to download events');

    // Always read fresh state inside callbacks — don't capture stale snapshot
    function findModel(modelId: string) {
      return useModelStore.getState().marketModels.find(
        m =>
          `HuggingFace/${m.huggingFaceRepo}` === modelId ||
          `ModelScope/${m.modelScopeRepo}` === modelId,
      );
    }

    const subStart = MnnAPI.onModelDownloadStart(ev => {
      console.log(`[MARKET] native onDownloadStart id="${ev.modelId}"`);
    });

    const subProgress = MnnAPI.onModelDownloadProgress(ev => {
      console.log(`[MARKET] native progress id="${ev.modelId}" ${ev.progress}% ${ev.speedInfo} stage=${ev.stage}`);
      const match = findModel(ev.modelId);
      if (match) {
        useModelStore.getState().updateDownloadStatus(match.id, 'downloading', ev.progress);
      } else {
        console.warn(`[MARKET] progress: no market model found for id="${ev.modelId}"`);
      }
    });

    const subFinished = MnnAPI.onModelDownloadFinished(ev => {
      console.log(`[MARKET] native finished id="${ev.modelId}" localPath="${ev.localPath}"`);
      const match = findModel(ev.modelId);
      if (match) {
        useModelStore.getState().markDownloaded(match.id, ev.localPath);
        Alert.alert('Download Complete', `${match.name} is ready to use.`);
      } else {
        console.warn(`[MARKET] finished: no market model found for id="${ev.modelId}"`);
      }
    });

    const subFailed = MnnAPI.onModelDownloadFailed(ev => {
      console.error(`[MARKET] native FAILED id="${ev.modelId}" error="${ev.error}"`);
      const match = findModel(ev.modelId);
      if (match) {
        useModelStore.getState().updateDownloadStatus(match.id, 'failed');
        Alert.alert('Download Failed', `${match.name}: ${ev.error}`);
      } else {
        Alert.alert('Download Failed', `${ev.modelId}: ${ev.error}`);
      }
    });

    const subPaused = MnnAPI.onModelDownloadPaused(ev => {
      console.log(`[MARKET] native paused id="${ev.modelId}"`);
      const match = findModel(ev.modelId);
      if (match) {
        useModelStore.getState().updateDownloadStatus(match.id, 'paused');
      }
    });

    return () => {
      console.log('[MARKET] unsubscribing download events');
      subStart.remove();
      subProgress.remove();
      subFinished.remove();
      subFailed.remove();
      subPaused.remove();
    };
  }, []);

  // ── Market JSON fetch ──────────────────────────────────────────────────────

  useEffect(() => {
    const store = useModelStore.getState();
    if (store.marketModels.length > 0) {
      console.log(`[MARKET] already loaded ${store.marketModels.length} models — skipping fetch`);
      return;
    }
    console.log(`[MARKET] fetching model market from ${MARKET_URL}`);
    store.setLoadingMarket(true);
    store.setMarketError(null);
    fetch(MARKET_URL)
      .then(r => {
        console.log(`[MARKET] HTTP ${r.status} ${r.ok ? 'OK' : 'FAIL'}`);
        return r.json();
      })
      .then(data => {
        const raw = data.models ?? [];
        console.log(`[MARKET] JSON parsed — ${raw.length} raw remote models, version=${data.version}`);
        const parsed = parseMarketModels(raw);

        // Prepend our local NPU models so they always appear first regardless
        // of what the remote market returns. Dedup by model id to be safe on re-render.
        const remoteIds = new Set(parsed.map((m: MarketModel) => m.id));
        const uniqueNpu = LOCAL_NPU_MODELS.filter(m => !remoteIds.has(m.id));
        const merged = [...uniqueNpu, ...parsed];

        console.log(`[MARKET] merged ${merged.length} models (${uniqueNpu.length} local NPU + ${parsed.length} remote)`);
        store.setMarketModels(merged);
      })
      .catch((e: any) => {
        console.error(`[MARKET] remote fetch FAILED — injecting local NPU models only:`, e?.message ?? e);
        // Even if remote market is unreachable, local NPU models must be available
        store.setMarketModels([...LOCAL_NPU_MODELS]);
        store.setMarketError('Remote market unavailable. Showing local models only.');
      })
      .finally(() => { store.setLoadingMarket(false); console.log('[MARKET] fetch complete'); });
  }, []);

  // ── Action handler (shared by both card types) ─────────────────────────────

  const handleAction = useCallback(
    async (model: MarketModel) => {
      if (model.isDownloaded) {
        const localPath = model.localPath ?? '';
        navigation.navigate('Chat', {
          modelId: model.id,
          modelName: model.name,
          configPath: `${localPath}/config.json`,
        });
        return;
      }

      const downloadId = buildDownloadId(model, marketSource);

      if (model.downloadStatus === 'downloading') {
        console.log(`[MARKET] pause download ${model.name} id="${downloadId}"`);
        updateDownloadStatus(model.id, 'paused');
        await MnnAPI.pauseModelDownload(downloadId).catch(e =>
          console.error('[MARKET] pause failed:', e?.message),
        );
        return;
      }

      // NPU models are only on HuggingFace — no ModelScope mirror
      if (model.modality === 'NPU' && marketSource === 'modelscope') {
        Alert.alert(
          'NPU Model — HuggingFace Only',
          `${model.name} is a custom hardware build not mirrored on ModelScope.\n\nSwitch the source to HuggingFace to download it.`,
          [{text: 'OK'}],
        );
        return;
      }

      // Validate repo exists for the chosen source
      if (marketSource === 'modelscope' && !model.modelScopeRepo) {
        Alert.alert('Not Available', `${model.name} is not available on ModelScope. Switch to HuggingFace.`);
        return;
      }
      if (marketSource === 'huggingface' && !model.huggingFaceRepo) {
        Alert.alert('Not Available', `${model.name} is not available on HuggingFace. Switch to ModelScope.`);
        return;
      }

      console.log(`[MARKET] start download ${model.name} source=${marketSource} id="${downloadId}"`);
      updateDownloadStatus(model.id, 'downloading', 0);

      // Warn if no progress after 35s
      const modelId = model.id;
      const noProgressTimer = setTimeout(() => {
        const current = useModelStore.getState().marketModels.find(m => m.id === modelId);
        if (current?.downloadStatus === 'downloading' && (current?.downloadProgress ?? 0) === 0) {
          console.warn(`[MARKET] no progress after 35s for "${model.name}"`);
          Alert.alert(
            'Download Stuck',
            `No progress for "${model.name}" after 35 seconds.\n\nHuggingFace may be unreachable. Check your connection.`,
            [{text: 'OK', onPress: () => useModelStore.getState().updateDownloadStatus(modelId, 'failed')}],
          );
        }
      }, 35000);

      await MnnAPI.downloadModel(downloadId).catch(e => {
        clearTimeout(noProgressTimer);
        console.error('[MARKET] downloadModel call failed:', e?.message);
        updateDownloadStatus(model.id, 'failed');
        Alert.alert('Download Failed', e?.message ?? 'Unknown error');
      });
    },
    [updateDownloadStatus, marketSource, navigation],
  );

  // ── Render ─────────────────────────────────────────────────────────────────

  const models = filteredMarketModels();
  const showNpuBanner = filterModality === 'NPU' || models.some(m => m.modality === 'NPU');

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.toolbar}>
        <Text style={styles.title}>Model Market</Text>
        <SourceSwitcher />
      </View>

      <FilterBar />

      {isLoadingMarket ? (
        <View style={styles.center}><LoadingSpinner /></View>
      ) : (
        <FlatList
          data={models}
          keyExtractor={item => item.id}
          renderItem={({item}) =>
            item.modality === 'NPU'
              ? <NpuModelCard  model={item} onAction={() => handleAction(item)} />
              : <MarketModelCard model={item} onAction={() => handleAction(item)} />
          }
          ListHeaderComponent={showNpuBanner ? <NpuSectionBanner /> : null}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            marketError ? (
              <View style={styles.center}>
                <Icon name="error-outline" size={40} color={Colors.error} />
                <Text style={styles.errorText}>{marketError}</Text>
              </View>
            ) : (
              <View style={styles.center}>
                <Icon name="cloud-download" size={48} color={Colors.textHint} />
                <Text style={styles.emptyText}>No models found</Text>
              </View>
            )
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.background},
  toolbar: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
    paddingTop: 12,
    paddingHorizontal: 16,
  },
  title: {fontSize: 20, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4},
  list: {paddingTop: 8, paddingBottom: 80},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: 60},
  errorText: {fontSize: 14, color: Colors.error, textAlign: 'center'},
  emptyText: {fontSize: 14, color: Colors.textHint},
});
