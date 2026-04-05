import React, {useState, useEffect} from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Switch,
  Alert,
  Platform,
} from 'react-native';
import Slider from '@react-native-community/slider';
import {useSessionStore} from '../../store/sessionStore';
import {Colors} from '../../theme/colors';

interface Props {
  visible: boolean;
  onClose: () => void;
}

// MNN Chat defaults (ModelConfig.defaultConfig)
const DEFAULTS = {
  backend: '',  // '' = Auto, defers to model's config.json (matches MNN Chat behavior)
  temperature: 0.6,
  topP: 0.95,
  topK: 20,
  minP: 0.05,
  tfsZ: 1.0,
  typical: 0.95,
  samplerType: 'mixed',
  maxTokens: 2048,
  sysPrompt: 'You are a helpful assistant.',
  precision: 'low',
  threadNum: 4,
  useMmap: false,
  nGram: 8,
  nGramFactor: 1.02,
  penalty: 1.02,
};

// ── Sub-components ─────────────────────────────────────────────────────────────

function SectionLabel({title}: {title: string}) {
  return <Text style={s.sectionLabel}>{title}</Text>;
}

function SliderRow({
  label, value, min, max, step, decimals = 2,
  showToggle = true, enabled = true, onToggle, onChange,
}: {
  label: string; value: number; min: number; max: number; step: number;
  decimals?: number; showToggle?: boolean; enabled?: boolean;
  onToggle?: (v: boolean) => void; onChange: (v: number) => void;
}) {
  return (
    <View style={s.sliderRow}>
      <View style={s.sliderRowHeader}>
        <View>
          <Text style={[s.sliderLabel, !enabled && s.dimmed]}>{label}</Text>
          <Text style={[s.sliderValue, !enabled && s.dimmed]}>{value.toFixed(decimals)}</Text>
        </View>
        {showToggle && onToggle && (
          <Switch
            value={enabled}
            onValueChange={onToggle}
            trackColor={{false: Colors.divider, true: Colors.primary}}
            thumbColor="#fff"
          />
        )}
      </View>
      <Slider
        style={s.slider}
        value={value}
        minimumValue={min}
        maximumValue={max}
        step={step}
        disabled={!enabled}
        onValueChange={onChange}
        minimumTrackTintColor={enabled ? Colors.primary : Colors.divider}
        maximumTrackTintColor={Colors.divider}
        thumbTintColor={enabled ? Colors.primary : Colors.textHint}
      />
    </View>
  );
}

