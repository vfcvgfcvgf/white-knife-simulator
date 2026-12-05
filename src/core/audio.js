// GameMaker's audio functions on Web Audio, as Deltarune's sound scripts
// use them (snd_play, snd_play_x, snd_stop, snd_volume, snd_pitch,
// mus_loop, mus_fade, ...).
//
// - A sound plays at its asset's volume times the instance gain
//   (audio_sound_gain), and at the instance pitch (audio_sound_pitch, which
//   changes speed and pitch together, like playbackRate).
// - snd_stop(asset) stops every playing instance of that sound.
// - Times for fades are in frames (the scripts pass frames * 1000 / fps).
// - Browsers only allow sound after a key press or click. The audio
//   context is made (suspended) while the game loads, so every sound effect
//   is fetched and decoded before the first input; the first input resumes
//   it. Music asked for before that starts then.

import { FPS } from './clock.js';

const A = {
  ctx: null,
  master: null,
  meta: {},
  buffers: new Map(),   // name -> AudioBuffer
  loading: new Map(),   // name -> Promise
  insts: new Set(),
  unlocked: false,
  musicCache: [],       // decoded songs kept, most recent first
  custom: new Map(),    // name -> file bytes, for songs from the player's own files
  volume: 1,
  muted: false,
};

const SETTINGS_KEY = 'kks.audio';
try {
  const s = JSON.parse(localStorage.getItem(SETTINGS_KEY));
  if (s) { A.volume = s.volume ?? 1; A.muted = !!s.muted; }
} catch { /* storage unavailable */ }
const saveSettings = () => {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ volume: A.volume, muted: A.muted })); } catch { /* ignore */ }
};

export async function initAudio(base = 'assets/') {
  try {
    const res = await fetch(`${base}audio.json`);
    A.meta = await res.json();
    A.base = base;
  } catch { A.meta = {}; }
  // Make the context now (it stays suspended until the first input) and
  // decode every sound effect while the game loads, so none of them has to
  // wait for its file when it is first played.
  createContext();
  if (A.ctx) for (const [name, m] of Object.entries(A.meta)) if (!m.music) load(name);
}

function createContext() {
  if (A.ctx) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  A.ctx = new Ctx({ latencyHint: 'interactive' });
  A.master = A.ctx.createGain();
  A.master.gain.value = A.muted ? 0 : A.volume;
  A.master.connect(A.ctx.destination);
}

// Called on the first key press / click.
export function unlockAudio() {
  if (A.unlocked) {
    if (A.ctx && A.ctx.state === 'suspended' && !document.hidden) A.ctx.resume();
    return;
  }
  createContext();
  if (!A.ctx) return;
  A.unlocked = true;
  if (!document.hidden) A.ctx.resume();
  for (const [name, m] of Object.entries(A.meta)) if (!m.music) load(name);
  // Instances asked for before the first input (the title music).
  for (const i of [...A.insts]) {
    if (i.src || i.stopped) continue;
    if (i.loop) { i.created = A.ctx.currentTime; startInst(i); }
    else A.insts.delete(i); // a sound effect from before: too late now
  }
}

function load(name) {
  if (A.buffers.has(name)) return Promise.resolve(A.buffers.get(name));
  if (A.loading.has(name)) return A.loading.get(name);
  const m = A.meta[name];
  if (!m || !A.ctx) return Promise.resolve(null);
  const bytes = A.custom.has(name)
    ? Promise.resolve(A.custom.get(name).slice(0)) // decoding takes the buffer
    : fetch(A.base + m.file).then((r) => r.arrayBuffer());
  const p = bytes
    .then((b) => A.ctx.decodeAudioData(b))
    .then((buf) => {
      A.buffers.set(name, buf);
      A.loading.delete(name);
      if (m.music) touchMusic(name);
      return buf;
    })
    .catch(() => { A.loading.delete(name); return null; });
  A.loading.set(name, p);
  return p;
}

