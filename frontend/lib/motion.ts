// Motion tokens adapted from PETERIK (livescript-design.css)
export const PETERIK_EASE = [0.22, 1, 0.36, 1] as const;

export const MOTION_DURATIONS = {
  reveal: 0.16,
  collapse: 0.24,
  expand: 0.32,
  blurReveal: 0.48,
  splashTotalMs: 1450,
} as const;

export const blurToFocus = {
  initial: { opacity: 0, filter: "blur(8px)", y: 8 },
  animate: { opacity: 1, filter: "blur(0px)", y: 0 },
};

export const softFadeUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
};
