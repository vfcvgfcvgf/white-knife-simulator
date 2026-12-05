// Loads the sprites, collision masks and bitmap fonts extracted from the
// game's data.win (see tools/export_web.py) and draws them the way
// GameMaker's draw_sprite_ext does: origin, scale, rotation, alpha, blend.

const assets = {
  sprites: {},   // name -> { img, w, h, ox, oy, frames, bbox }
  masks: {},     // name -> { w, h, ox, oy, bbox, mode, mw, mh, frames: [Uint8Array] }
  fonts: {},     // name -> { img, lineHeight, glyphs: Map(charCode -> [sx,sy,sw,sh,shift,offset]) }
  ready: false,
};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`failed to load ${src}`));
    img.src = src;
  });
}

export async function loadAssets(base = 'assets/') {
  const manifest = await fetch(`${base}manifest.json`).then((r) => r.json());

  const jobs = [];
  for (const [name, s] of Object.entries(manifest.sprites)) {
    jobs.push(loadImage(`${base}sprites/${name}.png`).then((img) => {
      assets.sprites[name] = { ...s, img };
    }));
  }
  for (const [name, f] of Object.entries(manifest.fonts)) {
    jobs.push(loadImage(`${base}fonts/${name}.png`).then((img) => {
      const glyphs = new Map();
      for (const [code, g] of Object.entries(f.glyphs)) glyphs.set(Number(code), g);
      assets.fonts[name] = { img, lineHeight: f.lineHeight, glyphs, tints: new Map() };
    }));
  }
  for (const [name, m] of Object.entries(manifest.masks)) {
    // Collision info per sprite: bbox, and for precise sprites one packed
    // bit mask per frame (rows of ceil(w/8) bytes, MSB first).
    const frames = (m.frames || []).map((b64) => {
      const raw = atob(b64);
      const mw = m.mw || m.w;
      const mh = m.mh || m.h;
      const stride = (mw + 7) >> 3;
      const bits = new Uint8Array(mw * mh);
      for (let y = 0; y < mh; y++) {
        for (let x = 0; x < mw; x++) {
          bits[y * mw + x] = (raw.charCodeAt(y * stride + (x >> 3)) >> (7 - (x & 7))) & 1;
        }
      }
      return bits;
    });
    assets.masks[name] = { ...m, mw: m.mw || m.w, mh: m.mh || m.h, frames, bits: frames[0] };
  }
  await Promise.all(jobs);
  assets.ready = true;
  return assets;
}

export const getSprite = (name) => assets.sprites[name];

// sprite_create_from_surface: register a sprite made at runtime from a
// canvas (one frame per `w` pixels across).
let dynId = 0;
export function registerSprite(name, { img, w, h, ox = 0, oy = 0, frames = 1 }) {
  assets.sprites[name] = { img, w, h, ox, oy, frames, bbox: [0, 0, w - 1, h - 1], key: `dyn${dynId++}` };
  return name;
}
export function freeSprite(name) { delete assets.sprites[name]; }
export const getMask = (name) => assets.masks[name];
export const getFont = (name) => assets.fonts[name];

// GameMaker draw_sprite_ext. `angle` is in degrees, counter-clockwise.
export function drawSprite(ctx, name, frame, x, y, xs = 1, ys = 1, angle = 0, alpha = 1, blend = null) {
  const s = assets.sprites[name];
  // GameMaker clamps alpha to 0..1; canvas would ignore a negative value
  // and draw fully opaque instead.
  if (!s || !(alpha > 0) || xs === 0 || ys === 0) return;
  if (alpha > 1) alpha = 1;
  const img = blend && blend !== '#ffffff' ? tintedStrip(s, blend) : s.img;
  const f = ((Math.floor(frame) % s.frames) + s.frames) % s.frames;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  if (angle) ctx.rotate((-angle * Math.PI) / 180);
  if (s.nineSlice) drawNineSlice(ctx, img, f, s, xs, ys);
  else {
    ctx.scale(xs, ys);
    ctx.drawImage(img, f * s.w, 0, s.w, s.h, -s.ox, -s.oy, s.w, s.h);
  }
  ctx.restore();
}

