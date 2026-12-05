// Frenzy (attackChoice 7, "combinationattack"): obj_dbulletcontroller type
// 105 makes obj_knight_combinations, which starts the first of three Knight
// attacks; each one hands the turn to the next (next_up / next_next_up):
//   1 Quickslash (obj_roaringknight_quickslash_attack)
//   2 Multislash (obj_knight_rotating_slash)
//   3 the Tunnel slasher (obj_knight_tunnel_slasher_2_revised)
//   4 the sword rain (obj_knight_swordfall)
//   5 Rising Abyss (obj_knight_weird_bottom_manager)
// Frenzy 1 is 4 -> 2 -> 3. This file also holds the Tunnel slasher and its
// diamond swords (obj_knight_diamondswordbullet_ext).
// Ported from the Kaizo Roaring Knight v3.0 code.

import { defineObject, objectDefined, instancesCollide } from '../gml/runtime.js';
import { bulletInit, afterimage, afterimageGrow, lerpvar, scriptDelayed, getBox, bulletInherit, drawSprite } from '../gml/base.js';
import { registerControllerType } from '../gml/controller.js';
import { C } from '../gml/helpers.js';
import { lengthdirX, lengthdirY, pointDirection, angleDifference, approach, clamp } from '../core/gml.js';

export const NEXT_KNIGHT = {
  1: 'obj_roaringknight_quickslash_attack',
  2: 'obj_knight_rotating_slash',
  3: 'obj_knight_tunnel_slasher_2_revised',
  4: 'obj_knight_swordfall',
  5: 'obj_knight_weird_bottom_manager',
};

const mean = (a, b) => (a + b) / 2;
const rgb = (rr, gg, bb) => {
  const c = (v) => Math.max(0, Math.min(255, Math.floor(v)));
  return `#${((c(rr) << 16) | (c(gg) << 8) | c(bb)).toString(16).padStart(6, '0')}`;
};
const bulletparentCount = (r) => r.instances.filter((i) => !i.dead && i.object_index === 'obj_bulletparent').length;

// with (instance_create_depth(x, y, depth, obj_knight_warp)) { master = inst; event_user(ev) }
export function warpOn(r, inst, ev) {
  const w = r.createDepth(inst.x, inst.y, inst.depth, 'obj_knight_warp');
  w.master = inst;
  r.user(w, ev);
  return w;
}

// The usual hand-over (each attack's Alarm or Step that makes the next
// Knight): `before(nk)` runs before its user event 0, `after(nk)` after.
// `secondType` is the turn type after a second part (one hand-over in the
// mod uses "short mid" there).
export function handOverTo(r, from, nextUp, x, y, { before, after, secondType = 'short end' } = {}) {
  const obj = NEXT_KNIGHT[nextUp];
  if (!obj || !objectDefined(obj)) return null; // (attacks not ported yet)
  const nk = r.create(x, y, obj);
  bulletInherit(from, nk);
  nk.creatorid = from.creatorid;
  nk.creator = from.creator;
  if (before) before(nk);
  nk.turn_type = 'end';
  if (from.turn_segment === 0) {
    nk.turn_type = 'short mid';
    nk.turn_segment = 1;
    nk.next_up = from.next_next_up;
  }
  if (from.turn_segment === 1) {
    nk.turn_type = secondType;
    nk.turn_segment = 2;
  }
  nk.anchor_x = from.anchor_x;
  nk.anchor_y = from.anchor_y;
  r.user(nk, 0);
  if (after) after(nk);
  return nk;
}

// --- controller type 105 -----------------------------------------------------------
registerControllerType(105, (s, r) => {
  if (!s.made) {
    s.creatorid.image_alpha = 0;
    r.g.turntimer = 999999;
    const kc = r.create(0, 0, 'obj_knight_combinations');
    bulletInherit(s, kc);
    r.user(kc, 0);
    s.made = true;
  }
});

// --- controller type 102 (Tunnel 2, "swordtunnel") -------------------------------
registerControllerType(102, (s, r) => {
  if (!s.made) {
    r.g.turntimer = 999999;
    s.made = true;
    const ks = r.create(s.creatorid.x, s.creatorid.y, 'obj_knight_tunnel_slasher_2_revised');
    bulletInherit(s, ks);
    r.user(ks, 0);
    s.creatorid.image_alpha = 0;
  }
});

