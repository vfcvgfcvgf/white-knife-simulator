// Quickslash (attackChoice 105, "quickslash"; Side B 105.1, "quickslash
// true"): obj_dbulletcontroller type 1001 (Side B: 97.1) makes
// obj_roaringknight_quickslash_attack. The Knight jumps from side to side of
// the box, throwing ever faster slashes (obj_roaringknight_quickslash) at the
// SOUL; then a burst of thin slashes across the box, and one big slash
// (obj_roaringknight_quickslash_big) that cuts the box in two
// (obj_knight_split_growtangle; Side B: obj_knight_split_growtangle_vertical,
// which also brings obj_knight_lightorb, a ball of light that fires sunbolts).
// Being on the big slash when it lands takes half of every member's max HP.
// Ported from the Kaizo Roaring Knight v3.0 code.

import { defineObject, objectDefined, instancesCollide } from '../gml/runtime.js';
import { bulletInit, bulletInherit, afterimage, lerpvar, getBox } from '../gml/base.js';
import { registerControllerType } from '../gml/controller.js';
import { mergeColor, movetowards, easeOut, easeIn, remap, swordColor, C } from '../gml/helpers.js';
import { lengthdirX, lengthdirY, pointDirection, pointDistance, angleDifference, lerp, clamp, sign, approach, gmlRound } from '../core/gml.js';
import { drawSprite, drawSpritePart, getSprite, registerSprite } from '../core/assets.js';
import { partExtRot } from './splitter.js';
import { NEXT_KNIGHT } from './combo.js';

const OBJ_KNIGHT = 'obj_knight_enemy';
const C_DKGRAY = '#404040';
const STAR_BLUE = '#86a2ff';
const remapClamped = (a, b, c, d, v) => clamp(remap(a, b, c, d, v), Math.min(c, d), Math.max(c, d));
const swordcolor = (r) => swordColor(r.swordType || 0);
const gtMinx = (r) => { const gt = r.find('obj_growtangle'); return gt ? gt.x - gt.sprite_width / 2 : undefined; };
const gtMiny = (r) => { const gt = r.find('obj_growtangle'); return gt ? gt.y - gt.sprite_height / 2 : undefined; };
const gtMaxy = (r) => { const gt = r.find('obj_growtangle'); return gt ? gt.y + gt.sprite_height / 2 : undefined; };
// scr_bulletparent_count: only instances of obj_bulletparent itself.
const bulletparentCount = (r) => r.instances.filter((i) => !i.dead && i.object_index === 'obj_bulletparent').length;
// `knight = 344` is an object index: reading it reads the first instance.
const deref = (r, v) => (typeof v === 'string' ? r.find(v) : v);

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return c;
}

// scr_afterimagefast
function afterimageFast(r, s) {
  const a = afterimage(r, s);
  a.fadeSpeed = 0.08;
  return a;
}

// scr_orbitaroundpoint(x, y, angle): turns the instance around a point.
function orbitAroundPoint(s, px, py, ang) {
  let theta = pointDirection(px, py, s.x, s.y);
  const radius = pointDistance(px, py, s.x, s.y);
  theta += ang;
  s.x = px + lengthdirX(radius, theta);
  s.y = py + lengthdirY(radius, theta);
}

// with (instance_create_depth(x, y, depth, obj_knight_warp)) { master = inst; event_user(ev) }
function warpOn(r, inst, ev) {
  const w = r.createDepth(inst.x, inst.y, inst.depth, 'obj_knight_warp');
  w.master = inst;
  r.user(w, ev);
  return w;
}

// --- controller type 1001 (Side A) -----------------------------------------------
// (no event_user(0): the Knight keeps its own spot and 600 frames)
registerControllerType(1001, (s, r) => {
  if (s.made === false || s.made === 0) {
    r.g.turntimer = 999999;
    s.made = true;
    s.creatorid.image_alpha = 0;
    const q = r.create(s.creatorid.x, s.creatorid.y, 'obj_roaringknight_quickslash_attack');
    q.target = 3;
    bulletInherit(s, q);
  }
});

// --- controller type 97.1 (Side B) -------------------------------------------------
registerControllerType(97.1, (s, r) => {
  if (!s.made) {
    s.creatorid.image_alpha = 0;
    const q = r.create(s.creatorid.x, s.creatorid.y, 'obj_roaringknight_quickslash_attack');
    bulletInherit(s, q);
    q.difficulty = s.difficulty;
    if (r.sideB) q.endtype = 1;
    q.turn_type = 'full';
    r.user(q, 0);
    s.made = true;
  }
});

