import React, {useState, useRef} from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import AttachmentMenu from './AttachmentMenu';
import ImagePreviewStrip from './ImagePreviewStrip';
import {AttachedMedia} from '../../store/types';
import {Colors} from '../../theme/colors';

interface Props {
  onSend: (text: string, media: AttachedMedia[]) => void;
  onStop: () => void;
  onVoiceChat: () => void;
  onImagePick: () => void;
  onCameraPick: () => void;
  onAudioPick: () => void;
  onVideoPick: () => void;
  isGenerating: boolean;
  /** Show thinking toggle only for R1/QwQ models */
  supportsThinking?: boolean;
  thinkingEnabled?: boolean;
  onToggleThinking?: () => void;
  /** Show audio output toggle for omni/TTS models */
  supportsAudioOutput?: boolean;
  audioOutputEnabled?: boolean;
  onToggleAudioOutput?: () => void;
  attachedMedia: AttachedMedia[];
  onRemoveMedia: (index: number) => void;
}

/**
 * Full input bar matching MNN Chat's bottom input card.
 * Layout (bottom-up):
 *   [Audio output toggle]  ← only for omni models
 *   ┌─────────────────────────────────────────┐
 *   │  ImagePreviewStrip (when media attached) │
 *   │  TextInput (multiline, 1-5 lines)        │
 *   │  [+]  [mic]  [thinking]  [send/stop]     │
 *   │  AttachmentMenu (expandable)             │
 *   └─────────────────────────────────────────┘
 */
export default function ChatInputBar({
  onSend,
  onStop,
  onVoiceChat,
  onImagePick,
  onCameraPick,
  onAudioPick,
  onVideoPick,
  isGenerating,
  supportsThinking,
  thinkingEnabled,
  onToggleThinking,
  supportsAudioOutput,
  audioOutputEnabled,
  onToggleAudioOutput,
  attachedMedia,
  onRemoveMedia,
}: Props) {
  const [text, setText] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const inputRef = useRef<TextInput>(null);

  const handleSend = () => {
    const trimmed = text.trim();
    if (!trimmed && !attachedMedia.length) return;
    onSend(trimmed, attachedMedia);
    setText('');
    setMenuOpen(false);
  };

  const canSend = (text.trim().length > 0 || attachedMedia.length > 0) && !isGenerating;

  return (
    <View style={styles.outerContainer}>
      {/* Audio output toggle (omni/TTS models) */}
      {supportsAudioOutput && (
        <TouchableOpacity
          style={[styles.audioToggle, audioOutputEnabled && styles.audioToggleActive]}
          onPress={onToggleAudioOutput}
          activeOpacity={0.7}>
          <Icon
            name="volume-up"
            size={16}
            color={audioOutputEnabled ? Colors.primary : Colors.textSecondary}
          />
        </TouchableOpacity>
      )}

      <View style={styles.card}>
        {/* Image preview strip */}
        {attachedMedia.length > 0 && (
          <ImagePreviewStrip media={attachedMedia} onRemove={onRemoveMedia} />
        )}

        {/* Text input */}
        <TextInput
          ref={inputRef}
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder="Input messages here"
          placeholderTextColor={Colors.textHint}
          multiline
          maxLength={4096}
          textAlignVertical="top"
          returnKeyType="default"
        />

        {/* Action buttons row */}
        <View style={styles.buttonRow}>
          <View style={styles.leftButtons}>
            {/* Attachment menu toggle */}
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => setMenuOpen(v => !v)}
              activeOpacity={0.7}>
              <Icon name={menuOpen ? 'close' : 'add'} size={22} color={Colors.toolbarIcon} />
            </TouchableOpacity>

            {/* Voice input (hold to record) */}
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={onVoiceChat}
              activeOpacity={0.7}>
              <Icon name="mic" size={22} color={Colors.toolbarIcon} />
            </TouchableOpacity>
          </View>

          <View style={styles.rightButtons}>
            {/* Thinking mode toggle (R1/QwQ only) */}
            {supportsThinking && (
              <TouchableOpacity
                style={[styles.thinkingBtn, thinkingEnabled && styles.thinkingBtnActive]}
                onPress={onToggleThinking}
                disabled={isGenerating}
                activeOpacity={0.7}>
                <Icon
                  name="psychology"
                  size={16}
                  color={thinkingEnabled ? Colors.primary : Colors.textSecondary}
                />
                <Text style={[styles.thinkingBtnText, thinkingEnabled && styles.thinkingBtnTextActive]}>
                  Thinking
                </Text>
              </TouchableOpacity>
            )}

            {/* Send / Stop */}
            {isGenerating ? (
              <TouchableOpacity style={styles.stopBtn} onPress={onStop} activeOpacity={0.7}>
                <Icon name="stop" size={20} color="#fff" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
                onPress={handleSend}
                disabled={!canSend}
                activeOpacity={0.7}>
                <Icon name="send" size={20} color="#fff" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Expandable attachment menu */}
        <AttachmentMenu
          visible={menuOpen}
          onCamera={() => { setMenuOpen(false); onCameraPick(); }}
          onImage={() => { setMenuOpen(false); onImagePick(); }}
          onAudio={() => { setMenuOpen(false); onAudioPick(); }}
          onVideo={() => { setMenuOpen(false); onVideoPick(); }}
          onVoiceChat={() => { setMenuOpen(false); onVoiceChat(); }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    backgroundColor: Colors.background,
    paddingBottom: Platform.OS === 'android' ? 4 : 0,
  },
  audioToggle: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginRight: 12,
    marginBottom: 2,
    borderRadius: 12,
    backgroundColor: Colors.surfaceVariant,
  },
  audioToggleActive: {backgroundColor: Colors.tagBackground},
  card: {
    marginHorizontal: 8,
    marginBottom: 4,
    borderRadius: 16,
    backgroundColor: Colors.inputCard,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    overflow: 'hidden',
  },
  input: {
    fontSize: 15,
    color: Colors.textPrimary,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 4,
    minHeight: 40,
    maxHeight: 120,
    lineHeight: 22,
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 4,
    height: 44,
  },
  leftButtons: {flexDirection: 'row', gap: 4},
  rightButtons: {flexDirection: 'row', alignItems: 'center', gap: 6},
  iconBtn: {
    width: 35,
    height: 35,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thinkingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Colors.surfaceVariant,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  thinkingBtnActive: {
    backgroundColor: Colors.tagBackground,
    borderColor: Colors.primary,
  },
  thinkingBtnText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  thinkingBtnTextActive: {
    color: Colors.primary,
  },
  sendBtn: {
    width: 35,
    height: 35,
    borderRadius: 17,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {backgroundColor: Colors.textHint},
  stopBtn: {
    width: 35,
    height: 35,
    borderRadius: 17,
    backgroundColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
