// The Knight battle's background, ported from:
//   obj_dw_snow_zone_parallax (Draw)  - the room behind the battle
//   obj_bgfountaintest (Create/Draw)  - the Knight's ocean + fountain layer
//   obj_darkener (Create/Draw)        - darkening during enemy turns
// The battle happens in room_dw_snow_zone with the camera at (2230, 0)
// (obj_ch3_PTB02: c_pan(2230, cameray(), 40) before scr_battle(115)).

import { defineObject } from '../gml/runtime.js';
import { getSprite } from '../core/assets.js';
import { mergeColor } from '../gml/helpers.js';

export const CAMERA = { x: 2230, y: 0, w: 640, h: 480 };
const ROOM_W = 2960;

// draw_sprite_part_ext: a region of one frame (sprite pixels), scaled,
// drawn from its top-left corner (the origin is ignored).
function drawPart(g, name, frame, left, top, w, h, x, y, xs, ys, color = '#ffffff', alpha = 1) {
  const sp = getSprite(name);
  if (!sp) return;
  let l = left; let t = top; let ww = w; let hh = h; let dx = x; let dy = y;
  if (l < 0) { ww += l; dx -= l * xs; l = 0; }
  if (t < 0) { hh += t; dy -= t * ys; t = 0; }
  ww = Math.min(ww, sp.w - l);
  hh = Math.min(hh, sp.h - t);
  if (ww <= 0 || hh <= 0) return;
  const f = ((Math.floor(frame) % sp.frames) + sp.frames) % sp.frames;
  const img = color.toLowerCase() === '#ffffff' ? sp.img : tinted(sp, color);
  g.save();
  g.globalAlpha *= alpha;
  g.drawImage(img, f * sp.w + l, t, ww, hh, dx, dy, ww * xs, hh * ys);
  g.restore();
}

const tintCache = new Map();
function tinted(sp, color) {
  const key = `${sp.img.src}|${color}`;
  let c = tintCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = sp.img.width; c.height = sp.img.height;
    const cg = c.getContext('2d');
    cg.drawImage(sp.img, 0, 0);
    cg.globalCompositeOperation = 'multiply';
    cg.fillStyle = color;
    cg.fillRect(0, 0, c.width, c.height);
    cg.globalCompositeOperation = 'destination-in';
    cg.drawImage(sp.img, 0, 0);
    tintCache.set(key, c);
  }
  return c;
}

const gmMod = (a, b) => a % b; // GML % keeps the sign of the left side

// scr_draw_sprite_tiled_area, transcribed (including passing screen-space
// offsets as source-pixel offsets, exactly as the game does).
function tiledArea(g, name, sub, xx, yy, x1, y1, x2, y2, xs, ys, col = '#ffffff', alpha = 1) {
  const sp = getSprite(name);
  if (!sp) return;
  const sw = sp.w * xs;
  const sh = sp.h * ys;
  let i = x1 - (gmMod(x1, sw) - gmMod(xx, sw)) - sw * (gmMod(x1, sw) < gmMod(xx, sw) ? 1 : 0);
  let j = y1 - (gmMod(y1, sh) - gmMod(yy, sh)) - sh * (gmMod(y1, sh) < gmMod(yy, sh) ? 1 : 0);
  const jj = j;
  let guard = 0;
  while (i <= x2 && guard++ < 400) {
    while (j <= y2) {
      const left = i <= x1 ? x1 - i : 0;
      const X = i + left;
      const top = j <= y1 ? y1 - j : 0;
      const Y = j + top;
      const width = x2 <= i + sw ? sw - (i + sw - x2) + 1 - left : sw - left;
      const height = y2 <= j + sh ? sh - (j + sh - y2) + 1 - top : sh - top;
      drawPart(g, name, sub, left, top, width, height, X, Y, xs, ys, col, alpha);
      j += sh;
    }
    j = jj;
    i += sw;
  }
}

// draw_sprite_tiled_ext over the current view.
function tiledView(g, name, sub, x, y, xs, ys, col, alpha) {
  const sp = getSprite(name);
  if (!sp || alpha <= 0) return;
  const tw = sp.w * xs;
  const th = sp.h * ys;
  const startX = x - Math.ceil((x - VIEW.x) / tw) * tw;
  const startY = y - Math.ceil((y - VIEW.y) / th) * th;
  const img = tinted(sp, col);
  g.save();
  g.globalAlpha *= alpha;
  for (let tx = startX; tx < VIEW.x + CAMERA.w; tx += tw) {
    for (let ty = startY; ty < VIEW.y + CAMERA.h; ty += th) {
      g.drawImage(img, (Math.floor(sub) % sp.frames) * sp.w, 0, sp.w, sp.h, tx, ty, tw, th);
    }
  }
  g.restore();
}