// Nine-slice sprites (GameMaker 2.3): when scaled, the borders keep their
// size in pixels and only the edges and centre stretch. The box sprites
// spr_battlebg_stretch (2px) and spr_battlebg_stretch_hitbox (4px) use it.
function drawNineSlice(ctx, img, f, s, xs, ys) {
  const ns = s.nineSlice;
  ctx.scale(Math.sign(xs) || 1, Math.sign(ys) || 1);
  const ax = Math.abs(xs);
  const ay = Math.abs(ys);
  const W = s.w * ax;
  const H = s.h * ay;
  // Borders shrink with the sprite only when it is smaller than them.
  const kx = Math.min(1, W / (ns.l + ns.r));
  const ky = Math.min(1, H / (ns.t + ns.b));
  const sxs = [0, ns.l, s.w - ns.r, s.w];
  const sys = [0, ns.t, s.h - ns.b, s.h];
  const dws = [ns.l * kx, W - (ns.l + ns.r) * kx, ns.r * kx];
  const dhs = [ns.t * ky, H - (ns.t + ns.b) * ky, ns.b * ky];
  let dy = -s.oy * ay;
  for (let j = 0; j < 3; j++) {
    let dx = -s.ox * ax;
    const sh = sys[j + 1] - sys[j];
    for (let i = 0; i < 3; i++) {
      const sw = sxs[i + 1] - sxs[i];
      if (sw > 0 && sh > 0 && dws[i] > 0 && dhs[j] > 0) {
        ctx.drawImage(img, f * s.w + sxs[i], sys[j], sw, sh, dx, dy, dws[i], dhs[j]);
      }
      dx += dws[i];
    }
    dy += dhs[j];
  }
}

// Fonts are white glyphs; draw_set_color tints them. Tinted copies of the
// font texture are cached per colour.
function tinted(font, color) {
  if (color === '#ffffff' || color === '#fff') return font.img;
  let c = font.tints.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = font.img.width;
    c.height = font.img.height;
    const g = c.getContext('2d');
    g.drawImage(font.img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    font.tints.set(color, c);
  }
  return c;
}

export function textWidth(fontName, text) {
  const font = assets.fonts[fontName];
  if (!font) return 0;
  let w = 0;
  for (const ch of text) {
    const g = font.glyphs.get(ch.codePointAt(0)) || font.glyphs.get(63);
    if (g) w += g[4];
  }
  return w;
}

// GameMaker draw_text with a sprite-sheet font. Supports \n line breaks.
// `advance` forces a fixed character width (the text writer's hspace) and
// `lineHeight` the line spacing (vspace); fonts in this data.win store 0.
export function drawBitmapText(ctx, fontName, text, x, y, { color = '#ffffff', align = 'left', xs = 1, ys = 1, alpha = 1, advance = 0, lineHeight = 0 } = {}) {
  const font = assets.fonts[fontName];
  if (!font) return;
  const img = tinted(font, color);
  const lines = String(text).split('\n');
  ctx.save();
  ctx.globalAlpha *= alpha;
  const lh = lineHeight || font.lineHeight || (fontName === 'fnt_mainbig' ? 32 : fontName === 'fnt_main' ? 16 : 8);
  lines.forEach((line, li) => {
    const w = (advance ? advance * [...line].length : textWidth(fontName, line)) * xs;
    let cx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    const cy = y + li * lh * ys;
    for (const ch of line) {
      const g = font.glyphs.get(ch.codePointAt(0)) || font.glyphs.get(63);
      if (!g) continue;
      const [sx, sy, sw, sh, shift, offset] = g;
      if (sw > 0) ctx.drawImage(img, sx, sy, sw, sh, Math.round(cx + offset * xs), Math.round(cy), sw * xs, sh * ys);
      cx += (advance || shift) * xs;
    }
  });
  ctx.restore();
}

// Sprite-strip number fonts. spr_numbersfontsmall is "0123456789-+"
// (the HP font), spr_numbersfontbig is "0123456789+-%" (damage numbers).
const NUMBER_CHARSETS = { spr_numbersfontsmall: '0123456789-+', spr_numbersfontbig: '0123456789+-%' };
export function drawSpriteNumber(ctx, spriteName, value, x, y, { align = 'left', sep = 2, color = null } = {}) {
  const s = assets.sprites[spriteName];
  if (!s) return;
  const chars = NUMBER_CHARSETS[spriteName] || '0123456789';
  const str = String(value);
  const w = str.length * (s.w + sep) - sep;
  let cx = align === 'right' ? x - w : x;
  for (const ch of str) {
    const i = chars.indexOf(ch);
    if (i >= 0) {
      if (color) drawTintedFrame(ctx, s, i, cx, y, color);
      else ctx.drawImage(s.img, i * s.w, 0, s.w, s.h, cx, y, s.w, s.h);
    }
    cx += s.w + sep;
  }
}

