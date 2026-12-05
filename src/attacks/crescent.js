import { gmlRound } from '../core/gml.js';
// Crescent Slash (attackChoice 0): obj_dbulletcontroller type 109 (the
// Knight warps to the right and slashes crescents across a thin box) and
// type 151 (tracking swords, obj_tracking_swords_manager), ported from the
// Kaizo Roaring Knight v3.0 code.

import { defineObject, instancesCollide } from '../gml/runtime.js';
import { bulletInit, afterimage, lerpvar, darkMarker, doom, afterimageGrow, drawSilhouette } from '../gml/base.js';
import { registerControllerType } from '../gml/controller.js';
import { mergeColor, swordColor, C } from '../gml/helpers.js';
import { lengthdirX, lengthdirY, pointDirection, lerp, clamp } from '../core/gml.js';
import { drawSprite } from '../core/assets.js';

const choose = (r, ...a) => r.rng.choose(...a);

// --- obj_knight_warp ---------------------------------------------------------
defineObject('obj_knight_warp', {
  sprite: 'spr_knight_warp',
  create(s, r) {
    s.master = null;
    s.master_xoffset = 0;
    s.master_yoffset = 0;
    s.image_xscale = 2;
    s.image_yscale = 2;
    s.image_speed = 0;
    r.snd.play('snd_knight_teleport');
  },
  // warp in: the Knight reappears
  user0(s, r) {
    if (s.master && !s.master.dead) s.master.image_alpha = 0;
    s.image_index = 6;
    lerpvar(r, s, 'image_index', 5, 8, 4);
    s.alarm[0] = 4;
  },
  // warp out: the Knight vanishes
  user1(s, r) {
    if (s.master && !s.master.dead) s.master.image_alpha = 0;
    s.image_index = 8;
    lerpvar(r, s, 'image_index', 8, 5, 4);
    s.alarm[1] = 4;
  },
  alarm0(s, r) {
    if (s.master && !s.master.dead) s.master.image_alpha = 1;
    r.destroy(s);
  },
  alarm1(s, r) { r.destroy(s); },
  step(s) {
    if (s.master && !s.master.dead) {
      s.x = s.master.x + s.master_xoffset;
      s.y = s.master.y + s.master_yoffset;
    }
  },
});

function knightWarp(r, knight, ev) {
  const w = r.createDepth(knight.x, knight.y, knight.depth, 'obj_knight_warp');
  w.master = knight;
  r.user(w, ev);
  return w;
}

// --- controller type 109 ---------------------------------------------------------
registerControllerType(109, (s, r) => {
  if (!s.made) {
    knightWarp(r, s.creatorid, 1);
    s.made = true;
    const d = r.create(r.camera.x + 480 + 80 - 80, r.camera.y + 160, 'obj_bullet_knight_crescentGenerator');
    if (s.difficulty === 1) d.type = 3;
  }
});

