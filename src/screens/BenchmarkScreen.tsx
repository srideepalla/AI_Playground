import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialIcons';
import MnnAPI, {BenchmarkResult, Backend} from '../bridge/mnn';
import {useModelStore} from '../store/modelStore';
import {ModelInfo} from '../store/types';
import LoadingSpinner from '../components/common/LoadingSpinner';
import {Colors} from '../theme/colors';

type BenchState = 'ready' | 'running' | 'completed';

// ─── Model Selector ───────────────────────────────────────────────────────────

function ModelSelector({
  selected,
  onSelect,
}: {
  selected: ModelInfo | null;
  onSelect: (m: ModelInfo) => void;
}) {
  const allLocalModels = useModelStore(s => s.localModels);
  const localModels = useMemo(
    () => allLocalModels.filter(m => !m.tags.some(t => t.toLowerCase().includes('diffusion'))),
    [allLocalModels],
  );
  const [open, setOpen] = useState(false);

  if (localModels.length === 0) {
    return (
      <View style={selectorStyles.empty}>
        <Icon name="storage" size={20} color={Colors.textHint} />
        <Text style={selectorStyles.emptyText}>No models available — download a model first.</Text>
      </View>
    );
  }

  return (
    <View style={selectorStyles.container}>
      <TouchableOpacity
        style={selectorStyles.trigger}
        onPress={() => setOpen(v => !v)}
        activeOpacity={0.8}>
        <View style={selectorStyles.triggerContent}>
          <Text style={selectorStyles.triggerLabel}>Model</Text>
          <Text style={selectorStyles.triggerText} numberOfLines={1}>
            {selected?.name ?? 'Select a model'}
          </Text>
        </View>
        <Icon
          name={open ? 'expand-less' : 'expand-more'}
          size={22}
          color={Colors.primary}
        />
      </TouchableOpacity>
      {open &&
        localModels.map(m => (
          <TouchableOpacity
            key={m.id}
            style={[selectorStyles.option, selected?.id === m.id && selectorStyles.optionSelected]}
            onPress={() => {
              onSelect(m);
              setOpen(false);
            }}>
            <Text
              style={[
                selectorStyles.optionText,
                selected?.id === m.id && selectorStyles.optionTextSelected,
              ]}>
              {m.name}
            </Text>
            {selected?.id === m.id && (
              <Icon name="check" size={16} color={Colors.primary} />
            )}
          </TouchableOpacity>
        ))}
    </View>
  );
}

const selectorStyles = StyleSheet.create({
  container: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    marginBottom: 12,
    overflow: 'hidden',
    elevation: 1,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  triggerContent: {flex: 1},
  triggerLabel: {fontSize: 11, color: Colors.textHint, marginBottom: 2},
  triggerText: {fontSize: 14, fontWeight: '600', color: Colors.textPrimary},
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.divider,
  },
  optionSelected: {backgroundColor: Colors.tagBackground},
  optionText: {flex: 1, fontSize: 13, color: Colors.textPrimary},
  optionTextSelected: {color: Colors.primary, fontWeight: '600'},
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 14,
    backgroundColor: Colors.card,
    borderRadius: 12,
    marginBottom: 12,
  },
  emptyText: {flex: 1, fontSize: 13, color: Colors.textHint},
});

// ─── Config chips ─────────────────────────────────────────────────────────────

