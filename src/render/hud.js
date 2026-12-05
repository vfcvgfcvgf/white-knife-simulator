import { gmlRound } from '../core/gml.js';
import { drawSprite, drawSpriteNumber, drawBitmapText, getSprite } from '../core/assets.js';
import { UI, HEROES, TENSION } from '../battle/config.js';

// Ported from obj_battlecontroller Draw + scr_charbox: the bottom panel with
// one box per party member (head, name, HP) and the action buttons.

export function createHud() {
  return {
    bp: 0,                // panel slide-in, grows to UI.panelHeight
    mmy: [0, 0, 0, 0],    // per-box raise when it's that member's turn
    // obj_tensionbar
    tension: { apparent: 0, current: 0, changetimer: 15, tsiner: 0, maxed: 0, x: -40, hspeed: 13 },
  };
}

// Advance the slide/raise animations (one call per frame).
export function stepHud(hud, party, activeSlot, tp) {
  if (hud.bp < UI.panelHeight - 1) {
    hud.bp += UI.panelHeight - hud.bp < 40 ? gmlRound((UI.panelHeight - hud.bp) / 2.5) : 30;
  } else hud.bp = UI.panelHeight;

  party.forEach((m, c) => {
    if (c === activeSlot) {
      if (hud.mmy[c] > -32) hud.mmy[c] -= 2;
      if (hud.mmy[c] > -24) hud.mmy[c] -= 4;
      if (hud.mmy[c] > -16) hud.mmy[c] -= 6;
      if (hud.mmy[c] > -8) hud.mmy[c] -= 8;
      if (hud.mmy[c] < -32) hud.mmy[c] = -64;
    } else if (hud.mmy[c] < -14) hud.mmy[c] += 15;
    else hud.mmy[c] = 0;
  });

  // obj_tensionbar slides in from the left (hspeed 13, friction 1).
  const t = hud.tension;
  if (t.hspeed > 0) { t.hspeed -= 1; t.x += t.hspeed; }
  // (sent off to the left at the end of the secret ending: hspeed -15)
  else if (t.hspeed < 0) {
    // friction 1 (slows it), or -0.4 at the end of the fight (speeds it up)
    const f = t.friction ?? 1;
    t.hspeed = Math.min(0, t.hspeed + f);
    t.x += t.hspeed;
  }
  void tp;
}

const BUTTONS_KRIS = ['spr_btfight', 'spr_btact', 'spr_btitem', 'spr_btspare', 'spr_btdefend'];
const BUTTONS_MAGIC = ['spr_btfight', 'spr_bttech', 'spr_btitem', 'spr_btspare', 'spr_btdefend'];

// kaizo_gloomcolor
const GLOOM = '#1346d6';
export function drawPanel(ctx, hud, party, activeSlot, buttonIndex, gloom = null) {
  const bp = hud.bp;
  const top = 480 - bp;
  const bpoff = -bp + UI.panelHeight;

  ctx.fillStyle = '#000';
  ctx.fillRect(0, top - 4, 640, 480 - (top - 4) + 1);
  ctx.fillStyle = UI.panelBg;
  ctx.fillRect(0, top - 3, 640, 2);
  ctx.fillRect(0, top + 34, 640, 3);

  const xchunks = UI.xchunk[party.length];
  party.forEach((m, c) => {
    const xchunk = xchunks[c];
    const mmy = hud.mmy[c];
    const color = UI.hpColor[m.id];
    const hero = HEROES[m.id];

    // Buttons sit behind the box and show when it rises.
    if (c === activeSlot) {
      const set = m.id === 'kris' ? BUTTONS_KRIS : BUTTONS_MAGIC;
      set.forEach((spr, i) => {
        drawSprite(ctx, spr, i === buttonIndex ? 1 : 0, xchunk + 15 + 5 + i * 35, 485 - bp);
      });
    }

    // Box outline (member colour when selected) and black fill.
    if (c === activeSlot || mmy !== 0) {
      // scr_charbox: coloured rect from the raised top down to the panel
      // line, then the black inside 2px in from each side.
      const by = bpoff + 336 + mmy;
      ctx.fillStyle = c === activeSlot ? color : UI.panelBg;
      ctx.fillRect(xchunk, top - 3 + mmy, 213, 2 - mmy);          // top edge down to the panel line
      ctx.fillRect(xchunk, top - 3 + mmy, 2, by + 40 - (top - 3 + mmy));       // left side
      ctx.fillRect(xchunk + 211, top - 3 + mmy, 2, by + 40 - (top - 3 + mmy)); // right side
      ctx.fillStyle = '#000';
      ctx.fillRect(xchunk + 2, top - 1 + mmy, 209, 35);
    }

    const by = bpoff + 336 + mmy; // b_offset 336 while in battle
    drawSprite(ctx, hero.head, m.faceaction, 13 + xchunk, by);
    drawSprite(ctx, hero.bname, 0, 51 + xchunk, by + 3);
    drawSprite(ctx, 'spr_hpname', 0, 109 + xchunk, by + 11);

    let tc = '#ffffff';
    if (m.hp / m.maxhp <= 0.25) tc = '#ffff00';
    if (m.hp <= 0) tc = '#ff0000';
    // Side B: the HP number turns gloom-blue while there's GLOOM
    const g = gloom ? gloom[m.charId] : 0;
    drawSpriteNumber(ctx, 'spr_numbersfontsmall', m.hp, xchunk + 160, by - 2, { align: 'right', color: g > 0 ? GLOOM : tc });
    drawSprite(ctx, 'spr_hpslash', 0, xchunk + 159, by - 4);
    drawSpriteNumber(ctx, 'spr_numbersfontsmall', m.maxhp, xchunk + 205, by - 2, { align: 'right', color: tc });

    ctx.fillStyle = '#800000';
    ctx.fillRect(xchunk + 128, by + 11, 76, 9);
    if (m.hp > 0) {
      ctx.fillStyle = color;
      ctx.fillRect(xchunk + 128, by + 11, Math.ceil((m.hp / m.maxhp) * 75) + 1, 9);
      // the GLOOM part of the bar (the HP it will drain)
      if (g > 0) {
        const lx = Math.ceil(((m.hp - g) / m.maxhp) * 75);
        const rx = Math.ceil((m.hp / m.maxhp) * 75);
        ctx.fillStyle = GLOOM;
        ctx.fillRect(xchunk + 128 + lx, by + 11, rx - lx + 1, 9);
      }
    }
  });
}

