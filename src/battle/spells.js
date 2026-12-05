// The spell effects the party can cast on the Knight: Heal Prayer /
// UltraHeal (obj_healanim), Rude Buster (obj_rudebuster_anim + bolt),
// IceShock (obj_icespell + hexagons), SleepMist (obj_spell_mist), and the
// failed PACIFY / SPARE flash (obj_pacifyspell). Plus obj_oflash, the white
// flash anything gets when it's hit by a spell.
//
// The battle scene provides r.damageEnemy(caster, damage) (scr_damage_enemy)
// and r.knight (global.monsterinstance[0]).
import { defineObject } from '../gml/runtime.js';
import { drawSprite, getSprite } from '../core/assets.js';
import { drawSilhouette, afterimage, lerpvar, doom } from '../gml/base.js';
import { pointDirection, pointDistance, angleDifference, gmlRound } from '../core/gml.js';
import { mergeColor } from '../gml/helpers.js';

// scr_oflash: a fading white copy of the target, one frame above it.
export function oflash(r, target, follow = false) {
  return r.createDepth(target.x, target.y, target.depth - 1, 'obj_oflash', {
    image_xscale: target.image_xscale,
    image_yscale: target.image_yscale,
    image_speed: 0,
    image_index: target.image_index,
    sprite_index: target.sprite_index,
    target,
    follow,
  });
}
defineObject('obj_oflash', {
  create(s) {
    s.flashspeed = 1;
    s.siner = 0;
    s.target = null;
    s.image_speed = 0;
    s.flashcolor = '#ffffff';
    s.follow = false;
  },
  draw(s, r, g) {
    const t = s.target;
    if (t && !t.dead) {
      s.image_index = t.image_index;
      s.sprite_index = t.sprite_index;
      if (s.follow) { s.x = t.x; s.y = t.y; }
    }
    s.siner += s.flashspeed;
    drawSilhouette(g, s.sprite_index, s.image_index, s.x, s.y, s.image_xscale, s.image_yscale, 0, Math.sin(s.siner / 3), s.flashcolor);
    if (s.siner > 4 && Math.sin(s.siner / 3) < 0) r.destroy(s);
  },
});

// obj_healanim: green sparkles rising off a healed hero.
defineObject('obj_healanim', {
  sprite: 'spr_sparestar_anim',
  create(s) {
    s.target = null;
    s.starcount = 0;
    s.t = 0;
    s.star = [];
    s.particlesprite = 'spr_sparestar_anim';
    s.particlecolor = '#00ff00';
    s.visible = false;
  },
  step(s, r) {
    s.t += 1;
    const tg = s.target;
    if (tg && !tg.dead) {
      if (s.t === 1) {
        s.x = tg.x;
        s.y = tg.y;
        s.image_xscale = tg.image_xscale;
        s.image_yscale = tg.image_yscale;
        s.sprite_index = tg.sprite_index;
        s.sw = s.sprite_width;
        s.sh = s.sprite_height;
        // heroes use their own size (Noelle isn't in this check)
        if (tg.char === 'kris' || tg.char === 'susie' || tg.char === 'ralsei') {
          s.sw = tg.mywidth;
          s.sh = tg.myheight;
        }
        oflash(r, tg);
      }
      if (s.t >= 1 && s.t <= 5) {
        for (let i = 0; i < 2; i++) {
          const st = r.create(s.x + r.rng.random(s.sw), s.y + r.rng.random(s.sh), 'obj_marker');
          st.image_angle = r.rng.random(360);
          st.depth = -10;
          st.image_xscale = 2;
          st.image_yscale = 2;
          st.image_alpha = 2;
          st.image_speed = 0.25;
          st.hspeed = 2 - r.rng.random(2);
          st.vspeed = -3 - r.rng.random(2);
          st.friction = 0.2;
          st.sprite_index = s.particlesprite;
          st.image_blend = s.particlecolor;
          s.star[s.starcount++] = st;
        }
      }
      if (s.t >= 5 && s.t <= 30) {
        for (const st of s.star) {
          if (st.dead) continue;
          st.image_angle -= 10;
          st.image_alpha -= 0.1;
          if (st.image_alpha <= 0) r.destroy(st);
        }
        if (s.t >= 30) r.destroy(s);
      }
    } else {
      for (const st of s.star) r.destroy(st);
      r.destroy(s);
    }
  },
});