// Decoded songs are big (tens of MB), so only the two most recently used
// are kept; the others are freed once nothing plays them. (Freeing every
// song as soon as it stopped made Retry decode the battle music again, so
// it started late.)
const MUSIC_KEEP = 2;
function touchMusic(name) {
  A.musicCache = [name, ...A.musicCache.filter((n) => n !== name)];
  for (const n of A.musicCache.slice(MUSIC_KEEP)) {
    if (!instancesOf(n).length) {
      A.buffers.delete(n);
      A.musicCache = A.musicCache.filter((x) => x !== n);
    }
  }
}

function startInst(i) {
  if (!A.unlocked) return;
  const buf = A.buffers.get(i.name);
  if (!buf) {
    if (!A.ctx) return;
    load(i.name).then((b) => {
      // A sound effect that arrives late is dropped; looping music starts.
      if (b && !i.stopped && !i.src && (i.loop || A.ctx.currentTime - i.created < 0.15)) startInst(i);
      else if (!i.src) A.insts.delete(i);
    });
    return;
  }
  const src = A.ctx.createBufferSource();
  src.buffer = buf;
  src.loop = i.loop;
  src.playbackRate.value = i.pitch;
  const gain = A.ctx.createGain();
  gain.gain.value = i.gainValue;
  src.connect(gain);
  gain.connect(A.master);
  src.onended = () => {
    if (i.src === src) { i.ended = true; A.insts.delete(i); }
  };
  const offset = i.offset || 0;
  src.start(0, offset);
  if (A.meta[i.name] && A.meta[i.name].music) touchMusic(i.name);
  i.src = src;
  i.gain = gain;
  i.startedAt = A.ctx.currentTime;
  // track position (seconds into the sound), kept up to date when the
  // pitch changes
  i.posBase = offset;
  i.posTime = A.ctx.currentTime;
}

// audio_sound_get_track_position
function trackPos(i) {
  if (!i.src) return i.offset || 0;
  let pos = i.posBase + (A.ctx.currentTime - i.posTime) * i.pitch;
  const dur = i.src.buffer ? i.src.buffer.duration : 0;
  if (dur > 0) pos = i.loop ? pos % dur : Math.min(pos, dur);
  return pos;
}

const assetVol = (name) => (A.meta[name] ? A.meta[name].vol : 1);

// audio_play_sound(sound, priority, loop)
function playSound(name, loop = false) {
  if (!name || !A.meta[name]) return null;
  const i = {
    name,
    loop,
    pitch: 1,
    vol: 1,
    get gainValue() { return assetVol(this.name) * this.vol; },
    src: null,
    gain: null,
    stopped: false,
    ended: false,
    created: A.ctx ? A.ctx.currentTime : 0,
  };
  A.insts.add(i);
  if (A.unlocked) startInst(i);
  else if (loop && A.ctx) load(name); // decode the title music before the first input
  return i;
}

const instancesOf = (x) => {
  if (!x) return [];
  if (typeof x === 'string') return [...A.insts].filter((i) => i.name === x);
  return A.insts.has(x) ? [x] : [];
};

// audio_sound_gain(index, gain, time in frames)
function gain(x, v, frames = 0) {
  for (const i of instancesOf(x)) {
    i.vol = v;
    if (i.gain) {
      const g = i.gain.gain;
      const now = A.ctx.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      if (frames > 0) g.linearRampToValueAtTime(i.gainValue, now + frames / FPS);
      else g.setValueAtTime(i.gainValue, now);
    }
  }
}

function stopInst(i) {
  i.stopped = true;
  A.insts.delete(i);
  if (i.src) { try { i.src.stop(); } catch { /* already stopped */ } }
}

