// Roaring DELTA (attackChoice 104, "roaring"): obj_dbulletcontroller type
// 107 makes obj_knight_roaring2 (roaring_type 1, its final version).
// The box grows past the screen, the screen goes dark and the Knight floats
// at the top, drawn as a wavering, glowing silhouette over pulsing rings.
//   final_con 1: rings of stars spiral in to the Knight from the edges,
//                faster and faster, while the SOUL is pulled towards him;
//   final_con 2: he roars; rows of stars rise from the bottom of the screen
//                while the SOUL is pushed down;
//   final_con 3: he slashes: every star bursts, then 15 quick cuts leave red
//                lines over the screen, and the last slash lands on all of
//                them at once (75% of every member's max HP), and the screen
//                shatters (obj_screenshatterfx).
// A star touching the SOUL deals 30 to every member (obj_knight_enemy user
// event 2) and shows the party's HP at the bottom of the screen.
// (roaring_type 0, the older version, is only made by other attacks, which
// the mod no longer has.)
// Ported from the Kaizo Roaring Knight v3.0 code.

import { defineObject, instancesCollide } from '../gml/runtime.js';
import { bulletInit, bulletInherit, afterimage, afterimageGrow, lerpvar, scriptDelayed, drawBeam, preciseHit, drawSilhouette } from '../gml/base.js';
import { registerControllerType } from '../gml/controller.js';
import { mergeColor, easeOut, clamp01, remap, pingpong, swordColor, C } from '../gml/helpers.js';
import { lengthdirX, lengthdirY, pointDirection, pointDistance, approach, clamp, sign, gmlRound } from '../core/gml.js';
import { drawSprite, drawSpritePart, getSprite, getMask, registerSprite, freeSprite, drawSpriteNumber } from '../core/assets.js';
import { HEROES, UI } from '../battle/config.js';

const OBJ_KNIGHT = 'obj_knight_enemy';
const CW = 640;
const CH = 480;
const C_DKGRAY = '#404040';
const STAR_BLUE = '#86a2ff';
// sprite indices used as numbers in the code
const KS = {
  664: 'spr_roaringknight_front',
  4959: 'spr_roaringknight_front_flourish',
  219: 'spr_roaringknight_front_roar',
  4318: 'spr_roaringknight_front_slash',
  1429: 'spr_roaringknight_front_filled',
};
const lowflash = (r) => !!(r.settings && r.settings.lowflash);

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').imageSmoothingEnabled = false;
  return c;
}

// make_color_hsv (0-255 ranges)
function hsvColor(h, s, v) {
  h = (((h % 255) + 255) % 255) / 255 * 6;
  s /= 255;
  v /= 255;
  const i = Math.floor(h);
  const f = h - i;
  const p = v * (1 - s);
  const q = v * (1 - s * f);
  const t = v * (1 - s * (1 - f));
  const [rr, gg, bb] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
  const c = (x) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${c(rr)}${c(gg)}${c(bb)}`;
}
const rgbColor = (rr, gg, bb) => {
  const c = (v) => Math.max(0, Math.min(255, Math.floor(v))).toString(16).padStart(2, '0');
  return `#${c(rr)}${c(gg)}${c(bb)}`;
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

// scr_afterimagefast
function afterimageFast(r, s) {
  const a = afterimage(r, s);
  a.fadeSpeed = 0.08;
  return a;
}

// scr_afterimage_grow with the settings most of the Knight's glows use
function grow(r, s, set) {
  const a = afterimageGrow(r, s);
  Object.assign(a, set);
  return a;
}

// draw_circle_color(x, y, r, c1 (centre), c2 (edge), false)
function circleGradient(g, x, y, rad, c1, c2) {
  if (!(rad > 0)) return;
  const grad = g.createRadialGradient(x, y, 0, x, y, rad);
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, rad, 0, Math.PI * 2);
  g.fill();
}

// draw_sprite_tiled over a whole surface
function drawTiled(g, name, frame, x, y, w, h) {
  const sp = getSprite(name);
  if (!sp) return;
  const sw = sp.w;
  const sh = sp.h;
  const ox = ((x % sw) + sw) % sw - sw;
  const oy = ((y % sh) + sh) % sh - sh;
  for (let yy = oy; yy < h; yy += sh) {
    for (let xx = ox; xx < w; xx += sw) drawSprite(g, name, frame, xx + sp.ox, yy + sp.oy);
  }
}

// --- controller type 107 -------------------------------------------------------------
registerControllerType(107, (s, r) => {
  if (s.made === false || s.made === 0) {
    r.g.turntimer = 999999;
    s.made = true;
    s.creatorid.image_alpha = 0;
    const k = r.create(s.creatorid.x, s.creatorid.y, 'obj_knight_roaring2');
    k.target = 3;
    bulletInherit(s, k);
  }
});

