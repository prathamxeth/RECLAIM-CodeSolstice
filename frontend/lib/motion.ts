// Motion tokens adapted from PETERIK (livescript-design.css)
export const PETERIK_EASE = [0.22, 1, 0.36, 1] as const;
export const RECLAIM_EASE = PETERIK_EASE;

export const MOTION_DURATIONS = {
  micro: 0.15,
  reveal: 0.16,
  collapse: 0.24,
  textTransition: 0.3,
  expand: 0.32,
  entrance: 0.38,
  blurReveal: 0.48,
  particle: 0.55,
  shimmerMs: 2800,
  splashTotalMs: 1450,
} as const;

export const WORD_STAGGER_S = 0.03;

export const editorialHeadlineReveal = {
  initial: { opacity: 0.85, filter: "blur(2px)", y: 6 },
  animate: { opacity: 1, filter: "blur(0px)", y: 0 },
};

export const blurToFocus = {
  initial: { opacity: 0, filter: "blur(8px)", y: 8 },
  animate: { opacity: 1, filter: "blur(0px)", y: 0 },
};

export const softFadeUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
};
