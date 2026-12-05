// The mod's KAIZO OPTIONS (kaizo_options_init), kept in the browser
// instead of dr.ini. Each option cycles through its list when picked.
//
// "Custom Music" plays a track the player picks (the mod copies it to
// kaizocustom.ogg); here the file is kept in IndexedDB.

export const OPTIONS = [
  {
    name: 'Sword Color',
    desc: "Changes the color of the Knight's swords to help with visibility.",
    varname: 'swordtype',
    optlist: ['1/4', '2/4', '3/4', '4/4'],
    default_val: 0,
  },
  {
    name: 'Solo Music',
    desc: "Plays a different music track if you enter the Knight's battle with only one character.",
    varname: 'solomusic',
    optlist: ['OFF', 'ON'],
    default_val: 0,
  },
  {
    name: 'Custom Music',
    desc: 'Allows you to import a track to play during the Knight\'s battle. Overrides "Solo Music".',
    varname: 'custommusic',
    optlist: ['OFF', 'ON'],
    default_val: 0,
  },
  {
    name: 'Reduced Flashing',
    desc: 'Reduces the intensity of some visual effects.\n(Some attacks might look less cool, though...)',
    varname: 'lowflash',
    optlist: ['OFF', 'ON'],
    default_val: 0,
  },
  {
    name: 'Visible HP',
    desc: 'Displays the Knight\'s current health percentage instead of "???" on their HP bar.',
    varname: 'showhp',
    optlist: ['OFF', 'ON'],
    default_val: 0,
  },
  {
    name: 'Hit Counter',
    desc: "Displays a counter of how many times you've been hit in each attack during Practice Mode.",
    varname: 'hitcounter',
    optlist: ['OFF', 'ON'],
    default_val: 1,
  },
  // (stands in for the save file: in the mod, SnowGrave on Side A is
  // unlocked by what you did in earlier chapters)
  {
    name: 'Side A SnowGrave',
    desc: 'Noelle can use SnowGrave on Side A, as if unlocked in earlier chapters.',
    varname: 'sideasnowgrave',
    optlist: ['OFF', 'ON'],
    default_val: 0,
    sim: true,
  },
];

const KEY = 'kks.settings';
export const CUSTOM_SONG = 'kaizo_custom';

// kaizo_settings_init: every option from storage, or its default
export function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* storage unavailable */ }
  const s = {};
  for (const o of OPTIONS) {
    const v = Number(saved[o.varname]);
    s[o.varname] = Number.isInteger(v) && v >= 0 && v < o.optlist.length ? v : o.default_val;
  }
  // no imported track (it was never picked, or the browser lost it): OFF
  if (!customTrack) s.custommusic = 0;
  return s;
}

// kaizo_settings_save
export function saveSettings(s) {
  const out = {};
  for (const o of OPTIONS) out[o.varname] = s[o.varname];
  try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* ignore */ }
}

// kaizo_set_music("knight.ogg"): the battle song. Custom Music wins; Solo
// Music plays when only one member fights.
export function battleSong(settings, partySize, sideB) {
  if (settings.custommusic && customTrack) return CUSTOM_SONG;
  if (partySize === 1 && settings.solomusic) return sideB ? 'kaizoknight_alt_solo' : 'kaizoknight_solo';
  return sideB ? 'kaizoknight_alt' : 'kaizoknight';
}

// ---- the imported track ------------------------------------------------------
// { name, bytes } once loaded; null if there is none.
let customTrack = null;
export const customTrackName = () => (customTrack ? customTrack.name : '');

function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('kks', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function dbDo(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction('files', mode);
    const req = fn(tx.objectStore('files'));
    tx.oncomplete = () => { d.close(); resolve(req.result); };
    tx.onerror = () => { d.close(); reject(tx.error); };
  });
}

// At start-up: the track saved last time (if any).
export async function loadCustomTrack() {
  try {
    const t = await dbDo('readonly', (st) => st.get('custommusic'));
    if (t && t.bytes) customTrack = t;
  } catch { customTrack = null; }
  return customTrack;
}

export async function storeCustomTrack(name, bytes) {
  customTrack = { name, bytes };
  try { await dbDo('readwrite', (st) => st.put({ name, bytes }, 'custommusic')); } catch { /* kept for this visit only */ }
}

// Turning Custom Music off forgets the track (audio_destroy_stream).
export async function clearCustomTrack() {
  customTrack = null;
  try { await dbDo('readwrite', (st) => st.delete('custommusic')); } catch { /* ignore */ }
}

export const getCustomTrack = () => customTrack;

// ---- the hidden modifiers (obj_SUPERsecretkaizomenu) -------------------------
// global.kaizo_flag[0..19]. Like the mod, they aren't saved: they last until
// the game is closed (here, until the page is reloaded).
export const MODIFIERS = [
  { name: 'Kaizo Marathon', optlist: ['OFF', 'ON'], desc: 'Fight through both routes in one extra-long battle.', flag: 0 },
  { name: 'Tension Mode', optlist: ['DEFAULT', 'NONE', 'TROUBLE'], desc: 'Changes how TP gaining works during the fight.', flag: 1 },
  { name: 'Speedy Strikes', optlist: ['OFF', 'ON'], desc: 'Makes the game speed up by 2% each time a bullet hits you.', flag: 4 },
  { name: 'Shuffled Turns', optlist: ['OFF', 'ON', 'CHAOTIC'], desc: 'Randomizes the attack order for the fight. (outside of Roaring DELTA)', flag: 2 },
  { name: 'Shuffled Items', optlist: ['OFF', 'ON'], desc: "Randomizes your items during the fight.\nYou won't know what you use 'til you use it!", flag: 3 },
];
export const kaizoFlags = new Array(20).fill(0);
// k_modifiered: any modifier on
export const anyModifier = () => kaizoFlags.some((v) => v > 0);

// global.tempflag: kept for the whole visit (the game resets them only when
// it starts). [77]: the Knight's NONE-TP scene was already seen.
export const tempflag = {};

// ini "c25vd2JyZWFr" ("snowbreak", global.kaizo_sb): the secret ending was
// seen. From then on the modifier menu is empty and silent.
const SB_KEY = 'kks.snowbreak';
export function hasSnowbreak() {
  try { return Number(localStorage.getItem(SB_KEY)) > 0; } catch { return false; }
}
export function setSnowbreak() {
  try { localStorage.setItem(SB_KEY, '1'); } catch { /* ignore */ }
}

// ini "V29u" ("Won"): the fight was won once; the title then hints at the
// code for the modifier menu.
const WON_KEY = 'kks.won';
export function hasWon() {
  try { return Number(localStorage.getItem(WON_KEY)) > 0; } catch { return false; }
}
export function setWon() {
  try { localStorage.setItem(WON_KEY, '1'); } catch { /* ignore */ }
}

// Endless mode: the most turns survived, per side
export function loadEndlessBest(sideB) {
  try { return Number(localStorage.getItem(`kks.endless.${sideB ? 'b' : 'a'}`)) || 0; } catch { return 0; }
}
export function saveEndlessBest(sideB, turns) {
  try { localStorage.setItem(`kks.endless.${sideB ? 'b' : 'a'}`, String(turns)); } catch { /* private mode */ }
}
