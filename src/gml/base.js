// Base objects shared by every attack.
import { defineObject } from './runtime.js';
import { drawSprite, getSprite } from '../core/assets.js';
import { movetowards } from './helpers.js';
import { clamp } from '../core/gml.js';

// scr_bullet_init defaults
export function bulletInit(s) {
  s.grazed = 0;
  s.grazetimer = 0;
  s.destroyonhit = 1;
  s.target = 0;
  s.inv = 60;
  s.damage = 10;
  s.element = 0;
  s.grazepoints = 1;
  s.timepoints = 1;
  s.active = 1;
  s.updateimageangle = 0;
}

// scr_precise_hit(size): Kaizo's small hitbox check around the SOUL's centre.
export function preciseHit(r, self, size = 3, circle = false) {
  const h = size / 2;
  const hx = r.heart.x + 10;
  const hy = r.heart.y + 10;
  if (h <= 0) return r.collisionPoint(self, hx, hy);
  if (circle) return r.collisionCircle(self, hx, hy, h);
  return r.collisionRect(self, hx - h, hy - h, hx + h, hy + h);
}

defineObject('obj_bulletparent', {});

// obj_collidebullet: the SOUL touching it calls user event 5.
defineObject('obj_collidebullet', {
  parent: 'obj_bulletparent',
  user5(s, r) {
    if (s.active === 1) {
      if (s.target !== 3) r.scrDamage(s);
      else r.scrDamageAll(s);
      if (s.destroyonhit === 1) r.destroy(s);
    }
  },
});

defineObject('obj_regularbullet', {
  parent: 'obj_collidebullet',
  create(s, r) {
    bulletInit(s);
    if (!r.exists('obj_heart')) r.destroy(s);
    s.spin = 0;
    s.spinspeed = 0;
    s.image_alpha = 1;
    s.wall_destroy = 1;
    s.bottomfade = 0;
  },
  step(s, r) {
    const vx = r.camera.x; const vy = r.camera.y;
    if (s.wall_destroy === 1 && (s.x < vx - 80 || s.x > vx + 760 || s.y < vy - 80 || s.y > vy + 580)) { r.destroy(s); return; }
    if (s.updateimageangle === 1) s.image_angle = s.direction;
    if (s.spin === 1) s.image_angle += s.spinspeed;
    if (s.bottomfade !== 0 && s.y > s.bottomfade) s.image_alpha *= 0.8;
  },
});

// obj_afterimage: fades out by fadeSpeed each frame.
defineObject('obj_afterimage', {
  create(s) { s.fadeSpeed = 0.04; },
  step(s, r) {
    s.image_alpha -= s.fadeSpeed;
    if (s.image_alpha < 0) r.destroy(s);
  },
});

// obj_afterimage_blend: same, drawn with a blend mode (1 = additive).
defineObject('obj_afterimage_blend', {
  parent: 'obj_afterimage',
  create(s) { s.blendmode = 1; s.fadeSpeed = 0.04; },
  draw(s, r, g) {
    g.save();
    if (s.blendmode === 1) g.globalCompositeOperation = 'lighter';
    r.drawSelf(s);
    g.restore();
  },
});

// scr_afterimage / scr_custom_afterimage
export function afterimage(r, s, obj = 'obj_afterimage', depthOffset = 0) {
  return r.create(s.x, s.y, obj, {
    sprite_index: s.sprite_index,
    image_index: s.image_index,
    image_blend: s.image_blend,
    image_speed: 0,
    depth: s.depth + depthOffset,
    image_xscale: s.image_xscale,
    image_yscale: s.image_yscale,
    image_angle: s.image_angle,
  });
}

// obj_heart_follower: a point that trails the SOUL (stars aim at it).
defineObject('obj_heart_follower', {
  parent: 'obj_bulletparent',
  sprite: 'spr_hiddenheart',
  create(s, r) { s.depth = r.heart.depth - 5; s.smoothing = 0.125; s.max_speed = 4; s.visible = false; },
  step(s, r) {
    const t = r.heart;
    s.x = movetowards(s.x, t.x, clamp(Math.abs(t.x - s.x) * s.smoothing, 1, s.max_speed));
    s.y = movetowards(s.y, t.y, clamp(Math.abs(t.y - s.y) * s.smoothing, 1, s.max_speed));
  },
});

// scr_draw_beam_color(x, y, length, width, dir, col1, col2, alpha):
// a triangle from (x, y) out to `length`, `width` degrees wide, fading from
// col1 at the tip to col2 at the far end.
export function drawBeam(g, x, y, length, width, dir, col1, col2, alpha) {
  const p1 = [x + length * Math.cos(((dir + width / 2) * Math.PI) / 180), y - length * Math.sin(((dir + width / 2) * Math.PI) / 180)];
  const p2 = [x + length * Math.cos(((dir - width / 2) * Math.PI) / 180), y - length * Math.sin(((dir - width / 2) * Math.PI) / 180)];
  const mx = (p1[0] + p2[0]) / 2;
  const my = (p1[1] + p2[1]) / 2;
  const grad = g.createLinearGradient(x, y, mx, my);
  grad.addColorStop(0, col1);
  grad.addColorStop(1, col2);
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(p1[0], p1[1]);
  g.lineTo(p2[0], p2[1]);
  g.closePath();
  g.fill();
  g.restore();
}

