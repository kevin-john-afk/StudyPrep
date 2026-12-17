import { useWindowDimensions } from 'react-native';

/**
 * Shared layout breakpoints. Width is measured in logical pixels (dp), so the
 * same rules work on phones, tablets, and browser windows.
 */
export function getResponsiveLayout(width, fontScale = 1) {
  const viewportWidth = Math.max(0, width || 0);
  const compact = viewportWidth < 360;
  const phone = viewportWidth < 600;
  const tablet = viewportWidth >= 600 && viewportWidth < 1024;
  const desktop = viewportWidth >= 1024;
  const wide = viewportWidth >= 1280;
  const pagePadding = compact
    ? 16
    : phone
      ? 20
      : viewportWidth < 900
        ? 30
        : viewportWidth < 1200
          ? 40
          : 56;

  let gridColumns = 1;
  if (viewportWidth >= 1400 && fontScale < 1.2) gridColumns = 4;
  else if (viewportWidth >= 1024 && fontScale < 1.25) gridColumns = 3;
  else if (viewportWidth >= 600 && fontScale < 1.35) gridColumns = 2;
  else if (viewportWidth >= 390 && fontScale < 1.2) gridColumns = 2;

  return {
    width: viewportWidth,
    fontScale,
    compact,
    phone,
    tablet,
    desktop,
    wide,
    pagePadding,
    appMaxWidth: phone ? 560 : tablet ? 900 : wide ? 1280 : 1120,
    contentMaxWidth: phone ? 560 : tablet ? 820 : wide ? 1160 : 1040,
    gridColumns,
    twoColumn: viewportWidth >= 720 && fontScale < 1.3,
    splitLayout: viewportWidth >= 960 && fontScale < 1.25,
  };
}

export default function useResponsiveLayout() {
  const { width, height, fontScale } = useWindowDimensions();
  return { ...getResponsiveLayout(width, fontScale), height };
}

export function widthForColumns(columns) {
  return {
    1: '100%',
    2: '48.8%',
    3: '32%',
    4: '24%',
  }[Math.max(1, Math.min(4, columns || 1))];
}
