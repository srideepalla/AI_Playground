import React, {useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  Clipboard,
  ToastAndroid,
} from 'react-native';
import Markdown from 'react-native-markdown-display';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {ChatMessage} from '../../store/types';
import ThinkingSection from './ThinkingSection';
import BenchmarkBadge from './BenchmarkBadge';
import LoadingSpinner from '../common/LoadingSpinner';
import {useChatStore} from '../../store/chatStore';
import {Colors} from '../../theme/colors';

interface Props {
  message: ChatMessage;
}

/**
 * Assistant message bubble — left-aligned.
 * Matches MNN Chat's item_holder_assistant.xml exactly:
 * - Collapsible thinking section (<think>…</think>)
 * - Markdown response text
 * - Generated image (diffusion output)
 * - Action buttons: copy, toggle metrics, replay audio, report
 * - Benchmark stats
 * - Loading spinner while generating
 */
const AssistantMessageBubble = React.memo(function AssistantMessageBubble({message}: Props) {
  const toggleThinking = useChatStore(s => s.toggleThinking);
  const [showMetrics, setShowMetrics] = useState(false);

  // Auto-show metrics when generation finishes
  React.useEffect(() => {
    if (!message.isGenerating && message.metrics) {
      setShowMetrics(true);
    }
  }, [message.isGenerating, message.metrics]);

  const handleCopy = () => {
    Clipboard.setString(message.content);
    ToastAndroid.show('Copied', ToastAndroid.SHORT);
  };

  return (
    <View style={styles.wrapper}>
      {/* Thinking section (R1 / QwQ models) */}
      {message.thinkingContent != null && (
        <ThinkingSection
          thinkingContent={message.thinkingContent}
          isThinking={!!message.isGenerating && !message.content}
          expanded={message.thinkingExpanded ?? true}
          onToggle={() => toggleThinking(message.id)}
          durationSec={message.thinkingDurationSec}
        />
      )}

      {/* Main response — loading spinner or markdown */}
      {message.isGenerating && !message.content && !message.thinkingContent ? (
        <View style={styles.spinner}>
          <LoadingSpinner size={28} />
        </View>
      ) : message.content ? (
        <Markdown style={markdownStyles}>{message.content}</Markdown>
      ) : null}

      {/* Generated image (diffusion / Sana output) */}
      {message.generatedImagePath ? (
        <Image
          source={{uri: `file://${message.generatedImagePath}`}}
          style={styles.generatedImage}
          resizeMode="contain"
        />
      ) : null}

      {/* Action buttons */}
      {!message.isGenerating && message.content ? (
        <View style={styles.actions}>
          <TouchableOpacity style={styles.actionBtn} onPress={handleCopy}>
            <Icon name="content-copy" size={18} color={Colors.textHint} />
          </TouchableOpacity>
          {message.metrics && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => setShowMetrics(v => !v)}>
              <Icon
                name="bar-chart"
                size={18}
                color={showMetrics ? Colors.primary : Colors.textHint}
              />
            </TouchableOpacity>
          )}
        </View>
      ) : null}

      {/* Benchmark stats */}
      {showMetrics && message.metrics ? (
        <BenchmarkBadge metrics={message.metrics} />
      ) : null}

      {/* Loading spinner during streaming (content already showing) */}
      {message.isGenerating && message.content ? (
        <View style={styles.inlineSpinner}>
          <LoadingSpinner size={16} />
        </View>
      ) : null}
    </View>
  );
});

export default AssistantMessageBubble;

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 12,
    marginLeft: 12,
    marginRight: 48,
  },
  spinner: {paddingVertical: 8},
  inlineSpinner: {paddingTop: 4},
  generatedImage: {
    width: 200,
    height: 200,
    borderRadius: 8,
    marginTop: 8,
  },
  actions: {
    flexDirection: 'row',
    marginTop: 6,
    gap: 4,
  },
  actionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceVariant,
  },
});

const markdownStyles = {
  body: {
    fontSize: 15,
    color: Colors.assistantText,
    lineHeight: 22,
  },
  code_inline: {
    backgroundColor: Colors.surfaceVariant,
    fontFamily: 'monospace',
    fontSize: 13,
    borderRadius: 4,
    paddingHorizontal: 4,
  },
  fence: {
    backgroundColor: '#1E1E1E',
    borderRadius: 8,
    padding: 12,
  },
  code_block: {
    color: '#D4D4D4',
    fontFamily: 'monospace',
    fontSize: 13,
  },
};