// --- obj_roaringknight_quickslash_attack ---------------------------------------------
defineObject('obj_roaringknight_quickslash_attack', {
  parent: 'obj_bulletparent',
  sprite: 'spr_roaringknight_attack_ol',
  create(s, r) {
    bulletInit(s);
    s.hell_surface = null;
    s.spawn_speed = 20;
    s.spawn_range = 4;
    s.min_angle = 145;
    s.max_angle = 215;
    s.timer = 99;
    s.slash_count = 0;
    s.image_alpha = 1;
    s.image_xscale = 2;
    s.image_yscale = 2;
    s.depth = r.find('obj_heart').depth + 1;
    s.image_speed = 0;
    s.image_index = 1;
    s.animtimer = 5;
    s.count = 3;
    s.aetimer = 0;
    s.recoil = 0;
    s.final_slash_anim = false;
    s.slash_anim_count = 0;
    s.flip = false;
    s.flipped = -1;
    s.forward = 0;
    s.auto = false;
    s.flip_mode = true;
    s.knight = null;
    s.turn_segment = -1;
    s.local_turntimer = 260;
    s.next_up = -1;
    s.next_next_up = -1;
    s.auto = true;
    s.knight = null;
    if (r.exists(OBJ_KNIGHT)) s.knight = OBJ_KNIGHT;
    s.anchor_x = s.x;
    s.anchor_y = s.y;
    s.done = false;
    s.omae_wa_con = 0;
    s.omae_wa_timer = 0;
    s.verticalcut = false;
    s.turn_type = 'full';
    s.slash_delay = 30;
    s.spawn_min = 5;
    s.spawn_yrange = -1;
    s.spawn_range = 32;
    s.spawn_phase = 1;
    s.spawn_speed = 10;
    s.spawn_rem = 0.25;
    s.spawn_delay = 15;
    s.timer = s.spawn_speed - 5;
    s.nodraw = false;
    s.local_turntimer = 600;
    if (r.sideB) {
      s.spawn_speed = 12.4;
      s.spawn_rem = 0.4;
      s.timer = s.spawn_speed - 3;
      s.spawn_min = 6;
      s.spawn_range = 14;
    }
    r.with(OBJ_KNIGHT, (k) => {
      if (k.phase === 3) {
        s.timer = 20;
        s.spawn_yrange = 0;
        s.spawn_range = 12;
        s.spawn_phase = 0;
        s.spawn_speed = 45;
        s.spawn_min = 4;
        s.spawn_rem = 1;
        s.spawn_delay = 5;
      }
    });
    s.endtype = 0;
  },
  // event_user(0): where the Knight goes and how long the attack lasts
  user0(s, r) {
    const cx = r.camera.x;
    const cy = r.camera.y;
    if (s.turn_type === 'full') {
      s.local_turntimer = 230;
      lerpvar(r, s, 'x', s.x, cx + 415, 20, 2, 'out');
      lerpvar(r, s, 'y', s.y, cy + 87, 20, 2, 'out');
    }
    if (s.turn_type === 'start') {
      s.local_turntimer = 172;
      s.spawn_speed = 16;
      lerpvar(r, s, 'x', s.x, cx + 415, 10, 2, 'out');
      lerpvar(r, s, 'y', s.y, cy + 87, 10, 2, 'out');
    }
    if (s.turn_type === 'end') {
      s.local_turntimer = 160;
      s.spawn_speed = 12;
      lerpvar(r, s, 'x', s.x, cx + 417, 20, 2, 'out');
      lerpvar(r, s, 'y', s.y, cy + 87, 20, 2, 'out');
    }
    if (s.turn_type === 'short start') {
      s.local_turntimer = 160;
      s.spawn_speed = 12;
      lerpvar(r, s, 'x', s.x, cx + 415, 10, 2, 'out');
      lerpvar(r, s, 'y', s.y, cy + 87, 10, 2, 'out');
    }
    if (s.turn_type === 'short mid') {
      s.local_turntimer = 160;
      s.spawn_speed = 12;
      lerpvar(r, s, 'x', s.x, cx + 415, 10, 2, 'out');
      lerpvar(r, s, 'y', s.y, cy + 87, 10, 2, 'out');
    }
    if (s.turn_type === 'short end') {
      s.local_turntimer = 160;
      s.spawn_speed = 10;
    }
  },
  // event_user(1): a slash lands; the Knight jumps to the other side
  user1(s, r) {
    const h = r.heart;
    const knight = deref(r, s.knight);
    if (s.flipped === -1) {
      s.image_xscale = -s.image_xscale;
      s.flipped = 1;
    }
    s.image_xscale = -s.image_xscale;
    if (s.image_xscale < 0) s.x = h.xstart + 10 + 340;
    else s.x = h.xstart + 10 - 300;
    if (s.image_alpha === 0) {
      if (knight) knight.image_alpha = 0;
      s.image_alpha = 1;
    }
    if (s.image_index >= 4) s.image_index = 1;
    else s.image_index = 4;
    s.animtimer = 0;
    if (s.slash_anim_count > 0) s.aetimer = -1;
    s.slash_anim_count++;
    if (s.final_slash_anim) s.recoil = 6;
    else s.x -= 2;
    if (s.final_slash_anim) {
      s.animtimer = 3;
      r.g.turntimer = 80;
      if (s.endtype === 1) r.g.turntimer = 240;
      s.image_index = 3;
      s.x = h.xstart + 10 + 280;
      s.image_xscale = -Math.abs(s.image_xscale);
    }
    const a = afterimageFast(r, s);
    a.hspeed = -3 * s.image_xscale;
  },
  // event_user(2): (the rest of it is after an `exit`)
  user2(s, r) {
    r.user(s, 1);
  },
  // event_user(3): throw a slash
  user3(s, r) {
    const gt = r.find('obj_growtangle');
    const h = r.heart;
    const knight = deref(r, s.knight);
    let slash = r.create(gt.x + (s.flip ? 20 : -20), gt.y, 'obj_roaringknight_quickslash');
    let xx = knight.x + 100;
    let minAngle = s.min_angle;
    let maxAngle = s.max_angle;
    if (s.flip) {
      minAngle -= 180;
      maxAngle -= 180;
      xx = gt.x - Math.abs(xx - gt.x);
    }
    {
      const o = slash;
      o.y = h.y + 10 + r.rng.range(-s.spawn_range, s.spawn_range);
      let targetdir = pointDirection(xx, o.y, h.x + 10, h.y + 10);
      s.count++;
      o.flip = s.flip;
      if (o.flip) targetdir = angleDifference(targetdir, 0);
      if (o.flip) {
        o.image_xscale *= -1;
        orbitAroundPoint(o, xx, gt.y, targetdir);
      } else {
        targetdir -= 180;
        orbitAroundPoint(o, xx, gt.y, targetdir);
      }
      o.y += r.rng.range(-s.spawn_yrange, s.spawn_yrange);
      o.y = Math.min(o.y, gtMaxy(r) - 2);
      o.y = Math.max(o.y, gtMiny(r) + 2);
      o.image_angle = targetdir;
      o.direction = targetdir;
      if (Math.floor(s.spawn_phase) === 2) {
        o.x = gt.x;
        r.snd.play('snd_noise', 0.75, 0.4 + r.rng.range(-0.05, 0.05));
        o.y = r.rng.range(gtMiny(r) + 5, gtMaxy(r) - 5);
        targetdir = 180 - r.rng.range(-36, 36);
        o.image_angle = targetdir;
        o.direction = targetdir;
      }
    }
    // Side B: a second, vertical slash at the SOUL
    if (r.sideB && Math.floor(s.spawn_phase) !== 2) {
      slash = r.create(gt.x, gt.y, 'obj_roaringknight_quickslash');
      slash.extra = 1;
      xx = knight.x + 100;
      minAngle = s.min_angle;
      maxAngle = s.max_angle;
      if (s.flip) {
        minAngle -= 180;
        maxAngle -= 180;
        xx = gt.x - Math.abs(xx - gt.x);
      }
      const o = slash;
      o.x = h.x + 10 + r.rng.range(-s.spawn_range, s.spawn_range);
      let targetdir = pointDirection(xx, o.y, h.x + 10, h.y + 10);
      o.x += r.rng.range(-s.spawn_yrange, s.spawn_yrange);
      r.snd.play('snd_noise', 0.75, 0.4 + r.rng.range(-0.05, 0.05));
      o.y = gt.y;
      targetdir = 90 + r.rng.range(-s.spawn_range, s.spawn_range);
      o.image_angle = targetdir;
      o.direction = targetdir;
    }
    void minAngle;
    void maxAngle;
    if (s.flip_mode) s.flip = !s.flip;
    s.min_angle = approach(s.min_angle, 172, 2);
    s.max_angle = approach(s.max_angle, 188, 2);
    if (s.spawn_range > 8) s.spawn_range = approach(s.spawn_range, 8, 1);
    if (s.spawn_yrange === -1) {
      s.spawn_yrange = 44;
      if (r.sideB) s.spawn_yrange = 24;
    }
    s.spawn_yrange = approach(s.spawn_yrange, 0, 4);
  },
  step(s, r) {
    s.local_turntimer--;
    if (!s.auto) return;
    if (s.knight === null) s.knight = OBJ_KNIGHT;
    const knight = deref(r, s.knight);
    if (s.local_turntimer <= 50) {
      if (s.local_turntimer <= 10 && s.sprite_index !== 'spr_roaringknight_idle') {
        if (s.image_xscale < 0) s.x -= 220;
        s.image_xscale = Math.abs(s.image_xscale);
        s.sprite_index = 'spr_roaringknight_idle';
        s.image_index = 0;
      } else if (s.local_turntimer < 42 && s.image_xscale < 0) {
        s.image_index = 4;
      }
      const ke = r.find(OBJ_KNIGHT);
      if (ke && s.x < ke.x) s.x++;
      let lt = s.local_turntimer;
      if (lt < 0) lt = 0;
      if (knight) s.y = lerp(s.y, knight.y, (50 - lt) / 50);
      if (s.endtype === 0) {
        if ((s.local_turntimer < -60 && s.turn_type !== 'short end') || (s.local_turntimer < -110 && s.turn_type === 'short end')) {
          r.g.turntimer = 0;
          r.destroy(s);
          return;
        }
      } else if (s.local_turntimer < -160) {
        r.g.turntimer = 0;
        r.destroy(s);
        return;
      }
    } else if (s.recoil !== 0) {
      s.x += s.recoil;
      s.recoil = movetowards(s.recoil, 0.25 * sign(s.recoil), 0.5);
    }
    if ((s.local_turntimer < 120 || (s.local_turntimer < 150 && s.next_up === 4)) && s.slash_count < 999 && s.slash_count % 2 === 0 && !s.done) {
      s.slash_count = 999;
      if (s.turn_type === 'start' || s.turn_type === 'short start' || s.turn_type === 'short mid') {
        handOver(r, s);
        return;
      }
      s.slash_anim_count = 999;
      s.timer = -2;
    }
    if (s.slash_count > 999) return;
    if (s.slash_count === 999 && s.done) return;
    s.timer++;
    if (s.timer >= s.spawn_speed) {
      if (s.spawn_speed <= s.spawn_min) {
        if (s.spawn_phase === 1) {
          s.slash_count = 980;
          s.spawn_phase = 2;
          s.spawn_speed = 2;
          s.spawn_min = 2;
          s.timer = -7;
          return;
        }
        if (Math.floor(s.spawn_phase) === 2) {
          s.slash_count = 980;
          s.spawn_phase += 0.03;
          s.spawn_speed = 2;
          s.slash_delay = 40;
          if (s.spawn_phase >= 2.27) {
            s.nodraw = true;
            s.timer = 0;
            s.spawn_phase = 0;
            s.spawn_speed = 15;
            s.slash_count = 999;
            return;
          }
        }
      } else {
        let itstime = 0;
        if (r.sideB) {
          itstime += 1;
          const ke = r.find(OBJ_KNIGHT);
          if (ke && ke.phase !== 3) itstime += 1;
        }
        // "all of your v2.3.3 nohits are invalid goodbye"
        if (itstime >= 2) s.local_turntimer = 210;
        s.spawn_speed = approach(s.spawn_speed, s.spawn_min, s.spawn_rem);
        s.slash_delay = s.spawn_speed + s.spawn_delay;
      }
      s.slash_count++;
      if (s.timer >= 0) s.timer = 0;
      if (s.slash_count === 1000) {
        const gt = r.find('obj_growtangle');
        r.create(gt.x + 33, gt.y, 'obj_roaringknight_quickslash_big');
        if (s.local_turntimer > 135) s.local_turntimer = 135;
      } else {
        r.user(s, 3);
        if (s.slash_count === 999) s.spawn_speed = 10;
      }
    }
  },
  // Alarm 2: hand over to the Tunnel slasher (Frenzy)
  alarm2(s, r) {
    if (s.next_up !== -999) {
      let obj = null;
      switch (s.next_up) {
        case 3: obj = 'obj_knight_tunnel_slasher_2_revised'; break;
        default: break;
      }
      if (obj && objectDefined(obj)) {
        const nk = r.create(s.x, s.y, obj);
        bulletInherit(s, nk);
        nk.creatorid = s.creatorid;
        nk.creator = s.creator;
        nk.turn_type = 'end';
        if (s.turn_segment === 0) {
          nk.turn_type = 'short mid';
          nk.turn_segment = 1;
          nk.next_up = s.next_next_up;
        }
        if (s.turn_segment === 1) {
          nk.turn_type = 'short end';
          nk.turn_segment = 2;
        }
        nk.anchor_x = s.anchor_x;
        nk.anchor_y = s.anchor_y;
        r.user(nk, 0);
      }
    }
    warpOn(r, s, 1);
    r.destroy(s);
  },
  draw(s, r, g) {
    if (s.image_alpha === 1 && !s.nodraw) {
      if (s.animtimer < 4) s.animtimer++;
      else if (s.image_index === 1 || s.image_index === 4 || s.image_index === 3) s.image_index++;
      r.drawSelf(s);
      s.aetimer++;
      if (s.aetimer % 4 === 0 && s.image_alpha !== 0) {
        const gt = r.find('obj_growtangle');
        const fade = afterimage(r, s);
        s.fade = fade;
        fade.sprite_index = s.sprite_index;
        fade.image_alpha = 0.6;
        fade.fadeSpeed = 0.02;
        fade.hspeed = 2 * sign(s.x - gt.x);
        if (s.x < gt.x) fade.depth = s.depth + 50;
        else fade.depth = s.depth + 100;
      }
    }
    // hell_surface: the charging slashes' gradients (added), only inside
    // the box.
    if (!s.hell_surface) s.hell_surface = canvas(142, 142);
    const hs = s.hell_surface;
    const hg = hs.getContext('2d');
    hg.globalCompositeOperation = 'source-over';
    hg.clearRect(0, 0, 142, 142);
    hg.globalCompositeOperation = 'lighter';
    const gtx = gtMinx(r) + 5;
    const gty = gtMiny(r) + 5;
    r.with('obj_roaringknight_quickslash', (q) => {
      if (!q.slash) {
        drawSprite(hg, 'spr_rk_quickslash_marker_gradient', q.image_index, q.x - gtx + q.xdraw, q.y - gty + q.ydraw, q.image_xscale, q.thickness, q.image_angle, q.image_alpha, q.image_blend);
      }
    });
    hg.globalCompositeOperation = 'source-over';
    g.drawImage(hs, gtx, gty);
  },
  cleanup(s, r) {
    s.hell_surface = null;
    if (s.turn_type !== 'start' && s.turn_type !== 'short start' && s.turn_type !== 'short mid' && bulletparentCount(r) < 2) {
      const knight = deref(r, s.knight);
      if (knight) knight.image_alpha = 1;
      r.g.turntimer = -1;
    }
  },
});