export const snd = {
  // snd_play(sound, volume = 1, pitch = 1); also snd_play_x / snd_play_pitch
  play(name, vol = 1, pitch = 1) {
    const i = playSound(name, false);
    if (!i) return null;
    if (vol !== 1) gain(i, vol, 0);
    if (pitch !== 1) snd.pitch(i, pitch);
    return i;
  },
  loop(name) { return playSound(name, true); },
  stop(x) { for (const i of instancesOf(x)) stopInst(i); },
  stopAll() { for (const i of [...A.insts]) stopInst(i); },
  volume(x, v, frames = 0) { gain(x, v, frames); },
  pitch(x, p) {
    p = Math.min(256, Math.max(1 / 256, p)); // audio_sound_pitch's range
    for (const i of instancesOf(x)) {
      if (i.src) {
        i.posBase = trackPos(i);
        i.posTime = A.ctx.currentTime;
        i.src.playbackRate.value = p;
      }
      i.pitch = p;
    }
  },
  isPlaying(x) { return instancesOf(x).length > 0; },
  // audio_sound_get_track_position / audio_sound_set_track_position
  trackPosition(x) { const i = instancesOf(x)[0]; return i ? trackPos(i) : 0; },
  setTrackPosition(x, pos) {
    for (const i of instancesOf(x)) {
      i.offset = Math.max(0, pos);
      if (i.src) {
        const old = i.src;
        old.onended = null;
        try { old.stop(); } catch { /* already stopped */ }
        i.src = null;
        const g = i.gain;
        startInst(i);
        if (g && i.gain && g !== i.gain) i.gain.gain.value = g.gain.value;
      }
    }
  },
  getPitch(x) { const i = instancesOf(x)[0]; return i ? i.pitch : 1; },
  // audio_pause_sound / audio_resume_sound
  pause(x) {
    for (const i of instancesOf(x)) {
      if (!i.src || i.paused) continue;
      i.offset = trackPos(i);
      i.pausedGain = i.gain ? i.gain.gain.value : null;
      const old = i.src;
      old.onended = null;
      try { old.stop(); } catch { /* already stopped */ }
      i.src = null;
      i.paused = true;
    }
  },
  resume(x) {
    for (const i of instancesOf(x)) {
      if (!i.paused) continue;
      i.paused = false;
      startInst(i);
      if (i.gain && i.pausedGain !== null) i.gain.gain.value = i.pausedGain;
    }
  },
};

// A song from a file the player picked (the "Custom Music" option). null
// bytes removes it.
export function setCustomSong(name, bytes) {
  for (const i of instancesOf(name)) stopInst(i);
  A.buffers.delete(name);
  A.musicCache = A.musicCache.filter((n) => n !== name);
  if (!bytes) { A.custom.delete(name); delete A.meta[name]; return; }
  A.custom.set(name, bytes);
  A.meta[name] = { music: true, vol: 1 };
}

// Whether the browser can play these bytes (a picked file might not be audio).
export async function canDecode(bytes) {
  createContext();
  if (!A.ctx) return false;
  try { await A.ctx.decodeAudioData(bytes.slice(0)); return true; } catch { return false; }
}

// Music volume (global.flag[16]) is 1.
export const mus = {
  // mus_loop_ext(song, volume, pitch)
  loop(name, vol = 1, pitch = 1) {
    const i = playSound(name, true);
    if (!i) return null;
    gain(i, vol, 0);
    snd.pitch(i, pitch);
    return i;
  },
  // mus_fade(song, frames): the gain goes to 0; the song keeps playing.
  fade(i, frames) { gain(i, 0, frames); },
  volume(i, v, frames) { gain(i, v, frames); },
  stop(i) { snd.stop(i); },
  preload(name) { return load(name); },
};

// Master volume, 0..1, and mute (M).
export const audioSettings = {
  get volume() { return A.volume; },
  set volume(v) {
    A.volume = Math.max(0, Math.min(1, Math.round(v * 10) / 10));
    if (A.master && !A.muted) A.master.gain.value = A.volume;
    saveSettings();
  },
  get muted() { return A.muted; },
  set muted(m) {
    A.muted = !!m;
    if (A.master) A.master.gain.value = A.muted ? 0 : A.volume;
    saveSettings();
  },
};

document.addEventListener('visibilitychange', () => {
  if (!A.ctx || !A.unlocked) return;
  if (document.hidden) A.ctx.suspend();
  else A.ctx.resume();
});

// For tests and the debug overlay: what is playing right now.
export const audioDebug = () => ({
  state: A.ctx ? (A.unlocked ? A.ctx.state : 'locked') : 'none',
  latency: A.ctx ? Math.round(((A.ctx.baseLatency || 0) + (A.ctx.outputLatency || 0)) * 1000) : null,
  playing: [...A.insts].map((i) => i.name + (i.src ? '' : ' (waiting)')),
  loaded: [...A.buffers.keys()].length,
});
