// Pierce Blades (attackChoice 110, "knightlines"): obj_dbulletcontroller
// type 101 widens the box and makes obj_knight_tunnel_slasher. Standing
// right of the box, the Knight spins a wheel of swords (18; Side B 36), then
// throws them one by one (Side B two at a time) across the box at the SOUL's
// height; each one stops in the box's left wall, where it stays dangerous.
// The thrown swords are cut off at the wall (drawn through a surface), and
// the box shakes with each hit.
// Ported from the Kaizo Roaring Knight v3.0 code.

import { defineObject, instancesCollide } from '../gml/runtime.js';
import { bulletInherit, afterimage, lerpvar, scriptDelayed, doom } from '../gml/base.js';
import { registerControllerType } from '../gml/controller.js';
import { mergeColor, swordColor, C } from '../gml/helpers.js';
import { lengthdirX, lengthdirY, pointDirection, pointDistance, clamp, approach, gmlRound } from '../core/gml.js';
import { drawSprite } from '../core/assets.js';
import { drawGrowtangle } from '../battle/objects.js';

const OBJ_KNIGHT = 'obj_knight_enemy';
const C_DKGRAY = '#404040';
const TRAIL = '#020000'; // marks the trail afterimages while they are made
const swordcolor = (r) => swordColor(r.swordType || 0);
const gtMinx = (r) => { const gt = r.find('obj_growtangle'); return gt.x - gt.sprite_width / 2; };
const gtMiny = (r) => { const gt = r.find('obj_growtangle'); return gt.y - gt.sprite_height / 2; };
const gtMaxy = (r) => { const gt = r.find('obj_growtangle'); return gt.y + gt.sprite_height / 2; };
const mean = (a, b) => (a + b) / 2;
const hasFlag = (o) => o.flag !== undefined;

// scr_afterimagefast
function afterimageFast(r, s) {
  const a = afterimage(r, s);
  a.fadeSpeed = 0.08;
  return a;
}

// irandom_range (real arguments are rounded to integers)
const irr = (r, a, b) => r.rng.irange(Math.round(a), Math.round(b));

// event_perform(ev_draw, ev_draw_normal)
const drawInst = (r, i) => r.performDraw(i);

// --- controller type 101 -----------------------------------------------------------
registerControllerType(101, (s, r) => {
  if (!s.made) {
    s.made = true;
    r.find('obj_growtangle').image_xscale = 2.5;
    s.creatorid.image_alpha = 0;
    const ts = r.create(s.creatorid.x, s.creatorid.y, 'obj_knight_tunnel_slasher');
    bulletInherit(s, ts);
  }
});

