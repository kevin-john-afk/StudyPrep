import React, { useContext, useEffect, useRef } from 'react';
import * as Native from 'react-native';
import { isThemeMode, themes } from './designTokens';
import { useAudio } from '../lib/AudioRuntime';

export const THEME_STORAGE_KEY = '@studyprep/theme-mode-v1';
export const WEB_THEME_STORAGE_KEY = 'studyprep.themeMode.v1';

const ThemeContext = React.createContext(themes.light);

export function ThemeProvider({ children, theme }) {
  return React.createElement(ThemeContext.Provider, { value: theme || themes.light }, children);
}

export function useTheme() {
  return useContext(ThemeContext);
}

function parseColor(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'white') return { r: 255, g: 255, b: 255, a: 1 };
  if (normalized === 'black') return { r: 0, g: 0, b: 0, a: 1 };
  if (normalized === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };

  if (normalized.startsWith('#')) {
    const hex = normalized.slice(1);
    if (![3, 4, 6, 8].includes(hex.length) || !/^[\da-f]+$/i.test(hex)) return null;
    const expanded = hex.length <= 4
      ? [...hex].map((character) => character + character).join('')
      : hex;
    const hasAlpha = expanded.length === 8;
    return {
      r: Number.parseInt(expanded.slice(0, 2), 16),
      g: Number.parseInt(expanded.slice(2, 4), 16),
      b: Number.parseInt(expanded.slice(4, 6), 16),
      a: hasAlpha ? Number.parseInt(expanded.slice(6, 8), 16) / 255 : 1,
    };
  }

  const rgbMatch = normalized.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/);
  if (!rgbMatch) return null;
  return {
    r: Math.max(0, Math.min(255, Number(rgbMatch[1]))),
    g: Math.max(0, Math.min(255, Number(rgbMatch[2]))),
    b: Math.max(0, Math.min(255, Number(rgbMatch[3]))),
    a: rgbMatch[4] === undefined ? 1 : Math.max(0, Math.min(1, Number(rgbMatch[4]))),
  };
}

