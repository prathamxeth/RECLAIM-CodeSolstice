export const darkColors = {
  background: "#000000",
  surface: "#171717",
  surfaceSecondary: "#1C1C1E",
  surfaceElevated: "#242426",
  mascotAccent: "#FD6301",
  warmOrange: "#FF8500",
  highlight: "#F8AC08",
  textPrimary: "#FFFFFF",
  textSecondary: "#A6A6A6",
  textSubtle: "#929292",
  border: "#303030",
  activeSegment: "#F7F7F7",
  activeSegmentText: "#0A0A0A",
  ctaBackground: "#FFFFFF",
  ctaText: "#000000",
  danger: "#FF4D4F",
  success: "#FD6301",
} as const;

export const lightColors = {
  background: "#F5F1E6",
  surface: "#FFFFFF",
  surfaceSecondary: "#ECE6D8",
  surfaceElevated: "#F9F6EE",
  mascotAccent: "#FD6301",
  warmOrange: "#FF8500",
  highlight: "#F8AC08",
  textPrimary: "#111111",
  textSecondary: "#5A5A5A",
  textSubtle: "#757575",
  border: "#D8D1C2",
  activeSegment: "#111111",
  activeSegmentText: "#FFFFFF",
  ctaBackground: "#111111",
  ctaText: "#FFFFFF",
  danger: "#D9363E",
  success: "#FD6301",
} as const;

export type ThemeColors = typeof darkColors;

export const typography = {
  fonts: {
    // Primary UI & Dashboard
    sansRegular: "PlusJakartaSans_400Regular",
    sansMedium: "PlusJakartaSans_500Medium",
    sansSemiBold: "PlusJakartaSans_600SemiBold",
    sansBold: "PlusJakartaSans_700Bold",
    sansExtraBold: "PlusJakartaSans_800ExtraBold",
    // Editorial Accent
    serifItalic: "InstrumentSerif_400Regular_Italic",
    // Handwriting (annotations only)
    handwritten: "Caveat_600SemiBold",
    // Onboarding legacy tokens
    display: "Fredoka_700Bold",
    heading: "PlusJakartaSans_700Bold",
    body: "PlusJakartaSans_400Regular",
    bodyMedium: "PlusJakartaSans_500Medium",
    bodySemiBold: "PlusJakartaSans_600SemiBold",
  },
  sizes: {
    welcomeHeadline: 34,
    headerYour: 38,
    headerRecovery: 48,
    header: 20,
    sectionHeading: 22,
    situationTitle: 21,
    cardTitle: 14,
    checklistItem: 15,
    description: 14,
    buttonLabel: 15,
    supporting: 12,
    body: 14,
    caption: 12,
    handwritten: 22,
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 20,
  xl: 28,
  xxl: 40,
} as const;

export const radii = {
  sm: 10,
  md: 16,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;
