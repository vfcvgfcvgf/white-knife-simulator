// The Knight's game over (scr_gameover with global.tempflag[93]):
//   room_gameover (obj_gameover_init): the last frame stays up for 30
//   frames, then only the SOUL is left, which glides up to the middle;
//   PLACE_FAILURE (DEVICE_FAILURE, knight_mode): a voice in the dark, which
//   says different things the more you lose, then GO BACK (FIGHT AGAIN) /
//   GO FORWARD (MOVE ON). On the weird route both choices say PROCEED.
// DEVICE_FAILURE runs in a 320x240 view, drawn here at 2x.
import { drawSprite, drawBitmapText, textWidth } from '../core/assets.js';
import { snd, mus } from '../core/audio.js';

// writer, typer 667: fnt_main, rate 2, no sound, hspace 12, vspace 20,
// special 2 (a soft glow)
const PAUSE = { 1: 5, 2: 10, 3: 15, 4: 20, 5: 30, 6: 40, 7: 60, 8: 90, 9: 150 };
function createGasterWriter(text, x, y) {
  const w = { x, y, pos: 0, alarm: 2, halt: 0, dead: false, siner: 0, glyphs: [] };
  // parse into characters with positions and pauses
  const chars = [];
  let col = 0;
  let line = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') { i += 2; continue; }
    if (c === '&' || c === '\n') { line++; col = 0; continue; }
    if (c === '^') { const p = PAUSE[text[i + 1]] || 0; if (chars.length) chars[chars.length - 1].pause += p; i++; continue; }
    if (c === '/') { w.endsHalt = text[i + 1] === '%' ? 2 : 1; break; }
    if (c === '%') break;
    chars.push({ ch: c, col, line, pause: 0 });
    col++;
  }
  w.chars = chars;
  w.step = (confirm) => {
    if (w.dead) return;
    if (w.pos < chars.length) {
      w.alarm--;
      if (w.alarm <= 0) {
        w.pos++;
        w.alarm = 2 + chars[w.pos - 1].pause;
      }
    } else if (w.endsHalt) {
      w.halt = w.endsHalt;
      if (confirm) w.dead = true;
    }
  };
  w.draw = (g) => {
    if (w.dead) return;
    w.siner++;
    const s = Math.sin(w.siner / 14);
    for (let i = 0; i < w.pos; i++) {
      const c = chars[i];
      if (c.ch === ' ') continue;
      const px = w.x + c.col * 12;
      const py = w.y + c.line * 20;
      const t = (dx, dy, a) => drawBitmapText(g, 'fnt_main', c.ch, px + dx, py + dy, { alpha: a });
      t(0, 0, 1);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) t(dx, dy, 0.3 + s * 0.1);
      for (const [dx, dy] of [[1, 1], [-1, -1], [-1, 1], [1, -1]]) t(dx, dy, 0.08 + s * 0.04);
    }
  };
  return w;
}

// DEVICE_CHOICE (TYPE 0, two choices side by side)
function createChoice(names) {
  const c = {
    names, namex: [70, 190], namey: [180, 180],
    curx: -1, heartx: 150, hearty: 180, fadebuffer: 20, onebuffer: 0, finish: 0, choice: -1,
    yoff: 20, yoffT: 0,
  };
  const width = (n) => Math.max(...n.split('\n').map((l) => textWidth('fnt_main', l)));
  c.step = (p) => {
    if (c.fadebuffer > 0) c.onebuffer = 1;
    if (c.fadebuffer < 0 && c.finish === 0) {
      if (p.right) c.curx = 1;
      if (p.left) c.curx = 0;
    }
    let ix = 150;
    let iy = 180;
    if (c.curx >= 0) {
      ix = c.namex[c.curx] + (width(c.names[c.curx]) / 2 - 10);
      iy = c.namey[c.curx];
    }
    if (Math.abs(c.heartx - ix) <= 2) c.heartx = ix;
    if (Math.abs(c.hearty - iy) <= 2) c.hearty = iy;
    c.heartx += (ix - c.heartx) * 0.3;
    c.hearty += (iy - c.hearty) * 0.3;
    if (c.finish === 0 && p.confirm && c.curx >= 0 && c.onebuffer < 0) {
      c.choice = c.curx;
      c.finish = 1;
      c.onebuffer = 99;
    }
    c.onebuffer--;
    if (c.fadebuffer > -1) c.fadebuffer--;
    // scr_lerpvar("choice_y_offset", 20, 0, 20)
    if (c.yoffT < 20) c.yoffT++;
    c.yoff = 20 - c.yoffT;
  };
  c.draw = (g) => {
    const xfade = Math.min(1, (10 - c.fadebuffer) / 10);
    drawSprite(g, 'IMAGE_SOUL_BLUR', 0, c.heartx, c.hearty, 1, 1, 0, 0.6 * xfade);
    for (let i = 0; i < 2; i++) {
      drawBitmapText(g, 'fnt_main', c.names[i], c.namex[i], c.namey[i] + c.yoff, { color: c.curx === i ? '#ffff00' : '#ffffff', alpha: xfade, lineHeight: 16 });
    }
  };
  return c;
}