// scr_draw_outline(size, colour, alpha): the sprite drawn 4 times offset,
// as a solid colour silhouette (gpu fog).
export function drawOutline(r, s, size, color, alpha) {
  let xa = size; let xb = 0; let ya = 0; let yb = size;
  if (s.image_angle % 90 !== 0) {
    const d = (s.image_angle * Math.PI) / 180;
    xa = size * Math.cos(d);
    xb = size * Math.cos(d + Math.PI / 2);
    ya = -size * Math.sin(d + Math.PI / 2);
    yb = -size * Math.sin(d);
  }
  const g = r.g2d;
  for (const [dx, dy] of [[xa, ya], [-xa, -ya], [xb, yb], [-xb, -yb]]) {
    drawSilhouette(g, s.sprite_index, s.image_index, s.x + dx, s.y + dy, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha * alpha, color);
  }
}

// Draw a sprite as a flat colour (GameMaker gpu_set_fog).
const silCache = new Map();
export function drawSilhouette(g, name, frame, x, y, xs, ys, angle, alpha, color) {
  const sp = getSprite(name);
  if (!sp || !(alpha > 0)) return;
  if (alpha > 1) alpha = 1;
  const key = `${name}|${color}`;
  let canvas = silCache.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = sp.img.width;
    canvas.height = sp.img.height;
    const cg = canvas.getContext('2d');
    cg.drawImage(sp.img, 0, 0);
    cg.globalCompositeOperation = 'source-in';
    cg.fillStyle = color;
    cg.fillRect(0, 0, canvas.width, canvas.height);
    silCache.set(key, canvas);
  }
  const f = ((Math.floor(frame) % sp.frames) + sp.frames) % sp.frames;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  if (angle) g.rotate((-angle * Math.PI) / 180);
  g.scale(xs, ys);
  g.drawImage(canvas, f * sp.w, 0, sp.w, sp.h, -sp.ox, -sp.oy, sp.w, sp.h);
  g.restore();
}

export { drawSprite };

// --- Generic helpers used by many attacks ------------------------------------
import { easeIn as _easeIn, easeOut as _easeOut } from './helpers.js';

function easeInOut(t, type) {
  // scr_ease_inout: ease in for the first half, out for the second
  if (t < 0.5) return _easeIn(t * 2, type) / 2;
  return 0.5 + _easeOut(t * 2 - 1, type) / 2;
}

// obj_lerpvar (scr_lerpvar / scr_lerpvar_instance): moves one variable of
// `target` from a to b over `time` frames.
defineObject('obj_lerpvar', {
  create(s) {
    s.varname = 'variable';
    s.pointa = 0;
    s.pointb = 0;
    s.time = 0;
    s.maxtime = 30;
    s.target = null;
    s.init = 0;
    s.easetype = 0;
    s.easeinout = 'out';
    s.visible = false;
  },
  step(s, r) {
    const t = s.target;
    if (t && !t.dead) {
      if (s.init === 0) {
        if (typeof s.pointa === 'string') s.pointa = t[s.varname];
        s.init = 1;
      }
      s.time++;
      const k = s.time / s.maxtime;
      let v;
      if (s.easetype === 0) v = s.pointa + (s.pointb - s.pointa) * k;
      else if (s.easeinout === 'out') v = s.pointa + (s.pointb - s.pointa) * _easeOut(k, s.easetype);
      else if (s.easeinout === 'in') v = s.pointa + (s.pointb - s.pointa) * _easeIn(k, s.easetype);
      else v = s.pointa + (s.pointb - s.pointa) * easeInOut(k, s.easetype);
      t[s.varname] = v;
      if (s.time >= s.maxtime) r.destroy(s);
    } else r.destroy(s);
  },
});

export function lerpvar(r, target, varname, a, b, time, easetype = 0, easeinout = 'out') {
  return r.create(0, 0, 'obj_lerpvar', { target, varname, pointa: a, pointb: b, maxtime: time, easetype, easeinout });
}

// obj_marker (scr_marker / scr_dark_marker): just draws its sprite.
defineObject('obj_marker', {});
export function darkMarker(r, x, y, sprite) {
  return r.create(x, y, 'obj_marker', { sprite_index: sprite, image_speed: 0, image_xscale: 2, image_yscale: 2 });
}

// obj_doom (scr_doom): destroys `target` after `time` frames.
defineObject('obj_doom', {
  create(s) { s.visible = false; },
  alarm0(s, r) {
    if (s.target) r.destroy(s.target);
    r.destroy(s);
  },
});
export function doom(r, target, time) {
  const d = r.createDepth(0, 0, 0, 'obj_doom', { target });
  d.alarm[0] = time;
  return d;
}