function drawExt(g, name, frame, x, y, xs, ys, col = '#ffffff', alpha = 1) {
  const sp = getSprite(name);
  if (!sp || alpha <= 0) return;
  const f = ((Math.floor(frame) % sp.frames) + sp.frames) % sp.frames;
  const img = col.toLowerCase() === '#ffffff' ? sp.img : tinted(sp, col);
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.scale(xs, ys);
  g.drawImage(img, f * sp.w, 0, sp.w, sp.h, -sp.ox, -sp.oy, sp.w, sp.h);
  g.restore();
}

// Everything below draws in room coordinates (the battle itself uses screen
// coordinates), so each draw shifts by the camera first.
// VIEW is the current view in room coordinates (camerax(), cameray()),
// which a screen shake moves.
const VIEW = { x: CAMERA.x, y: CAMERA.y };
function roomSpace(g, fn, r) {
  VIEW.x = CAMERA.x + (r ? r.camera.x : 0);
  VIEW.y = CAMERA.y + (r ? r.camera.y : 0);
  g.save();
  g.translate(-CAMERA.x, -CAMERA.y);
  try { fn(); } finally { g.restore(); }
}

// --- obj_dw_snow_zone_parallax (layer BG_Parallax, depth 1000100) ---------
defineObject('obj_dw_snow_zone_parallax', {
  create(s) {
    s.y_offset = -10;
    s.bg_height = 240 * 2;
    s.fountain_speed = 0.2;
    s.depth = 1000100;
  },
  draw(s, r, g) {
    roomSpace(g, () => {
      let xo = VIEW.x;
      if (VIEW.x >= 1320) xo = 1320;
      const yo = s.y_offset;
      tiledArea(g, 'spr_dw_snow_zone_bg_parallax_layer_1', 0, xo, yo + 20, xo * 0.9, yo + 20, xo * 0.9 + ROOM_W + 200, yo + 20 + s.bg_height, 2, 2);
      if (VIEW.x >= 860) {
        s.fountain_speed += 0.1;
        if (VIEW.x >= 2100) drawExt(g, 'spr_dw_fountain_tall', s.fountain_speed, 2200, -120, 2, 2);
        else drawExt(g, 'spr_dw_fountain_tall', s.fountain_speed, xo * 0.95 + 300 - 1, -120, 2, 2);
      }
      tiledArea(g, 'spr_dw_snow_zone_bg_parallax_layer_2_test', 0, xo * 0.9 - 40, yo + 20, xo * 0.9, yo + 20, xo * 0.9 + ROOM_W + 200, yo + 20 + s.bg_height, 2, 2);
      tiledArea(g, 'spr_dw_snow_zone_bg_parallax_layer_3_test', 0, xo * 0.6, yo, xo * 0.6, yo, xo * 0.6 + ROOM_W + 200, yo + s.bg_height, 2, 2);
      tiledArea(g, 'spr_dw_snow_zone_bg_parallax_layer_4_test', 0, 40, yo, 0, yo, ROOM_W, yo + s.bg_height, 2, 2);
      drawExt(g, 'spr_dw_snow_zone_bg_fountain_hills', 0, 570, yo - 40, 2, 2);
      drawExt(g, 'spr_dw_snow_zone_bg_fountain_hills', 0, 800, yo - 110, 2, 2);
      tiledArea(g, 'spr_dw_snow_zone_bg_parallax_layer_5_test', 0, 0, yo - 180, 0, yo - 180, ROOM_W, yo - 180 + s.bg_height, 2, 2);
      drawExt(g, 'spr_dw_snow_zone_end', 0, 1998, yo - 66, 2, 2);
      g.fillStyle = '#000000';
      g.fillRect(2600, VIEW.y, ROOM_W * 2, CAMERA.h);
      drawExt(g, 'spr_cc_fountainbg', s.fountain_speed, 2370, 0, 2, 2);
      // The game ends with a subtractive gradient over room x 120..320 (the
      // entrance fade). That is off-camera here, so nothing to draw.
    }, r);
  },
});

// bottom_cover marker from the parallax Create: black below y = 440.
defineObject('obj_snow_bottom_cover', {
  create(s) { s.depth = 1000100 - 10; },
  draw(s, r, g) {
    roomSpace(g, () => {
      g.fillStyle = '#000000';
      g.fillRect(0, 440, (ROOM_W / 2) * 4, 80 * 4);
    }, r);
  },
});