// flag 1263 (the "INCREDIBLE" lines were shown) is kept in the save file
const SEEN_KEY = 'kks.incredible';
const seenIncredible = () => { try { return localStorage.getItem(SEEN_KEY) === '1'; } catch { return false; } };
const setSeenIncredible = () => { try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* ignore */ } };
// global.knight_battle_losses: counted for the whole visit
let knightBattleLosses = 0;

const LINES = {
  0: '\\M0     VERY^6& &  INTERESTING./%',
  2: '\\M0 YOUR LOSS HERE^6& &     IS ALL^6& & BUT GUARANTEED./%',
  4: '\\M0    AND YET^6& & YOU PERSIST.../%',
  6: '\\M0IF YOU ARE SO&DETERMINED&TO TRY ONCE MORE/%',
  8: '\\M0      THEN^6& &SHALL WE HASTEN?/%',
  20: '\\M0  AND SO, YOU&  MEET WITH THE &  SAME FATE./%',
  21: '\\M0  SHALL YOU TRY&  ONCE MORE?/%',
  30: '\\M0   INCREDIBLE./%',
  32: '\\M0 I FELT IT THERE^6& &    SHINING./%',
  33: '\\M0   YOUR POWER./%',
  34: '\\M0A LITTLE FURTHER./%',
  40: '\\M0     VERY^6& &  INTERESTING./%',
  41: '\\M0  YOU ARE MISSING&  SOMETHING&  IMPORTANT./%',
  42: '\\M0  YOU WON\'T WIN&  LIKE THIS./%',
  43: '\\M0  STILL...&  WILL YOU&  PERSIST?/%',
};

