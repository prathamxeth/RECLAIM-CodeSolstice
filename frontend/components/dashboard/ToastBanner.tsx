import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import Animated, { FadeInUp, FadeOutDown } from "react-native-reanimated";
import { darkColors, radii, spacing, typography } from "@/constants/theme";

interface ToastBannerProps {
  message: string | null;
  actionLabel?: string;
  onAction?: () => void;
}

export function ToastBanner({
  message,
  actionLabel,
  onAction,
}: ToastBannerProps) {
  if (!message) return null;

  return (
    <Animated.View
      entering={FadeInUp.duration(200)}
      exiting={FadeOutDown.duration(180)}
      style={styles.toast}
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.message} numberOfLines={2}>
        {message}
      </Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} style={styles.actionBtn}>
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    left: spacing.lg,
    right: 92,
    bottom: spacing.lg + 6,
    backgroundColor: darkColors.surfaceElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: darkColors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    zIndex: 20,
  },
  message: {
    flex: 1,
    fontFamily: typography.fonts.sansMedium,
    fontSize: 13,
    color: darkColors.textPrimary,
  },
  actionBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  actionText: {
    fontFamily: typography.fonts.sansBold,
    fontSize: 13,
    color: darkColors.mascotAccent,
  },
});