// Quickslash as the first or second part of a Frenzy: start the next Knight.
function handOver(r, s) {
  s.done = true;
  s.local_turntimer = 99999;
  s.slash_count = 1000;
  let obj = null;
  switch (s.next_up) {
    case 5: obj = 'obj_knight_weird_bottom_manager'; s.slash_count = 993; break;
    case 4: obj = 'obj_knight_swordfall'; s.slash_count = 993; break;
    case 3: obj = 'obj_knight_tunnel_slasher_2_revised'; s.slash_count = 999; break;
    case 2: obj = 'obj_knight_rotating_slash'; s.slash_count = 999; break;
    default: break;
  }
  if (s.next_up > 0) {
    s.nodraw = true;
    s.auto = false;
  }
  s.next_up = -999;
  if (!obj || !objectDefined(obj)) return; // (attacks not ported yet)
  const ke = r.find(OBJ_KNIGHT);
  const ks = r.create(ke.x - 100, ke.y, obj);
  bulletInherit(s, ks);
  ks.creatorid = s.creatorid;
  ks.creator = s.creator;
  if (obj === NEXT_KNIGHT[4]) ks.x -= 50;
  else if (obj === NEXT_KNIGHT[3]) ks.x += 25;
  else ks.x += 50;
  ks.turn_type = 'end';
  if (obj !== NEXT_KNIGHT[5]) warpOn(r, ks, 0);
  if (s.turn_segment === 0) {
    ks.turn_type = 'short mid';
    ks.turn_segment = 1;
    ks.next_up = s.next_next_up;
  }
  if (s.turn_segment === 1) {
    ks.turn_type = 'short end';
    ks.turn_segment = 2;
    if (ks.next_up === 4) ks.slash_count -= 4;
  }
  ks.anchor_x = s.anchor_x;
  ks.anchor_y = s.anchor_y;
  r.user(ks, 0);
  if (obj === NEXT_KNIGHT[2]) ks.timer = 4;
  if (obj === NEXT_KNIGHT[5]) {
    // `new_knight.alarm[0] = 1` etc. (an object index: every instance)
    r.with(obj, (o) => {
      o.alarm[0] = 1;
      o.init_start = 3;
      o.init = 4;
    });
  }
}

