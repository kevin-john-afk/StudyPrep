import React, { useEffect, useRef, useState } from 'react';
import { Easing } from 'react-native';
import {
  ThemedAnimated as Animated,
  ThemedPressable as Pressable,
  ThemedText as Text,
  ThemedView as View,
} from '../theme/ThemeRuntime';
import { interaction, palette, radii } from '../theme/designTokens';
import AppIcon from './AppIcon';
import useReducedMotion from '../hooks/useReducedMotion';

const styles = {
  pressable: { width: '100%', borderRadius: radii.panel },
  hovered: { opacity: 0.96 },
  focused: { borderWidth: 2, borderColor: palette.focus },
  flipHint: { flexDirection: 'row', alignItems: 'center', gap: 6 },
};

// The visible face changes while the card is edge-on, so long text can size the card naturally.
export default function FlipCard({
  flipped,
  onFlip,
  front,
  back,
  frontLabel,
  backLabel,
  cardStyle,
  labelStyle,
  textStyle,
  hintStyle,
  hintIconColor = '#decdfd',
}) {
  const rotation = useRef(new Animated.Value(0)).current;
  const [visibleBack, setVisibleBack] = useState(flipped);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    rotation.stopAnimation();
    rotation.setValue(0);
    if (visibleBack === flipped) return undefined;
    if (reduceMotion) {
      setVisibleBack(flipped);
      return undefined;
    }
    const close = Animated.timing(rotation, {
      toValue: 90,
      duration: 140,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    });
    close.start(({ finished }) => {
      if (!finished) return;
      setVisibleBack(flipped);
      rotation.setValue(-90);
      Animated.timing(rotation, {
        toValue: 0,
        duration: 160,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    });
    return () => {
      rotation.stopAnimation();
    };
  }, [flipped, reduceMotion, rotation]);

  const text = visibleBack ? back : front;
  const label = visibleBack ? backLabel : frontLabel;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Flip flashcard. ${label}: ${text}`}
      accessibilityHint="Shows the other side"
      accessibilityState={{ expanded: flipped }}
      onPress={onFlip}
      style={({ pressed, hovered, focused }) => [
        styles.pressable,
        hovered && styles.hovered,
        focused && styles.focused,
        pressed && interaction.pressed,
      ]}
    >
      <Animated.View
        style={[
          cardStyle,
          {
            transform: [
              { perspective: 1000 },
              {
                rotateY: rotation.interpolate({
                  inputRange: [-90, 90],
                  outputRange: ['-90deg', '90deg'],
                }),
              },
            ],
          },
        ]}
      >
        <Text style={labelStyle}>{label}</Text>
        <Text style={textStyle}>{text}</Text>
        <View style={styles.flipHint}>
          <AppIcon name="rotate-ccw" size={13} color={hintIconColor} />
          <Text style={hintStyle || labelStyle}>TAP TO FLIP</Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}
