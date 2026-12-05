// Multislash (attackChoice 5, "rotatingslash"): obj_dbulletcontroller
// type 104, made twice, so two obj_knight_rotating_slash run at once ("You're
// seeing double"). Each Knight hovers by the box, aims a spinning set of
// lines at the SOUL and slashes along them; the two are drawn interlaced.
// Difficulty 2 (Multislash 3) ends with a long spinning flurry.
// Ported from the Kaizo Roaring Knight v3.0 code.

import { defineObject } from '../gml/runtime.js';
import { bulletInit, afterimage, lerpvar, scriptDelayed, getBox, gmTrue, bulletInherit, drawSprite } from '../gml/base.js';
import { registerControllerType } from '../gml/controller.js';
import { swordColor, C } from '../gml/helpers.js';
import { lengthdirX, lengthdirY, approach } from '../core/gml.js';
import { handOverTo as handOverNext, NEXT_KNIGHT } from './combo.js';

const bulletparentCount = (r) => r.instances.filter((i) => !i.dead && i.object_index === 'obj_bulletparent').length;
const count = (r, obj) => r.all(obj).length;
const mean = (a, b) => (a + b) / 2;
const rgb = (rr, gg, bb) => {
  const c = (v) => Math.max(0, Math.min(255, Math.floor(v)));
  return `#${((c(rr) << 16) | (c(gg) << 8) | c(bb)).toString(16).padStart(6, '0')}`;
};
// GML % (sign of the dividend)
const mod = (a, b) => a % b;

// anglediff_ext (Kaizo)
function anglediffExt(a0, a1, max) {
  const a = mod(a0, max);
  const b = mod(a1, max);
  let diff = 999999;
  if (Math.abs(a - b) < diff) diff = Math.abs(a - b);
  if (a > b && Math.abs(a - max - b) < diff) diff = Math.abs(a - max - b);
  if (b > a && Math.abs(b - max - a) < diff) diff = Math.abs(b - max - a);
  return diff;
}

// scr_heartclamp
function heartClamp(r) {
  const gt = r.find('obj_growtangle');
  if (!gt) return;
  r.with('obj_heart', (h) => {
    const xt = gt.image_xscale * 2 + 1;
    const yt = gt.image_yscale * 2 + 1;
    h.x = Math.max(getBox(r, 2) + xt, Math.min(h.x, getBox(r, 0) - (20 + xt)));
    h.y = Math.max(getBox(r, 1) + yt, Math.min(h.y, getBox(r, 3) - (20 + yt)));
  });
}

// with (instance_create_depth(x, y, depth, obj_knight_warp)) { master = other.id; event_user(n) }
function warpOn(r, inst, ev, dx = 0, dy = 0) {
  const w = r.createDepth(inst.x, inst.y, inst.depth, 'obj_knight_warp');
  inst.x += dx;
  inst.y += dy;
  w.master = inst;
  r.user(w, ev);
  return w;
}

// --- controller type 104 -----------------------------------------------------------
registerControllerType(104, (s, r) => {
  if (s.made === false || s.made === 0) {
    r.g.turntimer = 999999;
    s.made = true;
    s.creatorid.image_alpha = 0;
    const ks = r.create(s.creatorid.x, s.creatorid.y, 'obj_knight_rotating_slash');
    ks.difficulty = s.difficulty;
    r.user(ks, 0);
    bulletInherit(s, ks);
  }
});