// --- obj_bullet_knight_crescentGenerator ----------------------------------------
defineObject('obj_bullet_knight_crescentGenerator', {
  parent: 'obj_bulletparent',
  create(s, r) {
    s.image_speed = 0;
    const gt = r.find('obj_growtangle');
    if (gt) s.depth = gt.depth;
    s.con = 0;
    s.timer = 0;
    s.box = null;
    s.yposcount = 7;
    s.posrange = 2;
    s.ypos = [0];
    s.curpos = 3;
    s.shoottimer = 0;
    s.shootrate = 30;
    s.movementmode = 0;
    s.movecon = 0;
    s.moverate = 5;
    s.init = 0;
    s.neverstaystill = false;
    s.movedown = 0;
    s.bulcount = 0;
    s.diagtimer = 0;
    s.subcon = 0;
    s.framecount = 0;
    s.subtimer = 0;
    s.diagattack = false;
    s.diagattackrate = 150;
    s.type = 2;
    s.slowdelaycount = 0;
    s.createslash = 0;
  },
  step(s, r) {
    s.damage = 153;
    if (s.init === 0) {
      if (s.type === 0) {
        s.movementmode = 0; s.shootrate = 30; s.moverate = s.shootrate - 5; s.posrange = 2; s.yposcount = 6;
        s.neverstaystill = 1; s.myspeed = -1; s.myfrict = -0.5;
      }
      if (s.type === 1) {
        s.movementmode = 1; s.shootrate = 20; s.moverate = s.shootrate - 5; s.posrange = 2; s.yposcount = 6;
        s.myspeed = -1; s.myfrict = -0.5;
      }
      if (s.type === 2) {
        s.movementmode = 1; s.shootrate = 15; s.moverate = s.shootrate - 5; s.posrange = 2; s.yposcount = 6;
        s.neverstaystill = 1; s.myspeed = -1; s.myfrict = -0.35;
        if (r.knight.damagereduction === 0.04) { s.shootrate = 20; s.myfrict = -0.3; }
      }
      if (s.type === 3) {
        s.diagattack = true; s.diagattackrate = 150; s.movementmode = 1; s.shootrate = 15; s.moverate = s.shootrate - 5;
        s.posrange = 2; s.yposcount = 6; s.neverstaystill = 1; s.myspeed = -1; s.myfrict = -0.35;
      }
      if (s.type === 4) {
        s.movementmode = 1; s.shootrate = 20; s.moverate = s.shootrate - 5; s.posrange = 1; s.yposcount = 6;
        s.myspeed = -1; s.myfrict = -0.5; s.neverstaystill = true; s.slowdelaycount = 0;
      }
      if (s.box === null) {
        r.with('obj_growtangle', (b) => { s.box = b; });
      } else {
        s.init = 1;
      }
    }
    if (s.init) {
      const box = s.box;
      if (s.con === 0) {
        s.timer++;
        if (s.timer >= 1) {
          s.boxheight = box.sprite_height;
          s.con = 1;
          s.timer = 0;
          for (let i = 0; i < s.yposcount; i++) {
            s.ypos[i] = box.y - s.boxheight / 2 + (s.boxheight / (s.yposcount + 1)) * (i + 1);
          }
          s.curpos = gmlRound(s.yposcount / 2) - 1;
        }
      }
      if (s.con === 1) {
        if (r.g.turntimer > 50) {
          s.shoottimer++;
          s.timer++;
        } else if (r.g.turntimer >= 20) {
          if (s.shoottimer >= s.shootrate - 4) s.shoottimer = s.shootrate;
          else s.shoottimer = 0;
        } else {
          r.destroy(s);
        }
        if (s.diagattack === true) {
          s.diagtimer++;
          if (s.diagtimer === s.diagattackrate) {
            s.diagtimer = 0; s.con = 10; s.subcon = 0; s.shoottimer = 0; s.movetimer = 0; s.movecon = 0;
          }
        }
        if (s.shoottimer === s.shootrate - 4) s.createslash = 1;
        if (s.shoottimer >= s.shootrate) {
          s.bulcount++;
          const bul = r.create(s.x, s.y + 5, 'obj_bullet_knightcrescent');
          const bul2 = r.create(s.x, s.y - 5, 'obj_bullet_knightcrescent');
          bul.image_xscale = 2; bul.image_yscale = 2;
          bul2.image_xscale = 2; bul2.image_yscale = 2;
          bul2.image_yscale = -2;
          if (s.movementmode === 0) {
            const timetosplit = 25;
            lerpvar(r, bul, 'y', bul.y, bul.y - 14, timetosplit);
            lerpvar(r, bul2, 'y', bul2.y, bul2.y + 14, timetosplit);
            bul.hspeed = s.myspeed; bul.friction = s.myfrict;
            bul2.hspeed = s.myspeed; bul2.friction = s.myfrict;
            s.movecon = 1;
          }
          if (s.movementmode === 1) {
            lerpvar(r, bul, 'y', bul.y, s.ypos[s.curpos] - 12, 30);
            lerpvar(r, bul2, 'y', bul2.y, s.ypos[s.curpos] + 12, 30);
            bul.hspeed = s.myspeed; bul.friction = s.myfrict;
            bul2.hspeed = s.myspeed; bul2.friction = s.myfrict;
            if (s.type === 4 && choose(r, 0, 0, 1) === 1 && s.slowdelaycount <= 0) {
              s.slowdelaycount = 2;
              bul.friction *= 0.25; bul2.friction *= 0.25;
              bul.hspeed *= 0.5; bul2.hspeed *= 0.5;
              bul.image_yscale = 1; bul2.image_yscale = -1;
            }
            s.movecon = 1;
          }
          if (!s.neverstaystill) s.curpos += r.rng.irange(-s.posrange, s.posrange);
          else s.curpos += r.rng.irange(1, s.posrange) * choose(r, -1, 1);
          if (s.curpos >= s.yposcount) s.curpos -= 2;
          if (s.curpos < 0) s.curpos = -s.curpos;
          s.shoottimer = 0;
          if (s.slowdelaycount === 1) { s.shoottimer = -s.shootrate / 2; s.slowdelaycount = -1; }
          s.slowdelaycount--;
        }
        if (s.movecon === 1) {
          if (s.movementmode === 0) {
            lerpvar(r, s, 'y', s.y, s.ypos[s.curpos], s.moverate, 2, 'out');
            s.movecon = 0;
          }
          if (s.movementmode === 1) {
            lerpvar(r, s, 'y', s.y, s.ypos[r.rng.irandom(s.yposcount - 1)], s.moverate, 2, 'out');
            s.movecon = 0;
          }
        }
      }
      if (s.con === 10) {
        if (s.subcon === 0) {
          if (s.yprevious === s.y) {
            s.diagtimer++;
            if (s.diagtimer === 3) s.subcon = 1;
          }
        }
        if (s.subcon === 1) {
          const desy = r.rng.irandom(s.yposcount - 2) + 1;
          lerpvar(r, s, 'y', s.y, s.ypos[desy], 10, 2, 'out');
          s.subcon = 2;
          s.diagtimer = 0;
        }
        if (s.subcon === 2) {
          s.diagtimer++;
          if (s.diagtimer >= 30) {
            s.subcon = 3;
            s.diagtimer = 0;
            s.movedown = -1;
            if (box && !box.dead && s.y < box.y) s.movedown = 1;
            const heartmovespeed = r.heart.wspeed;
            s.framecount = 15;
            lerpvar(r, s, 'y', s.y, s.y + s.framecount * s.movedown * heartmovespeed, s.framecount);
            s.subtimer = 0;
          }
        }
        if (s.subcon === 3) {
          if (s.diagtimer === 2) s.createslash = 1;
          if (s.diagtimer <= 0) {
            const bul = r.create(s.x, s.y + 5, 'obj_bullet_knightcrescent');
            const bul2 = r.create(s.x, s.y - 5, 'obj_bullet_knightcrescent');
            bul.image_xscale = 2; bul.image_yscale = 2;
            bul2.image_xscale = 2; bul2.image_yscale = -2;
            const timetosplit = 25;
            lerpvar(r, bul, 'y', bul.y, bul.y - 16, timetosplit);
            lerpvar(r, bul2, 'y', bul2.y, bul2.y + 16, timetosplit);
            bul.hspeed = s.myspeed; bul.friction = s.myfrict;
            bul2.hspeed = s.myspeed; bul2.friction = s.myfrict;
            s.diagtimer = 3;
          }
          s.diagtimer--;
          s.subtimer++;
          if (box && !box.dead) {
            if ((s.movedown === 1 && s.y > box.y + box.sprite_height / 2 - 30) || (s.movedown === -1 && s.y < box.y - box.sprite_height / 2 + 30)) {
              s.subtimer = s.framecount + 1;
            }
          }
          if (s.subtimer >= s.framecount) {
            s.con = 1; s.diagtimer = 0; s.subcon = 0; s.timer = 0; s.subtimer = 0; s.shoottimer = -10; s.movetimer = 0;
          }
        }
      }
    }
    if (s.createslash) {
      const slash = r.create(s.x + 12, s.y + 18, 'obj_knight_crescentslash_slashinganimation');
      slash.depth = s.depth - 20 - slash.y;
      s.createslash = 0;
    }
  },
  cleanup(s, r) {
    const k = r.knight;
    if (!k) return;
    k.x = k.xstart;
    k.hspeed = 0;
    knightWarp(r, k, 0);
  },
  draw() {},
});