function DropdownRow({
  label, options, value, onChange,
}: {
  label: string;
  options: {label: string; value: string}[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={s.dropRow}>
      <Text style={s.dropLabel}>{label}</Text>
      <View style={s.chipRow}>
        {options.map(o => (
          <TouchableOpacity
            key={o.value}
            style={[s.chip, value === o.value && s.chipActive]}
            onPress={() => onChange(o.value)}>
            <Text style={[s.chipText, value === o.value && s.chipTextActive]}>{o.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

// ── Main sheet ─────────────────────────────────────────────────────────────────

export default function ModelSettingsSheet({visible, onClose}: Props) {
  const session = useSessionStore();

  const [backend, setBackend] = useState(session.backendType);
  const [temperature, setTemperature] = useState(session.temperature);
  const [topP, setTopP] = useState(session.topP);
  const [topK, setTopK] = useState(session.topK);
  const [minP, setMinP] = useState(session.minP);
  const [tfsZ, setTfsZ] = useState(1.0);
  const [typical, setTypical] = useState(0.95);
  const [samplerType, setSamplerType] = useState(session.samplerType);
  const [maxTokens, setMaxTokens] = useState(String(session.maxNewTokens));
  const [sysPrompt, setSysPrompt] = useState(session.systemPrompt);
  const [precision, setPrecision] = useState(session.precision);
  const [threadNum, setThreadNum] = useState(String(session.threadNum));
  const [useMmap, setUseMmap] = useState(session.useMmap);
  const [nGram, setNGram] = useState(session.nGram);
  const [nGramFactor, setNGramFactor] = useState(session.nGramFactor);
  const [penalty, setPenalty] = useState(session.penalty);

  // Mixed sampler toggles (enabled sub-samplers)
  const [topKOn, setTopKOn] = useState(true);
  const [topPOn, setTopPOn] = useState(true);
  const [minPOn, setMinPOn] = useState(false);
  const [tfsZOn, setTfsZOn] = useState(false);
  const [typicalOn, setTypicalOn] = useState(false);
  const [tempOn, setTempOn] = useState(true);
  const [penaltyOn, setPenaltyOn] = useState(true);

  useEffect(() => {
    if (visible) {
      setBackend(session.backendType);
      setTemperature(session.temperature);
      setTopP(session.topP);
      setTopK(session.topK);
      setMinP(session.minP);
      setSamplerType(session.samplerType);
      setMaxTokens(String(session.maxNewTokens));
      setSysPrompt(session.systemPrompt);
      setPrecision(session.precision);
      setThreadNum(String(session.threadNum));
      setUseMmap(session.useMmap);
      setNGram(session.nGram);
      setNGramFactor(session.nGramFactor);
      setPenalty(session.penalty);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const handleReset = () => {
    setBackend(DEFAULTS.backend);
    setTemperature(DEFAULTS.temperature);
    setTopP(DEFAULTS.topP);
    setTopK(DEFAULTS.topK);
    setMinP(DEFAULTS.minP);
    setTfsZ(DEFAULTS.tfsZ);
    setTypical(DEFAULTS.typical);
    setSamplerType(DEFAULTS.samplerType);
    setMaxTokens(String(DEFAULTS.maxTokens));
    setSysPrompt(DEFAULTS.sysPrompt);
    setPrecision(DEFAULTS.precision);
    setThreadNum(String(DEFAULTS.threadNum));
    setUseMmap(DEFAULTS.useMmap);
    setNGram(DEFAULTS.nGram);
    setNGramFactor(DEFAULTS.nGramFactor);
    setPenalty(DEFAULTS.penalty);
    setTopKOn(true); setTopPOn(true); setMinPOn(false);
    setTfsZOn(false); setTypicalOn(false); setTempOn(true); setPenaltyOn(true);
  };

  const handleDone = async () => {
    const m = parseInt(maxTokens, 10);
    const t = parseInt(threadNum, 10);

    const needsReload =
      backend !== session.backendType ||
      precision !== session.precision ||
      (!isNaN(t) && t !== session.threadNum) ||
      useMmap !== session.useMmap;

    await session.updateConfig({
      backend_type: backend,
      temperature,
      top_p: topP,
      topK,
      minP,
      sampler_type: samplerType,
      precision,
      thread_num: isNaN(t) ? session.threadNum : t,
      use_mmap: useMmap,
      n_gram: nGram,
      ngram_factor: nGramFactor,
      penalty,
      max_new_tokens: isNaN(m) ? session.maxNewTokens : m,
    });
    await session.setSystemPrompt(sysPrompt);
    if (!isNaN(m)) await session.setMaxNewTokens(m);

    if (needsReload) {
      Alert.alert(
        'Reload Required',
        'Backend, Precision, Thread count or Use mmap changes take effect after reloading the model.\n\nGo back and re-open the model.',
      );
    }
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}>

      <TouchableOpacity style={s.backdrop} activeOpacity={1} onPress={onClose} />

      <View style={s.sheet}>
        {/* Handle */}
        <View style={s.handle} />
        <Text style={s.title}>Model Settings</Text>

        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

          {/* ── GENERAL ──────────────────────────────────────────────── */}
          <SectionLabel title="GENERAL" />

          {/* Max New Tokens */}
          <View style={s.inputCard}>
            <Text style={s.inputCardLabel}>Max New Tokens</Text>
            <TextInput
              style={s.outlineInput}
              value={maxTokens}
              onChangeText={setMaxTokens}
              keyboardType="number-pad"
              placeholder="Max new tokens"
              placeholderTextColor={Colors.textHint}
            />
          </View>

          {/* System Prompt */}
          <View style={[s.inputCard, {marginTop: 8}]}>
            <Text style={s.inputCardLabel}>System Prompt</Text>
            <TextInput
              style={[s.outlineInput, s.multiline]}
              value={sysPrompt}
              onChangeText={setSysPrompt}
              multiline
              numberOfLines={3}
              placeholder="You are a helpful assistant."
              placeholderTextColor={Colors.textHint}
            />
          </View>

          {/* Sampler Type */}
          <DropdownRow
            label="Sampler Type"
            options={[
              {label: 'Greedy', value: 'greedy'},
              {label: 'Penalty', value: 'penalty'},
              {label: 'Mixed', value: 'mixed'},
            ]}
            value={samplerType}
            onChange={setSamplerType}
          />

          {/* Mixed sampler sliders */}
          {samplerType === 'mixed' && (
            <>
              <SliderRow label="Top K" value={topK} min={1} max={100} step={1} decimals={0}
                enabled={topKOn} onToggle={setTopKOn} onChange={v => setTopK(Math.round(v))} />
              <SliderRow label="TFS-Z" value={tfsZ} min={0} max={1} step={0.01}
                enabled={tfsZOn} onToggle={setTfsZOn} onChange={setTfsZ} />
              <SliderRow label="Typical" value={typical} min={0} max={1} step={0.01}
                enabled={typicalOn} onToggle={setTypicalOn} onChange={setTypical} />
              <SliderRow label="Top P" value={topP} min={0} max={1} step={0.01}
                enabled={topPOn} onToggle={setTopPOn} onChange={setTopP} />
              <SliderRow label="Min P" value={minP} min={0} max={1} step={0.01}
                enabled={minPOn} onToggle={setMinPOn} onChange={setMinP} />
              <SliderRow label="Temperature" value={temperature} min={0} max={2} step={0.01}
                enabled={tempOn} onToggle={setTempOn} onChange={setTemperature} />

              {/* Penalty group card */}
              <View style={s.penaltyCard}>
                <SliderRow label="Penalty" value={penalty} min={0} max={5} step={0.01}
                  enabled={penaltyOn} onToggle={setPenaltyOn} onChange={setPenalty} />
                <SliderRow label="N-gram Size" value={nGram} min={1} max={16} step={1} decimals={0}
                  showToggle={false} enabled={penaltyOn} onChange={v => setNGram(Math.round(v))} />
                <SliderRow label="N-gram Factor" value={nGramFactor} min={1} max={2} step={0.01} decimals={1}
                  showToggle={false} enabled={penaltyOn} onChange={setNGramFactor} />
                <DropdownRow
                  label="Penalty Sampler"
                  options={[{label: 'Greedy', value: 'greedy'}, {label: 'Temperature', value: 'temperature'}]}
                  value="greedy"
                  onChange={() => {}}
                />
              </View>
            </>
          )}

          {/* ── ADVANCED ─────────────────────────────────────────────── */}
          <SectionLabel title="ADVANCED" />

          {/* Use mmap */}
          <View style={s.toggleRow}>
            <Text style={s.toggleLabel}>Use mmap</Text>
            <Switch
              value={useMmap}
              onValueChange={setUseMmap}
              trackColor={{false: Colors.divider, true: Colors.primary}}
              thumbColor="#fff"
            />
          </View>

          {/* Backend */}
          <DropdownRow
            label="Backend"
            options={[
              {label: 'Auto', value: ''},
              {label: 'CPU', value: 'cpu'},
              {label: 'OpenCL (GPU)', value: 'opencl'},
            ]}
            value={backend}
            onChange={setBackend}
          />

          {/* Precision */}
          <DropdownRow
            label="Precision"
            options={[
              {label: 'Low (FP16)', value: 'low'},
              {label: 'High (FP32)', value: 'high'},
            ]}
            value={precision}
            onChange={setPrecision}
          />

          {/* Thread Number */}
          <View style={[s.inputCard, {marginTop: 8, marginBottom: 16}]}>
            <Text style={s.inputCardLabel}>Thread Number</Text>
            <TextInput
              style={s.outlineInput}
              value={threadNum}
              onChangeText={setThreadNum}
              keyboardType="number-pad"
              placeholder="Thread Number when Inference"
              placeholderTextColor={Colors.textHint}
            />
          </View>

        </ScrollView>

        {/* ── Action buttons ────────────────────────────────────────── */}
        <View style={s.actions}>
          <TouchableOpacity style={s.btnReset} onPress={handleReset}>
            <Text style={s.btnResetText}>Reset</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.btnCancel} onPress={onClose}>
            <Text style={s.btnCancelText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.btnDone} onPress={handleDone}>
            <Text style={s.btnDoneText}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'android' ? 16 : 24,
    maxHeight: '88%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.divider,
    alignSelf: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginTop: 20,
    marginBottom: 8,
    letterSpacing: 0.8,
  },

  // ── Input cards ──────────────────────────────────────────────────────────
  inputCard: {
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 8,
    padding: 12,
  },
  inputCardLabel: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: 6,
  },
  outlineInput: {
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  multiline: {
    minHeight: 72,
    textAlignVertical: 'top',
  },

  // ── Slider rows ──────────────────────────────────────────────────────────
  sliderRow: {
    marginBottom: 4,
  },
  sliderRowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  sliderLabel: {
    fontSize: 14,
    color: Colors.textPrimary,
    fontWeight: '400',
  },
  sliderValue: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  slider: {
    width: '100%',
    height: 36,
    marginTop: -4,
  },
  dimmed: {
    opacity: 0.4,
  },

  // ── Penalty group card ───────────────────────────────────────────────────
  penaltyCard: {
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingBottom: 8,
    marginTop: 8,
    marginBottom: 4,
  },

  // ── Dropdown/chip rows ───────────────────────────────────────────────────
  dropRow: {
    marginTop: 16,
  },
  dropLabel: {
    fontSize: 14,
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
  },
  chipActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '18',
  },
  chipText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  chipTextActive: {
    color: Colors.primary,
    fontWeight: '600',
  },

  // ── Toggle rows ──────────────────────────────────────────────────────────
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  toggleLabel: {
    fontSize: 14,
    color: Colors.textPrimary,
  },

  // ── Action buttons ───────────────────────────────────────────────────────
  actions: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  btnReset: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: Colors.divider,
    alignItems: 'center',
  },
  btnResetText: {
    fontSize: 14,
    color: Colors.primary,
  },
  btnCancel: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: Colors.divider,
    alignItems: 'center',
  },
  btnCancelText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  btnDone: {
    flex: 1.5,
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  btnDoneText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
});
