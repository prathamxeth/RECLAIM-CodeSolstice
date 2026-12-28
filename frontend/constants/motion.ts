import { Easing } from "react-native-reanimated";

export const MOTION_CONFIG = {
  headerReveal: {
    duration: 400,
    easing: Easing.bezier(0, 0, 0.58, 1),
  },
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
    duration: 380,
    stagger: 70,
    easing: Easing.bezier(0, 0, 0.58, 1),
  },
  checklistCompletion: {
    duration: 367,
    easing: Easing.bezier(0, 0, 0.58, 1),
  },
  progressChange: {
    duration: 400,
    easing: Easing.bezier(0, 0, 0.58, 1),
  },
  segmentMovement: {
    duration: 270,
    easing: Easing.bezier(0.25, 0.1, 0.25, 1),
  },
  buttonFeedback: {
    duration: 120,
  },
  reducedMotionCrossfade: {
    duration: 180,
  },
} as const;
