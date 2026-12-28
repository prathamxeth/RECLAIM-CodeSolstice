import React, { useEffect } from "react";
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { AlertCircle, Check } from "lucide-react-native";
import { MOTION_CONFIG } from "@/constants/motion";
import { darkColors, radii, spacing, typography } from "@/constants/theme";
import type { RecoveryAction } from "@/services/recoveryStorage";

interface ChecklistItemRowProps {
  action: RecoveryAction;
  onToggleComplete: (id: string) => void;
  onToggleBlocked: (id: string) => void;
}

export function ChecklistItemRow({
  action,
  onToggleComplete,
  onToggleBlocked,
}: ChecklistItemRowProps) {
  const reducedMotion = useReducedMotion();
  const isCompleted = action.status === "completed";
  const isBlocked = action.status === "blocked";

  const progress = useSharedValue(isCompleted ? 1 : 0);

  useEffect(() => {
    const duration = reducedMotion
      ? MOTION_CONFIG.reducedMotionCrossfade.duration
      : MOTION_CONFIG.checklistCompletion.duration;
    progress.value = withTiming(isCompleted ? 1 : 0, {
      duration,
      easing: MOTION_CONFIG.checklistCompletion.easing,
    });
  }, [isCompleted, progress, reducedMotion]);

  const circleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.9 + progress.value * 0.1 }],
    backgroundColor:
      progress.value > 0.5 ? darkColors.mascotAccent : "transparent",
    borderColor:
      progress.value > 0.5
        ? darkColors.mascotAccent
        : isBlocked
          ? darkColors.highlight
          : darkColors.textSecondary,
  }));

  const strikeStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
    opacity: progress.value,
  }));

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onToggleComplete(action.id);
    AccessibilityInfo.announceForAccessibility(
      isCompleted
        ? `${action.title} reopened`
        : `${action.title} marked complete`
    );
  };

  return (
    <View style={styles.row}>
      <Pressable
        onPress={handlePress}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isCompleted }}
        accessibilityLabel={action.title}
        style={styles.mainTap}
      >
        <Animated.View style={[styles.checkbox, circleStyle]}>
          {isCompleted && <Check size={14} color="#FFFFFF" strokeWidth={3} />}
        </Animated.View>

        <View style={styles.textContainer}>
          <Text
            style={[
              styles.title,
              isCompleted && styles.titleCompleted,
              isBlocked && styles.titleBlocked,
            ]}
          >
            {action.title}
          </Text>
          <Animated.View style={[styles.strikeLine, strikeStyle]} />
        </View>
      </Pressable>

      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          onToggleBlocked(action.id);
        }}
        accessibilityRole="button"
        accessibilityLabel={
          isBlocked ? `Unblock ${action.title}` : `Mark ${action.title} blocked`
        }
        style={[styles.blockButton, isBlocked && styles.blockButtonActive]}
      >
        <AlertCircle
          size={16}
          color={isBlocked ? darkColors.highlight : darkColors.textSecondary}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    paddingVertical: spacing.xs,
    gap: spacing.sm,
  },
  mainTap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    gap: spacing.sm,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: radii.pill,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  textContainer: {
    flex: 1,
    justifyContent: "center",
  },
  title: {
    fontFamily: typography.fonts.body,
    fontSize: typography.sizes.checklistItem,
    color: darkColors.textPrimary,
  },
  titleCompleted: {
    color: darkColors.textSecondary,
  },
  titleBlocked: {
    color: darkColors.highlight,
  },
  strikeLine: {
    position: "absolute",
    height: 1.5,
    backgroundColor: darkColors.textSecondary,
    top: "50%",
  },
  blockButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.sm,
  },
  blockButtonActive: {
    backgroundColor: darkColors.surfaceSecondary,
  },
});
