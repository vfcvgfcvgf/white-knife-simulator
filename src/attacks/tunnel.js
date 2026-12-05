// Tunnel (attackChoice 13): obj_dbulletcontroller type 153 makes
// obj_sword_tunnel_manager, which fires pairs of swords across the box
// leaving a winding gap to stay in, while the Knight (obj_knight_
// swordtunnelanim) points from the side. When the tunnel ends, every sword
// turns to the SOUL, pulls back, and cuts. Tunnel 1 also runs type 151
// (tracking swords, variant 4) alongside. Ported from the Kaizo Roaring
// Knight v3.0 code.

import { defineObject } from '../gml/runtime.js';
import { bulletInit, bulletInherit, afterimage, lerpvar, afterimageGrow, scriptDelayed } from '../gml/base.js';
import { registerControllerType } from '../gml/controller.js';
import { mergeColor, swordColor, C } from '../gml/helpers.js';
import { lengthdirX, lengthdirY, pointDirection, angleDifference, lerp } from '../core/gml.js';
import { drawSprite } from '../core/assets.js';
import { placeMeeting } from '../battle/objects.js';

const swordcolor = (r) => swordColor(r.swordType || 0);
// scr_anglechange(angle, target, max): the turn towards target, at most max
const anglechange = (a, b, m) => {
  const d = angleDifference(b, a);
  return Math.max(-m, Math.min(m, d)); // median(-m, m, d)
};

// --- controller type 153 ---------------------------------------------------------
registerControllerType(153, (s, r) => {
  if (!s.made) {
    const gt = r.find('obj_growtangle');
    const m = r.create(gt.x, r.camera.y, 'obj_sword_tunnel_manager');
    bulletInherit(s, m);
    m.difficulty = s.difficulty;
    m.damage = s.damage;
    r.user(m, 0);
    s.made = true;
  }
});