function getColorMetrics({ r, g, b }) {
  const channels = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const delta = maximum - minimum;
  const lightness = (maximum + minimum) / 2;
  let hue = 0;
  if (delta) {
    if (maximum === red) hue = ((green - blue) / delta) % 6;
    else if (maximum === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue = (hue * 60 + 360) % 360;
  }
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  return { luminance, lightness, saturation, hue };
}

function getColorFamily(hue) {
  if (hue < 15 || hue >= 350) return 'Red';
  if (hue < 42) return 'Orange';
  if (hue < 68) return 'Gold';
  if (hue < 155) return 'Green';
  if (hue < 205) return 'Teal';
  if (hue < 245) return 'Blue';
  if (hue < 320) return 'Purple';
  return 'Pink';
}

function getThemeValue(theme, key, fallback) {
  return theme[key] || fallback;
}

function getInteractiveFill(theme, family, interactionState) {
  const suffix = interactionState?.pressed
    ? 'Pressed'
    : interactionState?.hovered
      ? 'Hover'
      : '';
  return getThemeValue(
    theme,
    `fill${family}${suffix}`,
    getThemeValue(theme, `fill${family}`, theme.accentFill),
  );
}

function mapTextColor(color, theme, family, metrics) {
  const { luminance, lightness, saturation } = metrics;
  if (saturation < 0.14) {
    if (lightness > 0.94) return theme.textOnAccent;
    if (luminance < 0.12) return theme.text;
    if (luminance < 0.34) return theme.textSecondary;
    return theme.textMuted;
  }
  // Keep intentionally pale foregrounds used over dark hero, unit, and media surfaces.
  if (lightness > 0.82 && saturation < 0.48) return color;
  return getThemeValue(theme, `accent${family}`, theme.accentText);
}

function mapBackgroundColor(color, theme, family, metrics, context, alpha) {
  const { lightness, saturation } = metrics;
  if (alpha < 1) {
    if (alpha > 0.82 && saturation < 0.12 && lightness > 0.94) {
      const surface = parseColor(theme.surface);
      return `rgba(${Math.round(surface.r)}, ${Math.round(surface.g)}, ${Math.round(surface.b)}, ${alpha})`;
    }
    return color;
  }

  if (context.isCompactMark && family) {
    return getThemeValue(theme, `accent${family}`, theme.accent);
  }
  if (context.isInteractive && family) {
    return getInteractiveFill(theme, family, context.interactionState);
  }
  if (context.isPage && lightness > 0.82) return theme.background;
  if (family && saturation >= 0.17) {
    if (lightness > 0.9 && saturation < 0.28) return theme.surfaceSubtle;
    return getThemeValue(theme, `surface${family}`, theme.surfaceMuted);
  }

  if (lightness > 0.97) return theme.surface;
  if (lightness > 0.82) return theme.surfaceSubtle;
  if (lightness > 0.56) return theme.surfaceMuted;
  if (lightness > 0.3) return theme.surfaceRaised;
  return theme.background;
}

/** Convert a legacy light color to its semantic dark-theme role. Light stays untouched. */
export function resolveSemanticColor(value, role, theme, context = {}) {
  if (theme?.name !== 'dark' || typeof value !== 'string') return value;
  const parsed = parseColor(value);
  if (!parsed || parsed.a === 0) return value;
  const metrics = getColorMetrics(parsed);
  const family = metrics.saturation >= 0.14 ? getColorFamily(metrics.hue) : null;

  if (role === 'shadow') return theme.shadow;
  if (role === 'focus') return theme.focus;
  if (role === 'border') {
    if (context.interactionState?.focused) return theme.focus;
    if (metrics.saturation < 0.18 && metrics.lightness > 0.8 && parsed.a > 0.25) return value;
    if (parsed.a < 0.5 && metrics.saturation < 0.18) return theme.border;
    if (family) return getThemeValue(theme, `border${family}`, theme.borderStrong);
    if (metrics.lightness > 0.78) return theme.borderSubtle;
    return theme.border;
  }
  if (role === 'background') {
    return mapBackgroundColor(value, theme, family, metrics, context, parsed.a);
  }
  return mapTextColor(value, theme, family, metrics);
}

function getColorRole(property, isText) {
  if (/^background(Color)?$/.test(property)) return 'background';
  if (/^border.*Color$/.test(property)) return 'border';
  if (property === 'outlineColor') return 'focus';
  if (/^(shadow|textShadow)Color$/.test(property)) return 'shadow';
  if (property === 'textDecorationColor') return 'text';
  if (/^(placeholderTextColor|selectionColor|tintColor|fill|stroke|stopColor)$/.test(property)) return 'icon';
  if (property === 'color') return isText ? 'text' : 'icon';
  return null;
}

function isCompactColorMark(style) {
  if (!style || typeof style !== 'object') return false;
  const width = typeof style.width === 'number' ? style.width : null;
  const height = typeof style.height === 'number' ? style.height : null;
  return Boolean(
    (height !== null && height > 0 && height <= 12) ||
    (width !== null && width > 0 && width <= 10 && height !== null && height <= 24),
  );
}

function transformStyle(style, theme, context) {
  if (typeof style === 'function') {
    return (...args) => transformStyle(style(...args), theme, {
      ...context,
      interactionState: args[0] && typeof args[0] === 'object' ? args[0] : context.interactionState,
    });
  }
  if (!style || theme?.name !== 'dark') return style;

  let flattened;
  try {
    flattened = Native.StyleSheet.flatten(style);
  } catch {
    return style;
  }
  if (!flattened || typeof flattened !== 'object') return style;
  const styleContext = { ...context, isCompactMark: isCompactColorMark(flattened) };
  const converted = {};
  Object.entries(flattened).forEach(([property, value]) => {
    const role = getColorRole(property, context.isText);
    converted[property] = role && typeof value === 'string'
      ? resolveSemanticColor(value, role, theme, styleContext)
      : value;
  });
  return converted;
}

function makeComponentContext(type, props) {
  const role = props.accessibilityRole;
  const isInteractive =
    type === Native.Pressable ||
    type === Native.TouchableOpacity ||
    type === Native.TouchableHighlight ||
    type === Native.TouchableWithoutFeedback ||
    typeof props.onPress === 'function' ||
    role === 'button' ||
    role === 'radio' ||
    role === 'link';
  return {
    isInteractive,
    isPage: type === Native.SafeAreaView,
    isText: type === Native.Text || type === Native.TextInput,
  };
}

function transformProps(props, type, theme) {
  const context = makeComponentContext(type, props);
  const transformed = { ...props };
  for (const property of ['style', 'contentContainerStyle', 'imageStyle', 'columnWrapperStyle']) {
    if (Object.prototype.hasOwnProperty.call(props, property)) {
      transformed[property] = transformStyle(props[property], theme, context);
    }
  }

  for (const property of [
    'color',
    'backgroundColor',
    'borderColor',
    'placeholderTextColor',
    'selectionColor',
    'tintColor',
    'fill',
    'stroke',
    'stopColor',
  ]) {
    if (typeof props[property] !== 'string') continue;
    const role = getColorRole(property, context.isText);
    if (role) transformed[property] = resolveSemanticColor(props[property], role, theme, context);
  }

  if (type === Native.Text || type === Native.TextInput) {
    transformed.style = [{ color: theme.text }, transformed.style];
    if (type === Native.TextInput && !props.placeholderTextColor) {
      transformed.placeholderTextColor = theme.textMuted;
    }
  }
  if (type === Native.StatusBar) {
    transformed.barStyle = 'light-content';
    transformed.backgroundColor = theme.background;
  }
  return transformed;
}

function createThemedPrimitive(Primitive, label) {
  const ThemedPrimitive = React.forwardRef((props, ref) => {
    const theme = useTheme();
    if (theme?.name !== 'dark') {
      return React.createElement(Primitive, { ...props, ref });
    }
    return React.createElement(Primitive, { ...transformProps(props, Primitive, theme), ref });
  });
  ThemedPrimitive.displayName = `Themed(${label})`;
  return ThemedPrimitive;
}

function createThemedInteractivePrimitive(Primitive, label) {
  const ThemedPrimitive = React.forwardRef((props, ref) => {
    const theme = useTheme();
    const { handleThemedPress } = useAudio();
    const themedProps = theme?.name === 'dark'
      ? transformProps(props, Primitive, theme)
      : props;
    if (typeof props.onPress !== 'function' || props.disabled) {
      return React.createElement(Primitive, { ...themedProps, ref });
    }
    const onPress = (event) => {
      // A sound failure must never swallow the navigation behind the tap.
      try {
        handleThemedPress();
      } catch {
        // Ignore audio problems; the press still has to run.
      }
      return props.onPress(event);
    };
    return React.createElement(Primitive, { ...themedProps, onPress, ref });
  });
  ThemedPrimitive.displayName = `Themed(${label})`;
  return ThemedPrimitive;
}

export const ThemedSafeAreaView = createThemedPrimitive(Native.SafeAreaView, 'SafeAreaView');
export const ThemedScrollView = createThemedPrimitive(Native.ScrollView, 'ScrollView');
export const ThemedView = createThemedPrimitive(Native.View, 'View');
export const ThemedText = createThemedInteractivePrimitive(Native.Text, 'Text');
export const ThemedTextInput = createThemedPrimitive(Native.TextInput, 'TextInput');
export const ThemedImage = createThemedPrimitive(Native.Image, 'Image');
export const ThemedImageBackground = createThemedPrimitive(Native.ImageBackground, 'ImageBackground');
export const ThemedPressable = createThemedInteractivePrimitive(Native.Pressable, 'Pressable');
export const ThemedStatusBar = createThemedPrimitive(Native.StatusBar, 'StatusBar');
export const ThemedModal = createThemedPrimitive(Native.Modal, 'Modal');
export const ThemedTouchableOpacity = createThemedInteractivePrimitive(Native.TouchableOpacity, 'TouchableOpacity');

export const ThemedAnimated = {
  ...Native.Animated,
  View: createThemedPrimitive(Native.Animated.View, 'Animated.View'),
  Text: createThemedPrimitive(Native.Animated.Text, 'Animated.Text'),
  Image: createThemedPrimitive(Native.Animated.Image, 'Animated.Image'),
};

/** A brief, reduced-motion-aware fade softens native theme changes. */
export function ThemeTransition({ children, themeName, reduceMotion = false }) {
  const opacity = useRef(new Native.Animated.Value(1)).current;
  const previousTheme = useRef(themeName);

  useEffect(() => {
    if (previousTheme.current === themeName) return undefined;
    previousTheme.current = themeName;
    if (reduceMotion) {
      opacity.setValue(1);
      return undefined;
    }
    opacity.setValue(0.94);
    const animation = Native.Animated.timing(opacity, {
      toValue: 1,
      duration: 170,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [opacity, reduceMotion, themeName]);

  return React.createElement(Native.Animated.View, { style: { flex: 1, opacity } }, children);
}

export function readWebThemeMode() {
  if (Native.Platform.OS !== 'web' || typeof window === 'undefined') return 'light';
  try {
    const storedMode = window.localStorage.getItem(WEB_THEME_STORAGE_KEY);
    return isThemeMode(storedMode) ? storedMode : 'light';
  } catch {
    return 'light';
  }
}

/** Keep the web canvas and browser chrome in sync with the React Native theme. */
export function applyThemeToDocument(themeName, themeMode) {
  if (Native.Platform.OS !== 'web' || typeof document === 'undefined') return;
  const theme = themes[themeName] || themes.light;
  const root = document.documentElement;
  root.dataset.theme = theme.name;
  root.dataset.themeMode = isThemeMode(themeMode) ? themeMode : 'system';
  root.classList.add('studyprep-theme-ready');
  root.style.colorScheme = theme.colorScheme;
  root.style.backgroundColor = theme.background;
  if (document.body) document.body.style.backgroundColor = theme.background;

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) themeColorMeta.content = theme.browserThemeColor;
}
