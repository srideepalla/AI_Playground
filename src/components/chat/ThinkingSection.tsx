import React, {useRef, useEffect} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Animated,
  StyleSheet,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {Colors} from '../../theme/colors';

if (Platform.OS === 'android') {
  UIManager.setLayoutAnimationEnabledExperimental?.(true);
}

interface Props {
  thinkingContent: string;
  isThinking: boolean;      // true = still streaming thinking tokens
  expanded: boolean;
  onToggle: () => void;
  durationSec?: number;
}

/**
 * Collapsible thinking section — matches MNN Chat's ll_thinking_toggle + ll_thinking_container.
 * Shows "Thinking..." while streaming, then "Has thought for Xs" when done.
 */
export default function ThinkingSection({
  thinkingContent,
  isThinking,
  expanded,
  onToggle,
  durationSec,
}: Props) {
  const rotateAnim = useRef(new Animated.Value(expanded ? 1 : 0)).current;

  useEffect(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    Animated.timing(rotateAnim, {
      toValue: expanded ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [expanded, rotateAnim]);

  const arrowRotation = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });

  const headerLabel = isThinking
    ? 'Thinking…'
    : durationSec != null
    ? `Has thought for ${durationSec}s`
    : 'Thinking complete';

  return (
    <View style={styles.container}>
      {/* Toggle header */}
      <TouchableOpacity
        style={styles.header}
        onPress={onToggle}
        activeOpacity={0.7}>
        <Text style={styles.headerText}>{headerLabel}</Text>
        <Animated.View style={{transform: [{rotate: arrowRotation}]}}>
          <Icon name="expand-more" size={18} color={Colors.textSecondary} />
        </Animated.View>
      </TouchableOpacity>

      {/* Expandable thinking content */}
      {expanded && thinkingContent ? (
        <View style={styles.contentRow}>
          {/* Vertical marker line matching MNN Chat's view_thinking_marker */}
          <View style={styles.markerLine} />
          <Text style={styles.thinkingText} selectable>
            {thinkingContent}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  headerText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  contentRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  markerLine: {
    width: 2,
    backgroundColor: Colors.thinkingMarker,
    marginRight: 8,
    borderRadius: 1,
  },
  thinkingText: {
    flex: 1,
    fontSize: 13,
    color: Colors.thinkingText,
    lineHeight: 20,
  },
});
