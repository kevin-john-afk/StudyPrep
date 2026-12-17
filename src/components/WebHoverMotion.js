import { useEffect } from 'react';
import { Platform } from 'react-native';

const HOVER_MOTION_CSS = `
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    [role="button"],
    [role="tab"] {
      transition-property: transform, opacity, box-shadow, background-color, border-color;
      transition-duration: 180ms;
      transition-timing-function: cubic-bezier(0.2, 0.75, 0.25, 1);
      transform-origin: center;
    }

    [role="button"]:hover:not([aria-disabled="true"]) {
      transform: translateY(-2px) scale(1.012);
    }

    [role="button"]:active:not([aria-disabled="true"]) {
      transform: translateY(0) scale(0.985);
      transition-duration: 100ms;
    }

    [role="tab"]:hover:not([aria-disabled="true"]) {
      transform: translateY(-1px);
    }

    [role="tab"]:active:not([aria-disabled="true"]) {
      transform: translateY(0);
      transition-duration: 100ms;
    }

    [role="checkbox"],
    [role="radio"],
    [role="link"] {
      transition-property: opacity, background-color, border-color, color;
      transition-duration: 160ms;
      transition-timing-function: ease-out;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    [role="button"],
    [role="tab"],
    [role="checkbox"],
    [role="radio"],
    [role="link"] {
      transition: none !important;
    }

    [role="button"]:hover,
    [role="tab"]:hover {
      transform: none !important;
    }
  }
`;

export default function WebHoverMotion() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    if (document.getElementById('studyprep-hover-motion')) return undefined;

    const style = document.createElement('style');
    style.id = 'studyprep-hover-motion';
    style.textContent = HOVER_MOTION_CSS;
    document.head.appendChild(style);

    return () => style.remove();
  }, []);

  return null;
}
