// Ports of Deltarune's small helper scripts (scr_ease_in, scr_movetowards,
// scr_loop_ext, remap, ...), so attack code reads like the original.
import { angleDifference, lerp, clamp } from '../core/gml.js';

export const clamp01 = (v) => clamp(v, 0, 1);

export function movetowards(a, b, amt) {
  if (a === b) return a;
  return a > b ? Math.max(a - amt, b) : Math.min(a + amt, b);
}

export function easeIn(t, type) {
  if (type < -3 || type > 7) return t;
  switch (type) {
    case -1: { const s = 1.70158; return t * t * ((s + 1) * t - s); }
    case 0: return t;
    case 1: return -Math.cos(t * Math.PI / 2) + 1;
    case 6: return 2 ** (10 * (t - 1));
    case 7: return -(Math.sqrt(1 - t * t) - 1);
    default: return t ** type;
  }
}

export function easeOut(t, type) {
  if (type < -3 || type > 7) return t;
  switch (type) {
    case -1: { const s = 1.70158; const u = t - 1; return u * u * ((s + 1) * u + s) + 1; } // ease_out_back
    case 0: return t;
    case 1: return Math.sin(t * Math.PI / 2);
    case 2: return -t * (t - 2);
    case 6: return -(2 ** (-10 * t)) + 1;
    case 7: { const u = t - 1; return Math.sqrt(1 - u * u); }
    default: {
      const u = t - 1;
      if (type === 4) return -1 * (u ** type - 1);
      return u ** type + 1;
    }
  }
}

export function loop(v, n) {
  if (n === 0) return v;
  let r = v % n;
  if (v < 0) r += n;
  return r;
}

export function loopExt(v, a, b) {
  const range = b - a;
  if (range === 0) return v;
  const amount = v - a;
  let r = amount % range;
  if (amount < 0) r += range;
  return r + a;
}

export function pingpong(v, n) {
  if (n === 0) return v;
  let r = loop(v, n * 2);
  if (r > n) r = n * 2 - r;
  return r;
}

export const inverseLerp = (a, b, v) => (b - a === 0 ? 0 : (v - a) / (b - a));
export const remap = (a, b, c, d, v) => lerp(c, d, inverseLerp(a, b, v));

export function rotateTowards(a, b, amt) {
  const diff = angleDifference(b, a);
  return Math.abs(diff) > amt ? a + Math.sign(diff) * amt : b;
}
export const angleLerp = (a, b, t) => a + lerp(0, angleDifference(b, a), t);

// GameMaker colours are written here as '#rrggbb'.
export function mergeColor(a, b, t) {
  t = clamp01(t);
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (p, s) => (p >> s) & 255;
  const c = (s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t);
  return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0')}`;
}

// get_swordcolor (Kaizo "Sword Color" option). GameMaker stores BGR.
export function swordColor(type = 0) {
  const bgr = [16711680, 16732740, 16743013, 16749461][type] ?? 16711680;
  const r = bgr & 255; const g = (bgr >> 8) & 255; const b = (bgr >> 16) & 255;
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export const C = {
  white: '#ffffff', black: '#000000', gray: '#808080', blue: '#0000ff',
  starBlue: '#86a2ff', red: '#ff0000', yellow: '#ffff00',
};
