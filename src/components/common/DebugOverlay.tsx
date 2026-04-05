/**
 * DebugOverlay.tsx
 *
 * Collapsible developer overlay. Collapsed = slim pill (top-right).
 * Expanded = dark panel with live metrics.
 *
 * Data sources — all from existing stores, no extra state needed:
 *   sessionStore → backend type, model loaded/loading, model name
 *   chatStore    → isGenerating, last assistant message metrics
 *   modelStore   → active market downloads + progress
 * Local:
 *   FPS via requestAnimationFrame
 *   JS Heap via Hermes performance.memory (undefined on JSC — shows n/a)
 *
 * Mount once in App.tsx inside the GestureHandlerRootView:
 *   {__DEV__ && <DebugOverlay />}
 */

import React, {useState, useEffect} from 'react';
import {View, Text, StyleSheet, TouchableOpacity, ScrollView} from 'react-native';
import {useSessionStore} from '../../store/sessionStore';
import {useChatStore} from '../../store/chatStore';
import {useModelStore} from '../../store/modelStore';
import {InferenceMetrics} from '../../store/types';

// ─── JS Heap (Hermes only) ────────────────────────────────────────────────────

function getJSHeapMB(): {used: number; total: number} | null {
  try {
    const mem = (global as any).performance?.memory;
    if (!mem) {return null;}
    return {
      used:  Math.round(mem.usedJSHeapSize  / 1048576),
      total: Math.round(mem.totalJSHeapSize / 1048576),
    };
  } catch {
    return null;
  }
}

// ─── Backend helpers ──────────────────────────────────────────────────────────

/**
 * Maps our sessionStore.backendType / actualBackendType string → display label.
 * ''    = Auto (model's config.json decides — our default)
 * '0'   = CPU
 * '3'   = OpenCL (GPU)
 * 'qnn' = QNN / Hexagon NPU (AOT-compiled model — reported by MnnLlmModule after load)
 */
function backendLabel(bt: string): string {
  if (bt === 'qnn') {return 'NPU';}
  if (bt === '3')   {return 'OpenCL';}
  if (bt === '0')   {return 'CPU';}
  return 'AUTO';
}

function backendColor(bt: string): string {
  if (bt === 'qnn') {return '#a78bfa';}  // purple  — Hexagon NPU (QNN AOT)
  if (bt === '3')   {return '#34d399';}  // green   — OpenCL GPU
  if (bt === '0')   {return '#fb923c';}  // orange  — CPU
  return '#22d3ee';                      // cyan    — AUTO (follows model config)
}

// ─── Sub-components ───────────────────────────────────────────────────────────

const Section = ({label, children}: {label: string; children: React.ReactNode}) => (
  <View style={styles.section}>
    <Text style={styles.sectionLabel}>{label}</Text>
    {children}
  </View>
);

const Row = ({
  label, value, color, bold,
}: {
  label: string; value: string; color: string; bold?: boolean;
}) => (
  <View style={styles.row}>
    <Text style={styles.rowLabel}>{label}</Text>
    <Text style={[styles.rowValue, {color}, bold ? styles.bold : undefined]}>{value}</Text>
  </View>
);

// ─── Main component ───────────────────────────────────────────────────────────

