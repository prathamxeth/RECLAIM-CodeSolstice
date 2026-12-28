import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { MOTION_CONFIG } from "@/constants/motion";
import { darkColors, typography } from "@/constants/theme";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface CircularProgressRingProps {
  completed: number;
  total: number;
  size?: number;
}

export function CircularProgressRing({
  completed,
  total,
  size = 46,
}: CircularProgressRingProps) {
  const reducedMotion = useReducedMotion();
  const strokeWidth = 3.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.min(1, Math.max(0, completed / total)) : 0;

  const progress = useSharedValue(ratio);

  useEffect(() => {
    progress.value = reducedMotion
      ? ratio
      : withTiming(ratio, {
          duration: MOTION_CONFIG.progressChange.duration,
          easing: MOTION_CONFIG.progressChange.easing,
        });
  }, [progress, ratio, reducedMotion]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  return (
    <View
      style={[styles.container, { width: size, height: size }]}
      accessible
      accessibilityLabel={`${completed} of ${total} actions completed`}
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={darkColors.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={darkColors.mascotAccent}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          animatedProps={animatedProps}
          strokeLinecap="round"
          fill="none"
          rotation="-90"
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      <Text style={styles.label}>
        {completed}/{total}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    position: "absolute",
    fontFamily: typography.fonts.sansSemiBold,
    fontSize: 11,
    color: darkColors.textPrimary,
  },
});
