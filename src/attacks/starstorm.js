import { gmlRound } from '../core/gml.js';
// Starstorm (obj_dbulletcontroller type 98) with obj_knight_pointing_cone,
// obj_knight_pointing_star and obj_knight_pointing_starchild, ported from
// the Kaizo Roaring Knight v3.0 code. All difficulties are transcribed so
// Starstorm 2/3/4 reuse this file; Starstorm 1 is difficulty 1.

import { defineObject } from '../gml/runtime.js';
import { bulletInit, preciseHit, afterimage, drawBeam, drawOutline } from '../gml/base.js';
import { registerControllerType } from '../gml/controller.js';
import {
  movetowards, easeIn, easeOut, clamp01, loopExt, pingpong, remap, rotateTowards, angleLerp, mergeColor, swordColor, C,
} from '../gml/helpers.js';
import { pointDirection, angleDifference, lengthdirX, lengthdirY, lerp } from '../core/gml.js';
import { drawSprite, getSprite } from '../core/assets.js';

// scr_childbullet: copy the parent's bullet stats onto a new bullet.
function childBullet(r, parent, x, y, obj) {
  const c = r.create(x, y, obj);
  if (parent.damage !== -1) c.damage = parent.damage;
  if (parent.grazepoints !== -1) c.grazepoints = parent.grazepoints;
  if (parent.timepoints !== -1) c.timepoints = parent.timepoints;
  if (parent.inv !== -1) c.inv = parent.inv;
  if (parent.target !== -1) c.target = parent.target;
  if (parent.grazed !== -1) c.grazed = parent.grazed;
  if (parent.grazetimer !== -1) c.grazetimer = parent.grazetimer;
  c.element = parent.element;
  return c;
}

// --- controller type 98 ----------------------------------------------------
registerControllerType(98, (s, r) => {
  const sideb = r.sideB;
  const altstars = s.difficulty === 3.3 ? 1 : 0;
  const stars23edit = 1;
  if (s.init === 1) {
    s.stimer = -1;
    s.init = 2;
    r.create(r.heart.x, r.heart.y, 'obj_heart_follower');
    s.bulletmaker = r.create(s.x, s.y, 'obj_knight_pointing_cone');
    s.btimer = 0;
    s.lastbt = 0;
    s.bulletmaker.difficulty = s.difficulty;
    s.endtimer = 120;
    s.starid = 0;
    if (s.difficulty >= 2 && s.difficulty !== 3.2 && s.difficulty !== 3.3) {
      r.g.turntimer += 90;
      s.endtimer += 90;
    }
    s.bulletmaker.endtimer = s.endtimer;
    s.delay = 0;
    s.subdelay = 0;
    r.g.turntimer += 30;
    if (s.difficulty === 0) s.side = r.rng.choose(-1, 1);
  } else if (s.init >= 3) {
    return;
  }
  if (r.g.turntimer <= s.endtimer + 1) {
    s.init = 3;
  } else if ((s.made !== 0 && s.btimer >= 4) || s.btimer >= 33) {
    if (s.difficulty === 2) s.side = r.rng.choose(0, 66, -66);
    s.starid++;
    let starexp = 0;
    if (stars23edit && Math.floor(s.difficulty) === 3) {
      if (!sideb) { if (s.starid % 2 >= 1) starexp = 1; } else if (s.starid % 3 >= 1) starexp = 1;
    }
    if (s.difficulty === 1 || s.difficulty === 3.3 || s.difficulty === 0.17) starexp = 1;
    if (altstars) starexp = 1;
    const bm = s.bulletmaker;
    const d = childBullet(r, s, bm.x + 22, bm.y + 56, 'obj_knight_pointing_star');
    d.difficulty = s.difficulty;
    d.side = s.side;
    d.starry = starexp;
    if (!altstars) {
      if (s.made === 0) {
        s.size = r.rng.range(0.5, 1);
        s.special = r.rng.range(-0.5, 0.5);
      } else {
        s.special += 0.5;
        s.special += 0.5 + Math.sin(r.rng.random(1)) * 0.3;
        s.special %= 1;
        s.special -= 0.5;
        s.size += 0.5 + Math.sin(s.made) * 0.5;
        s.size %= 1;
      }
      let dir = 180 + s.special * bm.angle;
      if (s.size <= 0.1) {
        const heartdir = pointDirection(bm.x + 22, bm.y + 56, r.heart.x + 10, r.heart.y + 10);
        if (Math.abs(angleDifference(heartdir, dir)) < 20) {
          if (dir < heartdir) dir = heartdir - 20 + angleDifference(heartdir, dir);
          else dir = heartdir + 20 + angleDifference(heartdir, dir);
          dir = loopExt(dir, 180 - bm.angle, 180 + bm.angle);
        }
      }
      d.direction = dir;
      if (stars23edit && Math.floor(s.difficulty) === 3) {
        d.speed = lerp(12, 7, s.size);
        d.grow_Speed = lerp(0.3, 0.38, s.size);
        d.growspeed = 0.028;
      } else {
        d.speed = lerp(10, 5, s.size);
        d.grow_Speed = lerp(0.1, 0.25, s.size);
      }
      s.made++;
      s.btimer = 0;
      if (s.difficulty === 3.3) s.btimer = -1;
      if (stars23edit && Math.floor(s.difficulty) === 3) {
        if (s.difficulty === 3.1) s.btimer = sideb ? 0 : 1 - s.lastbt;
        else s.btimer = 1;
      }
    } else {
      if (s.made === 0) {
        s.size = 0.77;
        s.special = 0;
        s.mytimer = 1;
        s.myspeed = 12;
        s.stdir = r.rng.choose([-30, -15, 0, 15, 30, -22.5, -7.5, 7.5, 22.5], [30, 15, 0, -15, -30, 22.5, 7.5, -7.5, -22.5]);
        s.myinc = s.size;
      }
      const idx = s.special % s.stdir.length;
      const vari = ((Math.floor(s.made / 9) * 4) % 10) - 5;
      d.direction = 180 + s.stdir[idx] + vari;
      s.special++;
      d.speed = lerp(s.myspeed, 8, s.myinc);
      d.grow_Speed = lerp(0.1, 0.25, s.myinc);
      s.made++;
      s.btimer = s.mytimer;
    }
    if (s.made > 0 && s.stimer === -1) s.stimer = 4;
  }
  // while the stars come out: a low star drop every 4 frames
  if (s.init === 2 && s.stimer >= 0) {
    s.stimer++;
    if (s.stimer >= 4) {
      r.snd.play('snd_stardrop', 0.5, 0.5); // snd_play_pitch(0.5) + snd_volume(0.5)
      s.stimer = 0;
    }
  }
});

