import { Easing, FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';

// One motion language for the whole app: short, eased, no overshoot.
// Things fade and drift a few points into place. Nothing bounces.
export const ease = Easing.bezier(0.2, 0, 0, 1);
export const DUR = { fast: 140, base: 240, slow: 360 } as const;

/** Spring that settles without overshoot. Use for drags and sliding thumbs. */
export const settle = { damping: 28, stiffness: 320, overshootClamping: true } as const;

/** Fade in while drifting up 8pt. Stagger only the first few items so long lists never wait. */
export const enter = (index = 0) =>
  FadeInDown.duration(DUR.base)
    .delay(Math.min(index, 4) * 40)
    .easing(ease)
    .withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] });

export const fade = (delay = 0) => FadeIn.duration(DUR.base).delay(delay).easing(ease);

export const layout = LinearTransition.duration(DUR.base).easing(ease);