// obj_afterimage_grow (scr_afterimage_grow)
defineObject('obj_afterimage_grow', {
  // target: -4 (noone) by default, -1 for "none" in some attacks, or an instance
  create(s) { s.xrate = 0.2; s.yrate = 0.2; s.fade = 0.1; s.target = -4; s.destroytime = -1; },
  step(s, r) {
    if (s.target && typeof s.target === 'object' && !s.target.dead) { s.x = s.target.x; s.y = s.target.y; }
    s.image_alpha -= s.fade;
    s.image_xscale += s.xrate;
    s.image_yscale += s.yrate;
    if (s.image_alpha < 0) { r.destroy(s); return; }
    if (s.destroytime > -1) s.destroytime--;
    if (s.destroytime === 0) r.destroy(s);
  },
});
export function afterimageGrow(r, s) {
  return r.create(s.x, s.y, 'obj_afterimage_grow', {
    sprite_index: s.sprite_index, image_index: s.image_index, image_blend: s.image_blend, image_speed: 0,
    depth: s.depth, image_xscale: s.image_xscale, image_yscale: s.image_yscale, image_angle: s.image_angle,
  });
}

// GML truthiness: a number counts as true when it is above 0.5 (so an
// unset alarm, -1, is false).
export const gmTrue = (v) => (typeof v === 'number' ? v > 0.5 : !!v);

// obj_script_delayed (scr_script_delayed): runs fn(target) after `delay`
// frames, from its Alarm 0.
defineObject('obj_script_delayed', {
  create(s) { s.fn = null; s.target = null; s.visible = false; },
  alarm0(s, r) {
    if (s.target && !s.target.dead && s.fn) s.fn(s.target);
    r.destroy(s);
  },
});
// scr_script_repeat(script, max_time, rate, ...): runs fn on target right
// away, then every `rate` frames while fewer than max_time frames have gone.
defineObject('obj_script_repeat', {
  create(s) { s.fn = null; s.target = null; s.visible = false; s.rate = 1; s.max_time = 0; s.timer = 999; s.totaltimer = 0; },
  step(s, r) {
    if (s.max_time === -1) s.totaltimer = -10;
    s.timer++;
    if (s.timer >= s.rate) {
      if (s.target && !s.target.dead && s.totaltimer < s.max_time) {
        s.fn(s.target);
        s.timer = 0;
      } else {
        r.destroy(s);
        return;
      }
    }
    s.totaltimer++;
  },
});
export function scriptRepeat(r, target, maxTime, rate, fn) {
  return r.create(0, 0, 'obj_script_repeat', { target, fn, max_time: maxTime, rate });
}

// obj_shakeobj (scr_shakeobj): shakes target's x side to side, 10px
// shrinking by 2 a frame.
defineObject('obj_shakeobj', {
  create(s) {
    s.visible = false;
    s.active = 0;
    s.target = null;
    s.shakeamt = 10;
    s.shakereduct = 2;
    s.on = 1;
  },
  step(s, r) {
    if (!s.active || !s.target || s.target.dead) { r.destroy(s); return; }
    s.shakeamt -= s.shakereduct;
    s.on *= -1;
    s.target.x = s.nowx + s.shakeamt * s.on;
    if (s.shakeamt <= 0) r.destroy(s);
  },
});
// scr_shakeobj (10, -2 a frame) / scr_minishakeobj (shakeObj(r, t, 4, 1))
export function shakeObj(r, target, amt = 10, reduct = 2) {
  const o = r.create(target.x, target.y, 'obj_shakeobj');
  o.shakeamt = amt;
  o.shakereduct = reduct;
  o.target = target;
  o.active = 1;
  o.nowx = target.x;
  o.nowy = target.y;
  return o;
}

export function scriptDelayed(r, target, delay, fn) {
  const d = r.create(0, 0, 'obj_script_delayed');
  d.target = target;
  d.fn = fn;
  d.alarm[0] = delay;
  return d;
}

// scr_get_box(n): 0 = right edge, 1 = top, 2 = left edge, 3 = bottom,
// 4 = centre x, 5 = centre y (0 and 2 are named the other way round in the
// game, kept as is).
export function getBox(r, n) {
  const gt = r.find('obj_growtangle');
  if (!gt) return 0;
  switch (n) {
    case 0: return gt.x + gt.sprite_width * 0.5;
    case 1: return gt.y - gt.sprite_height * 0.5;
    case 2: return gt.x - gt.sprite_width * 0.5;
    case 3: return gt.y + gt.sprite_height * 0.5;
    case 4: return gt.x;
    case 5: return gt.y;
    default: return 0;
  }
}

// scr_bullet_inherit
export function bulletInherit(src, dst) {
  if (src.damage !== -1) dst.damage = src.damage;
  if (src.grazepoints !== -1) dst.grazepoints = src.grazepoints;
  if (src.timepoints !== -1) dst.timepoints = src.timepoints;
  if (src.inv !== -1) dst.inv = src.inv;
  if (src.target !== -1) dst.target = src.target;
  if (src.grazed !== -1) dst.grazed = 0;
  if (src.grazetimer !== -1) dst.grazetimer = 0;
  if (src.object_index === 'obj_dbulletcontroller') {
    dst.creatorid = src.creatorid;
    dst.creator = src.creator;
  }
  dst.element = src.element;
}