// --- obj_knight_pointing_cone ---------------------------------------------
// The Knight pointing at the box, with a cone of light full of stars.
defineObject('obj_knight_pointing_cone', {
  parent: 'obj_bulletparent',
  sprite: 'spr_roaringknight_point_ol',
  create(s, r) {
    s.angle = 0;
    s.target_angle = 60;
    s.bg_x = 0;
    s.lines_x = 0;
    s.tween = 0;
    s.ease = 0;
    s.angle_lerp = 0;
    s.image_xscale = 2;
    s.image_yscale = 2;
    s.image_speed = 0;
    if (r.knight) {
      r.knight.visible = false;
      s.aetimer = r.knight.aetimer;
    } else s.aetimer = 0;
    s.con = 0;
    s.difficulty = 0;
    s.yoff = r.rng.irandom(60) + 2;
    s.timer = 0;
    s.fake_gt = r.create(s.x, s.y, 'obj_fake_gt');
    s.gt_x = r.find('obj_growtangle').x;
    s.knockback = 0;
    s.star_flicker = 0;
    s.draw_angle = 0;
    s.afterimage_spread = 0;
    s.timerb = 0;
    s.endtimer = 120;
  },
  step(s, r) {
    const gt = r.find('obj_growtangle');
    s.timerb++;
    if (s.timerb === 3) {
      r.snd.play('snd_knight_drawpower', 1, 1.3);
      r.snd.play('snd_knight_drawpower', 1, 1.3);
      r.snd.play('snd_knight_drawpower', 1, 1.3);
    }
    if (s.timerb === 120) {
      const a = 2;
      const b = 0.7;
      r.snd.play('snd_knight_star_explosion_close', a, b);
      r.snd.play('snd_knight_star_explosion_close', a, b);
      r.snd.play('snd_knight_star_explosion_close', a, b);
    }
    if (s.con === 4) {
      s.x = lerp(s.x, r.knight.x, 0.15);
      s.y = lerp(s.y, r.knight.y, 0.15);
      if (s.tween === 0) {
        s.con = 5;
        r.knight.visible = true;
        r.knight.aetimer = s.aetimer;
      }
    } else if (s.tween < 1) {
      s.tween = movetowards(s.tween, 1, 0.05);
      const e = easeOut(s.tween, 4);
      s.x = lerp(s.xstart, gt.x + 115, e);
      s.y = lerp(s.ystart, gt.y - 56, e);
    }
    if (s.con < 2) return;
    if (r.g.turntimer <= s.endtimer) {
      if (s.angle_lerp === 1) {
        const list = [];
        r.with('obj_knight_pointing_star', (st) => {
          if (st.starry === 1) { list.push(st); st.con = 1; } else st.stay = 1;
        });
        list.forEach((st, i) => {
          st.timer = -i;
          if (i % 2 === 1) st.playSound = false;
        });
        s.knockback = 10;
      }
      if (s.angle_lerp === 0 && s.con < 3) {
        s.timer = 10;
        s.con = 3;
        s.yoff = 120 + r.rng.irange(-60, 60);
      }
      s.angle_lerp = movetowards(s.angle_lerp, 0, 0.1);
      s.angle = lerp(0, s.target_angle, easeIn(s.angle_lerp, 6));
    } else if (s.angle < s.target_angle) {
      s.angle_lerp = movetowards(s.angle_lerp, 1, 0.025);
      s.angle = lerp(0, s.target_angle, easeOut(s.angle_lerp, 6));
    } else {
      s.x += 0.25;
    }
    const fg = s.fake_gt;
    if (s.knockback !== 0) {
      const kb = easeIn(s.knockback / 10, 5) * 10;
      s.gt_x -= kb;
      s.knockback = movetowards(s.knockback, 0, 0.5);
      fg.xoffset = r.rng.range(-1, 1) * (kb / 10);
      fg.yoffset = r.rng.range(-1, 1) * (kb / 10);
    } else {
      s.gt_x -= s.angle / s.target_angle / 2;
      fg.xoffset = r.rng.range(-1, 1) * (s.angle / s.target_angle);
      fg.yoffset = r.rng.range(-1, 1) * (s.angle / s.target_angle);
    }
    gt.x = gmlRound(s.gt_x);
    // obj_heart.x = min(obj_heart.x, gt_maxx() - 22)
    const h = r.find('obj_heart');
    if (h) h.x = Math.min(h.x, gt.x + gt.sprite_width / 2 - 22);
  },
  cleanup(s, r) {
    if (r.knight && !r.knight.visible) {
      r.knight.visible = true;
      r.knight.aetimer = s.aetimer;
    }
  },
  draw(s, r, g) { drawCone(s, r, g); },
});

