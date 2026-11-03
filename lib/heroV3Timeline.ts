// Shared timeline for the v3 homepage hero.
// Both the DOM layer (components/HeroV3.tsx) and the WebGL scene
// (components/HeroV3Scene.tsx) derive everything from one scroll progress
// value p in [0, 1], so the posters, text and camera always agree.

export const HERO_V3_MODEL_URL = '/models/lorry-v3.glb';

export type HeroPosterKey = 'a' | 'b' | 'c';

// Scroll progress each poster image is rendered at. Poster A is the landing
// state (p = 0) so the 3D canvas fades in over an identical frame.
export const POSTER_PROGRESS: Record<HeroPosterKey, number> = { a: 0, b: 0.5, c: 0.88 };

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

export function smoothstep(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// Three acts, one third of the scroll each.
export const ACT_RANGES: readonly (readonly [number, number])[] = [
  [0, 1 / 3],
  [1 / 3, 2 / 3],
  [2 / 3, 1],
];

// Fade windows sit just inside each act boundary. Around every boundary there
// is a short gap where no text is shown, so two acts never overlap, and each
// act is fully opaque for 70-85% of its range.
const FADE = 0.04;
const GAP = 0.01;

export function actOpacity(i: number, p: number) {
  const [s, e] = ACT_RANGES[i];
  const fadeIn = i === 0 ? 1 : smoothstep(s + GAP, s + GAP + FADE, p);
  const fadeOut = i === ACT_RANGES.length - 1 ? 1 : 1 - smoothstep(e - GAP - FADE, e - GAP, p);
  return fadeIn * fadeOut;
}

export function actIndexAt(p: number) {
  return p < ACT_RANGES[1][0] ? 0 : p < ACT_RANGES[2][0] ? 1 : 2;
}

// Posters stack A < B < C; B and C fade in over the one below while the
// camera moves between shots, so the background never shows through.
export function posterWeights(p: number) {
  return { b: smoothstep(0.3, 0.4, p), c: smoothstep(0.64, 0.74, p) };
}