// --- obj_knight_roaring2 ----------------------------------------------------------------
defineObject('obj_knight_roaring2', {
  parent: 'obj_bulletparent',
  sprite: 'spr_roaringknight_attack_ol',
  create(s, r) {
    s.image_xscale = 2; // scr_darksize
    s.image_yscale = 2;
    bulletInit(s);
    s.image_speed = 0;
    s.jumpimages = false;
    s.my_surface = null;
    s.ball_surface = null;
    s.star_surface = null;
    s.darkness = 0;
    s.ball_darkness = 0;
    s.timer = 0;
    s.fake_x = CW * 0.5;
    s.fake_y = 24;
    s.fake_alpha = 0;
    s.rand_angle = r.rng.irandom(360);
    s.rand_dist = 320;
    s.star_flicker = 2;
    s.intensity = 1.5;
    s.intensify = 1.5;
    s.attack_timer = 0;
    s.attack_timer_goal = -2;
    s.attack_token = 1;
    s.roaring_timer = 0;
    s.line_timer = -1;
    s.r = 128;
    s.g = 128;
    s.b = 128;
    s.knight_sprite = 664;
    s.knight_sprite_image = 0;
    s.knight_sprite_speed = 0.5;
    s.bobble_count = 0;
    s.bobble_freq = 1;
    s.bobble_amp = 4;
    s.ball_counter = 0;
    s.ball_speed = 2;
    s.player_suck = 0.5;
    s.hsv = 128;
    s.hsv_switch = false;
    s.sound = null;
    s.bullet_list = [];
    s.do_fake_screen = false;
    s.stop = false;
    const h = r.find('obj_heart');
    if (h) h.boundaryup = 160;
    s.y -= 320;
    const k = r.find(OBJ_KNIGHT);
    k.chargeupcon = 2;
    k.chargeuptimer = 0;
    scriptDelayed(r, s, 20, (o) => lerpvar(r, o, 'darkness', 0, 1, 32));
    s.starcount_p1 = 0;
    s.starcount_p2 = 0;
    s.starvar = 0;
    s.roaring_type = 0;
    s.fix_draw = 0;
    if (k.myattackchoice === 104) {
      s.roaring_type = 1;
      s.final_con = 0;
      s.final_lines = [];
      s.final_xs = 1;
      s.hideback = null;
      s.fake_xoff = 0;
      s.fake_yoff = 0;
      s.final_hit = 0;
    }
    s.hp_surf = null;
    s.hp_alpha = 0.5;
    s.hp_visible = 0;
    s.hp_y = 48;
    r.destroyAll('obj_screenshatterfx');
  },
  step(s, r) {
    if (s.roaring_type === 1) {
      r.user(s, 1);
      return;
    }
    // (roaring_type 0 isn't made by any attack in this version)
  },
  // event_user(1): the final Roaring DELTA
  user1(s, r) {
    const camx = r.camera.x;
    const camy = r.camera.y;
    if (s.hp_visible) {
      if (s.hp_y > 0.5) s.hp_y = s.hp_y + (0 - s.hp_y) * 0.5;
      else s.hp_y = 0;
    }
    r.with('obj_heart', (h) => {
      h.mask_index = 'spr_dodgeheart_smaller_2px_mask';
      if (h.x < camx) h.x = camx;
      if (h.x > camx + CW - 20) h.x = camx + CW - 20;
      if (h.y < camy) h.y = camy;
      if (h.y > camy + CH - 20) h.y = camy + CH - 20;
    });
    const knightX = camx + s.fake_x + s.fake_xoff;
    const knightY = camy + s.fake_y + 55 + s.fake_yoff;
    if (s.jumpimages) afterimageFast(r, s);
    s.timer++;
    if (s.line_timer > -1) s.line_timer++;
    s.bobble_count += s.bobble_freq;
    const sideB = r.sideB ? 1 : 0;

    if (s.final_con === 0) {
      s.player_suck = 0;
      if (s.timer === 30) {
        r.g.invc = 0.8;
        r.with('obj_growtangle', (gt) => {
          lerpvar(r, gt, 'image_xscale', gt.image_xscale, 2560 / gt.sprite_width, 160, 1, 'out');
          lerpvar(r, gt, 'image_yscale', gt.image_yscale, 1920 / gt.sprite_height, 160, 1, 'out');
        });
      }
      if (s.timer === 80) {
        lerpvar(r, s, 'fake_alpha', 0, 1, 48, 1, 'out');
        lerpvar(r, s, 'fake_y', 24, 88, 48, 2, 'out');
      }
      if (s.timer >= 120) {
        s.final_con = 1;
        s.timer = -1;
        s.attack_timer = 0;
        s.attack_max = 10;
        s.attack_dir = 0;
        s.attack_grav = 8;
        s.attack_spd = 0.5;
        s.attack_spdir = 1;
        s.attack_con = 0;
        s.attack_ind = 0;
        s.attack_sep = 15;
        s.attack_arr = [];
        s.attack_mult = 1;
      }
    } else if (s.final_con === 1) {
      finalStars(s, r, knightX, knightY, camx, camy, sideB);
    } else if (s.final_con === 2) {
      finalRise(s, r, knightX, knightY, camx, camy, sideB);
    } else if (s.final_con === 3) {
      finalSlash(s, r, knightX, knightY, camx, camy, sideB);
      if (s.dead) return;
    }
    r.with('obj_knight_roaring_star', (b) => {
      if (b.startype === 1) {
        let maxscale = 2.4;
        let addscale = 0.2;
        if (s.attack_con === 0) {
          // (defaults)
        } else if (s.attack_con === 1) {
          maxscale = 2.5;
          addscale = 0.3;
          if (s.attack_grav > 13) addscale += (s.attack_grav - 13) * 0.007;
          if (sideB) {
            maxscale = 2.4;
            addscale = 0.2;
            if (s.attack_grav > 13) addscale += (s.attack_grav - 13) * 0.005;
          }
        } else if (s.attack_con < 3) {
          maxscale = 2.5;
          addscale = 0.342;
          if (sideB) {
            maxscale = 2.4;
            addscale = 0.2;
            if (s.attack_grav > 13) addscale += (s.attack_grav - 13) * 0.005;
          }
        }
        const diststart = 640;
        const scalefac = diststart / maxscale;
        b.direction += b.rotspeed * s.attack_mult;
        b.distance -= s.attack_grav;
        b.image_xscale = Math.max(b.distance / scalefac, 0.1) + addscale;
        b.image_yscale = Math.max(b.distance / scalefac, 0.1) + addscale;
        b.x = knightX + lengthdirX(b.distance, b.direction);
        b.y = knightY + lengthdirY(b.distance, b.direction);
        if (b.distance <= 0) {
          b.x = knightX;
          b.y = knightY;
          if (b.distance <= -0.25) r.destroy(b);
        }
      } else if (b.startype === 2) {
        const spdmult = Math.min(s.attack_grav / 17, 1);
        b.x += b.rotspeed * spdmult;
        b.y -= s.attack_grav;
        if (b.y <= -120) r.destroy(b);
      }
    });
    r.with('obj_afterimage_grow', (a) => {
      if (typeof a.target === 'number' && a.target < -1) {
        a.x = r.camera.x + s.fake_x + s.fake_xoff;
        a.y = r.camera.y + s.fake_y + Math.sin(s.bobble_count * 0.1) * s.bobble_amp - 10 + 55 + s.fake_yoff;
      }
    });
  },
  draw(s, r, g) {
    if (!s.my_surface) s.my_surface = canvas(CW, CH);
    if (!s.ball_surface) s.ball_surface = canvas(CW, CH);
    if (!s.star_surface) s.star_surface = canvas(CW, CH);
    if (!s.tmp_surface) s.tmp_surface = canvas(CW, CH);
    r.drawSelf(s);
    if (s.stop) return;
    const camx = r.camera.x;
    const camy = r.camera.y;
    const time = r.time || 0;

    // ball_surface: the flow texture, brightened, under rings that pulse
    // out from the Knight (multiplied: white in the middle, grey at the edge)
    const bg = s.ball_surface.getContext('2d');
    bg.globalCompositeOperation = 'source-over';
    bg.globalAlpha = 1;
    bg.clearRect(0, 0, CW, CH);
    drawTiled(bg, 'spr_knight_bullet_flow', 0, s.fake_x + time * 2, s.fake_y, CW, CH);
    bg.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) drawTiled(bg, 'spr_knight_bullet_flow', 0, s.fake_x + time * 2, s.fake_y, CW, CH);
    s.ball_counter += s.ball_speed;
    if (s.ball_counter < 0) s.ball_counter += 1800;
    if (s.ball_counter > 1800) s.ball_counter -= 1800;
    // gpu_set_blendmode_ext(bm_zero, bm_src_color): colour multiplied,
    // alpha kept
    const tg = s.tmp_surface.getContext('2d');
    tg.globalCompositeOperation = 'source-over';
    tg.clearRect(0, 0, CW, CH);
    tg.drawImage(s.ball_surface, 0, 0);
    bg.globalCompositeOperation = 'multiply';
    for (let a = 0; a < 6; a++) circleGradient(bg, s.fake_x, s.fake_y + 57, 1800 - ((s.ball_counter + 300 * a) % 1800), C.white, '#595959');
    circleGradient(bg, s.fake_x, s.fake_y + 57, 640, C.white, C.black);
    bg.globalCompositeOperation = 'destination-in';
    bg.drawImage(s.tmp_surface, 0, 0);
    bg.globalCompositeOperation = 'source-over';

    // star_surface: particles, the stars, a flickering line grate, the
    // star bursts and every afterimage (white)
    const sg = s.star_surface.getContext('2d');
    sg.globalCompositeOperation = 'source-over';
    sg.globalAlpha = 1;
    sg.clearRect(0, 0, CW, CH);
    r.with('obj_particle_generic', (p) => {
      drawSprite(sg, p.sprite_index, p.image_index, p.x - camx, p.y - camy, p.image_xscale, p.image_yscale, p.image_angle, p.image_alpha, p.image_blend);
    });
    const stars = r.all('obj_knight_roaring_star');
    const starDraw = (b) => { if (b.con === 0) starUser0(b, r, sg); else starUser1(b, r, sg); };
    for (const b of stars) { if (b.dead || b.image_blend === C.white) continue; starDraw(b); }
    for (const b of stars) { if (b.dead || b.image_blend === C_DKGRAY) continue; starDraw(b); }
    // gpu_set_colorwriteenable(true, true, true, false): only the colour
    sg.globalCompositeOperation = 'source-atop';
    drawSprite(sg, 'spr_knight_line_grate', 0, 0, s.star_flicker, 2, 2, 0, 1, C.black);
    sg.globalCompositeOperation = 'source-over';
    s.star_flicker = 2 - s.star_flicker;
    for (const b of stars) {
      if (b.dead) continue;
      if ((b.image_blend === C_DKGRAY || b.image_xscale > 1) && b.con < 1) continue;
      starDraw(b);
    }
    r.with('obj_knight_pointing_starchild', (c) => {
      sg.save();
      sg.globalCompositeOperation = 'lighter';
      const glow = pingpong(c.timer, 2) / 4;
      drawOutlineAt(sg, c.sprite_index, c.image_index, c.x - camx, c.y - camy, c.image_xscale, c.image_yscale, c.image_angle, glow * c.image_alpha, c.image_xscale);
      drawSprite(sg, c.sprite_index, c.image_index, c.x - camx, c.y - camy, c.image_xscale, c.image_yscale, c.image_angle, c.image_alpha, C.white);
      sg.restore();
      c.image_alpha = clamp01(remap(45, 60, 1, 0, c.timer));
      if (c.image_alpha < 1) c.active = 0;
      if (c.image_alpha === 0) r.destroy(c);
    });
    r.with('obj_afterimage', (a) => {
      drawSprite(sg, a.sprite_index, a.image_index, a.x - camx, a.y - camy, a.image_xscale, a.image_yscale, a.image_angle, a.image_alpha, C.white);
    });

    // my_surface: black, the rings (wavering rows, tinted, added) and the
    // stars, the Knight's glows and the Knight himself
    const mg = s.my_surface.getContext('2d');
    mg.globalCompositeOperation = 'source-over';
    mg.globalAlpha = 1;
    mg.fillStyle = C.black;
    mg.fillRect(0, 0, CW, CH);
    if (!r.sideB) {
      if (!s.hsv_switch) s.hsv++;
      else s.hsv--;
      if (s.hsv >= 288) s.hsv_switch = true;
      if (s.hsv <= 128) s.hsv_switch = false;
    } else {
      s.hsv++;
    }
    let color = hsvColor(s.hsv % 255, 255, 255);
    if (r.sideB) {
      const arr = ['#008080', '#0000ff', '#00ffff', mergeColor('#ff00ff', '#800080', 0.4), '#008080'];
      const hv = s.hsv % 300;
      const ind = (hv / 300) * 4;
      const ca = arr[Math.floor(ind)];
      const cb = arr[Math.ceil(ind)];
      color = mergeColor(mergeColor(ca, cb, ind - Math.floor(ind)), C.white, 0.2);
    }
    // the ball surface tinted by `color`
    tg.globalCompositeOperation = 'source-over';
    tg.clearRect(0, 0, CW, CH);
    tg.drawImage(s.ball_surface, 0, 0);
    tg.globalCompositeOperation = 'multiply';
    tg.fillStyle = color;
    tg.fillRect(0, 0, CW, CH);
    tg.globalCompositeOperation = 'destination-in';
    tg.drawImage(s.ball_surface, 0, 0);
    tg.globalCompositeOperation = 'source-over';
    mg.save();
    mg.globalCompositeOperation = 'lighter';
    mg.globalAlpha = clamp01(s.ball_darkness);
    if (s.ball_darkness > 0) {
      for (let a = 0; a < CH; a++) {
        const dx = Math.sin((a + time) * 0.1) * 4 * s.intensity + Math.sin((a + time) * 0.35) * 0.5 * s.intensity;
        mg.drawImage(s.tmp_surface, 0, a, CW, 1, dx, a, CW, 1);
      }
    }
    mg.globalAlpha = 1;
    mg.drawImage(s.star_surface, 0, 0);
    mg.restore();
    r.with('obj_afterimage_grow', (a) => {
      if (a.target !== -1) drawSprite(mg, a.sprite_index, a.image_index, a.x - camx, a.y - camy, a.image_xscale, a.image_yscale, a.image_angle, a.image_alpha, a.image_blend);
    });
    // (line_timer is only used by roaring_type 0)
    s.knight_sprite_image += s.knight_sprite_speed;
    if (s.intensity < 3.75) s.intensify = s.intensity;
    else s.intensify = approach(s.intensify, 0, 0.1);
    const kspr = KS[s.knight_sprite];
    const km = getMask(kspr);
    const bl = km ? km.bbox[0] : 0;
    const bt = km ? km.bbox[1] : 0;
    const ksp = getSprite(kspr);
    const kh = ksp ? ksp.h : 0;
    if (s.fix_draw) {
      drawSprite(mg, kspr, s.knight_sprite_image, s.fake_x + s.fake_xoff, s.fake_y + Math.sin(s.bobble_count * 0.1) * s.bobble_amp - 10 + 55 + s.fake_yoff, 2 * s.final_xs, 2, 0, s.fake_alpha, s.image_blend);
      const oc = mergeColor(C.red, C.black, 0.75);
      for (const l of s.final_lines) {
        if (!l || l.dead) continue;
        for (const [ox, oy] of [[0, 2], [2, 0], [2, 2], [-2, -2], [-2, 2], [-2, 2], [0, -2], [-2, 0]]) {
          drawSprite(mg, l.sprite_index, l.image_index, l.x + ox, l.y + oy, l.image_xscale, l.image_yscale, l.image_angle, l.image_alpha, oc);
        }
      }
      for (const l of s.final_lines) {
        if (!l || l.dead) continue;
        drawSprite(mg, l.sprite_index, l.image_index, l.x, l.y, l.image_xscale, l.image_yscale, l.image_angle, l.image_alpha, l.image_blend);
        r.with('obj_afterimage_grow', (a) => {
          if (a.target === l) drawSprite(mg, a.sprite_index, a.image_index, a.x, a.y, a.image_xscale, a.image_yscale, a.image_angle, a.image_alpha, a.image_blend);
        });
      }
    } else if (!s.do_fake_screen) {
      const by = s.fake_y + Math.sin(s.bobble_count * 0.1) * s.bobble_amp - 10 - bt * 2;
      if (s.intensify > 1.5) {
        for (let a = 0; a < kh; a++) {
          const w = Math.sin((a + time * 4) * 0.15) * (s.intensify - 1.5) * 8;
          const x = a % 2 === 0 ? s.fake_x - 70 + w : s.fake_x - 70 - w;
          drawSpritePart(mg, kspr, s.knight_sprite_image, bl, a, 70, 1, x, by + a * 2, 2, 2, s.image_blend, s.fake_alpha * 0.75);
        }
      }
      for (let a = 0; a < kh; a++) {
        drawSpritePart(mg, kspr, s.knight_sprite_image, bl, a, 70, 1, s.fake_x - 70 + Math.sin((a + time * 4) * 0.2) * s.intensify * 0.3, by + a * 2, 2, 2, s.image_blend, s.fake_alpha);
      }
    }
    g.save();
    g.globalAlpha = clamp01(s.darkness);
    g.drawImage(s.my_surface, camx, camy);
    g.restore();
    r.with('obj_heart', (h) => r.drawSelf(h));
    if (s.hp_visible) hpBars(s, r, g);
  },
  cleanup(s, r) {
    s.my_surface = null;
    s.ball_surface = null;
    s.star_surface = null;
    s.tmp_surface = null;
    s.hp_surf = null;
    r.with(OBJ_KNIGHT, (k) => {
      k.image_alpha = 1;
      k.siner2 = 0;
      k.chargeupcon = 0;
    });
    r.snd.stop('snd_knight_stretch');
    r.snd.stop('snd_knight_roar');
    r.snd.stop('snd_stardrop');
    r.snd.stop('snd_knight_cut');
    r.destroyAll('obj_growtangle');
    if (s.roaring_type === 1) {
      for (const l of s.final_lines) if (l && !l.dead) r.destroy(l);
      if (s.hideback && !s.hideback.dead) r.destroy(s.hideback);
    }
    if (s.sound) r.snd.stop(s.sound);
  },
});