// screenshot: a copy of the last frame; heart: the SOUL's last place on
// screen (global.heartx / hearty); knightAlt: Roaring DELTA's final blow
// (straight to the dark, no SOUL); shattered: the SOUL alone was cut down
// (tempflag[98]); reachedFinal: the Knight went under 60% this fight
// (tempflag[96]); mantle: someone wears the Shadow Mantle; weird: Side B.
export function createKnightGameOver({ screenshot, heart, knightAlt, shattered, reachedFinal, mantle, weird, onRetry, onGiveUp }) {
  const view = document.createElement('canvas');
  view.width = 320;
  view.height = 240;
  const vg = view.getContext('2d');
  vg.imageSmoothingEnabled = false;

  // room_gameover
  let phase = knightAlt ? 'failure' : 'room';
  let timer = 0;
  const soul = { x: heart ? heart.x : 312, y: heart ? heart.y : 240, visible: false, sprite: 'spr_heart', lerp: null };
  const shards = [];

  // PLACE_FAILURE
  let con = -1;
  let delayTo = null;
  let writer = null;
  let choice = null;
  let markerAlpha = knightAlt ? 0 : 1;
  let markerFade = 0;
  let fade = 0;
  let fadeColor = '#000000';
  let fadeRate = 0;
  let song = null;

  function startFailure() {
    phase = 'failure';
    snd.stopAll();
    song = mus.loop('AUDIO_DRONE', 1, 1);
    con = 0;
    knightBattleLosses++;
    if (knightBattleLosses >= 2) {
      con = 20;
      if (!mantle) con = 40;
    }
    if (knightBattleLosses >= 3) {
      let unique = false;
      if (reachedFinal) unique = !seenIncredible();
      if (unique) { setSeenIncredible(); con = 30; } else con = 50;
    }
    if (shattered) con = 30;
    if (shattered) markerAlpha = 0;
  }
  if (knightAlt) startFailure();

  const say = (key) => { writer = createGasterWriter(LINES[key], 70, 80); };
  const wait = (to, n) => { delayTo = { to, n }; };
  const noWriter = () => !writer || writer.dead;

  function failureStep(p) {
    if (delayTo && --delayTo.n <= 0) { con = delayTo.to; delayTo = null; }
    if (con === 0) { con = 1; say(0); }
    if (con === 1 && noWriter()) { con = 2; wait(3, 30); say(2); }
    if (con === 3 && noWriter()) { con = 4; wait(5, 30); say(4); }
    if (con === 5 && noWriter()) { con = 6; wait(7, 30); say(6); }
    if (con === 7 && noWriter()) { con = 8; wait(50, 30); say(8); }
    if (con === 20) { con = 21; say(20); }
    if (con === 21 && noWriter()) { con = 50; say(21); }
    if (con === 30 && noWriter()) { con = shattered ? 53 : 32; say(30); }
    if (con === 32 && noWriter()) { con = 33; say(32); }
    if (con === 33 && noWriter()) { con = 34; say(33); }
    if (con === 34 && noWriter()) { con = 50; say(34); }
    if (con === 40 && noWriter()) { con = 41; say(40); }
    if (con === 41 && noWriter()) { con = 42; say(41); }
    if (con === 42 && noWriter()) { con = 43; say(42); }
    if (con === 43 && noWriter()) { con = 50; say(43); }
    if (con === 50 && noWriter()) {
      con = 51;
      wait(52, 30);
      markerFade = 15;
      choice = createChoice(weird ? ['PROCEED', 'PROCEED'] : ['GO BACK\n(FIGHT AGAIN)', 'GO FORWARD\n(MOVE ON)']);
    }
    if (con === 52 && noWriter() && choice && choice.choice >= 0) {
      if (choice.choice === 0 || weird) con = 53;
      else con = 55;
    }
    if (con === 53 && noWriter()) {
      // back to the fight, through white
      con = 54;
      snd.stopAll();
      fadeColor = '#ffffff';
      fadeRate = 1 / 30;
      fade = 0;
      // (after the SOUL alone was cut down, the party is back to Kris,
      // Susie and Ralsei)
      setTimeout0(() => onRetry({ resetParty: shattered }));
    }
    if (con === 55 && noWriter()) {
      // move on (the story goes on without a rematch)
      con = 56;
      snd.stopAll();
      fadeColor = '#000000';
      fadeRate = 1 / 30;
      fade = 0;
      setTimeout0(onGiveUp);
    }
    if (writer) writer.step(p.confirm);
    if (choice) choice.step(p);
    if (markerFade > 0) { markerFade--; markerAlpha = markerFade / 15; }
    if (fadeRate) fade = Math.min(1, fade + fadeRate);
  }
  // (knight_mode_con 60, 30 frames after the fade starts: room_goto)
  let after = null;
  function setTimeout0(fn) { after = { fn, n: 30 }; }

  return {
    dispose() { if (song) mus.stop(song); },
    update(input) {
      const p = input.pressed;
      if (after && --after.n <= 0) { const fn = after.fn; after = null; fn(); return; }
      if (phase === 'room') {
        timer++;
        if (timer === 30) soul.visible = true;
        if (!shattered && timer === 80) soul.lerp = { x0: soul.x, y0: soul.y, t: 0 };
        if (soul.lerp && soul.lerp.t < 30) {
          soul.lerp.t++;
          // scr_lerpvar(..., 30, 2, "out")
          const k = 1 - (1 - soul.lerp.t / 30) ** 2;
          soul.x = soul.lerp.x0 + (312 - soul.lerp.x0) * k;
          soul.y = soul.lerp.y0 + (80 - soul.lerp.y0) * k;
        }
        if (shattered) {
          if (timer === 50) { snd.play('snd_break1'); soul.sprite = 'spr_heartbreak'; soul.x -= 2; }
          if (timer === 90) {
            snd.play('snd_break2');
            soul.visible = false;
            for (const [dx, dy] of [[-2, 0], [0, 3], [2, 6], [8, 0], [10, 3], [12, 6]]) {
              const dir = (Math.random() * 360 * Math.PI) / 180;
              shards.push({ x: soul.x + dx, y: soul.y + dy, hs: Math.cos(dir) * 7, vs: -Math.sin(dir) * 7, f: 0 });
            }
          }
          for (const s of shards) { s.vs += 0.2; s.x += s.hs; s.y += s.vs; s.f += 0.2; }
        }
        if (timer === 150) startFailure();
        return;
      }
      failureStep(p);
    },
    draw(g) {
      g.fillStyle = '#000';
      g.fillRect(0, 0, 640, 480);
      if (phase === 'room') {
        if (timer < 30 && screenshot) g.drawImage(screenshot, 0, 0);
        if (soul.visible) drawSprite(g, soul.sprite, 0, Math.round(soul.x), Math.round(soul.y));
        for (const s of shards) drawSprite(g, 'spr_heartshards', s.f, s.x, s.y);
        return;
      }
      vg.clearRect(0, 0, 320, 240);
      if (markerAlpha > 0) drawSprite(vg, 'spr_heart', 0, 156, 40, 0.5, 0.5, 0, markerAlpha);
      if (writer) writer.draw(vg);
      if (choice) choice.draw(vg);
      g.save();
      g.imageSmoothingEnabled = false;
      g.drawImage(view, 0, 0, 640, 480);
      if (fade > 0) {
        g.globalAlpha = fade;
        g.fillStyle = fadeColor;
        g.fillRect(0, 0, 640, 480);
      }
      g.restore();
    },
  };
}
