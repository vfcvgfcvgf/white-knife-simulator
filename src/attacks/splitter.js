// Splitter (attackChoice 109 = Splitter 1, "Flurry"): obj_dbulletcontroller
// type 99 makes obj_roaringknight_boxsplitter_attack, which keeps throwing
// obj_roaringknight_splitslash at the box. Each slash cuts the box in two
// (obj_knight_split_growtangle): the halves fly apart pushing the SOUL with
// them and a row of teeth (obj_roaringknight_split_bullet) spills out of the
// cut. Being on the slash line when it lands freezes the SOUL and takes a
// whole member's max HP (scr_damage_maxhp). Ported from the Kaizo Roaring
// Knight v3.0 code.

import { defineObject } from '../gml/runtime.js';
import { bulletInit, bulletInherit, afterimage, lerpvar, darkMarker, preciseHit } from '../gml/base.js';
import { registerControllerType } from '../gml/controller.js';
import { mergeColor, movetowards, easeIn, easeOut, clamp01, inverseLerp, remap, swordColor, C } from '../gml/helpers.js';
import { lengthdirX, lengthdirY, pointDirection, angleDifference, lerp, clamp, sign, approach, gmlRound } from '../core/gml.js';
import { drawSprite, drawSpritePart, getSprite, tintCanvas, registerSprite } from '../core/assets.js';

const OBJ_KNIGHT = 'obj_knight_enemy';
const STAR_BLUE = '#86a2ff'; // #86A2FF
const remapClamped = (a, b, c, d, v) => clamp(remap(a, b, c, d, v), Math.min(c, d), Math.max(c, d));
const randomsign = (r) => r.rng.irandom(1) * 2 - 1;
const snd = (r, name, vol = 1, pitch = 1) => r.snd.play(name, vol, pitch);
const gtMiny = (r) => { const gt = r.find('obj_growtangle'); return gt ? gt.y - gt.sprite_height / 2 : undefined; };
const gtMaxy = (r) => { const gt = r.find('obj_growtangle'); return gt ? gt.y + gt.sprite_height / 2 : undefined; };
// scr_bulletparent_count: only instances of obj_bulletparent itself.
const bulletparentCount = (r) => r.instances.filter((i) => !i.dead && i.object_index === 'obj_bulletparent').length;
// `knight = 344` / `growtangle = 1516` / `_splitter = 909` are object
// indices: reading them reads the first instance of the object.
const deref = (r, v) => (typeof v === 'string' ? r.find(v) : v);

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.version = 0;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return c;
}

// Fills the pixels whose centres are inside a convex polygon (how the GPU
// rasterises draw_triangle), calling `fn(index)` for each.
function rasterPolygon(w, h, pts, fn) {
  let minx = Infinity; let maxx = -Infinity; let miny = Infinity; let maxy = -Infinity;
  for (const [x, y] of pts) {
    minx = Math.min(minx, x); maxx = Math.max(maxx, x);
    miny = Math.min(miny, y); maxy = Math.max(maxy, y);
  }
  const x0 = Math.max(0, Math.floor(minx)); const x1 = Math.min(w - 1, Math.ceil(maxx));
  const y0 = Math.max(0, Math.floor(miny)); const y1 = Math.min(h - 1, Math.ceil(maxy));
  // orientation
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i]; const [bx, by] = pts[(i + 1) % pts.length];
    area += ax * by - bx * ay;
  }
  if (area === 0) return;
  const sgn = area > 0 ? 1 : -1;
  for (let py = y0; py <= y1; py++) {
    const cy = py + 0.5;
    for (let px = x0; px <= x1; px++) {
      const cx = px + 0.5;
      let inside = true;
      for (let i = 0; i < pts.length && inside; i++) {
        const [ax, ay] = pts[i]; const [bx, by] = pts[(i + 1) % pts.length];
        const e = ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) * sgn;
        if (e < 0) inside = false;
      }
      if (inside) fn(py * w + px);
    }
  }
}

// draw_line: one pixel per step along the longer axis.
function rasterLine(w, h, x1, y1, x2, y2, fn) {
  const dx = x2 - x1; const dy = y2 - y1;
  if (Math.abs(dx) >= Math.abs(dy)) {
    const a = Math.min(x1, x2); const b = Math.max(x1, x2);
    for (let px = Math.ceil(a - 0.5); px < b - 0.5; px++) {
      const t = dx === 0 ? 0 : (px + 0.5 - x1) / dx;
      const py = Math.floor(y1 + dy * t);
      if (px >= 0 && px < w && py >= 0 && py < h) fn(py * w + px);
    }
  } else {
    const a = Math.min(y1, y2); const b = Math.max(y1, y2);
    for (let py = Math.ceil(a - 0.5); py < b - 0.5; py++) {
      const t = (py + 0.5 - y1) / dy;
      const px = Math.floor(x1 + dx * t);
      if (px >= 0 && px < w && py >= 0 && py < h) fn(py * w + px);
    }
  }
}

// draw_sprite_tiled_ext over a whole surface.
function drawTiled(g, name, frame, x, y, xs, ys, blend, alpha, w, h) {
  const sp = getSprite(name);
  if (!sp) return;
  const tw = sp.w * xs; const th = sp.h * ys;
  const ox = x - sp.ox * xs; const oy = y - sp.oy * ys;
  let sx = ox % tw; if (sx > 0) sx -= tw;
  let sy = oy % th; if (sy > 0) sy -= th;
  for (let yy = sy; yy < h; yy += th) {
    for (let xx = sx; xx < w; xx += tw) {
      drawSprite(g, name, frame, xx + sp.ox * xs, yy + sp.oy * ys, xs, ys, 0, alpha, blend);
    }
  }
}

// --- controller type 99 ----------------------------------------------------------
registerControllerType(99, (s, r) => {
  if (!s.made) {
    s.creatorid.image_alpha = 0;
    const slasher = r.create(s.creatorid.x, s.creatorid.y, 'obj_roaringknight_boxsplitter_attack');
    bulletInherit(s, slasher);
    slasher.difficulty = s.difficulty;
    slasher.turn_type = 'full';
    r.user(slasher, 0);
    s.made = true;
  }
});