// final_con 1: rings of stars spiral in, faster and faster
function finalStars(s, r, knightX, knightY, camx, camy, sideB) {
  const h = r.find('obj_heart');
  if (s.timer > 16 && s.attack_con < 2) {
    s.intensity = approach(s.intensity, 3.5, 0.015);
    s.ball_speed = s.intensity * 3;
    s.player_suck = approach(s.player_suck, 1, 0.0125);
    if (s.timer % 3 === 0) {
      let afterspr = KS[1429];
      let afterind = 0;
      if (s.knight_sprite === 4959) {
        afterspr = KS[4959];
        afterind = s.knight_sprite_image;
      }
      const sc = 2.2 + Math.min(s.timer - 16, 18) * 0.15;
      const a = grow(r, s, {
        sprite_index: afterspr, image_speed: 0, image_index: afterind, image_alpha: 0.01,
        image_xscale: sc, image_yscale: sc, visible: false, xrate: 0, yrate: 0, fade: 0,
      });
      lerpvar(r, a, 'image_xscale', sc, sc * 1.2, 2, 1, 'out');
      lerpvar(r, a, 'image_yscale', sc, sc * 1.2, 2, 1, 'out');
      scriptDelayed(r, a, 2, (o) => lerpvar(r, o, 'image_xscale', sc * 1.2, 2, 14, 1, 'out'));
      scriptDelayed(r, a, 2, (o) => lerpvar(r, o, 'image_yscale', sc * 1.2, 2, 14, 1, 'out'));
      lerpvar(r, a, 'image_alpha', 0.01, 0.35, 16, 1, 'in');
      a.destroytime = 24;
    }
    const randangle = r.rng.irandom(360);
    const randmult = 0.1 + s.intensity / 10;
    const randdistance = (320 + r.rng.irandom(80)) * randmult;
    const p = r.create(camx + s.fake_x + lengthdirX(randdistance, randangle), camy + s.fake_y + 55 + lengthdirY(randdistance, randangle), 'obj_particle_generic');
    const t = Math.ceil(16 / randmult);
    p.not_outbound = false;
    p.sprite_index = 'spr_pixel_white_front';
    p.direction = pointDirection(p.x, p.y, knightX, knightY);
    p.image_angle = p.direction;
    p.image_yscale = 0.5;
    p.image_xscale = 3 + s.intensity * 5;
    lerpvar(r, p, 'image_xscale', p.image_xscale, 2, t);
    lerpvar(r, p, 'image_yscale', 2, 0.1, t);
    lerpvar(r, p, 'image_alpha', 0.5, 0.25, t);
    lerpvar(r, p, 'x', p.x, knightX, Math.ceil(t / 2), 1, 'out');
    lerpvar(r, p, 'y', p.y, knightY, Math.ceil(t / 2), 1, 'out');
    p.timer = t + 2;
  }
  if (s.timer === 0) scriptDelayed(r, s, 16, (o) => lerpvar(r, o, 'ball_darkness', 0, 1, 32, 1, 'out'));
  if (s.timer === 16) {
    const m = r.create(camx, camy, 'obj_marker');
    m.sprite_index = 'spr_pxwhite';
    m.image_speed = 0;
    m.image_xscale = 640;
    m.image_yscale = 480;
    m.image_blend = C.black;
    // (same depth as the Knight's surface; GameMaker draws it underneath,
    // so it only shows once its depth is raised at the end)
    m.depth = s.depth + 1;
    s.hideback = m;
    s.sound = r.snd.loop('snd_knight_beam');
    r.snd.pitch(s.sound, 0.08);
  }
  if (s.timer > 16 && s.sound && s.attack_con < 2) {
    const pos = r.snd.trackPosition(s.sound);
    r.snd.pitch(s.sound, r.snd.getPitch(s.sound) + 0.0002);
    if (pos >= 0.255) r.snd.setTrackPosition(s.sound, pos - 0.253);
  }
  const diststart = 640;
  const staramt = sideB ? 8 : 7;
  const stardist = 360 / staramt;
  const ring = () => {
    for (let i = 0; i < staramt; i++) {
      const rot = (360 / staramt) * i;
      const bulang = rot + s.attack_dir;
      const b = fireBullet(r, knightX + lengthdirX(diststart, bulang), knightY + lengthdirY(diststart, bulang), 'obj_knight_roaring_star', 0, 0, 'spr_knight_bullet_star');
      b.startype = 1;
      b.outbound = false;
      b.spec = 1;
      b.wall_destroy = 0;
      b.destroyonhit = 0;
      b.bottomfade = 0;
      b.spinspeed = 0;
      b.visible = false;
      b.image_index = 0;
      b.image_speed = 0;
      b.image_xscale = 2;
      b.image_yscale = 2;
      b.speed = 0;
      b.direction = bulang;
      b.distance = diststart;
      b.rotspeed = s.attack_spd * s.attack_spdir;
    }
  };
  if (s.attack_con === 0) {
    if (s.timer > 16) {
      s.attack_timer++;
      s.attack_max = 14 - s.intensity * 3;
      s.attack_grav = approach(s.attack_grav, 12.5, 0.02);
      s.attack_spd = approach(s.attack_spd, 1.5, 0.015);
    }
    if (s.attack_timer >= s.attack_max) {
      s.attack_ind++;
      s.attack_timer -= s.attack_max + (7 - s.intensity / 2.75);
      s.attack_spdir = -s.attack_spdir;
      s.attack_dir += stardist / 3;
      s.attack_dir %= 360;
      ring();
    }
    if (s.attack_ind % 3 === 0 && s.attack_grav >= 12.5 && s.attack_timer <= 0) {
      s.attack_mult = 1;
      s.attack_spdir = 1.5;
      s.attack_spd = 1.5;
      s.attack_con = 1;
      s.attack_max = 10;
      lerpvar(r, s, 'fake_y', s.fake_y, s.fake_y + 72, 80, 2, 'out');
      s.knight_sprite = 4959;
      s.knight_sprite_image = 0;
      s.knight_sprite_speed = 0;
      lerpvar(r, s, 'knight_sprite_image', 0, 4, 30);
    }
  } else if (s.attack_con === 1) {
    if (s.timer > 16) {
      let maxinc = 0.125;
      let spdinc = 0.0061;
      let gravinc = 0.021;
      if (sideB) {
        maxinc *= 0.55;
        spdinc *= 0.55;
        gravinc *= 0.55;
      }
      s.attack_timer++;
      s.attack_max = approach(s.attack_max, 3, maxinc);
      s.attack_grav = approach(s.attack_grav, 18, gravinc);
      s.attack_spd = approach(s.attack_spd, 3, spdinc);
      s.attack_spdir = approach(s.attack_spdir, 3, spdinc);
    }
    if (s.attack_timer >= s.attack_max) {
      s.attack_ind++;
      s.attack_timer -= s.attack_max;
      s.attack_dir += (s.attack_spdir / 1.25) * s.attack_mult;
      s.attack_dir %= 360;
      ring();
    }
    if (s.attack_grav >= 18) {
      s.attack_con = 1.5;
      lerpvar(r, s, 'attack_con', 1.5, 2, 16);
      lerpvar(r, s, 'intensity', s.intensity, 4, 10);
      lerpvar(r, s, 'ball_darkness', s.ball_darkness, 0.5, 15);
      r.snd.volume(s.sound, 0, 900 / 1000 * 30); // audio_sound_gain(sound, 0, 900 ms)
    }
  } else if (s.attack_con < 2) {
    const pos = r.snd.trackPosition(s.sound);
    r.snd.pitch(s.sound, r.snd.getPitch(s.sound) + 0.02);
    if (pos >= 0.255) r.snd.setTrackPosition(s.sound, pos - 0.253);
  } else if (s.attack_con === 2) {
    lerpvar(r, s, 'player_suck', s.player_suck, 0, 20);
    lerpvar(r, s, 'ball_darkness', s.ball_darkness, 0, 4);
    s.attack_con = 2.1;
    lerpvar(r, s, 'attack_con', 2.1, 2.5, 20);
    const afterspr = KS[4959];
    const afterind = s.knight_sprite_image;
    r.snd.play('snd_great_shine', 0.7, 0.8);
    r.snd.play('snd_great_shine', 0.85, 1.2);
    for (const [xs0, ys0, xa, xb, ya, yb] of [[2, 2, 2, 5, 2, 5], [2, 2, 2, 7, 2, 1], [1, 1, 2, 1, 2, 7]]) {
      const a = grow(r, s, {
        sprite_index: afterspr, image_speed: 0, image_index: afterind, image_alpha: 0.01,
        image_xscale: xs0, image_yscale: ys0, visible: false, xrate: 0, yrate: 0, fade: 0,
      });
      // (the order of the two scale lerps differs between the three; the
      // values are what matter)
      lerpvar(r, a, 'image_yscale', ya, yb, 45, 1, 'out');
      lerpvar(r, a, 'image_xscale', xa, xb, 45, 1, 'out');
      lerpvar(r, a, 'image_alpha', 0.75, 0, 20);
      a.destroytime = 48;
    }
  } else if (s.attack_con === 2.5) {
    s.attack_con = 2.51;
    lerpvar(r, s, 'fake_y', s.fake_y, s.fake_y + 240, 25, 2, 'out');
    lerpvar(r, s, 'attack_con', 2.51, 3, 8);
  } else if (s.attack_con === 3) {
    r.snd.stop(s.sound);
    r.snd.play('snd_knight_roar', 0.5, 0.9);
    r.snd.play('snd_knight_roar', 0.5, 0.75);
    r.snd.play('snd_knight_roar', 0.5, 0.5);
    s.final_con = 2;
    s.attack_con = 0;
    s.player_suck = 18;
    s.timer = 1000;
    lerpvar(r, s, 'knight_sprite_image', 4, 6, 3);
    r.destroyAll('obj_knight_roaring_star');
  }
  if (h && s.final_con === 1) {
    const dir = pointDirection(h.x + 10, h.y + 10, knightX, knightY);
    h.x += lengthdirX(s.player_suck, dir);
    h.y += lengthdirY(s.player_suck, dir);
  }
}

