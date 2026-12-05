// Vortex (attackChoice 2, phase 1): obj_dbulletcontroller type 108 (the
// Knight's sword rain, obj_knight_swordfall + obj_fallingsword) and type 154
// (the sword vortex around the box, obj_sword_vortex_manager +
// obj_sword_vortex), ported from the Kaizo Roaring Knight v3.0 code.

import { defineObject } from '../gml/runtime.js';
import { bulletInit, afterimage, lerpvar, scriptDelayed, getBox, gmTrue, bulletInherit } from '../gml/base.js';
import { registerControllerType } from '../gml/controller.js';
import { swordColor, C } from '../gml/helpers.js';
import { lengthdirX, lengthdirY, pointDirection, lerp, clamp, approach, gmlRound } from '../core/gml.js';
import { drawSprite } from '../core/assets.js';
import { handOverTo, warpOn, NEXT_KNIGHT } from './combo.js';

const mean = (...v) => v.reduce((a, b) => a + b, 0) / v.length;


// --- controller type 108: the sword rain ---------------------------------------
registerControllerType(108, (s, r) => {
  if (s.made === false || s.made === 0) {
    r.g.turntimer = 600;
    s.made = true;
    s.creatorid.image_alpha = 0;
    const sf = r.create(s.creatorid.x, s.creatorid.y, 'obj_knight_swordfall');
    sf.target = 3;
    sf.difficulty = s.difficulty;
    bulletInherit(s, sf);
    sf.turn_type = 'full';
    sf.turn_segment = -1;
    sf.next_up = -999;
    sf.turn_segment = 0;
    r.user(sf, 0);
  }
});

// --- controller type 154: the sword vortex --------------------------------------
registerControllerType(154, (s, r) => {
  if (!s.made) {
    const gt = r.find('obj_growtangle');
    const m = r.create(gt.x, r.camera.y, 'obj_sword_vortex_manager');
    bulletInherit(s, m);
    m.variant = s.difficulty;
    m.damage = s.damage;
    s.made = true;
  }
});

// A falling sword's usual setup: it flips in, spins once and fades in.
function swordAppear(r, w, ys, extra) {
  lerpvar(r, w, 'image_yscale', 0, -ys, 8);
  scriptDelayed(r, w, 8, (t) => lerpvar(r, t, 'image_yscale', -ys, ys, 8));
  lerpvar(r, w, 'image_angle', w.image_angle, w.image_angle + 360, 16, 1, 'out');
  lerpvar(r, w, 'image_alpha', 0, 1, 16, 1, 'out');
  if (extra) extra(w);
}

// The big final swords (Alarm 1).
function finalSword(r, x, y, tx, ty, gain) {
  const w = r.create(x, y, 'obj_fallingsword');
  w.image_angle = pointDirection(w.x, w.y, tx, ty);
  w.direction = w.image_angle;
  w.speed = -6;
  w.speed_gain = gain;
  w.image_xscale = 2;
  lerpvar(r, w, 'image_yscale', 0, -2, 8);
  scriptDelayed(r, w, 8, (t) => lerpvar(r, t, 'image_yscale', -2, 2, 8));
  lerpvar(r, w, 'image_angle', w.image_angle, w.image_angle + 360, 16, 1, 'out');
  lerpvar(r, w, 'image_alpha', 0, 1, 16, 1, 'out');
  w.finalsword = true;
  w.grazepoints = 30;
  return w;
}

