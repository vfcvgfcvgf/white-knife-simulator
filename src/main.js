import { createClock, FPS } from './core/clock.js';
import { createInput } from './core/input.js';
import { SCREEN_W, SCREEN_H } from './battle/config.js';
import { createTitleScene } from './scenes/title.js';
import { createPartyScene } from './scenes/party-select.js';
import { createGearScene } from './scenes/gear.js';
import { createSettingsScene } from './scenes/settings.js';
import { createModifierScene } from './scenes/modifiers.js';
import { createNoteScene } from './scenes/note.js';
import { createTouchControls } from './core/touch.js';
import { loadSettings, battleSong, loadCustomTrack, CUSTOM_SONG, kaizoFlags, hasSnowbreak } from './battle/settings.js';
import { createBattleScene } from './scenes/battle.js';
import { drawText } from './render/text.js';
import { loadAssets } from './core/assets.js';
import { initAudio, unlockAudio, audioSettings, mus, snd, audioDebug, setCustomSong } from './core/audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const input = createInput(window);
input.attachPointer(canvas);
const debug = { overlay: false, hitboxes: false };

const PARTY_KEY = 'kks.party';
function loadParty() {
  try {
    const p = JSON.parse(localStorage.getItem(PARTY_KEY));
    if (Array.isArray(p)) return p; // (an empty party is allowed)
  } catch { /* storage unavailable */ }
  return ['kris', 'susie', 'ralsei'];
}
function saveParty(p) {
  try { localStorage.setItem(PARTY_KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

const game = window.__kks = {
  party: loadParty(),
  lastSeed: null,
  scene: null,
  audio: audioDebug,
  kaizoFlags, // (for tests)
};

function setScene(s) {
  if (game.scene && game.scene.dispose) game.scene.dispose();
  // obj_knight_enemy CleanUp: room_speed = 30 (after Speedy Strikes)
  if (typeof clock !== 'undefined') clock.roomSpeed = FPS;
  game.scene = s;
}

// The menus share one song (the mod's file select
// music, kaizo_fileselect), which carry on between the title and the
// party screen.
let menuSong = null;
const menuMusic = {
  start() { if (!menuSong) menuSong = mus.loop('kaizo_fileselect', 1, 1); },
  fade(frames) { if (menuSong) mus.fade(menuSong, frames); },
  stop() { if (menuSong) { mus.stop(menuSong); menuSong = null; } },
};

function goTitle(choice = 0) {
  setScene(createTitleScene({
    initialChoice: choice,
    startMusic: menuMusic.start,
    fadeMusic: menuMusic.fade,
    preload: (id, sideB) => mus.preload(battleSong(loadSettings(), game.party.length, id === 'sideb' || sideB)),
    getParty: () => game.party,
    onSelect(id, ch, extra = {}) {
      if (id === 'party') { goParty(ch); return; }
      if (id === 'gear') { goGear(ch); return; }
      if (id === 'settings') { goSettings(ch); return; }
      if (id === 'modifiers') { goModifiers(ch); return; }
      menuMusic.stop();
      if (id === 'normal') startBattle();
      else if (id === 'sideb') startBattle(undefined, 'normal', true);
      else if (id === 'single') startBattle(undefined, 'practice', !!extra.sideB);
      else if (id === 'nohit') goNoHitNote(!!extra.sideB);
      else if (id === 'endless') startBattle(undefined, 'endless', !!extra.sideB);
    },
  }));
}

function goParty(returnChoice) {
  setScene(createPartyScene({
    party: game.party,
    onDone(p) {
      game.party = p;
      saveParty(p);
      goTitle(returnChoice);
    },
  }));
}

function goGear(returnChoice) {
  setScene(createGearScene({
    partyIds: game.party,
    onExit() { goTitle(returnChoice); },
  }));
}

// Before No Hit mode, the mod says how to leave it.
function goNoHitNote(sideB) {
  setScene(createNoteScene({
    text: '* (Press ESC at any time to exit No Hit mode.)',
    onDone() { startBattle(undefined, 'nohit', sideB); },
  }));
}

function goSettings(returnChoice) {
  setScene(createSettingsScene({
    onExit() { goTitle(returnChoice); },
  }));
}

// The code on the title: snd_free_all / snd_stop_all, then the modifier
// menu (with a bang).
function goModifiers(returnChoice) {
  menuMusic.stop();
  snd.stopAll();
  if (!hasSnowbreak()) snd.play('snd_badexplosion', 0.6, 1);
  setScene(createModifierScene({
    onExit() { goTitle(returnChoice); },
  }));
}

// ?sideb=1 makes every battle Side B (testing)
const SIDEB_PARAM = new URLSearchParams(location.search).get('sideb') === '1';
function startBattle(seed, mode = 'normal', sideB = SIDEB_PARAM) {
  game.lastSeed = seed ?? ((Math.random() * 0xffffffff) >>> 0);
  setScene(createBattleScene({
    partyIds: game.party,
    seed: game.lastSeed,
    // ?attack=atk_CrescentSlash starts the fight at that attack (testing)
    startAttack: new URLSearchParams(location.search).get('attack'),
    sideB,
    mode,
    setRoomSpeed(v) { clock.roomSpeed = v; },
    onExit(where, o = {}) {
      // (after the SOUL alone was cut down, Kris, Susie and Ralsei go back in)
      if (o.resetParty) game.party = ['kris', 'susie', 'ralsei'];
      if (where === 'retry') startBattle(undefined, mode, sideB);
      else goTitle();
    },
  }));
}

// One game frame: logic, then drawing. GameMaker runs every Draw event once
// per frame, and many objects change state while drawing (animation
// timers, afterimages, the Knight's bob), so drawing happens exactly once
// per simulated frame, not once per monitor refresh.
function step() {
  input.sample();
  if (input.takeDebugTap('F3')) debug.overlay = !debug.overlay;
  if (input.takeDebugTap('F4')) debug.hitboxes = !debug.hitboxes;
  if (input.takeDebugTap('KeyM')) audioSettings.muted = !audioSettings.muted;
  if (input.takeDebugTap('Escape') && game.scene.onEscape) game.scene.onEscape();
  game.scene.update(input);
  render();
}

const clock = createClock(step);
game.step = step; // for tests: advance exactly one frame

function render() {
  game.scene.draw(ctx, clock.frames, debug);
  if (debug.overlay) drawDebug();
}

function drawDebug() {
  const info = {
    fps: `${clock.fps.toFixed(1)} / ${FPS}`,
    frame: clock.frames,
    ...(game.scene.debugInfo ? game.scene.debugInfo() : {}),
  };
  const lines = Object.entries(info).map(([k, v]) => `${k}: ${v}`);
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(4, 4, 170, lines.length * 14 + 8);
  lines.forEach((l, i) => drawText(ctx, l, 10, 8 + i * 14, { size: 11, color: '#0f0', bold: false }));
}

// Scale the 640x480 canvas to fill the window. Sizes are worked out in
// screen (device) pixels, so with Windows display scaling (125%, 150%...)
// the game still grows: a whole number of screen pixels per game pixel
// keeps it sharp, and that is used whenever it fills at least 90% of the
// window; otherwise the game fills the window exactly.
function fit() {
  if (touch.enabled) { fitTouch(); return; }
  const dpr = window.devicePixelRatio || 1;
  const s = Math.min(window.innerWidth / SCREEN_W, window.innerHeight / SCREEN_H);
  const deviceScale = s * dpr;
  const whole = Math.floor(deviceScale);
  const scale = whole >= 1 && whole / deviceScale >= 0.9 ? whole / dpr : s;
  canvas.style.width = `${SCREEN_W * scale}px`;
  canvas.style.height = `${SCREEN_H * scale}px`;
}
// With the on-screen controls: sideways, the game sits between the d-pad
// and the buttons; upright, the game is on top and the controls below it.
function fitTouch() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const portrait = h > w;
  document.body.classList.toggle('portrait', portrait);
  const root = document.documentElement.style;
  let scale;
  if (portrait) {
    scale = Math.min(w / SCREEN_W, (h * 0.6) / SCREEN_H);
    const pad = Math.max(110, Math.min(w * 0.4, h - SCREEN_H * scale - 40, 220));
    root.setProperty('--pad', `${pad}px`);
    root.setProperty('--padx', `${Math.max(12, w * 0.05)}px`);
    root.setProperty('--pady', `${Math.max(16, (h - SCREEN_H * scale - pad) / 2)}px`);
  } else {
    const gutter = Math.min(190, w * 0.22);
    scale = Math.min((w - gutter * 2) / SCREEN_W, h / SCREEN_H);
    const side = (w - SCREEN_W * scale) / 2;
    const pad = Math.max(110, Math.min(side - 16, h * 0.45, 200));
    root.setProperty('--pad', `${pad}px`);
    root.setProperty('--padx', `${Math.max(8, (side - pad) / 2)}px`);
    root.setProperty('--pady', `${Math.max(12, h * 0.08)}px`);
  }
  canvas.style.width = `${SCREEN_W * scale}px`;
  canvas.style.height = `${SCREEN_H * scale}px`;
}
const touch = createTouchControls(input, { onLayout: () => fit() });
window.addEventListener('resize', fit);
fit();

document.addEventListener('visibilitychange', () => clock.reset());

function frame(now) {
  if (!game.paused) clock.tick(now);
  requestAnimationFrame(frame);
}

// Show a loading screen until the extracted sprites and fonts are in.
game.scene = {
  update() {},
  draw(c) {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 640, 480);
    drawText(c, 'loading...', 320, 230, { size: 12, align: 'center', color: '#808080' });
  },
};
canvas.focus();
requestAnimationFrame(frame);
// Browsers start audio only after the player presses something.
for (const ev of ['keydown', 'pointerdown', 'touchstart']) window.addEventListener(ev, unlockAudio, { capture: true });
window.addEventListener('gamepadconnected', unlockAudio);
// the Custom Music track picked on an earlier visit
const customTrack = loadCustomTrack().catch(() => null);
Promise.all([loadAssets(), initAudio(), customTrack]).then(([, , t]) => {
  if (t) setCustomSong(CUSTOM_SONG, t.bytes);
  goTitle();
  game.ready = true;
}).catch((e) => {
  game.scene = {
    update() {},
    draw(c) {
      c.fillStyle = '#000';
      c.fillRect(0, 0, 640, 480);
      drawText(c, 'Failed to load assets', 320, 220, { size: 12, align: 'center', color: '#ff6060' });
      drawText(c, String(e.message || e), 320, 240, { size: 12, align: 'center', color: '#808080' });
    },
  };
});