// Offscreen canvases for the cone of light (`surf`) and its stars
// (`starsurf`), both 640x480 in view coordinates like the game's surfaces.
let coneCanvas = null;
let starCanvas = null;
function surfaces() {
  if (!coneCanvas) {
    coneCanvas = document.createElement('canvas');
    coneCanvas.width = 640; coneCanvas.height = 480;
    starCanvas = document.createElement('canvas');
    starCanvas.width = 640; starCanvas.height = 480;
  }
  return [coneCanvas, starCanvas];
}

// draw_sprite_part_ext(spr_knight_bullet_flow, 2, left, top, width, 1,
// x, y, 2, 2, c_gray, alpha) with bm_add: one row of the flow sprite,
// clipped to the sprite like GameMaker does.
function flowLine(g, left, top, width, x, y, alpha) {
  const sp = getSprite('spr_knight_bullet_flow');
  if (!sp || alpha <= 0) return;
  let l = left;
  let w = width;
  let dx = x;
  const t = Math.floor(top);
  if (t < 0 || t >= sp.h) return;
  if (l < 0) { w += l; dx -= l * 2; l = 0; }
  w = Math.min(w, sp.w - l);
  if (w <= 0) return;
  g.save();
  g.globalAlpha *= alpha;
  g.globalCompositeOperation = 'lighter';
  g.filter = 'brightness(0.5)'; // c_gray
  g.drawImage(sp.img, 2 * sp.w + l, t, w, 1, dx, y, w * 2, 2);
  g.restore();
}