// --- obj_knight_rotating_slash --------------------------------------------------------
defineObject('obj_knight_rotating_slash', {
  parent: 'obj_bulletparent',
  sprite: 'spr_roaringknight_attack_ol',
  create(s, r) {
    bulletInit(s);
    s.image_xscale = 2; // scr_darksize
    s.image_yscale = 2;
    s.image_speed = 0;
    s.difficulty = 2;
    s.slash_number = 1;
    s.slashes_done = false;
    s.rotation = 16;
    s.rotation_base = 16;
    s.rotation_change = 1;
    s.rotation_goal = 2;
    s.timer = 0;
    s.state = 'intro';
    s.turn_type = 'full';
    s.turn_segment = -1;
    s.next_up = -1;
    s.next_next_up = -1;
    s.local_turntimer = 0;
    s.aim_direction = 0;
    s.spin = r.rng.choose(-1, 1);
    s.random_offset = r.rng.irandom(360);
    s.slash_array = [1, 2, 2, 3, 3, 4];
    s.slash_counter = 0;
    s.final_counter = 0;
    s.slash_base = 18;
    s.slash_offset = 6;
    s.speed_gain = 16;
    s.cooldown_time = 6;
    s.slash_timer = 8;
    s.aim_type = 0;
    s.anchor_x = s.x;
    s.anchor_y = s.y;
    s.aim_x = s.x;
    s.aim_y = s.y;
    s.r = 0;
    s.g = 0;
    s.b = 0;
    s.line_width = 4;
    s.slash_list = [];
    s.movebox_x = 40;
    s.movebox_y = 60;
    s.line2 = -1;
    s.line3 = -1;
    s.do_final = true;
    s.turn_limit_4 = 270;
    s.debug = false;
    s.delay_swords = false;
    if (r.knight.myattackchoice === 16) {
      s.delay_swords = true;
      s.delay_wait = 0;
    }
    if (count(r, 'obj_knight_rotating_slash') > 1) {
      r.with('obj_knight_rotating_slash', (o) => {
        if (o !== s && o.firstrot) s.finale_spin = o.finale_spin;
      });
      s.firstrot = 0;
    } else {
      s.firstrot = 1;
      s.finale_spin = r.rng.choose(-1, 1);
    }
    s.disableflicker = r.settings && r.settings.lowflash ? 1 : 0; // global.kaizo_lowflash
  },
  user0(s) {
    if (s.difficulty === 1) { s.slash_offset = 6; s.slash_number = 3; s.slash_array = [2, 3, 4, 4, 4, 4]; }
    if (s.difficulty === 2) { s.slash_offset = 0; s.slash_number = 3; s.slash_array = [3, 4, 4, 4, 4, 4]; }
    if (s.difficulty === 8) { s.slash_offset = 0; s.slash_number = 3; s.slash_array = [3, 4, 4, 4, 5, 5]; }
    if (s.turn_type === 'full') s.local_turntimer = 400;
    if (s.turn_type === 'start') s.local_turntimer = 320;
    if (s.turn_type === 'end') { s.local_turntimer = 300; s.timer = 15; }
    if (s.turn_type === 'short start') { s.local_turntimer = 270; s.timer = 12; s.turn_limit_4 = 250; }
    if (s.turn_type === 'short mid') { s.local_turntimer = 260; s.timer = 15; s.turn_limit_4 = 250; }
    if (s.turn_type === 'short end') { s.local_turntimer = 260; s.timer = 15; }
  },
  step(s, r) {
    const k = r.knight;
    k.siner2 = 0;
    s.anchor_x = k.x;
    s.anchor_y = k.y;
    s.local_turntimer--;
    const sideB = r.sideB ? 1 : 0;
    const many = count(r, 'obj_knight_rotating_slash') > 1;

    if (s.delay_swords) {
      const adj = sideB;
      s.slash_base = 16 - adj;
      s.slash_offset = 0;
      s.cooldown_time = 12 - adj;
      r.with('obj_tracking_sword1', (w) => {
        w.fadetohalftime = 5;
        w.waittime = 5;
        w.fadetofulltime = 15 - adj;
        w.flashtime = 4;
      });
      if (s.delay_wait > 0) s.delay_wait--;
      if (s.delay_wait <= 0) {
        if (s.state === 'aim' && s.timer === 5 - adj) s.delay_wait = 15 - adj;
        else r.with('obj_tracking_swords_manager', (m) => { m.timer = m.rate - 2; });
      }
    }
    if (s.difficulty >= 10 || many) {
      if (!s.slashes_done) {
        s.slash_offset = sideB ? 7 : 6;
        s.rotation_goal = 0;
        if (s.rotation > 2) s.rotation_change = 1;
        else s.rotation_change = s.rotation / 8;
      }
    } else if (sideB && !s.delay_swords) {
      if (s.slash_base > 15) s.slash_base = 15;
    }
    if (s.local_turntimer < 240 && s.next_up === 1) {
      handOverNext(r, s, 1, k.x, k.y, {
        before: (nk) => warpOn(r, nk, 0, 50, -44),
        after: (nk) => { nk.timer = nk.spawn_speed; },
      });
      s.next_up = -999;
    }
    if (s.local_turntimer < 220 && s.next_up === 3) {
      // (here a Knight after a second part is "short mid", not "short end")
      handOverNext(r, s, 3, k.x, k.y, {
        before: (nk) => warpOn(r, nk, 0, 25, -44),
        secondType: 'short mid',
        after: (nk) => {
          if (nk.turn_type === 'short mid' || nk.turn_type === 'short end') {
            nk.timer = -12;
            nk.local_turntimer += 12;
          }
        },
      });
      s.next_up = -999;
    }
    if (s.local_turntimer < s.turn_limit_4 && s.next_up === 4) {
      const ks = r.create(k.x, k.y, 'obj_knight_swordfall');
      handOver(r, s, ks, -60, -44, true);
    }
    if (s.local_turntimer < s.turn_limit_4 && s.next_up === 5) {
      const ks = r.create(k.x, k.y, 'obj_knight_weird_bottom_manager');
      handOver(r, s, ks, 0, 0, false);
      ks.init_start = 4;
      ks.init = 8;
    }
    if (r.time % 4 === 0 && s.image_alpha !== 0) {
      const f = afterimage(r, s);
      f.depth = k.depth + 1;
      f.image_alpha = 0.6;
      f.fadeSpeed = 0.04;
      f.hspeed = 4;
    }
    if (s.line2 > -1) { s.line2++; s.line2 %= 8; }
    if (s.line3 > -1) { s.line3++; s.line3 %= 8; }
    if (s.image_index >= 5 && s.aim_type !== 2) {
      s.image_index = 5;
      s.image_speed = 0;
    }

    if (s.state === 'intro') {
      s.timer++;
      if (s.timer > 16) {
        s.state = 'aim';
        s.timer = 0;
      }
    }

    if (s.state === 'aim') {
      s.timer++;
      if (s.timer === 1) {
        r.snd.stop('snd_knight_rotatingslash_line');
        r.snd.loop('snd_knight_rotatingslash_line');
        s.rotation = s.rotation_base;
        s.spin = r.rng.choose(-1, 1);
        s.circle_size = 0;
        s.r = 128;
        s.g = 128;
        s.b = 128;
        s.movebox_x += 20 + r.rng.irandom(40);
        s.movebox_y += 30 + r.rng.irandom(60);
        if (s.movebox_x > 80) s.movebox_x -= 80;
        if (s.movebox_y > 120) s.movebox_y -= 120;
        if (s.aim_type !== 2) {
          s.image_index = 1;
        } else {
          s.sprite_index = 'spr_roaringknight_flurry_prepare';
          s.image_index = 0;
          s.spin = s.finale_spin;
        }
        lerpvar(r, s, 'x', s.x, getBox(r, 0) - 20 + s.movebox_x, s.slash_base + s.slash_offset - 8, 1, 'out');
        lerpvar(r, s, 'y', s.y, getBox(r, 1) - 20 + s.movebox_y, s.slash_base + s.slash_offset - 8, 1, 'out');
      }
      s.aim_direction += s.rotation * s.spin;
      s.rotation = approach(s.rotation, s.rotation_goal, s.rotation_change);
      if (s.timer === 1) {
        const h = r.heart;
        if (s.aim_type === 0) {
          s.aim_x = h.x + 10;
          s.aim_y = h.y + 10;
        }
        s.bul_x = h.x + 10;
        s.bul_y = h.y + 10;
        r.create(s.aim_x, s.aim_y, 'obj_knight_circle');
        if (!s.firstrot && s.aim_type !== 2) {
          // the second Knight aims so its lines don't overlap the first's
          const splitdeg = 360 / (s.slash_number * 2);
          let firstdir = -4;
          let firstspin = -4;
          const mydir = Math.abs(mod(s.aim_direction + s.random_offset, 360));
          r.with('obj_knight_rotating_slash', (o) => {
            if (o.firstrot) {
              firstdir = Math.abs(mod(o.aim_direction + o.random_offset, 360));
              firstspin = o.spin;
            }
          });
          if (firstdir !== -4) {
            if (anglediffExt(mydir, firstdir, splitdeg) < 18) s.spin = -firstspin;
            else s.spin = firstspin;
          }
        }
      } else {
        s.r = approach(s.r, 0, 9.142857142857142);
        s.g = approach(s.g, 0, 9.142857142857142);
        s.b = approach(s.b, 255, 9.142857142857142);
      }
      if (s.timer === Math.floor((s.slash_base + s.slash_offset) * 0.5) && s.aim_type !== 2) s.image_index++;
      if (s.timer === s.slash_base + s.slash_offset) {
        if (s.aim_type !== 2) {
          s.image_speed = 0.5;
        } else {
          scriptDelayed(r, s, 4, (o) => { o.sprite_index = 'spr_roaringknight_flurry'; });
          scriptDelayed(r, s, 4, (o) => { o.image_speed = 1; });
        }
      }
      if (s.timer === s.slash_base + 6 + s.slash_offset) {
        s.state = 'slash';
        s.timer = 0;
      }
    }

    if (s.state === 'slash') {
      s.timer++;
      if (s.timer === 1) {
        r.snd.stop('snd_knight_rotatingslash_line');
        s.slash_list = [];
        for (let a = 0; a < s.slash_number; a++) {
          s.slash_list.push((360 / (s.slash_number * 2)) * a + s.random_offset + s.aim_direction);
        }
        shuffle(r, s.slash_list);
        const vol = 1 / count(r, 'obj_knight_rotating_slash');
        r.snd.play('snd_knight_cut', vol);
        r.snd.play('snd_explosion_firework', vol);
      }
      if (s.timer - 1 < s.slash_list.length) {
        const sl = r.create(s.aim_x, s.aim_y, 'obj_roaringknight_slash');
        sl.direction = s.slash_list[s.timer - 1];
        sl.image_xscale = 2;
        sl.image_angle = sl.direction;
        sl.visible = false;
        sl.width *= 2;
        sl.aoe = true;
        slashMarks(r, sl);
        bulletInherit(s, sl);
        r.user(sl, 0);
      }
      if (s.timer === s.slash_list.length) {
        // Side B: the first Knight's slash also bursts into stars
        if (sideB && s.firstrot) {
          if (s.rotind === undefined) s.rotind = 0;
          if (s.cooldown_time > 3) {
            let amt = 4;
            const spd = 10;
            if (s.slash_number > 2) amt = 6;
            if (s.slash_number > 4) amt = 8;
            if (r.exists('obj_sword_vortex_manager')) amt = -1;
            if (r.exists('obj_knight_weird_bottom_manager')) amt = -1;
            if (r.exists('obj_tracking_swords_manager') && k.phase === 2) amt = -1;
            for (let i = 0; i < amt; i++) {
              let rot = (i / amt) * 360;
              if (s.rotind % 2 === 1) rot += (0.5 / amt) * 360;
              starBurst(r, s.bul_x, s.bul_y, rot, spd);
            }
            s.rotind++;
          }
        }
      }
      if (s.timer === s.slash_timer) {
        s.state = 'cooldown';
        s.timer = 0;
      }
    }

    if (s.state === 'cooldown') {
      s.timer++;
      if (s.timer === s.cooldown_time || s.local_turntimer < 200) {
        s.slash_counter++;
        if (s.slash_counter < s.slash_array.length) {
          s.slash_number = s.slash_array[s.slash_counter];
          s.slash_offset = approach(s.slash_offset, 0, 6);
          s.slash_base = approach(s.slash_base, 15, 1);
        }
        if (s.local_turntimer < 200 && !s.slashes_done) {
          s.slashes_done = true;
          s.local_turntimer = 99999;
        }
        if (s.slashes_done) {
          if (s.difficulty === 2 && s.turn_type === 'full') {
            if (s.do_final) finale(r, s);
          } else {
            if (s.turn_type === 'start' || s.turn_type === 'short start' || s.turn_type === 'short mid') {
              warpOn(r, s, 1);
              scriptDelayed(r, s, 2, (o) => { o.image_index = 4; });
              scriptDelayed(r, s, 4, (o) => { o.image_index = 0; });
              s.alarm[2] = 4;
              return;
            }
            s.debug = true;
            s.state = 'return';
            s.timer = 0;
            const x0 = s.x;
            const y0 = s.y;
            scriptDelayed(r, s, 8, (o) => { o.image_index = 0; });
            scriptDelayed(r, s, 8, (o) => lerpvar(r, o, 'x', x0, o.anchor_x, 12, 1, 'out'));
            scriptDelayed(r, s, 8, (o) => lerpvar(r, o, 'y', y0, o.anchor_y, 12, 1, 'out'));
            s.alarm[3] = 22;
            return;
          }
        }
        if (s.aim_type < 2) {
          s.state = 'aim';
          s.timer = 0;
          if (s.aim_type === 1) {
            s.line2 = 0;
            s.alarm[1] = 4;
            s.aim_type = approach(s.aim_type, 2, 1);
            return;
          }
        }
        if (s.aim_type === 2) {
          s.state = 'slash';
          s.timer = 0;
          s.aim_direction += s.speed_gain * s.spin;
          s.speed_gain = approach(s.speed_gain, 24, 1);
          s.final_counter++;
          if (sideB && k.myattackchoice !== 13) s.cooldown_time = 5 - s.cooldown_time;
          else s.cooldown_time = 2;
          let endslashamt = 28;
          if (sideB) endslashamt = r.exists('obj_sword_vortex_manager') ? 42 : 50;
          if (s.final_counter === endslashamt) {
            s.state = 'return';
            s.sprite_index = 'spr_roaringknight_attack_ol';
            s.image_index = 0;
            s.image_speed = 0;
            r.with('obj_lerpvar', (l) => { if (l.target === s) r.destroy(l); });
            lerpvar(r, s, 'x', s.x, s.anchor_x, 12, 1, 'out');
            lerpvar(r, s, 'y', s.y, s.anchor_y, 12, 1, 'out');
            s.alarm[3] = 22;
            s.timer = 0;
          } else {
            s.movebox_x += 20 + r.rng.irandom(40);
            s.movebox_y += 30 + r.rng.irandom(60);
            s.sprite_index = 'spr_roaringknight_flurry';
            s.image_speed = 1;
            if (s.movebox_x > 80) s.movebox_x -= 80;
            if (s.movebox_y > 120) s.movebox_y -= 120;
            lerpvar(r, s, 'x', s.x, getBox(r, 0) - 20 + s.movebox_x, s.slash_base + s.slash_offset - 8, 1, 'out');
            lerpvar(r, s, 'y', s.y, getBox(r, 1) - 20 + s.movebox_y, s.slash_base + s.slash_offset - 8, 1, 'out');
          }
        }
      }
    }
  },
  alarm1(s) { s.line3 = 0; },
  // Alarm 2: on to the next part of a Frenzy turn
  alarm2(s, r) {
    if (s.next_up !== -999 && s.next_up !== 2) {
      handOverNext(r, s, s.next_up, s.x, s.y, {
        after: (nk) => { if (nk.object_index === NEXT_KNIGHT[1]) nk.timer = nk.spawn_speed; },
      });
    }
    r.destroy(s);
  },
  alarm3(s, r) { r.destroy(s); },
  cleanup(s, r) {
    if (s.turn_type !== 'start' && s.turn_type !== 'short start' && s.turn_type !== 'short mid' && bulletparentCount(r) < 2) {
      r.knight.image_alpha = 1;
      // (Side B's Vortex 3 turns its swords into bullets here; comes with Vortex 3)
      r.g.turntimer = -1;
    }
    r.snd.stop('snd_knight_rotatingslash_line');
  },
  draw(s, r, g) {
    const bl = getBox(r, 2) + 5;
    const bt = getBox(r, 1) + 5;
    const bw = getBox(r, 0) - getBox(r, 2) - 8;
    const bh = getBox(r, 3) - getBox(r, 1) - 8;
    // my_surface: the aim markers, lines and slashes, kept inside the box
    g.save();
    g.beginPath();
    g.rect(bl, bt, bw, bh);
    g.clip();
    if (s.state === 'aim' && s.timer) {
      const full = s.slash_base + 6 + s.slash_offset;
      const ys = 1 + 2 * (1 - s.timer / full);
      for (let a = 0; a < s.slash_number; a++) {
        const dir = (360 / (s.slash_number * 2)) * a + s.random_offset + s.aim_direction;
        drawSprite(g, 'spr_rk_quickslash_marker_gradient', 0, s.aim_x, s.aim_y, s.timer * 0.2, ys, dir, 1, rgb(s.r, s.g, s.b));
      }
      for (let a = 0; a < s.slash_number; a++) {
        const dir = (360 / (s.slash_number * 2)) * a + s.random_offset + s.aim_direction;
        drawSprite(g, 'spr_rk_quickslash_marker', 0, s.aim_x, s.aim_y, s.timer * 0.2, ys, dir, 1, '#000000');
      }
      for (const ln of [s.line2, s.line3]) {
        if (!gmTrue(ln)) continue;
        g.save();
        g.globalAlpha = 1 - ln / 7;
        g.strokeStyle = rgb(s.r, s.g, s.b);
        g.lineWidth = s.line_width;
        for (let a = 0; a < s.slash_number; a++) {
          const dir = (360 / (s.slash_number * 2)) * a + s.random_offset + s.aim_direction;
          const dx = lengthdirX(320, dir);
          const dy = lengthdirY(320, dir);
          for (const sg of [1, -1]) {
            const ox = sg * lengthdirX(ln * 6, dir + 90);
            const oy = sg * lengthdirY(ln * 6, dir + 90);
            g.beginPath();
            g.moveTo(s.aim_x + dx + ox, s.aim_y + dy + oy);
            g.lineTo(s.aim_x - dx + ox, s.aim_y - dy + oy);
            g.stroke();
          }
        }
        g.restore();
      }
    }
    r.with('obj_roaringknight_slash', (sl) => {
      const hx = lengthdirX(640, sl.direction);
      const hy = lengthdirY(640, sl.direction);
      const hxoff = lengthdirX(sl.width, sl.direction + 90);
      const hyoff = lengthdirY(sl.width, sl.direction + 90);
      g.fillStyle = rgb((1 - sl.image_alpha) * 255, (1 - sl.image_alpha) * 255, 255);
      g.beginPath();
      if (gmTrue(sl.slashdir)) {
        g.moveTo(sl.x - hx * sl.image_alpha, sl.y - hy * sl.image_alpha);
        g.lineTo(sl.x + hx + hxoff, sl.y + hy + hyoff);
        g.lineTo(sl.x + hx - hxoff, sl.y + hy - hyoff);
      } else {
        g.moveTo(sl.x + hx * sl.image_alpha, sl.y + hy * sl.image_alpha);
        g.lineTo(sl.x - hx + hxoff, sl.y - hy + hyoff);
        g.lineTo(sl.x - hx - hxoff, sl.y - hy - hyoff);
      }
      g.closePath();
      g.fill();
    });
    g.restore();

    // me_surface: the Knight; with two Knights, each shows every other line
    // (bm_subtract with a black line grate), alternating each frame
    let kx = s.x - r.camera.x;
    let ky = s.y - r.camera.y + Math.sin(r.time * 0.1) * 2;
    const many = count(r, 'obj_knight_rotating_slash') > 1;
    if (many) {
      kx = Math.round(kx / 2) * 2;
      ky = Math.round(ky / 2) * 2;
    }
    if (!s._mc) {
      s._mc = document.createElement('canvas');
      s._mc.width = 640;
      s._mc.height = 480;
    }
    const mc = s._mc.getContext('2d');
    mc.imageSmoothingEnabled = false;
    mc.globalCompositeOperation = 'source-over';
    mc.clearRect(0, 0, 640, 480);
    drawSprite(mc, s.sprite_index, s.image_index, kx, ky, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
    if (many && !s.disableflicker) {
      let fy = r.time % 2;
      if (!s.firstrot) fy = 1 - fy;
      mc.globalCompositeOperation = 'destination-out';
      drawSprite(mc, 'spr_knight_line_grate', 0, 0, fy * 2, 2, 2);
      mc.globalCompositeOperation = 'source-over';
    }
    g.drawImage(s._mc, r.camera.x, r.camera.y);
  },
});

// ds_list_shuffle
function shuffle(r, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = r.rng.irandom(i);
    [a[i], a[j]] = [a[j], a[i]];
  }
}

