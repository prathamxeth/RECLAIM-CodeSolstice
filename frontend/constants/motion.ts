import { Easing } from "react-native-reanimated";

export const MOTION_CONFIG = {
  mascotEntrance: {
    duration: 533,
    easing: Easing.bezier(0.33, 1, 0.68, 1),
  },
  headlineReveal: {
    duration: 367,
    stagger: 90,
    easing: Easing.bezier(0.5, 1, 0.89, 1),
  },
  eyeMovement: {
    duration: 233,
    easing: Easing.bezier(0.5, 1, 0.89, 1),
  },
  getStartedTransform: {
    duration: 933,
    easing: Easing.bezier(0.25, 0.1, 0.25, 1),
  },
  dashboardEntrance: {
    duration: 400,
    stagger: 80,
    easing: Easing.bezier(0, 0, 0.58, 1),
  },
  checklistCompletion: {
    duration: 367,
    easing: Easing.bezier(0, 0, 0.58, 1),
  },
  reducedMotionCrossfade: {
    duration: 180,
  },
} as const;
