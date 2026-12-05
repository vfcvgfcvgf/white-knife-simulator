import { gmlRound } from '../core/gml.js';
// Battle objects ported from the decompiled Kaizo Roaring Knight v3.0 code:
// the box (obj_growtangle + obj_fake_gt), the SOUL (obj_heart, obj_grazebox,
// obj_moveheart, obj_returnheart, obj_heartburst), the screen shake
// (obj_shake), the hit effect (obj_basicattack), the Knight
// (obj_knight_enemy) and the party (obj_heroparent).
//
// Coordinates are battle coordinates: room coordinates minus the battle
// camera (2230, 0). r.camera is the view's offset from there (obj_shake).

import { defineObject, instancesCollide } from '../gml/runtime.js';
import { drawSprite, getSprite, registerSprite, freeSprite } from '../core/assets.js';
import { mergeColor, C } from '../gml/helpers.js';
import { pointDirection, pointDistance } from '../core/gml.js';
import { drawSilhouette, gmTrue, lerpvar } from '../gml/base.js';
import { HEROES } from './config.js';

const c_green = '#008000';
const c_lime = '#00ff00';

// place_meeting(x, y, obj)
export function placeMeeting(r, inst, x, y, objName) {
  const ox = inst.x;
  const oy = inst.y;
  inst.x = x;
  inst.y = y;
  let hit = false;
  for (const o of r.all(objName)) {
    if (o !== inst && instancesCollide(inst, o)) { hit = true; break; }
  }
  inst.x = ox;
  inst.y = oy;
  return hit;
}

// move_towards_point
function moveTowardsPoint(s, x, y, sp) {
  s.direction = pointDirection(s.x, s.y, x, y);
  s.speed = sp;
}

// --- obj_shake -------------------------------------------------------------
// Shakes the view: shakex/shakey count down by 1 every `shakespeed` frames,
// flipping sign each time. (global.flag[12] == 0: screen shake on.)
defineObject('obj_shake', {
  create(s, r) {
    s.camera = 0;
    s.shakespeed = 1;
    s.shakesign = 1;
    s.shakex = 4;
    s.shakey = 4;
    s.siner = 0;
    s.active = 0;
    s.permashake = 0;
    s.beenset = 0;
    if (r.number('obj_shake') >= 2) {
      s.active = -1;
      r.destroy(s);
    }
  },
  step(s, r) {
    if (s.active === 0) {
      s.beenset = 1;
      s.mycamerax = r.camera.x;
      s.mycameray = r.camera.y;
      if (r.screenShake) {
        r.camera.x = s.mycamerax + s.shakex;
        r.camera.y = s.mycameray + s.shakey;
      }
      s.shakesign = -s.shakesign;
      s.active = 1;
      s.alarm[0] = s.shakespeed;
    }
  },
  alarm0(s, r) {
    if (r.screenShake) {
      r.camera.x = s.mycamerax + s.shakex * s.shakesign;
      r.camera.y = s.mycameray + s.shakey * s.shakesign;
    }
    if (s.permashake === 0) {
      if (s.shakex > 0) s.shakex -= 1;
      if (s.shakey > 0) s.shakey -= 1;
    }
    s.shakesign = -s.shakesign;
    s.alarm[0] = s.shakespeed;
    if (s.shakex === 0 && s.shakey === 0) r.destroy(s);
  },
  destroy(s, r) {
    if (s.beenset) {
      r.camera.x = s.mycamerax;
      r.camera.y = s.mycameray;
    }
  },
  draw() {},
});

// --- obj_battlesolid / obj_growtangle -------------------------------------
defineObject('obj_battlesolid', {});

let customBoxId = 0;

defineObject('obj_growtangle', {
  parent: 'obj_battlesolid',
  sprite: 'spr_battlebg_0',
  mask: 'spr_battlebg_0',
  create(s) {
    s.image_xscale = 0;
    s.image_yscale = 0;
    s.image_alpha = 0.3;
    s.timer = 0;
    s.maxtimer = 15;
    s.growcon = 1;
    s.image_speed = 0;
    s.image_blend = mergeColor(c_green, c_lime, 0.5);
    s.target_angle = 0;
    s.fullgrow = 0;
    s.keep = 0;
    s.megakeep = 0;
    s.maxxscale = 2;
    s.maxyscale = 2;
    s.customBox = false;
    s.init = 0;
    s.spr_custom_box = s.sprite_index;
    s.sizer = 0;
    s.growscale = 2;
  },
  step(s, r) {
    if (!s.init) {
      if (s.visible && (s.maxxscale !== 2 || s.maxyscale !== 2) && s.sprite_index === 'spr_battlebg_0') {
        s.customBox = true;
        s.sprite_index = 'spr_battlebg_stretch_hitbox';
        if (s.maxxscale % 2 !== 0) s.maxxscale = gmlRound(s.maxxscale * 37.5) / 37.5;
        if (s.maxyscale % 2 !== 0) s.maxyscale = gmlRound(s.maxyscale * 37.5) / 37.5;
        s.image_xscale = s.maxxscale / 2;
        s.image_yscale = s.maxyscale / 2;
        // sprite_create_from_surface: spr_battlebg_stretch (a nine-slice
        // sprite, 2px border) drawn at this scale onto a sprite_width x
        // sprite_height surface; growing, this is drawn at 2x.
        const w = gmlRound(s.sprite_width);
        const h = gmlRound(s.sprite_height);
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, w);
        cv.height = Math.max(1, h);
        const cg = cv.getContext('2d');
        cg.imageSmoothingEnabled = false;
        // sprite_xoffset/yoffset are scaled by image_xscale/yscale, so the
        // nine-slice box is drawn filling the surface exactly.
        const xo = s.sprite_xoffset * s.image_xscale;
        const yo = s.sprite_yoffset * s.image_yscale;
        drawSprite(cg, 'spr_battlebg_stretch', 0, xo, yo, s.image_xscale, s.image_yscale, 0, 1);
        s.spr_custom_box = registerSprite(`__custom_box${customBoxId++}`, { img: cv, w: cv.width, h: cv.height, ox: xo, oy: yo });
      }
      s.init = 1;
    }
    s.growth = 0;
    if (s.timer < s.maxtimer && s.growcon === 1) s.growth = 1;
    if (s.timer > 0 && s.growcon === 3) s.growth = 1;
    if (s.growth === 1) {
      if (s.growcon === 1) s.timer += 1;
      if (s.growcon === 3) s.timer -= 1;
      s.sizer = s.timer / s.maxtimer;
      s.image_xscale = s.maxxscale * s.sizer;
      s.image_yscale = s.maxyscale * s.sizer;
      s.image_angle = 180 + 180 * (s.timer / s.maxtimer) + s.target_angle;
      s.image_alpha = 0.5 + (s.timer / s.maxtimer) * 0.5;
      if (s.visible) {
        const d = r.create(s.x, s.y, 'obj_afterimage');
        d.sprite_index = s.spr_custom_box;
        const scale = s.sizer * s.growscale;
        d.image_xscale = scale;
        d.image_yscale = scale;
        d.image_angle = s.image_angle;
        d.depth = s.depth - 1;
        d.image_blend = s.image_blend;
        d.image_alpha = 1 - s.image_alpha + 0.1;
        d.image_speed = 0;
      }
      if (s.timer >= s.maxtimer && s.growcon === 1) {
        s.growcon = 2;
        s.image_angle = s.target_angle;
      }
      if (s.timer <= 0 && s.growcon === 3) r.destroy(s);
    }
  },
  endStep(s, r) {
    if (s.keep === 1 && r.heart && !r.heart.dead) {
      if (s.speed !== 0 || s.megakeep === 1) {
        const l = s.x - s.sprite_width / 2;
        const rr = s.x + s.sprite_width / 2;
        const u = s.y - s.sprite_height / 2;
        const d = s.y + s.sprite_height / 2;
        const h = r.heart;
        if (h.x < l + 1) h.x = l + 1;
        if (h.x > rr - 22) h.x = rr - 22;
        if (h.y < u + 1) h.y = u + 1;
        if (h.y > d - 22) h.y = d - 22;
      }
    }
  },
  cleanup(s) {
    // obj_battle_cleanup frees the custom sprite later; nothing draws it
    // after this.
    if (s.customBox) setTimeout(() => freeSprite(s.spr_custom_box), 2000);
  },
  draw(s, r) { drawGrowtangle(r, s, 0, 0); },
});