// --- obj_knight_tunnel_slasher ------------------------------------------------------
defineObject('obj_knight_tunnel_slasher', {
  parent: 'obj_bulletparent',
  sprite: 'spr_roaringknight_attack_ol',
  create(s, r) {
    s.image_speed = 0;
    s.image_index = 1;
    s.image_xscale = 2;
    s.image_yscale = 2;
    s.push_left = 4;
    s.timer = 0;
    s.fulltimer = 0;
    s.individuality = r.rng.random(100);
    s.behavior = 'prepare';
    s.damage = 206;
    s.element = 5;
    s.boxpushcon = 0;
    s.boxpushstart = 0;
    s.attack_type = 0;
    s.attack_con = 0;
    s.fucking_sword_surface = null;
    s.secretswords = 0;
    r.with(OBJ_KNIGHT, (k) => { if (k.myattackchoice === 110) s.attack_type = 1; });
    if (s.attack_type === 1) {
      s.image_speed = 0;
      s.image_index = 0;
      s.fucking_sword_surface = document.createElement('canvas');
      s.fucking_sword_surface.width = 640;
      s.fucking_sword_surface.height = 480;
      s.fucking_sword_surface.getContext('2d').imageSmoothingEnabled = false;
    }
  },
  step(s, r) {
    if (s.attack_type > 0) {
      if (s.attack_type === 1) r.user(s, 11);
      return;
    }
    // (attack_type 0, the old "prepare / slash" version, is only made by
    // attack 110 in this mod, which always sets attack_type 1)
  },
  user11(s, r) {
    const knightX = s.x + 120;
    const knightY = s.y + 76;
    const minX = gtMinx(r) + 16;
    s.timer++;
    s.fulltimer++;
    let swordsprite = 'spr_roaringknight_sword_ol';
    if (s.secretswords === 1) swordsprite = 'spr_roaringknight_sword_ol_alt';
    if (s.attack_con < 4) {
      if (r.g.turntimer > 0) r.g.turntimer = 999;
    }
    if (s.attack_con === 0) {
      if (s.timer === 1) {
        s.at_gshake = 0;
        s.at_swords = [];
        if (r.sideB) {
          s.at_num = 36;
          s.at_delay = 1;
        } else {
          s.at_num = 18;
          s.at_delay = 3;
        }
        s.at_spin = 360 / s.at_num / s.at_delay;
      }
      s.image_speed = 0;
      s.image_index = 0;
      if (s.timer >= 2) {
        s.attack_con = 1;
        s.timer = 0;
        s.image_index = 1;
      }
    } else if (s.attack_con === 1) {
      if (s.image_index < 2) s.image_index += 0.2;
      if (s.timer % s.at_delay === 0 && s.at_num > 0) {
        s.at_num--;
        r.snd.play('snd_swing', 0.7, 3);
        const w = r.create(s.x, s.y, 'obj_regularbullet');
        w.myhitboxes = [];
        w.active = 0;
        w.donehit = false;
        w.sprite_index = swordsprite;
        w.depth = s.depth - 1;
        w.image_alpha = 0;
        w.image_blend = C.black;
        lerpvar(r, w, 'image_alpha', 0, 1, 10);
        w.target = 0;
        w.damage = 210;
        w.grazepoints = 12.5;
        w.destroyonhit = 0;
        w.wall_destroy = 0;
        w.flag = 'A';
        w.ang = 90;
        w.aft = 0;
        w.yscale = 1.25;
        w.image_xscale = 1.25;
        w.image_yscale = 1.25;
        s.at_swords.push(w);
      }
      if (s.at_num <= 0) {
        s.attack_con = 2;
        s.timer = 13;
        s.atk_min = 0.5;
        if (r.sideB) s.atk_min = -2;
      }
    } else if (s.attack_con === 2) {
      if (s.timer >= 15) {
        s.timer = Math.floor(s.atk_min);
        s.atk_min = approach(s.atk_min, 8, 0.25);
        if (s.image_index > 3) lerpvar(r, s, 'image_index', 1, 2, 4);
        else lerpvar(r, s, 'image_index', 4, 5, 4);
        const rot = 15;
        const sr = 1 + (r.sideB ? 1 : 0);
        const boxheight = Math.abs((gtMaxy(r) + 10) - (gtMiny(r) + 10));
        let sID = 0;
        let hY = mean(gtMaxy(r), gtMiny(r));
        let hR = Math.floor(boxheight / 3);
        r.with('obj_heart', (h) => { hY = h.y + 10; });
        if (r.sideB) hR = Math.floor(boxheight / 2);
        const topR = Math.max(gtMiny(r) + 10, hY - hR);
        const botR = Math.min(gtMaxy(r) - 10, hY + hR);
        for (let rep = 0; rep < sr; rep++) {
          if (s.at_swords.length > 0) {
            r.snd.play('snd_leaf_dodge', 1 / sr, 0.8);
            r.snd.play('snd_leaf_dodge', 1 / sr, 0.75);
            const swordID = r.rng.irandom(s.at_swords.length - 1);
            const gt = r.find('obj_growtangle');
            const targetX = gt.x + 160 + r.rng.irandom(48);
            let slashY = irr(r, topR, botR);
            if (r.sideB) {
              if (sID % 2 === 0) slashY = irr(r, gtMiny(r) + 10, gtMiny(r) + hR - 5);
              else slashY = irr(r, gtMaxy(r) - hR + 5, gtMaxy(r) - 10);
            }
            let targetY = slashY + r.rng.range(-56, 56);
            targetY = clamp(targetY, gtMiny(r) - 12, gtMaxy(r) + 12);
            const slashdir = pointDirection(targetX, targetY, minX, slashY) + 1440;
            const w = s.at_swords[swordID];
            w.flag = 'B';
            w.blend_con = 0;
            w.blend1 = w.image_blend;
            w.blend2 = C.white;
            w.targY = slashY;
            lerpvar(r, w, 'x', w.x, targetX, rot, 2, 'out');
            lerpvar(r, w, 'y', w.y, targetY, rot, 2, 'out');
            lerpvar(r, w, 'direction', r.rng.choose(w.direction + 1080, w.direction + 1800), slashdir, rot, 2, 'out');
            scriptDelayed(r, w, rot + 1, (o) => { o.flag = 'C'; });
            scriptDelayed(r, w, rot + 1, (o) => { o.blend_con = 0; });
            scriptDelayed(r, w, rot + 1, (o) => { o.blend1 = C.white; });
            const sc = swordcolor(r);
            scriptDelayed(r, w, rot + 1, (o) => { o.blend2 = sc; });
            lerpvar(r, w, 'blend_con', 0, 1, 10);
            s.at_swords.splice(swordID, 1);
            sID++;
          } else {
            s.attack_con = 3;
            s.timer = 0;
          }
        }
      }
    } else if (s.attack_con === 3) {
      if (s.timer >= 30) {
        r.g.turntimer = 0;
        s.attack_con = 4;
      }
    }
    if (s.attack_con > 0) {
      r.with('obj_regularbullet', (w) => {
        if (!hasFlag(w)) return;
        if (w.flag === 'A') {
          w.direction = r.rng.range(176, 184);
          w.image_angle = w.direction;
          w.ang += s.at_spin;
          w.x = knightX + lengthdirX(24, w.ang);
          w.y = knightY + lengthdirY(100, w.ang);
          w.x -= gmlRound(knightY - w.y) / 8;
          w.depth = s.depth - lengthdirX(4, w.ang);
          const dark = lengthdirX(-0.5, w.ang) + 0.5;
          w.image_blend = mergeColor(C.white, C_DKGRAY, dark);
          if (!w.aft) {
            for (let k = 0; k < 2; k++) {
              const a = afterimageFast(r, w);
              a.hspeed = r.rng.range(-2, 2);
              a.vspeed = r.rng.range(-2, 2);
            }
            w.aft = 1;
          }
        } else if (w.flag === 'B') {
          w.image_angle = w.direction;
          w.image_blend = mergeColor(w.blend1, w.blend2, w.blend_con);
        } else if (w.flag === 'C') {
          w.image_yscale = 0.3;
          if (w.blend_con >= 1) {
            w.depth = s.depth - 5;
            if (s.attack_con === 3) s.timer = 0;
            lerpvar(r, s, 'at_gshake', 4, 0, 4);
            const sr = 1 + (r.sideB ? 1 : 0);
            r.snd.play('snd_knight_cut', 1 / sr, 1);
            r.snd.play('snd_impact', 1 / sr, 1);
            w.flag = 'D';
            const stepspd = 7.5;
            const afsteps = 4;
            let dist = pointDistance(w.x, w.y, minX, w.targY);
            const reps = Math.ceil(dist / stepspd);
            let repN = 0;
            for (let k = 0; k < reps; k++) {
              repN++;
              dist = pointDistance(w.x, w.y, minX, w.targY);
              const spd = Math.min(stepspd, dist);
              if (spd < 1) {
                w.x = minX;
                w.y = w.targY;
              } else {
                w.x += lengthdirX(spd, w.direction);
                w.y += lengthdirY(spd, w.direction);
                if (repN % afsteps === 1 && dist > afsteps * stepspd) {
                  const hb = r.create(w.x, w.y, 'obj_marker');
                  hb.visible = false;
                  hb.image_xscale = w.image_xscale;
                  hb.image_yscale = 0.55;
                  hb.sprite_index = w.sprite_index;
                  hb.image_index = w.image_index;
                  hb.image_angle = w.direction;
                  doom(r, hb, 3);
                  w.myhitboxes.push(hb);
                  const a = afterimageFast(r, w);
                  a.image_blend = TRAIL;
                  a.image_yscale = w.image_yscale * 1.5;
                  r.with('obj_afterimage', (o) => {
                    if (o.image_blend === TRAIL) o.image_alpha -= o.fadeSpeed;
                  });
                }
              }
            }
            w.grazed = 0;
            w.grazepoints = 20;
            w.image_yscale = w.yscale;
            r.with('obj_afterimage', (o) => {
              if (o.image_blend === TRAIL) o.image_blend = w.image_blend;
            });
          }
          w.blend_con = approach(w.blend_con, 1, 1 / (13 + (r.sideB ? 1 : 0) * 2));
          w.image_blend = mergeColor(w.blend1, w.blend2, w.blend_con);
        } else if (w.flag === 'D') {
          if (r.g.inv < 0 && w.grazed === 0) {
            let gothit = 0;
            let grazing = 0;
            const h = r.heart;
            const gb = r.find('obj_grazebox');
            for (let i = 0; i < w.myhitboxes.length; i++) {
              const hb = w.myhitboxes[i];
              if (!hb || hb.dead) continue;
              if (gothit) {
                // nothing
              } else if (h && instancesCollide(hb, h)) {
                gothit = 1;
                i = 999;
              } else if (gb && instancesCollide(hb, gb)) {
                grazing = 1;
              }
              r.destroy(hb);
            }
            if (gothit) {
              r.scrDamage(w);
            } else if (grazing) {
              if (w.grazed === 0) {
                if (r.tpFrom) r.tpFrom(w.target || 0, -1);
                r.addTension(w.grazepoints * gb.grazetpfactor);
                r.noise('graze');
                gb.grazetimer = 10;
              }
            }
          }
          w.active = 1;
          w.grazed = 1;
          w.grazepoints = 0;
        }
      });
    }
    if (!r.sideB) {
      if (s.fulltimer % 3 === 0) {
        const fade = afterimage(r, s);
        s.fade = fade;
        fade.image_alpha = 0.6;
        fade.fadeSpeed = 0.035;
        fade.hspeed = 2.8;
        fade.direction += irr(r, -25, 25);
      }
    } else if (s.fulltimer % 2 === 0) {
      const fade = afterimage(r, s);
      s.fade = fade;
      fade.image_alpha = 0.6;
      fade.fadeSpeed = 0.035;
      fade.hspeed = 3.3;
      fade.direction += irr(r, -32, 32);
    }
  },
  draw(s, r, g) {
    drawSprite(g, s.sprite_index, s.image_index, s.x, s.y + Math.sin(s.fulltimer * 0.1) * 2, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
    if (s.attack_type === 1 && s.attack_con > 1) {
      const sx = r.rng.range(-s.at_gshake, s.at_gshake);
      const sy = r.rng.range(-s.at_gshake, s.at_gshake);
      r.with('obj_growtangle', (gt) => {
        gt.visible = false;
        drawGrowtangle(r, gt, sx, sy);
      });
      r.with('obj_afterimage', (a) => {
        if (a.sprite_index === 'spr_roaringknight_sword_ol_alt') {
          a.visible = false;
          r.drawSelf(a);
        }
      });
      // The thrown swords, on a screen-sized surface, cut off left of the
      // box's left wall.
      const camx = r.camera.x;
      const camy = r.camera.y;
      const surf = s.fucking_sword_surface;
      const sg = surf.getContext('2d');
      sg.clearRect(0, 0, 640, 480);
      r.with('obj_regularbullet', (w) => {
        if (!hasFlag(w)) return;
        if (w.flag === 'C') {
          w.visible = false;
          drawSprite(sg, w.sprite_index, w.image_index, w.x - camx, w.y - camy, w.image_xscale, w.yscale, w.image_angle, w.image_alpha, w.image_blend);
        } else if (w.flag === 'D') {
          w.visible = false;
          let blend = w.image_blend;
          if (w.sprite_index === 'spr_roaringknight_sword_ol_alt') blend = C.white;
          drawSprite(sg, w.sprite_index, w.image_index, w.x - camx + sx, w.y - camy + sy, w.image_xscale, w.yscale, w.image_angle, w.image_alpha, blend);
        }
      });
      // gpu_set_blendmode(bm_subtract) + a white rectangle (inclusive)
      const cut = gtMinx(r) + 4 - camx;
      if (cut >= 0) sg.clearRect(0, 0, Math.floor(cut) + 1, 480);
      g.drawImage(surf, camx, camy);
      r.with('obj_tracking_sword1', (t) => {
        t.visible = false;
        drawInst(r, t);
      });
      r.with('obj_grazebox', (gb) => {
        gb.visible = false;
        gb.x += sx;
        gb.y += sy;
        drawInst(r, gb);
        gb.x -= sx;
        gb.y -= sy;
      });
      r.with('obj_heart', (h) => {
        h.visible = false;
        drawInst(r, h);
      });
      // (obj_dmgwriter is drawn after this anyway)
    }
  },
  destroy(s, r) {
    if (s.creatorid && !s.creatorid.dead) s.creatorid.image_alpha = 1;
  },
  cleanup(s, r) {
    s.fucking_sword_surface = null;
    r.with('obj_afterimage', (a) => {
      if (a.sprite_index === 'spr_roaringknight_attack_ol') a.depth = r.find(OBJ_KNIGHT).depth + 1;
    });
    r.with('obj_growtangle', (gt) => { gt.visible = true; });
    r.with('obj_heart', (h) => { h.visible = true; });
  },
});