// The next Knight of a Frenzy turn takes over from this one.
function handOver(r, s, ks, dx, dy, warp) {
  bulletInherit(s, ks);
  ks.creatorid = s.creatorid;
  ks.creator = s.creator;
  if (warp) warpOn(r, ks, 0, dx, dy);
  ks.turn_type = 'end';
  if (s.turn_segment === 0) {
    ks.turn_type = 'short mid';
    ks.turn_segment = 1;
    ks.next_up = s.next_next_up;
  }
  if (s.turn_segment === 1) {
    ks.turn_type = 'short end';
    ks.turn_segment = 2;
  }
  ks.anchor_x = s.anchor_x;
  ks.anchor_y = s.anchor_y;
  r.user(ks, 0);
  s.next_up = -999;
}

// The marks a slash leaves (obj_particle_generic): a blue cut and its black
// core at the centre, and splinters flying off past the box edges.
function slashMarks(r, sl) {
  const box = () => [getBox(r, 2), getBox(r, 0), getBox(r, 1), getBox(r, 3)];
  const markscalex = 5 + r.rng.random(3);
  const markscaley = 2 + r.rng.random(1);
  const shrink = (p, t) => {
    lerpvar(r, p, 'image_xscale', p.image_xscale, 0, t);
    lerpvar(r, p, 'image_yscale', p.image_yscale, 0, t);
    scriptDelayed(r, p, t, (o) => r.destroy(o));
  };
  let p = r.create(sl.x, sl.y, 'obj_particle_generic');
  p.depth += 100;
  p.sprite_index = 'spr_knight_slash_mark';
  p.image_blend = C.blue;
  p.image_angle = sl.image_angle;
  p.image_xscale = markscalex;
  p.image_yscale = markscaley;
  shrink(p, 4);
  p = r.create(sl.x, sl.y, 'obj_particle_generic');
  p.depth += 99;
  p.sprite_index = 'spr_knight_slash_mark';
  p.image_blend = C.black;
  p.image_angle = sl.image_angle;
  p.image_xscale = markscaley * 0.85;
  p.image_yscale = markscaley * 0.85;
  shrink(p, 4);
  for (const back of [0, 180]) {
    const n = 4 + r.rng.irandom(3);
    for (let k = 0; k < n; k++) {
      const faade = 12 + r.rng.irandom(8);
      const diist = -20 + r.rng.random(60);
      const q = r.create(sl.x, sl.y, 'obj_particle_generic');
      q.speed = 6 + r.rng.random(4);
      q.image_angle = sl.image_angle + back + r.rng.range(-10, 10);
      q.direction = q.image_angle;
      const [l, rt, t, b] = box();
      for (let i = 0; i < 50; i++) {
        q.x += lengthdirX(5, q.direction);
        q.y += lengthdirY(5, q.direction);
        if (q.x < l || q.x > rt || q.y < t || q.y > b) break;
      }
      q.x += lengthdirX(diist, q.direction);
      q.y += lengthdirY(diist, q.direction);
      q.depth += 101;
      q.sprite_index = 'spr_knight_slash_mark';
      q.image_blend = C.blue;
      q.image_xscale = 0.3;
      q.image_yscale = 0.15;
      shrink(q, faade);
    }
  }
}

