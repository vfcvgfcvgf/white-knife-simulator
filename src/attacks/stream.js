// Sword Storm (attackChoice 107, "xattacks"): obj_dbulletcontroller type 103
// makes obj_knight_stream. Every 45 frames (Side B 42) the Knight slashes an
// X across the box: two beams (obj_bullet_knight_stream) that flash with
// thin side lines (obj_knight_streamline), then blaze for 20 frames, hitting
// the SOUL every few frames, while rows of hidden swords shoot along them.
// Everything is drawn inside the box only.
// Ported from the Kaizo Roaring Knight v3.0 code.

import { defineObject, instancesCollide } from '../gml/runtime.js';
import { bulletInit, afterimage, lerpvar, getBox } from '../gml/base.js';
import { registerControllerType } from '../gml/controller.js';
import { mergeColor, swordColor, C } from '../gml/helpers.js';
import { lengthdirX, lengthdirY, approach } from '../core/gml.js';
import { drawSprite } from '../core/assets.js';

const OBJ_KNIGHT = 'obj_knight_enemy';
const swordcolor = (r) => swordColor(r.swordType || 0);
const irr = (r, a, b) => r.rng.irange(Math.round(a), Math.round(b));

// scr_fire_bullet(x, y, obj, direction, speed, sprite)
function fireBullet(r, x, y, obj, dir, spd, sprite) {
  const b = r.create(x, y, obj);
  b.direction = dir;
  b.speed = spd;
  if (sprite) b.sprite_index = sprite;
  b.updateimageangle = 0;
  return b;
}

// draw_line_width_color (a quad, no round ends)
function lineWidth(g, x1, y1, x2, y2, w, col) {
  if (!(w > 0)) return;
  g.save();
  g.strokeStyle = col;
  g.lineWidth = w;
  g.lineCap = 'butt';
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
  g.restore();
}

// --- controller type 103 -------------------------------------------------------------
registerControllerType(103, (s, r) => {
  if (s.made === false || s.made === 0) {
    const gt = r.find('obj_growtangle');
    gt.image_xscale = 3.5;
    gt.image_yscale = 3.5;
    s.made = true;
    s.creatorid.image_alpha = 0;
    const ks = r.create(s.creatorid.x, s.creatorid.y, 'obj_knight_stream');
    // scr_bullet_inherit(knight_stream)
    if (s.damage !== -1) ks.damage = s.damage;
    if (s.grazepoints !== -1) ks.grazepoints = s.grazepoints;
    if (s.timepoints !== -1) ks.timepoints = s.timepoints;
    if (s.inv !== -1) ks.inv = s.inv;
    if (s.target !== -1) ks.target = s.target;
    if (s.grazed !== -1) ks.grazed = 0;
    if (s.grazetimer !== -1) ks.grazetimer = 0;
    ks.creatorid = s.creatorid;
    ks.creator = s.creator;
    s.damage = 306;
  }
});