function ConfigChips({
  label,
  options,
  value,
  onSelect,
  disabled,
}: {
  label: string;
  options: {label: string; value: number | string}[];
  value: number | string;
  onSelect: (v: number | string) => void;
  disabled?: boolean;
}) {
  return (
    <View style={configStyles.row}>
      <Text style={configStyles.label}>{label}</Text>
      <View style={configStyles.chips}>
        {options.map(opt => (
          <TouchableOpacity
            key={String(opt.value)}
            style={[configStyles.chip, value === opt.value && configStyles.chipActive]}
            onPress={() => !disabled && onSelect(opt.value)}
            disabled={disabled}
            activeOpacity={0.7}>
            <Text
              style={[
                configStyles.chipText,
                value === opt.value && configStyles.chipTextActive,
              ]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const configStyles = StyleSheet.create({
  row: {marginBottom: 12},
  label: {fontSize: 12, color: Colors.textSecondary, marginBottom: 6, fontWeight: '500'},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: Colors.surfaceVariant,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  chipActive: {backgroundColor: Colors.tagBackground, borderColor: Colors.primary},
  chipText: {fontSize: 13, color: Colors.textSecondary},
  chipTextActive: {color: Colors.primary, fontWeight: '600'},
});

// ─── Progress card ────────────────────────────────────────────────────────────

interface ProgressState {
  status: string;
  iteration: number;
  total: number;
  percent: number;
}

function ProgressCard({progress}: {progress: ProgressState}) {
  // Detect phase from status string
  const phase = useMemo(() => {
    const s = progress.status.toLowerCase();
    if (s.includes('initializ') || s.includes('loading')) {return 'INITIALIZING';}
    if (s.includes('warm')) {return 'WARMING_UP';}
    if (s.includes('running') || s.includes('test') || progress.iteration > 0) {return 'RUNNING_TEST';}
    if (s.includes('complet') || s.includes('process')) {return 'PROCESSING';}
    return 'INITIALIZING';
  }, [progress.status, progress.iteration]);

  const phaseLabel = {
    INITIALIZING: 'Initializing',
    WARMING_UP: 'Warming up',
    RUNNING_TEST: 'Running test',
    PROCESSING: 'Processing results',
  }[phase];

  return (
    <View style={progStyles.card}>
      <View style={progStyles.header}>
        <LoadingSpinner size={20} />
        <Text style={progStyles.phase}>{phaseLabel}…</Text>
        <Text style={progStyles.percent}>{progress.percent}%</Text>
      </View>

      {/* Progress bar */}
      <View style={progStyles.track}>
        <View style={[progStyles.fill, {width: `${Math.max(2, progress.percent)}%`}]} />
      </View>

      {/* Status message */}
      {progress.status ? (
        <Text style={progStyles.status} numberOfLines={2}>{progress.status}</Text>
      ) : null}

      {/* Iteration info */}
      {progress.total > 0 ? (
        <Text style={progStyles.iter}>
          Test {progress.iteration} / {progress.total}
        </Text>
      ) : null}
    </View>
  );
}

const progStyles = StyleSheet.create({
  card: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 16,
    marginTop: 4,
    marginBottom: 12,
    elevation: 1,
  },
  header: {flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10},
  phase: {flex: 1, fontSize: 14, fontWeight: '600', color: Colors.textPrimary},
  percent: {fontSize: 13, color: Colors.primary, fontWeight: '600'},
  track: {
    height: 5,
    backgroundColor: Colors.divider,
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 8,
  },
  fill: {height: '100%', backgroundColor: Colors.primary, borderRadius: 3},
  status: {fontSize: 12, color: Colors.textSecondary, marginTop: 4},
  iter: {fontSize: 12, color: Colors.textHint, marginTop: 3},
});

// ─── Results card ─────────────────────────────────────────────────────────────

function ResultsCard({result}: {result: BenchmarkResult}) {
  return (
    <View style={resStyles.card}>
      <View style={resStyles.titleRow}>
        <Icon name="check-circle" size={18} color={Colors.success} />
        <Text style={resStyles.title} numberOfLines={2}>{result.modelName}</Text>
      </View>
      <Text style={resStyles.backend}>Backend: {result.backend}</Text>

      {/* Main speed metrics */}
      <View style={resStyles.speedRow}>
        <View style={[resStyles.speedBox, {borderColor: Colors.primary}]}>
          <Text style={[resStyles.speedValue, {color: Colors.primary}]}>
            {result.prefillSpeed.toFixed(1)}
          </Text>
          <Text style={resStyles.speedUnit}>tok/s</Text>
          <Text style={resStyles.speedLabel}>Prefill</Text>
        </View>
        <View style={[resStyles.speedBox, {borderColor: Colors.success}]}>
          <Text style={[resStyles.speedValue, {color: Colors.success}]}>
            {result.decodeSpeed.toFixed(1)}
          </Text>
          <Text style={resStyles.speedUnit}>tok/s</Text>
          <Text style={resStyles.speedLabel}>Decode</Text>
        </View>
      </View>

      {/* Secondary metrics */}
      <View style={resStyles.grid}>
        <View style={resStyles.metric}>
          <Text style={resStyles.metricValue}>{result.prefillTimeMs.toFixed(0)}ms</Text>
          <Text style={resStyles.metricLabel}>Prefill latency</Text>
        </View>
        <View style={resStyles.metric}>
          <Text style={resStyles.metricValue}>{result.decodeTimeMs.toFixed(0)}ms</Text>
          <Text style={resStyles.metricLabel}>Decode latency</Text>
        </View>
        <View style={resStyles.metric}>
          <Text style={resStyles.metricValue}>{result.peakMemoryMB.toFixed(0)} MB</Text>
          <Text style={resStyles.metricLabel}>Peak memory</Text>
        </View>
      </View>
    </View>
  );
}

const resStyles = StyleSheet.create({
  card: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 16,
    marginTop: 4,
    marginBottom: 12,
    elevation: 1,
  },
  titleRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 4},
  title: {flex: 1, fontSize: 14, fontWeight: '700', color: Colors.textPrimary},
  backend: {fontSize: 12, color: Colors.textSecondary, marginBottom: 14},
  speedRow: {flexDirection: 'row', gap: 10, marginBottom: 12},
  speedBox: {
    flex: 1,
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    backgroundColor: Colors.background,
  },
  speedValue: {fontSize: 28, fontWeight: '800', lineHeight: 34},
  speedUnit: {fontSize: 11, color: Colors.textSecondary},
  speedLabel: {fontSize: 12, color: Colors.textSecondary, marginTop: 2, fontWeight: '600'},
  grid: {flexDirection: 'row', gap: 8},
  metric: {
    flex: 1,
    backgroundColor: Colors.surfaceVariant,
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
  },
  metricValue: {fontSize: 15, fontWeight: '700', color: Colors.textPrimary},
  metricLabel: {fontSize: 10, color: Colors.textHint, marginTop: 2, textAlign: 'center'},
});

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function BenchmarkScreen() {
  const allLocalModels = useModelStore(s => s.localModels);
  const localModels = useMemo(
    () => allLocalModels.filter(m => !m.tags.some(t => t.toLowerCase().includes('diffusion'))),
    [allLocalModels],
  );

  const [selectedModel, setSelectedModel] = useState<ModelInfo | null>(null);
  const [backend, setBackend] = useState<number>(Backend.OpenCL);
  const [nPrompt, setNPrompt] = useState(64);
  const [nGenerate, setNGenerate] = useState(128);
  const [nRepeat, setNRepeat] = useState(3);
  const [state, setState] = useState<BenchState>('ready');
  const [progress, setProgress] = useState<ProgressState>({
    status: '',
    iteration: 0,
    total: 0,
    percent: 0,
  });
  const [result, setResult] = useState<BenchmarkResult | null>(null);

  const progressSub = useRef<any>(null);

  // Auto-select first available model
  useEffect(() => {
    if (!selectedModel && localModels.length > 0) {
      setSelectedModel(localModels[0]);
    }
  }, [localModels, selectedModel]);

  const handleStart = useCallback(async () => {
    if (!selectedModel?.localPath) {
      Alert.alert('Select Model', 'Please select a downloaded model first.');
      return;
    }
    const backendType =
      backend === Backend.OpenCL ? 'opencl' :
      backend === Backend.CPU ? 'cpu' :
      backend === Backend.Vulkan ? 'vulkan' : 'cpu';

    const params = {
      backend,
      backendType,
      threads: 4,
      useMmap: true,
      precision: 2,
      nPrompt,
      nGenerate,
      nRepeat,
    };
    console.log(`[BENCHMARK] start model="${selectedModel.name}"`, JSON.stringify(params));
    setState('running');
    setResult(null);
    setProgress({status: 'Loading model…', iteration: 0, total: 0, percent: 0});

    progressSub.current = MnnAPI.onBenchmarkProgress(ev => {
      setProgress({
        status: ev.status,
        iteration: ev.iteration,
        total: ev.totalIterations,
        percent: Math.min(100, ev.progress),
      });
    });

    try {
      const res = await MnnAPI.runBenchmark(selectedModel.localPath, params);
      console.log(`[BENCHMARK] done prefill=${res.prefillSpeed.toFixed(1)} decode=${res.decodeSpeed.toFixed(1)} tok/s`);
      setResult(res);
      setState('completed');
    } catch (e: any) {
      console.error('[BENCHMARK] FAILED:', e?.message ?? e);
      Alert.alert('Benchmark Failed', e?.message ?? 'Unknown error');
      setState('ready');
    } finally {
      progressSub.current?.remove();
      progressSub.current = null;
    }
  }, [selectedModel, backend, nPrompt, nGenerate, nRepeat]);

  const handleStop = useCallback(() => {
    console.log('[BENCHMARK] stop requested');
    MnnAPI.stopBenchmark();
    progressSub.current?.remove();
    progressSub.current = null;
    setState('ready');
    setProgress({status: '', iteration: 0, total: 0, percent: 0});
  }, []);

  const isRunning = state === 'running';
  const isCompleted = state === 'completed';
  const hasModel = !!selectedModel;

  const buttonLabel = isRunning ? 'Stop Test' : isCompleted ? 'Restart Test' : 'Start Test';
  const buttonAction = isRunning ? handleStop : handleStart;
  const buttonDisabled = !hasModel;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.toolbar}>
        <Text style={styles.title}>Benchmark</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Model selector */}
        <ModelSelector selected={selectedModel} onSelect={setSelectedModel} />

        {/* Config — disabled while running */}
        <ConfigChips
          label="Backend"
          options={[
            {label: 'OpenCL', value: Backend.OpenCL},
            {label: 'CPU', value: Backend.CPU},
            {label: 'Vulkan', value: Backend.Vulkan},
          ]}
          value={backend}
          onSelect={v => setBackend(v as number)}
          disabled={isRunning}
        />
        <ConfigChips
          label="Prompt Tokens (PP)"
          options={[64, 128, 256, 512].map(n => ({label: String(n), value: n}))}
          value={nPrompt}
          onSelect={v => setNPrompt(v as number)}
          disabled={isRunning}
        />
        <ConfigChips
          label="Generate Tokens (TG)"
          options={[64, 128, 256, 512].map(n => ({label: String(n), value: n}))}
          value={nGenerate}
          onSelect={v => setNGenerate(v as number)}
          disabled={isRunning}
        />
        <ConfigChips
          label="Iterations"
          options={[1, 3, 5].map(n => ({label: String(n), value: n}))}
          value={nRepeat}
          onSelect={v => setNRepeat(v as number)}
          disabled={isRunning}
        />

        {/* Start / Stop button */}
        <TouchableOpacity
          style={[
            styles.startBtn,
            isRunning && styles.stopBtn,
            buttonDisabled && styles.startBtnDisabled,
          ]}
          onPress={buttonAction}
          disabled={buttonDisabled}
          activeOpacity={0.8}>
          {isRunning ? (
            <Icon name="stop" size={20} color="#fff" style={{marginRight: 6}} />
          ) : (
            <Icon name="play-arrow" size={20} color="#fff" style={{marginRight: 6}} />
          )}
          <Text style={styles.startBtnText}>{buttonLabel}</Text>
        </TouchableOpacity>

        {/* Progress */}
        {isRunning && <ProgressCard progress={progress} />}

        {/* Results */}
        {isCompleted && result && <ResultsCard result={result} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.background},
  toolbar: {
    height: 56,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  title: {fontSize: 20, fontWeight: '700', color: Colors.textPrimary},
  content: {padding: 16, paddingBottom: 80},
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 4,
    marginBottom: 4,
  },
  stopBtn: {backgroundColor: Colors.error},
  startBtnDisabled: {backgroundColor: Colors.textHint},
  startBtnText: {color: '#fff', fontSize: 15, fontWeight: '600'},
});
