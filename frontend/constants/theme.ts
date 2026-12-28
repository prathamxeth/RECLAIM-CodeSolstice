export const darkColors = {
  background: "#000000",
  surfaceElevated: "#1A1A1A",
  surfaceSecondary: "#141414",
  mascotAccent: "#FD6301",
  highlight: "#F8AC08",
  textPrimary: "#FFFFFF",
  textSecondary: "#A1A1A1",
  border: "#2A2A2A",
  ctaBackground: "#FFFFFF",
  ctaText: "#000000",
  danger: "#FF4D4F",
  success: "#FD6301",
} as const;

export const lightColors = {
  background: "#F5F1E6",
  surfaceElevated: "#FFFFFF",
  surfaceSecondary: "#ECE6D8",
  mascotAccent: "#FD6301",
  highlight: "#F8AC08",
  textPrimary: "#111111",
  textSecondary: "#5A5A5A",
  border: "#D8D1C2",
  ctaBackground: "#111111",
  ctaText: "#FFFFFF",
  danger: "#D9363E",
  success: "#FD6301",
} as const;

export type ThemeColors = typeof darkColors;

export const typography = {
  fonts: {
    display: "Fredoka_700Bold",
    heading: "Poppins_700Bold",
    body: "Poppins_400Regular",
    bodyMedium: "Poppins_500Medium",
    bodySemiBold: "Poppins_600SemiBold",
    handwritten: "Caveat_600SemiBold",
  },
  sizes: {
    welcomeHeadline: 34,
    header: 20,
    cardTitle: 14,
    checklistItem: 14,
    body: 14,
    caption: 12,
    handwritten: 22,
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radii = {
  sm: 8,
  md: 14,
  lg: 20,
  pill: 999,
} as const;
