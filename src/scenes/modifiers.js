// "TCV's Super EPIC Kaizo Modifier Menu" (obj_SUPERsecretkaizomenu), opened
// with the code on the title screen. Knights drift across the screen in a
// grid, each with a mirrored grey twin, leaving rainbow afterimages; a giant
// Knight turns slowly behind them. Z cycles a modifier; "Back" returns to the
// title (the mod's menu has no cancel button).
import { drawSprite, drawBitmapText, textWidth } from '../core/assets.js';
import { snd, mus } from '../core/audio.js';
import { MODIFIERS, kaizoFlags, hasSnowbreak } from '../battle/settings.js';

const FONT = 'fnt_mainbig';
const AQUA = '#00ffff';
const YELLOW = '#ffff00';
const WHITE = '#ffffff';
const GRAY = '#808080';

const rad = (d) => (d * Math.PI) / 180;
const lengthdirX = (l, d) => Math.cos(rad(d)) * l;
const lengthdirY = (l, d) => -Math.sin(rad(d)) * l;
const irandom = (n) => Math.floor(Math.random() * (n + 1));
const choose = (...a) => a[Math.floor(Math.random() * a.length)];

// make_color_hsv(h, 255, 255), h in 0..255
function hsv(h) {
  const hh = (h / 255) * 6;
  const i = Math.floor(hh) % 6;
  const f = hh - Math.floor(hh);
  const q = Math.round(255 * (1 - f));
  const t = Math.round(255 * f);
  const [r, g, b] = [[255, t, 0], [q, 255, 0], [0, 255, t], [0, q, 255], [t, 0, 255], [255, 0, q]][i];
  return `rgb(${r},${g},${b})`;
}

// draw_text_outline(x, y, text, c_black, size)
function textOutline(g, str, x, y, color, align = 'left', size = 2) {
  for (const [dx, dy] of [[-size, 0], [-size, -size], [-size, size], [size, 0], [size, size], [size, -size], [0, size], [0, -size]]) {
    drawBitmapText(g, FONT, str, x + dx, y + dy, { color: '#000000', align });
  }
  drawBitmapText(g, FONT, str, x, y, { color, align });
}

// The sprites the Knights pick from: [sprite, frame, xoff, yoff, scaler]
const KNIGHT_SPRS = [
  ['spr_roaringknight_idle', 0, 0, 0, 1],
  ['spr_roaringknight_point_ol', 4, 0, 0, 1],
  ['spr_roaringknight_flurry_prepare', 0, 14, -21, 1],
  ['spr_roaringknight_droop_up_new', 0, 6, -6, 1],
  ['spr_roaringknight_block_ol', 0, 0, 0, 1],
  ['spr_roaringknight_idle2', 0, -4, 0, 1],
  ['spr_roaringknight_shift_ol', 1, 7, 0, 1],
  ['spr_roaringknight_zpanim', 3, 0, 0, 1],
  ['spr_roaringknight_faceaway_turning', 4, -2, 0, 1],
  ['spr_knight_crescentslash', 4, 33, 32, 1],
  ['spr_roaringknight_attack_ol', 2, 6, 0, 1],
  ['spr_roaringknight_attack_ol', 5, -5, -5, 1],
  ['spr_roaringknight_fly_transition', 3, 119, -2, -1],
];
const KNIGHT_POS = [];
for (const sx of [0, 320, 640, 960]) {
  for (const y of [0, 320, 640, 960]) KNIGHT_POS.push([sx, y]);
  for (const y of [160, 480, 800, 1120]) KNIGHT_POS.push([160 + sx, y]);
}

// kaizo_funchance(n): a 1 in n chance
const funchance = (n = 1) => irandom(n - 1) + 1 <= 1;