// --- obj_knight_swordfall -----------------------------------------------------------
defineObject('obj_knight_swordfall', {
  parent: 'obj_bulletparent',
  sprite: 'spr_roaringknight_attack_ol',
  create(s) {
    bulletInit(s);
    s.image_xscale = 2;
    s.image_yscale = 2;
    s.image_speed = 0;
    s.swordcount = 1;
    s.countdowner = 29;
    s.countdown = 45;
    s.turn_type = 'full';
    s.turn_segment = -1;
    s.next_up = -1;
    s.next_next_up = -1;
    s.turn_time = 160;
    s.local_turntimer = 0;
    s.anchor_x = s.x;
    s.anchor_y = s.y;
    s.dip = 2;
    s.difficulty = 0;
    s.forcexfix = false;
    s._siner = 0;
    s.element = 5;
  },
  user0(s, r) {
    const startLike = (lt, cdr, cd) => {
      s.local_turntimer = lt;
      s.countdowner = cdr;
      s.countdown = cd;
      s.turn_time = 40;
      s.sprite_index = 'spr_roaringknight_point_ol';
      lerpvar(r, s, 'image_index', 0, 4, 8);
      lerpvar(r, s, 'x', s.x, getBox(r, 0) + 60, 20, 1, 'out');
      lerpvar(r, s, 'y', s.y, mean(getBox(r, 1), getBox(r, 3)) - 110, 20, 1, 'out');
    };
    if (s.turn_type === 'full') { s.local_turntimer = 324; s.alarm[5] = 4; }
    if (s.turn_type === 'start') startLike(120, 20, 2);
    if (s.turn_type === 'end') {
      r.with('obj_knight_warp', (w) => { w.x = r.camera.x + 444; w.y = r.knight.ystart; });
      s.x = r.camera.x + 444;
      s.y = r.knight.ystart;
      s.local_turntimer = 244;
      s.countdowner = 16;
      s.countdown = 20;
      s.alarm[5] = 4;
    }
    if (s.turn_type === 'short start') startLike(70, 10, 2);
    if (s.turn_type === 'short mid') startLike(80, 20, 2);
    if (s.turn_type === 'short end') { s.local_turntimer = 214; s.countdowner = 10; s.countdown = 20; s.alarm[5] = 4; }
  },
  // The Knight swings and the first big sword drops from him.
  alarm0(s, r) {
    const w = r.create(s.x + s.sprite_width * 0.5, s.y + s.sprite_height * 0.5 - 30, 'obj_fallingsword');
    w.alarm[0] = 1;
    w.image_angle = -90;
    w.direction = -w.image_angle;
    w.speed = -4;
    w.old_angle = [w.image_angle, w.image_angle, w.image_angle];
    w.image_xscale = 1.5;
    w.image_alpha = 1;
    w.nosfx = true;
    lerpvar(r, w, 'image_xscale', 1.5, 2, 49, 1, 'out');
    lerpvar(r, w, 'image_yscale', 0, -3, 4, 1, 'out');
    scriptDelayed(r, w, 4, (t) => lerpvar(r, t, 'image_yscale', -3, 0, 5, 1, 'in'));
    scriptDelayed(r, w, 9, (t) => lerpvar(r, t, 'image_yscale', 0, 2.5, 6, 1, 'out'));
    scriptDelayed(r, w, 15, (t) => lerpvar(r, t, 'image_yscale', 2.5, 0, 7, 1, 'in'));
    scriptDelayed(r, w, 22, (t) => lerpvar(r, t, 'image_yscale', 0, -2.25, 8, 1, 'out'));
    scriptDelayed(r, w, 30, (t) => lerpvar(r, t, 'image_yscale', -2.25, 0, 9, 1, 'in'));
    scriptDelayed(r, w, 39, (t) => lerpvar(r, t, 'image_yscale', 0, 2, 10, 1, 'out'));
  },
  // The final big sword(s).
  alarm1(s, r) {
    const gt = r.find('obj_growtangle');
    const d = s.difficulty;
    const bx = getBox(r, 4);
    const by = getBox(r, 5);
    if (d === 0) finalSword(r, gt.x - 55 + r.rng.random(110), gt.y - 110 + r.rng.random(30), bx, by, 0.3);
    if (d === 1) {
      finalSword(r, gt.x + 55 - r.rng.random(40), gt.y - 110 + r.rng.random(30), bx, by, 0.3);
      finalSword(r, gt.x - 55 + r.rng.random(40), gt.y - 110 + r.rng.random(30), bx, by, 0.3);
    }
    if (d === 3.7) {
      finalSword(r, gt.x + 55 - r.rng.random(25), gt.y - 110 + r.rng.random(30), bx, by, 0.4);
      finalSword(r, gt.x - 55 + r.rng.random(25), gt.y - 110 + r.rng.random(30), bx, by, 0.4);
    }
    if (d === 10) {
      finalSword(r, getBox(r, 2) - 80, getBox(r, 1) + 40, bx, by + 36, 0.3);
      finalSword(r, getBox(r, 0) + 80, getBox(r, 1) + 40, bx, by + 36, 0.3);
    }
    if (d === 11) {
      const h = r.heart;
      const w = r.create(gt.x - 55 + r.rng.random(110), gt.y - 110 + r.rng.random(30), 'obj_fallingsword');
      w.x = h.x + 10 + r.rng.irange(-48, 48);
      w.image_angle = pointDirection(w.x, w.y, h.x + 10, h.y + 10);
      w.direction = w.image_angle;
      w.speed = -6;
      w.speed_gain = 0.3;
      w.image_xscale = 2;
      lerpvar(r, w, 'image_yscale', 0, -2, 8);
      scriptDelayed(r, w, 8, (t) => lerpvar(r, t, 'image_yscale', -2, 2, 8));
      lerpvar(r, w, 'image_angle', w.image_angle, w.image_angle + 360, 16, 1, 'out');
      lerpvar(r, w, 'image_alpha', 0, 1, 16, 1, 'out');
      w.finalsword = true;
      w.grazepoints = 30;
    }
    if (d === 5) {
      const w = r.create(gt.x - 110 + r.rng.random(220), gt.y - 110 + r.rng.random(30), 'obj_fallingsword');
      w.x = r.heart.xstart + 10 + r.rng.irange(-100, 100);
      w.image_angle = 270;
      w.speed_gain = 2;
      w.speed_max = 36;
      w.direction = w.image_angle;
      w.speed = -4;
      swordAppear(r, w, 1);
    }
  },
  // The Knight comes back.
  alarm2(s, r) {
    const k = r.knight;
    // (script arguments are evaluated now, when the delay is set up)
    const ky = k.y;
    lerpvar(r, s, 'y', ky + 120, ky - 20, 30, 1, 'out');
    scriptDelayed(r, s, 30, (t) => lerpvar(r, t, 'y', ky - 20, ky + 10, 20, 2, 'inout'));
    scriptDelayed(r, s, 50, (t) => lerpvar(r, t, 'y', ky + 10, ky, 10, 2, 'inout'));
    s.dip = 0;
    s.x = k.x + 10;
    s.image_xscale = 2;
    s.sprite_index = 'spr_roaringknight_sword_ol';
    s.image_angle = -90;
    lerpvar(r, s, 'image_yscale', 0, -2, 4, 1, 'in');
    scriptDelayed(r, s, 4, (t) => lerpvar(r, t, 'image_yscale', -2, 0, 5, 1, 'in'));
    scriptDelayed(r, s, 9, (t) => { t.sprite_index = 'spr_roaringknight_attack_ol_center'; });
    scriptDelayed(r, s, 9, (t) => { t.image_angle = 0; });
    scriptDelayed(r, s, 9, (t) => { t.image_xscale = 0; });
    scriptDelayed(r, s, 9, (t) => { t.image_yscale = 2; });
    scriptDelayed(r, s, 9, (t) => lerpvar(r, t, 'image_xscale', 0, 2, 6, 1, 'out'));
    s.forcexfix = true;
    s.alarm[4] = 26;
  },
  // Hand over to the next Knight of a combined attack (other attacks).
  alarm3(s, r) {
    if (s.next_up !== -999) {
      handOverTo(r, s, s.next_up, s.x, s.y, {
        after: (nk) => {
          if (nk.object_index === NEXT_KNIGHT[3]) {
            nk.timer = -8;
            nk.fake_timer = -8;
          }
          if (nk.object_index === NEXT_KNIGHT[5]) {
            warpOn(r, nk, 1);
            r.with(NEXT_KNIGHT[5], (m) => { m.alarm[0] = 1; });
          }
        },
      });
    }
    r.destroy(s);
  },
  alarm4(s, r) {
    r.destroy(s);
    r.knight.siner2 = s._siner;
  },
  alarm5(s, r) {
    lerpvar(r, s, 'image_xscale', s.image_xscale, 0, 8, 1, 'out');
    lerpvar(r, s, 'x', s.x, s.x + 110, 8, 1, 'out');
    s.alarm[0] = 8;
  },
  destroy(s, r) {
    const t = s.turn_type;
    if (t !== 'start' && t !== 'short start' && t !== 'short mid' && bulletparentCount(r) < 2) {
      r.knight.image_alpha = 1;
      r.g.turntimer = -1;
    }
  },
  step(s, r) {
    s.local_turntimer--;
    const k = r.knight;
    k.siner2 = 0;
    s.anchor_x = k.x;
    s.anchor_y = k.y;
    if (r.time % 4 === 0 && s.sprite_index !== 'spr_roaringknight_sword_ol' && s.image_alpha !== 0 && !gmTrue(s.alarm[5]) && !gmTrue(s.alarm[2])) {
      s.image_blend = C.white;
      const fade = afterimage(r, s);
      if (s.sprite_index === 'spr_roaringknight_attack_ol_center') {
        fade.x = r.camera.x + 544;
        fade.y = k.ystart + Math.cos(s._siner / 8) * 8;
      }
      fade.depth = s.creatorid ? s.creatorid.depth + 1 : k.depth + 1;
      fade.image_alpha = 0.6;
      fade.fadeSpeed = 0.04;
      fade.hspeed = 4;
    }
    // Frenzy 2: the rings under the box stop firing near the end
    if (k.myattackchoice === 102 && s.local_turntimer < 120) {
      r.with('obj_knight_weird_circle', (c) => { c.alarm[0] = 999; c.alarm[1] = 999; });
    }
    if (gmTrue(s.alarm[0])) return;
    s.countdown--;
    if (s.countdown === 0) {
      let ex = 0;
      if (s.difficulty === 1) ex = 30;
      if (s.difficulty === 5) ex = 75;
      if (s.local_turntimer < s.turn_time - ex) {
        s.countdown = 99999;
        s.local_turntimer = 99999;
        const tt = s.turn_type;
        if (tt !== 'start' && tt !== 'short start' && tt !== 'short mid') {
          s.alarm[1] = 8;
          s.alarm[2] = 60;
        }
        if (tt === 'start' || tt === 'short start' || tt === 'short mid') {
          lerpvar(r, s, 'image_index', 4, 0, 8);
          s.alarm[3] = 4;
        }
        return;
      }
      const gt = r.find('obj_growtangle');
      const h = r.heart;
      if (s.difficulty === 10) {
        const swinc = r.sideB ? 0.08 : 0.125;
        if (s.sword_xp === undefined) { s.sword_xp = -swinc; s.sword_dr = 1; }
        const boxR = h.xstart + 150;
        const boxL = h.xstart - 150;
        const boxT = getBox(r, 1) - 20;
        const gtw = boxR - boxL;
        let swx = boxL + gtw * s.sword_xp;
        const swy = boxT;
        for (const sgn of [1, -1]) {
          const w = r.create(swx, swy, 'obj_fallingsword');
          w.image_angle = 270 + 15 * sgn * s.sword_dr;
          w.direction = w.image_angle;
          w.speed = -4;
          swordAppear(r, w, 1);
          swx = boxR - gtw * s.sword_xp;
        }
        s.sword_xp += swinc * 2 * s.sword_dr;
        if (s.sword_xp > 1 || s.sword_xp < 0) {
          s.sword_xp += swinc;
          s.sword_dr = -s.sword_dr;
        }
      } else {
        const w = r.create(gt.x - 110 + r.rng.random(220), gt.y - 110 + r.rng.random(30), 'obj_fallingsword');
        if (s.difficulty === 11) w.x = h.x + 10 + r.rng.irange(-24, 24);
        if (s.difficulty === 5) w.x = h.xstart + 10 + r.rng.irange(-100, 100);
        if (s.difficulty === 11) w.image_angle = pointDirection(w.x, w.y, h.x + 10, h.y + 10);
        else w.image_angle = pointDirection(w.x, w.y, clamp(gt.x + 95 - r.rng.random(190), w.x - 20, w.x + 20), gt.y + 110);
        if (s.difficulty === 5) { w.image_angle = 270; w.speed_gain = 2; w.speed_max = 36; }
        w.direction = w.image_angle;
        w.speed = -4;
        swordAppear(r, w, 1);
      }
      if (s.difficulty === 5) {
        if (s.countdowner > 14) s.countdowner = 14;
        s.countdowner = approach(s.countdowner, 8, 0.4);
        s.countdown = gmlRound(s.countdowner - r.rng.irandom(1));
      }
      if (s.difficulty === 0) {
        s.countdowner = approach(s.countdowner, 5, 5);
        s.countdown = s.countdowner - r.rng.irandom(1);
      }
      if (s.difficulty === 1) {
        s.countdowner = approach(s.countdowner, 4, 5);
        s.countdown = s.countdowner;
      }
      if (s.difficulty === 3.7) {
        s.countdowner = approach(s.countdowner, 3, 5);
        s.countdown = s.countdowner;
      }
      if (s.difficulty === 10) s.countdown = 12 - (r.sideB ? 3 : 0);
      if (s.difficulty === 11) {
        s.countdowner = approach(s.countdowner, 8, 4);
        s.countdown = s.countdowner;
      }
    }
  },
  draw(s, r, g) {
    const k = r.knight;
    if (s.forcexfix && s.sprite_index === 'spr_roaringknight_attack_ol_center') {
      s._siner++;
      drawSprite(g, s.sprite_index, s.image_index, r.camera.x + 544, k.ystart + Math.cos(s._siner / 8) * 8, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
    } else if (s.sprite_index === 'spr_roaringknight_sword_ol') {
      s.image_blend = swordColor(r.swordType);
      drawSprite(g, s.sprite_index, s.image_index, r.camera.x + 544, s.y + Math.sin(r.time * 0.1) * s.dip + 30, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
    } else {
      drawSprite(g, s.sprite_index, s.image_index, s.x, s.y + Math.sin(r.time * 0.1) * s.dip, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
    }
  },
});

// scr_bulletparent_count: instances that are exactly obj_bulletparent.
function bulletparentCount(r) {
  return r.instances.filter((i) => !i.dead && i.object_index === 'obj_bulletparent').length;
}

// --- obj_fallingsword ------------------------------------------------------------------
defineObject('obj_fallingsword', {
  parent: 'obj_regularbullet',
  sprite: 'spr_roaringknight_sword_ol',
  create(s, r) {
    r.inherited(s, 'create');
    if (s.dead) return;
    s.slowing = 30;
    s._snd = -1;
    s.owner = null;
    s.damage = 206;
    s.element = 5;
    s.grazepoints = 12;
    s.image_yscale = 0;
    s.alarm[0] = 1;
    s.destroyonhit = 0;
    s.image_alpha = 0;
    s.timer = 0;
    s.nosfx = false;
    s.max_old = 3;
    s.old_x = [s.x, s.x, s.x];
    s.old_y = [s.y, s.y, s.y];
    s.old_angle = [s.image_angle, s.image_angle, s.image_angle];
    s.speed_gain = 0.4;
    s.speed_max = 18;
    s.finalsword = false;
  },
  alarm0(s) {
    s.alarm[2] = 16;
    if (s.finalsword) s.alarm[3] = 10;
  },
  alarm2() {},
  step(s, r) {
    r.inherited(s, 'step');
    if (s.dead) return;
    s.timer++;
    if (s.nosfx === false) {
      if (s.timer === 3) {
        r.snd.stop('snd_knight_fallingsword');
        r.snd.play('snd_knight_fallingsword', 1, 1);
      }
      // (_snd is still -1 here, so this pitch change does nothing in the game)
      if (s.timer > 2 && s.timer < 20) r.snd.pitch(s._snd, 3.3 - (s.timer - 3) / 5);
      if (s.timer === 31) {
        if (s.finalsword) r.snd.play('snd_knight_fallingsword_big', 1, 1);
      }
    } else if (s.timer === 1) {
      s._snd = r.snd.play('snd_heavy_passing');
      r.snd.volume('snd_heavy_passing', 1, 0);
    }
    for (let i = s.max_old - 1; i > 0; i--) {
      s.old_x[i] = s.old_x[i - 1];
      s.old_y[i] = s.old_y[i - 1];
      s.old_angle[i] = s.old_angle[i - 1];
    }
    s.old_x[0] = s.x;
    s.old_y[0] = s.y;
    s.old_angle[0] = s.image_angle;
    if (s.alarm[0] === -1) {
      let gain = s.speed_gain;
      if (s.speed < 0) gain = 0.4;
      s.speed = approach(s.speed, s.speed_max, 0.6 + gain * Math.sign(s.speed));
    }
    if (gmTrue(s.speed) && s.finalsword) s.speed += 2.4;
  },
  // user event 5: precise hit against the SOUL's own mask
  user5(s, r) {
    if (s.active === 1) {
      if (s.target !== 3) r.scrDamage(s);
      if (s.target === 3) r.scrDamageAll(s);
      if (s.destroyonhit === 1) r.destroy(s);
    }
  },
  draw(s, r, g) {
    const col = swordColor(r.swordType);
    s.image_blend = col;
    for (let i = s.max_old - 1; i > 0; i--) {
      drawSprite(g, s.sprite_index, 0, s.old_x[i], s.old_y[i], s.image_xscale, s.image_yscale - 0.2 * i, s.old_angle[i], s.image_alpha - 0.3 * i, col);
    }
    r.drawSelf(s);
  },
});

// --- obj_sword_vortex_manager --------------------------------------------------------
defineObject('obj_sword_vortex_manager', {
  parent: 'obj_regularbullet',
  create(s, r) {
    s.timer = 0;
    s.siner = 0;
    s.con = 0;
    if (r.exists('obj_knight_swordfall') || r.exists('obj_knight_rotating_slash')) s.variant = 4;
    else s.variant = 3;
    if (r.attackChoice === 20) s.variant = 3.1;
    s.firstsword = false;
    s.swordcount = 0;
    s.sinpower = 65;
    s.sinspeed = 24;
    s.startinglen = 70;
    s.shrinkrate = 0;
    s.multiswordmax = 0;
    s.multiswordframes = 0;
    s.multiswordcon = 0;
    s.multiswordcount = 0;
    s.centermoves = 0;
    s.centermovescon = 0;
    s.centermovestimer = 0;
    s.movespeed = 60;
    const gt = r.find('obj_growtangle');
    s.swordcirclecenterx = gt.x;
    s.swordcirclecentery = gt.y;
    s.startx = s.swordcirclecenterx;
    s.starty = s.swordcirclecentery;
    s.targetx = 0;
    s.targety = 0;
    s.setcount = 0;
    s.targetxoff = 0;
    s.targetyoff = 0;
    s.setdirection = new Array(50).fill(-1);
    s.creatorid = null;
    s.creator = -1;
    bulletInit(s);
    s.rate = 1;
    const v = s.variant;
    const alt6 = () => { s.setdirection[1] = 0; s.setdirection[2] = 180; s.setdirection[3] = 0; s.setdirection[4] = 180; s.setdirection[5] = 0; s.setdirection[6] = 180; };
    if (v === 0) {
      s.rate = 1; s.ratedecay = 0; s.rateminimum = 1; s.maxswords = 2; s.setdirection[1] = 0; s.setdirection[2] = 180;
      s.multiswordmax = 0; s.sinpower = 65; s.sinspeed = 24; s.startinglen = 70;
    }
    if (v === 1) {
      s.rate = 10; s.ratedecay = 0; s.rateminimum = 1; s.maxswords = 6; s.multiswordmax = 2; s.multiswordframes = 1;
      s.sinpower = 20; s.sinspeed = 18; s.startinglen = 90; s.shrinkrate = 0.15; alt6();
    }
    if (v === 2) {
      s.rate = 4; s.ratedecay = 0; s.rateminimum = 1; s.maxswords = 6; s.multiswordmax = 2; s.multiswordframes = 1;
      s.sinpower = 20; s.sinspeed = 26; s.startinglen = 70; alt6();
    }
    if (v === 3) {
      s.rate = 11; s.ratedecay = 0; s.rateminimum = 1; s.maxswords = 6; s.multiswordmax = 2; s.multiswordframes = 1;
      s.sinpower = 17; s.sinspeed = 22; s.startinglen = 80; alt6(); s.centermoves = 1; s.movespeed = 60;
    }
    if (v === 4) {
      s.rate = 11; s.ratedecay = 0; s.rateminimum = 1; s.maxswords = 6; s.multiswordmax = 2; s.multiswordframes = 1;
      s.sinpower = 17; s.sinspeed = 22; s.startinglen = 80; alt6();
    }
    s.timer = s.rate - 5;
    if (v === 3.1) {
      s.rate = 11; s.timer = 10; s.ratedecay = 0; s.rateminimum = 1; s.maxswords = 6; s.multiswordmax = 2; s.multiswordframes = 1;
      s.sinpower = 8; s.sinspeed = 10; s.startinglen = 90; alt6(); s.centermoves = 1; s.movespeed = 90; s.targetxoff = -25;
    }
    if (r.attackChoice === 111) s.movespeed = 120 - (r.sideB ? 20 : 0);
  },
  step(s, r) {
    s.timer++;
    s.siner++;
    const gt = r.find('obj_growtangle');
    if ((s.timer === s.rate && s.swordcount < s.maxswords) || (s.timer === s.multiswordframes && s.multiswordcon === 1)) {
      const inst = r.create(gt.x, gt.y, 'obj_sword_vortex');
      inst.dir = r.rng.choose(0, 45, 90, 135, 180, 225, 270, 315);
      inst.variant = s.variant;
      inst.sinpower = s.sinpower;
      inst.sinspeed = s.sinspeed;
      inst.len = s.startinglen;
      inst.lenstart = inst.len;
      inst.shrinkrate = s.shrinkrate;
      inst.damage = s.damage;
      inst.target = s.target;
      s.swordcount++;
      s.setcount++;
      if (s.setdirection[s.setcount] !== -1 && s.setdirection[s.setcount] !== undefined) inst.dir = s.setdirection[s.setcount];
      if (s.multiswordmax > 0) s.multiswordcount++;
      if (s.multiswordcon === 0 && s.multiswordmax > 0) s.multiswordcon = 1;
      if (s.multiswordcon === 1 && s.multiswordcount === s.multiswordmax) { s.multiswordcon = 0; s.multiswordcount = 0; }
      inst.x = inst.xstart + lengthdirX(inst.len, inst.dir);
      inst.y = inst.ystart + lengthdirY(inst.len, inst.dir);
      inst.image_angle = inst.dir - 90;
      s.rate -= s.ratedecay;
      if (s.rate < s.rateminimum) s.rate = s.rateminimum;
      s.timer = 0;
    }
    if (s.centermoves === 1) {
      if (s.centermovescon === 0) {
        s.startx = s.swordcirclecenterx;
        s.starty = s.swordcirclecentery;
        s.targetx = gt.x - 60 + r.rng.irandom(120) + s.targetxoff;
        s.targety = gt.y - 60 + r.rng.irandom(120) + s.targetyoff;
        s.centermovescon = 1;
      }
      if (s.centermovescon === 1) {
        s.centermovestimer++;
        s.swordcirclecenterx = lerp(s.startx, s.targetx, s.centermovestimer / s.movespeed);
        s.swordcirclecentery = lerp(s.starty, s.targety, s.centermovestimer / s.movespeed);
        if (s.centermovestimer === s.movespeed) { s.centermovestimer = 0; s.centermovescon = 0; }
      }
    }
  },
  draw() {},
});

// --- obj_sword_vortex -------------------------------------------------------------------
defineObject('obj_sword_vortex', {
  parent: 'obj_regularbullet',
  sprite: 'spr_roaringknight_sword_ol',
  create(s) {
    s.timer = 0;
    s.con = 0;
    s.dir = 0;
    s.image_alpha = 0;
    bulletInit(s);
    s.destroyonhit = 0;
    s.damage = 10;
    s.grazepoints = 2;
    s.timepoints = 1;
    s.spinspeed = 4;
    s.speedtowardscenter = 0.4;
    s.len = 70;
    s.sinpower = 65;
    s.sinspeed = 24;
    s.shrinkrate = 0;
    s.lenstart = s.len;
  },
  step(s, r) {
    const cone = r.find('obj_knight_pointing_cone');
    if (cone) {
      s.image_blend = C.white;
      s.sprite_index = 'spr_roaringknight_sword_ol_alt';
      s.depth = cone.depth - 1;
    } else {
      s.image_blend = swordColor(r.swordType);
    }
    s.image_alpha += 0.1;
    s.dir -= s.spinspeed * lerp(2, 1, s.len / 120);
    s.image_angle = s.dir - 90;
    const m = r.find('obj_sword_vortex_manager');
    if (m) {
      s.len = s.lenstart + Math.sin(m.siner / s.sinspeed) * s.sinpower;
      s.x = m.swordcirclecenterx + lengthdirX(s.len, s.dir);
      s.y = m.swordcirclecentery + lengthdirY(s.len, s.dir);
      s.lenstart -= s.shrinkrate;
    }
    s.timer++;
    if (s.timer % 4 === 0) s.grazed = 0;
  },
  draw(s, r) { r.drawSelf(s); },
});
