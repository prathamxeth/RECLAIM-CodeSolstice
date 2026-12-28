import React, { useEffect } from "react";
import { Image, StyleSheet } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { BRAND_ASSETS } from "@/constants/branding";
import { MOTION_CONFIG } from "@/constants/motion";

interface ReclaimMascotProps {
  size?: number;
  pupilOffsetX?: SharedValue<number>;
  pupilOffsetY?: SharedValue<number>;
  compactProgress?: SharedValue<number>;
  variant?: "dark" | "light";
}

export function ReclaimMascot({
  size = 220,
  compactProgress,
  variant = "dark",
}: ReclaimMascotProps) {
  const reducedMotion = useReducedMotion();
  const idleY = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) return;

    idleY.value = withRepeat(
      withSequence(
        withTiming(-4, {
          duration: 1800,
          easing: MOTION_CONFIG.mascotEntrance.easing,
        }),
        withTiming(0, {
          duration: 1800,
          easing: MOTION_CONFIG.mascotEntrance.easing,
        })
      ),
      -1,
      true
    );
  }, [idleY, reducedMotion]);

  const containerStyle = useAnimatedStyle(() => {
    const compact = compactProgress ? compactProgress.value : 0;
    const scale = 1 - compact * 0.72;
    return {
      transform: [{ translateY: idleY.value * (1 - compact) }, { scale }],
    };
  });

  const source =
    variant === "light" ? BRAND_ASSETS.mascotLight : BRAND_ASSETS.mascotDark;

  return (
    <Animated.View
      style={[styles.wrapper, { width: size, height: size }, containerStyle]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="RECLAIM companion mascot"
    >
      <Image
        source={source}
        style={{ width: size, height: size }}
        resizeMode="contain"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: "center",
    justifyContent: "center",
  },
});