// --- obj_knight_stream ------------------------------------------------------------------
defineObject('obj_knight_stream', {
  parent: 'obj_bulletparent',
  sprite: 'spr_roaringknight_attack_ol',
  create(s, r) {
    s.image_xscale = 2; // scr_darksize
    s.image_yscale = 2;
    s.image_speed = 0;
    s.slash_angle = 90 + r.rng.irange(-145, 145);
    s.timer = 0;
    s.fulltimer = 0;
    lerpvar(r, s, 'image_index', 0, 1, 10);
    s.imgtarget = -1;
    s.init = 0;
    s.my_surface = null;
    s.drawtype = 1;
  },
  step(s, r) {
    s.timer++;
    s.fulltimer++;
    s.damage = 153;
    if (!s.init) {
      s.dist_diff = 54;
      s.time_diff = 3;
      s.slash_amt = 5;
      if (r.sideB) {
        s.dist_diff = 48;
        s.time_diff = 2;
      }
      s.init = 1;
    }
    if (s.imgtarget !== -1 && s.image_index !== s.imgtarget) s.image_index = approach(s.image_index, s.imgtarget, 1);
    if (s.timer === 20) {
      if (s.image_index === 1) s.imgtarget = 5;
      else s.imgtarget = 1;
      s.image_index = 3;
      lerpvar(r, s, 'x', s.x, s.xstart + r.rng.range(-12, 12), 6, 2, 'out');
      lerpvar(r, s, 'y', s.y, s.ystart + r.rng.range(-48, 48), 6, 2, 'out');
      s.damage = 153;
      let xoff = 0;
      let yoff = 0;
      const planeShift = r.rng.choose(true, false);
      if (planeShift) xoff = r.rng.irange(-40, 40);
      else yoff = r.rng.irange(-40, 40);
      const gt = r.find('obj_growtangle');
      fireBullet(r, gt.x + xoff, gt.y + yoff, 'obj_bullet_knight_stream', s.slash_angle, 0, 'spr_nothing');
      fireBullet(r, gt.x + xoff, gt.y + yoff, 'obj_bullet_knight_stream', 180 - s.slash_angle, 0, 'spr_nothing');
      r.snd.play('snd_knight_cut');
    }
    for (let i = 0; i < s.slash_amt; i++) {
      if (s.timer === 22 + i * s.time_diff) {
        r.with('obj_bullet_knight_stream', (b) => {
          if (b.can_do_slashes) {
            b.damage = 153;
            fireBullet(r, b.x + lengthdirX(s.dist_diff * i, b.direction + 270), b.y + lengthdirY(s.dist_diff * i, b.direction + 270), 'obj_knight_streamline', b.direction, 0, 'spr_nothing');
            fireBullet(r, b.x - lengthdirX(s.dist_diff * i, b.direction + 270), b.y - lengthdirY(s.dist_diff * i, b.direction + 270), 'obj_knight_streamline', b.direction, 0, 'spr_nothing');
            if (i + 1 === s.slash_amt) b.can_do_slashes = false;
          }
        });
      }
    }
    if (s.timer === 45 - (r.sideB ? 3 : 0) && r.g.turntimer > 16) {
      s.slash_angle += 25 + r.rng.irandom(25);
      if (s.slash_angle > 170) s.slash_angle -= 40;
      s.timer = 0;
    }
    if (r.g.turntimer <= 16) {
      if (r.exists('obj_bullet_knight_stream')) {
        r.g.turntimer = 16;
      } else if (r.g.turntimer === 12) {
        s.image_index = 0;
        s.imgtarget = -1;
        const k = r.find(OBJ_KNIGHT);
        lerpvar(r, s, 'x', s.x, k.x, 11, 2, 'out');
        lerpvar(r, s, 'y', s.y, k.y, 11, 2, 'out');
      }
    }
  },
  draw(s, r, g) {
    const sinamt = Math.min(r.g.turntimer, 8);
    const bob = Math.sin(s.fulltimer * 0.1) * sinamt;
    drawSprite(g, s.sprite_index, s.image_index, s.x, s.y + bob, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
    if (s.fulltimer % 2 === 0) {
      const fade = afterimage(r, s);
      s.fade = fade;
      fade.y = s.y + bob;
      fade.image_alpha = 0.6;
      fade.fadeSpeed = 0.04;
      fade.hspeed = 3;
      fade.depth = r.find(OBJ_KNIGHT).depth + 1;
      if (r.sideB) fade.direction += r.rng.irange(-25, 25);
      else fade.direction += r.rng.irange(-15, 15);
    }
    // drawtype 1: a surface the size of the box's inside
    const gt = r.find('obj_growtangle');
    if (s.drawtype === 1 && gt) {
      const buf = 6;
      const gtx = getBox(r, 2) + (gt.maxxscale - 1) + buf;
      const gty = getBox(r, 1) + (gt.maxyscale - 1) + buf;
      if (!s.my_surface) {
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.floor(75 * gt.maxxscale - buf * 2));
        c.height = Math.max(1, Math.floor(75 * gt.maxyscale - buf * 2));
        c.getContext('2d').imageSmoothingEnabled = false;
        s.my_surface = c;
      }
      const sg = s.my_surface.getContext('2d');
      sg.clearRect(0, 0, s.my_surface.width, s.my_surface.height);
      r.with('obj_regularbullet', (b) => {
        drawSprite(sg, b.sprite_index, b.image_index, b.x - gtx, b.y - gty, b.image_xscale, b.image_yscale, b.image_angle, b.image_alpha, b.image_blend);
      });
      const lineOf = (b) => {
        b.line_length = approach(b.line_length, 400, 60);
        b.width = approach(b.width, b.width_goal, Math.min(Math.abs(b.width_goal - b.width) * 0.5, 16));
        b.x1 = b.x + lengthdirX(200, b.direction);
        b.y1 = b.y + lengthdirY(200, b.direction);
        b.x2 = b.x1 + lengthdirX(b.line_length, b.direction + 180);
        b.y2 = b.y1 + lengthdirY(b.line_length, b.direction + 180);
      };
      r.with('obj_knight_streamline', (b) => {
        lineOf(b);
        lineWidth(sg, b.x1 - gtx, b.y1 - gty, b.x2 - gtx, b.y2 - gty, b.width, C.gray);
      });
      const ds = mergeColor(swordcolor(r), C.black, 0.5);
      r.with('obj_bullet_knight_stream', (b) => {
        lineOf(b);
        lineWidth(sg, b.x1 - gtx, b.y1 - gty, b.x2 - gtx, b.y2 - gty, b.width, swordcolor(r));
      });
      const t = (r.time || 0) * Math.PI;
      r.with('obj_bullet_knight_stream', (b) => {
        if (b.width > 8) lineWidth(sg, b.x1 - gtx, b.y1 - gty, b.x2 - gtx, b.y2 - gty, b.width * (0.8 + Math.sin(t) * 0.2), ds);
      });
      r.with('obj_bullet_knight_stream', (b) => {
        if (b.width > 8) lineWidth(sg, b.x1 - gtx, b.y1 - gty, b.x2 - gtx, b.y2 - gty, b.width * (0.65 + Math.sin(t) * 0.2), C.black);
      });
      g.drawImage(s.my_surface, gtx, gty);
    }
  },
  cleanup(s, r) {
    s.my_surface = null;
    r.with(OBJ_KNIGHT, (k) => {
      k.visible = true;
      k.image_alpha = 1;
    });
  },
});

