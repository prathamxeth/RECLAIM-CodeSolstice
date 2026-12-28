import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { MOTION_CONFIG } from "@/constants/motion";
import { darkColors, radii, typography } from "@/constants/theme";

interface SegmentedControlProps<T extends string> {
  options: readonly { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
}

export function SegmentedControl<T extends string>({
  options,
  selected,
  onSelect,
}: SegmentedControlProps<T>) {
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === selected)
  );
  const translateX = useSharedValue(0);

  const segmentWidth = trackWidth > 0 ? (trackWidth - 8) / options.length : 0;

  useEffect(() => {
    if (segmentWidth <= 0) return;
    const target = selectedIndex * segmentWidth;
    translateX.value = reducedMotion
      ? target
      : withTiming(target, {
          duration: MOTION_CONFIG.segmentMovement.duration,
          easing: MOTION_CONFIG.segmentMovement.easing,
        });
  }, [reducedMotion, segmentWidth, selectedIndex, translateX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    width: segmentWidth,
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <View
      style={styles.track}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
    >
      {segmentWidth > 0 && (
        <Animated.View style={[styles.indicator, indicatorStyle]} />
      )}
      {options.map((opt) => {
        const isSelected = opt.value === selected;
        return (
          <Pressable
            key={opt.value}
            onPress={() => {
              if (!isSelected) {
                Haptics.selectionAsync().catch(() => {});
                onSelect(opt.value);
              }
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            style={styles.segment}
          >
            <Text
              style={[
                styles.label,
                isSelected ? styles.labelActive : styles.labelInactive,
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    backgroundColor: darkColors.surface,
    borderRadius: radii.pill,
    padding: 4,
    borderWidth: 1,
    borderColor: darkColors.border,
    height: 44,
    alignItems: "center",
  },
  indicator: {
    position: "absolute",
    left: 4,
    top: 4,
    bottom: 4,
    backgroundColor: darkColors.activeSegment,
    borderRadius: radii.pill,
  },
  segment: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  label: {
    fontFamily: typography.fonts.sansSemiBold,
    fontSize: 14,
  },
  labelActive: {
    color: darkColors.activeSegmentText,
  },
  labelInactive: {
    color: darkColors.textPrimary,
  },
});