// --- obj_roaringknight_quickslash ------------------------------------------------------
defineObject('obj_roaringknight_quickslash', {
  parent: 'obj_collidebullet',
  sprite: 'spr_rk_quickslash',
  create(s) {
    bulletInit(s);
    s.active = 0;
    s.timer = 0;
    s.image_alpha = 0.1;
    s.image_speed = 0;
    s.slash = false;
    s.destroyonhit = 0;
    s.thickness = 10;
    s.image_blend = C.gray;
    s.trailthickness = 10;
    s.xdir = 0;
    s.ydir = 0;
    s.xdraw = 250;
    s.ydraw = 250;
    s.init = false;
    s.flip = false;
    s.timer = 0;
    s.damage = 84;
    s.element = 5;
    s.target = 3;
    s.grazepoints = 5;
    s.chaosangleset = false;
    s.extra = 0;
    s.mask_index = 'spr_rk_quickslash_marker_gradient';
  },
  step(s, r) {
    s.timer++;
    if (!s.init) {
      s.image_alpha = 1;
      s.xdir = lengthdirX(250, s.image_angle);
      s.ydir = lengthdirY(250, s.image_angle);
      s.init = true;
      r.with('obj_roaringknight_quickslash_attack', (a) => { s.max_timer = gmlRound(a.slash_delay); });
      s.timerA = 0.2 * s.max_timer;
      s.timerB = (1 / 3) * s.max_timer;
      s.timerC = s.max_timer - s.timerB;
      s.thickness = 0;
    }
    if (!s.slash) {
      if (s.timer <= s.timerA) {
        s.xdraw = s.xdir * (1 - s.timer / s.timerA);
        s.ydraw = s.ydir * (1 - s.timer / s.timerA);
        if (s.flip) {
          s.xdraw *= -1;
          s.ydraw *= -1;
        }
      } else {
        s.xdraw = 1 * -(s.flip ? 1 : 0);
        s.ydraw = 1 * -(s.flip ? 1 : 0);
      }
      s.thickness = approach(s.thickness, 1.5, 0.5);
      s.trailthickness = s.thickness + 2;
      if (s.timer > s.timerB) {
        s.image_yscale = 0.4;
        s.image_blend = mergeColor(C.gray, swordcolor(r), (s.timer - s.timerB) / s.timerC);
      }
    }
    if (s.timer === s.max_timer) {
      s.image_blend = C.white;
      s.active = 1;
      s.slash = true;
      s.sprite_index = 'spr_rk_quickslash';
      s.image_speed = 1;
      s.image_index = 0;
      r.snd.stop('snd_wideslash_low');
      r.snd.stop('snd_knight_hurtb');
      r.snd.play('snd_wideslash_low', 0.8, 0.9 + r.rng.random(4) / 10);
      r.snd.play('snd_knight_hurtb', 0.7, 0.9 + r.rng.random(4) / 10);
      if (!s.extra) {
        r.with('obj_roaringknight_quickslash_attack', (a) => {
          if (a.omae_wa_timer < 10) r.user(a, 1);
        });
      }
    }
    if (s.timer >= s.max_timer + 2) s.active = 0;
  },
  animationEnd(s, r) {
    if (s.slash) r.destroy(s);
  },
  draw(s, r) {
    if (s.slash) {
      drawSprite(r.g2d, s.sprite_index, s.image_index, s.x, s.y, s.image_xscale, 1, s.image_angle, s.image_alpha, s.image_blend);
    }
  },
});