// --- obj_bgfountaintest ---------------------------------------------------
defineObject('obj_bgfountaintest', {
  create(s, r) {
    s.siner = 0;
    s.image_blend = '#27293f';
    s.battleprog = 0;
    s.alphafactor = 0;
    s.depth = 150000;
    s.oceanspeed = 1;
    // scr_lerpvar("alphafactor", 0, 1, 120)
    s.lerpT = 0;
  },
  step(s) {
    if (s.lerpT < 120) { s.lerpT++; s.alphafactor = s.lerpT / 120; }
  },
  draw(s, r, g) {
    roomSpace(g, () => {
      const cx = VIEW.x;
      const cy = VIEW.y;
      s.siner++;
      const sh = r.find('obj_shake');
      const shx = sh ? sh.shakex * sh.shakesign : 0;
      const shy = sh ? sh.shakey * sh.shakesign : 0;
      const k = r.knight;
      s.battleprog = 1 - ((k.hp - k.maxhp * 0.6) / k.maxhp) * 2.5;
      // Kaizo Marathon: spread over the whole 150% -> 60%
      if (r.kaizoflag && r.kaizoflag(0)) {
        if (k.damagereductiontimer > 1) {
          const myprog = (k.hp - 6000) / 9000;
          s.battleprog = 1 - ((4000 * myprog) / k.maxhp) * 2.5;
        } else {
          s.battleprog = 1 - ((10000 - k.maxhp * 0.6) / k.maxhp) * 2.5;
        }
      }
      s.oceanspeed = s.battleprog > 0.65 ? 2 : 1;
      const desi = hsv(127.5 + (Math.sin(s.siner / 90) * 255) / 2, 255, 255);
      const af = s.alphafactor;
      tiledView(g, 'spr_bg_fountain1', 0, shx + cx - s.siner * s.oceanspeed, shy + cy + s.siner * s.oceanspeed, 2, 2, '#800080', 0.5 * af * (s.battleprog + 0.3));
      tiledView(g, 'spr_bg_fountain1', 0, shx + cx - (s.siner * s.oceanspeed) / 2, shy + cy - (s.siner * s.oceanspeed) / 2, 2, 2, '#800080', 0.35 * af * (s.battleprog + 0.2));
      drawExt(g, 'spr_bg_knight_gradient', 0, shx + cx + 640 + 640, shy + cy + 90, -2, 2, '#000000', af);
      drawExt(g, 'spr_bg_knight_gradient', 0, shx + cx, shy + cy + 90, 2, 2.05, '#000000', af);
      g.fillStyle = '#000000';
      g.fillRect(shx + cx - 40, shy + cy, 720, 90);
      s.image_blend = mergeColor('#27293f', desi, s.battleprog / 2);
      g.save();
      g.globalAlpha *= af;
      g.fillStyle = mergeColor(s.image_blend, '#000000', 0.8);
      g.fillRect(shx + cx + 138 + 50, shy + cy, 240, 90);
      g.restore();
      for (let i = 1; i < 3; i++) {
        drawExt(g, 'spr_cc_fountainbg_white', s.siner / 10, shx + cx + 138 - Math.sin(s.siner / 20) * (i * 12), shy + cy, 2, 2, s.image_blend, (i / 12) * af);
        drawExt(g, 'spr_cc_fountainbg_white', s.siner / 10, shx + cx + 138 + Math.sin(s.siner / 13) * (i * 6), shy + cy, 2, 2, s.image_blend, (i / 12) * af);
      }
      drawExt(g, 'spr_cc_fountainbg_white', s.siner / 10, shx + cx + 138, shy + cy, 2, 2, s.image_blend, 1);
      g.fillStyle = '#000000';
      g.fillRect(shx + cx - 40, shy + cy, 40, 480);
      g.fillRect(shx + cx - 40, shy + cy - 20, 720, 20);
    }, r);
  },
});

// GameMaker make_color_hsv (0..255 ranges) -> '#rrggbb'
function hsv(h, s, v) {
  h = (((h % 255) + 255) % 255) / 255 * 6;
  s /= 255; v /= 255;
  const i = Math.floor(h);
  const f = h - i;
  const p = v * (1 - s); const q = v * (1 - s * f); const t = v * (1 - s * (1 - f));
  const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
  const c = (x) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

// --- obj_darkener (depth 205) ---------------------------------------------
defineObject('obj_darkener', {
  create(s, r) {
    s.depth = 205;
    if (r.number('obj_darkener') > 1) r.destroy(s);
    s.darken = 1;
    s.darkamt = 0;
  },
  draw(s, r, g) {
    if (s.darken === 1) {
      r.with('obj_heroparent', (h) => { h.darkify = 1; });
      if (s.darkamt < 15) s.darkamt += 1;
    }
    if (s.darken === 0) {
      r.with('obj_growtangle', (b) => { b.growcon = 3; });
      r.with('obj_heroparent', (h) => { h.darkify = 0; });
      if (s.darkamt > 0) s.darkamt -= 1;
      if (s.darkamt <= 0) r.destroy(s);
    }
    roomSpace(g, () => {
      g.save();
      g.globalAlpha = s.darkamt / 20;
      g.fillStyle = '#000000';
      // draw_rectangle(view - 40, view - 40, view + 680, view + 520)
      g.fillRect(VIEW.x - 40, VIEW.y - 40, 721, 561);
      g.restore();
    }, r);
  },
});

export function createBackground(r) {
  r.create(40, 0, 'obj_dw_snow_zone_parallax');
  r.create(0, 440, 'obj_snow_bottom_cover');
  r.create(0, 0, 'obj_bgfountaintest');
}