// --- obj_bullet_knight_stream -----------------------------------------------------------
// One beam of the X. Its hitbox is a long invisible bullet that hits every
// few frames (it sets global.inv to 2 after each hit).
defineObject('obj_bullet_knight_stream', {
  parent: 'obj_regularbullet',
  create(s, r) {
    bulletInit(s);
    s.active = 0;
    s.x1 = s.x;
    s.y1 = s.y;
    s.x2 = s.x;
    s.y2 = s.y;
    s.width = 8;
    s.width_goal = 8;
    s.line_length = 0;
    s.timer = 0;
    s.can_do_slashes = true;
    const hb = r.create(s.x, s.y, 'obj_regularbullet');
    s.hitbox = hb;
    s.lsnd = null;
    hb.active = 0;
    hb.sprite_index = 'spr_roaringknight_finalslash_mask';
    hb.visible = false;
    hb.destroyonhit = 0;
    hb.wall_destroy = 0;
    hb.damage = 62;
    hb.grazepoints = 1;
    hb.timepoints = 0;
    hb.image_xscale = 32;
    hb.image_yscale = 0;
    hb.image_angle = s.direction;
  },
  step(s, r) {
    s.timer++;
    if (s.timer === 20) {
      s.line_width = 0;
      s.lsnd = r.snd.play('snd_knight_laser', 0.6, 0.3);
    }
    if (s.timer >= 20 && s.timer < 40) {
      if (s.timer < 24) s.width_goal = 64 + Math.sin(s.timer * 2.35) * 16;
      else s.width_goal = 32 + Math.sin(s.timer * 2.35) * 16;
    } else if (s.timer >= 40) {
      s.width_goal = 0;
    } else if (s.timer > 8) {
      s.width_goal = 0;
    }
    if (s.timer >= 20) {
      if (s.lsnd) r.snd.pitch(s.lsnd, s.lsnd.pitch - 0.01);
      const w = Math.min(s.width, 23);
      const h = r.heart;
      let remMask = null;
      if (h) {
        remMask = h.mask_index;
        h.mask_index = 'spr_dodgeheartmask';
      }
      const hb = s.hitbox;
      if (hb && !hb.dead) {
        hb.damage = 75;
        hb.visible = false;
        hb.image_alpha = 0;
        hb.depth = s.depth - 1;
        hb.image_xscale = 64;
        hb.image_yscale = w / 10;
        hb.image_angle = s.direction;
        hb.target = 0;
        if (r.g.inv < 0 && h && instancesCollide(hb, h)) {
          const hadShake = r.exists('obj_shake');
          r.scrDamage(hb);
          r.user(hb, 5);
          if (!hadShake) r.destroyAll('obj_shake');
          r.g.inv = 2;
        }
      }
      if (h) h.mask_index = remMask;
    }
    if (s.timer > 15 && s.timer % 4 === 0 && s.timer < 40 - (r.sideB ? 3 : 0)) {
      const ks = r.find('obj_knight_stream');
      const dist = ks.dist_diff;
      r.snd.stop('snd_wing');
      r.snd.play('snd_wing', 1, 1.25);
      r.snd.play('snd_wing', 1, 0.75);
      r.snd.play('snd_wing', 1, 0.5);
      for (const side of [270, 90]) {
        for (let a = 1; a < 4; a++) {
          const b = fireBullet(r, s.x1 + lengthdirX(dist * a, s.direction + side), s.y1 + lengthdirY(dist * a, s.direction + side), 'obj_regularbullet', s.direction + 180, 15, 'spr_roaringknight_sword_ol');
          b.timepoints = 0;
          b.grazepoints = 1;
          b.damage = 153;
          b.visible = false;
          b.image_angle = b.direction;
          b.image_blend = C.gray;
          b.friction = -0.8;
          b.destroyonhit = 0;
        }
      }
    }
    if (s.timer === 50) r.destroy(s);
  },
  draw() {},
  cleanup(s, r) {
    if (s.hitbox && !s.hitbox.dead) r.destroy(s.hitbox);
    if (s.lsnd) r.snd.stop(s.lsnd);
  },
});

// --- obj_knight_streamline ----------------------------------------------------------------
defineObject('obj_knight_streamline', {
  create(s) {
    s.x1 = s.x;
    s.y1 = s.y;
    s.x2 = s.x;
    s.y2 = s.y;
    s.width = 4;
    s.width_goal = 4;
    s.line_length = 0;
    s.timer = 0;
  },
  step(s, r) {
    s.timer++;
    if (s.timer === 6) s.width_goal = 0;
    if (s.timer >= 12) r.destroy(s);
  },
  draw() {},
});