export function DebugOverlay() {
  const [collapsed, setCollapsed] = useState(true);
  const [fps, setFps]   = useState(0);
  const [ram, setRam]   = useState<{used: number; total: number} | null>(null);

  // Session / model state
  const {
    backendType,
    actualBackendType,
    isModelLoaded,
    isModelLoading,
    loadedModelName,
    maxNewTokens,
  } = useSessionStore();

  // Chat state — grab last assistant message that has metrics
  const {isGenerating, messages} = useChatStore();
  let lastMetrics: InferenceMetrics | undefined;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant' && messages[i].metrics) {
      lastMetrics = messages[i].metrics;
      break;
    }
  }

  // Active downloads
  const {marketModels} = useModelStore();
  const activeDownloads = marketModels.filter(m => m.downloadStatus === 'downloading');

  // ── FPS loop ───────────────────────────────────────────────────────────────
  useEffect(() => {
    let frameCount = 0;
    let lastTime = Date.now();
    let animId: number;
    const loop = () => {
      frameCount++;
      const now = Date.now();
      if (now - lastTime >= 1000) {
        setFps(Math.round((frameCount * 1000) / (now - lastTime)));
        frameCount = 0;
        lastTime = now;
      }
      animId = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(animId);
  }, []);

  // ── RAM poll every 2s ──────────────────────────────────────────────────────
  useEffect(() => {
    const tick = () => setRam(getJSHeapMB());
    tick();
    const id = setInterval(tick, 2000);
    return () => clearInterval(id);
  }, []);

  // ── Derived values ─────────────────────────────────────────────────────────
  // actualBackendType = what MNN is really using (set after model load).
  // Falls back to user setting when no model is loaded yet.
  const displayBackend = actualBackendType || backendType;
  const bc     = backendColor(displayBackend);
  const bLabel = backendLabel(displayBackend);
  // Show "(set)" suffix when user forced a backend different from actual
  const settingLabel = backendType && backendType !== actualBackendType
    ? ` (set:${backendLabel(backendType)})`
    : '';

  const modelStatus = isModelLoading
    ? 'Loading…'
    : isModelLoaded
    ? 'Loaded'
    : 'Not loaded';
  const modelStatusColor = isModelLoading ? '#f59e0b' : isModelLoaded ? '#34d399' : '#6b7280';

  const decodeSpeed  = lastMetrics?.decodeSpeed  ?? 0;
  const prefillSpeed = lastMetrics?.prefillSpeed ?? 0;
  const decodeTokens = lastMetrics?.decodeTokens ?? 0;
  const decodeMs     = lastMetrics?.decodeMs     ?? 0;
  const prefillMs    = lastMetrics?.prefillMs    ?? 0;
  const wallMs       = decodeMs + prefillMs;

  // ── Collapsed pill ─────────────────────────────────────────────────────────
  if (collapsed) {
    return (
      <TouchableOpacity
        style={styles.pill}
        onPress={() => setCollapsed(false)}
        activeOpacity={0.8}>
        <View style={[styles.pillDot, {backgroundColor: bc}]} />
        <Text style={styles.pillText}>
          {bLabel}
          {decodeSpeed > 0 ? `  ${decodeSpeed.toFixed(0)}t/s` : ''}
          {'  '}
          <Text style={{color: fps < 30 ? '#ef4444' : '#22d3ee'}}>{fps}fps</Text>
        </Text>
      </TouchableOpacity>
    );
  }

  // ── Expanded panel ─────────────────────────────────────────────────────────
  return (
    <View style={styles.panel}>
      {/* Header */}
      <View style={styles.panelHeader}>
        <Text style={styles.panelTitle}>DEBUG</Text>
        <TouchableOpacity onPress={() => setCollapsed(true)} style={styles.minimiseBtn}>
          <Text style={styles.minimiseBtnText}>─</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={{maxHeight: 420}} showsVerticalScrollIndicator={false}>

        {/* ── SYSTEM ───────────────────────────────────────────────────── */}
        <Section label="SYSTEM">
          <Row
            label="FPS"
            value={String(fps)}
            color={fps < 30 ? '#ef4444' : '#22d3ee'}
          />
          {ram ? (
            <Row
              label="JS Heap"
              value={`${ram.used} / ${ram.total} MB`}
              color={ram.used / (ram.total || 1) > 0.8 ? '#ef4444' : '#a3e635'}
            />
          ) : (
            <Row label="JS Heap" value="n/a (JSC)" color="#6b7280" />
          )}
        </Section>

        {/* ── MODEL ────────────────────────────────────────────────────── */}
        <Section label="MODEL">
          <Row
            label="Backend"
            value={bLabel + settingLabel}
            color={bc}
            bold
          />
          <Row
            label="Status"
            value={modelStatus}
            color={modelStatusColor}
          />
          {loadedModelName ? (
            <Row
              label="Name"
              value={loadedModelName.length > 22
                ? loadedModelName.slice(0, 20) + '…'
                : loadedModelName}
              color="#e5e7eb"
            />
          ) : null}
          <Row
            label="Max tokens"
            value={String(maxNewTokens)}
            color="#6b7280"
          />
        </Section>

        {/* ── INFERENCE ────────────────────────────────────────────────── */}
        <Section label="INFERENCE">
          <Row
            label="Generating"
            value={isGenerating ? '● YES' : '○ idle'}
            color={isGenerating ? '#f59e0b' : '#6b7280'}
            bold={isGenerating}
          />
          {decodeSpeed > 0 && (
            <>
              <Row
                label="Decode"
                value={`${decodeSpeed} tok/s`}
                color="#a78bfa"
                bold
              />
              <Row
                label="Prefill"
                value={`${prefillSpeed} tok/s`}
                color="#a78bfa"
              />
              <Row
                label="Tokens"
                value={String(decodeTokens)}
                color="#e5e7eb"
              />
              <Row
                label="Decode ms"
                value={`${decodeMs.toFixed(0)} ms`}
                color="#e5e7eb"
              />
              <Row
                label="Prefill ms"
                value={`${prefillMs.toFixed(0)} ms`}
                color="#e5e7eb"
              />
              <Row
                label="Wall ms"
                value={`${wallMs.toFixed(0)} ms`}
                color="#9ca3af"
              />
            </>
          )}
          {decodeSpeed === 0 && !isGenerating && (
            <Row label="Last gen" value="—" color="#4b5563" />
          )}
        </Section>

        {/* ── DOWNLOADS (only shown when active) ───────────────────────── */}
        {activeDownloads.length > 0 && (
          <Section label="DOWNLOADS">
            {activeDownloads.map(m => (
              <View key={m.id}>
                <Row
                  label={m.name.length > 18 ? m.name.slice(0, 16) + '…' : m.name}
                  value={`${m.downloadProgress ?? 0}%`}
                  color="#22d3ee"
                />
                {/* mini progress bar */}
                <View style={styles.dlBarBg}>
                  <View
                    style={[
                      styles.dlBarFill,
                      {width: `${m.downloadProgress ?? 0}%` as any},
                    ]}
                  />
                </View>
              </View>
            ))}
          </Section>
        )}

      </ScrollView>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // ── Collapsed pill
  pill: {
    position: 'absolute',
    top: 52,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.82)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    zIndex: 9999,
  },
  pillDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  pillText: {
    color: '#e5e7eb',
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },

  // ── Expanded panel
  panel: {
    position: 'absolute',
    top: 52,
    right: 12,
    width: 260,
    backgroundColor: 'rgba(5,5,15,0.93)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    zIndex: 9999,
    paddingBottom: 8,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 10,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  panelTitle: {
    color: '#9ca3af',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  minimiseBtn: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  minimiseBtnText: {
    color: '#9ca3af',
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 16,
  },

  // ── Sections
  section: {
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
    marginBottom: 2,
  },
  sectionLabel: {
    color: '#4b5563',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 4,
  },

  // ── Rows
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  rowLabel: {
    color: '#6b7280',
    fontSize: 10,
    fontWeight: '600',
    minWidth: 72,
  },
  rowValue: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
    textAlign: 'right',
  },
  bold: {
    fontWeight: '800',
  },

  // ── Download mini bar
  dlBarBg: {
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 2,
    marginBottom: 4,
    overflow: 'hidden',
  },
  dlBarFill: {
    height: '100%',
    backgroundColor: '#22d3ee',
    borderRadius: 2,
  },
});