// Side B: a star from the slash (kaizo_slashbullet_step trails it)
function starBurst(r, x, y, rot, spd) {
  const b = r.create(x, y, 'obj_regularbullet');
  b.flag = 'exp';
  b.target = 0;
  b.damage = 140;
  b.image_blend = swordColor(r.settings ? r.settings.swordtype : 0);
  b.sprite_index = 'spr_knight_starchild';
  b.direction = rot;
  b.image_angle = b.direction;
  b.image_xscale = 0;
  b.image_yscale = 0;
  b.speed = 0;
  b.active = 1;
  b.image_alpha = 1;
  lerpvar(r, b, 'image_xscale', 0, 0.9, 12);
  lerpvar(r, b, 'image_yscale', 0, 0.45, 12);
  lerpvar(r, b, 'speed', -1, spd, 12);
  lerpvar(r, b, 'image_alpha', 3.5, 0, 35);
  scriptDelayed(r, b, 25, (o) => { o.active = 0; });
  b.destroyonhit = 0;
  r.create(0, 0, 'obj_script_repeat', {
    target: b, max_time: 35, rate: 1,
    fn: (o) => {
      // scr_afterimagefast
      const a = afterimage(r, o);
      a.fadeSpeed = 0.08;
      a.direction = o.direction + r.rng.choose(-90, 90);
      a.speed = r.rng.range(-0.5, 0.5);
      a.fadeSpeed = 0.15;
    },
  });
}

