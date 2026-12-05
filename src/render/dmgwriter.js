// obj_dmgwriter: the bouncing damage numbers. Numbers use the
// spr_numbersfontbig font, drawn right-aligned at x + 30 and squashed
// (xscale 2 - stretch, yscale stretch + kill) as they pop in and fade out.
import { getSprite, drawSprite } from '../core/assets.js';

const CHARS = '0123456789';

// The number in white, then each pixel multiplied by the four corner
// colours (top-left c_red, top-right c_orange, bottom-right c_orange,
// bottom-left c_yellow) blended across the text box.
const burnCache = new Map();
function burnText(font, str, adv) {
  const key = str;
  if (burnCache.has(key)) return burnCache.get(key);
  const c = document.createElement('canvas');
  // the box the colours span: the string's width, the font's line height
  c.width = Math.max(1, (str.length - 1) * adv + font.w);
  c.height = font.h;
  const g = c.getContext('2d');
  let cx = 0;
  for (const ch of str) {
    const i = CHARS.indexOf(ch);
    if (i >= 0) drawSprite(g, 'spr_numbersfontbig', i, cx, 0);
    cx += adv;
  }
  const W = str.length * adv;
  const H = font.h;
  const d = g.getImageData(0, 0, c.width, c.height);
  const TL = [255, 0, 0], TR = [255, 160, 64], BR = [255, 160, 64], BL = [255, 255, 0];
  for (let y = 0; y < c.height; y++) {
    const v = Math.min(1, (y + 0.5) / H);
    for (let x = 0; x < c.width; x++) {
      const u = Math.min(1, (x + 0.5) / W);
      const k = (y * c.width + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const top = TL[ch] + (TR[ch] - TL[ch]) * u;
        const bot = BL[ch] + (BR[ch] - BL[ch]) * u;
        d.data[k + ch] = (d.data[k + ch] * (top + (bot - top) * v)) / 255;
      }
    }
  }
  g.putImageData(d, 0, 0);
  if (burnCache.size > 64) burnCache.clear();
  burnCache.set(key, c);
  return c;
}

export function createDmgWriters() {
  const list = [];
  return {
    list,
    // message: null for numbers, or a frame of spr_battlemsg (e.g. 'MISS').
    // type 3 = a heal (green); a new writer resets the fade timers of the
    // others, except heals', like the game.
    // type -10 / -11: the TP damage of Tension Mode TROUBLE (orange; -10
    // stays up while the SOUL is out, -11 goes away once it comes out).
    add({ x, y, value, color = '#ffffff', delay = 2, delaytimer = 0, message = null, messageColor = '#ffffff', type = -1 }) {
      for (const w of list) if (w.type !== 3) w.killtimer = 0;
      if (type <= -10) color = '#ffa040';
      const w = { x, y, ystart: y, value, color, delay, delaytimer, vspeed: 0, hspeed: 0, vstart: 0, bounces: 0, stretch: 0.2, stretchgo: true, kill: 0, killtimer: 0, killactive: false, message, messageColor, type };
      list.push(w);
      return w;
    },
    has: (w) => list.includes(w),
    step(rng, heart = false) {
      for (const w of list) {
        w.delaytimer++;
        if (w.delaytimer === w.delay) {
          w.vspeed = -5 - rng.random(2);
          w.hspeed = 10;
          w.vstart = w.vspeed;
        }
        if (w.delaytimer < w.delay) continue;
        if (w.type <= -10 && heart && w.type === -10 && !w.killactive) {
          w.killtimer = 12;
          w.killactive = false;
          w.delaytimer = -1;
        }
        if (w.type === -11 && heart && !w.killactive) {
          w.killtimer = 35;
          w.killactive = true;
        }
        if (w.hspeed > 0) w.hspeed -= 1;
        if (Math.abs(w.hspeed) < 1) w.hspeed = 0;
        if (w.bounces < 2) w.vspeed += 1;
        if (w.y > w.ystart && w.bounces < 2 && !w.killactive) {
          w.y = w.ystart;
          w.vspeed = w.vstart / 2;
          w.bounces++;
        }
        if (w.bounces >= 2 && !w.killactive) { w.vspeed = 0; w.y = w.ystart; }
        if (w.stretchgo) w.stretch += 0.4;
        if (w.stretch >= 1.2) { w.stretch = 1; w.stretchgo = false; }
        w.killtimer++;
        if (w.killtimer > 35) w.killactive = true;
        if (w.killactive) { w.kill += 0.08; w.y -= 4; }
        // built-in motion
        w.x += w.hspeed;
        w.y += w.vspeed;
        if (w.x > 600) w.x = 600;
      }
      for (let i = list.length - 1; i >= 0; i--) if (list[i].kill > 1) list.splice(i, 1);
    },
    draw(ctx) {
      const font = getSprite('spr_numbersfontbig');
      for (const w of list) {
        if (w.delaytimer < w.delay) continue;
        const xs = 2 - w.stretch;
        const ys = w.stretch + w.kill;
        const a = Math.max(0, 1 - w.kill);
        if (w.message !== null) {
          drawSprite(ctx, 'spr_battlemsg', w.message, w.x + 30, w.y, xs, ys, 0, a, w.messageColor);
          continue;
        }
        if (!font) continue;
        // Proportional sprite font: each glyph's width is its bbox width.
        const str = String(w.value);
        const adv = 16;
        if (w.type === 2.1) {
          // burn damage: draw_text_transformed_colour, red/orange at the
          // top, orange/yellow at the bottom
          const img = burnText(font, str, adv);
          ctx.save();
          ctx.globalAlpha *= a;
          ctx.translate(w.x + 30 - str.length * adv * xs, w.y);
          ctx.scale(xs, ys);
          ctx.drawImage(img, 0, 0);
          ctx.restore();
          continue;
        }
        let cx = w.x + 30 - str.length * adv * xs;
        for (const ch of str) {
          const i = CHARS.indexOf(ch);
          if (i >= 0) drawSprite(ctx, 'spr_numbersfontbig', i, cx, w.y, xs, ys, 0, a, w.color);
          cx += adv * xs;
        }
      }
    },
  };
}
