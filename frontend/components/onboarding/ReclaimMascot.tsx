import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";
import { MOTION_CONFIG } from "@/constants/motion";
import { darkColors } from "@/constants/theme";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface ReclaimMascotProps {
  size?: number;
  pupilOffsetX?: SharedValue<number>;
  pupilOffsetY?: SharedValue<number>;
  compactProgress?: SharedValue<number>;
}

export function ReclaimMascot({
  size = 220,
  pupilOffsetX,
  pupilOffsetY,
  compactProgress,
}: ReclaimMascotProps) {
  const reducedMotion = useReducedMotion();
  const blinkScaleY = useSharedValue(1);
  const idleY = useSharedValue(0);
  const internalPupilX = useSharedValue(0);
  const internalPupilY = useSharedValue(0);

  const px = pupilOffsetX ?? internalPupilX;
  const py = pupilOffsetY ?? internalPupilY;

  useEffect(() => {
    if (reducedMotion) return;

    idleY.value = withRepeat(
      withSequence(
        withTiming(-4, { duration: 1800, easing: MOTION_CONFIG.mascotEntrance.easing }),
        withTiming(0, { duration: 1800, easing: MOTION_CONFIG.mascotEntrance.easing })
      ),
      -1,
      true
    );

    blinkScaleY.value = withRepeat(
      withSequence(
        withDelay(2800, withTiming(0.1, { duration: 90 })),
        withTiming(1, { duration: 110 })
      ),
      -1,
      false
    );
  }, [blinkScaleY, idleY, reducedMotion]);

  const containerStyle = useAnimatedStyle(() => {
    const compact = compactProgress ? compactProgress.value : 0;
    const scale = 1 - compact * 0.72;
    return {
      transform: [{ translateY: idleY.value * (1 - compact) }, { scale }],
    };
  });

  const leftPupilProps = useAnimatedProps(() => ({
    cx: 82 + px.value,
    cy: 96 + py.value,
  }));

  const rightPupilProps = useAnimatedProps(() => ({
    cx: 138 + px.value,
    cy: 96 + py.value,
  }));

  const eyeBlinkStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: blinkScaleY.value }],
  }));

  return (
    <Animated.View
      style={[styles.wrapper, { width: size, height: size }, containerStyle]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="RECLAIM companion mascot"
    >
      <Svg width={size} height={size} viewBox="0 0 220 220">
        {/* Soft organic silhouette incorporating curved recovery-path geometry */}
        <Path
          d="M110 18 C162 18, 202 54, 202 108 C202 162, 168 200, 110 200 C52 200, 18 162, 18 108 C18 54, 58 18, 110 18 Z"
          fill={darkColors.mascotAccent}
        />
        {/* Subtle curved recovery-path highlight */}
        <Path
          d="M46 138 C64 168, 108 180, 152 162"
          stroke={darkColors.highlight}
          strokeWidth={6}
          strokeLinecap="round"
          fill="none"
          opacity={0.45}
        />

        {/* Expressive white eyes */}
        <Animated.View style={eyeBlinkStyle} />
        <Circle cx={82} cy={96} r={18} fill="#FFFFFF" />
        <Circle cx={138} cy={96} r={18} fill="#FFFFFF" />

        {/* Independently animated pupils */}
        <AnimatedCircle animatedProps={leftPupilProps} r={7.5} fill="#111111" />
        <AnimatedCircle animatedProps={rightPupilProps} r={7.5} fill="#111111" />

        {/* Subtle reassuring smile */}
        <Path
          d="M92 130 Q110 143 128 130"
          stroke="#111111"
          strokeWidth={5.5}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: "center",
    justifyContent: "center",
  },
});