// --- obj_knight_combinations ----------------------------------------------------------
defineObject('obj_knight_combinations', {
  parent: 'obj_bulletparent',
  create(s, r) {
    bulletInit(s);
    s.composition = r.knight.combo_power ?? 1;
  },
  user0(s, r) {
    const k = r.knight;
    // A random order is rolled (ds_list_shuffle), but the Knight's own
    // first / second / third attack always replace it.
    const list = [2, 3, 4, 5];
    for (let i = list.length - 1; i > 0; i--) {
      const j = r.rng.irandom(i);
      [list[i], list[j]] = [list[j], list[i]];
    }
    s.first_attack = k.first_attack;
    s.second_attack = k.second_attack;
    s.third_attack = k.third_attack;
    const obj = NEXT_KNIGHT[s.first_attack];
    let kn = null;
    if (obj && objectDefined(obj)) kn = r.create(s.creatorid.x, s.creatorid.y, obj);
    if (kn) {
      kn.turn_type = 'start';
      if (s.composition === 1) kn.turn_type = 'short start';
      kn.turn_segment = -1;
      if (s.composition) kn.turn_segment = 0;
      kn.next_up = s.second_attack;
      kn.next_next_up = s.third_attack;
      r.user(kn, 0);
      bulletInherit(s, kn);
      kn.creatorid = s.creatorid;
      kn.creator = s.creator;
    }
    r.destroy(s);
  },
});