// --- obj_bullet_knightcrescent ------------------------------------------------------
function crescentAfterimage(r, s) {
  const a = afterimage(r, s);
  a.vspeed = r.rng.range(-0.5, 0.5);
  a.image_alpha = 0.35;
  const h = r.find('obj_heart');
  if (h) a.depth = h.depth + 1;
}

defineObject('obj_bullet_knightcrescent', {
  parent: 'obj_regularbullet',
  sprite: 'spr_bullet_knightcrescent',
  mask: 'spr_bullet_knightcrescent_hitbox',
  create(s, r) {
    r.inherited(s, 'create');
    if (s.dead) return;
    s.damage = 153;
    if (r.knight.damagereduction === 0.04) s.damage = 50;
    s.grazepoints = 3;
    s.timer = 0;
    s.element = 5;
    s.mask_index = 'spr_bullet_knightcrescent_hitbox';
  },
  step(s, r) {
    r.inherited(s, 'step');
    if (s.dead) return;
    s.timer++;
    crescentAfterimage(r, s);
  },
  destroy(s, r) { crescentAfterimage(r, s); },
});

// --- obj_knight_crescentslash_slashinganimation -------------------------------------
defineObject('obj_knight_crescentslash_slashinganimation', {
  sprite: 'spr_knight_crescentslash',
  create(s) {
    s.image_xscale = 2;
    s.image_yscale = 2;
    s.image_speed = 0.5;
    s.slash_snd = null;
    s.slash1 = 0;
    s.slash2 = 0;
  },
  step(s, r) {
    if (s.image_index > 7) { r.destroy(s); }
    if (s.image_index >= 5) s.image_blend = mergeColor(C.white, C.black, 0.4);
    if (s.image_index >= 6) s.image_blend = mergeColor(C.white, C.black, 0.8);
    if (s.image_index >= 7) s.image_blend = C.black;
    if (s.image_index === 1) {
      const lifetime = 8;
      const startalpha = 0.5;
      r.snd.stop(s.slash_snd);
      s.slash_snd = r.snd.play('snd_knight_cut2', 0.5, 1.3);
      if (s.slash1 === 0) {
        const m = darkMarker(r, s.x - 12, s.y - 18, 'spr_bullet_knightcrescent');
        s.slash1 = m;
        m.image_speed = 0;
        m.image_index = 0;
        m.image_alpha = startalpha;
        lerpvar(r, m, 'image_alpha', startalpha, 0, lifetime, 2, 'in');
        lerpvar(r, m, 'image_yscale', m.image_yscale, m.image_yscale * 2, lifetime, 2, 'out');
        doom(r, m, lifetime + 1);
        m.gravity = -0.5;
        m.hspeed = 2;
      }
      if (s.slash2 === 0) {
        const m = darkMarker(r, s.x - 12, s.y - 18, 'spr_bullet_knightcrescent');
        s.slash2 = m;
        m.image_yscale = -2;
        m.image_speed = 0;
        m.image_index = 1;
        m.image_alpha = startalpha;
        lerpvar(r, m, 'image_alpha', startalpha, 0, lifetime, 2, 'in');
        lerpvar(r, m, 'image_yscale', m.image_yscale, m.image_yscale * 2, lifetime, 2, 'out');
        doom(r, m, lifetime + 1);
        m.gravity = 0.5;
        m.hspeed = 2;
      }
    }
    const fade = afterimage(r, s);
    fade.image_alpha = 0.3;
    fade.fadeSpeed = 0.05;
    fade.image_blend = s.image_blend;
    fade.depth = s.depth + 1000;
  },
});

