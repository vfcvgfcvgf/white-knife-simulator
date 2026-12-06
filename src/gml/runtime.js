// A small GameMaker-style runtime so attack code can be ported from the
// decompiled GML almost line for line.
//
// - Objects are defined once with defineObject(name, { parent, sprite, mask, events })
// - Events receive (self, r): `self` is the instance, `r` is the room.
// - Instances have GameMaker's built-in variables (x, y, speed, direction,
//   hspeed, vspeed, friction, gravity, image_*, sprite_index, mask_index,
//   depth, visible, alarm[]) and behave the same way each frame.
// - Collision uses the sprites' real masks (precise or bounding box), with
//   scale and rotation, like GameMaker's precise collision.

import { getMask, getSprite, drawSprite } from '../core/assets.js';
import * as G from '../core/gml.js';
import { OBJECT_DEPTHS } from './depths.js';

const DEG = Math.PI / 180;
const OBJECTS = new Map();

export function defineObject(name, def = {}) {
  // instance_create uses object_get_depth: the game's own depth table, not
  // inherited from parents. `depth` here overrides it for objects that
  // only exist in the simulator.
  const depth = def.depth ?? OBJECT_DEPTHS[name] ?? 0;
  const obj = { name, parent: def.parent || null, sprite: def.sprite || null, mask: def.mask || null, depth, events: def.events || def };
  OBJECTS.set(name, obj);
  return obj;
}

const isA = (objName, ancestor) => {
  let o = OBJECTS.get(objName);
  while (o) {
    if (o.name === ancestor) return true;
    o = o.parent ? OBJECTS.get(o.parent) : null;
  }
  return false;
};

function findEvent(objName, ev) {
  let o = OBJECTS.get(objName);
  while (o) {
    if (o.events[ev]) return { fn: o.events[ev], owner: o };
    o = o.parent ? OBJECTS.get(o.parent) : null;
  }
  return null;
}

let nextId = 100000;
// Instance ids give same-depth draw order (older first), like GameMaker.
export const newId = () => nextId++;
export const objectDefined = (name) => OBJECTS.has(name);

class Instance {
  constructor(r, objName, x, y) {
    const obj = OBJECTS.get(objName);
    if (!obj) throw new Error(`unknown object ${objName}`);
    this.id = nextId++;
    this.object_index = objName;
    this.room = r;
    this.x = x; this.y = y;
    this.xstart = x; this.ystart = y;
    this.xprevious = x; this.yprevious = y;
    this._hs = 0; this._vs = 0; this._dir = 0;
    this.friction = 0;
    this.gravity = 0;
    this.gravity_direction = 270;
    let spr = null;
    for (let o = obj; o && !spr; o = o.parent ? OBJECTS.get(o.parent) : null) spr = o.sprite;
    let msk = null;
    for (let o = obj; o && !msk; o = o.parent ? OBJECTS.get(o.parent) : null) msk = o.mask;
    this.sprite_index = spr;
    this.mask_index = msk;
    this.image_index = 0;
    this.image_speed = 1;
    this.image_xscale = 1;
    this.image_yscale = 1;
    this.image_angle = 0;
    this.image_blend = '#ffffff';
    this.image_alpha = 1;
    this.depth = obj.depth;
    this.visible = true;
    this.alarm = new Array(12).fill(-1);
    this.dead = false;
  }

  // GameMaker keeps speed/direction and hspeed/vspeed in sync.
  get hspeed() { return this._hs; }
  set hspeed(v) { this._hs = v; this._neg = false; this._syncDir(); }
  get vspeed() { return this._vs; }
  set vspeed(v) { this._vs = v; this._neg = false; this._syncDir(); }
  _syncDir() { if (this._hs !== 0 || this._vs !== 0) this._dir = G.pointDirection(0, 0, this._hs, this._vs); }
  get speed() {
    const s = Math.hypot(this._hs, this._vs);
    // GameMaker allows negative speed (moving backwards along direction).
    return this._neg ? -s : s;
  }
  set speed(v) {
    this._neg = v < 0;
    this._hs = G.lengthdirX(v, this._dir);
    this._vs = G.lengthdirY(v, this._dir);
  }
  get direction() { return this._dir; }
  set direction(d) {
    d = ((d % 360) + 360) % 360;
    const s = this.speed;
    this._dir = d;
    this._hs = G.lengthdirX(s, d);
    this._vs = G.lengthdirY(s, d);
  }

