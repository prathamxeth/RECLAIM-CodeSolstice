// Motion reference: "Notes app onboarding whose mascot
// shrinks into the header", designed by Nikk Badlani
// (@nikkbadlani on X)
// Found on movin.design:
// https://movin.design/video/notes-app-with-orange-mascot/

import React, { useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { ReclaimMascot } from "@/components/onboarding/ReclaimMascot";
import { MOTION_CONFIG } from "@/constants/motion";
import { darkColors, radii, spacing, typography } from "@/constants/theme";
import { ONBOARDING_COMPLETE_KEY } from "./index";

export default function OnboardingScreen() {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [isTransitioning, setIsTransitioning] = useState(false);

  const mascotRef = useRef<React.ComponentRef<typeof View>>(null);
  const targetAnchorRef = useRef<React.ComponentRef<typeof View>>(null);

  const mascotTranslateY = useSharedValue(reducedMotion ? 0 : 180);
  const mascotTranslateX = useSharedValue(0);
  const mascotOpacity = useSharedValue(reducedMotion ? 0 : 1);
  const compactProgress = useSharedValue(0);

  const line1Opacity = useSharedValue(0);
  const line1Scale = useSharedValue(reducedMotion ? 1 : 0.92);
  const line2Opacity = useSharedValue(0);
  const line2Scale = useSharedValue(reducedMotion ? 1 : 0.92);
  const handOpacity = useSharedValue(0);
  const uiOpacity = useSharedValue(1);

  const pupilX = useSharedValue(0);
  const pupilY = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      mascotOpacity.value = withTiming(1, { duration: MOTION_CONFIG.reducedMotionCrossfade.duration });
      line1Opacity.value = withTiming(1, { duration: MOTION_CONFIG.reducedMotionCrossfade.duration });
      line2Opacity.value = withTiming(1, { duration: MOTION_CONFIG.reducedMotionCrossfade.duration });
      handOpacity.value = withTiming(1, { duration: MOTION_CONFIG.reducedMotionCrossfade.duration });
      return;
    }

    mascotTranslateY.value = withTiming(0, {
      duration: MOTION_CONFIG.mascotEntrance.duration,
      easing: MOTION_CONFIG.mascotEntrance.easing,
    });

    line1Opacity.value = withDelay(
      140,
      withTiming(1, {
        duration: MOTION_CONFIG.headlineReveal.duration,
        easing: MOTION_CONFIG.headlineReveal.easing,
      })
    );
    line1Scale.value = withDelay(
      140,
      withTiming(1, {
        duration: MOTION_CONFIG.headlineReveal.duration,
        easing: MOTION_CONFIG.headlineReveal.easing,
      })
    );

    line2Opacity.value = withDelay(
      140 + MOTION_CONFIG.headlineReveal.stagger,
      withTiming(1, {
        duration: MOTION_CONFIG.headlineReveal.duration,
        easing: MOTION_CONFIG.headlineReveal.easing,
      })
    );
    line2Scale.value = withDelay(
      140 + MOTION_CONFIG.headlineReveal.stagger,
      withTiming(1, {
        duration: MOTION_CONFIG.headlineReveal.duration,
        easing: MOTION_CONFIG.headlineReveal.easing,
      })
    );

    handOpacity.value = withDelay(
      140 + MOTION_CONFIG.headlineReveal.stagger * 2,
      withTiming(1, {
        duration: MOTION_CONFIG.headlineReveal.duration,
        easing: MOTION_CONFIG.headlineReveal.easing,
      })
    );

    // Subtle eye movement looking toward headline then CTA
    pupilY.value = withDelay(
      400,
      withSequence(
        withTiming(-3, { duration: MOTION_CONFIG.eyeMovement.duration, easing: MOTION_CONFIG.eyeMovement.easing }),
        withDelay(900, withTiming(3, { duration: MOTION_CONFIG.eyeMovement.duration, easing: MOTION_CONFIG.eyeMovement.easing })),
        withDelay(1200, withTiming(0, { duration: MOTION_CONFIG.eyeMovement.duration, easing: MOTION_CONFIG.eyeMovement.easing }))
      )
    );
  }, [
    handOpacity,
    line1Opacity,
    line1Scale,
    line2Opacity,
    line2Scale,
    mascotOpacity,
    mascotTranslateY,
    pupilY,
    reducedMotion,
  ]);

  const navigateToHome = () => {
    AsyncStorage.setItem(ONBOARDING_COMPLETE_KEY, "true")
      .catch(() => {})
      .finally(() => {
        router.replace("/home");
      });
  };

  const handleGetStarted = () => {
    if (isTransitioning) return;
    setIsTransitioning(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    if (reducedMotion) {
      uiOpacity.value = withTiming(
        0,
        { duration: MOTION_CONFIG.reducedMotionCrossfade.duration },
        () => runOnJS(navigateToHome)()
      );
      return;
    }

    // Measure actual native layout coordinates for continuous transformation
    mascotRef.current?.measureInWindow((mx: number, my: number, mw: number, mh: number) => {
      targetAnchorRef.current?.measureInWindow((tx: number, ty: number, tw: number, th: number) => {
        const deltaX = tx + tw / 2 - (mx + mw / 2);
        const deltaY = ty + th / 2 - (my + mh / 2);

        uiOpacity.value = withTiming(0, {
          duration: 280,
          easing: MOTION_CONFIG.getStartedTransform.easing,
        });

        compactProgress.value = withTiming(1, {
          duration: MOTION_CONFIG.getStartedTransform.duration,
          easing: MOTION_CONFIG.getStartedTransform.easing,
        });

        mascotTranslateX.value = withTiming(deltaX, {
          duration: MOTION_CONFIG.getStartedTransform.duration,
          easing: MOTION_CONFIG.getStartedTransform.easing,
        });

        mascotTranslateY.value = withTiming(
          deltaY,
          {
            duration: MOTION_CONFIG.getStartedTransform.duration,
            easing: MOTION_CONFIG.getStartedTransform.easing,
          },
          (finished) => {
            if (finished) {
              runOnJS(navigateToHome)();
            }
          }
        );
      });
    });
  };

  const uiStyle = useAnimatedStyle(() => ({
    opacity: uiOpacity.value,
  }));

  const line1Style = useAnimatedStyle(() => ({
    opacity: line1Opacity.value,
    transform: [{ scale: line1Scale.value }, { rotate: "-2deg" }],
  }));

  const line2Style = useAnimatedStyle(() => ({
    opacity: line2Opacity.value,
    transform: [{ scale: line2Scale.value }, { rotate: "1.5deg" }],
  }));

  const handStyle = useAnimatedStyle(() => ({
    opacity: handOpacity.value,
  }));

  const mascotWrapperStyle = useAnimatedStyle(() => ({
    opacity: mascotOpacity.value,
    transform: [
      { translateX: mascotTranslateX.value },
      { translateY: mascotTranslateY.value },
    ],
  }));

  const mascotSize = Math.min(width * 0.58, height * 0.3, 240);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      {/* Invisible measured anchor matching dashboard mascot position */}
      <View
        ref={targetAnchorRef}
        pointerEvents="none"
        style={styles.dashboardAnchor}
      />

      <View style={styles.container}>
        <Animated.View style={[styles.headlineGroup, uiStyle]}>
          <Animated.Text style={[styles.headlinePrimary, line1Style]}>
            Bad day?
          </Animated.Text>
          <Animated.Text style={[styles.headlineAccent, line2Style]}>
            Let&apos;s fix that.
          </Animated.Text>
          <Animated.Text style={[styles.handwritten, handStyle]}>
            One small step at a time.
          </Animated.Text>
        </Animated.View>

        <View ref={mascotRef} style={styles.mascotStage}>
          <Animated.View style={mascotWrapperStyle}>
            <ReclaimMascot
              size={mascotSize}
              pupilOffsetX={pupilX}
              pupilOffsetY={pupilY}
              compactProgress={compactProgress}
            />
          </Animated.View>
        </View>

        <Animated.View style={[styles.ctaContainer, uiStyle]}>
          <Pressable
            onPress={handleGetStarted}
            disabled={isTransitioning}
            accessibilityRole="button"
            accessibilityLabel="Get Started"
            style={({ pressed }) => [
              styles.ctaButton,
              pressed && styles.ctaButtonPressed,
            ]}
          >
            <Text style={styles.ctaText}>Get Started</Text>
          </Pressable>
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: darkColors.background,
  },
  dashboardAnchor: {
    position: "absolute",
    top: 96,
    right: 28,
    width: 60,
    height: 60,
  },
  container: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    justifyContent: "space-between",
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
  },
  headlineGroup: {
    alignItems: "flex-start",
    gap: spacing.xs,
  },
  headlinePrimary: {
    fontFamily: typography.fonts.display,
    fontSize: typography.sizes.welcomeHeadline,
    color: darkColors.textPrimary,
    lineHeight: 40,
  },
  headlineAccent: {
    fontFamily: typography.fonts.display,
    fontSize: typography.sizes.welcomeHeadline,
    color: darkColors.highlight,
    lineHeight: 40,
  },
  handwritten: {
    fontFamily: typography.fonts.handwritten,
    fontSize: typography.sizes.handwritten,
    color: darkColors.mascotAccent,
    marginTop: spacing.xs,
  },
  mascotStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaContainer: {
    paddingBottom: spacing.sm,
  },
  ctaButton: {
    height: 56,
    borderRadius: radii.pill,
    backgroundColor: darkColors.ctaBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaButtonPressed: {
    opacity: 0.88,
  },
  ctaText: {
    fontFamily: typography.fonts.bodySemiBold,
    fontSize: 16,
    color: darkColors.ctaText,
  },
});