export function drawGrowtangle(r, s, xo, yo) {
  const g = r.g2d;
  drawSprite(g, s.sprite_index, 1, s.x + xo, s.y + yo, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
  if (s.customBox && s.growth && s.growcon !== 2) {
    const scale = s.sizer * s.growscale;
    drawSprite(g, s.spr_custom_box, 0, s.x + xo, s.y + yo, scale, scale, s.image_angle, s.image_alpha, s.image_blend);
  } else {
    drawSprite(g, s.sprite_index, s.image_index, s.x + xo, s.y + yo, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
  }
}

// obj_fake_gt: hides the real box and draws it with a shake offset.
defineObject('obj_fake_gt', {
  parent: 'obj_bulletparent',
  create(s, r) {
    const gt = r.find('obj_growtangle');
    s.xoffset = 0;
    s.yoffset = 0;
    if (gt) {
      gt.visible = false;
      s.depth = gt.depth;
    }
  },
  endStep(s, r) {
    const gt = r.find('obj_growtangle');
    if (!gt) return;
    s.x = gt.x;
    s.y = gt.y;
    s.image_xscale = gt.image_xscale;
    s.image_yscale = gt.image_yscale;
  },
  cleanup(s, r) {
    const gt = r.find('obj_growtangle');
    if (gt) gt.visible = true;
  },
  draw(s, r) {
    const gt = r.find('obj_growtangle');
    if (gt) drawGrowtangle(r, gt, s.xoffset, s.yoffset);
  },
});

// --- obj_heart ---------------------------------------------------------------
defineObject('obj_heart', {
  sprite: 'spr_dodgeheart',
  mask: 'spr_dodgeheartmask',
  create(s, r) {
    r.g.sp = 4;
    s.wspeed = r.g.sp;
    s.image_speed = 0;
    s.canmove = 1;
    s.dmgnoise = 0;
    s.grazebox = r.create(s.x + 10, s.y + 10, 'obj_grazebox');
    s.boundaryup = 0;
    s.color = 0;
    s.disableslow = 0;
    if (r.input.held.cancel) s.disableslow = 1;
  },
  step(s, r) {
    const inp = r.input.held;
    const pl = inp.left ? 1 : 0;
    const pr = inp.right ? 1 : 0;
    const pu = inp.up ? 1 : 0;
    const pd = inp.down ? 1 : 0;
    const pm = (x, y) => placeMeeting(r, s, x, y, 'obj_battlesolid');
    let px = 0;
    let py = 0;
    if (s.canmove) {
      if (pr) px = s.wspeed;
      if (pl) px = -s.wspeed;
      if (pd) py = s.wspeed;
      if (pu) py = -s.wspeed;
      if (inp.cancel) {
        if (s.disableslow === 0) {
          px = Math.ceil(px * 0.5);
          py = Math.ceil(py * 0.5);
        }
      } else {
        s.disableslow = 0;
      }
    }
    if (pm(s.x + px, s.y)) {
      for (let g = s.wspeed; g > 0; g -= 1) {
        if (pd === 0 && !pm(s.x + px, s.y - g)) { s.y -= g; py = 0; break; }
        if (pu === 0 && !pm(s.x + px, s.y + g)) { s.y += g; py = 0; break; }
      }
      let bkx = 0;
      if (px > 0) {
        for (let i = px; i >= 0; i -= 1) if (!pm(s.x + i, s.y)) { px = i; bkx = 1; break; }
      }
      if (px < 0) {
        for (let i = px; i <= 0; i += 1) if (!pm(s.x + i, s.y)) { px = i; bkx = 1; break; }
      }
      if (bkx === 0) px = 0;
    }
    if (pm(s.x, s.y + py)) {
      for (let g = s.wspeed; g > 0; g -= 1) {
        if (pr === 0 && !pm(s.x - g, s.y + py)) { s.x -= g; px = 0; break; }
        if (pl === 0 && !pm(s.x + g, s.y + py)) { s.x += g; px = 0; break; }
      }
      let bky = 0;
      if (py > 0) {
        for (let i = py; i >= 0; i -= 1) if (!pm(s.x, s.y + i)) { py = i; bky = 1; break; }
      }
      if (py < 0) {
        for (let i = py; i <= 0; i += 1) if (!pm(s.x, s.y + i)) { py = i; bky = 1; break; }
      }
      if (bky === 0) py = 0;
    }
    if (pm(s.x + px, s.y + py)) {
      let bkxy = 0;
      let i = px;
      let j = py;
      while (j !== 0 || i !== 0) {
        if (!pm(s.x + i, s.y + j)) { px = i; py = j; bkxy = 1; break; }
        if (Math.abs(j) >= 1) { if (j > 0) j -= 1; if (j < 0) j += 1; } else j = 0;
        if (Math.abs(i) >= 1) { if (i > 0) i -= 1; if (i < 0) i += 1; } else i = 0;
      }
      if (bkxy === 0) { px = 0; py = 0; }
    }
    // View limits
    const vx = r.camera.x;
    const vy = r.camera.y;
    if (s.x + px >= vx + 640 - s.sprite_width) px = vx + 640 - s.sprite_width - s.x;
    if (s.x + px <= 0) px = -s.x;
    if (s.y + py <= 0) py = -s.y;
    if (s.y + py >= vy + 320 - s.sprite_height + s.boundaryup) py = vy + 320 - s.sprite_height - s.y + s.boundaryup;
    s.x += px;
    s.y += py;
    if (s.dmgnoise === 1) {
      s.dmgnoise = 0;
      r.snd.stop('snd_hurt1');
      r.snd.play('snd_hurt1');
    }
    r.g.inv -= 1;
    if (r.g.inv > 0) {
      s.image_speed = 0.25;
    } else {
      s.image_speed = 0;
      s.image_index = 0;
    }
  },
});

// --- obj_grazebox ------------------------------------------------------------
// Follows the SOUL in End Step, so its collisions use where the SOUL was
// at the end of the previous frame.
defineObject('obj_grazebox', {
  sprite: 'spr_grazeappear',
  mask: 'spr_grazemask',
  create(s, r) {
    s.grazetimer = 0;
    s.grazetpfactor = 1;
    s.grazetimefactor = 1;
    s.grazesizefactor = 1;
    s.grazecount = 0;
    const eq = (a) => (r.party ? r.party.armorCount(a) : 0);
    s.grazetpfactor += eq(15) * 0.1;
    s.grazetpfactor += eq(24) * 0.05;
    s.grazetpfactor -= eq(3) * 0.2;
    s.grazetpfactor -= eq(9) * 0.25;
    s.grazetimefactor += eq(14) * 0.1;
    s.grazetimefactor -= eq(3) * 0.2;
    s.grazetimefactor -= eq(9) * 0.25;
    s.grazesizefactor += eq(3) * 0.2;
    s.grazesizefactor += eq(9) * 0.25;
    if (s.grazetimefactor > 3) s.grazetimefactor = 3;
    if (s.grazetpfactor > 3) s.grazetpfactor = 3;
    if (s.grazesizefactor > 3) s.grazesizefactor = 3;
    s.image_xscale = s.grazesizefactor;
    s.image_yscale = s.grazesizefactor;
    const h = r.find('obj_heart');
    if (h) { s.x = h.x + 10; s.y = h.y + 10; }
  },
  endStep(s, r) {
    const h = r.find('obj_heart');
    if (h) { s.x = h.x + 10; s.y = h.y + 10; } else r.destroy(s);
  },
  draw(s, r, g) {
    if (s.grazetimer > 0) {
      drawSprite(g, s.sprite_index, 0, s.x, s.y, 1, 1, 0, s.grazetimer / 6);
      drawSprite(g, s.sprite_index, 3, s.x, s.y, 1, 1, 0, s.grazetimer / 6 - 0.2);
      if (s.image_xscale > 1) {
        drawSprite(g, s.sprite_index, 0, s.x, s.y, s.image_xscale, s.image_yscale, 0, s.grazetimer / 6);
        drawSprite(g, s.sprite_index, 3, s.x, s.y, s.image_xscale, s.image_yscale, 0, s.grazetimer / 6 - 0.2);
      }
    }
    s.grazetimer -= 1;
  },
});

// obj_grazebox Collision with obj_collidebullet
export function grazeCollision(r, gb, b, addTension) {
  if (!gmTrue(b.active)) return;
  if (r.g.inv < 0) {
    if (b.grazed === 1) {
      if (r.tpFrom) r.tpFrom(-1, 5);
      addTension((b.grazepoints / 30) * gb.grazetpfactor);
      if (r.g.turntimer >= 10) r.g.turntimer -= (b.timepoints / 30) * gb.grazetimefactor;
      if (gb.grazetimer >= 0 && gb.grazetimer < 4) gb.grazetimer = 3;
      if (gb.grazetimer < 2) gb.grazetimer = 2;
    }
    if (b.grazed === 0) {
      gb.grazecount++;
      b.grazed = 1;
      if (r.tpFrom) r.tpFrom(b.target || 0, -1);
      addTension(b.grazepoints * gb.grazetpfactor);
      if (r.g.turntimer >= 10) r.g.turntimer -= b.timepoints * gb.grazetimefactor;
      r.noise('graze'); // obj_battlecontroller.grazenoise
      gb.grazetimer = 10;
    }
  }
}

// --- obj_moveheart / obj_returnheart / obj_heartburst ----------------------
defineObject('obj_heartburst', {
  sprite: 'spr_heartoutline',
  create(s) { s.burst = 0; },
  draw(s, r, g) {
    s.burst += 1;
    const b = s.burst;
    drawSprite(g, 'spr_heartoutline2', 0, s.xstart + 9, s.ystart + 9, 0.25 + b, 0.25 + b / 2, 0, 0.8 - b / 6);
    drawSprite(g, 'spr_heartoutline', 0, s.xstart + 9, s.ystart + 9, 0.25 + b / 1.5, 0.25 + b / 3, 0, 1 - b / 6);
    drawSprite(g, 'spr_heartoutline', 0, s.xstart + 9, s.ystart + 9, 0.2 + b / 2.5, 0.2 + b / 5, 0, 1.2 - b / 6);
    if (s.burst > 10) r.destroy(s);
  },
});

defineObject('obj_moveheart', {
  sprite: 'spr_dodgeheart',
  create(s, r) {
    s.burst = 0;
    s.shift = 1;
    s.image_alpha = 0;
    s.flytime = 8;
    const gt = r.find('obj_growtangle');
    if (!gt) { s.distx = 310; s.disty = 160; } else { s.distx = gt.x - 10; s.disty = gt.y - 10; }
    s.dist = pointDistance(s.x, s.y, s.distx, s.disty);
    moveTowardsPoint(s, s.distx, s.disty, s.dist / s.flytime);
    s.alarm[0] = s.flytime;
    s.image_speed = 0;
    r.create(s.x, s.y, 'obj_heartburst');
  },
  alarm0(s, r) {
    s.x = s.distx;
    s.y = s.disty;
    if (!r.exists('obj_heart')) {
      const h = r.create(s.x, s.y, 'obj_heart');
      h.sprite_index = s.sprite_index;
      // heart.mask_index = mask_index: obj_moveheart has no mask, so this is
      // -1 and the SOUL collides with its sprite's mask (spr_dodgeheart, a
      // 20x20 rectangle), not obj_heart's spr_dodgeheartmask.
      h.mask_index = s.mask_index;
      r.heart = h;
    }
    r.destroy(s);
  },
  draw(s, r) {
    r.drawSelf(s);
    s.image_alpha += 0.334;
  },
});

defineObject('obj_returnheart', {
  sprite: 'spr_dodgeheart',
  create(s, r) {
    s.burst = 0;
    s.shift = 1;
    s.image_alpha = 1;
    s.flytime = 8;
    s.distx = -120;
    s.disty = 170;
    const kris = r.heroes && r.heroes.find((h) => h.char === 'kris');
    if (kris) { s.distx = kris.x + 10; s.disty = kris.y + 40; }
    s.dist = pointDistance(s.x, s.y, s.distx, s.disty);
    moveTowardsPoint(s, s.distx, s.disty, s.dist / s.flytime);
    s.alarm[0] = s.flytime;
    s.image_speed = 0;
  },
  alarm0(s, r) {
    s.x = s.distx;
    s.y = s.disty;
    r.create(s.x, s.y, 'obj_heartburst');
    r.destroy(s);
  },
});

// --- obj_basicattack -----------------------------------------------------------
defineObject('obj_basicattack', {
  sprite: 'spr_attack_cut1',
  create(s, r) {
    s.image_xscale = 2;
    s.image_yscale = 2;
    r.noise('damage'); // with (obj_battlecontroller) damagenoise = 1
    s.damage = 100;
    s.image_speed = 0.334;
    s.maxindex = 3;
    s.critical = 0;
  },
  step(s, r) {
    if (s.critical === 1) { s.image_xscale += 0.1; s.image_yscale += 0.1; }
    if (s.image_index >= s.maxindex) r.destroy(s);
  },
});

// --- obj_knight_enemy ---------------------------------------------------------
// afterimagemethod 2: a 14-step rainbow (global.kaizo_lowflash off).
const RAINBOW = (() => {
  const red = '#ff0000'; const orange = '#ffa040'; const yellow = '#ffff00';
  const lime = '#00ff00'; const aqua = '#00ffff'; const blue = '#0000ff'; const purple = '#800080';
  const m = (a, b) => mergeColor(a, b, 0.5);
  return {
    1: red, 2: m(red, orange), 3: orange, 4: m(orange, yellow), 5: yellow, 6: m(yellow, lime), 7: lime,
    8: m(lime, aqua), 9: aqua, 10: m(aqua, blue), 11: blue, 12: m(blue, purple), 13: purple, 14: m(purple, red),
  };
})();

// With Reduced Flashing the colour moves a quarter as fast; the first lap
// starts on red, later laps on red-purple.
function knightAfterimageColor(r, k, ai) {
  if (k.rgbafterimages !== 1 || k.afterimagemethod !== 2) return;
  const lowflash = !!(r.settings && r.settings.lowflash);
  k.afterimagecon += lowflash ? 0.25 : 1;
  const n = Math.floor(k.afterimagecon);
  if (lowflash && n === 0) ai.image_blend = k.first0after ? RAINBOW[1] : RAINBOW[14];
  if (RAINBOW[n]) ai.image_blend = RAINBOW[n];
  if (n === 14) {
    k.afterimagecon = 0;
    if (lowflash) k.first0after = false;
  }
}

defineObject('obj_monsterparent', {});

// kaizo_gloomcolor
export const GLOOM_COLOR = mergeColor('#0000ff', '#268cac', 0.5);
// kaizo_gloomemit: two falling blue streaks from the member
function gloomEmit(r, h) {
  if (r.exists('obj_knight_roaring2')) return;
  for (let n = 0; n < 2; n++) {
    let xx = h.x + r.rng.range(0, 28) * 2;
    if (h.member.id === 'susie') xx = h.x + r.rng.range(0, 32) * 2;
    const yy = h.y + r.rng.range(0, h.myheight - 14);
    const p = r.create(xx, yy, 'obj_particle_generic');
    p.image_blend = GLOOM_COLOR;
    p.depth = r.rng.choose(h.depth - 1, h.depth + 1);
    p.not_outbound = false;
    p.sprite_index = 'spr_whitepx';
    p.image_xscale = 2;
    p.image_yscale = 2 * r.rng.irange(4, 6);
    p.vspeed = r.rng.range(4, 6);
    lerpvar(r, p, 'image_alpha', 1, 0, 5);
    p.timer = 5;
  }
}

defineObject('obj_knight_enemy', {
  parent: 'obj_monsterparent',
  sprite: 'spr_roaringknight_idle',
  create(s) {
    // scr_enemy_object_init
    s.becomeflash = 0;
    s.flash = 0;
    s.state = 0;
    s.siner = 0;
    s.fsiner = 0;
    s.hurttimer = 0;
    s.hurtshake = 0;
    s.shakex = 0;
    s.hurtspriteoffx = 0;
    s.hurtspriteoffy = 0;
    s.image_xscale = 2;
    s.image_yscale = 2;
    // Create
    s.image_speed = 1 / 6;
    s.idlesprite = 'spr_roaringknight_idle';
    s.hurtsprite = 'spr_roaringknight_hurt'; // set when the fight starts (Step)
    s.sparedsprite = 'spr_roaringknight_hurt';
    s.siner2 = 0;
    s.aetimer = 0;
    s.chargeupcon = 0;
    s.chargeuptimer = 0;
    s.rgbafterimages = 1;
    s.afterimagecon = 0;
    s.first0after = true;
    s.afterimagemethod = 2;
    s.blockanim = 0;
    s.blocktimer = 0;
    s.whiteflash = 0;
    s.stronghurtanim = false;
    s.end_cutscene_version = 0;
    s.kaizo_block = 1;
  },
  step(s, r) {
    // HoldBreath (ACT, or the practice toggle)
    if ((s.holdbreathcount || 0) > 0) {
      const h = r.find('obj_heart');
      if (h) h.wspeed = 5;
      // 6 during Roaring DELTA (obj_knight_roaring2)
      if (h && r.exists('obj_knight_roaring2')) h.wspeed = 6;
    }
    if (s.blockanim === 0 && s.idlesprite === 'spr_roaringknight_block_ol') s.idlesprite = 'spr_roaringknight_idle';
    if (s.blockanim === 1) {
      r.snd.stop('snd_metal_hit');
      r.snd.play('snd_metal_hit');
      s.idlesprite = 'spr_roaringknight_block_ol';
      s.whiteflash = 2;
      s.blockanim = 2;
      s.blocktimer = 0;
      s.shakex = 5;
      s.state = 3;
      s.hurttimer = 30;
      for (const vs of [3, -3]) {
        const ai = r.create(s.x, s.y, 'obj_afterimage');
        ai.sprite_index = 'spr_roaringknight_block_ol';
        ai.image_index = s.image_index;
        ai.image_blend = s.image_blend;
        ai.image_speed = 0;
        ai.image_xscale = s.image_xscale;
        ai.image_yscale = s.image_yscale;
        ai.image_angle = s.image_angle;
        ai.depth = s.depth + 1;
        ai.vspeed = vs;
        ai.friction = 0.15;
      }
    }
    if (s.blockanim === 2) {
      s.blocktimer++;
      // (The block sparks only run while blockanim == 1, which can't
      // happen inside this branch, so the mod never shows them.)
      if (s.blocktimer === 15) {
        s.hurttimer = 0;
        s.blocktimer = 0;
        s.blockanim = 0;
        s.idlesprite = 'spr_roaringknight_idle';
      }
    }
    // Suspense (attackChoice -1): the Knight glows white and the turn ends
    // after 60 frames.
    if (s.chargeupcon === 1) {
      s.chargeuptimer++;
      if (s.chargeuptimer === 1) r.snd.play('snd_knight_powerup_white');
      if (s.chargeuptimer % 4 === 0 && s.chargeuptimer > 10) {
        const f = r.createDepth(s.x, s.y, s.depth + 1, 'obj_afterimage_fade_to_white');
        f.sprite_index = s.sprite_index;
        f.image_index = s.image_index;
        f.image_speed = 0;
        f.image_xscale = s.image_xscale;
        f.image_yscale = s.image_yscale;
        f.image_alpha = 0.6;
        f.speed = 4;
        f.direction = r.rng.random(360);
      }
      if (s.chargeuptimer === 60) r.g.turntimer = 1;
    }
    if (s.state === 3) {
      // scr_enemy_hurt
      s.hurttimer -= 1;
      if (s.hurttimer < 0) s.state = 0;
      else {
        s.hurtshake += 1;
        if (s.hurtshake > 1) {
          if (s.shakex > 0) s.shakex -= 1;
          if (s.shakex < 0) s.shakex += 1;
          s.shakex = -s.shakex;
          s.hurtshake = 0;
        }
      }
    }
  },
  // Alarm 4 (ACT animations): the next step of the ACT
  alarm4(s) { s.actcon += 1; },
  // User event 2: a Roaring DELTA star hit: 30 to every member (25 when
  // DEFENDing), never taking the last HP point of anyone above 1.
  user2(s, r) {
    if (r.g.inv < 0) {
      r.with('obj_knight_roaring2', (k) => { k.hp_visible = 1; });
      const dmg = 30;
      const members = r.partyList ? r.partyList() : [];
      for (const m of members) {
        r.g.inv = -1;
        let damage = dmg;
        if (m.action === 10) damage = dmg - 5;
        if (m.hp > 1 && m.hp <= damage) damage = m.hp - 1;
        if (m.hp > 0) r.scrDamage({ damage, target: m.slot });
      }
      r.g.inv = r.g.invc * 30;
    }
  },
  // End Step: Crescent Slash keeps the SOUL in the left part of the screen.
  endStep(s, r) {
    if (r.inBullets && r.attackChoice === 0) {
      const h = r.find('obj_heart');
      if (h && h.x > r.camera.x + 165) h.x = r.camera.x + 165;
    }
    // Side B: GLOOM drains a point of HP every few frames of the enemy
    // turn (faster the more there is), and gives off blue sparks.
    if (r.sideB && s.k_gloom) {
      const members = r.partyList ? r.partyList() : [];
      for (let i = 1; i <= 4; i++) {
        s.k_gemit[i] = 0;
        if (s.k_gloom[i] > 0) {
          const m = members.find((mm) => mm.charId === i);
          if (m && m.hp < 0) {
            s.k_gloom[i] = 0;
            s.k_glt[i] = 0;
          } else {
            s.k_glt[i]++;
            const darktime = Math.ceil(Math.max(18 - s.k_gloom[i] / 5, 1));
            if (s.k_glt[i] >= darktime) {
              s.k_gemit[i] = 1;
              s.k_glt[i] = 0;
              if (r.inBullets) {
                s.k_gloom[i]--;
                if (m) m.hp--;
              }
            }
          }
        }
      }
      r.with('obj_heroparent', (h) => { if (h.member && s.k_gemit[h.member.charId]) gloomEmit(r, h); });
    }
  },
  draw(s, r, g) {
    if (!r.exists('obj_knight_roaring2') || r.g.turntimer < 5) s.siner2++;
    // The pointing Knight of the sword tunnel stands in for it.
    if (r.exists('obj_knight_swordtunnelanim')) return;
    // Roaring DELTA starting: the white Knight fades out over 10 frames
    if (s.chargeupcon === 2) {
      s.chargeuptimer++;
      drawSilhouette(g, s.idlesprite, s.siner, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, (10 - s.chargeuptimer) / 10, '#ffffff');
      if (s.chargeuptimer === 10) {
        s.chargeupcon = 3;
        s.image_alpha = 0;
      }
      return;
    }
    if (s.state === 0 || s.state === 3) {
      s.image_index = 0;
      s.y = s.ystart + Math.cos(s.siner2 / 8) * 8;
      s.aetimer++;
      if (s.aetimer % 4 === 0 && s.image_alpha !== 0 && s.chargeupcon === 0) {
        let ai = null;
        if (s.state === 0) {
          ai = r.createDepth(s.x, s.y, s.depth + 1, 'obj_afterimage');
          ai.sprite_index = s.idlesprite;
          ai.image_index = s.image_index;
        }
        if (s.state === 3) {
          ai = r.createDepth(s.x + s.shakex + s.hurtspriteoffx, s.y + s.hurtspriteoffy, s.depth + 1, 'obj_afterimage');
          ai.image_index = s.image_index;
          if (s.hurttimer % 2 === 0 || !s.stronghurtanim) ai.sprite_index = s.idlesprite;
          else { ai.sprite_index = 'spr_roaringknight_ball_transition'; ai.image_index = 7; }
        }
        ai.image_alpha = 0.6;
        ai.fadeSpeed = 0.02;
        ai.hspeed = 2;
        ai.image_speed = 0;
        ai.image_xscale = s.image_xscale;
        ai.image_yscale = s.image_yscale;
        knightAfterimageColor(r, s, ai);
      }
    }
    // state 10 (scenes): the current sprite, with rainbow afterimages
    if (s.state === 10) {
      s.aetimer++;
      if (s.aetimer % 4 === 0) {
        const ai = r.createDepth(s.x, s.y, s.depth + 1, 'obj_afterimage');
        ai.sprite_index = s.sprite_index;
        ai.image_index = s.image_index;
        ai.image_alpha = 0.6;
        ai.fadeSpeed = 0.02;
        ai.hspeed = 2;
        ai.image_speed = 0;
        ai.image_xscale = s.image_xscale;
        ai.image_yscale = s.image_yscale;
        knightAfterimageColor(r, s, ai);
      }
      drawSprite(g, s.sprite_index, s.image_index, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
    }
    if (s.end_cutscene_version === 1) {
      s.stronghurtanim = true;
      s.state = 3;
      s.shakex = 0;
    }
    if (s.state === 3 && s.hurttimer >= 0) {
      // A clean hit after Roaring DELTA, with the Knight at 60% HP or less,
      // ends the fight (endcon = 1: the ending).
      if (s.chargeupcon === 0 && !s.dont_fucking_kill_the_knight && s.haveusedroaring === true && s.end_cutscene_version === 0
        && s.hp <= s.maxhp * 0.6 && s.endcon !== 1 && s.blockanim <= 0) {
        // (the text, the spells and the music stop: r.onKnightDefeated)
        s.end_cutscene_version = 1;
        s.endcon = 1;
        if (r.onKnightDefeated) r.onKnightDefeated();
        r.destroyAll('obj_shake');
        const sh = r.create(s.x, s.y, 'obj_shake');
        if (!sh.dead) {
          sh.shakex = 30;
          sh.shakey = 8;
          sh.shakespeed = 2;
        }
        s.stronghurtanim = true;
        s.hurttimer = 999;
        r.snd.play('snd_knight_hurt', 0.8, 1);
        r.snd.play('snd_knight_hurt', 0.8, 0.7);
        r.snd.play('snd_knight_hurt', 0.8, 1.3);
      }
      if (s.end_cutscene_version === 1) {
        // the final blow: the Knight flickers every third frame
        if (s.hurttimer % 3 === 0 || !s.stronghurtanim) {
          drawSprite(g, s.idlesprite, s.siner, s.x + s.shakex + s.hurtspriteoffx, s.y + s.hurtspriteoffy, 2, 2, 0, 1, s.image_blend);
        } else {
          drawSprite(g, 'spr_roaringknight_ball_transition', 7, s.x + s.shakex + s.hurtspriteoffx, s.y + s.hurtspriteoffy, 2, 2, 0, 1, s.image_blend);
        }
      } else if (s.hurttimer % 2 === 0 || !s.stronghurtanim) {
        drawSprite(g, s.idlesprite, s.siner, s.x + s.shakex + s.hurtspriteoffx, s.y + s.hurtspriteoffy, 2, 2, 0, 1, s.image_blend);
      } else {
        drawSprite(g, 'spr_roaringknight_ball_transition', 7, s.x + s.shakex + s.hurtspriteoffx, s.y + s.hurtspriteoffy, 2, 2, 0, 1, s.image_blend);
      }
      if (s.hurttimer === 29 && s.stronghurtanim && s.end_cutscene_version === 0) r.snd.play('snd_knight_hurt');
      if (s.hurttimer === 15) s.stronghurtanim = false;
    }
    const myX = s.x;
    let changeback = 0;
    const lastspr = [s.sprite_index, s.image_index];
    if ((s.idlesprite === 'spr_roaringknight_idle' || (s.state === 10 && s.sprite_index === 'spr_roaringknight_idle')) && s.hp < 2000) {
      if (r.rng.random(16) <= 1) s.x += r.rng.choose(-1, 1);
      if (r.rng.random(40) <= 1) {
        if (s.state === 10) {
          s.sprite_index = 'spr_roaringknight_hurt';
          s.image_index = 1;
        } else s.idlesprite = 'spr_roaringknight_hurt';
        s.siner = 1;
        s.siner2 += r.rng.irange(-12, 12);
        changeback = 1;
      }
    }
    // scr_enemy_drawidle_generic(1/6)
    if (s.state === 0) {
      s.fsiner += 1;
      s.siner += 1 / 6;
      // draw_monster_body_part: the target cursor makes it flash
      drawSprite(g, s.idlesprite, s.siner, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
      if (s.flash === 1) drawSilhouette(g, s.idlesprite, s.siner, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, -Math.cos(s.fsiner / 5) * 0.4 + 0.6, '#ffffff');
    }
    if (s.whiteflash > 0) {
      s.whiteflash--;
      if (s.state === 10) drawSilhouette(g, s.sprite_index, s.image_index, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, 0.62, '#ffffff');
      if (s.state === 3 && s.hurttimer >= 0) drawSilhouette(g, s.hurtsprite, 0, s.x + s.shakex + s.hurtspriteoffx, s.y + s.hurtspriteoffy, 2, 2, 0, 0.62, '#ffffff');
      if (s.state === 0) drawSilhouette(g, s.idlesprite, s.siner, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, 0.62, '#ffffff');
    }
    if (s.chargeupcon === 1) {
      drawSilhouette(g, s.idlesprite, s.siner, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, s.chargeuptimer / 10, '#ffffff');
    }
    s.x = myX;
    if (changeback) {
      s.idlesprite = 'spr_roaringknight_idle';
      s.sprite_index = lastspr[0];
      s.image_index = lastspr[1];
    }
    if (s.becomeflash === 0) s.flash = 0;
    s.becomeflash = 0;
  },
});

// --- obj_heroparent ---------------------------------------------------------------
// Sprites per character (obj_heroparent Create, encounter 115).
export function heroSprites(id, sideB, weapon = -1) {
  const set = heroSpriteSet(id, sideB);
  if (!set) return null;
  Object.assign(set, HERO_ACT_SPRITES[id]);
  // obj_heroparent Create: Susie with no weapon (global.charweapon[2] == 0)
  if (id === 'susie' && weapon === 0) {
    set.idleSpr = 'spr_susieb_idle_unarmed';
    set.attackreadySpr = 'spr_susieb_attackready_unarmed';
    set.attackSpr = 'spr_susieb_attack_unarmed';
  }
  // Side B: Susie is unhappy (obj_knight_enemy Step, first frame); her
  // unarmed attack poses get replaced too, only the idle stays unarmed
  if (id === 'susie' && sideB) {
    set.idleSpr = weapon === 0 ? 'spr_susieb_idle_unarmed_unhappy' : 'spr_susieb_idle_serious';
    set.defendSpr = 'spr_susieb_defend_unhappy';
    set.actreadySpr = 'spr_susieb_actready';
    set.attackreadySpr = 'spr_susieb_attackready_unhappy';
    set.attackSpr = 'spr_susieb_attack_serious';
    set.itemSpr = 'spr_susieb_item_unhappy';
    set.itemreadySpr = 'spr_susieb_itemready_unhappy';
    set.spellreadySpr = 'spr_susieb_spellready_unhappy';
    set.spellSpr = 'spr_susieb_spell_unhappy';
    set.defeatSpr = 'spr_susie_dw_fell';
  }
  // remspellframes / remspellsprite (scr_spellconsumeb puts these back)
  set.remspellframes = set.spellframes;
  set.remspellSpr = set.spellSpr;
  return set;
}
// ACT / item / spell poses (obj_heroparent Create). Kris "casts" with his
// ACT pose; everyone's ACT anim is 7 frames and returns at 10.
const HERO_ACT_SPRITES = {
  kris: {
    actreadySpr: 'spr_krisb_actready', actSpr: 'spr_krisb_act', itemreadySpr: 'spr_krisb_itemready', itemSpr: 'spr_krisb_item',
    spellreadySpr: 'spr_krisb_actready', spellSpr: 'spr_krisb_act', actframes: 7, actreturnframes: 10, itemframes: 6, spellframes: 10,
  },
  susie: {
    actreadySpr: 'spr_susieb_actready', actSpr: 'spr_susieb_act', itemreadySpr: 'spr_susieb_itemready', itemSpr: 'spr_susieb_item',
    spellreadySpr: 'spr_susieb_spellready', spellSpr: 'spr_susieb_spell', actframes: 7, actreturnframes: 10, itemframes: 5, spellframes: 8,
  },
  ralsei: {
    actreadySpr: 'spr_ralsei_actready', actSpr: 'spr_ralsei_act', itemreadySpr: 'spr_ralsei_itemready', itemSpr: 'spr_ralsei_item',
    spellreadySpr: 'spr_ralsei_spellready', spellSpr: 'spr_ralsei_spell', actframes: 7, actreturnframes: 10, itemframes: 6, spellframes: 10,
  },
  noelle: {
    actreadySpr: 'spr_noelleb_actready', actSpr: 'spr_noelleb_act', itemreadySpr: 'spr_noelleb_itemready', itemSpr: 'spr_noelleb_item',
    spellreadySpr: 'spr_noelleb_spellready', spellSpr: 'spr_noelleb_spell', actframes: 7, actreturnframes: 10, itemframes: 9, spellframes: 6,
  },
};
function heroSpriteSet(id, sideB) {
  switch (id) {
    case 'kris':
      return {
        idleSpr: 'spr_krisb_idle', defendSpr: 'spr_krisb_defend', hurtSpr: 'spr_krisb_hurt', attackreadySpr: 'spr_krisb_attackready',
        attackSpr: 'spr_krisb_attack', defeatSpr: 'spr_krisb_defeat', fellSpr: 'spr_kris_fell',
        attackframes: 6, defendframes: 5, mywidth: 68, myheight: 74,
      };
    case 'susie':
      return {
        idleSpr: 'spr_susieb_idle', defendSpr: 'spr_susieb_defend', hurtSpr: 'spr_susieb_hurt', attackreadySpr: 'spr_susieb_attackready',
        attackSpr: 'spr_susieb_attack', defeatSpr: 'spr_susie_dw_fell', fellSpr: 'spr_susie_dw_fell',
        attackframes: 5, defendframes: 5, mywidth: 70, myheight: 82,
      };
    case 'ralsei':
      return sideB ? {
        idleSpr: 'spr_ralsei_idle_mad', defendSpr: 'spr_ralsei_defend_serious', hurtSpr: 'spr_ralsei_idle', attackreadySpr: 'spr_ralsei_attackready_serious',
        attackSpr: 'spr_ralsei_attack_serious', defeatSpr: 'spr_ralsei_defeat',
        attackframes: 6, defendframes: 7, mywidth: 52, myheight: 86,
      } : {
        idleSpr: 'spr_ralsei_idle', defendSpr: 'spr_ralsei_defend', hurtSpr: 'spr_ralsei_hurt_fixed', attackreadySpr: 'spr_ralsei_attackready',
        attackSpr: 'spr_ralsei_attack', defeatSpr: 'spr_ralsei_defeat',
        attackframes: 6, defendframes: 7, mywidth: 52, myheight: 86,
      };
    case 'noelle':
      return sideB ? {
        idleSpr: 'spr_noelleb_idle_sideb', defendSpr: 'spr_noelleb_defend_sideb', hurtSpr: 'spr_noelleb_hurt_sideb', attackreadySpr: 'spr_noelleb_spellready',
        attackSpr: 'spr_noelleb_spell', defeatSpr: 'spr_noelleb_defeat',
        attackframes: 6, defendframes: 5, mywidth: 52, myheight: 86,
      } : {
        idleSpr: 'spr_noelleb_idle', defendSpr: 'spr_noelleb_defend', hurtSpr: 'spr_noelleb_hurt', attackreadySpr: 'spr_noelleb_attackready',
        attackSpr: 'spr_noelleb_attack', defeatSpr: 'spr_noelleb_defeat',
        attackframes: 4, defendframes: 0, mywidth: 52, myheight: 86,
      };
    default: return null;
  }
}

// obj_basicattack sprite per character
const HIT = {
  kris: null,
  susie: { sprite: 'spr_attack_mash2', speed: 0.5, maxindex: 4, shake: true },
  ralsei: { sprite: 'spr_attack_slap1', speed: 0.5, maxindex: 4 },
  noelle: { sprite: 'spr_attack_slap2', speed: 0.5, maxindex: 4 },
};

defineObject('obj_heroparent', {
  create(s) {
    s.state = 0;
    s.flash = 0;
    s.becomeflash = 0;
    s.siner = 0;
    s.fsiner = 0;
    s.attacktimer = 0;
    s.acttimer = 0;
    s.attacked = 0;
    s.itemed = 0;
    s.spelltimer = 0;
    s.poisonamount = 0;
    s.poisontimer = 0;
    s.tu = 0;
    s.index = 0;
    s.specdraw = 0;
    s.hurt = 0;
    s.hurttimer = 0;
    s.hurtindex = 0;
    s.defendtimer = 0;
    s.finishattacktimer = 0;
    s.attackspeed = 0.5;
    s.points = 0;
    s.darkentimer = 0;
    s.darkify = 0;
    s.image_xscale = 2;
    s.image_yscale = 2;
    s.image_speed = 0;
  },
  // Called after create with the party member and sprite set.
  setup(s, r, member, sideB) {
    s.member = member;
    s.char = member.id;
    s.myself = member.slot;
    Object.assign(s, heroSprites(member.id, sideB, member.weapon));
    s.thissprite = s.idleSpr;
    s.sprite_index = s.thissprite;
  },
  step(s, r) {
    const m = s.member;
    const B = r.B || { myfight: 0 };
    if (m.hp > 0) {
      if (B.myfight === 3 && m.faceaction === 6 && s.state !== 8) s.state = 6;
      if (s.state === 0 && s.hurt === 0) {
        s.acttimer = 0;
        s.thissprite = s.idleSpr;
        if (m.faceaction === 1) s.thissprite = s.attackreadySpr;
        if (m.faceaction === 3) s.thissprite = s.itemreadySpr;
        if (m.faceaction === 2) s.thissprite = s.spellreadySpr;
        if (m.faceaction === 6) s.thissprite = s.actreadySpr;
        if (m.faceaction === 4) {
          s.thissprite = s.defendSpr;
          s.index = s.defendtimer;
          if (s.defendtimer < s.defendframes) s.defendtimer += 0.5;
        } else {
          s.defendtimer = 0;
          s.index = s.siner / 5;
        }
        s.siner += 1;
      }
      if (s.state === 1 && s.hurt === 0) {
        s.siner += 1;
        if (s.attacked === 0) {
          r.snd.stop('snd_laz_c');
          const ls = r.snd.play('snd_laz_c');
          r.snd.pitch(ls, { kris: 1, ralsei: 1.15, susie: 0.9, noelle: 1.5 }[s.char]);
          if (s.points === 150) {
            r.snd.stop('snd_criticalswing');
            r.snd.play('snd_criticalswing');
            for (let k = 0; k < 3; k++) {
              const a = r.create(s.x + s.mywidth + r.rng.random(50), s.y + 30 + r.rng.random(30), 'obj_afterimage');
              a.sprite_index = 'spr_lightfairy';
              a.image_speed = 0.25;
              a.depth = -20;
              a.image_xscale = 2;
              a.image_yscale = 2;
              a.hspeed = 2 + r.rng.random(4);
              a.friction = -0.25;
            }
          }
          s.attacked = 1;
          s.finishattacktimer = 11;
        }
        s.image_index = s.attacktimer < s.attackframes ? s.attacktimer : s.attackframes;
        s.thissprite = s.attackSpr;
        s.index = s.image_index;
        s.attacktimer += s.attackspeed;
      }
      // casting (MAGIC, and SPARE, which is spell 100)
      if (s.state === 2 && s.hurt === 0) {
        s.siner += 1;
        if (s.itemed === 0) {
          s.itemed = 1;
          s.spelltimer = 16;
        }
        s.image_index = s.attacktimer < s.spellframes && s.spellframes !== 0 ? s.attacktimer : s.spellframes;
        s.thissprite = s.spellSpr;
        s.index = s.image_index;
        s.attacktimer += 0.5;
      }
      // Kaizo: Ralsei's FireShock pose; the spell goes off on its
      // second-to-last frame
      if (s.state === 2.1 && s.hurt === 0) {
        s.siner++;
        const spr = getSprite(s.thissprite);
        const sframes = (spr ? spr.frames : 1) - 1;
        const starget = sframes - 1;
        if (s.attacktimer > starget && s.attacktimer - 0.35 <= starget) {
          if (s.itemed === 0) r.castSpell(m.special, m.slot);
        }
        if (s.attacktimer < sframes && sframes !== 0) s.image_index = s.attacktimer;
        else s.image_index = sframes;
        s.index = s.image_index;
        s.attacktimer += 0.35;
        if (B.myfight !== 4) {
          s.state = 0;
          s.attacktimer = 0;
          m.faceaction = 0;
        }
      }
      // using an ITEM
      if (s.state === 4 && s.hurt === 0) {
        s.siner += 1;
        if (s.itemed === 0) {
          s.itemed = 1;
          s.spelltimer = 16;
        }
        s.image_index = s.attacktimer < s.itemframes ? s.attacktimer : s.itemframes;
        s.index = s.image_index;
        s.thissprite = s.itemSpr;
        s.attacktimer += 0.5;
      }
      // ACT: plays to actframes during the ACT phase, then returns
      if (s.state === 6) {
        if (B.myfight === 3) {
          if (s.acttimer < s.actframes) s.acttimer += 0.5;
        } else {
          s.acttimer += 0.5;
        }
        s.thissprite = s.actSpr;
        s.index = s.acttimer;
        if (s.acttimer >= s.actreturnframes) {
          s.acttimer = 0;
          s.state = 0;
          m.faceaction = 0;
        }
      }
      if (s.hurt === 1) {
        s.hurtindex = Math.min(s.hurttimer / 2, 2);
        if (m.faceaction === 0) m.faceaction = 5;
        if (s.hurttimer > 15) {
          s.hurttimer = 0;
          s.hurt = 0;
          if (m.faceaction === 5) m.faceaction = 0;
        }
        s.hurttimer += 1;
      }
    } else {
      s.hurttimer = 0;
      s.hurt = 0;
      if (s.char === 'kris' || s.char === 'susie') s.defeatSpr = s.fellSpr;
      if (s.char === 'noelle') s.defeatSpr = 'spr_noelleb_swooned';
      s.thissprite = s.defeatSpr;
      s.index = 0;
      s.siner += 1;
    }
    // Everyone is targeted in this fight (scr_randomtarget), so heroes are
    // never darkened; darkentimer only matters when darkify turns off.
    if (s.darkify === 0) {
      if (s.darkentimer > 0) s.darkentimer -= 3;
      s.image_blend = mergeColor(C.white, C.black, s.darkentimer / 30);
    }
    // S.POISON
    if (s.poisonamount > 0) {
      s.poisontimer++;
      if (s.poisontimer >= 10) {
        if (m.hp > 1) {
          m.hp--;
          s.poisonamount--;
        } else {
          s.poisonamount = 0;
        }
        s.poisontimer = 0;
      }
    }
    // state 8: a sprite set from outside (scenes); ends after maxframes
    if (s.state === 8 && s.maxframes) {
      if (s.image_index + s.image_speed >= s.maxframes) {
        s.state = 0;
        s.hurt = 0;
        s.attacktimer = 0;
        s.maxframes = 0;
      }
    }
    if (s.finishattacktimer > 0) {
      s.finishattacktimer--;
      if (s.finishattacktimer === 0) {
        m.faceaction = 0;
        r.heroAttackLands(s);
      }
    }
    if (s.spelltimer > 0) {
      s.spelltimer--;
      if (s.spelltimer === 0) {
        if (s.spellframes > 0) m.faceaction = 0;
        r.castSpell(m.special, m.slot);
        s.state = 0;
        s.attacktimer = 0;
      }
    }
  },
  draw(s, r, g) {
    const m = s.member;
    const scale = 2;
    const kn = r.knight;
    // Frozen solid by the Knight's snow: an obj_frozennpc stands in
    if (kn && kn.k_freeze && kn.k_freeze[m.charId] === 1) {
      if (!s.herofrozen) {
        const fz = r.create(s.x, s.y, 'obj_frozennpc');
        fz.sprite_index = m.charId === 1 ? 'spr_krisb_frozen' : s.hurtSpr;
        fz.depth = s.depth;
        fz.image_index = 0;
        fz.image_xscale = scale;
        fz.image_yscale = scale;
        s.herofrozen = fz;
      }
      return;
    }
    // Side B: GLOOM tints the member blue
    if (r.sideB && kn && kn.k_gloom) {
      s.image_blend = mergeColor('#ffffff', GLOOM_COLOR, Math.min(kn.k_gloom[m.charId] / 150, 0.3));
    }
    if (s.hurt === 1 && s.state !== 8 && m.hp > 0) {
      s.specdraw = 1;
      if (m.faceaction !== 4) {
        drawSprite(g, s.hurtSpr, s.hurtindex, s.x - 20 + s.hurtindex * 10, s.y, scale, scale, 0, s.image_alpha, s.image_blend);
      } else {
        s.thissprite = s.defendSpr;
        s.index = s.defendtimer;
        drawSprite(g, s.defendSpr, s.defendtimer, s.x - 20 + s.hurtindex * 10, s.y, scale, scale, 0, s.image_alpha, s.image_blend);
      }
    }
    if (s.specdraw === 0 && s.state !== 8) {
      s.sprite_index = s.thissprite;
      s.image_index = s.index;
      drawSprite(g, s.thissprite, s.index, s.x, s.y, scale, scale, 0, s.image_alpha, s.image_blend);
      if (s.flash === 1) {
        s.fsiner += 1;
        drawSilhouette(g, s.thissprite, s.index, s.x, s.y, scale, scale, 0, -Math.cos(s.fsiner / 5) * 0.4 + 0.6, '#ffffff');
      }
    }
    if (s.state === 8) {
      drawSprite(g, s.sprite_index, s.image_index, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
    }
    s.specdraw = 0;
    if (s.becomeflash === 0) s.flash = 0;
    s.becomeflash = 0;
  },
});