  get image_number() { const s = getSprite(this.sprite_index); return s ? s.frames : 1; }
  get sprite_width() { const s = getSprite(this.sprite_index); return s ? s.w * this.image_xscale : 0; }
  get sprite_height() { const s = getSprite(this.sprite_index); return s ? s.h * this.image_yscale : 0; }
  get sprite_xoffset() { const s = getSprite(this.sprite_index); return s ? s.ox : 0; }
  get sprite_yoffset() { const s = getSprite(this.sprite_index); return s ? s.oy : 0; }
}

export function createRoom(ctx = {}) {
  const r = {
    instances: [],
    pending: [],
    frame: 0,
    ...ctx,

    // instance_create followed by setting variables: `init` is applied
    // after the Create event, like `inst = instance_create(...); inst.v = ...`
    // in GML. `pre` is applied before it (instance_create_depth's depth).
    create(x, y, objName, init, pre) {
      const inst = new Instance(r, objName, x, y);
      if (pre) Object.assign(inst, pre);
      r.instances.push(inst);
      r.fire(inst, 'create');
      if (init && !inst.dead) Object.assign(inst, init);
      return inst;
    },

    destroy(inst) {
      if (!inst || inst.dead) return;
      inst.dead = true;
      r.fire(inst, 'destroy');
      r.fire(inst, 'cleanup');
    },

    // instance_create_depth
    createDepth(x, y, depth, objName, init) {
      return r.create(x, y, objName, init, { depth });
    },

    exists(objName) { return r.instances.some((i) => !i.dead && isA(i.object_index, objName)); },
    find(objName) { return r.instances.find((i) => !i.dead && isA(i.object_index, objName)) || null; },
    all(objName) { return r.instances.filter((i) => !i.dead && isA(i.object_index, objName)); },
    number(objName) { return r.all(objName).length; },
    // GML with(): runs fn for each live instance of the object (and children).
    with(objName, fn) { for (const i of r.all(objName)) fn(i); },

    fire(inst, ev, ...args) {
      const e = findEvent(inst.object_index, ev);
      if (e) e.fn(inst, r, ...args);
    },
    // event_inherited(): call the parent object's version of the event.
    inherited(inst, ev, from) {
      const owner = from || OBJECTS.get(inst.object_index);
      let p = owner.parent ? OBJECTS.get(owner.parent) : null;
      while (p) {
        if (p.events[ev]) return p.events[ev](inst, r);
        p = p.parent ? OBJECTS.get(p.parent) : null;
      }
      return undefined;
    },
    user(inst, n) { r.fire(inst, `user${n}`); },

    // One frame of the GameMaker event order:
    // begin step -> alarms -> step -> motion -> end step -> animation.
    step() {
      r.frame++;
      let list = r.instances.slice();
      for (const i of list) if (!i.dead) r.fire(i, 'beginStep');
      for (const i of list) {
        if (i.dead) continue;
        for (let a = 0; a < 12; a++) {
          if (i.alarm[a] > 0) {
            i.alarm[a]--;
            if (i.alarm[a] === 0) { i.alarm[a] = -1; r.fire(i, `alarm${a}`); }
          }
        }
      }
      for (const i of list) if (!i.dead) { i.xprevious = i.x; i.yprevious = i.y; r.fire(i, 'step'); }
      // Instances made during the Step events skip their own Step this
      // frame but take part in everything after it (motion, collisions,
      // End Step), as in GameMaker.
      list = r.instances.slice();
      for (const i of list) {
        if (i.dead) continue;
        // Built-in motion: friction, gravity, then move.
        if (i.friction !== 0) {
          const s = i.speed;
          if (s !== 0) {
            const ns = s > 0 ? Math.max(0, s - i.friction) : Math.min(0, s + i.friction);
            i.speed = ns;
          }
        }
        if (i.gravity !== 0) {
          i._hs += G.lengthdirX(i.gravity, i.gravity_direction);
          i._vs += G.lengthdirY(i.gravity, i.gravity_direction);
          i._syncDir();
        }
        i.x += i._hs;
        i.y += i._vs;
      }
      if (r.afterMotion) r.afterMotion();
      for (const i of list) if (!i.dead) r.fire(i, 'endStep');
      // Animation: image_index wraps around like GameMaker's.
      for (const i of list) {
        if (i.dead || !i.image_speed) continue;
        i.image_index += i.image_speed;
        const n = i.image_number;
        // The Animation End event (Other_7) fires once the index wraps.
        if (i.image_index >= n) { i.image_index -= n; r.fire(i, 'animationEnd'); }
        else if (i.image_index < 0) { i.image_index += n; r.fire(i, 'animationEnd'); }
      }
      r.instances = r.instances.filter((i) => !i.dead);
    },

    // Things drawn by the battle itself but sorted with the instances
    // (the box, the SOUL): { id, depth, draw(g) }.
    extras: [],

    // The view: battle coordinates are room coordinates minus the battle
    // camera position; obj_shake moves this offset.
    camera: { x: 0, y: 0 },

    // Draw by depth (higher depth first), like GameMaker. Everything is
    // drawn through the view, so a screen shake moves it all.
    draw(g) {
      const list = r.instances.filter((i) => !i.dead && i.visible);
      for (const e of r.extras) if (e.visible !== false) list.push(e);
      list.sort((a, b) => (b.depth - a.depth) || (a.id - b.id));
      r.g2d = g;
      g.save();
      g.translate(-r.camera.x, -r.camera.y);
      for (const i of list) {
        if (i.dead) continue;
        if (!i.object_index) { i.draw(g); continue; }
        const e = findEvent(i.object_index, 'draw');
        if (e) e.fn(i, r, g);
        else r.drawSelf(i);
      }
      // Draw End, after every Draw event
      for (const i of list) {
        if (i.dead || !i.object_index) continue;
        const e = findEvent(i.object_index, 'drawEnd');
        if (e) e.fn(i, r, g);
      }
      g.restore();
      // Draw GUI (screen space, over everything)
      for (const i of list) {
        if (i.dead || !i.object_index) continue;
        const e = findEvent(i.object_index, 'drawGui');
        if (e) e.fn(i, r, g);
      }
    },

    // event_perform(ev_draw, ev_draw_normal): the Draw event, or draw_self
    performDraw(i) {
      if (i.dead) return;
      const e = findEvent(i.object_index, 'draw');
      if (e) e.fn(i, r, r.g2d);
      else r.drawSelf(i);
    },

    drawSelf(i, ox = 0, oy = 0) {
      if (!i.sprite_index) return;
      drawSprite(r.g2d, i.sprite_index, i.image_index, i.x + ox, i.y + oy, i.image_xscale, i.image_yscale, i.image_angle, i.image_alpha, i.image_blend);
    },

    // Destroy every instance of the object (and children).
    destroyAll(objName) { for (const i of r.all(objName)) r.destroy(i); },
    clear() { for (const i of r.instances) r.destroy(i); r.instances = []; },
  };
  return r;
}

