import React, {useState} from 'react';
import {View, Text, TouchableOpacity, StyleSheet} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import Slider from '@react-native-community/slider';
import {Colors} from '../../theme/colors';

interface Props {
  uri: string;
  durationSec?: number;
}

/**
 * Audio message playback row.
 * Matches MNN Chat's layout_audio: play/pause icon + seekbar + duration text.
 */
export default function AudioPlayerRow({uri, durationSec}: Props) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [position, setPosition] = useState(0);

  const duration = durationSec ?? 0;

  const handlePlayPause = async () => {
    // TODO: integrate react-native-audio-recorder-player
    setIsPlaying(p => !p);
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={handlePlayPause} activeOpacity={0.7}>
        <Icon
          name={isPlaying ? 'pause' : 'play-arrow'}
          size={25}
          color={Colors.userBubbleText}
        />
      </TouchableOpacity>
      <Slider
        style={styles.slider}
        minimumValue={0}
        maximumValue={Math.max(duration, 1)}
        value={position}
        onValueChange={setPosition}
        minimumTrackTintColor={Colors.userBubbleText}
        maximumTrackTintColor="rgba(255,255,255,0.4)"
        thumbTintColor={Colors.userBubbleText}
      />
      <Text style={styles.duration}>
        {duration > 0 ? `${Math.round(duration)}s` : '--'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 140,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    backgroundColor: Colors.userBubble,
    borderRadius: 20,
  },
  slider: {flex: 1, height: 40},
  duration: {fontSize: 11, color: 'rgba(255,255,255,0.8)', minWidth: 24},
});