// --- obj_sword_tunnel_manager ---------------------------------------------------------
defineObject('obj_sword_tunnel_manager', {
  parent: 'obj_regularbullet',
  create(s, r) {
    const gt = r.find('obj_growtangle');
    const k = r.knight;
    s.timer = -40 + r.rng.irandom(10);
    s.finishtimer = 0;
    s.finishtimermax = 230;
    if (k.difficulty === 3) s.finishtimermax = 250;
    s.con = 0;
    s.swordx = r.camera.x + 640 + 20;
    s.swordy = gt.y;
    s.swordxrel = 340;
    s.swordyrel = 0;
    s.sworddirection = 180;
    s.swordcount = 0;
    s.setcount = r.rng.choose(2, 3, 4);
    s.waitsetcount = r.rng.choose(1, 2, 3);
    s.movedirection = r.rng.choose('up', 'down');
    s.tobymode = 0;
    s.difficulty = 0;
    s.tobyvolleymode = 0;
    s.tobyvolleycount = 0;
    s.tobyvolleyamount = 10 + r.rng.irandom(6);
    s.tobyvolleymodeinitspeed = 1;
    s.stopsfxtimer = 0;
    s.shoutouttogreenknight = 0;
    s.woosh = null;
    r.user(s, 0);
    if (k.myattackchoice !== 101) {
      s.woosh = r.create(k.x, k.y, 'obj_knight_swordtunnelanim');
    } else {
      s.timer = -1;
    }
  },
  user0(s, r) {
    s.rate = 6;
    s.gapsize = 50;
    s.verticalchange = 15;
    s.tobymode = 0;
    s.maxswords = 999;
    const d = s.difficulty;
    if (d === 0) { s.rate = 4; s.gapsize = 45; s.verticalchange = 10; s.tobymode = 0; s.maxswords = 999; }
    if (d === 1) { s.rate = 4; s.gapsize = 45; s.verticalchange = 10; s.tobymode = 1; s.tobytimer = 0; s.maxswords = 999; }
    if (d === 2) { s.rate = 4; s.gapsize = 45; s.verticalchange = 7; s.tobymode = 2; s.tobytimer = 0; s.maxswords = 999; }
    if (d === 3) { s.rate = 4; s.gapsize = 45; s.verticalchange = 7; s.tobymode = 3; s.tobytimer = 0; s.maxswords = 999; }
    if (d === 4) {
      s.rate = 4; s.gapsize = 40; s.verticalchange = 10; s.tobymode = 0; s.maxswords = 999;
      if (r.sideB) s.gapsize = 30;
    }
    if (d === 10) { s.rate = 4; s.gapsize = 220; s.verticalchange = 0; s.maxswords = 1500; s.tobymode = 0; s.tobytimer = 2; s.swordy += 50; }
    if (d === 4.1) { s.rate = 3; s.gapsize = 64; s.verticalchange = 8; s.tobymode = 0; s.maxswords = 999; }
    if (d === 11) {
      s.rate = 3; s.gapsize = 92; s.verticalchange = 8; s.tobymode = 0; s.maxswords = 999;
      s.shoutouttogreenknight = 1;
      if (s.woosh && !s.woosh.dead) s.woosh.vertical = true;
    }
  },
  step(s, r) {
    s.timer++;
    s.finishtimer++;
    let xx = r.camera.x + 320;
    let yy = r.camera.y + 180;
    r.with('obj_heart', (h) => { h.mask_index = 'spr_dodgeheart_smaller_2px_mask'; });
    const gt = r.find('obj_growtangle');
    if (gt) { xx = gt.x; yy = gt.y; }
    if (s.finishtimer >= s.finishtimermax - 20) {
      r.with('obj_tracking_swords_manager', (m) => { m.rate = 9999; m.timer = -9999; });
    }
    if (s.finishtimer === s.finishtimermax) {
      s.con = 1;
      r.with('obj_sword_tunnel_sword', (w) => {
        w.con = 1;
        if (w.holyfuck !== undefined) {
          w.delay = 24;
          w.delaystart = w.delay;
        }
      });
    }
    const sword = (x, y) => r.create(x, y, 'obj_sword_tunnel_sword');
    if (s.timer >= s.rate && s.con === 0) {
      if (s.shoutouttogreenknight) {
        const sx = gt.x + (s.swordy - gt.y);
        const sy = gt.y - (s.swordx - gt.x);
        let w = sword(sx - 50 - s.gapsize / 2, sy);
        w.image_angle = 0;
        w.damage = s.damage;
        w.holyfuck = 1;
        w.mydirection += 90;
        w = sword(sx + 50 + s.gapsize / 2, sy);
        w.image_angle = 180;
        w.mydirection += 90;
        w.holyfuck = 1;
        w.damage = s.damage;
      } else if (s.tobymode === 0) {
        let w = sword(s.swordx, s.swordy - 50 - s.gapsize / 2);
        w.image_angle = 270;
        w.damage = s.damage;
        if (s.difficulty !== 10) {
          w = sword(s.swordx, s.swordy + 50 + s.gapsize / 2);
          w.image_angle = 90;
          w.damage = s.damage;
        }
      } else if (s.tobymode === 1) {
        s.tobytimer++;
        let w = sword(s.swordx, s.swordy - 50 - s.gapsize / 2);
        w.image_angle = 270;
        w._speed += Math.sin(s.tobytimer / 6) * 16 + r.rng.random(1);
        w.damage = s.damage;
        w = sword(s.swordx, s.swordy + 50 + s.gapsize / 2);
        w.image_angle = 90;
        w._speed += Math.sin(s.tobytimer / 6) * 16 + r.rng.random(1);
        s.timer = Math.max(0, Math.sin(s.tobytimer / 6) * 2);
        w.damage = s.damage;
      } else if (s.tobymode === 2 || s.tobymode === 3) {
        s.tobytimer++;
        if (s.tobymode === 3 && !s.tobyvolleymode) {
          s.verticalchange = Math.abs(Math.sin(s.tobytimer / 8)) * 5;
          s.gapsize = 34 + s.verticalchange * 1.4;
        }
        const sx = lengthdirX(s.swordxrel, s.sworddirection + 180);
        const sy = lengthdirY(s.swordxrel, s.sworddirection + 180);
        const syaddy = lengthdirY(s.swordy - gt.y, s.sworddirection + 270);
        const syaddx = lengthdirX(s.swordy - gt.y, s.sworddirection + 270);
        const sgapy = lengthdirY(s.gapsize, s.sworddirection + 270) * 2;
        const sgapx = lengthdirX(s.gapsize, s.sworddirection + 270) * 2;
        if (s.tobymode === 3) s.tobytimer++;
        const sp = lerp(1, 0.8, Math.abs(lengthdirY(1, s.sworddirection + 180)));
        const grav = s.tobymode === 3 ? (2 * sp - s.verticalchange / 15) * s.tobyvolleymodeinitspeed : 2 * sp;
        let w = sword(xx + sx - sgapx + syaddx, yy + sy - sgapy + syaddy);
        w.image_angle = s.sworddirection + 270;
        w.mydirection = s.sworddirection;
        w.damage = s.damage;
        w._speed = -8 * sp;
        w._gravity = grav;
        w.damage = s.damage;
        w = sword(xx + sx + sgapx + syaddx, yy + sy + sgapy + syaddy);
        w.image_angle = s.sworddirection + 90;
        w.mydirection = s.sworddirection;
        w._speed = -8 * sp;
        w._gravity = grav;
        w.damage = s.damage;
        s.sworddirection += s.tobymode === 3 ? 8 : 4;
      }
      if (s.movedirection === 'up') s.swordy -= s.verticalchange;
      if (s.movedirection === 'down') s.swordy += s.verticalchange;
      s.swordcount++;
      if ((s.setcount === s.swordcount && (s.movedirection === 'down' || s.movedirection === 'up'))
        || (s.waitsetcount === s.swordcount && s.movedirection === 'none')) {
        s.swordcount = 0;
        s.setcount = r.rng.choose(2, 3, 4);
        s.waitsetcount = r.rng.choose(1, 2, 3);
        if (s.tobymode === 2) {
          s.setcount = r.rng.choose(4, 6, 8);
          s.waitsetcount = r.rng.choose(2, 4, 6);
          if (s.tobyvolleymode) {
            s.setcount = r.rng.choose(6, 10, 12);
            s.waitsetcount = r.rng.choose(6, 8, 12);
          }
        }
        if (s.movedirection === 'none') s.movedirection = r.rng.choose('up', 'down');
        else s.movedirection = 'none';
        if (s.movedirection === 'up' && s.swordy < gt.y - 20) s.movedirection = 'down';
        if (s.movedirection === 'down' && s.swordy > gt.y + 20) s.movedirection = 'up';
      }
    }
    if (s.difficulty === 10) {
      s.finishtimer = 0;
      s.tobytimer++;
      if (s.tobytimer >= 3) {
        s.tobytimer = 0;
        s.gapsize -= 2;
      }
      if (s.gapsize < 36) s.gapsize = 36;
    }
    if (s.timer >= s.rate && s.stopsfxtimer < 3) {
      if (s.con === 1) s.stopsfxtimer++;
      r.snd.play('snd_heavy_passing', 0.3, 1.2);
      s.timer = 0;
    }
    if (s.swordcount >= s.maxswords) r.destroy(s);
  },
  cleanup(s, r) {
    r.snd.stop('snd_object_passing');
    r.snd.stop('snd_heavy_passing');
  },
});

