// Gameplay numbers, taken from the decompiled Deltarune Chapter 3 (1.06)
// code with the Kaizo Roaring Knight v3.0 patch applied. Each value notes
// the script it comes from. Anything still marked PLACEHOLDER hasn't been
// ported yet.

export const SCREEN_W = 640;
export const SCREEN_H = 480;

// obj_heart (Create / Step)
export const SOUL = {
  speed: 4,            // global.sp = 4
  holdBreathSpeed: 5,  // obj_knight_enemy Step: HoldBreath ACT -> wspeed 5
  // Holding cancel (X) moves at ceil(speed * 0.5), unless X was already held
  // when the SOUL appeared (disableslow).
  slowFactor: 0.5,
  size: 20,            // spr_dodgeheart 20x20, origin top-left
  iframes: 30,         // scr_damage: global.inv = global.invc * 30 (invc = 1)
  // obj_heart Step: x clamped to the 640x320 battle area
  areaW: 640,
  areaH: 320,
};

// obj_grazebox: spr_grazemask is a 50x50 rectangle centred on the SOUL
// (obj_heart.x + 10, obj_heart.y + 10). Armor can scale it.
export const GRAZE = {
  half: 25,
  // obj_grazebox Collision: first touch gives grazepoints * factor TP,
  // every following frame of overlap gives grazepoints / 30 * factor.
  holdDivisor: 30,
  // Grazing shortens the enemy turn by timepoints (first) and
  // timepoints / 30 (held), only while turntimer >= 10.
};

// obj_growtangle: spr_battlebg_0 (75x75, origin 37,37) at scale 2,
// created at (320, 170). Its precise mask is a 2px ring, so 4px walls.
export const BOX = {
  x: 320,
  y: 170,
  scale: 2,
  sprite: 'spr_battlebg_0',
  color: '#00c000',    // merge_color(c_green, c_lime, 0.5)
};

// scr_bullet_init defaults
export const BULLET_DEFAULTS = {
  damage: 10,
  grazepoints: 1,
  timepoints: 1,
  destroyonhit: 1,
};

// TP. scr_gamestart: maxtension = 250; shown as a percentage.
export const TENSION = {
  max: 250,
  defend: 40,          // obj_battlecontroller Step: DEFEND -> scr_tensionheal(40)
};

export const DAMAGE = {
  defendNumerator: 2,  // scr_damage: DEFEND -> ceil(2 * dmg / 3)
  defendDenominator: 3,
  shadowMantle: 0.33,  // Kaizo: Shadow Mantle (armor 23) -> round(dmg * 0.33)
  noelle: 0.5,         // Kaizo: Noelle takes round(dmg * 0.5)
  minimum: 1,
  // Kaizo: in the Knight fight a downed member goes to -999 HP and does not
  // regain HP at the end of turns (scr_mnendturn skips it).
  downedHp: -999,
};

// Battle UI (obj_battlecontroller / scr_charbox)
export const UI = {
  panelHeight: 152,    // bpy
  boxWidth: 212,
  // xchunk per party size (scr_charbox)
  xchunk: { 1: [213], 2: [108, 322], 3: [0, 213, 426] },
  hpColor: { kris: '#00ffff', susie: '#ff00ff', ralsei: '#00ff00', noelle: '#ffff00' },
  panelBg: '#332033',  // merge(merge(c_purple, c_black, .7), c_dkgray, .5)
};

// scr_gamestart_chapter_override (Chapter 3) + scr_gamestart (base DF 2).
// Equipment adds to these later (Gear screen).
export const HEROES = {
  kris:   { name: 'KRIS',   charId: 1, maxhp: 160, at: 14, df: 2, mag: 0,  sprite: 'krisb',   head: 'spr_headkris',   bname: 'spr_bnamekris' },
  susie:  { name: 'SUSIE',  charId: 2, maxhp: 190, at: 18, df: 2, mag: 2,  sprite: 'susieb',  head: 'spr_headsusie',  bname: 'spr_bnamesusie' },
  ralsei: { name: 'RALSEI', charId: 3, maxhp: 140, at: 12, df: 2, mag: 11, sprite: 'ralsei',  head: 'spr_headralsei', bname: 'spr_bnameralsei' },
  noelle: { name: 'NOELLE', charId: 4, maxhp: 120, at: 5,  df: 1, mag: 13, sprite: 'noelleb', head: 'spr_headnoelle', bname: 'spr_bnamenoelle' },
};
export const PARTY_ORDER = ['kris', 'susie', 'ralsei', 'noelle']; // scr_fixparty order

// scr_encountersetup case 115 + obj_knight_enemy Step (Kaizo repositions
// smaller parties). Hero sprites are drawn at 2x from these top-left points.
export const HERO_POS = {
  3: [[126, 104], [80, 142], [58, 190]],
  2: [[104, 122], [68, 166]],
  1: [[80, 142]],
};

// scr_monstersetup type 104 + scr_encountersetup case 115
export const KNIGHT = {
  maxhp: 10000,
  at: 52,
  df: 5,
  x: 425,
  y: 78,
  finalHpFraction: 0.6, // k_finalhp: final stretch starts at 60% HP
};

export const ENEMY_TURN_FRAMES = 300; // PLACEHOLDER: test attack length
