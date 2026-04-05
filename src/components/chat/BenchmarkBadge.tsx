import React from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {InferenceMetrics} from '../../store/types';
import {Colors} from '../../theme/colors';

interface Props {
  metrics: InferenceMetrics;
}

/**
 * Inline performance stats shown below assistant messages.
 * Matches MNN Chat's tv_chat_benchmark: "prefill: 149 tokens/s  decode: 149 tokens/s"
 */
export default function BenchmarkBadge({metrics}: Props) {
  const prefill = metrics.prefillSpeed ?? (
    metrics.promptTokens && metrics.prefillMs
      ? Math.round((metrics.promptTokens / metrics.prefillMs) * 1000)
      : null
  );
  const decode = metrics.decodeSpeed ?? (
    metrics.decodeTokens && metrics.decodeMs
      ? Math.round((metrics.decodeTokens / metrics.decodeMs) * 1000)
      : null
  );

  if (!prefill && !decode) return null;

  return (
    <View style={styles.container}>
      {prefill != null && (
        <Text style={styles.text}>prefill: {prefill} tok/s</Text>
      )}
      {decode != null && (
        <Text style={styles.text}>  decode: {decode} tok/s</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 4,
    paddingHorizontal: 2,
  },
  text: {
    fontSize: 11,
    color: Colors.textHint,
    fontFamily: 'monospace',
  },
});
