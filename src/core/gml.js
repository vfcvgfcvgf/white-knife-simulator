// GameMaker-style math helpers, so code ported from the decompiled game
// reads almost line-for-line the same. Angles are in degrees and y points
// down, exactly like GameMaker.

const DEG = Math.PI / 180;

export const lengthdirX = (len, dir) => len * Math.cos(dir * DEG);
export const lengthdirY = (len, dir) => -len * Math.sin(dir * DEG);

export function pointDirection(x1, y1, x2, y2) {
  const d = Math.atan2(-(y2 - y1), x2 - x1) / DEG;
  return d < 0 ? d + 360 : d;
}

export const pointDistance = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

// Signed shortest difference from `src` to `dest`, in (-180, 180].
export function angleDifference(dest, src) {
  let d = ((dest - src) % 360 + 540) % 360 - 180;
  return d === -180 ? 180 : d;
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);

// Deltarune's scr_approach: move `a` toward `b` by at most `amount`.
export function approach(a, b, amount) {
  if (a < b) return Math.min(a + amount, b);
  return Math.max(a - amount, b);
}

// GameMaker's round() uses banker's rounding (round half to even).
export function gmlRound(v) {
  const r = Math.round(v);
  return Math.abs(v % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}