// --- obj_roaringknight_quickslash_big ---------------------------------------------------
// The last slash: it cuts the box in two. Touching it freezes the SOUL,
// then every member loses half their max HP (scr_damage_all_maxhp).
defineObject('obj_roaringknight_quickslash_big', {
  parent: 'obj_roaringknight_quickslash',
  sprite: 'spr_rk_quickslash_marker',
  create(s, r) {
    r.inherited(s, 'create');
    s.element = 5;
    s.image_index = 1;
    s.thickness = 1;
    s.trailthickness = 1;
    s.destroyonhit = 0;
    s.playerstrike = 0;
    s.memheartx = 0;
    s.memhearty = 0;
    s.xdraw = 0;
    s.ydraw = 0;
    s.cuty = 8;
    s.grazepoints = 22;
    s.endtype = 0;
    r.with('obj_roaringknight_quickslash_attack', (a) => { s.endtype = a.endtype; });
    s.mask_index = 'spr_rk_quickslash_marker_gradient';
    const a = r.find('obj_roaringknight_quickslash_attack');
    if (a && a.verticalcut === true) s.x = r.find('obj_growtangle').xstart;
  },
  step(s, r) {
    s.timer++;
    if (s.image_alpha < 1 && !s.slash) s.image_alpha += 0.05;
    if (!s.slash && s.timer > 20) s.image_blend = mergeColor(C.white, swordcolor(r), (s.timer - 20) / 19);
    if (!s.slash) {
      if (s.image_angle === 90) {
        s.y -= 20;
        if (s.y < s.ystart - 66) s.y += 66;
        s.x = s.xstart;
      } else {
        s.x -= 20;
        if (s.x < s.xstart - 66) s.x += 66;
      }
    }
    if (s.timer === 38) {
      r.with('obj_roaringknight_quickslash_attack', (a) => { a.final_slash_anim = true; });
    }
    if (s.timer === 40) {
      s.x = s.xstart;
      s.image_blend = C.white;
      s.active = 1;
      s.slash = true;
      const gt = r.find('obj_growtangle');
      const sp = r.create(gt.x, gt.y, s.endtype === 0 ? 'obj_knight_split_growtangle' : 'obj_knight_split_growtangle_vertical');
      bulletInherit(s, sp);
      sp.target = 0;
      s.sprite_index = 'spr_rk_quickslash';
      s.image_speed = 1;
      s.image_index = 0;
      s.image_yscale *= 2;
      r.snd.stop('snd_wideslash_low');
      r.snd.stop('snd_knight_hurtb');
      r.snd.play('snd_wideslash_low', 0.8, 0.9 + r.rng.random(4) / 10);
      r.with('obj_roaringknight_quickslash_attack', (a) => {
        a.nodraw = false;
        r.user(a, 1);
      });
    }
    let delay = 0;
    if (s.endtype === 1) delay = 20;
    if (s.timer === 42) s.active = 0;
    if (s.timer === 42 + delay && s.playerstrike === 1) {
      s.playerstrike = 0;
      const h = r.heart;
      h.image_alpha = 1;
      let ty = s.y;
      if (h.y > s.y) ty += 75;
      else ty -= 75;
      lerpvar(r, h, 'y', h.y, ty, 6);
      r.scrDamageAllMaxhp(s, 0.5, true, false);
      r.destroy(s);
      return;
    }
    if (s.image_angle === 90) s.x = r.find('obj_growtangle').xstart;
  },
  // User event 5 (the SOUL touching it): hold the SOUL still; the hit
  // lands after the cut.
  user5(s, r) {
    if (s.active === 1) {
      const h = r.heart;
      s.playerstrike = 1;
      s.active = 0;
      s.memheartx = h.x;
      s.memhearty = h.y;
      h.image_alpha = 0;
      r.g.inv = -1;
      s.cuty = gmlRound(remapClamped(-16, 16, 1, 14, h.y - (s.y - 8)));
    }
  },
  animationEnd(s, r) {
    if (s.slash && s.visible) {
      if (!s.playerstrike) r.destroy(s);
      else s.image_alpha = 0;
    }
  },
  endStep(s, r) {
    if (s.playerstrike === 1) {
      const h = r.heart;
      if (h.x !== s.memheartx) h.x = s.memheartx + sign(h.x - s.memheartx);
      if (h.y !== s.memhearty) h.y = s.memhearty + sign(h.y - s.memhearty);
      s.memheartx = h.x;
      s.memhearty = h.y;
    }
  },
  draw(s, r, g) {
    if (s.slash) r.drawSelf(s);
    if (s.playerstrike === 1) {
      r.with('obj_heart', (h) => {
        const xx = r.rng.irandom(2) - 1;
        const yy = r.rng.irandom(2) - 1;
        const fade = remapClamped(45, 55, 1, 0, s.timer);
        drawSprite(g, h.sprite_index, h.image_index, h.x + xx, h.y + yy);
        drawSprite(g, 'spr_rk_slash_heartslice', s.cuty, h.x + xx, h.y + yy, 1, 1, 0, fade);
      });
    }
  },
  cleanup(s, r) {
    if (r.heart) r.heart.image_alpha = 1;
  },
});

