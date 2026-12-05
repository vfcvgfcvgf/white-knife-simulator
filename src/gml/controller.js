// obj_dbulletcontroller: the per-attack bullet controller. Each attack
// registers the code for its `type`; this file holds the shared Create and
// the start of Step that runs before the type-specific code.
import { defineObject } from './runtime.js';

const TYPES = new Map();
export function registerControllerType(type, fn) { TYPES.set(type, fn); }
export const hasControllerType = (type) => TYPES.has(type);

defineObject('obj_bulletgenparent', {});

defineObject('obj_dbulletcontroller', {
  parent: 'obj_bulletgenparent',
  create(s, r) {
    s.type = 1;
    s.btimer = 99;
    s.timermax = 12;
    s.damage = -1;
    s.grazepoints = -1;
    s.timepoints = -1;
    s.inv = -1;
    s.grazed = -1;
    s.grazetimer = -1;
    s.element = 'none';
    s.target = -1;
    s.ratio = 1;
    s.side = 1;
    s.difficulty = 0;
    s.made = 0;
    s.special = 0;
    s.init = 0;
    s.visible = false;
  },
  step(s, r) {
    if (s.init === 0) {
      const b = r.box;
      s.miny = b.y - b.sprite_height / 2;
      s.maxy = b.y + b.sprite_height / 2;
      s.minx = b.x - b.sprite_width / 2;
      s.maxx = b.x + b.sprite_width / 2;
      s.init = 1;
    }
    s.btimer += 1;
    const fn = TYPES.get(s.type);
    if (fn) fn(s, r);
  },
});

// scr_bulletspawner: create a controller from the Knight, with the Knight's
// default damage (monster AT * 5).
export function bulletSpawner(r, x, y, attackAt, creatorid = r.knight) {
  return r.create(x, y, 'obj_dbulletcontroller', { target: 3, damage: attackAt * 5, creator: 0, creatorid });
}