// ---------------------------------------------------------------------------
// Collision

// World-space bounding box of an instance's mask (scaled and rotated).
export function instanceBox(i) {
  const name = i.mask_index || i.sprite_index;
  const m = name && getMask(name);
  if (!m) return null;
  const [l, t, rr, b] = m.bbox;
  const pts = [[l, t], [rr + 1, t], [rr + 1, b + 1], [l, b + 1]];
  const a = i.image_angle * DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  let x1 = Infinity; let y1 = Infinity; let x2 = -Infinity; let y2 = -Infinity;
  for (const [px, py] of pts) {
    const lx = (px - m.ox) * i.image_xscale;
    const ly = (py - m.oy) * i.image_yscale;
    const wx = i.x + lx * c + ly * s;
    const wy = i.y - lx * s + ly * c;
    if (wx < x1) x1 = wx; if (wx > x2) x2 = wx;
    if (wy < y1) y1 = wy; if (wy > y2) y2 = wy;
  }
  return { x1, y1, x2, y2 };
}

// Is the world point inside the instance's mask?
export function maskPoint(i, wx, wy) {
  const name = i.mask_index || i.sprite_index;
  const m = name && getMask(name);
  if (!m || i.image_xscale === 0 || i.image_yscale === 0) return false;
  const a = i.image_angle * DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const dx = wx - i.x;
  const dy = wy - i.y;
  const lx = (dx * c - dy * s) / i.image_xscale + m.ox;
  const ly = (dx * s + dy * c) / i.image_yscale + m.oy;
  const px = Math.floor(lx);
  const py = Math.floor(ly);
  const [bl, bt, br, bb] = m.bbox;
  if (px < bl || py < bt || px > br || py > bb) return false;
  if (m.mode !== 'precise') return true;
  const frames = m.frames;
  const f = frames.length > 1 ? ((Math.floor(i.image_index) % frames.length) + frames.length) % frames.length : 0;
  // Masks are stored at full sprite size, or bbox-sized for some sprites.
  const mx = m.mw === m.w ? px : px - bl;
  const my = m.mh === m.h ? py : py - bt;
  if (mx < 0 || my < 0 || mx >= m.mw || my >= m.mh) return false;
  return frames[f][my * m.mw + mx] === 1;
}