// Multislash 3's finale: both Knights go to the box centre and slash in a
// fast spin.
function finale(r, s) {
  if (s.firstrot) {
    s.aim_direction = r.rng.irandom(359);
    s.random_offset = 0;
  } else {
    s.random_offset = 0;
    let firstaim = -4;
    r.with('obj_knight_rotating_slash', (o) => { if (o.firstrot) firstaim = Math.abs(mod(o.aim_direction, 360)); });
    if (firstaim !== -4) {
      if (!r.sideB) s.aim_direction = firstaim + r.rng.choose(-45, 45) + r.rng.range(-5, 5);
      else s.aim_direction = firstaim + 90;
    }
  }
  r.snd.play('snd_knight_puff');
  r.snd.play('snd_knight_teleport', 1, 0.5);
  s.rotation_base = 18;
  s.rotation_change = 0.5;
  s.line_width = 4;
  const sc = r.create(mean(getBox(r, 2), getBox(r, 0)), mean(getBox(r, 1), getBox(r, 3)), 'obj_afterimage_screen');
  sc.faderate = 0.05;
  sc.draw_end = true;
  s.slash_number = 1;
  s.slash_base = 24;
  s.cooldown_time = 2;
  s.slash_timer = 2;
  s.aim_type = approach(s.aim_type, 2, 1);
  s.do_final = false;
  s.aim_x = mean(getBox(r, 2), getBox(r, 0));
  s.aim_y = mean(getBox(r, 1), getBox(r, 3));
}

