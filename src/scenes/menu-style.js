// Menu drawing in Deltarune's Dark World style: black screen, boxes drawn
// with scr_darkbox_black (the textbox border sprites with the animated
// jewel corners), white fnt_mainbig text and the red SOUL as the cursor.

import { drawSprite, drawBitmapText, textWidth } from '../core/assets.js';

// scr_darkbox_black(x1, y1, x2, y2). `jewel` is cur_jewel (one per draw).
export function darkbox(g, x1, y1, x2, y2, jewel) {
  g.fillStyle = '#000';
  g.fillRect(x1 + 20, y1 + 20, x2 - 20 - (x1 + 20) + 1, y2 - 20 - (y1 + 20) + 1);
  const w = Math.max(0, x2 - x1 - 63);
  const h = Math.max(0, y2 - y1 - 63);
  if (w > 0) {
    drawSprite(g, 'spr_textbox_top', 0, x1 + 32, y1, w, 2);
    drawSprite(g, 'spr_textbox_top', 0, x1 + 32, y2 + 1, w, -2);
  }
  if (h > 0) {
    drawSprite(g, 'spr_textbox_left', 0, x2 + 1, y1 + 32, -2, h);
    drawSprite(g, 'spr_textbox_left', 0, x1, y1 + 32, 2, h);
  }
  const f = jewel / 10;
  drawSprite(g, 'spr_textbox_topleft', f, x1, y1, 2, 2);
  drawSprite(g, 'spr_textbox_topleft', f, x2 + 1, y1, -2, 2);
  drawSprite(g, 'spr_textbox_topleft', f, x1, y2 + 1, 2, -2);
  drawSprite(g, 'spr_textbox_topleft', f, x2 + 1, y2 + 1, -2, -2);
}

export function text(g, str, x, y, color = '#ffffff', { align = 'left', font = 'fnt_mainbig' } = {}) {
  drawBitmapText(g, font, str, x, y, { color, align });
}

export const stringWidth = (str, font = 'fnt_mainbig') => textWidth(font, str);

// Word-wrapped fnt_main text inside a width; returns the lines drawn.
export function wrapText(g, str, x, y, width, color = '#ffffff', lh = 16) {
  const lines = [];
  for (const para of String(str).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const t = line ? `${line} ${word}` : word;
      if (line && textWidth('fnt_main', t) > width) { lines.push(line); line = word; } else line = t;
    }
    lines.push(line);
  }
  lines.forEach((l, i) => drawBitmapText(g, 'fnt_main', l, x, y + i * lh, { color }));
  return lines.length;
}

// The SOUL cursor (spr_heart), placed left of a row like Deltarune's menus.
export function soul(g, x, y) {
  drawSprite(g, 'spr_heart', 0, x, y);
}

// Shared screen layout: title box on top, list box left, preview box right.
export const LAYOUT = {
  title: [20, 8, 619, 71],
  list: [20, 80, 309, 469],
  view: [320, 80, 619, 469],
};
