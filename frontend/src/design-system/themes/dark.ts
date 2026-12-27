import { colors } from "../tokens/colors";

export const darkTheme = {
  background: colors.dark.bg,
  backgroundSecondary: colors.dark.bgSecondary,
  surface: colors.dark.surface,
  surfaceRaised: colors.dark.surfaceRaised,
  border: colors.dark.border,
  borderInteractive: colors.dark.borderInteractive,
  borderHover: colors.dark.borderHover,
  burgundy: colors.dark.burgundy,
  maroon: colors.dark.maroon,
  text: colors.dark.textPrimary,
  textMuted: colors.dark.textMuted,
  textDisabled: colors.dark.textDisabled,
  accent: colors.dark.accent,
  accentHover: colors.dark.accentHover,
  accentContrast: colors.primary.contrast,
  focusRing: colors.dark.accent,
} as const;