// obj_rudebuster_anim: Susie's swing. Susie hides while it plays; on frame
// 10 the bolt flies.
defineObject('obj_rudebuster_anim', {
  sprite: 'spr_susie_rudebuster',
  create(s, r) {
    s.t = 0;
    s.image_speed = 0;
    s.target = null;
    s.image_xscale = 2;
    s.image_yscale = 2;
    s.damage = 1;
    s.caster = 0;
    s.star = 0;
    s.red = 0;
    const sus = r.heroes.find((h) => h.char === 'susie');
    if (sus) {
      // Side B's serious Susie (encounter 115)
      if (sus.idleSpr === 'spr_susieb_idle_serious') s.sprite_index = 'spr_susie_rudebuster_unhappy';
      s.depth = sus.depth;
      sus.visible = false;
    }
  },
  step(s, r) {
    s.image_index = s.t / 2;
    if (s.t >= 28) {
      for (const h of r.heroes) if (h.char === 'susie') h.visible = true;
      r.destroy(s);
    }
    if (s.target && !s.target.dead) {
      if (s.t === 10) {
        r.snd.play('snd_rudebuster_swing');
        r.create(s.x + 40, s.y + 30, 'obj_rudebuster_bolt', {
          caster: s.caster, target: s.target, damage: s.damage, star: s.star, red: s.red,
        });
      }
    }
    s.t += 1;
  },
});

// obj_rudebuster_bolt: homes in on the enemy. Pressing Z while it flies
// adds damage, more the closer to the impact (up to +30).
defineObject('obj_rudebuster_bolt', {
  sprite: 'spr_rudebuster_beam',
  create(s) {
    s.target = null;
    s.damage = 1;
    s.star = 0;
    s.caster = 0;
    s.image_alpha = 0;
    s.image_xscale = 2;
    s.image_yscale = 2;
    s.image_speed = 1;
    s.t = 0;
    s.explode = 0;
    s.maxaft = 0;
    s.aft = [];
    s.burst = [];
    s.bolt_timer = 0;
    s.chosen_bolt = 0;
    s.final_bolt = 0;
    s.lockdamage = false;
    s.red = 0;
  },
  step(s, r) {
    if (s.image_alpha < 1) s.image_alpha += 0.25;
    else s.image_alpha = 1;
    if (s.t === 0) {
      s.targetx = r.knight.monsterx;
      s.targety = r.knight.monstery;
      s.cx = s.targetx;
      s.cy = s.targety;
      s.direction = pointDirection(s.x, s.y, s.cx, s.cy) - 20;
      s.speed = 24;
      s.friction = -1.5;
      s.image_angle = s.direction;
    }
    if (s.t >= 1 && s.explode === 0) {
      s.bolt_timer += 1;
      if (r.input.pressed.confirm && s.bolt_timer >= 4 && s.chosen_bolt === 0 && s.lockdamage === false) {
        s.chosen_bolt = s.bolt_timer;
        s.lockdamage = true;
      }
      const dir = pointDirection(s.x, s.y, s.cx, s.cy);
      s.direction += angleDifference(dir, s.direction) / 4;
      s.image_angle = s.direction;
      if (pointDistance(s.x, s.y, s.cx, s.cy) <= 40) {
        s.final_bolt = s.bolt_timer;
        s.visible = false;
        s.explode = 1;
        s.t = 1;
      }
    }
    if (s.explode === 1) {
      if (s.t === 1) {
        let bonus = 0;
        if (s.chosen_bolt > 0) {
          const d = s.final_bolt - s.chosen_bolt;
          const add = [30, 28, 22, 20, 13, 11, 10][d];
          if (add !== undefined) s.damage += add;
          if (Math.abs(s.chosen_bolt - s.final_bolt) <= 2) {
            bonus = 1;
            r.snd.play('snd_scytheburst');
          }
        }
        if (s.red === 1) s.damage += 90;
        // the Knight takes half
        r.knight.hittarget = 0;
        s.damage = gmlRound(s.damage / 2);
        r.damageEnemy(s.caster, s.damage);
        const of = oflash(r, r.knight);
        if (s.red === 1) of.flashcolor = '#ff0000';
        r.snd.play('snd_rudebuster_hit');
        for (let i = 0; i < 8; i++) {
          const b = afterimage(r, s);
          b.image_speed = 0.5;
          b.x = s.cx;
          b.y = s.cy;
          b.image_angle = 45 + i * 90;
          b.direction = b.image_angle;
          b.speed = bonus ? 40 : 25;
          b.depth = s.depth - 10;
          s.burst[i] = b;
        }
      }
      if (s.t >= 2) {
        for (let i = 0; i < 8; i++) {
          const b = s.burst[i];
          if (!b || b.dead) continue;
          b.speed *= i < 4 ? 0.75 : 0.8;
          b.image_xscale *= 0.8;
        }
      }
      if (s.t >= 18) r.destroy(s);
    }
    if (s.explode === 0) {
      const a = afterimage(r, s);
      a.image_yscale = 1.8;
      a.image_angle = s.image_angle;
      a.image_index = 4;
      a.image_speed = 0.5;
      a.image_alpha = s.image_alpha - 0.2;
      s.aft[s.maxaft++] = a;
    }
    for (let i = 0; i < s.maxaft; i++) {
      const a = s.aft[i];
      if (!a || a.dead) continue;
      a.image_yscale -= 0.1;
      if (a.image_yscale <= 0.1) { r.destroy(a); continue; }
      if (s.explode === 1) {
        a.image_alpha -= 0.07;
        a.image_yscale *= 0.9;
        if (a.image_yscale <= 0.1) r.destroy(a);
      }
    }
    s.t += 1;
  },
});

