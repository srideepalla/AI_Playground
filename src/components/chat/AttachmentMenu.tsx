import React from 'react';
import {View, Text, TouchableOpacity, StyleSheet} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {Colors} from '../../theme/colors';

interface MenuItem {
  label: string;
  icon: string;
  onPress: () => void;
}

interface Props {
  visible: boolean;
  onCamera: () => void;
  onImage: () => void;
  onAudio: () => void;
  onVideo: () => void;
  onVoiceChat: () => void;
}

/**
 * Expandable attachment menu matching MNN Chat's layout_more_menu.
 * Items: Photo | Image | Audio(wav) | Video | Voice Chat
 */
export default function AttachmentMenu({
  visible,
  onCamera,
  onImage,
  onAudio,
  onVideo,
  onVoiceChat,
}: Props) {
  if (!visible) return null;

  const items: MenuItem[] = [
    {label: 'Photo', icon: 'camera-alt', onPress: onCamera},
    {label: 'Image', icon: 'image', onPress: onImage},
    {label: 'Audio(wav)', icon: 'audiotrack', onPress: onAudio},
    {label: 'Video', icon: 'videocam', onPress: onVideo},
    {label: 'Voice Chat', icon: 'record-voice-over', onPress: onVoiceChat},
  ];

  return (
    <View style={styles.container}>
      {items.map(item => (
        <TouchableOpacity
          key={item.label}
          style={styles.item}
          onPress={item.onPress}
          activeOpacity={0.7}>
          <View style={styles.iconBox}>
            <Icon name={item.icon} size={24} color={Colors.primary} />
          </View>
          <Text style={styles.label}>{item.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    backgroundColor: Colors.inputCard,
  },
  item: {
    alignItems: 'center',
    width: 64,
    gap: 4,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: Colors.tagBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {fontSize: 11, color: Colors.textSecondary, textAlign: 'center'},
});