// final_con 2: the roar; rows of stars rise from the bottom
function finalRise(s, r, knightX, knightY, camx, camy, sideB) {
  const spdmult = Math.min(s.attack_grav / 17, 1);
  const tm = s.timer - 1000;
  if (tm === 1) {
    s.ball_speed = -32;
    s.ball_darkness = 1;
    lerpvar(r, s, 'bobble_freq', 1, 3, 8);
    const c = r.createDepth(knightX, knightY, s.depth, 'obj_knight_circle');
    c.r = 255;
    c.g = 255;
    c.b = 255;
    c.draw_in_box = false;
    c.visible = false;
    s.attack_spd = 4.5;
    s.attack_dir = 64;
    s.attack_spdir = 1;
    if (!sideB) {
      s.attack_timer = 11;
      s.attack_max = 11;
      s.attack_grav = 17;
      lerpvar(r, s, 'attack_max', 11, 9, 220);
      lerpvar(r, s, 'attack_grav', 17, 18.2, 209);
    } else {
      s.attack_timer = 10;
      s.attack_max = 10;
      lerpvar(r, s, 'attack_max', 10, 8, 220);
      lerpvar(r, s, 'attack_grav', 17, 18.2, 209);
    }
  } else if (tm >= 4) {
    if (s.attack_max === 9 - sideB) {
      if (s.knight_sprite === 219) {
        s.knight_sprite = 4959;
        s.knight_sprite_image = 6;
        s.knight_sprite_speed = 0;
        lerpvar(r, s, 'knight_sprite_image', 6, 0, 35);
        lerpvar(r, s, 'ball_speed', s.ball_speed, s.ball_speed / 16, 70);
        lerpvar(r, s, 'bobble_freq', 3, 1, 60);
        lerpvar(r, s, 'attack_grav', s.attack_grav, 0, 70);
        lerpvar(r, s, 'player_suck', s.player_suck, 0, 70);
        lerpvar(r, s, 'intensity', s.intensity, 0, 30);
      }
      if (s.knight_sprite_image === 0) {
        s.fix_draw = 1;
        s.sprite_index = 'spr_roaringknight_front_slash';
        s.final_con = 3;
        s.knight_sprite = 4318;
        s.attack_max = 8;
        lerpvar(r, s, 'fake_y', s.fake_y, 170, 40, 2, 'out');
        lerpvar(r, s, 'knight_sprite_image', 0, 2.5, 41);
      }
    } else {
      s.player_suck = approach(s.player_suck, 2.5, 1);
    }
    s.attack_timer += spdmult;
    if (tm === 4) {
      for (const [rate, fade] of [[0.03, 0.02], [0.06, 0.04], [0.09, 0.08]]) {
        const sc = r.create(knightX, knightY, 'obj_afterimage_screen');
        sc.xrate = rate;
        sc.yrate = rate;
        sc.faderate = fade;
        sc.draw_end = true;
      }
      s.knight_sprite = 219;
      s.knight_sprite_image = 0;
      s.knight_sprite_speed = 0.35;
    }
    if (s.attack_timer >= s.attack_max) {
      const ss = r.snd.play('snd_stardrop', 1, 0.5);
      r.snd.volume(ss, 0.5, 0);
      const starscale = 1.18;
      const asep = 124;
      const asepB = asep * 2;
      let leftB = -asepB;
      let rightB = 640 + asepB;
      s.attack_ind++;
      s.attack_timer -= s.attack_max;
      s.attack_dir += asep / 4;
      s.attack_dir %= asep;
      s.attack_ind = sign(s.attack_spdir);
      if (s.attack_spdir === -1) [leftB, rightB] = [rightB, leftB];
      let i = leftB;
      while (i !== rightB) {
        const xx = camx + i + s.attack_dir * s.attack_spdir;
        const yy = camy + CH + 80 + 24 * s.attack_ind;
        s.attack_ind = -s.attack_ind;
        const b = fireBullet(r, xx, yy, 'obj_knight_roaring_star', 0, 0, 'spr_knight_bullet_star');
        b.outbound = false;
        b.spec = 1;
        b.wall_destroy = 0;
        b.destroyonhit = 0;
        b.bottomfade = 0;
        b.spinspeed = 0;
        b.visible = false;
        b.image_index = 0;
        b.image_speed = 0;
        b.image_xscale = starscale;
        b.image_yscale = starscale;
        b.speed = 0;
        b.direction = 0;
        b.rotspeed = s.attack_spd * s.attack_spdir;
        b.startype = 2;
        i = approach(i, rightB, asep);
      }
      s.attack_spdir = -s.attack_spdir;
    }
  }
  const h = r.find('obj_heart');
  if (h) h.y -= s.player_suck;
}