// obj_icespell (Noelle's IceShock), its Draw event: user event 0, or
// user event 1 for Kaizo's FireShock (fire = 1).
defineObject('obj_icespell', {
  sprite: 'spr_icespell_snowflake',
  create(s) {
    s.timer = 0;
    s.star = 0;
    s.damage = 0;
    s.hex = [];
    s.fire = 0;
  },
  draw(s, r, g) {
    if (s.fire) {
      fireShockDraw(s, r, g);
      return;
    }
    s.timer++;
    const kn = r.knight;
    const t = s.timer;
    if (t === 1) {
      r.snd.play('snd_icespell');
      s.hex[0] = r.create(s.x - 25, s.y - 20, 'obj_icespell_hexagon');
    }
    if (t === 4) {
      if (kn.kaizo_block && r.party.noelleWeapon === 13 && !kn.haveusedroaring) kn.blockanim = 0.5;
      s.hex[1] = r.create(s.x + 25, s.y - 20, 'obj_icespell_hexagon');
    }
    if (t === 7) s.hex[2] = r.create(s.x, s.y + 20, 'obj_icespell_hexagon');
    if (t === 10) {
      for (const h of s.hex) {
        if (!h || h.dead) continue;
        for (let j = 0; j < 6; j++) {
          r.create(h.x, h.y, 'obj_icespell_hexagon', {
            image_xscale: 0.75, image_yscale: 0.75, con: 1, direction: 60 * j, speed: 8, friction: 0.2,
          });
        }
      }
    }
    if (t === 11) for (const h of s.hex) r.destroy(h);
    if (t === 15) {
      kn.hittarget = 0;
      // Kaizo: the Knight's guard divides IceShock damage, less so the
      // more it has been worn down (damagereduction), and less with Susie up.
      if (kn.kaizo_block) {
        let div;
        if (r.party.noelleWeapon === 13) div = 7 - kn.damagereduction * 9.5;
        else if (r.party.susieUp()) div = 6 - kn.damagereduction * 7.5;
        else div = 4.5 - kn.damagereduction * 7.5;
        if (div < 1) div = 1;
        s.damage = Math.ceil(s.damage / div);
        if (kn.blockanim === 0.5) kn.blockanim = 1;
      }
      r.damageEnemy(s.caster, s.damage);
      oflash(r, kn);
    }
    if (t >= 10 && t <= 30) {
      const a = Math.min(1, 2.2 - t / 10);
      if (a > 0) {
        g.save();
        g.globalAlpha = a;
        g.strokeStyle = '#ffffff';
        g.lineWidth = 1;
        for (let k = 0; k < 3; k++) {
          const rad = Math.abs(60 + k - t * 6);
          g.beginPath();
          g.arc(s.x, s.y, rad, 0, Math.PI * 2);
          g.stroke();
        }
        g.restore();
      }
    }
    if (t === 60) r.destroy(s);
  },
});