// --- obj_roaringknight_slash: one cut along a line ---------------------------------------
defineObject('obj_roaringknight_slash', {
  parent: 'obj_collidebullet',
  sprite: 'spr_rk_quickslash_marker',
  create(s, r) {
    bulletInit(s);
    s.active = true;
    s.element = 5;
    s.width = 24;
    s.grazepoints = 50;
    s.aoe = true;
    s.alarm[0] = 1;
    s.alarm[1] = 3;
    s.image_index = 2;
    s.image_speed = 0;
    s.image_yscale = 0.1;
    s.slashdir = r.rng.choose(-1, 1);
    s.destroyonhit = false;
  },
  alarm0() {},
  // after 3 frames it can't hit any more
  alarm1(s) { s.mask_index = 'spr_nomask'; },
  user5(s, r) {
    s.damage = 206;
    if (s.aoe === true) {
      s.damage = 75;
      s.target = 3;
    }
    if (s.active === 1 || s.active === true) {
      if (s.target !== 3) r.scrDamage(s);
      if (s.target === 3) r.scrDamageAll(s);
      if (s.destroyonhit === 1) r.destroy(s);
    }
  },
  endStep(s, r) {
    s.damage = 206;
    if (!r.kaizoflag || r.kaizoflag(1) !== 2) s.grazepoints = 50; // (not with Tension Mode TROUBLE)
    if (!gmTrue(s.alarm[0])) {
      s.width *= 0.66;
      s.image_alpha *= 0.66;
    }
    if (s.width < 12) s.active = false;
    if (s.width < 0.5) { r.destroy(s); return; }
    if (s.width > 4) {
      // the box shakes
      r.with('obj_growtangle', (gt) => {
        gt.x = gt.xstart + r.rng.choose(-2, -1, 0, 1, 2);
        gt.y = gt.ystart + r.rng.choose(-2, -1, 0, 1, 2);
      });
      heartClamp(r);
    }
  },
  draw(s, r, g) {
    const hx = lengthdirX(640, s.direction);
    const hy = lengthdirY(640, s.direction);
    const hxoff = lengthdirX(s.width, s.direction + 90);
    const hyoff = lengthdirY(s.width, s.direction + 90);
    g.save();
    g.globalAlpha = Math.min(1, s.image_alpha * 2);
    g.fillStyle = rgb(0, 0, 255);
    g.beginPath();
    if (gmTrue(s.slashdir)) {
      g.moveTo(s.x - hx * s.image_alpha, s.y - hy * s.image_alpha);
      g.lineTo(s.x + hx + hxoff, s.y + hy + hyoff);
      g.lineTo(s.x + hx - hxoff, s.y + hy - hyoff);
    } else {
      g.moveTo(s.x + hx * s.image_alpha, s.y + hy * s.image_alpha);
      g.lineTo(s.x - hx + hxoff, s.y - hy + hyoff);
      g.lineTo(s.x - hx - hxoff, s.y - hy - hyoff);
    }
    g.closePath();
    g.fill();
    g.restore();
  },
});