// final_con 3: every star bursts, 15 quick cuts, then the last slash
function finalSlash(s, r, knightX, knightY, camx, camy, sideB) {
  if (s.attack_con === 0) {
    if (s.knight_sprite === 4318) {
      const int = s.knight_sprite_image / 3;
      r.with('obj_knight_roaring_star', (b) => {
        if ((r.time || 0) % 4) {
          const a = grow(r, b, {
            target: b, image_xscale: b.image_xscale * int, image_yscale: b.image_yscale * int,
            visible: false, xrate: 0, yrate: 0, fade: 0,
          });
          lerpvar(r, a, 'image_xscale', a.image_xscale, a.image_xscale * 3, 5);
          lerpvar(r, a, 'image_yscale', a.image_yscale, a.image_yscale * 3, 5);
          lerpvar(r, a, 'image_alpha', 0.75, 0, 5);
          a.destroytime = 4;
          a.image_blend = C.red;
          a.depth = b.depth - 1;
        }
      });
      if (s.knight_sprite_image >= 2.5) {
        r.snd.play('snd_knight_cut', 0.8, 1);
        r.snd.play('snd_knight_cut', 0.6, 0.6);
        s.attack_con = 1;
        s.knight_sprite_image = 2.5;
        s.attack_timer = 0;
      }
    }
  } else if (s.attack_con === 1) {
    s.attack_timer++;
    s.knight_sprite_image = approach(s.knight_sprite_image, 5, 1);
    s.sprite_index = KS[s.knight_sprite];
    s.image_index = s.knight_sprite_image;
    if (s.knight_sprite_image === 3.5) {
      const p = r.create(camx, camy, 'obj_particle_generic');
      p.sprite_index = 'spr_whitepx';
      p.image_xscale = 640;
      p.image_yscale = 480;
      p.image_alpha = 1.2;
      p.fade_rate = 0.15;
      if (lowflash(r)) {
        p.image_alpha = 0.4;
        p.fade_rate = 0.04;
      }
      r.snd.play('snd_explosion_firework', 0.8, 1);
      r.snd.play('snd_explosion_firework', 0.6, 0.6);
      r.snd.play('snd_explosion_firework', 0.6, 0.8);
      r.with('obj_knight_roaring_star', (b) => {
        b.spec = 0;
        b.outbound = true;
        b.con = 101;
      });
    }
    if (s.attack_timer === 45) {
      s.attack_con = 2;
      s.attack_timer = 0;
      s.attack_ind = 0;
      if (sideB) s.attack_ind = -8;
    }
  } else if (s.attack_con === 2) {
    s.attack_timer++;
    if (s.attack_timer % 2 === 0) {
      lerpvar(r, s, 'fake_xoff', s.fake_xoff, r.rng.irange(-48, 48), 2);
      lerpvar(r, s, 'fake_yoff', s.fake_yoff, r.rng.irange(-36, 36), 2);
      s.attack_ind++;
      s.final_xs = -s.final_xs;
      s.knight_sprite_image = 4;
      s.knight_sprite_speed = -1;
      r.snd.stop('snd_knight_cut2');
      r.snd.play('snd_knight_cut2');
      for (let n = 0; n < 2; n++) {
        const lx = r.rng.irandom(639);
        const ly = r.rng.irandom(419);
        const lr = r.rng.irandom(360);
        const line = r.create(lx, ly, 'obj_marker');
        line.sprite_index = 'spr_roaringknight_finalslash_mask';
        line.image_speed = 0;
        line.flag = 'finalslash';
        line.visible = false;
        line.mask_index = 'spr_roaringknight_finalslash_mask';
        line.image_xscale = 0.2;
        line.image_yscale = 160;
        line.image_angle = lr;
        line.image_blend = C.red;
        const a = grow(r, line, {
          target: line, x: line.x, y: line.y, sprite_index: line.sprite_index, image_speed: 0, image_index: 0,
          image_xscale: line.image_xscale, image_yscale: line.image_yscale, image_angle: line.image_angle,
          image_blend: C.red, visible: false, xrate: 1.4, yrate: 0, fade: 0,
        });
        lerpvar(r, a, 'image_alpha', 0.8, 0, 6);
        lerpvar(r, a, 'xrate', 1.4, 0, 6);
        a.destroytime = 5;
        s.final_lines.push(line);
        const k = grow(r, s, {
          target: -1, visible: false, x: knightX, y: knightY, sprite_index: KS[s.knight_sprite], image_index: 3,
          image_xscale: 2 * s.final_xs, xrate: 0, yrate: 0,
        });
        k.hspeed = r.rng.range(-8, 8);
        k.vspeed = r.rng.range(-8, 8);
      }
    }
    if (s.attack_ind >= 15) {
      r.snd.play('snd_knight_jump', 0.9, 0.6);
      r.snd.play('snd_knight_jump', 0.9, 0.85);
      s.attack_con = 3;
      s.attack_timer = 0;
      s.knight_sprite_speed = 0;
      s.knight_sprite_image = 1;
      lerpvar(r, s, 'fake_xoff', s.fake_xoff, 0, 28, 2, 'out');
      lerpvar(r, s, 'fake_yoff', s.fake_yoff, 100 - s.fake_y, 28, 2, 'out');
      lerpvar(r, s, 'knight_sprite_image', 1, 2.4, 28);
    }
  } else if (s.attack_con === 3) {
    const finalY = s.fake_y + s.fake_yoff;
    s.attack_max = (4 + Math.abs(finalY - 100)) / 4;
    s.attack_timer++;
    if (s.attack_timer >= s.attack_max) {
      s.attack_timer = 0;
      if (!lowflash(r)) {
        const a = grow(r, s, {
          x: knightX, y: knightY, sprite_index: KS[s.knight_sprite], image_speed: 0, image_index: s.knight_sprite_image,
          image_alpha: 1, image_xscale: 2.5 * s.final_xs, image_yscale: 2.5, visible: false, xrate: 0, yrate: 0, fade: 0,
        });
        lerpvar(r, a, 'image_yscale', 2.5, 2, 11);
        lerpvar(r, a, 'image_xscale', 2.5 * s.final_xs, 2 * s.final_xs, 11);
        lerpvar(r, a, 'image_alpha', 0.6, 0, 11);
        a.destroytime = 10;
      }
    }
    if (finalY <= 100) {
      s.attack_timer = 0;
      s.attack_con = 4;
      lerpvar(r, s, 'knight_sprite_image', 2, 5, 3);
    }
  } else if (s.attack_con === 4) {
    s.attack_timer++;
    if (s.attack_timer === 1) {
      r.snd.stop('snd_knight_jump');
      r.snd.play('snd_knight_cut', 0.8, 0.8);
      r.snd.play('snd_knight_cut2', 0.8, 0.6);
      for (const l of s.final_lines) {
        if (!l || l.dead) continue;
        l.image_blend = C.white;
        l.image_xscale = 0.4;
        const a = grow(r, l, {
          target: l, x: l.x, y: l.y, sprite_index: l.sprite_index, image_speed: 0, image_index: 0,
          image_xscale: 0.6, image_yscale: l.image_yscale, image_angle: l.image_angle, image_blend: C.white,
          visible: false, xrate: 1.2, yrate: 0, fade: 0,
        });
        lerpvar(r, a, 'image_alpha', 0.75, 0, 3);
        lerpvar(r, a, 'xrate', 1, 0, 3);
        a.destroytime = 3;
      }
    }
    if (s.attack_timer === 2) {
      s.final_hit = 0;
      s.final_kill = 0;
      const h = r.find('obj_heart');
      for (const hb of s.final_lines) {
        s.image_xscale = 0.3; // (sets the Knight's own scale, not the line's)
        if (hb && !hb.dead && h) {
          // place_meeting(x + camerax(), y + cameray(), obj_heart)
          const ox = hb.x;
          const oy = hb.y;
          hb.x += r.camera.x;
          hb.y += r.camera.y;
          const hit = instancesCollide(hb, h);
          hb.x = ox;
          hb.y = oy;
          if (hit && r.g.inv < 0) {
            s.final_hit = 1;
            hb.target = 3;
            r.scrDamageAllMaxhp(hb, 0.75, true, false);
            r.g.inv = r.g.invc * 30;
          }
        }
        if (r.allPartyBelowZero && r.allPartyBelowZero()) {
          s.final_kill = 1;
          r.setAllHp(1);
          r.musicVolume(0);
        }
        s.image_xscale = 0.2;
      }
    }
    if (s.attack_timer === 3) {
      s.attack_con = 5;
      s.attack_timer = -1;
      r.create(0, 0, 'obj_screenshatterfx');
      r.with('obj_heart', (h) => { h.sprite_index = 'spr_nothing'; });
    }
  } else if (s.attack_con === 5) {
    s.attack_con = 6;
    if (s.final_hit) s.attack_timer = -6;
    const hb = s.hideback;
    if (hb && !hb.dead) {
      hb.depth = (r.battleDepth ?? 0) - 999;
      if (s.final_kill === 0) lerpvar(r, hb, 'image_alpha', 1, 0, 45);
    }
    r.with(OBJ_KNIGHT, (k) => {
      k.image_alpha = 1;
      k.state = 0;
    });
    r.snd.play('snd_impact', 0.6, 1);
    s.stop = true;
    r.with('obj_growtangle', (gt) => {
      gt.visible = false;
      gt.growcon = 3;
      gt.timer = 0;
    });
    r.destroyAll('obj_knight_pointing_starchild');
    r.with('obj_heart', (h) => { h.visible = false; });
  } else if (s.attack_con === 6) {
    s.attack_timer++;
    if (s.attack_timer === 1) {
      r.snd.play('snd_glassbreak', 0.8, 0.8);
      r.snd.play('snd_glassbreak', 0.78, 0.7);
      r.snd.play('snd_glassbreak', 0.76, 0.6);
      r.snd.play('snd_glassbreak', 0.74, 0.5);
      r.snd.play('snd_glassbreak', 0.72, 0.4);
    }
    r.g.turntimer = 4;
    if (s.final_kill && s.attack_timer > 1) {
      s.attack_timer = 2;
      if (!r.exists('obj_screenshatterfx')) {
        // audio_stop_all(); room_goto(PLACE_FAILURE): the game over
        if (r.forceGameOver) r.forceGameOver();
      }
    }
    if (s.attack_timer >= 60) {
      r.g.turntimer = -1;
      r.destroyAll('obj_heart');
    }
  }
  s.sprite_index = KS[s.knight_sprite];
  s.image_index = s.knight_sprite_image;
}