// --- obj_sword_tunnel_sword ---------------------------------------------------------
defineObject('obj_sword_tunnel_sword', {
  parent: 'obj_regularbullet',
  sprite: 'spr_knight_diamondbullet_l',
  create(s, r) {
    bulletInit(s);
    s.grazepoints = 0.8;
    s.destroyonhit = 0;
    s.timer = 0;
    s.con = 0;
    s._speed = 10;
    s._gravity = 2;
    s._maxspeed = 30;
    s.image_index = 2;
    s.image_speed = 0;
    s.mydirection = 180;
    s._speed = 6;
    s._gravity = 1;
    s.image_yscale = 0;
    s.randx = -20 + r.rng.irandom(40);
    s.randy = -20 + r.rng.irandom(40);
    s.targetangle = 0;
    s.anglespeed = 8;
    s.telegraph = 0;
    s.telegraphalpha = 0;
    s.delay = 0;
    s.delaystart = 0;
    s.jumpsnd = 0;
    s.cutsnd = 0;
  },
  step(s, r) {
    const h = r.heart;
    s._speed += s._gravity;
    if (s._speed > s._maxspeed) s._speed = s._maxspeed;
    let xadd = lengthdirX(1, s.mydirection);
    let yadd = lengthdirY(1, s.mydirection);
    if (s.con === 1) {
      s.timer++;
      const c = 10;
      if (s.timer === 1) {
        s._gravity = 0;
        if (!s.delaystart) s.telegraph = 1;
      }
      if (s.timer < 10 + c / 2) {
        s.anglespeed = lerp(8, 0, s.timer / (10 + c / 2));
        s.image_angle += anglechange(s.image_angle, pointDirection(s.x, s.y, h.x + 10 + s.randx, h.y + 10 + s.randy), s.anglespeed);
        s.targetangle += s.anglespeed;
      }
      if (s.timer === 1 + s.delaystart) s.telegraph = 1;
      s.direction = s.image_angle;
      if (s.timer < 10 + c) s._speed = lerp(s._speed, 0, s.timer / 10);
      const dtimer = s.timer - s.delaystart;
      if (dtimer >= 11 + c && dtimer < 15 + c) {
        if (!s.jumpsnd) {
          r.snd.play('snd_knight_jump', 1, 0.8);
          r.with('obj_sword_tunnel_sword', (o) => { if (o.delaystart === s.delaystart) o.jumpsnd = 1; });
        }
        s._speed = 2;
        xadd = lengthdirX(2, s.image_angle + 180);
        yadd = lengthdirY(2, s.image_angle + 180);
      }
      if (dtimer >= 15 + c && dtimer < 20 + c) {
        xadd = 0;
        yadd = 0;
      }
      if (dtimer === 20 + c) {
        const inst = afterimageGrow(r, s);
        inst.xrate = 0.4;
        inst.yrate = 0.4;
        inst.fade = 0.2;
      }
      if (dtimer >= 20 + c) {
        if (s.cutsnd === 0) {
          r.snd.play('snd_knight_cut', 1, 0.8);
          r.with('obj_sword_tunnel_sword', (o) => { if (o.delaystart === s.delaystart) o.cutsnd = 1; });
        }
        s.telegraph = 0;
        s.damage = 160;
        s._speed = 80;
        xadd = lengthdirX(1, s.image_angle);
        yadd = lengthdirY(1, s.image_angle);
      }
    }
    s.image_blend = C.white;
    // Near the SOUL, the sword checks every 8px of its path for a hit.
    if (h && s.x > h.x - 80 && s.x < h.x + 80) {
      if (s.y < h.y + 80 && s.y > h.y - 80) {
        s.image_blend = swordcolor(r);
        const remx = s.x;
        const remy = s.y;
        const n = Math.max(Math.floor(s._speed / 8), 1);
        for (let i = 0; i < n; i++) {
          s.x += xadd * 8;
          s.y += yadd * 8;
          if (placeMeeting(r, s, s.x, s.y, 'obj_heart')) r.user(s, 5);
        }
        s.x = remx;
        s.y = remy;
      }
    }
    s.x += xadd * s._speed;
    s.y += yadd * s._speed;
    const ai = afterimage(r, s);
    ai.image_alpha = 0.4;
    ai.x = (s.x + s.xprevious) / 2;
    ai.y = (s.y + s.yprevious) / 2;
    if (s.con > 0) ai.image_blend = C.white;
    const cx = r.camera.x;
    const cy = r.camera.y;
    if (s.x <= cx - 100) { r.destroy(s); return; }
    if (s.x >= cx + 740) { r.destroy(s); return; }
    if (s.y >= cy + 600) { r.destroy(s); return; }
    if (s.y <= cy - 250) { r.destroy(s); return; }
    if (s.con === 0) s.image_yscale = lerp(s.image_yscale, s._speed / 20, 0.1);
  },
  draw(s, r, g) {
    if (s.telegraph === 0 && s.telegraphalpha > 0) s.telegraphalpha -= 0.1;
    if (s.telegraph === 1 && s.telegraphalpha < 0.5) s.telegraphalpha += 0.05;
    if (s.delay > 0) {
      s.delay--;
      s.telegraphalpha = -0.1;
    }
    if (s.telegraphalpha > 0) {
      let telecolor = '#0000ff'; // 16711680 (BGR) = blue
      if ((r.swordType || 0) >= 2) telecolor = mergeColor(C.white, '#ff00ff', 0.34);
      drawSprite(g, 'spr_kaizosword_telegraph_dammit', 0, s.x, s.y, 999, 0.4, s.image_angle, s.telegraphalpha, telecolor);
    }
    if (s.con > 0) {
      r.destroyAll('obj_tracking_swords_manager');
      let t = s.timer;
      if (t > 10) t = 10;
      if (s.image_blend === swordcolor(r)) s.image_blend = mergeColor(swordcolor(r), C.white, t / 10);
    }
    for (let i = 0; i < 10; i++) {
      drawSprite(g, s.sprite_index, s.image_index, lerp(s.xprevious, s.x, i / 10), lerp(s.yprevious, s.y, i / 10),
        s.image_xscale, s.image_yscale, s.image_angle, i / 10, s.image_blend);
    }
    r.drawSelf(s);
  },
});