// --- controller type 151: tracking swords -----------------------------------------
registerControllerType(151, (s, r) => {
  if (!s.made) {
    const gt = r.find('obj_growtangle');
    const m = r.create(gt.x, r.camera.y, 'obj_tracking_swords_manager');
    // scr_bullet_inherit
    if (s.damage !== -1) m.damage = s.damage;
    if (s.grazepoints !== -1) m.grazepoints = s.grazepoints;
    if (s.timepoints !== -1) m.timepoints = s.timepoints;
    if (s.inv !== -1) m.inv = s.inv;
    if (s.target !== -1) m.target = s.target;
    if (s.grazed !== -1) m.grazed = 0;
    if (s.grazetimer !== -1) m.grazetimer = 0;
    m.creatorid = s.creatorid;
    m.creator = s.creator;
    m.element = s.element;
    m.variant = s.difficulty;
    m.damage = s.damage;
    r.user(m, 0);
    s.made = true;
  }
});

const ALT_UPDOWN = (() => { const a = [-1]; for (let i = 1; i <= 22; i++) a[i] = i % 2 ? 90 : 270; return a; })();

// --- obj_tracking_swords_manager ---------------------------------------------------
defineObject('obj_tracking_swords_manager', {
  parent: 'obj_regularbullet',
  create(s, r) {
    s.timer = 0;
    s.con = 0;
    s.variant = 0;
    s.multiswordmax = 0;
    s.multiswordframes = 0;
    s.multiswordcon = 0;
    s.multiswordcount = 0;
    s.setcount = 0;
    s.shoutouttofrostveil = 0;
    s.anomalydir = 270;
    s.setdirection = new Array(200).fill(-1);
    s.creatorid = null;
    s.creator = -1;
    bulletInit(s);
    s.swordcount = 0;
    s.directionprev = new Array(8).fill(-1);
    r.user(s, 0);
  },
  user0(s, r) {
    const v = s.variant;
    const sd = (list) => { for (let i = 1; i < list.length; i++) if (list[i] !== undefined) s.setdirection[i] = list[i]; };
    if (v === 0) { s.rate = 32; s.ratedecay = 4; s.rateminimum = 16; s.maxswords = 99; s.multiswordmax = 0; }
    if (v === 1) { s.rate = 24; s.ratedecay = 0; s.rateminimum = 24; s.maxswords = 99; s.multiswordmax = 0; }
    if (v === 2) {
      s.rate = 24; s.ratedecay = 0; s.rateminimum = 24; s.maxswords = 99; s.multiswordmax = 2; s.multiswordframes = 4;
      sd([-1, 0, 45, 90, 135, 180, 225, 270, 315, 0, 45]);
    }
    if (v === 3) { s.rate = 20; s.ratedecay = 4; s.rateminimum = 13; s.maxswords = 99; s.multiswordmax = 0; }
    if (v === 3.1) { s.rate = 18; s.ratedecay = 4; s.rateminimum = 13; s.maxswords = 99; s.multiswordmax = 0; }
    if (v === 4) {
      s.rate = 24; s.ratedecay = 0; s.rateminimum = 24; s.maxswords = 99; s.multiswordmax = 2; s.multiswordframes = 4;
      if (r.sideB) { s.multiswordframes = 12; s.multiswordmax = 99; }
      sd(ALT_UPDOWN);
    }
    if (v === 5) { s.rate = 32; s.ratedecay = 4; s.rateminimum = 16; s.maxswords = 99; s.multiswordmax = 2; s.multiswordframes = 2; }
    if (v === 6) { s.rate = 64; s.ratedecay = 2; s.rateminimum = 16; s.maxswords = 99; s.multiswordmax = 0; sd(ALT_UPDOWN); }
    if (v === 6.1) { s.rate = 40; s.ratedecay = 2; s.rateminimum = 30; s.maxswords = 99; s.multiswordmax = 0; sd(ALT_UPDOWN); }
    if (v === 7) { s.rate = 32; s.ratedecay = 2; s.rateminimum = 16; s.maxswords = 99; s.multiswordmax = 0; sd(ALT_UPDOWN); }
    if (v === 7.1) { s.rate = 9999; s.ratedecay = 0; s.rateminimum = 9999; s.maxswords = 99; s.multiswordmax = 0; sd(ALT_UPDOWN); }
    if (v === 7.2) { s.rate = 26; s.ratedecay = 2; s.rateminimum = 14; s.maxswords = 99; s.multiswordmax = 0; sd(ALT_UPDOWN); }
    if (v === 8) { s.rate = 32; s.ratedecay = 4; s.rateminimum = 16; s.maxswords = 99; s.multiswordmax = 0; sd(ALT_UPDOWN); }
    if (v === 10) { s.rate = 26; s.ratedecay = 4; s.rateminimum = 14; s.maxswords = 99; s.multiswordmax = 0; }
    if (v === 11) {
      s.rate = 13; s.ratedecay = 0; s.rateminimum = 13; s.maxswords = 9999; s.multiswordmax = 9999; s.multiswordframes = 2;
      s.shoutouttofrostveil = 1;
    }
    r.with('obj_dbulletcontroller', (c) => {
      if (c.type === 104) r.with('obj_tracking_swords_manager', (m) => { m.rate = 55; m.ratedecay = 0; m.rateminimum = 24; m.maxswords = 99; m.multiswordmax = 0; m.multiswordframes = 0; });
      if (c.type === 154) r.with('obj_tracking_swords_manager', (m) => { m.rate = 24; m.ratedecay = 4; m.rateminimum = 16; m.maxswords = 99; m.multiswordmax = 0; });
    });
    s.timer = s.rate - 5;
  },
  step(s, r) {
    if (s.sneaky === undefined) {
      s.rot_check = 30;
      s.last_pos = [0, 0];
      s.sneaky = 0;
      s.sneaky_timer = 0;
    }
    const heart = r.heart;
    if (r.g.turntimer < 70) {
      if (s.sneaky >= 9) {
        if (r.g.turntimer < 30) r.g.turntimer = 30;
        s.sneaky_timer++;
        r.with('obj_tracking_sword1', (w) => {
          w.image_blend = C.white;
          if (s.sneaky_timer >= 25) {
            w.anomaly = 2;
            w.direction = lerp(w.direction, pointDirection(w.x, w.y, heart.x + 10, heart.y + 10), 0.35);
            w.image_angle = w.direction;
            if (s.sneaky_timer >= 36) {
              w.direction = pointDirection(w.x, w.y, heart.x + 10, heart.y + 10);
              w.image_angle = w.direction;
            }
          }
          if (s.sneaky_timer < 45) {
            w.active = 0;
            w.con = 1.1;
            w.image_alpha = lerp(w.image_alpha, 1, 0.2);
            w.len = lerp(w.len, w.lenstart + 10, 0.2);
            w.timer = -1;
          }
        });
        if (s.sneaky_timer === 25) {
          r.knight.idlesprite = 'spr_roaringknight_idle2';
          r.battleText && r.battleText('* Nice try.');
        }
        if (s.sneaky_timer === 45) {
          r.with('obj_tracking_sword1', (w) => { w.con = 2; w.flashtime = 1; w.target = 3; w.damage = 350; w.timer = 0; });
        }
        if (s.sneaky_timer === 85) {
          r.battleText && r.battleText(null);
          s.sneaky = 0;
          r.g.turntimer = 1;
          r.knight.idlesprite = 'spr_roaringknight_idle';
        }
      }
      return;
    }
    const checkswd = r.number('obj_tracking_swords_manager') > 1;
    s.timer++;
    const trueanomdir = s.anomalydir;
    if (s.shoutouttofrostveil) {
      if (r.g.inv > 0) s.sneaky = 0;
      if (s.rot_check > 0) {
        if (r.g.inv > 0) s.rot_check = 20;
        s.rot_check--;
      } else if (heart && !heart.dead) {
        const last = s.last_pos;
        s.last_pos = [heart.x, heart.y];
        s.rot_check = 5;
        if (Math.hypot(s.last_pos[0] - last[0], s.last_pos[1] - last[1]) < 8) s.sneaky += 0.5;
      }
    }
    if (s.sneaky >= 9) {
      if (r.g.turntimer > 120) r.g.turntimer = 120;
      r.with('obj_tracking_sword1', (w) => {
        if ((w.con === 1 || w.con === 1.1) && w.timer < 2) {
          w.con = 1.1;
          w.image_alpha = lerp(w.image_alpha, 1, 0.2);
          w.len = lerp(w.len, w.lenstart + 10, 0.2);
          w.timer = -1;
        }
      });
    }
    if ((s.timer === s.rate && s.swordcount <= s.maxswords) || (s.timer === s.multiswordframes && s.multiswordcon === 1)) {
      const inst = r.create(s.x, s.y, 'obj_tracking_sword1');
      inst.variant = s.variant;
      inst.damage = s.damage;
      if (s.shoutouttofrostveil === 1) {
        inst.anomaly = 1;
        inst.direction = trueanomdir;
        s.anomalydir += 20;
      } else {
        inst.direction = choose(r, 0, 45, 90, 135, 180, 225, 270, 315);
        let already = -1;
        let mydir = inst.direction;
        if (checkswd) {
          while (already !== 0) {
            already = 0;
            r.with('obj_tracking_sword1', (w) => {
              if (w !== inst && w.timer === 0 && w.con === 0 && w.direction === mydir) already = 1;
            });
            if (already === 1) mydir = choose(r, 0, 45, 90, 135, 180, 225, 270, 315);
          }
        }
        inst.direction = mydir;
      }
      if (s.variant === 10) {
        Object.assign(inst, { fadetohalftime: 5, waittime: 5, fadetofulltime: 10, flashtime: 4, len: 88, lenstart: 88 });
      }
      if (r.number('obj_tracking_swords_manager') <= 1 && !s.shoutouttofrostveil) {
        for (let k = 0; k < 8; k++) {
          for (let i = 0; i < 8; i++) {
            if (inst.direction === s.directionprev[i]) inst.direction += 45;
          }
        }
      }
      inst.image_angle = inst.direction + 180;
      s.directionprev[s.swordcount] = inst.direction;
      for (let i = 1; i < 4; i++) {
        let a = i + s.swordcount;
        if (a > 7) a -= 7;
        s.directionprev[a] = -1;
      }
      s.swordcount++;
      if (s.swordcount > s.maxswords && s.variant === 0) r.g.turntimer = 70;
      if (s.swordcount > s.maxswords && s.variant === 1) r.g.turntimer = 120;
      if (s.swordcount > 7 && s.swordcount < s.maxswords) s.swordcount = 0;
      s.setcount++;
      if (s.setdirection[s.setcount] !== -1 && s.setdirection[s.setcount] !== undefined) inst.direction = s.setdirection[s.setcount];
      if (s.multiswordmax > 0) s.multiswordcount++;
      if (s.multiswordcon === 0 && s.multiswordmax > 0) s.multiswordcon = 1;
      if (s.multiswordcon === 1 && s.multiswordcount === s.multiswordmax) { s.multiswordcon = 0; s.multiswordcount = 0; }
      inst.x = heart.x + 10 + lengthdirX(inst.len, inst.direction);
      inst.y = heart.y + 10 + lengthdirY(inst.len, inst.direction);
      inst.ystart = inst.y;
      inst.image_angle = inst.direction + 180;
      s.rate -= s.ratedecay;
      if (s.rate < s.rateminimum) s.rate = s.rateminimum;
      s.timer = 0;
    }
  },
  // The slashes are drawn added together into a box-sized surface, so they
  // only show inside the box.
  draw(s, r, g) {
    const gt = r.find('obj_growtangle');
    if (!gt) return;
    const w = Math.max(1, Math.floor(75 * gt.maxxscale));
    const h = Math.max(1, Math.floor(75 * gt.maxyscale));
    if (!s.surf) {
      s.surf = document.createElement('canvas');
      s.surf.width = w;
      s.surf.height = h;
    }
    const sg = s.surf.getContext('2d');
    sg.imageSmoothingEnabled = false;
    sg.clearRect(0, 0, s.surf.width, s.surf.height);
    const minx = gt.x - gt.sprite_width / 2;
    const miny = gt.y - gt.sprite_height / 2;
    sg.globalCompositeOperation = 'lighter';
    r.with('obj_tracking_sword_slash', (sl) => {
      drawSprite(sg, sl.sprite_index, sl.image_index, sl.x - minx, sl.y - miny, sl.image_xscale, sl.image_yscale, sl.image_angle, sl.image_alpha);
    });
    sg.globalCompositeOperation = 'source-over';
    g.drawImage(s.surf, minx, miny);
  },
});