// --- obj_knight_tunnel_slasher_2_revised ------------------------------------------------
// The Knight stands right of the box and fires pairs of diamond swords from
// above and below, leaving a gap that moves; decoy swords drift behind.
defineObject('obj_knight_tunnel_slasher_2_revised', {
  parent: 'obj_bulletparent',
  sprite: 'spr_roaringknight_attack_ol',
  create(s) {
    s.vertical_pos = 0;
    s.old_pos = 0;
    s.hole_size = 60;
    bulletInit(s);
    s.image_xscale = 2; // scr_darksize
    s.image_yscale = 2;
    s.damage = 190;
    s.knightafterimagerange = 1;
    s.image_speed = 0;
    s.timer = 0;
    s.introtimer = 0;
    s.fake_timer = 0;
    s.siner = 0;
    s.con = 0;
    s.fakefire = 0;
    s.first_strike = 1; // true
    s.anchor_x = s.x;
    s.anchor_y = s.y;
    s.state = 'nothin much tbh';
    s.turn_type = 'full';
    s.turn_segment = -1;
    s.next_up = -1;
    s.next_next_up = -1;
    s.local_turntimer = 280;
    s.armpoint = 0;
    s.armpoint_index = 0;
    s.turntimer_limit = 90;
  },
  user0(s, r) {
    const pointIn = () => {
      s.sprite_index = 'spr_roaringknight_point_ol';
      s.image_index = 0;
      s.image_speed = 0;
      lerpvar(r, s, 'image_index', 0, 4, 15, 2, 'out');
      lerpvar(r, s, 'x', s.x, s.x + 40, 15, 2, 'out');
      lerpvar(r, s, 'y', s.y, getBox(r, 5) - 100, 15, 2, 'out');
      lerpvar(r, s, 'knightafterimagerange', s.knightafterimagerange, 4, 30);
      s.con = 1;
      s.timer = 7;
      s.fake_timer = 7;
    };
    const t = s.turn_type;
    if (t === 'full') s.local_turntimer = 240;
    if (t === 'start') s.local_turntimer = 140;
    if (t === 'end') { s.local_turntimer = 140; pointIn(); }
    if (t === 'short start') {
      s.local_turntimer = 120;
      if (s.next_up === 4) s.turntimer_limit = 60;
    }
    if (t === 'short mid') {
      s.local_turntimer = 100;
      pointIn();
      if (s.next_up === 4) s.turntimer_limit = 70;
    }
    if (t === 'short end') { s.local_turntimer = 90; pointIn(); }
  },
  step(s, r) {
    const k = r.knight;
    k.siner2 = 0;
    s.anchor_x = k.x;
    s.anchor_y = k.y;
    s.local_turntimer--;
    if (s.local_turntimer < s.turntimer_limit && s.next_up === 4) {
      handOverTo(r, s, 4, k.x - 100, k.y - 88, {
        before: (nk) => {
          nk.x -= 20;
          nk.y -= 66;
          warpOn(r, nk, 0);
        },
      });
      s.next_up = -999;
    }
    if (s.local_turntimer < s.turntimer_limit && s.next_up === 5) {
      handOverTo(r, s, 5, k.x - 100, k.y - 88, { after: (nk) => { nk.init_start = 3; nk.init = 6; } });
      s.next_up = -999;
    }
    // the end of the turn: the Knight points and every sword turns on the SOUL
    if (s.local_turntimer < 60 && (s.turn_type === 'full' || s.next_up === -1)) {
      s.timer = 0;
      s.fake_timer = -99999;
      s.local_turntimer = 99999;
      s.state = 'final';
      return;
    }
    if (s.state === 'final') {
      s.timer++;
      if (s.timer === 1) {
        s.sprite_index = 'spr_roaringknight_noarm';
        lerpvar(r, s, 'armpoint', 0, -75, 12, 2, 'out');
        r.destroyAll('obj_tracking_swords_manager');
        r.with('obj_knight_diamondswordbullet_ext', (b) => { if (b.x < getBox(r, 2)) b.active = false; });
        r.with('obj_knight_diamondswordbullet_ext', (b) => {
          if (!b.active) {
            lerpvar(r, b, 'image_alpha', b.image_alpha, 0, 8);
            scriptDelayed(r, b, 8, (o) => r.destroy(o));
          } else {
            b.shakeme = true;
          }
        });
      }
      if (s.timer === 12) {
        if (r.exists('obj_knight_diamondswordbullet_ext')) r.snd.play('snd_jump');
        r.snd.stop('snd_shinka_ambience');
        // (the mod runs every sword's user event once per sword; the
        // result is the same as running it once)
        r.with('obj_knight_diamondswordbullet_ext', (b) => r.user(b, 0));
      }
      if (s.timer === 33) {
        if (r.exists('obj_knight_diamondswordbullet_ext')) r.snd.play('snd_knight_cut');
        s.armpoint_index = 1;
      }
      if (s.timer < 12) {
        r.with('obj_knight_diamondswordbullet_ext', (b) => {
          if (!b.active) return;
          b.gravity = 0;
          b.hspeed *= 0.7;
          b.vspeed *= 0.7;
        });
      }
      if (s.timer === 52) {
        const x0 = s.x;
        const y0 = s.y;
        lerpvar(r, s, 'image_index', s.image_index, 0, 8);
        scriptDelayed(r, s, 16, (o) => lerpvar(r, o, 'x', x0, o.anchor_x, 24, 2, 'out'));
        scriptDelayed(r, s, 16, (o) => lerpvar(r, o, 'y', y0, o.anchor_y, 24, 2, 'out'));
      }
      if (s.timer === 92) {
        r.destroy(s);
        k.image_alpha = 1;
        r.g.turntimer = -1;
      }
      return;
    }
    if (s.local_turntimer < 40) {
      s.timer = -99999;
      s.fake_timer = -99999;
      s.local_turntimer = 99999;
      if (s.turn_type === 'end' || s.turn_type === 'short end') {
        const x0 = s.x;
        const y0 = s.y;
        lerpvar(r, s, 'image_index', s.image_index, 0, 8);
        scriptDelayed(r, s, 16, (o) => lerpvar(r, o, 'x', x0, o.anchor_x, 24, 2, 'out'));
        scriptDelayed(r, s, 16, (o) => lerpvar(r, o, 'y', y0, o.anchor_y, 24, 2, 'out'));
        scriptDelayed(r, s, 40, (o) => r.destroy(o));
      } else {
        s.alarm[2] = 1;
      }
      return;
    }
    if (s.con === 0) s.con = 0.1;
    if (s.con === 0.1 || s.con === 0.2) {
      s.introtimer++;
      if (s.introtimer === 5) {
        s.con = 0.2;
        s.sprite_index = 'spr_roaringknight_point_ol';
        s.image_index = 0;
        s.image_speed = 0;
        lerpvar(r, s, 'image_index', 0, 4, 15, 2, 'out');
        lerpvar(r, s, 'x', s.x, s.x + 40, 15, 2, 'out');
        lerpvar(r, s, 'y', s.y, getBox(r, 5) - 100, 15, 2, 'out');
        if (k.myattackchoice === 3) r.snd.loop('snd_shinka_ambience');
      }
      if (s.introtimer === 20) lerpvar(r, s, 'knightafterimagerange', s.knightafterimagerange, 4, 30);
      if (s.introtimer === 25) {
        s.con = 1;
        s.introtimer = 0;
      }
    }
    let delay = 8;
    if (r.sideB) {
      delay = 6;
      if (k.myattackchoice === 15) delay = 7;
    }
    const tt = s.turn_type;
    if ((s.con >= 0.2 && (tt === 'full' || tt === 'start' || tt === 'short start')) || s.con) {
      s.timer++;
      s.fake_timer++;
      if (s.timer >= delay) {
        fireRow(r, s);
        s.timer = 0;
      }
    }
    // decoy swords behind the box
    const fdelay = r.sideB ? 3 : 4;
    if (s.fake_timer > fdelay * 2 && (s.fake_timer + fdelay * 2) % fdelay === 0) {
      const vp2 = r.rng.irange(-70, 70);
      const mbox = mean(getBox(r, 1), getBox(r, 3));
      const dorifto = 0.25 + r.rng.random(0.6) * r.rng.choose(1, -1);
      const y1 = mbox + vp2 - s.hole_size * 0.5;
      const y2 = r.rng.choose(getBox(r, 1) - 40, getBox(r, 3) + 40);
      const y3 = Math.max((y1 - y2) * (0.5 + r.rng.random(0.5)), 50);
      const gt = r.find('obj_growtangle');
      const b = fire(r, getBox(r, 0) + 40, gt.y + r.rng.range(30, 50) * r.rng.choose(-1, 1), 0.35);
      b.active = false;
      b.fake = true;
      b.damage = 90;
      b.grazepoints = 4;
      b.element = 5;
      b.image_angle = 90;
      b.image_yscale = 1;
      b.image_alpha = 0;
      b.image_index = 1;
      if (y3 * 0.75 > 48) b.sprite_index = 'spr_knight_diamondbullet_m';
      if (y3 * 0.75 > 80) b.sprite_index = 'spr_knight_diamondbullet_l';
      const endscale = (y3 / b.sprite_width) * 0.75;
      b.image_xscale = 0;
      lerpvar(r, b, 'image_xscale', 0, endscale, 14, -1, 'out');
      lerpvar(r, b, 'image_alpha', 0, 1, 10, 2, 'out');
      b.r = 34;
      b.g = 34;
      b.b = 34;
      b.depth = gt.depth - 1;
      b.gravity_direction = 180;
      b.gravity = 0.4;
      b.vspeed = dorifto * 2;
    }
  },
  // Alarm 2: on to the next Knight, or warp away
  alarm2(s, r) {
    if (s.next_up !== -999) {
      handOverTo(r, s, s.next_up, s.x, s.y, {
        before: (nk) => {
          // (the mod's check here is always true)
          if (nk.object_index === NEXT_KNIGHT[1]) {
            nk.local_turntimer -= nk.spawn_speed - nk.timer;
            nk.timer = nk.spawn_speed;
          }
        },
      });
    }
    if (s.next_up === -999) warpOn(r, s, 1);
    r.destroy(s);
  },
  cleanup(s, r) {
    if (s.turn_type !== 'start' && s.turn_type !== 'short start' && s.turn_type !== 'short mid' && bulletparentCount(r) < 2) {
      r.knight.image_alpha = 1;
      r.g.turntimer = -1;
    }
    r.snd.stop('snd_shinka_ambience');
  },
  draw(s, r, g) {
    s.siner++;
    const ymod = Math.sin(s.siner / 30) * 8;
    if (s.sprite_index === 'spr_roaringknight_noarm') {
      drawSprite(g, 'spr_roaringknight_armpoint', s.armpoint_index, s.x + 116, s.y + 62 + ymod, s.image_xscale, s.image_yscale, s.armpoint, s.image_alpha, s.image_blend);
    }
    drawSprite(g, s.sprite_index, s.image_index, s.x, s.y + ymod, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
    if (s.siner % 3 === 0 && s.image_alpha !== 0) {
      const f = afterimage(r, s);
      f.y = s.y + ymod;
      f.image_alpha = 0.6;
      f.depth = r.knight.depth + 1;
      f.fadeSpeed = 0.04;
      f.hspeed = 3;
      f.vspeed = r.rng.range(-s.knightafterimagerange, s.knightafterimagerange);
    }
  },
});

// scr_fire_bullet(x, y, obj_knight_diamondswordbullet_ext, 180, speed)
function fire(r, x, y, spd) {
  const b = r.create(x, y, 'obj_knight_diamondswordbullet_ext');
  b.direction = 180;
  b.speed = spd;
  b.updateimageangle = 0;
  return b;
}

// One pair of diamond swords: one from above, one from below the gap.
function fireRow(r, s) {
  let newpos = s.old_pos + 15 + r.rng.irandom(90);
  if (newpos > 60) newpos -= 120;
  s.old_pos = s.vertical_pos;
  s.vertical_pos = newpos;
  s.vertical_pos = clamp(s.vertical_pos, s.old_pos - 50, s.old_pos + 50);
  const holeDiff = Math.abs(s.old_pos - s.vertical_pos);
  if (holeDiff < 20) s.hole_size = 36;
  else if (holeDiff < 30) s.hole_size = 44;
  else if (holeDiff < 40) s.hole_size = 52;
  else s.hole_size = 60;
  if (s.first_strike > 0) {
    // the first few gaps are wide
    s.vertical_pos = r.rng.irange(-15, 15);
    s.old_pos = s.vertical_pos;
    s.hole_size = 100;
    if (s.first_strike === 0.75) s.hole_size = 90;
    if (s.first_strike === 0.5) s.hole_size = 75;
    if (s.first_strike === 0.25) s.hole_size = 60;
    s.first_strike = approach(s.first_strike, 0, 0.25);
  }
  const mbox = mean(getBox(r, 1), getBox(r, 3));
  const dorifto = 0.1 + r.rng.random(0.5) * r.rng.choose(1, -1);
  const tt = s.turn_type;
  const fakeFirst = s.first_strike >= 0.75 && (tt === 'end' || tt === 'mid' || tt === 'short end');
  const make = (yy, y3, angle, setLast) => {
    const cap = 38;
    if (Math.abs(yy - mbox) < cap) yy = mbox + cap * Math.sign(yy - mbox);
    const b = fire(r, getBox(r, 0) + 40, yy, 0.5);
    if (setLast) { b.last_x = b.x; b.last_y = b.y; }
    b.damage = 190;
    b.grazepoints = 4;
    b.element = 5;
    b.image_angle = angle;
    b.image_yscale = 1;
    b.image_alpha = 0;
    b.image_index = 1;
    if (y3 > 48) b.sprite_index = 'spr_knight_diamondbullet_m';
    if (y3 > 80) b.sprite_index = 'spr_knight_diamondbullet_l';
    const endscale = y3 / b.sprite_width;
    b.image_xscale = 15;
    lerpvar(r, b, 'image_xscale', 0, endscale, 14, -1, 'out');
    lerpvar(r, b, 'image_alpha', 0, 1, 10, 2, 'out');
    if (fakeFirst) {
      b.active = false;
      b.fake = true;
      b.r = 34;
      b.g = 34;
      b.b = 34;
    }
    b.gravity_direction = 180;
    b.gravity = 0.4;
    b.vspeed = dorifto;
  };
  if (s.vertical_pos > -20) {
    const y1 = mbox + s.vertical_pos - s.hole_size * 0.5 + 10;
    const y2 = getBox(r, 1) - 40;
    const y3 = Math.max((y1 - y2) * (0.5 + r.rng.random(0.2)), 50);
    const y4 = (y1 - y3 - y2) * 0.4;
    make(mean(y1, y4), y3, 270, false);
  }
  if (s.vertical_pos < 20) {
    const y1 = mbox + s.vertical_pos + s.hole_size * 0.5 + 20;
    const y2 = getBox(r, 3) + 40;
    const y3 = Math.max((y2 - y1) * (0.5 + r.rng.random(0.5)), 40);
    const y4 = (y1 + y3 + y2) * 0.4;
    make(mean(y1, y4), y3, 90, true);
  }
}

// --- obj_knight_diamondswordbullet_ext: a diamond sword -------------------------------------
defineObject('obj_knight_diamondswordbullet_ext', {
  parent: 'obj_regularbullet',
  sprite: 'spr_knight_diamondswordbullet',
  create(s, r) {
    r.inherited(s, 'create');
    s.element = 5;
    s.con = 0;
    s.timer = 0;
    s.topindex = r.rng.irandom(12);
    s.botindex = r.rng.irandom(12);
    s.shakeme = false;
    s.play_passing_sfx = true;
    s.image_speed = 0;
    s.fake = false;
    s.do_afterimage = false;
    s.r = 255;
    s.g = 255;
    s.b = 255;
    s.last_x = s.x;
    s.last_y = s.y;
  },
  step(s, r) {
    r.inherited(s, 'step');
    if (s.dead) return;
    if (s.shakeme && !s.fake) {
      s.g = approach(s.g, 0, 21.25);
      s.r = approach(s.r, 0, 21.25);
    }
    if (s.do_afterimage === 1) {
      s.do_afterimage = 2;
      const a = afterimageGrow(r, s);
      a.image_blend = C.blue;
    }
    if (s.do_afterimage === 2) {
      // scr_afterimagefast
      const a = afterimage(r, s);
      a.fadeSpeed = 0.08;
      a.fadeSpeed = 0.33;
      a.image_blend = C.blue;
    }
    const h = r.heart;
    if (h && s.play_passing_sfx === true && s.x < h.x + 30 && s.y > h.y) {
      s.play_passing_sfx = false;
      r.snd.play('snd_object_passing', 1, 1);
    }
  },
  // the end of the turn: it turns to face the SOUL and flies at it
  user0(s, r) {
    const h = r.heart;
    const atPlayer = () => pointDirection(s.x, s.y, h.x + 10, h.y + 10);
    s.shakeme = false;
    s.play_passing_sfx = false;
    const aim = atPlayer() + 180;
    s.speed = 0;
    lerpvar(r, s, 'x', s.x, s.x + lengthdirX(40, aim), 12);
    lerpvar(r, s, 'y', s.y, s.y + lengthdirY(40, aim), 12);
    const angleDiff = angleDifference(s.image_angle, atPlayer());
    const angleSign = Math.sign(angleDiff);
    let thing = s.image_angle;
    if (angleSign === 1) thing = s.image_angle > 180 ? s.image_angle - angleDiff + 360 : s.image_angle - angleDiff - 360;
    if (angleSign === -1) thing = s.image_angle > 180 ? s.image_angle - angleDiff - 360 : s.image_angle - angleDiff + 360;
    lerpvar(r, s, 'image_angle', s.image_angle, thing, 12, 2, 'out');
    lerpvar(r, s, 'direction', s.direction, thing, 12, 2, 'out');
    if (!r.sideB) {
      scriptDelayed(r, s, 13, (o) => lerpvar(r, o, 'speed', -4, 0, 8, 2, 'out'));
      scriptDelayed(r, s, 21, (o) => lerpvar(r, o, 'speed', 0, 24, 12));
      scriptDelayed(r, s, 21, (o) => { o.do_afterimage = 1; });
    } else {
      scriptDelayed(r, s, 13, (o) => lerpvar(r, o, 'speed', -4, 0, 5, 2, 'out'));
      scriptDelayed(r, s, 18, (o) => lerpvar(r, o, 'speed', 0, 24, 8));
      scriptDelayed(r, s, 18, (o) => { o.do_afterimage = 1; });
    }
  },
  // the SOUL touching it: checked again with the SOUL's full hitbox
  user5(s, r) {
    if (s.active === 1 || s.active === true) {
      const h = r.heart;
      const rem = h.mask_index;
      h.mask_index = 'spr_dodgeheartmask';
      if (instancesCollide(s, h)) {
        if (!s.shakeme && s.g === 255 && r.g.inv < 0) {
          if (s.image_angle === 90) lerpvar(r, s, 'image_angle', s.image_angle, s.image_angle - 10, 6, 1, 'out');
          else if (s.image_angle === 270) lerpvar(r, s, 'image_angle', s.image_angle, s.image_angle + 10, 6, 1, 'out');
          s.speed *= 0.5;
        }
        if (s.target !== 3) r.scrDamage(s);
        if (s.target === 3) r.scrDamageAll(s);
      }
      h.mask_index = rem;
    }
  },
  animationEnd(s) { s.image_index = 1; },
  draw(s, r, g) {
    const sh = s.shakeme ? 1 : 0;
    drawSprite(g, s.sprite_index, s.image_index, s.x + r.rng.irange(-sh, sh), s.y + r.rng.irange(-sh, sh), s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, rgb(s.r, s.g, s.b));
  },
});
