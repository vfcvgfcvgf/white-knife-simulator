// Text drawing with the game's own bitmap fonts (8bitoperator JVE):
// fnt_main (12px) and fnt_mainbig (24px), extracted from data.win.
// `size` picks the font: 14 and up uses fnt_mainbig.
import { drawBitmapText, getFont, textWidth } from '../core/assets.js';

function pick(size) {
  if (size >= 14) return 'fnt_mainbig';
  if (size <= 8) return 'fnt_small';
  return 'fnt_main';
}

export function drawText(ctx, text, x, y, opts = {}) {
  const { size = 16, color = '#ffffff', align = 'left', baseline = 'top', scale = 1, advance = 0, lineHeight = 0 } = opts;
  const name = pick(size);
  const font = getFont(name);
  if (!font) {
    // Fonts not loaded yet: plain canvas fallback.
    ctx.font = `bold ${size}px monospace`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(text, Math.round(x), Math.round(y));
    return;
  }
  const s = scale;
  const yy = baseline === 'middle' ? y - (font.lineHeight * s) / 2 : y;
  drawBitmapText(ctx, name, text, x, yy, { color, align, xs: s, ys: s, advance, lineHeight });
}

export function measure(ctx, text, size = 16) {
  const name = pick(size);
  return textWidth(name, text);
}
