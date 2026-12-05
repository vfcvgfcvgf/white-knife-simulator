// The party's equipment and inventory (global.charweapon / chararmor1 /
// chararmor2 / item), chosen in the Gear / Items menu and saved in the
// browser. In the mod these come from your Chapter 3 save; the default
// equipment is the one from the Chapter 3 save file the simulator was set up
// from.
import { WEAPONS, ARMORS, ITEMS } from '../data/gear.js';
import { HEROES, PARTY_ORDER } from './config.js';

const KEY = 'kks.gear';

// The default equipment, by character (1 Kris, 2 Susie, 3 Ralsei, 4 Noelle):
// Kris Saber10 / LodeStone / TennaTie, Susie Devilsknife / RoyalPin /
// ShadowMantle, Ralsei FiberScarf / Dealmaker / BlueRibbon, Noelle SnowRing /
// Silver Watch / RoyalPin.
export const DEFAULT_EQUIP = {
  weapon: { 1: 23, 2: 7, 3: 18, 4: 12 },
  armor1: { 1: 24, 2: 22, 3: 21, 4: 14 },
  armor2: { 1: 27, 2: 23, 3: 26, 4: 22 },
};

export const DEFAULT_GEAR = {
  ...JSON.parse(JSON.stringify(DEFAULT_EQUIP)),
  // global.item (12 slots): TensionMax, ReviveMint x3, ReviveDust, SpinCake,
  // Clubswich, ExecBuffet, DeluxeDinner x4
  items: [29, 2, 2, 2, 30, 7, 11, 38, 39, 39, 39, 39],
  gold: 1729,
  ribbon: 0,                               // global.flag[1037] (BlueRibbon on Ralsei)
};

// Every consumable you can pick (the mod's Shuffled Items list).
export const ITEM_POOL = [1, 1.1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 18.1, 18.2, 18.3, 18.4,
  22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 60, 61, 62, 63, 64, 65,
  66, 67, 68, 69, 70];

const clone = (o) => JSON.parse(JSON.stringify(o));
const SLOTS = ['weapon', 'armor1', 'armor2'];

// Equipment is kept per party: "kris", "kris,susie,ralsei"... (members in
// PARTY_ORDER), so each lineup remembers its own layout. Items and the
// BlueRibbon count are shared.
export function partyKey(partyIds) {
  return PARTY_ORDER.filter((id) => partyIds.includes(id)).join(',');
}
export function partyLabel(partyIds) {
  return PARTY_ORDER.filter((id) => partyIds.includes(id)).map((id) => id[0].toUpperCase() + id.slice(1)).join(' + ');
}

function readStore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && typeof s === 'object') return s;
  } catch { /* storage unavailable */ }
  return {};
}

// The gear for this party: its saved layout, or the default one.
export function loadGear(partyIds = []) {
  const g = clone(DEFAULT_GEAR);
  const s = readStore();
  const lay = s.layouts && s.layouts[partyKey(partyIds)];
  if (lay) for (const k of SLOTS) if (lay[k]) Object.assign(g[k], lay[k]);
  if (Array.isArray(s.items)) g.items = s.items.filter((i) => ITEMS[String(i)]).slice(0, 12);
  if (typeof s.ribbon === 'number') g.ribbon = s.ribbon;
  g.partyKey = partyKey(partyIds);
  return g;
}

// Saves this party's layout (and the shared items).
export function saveGear(g) {
  const s = readStore();
  const out = { v: 2, layouts: s.layouts || {}, items: g.items, ribbon: g.ribbon };
  if (g.partyKey) out.layouts[g.partyKey] = { weapon: g.weapon, armor1: g.armor1, armor2: g.armor2 };
  try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* ignore */ }
}

// Forget this party's layout, so it goes back to the default one.
export function resetLayout(g) {
  for (const k of SLOTS) g[k] = clone(DEFAULT_EQUIP[k]);
  const s = readStore();
  if (s.layouts) delete s.layouts[g.partyKey];
  const out = { v: 2, layouts: s.layouts || {}, items: g.items, ribbon: g.ribbon };
  try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* ignore */ }
}

export const weaponInfo = (id) => WEAPONS[String(id)] || WEAPONS['0'];
export const armorInfo = (id) => ARMORS[String(id)] || ARMORS['0'];
export const itemInfo = (id) => ITEMS[String(id)] || ITEMS['0'];

// global.itemat / itemdf / ... [char][0 weapon, 1 armor1, 2 armor2] and the
// battle stats (global.battleat = at + itemat[0] + itemat[1] + itemat[2]).
export function charGear(charId, g) {
  const slots = [weaponInfo(g.weapon[charId]), armorInfo(g.armor1[charId]), armorInfo(g.armor2[charId])];
  const base = Object.values(HEROES).find((h) => h.charId === charId);
  const sum = (k) => slots.reduce((t, s) => t + (s[k] || 0), 0);
  return {
    slots,
    weapon: g.weapon[charId],
    armor: [g.armor1[charId], g.armor2[charId]],
    at: base.at + sum('at'),
    df: base.df + sum('df'),
    mag: base.mag + sum('mag'),
    grazeamt: sum('grazeamt'),
    grazesize: sum('grazesize'),
    // global.itemelement / itemelementamount for the two armors
    elements: slots.slice(1).map((s) => ({ element: s.element || 0, amount: s.elementamount || 0 })),
  };
}