// event_user(12): the party's HP, shown at the bottom once a star hits
function hpBars(s, r, g) {
  if (!s.hp_surf) s.hp_surf = canvas(360, 32);
  const hg = s.hp_surf.getContext('2d');
  hg.clearRect(0, 0, 360, 32);
  const members = r.partyList ? r.partyList() : [];
  const xs = 180 - members.length * 60;
  members.forEach((m, i) => {
    const hero = HEROES[m.id];
    const x = xs + i * 120;
    hg.fillStyle = C.black;
    hg.fillRect(x, 0, 120, 33);
    let ind = 0;
    if (m.action === 10 && m.hp > 0) ind = 4;
    drawSprite(hg, hero.head, ind, x + 3, 4);
    let tc = '#ffffff';
    if (m.hp / m.maxhp <= 0.25) tc = '#ffff00';
    if (m.hp <= 0) tc = '#ff0000';
    const gl = r.sideB && r.knight.k_gloom ? r.knight.k_gloom[m.charId] : 0;
    drawSpriteNumber(hg, 'spr_numbersfontsmall', m.hp, x + 72, 4, { align: 'right', color: gl > 0 ? '#1346d6' : tc });
    drawSprite(hg, 'spr_hpslash', 0, x + 71, 2);
    drawSpriteNumber(hg, 'spr_numbersfontsmall', m.maxhp, x + 117, 4, { align: 'right', color: tc });
    hg.fillStyle = C.black;
    hg.fillRect(x + 39, 16, 78, 11);
    hg.fillStyle = '#800000';
    hg.fillRect(x + 40, 17, 76, 9);
    if (m.hp > 0 && m.maxhp > 0) {
      hg.fillStyle = UI.hpColor[m.id];
      hg.fillRect(x + 40, 17, Math.ceil((m.hp / m.maxhp) * 75) + 1, 9);
      if (gl > 0) {
        const lx = Math.ceil(((m.hp - gl) / m.maxhp) * 75);
        const rx = Math.ceil((m.hp / m.maxhp) * 75);
        hg.fillStyle = '#1346d6';
        hg.fillRect(x + 40 + lx, 17, rx - lx + 1, 9);
      }
    }
  });
  g.save();
  g.globalAlpha = s.hp_alpha;
  g.drawImage(s.hp_surf, r.camera.x + 140, r.camera.y + 448 + s.hp_y);
  g.restore();
}

// scr_draw_outline_ext at a screen position (the sprite drawn white,
// offset around itself)
function drawOutlineAt(g, spr, frame, x, y, xs, ys, angle, alpha, size) {
  if (!(alpha > 0)) return;
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    drawSprite(g, spr, frame, x + ox * size, y + oy * size, xs, ys, angle, alpha, C.white);
  }
}

// --- obj_knight_roaring_star ---------------------------------------------------------------
defineObject('obj_knight_roaring_star', {
  parent: 'obj_regularbullet',
  sprite: 'spr_knight_bullet_star',
  create(s) {
    bulletInit(s);
    s.image_xscale = 0;
    s.image_yscale = 0;
    s.even = false;
    s.destroyonhit = 0;
    s.timer = 0;
    s.con = 0;
    s.growstart = 0;
    s.playSound = true;
    s.beamflicker = 0;
    s.split = 0;
    s.outbound = false;
    s.splitmax = 14;
    s.splitease = 0;
    s.finalx = 0;
    s.damage = 206;
    s.element = 5;
    s.spec = 0;
  },
  step(s, r) {
    const camx = r.camera.x;
    const camy = r.camera.y;
    if (s.spec === 1) s.outbound = false;
    if (s.x < camx - s.sprite_width || s.x > camx + CW + s.sprite_width || s.y < camy - s.sprite_height || s.y > camy + 480 + s.sprite_height) {
      if (s.outbound) { r.destroy(s); return; }
    } else {
      s.outbound = true;
    }
    if (s.con === 1) {
      s.friction = 0.5;
      s.con++;
    } else if (s.con === 2) {
      if (s.speed === 0 && s.gravity === 0) {
        s.gravity = 0.1;
        s.gravity_direction = s.direction - 180;
        s.friction = 0;
        if (s.split) {
          const finaltime = 54 - s.timer;
          const len = 0.5 * s.gravity * finaltime * finaltime;
          const subx = s.x - camx + lengthdirX(len, s.gravity_direction);
          const suby = s.y - camy + lengthdirY(len, s.gravity_direction);
          s.finalx = subx - suby / 2;
        }
      }
      s.timer++;
      if (s.timer >= 40 && !s.split) {
        s.timer = 0;
        s.con++;
        if (s.playSound) r.snd.play('snd_explosion_firework');
      }
      s.growstart = s.image_xscale;
    } else if (s.con === 2.5) {
      if (s.split === 1) {
        s.speed = 0;
        s.gravity = 0;
        s.sprite_index = 'spr_knight_bullet_star_top';
        s.timer = -10;
        s.split = 2;
      }
      s.timer++;
      s.splitease = easeOut(clamp01(s.timer / 20), 4) * s.splitmax * s.image_xscale;
      if (s.timer === 20) {
        s.con = 3;
        s.timer = 0;
      }
    } else if (s.con === 3) {
      s.timer++;
      s.image_xscale = s.growstart + clamp01(s.timer / 2);
      s.image_yscale = s.growstart + clamp01(s.timer / 2);
      if (s.timer === 3) burst(s, r, false);
      if (s.timer >= 4) { pop(s, r); return; }
    }
    if (s.con === 101) {
      s.timer++;
      if (s.timer === 3) burst(s, r, true);
      if (s.timer >= 4) { pop(s, r); return; }
    }
  },
  // User event 5 (the SOUL touching it)
  user5(s, r) {
    if (s.active === 1) {
      const h = r.heart;
      const hitbox = h && h.sprite_index === 'spr_dodgeheart_smaller_2px' ? 0 : 2;
      if (!preciseHit(r, s, hitbox)) return;
      if (r.exists('obj_knight_roaring2')) {
        r.user(r.find(OBJ_KNIGHT), 2);
      } else {
        if (s.target !== 3) r.scrDamage(s);
        if (s.target === 3) r.scrDamageAll(s);
      }
      if (s.destroyonhit === 1) r.destroy(s);
    }
  },
  // drawn only by obj_knight_roaring2
  draw() {},
});

