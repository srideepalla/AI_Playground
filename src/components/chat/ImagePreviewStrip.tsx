import React from 'react';
import {
  ScrollView,
  View,
  Image,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {AttachedMedia} from '../../store/types';
import {Colors} from '../../theme/colors';

interface Props {
  media: AttachedMedia[];
  onRemove: (index: number) => void;
}

/**
 * Horizontal strip of image/video/audio previews shown above the input bar.
 * Matches MNN Chat's RecyclerView (image_preview_recycler).
 */
export default function ImagePreviewStrip({media, onRemove}: Props) {
  if (!media.length) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.strip}
      contentContainerStyle={styles.content}>
      {media.map((item, index) => (
        <View key={index} style={styles.item}>
          {item.type === 'image' ? (
            <Image source={{uri: item.uri}} style={styles.preview} />
          ) : (
            <View style={[styles.preview, styles.filePlaceholder]}>
              <Icon
                name={item.type === 'video' ? 'videocam' : 'audiotrack'}
                size={28}
                color={Colors.primary}
              />
            </View>
          )}
          <TouchableOpacity
            style={styles.removeBtn}
            onPress={() => onRemove(index)}
            hitSlop={{top: 4, bottom: 4, left: 4, right: 4}}>
            <Icon name="close" size={14} color="#fff" />
          </TouchableOpacity>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: {maxHeight: 84},
  content: {paddingHorizontal: 8, paddingVertical: 6, gap: 6},
  item: {position: 'relative'},
  preview: {width: 72, height: 72, borderRadius: 8},
  filePlaceholder: {
    backgroundColor: Colors.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtn: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