// obj_icespell user event 1: FireShock (Ralsei, Side B)
function fireShockDraw(s, r, g) {
  s.timer++;
  const kn = r.knight;
  const t = s.timer;
  const kn_ = true; // the target is always the Knight
  if (t === 1) {
    r.snd.play('snd_firespell');
    s.sprite_index = 'spr_firespell_flame';
  }
  if (t === 1) {
    s.hex[0] = r.create(s.x - 25, s.y - 20, 'obj_icespell_hexagon', { fire: 1, sprite_index: s.sprite_index });
    if (kn_ && kn.kaizo_block && !kn.haveusedroaring && kn.k_fshock > 1) kn.blockanim = 0.5;
  }
  if (t === 4) s.hex[1] = r.create(s.x + 25, s.y - 20, 'obj_icespell_hexagon', { fire: 1, sprite_index: s.sprite_index });
  if (t === 7) s.hex[2] = r.create(s.x, s.y + 20, 'obj_icespell_hexagon', { fire: 1, sprite_index: s.sprite_index });
  if (t === 10) {
    for (const h of s.hex) {
      if (!h || h.dead) continue;
      for (let j = 0; j < 6; j++) {
        r.create(h.x, h.y, 'obj_icespell_hexagon', {
          sprite_index: 'spr_firespell_smallflame', fire: 1, image_xscale: 2, image_yscale: 2, con: 1, direction: 60 * j, speed: 8, friction: 0.2,
        });
      }
    }
  }
  if (t === 11) for (const h of s.hex) r.destroy(h);
  if (t === 15) {
    kn.hittarget = 0;
    if (kn_) {
      // the first one lands at 80%, then the Knight braces: 20%, +4% a cast
      let mult;
      if (kn.k_fshock <= 1) {
        mult = 0.8;
        kn.stronghurtanim = true;
      } else {
        mult = 0.16 + kn.k_fshock * 0.04;
      }
      if (mult > 1) mult = 1;
      s.damage = Math.ceil(s.damage * mult);
      if (kn.blockanim === 0.5) kn.blockanim = 1;
      kn.k_fshock++;
    }
    r.damageEnemy(s.caster, s.damage);
    kn.monsterstatus = 10.3;
    kn.burndmg = Math.floor(s.damage * 0.48);
    if (kn_) {
      kn.k_fshock++;
      if (!kn.k_fburn) kn.burndmg = Math.floor(s.damage * 0.12);
    }
    oflash(r, kn);
  }
  if (t === 17) {
    const mx = kn.monsterx;
    const my = kn.monstery;
    for (let i = -3; i < 3; i++) {
      const m = r.create(mx, my, 'obj_marker');
      m.depth = kn.depth + 1;
      m.sprite_index = 'spr_fire_rain';
      m.speed = 8;
      m.image_index = r.rng.range(0, 4);
      m.image_xscale = 2;
      m.image_yscale = 2;
      m.gravity = 0.4;
      m.image_speed = 0.5;
      m.direction = 90 + i * 30 + r.rng.range(10, 20);
      m.hspeed *= 1.2;
      lerpvar(r, m, 'image_alpha', 3, 0, 60);
      doom(r, m, 60);
    }
    const a = r.create(mx, my, 'obj_animation');
    a.sprite_index = 'spr_omegaflowery_explosion_a';
    a.depth = kn.depth + 20;
    a.image_speed = 0.5;
    a.image_xscale = 0.5;
    a.image_yscale = 0.5;
    a.image_blend = '#ffa040';
  }
  if (t >= 10 && t <= 30) {
    const a = Math.min(1, 2.2 - t / 10);
    if (a > 0) {
      g.save();
      g.globalAlpha = a;
      g.strokeStyle = '#ffffff';
      g.lineWidth = 1;
      for (let k = 0; k < 3; k++) {
        const rad = Math.abs(60 + k - t * 6);
        g.beginPath();
        g.arc(s.x, s.y, rad, 0, Math.PI * 2);
        g.stroke();
      }
      g.restore();
    }
  }
  if (t === 60) r.destroy(s);
}

// obj_animation: plays its sprite once
defineObject('obj_animation', {
  animationEnd(s, r) { r.destroy(s); },
});

defineObject('obj_icespell_hexagon', {
  sprite: 'spr_icespell_snowflake',
  create(s) {
    s.rotspeed = 4;
    s.timer = 0;
    s.con = 0;
    s.fire = 0;
    s.image_xscale = 1.5;
    s.image_yscale = 1.5;
  },
  step(s, r) {
    if (s.con === 1 && s.fire) {
      s.direction += s.rotspeed * 3;
      s.image_angle = s.direction;
      s.timer++;
      if (s.timer >= 10) s.image_alpha -= 0.1;
      if (s.image_alpha <= 0) r.destroy(s);
      return;
    }
    if (s.con === 1) {
      s.image_angle += s.rotspeed * 2;
      s.direction += s.rotspeed * 3;
      s.timer++;
      if (s.timer >= 10) s.image_alpha -= 0.1;
      if (s.image_alpha <= 0) r.destroy(s);
    }
  },
});