// --- obj_tracking_sword1 ----------------------------------------------------------
defineObject('obj_tracking_sword1', {
  parent: 'obj_regularbullet',
  sprite: 'spr_roaringknight_sword_ol',
  create(s, r) {
    s.timer = 0;
    s.con = 0;
    s.afterimagecon = 0;
    s.targetx = 0;
    s.targety = 0;
    s.variant = 0;
    s.image_alpha = 0;
    bulletInit(s);
    s.element = 5;
    s.fadetohalftime = 5;
    s.waittime = 10;
    s.fadetofulltime = 20;
    s.flashtime = 4;
    s.len = 120;
    s.lenstart = s.len;
    s.anomaly = 0;
  },
  step(s, r) {
    const heart = r.heart;
    const gt = r.find('obj_growtangle');
    const cy = r.camera.y;
    if (s.con < 2) {
      if (s.anomaly === 0) {
        s.x = heart.x + 10 + lengthdirX(s.len, s.direction);
        s.y = clamp(heart.y + 10 + lengthdirY(s.len, s.direction), cy + 40, cy + 320);
        s.slash_x = heart.x + 10 + lengthdirX(s.len, s.direction);
        s.slash_y = heart.y + 10 + lengthdirY(s.len, s.direction);
      }
      if (s.anomaly === 1) {
        s.x = gt.x + lengthdirX(s.len, s.direction);
        s.y = clamp(gt.y + lengthdirY(s.len, s.direction), cy + 40, cy + 320);
        s.slash_x = gt.x + lengthdirX(s.len, s.direction);
        s.slash_y = gt.y + lengthdirY(s.len, s.direction);
      }
    }
    if (s.con === 0) {
      s.timer++;
      if (s.timer === 1) r.snd.play('snd_knight_jump_quick', 1, 1.3);
      s.image_alpha = lerp(0, 0.5, s.timer / s.fadetohalftime);
      if (s.image_alpha === 0.5) { s.con = 1; s.timer = 0; }
    }
    if (s.con === 1) {
      s.timer++;
      if (s.timer >= s.waittime) {
        s.image_alpha = lerp(0.8, 1, (s.timer - s.waittime) / s.fadetofulltime);
        s.len = lerp(s.len, s.lenstart + 10, (s.timer - s.waittime) / s.fadetofulltime);
        let truefadetime = 30;
        if (s.variant === 10) truefadetime = 15;
        else if (r.exists('obj_knight_rotating_slash')) truefadetime = r.sideB ? 19 : 20;
        s.image_blend = mergeColor(C.white, swordColor(r.swordType), s.timer / truefadetime);
      }
      if (s.image_alpha === 1) {
        s.con = 2;
        s.timer = 0;
        const a = afterimageGrow(r, s);
        a.xrate = 0.2;
        a.yrate = 0.2;
        a.fade = 0.3;
      }
    }
    if (s.con === 2) {
      s.timer++;
      if (s.timer === s.flashtime + 1) { s.con = 3; s.timer = 0; }
    }
    if (s.con === 3) {
      s.timer++;
      if (s.timer === 1) {
        s.afterimagecon = 1;
        s.targetx = s.slash_x + lengthdirX(900, s.direction + 180);
        s.targety = s.slash_y + lengthdirY(900, s.direction + 180);
        r.snd.play('snd_knight_cut2', 1, 1.3);
      }
      if (s.timer === 2) {
        const slash = r.create(s.slash_x, s.slash_y, 'obj_tracking_sword_slash');
        slash.image_angle = s.image_angle;
        slash.direction = s.direction;
        slash.damage = s.damage;
        if (s.target === 3) slash.target = s.target;
        const slash2 = r.create(s.slash_x, s.slash_y, 'obj_tracking_sword_slash_extra_graze');
        slash2.image_angle = s.image_angle;
        slash2.direction = s.direction;
        if (s.anomaly) {
          slash.timepoints = 5;
          slash.grazepoints = 2;
          r.destroy(slash2);
        }
        const a = 200;
        const b = 27;
        if (s.variant === 1) {
          for (let i = 0; i < b; i++) {
            const c = lerp(1, 5, i / b);
            const px = lerp(s.slash_x, s.targetx, i / b);
            const py = lerp(s.slash_y, s.targety, i / b);
            if (px < gt.x + a && px > gt.x - a && py > gt.y - a && py < gt.y + a) {
              const inst = r.create(lerp(s.slash_x, s.targetx, (i / b) * c), lerp(s.slash_y, s.targety, (i / b) * c), 'obj_tracking_sword2');
              inst.damage = s.damage;
              inst.target = s.target;
            }
          }
        }
      }
      if (s.timer === 4) r.destroy(s);
    }
  },
  draw(s, r, g) {
    if (s.afterimagecon === 0) {
      r.drawSelf(s);
      if (s.con === 2) drawSilhouette(g, s.sprite_index, s.image_index, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, '#ffffff');
    }
    const trail = (mult) => {
      drawSprite(g, s.sprite_index, s.image_index, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, 0.0025, s.image_blend);
      for (let i = 0; i < 40; i++) {
        drawSprite(g, s.sprite_index, s.image_index, lerp(s.x, s.targetx, i / 40), lerp(s.y, s.targety, i / 40), s.image_xscale, s.image_yscale, s.image_angle, (0.2 + i / 80) * mult, s.image_blend);
      }
    };
    if (s.afterimagecon === 1) { trail(1); s.afterimagecon = 2; } else if (s.afterimagecon === 2) { trail(0.5); s.afterimagecon = 3; }
  },
});