// --- obj_knight_circle: a blue ring flashing out from where the Knight aims ------------
defineObject('obj_knight_circle', {
  create(s) {
    s.circle_size = 0;
    s.r = 0;
    s.g = 0;
    s.b = 128;
    s.r_goal = 0;
    s.g_goal = 0;
    s.b_goal = 0;
    s.fade_time = 28;
    s.size_goal = 960;
    s.growth = 40;
    s.color_1 = '#000000';
    s.draw_in_box = true;
  },
  step(s, r) {
    if (!r.exists('obj_knight_roaring_fx')) s.image_alpha -= 0.1;
    if (s.image_alpha < 0) { r.destroy(s); return; }
    s.g = approach(s.g, s.g_goal, 255 / s.fade_time);
    s.r = approach(s.r, s.r_goal, 255 / s.fade_time);
    s.circle_size = approach(s.circle_size, s.size_goal, s.growth);
    // (b is never changed, so this never ends it)
    if (s.r === 0 && s.b === 0 && s.b === 0) r.destroy(s);
  },
  draw(s, r, g) {
    const col2 = rgb(s.r, s.g, s.b);
    const rad = Math.max(0.01, s.circle_size);
    const grad = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, rad);
    grad.addColorStop(0, s.color_1);
    grad.addColorStop(1, col2);
    g.save();
    if (s.draw_in_box) {
      const gt = r.find('obj_growtangle');
      if (!gt) { g.restore(); return; }
      g.beginPath();
      g.rect(getBox(r, 2), getBox(r, 1), 75 * gt.image_xscale, 75 * gt.image_yscale);
      g.clip();
    } else {
      g.globalAlpha = Math.max(0, Math.min(1, s.image_alpha));
    }
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = grad;
    g.beginPath();
    g.arc(s.x, s.y, rad, 0, Math.PI * 2);
    g.fill();
    g.restore();
  },
});