// obj_spell_mist (SleepMist): two swirling mist clouds. It only spares a
// TIRED enemy, which the Knight never is.
defineObject('obj_spell_mist', {
  sprite: 'spr_icespell_mist',
  create(s) {
    s.siner = 0;
    s.amp = 0;
    s.image_xscale = 3;
    s.image_yscale = 2;
    s.stimer = 0;
    s.initdelay = 0;
    s.success = 0;
  },
  draw(s, r, g) {
    if (s.initdelay === 0) r.snd.play('snd_ghostappear');
    s.initdelay--;
    if (s.initdelay <= 0) {
      s.siner++;
      s.image_alpha = Math.sin(s.siner / 9) - 0.3 + s.success * 0.3;
      s.amp = Math.sin(s.siner / 9) * 30;
      const dx = Math.sin(s.siner / 6) * s.amp;
      const dy = (Math.cos(s.siner / 6) * s.amp) / 2;
      drawSprite(g, s.sprite_index, s.image_index, s.x + dx, s.y + dy, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha * 0.8, s.image_blend);
      drawSprite(g, s.sprite_index, s.image_index, s.x - dx, s.y - dy, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha * 0.8, s.image_blend);
      s.stimer++;
      if (s.stimer >= 3 && s.siner <= 24) s.stimer = 0;
      if (s.siner >= 40) r.destroy(s);
    }
  },
});

// obj_pacifyspell with fail = 1: the target's colour pulses to flashcolor
// and back (blue for PACIFY, yellow for SPARE).
defineObject('obj_pacifyspell', {
  create(s) {
    s.target = null;
    s.con = 1;
    s.siner = 0;
    s.alarm[4] = 50;
    s.fail = 0;
    s.flashcolor = '#0000ff';
    s.visible = false;
  },
  alarm4(s) { s.con += 1; },
  step(s, r) {
    const t = s.target;
    if ((!t || t.dead) && s.con < 20) { s.con = 99; r.destroy(s); return; }
    if (s.con === 1) {
      // (the successful PACIFY never happens against the Knight)
      s.siner = 0;
      s.con = 5;
    }
    if (s.con === 5) {
      s.con = 6;
      s.alarm[4] = 8;
    }
    if (s.con === 6) t.image_blend = mergeColor(t.image_blend, s.flashcolor, 0.12);
    if (s.con === 7) {
      s.con = 8;
      s.alarm[4] = 8;
    }
    if (s.con === 8) t.image_blend = mergeColor(t.image_blend, '#ffffff', 0.16);
    if (s.con === 9) {
      t.image_blend = '#ffffff';
      r.destroy(s);
    }
  },
});

// ---- SnowGrave (Noelle, Side B) ---------------------------------------------
// obj_spell_snowgrave Draw. With the Knight there it never deals damage:
// his Step catches the snow (the SnowGrave scene, k_sgscene).
defineObject('obj_spell_snowgrave', {
  sprite: 'spr_icespell_snowflake',
  create(s) {
    s.bgalpha = 0;
    s.timer = 0;
    s.snowspeed = 0;
    s.stimer = 0;
    s.caster = 0;
    s.damage = 0;
    s.init = 0;
  },
  draw(s, r, g) {
    const xx = r.camera.x;
    const yy = r.camera.y;
    if (s.init === 0) s.init = 1;
    s.timer++;
    if (s.timer > 0) {
      // draw_rectangle_colour: white at the top, blue at the bottom
      g.save();
      g.globalAlpha = Math.max(0, Math.min(1, s.bgalpha));
      const grad = g.createLinearGradient(0, yy - 10, 0, yy + 500);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(1, '#0000ff');
      g.fillStyle = grad;
      g.fillRect(xx - 10, yy - 10, 711, 511);
      g.restore();
    }
    drawTiled(g, r, 'bg_snowfall', s.snowspeed / 1.5, s.timer * 6, 2, 2, s.bgalpha);
    drawTiled(g, r, 'bg_snowfall', s.snowspeed, s.timer * 8, 2, 2, s.bgalpha * 2);
    if (s.timer <= 10 && s.timer >= 0 && s.bgalpha < 0.5) s.bgalpha += 0.05;
    if (s.timer >= 0) s.snowspeed += 20 + s.timer / 5;
    if (s.timer === 1) r.snd.play('snd_snowgrave');
    if (s.timer >= 20 && s.timer <= 75) {
      s.stimer++;
      const fl = [
        r.create(xx + 455, yy + 560, 'obj_spell_snowgrave_snowflake'),
        r.create(xx + 500, yy + 600, 'obj_spell_snowgrave_snowflake'),
        r.create(xx + 545, yy + 520, 'obj_spell_snowgrave_snowflake'),
      ];
      for (const f of fl) {
        f.gravity = -2;
        f.vspeed = Math.sin(s.timer / 2) * 0.5;
        f.siner = s.timer / 2;
      }
      if (s.stimer >= 8) s.stimer = 0;
    }
    if (s.timer >= 90 && s.bgalpha > 0) s.bgalpha -= 0.02;
    if (s.timer === 120) r.destroy(s);
  },
});

