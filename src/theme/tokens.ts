export type ThemeMode = 'dark' | 'light';
export type ThemePreference = 'dark' | 'light' | 'system';

export interface DistillColorPalette {
  readonly bg: {
    readonly primary: string;
    readonly surface: string;
    readonly elevated: string;
    readonly glass: string;
  };
  readonly border: {
    readonly subtle: string;
    readonly strong: string;
  };
  readonly text: {
    readonly primary: string;
    readonly secondary: string;
    readonly muted: string;
  };
  readonly accent: {
    readonly focus: string;
    readonly focusPressed: string;
    readonly focusSoft: string;
    readonly ai: string;
    readonly aiPressed: string;
    readonly aiSoft: string;
  };
  readonly status: {
    readonly success: string;
    readonly warning: string;
    readonly danger: string;
  };
  readonly overlay: {
    readonly friction: string;
  };
}

export const DISTILL_COLORS: Record<ThemeMode, DistillColorPalette> = {
  dark: {
    bg: {
      primary: '#0A0A0A',
      surface: '#141414',
      elevated: '#1C1C1E',
      glass: 'rgba(20, 20, 20, 0.78)',
    },
    border: {
      subtle: '#262626',
      strong: '#3F3F46',
    },
    text: {
      primary: '#FFFFFF',
      secondary: '#A1A1AA',
      muted: '#71717A',
    },
    accent: {
      focus: '#C41E3A',
      focusPressed: '#9F1239',
      focusSoft: 'rgba(196, 30, 58, 0.14)',
      ai: '#A855F7',
      aiPressed: '#9333EA',
      aiSoft: 'rgba(168, 85, 247, 0.14)',
    },
    status: {
      success: '#22C55E',
      warning: '#F59E0B',
      danger: '#EF4444',
    },
    overlay: {
      friction: '#000000',
    },
  },
  light: {
    bg: {
      primary: '#FFFFFF',
      surface: '#F5F5F7',
      elevated: '#EAEAEF',
      glass: 'rgba(255, 255, 255, 0.82)',
    },
    border: {
      subtle: '#E4E4E7',
      strong: '#D4D4D8',
    },
    text: {
      primary: '#0A0A0A',
      secondary: '#52525B',
      muted: '#71717A',
    },
    accent: {
      focus: '#B91C32',
      focusPressed: '#9F1239',
      focusSoft: 'rgba(185, 28, 50, 0.10)',
      ai: '#9333EA',
      aiPressed: '#7E22CE',
      aiSoft: 'rgba(147, 51, 234, 0.10)',
    },
    status: {
      success: '#16A34A',
      warning: '#D97706',
      danger: '#DC2626',
    },
    overlay: {
      friction: '#000000',
    },
  },
} as const;

export const SPACING = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const RADIUS = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
} as const;

export const MOTION = {
  duration: {
    fast: 150,
    base: 250,
    slow: 400,
    breathingPulse: 4000,
  },
  spring: {
    snappy: { damping: 24, stiffness: 320, mass: 0.9 },
    gentle: { damping: 28, stiffness: 220, mass: 1 },
    sheet: { damping: 32, stiffness: 280, mass: 1 },
  },
} as const;

export const SHADOWS = {
  subtle: '0 1px 2px rgba(0, 0, 0, 0.16)',
  elevated: '0 8px 24px rgba(0, 0, 0, 0.28)',
  floating: '0 12px 32px rgba(0, 0, 0, 0.42)',
} as const;