// the six star children of a bursting star
function burst(s, r, final) {
  let angle = 90;
  for (let i = 0; i < 6; i++) {
    if (final) angle = [90, 147, 213, 270, 327, 33][i];
    // (the _xx/_yy offsets of split stars are worked out but not used)
    const d = childBullet(r, s, s.x, s.y, 'obj_knight_pointing_starchild');
    d.image_angle = angle;
    d.direction = angle;
    if (final) {
      d.speed = 5;
      d.friction = 0;
      d.image_xscale = s.image_xscale;
      d.image_yscale = s.image_yscale;
      d.deceleration = 0.04;
    } else {
      d.speed = 1;
      d.friction = -0.1;
      d.image_xscale = s.image_xscale * 0.5;
      d.image_yscale = s.image_yscale * 0.5;
      d.deceleration = 0.15;
      if (i === 1 || i === 4) angle += 57;
      else angle += 66;
    }
  }
}
function pop(s, r) {
  const sp = getSprite(s.sprite_index);
  if (sp) {
    s.image_xscale = (s.sprite_width + 16) / sp.w;
    s.image_yscale = (s.sprite_height + 16) / sp.h;
  }
  const a = afterimage(r, s);
  a.fadeSpeed *= 3;
  r.destroy(s);
}

// scr_childbullet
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

// star user event 0: the star (before it bursts)
function starUser0(b, r, g) {
  const sp = getSprite(b.sprite_index);
  if (!sp) return;
  const xs = (b.sprite_width + 16) / sp.w;
  const ys = (b.sprite_height + 16) / sp.h;
  const sx = b.x - r.camera.x;
  const sy = b.y - r.camera.y;
  if (b.split < 2) {
    drawSprite(g, b.sprite_index, 0, sx, sy, xs, ys, b.image_angle, b.image_alpha, b.image_blend);
  } else {
    drawSprite(g, 'spr_knight_bullet_star_top', 0, sx + b.splitease / 2, sy + b.splitease, xs, ys, b.image_angle, b.image_alpha, b.image_blend);
    drawSprite(g, 'spr_knight_bullet_star_bottom', 0, sx - b.splitease / 2, sy - b.splitease, xs, ys, b.image_angle, b.image_alpha, b.image_blend);
  }
}
// star user event 1: the star charging and its beams
function starUser1(b, r, g) {
  const sp = getSprite(b.sprite_index);
  if (!sp) return;
  const xs = (b.sprite_width + 16) / sp.w;
  const ys = (b.sprite_height + 16) / sp.h;
  const alpha = (Math.sin(b.timer * 3) + 1) * 0.25;
  const sx = b.x - r.camera.x;
  const sy = b.y - r.camera.y;
  const topx = sx + b.splitease / 2;
  const topy = sy + b.splitease;
  const botx = sx - b.splitease / 2;
  const boty = sy - b.splitease;
  if (b.con === 2 || b.con === 2.5 || b.con === 3) {
    let a = 1;
    let length = 120;
    if (b.con === 2) {
      a = clamp01(b.timer / 30 - alpha);
      length = 50 * clamp01(b.timer / 30 - (b.timer % 2) * 0.75) + 50;
    }
    g.save();
    g.globalCompositeOperation = 'lighter';
    drawBeam(g, topx, topy, length, 10, 90, C.white, C.black, a);
    drawBeam(g, botx, boty, length, 10, 156, C.white, C.black, a);
    drawBeam(g, topx, topy, length, 10, 24, C.white, C.black, a);
    drawBeam(g, botx, boty, length, 10, 270, C.white, C.black, a);
    drawBeam(g, topx, topy, length, 10, 336, C.white, C.black, a);
    drawBeam(g, botx, boty, length, 10, 204, C.white, C.black, a);
    g.restore();
  }
  if (b.con === 1 || b.con === 2 || b.con === 2.5) {
    const color = mergeColor(C.white, STAR_BLUE, clamp01(b.timer / 30));
    drawSprite(g, b.sprite_index, 1, topx, topy, xs + 0.1, ys + 0.1, 0, alpha, C.white);
    drawSprite(g, b.sprite_index, 0, topx, topy, xs, ys, 0, 1, color);
    if (b.split >= 2) {
      drawSprite(g, 'spr_knight_bullet_star_bottom', 1, botx, boty, xs + 0.1, ys + 0.1, 0, alpha, C.white);
      drawSprite(g, 'spr_knight_bullet_star_bottom', 0, botx, boty, xs, ys, 0, 1, color);
    }
  }
  if (b.con === 3 || b.con === 4) {
    const pa = (Math.sin(b.timer * 6) + 1) * 0.25;
    drawSprite(g, b.sprite_index, 2, topx, topy, xs + 0.1, ys + 0.1, 0, pa, C.white);
    drawSprite(g, b.sprite_index, 2, topx, topy, xs, ys, 0, 1, C.white);
    if (b.split >= 2) {
      drawSprite(g, 'spr_knight_bullet_star_bottom', 2, botx, boty, xs + 0.1, ys + 0.1, 0, pa, C.white);
      drawSprite(g, 'spr_knight_bullet_star_bottom', 2, botx, boty, xs, ys, 0, 1, C.white);
    }
  }
}

// --- obj_screenshatterfx ---------------------------------------------------------------------
// The screen breaks into ~119 pieces of glass that spin and fall.
const SHATTER = { atlas: null, meta: null };
(function loadShatter() {
  if (typeof Image === 'undefined') return;
  const img = new Image();
  img.src = 'assets/sprites/spr_battleshatter_pieces_atlas.png';
  SHATTER.atlas = img;
  fetch('assets/shatter.json').then((res) => res.json()).then((m) => { SHATTER.meta = m; }).catch(() => {});
}());
const SHATTER_ORIGINS = [[13, 38], [39, 69], [48, 10], [69, 32], [96, 37], [141, 34], [127, 96], [115, 64], [204, 8], [176, 22], [256, 7], [262, 38], [213, 56], [243, 92], [326, 8], [366, 10], [395, 41], [432, 12], [532, 7], [584, 13], [621, 37], [535, 40], [486, 37], [448, 54], [483, 85], [524, 113], [574, 82], [614, 120], [538, 146], [583, 154], [18, 110], [16, 158], [180, 105], [222, 128], [301, 43], [337, 71], [288, 127], [384, 110], [340, 148], [412, 165], [437, 138], [477, 143], [516, 165], [609, 177], [91, 133], [548, 201], [616, 221], [15, 238], [30, 200], [54, 164], [128, 153], [178, 144], [211, 182], [152, 295], [114, 228], [132, 191], [149, 266], [176, 235], [314, 173], [339, 210], [404, 209], [567, 242], [523, 253], [540, 301], [588, 306], [617, 272], [253, 205], [288, 228], [245, 262], [73, 215], [73, 249], [103, 282], [74, 319], [22, 287], [474, 221], [449, 257], [492, 296], [391, 258], [391, 300], [491, 343], [433, 344], [265, 296], [259, 414], [333, 406], [306, 304], [349, 315], [388, 363], [262, 341], [209, 353], [256, 384], [296, 367], [337, 368], [380, 386], [160, 334], [12, 350], [114, 351], [608, 341], [581, 380], [626, 466], [607, 426], [96, 385], [133, 414], [89, 436], [47, 401], [18, 443], [157, 446], [104, 468], [198, 430], [244, 443], [514, 385], [500, 431], [546, 470], [349, 439], [395, 422], [430, 435], [461, 469], [244, 473], [366, 471], [303, 462]];
let shardId = 0;