function drawCone(s, r, g) {
  if (s.con >= 3) {
    if (s.image_index === s.image_number - 1) s.image_index--;
    else if (s.image_index > 0) s.image_index -= 0.25;
  } else if (s.image_index < s.image_number - 1) s.image_index += 0.5;
  if (s.con < 5) r.drawSelf(s);
  s.aetimer++;
  if (s.con <= 4 && s.aetimer % 4 === 0) {
    const ai = afterimage(r, s);
    ai.image_alpha = 0.6;
    ai.fadeSpeed = 0.02;
    ai.speed = 2 + s.afterimage_spread / 30;
    ai.direction = (Math.sin(s.aetimer) * s.angle) / 2;
    ai.depth = r.knight.depth + 1;
    if (s.con === 4) s.afterimage_spread = movetowards(s.afterimage_spread, 0, 20);
    if (s.con >= 1) s.afterimage_spread++;
  }
  if (s.con >= 4) return;

  const camx = r.camera.x;
  const camy = r.camera.y;
  const width = (s.x + 22 - camx) / 2; // screenx(x + 22) / 2
  if (s.con <= 1) {
    if (s.con === 0) s.con = 1;
    if (s.timer < 28) {
      flowLine(g, s.timer, s.timer * 4 + s.yoff - 2, width, camx, s.y + 54, 1);
      flowLine(g, s.timer, s.timer * 4 + s.yoff - 2, width, camx, s.y + 54, 1);
      if (s.timer % 2 === 0) flowLine(g, s.timer * 2, s.timer * 4 + s.yoff, width, camx, s.y + 54, 1);
      flowLine(g, s.timer * 2, s.timer * 4 + s.yoff, width, camx, s.y + 54, 1);
    } else {
      // ossafe_fill_rectangle(camerax(), y + 54, x + 22, y + 56)
      g.fillStyle = '#ffffff';
      g.fillRect(camx, s.y + 54, s.x + 22 - camx + 1, 3);
    }
    s.timer++;
    if (s.timer >= 30) {
      r.snd.play('snd_rocket_long', 1, 0.6); // snd_play_pitch
      s.con = 2;
    }
    return;
  }
  if (s.con === 3 && s.timer > 0) {
    const t = 10 - s.timer;
    const a = s.timer / 10;
    flowLine(g, t * 2, s.yoff - t * 4, width, camx, s.y + 54, a);
    flowLine(g, t * 2, s.yoff + t * 4, width, camx, s.y + 54, a);
    flowLine(g, t * 2, s.yoff - t * 4, width, camx, s.y + 54, a);
    flowLine(g, t * 2, s.yoff + t * 4, width, camx, s.y + 54, a);
    s.timer--;
    if (s.timer === 0) s.con = 4;
    return;
  }

  // --- surf: the cone, filled with the scrolling star field -------------
  const [c, sc] = surfaces();
  const cg = c.getContext('2d');
  cg.imageSmoothingEnabled = false;
  cg.globalCompositeOperation = 'source-over';
  cg.globalAlpha = 1;
  cg.clearRect(0, 0, 640, 480);
  s.draw_angle = 1 - s.draw_angle;
  const ang = s.angle > 0 ? s.angle + s.draw_angle : 0;
  const xl = lengthdirX(600, 180 + ang / 2);
  const yt = lengthdirY(600, 180 - ang / 2);
  const yb = lengthdirY(600, 180 + ang / 2);
  const tx = s.x + 22 - camx;
  const ty = s.y - camy;
  // pr_trianglelist with 4 vertices: one triangle (v0, v1, v2); v3 is unused.
  cg.beginPath();
  cg.moveTo(tx + xl, ty + 56 + yt);
  cg.lineTo(tx, ty + 56);
  cg.lineTo(tx + xl, ty + 58 + yb);
  cg.closePath();
  cg.fillStyle = mergeColor(C.white, C.black, s.angle / s.target_angle);
  cg.fill();
  // Alpha test + (src_alpha, one): the backgrounds add onto the cone and
  // stay inside it.
  cg.save();
  cg.globalCompositeOperation = 'lighter';
  cg.beginPath();
  cg.moveTo(tx + xl, ty + 56 + yt);
  cg.lineTo(tx, ty + 56);
  cg.lineTo(tx + xl, ty + 58 + yb);
  cg.closePath();
  cg.clip();
  for (const bg of ['spr_knight_bullet_flow', 'spr_knight_bullet_flow_alt']) {
    drawSprite(cg, bg, 0, s.bg_x, 0, 2, 2);
    drawSprite(cg, bg, 0, s.bg_x + 640, 0, 2, 2);
    drawSprite(cg, bg, 1, s.lines_x, 0, 2, 2);
    drawSprite(cg, bg, 1, s.lines_x + 640, 0, 2, 2);
  }
  cg.restore();
  s.lines_x -= 80;
  s.bg_x -= 20;
  if (s.lines_x < -640) s.lines_x += 640;
  if (s.bg_x < -640) s.bg_x += 640;
  // bm_subtract with the SOUL: cuts it out of the light.
  const h = r.find('obj_heart');
  if (h) {
    cg.globalCompositeOperation = 'destination-out';
    drawSprite(cg, h.sprite_index, h.image_index, h.x - camx, h.y - camy);
  }
  // --- starsurf: the stars inside the cone ------------------------------
  if (r.exists('obj_knight_pointing_star')) {
    const sg = sc.getContext('2d');
    sg.imageSmoothingEnabled = false;
    sg.globalCompositeOperation = 'source-over';
    sg.clearRect(0, 0, 640, 480);
    const user0 = (st) => {
      const sp = getSprite(st.sprite_index);
      if (!sp) return;
      const xs = (st.sprite_width + 16) / sp.w;
      const ys = (st.sprite_height + 16) / sp.h;
      drawSprite(sg, st.sprite_index, 0, st.x - camx, st.y - camy, xs, ys, 0, 1);
    };
    r.with('obj_knight_pointing_star', (st) => { if (st.image_xscale > 0.5) user0(st); });
    // bm_subtract with a black line grate: scanlines through the big stars.
    sg.globalCompositeOperation = 'destination-out';
    drawSprite(sg, 'spr_knight_line_grate', 0, 0, s.star_flicker, 2, 2);
    s.star_flicker = 2 - s.star_flicker;
    sg.globalCompositeOperation = 'source-over';
    r.with('obj_knight_pointing_star', (st) => { if (st.image_xscale <= 0.5) user0(st); });
    // Alpha test + (src_alpha, inv_src_alpha), alpha = src * dest: the
    // stars only show where the cone is.
    cg.globalCompositeOperation = 'source-atop';
    cg.drawImage(sc, 0, 0);
  }
  cg.globalCompositeOperation = 'source-over';
  // draw_surface(surf, camerax(), cameray()) with bm_add
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.drawImage(c, camx, camy);
  g.restore();
}