// GameMaker image_blend multiplies every pixel by the colour.
const frameTints = new Map();
function tintedStrip(s, color) {
  const key = `${s.key || s.img.src}|${color}`;
  let c = frameTints.get(key);
  if (!c) {
    // Colours that change every frame would otherwise grow this forever.
    if (frameTints.size > 600) frameTints.clear();
    c = document.createElement('canvas');
    c.width = s.img.width;
    c.height = s.img.height;
    const g = c.getContext('2d');
    g.drawImage(s.img, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(s.img, 0, 0);
    frameTints.set(key, c);
  }
  return c;
}
function drawTintedFrame(ctx, s, frame, x, y, color) {
  ctx.drawImage(tintedStrip(s, color), frame * s.w, 0, s.w, s.h, x, y, s.w, s.h);
}

// draw_text_color for one character with a vertical gradient (top colour to
// bottom colour across the glyph cell), as the text writer draws shadows.
const gradCache = new Map();
export function drawGlyphGradient(ctx, fontName, ch, x, y, top, bottom, alpha = 1) {
  const font = assets.fonts[fontName];
  if (!font || !(alpha > 0)) return 0;
  const g = font.glyphs.get(ch.codePointAt(0)) || font.glyphs.get(63);
  if (!g) return 0;
  const [sx, sy, sw, sh, shift, offset] = g;
  if (sw > 0) {
    const key = `${fontName}|${ch}|${top}|${bottom}`;
    let c = gradCache.get(key);
    if (!c) {
      if (gradCache.size > 2000) gradCache.clear();
      c = document.createElement('canvas');
      c.width = sw; c.height = sh;
      const cg = c.getContext('2d');
      cg.drawImage(font.img, sx, sy, sw, sh, 0, 0, sw, sh);
      cg.globalCompositeOperation = 'source-in';
      if (top === bottom) cg.fillStyle = top;
      else {
        const grd = cg.createLinearGradient(0, 0, 0, sh);
        grd.addColorStop(0, top);
        grd.addColorStop(1, bottom);
        cg.fillStyle = grd;
      }
      cg.fillRect(0, 0, sw, sh);
      gradCache.set(key, c);
    }
    ctx.save();
    ctx.globalAlpha *= Math.min(1, alpha);
    ctx.drawImage(c, Math.round(x + offset), Math.round(y));
    ctx.restore();
  }
  return shift;
}

// A canvas multiplied by a colour (draw_surface_ext's colour argument).
// Cached by the canvas and its `version`, which callers bump on change.
const canvasTints = new WeakMap();
export function tintCanvas(src, color) {
  if (!color || color === '#ffffff') return src;
  let m = canvasTints.get(src);
  if (!m) { m = new Map(); canvasTints.set(src, m); }
  const key = `${src.version || 0}|${color}`;
  let c = m.get(key);
  if (!c) {
    m.clear();
    c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(src, 0, 0);
    m.set(key, c);
  }
  return c;
}

// draw_sprite_general with no rotation: the part (left, top, w, h) of one
// frame, its top-left corner at (x, y). A negative w/h reads the texture
// backwards and draws backwards, which cancels out, like GameMaker.
export function drawSpritePart(ctx, name, frame, left, top, w, h, x, y, xs = 1, ys = 1, blend = null, alpha = 1) {
  const s = assets.sprites[name];
  if (!s || !(alpha > 0) || w === 0 || h === 0 || xs === 0 || ys === 0) return;
  if (alpha > 1) alpha = 1;
  const img = blend && blend !== '#ffffff' ? tintedStrip(s, blend) : s.img;
  const f = ((Math.floor(frame) % s.frames) + s.frames) % s.frames;
  // Clip the source to the frame (GameMaker shows nothing past its edges).
  let sx0 = left; let sx1 = left + w; let sy0 = top; let sy1 = top + h;
  let dx0 = x; let dx1 = x + w * xs; let dy0 = y; let dy1 = y + h * ys;
  const clipAxis = (a0, a1, d0, d1, max) => {
    const lo = Math.max(0, Math.min(a0, a1));
    const hi = Math.min(max, Math.max(a0, a1));
    if (hi <= lo) return null;
    const t0 = (lo - a0) / (a1 - a0);
    const t1 = (hi - a0) / (a1 - a0);
    return [lo, hi, d0 + (d1 - d0) * t0, d0 + (d1 - d0) * t1];
  };
  const cx = clipAxis(sx0, sx1, dx0, dx1, s.w);
  const cy = clipAxis(sy0, sy1, dy0, dy1, s.h);
  if (!cx || !cy) return;
  [sx0, sx1, dx0, dx1] = cx;
  [sy0, sy1, dy0, dy1] = cy;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(img, f * s.w + sx0, sy0, sx1 - sx0, sy1 - sy0,
    Math.min(dx0, dx1), Math.min(dy0, dy1), Math.abs(dx1 - dx0), Math.abs(dy1 - dy0));
  ctx.restore();
}
