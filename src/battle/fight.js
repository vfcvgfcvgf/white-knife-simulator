import { gmlRound } from '../core/gml.js';
// FIGHT, ported from obj_attackpress + scr_boltcheck_onebutton +
// obj_heroparent (attack state) with the Kaizo Knight changes.
//
// Every member who chose FIGHT gets one bolt. Bolts slide left at 8px a
// frame; pressing Z scores the closest one by how many frames off it was:
// 0 -> 150 (crit), 1 -> 120, 2 -> 110, else 100 - 2 * frames. A bolt that
// passes untouched is a miss (0 points).
//
// Kaizo: the Knight blocks any hit under 150 points (damage / 5, little TP)
// unless its guard is down. Damage is
//   round(AT * points / 20 - DF * 3) * damagereduction
// with extra multipliers for Kris when allies are down.

import { drawSprite } from '../core/assets.js';
import { HEROES } from './config.js';

const ROW_COLORS = { kris: '#0000ff', susie: '#800080', ralsei: '#008000', noelle: '#ffff00' };
const PRESS_FRAME = { kris: 0, susie: 1, ralsei: 2, noelle: 3 };
const BOLT_SPEED = 8;

export function createFight(party, rng, ox = 2, oy = 365) {
  const members = party.filter((m) => m.action === 1 && m.hp > 0);
  const slots = members.map((m) => m.slot);
  const bolttotal = members.length;
  // diff = 10 + 2 (one-button mode, global.flag[13] == 0)
  const diff = 12;

  // Assign one bolt per FIGHT member in random order.
  const remaining = slots.slice();
  const boltchar = [];
  for (let i = 0; i < bolttotal; i++) {
    const k = rng.irandom(remaining.length - 1);
    boltchar.push(remaining.splice(k, 1)[0]);
  }
  const boltframe = [];
  const boltalive = [];
  let lastbolt = -1;
  let boltxoff = 0;
  for (let i = 0; i < bolttotal; i++) {
    boltalive.push(true);
    boltxoff += lastbolt;
    boltframe.push(30 + boltxoff);
    if (i < bolttotal - 1 && lastbolt !== 0 && boltchar[i] !== boltchar[i + 1]) {
      lastbolt = rng.choose(0, diff, diff * 1.5);
    } else {
      lastbolt = rng.choose(diff, diff * 1.5);
    }
  }

  const f = {
    x: ox,
    y: oy,
    boltx: 0,
    points: [0, 0, 0],
    attacked: [false, false, false],
    pressbuffer: 0,
    posttimer: 0,
    timermax: bolttotal ? 50 : 3,
    fade: 0,
    done: false,
    bursts: [],
    afterimages: [],
    events: [],          // { slot, points } when a member's bolt resolves

    step(input) {
      // A member whose bolt is gone attacks with whatever they scored.
      const count = [0, 0, 0];
      boltframe.forEach((bf, i) => {
        if (bf - f.boltx < -5) boltalive[i] = false;
        if (boltalive[i]) count[boltchar[i]]++;
        if (boltalive[i] && f.boltx % 2 === 0 && bf - f.boltx >= 0) {
          f.afterimages.push({ x: f.x + 80 + (bf - f.boltx) * BOLT_SPEED, y: f.y + 38 * rowOf(boltchar[i]), a: 0.4 });
        }
      });
      for (const s of slots) {
        if (count[s] === 0 && !f.attacked[s]) {
          f.attacked[s] = true;
          f.events.push({ slot: s, points: f.points[s] });
        }
      }

      if (input.pressed.confirm) f.check();

      f.boltx++;
      f.pressbuffer--;
      for (const a of f.afterimages) a.a -= 0.04 * 2;
      f.afterimages = f.afterimages.filter((a) => a.a > 0);
      for (const b of f.bursts) { b.a -= 0.1; b.s += b.mag; }
      f.bursts = f.bursts.filter((b) => b.a > 0);

      if (slots.every((s) => f.attacked[s])) {
        f.posttimer++;
        // posttimer > timermax: attacks are over, the enemy turn begins
        // (global.mnfight = 1) while the bars fade out.
        if (f.posttimer > f.timermax && !f.fade) { f.fade = 1; f.finished = true; }
      }
      if (f.fade) {
        f.fadeamt = (f.fadeamt || 0) + 0.08;
        if (f.fadeamt > 1) f.done = true;
      }
    },

    // (test harness) frames until the nearest live bolt is perfect
    nextClose() {
      let best = null;
      boltframe.forEach((bf, i) => {
        if (boltalive[i] && bf - f.boltx >= 0 && (best === null || bf - f.boltx < best)) best = bf - f.boltx;
      });
      return best;
    },

    // scr_boltcheck_onebutton
    check() {
      f.pressbuffer = 5;
      let topclose = 999;
      let qualify = -1;
      let dual = -1;
      boltframe.forEach((bf, i) => {
        if (!boltalive[i]) return;
        const close = bf - f.boltx;
        if (close < 15 && close > -5) {
          if (close === topclose) dual = i;
          if (close < topclose) { topclose = close; qualify = i; }
        }
      });
      if (qualify === -1) return;
      for (const i of dual >= 0 ? [qualify, dual] : [qualify]) {
        const bc = boltchar[i];
        const p = Math.abs(topclose);
        let pts;
        let color = '#ffffff';
        let mag = 0.1;
        if (p === 0) { pts = 150; color = '#ffff00'; mag = 0.2; }
        else if (p === 1) pts = 120;
        else if (p === 2) pts = 110;
        else pts = 100 - p * 2;
        f.points[bc] += pts;
        f.bursts.push({ x: f.x + 80 + (boltframe[i] - f.boltx) * BOLT_SPEED, y: f.y + 38 * rowOf(bc), a: 1, s: 1, mag, color });
        boltalive[i] = false;
      }
    },

    draw(ctx) {
      party.forEach((m) => {
        const row = rowOf(m.slot);
        const yy = f.y + 38 * row;
        if (row > 0) {
          ctx.fillStyle = '#000080';
          ctx.fillRect(f.x + 77, yy, 224, 2);
        }
        if (!slots.includes(m.slot)) return;
        let col = ROW_COLORS[m.id];
        if (f.pressbuffer > 0) col = mix(col, '#ffffff', f.pressbuffer / 5);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.strokeRect(f.x + 78.5, yy + 0.5, 15 * BOLT_SPEED + 2, 36);
        ctx.strokeRect(f.x + 79.5, yy + 2.5, 15 * BOLT_SPEED, 33);
        drawSprite(ctx, 'spr_pressfront', PRESS_FRAME[m.id], f.x, yy);
        drawSprite(ctx, 'spr_pressfront_b', 0, f.x, yy);
        drawSprite(ctx, 'spr_pressspot', PRESS_FRAME[m.id], f.x + 80, yy);
      });
      for (const a of f.afterimages) drawSprite(ctx, 'spr_attackspot', 0, a.x, a.y, 1, 1, 0, a.a);
      boltframe.forEach((bf, i) => {
        if (!boltalive[i]) return;
        const d = bf - f.boltx;
        const alpha = d < 0 ? 1 + d / 3 : 1;
        drawSprite(ctx, 'spr_attackspot', 0, f.x + 80 + d * BOLT_SPEED, f.y + 38 * rowOf(boltchar[i]), 1, 1, 0, alpha);
      });
      for (const b of f.bursts) {
        // obj_burstbolt grows from its centre while fading
        drawSprite(ctx, 'spr_attackspot', 0, b.x - (b.s - 1) * 5, b.y - (b.s - 1) * 19, b.s, b.s, 0, b.a, b.color);
      }
      if (f.fadeamt) {
        ctx.fillStyle = `rgba(0,0,0,${Math.min(1, f.fadeamt)})`;
        ctx.fillRect(f.x - 1, f.y, 641, 300);
      }
    },
  };

  function rowOf(slot) { return slot; }
  return f;
}