// draw_background_tiled_ext over the view
function drawTiled(g, r, name, ox, oy, xs, ys, alpha) {
  if (!(alpha > 0)) return;
  const sp = getSprite(name);
  if (!sp) return;
  const tw = sp.w * xs;
  const th = sp.h * ys;
  const x0 = r.camera.x;
  const y0 = r.camera.y;
  let sx = ((ox % tw) + tw) % tw;
  let sy = ((oy % th) + th) % th;
  if (sx > 0) sx -= tw;
  if (sy > 0) sy -= th;
  for (let y = y0 + sy; y < y0 + 480; y += th) {
    for (let x = x0 + sx; x < x0 + 640; x += tw) drawSprite(g, name, 0, x, y, xs, ys, 0, Math.min(1, alpha));
  }
}

defineObject('obj_spell_snowgrave_snowflake', {
  sprite: 'spr_icespell_snowflake',
  create(s) {
    s.image_xscale = 2;
    s.image_yscale = 2;
    s.siner = 0;
    s.timer = 0;
    s.image_alpha = 1;
    s.con = 0;
    s.tarX = -4;
    s.tarY = -4;
    s.tardep = s.depth;
    s.flakenum = 0;
    s.flakescale = 1;
  },
  step(s, r) {
    s.image_xscale = s.con === 0 ? Math.sin(s.siner) * 2 : 2;
    s.image_xscale *= s.flakescale;
    s.image_yscale = 2 * s.flakescale;
    if (s.con < 1) s.siner++;
    s.timer++;
    if (s.con === 0) {
      if (s.timer >= 30) r.destroy(s);
    } else if (s.con === 1) {
      s.vspeed = 0;
      s.gravity = 0;
      s.siner = s.siner + (0 - s.siner) * 0.5;
      if (Math.abs(s.siner) < 1) s.siner = 0;
      s.x += (s.tarX - s.x) * 0.21;
      s.y += (s.tarY - s.y) * 0.21;
    } else if (s.con === 2) {
      s.siner = 0;
      s.timer = Math.round(-1 - s.flakenum / 6);
      s.con = 2.1;
      s.direction = pointDirection(s.x, s.y, s.tarX, s.tarY) + r.rng.range(-5, 5);
      s.speed = r.rng.range(0.25, 0.5);
    } else if (s.con === 2.1) {
      s.siner = 0;
      if (s.timer >= 0) {
        lerpvar(r, s, 'flakescale', s.flakescale, 0.8, 12);
        s.friction = -1.2 - r.rng.random(1);
        s.con = 3;
        s.timer = 0;
      }
    } else if (s.con === 3) {
      s.siner = 0;
      if (Math.abs(s.tarX - s.x) < 120) s.depth = s.tardep;
      if (Math.abs(s.tarX - s.x) < 36) {
        const kn = r.knight;
        kn.k_sgscene = Math.max(6, kn.k_sgscene);
        const tm = (r.partyList ? r.partyList() : []).find((m) => m.slot === kn.k_sgtarget);
        if (tm && tm.charId === 4) {
          // Noelle: the snow parts around her
          s.con = 4;
          s.hspeed /= 5;
          lerpvar(r, s, 'flakescale', s.flakescale, 0.25, 20);
          s.vspeed = r.rng.range(3, 6) * r.rng.choose(1, -1);
          r.snd.play('snd_graze', 0.6, 1.1 + r.rng.random(0.3));
        }
      }
      const ai = afterimageFast(r, s, 0.08);
      ai.depth = s.depth;
      if (s.timer === 60) r.destroy(s);
    } else if (s.con === 4) {
      s.siner = 0;
      s.image_alpha = approachVal(s.image_alpha, 0, 0.08);
      s.friction = 2;
      if (s.timer === 60) r.destroy(s);
    }
  },
  draw(s, r, g) {
    drawSprite(g, s.sprite_index, s.image_index, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
    if (s.siner !== 0) {
      const sw = Math.sin(s.siner / 3);
      drawSprite(g, s.sprite_index, s.image_index, s.x + sw * 30, s.y, sw * 2 * s.flakescale, 2 * s.flakescale, 0, s.image_alpha, '#ffffff');
      drawSprite(g, s.sprite_index, s.image_index, s.x - sw * 30, s.y, sw * 2 * s.flakescale, 2 * s.flakescale, 0, s.image_alpha, '#ffffff');
    } else if (s.con >= 1) {
      for (let i = 0; i < 2; i++) drawSprite(g, s.sprite_index, s.image_index, s.x, s.y, s.image_xscale, s.image_yscale, s.image_angle, s.image_alpha, s.image_blend);
    }
  },
});
const approachVal = (a, b, amt) => (a < b ? Math.min(a + amt, b) : Math.max(a - amt, b));
// scr_afterimagefast (fade 0.08) / scr_afterimagefaster (0.16)
export function afterimageFast(r, s, fade) {
  const a = r.create(s.x, s.y, 'obj_afterimage');
  a.sprite_index = s.sprite_index;
  a.image_index = s.image_index;
  a.image_blend = s.image_blend;
  a.image_speed = 0;
  a.depth = s.depth;
  a.image_xscale = s.image_xscale;
  a.image_yscale = s.image_yscale;
  a.image_angle = s.image_angle;
  a.fadeSpeed = fade;
  return a;
}

// obj_frozennpc (in battle): a member frozen solid by the Knight's snow
// stands in for the hero, drawn with a cold glaze that rises from the feet.
const ICE = '#cccce6'; // merge_color(c_navy, c_white, 0.8)
const fogCache = new Map();
function fogStrip(name, color) {
  const key = `${name}|${color}`;
  let c = fogCache.get(key);
  if (!c) {
    const sp = getSprite(name);
    if (!sp) return null;
    c = document.createElement('canvas');
    c.width = sp.img.width;
    c.height = sp.img.height;
    const cg = c.getContext('2d');
    cg.drawImage(sp.img, 0, 0);
    cg.globalCompositeOperation = 'source-in';
    cg.fillStyle = color;
    cg.fillRect(0, 0, c.width, c.height);
    fogCache.set(key, c);
  }
  return c;
}
defineObject('obj_frozennpc', {
  create(s) {
    s.image_alpha = 0;
    s.image_speed = 0;
    s.image_xscale = 2;
    s.image_yscale = 2;
    s.timer = 0;
    s.fresh = 0;
    s.skipsound = 0;
  },
  draw(s, r, g) {
    if (s.fresh === 0) {
      s.image_alpha = 1;
      if (s.skipsound === 0) r.snd.play('snd_petrify');
      s.fresh = 2;
    }
    const sp = getSprite(s.sprite_index);
    if (!sp) return;
    drawSprite(g, s.sprite_index, s.image_index, s.x, s.y, s.image_xscale, s.image_yscale, 0, s.image_alpha, s.image_blend);
    if (s.timer < 1) s.timer += 0.05;
    // (sprite_height is the scaled height; the part's source rows are
    // counted in it too, as the game does)
    const sh = sp.h * s.image_yscale;
    const sw = sp.w * s.image_xscale;
    const t = sh / 2 - s.timer * (sh / 2);
    const yoff = -(sp.oy * s.image_yscale);
    const xoff = -(sp.ox * s.image_xscale);
    const part = (dx, dy, color, alpha, add) => {
      const strip = color ? fogStrip(s.sprite_index, color) : null;
      if (!strip) return;
      const f = ((Math.floor(s.image_index) % sp.frames) + sp.frames) % sp.frames;
      const top = Math.max(0, t);
      const hgt = Math.min(sp.h, sh - t) - top;
      const wid = Math.min(sp.w, sw);
      if (hgt <= 0 || wid <= 0) return;
      g.save();
      g.globalAlpha *= Math.max(0, Math.min(1, alpha));
      if (add) g.globalCompositeOperation = 'lighter';
      g.drawImage(strip, f * sp.w, top, wid, hgt, dx + xoff, dy + t * 2 + yoff, wid * s.image_xscale, hgt * s.image_yscale);
      g.restore();
    };
    // d3d fog in the ice colour (it overrides c_blue)
    part(s.x - 2, s.y - 2, ICE, s.image_alpha * 0.8);
    part(s.x + 2, s.y - 2, ICE, s.image_alpha * 0.4);
    part(s.x - 2, s.y + 2, ICE, s.image_alpha * 0.4);
    part(s.x + 2, s.y + 2, ICE, s.image_alpha * 0.8);
    // bm_add, the sprite tinted the ice colour
    partTinted(g, s, sp, t, sh, sw, xoff, yoff);
  },
});
function partTinted(g, s, sp, t, sh, sw, xoff, yoff) {
  const top = Math.max(0, t);
  const hgt = Math.min(sp.h, sh - t) - top;
  const wid = Math.min(sp.w, sw);
  if (hgt <= 0 || wid <= 0) return;
  const c = tintedPart(s.sprite_index, ICE);
  if (!c) return;
  const f = ((Math.floor(s.image_index) % sp.frames) + sp.frames) % sp.frames;
  g.save();
  g.globalAlpha *= Math.max(0, Math.min(1, s.image_alpha * 0.4));
  g.globalCompositeOperation = 'lighter';
  g.drawImage(c, f * sp.w, top, wid, hgt, s.x + xoff, s.y + t * 2 + yoff, wid * s.image_xscale, hgt * s.image_yscale);
  g.restore();
}
const tintCache = new Map();
function tintedPart(name, color) {
  const key = `${name}|${color}`;
  let c = tintCache.get(key);
  if (!c) {
    const sp = getSprite(name);
    if (!sp) return null;
    c = document.createElement('canvas');
    c.width = sp.img.width;
    c.height = sp.img.height;
    const cg = c.getContext('2d');
    cg.drawImage(sp.img, 0, 0);
    cg.globalCompositeOperation = 'multiply';
    cg.fillStyle = color;
    cg.fillRect(0, 0, c.width, c.height);
    cg.globalCompositeOperation = 'destination-in';
    cg.drawImage(sp.img, 0, 0);
    tintCache.set(key, c);
  }
  return c;
}

// obj_recruitanim: a battle message (here FROZEN, frame 12) that pops in,
// squashes, then floats off.
defineObject('obj_recruitanim', {
  sprite: 'spr_battlemsg',
  create(s) {
    s.image_index = 6;
    s.lerptimer = 0;
    s.image_xscale = 4;
    s.image_yscale = 0;
    s.depth = -5;
    s.timer = 0;
    s.image_speed = 0;
  },
  step(s, r) {
    s.timer++;
    const lerp = (a, b, t) => a + (b - a) * t;
    if (s.timer <= 5) {
      s.lerptimer++;
      s.image_xscale = lerp(s.image_xscale, 1, s.lerptimer / 5);
      s.image_yscale = lerp(s.image_yscale, 1, s.lerptimer / 5);
    }
    if (s.timer === 5) s.lerptimer = 0;
    if (s.timer >= 5 && s.timer <= 8) {
      s.lerptimer++;
      s.image_xscale = lerp(s.image_xscale, 0.5, s.lerptimer / 3);
      s.image_yscale = lerp(s.image_yscale, 2, s.lerptimer / 3);
    }
    if (s.timer === 8) s.lerptimer = 0;
    if (s.timer >= 8 && s.timer <= 10) {
      s.lerptimer++;
      if (s.lerptimer >= 2) s.lerptimer = 2;
      s.image_xscale = lerp(s.image_xscale, 1, s.lerptimer / 2);
      s.image_yscale = lerp(s.image_yscale, 1, s.lerptimer / 2);
    }
    const sp = getSprite(s.sprite_index);
    s.x = s.xstart + ((sp ? sp.w : 0) * s.image_xscale) / 2;
    if (s.timer >= 35) {
      s.vspeed -= 1;
      s.image_yscale += 0.1;
      s.image_alpha -= 0.1;
      if (s.image_alpha <= 0) r.destroy(s);
    }
  },
});