// --- obj_knight_pointing_star ---------------------------------------------
defineObject('obj_knight_pointing_star', {
  parent: 'obj_collidebullet',
  sprite: 'spr_knight_bullet_star',
  create(s) {
    bulletInit(s);
    s.growspeed = 0.02;
    s.image_xscale = 0;
    s.image_yscale = 0;
    s.destroyonhit = false;
    s.timer = 0;
    s.con = 0;
    s.growstart = 0;
    s.playSound = true;
    s.damage = 1;
    s.grazepoints = 2;
    s.element = 5;
    s.difficulty = 0;
    s.grazetimer = 0;
    s.side = 0;
    s.init = false;
    s.mask_index = 'spr_knight_bullet_star_mask';
    s.stay = 0;
    s.blast_stars = 6;
  },
  step(s, r) {
    if (s.x < -(s.sprite_width / 2) || s.y < -(s.sprite_height / 2) || s.y > 480 + s.sprite_height / 2) { r.destroy(s); return; }
    if (!s.init) {
      if (s.difficulty === 0 || s.difficulty === 3.3) s.sprite_index = 'spr_knight_bullet_star_easy';
      s.blast_dir = [90, 147, 213, 270, 327, 33];
      s.blast_stars = 6;
      s.split_blast = 0;
      if (s.difficulty === 0.17) {
        s.blast_stars = 10;
        s.split_blast = 1;
        const a = []; const b = []; let ang = 0; const step = 360 / 20;
        for (let i = 0; i < 10; i++) { a.push(ang); ang += step; b.push(ang); ang += step; }
        s.blast_dir = r.rng.choose(a, b);
      }
      if (s.difficulty === 3 || s.difficulty === 3.2) { s.blast_dir = r.rng.choose([90, 213, 327], [147, 270, 33]); s.blast_stars = 3; }
      if (s.difficulty === 3.3) { s.blast_dir = r.rng.choose([90, 147, 213, 270, 327, 33], [147, 213, 270, 327, 33, 90]); s.blast_stars = 6; s.split_blast = 1; }
      if (!r.sideB && s.difficulty === 3.1) { s.blast_dir = r.rng.choose([0, 72, 144, 216, 288], [36, 108, 180, 252, 324]); s.blast_stars = 5; }
      s.init = true;
    }
    s.grazetimer++;
    if (s.grazetimer % 4 === 0) s.grazed = 0;
    if (s.con === 0) {
      s.image_xscale += s.growspeed;
      s.image_yscale += s.growspeed;
    } else if (s.con === 1) {
      s.friction = 0.5;
      s.con++;
    } else if (s.con === 2) {
      s.mask_index = 'spr_knight_bullet_star_mask';
      if (s.speed === 0) {
        s.gravity = 0.1;
        s.gravity_direction = s.direction - 180;
        s.friction = 0;
        if (s.difficulty === 3.3) { s.image_xscale -= s.growspeed / 2; s.image_yscale -= s.growspeed / 2; }
      }
      s.timer++;
      if (s.timer >= 40) {
        s.timer = 0;
        s.con++;
        if (s.playSound) r.snd.play('snd_explosion_firework');
      }
      s.growstart = s.image_xscale;
    } else if (s.con === 3) {
      s.timer++;
      s.image_xscale = s.growstart + clamp01(s.timer / 2);
      s.image_yscale = s.growstart + clamp01(s.timer / 2);
      if (s.timer === 3) {
        for (let i = 0; i < s.blast_stars; i++) {
          const d = childBullet(r, s, s.x, s.y, 'obj_knight_pointing_starchild');
          d.image_angle = s.blast_dir[i];
          d.direction = s.blast_dir[i];
          let scale = Math.min(s.image_xscale * 0.5, 1);
          d.image_xscale = scale;
          d.image_yscale = scale;
          d.deceleration = 0.15;
          if (s.difficulty === 2 && i % 3 > 0) {
            d.difficulty = -1;
            d.lifetime = 30;
            d.speed = 2;
            if (i === 1 || i === 4) { d.speed /= 3; d.minspeed /= 3; d.deceleration /= 3; } else { d.speed *= 2 / 3; d.minspeed *= 2 / 3; d.deceleration *= 2 / 3; }
            d.sprite_index = 'spr_knight_starchild_trail';
          } else {
            d.difficulty = s.difficulty;
            d.speed = s.difficulty === 3.1 ? 4.75 : 4.5;
            if (s.split_blast) {
              if (i % 2 === 1) { d.speed = 1.5; d.lifetime = 30; } else { scale += 0.35; d.image_xscale = scale; d.image_yscale = scale; }
            }
          }
        }
        s.active = false;
      }
      if (s.timer >= 4) {
        const sp = getSprite(s.sprite_index);
        s.image_xscale = (s.sprite_width + 16) / sp.w;
        s.image_yscale = (s.sprite_height + 16) / sp.h;
        const ai = afterimage(r, s);
        ai.fadeSpeed *= 3;
        r.destroy(s);
      }
    }
  },
  user5(s, r) {
    s.target = 3;
    s.damage = 75;
    if (s.active) {
      if (!preciseHit(r, s, 3)) return;
      if (s.target !== 3) r.scrDamage(s); else r.scrDamageAll(s);
      if (s.destroyonhit) r.destroy(s);
    }
  },
  draw(s, r, g) {
    // Stars still flying (con 0) are only visible inside the cone's light,
    // which draws them itself.
    const sp = getSprite(s.sprite_index);
    if (!sp) return;
    const xs = (s.sprite_width + 16) / sp.w;
    const ys = (s.sprite_height + 16) / sp.h;
    let color = mergeColor(C.gray, C.starBlue, clamp01(s.timer / 30));
    if (s.stay === 1) {
      s.growspeed = movetowards(s.growspeed, 0, 0.0005);
      if (s.speed > 2.2) s.speed = movetowards(s.speed, 2.2, 0.01);
      s.timer++;
      color = mergeColor(C.white, C.starBlue, clamp01(s.timer / 30));
    }
    const alpha = (Math.sin(s.timer * 3) + 1) * 0.25;
    if (s.con === 2 || s.con === 3) {
      let a = 1;
      let length = 120;
      const prog = clamp01(s.timer / 30);
      if (s.con === 2) {
        a = clamp01(prog - alpha);
        length = 50 * clamp01(prog - (((s.timer % 2) + 2) % 2) * 0.75) + 50;
      }
      g.save();
      g.globalCompositeOperation = 'lighter';
      const beamColor = s.difficulty >= 2 ? color : C.white;
      for (let i = 0; i < s.blast_stars; i++) {
        let amult = 1;
        if (s.split_blast && i % 2 === 1) amult = 0.5;
        let width = 10;
        if (s.difficulty === 3.1) { length *= 1.05; width = 8; }
        if ((r.sideB && s.difficulty !== 0.17) || !s.split_blast || (s.split_blast && i % 2 === 0)) {
          drawBeam(g, s.x, s.y, length, width, s.blast_dir[i], beamColor, C.black, a * amult);
        }
      }
      g.restore();
    }
    if (s.con === 1 || s.con === 2 || s.stay === 1) {
      drawSprite(g, s.sprite_index, 1, s.x, s.y, xs + 0.1, ys + 0.1, s.image_angle, alpha);
      drawSprite(g, s.sprite_index, 0, s.x, s.y, xs, ys, s.image_angle, 1, color);
    }
    if (s.con === 3 || s.con === 4) {
      drawSprite(g, s.sprite_index, 2, s.x, s.y, xs + 0.1, ys + 0.1, s.image_angle, (Math.sin(s.timer * 6) + 1) * 0.25);
      drawSprite(g, s.sprite_index, 2, s.x, s.y, xs, ys, s.image_angle, 1);
    }
  },
});