// --- obj_knight_swordtunnelanim --------------------------------------------------------
// The Knight pointing from its place while the tunnel runs (the real Knight
// isn't drawn while this exists).
defineObject('obj_knight_swordtunnelanim', {
  create(s, r) {
    s.con = 0;
    s.timer = 0;
    s.siner = 0;
    s.animindex = 0;
    s.image_xscale = 2; // scr_darksize
    s.image_yscale = 2;
    s.sprite_index = 'spr_roaringknight_point_ol';
    s.image_speed = 0;
    const gt = r.find('obj_growtangle');
    if (gt) s.depth = gt.depth - 1;
    s.drawtrail = true;
    s.shadowtimer = 0;
    s.dir = 4;
    s.fadeaudio = 0;
    s.fadeaudio2 = 0;
    s.shinkafade = 0;
    s.leafpitch = 1;
    s.endtimer = 0;
    s.vertical = false;
  },
  step(s, r) {
    if (s.con === 0) {
      if (s.timer < 60) {
        if (s.timer % 3 === 0) {
          r.snd.play('snd_leaf_dodge', 0.8 * s.fadeaudio, 1 + r.rng.random(0.2));
          r.snd.play('snd_leaf_dodge', 0.8 * s.fadeaudio, 1 + r.rng.random(0.2));
        }
      }
      s.timer++;
      if (s.timer === 1) {
        if (s.vertical) s.visible = false;
        lerpvar(r, s, 'image_index', 0, 4, 10);
        lerpvar(r, s, 'dir', 4, -18, 40, 2, 'in');
      }
      if (s.timer === 15) lerpvar(r, s, 'fadeaudio', 0, 1, 5);
      if (s.timer === 20) {
        lerpvar(r, s, 'fadeaudio', s.fadeaudio, 0, 20);
        lerpvar(r, s, 'image_alpha', 1, 0, 10);
        s.hspeed = -4;
        if (s.vertical) {
          for (let i = 0; i < 12; i++) {
            const a = r.create(r.camera.x + 210 + r.rng.irandom(220), r.camera.y - 24, 'obj_afterimage');
            a.sprite_index = 'spr_lightfairy';
            a.hspeed = r.rng.range(-2, 2);
            a.vspeed = r.rng.range(2.5, 4);
            lerpvar(r, a, 'vspeed', a.vspeed, 0, 30);
            lerpvar(r, a, 'hspeed', a.hspeed, 0, 30);
            lerpvar(r, a, 'image_alpha', 1, 0, 30);
            lerpvar(r, a, 'image_index', 0, 4, r.rng.irange(20, 30));
            scriptDelayed(r, a, 31, () => r.destroy(a));
          }
        }
      }
      if (s.timer === 26) s.drawtrail = 0;
      if (s.timer === 60) {
        s.timer = 0;
        s.con = 1;
      }
    }
    if (s.con === 1) {
      s.timer++;
      if (s.timer === 1) {
        const leafpitchtime = 120;
        const shinkafadeintime = 20;
        lerpvar(r, s, 'shinkafade', 0, 1, shinkafadeintime);
        lerpvar(r, s, 'leafpitch', 0.4, 1, leafpitchtime);
      }
      if (s.timer % 3 === 0) {
        r.snd.play('snd_leaf_dodge', 0.4 * s.shinkafade + s.leafpitch / 10, s.leafpitch + r.rng.range(0, 0.2));
        r.snd.play('snd_leaf_dodge', 0.4 * s.shinkafade + s.leafpitch / 10, s.leafpitch + r.rng.range(0, 0.2));
      }
      if (s.timer % 11 === 0) r.snd.play('snd_shinka_ambience', 1 * s.shinkafade, 1);
      const endtime = 120;
      if (s.timer === endtime) lerpvar(r, s, 'shinkafade', 1, 0, 5);
    }
    if (r.g.turntimer < 10) {
      s.endtimer++;
      s.image_alpha = 1;
      s.x = r.knight.x;
      if (s.endtimer === 1) {
        s.sprite_index = 'spr_roaringknight_ball_transition_sword';
        s.image_index = 5;
        s.image_speed = 0.5;
      }
      if (s.endtimer === 8) { r.destroy(s); return; }
    }
    s.siner++;
    s.y = s.ystart + Math.sin(s.siner / 16) * 8;
    if (s.drawtrail && !s.vertical) {
      s.shadowtimer++;
      if (s.shadowtimer % 2 === 0) {
        const a = afterimage(r, s);
        a.image_alpha = 1;
        a.hspeed = s.dir;
        const gt = r.find('obj_growtangle');
        if (gt) a.depth = gt.depth - 1000;
        a.depth += s.shadowtimer;
      }
    }
  },
  draw(s, r) {
    if (!s.vertical) r.drawSelf(s);
  },
});

