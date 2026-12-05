// Rising Abyss (attackChoice 3, "underboxattack"): obj_dbulletcontroller
// type 106. The Knight warps out and five shadow rings circle under the box
// (obj_knight_weird_bottom_manager / obj_knight_weird_circle); one at a time
// they flash and fire a rising shape and a fan of diamonds up into the box.
// Ported from the Kaizo Roaring Knight v3.0 code.

import { defineObject } from '../gml/runtime.js';
import { bulletInit, afterimage, lerpvar, scriptDelayed, getBox, gmTrue, bulletInherit, afterimageGrow } from '../gml/base.js';
import { registerControllerType } from '../gml/controller.js';
import { lengthdirX, lengthdirY } from '../core/gml.js';
import { drawSprite, drawSpritePart } from '../core/assets.js';
import { handOverTo, warpOn as warpOnto, NEXT_KNIGHT } from './combo.js';

// scr_bulletparent_count: instances that are exactly obj_bulletparent.
const bulletparentCount = (r) => r.instances.filter((i) => !i.dead && i.object_index === 'obj_bulletparent').length;

// make_color_rgb
const rgb = (rr, gg, bb) => {
  const c = (v) => Math.max(0, Math.min(255, Math.floor(v)));
  return `#${((c(rr) << 16) | (c(gg) << 8) | c(bb)).toString(16).padStart(6, '0')}`;
};

// scr_fire_bullet(x, y, obj, direction, speed, sprite)
function fireBullet(r, x, y, obj, dir, spd, sprite) {
  const b = r.create(x, y, obj);
  b.direction = dir;
  b.speed = spd;
  if (sprite) b.sprite_index = sprite;
  b.updateimageangle = 0;
  return b;
}

// obj_script_delayed in repeat mode (scr_script_repeat): runs fn(target)
// every `rate` frames, for `maxTime` frames.
defineObject('obj_script_repeat', {
  create(s) {
    s.fn = null;
    s.target = null;
    s.rate = 1;
    s.max_time = 0;
    s.timer = 999;
    s.totaltimer = 0;
    s.visible = false;
  },
  step(s, r) {
    if (s.max_time === -1) s.totaltimer = -10;
    s.timer++;
    if (s.timer >= s.rate) {
      if (s.target && !s.target.dead && s.totaltimer < s.max_time) {
        s.fn(s.target);
        s.timer = 0;
      } else {
        r.destroy(s);
        return;
      }
    }
    s.totaltimer++;
  },
});
function scriptRepeat(r, target, maxTime, rate, fn) {
  return r.create(0, 0, 'obj_script_repeat', { target, max_time: maxTime, rate, fn });
}

// with (knight) { with (instance_create_depth(x, y, depth, obj_knight_warp)) { master = knight; event_user(n) } }
function knightWarp(r, knight, ev) {
  const w = r.createDepth(knight.x, knight.y, knight.depth, 'obj_knight_warp');
  w.master = knight;
  r.user(w, ev);
  return w;
}

// --- controller type 106 ----------------------------------------------------------
registerControllerType(106, (s, r) => {
  if (!s.made) {
    const k = r.knight;
    if (k.myattackchoice !== 102) knightWarp(r, k, 1);
    const gt = r.find('obj_growtangle');
    if (gt) { gt.image_xscale = 2; gt.image_yscale = 2; }
    r.g.turntimer = 999999;
    s.made = true;
    s.creatorid.image_alpha = 0;
    const kw = r.create(s.creatorid.x, s.creatorid.y, 'obj_knight_weird_bottom_manager');
    bulletInherit(s, kw);
    r.user(kw, 0);
  }
});