// obj_tensionbar Draw. The bar is built on an offscreen canvas so the
// cutout sprite can be subtracted, like the game's surface. `apparent`
// jumps 20 TP a frame toward the real value and `current` eases after it;
// while a spell or ACT is highlighted, the TP it costs blinks on the bar.
let barCanvas = null;
export function drawTensionBar(ctx, hud, B, sliced = false) {
  const bar = getSprite('spr_tensionbar');
  if (!bar) return;
  if (!barCanvas) {
    barCanvas = document.createElement('canvas');
    barCanvas.width = bar.w;
    barCanvas.height = bar.h + 1;
  }
  const g = barCanvas.getContext('2d');
  const t = hud.tension;
  const H = bar.h;
  const W = bar.w;
  const max = TENSION.max;
  const tension = B.tension;
  g.clearRect(0, 0, barCanvas.width, barCanvas.height);
  const barSpr = sliced ? 'spr_tensionbar_sliced' : 'spr_tensionbar';
  drawSprite(g, barSpr, 1, 0, 0);
  if (Math.abs(t.apparent - tension) < 20) t.apparent = tension;
  if (t.apparent < tension) t.apparent += 20;
  if (t.apparent > tension) t.apparent -= 20;
  if (t.apparent !== t.current) {
    t.changetimer += 1;
    if (t.changetimer > 15) {
      const d = () => t.apparent - t.current;
      if (d() > 0) t.current += 2;
      if (d() > 10) t.current += 2;
      if (d() > 25) t.current += 3;
      if (d() > 50) t.current += 4;
      if (d() > 100) t.current += 5;
      if (d() < 0) t.current -= 2;
      if (d() < -10) t.current -= 2;
      if (d() < -25) t.current -= 3;
      if (d() < -50) t.current -= 4;
      if (d() < -100) t.current -= 5;
      if (Math.abs(d()) < 3) t.current = t.apparent;
    }
  }
  // draw_rectangle(3, H - 1, W - 1, H - v / max * H)
  const fill = (v, color, alpha = 1) => {
    const top = H - (v / max) * H;
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.fillRect(3, Math.round(Math.min(top, H - 1)), W - 3, Math.round(Math.abs(H - 1 - top)) + 1);
    g.restore();
  };
  const full = '#ffd020'; // merge_color(c_yellow, c_orange, 0.5)
  if (t.current > 0) {
    if (t.apparent < t.current) { fill(t.current, '#ff0000'); fill(t.apparent, '#ffa040'); }
    if (t.apparent > t.current) { fill(t.apparent, '#ffffff'); fill(t.current, t.maxed ? full : '#ffa040'); }
    if (t.apparent === t.current) fill(t.current, t.maxed ? full : '#ffa040');
  }
  if (B.tensionselect > 0) {
    t.tsiner += 1;
    let color = '#ffffff';
    let alpha = Math.abs(Math.sin(t.tsiner / 8) * 0.5) + 0.2;
    const theight = H - (t.current / max) * H;
    let theight2 = theight + (B.tensionselect / max) * H;
    if (theight2 > H - 1) {
      theight2 = H - 1;
      color = '#404040';
      alpha = 0.7;
    }
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.fillRect(3, Math.round(Math.min(theight, theight2)), W - 3, Math.round(Math.abs(theight2 - theight)) + 1);
    g.restore();
  } else {
    t.tsiner++;
  }
  if (t.apparent > 20 && t.apparent < max) drawSprite(g, 'spr_tensionmarker', 0, 3, H - (t.current / max) * H);
  drawSprite(g, barSpr, 0, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  drawSprite(g, sliced ? 'spr_tensionbar_sliced_cutout' : 'spr_tensionbar_cutout', 0, 0, 0);
  g.globalCompositeOperation = 'source-over';

  const x = gmlRound(t.x);
  const y = 40;
  ctx.drawImage(barCanvas, x, y);
  // once sliced (Side B), no TP logo and the number sits 32px lower
  let yoff = 0;
  if (!sliced) drawSprite(ctx, 'spr_tplogo', 0, x - 30, y + 30);
  else yoff = 32;

  const tamt = Math.floor((t.apparent / max) * 100);
  t.maxed = 0;
  if (tamt < 100) {
    drawBitmapText(ctx, 'fnt_mainbig', String(tamt), x - 30, y + 70 + yoff);
    drawBitmapText(ctx, 'fnt_mainbig', '%', x - 25, y + 95 + yoff);
  } else {
    t.maxed = 1;
    drawBitmapText(ctx, 'fnt_mainbig', 'M', x - 28, y + 70, { color: '#ffff00' });
    drawBitmapText(ctx, 'fnt_mainbig', 'A', x - 24, y + 90, { color: '#ffff00' });
    drawBitmapText(ctx, 'fnt_mainbig', 'X', x - 20, y + 110, { color: '#ffff00' });
  }
}