// --- obj_tracking_sword_slash: a 900px line, two frames long -----------------
defineObject('obj_tracking_sword_slash', {
  parent: 'obj_regularbullet',
  sprite: 'spr_pxwhite2',
  create(s, r) {
    s.timer = 0;
    s.con = 0;
    s.image_xscale = 900;
    s.image_yscale = 1;
    bulletInit(s);
    s.active = 1;
    s.destroyonhit = 0;
    s.damage = 1;
    s.grazepoints = 4;
    if (r.exists('obj_sword_vortex_manager')) s.grazepoints = 2;
    const m = r.find('obj_tracking_swords_manager');
    if (m && m.variant === 1) s.grazepoints = 2;
    s.timepoints = 11;
  },
  step() {},
  draw(s, r) {
    s.timer++;
    if (s.timer === 2) r.destroy(s);
  },
});

// --- obj_tracking_sword_slash_extra_graze: a wider, invisible graze line ----------
defineObject('obj_tracking_sword_slash_extra_graze', {
  sprite: 'spr_pxwhite2',
  create(s, r) {
    s.timer = 0;
    s.con = 0;
    s.image_xscale = 900;
    s.image_yscale = 7;
    s.image_blend = C.red;
    s.visible = false;
    s.grazetpfactor = 1;
    s.grazetimefactor = 1;
    s.grazesizefactor = 1;
    s.grazecount = 0;
    const eq = (a) => (r.party ? r.party.armorCount(a) : 0);
    s.grazetpfactor += eq(15) * 0.1;
    s.grazetpfactor += eq(24) * 0.05;
    s.grazetimefactor += eq(14) * 0.1;
    if (s.grazetimefactor > 3) s.grazetimefactor = 3;
    if (s.grazetpfactor > 3) s.grazetpfactor = 3;
  },
  step(s, r) {
    if (r.g.inv < 0) {
      const h = r.find('obj_heart');
      if (h && instancesCollide(s, h)) {
        const m = r.find('obj_tracking_swords_manager');
        let amt = 7;
        if (m && m.variant === 1) amt = 4;
        else if (m && m.variant === 11) amt = 1;
        else if (r.exists('obj_sword_vortex_manager')) amt = 4;
        if (r.tpFrom) r.tpFrom(4, -1);
        r.addTension(amt * s.grazetpfactor);
        if (r.g.turntimer >= 10) r.g.turntimer -= (1 / 30) * s.grazetimefactor;
        r.destroy(s);
        return;
      }
    }
    s.timer++;
    if (s.timer === 3) r.destroy(s);
  },
});

