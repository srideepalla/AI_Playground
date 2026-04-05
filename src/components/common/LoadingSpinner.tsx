import React, {useEffect, useRef} from 'react';
import {Animated, StyleSheet, View} from 'react-native';
import {Colors} from '../../theme/colors';

/**
 * Fading-circle loading animation matching MNN Chat's SpinKitView (FadingCircle).
 * 8 dots fading in sequence around a circle.
 */
export default function LoadingSpinner({size = 40, color = Colors.primary}: {
  size?: number;
  color?: string;
}) {
  const dots = 8;
  const anims = useRef(Array.from({length: dots}, () => new Animated.Value(0.2))).current;

  useEffect(() => {
    const animations = anims.map((anim, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * (1000 / dots)),
          Animated.timing(anim, {toValue: 1, duration: 400, useNativeDriver: true}),
          Animated.timing(anim, {toValue: 0.2, duration: 600, useNativeDriver: true}),
          Animated.delay((dots - i - 1) * (1000 / dots)),
        ]),
      ),
    );
    animations.forEach(a => a.start());
    return () => animations.forEach(a => a.stop());
  }, [anims]);

  return (
    <View style={[styles.container, {width: size, height: size}]}>
      {anims.map((anim, i) => {
        const angle = (i / dots) * 2 * Math.PI;
        const r = size * 0.35;
        const dotSize = size * 0.15;
        return (
          <Animated.View
            key={i}
            style={[
              styles.dot,
              {
                width: dotSize,
                height: dotSize,
                borderRadius: dotSize / 2,
                backgroundColor: color,
                opacity: anim,
                left: size / 2 + r * Math.cos(angle) - dotSize / 2,
                top: size / 2 + r * Math.sin(angle) - dotSize / 2,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {position: 'relative'},
  dot: {position: 'absolute'},
});