// Damage for one member's FIGHT (obj_heroparent finishattacktimer).
export function fightDamage(member, points, party, knight, df) {
  const blocked = points < 150 && knight.kaizo_block;
  let damage = gmlRound((member.at * points) / 20 - df * 3);
  damage = Math.ceil(damage * knight.damagereduction);
  if (member.id === 'kris') {
    const alive = party.filter((m) => m.hp > 0).length;
    if (alive <= 1) damage = Math.ceil(damage * 2.5);
    else if (alive === 2) damage = Math.ceil(damage * 1.5);
  }
  let block = blocked;
  if (block) damage = Math.ceil(damage / 5);
  if (points <= 0) { damage = 0; block = false; }
  // TP: crit/unblocked hits give points / 10, blocked ones points / 50.
  const tp = damage > 0 ? gmlRound(points / (block ? 50 : 10)) : 0;
  return { damage, block, tp, crit: points >= 150 };
}

// GameMaker merge_color
export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (p, s) => (p >> s) & 255;
  const c = (s) => gmlRound(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t);
  return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0')}`;
}

// Attack sprites shown on the Knight (obj_basicattack).
export const ATTACK_SPRITE = {
  kris: { sprite: 'spr_attack_cut1', speed: 0.5 },
  susie: { sprite: 'spr_attack_mash2', speed: 0.5 },
  ralsei: { sprite: 'spr_attack_slap1', speed: 0.5 },
  noelle: { sprite: 'spr_attack_slap2', speed: 0.5 },
};

// obj_dmgwriter colours (type = character)
export const DMG_COLOR = {
  kris: mix('#00ffff', '#ffffff', 0.5),
  susie: mix('#800080', '#ffffff', 0.6),
  ralsei: mix('#00ff00', '#ffffff', 0.5),
  noelle: mix('#ffff00', '#ffffff', 0.3),
};

export const HERO_ATTACK = Object.fromEntries(Object.keys(HEROES).map((k) => [k, `spr_${HEROES[k].sprite}_attack`]));
