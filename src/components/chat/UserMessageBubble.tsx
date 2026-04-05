import React from 'react';
import {View, Text, Image, ScrollView, StyleSheet} from 'react-native';
import {ChatMessage} from '../../store/types';
import AudioPlayerRow from './AudioPlayerRow';
import {Colors} from '../../theme/colors';

interface Props {
  message: ChatMessage;
}

/**
 * User message bubble — right-aligned, dark blue (#2C3E50), white text.
 * Matches MNN Chat's item_holder_user.xml exactly.
 */
const UserMessageBubble = React.memo(function UserMessageBubble({message}: Props) {
  const images = message.media?.filter(m => m.type === 'image') ?? [];
  const videos = message.media?.filter(m => m.type === 'video') ?? [];
  const audios = message.media?.filter(m => m.type === 'audio') ?? [];

  return (
    <View style={styles.wrapper}>
      {/* Image gallery strip */}
      {images.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.imageStrip}
          contentContainerStyle={styles.imageStripContent}>
          {images.map((img, i) => (
            <Image key={i} source={{uri: img.uri}} style={styles.image} />
          ))}
        </ScrollView>
      )}

      {/* Video preview */}
      {videos.map((vid, i) => (
        <View key={i} style={styles.videoPreview}>
          <Image source={{uri: vid.uri}} style={styles.videoThumb} />
        </View>
      ))}

      {/* Text bubble */}
      {message.content ? (
        <View style={styles.bubble}>
          <Text style={styles.text} selectable>
            {message.content}
          </Text>
        </View>
      ) : null}

      {/* Audio player */}
      {audios.map((audio, i) => (
        <AudioPlayerRow key={i} uri={audio.uri} />
      ))}
    </View>
  );
});

export default UserMessageBubble;

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'flex-end',
    marginBottom: 8,
    marginRight: 12,
    marginLeft: 48,
  },
  imageStrip: {maxHeight: 120},
  imageStripContent: {
    paddingVertical: 4,
    gap: 4,
    backgroundColor: Colors.userBubble,
    borderRadius: 12,
    paddingHorizontal: 4,
  },
  image: {width: 100, height: 100, borderRadius: 8},
  videoPreview: {marginBottom: 4},
  videoThumb: {width: 100, height: 100, borderRadius: 8},
  bubble: {
    backgroundColor: Colors.userBubble,
    borderRadius: 16,
    borderBottomRightRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  text: {
    color: Colors.userBubbleText,
    fontSize: 15,
    lineHeight: 22,
  },
});
