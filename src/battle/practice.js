import { gmlRound } from '../core/gml.js';
// Single Attack mode: the mod's own Practice Mode (global.knight_mode == 0),
// ported from obj_knight_enemy Draw GUI (Draw_64) and the practice parts of
// its Step, scr_damage and scr_mnendturn.
//
// In the menu: LEFT/RIGHT pick an attack, Z starts it, C toggles Hold Breath,
// holding C exits. During an attack: C ends it early. The Knight's HP stays
// full, hits don't hurt the party, and a counter shows how many times you
// were hit.

import { drawBitmapText, textWidth, drawSprite } from '../core/assets.js';

// kaizo_list (obj_knight_enemy user event 14, practice mode)
export const PRACTICE_LIST = [
  'atk_Starstorm1', 'atk_CrescentSlash', 'atk_Vortex1', 'atk_Splitter1', 'atk_Tunnel1', 'atk_RisingAbyssB',
  'atk_Multislash1', 'atk_DiamondStorm', 'atk_Swords1', 'atk_Frenzy1', 'atk_Starstorm2', 'atk_Quickslash',
  'atk_Splitter2', 'atk_Vortex2', 'atk_PierceBlades', 'atk_Frenzy2B', 'atk_Tunnel2', 'atk_Swords2',
  'atk_Multislash2', 'atk_Starstorm3', 'atk_Splitter3', 'atk_XAttacks', 'atk_Vortex3', 'atk_Swords3',
  'atk_Frenzy3', 'atk_Starstorm4', 'atk_Multislash3', 'atk_RoaringDelta',
];

export const PRACTICE_MESSAGES = [
  '* The winds of fate bend to your will.',
  '* The gusts fly by, matching your pace.',
  '* You feel the air swirl around your fingertips.',
  '* The Knight waits idly.',
];

const LTGRAY = '#c0c0c0';
const lineH = (font) => (font === 'fnt_main' ? 16 : 16);

// draw_text_outline(x, y, text, outlinecolor = black, size = 1)
function textOutline(g, font, text, x, y, color, align, alpha, outline = '#000000', size = 1) {
  const o = { align, alpha, lineHeight: lineH(font) };
  for (const [dx, dy] of [[-size, 0], [-size, -size], [-size, size], [size, 0], [size, size], [size, -size], [0, size], [0, -size]]) {
    drawBitmapText(g, font, text, x + dx, y + dy, { ...o, color: outline });
  }
  drawBitmapText(g, font, text, x, y, { ...o, color });
}