// collision_rectangle(x1, y1, x2, y2, inst, precise)
export function collisionRect(i, x1, y1, x2, y2) {
  const b = instanceBox(i);
  if (!b) return false;
  const ax = Math.max(x1, b.x1);
  const ay = Math.max(y1, b.y1);
  const bx = Math.min(x2, b.x2);
  const by = Math.min(y2, b.y2);
  if (ax > bx || ay > by) return false;
  for (let y = Math.floor(ay); y <= by; y++) {
    for (let x = Math.floor(ax); x <= bx; x++) {
      if (x + 0.5 < x1 || x + 0.5 > x2 + 1 || y + 0.5 < y1 || y + 0.5 > y2 + 1) continue;
      if (maskPoint(i, x + 0.5, y + 0.5)) return true;
    }
  }
  return false;
}

// collision_point(x, y, inst, precise)
export const collisionPoint = (i, x, y) => maskPoint(i, x, y);

// collision_circle(x, y, r, inst, precise)
export function collisionCircle(i, cx, cy, rad) {
  for (let y = Math.floor(cy - rad); y <= cy + rad; y++) {
    for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > rad * rad) continue;
      if (maskPoint(i, x + 0.5, y + 0.5)) return true;
    }
  }
  return false;
}

// Two instances' masks overlap (place_meeting / collision event).
export function instancesCollide(a, b) {
  const A = instanceBox(a);
  const B = instanceBox(b);
  if (!A || !B) return false;
  const x1 = Math.max(A.x1, B.x1);
  const y1 = Math.max(A.y1, B.y1);
  const x2 = Math.min(A.x2, B.x2);
  const y2 = Math.min(A.y2, B.y2);
  if (x1 >= x2 || y1 >= y2) return false;
  for (let y = Math.floor(y1); y < y2; y++) {
    for (let x = Math.floor(x1); x < x2; x++) {
      if (maskPoint(a, x + 0.5, y + 0.5) && maskPoint(b, x + 0.5, y + 0.5)) return true;
    }
  }
  return false;
}

export { isA };
