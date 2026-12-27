/**
 * EditsHub Color Tokens
 * Light Mode preserves the existing Warm Alabaster palette;
 * Dark Mode uses the Black + Deep Burgundy + Maroon + Coral Red palette.
 */

export const colors = {
  // Brand Primary Anchor
  primary: {
    DEFAULT: "#fb6b6a", // Soft Coral / Sunset Red (Light / Shared)
    hover: "#ea5857",
    active: "#d94746",
    subtle: "#fb6b6a15",
    contrast: "#ffffff",
  },

  // Dark Theme Scales (Black + Deep Burgundy + Maroon + Coral)
  dark: {
    bg: "#080809",
    bgSecondary: "#0D0D0F",
    surface: "#121214",
    surfaceRaised: "#18181B",
    border: "#29292E",
    borderInteractive: "#741522",
    borderHover: "#FF5B63",
    burgundy: "#4A1018",
    maroon: "#741522",
    accent: "#FF5B63",
    accentHover: "#FF737A",
    textPrimary: "#F5F5F5",
    textMuted: "#A1A1AA",
    textDisabled: "#71717A",
  },

  // Light Theme Scales (Pure White + Off-White Glass)
  light: {
    bg: "#ffffff",
    surface: "#F8F8FA",
    surfaceRaised: "#F8F8FA",
    border: "rgba(0, 0, 0, 0.08)",
    borderInteractive: "rgba(0, 0, 0, 0.14)",
    borderHover: "rgba(0, 0, 0, 0.18)",
    textPrimary: "#111827",
    textMuted: "#6b7280",
    textDisabled: "#9ca3af",
  },

  // Functional Status Colors
  status: {
    success: "#10b981",
    successSubtle: "#10b98115",
    warning: "#f59e0b",
    warningSubtle: "#f59e0b15",
    error: "#ef4444",
    errorSubtle: "#ef444415",
    info: "#FF5B63",
    infoSubtle: "#4A1018",
  },
} as const;