// --- obj_roaringknight_boxsplitter_attack ------------------------------------------
defineObject('obj_roaringknight_boxsplitter_attack', {
  parent: 'obj_bulletparent',
  sprite: 'spr_roaringknight_attack_ol',
  create(s, r) {
    bulletInit(s);
    s.hell_surface = null;
    s.spawn_speed = 40;
    s.spawn_range = 4;
    s.min_angle = 145;
    s.max_angle = 215;
    s.timer = 200;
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
    s.local_turntimer = 330;
    s.next_up = -1;
    s.next_next_up = -1;
    s.auto = true;
    s.splitbox = null;
    s.knight = null;
    if (r.exists(OBJ_KNIGHT)) s.knight = OBJ_KNIGHT;
    s.anchor_x = s.x;
    s.anchor_y = s.y;
    s.done = false;
    s.omae_wa_con = 0;
    s.omae_wa_timer = 0;
    s.vertical = false;
    s.difficulty = 2;
    s.growtangle = 'obj_growtangle';
    s.init = false;
    s.force_swap = -1;
    s.first_vertical = false;
    s.diagonal = false;
    s.force_oneside = r.rng.irandom(1);
    s.turn_type = 'full';
  },
  step(s, r) {
    s.local_turntimer--;
    if (!s.init) {
      if (s.difficulty === 0) {
        s.spawn_speed = 50;
      } else if (s.difficulty === 1) {
        s.spawn_speed = 46;
        s.force_swap = r.rng.irandom(2) + 1;
      } else if (s.difficulty === 2) {
        s.spawn_speed = 31;
      } else if (s.difficulty === 3) {
        // "this one's your splitter 1, since it IS on turn 3-4, i made it
        // SLIGHTLY slower, but change it back to 38 if you wanna" /
        // "we compromised. it's 39 now"
        s.spawn_speed = 39;
        if (r.sideB) s.spawn_speed = 37; // "and this is to go even further beyond!!!!!!!!!!!!"
      } else if (s.difficulty === 5) {
        s.spawn_speed = 53;
        s.timer = 52;
        if (r.sideB) {
          s.local_turntimer = 422;
          r.g.invc = 0.5;
        } else {
          s.local_turntimer = 370;
          r.g.invc = 1;
        }
        r.g.turntimer = 999;
        lerpvar(r, s, 'image_alpha', 1, 0, 20);
      }
      s.init = true;
      s.vertical = r.rng.irandom(1);
    }
    if (!s.auto) return;
    if (s.knight === null) s.knight = OBJ_KNIGHT;
    const knight = deref(r, s.knight);
    if (s.local_turntimer <= 30) {
      if (s.local_turntimer <= 10 && s.sprite_index !== 'spr_roaringknight_idle') {
        if (s.image_xscale < 0) s.x -= 220;
        s.image_xscale = Math.abs(s.image_xscale);
        s.sprite_index = 'spr_roaringknight_idle';
        s.image_index = 0;
      } else if (s.local_turntimer < 22 && s.image_xscale < 0) {
        s.image_index = 4;
      }
      if (knight && s.x < knight.x) s.x++;
      let lt = s.local_turntimer;
      if (lt < 0) lt = 0;
      if (knight) s.y = lerp(s.y, knight.y, (50 - lt) / 50);
      const splitter = r.find('obj_knight_split_growtangle');
      if (s.local_turntimer < 0 && splitter && !splitter.split) {
        if (s.image_alpha >= 1) r.g.turntimer = 0;
        else s.image_alpha += 0.1;
        r.destroy(s);
      }
      return;
    }
    s.timer++;
    if (s.timer >= s.spawn_speed) {
      s.timer = 0;
      s.vertical = r.rng.irandom(1);
      if (s.difficulty === 0) s.vertical = s.force_oneside;
      if (s.difficulty === 5) s.vertical = 1;
      const gt = deref(r, s.growtangle);
      const slash = r.create(gt.x, gt.y, 'obj_roaringknight_splitslash');
      slash.vertical = s.vertical;
      if (s.difficulty === 3) {
        slash.diagonal = s.diagonal;
        if (s.diagonal) {
          s.timer = -4;
          s.diagonal = false;
        } else {
          s.diagonal = r.rng.irandom(1);
        }
      }
      s.slash_count++;
      if (s.difficulty <= 2 && s.spawn_speed > 40) s.spawn_speed = movetowards(s.spawn_speed, 40, 3);
      s.spawn_range = approach(s.spawn_range, 60, 3);
    }
  },
  draw(s, r, g) {
    if (s.image_alpha > 0) {
      if (s.animtimer < 4) s.animtimer++;
      else if (s.image_index === 1 || s.image_index === 4) s.image_index++;
      r.drawSelf(s);
      s.aetimer++;
      if (s.aetimer % 4 === 0 && s.image_alpha !== 0) {
        const gt = r.find('obj_growtangle');
        const fade = afterimage(r, s);
        fade.sprite_index = s.sprite_index;
        fade.image_alpha = 0.6 * s.image_alpha;
        fade.fadeSpeed = 0.02;
        fade.hspeed = 2 * sign(s.x - gt.x);
        if (s.x < gt.x) fade.depth = s.depth + 50;
        else fade.depth = s.depth + 100;
      }
    }
    // hell_surface: the charging slash lines, filled with the flow texture
    // (blend dest_alpha, dest_alpha), added onto the box.
    if (!s.hell_surface) s.hell_surface = canvas(142, 142);
    const hs = s.hell_surface;
    const hg = hs.getContext('2d');
    hg.globalCompositeOperation = 'source-over';
    hg.clearRect(0, 0, 142, 142);
    if (!s.tmp_surface) s.tmp_surface = canvas(142, 142);
    const tg = s.tmp_surface.getContext('2d');
    r.with('obj_roaringknight_splitslash', (sl) => {
      if (!sl.slash) {
        const ease = easeOut(clamp01(sl.timer / 30), 3);
        const spin = (ease * 15 - 15) * sl.flip;
        const backing = mergeColor(C.black, sl.image_blend, 0.5);
        const size = lerp(4, 0, ease);
        const length = clamp01(sl.timer / 30) * 90;
        drawSprite(hg, 'spr_pxwhite10_center', 0, 71 + sl.xoffset, 71 + sl.yoffset, length, size, spin + sl.image_angle + sl.angleoffset, 1, backing);
        // src * dest_alpha + dest * dest_alpha: the flow adds on, only where
        // something is already drawn.
        tg.globalCompositeOperation = 'source-over';
        tg.clearRect(0, 0, 142, 142);
        tg.globalCompositeOperation = 'lighter';
        drawTiled(tg, 'spr_knight_bullet_flow', 2, sl.timer, sl.timer, 0.25, 0.25, sl.image_blend, 1, 142, 142);
        drawTiled(tg, 'spr_knight_bullet_flow', 2, -sl.timer + 40, -sl.timer + 40, 0.25, 0.25, sl.image_blend, 1, 142, 142);
        tg.globalCompositeOperation = 'destination-in';
        tg.drawImage(hs, 0, 0);
        hg.globalCompositeOperation = 'lighter';
        hg.drawImage(s.tmp_surface, 0, 0);
        hg.globalCompositeOperation = 'source-over';
      }
    });
    const gt = r.find('obj_growtangle');
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.drawImage(hs, gt.x - 71, gt.y - 71);
    g.restore();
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

// --- obj_roaringknight_splitslash ------------------------------------------------------
defineObject('obj_roaringknight_splitslash', {
  parent: 'obj_collidebullet',
  sprite: 'spr_rk_quickslash_lower',
  create(s, r) {
    bulletInit(s);
    s.active = 0;
    s.timer = 0;
    s.image_alpha = 1;
    s.image_speed = 0;
    s.slash = false;
    s.destroyonhit = 0;
    s.thickness = 10;
    s.image_blend = C.black;
    s.trailthickness = 10;
    s.xdir = 0;
    s.ydir = 0;
    s.xdraw = 250;
    s.ydraw = 250;
    s.init = false;
    s.flip = r.rng.choose(-1, 1);
    s.timer = 0;
    s.damage = 206;
    s.element = 5;
    s.grazepoints = 10;
    s.slashmarker = null;
    s.vertical = false;
    s.memheartx = 0;
    s.memhearty = 0;
    s.playerstrike = 0;
    s.xoffset = 0;
    s.yoffset = 0;
    s.angleoffset = 0;
    s.startdepth = s.depth;
    s.difficulty = 0;
    s.slice_delay = 5;
    s.hurt_delay = 15;
    s.diagonal = false;
    s.cuty = 0;
  },
  step(s, r) {
    s.timer++;
    const gt = r.find('obj_growtangle');
    const boxsplitter = r.find('obj_roaringknight_boxsplitter_attack');
    if (!s.init) {
      s.startdepth = s.depth;
      s.depth = gt.depth + 10;
      s.init = true;
      s.slashmarker = darkMarker(r, s.x, s.y, 'spr_rk_quickslash_upper');
      s.slashmarker.depth = gt.depth + 50;
      s.slashmarker.image_speed = 0;
      s.slashmarker.image_alpha = 0;
      s.angleoffset = r.rng.range(-2, 2);
      if (r.sideB) {
        if (boxsplitter && boxsplitter.difficulty === 3) s.angleoffset = r.rng.range(-12, 12);
      }
      if (s.diagonal) {
        s.direction = (boxsplitter.slash_count % 2) === 1 ? -45 : 45;
        s.vertical = (boxsplitter.slash_count % 2) === 1;
        s.image_angle = s.direction;
        s.xoffset = r.rng.range(-2, 2) * 2;
        s.yoffset = r.rng.range(-2, 2) * 2;
      } else if (s.vertical) {
        s.direction = (boxsplitter.slash_count % 2) === 1 ? -90 : 90;
        s.image_angle = s.direction;
        s.xoffset = r.rng.range(-4, 4) * 2;
      } else {
        s.yoffset = r.rng.range(-4, 4) * 2;
      }
      s.slashmarker.image_angle = s.image_angle;
    }
    r.with('obj_roaringknight_splitslash', (o) => {
      if (o !== s && o.playerstrike) s.timer--;
    });
    if (s.image_alpha < 1 && !s.slash) s.image_alpha += 0.05;
    if (!s.slash) s.image_blend = mergeColor(C.black, STAR_BLUE, clamp01(s.timer / 20));
    if (!s.slash) {
      s.slashmarker.image_alpha = 0;
    } else {
      s.slashmarker.x = s.x;
      s.slashmarker.y = s.y;
      s.slashmarker.image_index = s.image_index;
      s.slashmarker.image_blend = s.image_blend;
      s.slashmarker.image_alpha = s.image_alpha;
    }
    if (s.timer <= 15) s.thickness = lerp(10, 1, easeOut(s.timer / 15, 4));
    if (s.timer === 29) s.depth = s.startdepth;
    if (s.timer === 30) {
      s.x = s.xstart;
      s.y = s.ystart;
      if (s.image_angle === 90) s.image_yscale *= -1;
      s.image_angle += s.angleoffset;
      s.x += s.xoffset;
      s.y += s.yoffset;
      s.image_blend = C.white;
      s.active = 1;
      s.slash = true;
      let splitter;
      if (!r.exists('obj_knight_split_growtangle')) {
        splitter = r.create(gt.x, gt.y, 'obj_knight_split_growtangle');
        bulletInherit(s, splitter);
        splitter.grazepoints = 5;
        r.with('obj_roaringknight_boxsplitter_attack', (b) => {
          b.growtangle = splitter;
          splitter.difficulty = b.difficulty;
        });
      } else {
        splitter = r.find('obj_knight_split_growtangle');
      }
      r.with('obj_knight_split_growtangle', (sp) => {
        sp.xoffset = s.xoffset;
        sp.yoffset = s.yoffset;
        sp.angle = s.angleoffset;
      });
      const sp = r.find('obj_knight_split_growtangle');
      sp.vertical = s.vertical;
      sp.diagonal = s.diagonal;
      sp.con = 1;
      sp.timer = 0;
      s.sprite_index = 'spr_rk_quickslash';
      s.image_speed = 1;
      s.image_index = 0;
      s.image_yscale *= 2;
      r.with('obj_roaringknight_boxsplitter_attack', (b) => {
        if (b.image_index >= 4) b.image_index = 1;
        else b.image_index = 4;
        b.animtimer = 0;
      });
      r.snd.stop('snd_wideslash_low');
      r.snd.stop('snd_knight_hurtb');
      snd(r, 'snd_wideslash_low', 0.8, 0.9 + r.rng.random(4) / 10);
      let angle = s.image_angle;
      if (s.image_xscale < 0) angle += 180;
      const dirx = lengthdirX(60, angle);
      const diry = lengthdirY(60, angle);
      for (let i = 0; i < 16; i++) {
        const d = r.create(s.xstart + s.xoffset, s.ystart + s.yoffset, 'obj_afterimage');
        d.speed = r.rng.range(10, 20);
        d.direction = s.image_angle + ((20 - d.speed) * randomsign(r)) / 2 + 180;
        d.speed += r.rng.range(-2, 2);
        if (i % 2 === 0) {
          d.direction -= 180;
          d.speed *= 0.75;
          d.x += dirx;
          d.y += diry;
        } else {
          d.x -= dirx;
          d.y -= diry;
        }
        d.image_angle = d.direction;
        d.sprite_index = 'spr_knight_slash_mark';
        d.image_alpha = 1;
        d.image_blend = C.white;
        d.image_xscale = d.speed / 10;
        d.image_yscale = 0.1;
        d.friction = 0.5;
        d.fadeSpeed += r.rng.random(0.02);
        lerpvar(r, d, 'image_xscale', d.image_xscale, 0.05, 5);
      }
      void splitter;
    }
    if (s.timer === 34) s.active = 0;
    if (s.timer === 35 + s.hurt_delay && s.playerstrike === 1) {
      r.with('obj_roaringknight_boxsplitter_attack', (b) => {
        b.timer -= s.hurt_delay;
        b.local_turntimer += s.hurt_delay;
      });
      s.playerstrike = 0;
      r.heart.image_alpha = 1;
      if (s.target !== 3) r.scrDamageMaxhp(s, 1, true, false);
      r.g.inv = r.g.invc * 30;
      r.destroy(s);
    }
  },
  // User event 5 (the SOUL touching it): a tiny hitbox check, then the
  // SOUL is held still and the hit lands after the cut.
  user5(s, r) {
    if (s.active === 1 && preciseHit(r, s, 2)) {
      const h = r.heart;
      const sp = r.find('obj_knight_split_growtangle');
      s.playerstrike = 1;
      s.active = 0;
      s.memheartx = h.x;
      s.memhearty = h.y;
      h.image_alpha = 0;
      r.g.inv = -1;
      s.cuty = gmlRound(remapClamped(-16, 16, 1, 14, h.y - (s.y - 8)));
      sp.split_delay = 5;
      s.hurt_delay = sp.split_wait;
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
    // `exit` inside with(): another slash holding the SOUL hides this one.
    for (const o of r.all('obj_roaringknight_splitslash')) {
      if (o !== s && o.playerstrike) return;
    }
    if (s.slash) {
      r.drawSelf(s);
    } else {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const ease = easeOut(clamp01(s.timer / 30), 3);
      const spin = (ease * 15 - 15) * s.flip;
      const backing = mergeColor(C.black, STAR_BLUE, 0.5);
      const bs = r.find('obj_roaringknight_boxsplitter_attack');
      const gt = deref(r, bs ? bs.growtangle : 'obj_growtangle');
      const size = lerp(4, 0, ease);
      const length = ease * 180;
      if (gt) drawSprite(g, 'spr_pxwhite10_center', 0, gt.x + s.xoffset, gt.y + s.yoffset, length, size, spin + s.image_angle + s.angleoffset, 1, backing);
      g.restore();
    }
    if (s.playerstrike === 1) {
      r.with('obj_heart', (h) => {
        const xx = r.rng.irandom(2) - 1;
        const yy = r.rng.irandom(2) - 1;
        const fade = remapClamped(45, 55, 1, 0, s.timer);
        drawSprite(g, h.sprite_index, h.image_index, h.x + xx, h.y + yy);
        drawSprite(g, 'spr_rk_slash_heartslice', s.cuty, h.x + xx, h.y + yy, 1, 1, 0, fade);
      });
      r.with('obj_roaringknight_boxsplitter_attack', (b) => {
        b.timer--;
        b.local_turntimer++;
      });
    }
  },
  cleanup(s, r) {
    if (s.slashmarker) r.destroy(s.slashmarker);
  },
});

// --- obj_knight_split_growtangle -----------------------------------------------
defineObject('obj_knight_split_growtangle', {
  parent: 'obj_bulletparent',
  sprite: 'spr_battlebg_0',
  create(s, r) {
    const gt = r.find('obj_growtangle');
    s.image_blend = gt.image_blend;
    s.image_xscale = gt.image_xscale;
    s.image_yscale = gt.image_yscale;
    s.effect = null;
    s.depth = gt.depth + 100;
    s.con = 0;
    s.timer = 0;
    s.distance = 0;
    s.old_distance = 0;
    gt.visible = false;
    s.heart_y = 0;
    s.heart_x = 0;
    s.sprite_index = gt.sprite_index;
    s.split_dist = 50;
    s.slow = 4;
    s.fast = 8;
    s.child_bullet = [null];
    s.count = 0;
    s.flame_index = 0;
    const splitcolor = mergeColor(C.gray, STAR_BLUE, 0.55);
    s.marker = [];
    for (const [i, mx, my, ang] of [[0, s.x + 2, s.y - 1, 180], [1, s.x, s.y + 2, 0]]) {
      const m = r.create(mx, my, 'obj_marker');
      m.sprite_index = 'spr_rk_split_flame_big';
      m.image_speed = 0.5;
      m.image_xscale = 2;
      m.image_yscale = 2;
      m.image_angle = ang;
      m.image_blend = splitcolor;
      m.depth = s.depth + 10;
      s.marker[i] = m;
    }
    s.split = false;
    s.vertical = false;
    s.diagonal = false;
    s.launch_force = 0;
    s.launch_dir = { x: 0, y: 0 };
    s.open_time = 45;
    s.boxgone = false;
    s.max_distance = 70;
    s.split_delay = 0;
    s.vshift = 0;
    s.hshift = 0;
    s.xoffset = 0;
    s.yoffset = 0;
    s.angle = 0;
    s.h_change = 0;
    s.v_change = 0;
    s.update_box = false;
    s.source_surf = null;
    s.box_sprite = null;
    s.half_box_a = null;
    s.half_box_b = null;
    s.difficulty = 0;
    s.split_wait = 5;
    s.split_hold = 30;
    s.init = false;
    s.split_bullet = 'obj_roaringknight_split_bullet';
    s.bullet_count = 13;
    s.bullet_range = 144;
    s.disable_on_close = true;
  },
  // event_user(0): next stage
  user0(s) {
    s.timer = 0;
    s.con++;
  },
  // event_user(1): the box comes back, scarred (its sprite becomes the
  // current split surface).
  user1(s, r) {
    s.boxgone = true;
    const gt = r.find('obj_growtangle');
    if (!gt || gt.customBox) return;
    if (s.source_surf) {
      const sg = s.source_surf.getContext('2d');
      sg.fillStyle = C.black;
      sg.fillRect(0, 169, 2, 1); // ossafe_fill_rectangle(0, 169, 1, 170)
    }
    gt.visible = true;
    gt.x = gt.xstart;
    gt.y = gt.ystart;
    gt.customBox = true;
    if (s.source_surf) {
      const c = canvas(170, 170);
      c.getContext('2d').drawImage(s.source_surf, 0, 0);
      gt.spr_custom_box = registerCustomBox(c);
    }
    gt.growscale = 1;
  },
  step(s, r) {
    const h = r.heart;
    if (!s.init) {
      // "This makes it so the SOUL doesn't get yanked back when the next
      // split happens if the previous split isn't completely done."
      s.splitter_momentum_fix = 1;
      if (s.difficulty === 2) {
        s.split_wait = 4;
        s.split_hold = 26;
      }
      if (s.difficulty === 5) {
        s.max_distance = 172;
        s.split_hold = 50;
        s.bullet_count = 14;
      }
      s.damage = 206;
      if (!r.sideB) {
        if (s.difficulty === 2) s.damage = 155;
        if (s.difficulty === 5) s.damage = 135;
      } else if (s.difficulty === 5) {
        s.damage = 166;
      }
      s.split_wait = 5;
      s.init = true;
    }
    if (s.con === 0) s.con = 1;
    s.timer++;
    s.old_distance = s.distance;
    if (s.con === 1) {
      if (s.timer <= 1) {
        const e = r.create(s.x, s.y, 'obj_knight_split_growtangle_effect');
        e.angle = s.angle;
        e.diagonal = s.diagonal;
        e.xoffset = s.xoffset;
        e.yoffset = s.yoffset;
        e.depth = s.depth - 100;
        e.vertical = s.vertical;
        s.effect = e;
      }
      if (s.timer >= s.split_wait + s.split_delay) {
        if (s.disable_on_close) {
          r.with(s.split_bullet, (b) => {
            lerpvar(r, b, 'image_alpha', 1, 0, 12);
            b.active = 0;
          });
          s.child_bullet = [];
          s.count = 0;
        }
        snd(r, 'snd_knight_boxbreak', 1, 1.1);
        let speed = 0;
        r.user(s, 0);
        if (s.old_distance > 0 && s.splitter_momentum_fix) {
          s.old_distance = 0;
          s.distance = 0;
          snd(r, 'snd_locker');
        }
        if (s.diagonal) {
          const heartdir = pointDirection(s.x + s.xoffset, s.y + s.yoffset, h.x + 10, h.y + 10);
          const ang = s.angle + (s.vertical ? 45 : -45);
          if (Math.abs(angleDifference(ang, heartdir)) < 90) {
            s.heart_x = 1;
            s.heart_y = s.vertical ? -1 : 1;
          } else {
            s.heart_x = -1;
            s.heart_y = s.vertical ? 1 : -1;
          }
        } else {
          s.heart_x = (h.x + 10 < s.x + s.xoffset) ? -1 : 1;
          s.heart_y = (h.y + 10 < s.y + s.yoffset) ? -1 : 1;
        }
        if (s.split_delay > 0) snd(r, 'snd_chargeshot_fire', 1, 0.5);
        snd(r, 'snd_chargeshot_fire');
        s.split_delay = 0;
        const range = s.bullet_range;
        let total = s.bullet_count;
        let odd = false;
        if (s.bullet_count % 2 === 1) {
          odd = true;
          total += 1;
        }
        let flip = r.rng.choose(true, false);
        const trueangle = s.vertical ? s.angle + 90 : s.angle;
        const xrange = lengthdirX(range, trueangle);
        let yrange = lengthdirY(range, trueangle);
        const xshift = xrange / (total / 2 - 1);
        let yshift = yrange / (total / 2 - 1);
        let xstart = s.x - xrange / 2;
        let ystart = s.y - yrange / 2;
        let weight = 0;
        let direction = 0;
        let waves = 1;
        let wave = 0;
        let ytype = 0;
        if (s.difficulty === 5) {
          ytype = 1;
          waves = 2;
          yrange += 19.5;
          yshift += 3.25;
        }
        for (let w = 0; w < waves; w++) {
          const bulletoffset = s.bullet_count * wave;
          xstart = s.x - xrange / 2;
          ystart = s.y - yrange / 2;
          s.count = bulletoffset;
          for (let i = 0; i < s.bullet_count; i++) {
            if (!s.diagonal && i === total / 2) {
              xstart = s.x - xrange / 2;
              ystart = s.y - yrange / 2;
              if (odd) {
                xstart += xshift / 2;
                ystart += yshift / 2;
              }
              weight = 0;
              flip = !flip;
            }
            if (weight === 0) weight = r.rng.choose(-2, -1, 1, 2);
            speed = inverseLerp(-1, 1, sign(-weight));
            let b;
            if (s.diagonal) {
              b = r.create(s.x, s.y, s.split_bullet);
            } else if (ytype === 0) {
              b = r.create(xstart, ystart, s.split_bullet);
            } else {
              const height = gtMaxy(r) - gtMiny(r) - 8;
              const heightdif = height / Math.floor(s.bullet_count / 2);
              const bulY = i % (s.bullet_count / 2);
              const yoff = bulY * heightdif;
              const bY = gtMiny(r) + 15 + yoff;
              b = r.create(xstart, bY, s.split_bullet);
            }
            b.image_speed = 0.5;
            b.depth = s.depth + 1;
            b.image_xscale = 2;
            b.image_yscale = 2;
            b.active = 0;
            b.speed = 0;
            let tsp = [5, 2.85];
            if (r.sideB) {
              b.speed = 0.5;
              tsp = [5, 3.35];
            }
            if (waves === 1) {
              b.friction = speed === 1 ? -0.3 : -0.15;
              const topspeed = speed === 1 ? tsp[0] : tsp[1];
              b.top_speed = topspeed + r.rng.range(-0.12, 0.12);
            } else if (waves >= 2) {
              let div = speed === 1 ? 0 : 1;
              const maxwave = waves * 2;
              div += wave * 2;
              const max = 10;
              const spd = max - (max / maxwave) * div;
              const topspeed = spd;
              b.friction = 0;
              b.top_speed = topspeed;
              b.depth = s.depth - 1;
              lerpvar(r, b, 'speed', 0, topspeed, 5);
              lerpvar(r, b, 'friction', 0, -0.36, 57);
              if (spd === 0) b.x = -9999;
            }
            if (s.diagonal) direction += 360 / s.bullet_count;
            else if (s.vertical) direction = flip ? 180 : 0;
            else direction = flip ? 90 : -90;
            b.direction = direction;
            b.image_angle = direction;
            bulletInherit(s, b);
            b.grazed = -1;
            s.child_bullet[s.count] = b;
            s.count++;
            if (Math.abs(weight) === 1) weight = r.rng.choose(1, 2) * sign(-weight);
            else weight = movetowards(weight, 0, 1);
            xstart += xshift;
            ystart += yshift;
          }
          wave++;
        }
      }
    }
    let hold = s.diagonal ? s.split_hold + 2 : s.split_hold;
    hold = s.diagonal ? s.split_hold + 2 : s.split_hold;
    if (s.con === 2) {
      s.split = true;
      if (s.timer === 7) {
        for (let i = 0; i < s.count; i++) {
          const b = s.child_bullet[i];
          if (b && !b.dead) {
            b.depth = s.depth - 10;
            b.active = 1;
            b.grazed = 0;
          }
        }
      }
      if (s.timer <= hold / 2) {
        s.distance = easeOut(s.timer / (s.split_hold / 2), 3) * s.max_distance;
        if (s.diagonal) {
          h.x += (s.distance - s.old_distance) * s.heart_x * 1;
          h.y += (s.distance - s.old_distance) * s.heart_y * 1;
        } else if (s.vertical) {
          h.x += (s.distance - s.old_distance) * s.heart_x * 1.25;
        } else {
          h.y += (s.distance - s.old_distance) * s.heart_y * 1.25;
        }
      } else {
        r.user(s, 0);
      }
    }
    if (s.con === 3) {
      s.distance = s.max_distance - easeIn(s.timer / (s.split_hold / 2), 3) * s.max_distance;
      if (s.timer >= hold / 2) {
        if (s.vertical || s.diagonal) s.vshift = r.rng.irange(-3, 3);
        else s.hshift = r.rng.irange(-3, 3);
        if (s.diagonal) s.hshift = s.vshift;
        r.user(s, 0);
      }
    }
    if (s.con === 4) {
      s.distance = movetowards(s.distance, 0, 12);
      if (s.distance === 0) {
        s.con = -1;
        s.split = false;
        if (s.difficulty === 3) {
          if (s.split_wait > 3) s.split_wait--;
          if (s.split_hold > 26) s.split_hold -= 2;
        } else {
          if (s.split_wait > 5) s.split_wait--;
          if (s.split_hold > 30) s.split_hold -= 2;
        }
        snd(r, 'snd_locker');
      }
    }
    const dist = gmlRound(s.distance);
    let fwidth = 2;
    const [m0, m1] = s.marker;
    if (s.diagonal) {
      fwidth = Math.sqrt(7);
      const sq = Math.sqrt(0.5) * dist;
      m0.image_xscale = fwidth;
      m1.image_xscale = fwidth;
      if (s.vertical) {
        m0.image_angle = -45 + s.angle;
        m1.image_angle = 135 + s.angle;
        m0.x = s.x - sq - 1 + s.xoffset;
        m1.x = s.x + sq + 3 + s.xoffset;
        m1.y = s.y - sq - 1 + s.yoffset;
        m0.y = s.y + sq + 3 + s.yoffset;
      } else {
        m0.image_angle = 225 + s.angle;
        m1.image_angle = 45 + s.angle;
        m0.x = s.x - sq - 1 + s.xoffset;
        m1.x = s.x + sq + 3 + s.xoffset;
        m0.y = s.y - sq - 1 + s.yoffset;
        m1.y = s.y + sq + 3 + s.yoffset;
      }
    } else if (s.vertical) {
      m0.image_xscale = fwidth;
      m1.image_xscale = fwidth;
      m0.image_angle = -90 + s.angle;
      m1.image_angle = 90 + s.angle;
      m0.x = s.x - dist - 1 + s.xoffset;
      m1.x = s.x + dist + 3 + s.xoffset;
      m0.y = s.y - 1 + s.yoffset;
      m1.y = s.y + 3 + s.yoffset;
    } else {
      m0.image_xscale = fwidth;
      m1.image_xscale = fwidth;
      m0.image_angle = 180 + s.angle;
      m1.image_angle = 0 + s.angle;
      m0.y = s.y - dist - 1 + s.yoffset;
      m1.y = s.y + dist + 3 + s.yoffset;
      m0.x = s.x - 1 + s.xoffset;
      m1.x = s.x + 3 + s.xoffset;
    }
    const gt = r.find('obj_growtangle');
    if (gt) {
      if (s.distance > 0) gt.x = -9999;
      else gt.x = gt.xstart;
    }
  },
  // End Step: keeps the SOUL inside the (split) box.
  endStep(s, r) {
    const h = r.heart;
    const gt = r.find('obj_growtangle');
    if (!h || !gt) return;
    let dist = gmlRound(s.distance);
    if (s.con === 0) dist = 0;
    let sw = s.vertical ? dist : 0;
    let sh = s.vertical ? 0 : dist;
    if (s.diagonal) {
      sw = Math.sqrt(0.5) * dist;
      sh = Math.sqrt(0.5) * dist;
    }
    const tl = { x: gt.xstart - 70 - sw, y: gt.ystart - 70 - sh };
    const br = { x: gt.xstart + 52 + sw, y: gt.ystart + 52 + sh };
    const distChange = Math.sqrt(0.5) * (dist - gmlRound(s.old_distance));
    let heartStart;
    if (s.diagonal && distChange !== 0) heartStart = { x: h.x, y: h.y };
    if (h.x < tl.x) h.x = tl.x;
    if (h.x > br.x) h.x = br.x;
    if (h.y < tl.y) h.y = tl.y;
    if (h.y > br.y) h.y = br.y;
    if (s.diagonal && distChange !== 0) {
      const hc = heartStart; // the same struct, as in the original
      hc.x = clamp(h.x - heartStart.x, -Math.abs(distChange), Math.abs(distChange));
      hc.y = clamp(h.y - heartStart.y, -Math.abs(distChange), Math.abs(distChange));
      if (hc.x !== 0) {
        if (!s.vertical) h.y += hc.x;
        else h.y -= hc.x;
      }
      if (hc.y !== 0) {
        if (!s.vertical) h.x += hc.y;
        else h.x -= hc.y;
      }
    }
    h.x = gmlRound(h.x);
    h.y = gmlRound(h.y);
  },
  draw(s, r, g) {
    let splid = s.vertical ? gmlRound(s.distance) : 0;
    let dist = s.vertical ? 0 : gmlRound(s.distance);
    let angle = s.angle + (s.vertical ? 90 : 0);
    if (s.diagonal) {
      splid = Math.sqrt(0.5) * s.distance;
      dist = splid;
      angle += 45;
    }
    const xx = s.distance > 0 ? r.rng.irange(-1, 1) : 0;
    const yy = s.distance > 0 ? r.rng.irange(-1, 1) : 0;
    const xx2 = s.distance > 0 ? r.rng.irange(-1, 1) : 0;
    const yy2 = s.distance > 0 ? r.rng.irange(-1, 1) : 0;
    if (!s.source_surf) {
      s.source_surf = canvas(170, 170);
      const sg = s.source_surf.getContext('2d');
      drawSprite(sg, s.sprite_index, 1, 85, 85, 2, 2, 0, 1);
      drawSprite(sg, s.sprite_index, 0, 85, 85, 2, 2, 0, 1);
      s.half_box_a = canvas(170, 170);
      s.half_box_b = canvas(170, 170);
    }
    const src = s.source_surf;
    if (s.distance === 0) {
      g.drawImage(tintCanvas(src, s.image_blend), s.x - 85, s.y - 85);
      s.update_box = true;
    }
    if (s.distance !== 0 && s.update_box) {
      const xmul = lengthdirX(1, angle);
      const ymul = lengthdirY(1, angle);
      const xchange = xmul * 400;
      const ychange = ymul * 400;
      const xend = s.vertical ? 400 : 0;
      const yend = s.vertical ? 0 : 400;
      const cx = 85 + s.xoffset;
      const cy = 85 + s.yoffset;
      let xnudge = 0;
      let ynudge = 0;
      if (s.vertical) xnudge = 1;
      else ynudge = 1;
      // bm_subtract with a white triangle: erases one side of the cut.
      const half = (dst, tri) => {
        const dg = dst.getContext('2d');
        dg.clearRect(0, 0, 170, 170);
        dg.drawImage(src, 0, 0);
        const img = dg.getImageData(0, 0, 170, 170);
        const d = img.data;
        rasterPolygon(170, 170, tri, (k) => { d[k * 4 + 3] = 0; d[k * 4] = 0; d[k * 4 + 1] = 0; d[k * 4 + 2] = 0; });
        dg.putImageData(img, 0, 0);
        dst.version++;
      };
      half(s.half_box_a, [[cx - xchange, cy - ychange], [cx + xchange, cy + ychange], [cx + xend, cy + yend]]);
      half(s.half_box_b, [[cx - xchange - xnudge, cy - ychange - ynudge], [cx + xchange - xnudge, cy + ychange - ynudge], [cx - xend, cy - yend]]);
      const change = r.rng.choose(-2, -1, 1, 2);
      let deviation;
      if (s.vertical) {
        deviation = change - s.v_change;
        s.v_change = change;
      } else {
        deviation = change - s.h_change;
        s.h_change = change;
      }
      const sg = src.getContext('2d');
      sg.clearRect(0, 0, 170, 170);
      sg.drawImage(s.half_box_a, -xmul * deviation, -ymul * deviation);
      sg.drawImage(s.half_box_b, xmul * deviation, ymul * deviation);
      // A dark scar along the cut (blend dest_alpha, zero: only on the box).
      const grey = mergeColor(C.black, C.white, 0.25);
      const gv = parseInt(grey.slice(1, 3), 16);
      const ad = 85 + Math.abs(deviation);
      const img = sg.getImageData(0, 0, 170, 170);
      const d = img.data;
      rasterLine(170, 170, cx - xmul * ad, cy - ymul * ad, cx + xmul * ad, cy + ymul * ad, (k) => {
        const a = d[k * 4 + 3] / 255;
        d[k * 4] = gv * a; d[k * 4 + 1] = gv * a; d[k * 4 + 2] = gv * a;
      });
      sg.putImageData(img, 0, 0);
      src.version++;
      s.update_box = false;
    }
    if (s.distance > 0) {
      const a = tintCanvas(s.half_box_a, s.image_blend);
      const b = tintCanvas(s.half_box_b, s.image_blend);
      if (s.diagonal && s.vertical) {
        g.drawImage(a, s.x - splid - 85 + xx, s.y + dist - 85 + yy);
        g.drawImage(b, s.x + splid - 85 + xx2, s.y - dist - 85 + yy2);
      } else {
        g.drawImage(a, s.x - splid - 85 + xx, s.y - dist - 85 + yy);
        g.drawImage(b, s.x + splid - 85 + xx2, s.y + dist - 85 + yy2);
      }
    }
    if (s.con > 0) {
      if (gmlRound(s.distance) === 0) {
        if (s.vertical) drawSprite(g, 'spr_whitepixel', 0, s.x + s.xoffset, s.y - 74, dist * 2, splid * 2, s.angle, 1);
        else drawSprite(g, 'spr_whitepixel', 0, s.x - 74, s.y + s.yoffset, splid * 2, dist * 2, s.angle, 1);
      }
    }
    s.flame_index += 0.5;
  },
  cleanup(s, r) {
    r.user(s, 1);
    r.destroy(s.marker[0]);
    r.destroy(s.marker[1]);
    s.source_surf = null;
    s.half_box_a = null;
    s.half_box_b = null;
  },
});

// The scarred box becomes obj_growtangle's custom sprite (origin 85, 85).
let scarId = 0;
function registerCustomBox(c) {
  const name = `__split_box${scarId++}`;
  registerSpriteImport(name, c);
  return name;
}
function registerSpriteImport(name, c) {
  registerSprite(name, { img: c, w: 170, h: 170, ox: 85, oy: 85 });
}

// --- obj_knight_split_growtangle_effect -------------------------------------------
// The flash of the cut: the box's halves slide apart and the screen tears.
defineObject('obj_knight_split_growtangle_effect', {
  sprite: 'spr_battlebg_0',
  create(s, r) {
    const gt = r.find('obj_growtangle');
    s.timer = 0;
    s.image_blend = gt.image_blend;
    s.image_xscale = gt.image_xscale;
    s.image_yscale = gt.image_yscale;
    s.surf = null;
    s.vertical = false;
    s.angle = 0;
    s.xmul = 1;
    s.ymul = 1;
    s.diagonal = false;
    s.xoffset = 0;
    s.yoffset = 0;
  },
  draw(s, r, g) {
    if (!s.surf) {
      // surface_copy(surf, 0, 0, application_surface): what's drawn so far.
      s.surf = canvas(640, 480);
      s.surf.getContext('2d').drawImage(g.canvas, 0, 0);
      s.xmul = lengthdirX(1, s.angle);
      s.ymul = lengthdirY(1, s.angle);
    }
    s.timer++;
    const fade = (10 - s.timer) / 10;
    const htimer = (s.vertical ? 0 : s.timer) * s.xmul;
    const vtimer = (s.vertical ? s.timer : 0) * s.ymul;
    let splitwidth = s.sprite_width;
    let splitheight = s.sprite_height;
    let splitleft = 0;
    let splittop = 0;
    if (s.vertical) {
      splitleft = s.sprite_width / 2;
      splitwidth /= 2;
    } else {
      splittop = s.sprite_height / 2;
      splitheight /= 2;
    }
    const part = (left, top, x, y, alpha) => partExtRot(g, s.sprite_index, 0, left, top, splitwidth, splitheight, x, y, s.image_xscale, s.image_yscale, 0, s.image_blend, alpha);
    part(0, 0, s.x - htimer * 8, s.y - vtimer * 8, clamp01(fade));
    part(0, 0, s.x - htimer * 6, s.y - vtimer * 6, clamp01(fade));
    part(0, 0, s.x - htimer * 4, s.y - vtimer * 4, fade);
    part(splitleft, splittop, s.x + htimer * 8, s.y + vtimer * 8, clamp01(fade));
    part(splitleft, splittop, s.x + htimer * 6, s.y + vtimer * 6, clamp01(fade));
    part(splitleft, splittop, s.x + htimer * 4, s.y + vtimer * 4, fade);
    const camx = r.camera.x;
    const camy = r.camera.y;
    const sx = s.x - camx;
    const sy = s.y - camy;
    const surfPart = (left, top, w, h, x, y, alpha) => {
      if (!(alpha > 0) || w <= 0 || h <= 0) return;
      g.save();
      g.globalAlpha = Math.min(1, alpha);
      g.drawImage(s.surf, left, top, w, h, x, y, w, h);
      g.restore();
    };
    if (s.vertical) {
      surfPart(0, 0, sx, 480, camx, camy - s.timer * 8, fade / 2);
      surfPart(sx, 0, 640 - sx, 480, s.x, camy + s.timer * 8, fade / 2);
    } else {
      surfPart(0, 0, 640, sy, camx - s.timer * 8, camy, fade / 2);
      surfPart(0, sy, 640, 480 - sy, camx + s.timer * 8, s.y, fade / 2);
    }
    let ang = s.angle;
    if (s.vertical) ang += 90;
    if (s.diagonal) ang += 45;
    drawSprite(g, 'spr_pxwhite10_center', 0, s.x + s.xoffset, s.y + s.yoffset, 50, fade, ang, 1);
    drawSprite(g, 'spr_pxwhite10_center', 0, s.x + s.xoffset, s.y + s.yoffset, 50, fade * 1.4, ang, 0.5);
    if (s.timer === 10) r.destroy(s);
  },
  cleanup(s) { s.surf = null; },
});

// draw_sprite_part_ext_rot (no rotation is used here).
export function partExtRot(g, spr, sub, left, top, w, h, x, y, xs, ys, rot, col, alpha) {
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
  drawSpritePart(g, spr, sub, left, top, w / xs - left, h / ys - top, px, py, xs, ys, col, alpha);
}

// --- obj_roaringknight_split_bullet ------------------------------------------------
defineObject('obj_roaringknight_split_bullet', {
  parent: 'obj_regularbullet',
  sprite: 'spr_roaringknight_tooth',
  create(s, r) {
    r.inherited(s, 'create');
    s.element = 5;
    s.speed_mult = 0;
    s.top_speed = 0;
    s.image_xscale = 1;
    s.image_yscale = 1;
    s.active = 0;
    s.destroy_on_hit = false; // (sic: destroyonhit stays 1)
    s.grazepoints = 0;
    s.turn_timer = 0;
    s.turn_dir = 0;
    s.grazed = 1;
    s.turn_start = false;
    s.distance = 0;
    s.anim_timer = 0;
    s.coltimer = 0;
    s.fade_over = false;
    s.image_speed = 0;
  },
  step(s, r) {
    r.inherited(s, 'step');
    if (s.dead) return;
    s.grazepoints = 3;
    if (s.speed_mult < 1) {
      s.speed_mult += 0.2;
      if (!s.active && s.speed_mult >= 0.1) s.active = 1;
      s.speed = s.speed_mult * s.top_speed;
    }
    s.coltimer += 1;
    s.image_xscale = 1;
    s.image_yscale = 1;
    if (s.image_xscale !== 1) s.image_xscale = movetowards(s.image_xscale, 1, 0.1);
    if (s.image_yscale !== 1) s.image_yscale = movetowards(s.image_yscale, 1, 0.1);
    s.distance += s.speed;
  },
  draw(s, r) {
    const sp = getSprite(s.sprite_index);
    const n = sp ? sp.frames : 1;
    s.image_index = Math.floor(easeIn(s.anim_timer, 2) * n);
    if (s.anim_timer < 1) s.anim_timer += 0.1;
    if (s.fade_over === false) {
      if (r.exists('obj_roaringknight_quickslash_attack')) s.image_blend = mergeColor(swordColorNow(r), C.white, s.coltimer / 40);
      else s.image_blend = mergeColor(STAR_BLUE, C.white, s.coltimer / 30);
    }
    if (s.image_blend === C.white) s.fade_over = true;
    if (s.fade_over === true) s.image_blend = C.white;
    drawSprite(r.g2d, s.sprite_index, s.image_index, s.x, s.y,
      s.image_xscale + r.rng.range(-0.1, 0.1), s.image_yscale + r.rng.range(-0.1, 0.1), s.image_angle, s.image_alpha, s.image_blend);
  },
});

const swordColorNow = (r) => swordColor(r.swordType || 0);