// --- obj_knight_pointing_starchild ----------------------------------------
defineObject('obj_knight_pointing_starchild', {
  parent: 'obj_regularbullet',
  sprite: 'spr_knight_starchild_parts',
  create(s, r) {
    r.inherited(s, 'create');
    bulletInit(s);
    s.deceleration = 0.1;
    s.minspeed = 1;
    s.timer = 0;
    s.drawtimer = 0;
    s.damage = 1;
    s.element = 5;
    s.lifetime = 60;
    s.difficulty = 0;
    s.con = 0;
    s.tracking = true;
    s.target_angle = 0;
    s.rotation = 0;
    s.delay = 0;
    s.init = false;
    s.ease = 0;
    s.xscale_start = 0;
    s.yscale_start = 0;
    s.outline = C.white;
    s.coltimer = -10;
  },
  step(s, r) {
    if (!s.init) {
      s.init = true;
      if (s.difficulty >= 2) {
        s.delay = 25;
        r.with('obj_dbulletcontroller', (c) => {
          if (c.type === 98) {
            s.delay += c.delay;
            if (c.subdelay === 4) { c.subdelay = 0; c.delay += 5; } else { c.subdelay++; c.delay++; }
          }
        });
        if (s.difficulty === 3.2 || s.difficulty === 3.3) s.delay = 0;
      }
    }
    r.inherited(s, 'step');
    if (s.dead) return;
    if (s.con <= 2) {
      if (s.speed > s.minspeed) s.speed = movetowards(s.speed, s.minspeed, s.deceleration);
      if (s.con === 0 && s.delay > 0) {
        s.timer++;
        if (s.timer >= s.delay) {
          if (!onscreen(s, 10)) { r.destroy(s); return; }
          s.timer = 0;
          s.con = 1;
        }
      }
    }
    const fol = r.find('obj_heart_follower') || r.heart;
    if (s.con >= 1 && s.con <= 3) {
      s.target_angle = pointDirection(s.x, s.y, fol.x + 10, fol.y + 10);
      if (s.con >= 2 && s.tracking) {
        const diff = angleDifference(s.target_angle, s.direction);
        if (Math.abs(diff) < 90) {
          if (s.con < 3) { s.direction = rotateTowards(s.direction, s.target_angle, 2); s.image_angle = s.direction; } else if (Math.abs(diff) <= 4) s.rotation = 0;
          else if (Math.abs(diff) > 30) s.rotation = Math.sign(diff) * 2;
          else s.rotation = Math.sign(diff);
        } else if (s.con >= 3) {
          s.tracking = false;
          s.rotation = Math.sign(s.rotation);
        }
      } else {
        s.direction += s.rotation;
        s.image_angle += s.rotation;
      }
    }
    if (s.con === 1) {
      s.image_angle = angleLerp(s.direction, s.target_angle, s.timer / 10);
      s.timer++;
      if (s.timer >= 10) { s.timer = 0; s.con = 2; s.direction = s.image_angle; s.tracking = true; }
      if (s.xscale_start === 0) s.xscale_start = s.image_xscale;
      if (s.yscale_start === 0) s.yscale_start = s.image_yscale;
      const k = Math.cos((s.timer / 5) * Math.PI);
      s.image_yscale = s.yscale_start * k;
      s.image_blend = mergeColor(C.white, C.black, k);
      s.outline = mergeColor(C.white, swordColor(r.swordType), k);
    }
    if (s.con === 2) {
      s.timer++;
      if (s.timer >= 10) { s.timer = 0; s.con = 3; }
    }
    if (s.con >= 1 && s.ease < 40) {
      const sp = (1 - s.ease / 40) * 2;
      s.x -= lengthdirX(sp, s.target_angle);
      s.y -= lengthdirY(sp, s.target_angle);
      s.ease++;
    }
    if (s.con === 3) {
      s.speed = movetowards(s.speed, 25, 0.5);
      s.image_xscale = s.xscale_start + s.speed / 60;
      s.image_yscale = s.yscale_start - s.speed / 90;
      afterimage(r, s, 'obj_afterimage_blend', 1);
      const ab = afterimage(r, s, 'obj_afterimage_blend', 1);
      ab.image_blend = swordColor(r.swordType);
      ab.fadeSpeed = 0.25;
      ab.image_alpha = 0.5;
      ab.direction = s.image_angle;
      ab.speed = 1;
    }
    if (s.con === 4) {
      s.speed = 0;
      s.timer++;
      if (s.timer >= 4) r.destroy(s);
    }
  },
  user5(s, r) {
    s.target = 3;
    s.damage = 75;
    if (s.active) {
      if (!preciseHit(r, s, 5)) return;
      if (s.target !== 3) r.scrDamage(s); else r.scrDamageAll(s);
      if (s.destroyonhit === 1) r.destroy(s);
    }
  },
  draw(s, r, g) {
    if (s.coltimer !== -999999) s.coltimer += 1;
    if (s.con === 4) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    if (s.coltimer !== -999999) s.image_blend = mergeColor(C.white, C.starBlue, clamp01(s.coltimer / 30));
    s.drawtimer++;
    const glow = pingpong(s.drawtimer, 2) / 4;
    let glowcol = C.white;
    if (s.con >= 1) {
      if (s.con > 1) glowcol = C.blue;
      else {
        s.coltimer = -999999;
        glowcol = mergeColor(C.white, C.blue, s.timer / 10);
        s.image_blend = mergeColor(C.starBlue, C.black, s.timer / 10);
      }
    }
    drawOutline(r, s, s.image_xscale, glowcol, glow * s.image_alpha);
    if (s.con > 0) drawSprite(g, s.sprite_index, 1, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.outline);
    g.restore();
    drawSprite(g, s.sprite_index, 0, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
    if (s.difficulty <= 2 || (s.difficulty === 3.3 && !r.sideB)) {
      s.image_alpha = clamp01(remap(s.lifetime - 15, s.lifetime, 1, 0, s.drawtimer));
      if (s.image_alpha < 1) s.active = false;
      if (s.image_alpha === 0) r.destroy(s);
    }
  },
});

// scr_onscreen_tolerance
function onscreen(s, sp) {
  return !(s.x + s.sprite_width + sp < 0 || s.x - sp > 640 || s.y + s.sprite_height + sp < 0 || s.y - sp > 480);
}

export const STARSTORM = { choice: 1 };