export function createPractice(battle) {
  const p = {
    practicehit_skip: 0,
    practicehit_amt: 0,
    practicehit_max: 0,
    practicehit_X: 640,
    practicehit_XT: 536,
    practicehit_Y: 36,
    practicehit_vis: 0,
    practicehit_shk: 0,
    practicey: -16,
    practicemove: 0,
    practiceatk: 0,
    practicestart: 0,
    practiceleave: 0,
    practicebuff: 0,
    practice_flag: new Array(10).fill(0),
    list: PRACTICE_LIST.slice(),
    hitcounter: battle.hitcounter !== false, // global.kaizo_hitcounter (default ON)
  };
  // turntimer is set to 0 when practice mode starts
  battle.room.g.turntimer = 0;

  // scr_damage: a hit in practice mode
  p.onHit = () => {
    if (p.practicehit_shk < 2) {
      p.practicehit_amt++;
      p.practicehit_shk = 2;
      p.practicehit_vis = 1;
    }
  };

  // obj_knight_enemy Step, end of the enemy turn (turntimer <= 1)
  p.turnEndMessage = (prevAttack) => {
    let msg = PRACTICE_MESSAGES[battle.room.rng.irandom(PRACTICE_MESSAGES.length - 1)];
    if (!battle.sideB && !p.practicehit_skip) {
      let domsg = 0;
      let h1 = 5; let h2 = 10; let h3 = 45;
      if (prevAttack === 'atk_XAttacks') { h1 = 15; h2 = 25; }
      if (prevAttack === 'atk_RoaringDelta') { h1 = 99; h2 = 99; h3 = 99; }
      if (p.practicehit_amt > p.practicehit_max) { p.practicehit_max = p.practicehit_amt; domsg = 1; }
      if (p.practicehit_amt >= h3) domsg = 1;
      if (domsg) {
        const f = p.practice_flag;
        if (p.practicehit_amt >= h3) {
          if (f[3] === 0) msg = '\\ck* Okay, what the hell are you even doing.';
          else if (f[3] === 1) msg = '\\ck* Seriously...?';
          else if (f[3] === 2) msg = "\\ck* Stop that.&* You're simply wasting both our times.";
          else {
            msg = '\\ck* ...';
            if (p.list[21] === 'atk_XAttacks') p.list.splice(21, 1);
          }
          f[3]++;
        } else if (p.practicehit_amt >= h2 && !f[2]) {
          msg = '\\ck* Are you TRYING to get hit?&* Either way, this would be good for me...';
          f[2]++;
        } else if (p.practicehit_amt >= h1 && !f[1]) {
          msg = '\\ck* Hm.&* Surely you can do better...';
          f[1]++;
        }
      }
      if (prevAttack === 'atk_RoaringDelta') {
        const f = p.practice_flag;
        if (p.practicehit_amt === 0 && !f[0]) {
          msg = '\\ck* Impressive work...&* Better keep that skill in the real thing.';
          f[0]++; f[5]++;
        }
        if (p.practicehit_amt === 1 && !f[5]) {
          msg = "\\ck* Quite close...&* You've made it this far, so why stop now?";
          f[5]++;
        }
      }
    }
    // scr_mnendturn
    if (p.practicehit_skip === 0) p.practicehit_vis = 1;
    p.practicehit_skip = 0;
    return msg;
  };

  // Draw GUI: input and the overlay, run once per frame after drawing.
  p.gui = (g, input) => {
    const r = battle.room;
    const tt = r.g.turntimer;
    let pt = 80;
    if (tt > 0) {
      pt = -48;
      p.practicestart = 1;
    } else if (battle.inMenu()) {
      if (p.practicebuff > 0) p.practicebuff--;
      const maxatk = p.list.length - 1;
      let move = 0;
      if (input.pressed.left) { move = 1; p.practiceatk--; p.practicemove = -24; }
      if (input.pressed.right) { move = 1; p.practiceatk++; p.practicemove = 24; }
      if (p.practiceatk < 0) p.practiceatk = maxatk;
      if (p.practiceatk > maxatk) p.practiceatk = 0;
      if (move) r.snd.play('snd_menumove');
      if (input.pressed.confirm) {
        if (battle.canRun(p.list[p.practiceatk])) {
          p.practicehit_skip = 0;
          p.practicehit_vis = 0;
          p.practicehit_amt = 0;
          p.practicebuff = 15;
          battle.setTension(0);
          battle.startAttack(p.list[p.practiceatk]);
        } else {
          p.notBuilt = 45;
        }
      }
      if (input.pressed.menu) {
        if (p.practicebuff <= 0) {
          r.knight.holdbreathcount = 1 - (r.knight.holdbreathcount || 0);
          r.snd.play(r.knight.holdbreathcount > 0 ? 'snd_mercyadd' : 'snd_swing');
        }
      }
      if (input.held.menu) {
        p.practiceleave++;
        if (p.practiceleave >= 45) { battle.exit(); return; }
      } else p.practiceleave = 0;
    }
    if (p.practicey !== pt) {
      p.practicey = (p.practicey + p.practicey + pt) / 3;
      if (Math.abs(p.practicey - pt) < 1) p.practicey = pt;
    }
    if (p.practicemove !== 0) {
      p.practicemove = (p.practicemove + 0) / 2;
      if (Math.abs(p.practicemove) < 1) p.practicemove = 0;
    }
    const alpha = Math.min(1, p.practicey / 48);

    // Darkened band at the top of the screen
    g.save();
    g.globalAlpha = Math.max(0, Math.min(1, 0.2 * alpha));
    g.fillStyle = '#000000';
    for (let i = 1; i <= 12; i++) {
      const h = gmlRound((p.practicey / 12) * i);
      if (h + 1 > 0) g.fillRect(0, -1, 641, h + 2);
    }
    g.restore();

    const key = p.list[p.practiceatk];
    const atk = battle.attackInfo(key);
    let atkY = gmlRound(p.practicey * 0.5);
    let nameColor = '#ffffff';
    if (p.practicestart) {
      atkY = Math.max(atkY, 8);
      if (tt > 0) nameColor = '#ffff00';
    }
    const am = (performance.now() % 800 >= 400) * 2;
    let nameAlpha = alpha;
    if (p.practicestart) nameAlpha = Math.max(alpha, 0.5);
    const built = battle.canRun(key);
    textOutline(g, 'fnt_dotumche', atk.name + (built ? '' : ' (not built yet)'), 320, atkY, built ? nameColor : '#808080', 'center', clampA(nameAlpha));
    if (tt > 0) {
      if (p.practicebuff > 0) p.practicebuff--;
      else {
        textOutline(g, 'fnt_main', '[MENU] End Attack', 320, atkY + 16, '#ffffff', 'center', 0.35);
        if (input.pressed.menu) {
          p.practicehit_skip = 1;
          p.practicebuff = 15;
          battle.endAttackEarly();
        }
      }
    }
    if (tt <= 0) {
      textOutline(g, 'fnt_dotumche', '<', 200 - am - Math.min(p.practicemove, 0), atkY, '#ffffff', 'center', clampA(nameAlpha));
      textOutline(g, 'fnt_dotumche', '>', 440 + am + Math.max(p.practicemove, 0), atkY, '#ffffff', 'center', clampA(nameAlpha));
    }

    // Hit counter
    let phitcol = '#ffffff';
    if (p.practicehit_amt === 0 && p.practicehit_vis) phitcol = '#ffff00';
    const psh = p.practicehit_shk * 1.2;
    const rnd = () => r.rng.range(-psh, psh);
    if (p.practicehit_vis) p.practicehit_X += (p.practicehit_XT - p.practicehit_X) * 0.4;
    else p.practicehit_X += (644 - p.practicehit_X) * 0.4;
    const hitLayer = () => {
      if (!p.hitcounter) return;
      drawSprite(g, 'spr_kaizo_prachits', 0, p.practicehit_X + rnd(), p.practicehit_Y + rnd(), 1, 1, 0, 1, phitcol);
      drawSprite(g, 'spr_kaizo_prachits', 1, p.practicehit_X, p.practicehit_Y, 1, 1, 0, 1);
      const hits = Math.max(0, Math.min(99, p.practicehit_amt));
      const digits = [Math.floor(hits / 10), hits % 10];
      for (let i = 0; i < 2; i++) {
        if (i === 0 && digits[i] === 0) continue;
        drawSprite(g, 'spr_numbersfontbig', digits[i], p.practicehit_X + 6 + 18 * i + rnd(), p.practicehit_Y + 2 + rnd(), 1, 1, 0, 1, phitcol);
      }
    };
    // global.kaizo_hitcounter off: no counter, and no count to tease you about
    if (p.hitcounter) p.practicehit_shk += (0 - p.practicehit_shk) * 0.4;
    else p.practicehit_amt = -99;

    // Phase, Hold Breath and exit hints
    const textA = clampA(p.practicestart ? alpha : nameAlpha);
    textOutline(g, 'fnt_main', `Phase  ${atk.phase}:`, 320, atkY - 20, LTGRAY, 'center', textA);
    const hb = (r.knight.holdbreathcount || 0) > 0;
    textOutline(g, 'fnt_main', hb ? 'HoldBreath: ON' : 'HoldBreath: OFF', 8, p.practicey - 74, hb ? '#00ff00' : '#ff0000', 'left', textA, '#000000', 3);
    textOutline(g, 'fnt_main', '\n([MENU] to toggle)', 8, p.practicey - 74, LTGRAY, 'left', textA);
    const exitText = '(Hold [MENU] to exit.)';
    const sw = textWidth('fnt_main', exitText);
    textOutline(g, 'fnt_main', exitText, 632 - sw, p.practicey - 74, LTGRAY, 'left', textA);
    g.save();
    g.globalAlpha = textA;
    g.fillStyle = LTGRAY;
    g.fillRect(631 - sw, p.practicey - 58, sw + 1, 3);
    const sww = (p.practiceleave / 45) * sw;
    if (sww > 0) {
      g.fillStyle = '#0000ff';
      g.fillRect(631 - sw, p.practicey - 58, sww + 1, 3);
    }
    g.restore();
    if (p.notBuilt > 0) {
      p.notBuilt--;
      textOutline(g, 'fnt_main', 'This attack is not in the simulator yet.', 320, atkY + 16, '#ff8080', 'center', 1);
    }
    hitLayer();
  };

  return p;
}

const clampA = (a) => Math.max(0, Math.min(1, a));