// --- obj_knight_weird_bottom_manager --------------------------------------------------
defineObject('obj_knight_weird_bottom_manager', {
  parent: 'obj_bulletparent',
  sprite: 'spr_knight_warp',
  create(s, r) {
    bulletInit(s);
    s.image_xscale = 2; // scr_darksize
    s.image_yscale = 2;
    s.image_index = 8;
    s.image_speed = 0;
    s.timer = 0;
    s.spin = 2;
    s.angle = 0;
    s.amount = 1;
    s.init_start = 4;
    s.init = 8;
    s.circle_val = 0;
    s.circle_goal = 5;
    s.circle_distance = 120;
    s.circle_list = [];
    s.endme = false;
    s.alarm[0] = 16;
    s.center_x = getBox(r, 4);
    s.center_y = getBox(r, 3) + 43;
    s.anchor_x = s.x;
    s.anchor_y = s.y;
    s.difficulty = 0;
    s.turn_type = 'full';
    s.turn_segment = -1;
    s.next_up = -999;
    s.next_next_up = -1;
    s.local_turntimer = 340;
    s.norng = 0;
    s.seed = 0;
    s.delay = 18;
    const choice = r.knight.myattackchoice;
    // (102.1 replays a fixed pattern with random_set_seed(1225); not used by the Knight here)
    if (choice === 102.1) s.norng = 1;
    if (choice === 102) s.delay = r.sideB ? 27 : 29;
  },
  // User event 0: how this part of the turn starts
  user0(s, r) {
    const t = s.turn_type;
    if (t === 'full') {
      s.local_turntimer = 340;
      s.x += 200;
      scriptDelayed(r, s, 8, (m) => lerpvar(r, m, 'image_index', 8, 5, 8));
      scriptDelayed(r, s, 16, (m) => { m.image_alpha = 0; });
    }
    if (t === 'start' || t === 'short start') {
      s.local_turntimer = t === 'start' ? 200 : 170;
      lerpvar(r, s, 'x', s.x, s.x + 96, 16, 1, 'out');
      scriptDelayed(r, s, 16, (m) => { m.image_alpha = 0; });
    }
    if (t === 'end' || t === 'short mid' || t === 'short end') {
      s.init_start = 2;
      s.init = 1;
      r.snd.play('snd_knight_teleport');
      s.local_turntimer = t === 'end' ? 200 : 170;
      s.image_alpha = 0;
      s.image_index = 5;
    }
  },
  step(s, r) {
    const k = r.knight;
    k.siner2 = 0;
    s.anchor_x = k.x;
    s.anchor_y = k.y;
    s.local_turntimer--;
    s.timer++;
    s.angle += s.spin;
    s.center_x = getBox(r, 4);
    s.center_y = getBox(r, 3) + 43;
    r.with('obj_heart', (h) => { h.mask_index = 'spr_dodgeheart_smaller_2px_mask'; });
    if (k.myattackchoice === 101) s.center_y += 92;
    if (k.myattackchoice === 102) s.center_y += 32;
    if (s.local_turntimer < 112 && s.next_up === 4 && s.turn_segment === -1) {
      handOverTo(r, s, 4, k.x, k.y, { before: (nk) => warpOnto(r, nk, 0) });
      s.next_up = -999;
    }
    r.with('obj_knight_weird_circle', (c) => {
      c.x = s.center_x + lengthdirX(c.distance, c.angle + s.angle);
      c.y = s.center_y + lengthdirY(c.distance * 0.25, c.angle + s.angle);
    });
    if (r.time % 4 === 0 && s.image_alpha !== 0) {
      const f = afterimage(r, s);
      f.depth = s.creatorid ? s.creatorid.depth + 1 : s.depth + 1;
      f.image_alpha = 0.6;
      f.fadeSpeed = 0.04;
      f.hspeed = 4;
    }
  },
  // Alarm 0: the five rings appear
  alarm0(s, r) {
    for (let n = 0; n < 6; n++) {
      if (s.circle_val < 5) {
        s.circle_val++;
        const c = r.create(s.x, s.y, 'obj_knight_weird_circle');
        c.angle = (360 / s.circle_goal) * s.circle_list.length;
        c.distance = s.circle_distance;
        c.spin = s.spin;
        c.master = s;
        c.alarm[0] = 6;
        s.circle_list.push(c);
        if (s.turn_type === 'short start' || s.turn_type === 'short mid') c.hellzone = true;
        s.alarm[0] = s.init_start;
      } else {
        s.alarm[1] = s.init;
        if (s.turn_type === 'short start' || s.turn_type === 'short mid') s.alarm[1] = 1;
      }
    }
  },
  // Alarm 1: the next ring fires; the rings change their spin
  alarm1(s, r) {
    const d = s.delay;
    if (s.local_turntimer < 80) {
      r.with('obj_knight_weird_circle', (c) => {
        lerpvar(r, c, 'image_alpha', c.image_alpha, 0, 32);
        scriptDelayed(r, c, 32, (cc) => r.destroy(cc));
      });
      s.x = s.anchor_x;
      s.y = s.anchor_y;
      if (s.turn_type === 'full') {
        s.alarm[2] = 40;
        scriptDelayed(r, s, 20, (m) => lerpvar(r, m, 'image_index', 5, 8, 8));
        scriptDelayed(r, s, 20, (m) => { m.image_alpha = 1; });
      } else {
        s.alarm[2] = 32;
        if (s.turn_type === 'short start' || s.turn_type === 'short mid' || s.turn_type === 'start') {
          if (s.next_up === 1 || s.next_up === 4) s.alarm[2] = 1;
          if (s.next_up === 2) s.alarm[2] = 12;
          if (s.next_up === 3) s.alarm[2] = 18;
        }
        if (s.turn_type === 'end' || s.turn_type === 'short end') {
          lerpvar(r, s, 'image_index', s.image_index, 8, 8);
          s.image_alpha = 1;
        }
      }
      return;
    }
    const time = d * s.amount - 4 * Math.max(s.amount - 1, 0);
    for (let n = 0; n < Math.min(s.amount, 3); n++) {
      const c = s.circle_list[n];
      if (c && !c.dead) {
        c.alarm[1] = time;
        c.rgb_rate = time;
      }
    }
    s.circle_list.push(s.circle_list.shift());
    s.alarm[1] = time + 2 * r.rng.irandom(3);
    const newspin = r.rng.choose(-12, 12);
    const half = s.alarm[1] / 2 - 2;
    lerpvar(r, s, 'spin', s.spin, newspin, half, 2, 'inout');
    scriptDelayed(r, s, half, (m) => lerpvar(r, m, 'spin', newspin, 1 * Math.sign(newspin), half, 2, 'inout'));
  },
  // Alarm 2: on to the next attack (only in the Frenzy turns), then done
  alarm2(s, r) {
    if (s.next_up !== -999) {
      handOverTo(r, s, s.next_up, s.x, s.y, {
        after: (nk) => {
          if (nk.object_index === NEXT_KNIGHT[1]) nk.timer = nk.spawn_speed;
          if (nk.object_index === NEXT_KNIGHT[4]) nk.countdowner = 10;
          warpOnto(r, nk, 0);
        },
      });
    }
    r.destroy(s);
  },
  destroy(s, r) {
    if (s.turn_type !== 'start' && s.turn_type !== 'short start' && s.turn_type !== 'short mid' && bulletparentCount(r) < 2) {
      r.knight.image_alpha = 1;
      r.g.turntimer = -1;
    }
  },
  draw(s, r, g) {
    drawSprite(g, s.sprite_index, s.image_index, s.x, s.y + Math.sin(r.time * 0.1) * 2, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
  },
});

// --- obj_knight_weird_circle: a shadow ring under the box ------------------------------
defineObject('obj_knight_weird_circle', {
  parent: 'obj_bulletgenparent',
  sprite: 'spr_knight_weird_shadow',
  create(s) {
    s.angle = 0;
    s.distance = 0;
    s.spin = 0;
    s.master = s;
    s.timer = 0;
    s.r = 64;
    s.g = 64;
    s.b = 64;
    s.rgb_rate = 24;
    s.hellzone = false;
  },
  step(s, r) {
    if (s.hellzone && s.alarm[1] > 13) s.alarm[1] = 13;
    s.timer++;
    if (gmTrue(s.alarm[1])) {
      s.r += 191 / s.rgb_rate;
      s.g += 191 / s.rgb_rate;
      s.b += 191 / s.rgb_rate;
      // scr_afterimage_grow_attached(id, image_blend, false)
      if (s.alarm[1] < 16 && s.alarm[1] % 4 === 0) {
        const a = afterimageGrow(r, s);
        a.target = s;
        a.image_blend = s.image_blend;
      }
    }
  },
  alarm0() {},
  // Alarm 1: fire
  alarm1(s, r) {
    s.r = 64;
    s.g = 64;
    s.b = 64;
    r.snd.play('snd_drake_dodge');
    const b = fireBullet(r, s.x, s.y, 'obj_knight_weird_circle_bullet', 90, 6, 'spr_knight_weird_shape');
    b.destroyonhit = false;
    b.damage = 206;
    b.element = 5;
    b.grazepoints = 12;
    scriptRepeat(r, b, 600, 4, (t) => afterimageGrow(r, t));
    b.gravity_direction = b.direction;
    b.gravity = 0.2;
    b.image_speed *= 0.5;
    b.image_yscale = 3;
    b.image_xscale = 0;
    lerpvar(r, b, 'image_yscale', 3, 2, 12);
    lerpvar(r, b, 'image_xscale', 0, 2, 12);
    b.image_angle = b.direction;
    for (let a = 0; a < 5; a++) {
      const d = fireBullet(r, s.x, s.y, 'obj_regularbullet', 27.5 + 31.25 * a, 4, 'spr_diamondbullet_form');
      d.grazepoints = 3;
      d.damage = 103;
      d.element = 5;
      d.image_angle = d.direction;
    }
    for (let a = 0; a < 4; a++) {
      if (a === 1 || a === 2) continue;
      const d = fireBullet(r, s.x, s.y, 'obj_regularbullet', 40 + 33.333333333333336 * a, 6, 'spr_diamondbullet_form');
      d.grazepoints = 3;
      d.damage = 103;
      d.element = 5;
      d.image_angle = d.direction;
    }
  },
  draw(s, r, g) {
    // it blinks while it appears
    if (gmTrue(s.alarm[0]) && s.alarm[0] % 2 < 1) return;
    s.image_blend = rgb(s.r, s.g, s.b);
    const sw = s.sprite_width;
    const sh = s.sprite_height;
    // drawn one row at a time, each row wobbling sideways
    for (let a = 0; a < sh; a++) {
      drawSpritePart(g, s.sprite_index, s.image_index, 0, a, sw, 1, s.x - 24 + Math.sin((a + s.timer) * 0.5) * 2, s.y - 6 + a, 1, 1, s.image_blend, s.image_alpha);
    }
    // a black hole opening just before it fires
    if (s.alarm[1] < 6 && s.alarm[1] > -1) {
      const sc = 1 - s.alarm[1] * 0.165;
      drawSprite(g, s.sprite_index, s.image_index, s.x, s.y, sc, sc, s.image_angle, s.image_alpha, '#000000');
    }
  },
});

// --- obj_knight_weird_circle_bullet: the rising shape ---------------------------------
defineObject('obj_knight_weird_circle_bullet', {
  parent: 'obj_collidebullet',
  sprite: 'spr_knight_weird_shape',
  create(s, r) {
    bulletInit(s);
    s.spin = 0;
    s.spinspeed = 0;
    s.image_alpha = 1;
    if (!r.exists('obj_heart')) { r.destroy(s); return; }
    s.wall_destroy = 1;
    s.bottomfade = 0;
    s.timer = 0;
  },
  step(s, r) {
    s.timer++;
    // it can be grazed again every 3 frames
    if (s.timer % 3 === 0) s.grazed = 0;
    if (s.wall_destroy === 1) {
      const vx = r.camera.x;
      const vy = r.camera.y;
      if (s.x < vx - 80 || s.x > vx + 760 || s.y < vy - 80 || s.y > vy + 580) { r.destroy(s); return; }
    }
    if (s.updateimageangle === 1) s.image_angle = s.direction;
    if (s.spin === 1) s.image_angle += s.spinspeed;
    if (s.bottomfade !== 0 && s.y > r.camera.y + s.bottomfade) s.image_alpha *= 0.8;
  },
});