// --- obj_knight_split_growtangle_vertical (Side B) --------------------------------------
// The box splits into a top and a bottom half that drift apart; the SOUL
// is kept in its half.
defineObject('obj_knight_split_growtangle_vertical', {
  parent: 'obj_bulletparent',
  sprite: 'spr_battlebg_0',
  create(s, r) {
    const gt = r.find('obj_growtangle');
    s.image_blend = gt.image_blend;
    s.image_xscale = gt.image_xscale;
    s.image_yscale = gt.image_yscale;
    s.depth = gt.depth + 100;
    s.con = 0;
    s.timer = 0;
    s.distance = 0;
    gt.visible = false;
    s.heart_y = 0;
    s.sprite_index = gt.sprite_index;
    s.split_dist = 50;
    s.slow = 4;
    s.fast = 8;
    s.child_bullet = [null];
    s.count = 0;
    s.flame_index = 0;
    s._splitcolor = mergeColor(C.gray, STAR_BLUE, 0.55);
    s.marker = [];
    for (const [i, mx, my, ang] of [[0, s.x + 2, s.y - 1, 180], [1, s.x, s.y + 2, 0]]) {
      const m = r.create(mx, my, 'obj_marker');
      m.sprite_index = 'spr_rk_split_flame_big';
      m.image_speed = 0.5;
      m.image_xscale = 2;
      m.image_yscale = 2;
      m.image_angle = ang;
      m.image_blend = s._splitcolor;
      m.depth = s.depth + 10;
      s.marker[i] = m;
    }
  },
  step(s, r) {
    const h = r.heart;
    const gt = r.find('obj_growtangle');
    s.timer++;
    if (s.con === 0) {
      if (s.timer === 20) {
        r.with('obj_heart', (o) => { o.mask_index = 'spr_dodgeheart_smaller_2px_mask'; });
        s.timer = 0;
        s.con = 1;
        r.user(s, 1);
        r.snd.play('snd_knight_boxbreak', 1, 1.1);
        r.snd.play('snd_chargeshot_fire');
        r.create(s.x, s.y, 'obj_knight_lightorb');
        if (h.y + 10 < gt.y) s.heart_y = -1;
        else s.heart_y = 1;
      }
      // (a second `timer == 20 && false` block of fountain bullets never runs)
    }
    if (s.con === 1) {
      if (s.timer === 7) {
        for (let i = 0; i < s.count; i++) {
          const b = s.child_bullet[i];
          if (b && !b.dead) b.depth = gt.depth - 10;
        }
      }
      if (s.timer <= 30) {
        const old = s.distance;
        s.distance = easeOut(s.timer / 30, 6) * 50;
        h.y += (s.distance - old) * s.heart_y * 1.25;
      } else {
        r.user(s, 0);
      }
    }
    const dist = gmlRound(s.distance);
    s.marker[0].y = s.y - dist - 1;
    s.marker[1].y = s.y + dist + 3;
    if (s.distance > 0) gt.x = -9999;
    else gt.x = gt.xstart;
  },
  endStep(s, r) {
    if (s.con > 0) {
      const h = r.heart;
      const gt = r.find('obj_growtangle');
      if (h.x < gt.xstart - 70) h.x = gt.xstart - 70;
      if (h.x > gt.xstart + 52) h.x = gt.xstart + 52;
      if (s.heart_y === -1) {
        if (h.y < gt.y - 122) h.y = gt.y - 122;
        if (h.y > gt.y - 60) h.y = gt.y - 60;
      } else {
        if (h.y > gt.y + 100) h.y = gt.y + 100;
        if (h.y < gt.y + 40) h.y = gt.y + 40;
      }
    }
  },
  user0(s) {
    s.timer = 0;
    s.con++;
  },
  // event_user(1): the box becomes a tall custom box (two halves 50 px
  // apart), for when it comes back.
  user1(s, r) {
    const gt = r.find('obj_growtangle');
    if (gt.customBox) return;
    const newyscale = 3.3333333333333335;
    gt.customBox = true;
    gt.image_yscale = newyscale;
    const boxhalf = 37;
    gt.maxyscale = newyscale;
    const tempxscale = gt.maxxscale / 2;
    const tempyscale = gt.maxyscale / 2;
    const halfsplit = 50;
    const halfwidth = 75 * tempxscale;
    const halfheight = 75 * tempyscale;
    const surf = canvas(halfwidth, halfheight);
    const sg = surf.getContext('2d');
    partExtRotFull(sg, 'spr_battlebg_0', 0, 0, 0, halfwidth, boxhalf, Math.floor(halfwidth / 2), Math.floor(halfheight / 2) - halfsplit / 2, 1, 1, 0, C.white, 1);
    partExtRotFull(sg, 'spr_battlebg_0', 0, 0, 0, halfwidth, boxhalf, Math.floor(halfwidth / 2), Math.floor(halfheight / 2) + halfsplit / 2, 1, 1, 180, C.white, 1);
    sg.fillStyle = C.white;
    // ossafe_fill_rectangle (inclusive)
    const y1 = Math.floor(halfheight / 2) - halfsplit / 2;
    const y2 = Math.floor(halfheight / 2) + halfsplit / 2;
    sg.fillRect(0, y1, halfwidth + 1, 1);
    sg.fillRect(0, y2, halfwidth + 1, 1);
    gt.spr_custom_box = registerVerticalBox(surf, gmlRound(halfwidth / 2), gmlRound(halfheight / 2));
  },
  draw(s, r, g) {
    const splid = 0;
    const dist = gmlRound(s.distance);
    const sw = s.sprite_width;
    const sh = s.sprite_height;
    const part = (sub, top, x, y) => partExtRot(g, s.sprite_index, sub, 0, top, sw, sh / 2, x, y, s.image_xscale, s.image_yscale, 0, s.image_blend, 1);
    part(1, 0, s.x - splid, s.y - dist);
    part(1, sh / 2, s.x + splid, s.y + dist);
    part(0, 0, s.x - splid, s.y - dist);
    part(0, sh / 2, s.x + splid, s.y + dist);
    g.fillStyle = C.white;
    if (dist === 0) {
      g.fillRect(s.x - 74 - splid, s.y - dist, 150, 1);
      g.fillRect(s.x - 74 + splid, s.y + dist, 150, 1);
    } else {
      drawSprite(g, 'spr_rk_split_flame_edge', s.flame_index, s.x + 2, s.y - dist - 1, 2, 2, 180, 1, s._splitcolor);
      drawSprite(g, 'spr_rk_split_flame_edge', s.flame_index, s.x, s.y + dist + 2, 2, 2, 0, 1, s._splitcolor);
    }
    s.flame_index += 0.5;
  },
  cleanup(s, r) {
    const gt = r.find('obj_growtangle');
    if (gt) gt.visible = true;
    r.destroy(s.marker[0]);
    r.destroy(s.marker[1]);
  },
});

// draw_sprite_part_ext_rot with a rotation (draw_sprite_general turns the
// part around its own top-left corner).
function partExtRotFull(g, spr, sub, left, top, w, h, x, y, xs, ys, rot, col, alpha) {
  const sp = getSprite(spr);
  if (!sp) return;
  if (left < 0) left = 0;
  if (top < 0) top = 0;
  const xoff = sp.ox * xs;
  const yoff = sp.oy * ys;
  const newx = left * xs;
  const newy = top * ys;
  const theta = pointDirection(xoff, yoff, newx, newy) + rot;
  const radius = Math.hypot(newx - xoff, newy - yoff);
  const px = x + lengthdirX(radius, theta);
  const py = y + lengthdirY(radius, theta);
  g.save();
  g.translate(px, py);
  g.rotate(-rot * Math.PI / 180);
  drawSpritePart(g, spr, sub, left, top, w / xs - left, h / ys - top, 0, 0, xs, ys, col, alpha);
  g.restore();
}

let vboxId = 0;
function registerVerticalBox(c, ox, oy) {
  const name = `__vsplit_box${vboxId++}`;
  registerSprite(name, { img: c, w: c.width, h: c.height, ox, oy });
  return name;
}