// --- obj_particle_generic --------------------------------------------------------------------
defineObject('obj_particle_generic', {
  sprite: 'spr_pixel_white',
  create(s) {
    s.fade_rate = 0;
    s.shrink_rate = 0;
    s.timer = -1;
    s.not_outbound = true;
  },
  alarm0(s, r) { r.destroy(s); },
  step(s, r) {
    s.image_alpha = approach(s.image_alpha, 0, s.fade_rate);
    s.image_xscale = approach(s.image_xscale, 0, s.shrink_rate);
    s.image_yscale = approach(s.image_yscale, 0, s.shrink_rate);
    if (s.image_xscale === 0 || s.image_yscale === 0) { r.destroy(s); return; }
    if (s.image_alpha === 0) { r.destroy(s); return; }
    s.timer--;
    if (s.timer === 0) r.destroy(s);
  },
  // Outside View 0
  endStep(s, r) {
    if (!s.not_outbound) return;
    const cx = r.camera.x;
    const cy = r.camera.y;
    if (s.x < cx || s.x > cx + 640 || s.y < cy || s.y > cy + 480) {
      // (GameMaker checks the sprite's bounding box against the view)
      const sw = Math.abs(s.sprite_width);
      const sh = Math.abs(s.sprite_height);
      if (s.x + sw < cx || s.x - sw > cx + 640 || s.y + sh < cy || s.y - sh > cy + 480) r.destroy(s);
    }
  },
});

// --- obj_afterimage_screen: a fading, growing copy of the whole screen ---------------------
defineObject('obj_afterimage_screen', {
  create(s, r) {
    s.xscale = 1;
    s.yscale = 1;
    s.alpha = 0.5;
    s.anchor_x = s.x - r.camera.x;
    s.anchor_y = s.y - r.camera.y;
    s.xrate = 0.01;
    s.yrate = 0.01;
    s.faderate = 0.00625;
    s.draw_end = false;
  },
  step(s, r) {
    s.xscale += s.xrate;
    s.yscale += s.yrate;
    s.alpha = approach(s.alpha, 0, s.faderate);
    if (s.alpha === 0) r.destroy(s);
  },
  draw(s, r, g) { if (!s.draw_end) screenCopy(s, r, g, false); },
  drawEnd(s, r, g) { if (s.draw_end) screenCopy(s, r, g, true); },
});
function screenCopy(s, r, g, withHeart) {
  const src = g.canvas;
  if (!s._c) {
    s._c = document.createElement('canvas');
    s._c.width = src.width;
    s._c.height = src.height;
  }
  const cg = s._c.getContext('2d');
  cg.clearRect(0, 0, s._c.width, s._c.height);
  cg.drawImage(src, 0, 0);
  g.save();
  g.imageSmoothingEnabled = false;
  g.globalAlpha = s.alpha;
  const dx = s.x - s.anchor_x * s.xscale;
  const dy = s.y - s.anchor_y * s.yscale;
  g.drawImage(s._c, dx, dy, 640 * s.xscale, 480 * s.yscale);
  g.restore();
  if (withHeart) r.with('obj_heart', (h) => r.drawSelf(h));
}
