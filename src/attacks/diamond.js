// Diamond Storm (attackChoice 12): obj_dbulletcontroller type 152
// ("diagonal bullets", obj_diagonal_bullet_manager) with type 151 (tracking
// swords, variant 7). Diagonal walls of small diamonds sweep across the
// box, faster and faster, while swords track the SOUL.
// Ported from the Kaizo Roaring Knight v3.0 code.

import { defineObject } from '../gml/runtime.js';
import { bulletInit, bulletInherit } from '../gml/base.js';
import { registerControllerType } from '../gml/controller.js';
import { approach, lerp, clamp } from '../core/gml.js';

// --- controller type 152 -------------------------------------------------------------
registerControllerType(152, (s, r) => {
  if (!s.made) {
    s.damage = 103;
    const gt = r.find('obj_growtangle');
    const m = r.create(gt.x, r.camera.y, 'obj_diagonal_bullet_manager');
    bulletInherit(s, m);
    s.damage = 103;
    m.difficulty = s.difficulty;
    s.made = true;
  }
});

// --- obj_diagonal_bullet_manager ---------------------------------------------------------
defineObject('obj_diagonal_bullet_manager', {
  parent: 'obj_regularbullet',
  create(s) {
    s.timer = 0;
    s.con = 0;
    s.damage = 1;
    s.grazepoint = 2;
    s.timepoints = 2;
    s.inv = 0;
    s.target = 4;
    s.grazed = 0;
    s.grazetimer = 0;
    s.creatorid = -1;
    s.creator = -1;
    s.element = 5;
    s.rate = 44;
    s.verticalspeed = 6;
    s.horizontalspeed = -5;
    s.gapsize = 56;
    s.bulletcount = 24;
    s.timer = s.rate - 1;
    s.stoptime = 0;
    s.rownum = 0;
    s.visible = true;
  },
  step(s, r) {
    s.timer++;
    s.damage = 103;
    if (s.timer === s.rate) {
      s.timer = 0;
      const gt = r.find('obj_growtangle');
      const vsp = r.rng.choose(s.verticalspeed, s.verticalspeed * -1);
      let hsp = s.horizontalspeed;
      let xoff = 6;
      let xx = 300;
      // Side B: every other wall comes from the left
      if (r.sideB && s.rownum % 2 === 1) {
        xx = -300;
        hsp = -s.horizontalspeed;
      }
      for (let i = 0; i < s.bulletcount; i++) {
        const b = r.create(gt.x + xx, gt.y - 100 + s.gapsize * i, 'obj_diagonal_bullet');
        b.hspeed = hsp;
        b.vspeed = vsp;
        s.damage = 103;
        if (r.sideB) {
          b.x += xoff;
          xoff = -xoff;
        }
        // falling walls start above the box
        if (vsp > 0) {
          b.y = b.y - s.bulletcount * s.gapsize + 300;
          b.x += xoff * 2;
        }
      }
      s.rate -= 4;
      if (s.rate < 8) {
        s.stoptime = 1;
        s.rate = 8;
      }
      s.rownum++;
    }
    // the walls slow to a stop sideways at the end
    if (s.stoptime) {
      s.horizontalspeed = approach(s.horizontalspeed, 0, 0.05);
      r.with('obj_diagonal_bullet', (b) => { b.hspeed = approach(b.hspeed, 0, 0.05); });
    }
  },
  draw() {},
});

// --- obj_diagonal_bullet: one diamond, fading in near the box -------------------------------
defineObject('obj_diagonal_bullet', {
  parent: 'obj_regularbullet',
  sprite: 'spr_smallbullet',
  create(s) {
    s.timer = 0;
    s.con = 0;
    s.image_alpha = 0;
    bulletInit(s);
    s.destroyonhit = 0;
  },
  step(s, r) {
    s.timer++;
    s.damage = 103;
    const gt = r.find('obj_growtangle');
    if (gt) {
      const a = clamp(Math.abs(s.x - gt.x) / 300, 0, 1);
      const maxalpha = lerp(1.3, 0, a);
      s.image_alpha = lerp(maxalpha, 0, Math.abs(s.y - gt.y) / 200);
    }
    if (s.timer > 180) r.destroy(s);
  },
  draw(s, r) { r.drawSelf(s); },
});