// --- obj_knight_lightorb (Side B) ---------------------------------------------------------
// A ball of light in the middle of the split box: it charges for 40 frames
// (the screen darkens), then splits in two and fires rings of sunbolts.
defineObject('obj_knight_lightorb', {
  sprite: 'spr_sneo_bigcircle',
  create(s, r) {
    s.timer = 8;
    s.con = 0;
    s.siner = 0;
    s.ringcon = 0;
    s.count = 0;
    s.darken_alpha = 0;
    s.radius = 120;
    s.circle_alpha = 0;
    s.col = mergeColor(C.white, swordcolor(r), 0.2);
    s.type = 0;
    if (r.sideB) s.type = 1;
    s.splitx = 0;
  },
  draw(s, r, g) {
    if (r.g.turntimer < 1) {
      r.destroy(s);
      r.destroyAll('obj_knight_bullethell2');
      return;
    }
    if (!r.exists('obj_heart')) return;
    const h = r.heart;
    let scale = 0.8 + Math.sin(s.siner / 4) * 0.2;
    if (s.con === 0) {
      s.timer++;
      if (s.timer < 15 && s.darken_alpha < 0.35) s.darken_alpha += 0.05;
      if (s.timer > 15) s.darken_alpha -= 0.1;
      if (s.timer === 9) r.snd.play('snd_knight_stretch', 0.6, 1.5);
      if (s.timer % 3 === 0) r.create(s.x, s.y, 'obj_shake'); // scr_shakescreen
      r.create(s.x - 30 + r.rng.random(60), s.y - 30 + r.rng.random(60), 'obj_knight_spark');
      if (s.timer < 40) {
        let aa = 0.25 - s.timer / 100;
        if (aa < 0) aa = 0;
        drawSprite(g, 'spr_zapper_tvturnoff1', 0, s.x, s.y, 40, aa, 0, 1, C.white);
      }
      if (s.timer < 18) {
        const d = r.create(s.x, s.y, 'obj_rouxls_power_up_orb');
        d.direction = r.rng.irandom(360);
        d.lifetime = 12;
        d.depth = s.depth + 1;
        d.image_blend = s.image_blend;
      }
      scale = lerp(scale * 0.001, scale, s.timer / 40);
      if (s.timer === 40) {
        s.con = 1;
        s.timer = 0;
        r.snd.stop('snd_knight_stretch');
        if (s.type === 1) {
          r.create(s.x - s.splitx, s.y, 'obj_knight_bullethell2');
          r.create(s.x + s.splitx, s.y, 'obj_knight_bullethell2');
        }
      }
      if (s.type === 1 && s.splitx < 60 && s.timer >= 30) s.splitx += 6;
    }
    if (s.con === 1) {
      s.timer++;
      let x = 0;
      if (s.type === 1) x = s.splitx;
      let rep = 1;
      if (s.type === 1) rep = 2;
      for (let n0 = 0; n0 < rep; n0++) {
        const tri = r.create(s.x + x, s.y, 'obj_knight_triangle');
        tri.image_yscale = 1 + r.rng.random(0.5);
        tri.image_xscale = 1 + r.rng.random(0.7);
        if (s.timer % 30 === 0 || s.timer === 1) r.create(s.x + x, s.y, 'obj_knight_ring');
        r.create(s.x - 30 + r.rng.random(60) + x, s.y - 30 + r.rng.random(60), 'obj_knight_spark');
        if (s.timer % 10 === 0) {
          let basedir = 0;
          if (r.exists('obj_heart')) basedir = pointDirection(s.x + x, s.y, h.x + 10, h.y + 10) + 36 - 2 + r.rng.irandom(4);
          s.count++;
          let n = 0;
          const qa = r.find('obj_roaringknight_quickslash_attack');
          const ke = r.find(OBJ_KNIGHT);
          if ((qa && qa.local_turntimer < -60) || (ke && ke.difficulty === 0)) {
            basedir = pointDirection(s.x + x, s.y, h.x + 10, h.y + 10) + 36 - 30 + r.rng.irandom(60);
            if (s.count % 2 === 0) basedir = pointDirection(s.x + x, s.y, h.x + 10, h.y + 10);
            for (let k = 0; k < 5; k++) {
              sunbolt(r, s.x + x, s.y, basedir + 72 * n, 5 + r.rng.random(2));
              n++;
            }
          } else {
            if (s.count % 3 === 0 && x > 0) basedir = pointDirection(s.x + x, s.y, h.x + 10, h.y + 10);
            if (s.count % 5 === 0 && x < 0) basedir = pointDirection(s.x + x, s.y, h.x + 10, h.y + 10);
            for (let k = 0; k < 3; k++) {
              sunbolt(r, s.x + x, s.y, basedir + 120 * n, 4.5);
              n++;
            }
          }
          r.snd.play('snd_stardrop', 0.6 / rep, 1);
        }
        x = s.splitx * -1;
      }
    }
    s.siner++;
    if (s.siner % 2 === 0 && !(r.settings && r.settings.lowflash)) s.image_blend = s.col;
    else s.image_blend = C.white;
    if ((s.type === 1 && s.con === 0 && s.timer > 29) || (s.type === 1 && s.con === 1)) {
      drawSprite(g, s.sprite_index, s.image_index, s.x + s.splitx, s.y, scale, scale, s.image_angle, s.image_alpha, s.image_blend);
      drawSprite(g, s.sprite_index, s.image_index, s.x - s.splitx, s.y, scale, scale, s.image_angle, s.image_alpha, s.image_blend);
    } else {
      drawSprite(g, s.sprite_index, s.image_index, s.x, s.y, scale, scale, s.image_angle, s.image_alpha, s.image_blend);
    }
    if (r.g.turntimer < 1) {
      r.destroy(s);
      r.destroyAll('obj_knight_bullethell2');
    }
    if (s.con === 0) {
      if (s.radius > 0) s.radius -= 4;
      if (s.circle_alpha < 0.4) s.circle_alpha += 0.1;
      g.save();
      g.globalAlpha = s.circle_alpha;
      g.fillStyle = swordcolor(r);
      g.beginPath();
      g.arc(s.x, s.y, Math.max(0, s.radius), 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  },
  // Draw GUI: the screen darkens while it charges
  drawGui(s, r, g) {
    if (s.darken_alpha <= 0) return;
    g.save();
    g.globalAlpha = Math.min(1, s.darken_alpha);
    g.fillStyle = C.black;
    g.fillRect(0, 0, 640 * 4, 480 * 4);
    g.restore();
  },
});

// scr_fire_bullet(x, y, obj_knight_bullethell_bullet2, dir, spd, spr_sunbolt)
function sunbolt(r, x, y, dir, spd) {
  const b = r.create(x, y, 'obj_knight_bullethell_bullet2');
  b.direction = dir;
  b.speed = spd;
  b.sprite_index = 'spr_sunbolt';
  b.updateimageangle = 0;
  b.target = 0;
  b.damage = 166;
  b.updateimageangle = 1;
  b.image_angle = b.direction;
  b.gravity_direction = b.direction + 180;
  b.gravity = b.speed / 90;
  b.mask_index = 'spr_sunbolt';
  b.depth -= 100;
  lerpvar(r, b, 'gravity', b.gravity, 0, 30);
  return b;
}

// --- obj_knight_bullethell_bullet2 ---------------------------------------------------------
defineObject('obj_knight_bullethell_bullet2', {
  parent: 'obj_regularbullet',
  sprite: 'spr_sunbolt',
  create(s, r) {
    bulletInit(s);
    s.spin = 0;
    s.spinspeed = 0;
    s.image_alpha = 1;
    if (!r.exists('obj_heart')) r.destroy(s);
    s.wall_destroy = 1;
    s.bottomfade = 0;
  },
  step(s, r) {
    const vx = r.camera.x;
    const vy = r.camera.y;
    if (s.wall_destroy === 1) {
      if (s.x < vx - 80 || s.x > vx + 760 || s.y < vy - 80 || s.y > vy + 580) { r.destroy(s); return; }
    }
    if (s.updateimageangle === 1) s.image_angle = s.direction;
    if (s.spin === 1) s.image_angle += s.spinspeed;
    if (s.bottomfade !== 0 && s.y > vy + s.bottomfade) s.image_alpha *= 0.8;
  },
  user5(s, r) {
    s.target = 0;
    s.damage = 103;
    if (s.active === 1) {
      if (s.target !== 3) r.scrDamage(s);
      if (s.target === 3) r.scrDamageAll(s);
      if (s.destroyonhit === 1) r.destroy(s);
    }
  },
  draw(s, r) { r.drawSelf(s); },
});

// --- obj_knight_bullethell2 ----------------------------------------------------------------
// (its bullets are `repeat (0)`: all it does is play the sound every frame)
defineObject('obj_knight_bullethell2', {
  create(s, r) {
    s.timer = 0;
    s.con = 0;
    s.a = 0;
    s.b = 0;
    s.c = 0;
    s.dir = 90;
    s.spd = 20;
    s.frc = -0.04;
    const target = r.exists('obj_heart') ? r.heart : r.find('obj_growtangle');
    const sp = r.find('obj_knight_split_growtangle');
    if (target) {
      if (sp && sp.heart_y === -1) s.dir = pointDirection(s.x, s.y, target.x, target.y) - 24;
      else s.dir = pointDirection(s.x, s.y, target.x, target.y) - 50;
    }
  },
  step(s, r) {
    if (!r.exists('obj_knight_lightorb')) return;
    s.timer++;
    if (s.con === 0 && s.timer >= 0) {
      r.snd.stop('snd_heartshot_dr_b');
      r.snd.play('snd_heartshot_dr_b', 1, 0.8);
      s.a = 0;
      s.b -= 0.1;
    }
    if (r.exists(OBJ_KNIGHT) && r.g.turntimer < 1) { r.destroy(s); return; }
    if (s.timer > 700) r.destroy(s);
  },
  draw() {},
});

// --- obj_knight_triangle / obj_knight_ring / obj_knight_spark ----------------------------
defineObject('obj_knight_triangle', {
  sprite: 'spr_knight_triangle',
  create(s, r) {
    s.len = 10;
    s.dir = r.rng.random(360);
    s.o = r.rng.choose(-1, 1);
  },
  step(s, r) {
    s.image_xscale -= 0.4;
    if (s.image_xscale < 0) { r.destroy(s); return; }
    if (s.o === 1) s.dir += 4;
    else s.dir -= 4;
    if (r.exists('obj_knight_lightorb')) {
      s.x = s.xstart + lengthdirX(s.len, s.dir);
      s.y = s.ystart + lengthdirY(s.len, s.dir);
      s.image_angle = s.dir;
    } else {
      r.destroy(s);
    }
  },
});

defineObject('obj_knight_ring', {
  sprite: 'spr_roaringknight_sword_break_vfx2',
  create(s) {
    s.timer = 0;
    s.image_alpha = 0;
    s.image_xscale = 1.4;
    s.image_yscale = 1.4;
  },
  step(s, r) {
    s.timer++;
    s.image_alpha += 1 / 3;
    s.image_xscale -= 0.2;
    s.image_yscale -= 0.2;
    // (GameMaker's == on reals allows a tiny error)
    if (Math.abs(s.image_xscale) < 0.00001) r.destroy(s);
  },
});

defineObject('obj_knight_spark', {
  sprite: 'spr_knight_spark',
  create(s, r) {
    s.image_speed = 0;
    s.image_index = r.rng.irandom(3);
    s.image_blend = r.rng.choose(C.white);
    s.image_xscale = r.rng.choose(-1, 1);
    s.image_yscale = r.rng.choose(-1, 1);
    s.image_angle = r.rng.random(360);
    s.life = 2;
  },
  step(s, r) {
    s.life--;
    if (s.life === 0) r.destroy(s);
  },
});

// --- obj_rouxls_power_up_orb ------------------------------------------------------------
// A dot that flies in to the point it was made at.
defineObject('obj_rouxls_power_up_orb', {
  create(s) {
    s.init = 0;
    s.image_alpha = 0;
    s.lifetime = 30;
    s.xx = s.x;
    s.yy = s.y;
    s.timer = 0;
    s.radius = 5;
    s.parenttarget = -1;
    s.thin = 0;
    s._type = 0;
    s.track_target = null;
    s.xoff = 0;
    s.yoff = 0;
    s.max_radius = 6;
    s.distance_multiplier = 1;
  },
  draw(s, r, g) {
    if (s.parenttarget !== -1 && (!s.parenttarget || s.parenttarget.dead)) { r.destroy(s); return; }
    if (s.parenttarget !== -1) {
      s.xstart = s.parenttarget.x;
      s.ystart = s.parenttarget.y;
    }
    if (s.init === 0) {
      s.init = 1;
      if (s.thin) s.lifetime /= 2;
      if (s.track_target) {
        s.xstart = 0;
        s.ystart = 0;
      }
      let distance = r.rng.range(70, 90) * s.distance_multiplier;
      if (s._type === 1) distance = r.rng.range(40, 45);
      s.xx = s.xstart + lengthdirX(distance, s.direction);
      s.x = s.xx;
      s.yy = s.ystart + lengthdirY(distance, s.direction);
      s.y = s.yy;
    }
    if (s.track_target) {
      s.xoff = s.track_target.x;
      s.yoff = s.track_target.y;
    }
    s.timer++;
    if (s.timer > s.lifetime) { r.destroy(s); return; }
    const progress = s.timer / s.lifetime;
    s.image_alpha = 1;
    const circle = (x, y, rad, col, alpha) => {
      if (rad <= 0) return;
      g.save();
      g.globalAlpha = alpha;
      g.fillStyle = col;
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };
    if (s.thin) {
      s.image_blend = C.white;
      s.image_yscale = 0.25;
      s.image_angle = s.direction;
      r.drawSelf(s);
      s.x = lerp(s.xx, s.xstart, easeIn(progress, 2)) + s.xoff;
      s.y = lerp(s.yy, s.ystart, easeIn(progress, 2)) + s.yoff;
    } else {
      circle(s.x, s.y, s.radius - 2, s.image_blend, 1);
      s.x = lerp(s.xx, s.xstart, easeIn(progress, 2)) + s.xoff;
      s.y = lerp(s.yy, s.ystart, easeIn(progress, 2)) + s.yoff;
      circle(s.x, s.y, s.radius, s.image_blend, s.image_alpha);
      if (s.radius - 3 > 0) circle(s.x, s.y, s.radius - 2, C.white, s.image_alpha);
      s.radius = lerp(s.max_radius, 1, progress);
    }
  },
});