export function createModifierScene({ onExit }) {
  // the choices (God Route shows up 1 time in 10, and can't be turned on)
  const choices = MODIFIERS.map((m) => [m.name, m.optlist, m.desc, m.flag]);
  let whichknight = 'cyan';
  if (funchance(5)) whichknight = 'violet';
  if (funchance(10)) {
    choices.push(['God Route', ['OFF'], `An option seemingly made for another, more ${whichknight} Knight mod.\nYou can't even enable this...`, 19]);
  }
  choices.push(['Back', [''], 'Return to the Main Menu.', -1]);
  const maxchoice = choices.length - 1;

  let choice = 0;
  let hx = -32;
  let hy = -32;
  let exittime = 0;
  const kx = -319 + irandom(319);
  const ky = -639 + irandom(319);
  let k_ang = irandom(359);
  const k_spd = 2;
  let bgk_ang = irandom(359);
  const bgk_spd = choose(0.07, -0.07);
  // !global.kaizo_sb: after the secret ending, no Knights, no music, no options
  const drawTheKaizos = !hasSnowbreak();

  const reroll = (k) => {
    const [spr, idx, xoff, yoff, scaler] = KNIGHT_SPRS[irandom(KNIGHT_SPRS.length - 1)];
    Object.assign(k, { spr, idx, xoff, yoff, scaler });
  };
  const kaizos = KNIGHT_POS.map(([px, py]) => {
    const k = { x: kx + px, y: ky + py, mysiner: irandom(511) };
    reroll(k);
    return k;
  });
  const afterimages = [];

  const song = drawTheKaizos ? mus.loop('trank', 1, 1) : null;

  return {
    dispose() { if (song) mus.stop(song); },

    update(input) {
      const lc = choice;
      k_ang += 0.04;
      for (const k of kaizos) {
        let re = 0;
        k.x += lengthdirX(k_spd, k_ang);
        k.y += lengthdirY(k_spd, k_ang);
        k.mysiner++;
        if (k.x > 960) { k.x -= 1280; re = 1; } else if (k.x < -320) { k.x += 1280; re = 1; }
        if (k.y > 640) { k.y -= 1280; re = 1; } else if (k.y < -640) { k.y += 1280; re = 1; }
        if (re) reroll(k);
      }
      // obj_afterimage: fade, then move
      for (let i = afterimages.length - 1; i >= 0; i--) {
        const a = afterimages[i];
        a.alpha -= a.fade;
        if (a.alpha < 0) { afterimages.splice(i, 1); continue; }
        a.x += lengthdirX(a.speed, a.dir);
        a.y += lengthdirY(a.speed, a.dir);
      }
      if (exittime > 0) {
        exittime++;
        if (exittime >= 30) onExit();
        return;
      }
      const p = input.pressed;
      if (p.up) choice--;
      if (p.down) choice++;
      if (choice === -1) choice = maxchoice;
      if (choice > maxchoice) choice = 0;
      if (choice !== lc) {
        snd.stop('snd_menumove');
        snd.play('snd_menumove');
      }
      if (p.confirm) {
        const [, opts, , flag] = choices[choice];
        if (flag < 0) {
          snd.play('snd_select');
          exittime = 1;
          if (song) mus.fade(song, 29);
        } else {
          let v = kaizoFlags[flag] + 1;
          if (v >= opts.length) v = 0;
          kaizoFlags[flag] = v;
          if (flag === 19 && drawTheKaizos) snd.play('snd_error');
          else snd.play('snd_select');
        }
      }
    },

    draw(g) {
      g.fillStyle = '#000';
      g.fillRect(0, 0, 640, 480);
      if (drawTheKaizos) {
        bgk_ang -= bgk_spd;
        // spr_roaringknight_front, its origin moved to (35, 35) for this menu
        // (5 px below its usual (35, 30): the same point, turned with it)
        const a = rad(bgk_ang);
        drawSprite(g, 'spr_roaringknight_front', 0, 320 - 50 * Math.sin(a), 240 - 50 * Math.cos(a), 10, 10, bgk_ang, 0.2);
        const drawAI = (fade) => {
          for (const a of afterimages) {
            if (a.fade === fade) drawSprite(g, a.spr, a.idx, a.x, a.y, a.xs, 2, 0, a.alpha, a.blend);
          }
        };
        drawAI(0.02);
        for (const k of kaizos) {
          const x = 640 - (k.x + k.xoff * 2);
          const y = 480 - (k.y - k.yoff * 2);
          drawSprite(g, k.spr, k.idx, x, y, -2 * k.scaler, 2, 0, 1, GRAY);
          if (k.mysiner % 4 === 0) {
            afterimages.push({ spr: k.spr, idx: k.idx, x, y, xs: -2 * k.scaler, alpha: 0.3, fade: 0.02, dir: k_ang, speed: 2, blend: hsv((k.mysiner * 3) % 256) });
          }
        }
        drawAI(0.04);
        for (const k of kaizos) {
          const x = k.x + k.xoff * 2;
          const y = k.y + k.yoff * 2;
          drawSprite(g, k.spr, k.idx, x, y, 2 * k.scaler, 2, 0, 1);
          if (k.mysiner % 4 === 0) {
            afterimages.push({ spr: k.spr, idx: k.idx, x, y, xs: 2 * k.scaler, alpha: 0.6, fade: 0.04, dir: k_ang - 180, speed: 2, blend: hsv((k.mysiner * 3) % 256) });
          }
        }
      }
      g.save();
      g.globalAlpha = 0.4;
      g.fillStyle = '#000';
      g.fillRect(0, 0, 640, 480);
      g.restore();

      if (drawTheKaizos) textOutline(g, "TCV's Super EPIC Kaizo Modifier Menu", 320, 8, AQUA, 'center');
      let desc = '';
      let thX = -40;
      let thY = -16;
      const ch = exittime > 0 ? -1 : choice;
      choices.forEach(([name, opts, cdesc, flag], i) => {
        const y = 80 + i * 30;
        const val = flag >= 0 ? kaizoFlags[flag] : -1;
        let col = WHITE;
        if (ch === i) {
          desc = cdesc;
          if (flag === 1) {
            if (val === 1) desc += '\nNONE removes the ability to gain TP.';
            else if (val === 2) desc += '\nTROUBLE causes TP gain to also damage the party.';
          }
          if (flag === 2 && val === 2) desc += '\nCHAOTIC shuffles the order every turn, allowing for repeats.';
          col = YELLOW;
          thY = y;
          thX = flag === -1 ? 290 - textWidth(FONT, name) / 2 : 50;
        }
        if (flag === -1) {
          textOutline(g, name, 320, y, col, 'center');
        } else if (drawTheKaizos) {
          textOutline(g, name, 80, y, col, 'left');
          textOutline(g, opts[kaizoFlags[flag]], 560, y, col, 'right');
        } else {
          desc = '';
        }
      });
      hx += (thX - hx) * 0.5;
      hy += (thY - hy) * 0.5;
      drawSprite(g, 'spr_dodgeheart', 0, hx, hy + 6);

      if (exittime > 0) {
        g.save();
        g.globalAlpha = Math.min(1, exittime / 30);
        g.fillStyle = '#000';
        g.fillRect(0, 0, 640, 480);
        g.restore();
      } else if (desc) {
        // fnt_main, centred, bottom-aligned at y 472, black outline
        const lines = [];
        for (const para of desc.split('\n')) {
          let line = '';
          for (const word of para.split(' ')) {
            const t = line ? `${line} ${word}` : word;
            if (line && textWidth('fnt_main', t) > 600) { lines.push(line); line = word; } else line = t;
          }
          lines.push(line);
        }
        const lh = 16;
        const top = 472 - lines.length * lh;
        lines.forEach((l, i) => {
          for (const [dx, dy] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
            drawBitmapText(g, 'fnt_main', l, 320 + dx, top + i * lh + dy, { color: '#000000', align: 'center' });
          }
          drawBitmapText(g, 'fnt_main', l, 320, top + i * lh, { color: WHITE, align: 'center' });
        });
      }
    },
  };
}