defineObject('obj_screenshatterfx', {
  create(s, r) {
    s.depth = -999999990;
    s.shatter_flipX = r.rng.choose(0, 1);
    s.shatter_flipY = r.rng.choose(0, 1);
    // screen_spr: a copy of the screen as it is now
    const src = r.g2d ? r.g2d.canvas : null;
    s.screen = canvas(640, 480);
    if (src) s.screen.getContext('2d').drawImage(src, 0, 0, src.width, src.height, 0, 0, 640, 480);
    s.shat_surf = canvas(640, 480);
    s.sh_amt = SHATTER.meta ? SHATTER.meta.frames.length : 119;
    s.sh_max = 2;
    s.sh_cycle = Math.ceil(s.sh_amt / s.sh_max);
    s.bg_alpha = 1;
    s.timer = -s.sh_max;
    s.cur_shatter = 0;
    s.shatter_insts = [];
    s.shatter_spr = [];
    s.shatter_blend = [C.white, '#0000ff'];
    s.shatter_delay = 0;
    s.shatter_actives = 0;
    s.shatter_power = 1;
    s.shatter_scaleshit = 0.025;
    for (const rate of [0.04, 0.07]) {
      const a = r.create(r.camera.x + 320, r.camera.y + 240, 'obj_afterimage_screen');
      a.depth = s.depth - 1;
      a.xrate = rate;
      a.yrate = rate;
      a.faderate = 0.12;
      a.draw_end = true;
    }
    r.with('obj_knight_roaring2', (k) => {
      if (k.final_hit) {
        s.shatter_blend = [mergeColor(C.white, C.red, 0.6), mergeColor('#0000ff', C.red, 0.6)];
        s.shatter_delay = 6;
        if (r.dmgKillTimer) r.dmgKillTimer(-30);
      }
    });
    if (r.sideB) {
      s.shatter_power = r.rng.range(1.4, 1.6);
      s.shatter_scaleshit = 0.07;
    }
    makePieces(s, r);
  },
  step(s, r) {
    s.timer++;
    s.visible = true;
    if (s.cur_shatter < s.sh_amt) {
      makePieces(s, r);
      return;
    }
    if (s.shatter_actives <= 0) { r.destroy(s); return; }
    for (const p of s.shatter_insts) {
      if (!p || p.dead || !p.active) continue;
      if (p.delay > 0) {
        p.delay--;
        p.x = p.xstart + r.rng.irange(-p.delay, p.delay) / 2;
        p.y = p.ystart + r.rng.irange(-p.delay, p.delay) / 2;
      } else {
        p.x += p.hsp * p.scaler;
        p.y += p.vsp * p.scaler;
        p.vsp += p.grav;
        const a = afterimageFast(r, p);
        a.fadeSpeed = 0.24;
        a.x += r.camera.x;
        a.y += r.camera.y;
        p.spin += p.spin_amt;
        let rspin = p.spin % 360;
        p.image_angle += p.rot;
        if (rspin >= 180) rspin = 360 - rspin;
        if (rspin <= 90) p.image_xscale = (90 - rspin) / 90;
        else p.image_xscale = (rspin - 90) / -90;
        if (p.image_xscale > 0) p.image_blend = s.shatter_blend[0];
        else p.image_blend = s.shatter_blend[1];
        if (p.y > 1200) {
          s.shatter_actives--;
          p.active = false;
        } else {
          p.scaler += Math.abs(p.sc_amt);
        }
      }
    }
  },
  draw(s, r, g) {
    const camX = r.camera.x;
    const camY = r.camera.y;
    if (s.timer < 0) {
      g.drawImage(s.screen, camX, camY, 640, 480);
      return;
    }
    for (const p of s.shatter_insts) {
      if (!p || p.dead || !p.active) continue;
      const offset = Math.floor(pointDistance(0, 0, p.offX, p.offY) / 2.5);
      const offdir = pointDirection(0, 0, p.offX, p.offY);
      let xs = p.image_xscale * p.scaler;
      let ys = p.image_yscale * p.scaler;
      if (Math.abs(xs) < 0.05) xs = xs > 0 ? 0.05 : -0.05;
      if (Math.abs(ys) < 0.2) ys = ys > 0 ? 0.05 : -0.05;
      const edge = mergeColor(p.image_blend, '#0000ff', 0.3);
      for (let o = offset; o < 0; o--) {
        drawSprite(g, p.sprite_index, 0, camX + p.x + lengthdirX(o, offdir), camY + p.y + lengthdirY(o, offdir), xs * 1.04, ys * 1.04, p.image_angle, p.image_alpha, edge);
      }
      drawSprite(g, p.sprite_index, 0, camX + p.x, camY + p.y, p.image_xscale * 1.04 * p.scaler, p.image_yscale * 1.04 * p.scaler, p.image_angle, p.image_alpha, edge);
      drawSprite(g, p.sprite_index, 0, camX + p.x, camY + p.y, xs * 0.98, ys * 0.98, p.image_angle, p.image_alpha, p.image_blend);
    }
  },
  cleanup(s, r) {
    for (let i = 0; i < s.shatter_insts.length; i++) {
      const p = s.shatter_insts[i];
      if (p && !p.dead) {
        r.with('obj_afterimage', (a) => { if (a.sprite_index === p.sprite_index) r.destroy(a); });
        r.destroy(p);
      }
      const name = s.shatter_spr[i];
      if (name) setTimeout(() => freeSprite(name), 1000);
    }
    s.shat_surf = null;
    s.screen = null;
  },
});

// Cut the next pieces out of the screen copy (two frames' worth per call)
function makePieces(s, r) {
  const meta = SHATTER.meta;
  for (let n = 0; n < s.sh_cycle; n++) {
    const i = s.cur_shatter;
    if (i >= s.sh_amt) break;
    let sx = SHATTER_ORIGINS[i][0];
    if (s.shatter_flipX) sx = 640 - sx;
    let sy = SHATTER_ORIGINS[i][1];
    if (s.shatter_flipY) sy = 480 - sy;
    const sxx = 320 - sx;
    const syy = 240 - sy;
    // the screen, moved so this piece's point is in the middle, cut to the
    // piece's shape (the mask frame, flipped like the origins)
    const sg = s.shat_surf.getContext('2d');
    sg.globalCompositeOperation = 'source-over';
    sg.clearRect(0, 0, 640, 480);
    sg.drawImage(s.screen, sxx, syy, 640, 480);
    if (meta && SHATTER.atlas && SHATTER.atlas.complete) {
      const [ax, ay, w, h, ox, oy] = meta.frames[i];
      sg.globalCompositeOperation = 'destination-in';
      sg.save();
      sg.translate(320 + sxx, 240 + syy);
      sg.scale(1 - s.shatter_flipX * 2, 1 - s.shatter_flipY * 2);
      sg.drawImage(SHATTER.atlas, ax, ay, w, h, ox - 320, oy - 240, w, h);
      sg.restore();
      sg.globalCompositeOperation = 'source-over';
    }
    const pc = canvas(170, 140);
    pc.getContext('2d').drawImage(s.shat_surf, 235, 170, 170, 140, 0, 0, 170, 140);
    const name = `__shard${shardId++}`;
    registerSprite(name, { img: pc, w: 170, h: 140, ox: 85, oy: 70 });
    s.shatter_spr[i] = name;
    const p = r.create(sx, sy, 'obj_marker');
    p.sprite_index = name;
    p.image_speed = 0;
    p.active = 1;
    p.depth = s.depth;
    p.visible = false;
    p.grav = 0.85;
    p.hsp = (sx - 320) / 320;
    p.vsp = (sy - 240) / 240;
    p.offX = p.hsp * 9;
    p.offY = p.vsp * 9;
    p.sc_amt = Math.abs(p.hsp * s.shatter_scaleshit);
    p.scaler = 1;
    // random(16, 17) etc.: random() takes one argument, so these are
    // random(16), random(10), random(-1)...
    p.hsp *= r.rng.random(16) * s.shatter_power;
    p.vsp *= r.rng.random(10) * s.shatter_power;
    p.vsp -= 6;
    p.image_angle = r.rng.random(-1);
    p.rot = r.rng.random(-6);
    p.spin = 3600;
    p.spin_amt = r.rng.random(-18);
    p.delay = s.shatter_delay;
    if (p.delay > 0) {
      p.x += r.rng.irandom(-2);
      p.y += r.rng.irange(-2, 2);
      p.xstart = p.x;
      p.ystart = p.y;
    }
    s.shatter_insts[i] = p;
    s.cur_shatter++;
    s.shatter_actives++;
  }
}

// --- obj_afterimage_fade_to_white (Suspense) -------------------------------------------------
defineObject('obj_afterimage_fade_to_white', {
  create(s) {
    s.fadeSpeed = 0.13;
    s.con = 0;
    s.whitealpha = 0;
  },
  draw(s, r, g) {
    r.drawSelf(s);
    if (s.con === 0) s.whitealpha += s.fadeSpeed;
    if (s.whitealpha >= 1) {
      s.con = 1;
      s.whitealpha = 1;
      s.image_alpha = 0;
    }
    if (s.con === 1) {
      s.whitealpha -= s.fadeSpeed;
      if (s.whitealpha < 0) { r.destroy(s); return; }
    }
    // d3d_set_fog(true, c_white): the sprite in solid white
    drawWhite(g, s.sprite_index, s.image_index, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, s.whitealpha);
  },
});

// a sprite drawn as solid white (d3d fog)
export function drawWhite(g, spr, frame, x, y, xs, ys, angle, alpha) {
  if (!(alpha > 0)) return;
  drawSilhouette(g, spr, frame, x, y, xs, ys, angle, alpha, C.white);
}
