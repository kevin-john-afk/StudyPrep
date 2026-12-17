import React, { useEffect, useRef } from 'react';
import { Easing, Platform } from 'react-native';
import { ThemedAnimated as Animated } from '../theme/ThemeRuntime';
import useReducedMotion from '../hooks/useReducedMotion';

// A short entrance only; navigation and actions never wait for animation.
const animateOnThisPlatform = Platform.OS !== 'web';

export default function Entrance({ children, fill = false }) {
  const reduced = useReducedMotion();
  const animationsEnabled = animateOnThisPlatform && !reduced;
  const progress = useRef(new Animated.Value(animationsEnabled ? 0 : 1)).current;
  useEffect(() => {
    progress.stopAnimation();
    if (!animationsEnabled) {
      // Web animations run on the JS driver and can stall (throttled timers,
      // resumed tabs, interrupted gestures). A stalled fade leaves the new
      // screen at opacity 0 - an invisible screen that looks black - so web
      // content is shown immediately instead.
      progress.setValue(1);
      return undefined;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [animationsEnabled, progress]);
  return (
    <Animated.View
      style={[
        fill && { flex: 1 },
        {
          opacity: progress,
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