// --- obj_tracking_sword2 (variant 1 only) -----------------------------------------
defineObject('obj_tracking_sword2', {
  parent: 'obj_regularbullet',
  sprite: 'spr_knight_triangle_bullet',
  create(s, r) {
    s.timer = 0;
    s.con = 0;
    s.variant = 0;
    bulletInit(s);
    s.damage = 1;
    s.destroyonhit = 0;
    s.grazepoints = 1;
    s.active = 0;
    s.image_speed = 0;
    s.image_index = 1;
    s.image_angle = r.rng.irandom(360);
    s.direction = s.image_angle;
    s.gravity_direction = s.image_angle;
    s.image_xscale = 1;
    s.image_yscale = 1;
    s.image_alpha = 0.5;
    s.sprite_index = 'spr_ball_small_pixel_hitbox';
  },
  step(s, r) {
    s.timer++;
    if (s.timer === 30) { s.gravity = 0.01; s.active = 1; s.image_alpha = 1; }
    const gt = r.find('obj_growtangle');
    const a = 200;
    if (s.x < gt.x - a || s.x > gt.x + a || s.y < gt.y - a || s.y > gt.y + a) {
      s.image_alpha -= 0.1;
      if (s.image_alpha < 0.1) r.destroy(s);
    }
  },
});
