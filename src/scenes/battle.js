// The Knight battle. Every frame follows GameMaker's order: the battle
// controller's logic (menus, FIGHT bars, turn timer), the Knight's turn
// logic, then every instance's events (room.step), then collisions. Drawing
// is depth-sorted like the game: background, darkener, heroes, box, Knight,
// SOUL, bullets, with the HUD at the battle controller's depth.

import { createRng } from '../core/rng.js';
import {
  createParty, applyBulletDamage, isPartyDead, kaizoTarget, partyArmorCount, randomTargetOld,
} from '../battle/party.js';
import { TENSION, KNIGHT, HERO_POS } from '../battle/config.js';
import { createHud, stepHud, drawPanel, drawTensionBar } from '../render/hud.js';
import { drawText } from '../render/text.js';
import { createDmgWriters } from '../render/dmgwriter.js';
import { createWriter, createFace, createTextGlobals } from '../render/writer.js';
import { drawSprite, getSprite, drawBitmapText, textWidth } from '../core/assets.js';
import { createMenu } from '../battle/menu.js';
import { oflash, afterimageFast } from '../battle/spells.js';
import { createFight, fightDamage, DMG_COLOR } from '../battle/fight.js';
import {
  createRoom, collisionRect, collisionPoint, collisionCircle, instancesCollide, isA, newId,
} from '../gml/runtime.js';
import { lerpvar, scriptDelayed, scriptRepeat, shakeObj, doom, afterimage } from '../gml/base.js';
import { createBackground } from '../battle/background.js';
import { grazeCollision } from '../battle/objects.js';
import { ATTACK_TABLE, SIDE_B_CHANGES, FIRST_ATTACK, ATTACK_ORDER } from '../attacks/table.js';
import { boxPosition, configureBox, heartTarget, spawnAttack, isPorted } from '../attacks/setup.js';
import { pointDirection, pointDistance, gmlRound } from '../core/gml.js';
import { createPractice, PRACTICE_MESSAGES } from '../battle/practice.js';
import { loadSettings, battleSong, kaizoFlags, anyModifier, tempflag, setWon, setSnowbreak, loadEndlessBest, saveEndlessBest } from '../battle/settings.js';
import { snd, mus } from '../core/audio.js';
import { loadGear, itemInfo } from '../battle/loadout.js';
import { mergeColor } from '../gml/helpers.js';
import { createSnowbreakEnd } from './credits.js';
import { createKnightGameOver } from './gameover.js';

// global.charname
const CHARNAME = { kris: 'Kris', susie: 'Susie', ralsei: 'Ralsei', noelle: 'Noelle' };
// global.spell[char] at the start of Chapter 3 (scr_gamestart)
const SPELLS = { 1: [7], 2: [4, 11], 3: [3, 2], 4: [2, 8, 9] };

// scr_spellinfo (the battle-menu fields): name, description, target
// (0 = none, 1 = ally, 2 = enemy) and TP cost (out of 250).
// `gear` gives global.charweapon: Devilsknife (Susie, 7) makes Rude Buster
// cost 100; ThornRing (Noelle, 13) halves IceShock.
function spellinfo(id, flag1045 = 0, gear = null) {
  const weapon = (c) => (gear ? gear.weapon[c] : 0);
  switch (id) {
    case 2: return { name: 'Heal Prayer', desc: 'Heal#Ally', target: 1, cost: 80 };
    case 3: return { name: 'Pacify', desc: 'Spare#TIRED foe', target: 2, cost: 40 };
    case 4: return { name: 'Rude Buster', desc: 'Rude#Damage#', target: 2, cost: weapon(2) === 7 ? 100 : 125 };
    case 7: return { name: 'ACT', desc: 'Use#action', target: 0, cost: 0 };
    case 8: return { name: 'Sleep Mist', desc: 'Spare#TIRED foes', target: 0, cost: 80 };
    case 9: return { name: 'IceShock', desc: 'Damage#w/ ICE', target: 2, cost: weapon(4) === 13 ? 40 * 0.5 : 40 };
    // Kaizo (Side B, Ralsei alone): learnt in the TP-bar scene
    case 9.1: return { name: 'FireShock', desc: 'Lower HP=#Damage+', target: 2, cost: 90 };
    // cost = maxtension * 2, halved by the ThornRing (Noelle on the weird
    // route, so in Side B)
    case 10: return { name: 'SnowGrave', desc: 'Fatal', target: 0, cost: weapon(4) === 13 ? 250 * 2 * 0.5 : 250 * 2 };
    case 11: return { name: 'UltraHeal', desc: 'Best#healing', target: 1, cost: 225 - gmlRound(flag1045 * 2.5) };
    default: return { name: ' ', desc: 'None', target: 0, cost: -1 };
  }
}

// obj_basicattack per character (obj_heroparent finishattacktimer)
const HIT_SPRITE = {
  kris: null, // default spr_attack_cut1, image_speed 0.334, maxindex 3
  susie: { sprite: 'spr_attack_mash2', speed: 0.5, maxindex: 4 },
  ralsei: { sprite: 'spr_attack_slap1', speed: 0.5, maxindex: 4 },
  noelle: { sprite: 'spr_attack_slap2', speed: 0.5, maxindex: 4 },
};


export function createBattleScene({ partyIds, seed, sideB: weird = false, onExit, startAttack = null, mode = 'normal', setRoomSpeed = () => {} }) {
  // The hidden modifiers (get_kaizoflag): 0 Kaizo Marathon, 1 Tension Mode,
  // 2 Shuffled Turns, 3 Shuffled Items, 4 Speedy Strikes
  const kflag = (i) => kaizoFlags[i] || 0;
  // `weird` is the Weird Route save (global.flag[456]: the party's look,
  // Noelle's SnowGrave, the music); `sideB` is the Knight's Side B
  // (k_sideb). Kaizo Marathon starts on Side A either way and switches
  // to Side B halfway through.
  let sideB = weird && !kflag(0);
  // No Hit mode (nohitmode): one hit and the fight starts over
  const nohit = mode === 'nohit';
  // Endless (the simulator's own mode): the Knight can't be beaten, his
  // attacks go round and round in the mod's order, each lap 10% faster;
  // the score is the turns you last.
  const endless = mode === 'endless';
  const endlessRun = { lap: 1, best: endless ? loadEndlessBest(weird) : 0, newBest: false, frac: 0 };
  const rng = createRng(seed);
  // global.charweapon / chararmor1 / chararmor2 / item from the Gear menu
  // (this party's own equipment layout)
  const gear = loadGear(partyIds);
  const settings = loadSettings();
  const party = createParty(partyIds, gear);
  for (const m of party) m.faceaction = 0;
  // global.spell[char][...] for this battle
  const spellList = Object.fromEntries(Object.entries(SPELLS).map(([k, v]) => [k, v.slice()]));
  // Side B is the weird route (global.flag[456]): Noelle comes with SnowGrave
  if (weird) spellList[4].push(10);
  // Side A SnowGrave (unlocked in the mod by the save file's earlier chapters)
  else if (settings.sideasnowgrave) spellList[4].push(10);
  const hud = createHud();
  const dmg = createDmgWriters();

  const room = createRoom({
    rng,
    sideB,
    // KAIZO OPTIONS (global.kaizo_swordtype, kaizo_lowflash, ...)
    settings,
    swordType: settings.swordtype,
    screenShake: true,
    input: null,
    heart: null,
    box: null,
    g: { turntimer: 0, invc: 1, inv: -1, sp: 4 },
    collisionRect, collisionPoint, collisionCircle,
    snd,
  });

  // obj_battlecontroller's movenoise / selnoise / grazenoise / damagenoise /
  // laznoise: set by anything during the frame, played once by the
  // controller's Step (so a sound plays at most once a frame).
  const NOISES = { move: 'snd_menumove', graze: 'snd_graze', sel: 'snd_select', damage: 'snd_damage', laz: 'snd_laz_c' };
  const noises = new Set();
  room.noise = (kind) => noises.add(kind);
  const flushNoises = () => {
    for (const k of ['move', 'graze', 'sel', 'damage', 'laz']) if (noises.has(k)) snd.play(NOISES[k]);
    noises.clear();
  };

  // The battle music (kaizo_set_music("knight.ogg") -> snd_init, then
  // obj_battlecontroller Create: mus_loop_ext(batmusic, 1, 1)). Side B plays
  // the alternate mix; "Solo Music" a solo version when only one member
  // fights; "Custom Music" the player's own track.
  const batmusic = mus.loop(battleSong(settings, party.length, weird), 1, 1);

  // The battle controller is the oldest instance: its HUD draws at its
  // depth (5), fixed to the view.
  const viewFixed = (fn) => (g) => {
    g.save();
    g.translate(room.camera.x, room.camera.y);
    fn(g);
    g.restore();
  };

  createBackground(room);

  // obj_knight_enemy, made by scr_monster_makeinstance at monstermake
  // (425, 78); its Create takes ystart/y from the cutscene Knight.
  const knight = room.create(KNIGHT.x, KNIGHT.y, 'obj_knight_enemy');
  // kaizo_atkorder: the 27 attacks (Shuffled Turns: in a random order;
  // scr_array_shuffle calls randomize() first), then Suspense and Roaring
  // DELTA.
  const ORDER_BASE = ATTACK_ORDER.slice(0, 27);
  function atkShuffler() {
    rng.randomize();
    const mine = ORDER_BASE.slice();
    const yours = [];
    while (mine.length > 0) {
      const i = rng.irange(0, mine.length - 1);
      yours.push(mine[i]);
      mine.splice(i, 1);
    }
    knight.kaizo_atkorder = [...yours, 'atk_KnightGlow', 'atk_RoaringDelta'];
  }
  if (kflag(2) > 0) atkShuffler();
  else knight.kaizo_atkorder = ATTACK_ORDER.slice();
  const order = () => knight.kaizo_atkorder;
  // (Endless: no hit ever ends the fight)
  if (endless) knight.dont_fucking_kill_the_knight = true;
  knight.ystart = 100;
  knight.y = knight.ystart + 8;
  Object.assign(knight, {
    hp: KNIGHT.maxhp,
    maxhp: KNIGHT.maxhp,
    damagecounter: 0,
    damagereduction: 0.18,
    attack: knight.kaizo_atkorder[0],
    // kaizo_resumeAT / kaizo_phase4 / kaizo_prevatk, haveusedroaring, k_finalhp
    kaizo_resumeAT: knight.kaizo_atkorder[0],
    kaizo_phase4: knight.kaizo_atkorder[25],
    kaizo_prevatk: '',
    kaizo_finalstretch: 0,
    haveusedroaring: false,
    k_finalhp: KNIGHT.finalHpFraction,
    progamer: true,
    endcon: 0,
    // Side B: GLOOM per character (1..4), its drain timers, the "shivers
    // from GLOOM" messages already shown, and the TP-bar scene
    k_gloom: [0, 0, 0, 0, 0],
    k_glt: [0, 0, 0, 0, 0],
    k_gemit: [0, 0, 0, 0, 0],
    k_gtext: [false, false, false, false, false],
    k_tpscene: 0,
    k_didspell: 0,
    k_nospellsaw: 0,
    k_fshock: 0,
    k_fburn: 0,
    k_nhscene: 0,
    k_sgscene: 0,
    k_freeze: [0, 0, 0, 0, 0],
    k_sgcaster: 0,
    k_sgtarget: 0,
    k_sgnum: 0,
    k_sgpit: 0.7,
    k_sgvol: 0,
    k_sgcyc: 0,
    k_sgdmg: 0,
    // the secret ending
    k_scscene: 0,
    k_skiptextdelay: [],
    k_rsh: 0,
    k_nsh: 0,
    k_nhstar: null,
    k_lowc: 0,
    // any modifier on (the Knight's "Really pushing the limits" lines are off)
    k_modifiered: anyModifier(),
    // Speedy Strikes (k_spdmod): the game speed, raised 2% a hit
    k_spdmod: nohit ? 0 : kflag(4),
    k_speed: 1,
    k_spdinc: 0,
    k_spframe: 0,
    k_spdflash: 0,
    damagereductiontimer: 0,
    // obj_knight_enemy Create: k_showhp = global.kaizo_showhp
    k_showhp: settings.showhp,
    monsterstatus: 0,
    burndmg: 0,
    k_lastpro: true,
  });
  // user event 12: global.monsterx / monstery
  knight.monsterx = knight.x + knight.sprite_width / 2 - 14;
  knight.monstery = knight.y + knight.sprite_height / 2 - 44;
  room.knight = knight;

  // Heroes (obj_heroparent), depth 200 - slot * 20.
  room.heroes = party.map((m) => {
    const [hx, hy] = HERO_POS[party.length][m.slot];
    const h = room.create(hx, hy, 'obj_heroparent');
    h.depth = 200 - m.slot * 20;
    room.fire(h, 'setup', m, weird);
    return h;
  });
  const heroOf = (slot) => room.heroes[slot];

  for (const m of party) {
    m.charname = CHARNAME[m.id];
    m.action = 0;     // global.charaction (1 FIGHT, 2 MAGIC/SPARE, 9 ACT, 10 DEFEND)
    m.faceaction = 0; // global.faceaction (the head icon / ready pose)
    m.special = 0;    // global.charspecial (the spell)
    m.target = 0;     // global.chartarget
  }
  const charpos = (charId) => { const m = party.find((p) => p.charId === charId); return m ? m.slot : -1; };
  const havechar = (charId) => party.some((p) => p.charId === charId);
  const charUp = (charId) => party.some((p) => p.charId === charId && p.hp > 0);

  let tSiner = 0; // obj_battlecontroller t_siner
  // obj_battlecontroller / battle globals
  const blankSpell = () => ({ spell: 0, cost: -1, name: ' ', desc: 'None', target: 0, special: 0 });
  const B = {
    myfight: 0,
    mnfight: 0,
    bmenuno: 0,
    charturn: 0,
    bmenucoord: Array.from({ length: 20 }, () => [0, 0, 0]),
    tension: 0,
    temptension: [0, 0, 0, 0],
    tensionselect: 0,
    acting: [0, 0, 0],
    actingsingle: [0, 0, 0],
    actingsimul: [0, 0, 0],
    actingtarget: [0, 0, 0],
    actingchoice: [0, 0, 0],
    currentactingchar: 0,
    onebuffer: -1,
    twobuffer: -1,
    lbuffer: -1,
    rbuffer: -1,
    spelldelay: 10,
    pendingCost: 0,
    battlespell: [0, 1, 2].map(() => Array.from({ length: 24 }, blankSpell)),
    battleactcount: [0, 0, 0],
    flag1045: 0, // UltraHeal uses
    // global.item (13 slots, the last always empty) and obj_battlecontroller
    // tempitem[slot][charturn]: each member picks from what the ones before
    // them left.
    item: Array.from({ length: 13 }, (_, i) => (i < 12 ? gear.items[i] || 0 : 0)),
    tempitem: [],
  };
  room.B = B;
  // tempitem[i][j] = global.item[i] (obj_battlecontroller Create)
  B.tempitem = Array.from({ length: 13 }, (_, i) => [0, 1, 2, 3].map(() => B.item[i]));
  const tempitem = (i, t) => (B.tempitem[i] ? B.tempitem[i][t] || 0 : 0);

  // scr_tensionheal: global.tension is capped at maxtension only (a negative
  // amount, e.g. grazing with a negative graze-TP factor, can take it below 0)
  // Tension Mode NONE gives no TP at all; TROUBLE makes TP hurt the party
  // (scr_tensiondamage): the share of 250 TP gained comes off a member's max
  // HP. global.tptarget / tpmult, set just before each call, say who
  // (-1: nobody, for the TP that keeps coming while a bullet stays grazed).
  B.tptarget = 0;
  B.tpmult = 1;
  const addTension = (v) => {
    if (kflag(1) === 1) v = 0;
    B.tension = Math.min(TENSION.max, B.tension + v);
    if (kflag(1) === 2) {
      const tpamt = v / 250;
      if (B.tptarget === -1) v = 0;
      if (B.tpmult < 0) B.tpmult = 1;
      if (v > 0) {
        const reminv = room.g.inv;
        room.g.inv = -1;
        room.g.inv = tensionDamage(tpamt) ? 2 : reminv;
      }
    }
  };
  const tpFrom = (target, mult) => { B.tptarget = target; B.tpmult = mult; };
  room.tpFrom = tpFrom;
  room.addTension = addTension;
  room.kaizoflag = kflag;

  // The Knight's ACTs (scr_monstersetup type 104): Kris gets Check and
  // HoldBreath; the others an S/R/N-Action, which become HoldBreath when
  // Kris isn't in the party.
  const ACT = (name, desc = '', cost = 0, actor = 0) => ({ can: 1, name, desc, cost, actor, simul: 0 });
  const withKris = havechar(1);
  knight.acts = {
    // (Side B adds X-Slash, actor 11, 62.5 TP: Kris alone)
    1: sideB ? [ACT('Check', 'Useless#analysis'), ACT('HoldBreath'), ACT('X-Slash', 'Physical#damage', 62.5, 11)]
      : [ACT('Check', 'Useless#analysis'), ACT('HoldBreath')],
    2: [ACT(withKris ? 'S-Action' : 'HoldBreath')],
    3: [ACT(withKris ? 'R-Action' : 'HoldBreath')],
    4: [ACT(withKris ? 'N-Action' : 'HoldBreath')],
  };
  Object.assign(knight, {
    myself: 0,
    hittarget: 0,
    flash: 0, becomeflash: 0, fsiner: 0,
    acting: 0, actingsus: 0, actingral: 0, actingnoe: 0,
    actcon: 0, actconsus: 0, actconral: 0, actconnoe: 0,
    checkcount: 0, holdbreathcount: knight.holdbreathcount || 0, sactcount: 0, ractcount: 0, nactcount: 0,
    k_didspell: 0,
    aoedamage: false,
    name: 'Knight',
  });

  // scr_spellmenu_setup: each member's MAGIC list is their ACTs (if any)
  // followed by their spells. An entry keeps its "special" colour after an
  // ACT is removed (battlespellspecial isn't cleared), like the game.
  function spellMenuSetup() {
    for (let i = 0; i < 3; i++) {
      const m = party[i];
      const list = B.battlespell[i];
      for (let fj = 0; fj < 6; fj++) {
        list[fj].spell = 0;
        if (!m) continue;
        const a = knight.acts[m.charId][fj];
        if (a && a.can === 1) {
          list[fj].spell = -1;
          if (B.battleactcount[i] < fj + 1) B.battleactcount[i] = fj + 1;
          list[fj].cost = a.cost;
          list[fj].name = a.name;
          list[fj].desc = a.desc;
          list[fj].target = m.charId === 1 ? 0 : 2;
          list[fj].special = m.charId;
        }
      }
    }
    for (let i = 0; i < 3; i++) {
      const m = party[i];
      for (let fj = 0; fj < 12; fj++) {
        const ib = B.battleactcount[i] + fj;
        const id = m ? (spellList[m.charId][fj] || 0) : 0;
        const info = spellinfo(id, B.flag1045, gear);
        const e = B.battlespell[i][ib];
        e.spell = id;
        e.cost = info.cost;
        e.name = info.name;
        e.desc = info.desc;
        e.target = info.target;
      }
    }
  }
  spellMenuSetup();

  let state = 'battle';
  let stateFrame = 0;
  let turn = 1;
  let fight = null;
  let fightFade = null;   // the bars keep fading out into the enemy turn
  let current = null;     // attack table entry this turn
  let rtimer = 0;
  let attacked = 0;
  let reset = 0;
  let alarm2 = -1;
  let message = weird
    ? '* The Roaring Knight appeared^1.&* Something seems wrong.'
    : '* The Roaring Knight appeared.';
  let lastInput = null;

  const entry = (key) => ({ key, ...ATTACK_TABLE[key], ...(sideB ? SIDE_B_CHANGES[key] : null) });

  // ---- text: obj_writer + obj_face (scr_battletext) -----------------------
  const G = createTextGlobals();
  room.text = G;
  const texts = [];
  let menuText = null; // battlewriter (the flavour text in the menu)
  function battleText(msgs, { menu = false } = {}) {
    const face = createFace(G, 26, 380);
    const writer = createWriter(G, msgs, { x: 30, y: 376, rng, snd, dialoguer: 1, facer: 1, face });
    const t = { writer, face, menu };
    const extra = {
      id: newId(),
      // the menu text sits behind the panel (depth 10) while a submenu is open
      get depth() { return t.menu ? (B.bmenuno === 0 && B.myfight === 0 ? 3 : 10) : 0; },
      draw: viewFixed((g) => {
        if (!writer.dead) {
          writer.drawEvent(!!(lastInput && lastInput.pressed.confirm), !!(lastInput && lastInput.held.cancel));
          writer.render(g);
        }
        face.draw(g, drawSprite);
      }),
    };
    t.extra = extra;
    texts.push(t);
    room.extras.push(extra);
    return t;
  }
  // scr_battletext_default: no face, text type 4
  function battleTextDefault(msgs) {
    G.fc = 0;
    G.typer = 4;
    return battleText(msgs);
  }
  // (i_ex(obj_writer): Susie's speech bubble counts too)
  const writerExists = () => texts.some((t) => !t.writer.dead) || balloonWriting();
  function closeTexts() {
    for (const t of texts) t.writer.destroy();
  }
  function pruneTexts() {
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      if (t.writer.dead && t.face.dead) {
        texts.splice(i, 1);
        const k = room.extras.indexOf(t.extra);
        if (k >= 0) room.extras.splice(k, 1);
      }
    }
  }

  // Single Attack mode = the mod's Practice Mode.
  const practice = mode === 'practice' ? createPractice({
    room,
    hitcounter: !!settings.hitcounter,
    sideB,
    inMenu: () => B.myfight === 0 && B.mnfight === 0 && state === 'battle',
    canRun: (key) => !!ATTACK_TABLE[key] && isPorted(entry(key)),
    attackInfo: (key) => ({ name: ATTACK_TABLE[key].name, phase: ATTACK_TABLE[key].phase }),
    setTension: (v) => { B.tension = v; },
    startAttack: (key) => {
      knight.attack = key;
      for (const m of party) { m.action = 0; m.faceaction = 0; }
      knight.hittarget = 0;
      closeTexts();
      B.myfight = -1;
      beginEnemyTalk();
    },
    endAttackEarly: () => {
      room.g.turntimer = 0;
      // scr_kaizo_killobjs_prac
      for (const o of ['obj_bulletparent', 'obj_collidebullet', 'obj_afterimage', 'obj_bulletgenparent',
        'obj_dbulletcontroller', 'obj_darkener', 'obj_growtangle']) room.destroyAll(o);
      knight.visible = true;
      knight.image_alpha = 1;
    },
    exit: () => onExit('title'),
  }) : null;
  if (practice) {
    room.practice = practice;
    message = PRACTICE_MESSAGES[rng.irandom(PRACTICE_MESSAGES.length - 1)];
  }

  // Next attack the simulator can run, following the mod's order.
  function nextPorted(from) {
    let k = from;
    for (let i = 0; i < 40 && k && ATTACK_TABLE[k]; i++) {
      if (isPorted(entry(k))) return k;
      k = ATTACK_TABLE[k].next;
    }
    return order()[0];
  }
  knight.attack = nextPorted(startAttack && ATTACK_TABLE[startAttack] ? startAttack : order()[0]);
  if (startAttack && ATTACK_ORDER.includes(knight.attack)) {
    // (testing: as if the fight had got here; an attack in phase 4 is
    // "the final stretch", so HP is set below the 60% line)
    const i = ATTACK_ORDER.indexOf(knight.attack);
    knight.kaizo_resumeAT = ATTACK_ORDER[i >= 25 ? 11 : i];
  }

  // The attack after this one (obj_knight_enemy Step, at the end of the
  // enemy turn): the next in the order; after Multislash 3 back to
  // Quickslash, unless the Knight is below k_finalhp and hasn't used Roaring
  // DELTA yet, which sends him to phase 4 (Starstorm 4 -> Multislash 3 ->
  // Suspense -> Roaring DELTA) and then back where he was.
  function nextAttack() {
    if (endless) return endlessNext();
    const order = knight.kaizo_atkorder;
    let atkID = order.indexOf(knight.attack);
    let ratkID = atkID + 1;
    if (ratkID >= 25) ratkID = 11;
    let nextID = atkID + 1;
    const endmg = knight.hp < knight.maxhp * knight.k_finalhp;
    let realphase = 1;
    if (atkID >= 10) realphase = 2;
    if (atkID >= 19) realphase = 3;
    if (atkID >= 25) realphase = 4;
    if (nextID >= 27 && (!endmg || knight.haveusedroaring)) nextID = 11;
    if (atkID >= 28) {
      knight.attack = knight.kaizo_resumeAT;
      atkID = order.indexOf(knight.attack);
    } else {
      knight.attack = order[nextID];
      atkID = nextID;
    }
    if (realphase < 4) knight.kaizo_resumeAT = order[ratkID];
    let msg = entry(knight.attack).msg;
    if (endmg && knight.haveusedroaring === false && realphase !== 4) {
      realphase = 4;
      knight.kaizo_prevatk = knight.attack;
      knight.attack = knight.kaizo_phase4;
      msg = entry(knight.attack).msg;
      atkID = order.indexOf(knight.attack);
    }
    // Shuffled Turns: the next attack is a surprise
    if (kflag(2) > 0 && atkID < 27) msg = '* The Knight waits idly.';
    if (knight.haveusedroaring === true && knight.kaizo_prevatk !== 'atk_RoaringDelta') {
      msg = '* A powerful hit should be enough! Make your move!';
      if (knight.hp <= knight.maxhp * 0.4) {
        knight.kaizo_block = 0;
        msg = "* The enemy's guard has dropped. Make your move!";
      }
    }
    if (realphase !== 4) msg = downMessages(msg);
    if (knight.kaizo_prevatk === 'atk_RoaringDelta') {
      msg = "* The enemy's guard falters, just for a moment...";
      if (knight.progamer === true) msg = '* Kris coughed.&* The enemy pauses in wonder...';
      if (sideB && knight.progamer === true) {
        msg = "\\ck* Well, aren't you something special...^2?&* Go ahead.";
        knight.didfullnohit = 1;
        knight.turnsafternohit = 0;
        knight.curhp = knight.hp;
        knight.idlesprite = 'spr_roaringknight_idle2';
      }
      // Kaizo Marathon: Side A is over; Side B starts from Starstorm 1
      if (kflag(0) && !sideB) msg = startMarathonSideB();
    } else if (knight.didfullnohit) {
      // Side B, after a Roaring DELTA without a hit: the Knight talks
      const hit = knight.curhp > knight.hp;
      if (knight.progamer === true) {
        knight.turnsafternohit++;
        const t = knight.turnsafternohit;
        if (t === 1) msg = hit ? '\\ck* Come on now...&* That surely isn\'t your best hit.' : '\\ck* Now what are you waiting for?';
        if (t === 2) msg = hit ? "\\ck* After all that, you're not putting your all into it...?" : '\\ck* The guts to play with such a feat^1.&* Intriguing...';
        if (t === 3) msg = hit ? '\\ck* Strange..^1.&* Very strange...' : "\\ck* If you insist on wasting your chance, so be it, I suppose.";
        if (t <= 3) {
          if (hit) knight.curhp = knight.hp;
          knight.idlesprite = 'spr_roaringknight_idle2';
        }
        if (t >= 4) msg = '\\ck* ...';
      } else if (hit) {
        msg = '\\ck* And with a little mistake^1, the perfection falls...';
        knight.didfullnohit = false;
      } else {
        msg = '\\ck* A pity such a prime moment to strike was put to waste.';
        knight.didfullnohit = false;
      }
    }
    if (knight.kaizo_prevatk === order[18] && sideB && knight.progamer === true) {
      msg = "\\ck* Not a scratch yet, hm...^1?&* Impressive.";
    }
    if (knight.phase > 1 && knight.k_didspell && knight.k_nospellsaw) {
      knight.k_nospellsaw = 0;
      msg = "\\ck* Couldn't keep up without spells after all, huh...^1?&* What a shame.";
    }
    if (!knight.progamer && knight.k_lastpro) {
      knight.k_lastpro = 0;
      if (knight.kaizo_prevatk === 'atk_RoaringDelta') msg = '\\ck* So close^1, yet so far from perfection...';
    }
    if (knight.k_fburn === 0 && knight.k_fshock > 1) {
      knight.k_fburn = 1;
      msg = '\\ck* No more holding back, hm^1?&* Guess I struck a nerve...';
    }
    if (!knight.k_modifiered && knight.haveusedroaring && knight.hp <= knight.maxhp * 0.2 && havechar(4)) {
      if (knight.k_lowc === 0) {
        knight.k_lowc = 1;
        msg = "\\ck* Really pushing the limits...^1?&* That won't get you anywhere...";
      } else if (B.tension >= 250 && knight.k_lowc === 1) {
        knight.k_lowc = 2;
        msg = '\\ck* ...';
      }
    }
    // (an attack the simulator can't run yet is skipped)
    if (!isPorted(entry(knight.attack))) {
      knight.attack = nextPorted(knight.attack);
      msg = entry(knight.attack).msg;
    }
    return msg || '* The Knight stands before you.';
  }
  // obj_knight_enemy Step, its first lines: Speedy Strikes (room_speed goes
  // up 2% for each hit and stays up), Kaizo Marathon's HP (150%; Side A
  // ends at 110%) and Shuffled Items' secret picks (k_pitem), drawn again
  // at the start and at the end of every enemy turn.
  const VALID_ITEMS = [1, 1.1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 18.1, 18.2, 18.3, 18.4, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70];
  B.k_pitem = [0, 0, 0];
  function knightModStep() {
    const k = knight;
    if (k.k_spdmod) {
      if (k.damagereductiontimer === 0) {
        k.k_speed = 1;
        k.k_spdinc = 0;
        k.k_spframe = 0;
      } else if (k.damagereductiontimer > 0) {
        if (k.k_spdinc > 0) {
          k.k_spdflash = 1;
          k.k_speed += 0.02;
          k.k_spdinc--;
        }
        if (k.k_speed > 1 && !endless) {
          const fpsL = Math.floor(30 * k.k_speed);
          const fpsF = 30 * k.k_speed - fpsL;
          k.k_spframe += fpsF;
          if (k.k_spframe >= 1) {
            setRoomSpeed(fpsL + 1);
            k.k_spframe--;
          } else {
            setRoomSpeed(fpsL);
          }
        }
      }
    }
    endlessSpeed();
    k.damagereductiontimer++;
    if (k.damagereductiontimer === 1 && party.length === 0) zpStart();
    if (k.damagereductiontimer === 1 && kflag(0)) {
      k.hp = k.maxhp * 1.5;
      k.k_finalhp = 1.1;
    }
    const drt = k.damagereductiontimer;
    if (kflag(3) && drt > 1 && (drt < 5 || (B.mnfight === 2 && room.g.turntimer <= 1))) {
      for (let i = 0; i < 3; i++) B.k_pitem[i] = VALID_ITEMS[rng.irange(0, VALID_ITEMS.length - 1)];
    }
  }
  // the Speedy Strikes speed, top right (Draw GUI)
  function drawSpeed(g) {
    const k = knight;
    if (!k.k_spdmod) return;
    const str = `${String(Math.round(Math.min(k.k_speed * 100, 999))).padStart(3, ' ')}%`;
    const col = mergeColor('#ffffff', '#0000ff', Math.max(0, Math.min(1, k.k_spdflash)));
    const w = textWidth('fnt_mainbig', 'A');
    const fl = k.k_spdflash;
    if (k.k_spdflash > 0) k.k_spdflash -= 0.1;
    for (let i = 1; i <= str.length; i++) {
      const x = 554 + w * i + rng.range(-fl, fl) * 2;
      const y = 8 + 2 * i + rng.range(-fl, fl) * 2;
      const ch = str[i - 1];
      for (const [dx, dy] of [[-2, 0], [-2, -2], [-2, 2], [2, 0], [2, 2], [2, -2], [0, 2], [0, -2]]) {
        drawBitmapText(g, 'fnt_mainbig', ch, x + dx, y + dy, { color: col });
      }
      drawBitmapText(g, 'fnt_mainbig', ch, x, y, { color: '#000000' });
    }
  }

  // Kaizo Marathon, after Side A's Roaring DELTA: the Knight turns to Side
  // B (with Side B's attack changes and X-Slash for Kris) and starts over
  // from the first attack, at the HP he has left.
  function startMarathonSideB() {
    sideB = true;
    room.sideB = true;
    knight.k_finalhp = 0.6;
    knight.haveusedroaring = false;
    knight.damagereduction = 0.2;
    knight.phase = 1;
    knight.kaizo_finalstretch = 0;
    knight.phase4turn = 0;
    const acts = knight.acts[1];
    if (!acts.some((a) => a.name === 'X-Slash')) acts[2] = ACT('X-Slash', 'Physical#damage', 62.5, 11);
    let msg = entry('atk_Starstorm1').msg;
    if (kflag(2) > 0) {
      atkShuffler();
      msg = '* The Knight waits idly.';
    }
    const o = order();
    knight.attack = o[0];
    knight.kaizo_prevatk = '';
    knight.kaizo_phase4 = o[25];
    knight.kaizo_resumeAT = o[0];
    knight.chargeuptimer = 0;
    return msg;
  }

  // scr_act_charsprite / scr_act_charsprite_end: the member hidden and an
  // animated copy shown in their place
  const actSprites = [];
  function actCharSprite(h, sprite, speed) {
    if (!h) return null;
    h.image_alpha = 0;
    h.state = 0;
    h.member.faceaction = 0;
    const m = room.create(h.x, h.y, 'obj_marker');
    m.sprite_index = sprite;
    m.image_speed = speed;
    m.image_xscale = 2;
    m.image_yscale = 2;
    m.depth = 20 - room.camera.y / 40;
    oflash(room, m);
    const a = room.create(m.x, m.y, 'obj_afterimage', { sprite_index: sprite, image_index: 0, image_speed: 0, image_xscale: 2, image_yscale: 2 });
    a.hspeed = 2.5;
    a.depth = m.depth + 1;
    const b = room.create(m.x, m.y, 'obj_afterimage', { sprite_index: sprite, image_index: 0, image_speed: 0, image_xscale: 2, image_yscale: 2 });
    b.image_alpha = 0.6;
    b.hspeed = 5;
    b.depth = m.depth + 2;
    actSprites.push(m);
    return m;
  }
  function actCharSpriteEnd() {
    for (const m of actSprites) if (!m.dead) room.destroy(m);
    actSprites.length = 0;
    for (const h of room.heroes) {
      if (h.image_alpha === 0) {
        h.image_alpha = 1;
        h.acttimer = 0;
        h.state = 0;
        h.member.faceaction = 0;
      }
    }
  }

  // The turn-end messages for members who fell this turn (shown once
  // each), and on Side B for members who are filling with GLOOM.
  function downMessages(msg) {
    const has = (id) => party.find((m) => m.charId === id);
    const fr = knight.k_freeze || [0, 0, 0, 0, 0];
    let down = 0;
    let kris = '';
    let susie = '';
    let ralsei = '';
    let noelle = '';
    const k = has(1);
    if (!knight.krisdownmessage && k && k.hp < 1) {
      kris = sideB ? "* Can't move your body.&" : '* Kris collapsed in silence.&';
      if (rng.irange(1, 100) <= 1) kris = '* Kris is now dead.&'; // kaizo_funchance(100)
      if (fr[1]) kris = '* Kris was frozen solid.&';
      down++;
      knight.krisdownmessage = true;
      msg = kris;
    }
    const su = has(2);
    if (!knight.susiedownmessage && su && su.hp < 1) {
      susie = fr[2] ? '* Susie succumbed to the cold.&' : "* Susie's demise was expected.&";
      down++;
      knight.susiedownmessage = true;
      msg = susie;
    }
    const ra = has(3);
    if (!knight.ralseidownmessage && ra && ra.hp < 1) {
      ralsei = fr[3] ? '* Ralsei was encased in ice.&' : "* Ralsei's hope was shattered.&";
      down++;
      knight.ralseidownmessage = true;
      msg = ralsei;
    }
    const no = has(4);
    if (!knight.noelledownmessage && no && no.hp < 1) {
      noelle = sideB ? '* She was used up.&' : "* Noelle's breath goes cold.&";
      down++;
      knight.noelledownmessage = true;
      msg = noelle;
    }
    if (down === 2) msg = kris + susie + ralsei + noelle;
    if (down === 0 && sideB) {
      let g = '';
      const lines = { 1: '* Kris shivers coldly from GLOOM.&', 2: "* GLOOM fogs Susie's thoughts.&", 3: '* Ralsei trembles due to GLOOM.&', 4: "* Noelle's GLOOM froze her.&" };
      for (let i = 1; i <= 4; i++) {
        if (!knight.k_gtext[i] && knight.k_gloom[i] >= 36) {
          g += lines[i];
          knight.k_gtext[i] = true;
        }
      }
      if (g !== '') msg = g;
    }
    return msg;
  }

  // Endless: the next attack in the order, Suspense and Roaring DELTA
  // included; after Roaring DELTA a new lap starts from the top.
  function endlessNext() {
    const o = knight.kaizo_atkorder;
    let id = o.indexOf(knight.attack) + 1;
    if (id >= o.length) {
      id = 0;
      endlessRun.lap++;
      knight.haveusedroaring = false;
      if (kflag(2) > 0) atkShuffler(); // Shuffled Turns: a new order each lap
      snd.play('snd_great_shine');
      oflash(room, knight);
    }
    knight.attack = nextPorted(knight.kaizo_atkorder[id]);
    let msg = entry(knight.attack).msg;
    if (kflag(2) > 0 && knight.kaizo_atkorder.indexOf(knight.attack) < 27) msg = '* The Knight waits idly.';
    if (id === 0) msg = `* Lap ${endlessRun.lap}. The Knight speeds up.`;
    return downMessages(msg);
  }
  // Endless speed: +10% a lap, on top of Speedy Strikes
  function endlessSpeed() {
    if (!endless) return;
    const mul = (1 + 0.1 * (endlessRun.lap - 1)) * (knight.k_spdmod ? knight.k_speed : 1);
    if (mul <= 1) return;
    const fps = 30 * Math.min(mul, 9.99);
    const whole = Math.floor(fps);
    endlessRun.frac += fps - whole;
    if (endlessRun.frac >= 1) { endlessRun.frac--; setRoomSpeed(whole + 1); } else setRoomSpeed(whole);
  }

  // obj_knight_enemy user event 0, as the enemy turn starts
  function startOfAttack() {
    // Shuffled Turns CHAOTIC: a new order every turn, each place kept
    if (kflag(2) === 2) {
      const o = knight.kaizo_atkorder;
      const atkID = o.indexOf(knight.attack);
      const atkIDR = o.indexOf(knight.kaizo_resumeAT);
      const atkID4 = o.indexOf(knight.kaizo_phase4);
      atkShuffler();
      const n = knight.kaizo_atkorder;
      knight.attack = n.at(atkID);
      knight.kaizo_phase4 = n.at(atkID4);
      knight.kaizo_resumeAT = n.at(atkIDR);
      if (!isPorted(entry(knight.attack))) knight.attack = nextPorted(knight.attack);
    }
    // Kaizo Marathon: Side B begins with a flash
    if (kflag(0) && knight.attack === order()[0] && sideB) {
      snd.play('snd_great_shine');
      oflash(room, knight);
      for (const [hs, vs] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
        const a = afterimage(room, knight);
        a.hspeed = hs;
        a.vspeed = vs;
        a.friction = 0.1;
      }
      const sc = room.create(knight.monsterx, knight.monstery, 'obj_afterimage_screen');
      sc.xrate = 0.02;
      sc.yrate = 0.02;
      sc.faderate = 0.04;
      sc.draw_end = true;
    }
    if (practice) return;
    const id = order().indexOf(knight.attack);
    if (id >= 19) knight.kaizo_finalstretch = 1;
    if (id >= 25 && id < 27) knight.kaizo_phase4 = order()[id + 1];
    // attackSetVar
    if (knight.attack === 'atk_RoaringDelta') knight.haveusedroaring = true;
  }

  const setState = (s) => {
    state = s;
    stateFrame = 0;
    // scr_gameover / the end of the fight: snd_stop_all
    // Endless: the run is over; no game over screen, just the score
    if (s === 'gameover' && endless) {
      state = s = 'endless';
      setRoomSpeed(30);
      const score = turn - 1;
      if (score > endlessRun.best) {
        endlessRun.best = score;
        endlessRun.newBest = true;
        saveEndlessBest(weird, score);
      }
    }
    if (s === 'gameover' || s === 'victory' || s === 'endless') snd.stopAll();
    // scr_gameover (or, after Roaring DELTA's last blow, straight to
    // PLACE_FAILURE): the mod's game over
    if (s === 'gameover') {
      let shot = null;
      if (!knightAltLoss && lastCanvas) {
        shot = document.createElement('canvas');
        shot.width = lastCanvas.width;
        shot.height = lastCanvas.height;
        shot.getContext('2d').drawImage(lastCanvas, 0, 0);
        snd.play('snd_hurt1');
      }
      endScene = createKnightGameOver({
        screenshot: shot,
        heart: lastHeart,
        knightAlt: knightAltLoss,
        shattered: soulShattered,
        reachedFinal: knight.reachedFinal,
        mantle: party.some((m) => m.armor[0] === 23 || m.armor[1] === 23),
        weird,
        onRetry: (o) => onExit('retry', o),
        onGiveUp: () => onExit('title'),
      });
    }
    // the secret ending's credits (the wind and drones keep playing)
    if (s === 'credits') {
      mus.stop(batmusic);
      endScene = createSnowbreakEnd({ songs, rng, onDone: () => onExit('title') });
    }
  };
  let endScene = null;
  let lastCanvas = null;
  let lastHeart = null;     // global.heartx / hearty
  let knightAltLoss = false; // global.tempflag[75]
  let soulShattered = false; // global.tempflag[98]

  // ---- HUD, menus, FIGHT bars and damage numbers, drawn in depth order --------
  const menu = createMenu({
    B,
    party,
    knight,
    heroes: room.heroes,
    noise: (k) => room.noise(k),
    charpos,
    charUp,
    othersStanding: () => party.some((p) => p.charId !== 1 && p.hp > 0),
    othersInParty: () => party.filter((p) => p.charId !== 1).length,
    knightActs: (charId) => knight.acts[charId] || [],
    knightName: () => knight.name,
    showHp: () => !!knight.k_showhp, // the mod's "Visible HP" option
    tempitem,
    itemInfo,
    itemconsumeb,
    itemshiftTemp,
    tensionItem,
    spellinfo: (id) => spellinfo(id, B.flag1045, gear),
    spellconsumeb,
    // DEFEND: global.tptarget = charturn, tpmult = -0.25
    tensionheal: (v) => { tpFrom(B.charturn, -0.25); addTension(v); },
    kaizoflag: kflag,
    nexthero,
    prevhero,
  });
  room.extras.push(
    {
      id: 0,
      depth: 5,
      draw: viewFixed((g) => {
        const active = B.myfight === 0 && state === 'battle' ? B.charturn : -1;
        drawPanel(g, hud, party, active, B.bmenucoord[0][Math.max(0, Math.min(2, B.charturn))], sideB ? knight.k_gloom : null);
        menu.draw(g);
      }),
    },
    { id: 1, depth: 1, draw: viewFixed((g) => drawTensionBar(g, hud, B, tpSliced())) },
    { id: 3, depth: 1, draw: viewFixed((g) => { if (fightFade) fightFade.draw(g); }) },
  );
  const dmgExtra = { id: newId(), depth: 0, draw: (g) => dmg.draw(g) };
  room.extras.push(dmgExtra);
  const addDmg = (o) => { dmg.add(o); dmgExtra.id = newId(); };

  // ---- scr_damage / scr_damage_all, called by bullets ----------------------
  function hurt(res) {
    const h = heroOf(res.target.slot);
    if (!room.exists('obj_shake')) room.create(0, 0, 'obj_shake');
    h.hurt = 1;
    h.hurttimer = 0;
    const heart = room.find('obj_heart');
    if (heart) heart.dmgnoise = 1;
    // dmgwriter at (x, y + myheight - 24); doomtype 12 = red SWOON here
    const x = h.x;
    const y = h.y + h.myheight - 24;
    if (res.downed) addDmg({ x, y, value: 0, message: 13, messageColor: '#ff0000' });
    else addDmg({ x, y, value: res.dmg });
  }
  // scr_damage: `element` of the instance doing the damage, if it has one
  const bulletElement = (b) => (b && typeof b.element === 'number' ? b.element : 0);
  // the bullet's own target (bullets default to 0)
  const presetTarget = (b) => (b && typeof b.target === 'number' && b.target >= 0 ? b.target : 0);
  // Side B (scr_damage): a sixth of the hit (at least 10) becomes GLOOM,
  // and a hit over 120 is cut to 84%.
  function sideBPre(damage) {
    if (!sideB) return { damage, gloom: 0 };
    let gloom = Math.ceil(damage / 6);
    if (gloom < 10) gloom = 10;
    if (damage > 120) damage = Math.ceil(damage * 0.84);
    return { damage, gloom };
  }
  // GLOOM: HP that will drain away a point at a time during the next enemy
  // turns. It can't take the last HP point, and stops at 45 (and Noelle with
  // the ThornRing gets none).
  function addGloom(m, gloom, cap = true) {
    if (!sideB || !m) return;
    const g = knight.k_gloom;
    if (m.hp > 1 && !practice) {
      if (m.charId === 4 && m.weapon === 13) gloom = 0;
      g[m.charId] += gloom;
      g[m.charId] = Math.min(g[m.charId], m.hp - 1);
      if (cap && g[m.charId] > 45) g[m.charId] = 45;
    } else {
      g[m.charId] = 0;
    }
  }
  // scr_tensiondamage (Tension Mode TROUBLE). Returns true when the whole
  // party is down (global.inv then becomes 2).
  function tensionDamage(perc) {
    const up = (sl) => !!party[sl] && party[sl].hp > 0;
    if (!up(0) && !up(1) && !up(2)) return true;
    let target = B.tptarget;
    if (room.exists('obj_heart')) {
      target = knight.aoedamage ? 3 : rng.choose(0, 1, 2, 1, 2);
      room.with('obj_knight_roaring2', (o) => { o.hp_visible = 1; });
    }
    if (target < 3 && !up(target)) target = randomTargetOld(party, rng);
    if (target === 4) {
      // scr_party_hpaverage: floor(total HP / total max HP)
      const avg = () => {
        let hp = 0; let max = 0;
        for (const m of party) { hp += m.hp; max += m.maxhp; }
        return hp > 0 ? Math.floor(hp / max) : 0;
      };
      const ratio = (sl) => (party[sl] ? party[sl].hp / party[sl].maxhp : 0);
      target = randomTargetOld(party, rng);
      if (ratio(target) < avg() / 2) target = randomTargetOld(party, rng);
      if (ratio(target) < avg() / 2) target = randomTargetOld(party, rng);
      if (target === 0 && ratio(target) < 0.35) target = randomTargetOld(party, rng);
    }
    if (room.exists('obj_knight_roaring2')) perc = 0.01;
    const targets = target === 3 ? room.heroes : [heroOf(target)];
    for (const h of targets) if (h) { h.hurt = 1; h.hurttimer = 0; }
    snd.stop('snd_bump');
    snd.play('snd_bump', 1.25, 1);
    snd.play('snd_bump', 1, 1);
    // the orange number above the member, added to while it's still up
    const tpdmg = (h, n) => {
      const w = h.tpdmg;
      if (!w || !dmg.has(w) || w.killactive) {
        h.tpdmg = dmg.add({ x: h.x, y: h.y + h.myheight - 48, value: n, type: room.exists('obj_heart') ? -10 : -11, delay: -1, delaytimer: -2 });
      } else {
        w.value += n;
        w.kill = 0;
        w.killtimer = 12;
        w.delay = -1;
      }
    };
    const down = (h, m) => {
      if (m.hp > 0) return;
      if (h.tpdmg && dmg.has(h.tpdmg)) dmg.list.splice(dmg.list.indexOf(h.tpdmg), 1);
      h.tpdmg = null;
      if (m.hp <= -999) addDmg({ x: h.x, y: h.y + h.myheight - 24, value: 0, message: 13, messageColor: '#ff0000' });
      else addDmg({ x: h.x, y: h.y + h.myheight - 24, value: 0, message: 1, messageColor: '#ff0000' });
    };
    const gloomClamp = (m) => {
      if (!sideB) return;
      if (m.hp > 1 && !practice) knight.k_gloom[m.charId] = Math.min(knight.k_gloom[m.charId], m.hp - 1);
      else knight.k_gloom[m.charId] = 0;
    };
    const hit = (m, t) => {
      m.hp -= t;
      if (m.hp <= 0) {
        m.hp = -999;
        m.downed = true;
      }
    };
    if (target < 3) {
      const m = party[target];
      const h = heroOf(target);
      const t = Math.ceil(m.maxhp * perc);
      if (m.hp <= 0) {
        m.hp -= gmlRound(t / 4);
      } else {
        hit(m, t);
        tpdmg(h, t);
        down(h, m);
      }
      gloomClamp(m);
    } else {
      for (const m of party) {
        if (m.hp < 0) continue;
        const t = Math.ceil(m.maxhp * perc);
        hit(m, t);
        gloomClamp(m);
        const h = heroOf(m.slot);
        tpdmg(h, t);
        down(h, m);
      }
    }
    return !up(0) && !up(1) && !up(2);
  }
  room.scrDamage = (b) => {
    if (room.g.inv >= 0) return;
    const pre = sideBPre(b.damage);
    knight.progamer = false;
    if (kflag(4)) knight.k_spdinc = 1; // Speedy Strikes
    // During Roaring DELTA every hit is true damage: no defence, no Kaizo
    // targeting, no Shadow Mantle / Noelle / DEFEND / element reduction.
    const truedamage = room.exists('obj_knight_roaring2');
    let slot;
    if (truedamage) {
      slot = presetTarget(b);
      if (slot < 3 && !(party[slot] && party[slot].hp > 0)) slot = randomTargetOld(party, rng);
    } else {
      slot = kaizoTarget(party, rng, knight, presetTarget(b));
    }
    if (practice) practice.onHit();
    const res = applyBulletDamage(party, pre.damage, slot, !!practice, bulletElement(b), truedamage);
    if (res) {
      hurt(res);
      addGloom(res.target, pre.gloom);
    }
    room.g.inv = room.g.invc * 30;
  };
  // scr_damage_maxhp(fraction, ignore_defend, nonlethal): a hit worth a
  // fraction of the target's max HP (Splitter's slash takes all of it).
  // Only a single-target hit (aoedamage false) picks its target the Kaizo
  // way and gets Shadow Mantle's halving and Noelle's 3/4; a hit on the
  // whole party (scr_damage_all_maxhp) gets neither.
  function damageMaxhp(slot, frac, ignoreDefend, nonLethal) {
    const m = party[slot];
    if (!m) return;
    if (!knight.aoedamage) {
      if (m.armor[0] === 23 || m.armor[1] === 23) frac /= 2;
      if (m.charId === 4) frac *= 0.75;
    }
    let t = Math.ceil(m.maxhp * frac);
    let gloom = 0;
    if (sideB) {
      // a quarter becomes GLOOM
      gloom = Math.ceil(t / 4);
      t = Math.ceil(t * 0.75);
    }
    if (m.action === 10 && !ignoreDefend) t = Math.ceil(t / 1.5);
    if (nonLethal) t = Math.min(Math.max(t, 1), m.hp - 1);
    if (practice) {
      practice.onHit();
      m.hp = m.maxhp + t;
    }
    let shown = t;
    if (m.hp <= 0) {
      shown = gmlRound(t / 4);
      m.hp -= shown;
    } else {
      m.hp -= t;
      if (m.hp <= 0) {
        shown = gmlRound(m.hp + 999);
        m.hp = -999;
        m.downed = true;
      }
    }
    m.hurtTimer = 15;
    hurt({ target: m, dmg: shown, downed: m.downed });
    addGloom(m, gloom, false);
  }
  room.scrDamageMaxhp = (b, frac = 1, ignoreDefend = false, nonLethal = false) => {
    if (room.g.inv >= 0) return;
    knight.progamer = false;
    if (kflag(4)) knight.k_spdinc = 1; // Speedy Strikes
    let slot = presetTarget(b);
    if (slot < 3 && !(party[slot] && party[slot].hp > 0)) slot = randomTargetOld(party, rng);
    if (!knight.aoedamage && !room.exists('obj_knight_roaring2')) slot = kaizoTarget(party, rng, knight, slot);
    damageMaxhp(slot, frac, ignoreDefend, nonLethal);
    room.g.inv = room.g.invc * 30;
  };
  // scr_damage_all_maxhp: every standing member, with aoedamage on
  room.scrDamageAllMaxhp = (b, frac = 1, ignoreDefend = false, nonLethal = false) => {
    if (room.g.inv >= 0) return;
    knight.aoedamage = true;
    for (let ti = 0; ti < 3; ti++) {
      room.g.inv = -1;
      if (party[ti] && party[ti].hp > 0) {
        knight.progamer = false;
    if (kflag(4)) knight.k_spdinc = 1; // Speedy Strikes
        damageMaxhp(ti, frac, ignoreDefend, nonLethal);
      }
    }
    knight.aoedamage = false;
    room.g.inv = room.g.invc * 30;
  };
  // scr_damage_all: scr_damage on every standing member, with aoedamage on
  // (no Kaizo targeting; Shadow Mantle and Noelle still take less)
  room.scrDamageAll = (b) => {
    if (room.g.inv >= 0) return;
    knight.aoedamage = true;
    for (const m of party) {
      room.g.inv = -1;
      if (m.hp > 0) {
        // (scr_damage for each member)
        const pre = sideBPre(b.damage);
        knight.progamer = false;
    if (kflag(4)) knight.k_spdinc = 1; // Speedy Strikes
        if (practice) practice.onHit();
        const res = applyBulletDamage(party, pre.damage, m.slot, !!practice, bulletElement(b), room.exists('obj_knight_roaring2'));
        if (res) {
          hurt(res);
          addGloom(res.target, pre.gloom);
        }
      }
    }
    knight.aoedamage = false;
    room.g.inv = room.g.invc * 30;
  };

  // scr_damage_enemy(0, damage) by the party member in `caster`'s slot.
  function damageEnemy(caster, damage, delay = 2, type = -1) {
    const m = party[caster];
    const color = m ? DMG_COLOR[m.id] : '#ffffff';
    addDmg({
      type,
      x: knight.monsterx,
      y: knight.monstery + 20 - knight.hittarget * 20,
      value: damage,
      color,
      delay,
      message: damage === 0 ? 0 : null,
      messageColor: color,
    });
    knight.hp -= damage;
    if (knight.hp < 1) knight.hp = 1;
    if (damage > 0) {
      knight.shakex = 9;
      knight.state = 3;
      knight.hurttimer = 30;
      if (damage >= 10000) knight.stronghurtanim = true;
      knight.hurtamt = damage;
    }
    knight.hittarget += 1;
  }
  room.damageEnemy = damageEnemy;
  // what the spell effects need to know about the party
  room.party = {
    // global.charweapon[4]: checked whether or not Noelle is in the party
    noelleWeapon: gear.weapon[4],
    susieWeapon: gear.weapon[2],
    susieUp: () => charUp(2),
    // scr_armorcheck_equipped_party(armor)
    armorCount: (armor) => partyArmorCount(party, armor),
  };

  // ---- a FIGHT hit landing (obj_heroparent, finishattacktimer == 0) ------
  // for Roaring DELTA
  room.partyList = () => party;
  room.allPartyBelowZero = () => party.every((m) => m.hp < 0);
  room.setAllHp = (v) => { for (const m of party) m.hp = v; };
  room.musicVolume = (v) => mus.volume(batmusic, v, 0);
  room.forceGameOver = () => { knightAltLoss = true; setState('gameover'); };
  room.battleDepth = 5;
  // a clean hit after Roaring DELTA (obj_knight_enemy Draw, endcon = 1):
  // the ending (not made yet), so for now the battle is won
  // The winning hit (obj_knight_enemy Draw, end_cutscene_version = 1): the
  // text and the spells stop, the music cuts out, and the Knight's end
  // plays out (knightEndStep).
  room.onKnightDefeated = () => {
    closeTexts();
    if (spellphase) {
      const sp = spellphase;
      spellphase = null;
      attackphase();
      if (sp.writer) sp.writer.writer.destroy();
    }
    mus.fade(batmusic, 1);
    knight.endtimer = 0;
  };
  // obj_knight_enemy Step with end_cutscene_version 1: "Won" is saved, the
  // screen goes white, the battle winds down (the TP bar slides away, the
  // music is silenced). In the mod the base game's overworld scene follows;
  // here, the result.
  let whiteout = null;
  function knightEndStep() {
    const kn = knight;
    if (kn.end_cutscene_version !== 1) return;
    kn.endtimer++;
    if (kn.endtimer === 1 && !practice) setWon();
    if (kn.endtimer === 32) {
      // scr_fadeout(15) in white, at depth 3
      whiteout = { alpha: 0 };
      room.extras.push({
        id: newId(),
        depth: 3,
        draw: viewFixed((g) => {
          whiteout.alpha += 1 / 15;
          g.save();
          g.globalAlpha = Math.min(1, whiteout.alpha);
          g.fillStyle = '#ffffff';
          g.fillRect(0, 0, 640, 480);
          g.restore();
        }),
      });
    }
    if (kn.endcon === 1 && kn.endtimer > 45) {
      kn.k_freeze = [0, 0, 0, 0, 0];
      room.destroyAll('obj_frozennpc');
      dmg.list.length = 0;
      kn.endcon = 2;
      hud.tension.hspeed = -10;
      hud.tension.friction = -0.4;
      mus.volume(batmusic, 0, 90);
    }
    if (kn.endtimer === 90) setState('victory');
  }

  room.heroAttackLands = (h) => {
    const m = h.member;
    const res = fightDamage(m, h.points, party, knight, KNIGHT.df);
    if (h.points >= 150) knight.blockanim = 0;
    damageEnemy(m.slot, res.damage, 8);
    if (res.damage > 0) {
      if (res.block) {
        knight.blockanim = 1;
        tpFrom(m.slot, -0.5);
        addTension(res.tp);
      } else {
        tpFrom(m.slot, -0.5);
        addTension(res.tp);
        const a = room.create(knight.monsterx + rng.random(6), knight.monstery + rng.random(6), 'obj_basicattack');
        const hs = HIT_SPRITE[m.id];
        if (hs) {
          a.sprite_index = hs.sprite;
          a.image_speed = hs.speed;
          a.maxindex = hs.maxindex;
          if (m.id === 'susie') {
            snd.play('snd_impact');
            room.create(0, 0, 'obj_shake');
          }
        }
        // RadiantShard (weapon 26)
        if (m.weapon === 26) {
          a.sprite_index = 'spr_attack_shard';
          a.image_speed = 0.334;
        }
        if (h.points === 150) { a.image_xscale = 2.5; a.image_yscale = 2.5; }
      }
    }
  };

  // ---- collisions, after built-in motion -----------------------------------
  // GameMaker runs collision events per object in object order:
  // obj_grazebox comes before obj_heart.
  room.afterMotion = () => {
    const bullets = room.instances.filter((i) => !i.dead && isA(i.object_index, 'obj_collidebullet'));
    for (const gb of room.all('obj_grazebox')) {
      for (const b of bullets) {
        if (!b.dead && instancesCollide(gb, b)) grazeCollision(room, gb, b, addTension);
      }
    }
    for (const heart of room.all('obj_heart')) {
      for (const b of bullets) {
        if (!b.dead && !heart.dead && instancesCollide(heart, b)) room.user(b, 5);
      }
    }
  };

  // ---- choosing moves (scr_nexthero / scr_prevhero / scr_endturn) --------
  const charmove = (i) => !!party[i] && party[i].hp > 0;
  // scr_charcan
  const charcan = (i) => !!party[i] && party[i].hp > 0 && B.acting[i] !== 1;

  function nexthero() {
    let moveswapped = 0;
    const prevturn = B.charturn;
    if (B.charturn === 0) {
      moveswapped = 1;
      if (charmove(1) && charcan(1)) B.charturn = 1;
      else if (charmove(2) && charcan(2)) B.charturn = 2;
      else endturn();
    }
    if (B.charturn === 1 && moveswapped === 0) {
      moveswapped = 1;
      if (charcan(2) && B.acting[1] === 0) B.charturn = 2;
      else endturn();
    }
    if (B.charturn === 2 && moveswapped === 0) endturn();
    if (moveswapped === 1) B.bmenuno = 0;
    if (B.charturn > 0) {
      B.temptension[B.charturn] = B.tension;
      for (let i = 0; i < 12; i++) B.tempitem[i][B.charturn] = B.tempitem[i][prevturn];
    }
  }

  function prevhero() {
    let moveswapped = 0;
    if (B.charturn === 1) {
      if (charmove(0)) {
        B.charturn = 0;
        moveswapped = 1;
      }
    }
    if (B.charturn === 2) {
      moveswapped = 1;
      if (charmove(1) && B.acting[1] === 0) B.charturn = 1;
      else if (charmove(0)) B.charturn = 0;
    }
    const m = party[B.charturn];
    if (moveswapped === 1 && m) {
      B.bmenuno = 0;
      if (m.charId === 4) knight.actingnoe = 0;
      if (m.charId === 3) knight.actingral = 0;
      if (m.charId === 2) knight.actingsus = 0;
      B.actingsingle[B.charturn] = 0;
      B.actingsimul[B.charturn] = 0;
      m.faceaction = 0;
      m.target = 0;
      m.action = 0;
      m.special = 0;
      room.noise('move');
    }
    if (B.charturn === 0) {
      knight.acting = 0;
      B.acting = [0, 0, 0];
      for (const i of [1, 2]) {
        if (!party[i]) continue;
        party[i].faceaction = 0;
        party[i].target = 0;
        party[i].action = 0;
        party[i].special = 0;
      }
      B.tension = B.temptension[0];
      for (let i = 0; i < 12; i++) B.tempitem[i][0] = B.item[i];
    } else {
      B.tension = B.temptension[B.charturn];
      for (let i = 0; i < 12; i++) B.tempitem[i][B.charturn] = B.tempitem[i][B.charturn - 1];
    }
  }

  // scr_itemshift_temp
  function itemshiftTemp(slot, t) {
    B.tempitem[12][t] = 0;
    for (let i = slot; i < 12; i++) B.tempitem[i][t] = B.tempitem[i + 1][t];
  }
  // scr_itemconsumeb: the member will use the item in the spell phase
  // (charspecial = item + 200); it leaves the list now.
  function itemconsumeb() {
    const t = B.charturn;
    const m = party[t];
    const slot = B.bmenucoord[4][t];
    const id = tempitem(slot, t);
    const info = itemInfo(id);
    m.faceaction = 3;
    m.action = 4;
    m.special = id + 200;
    m.itemId = id;
    if (info.usable === 1 && info.replaceable === 0) itemshiftTemp(slot, t);
    else if (info.replaceable > 0) B.tempitem[slot][t] = info.replaceable;
    nexthero();
  }
  // TensionBit / TensionGem / TensionMax (and the TP drinks): TP right away,
  // with an orange heal sparkle
  function tensionItem(amount) {
    tpFrom(B.charturn, -9);
    addTension(amount);
    const dn = snd.play('snd_cardrive');
    snd.pitch(dn, 1.4);
    snd.volume(dn, 0.8);
    const h = heroOf(B.charturn);
    const ha = room.create(h.x, h.y, 'obj_healanim');
    ha.target = h;
    ha.particlecolor = '#ffa040';
  }

  // scr_spellconsumeb
  function spellconsumeb(cost) {
    const m = party[B.charturn];
    B.tension -= Math.floor(Math.floor((cost / TENSION.max) * 100) * 2.5);
    m.faceaction = 2;
    m.action = 2;
    m.special = B.battlespell[B.charturn][B.bmenucoord[2][B.charturn]].spell;
    B.tensionselect = 0;
    const h = heroOf(B.charturn);
    h.spellframes = h.remspellframes;
    h.spellSpr = h.remspellSpr;
    nexthero();
  }

  function endturn() {
    for (let i = 0; i < 12; i++) B.item[i] = tempitem(i, B.charturn);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) B.tempitem[i][j] = B.item[i];
    closeTexts();
    let noactors = B.acting[0] !== 1;
    for (let i = 0; i < 3; i++) if (B.actingsingle[i] === 1) noactors = false;
    if (noactors) {
      attackphase();
    } else {
      B.charturn = 3;
      B.myfight = 3;
      B.currentactingchar = 0;
      if (party[0] && party[0].charId > 1 && B.actingsingle[0] === 1) {
        B.acting[0] = 1;
        const c = party[0].charId;
        if (c === 2) knight.actconsus = 1;
        if (c === 3) knight.actconral = 1;
        if (c === 4) knight.actconnoe = 1;
      }
      if (B.acting[0] === 0) nextact();
    }
  }

  // scr_nextact: the next member's ACT, or on to the spells and FIGHT.
  function nextact() {
    B.acting = [0, 0, 0];
    B.actingsingle[B.currentactingchar] = 0;
    Object.assign(knight, { acting: 0, actcon: 0, actconsus: 0, actconral: 0, actconnoe: 0 });
    while (B.currentactingchar < 3) {
      B.currentactingchar++;
      const i = B.currentactingchar;
      if (i < 3 && B.actingsingle[i] === 1 && party[i]) {
        const c = party[i].charId;
        if (c === 2) knight.actconsus = 1;
        if (c === 3) knight.actconral = 1;
        if (c === 4) knight.actconnoe = 1;
        break;
      }
    }
    if (B.currentactingchar >= 3) {
      Object.assign(knight, { acting: 0, actingsus: 0, actingral: 0, actingnoe: 0 });
      B.currentactingchar = 0;
      attackphase();
    }
  }

  // scr_attackphase: spells first (obj_spellphase), then FIGHT (obj_attackpress).
  let spellphase = null;
  function attackphase() {
    knight.hittarget = 0;
    let fightphase = 1;
    B.charturn = 3;
    if (party.some((m) => m.action === 4 || m.action === 2)) fightphase = 0;
    if (B.myfight === 4) fightphase = 1;
    if (fightphase === 1) {
      B.myfight = 1;
      fight = createFight(party, rng);
      fightFade = fight;
    } else {
      B.myfight = 4;
      spellphase = createSpellphase();
    }
  }

  // ---- the ACT phase (obj_knight_enemy Step, global.myfight == 3) --------
  const susface = (e) => `\\TX \\F0 \\E${e} \\FS \\TS %`;
  const ralface = (e) => `\\TX \\F0 \\E${e} \\FR \\TR %`;
  const noeface = (e) => `\\TX \\F0 \\E${e} \\FN \\TN %`;
  const noface = '\\TX \\F0 \\T0 %';
  const CHECK = sideB
    ? ['* Kris tried to analyze the enemy, but they froze./', '* You brought this upon yourself./%', '* Your actions were used up./%']
    : ['* Kris analyzed the enemy!/', "* But the numbers didn't seem feasible.../%", "* Kris couldn't bear to check again./%"];

  function knightActLogic() {
    const kn = knight;
    let susieact = kn.actingsus;
    let ralseiact = kn.actingral;
    let noelleact = kn.actingnoe;
    if (!havechar(1)) {
      if (susieact === 1) susieact = 2;
      if (ralseiact === 1) ralseiact = 2;
      if (noelleact === 1) noelleact = 2;
    }
    if (kn.acting === 1 && kn.actcon === 0) {
      kn.actcon = 1;
      kn.checkcount++;
      battleTextDefault(kn.checkcount === 1 ? [CHECK[0], CHECK[1]] : [CHECK[2]]);
    }
    // X-Slash (Side B): two hits of Kris's attack, each scaled by the
    // Knight's damage reduction (the first can't end the fight)
    let xslashdmg = 0;
    if (kn.acting === 3) {
      let red = 0.15 + (kn.damagereduction - 0.15) * 1.25;
      if (red > 1.05) red = 1.05;
      const at = party[0] ? party[0].at : 0;
      xslashdmg = gmlRound((at * 160) / 20 - KNIGHT.df * 3);
      xslashdmg = Math.ceil(xslashdmg * red);
      xslashdmg = Math.ceil(xslashdmg * 2);
    }
    const xslashHit = (xs, pitch) => {
      const k = room.heroes.find((h) => h.member.charId === 1);
      actCharSprite(k, 'spr_krisb_attack', 0.25);
      kn.alarm[4] = 14;
      snd.pitch(snd.play('snd_scytheburst'), pitch);
      const att = room.create(kn.x + 119, kn.y + 76, 'obj_basicattack');
      att.image_xscale = xs;
      att.image_yscale = 2;
      if (party[0] && party[0].weapon === 26) att.sprite_index = 'spr_attack_shard';
      kn.hittarget = 0;
      damageEnemy(0, xslashdmg);
    };
    if (kn.acting === 3 && kn.actcon === 0) {
      kn.k_didspell = 1;
      kn.dont_fucking_kill_the_knight = 1;
      battleTextDefault(['* Kris used X-Slash!/%']);
      kn.actcon = 21;
      xslashHit(2, 1.2);
    }
    if (kn.actcon === 22) {
      kn.dont_fucking_kill_the_knight = endless ? 1 : 0;
      kn.actcon = 23;
      actCharSpriteEnd();
      xslashHit(-2, 0.8);
    }
    if (kn.actcon === 24) {
      actCharSpriteEnd();
      kn.actcon = 1;
    }
    if (kn.acting === 2 && kn.actcon === 0) {
      kn.actcon = 1;
      kn.holdbreathcount++;
      if (kn.holdbreathcount <= 1) battleTextDefault(['* Kris held their breath.&* Their heartbeat quickened.&* The SOUL now moves faster./%']);
      else battleTextDefault(['* Kris held their breath...&* They felt dizzy.&* Nothing happened./%']);
      kn.holdbreathcount = 1;
    }
    if (susieact === 1 && kn.actconsus === 1) {
      battleTextDefault([
        '* Susie talked to the Knight!/',
        susface('J'),
        "\\EJ* I don't know what the hell you are, but.../",
        '\\EJ* Leave Toriel alone! You hear me!?/',
        '\\EV* .../',
        "\\EW* ... Fine, you don't wanna listen?/",
        "\\EX* Then we'll just. Have to do things the hard way./%",
      ]);
      kn.sactcount = 1;
      kn.actcon = 1;
      kn.actconsus = 0;
      // S-Action is used up: Susie's MAGIC is just her spells now
      kn.acts[2] = [];
      const list = B.battlespell[1];
      list[0].spell = -1;
      list[1].spell = -1;
      B.battleactcount[1] = 0;
      list[0].name = '';
      list[0].desc = '';
      spellMenuSetup();
    }
    if (susieact === 2 && kn.actconsus === 1) {
      if (kn.holdbreathcount === 0) {
        battleTextDefault(['* Susie kept her breath held in focus..^1.&* The SOUL now moves faster./%']);
        kn.holdbreathcount++;
      } else {
        battleTextDefault(['* Susie kept her breath held in focus..^1.&* But nothing seemed to happen./%']);
      }
      kn.actcon = 1;
      kn.actconsus = 0;
    }
    if (ralseiact === 1 && kn.actconral === 1) {
      kn.ractcount++;
      if (!sideB) {
        if (kn.ractcount === 1) {
          battleTextDefault([
            '* Ralsei tried talking.../',
            ralface('Q'),
            "\\EQ* Please... please, don't do this.../",
            '\\Ee* If the Roaring happens, then... then.../',
            '\\EZ* Please... stop...!/',
            noface,
            '* (... but nothing happened.)/%',
          ]);
        } else {
          battleTextDefault(['* Ralsei tried talking.../', ralface('8'), '\\E8* Please, stop.../', noface, '* (... but nothing happened.)/%']);
        }
      } else {
        battleTextDefault(["* Ralsei doesn't seem interested in saying anything./%"]);
      }
      kn.actcon = 1;
      kn.actconral = 0;
    }
    if (ralseiact === 2 && kn.actconral === 1) {
      if (kn.holdbreathcount === 0) {
        battleTextDefault(['* Ralsei held his breath to stay calm..^1.&* The SOUL now moves faster./%']);
        kn.holdbreathcount++;
      } else {
        battleTextDefault(['* Ralsei held his breath to stay calm..^1.&* But nothing seemed to happen./%']);
      }
      kn.actcon = 1;
      kn.actconral = 0;
    }
    if (noelleact === 1 && kn.actconnoe === 1) {
      if (kn.nactcount === 0 && !sideB) {
        battleTextDefault([
          '* Noelle tries to talk to the Knight!/',
          '* But a strange chill made her unable to speak./',
          noeface('e'),
          '* (Why does this feel..^1.&so familiar...?)/%',
        ]);
      } else {
        battleTextDefault(["* Noelle couldn't bring herself to say anything./%"]);
      }
      kn.nactcount++;
      kn.actcon = 1;
      kn.actconnoe = 0;
    }
    if (noelleact === 2 && kn.actconnoe === 1) {
      if (kn.holdbreathcount === 0) {
        battleTextDefault(['* Noelle held her breath in panic..^1.&* The SOUL now moves faster./%']);
        kn.holdbreathcount++;
      } else {
        battleTextDefault(['* Noelle held her breath in panic..^1.&* But nothing seemed to happen./%']);
      }
      kn.actcon = 1;
      kn.actconnoe = 0;
    }
    if (kn.actcon === 1 && !writerExists()) nextact();
  }

  // ---- the spell phase (obj_spellphase) -----------------------------------
  // scr_spelltext
  function spelltext(spell, caster) {
    const who = party[caster].charname;
    // ctar: the target's character (0 for the enemy)
    const st = party[caster].target;
    const ctar = st < 3 && party[st] ? party[st].charId : 0;
    switch (spell) {
      case 2: return [`* ${who} cast HEAL PRAYER!/%`];
      case 3: return [`* ${who} cast PACIFY^1!&* But the enemy wasn't \\cBTIRED\\cW.../%`];
      case 4: return [`* ${who} used RUDE BUSTER!/%`];
      case 8: return [`* ${who} cast SLEEPMIST!/%`];
      case 9: return [`* ${who} cast ICESHOCK!/%`];
      case 9.1:
        if (!knight.k_fburn) return [`* ${who} cast FIRESHOCK^1!&* The enemy was caught off-guard!/%`];
        return [`* ${who} cast FIRESHOCK!/%`];
      case 10: return [`* ${who} cast SNOWGRAVE!/%`];
      case 11: return [`* ${who} cast ULTRAHEAL!/%`];
      // the Knight's mercy never fills (and its name isn't YELLOW)
      case 100: return [`* ${who} tried to spare the ${knight.name}..^2.&* But it refused./%`];
      default:
        if (spell >= 200) return itemtext(itemKey(spell), who, knight.k_freeze[ctar] === 1);
        return [' '];
    }
  }
  // charspecial - 200 as the item id ("18.2" etc.)
  const itemKey = (special) => String(Math.round((special - 200) * 10) / 10);
  // scr_spelltext, cases 201..270
  const ITEMTEXT = {
    1: 'DARK CANDY', 1.1: 'DARKER CANDY', 2: 'REVIVEMINT', 5: 'BROKEN CAKE', 6: 'TOPCAKE', 7: 'SPINCAKE', 8: 'DARKBURGER',
    9: 'LANCERCOOKIE', 10: 'GIGASALAD', 11: 'CLUBS SANDWICH', 12: 'HEARTS DONUT', 13: 'CHOCO DIAMOND', 14: 'FAV SANDWICH',
    15: 'ROUXLS ROUX', 16: 'CD BAGEL', 18.1: 'KRIS TEA', 18.2: 'NOELLE TEA', 18.3: 'RALSEI TEA', 18.4: 'SUSIE TEA',
    22: 'DD-BURGER', 23: 'LIGHTCANDY', 24: 'BUTJUICE', 25: 'SPAGHETTICODE', 26: 'JAVACOOKIE', 28: 'TENSIONGEM',
    29: 'TENSIONMAX', 30: 'REVIVEDUST', 31: 'REVIVEBRITE', 34: 'TVDINNER', 35: 'PIPIS', 36: 'FLATSODA', 37: 'TVSLOP',
    38: 'EXECBUFFET', 39: 'DELUXEDINNER', 40: 'PUNCHBOWL', 41: 'FLAVIGNE', 42: 'GREENTEA', 43: 'ORANGEJUICE',
    60: 'ANCIENTSWEET', 61: 'RHAPSOTEA', 62: 'SCARLIXIR', 63: 'BITTERTEAR', 64: 'SCHADENBROT', 65: 'TREECAKE',
    66: 'S.POTION', 67: 'RAW MOON', 68: 'PHANTA', 69: 'FLOWERYSODA', 70: 'SHIKACOLA',
  };
  function itemtext(key, who, frozen) {
    const id = Number(key);
    // a REVIVEMINT / REVIVEBRITE on someone frozen solid
    if ((id === 2 || id === 31) && frozen) return [`* ${who} used the ${ITEMTEXT[key]}!^1 &* It had no effect...!/%`];
    switch (id) {
      // Glowshard / Manual: the Knight isn't a monster they work on
      case 3: return [`* ${who} used the GLOWSHARD!/`, '* But nothing happened.../%'];
      case 4: return [`* ${who} read the MANUAL!/`, '* But nothing happened.../%'];
      case 17: return [`* ${who} used the CLOTHESDOLL!/`, '* ... but nothing happened!/%'];
      // scr_text(1463)
      case 18: case 19: case 20: case 21: return [`* ${who} used the ROTTEN TEA!/%`];
      case 27: return [`* ${who} used the TENSIONBIT!&* Tension raised up earlier./%`];
      case 32: return [`* ${who} administered S.POISON!/%`];
      case 33: return [`* ${who} admired DOGDOLLAR!/%`];
      default:
        if (ITEMTEXT[key]) return [`* ${who} used the ${ITEMTEXT[key]}!/%`];
        return [' '];
    }
  }
  function createSpellphase() {
    const sp = {
      spelltimer: 0,
      spelltotal: 0,
      char: 0,
      castyet: 0,
      re_castyet: 0,
      active: 0,
      alarm0: 5,
      using: [0, 0, 0],
      gotspell: [0, 0, 0],
      gotitem: [0, 0, 0],
      writer: null,
    };
    B.spelldelay = 90;
    const castBy = (i, st = 2) => {
      const h = heroOf(i);
      h.state = st;
      h.attacktimer = 0;
      fireballPose(i);
    };
    // FireShock cast by Ralsei: the fireball pose (state 2.1)
    const fireballPose = (i) => {
      const h = heroOf(i);
      if (h.state === 2 && party[i].special === 9.1 && party[i].charId === 3) {
        h.state = 2.1;
        h.thissprite = 'spr_ralsei_spell_fireball_right';
      }
    };
    sp.alarms = () => {
      if (sp.alarm0 > 0 && --sp.alarm0 === 0) {
        for (let i = 0; i < 3; i++) {
          sp.using[i] = 0;
          sp.gotspell[i] = 0;
          sp.gotitem[i] = 0;
          const m = party[i];
          if (m && m.action === 2) {
            sp.spelltotal += 1;
            sp.using[i] = 1;
            sp.gotspell[i] = 1;
            if (sp.castyet === 0) {
              castBy(i);
              sp.castyet = 1;
              sp.char = i + 1;
              sp.writer = battleTextDefault(spelltext(m.special, i));
            }
          }
          if (m && m.action === 4) {
            sp.spelltotal += 1;
            sp.using[i] = 1;
            sp.gotitem[i] = 1;
            if (sp.castyet === 0) {
              castBy(i, 4);
              sp.castyet = 1;
              sp.char = i + 1;
              sp.writer = battleTextDefault(spelltext(m.special, i));
            }
          }
        }
        sp.active = 1;
        B.spelldelay = 90;
      }
    };
    sp.step = () => {
      if (sp.active !== 1) return;
      sp.spelltimer += 1;
      const writerGone = !sp.writer || sp.writer.writer.dead;
      if (sp.spelltimer >= B.spelldelay && writerGone) {
        if (sp.char >= 3 || sp.spelltotal === 1) {
          if (sp.writer) sp.writer.writer.destroy();
          spellphase = null;
          attackphase();
          return;
        }
        for (let k = 0; k < 2; k++) {
          if (sp.char < 3 && !(party[sp.char] && party[sp.char].hp > 0)) sp.char += 1;
        }
        if (sp.char < 3) {
          if (sp.gotitem[sp.char] === 1) {
            sp.re_castyet = 1;
            heroOf(sp.char).state = 4;
            if (sp.writer) sp.writer.writer.destroy();
            sp.writer = battleTextDefault(spelltext(party[sp.char].special, sp.char));
          }
          if (sp.gotspell[sp.char] === 1) {
            sp.re_castyet = 1;
            heroOf(sp.char).state = 2;
            fireballPose(sp.char);
            if (sp.writer) sp.writer.writer.destroy();
            sp.writer = battleTextDefault(spelltext(party[sp.char].special, sp.char));
          }
          B.spelldelay = 90;
          if (sp.re_castyet === 0) B.spelldelay = 1;
          sp.char += 1;
          for (let k = 0; k < 2; k++) {
            if (sp.char < 3 && sp.using[sp.char] === 0) sp.char += 1;
          }
        } else {
          B.spelldelay = 1;
        }
        sp.spelltimer = 0;
        sp.re_castyet = 0;
      }
    };
    return sp;
  }

  // scr_heal (+ obj_healanim and the green number)
  function heal(slot, amount, shown = amount) {
    const m = party[slot];
    const h = heroOf(slot);
    const before = m.hp;
    const belowzero = m.hp <= 0;
    if (m.hp <= m.maxhp) {
      m.hp += amount;
      if (m.hp > m.maxhp) m.hp = m.maxhp;
    }
    if (belowzero && m.hp >= 0) {
      if (m.hp < Math.ceil(m.maxhp / 6)) m.hp = Math.ceil(m.maxhp / 6);
      m.downed = false; // scr_revive
    }
    snd.stop('snd_power');
    snd.play('snd_power');
    h.healnum = amount;
    const ha = room.create(h.x, h.y, 'obj_healanim');
    ha.target = h;
    addDmg({
      x: h.x,
      y: h.y + h.myheight - 24 - h.tu * 20,
      value: shown,
      color: '#00ff00',
      delay: 8,
      type: 3,
      message: m.hp >= m.maxhp ? 2 : null,
      messageColor: '#00ff00',
    });
    h.tu += 1;
    void before;
    return ha;
  }
  // scr_healitemspell / scr_healallitemspell
  function healItem(caster, star, amount) {
    const t = party[star];
    if (t && knight.k_freeze[t.charId]) {
      B.spelldelay = 15;
      return null;
    }
    const ha = heal(star, healModify(caster, amount));
    B.spelldelay = 15;
    return ha;
  }
  function healAllItem(caster, amount) {
    const a = healModify(caster, amount);
    for (const pm of party) if (!knight.k_freeze[pm.charId]) heal(pm.slot, a);
    B.spelldelay = 20;
  }
  // scr_teaamount(tea, char): Kris 1, Susie 2, Ralsei 3, Noelle 4
  const TEA = { 1: [10, 120, 120, 70], 2: [120, 10, 120, 400], 3: [60, 120, 10, 50], 4: [70, 120, 50, 10] };
  const teaamount = (tea, c) => Math.max(40, TEA[tea][c - 1]); // global.fighting: at least 40

  // scr_spell 200+: using an item
  function useItem(key, m, star) {
    const t = party[star];
    const tc = t ? t.charId : 0;
    const pick = (byChar, other) => (byChar[tc] !== undefined ? byChar[tc] : other);
    switch (key) {
      case '1': healItem(m, star, 40); break;
      case '1.1': healItem(m, star, 120); break;
      case '2': {
        // ReviveMint: half, or everything plus what's below zero if downed
        let amt = Math.ceil(t.maxhp / 2);
        if (t.hp <= 0) amt = Math.ceil(t.maxhp) + Math.abs(t.hp);
        healItem(m, star, amt);
        break;
      }
      case '5': healItem(m, star, 20); break;
      case '6': healAllItem(m, 160); break;
      case '7': healAllItem(m, 150); break;
      case '8': healItem(m, star, 70); break;
      case '9': healItem(m, star, 50); break;
      case '10': healItem(m, star, tc === 4 ? 90 : 4); break;
      case '11': healAllItem(m, 70); break;
      case '12': healItem(m, star, pick({ 1: 20, 2: 80, 3: 50, 4: 30 })); break;
      case '13': healItem(m, star, pick({ 1: 80, 2: 20, 3: 50, 4: 70 })); break;
      case '14': healItem(m, star, 5000); break;
      case '15': healItem(m, star, 50); break;
      case '16': healItem(m, star, 80); break;
      case '18': case '19': case '20': case '21': healItem(m, star, 10); break;
      case '18.1': healItem(m, star, teaamount(1, tc)); break;
      case '18.2': healItem(m, star, teaamount(4, tc)); break;
      case '18.3': healItem(m, star, teaamount(3, tc)); break;
      case '18.4': healItem(m, star, teaamount(2, tc)); break;
      case '22': healItem(m, star, 60); break;
      case '23': healItem(m, star, 200); break;
      case '24': healItem(m, star, 100); break;
      case '25': healAllItem(m, 30); break;
      case '26': healItem(m, star, tc === 1 ? 100 : 90); break;
      case '30':
        // ReviveDust: 10 each, or a quarter (plus what's below zero) if downed
        for (const pm of party) {
          let amt = 10;
          if (pm.hp <= 0) amt = Math.ceil(pm.maxhp / 4) + Math.abs(pm.hp);
          healItem(m, pm.slot, amt);
        }
        break;
      case '31':
        for (const pm of party) healItem(m, pm.slot, pm.hp <= 0 ? 9999 : 50);
        break;
      case '32': {
        heroOf(star).poisonamount = 60;
        snd.play('snd_hurt1');
        const ha = healItem(m, star, 40);
        if (ha) ha.particlecolor = '#ff00ff';
        break;
      }
      case '34': healItem(m, star, 100); break;
      case '36': healItem(m, star, 20); break;
      case '37': healItem(m, star, 80); break;
      case '38': healAllItem(m, 100); break;
      case '39': healItem(m, star, 140); break;
      case '40': healAllItem(m, 200); break;
      case '41': healItem(m, star, 130); break;
      case '42': healItem(m, star, 180); break;
      case '43': healItem(m, star, 80); break;
      case '60': healItem(m, star, tc === 1 ? 400 : 40); break;
      case '61': healItem(m, star, 115); break;
      case '62':
        if (tc === 4) {
          // Scarlixir on Noelle also gives the first member 5 HP
          healItem(m, star, 155);
          heal(0, healModify(m, 5), 5);
        } else {
          healItem(m, star, 160);
        }
        break;
      case '63': healItem(m, star, Math.ceil(t.maxhp + Math.abs(t.hp))); break;
      case '64': healAllItem(m, 200); break;
      case '65': healAllItem(m, 160); break;
      case '66': healItem(m, star, 200); break;
      case '67': healItem(m, star, tc === 1 ? 200 : 100); break;
      case '68': healItem(m, star, tc === 2 ? 200 : 100); break;
      case '69': healItem(m, star, tc === 3 ? 200 : 50); break;
      case '70': healAllItem(m, 80); break;
      default: break; // Glowshard, Manual, ClothesDoll, TP items, Dogdollar, Pipis
    }
  }

  // scr_heal_amount_modify_by_equipment: each BlueRibbon (armor 26) the
  // caster wears adds an eighth.
  function healModify(caster, amount) {
    let add = 0;
    if (caster.armor[0] === 26) add += Math.ceil(amount / 8);
    if (caster.armor[1] === 26) add += Math.ceil(amount / 8);
    return amount + add;
  }

  // scr_spell: the spell takes effect (16 frames into the cast pose).
  room.castSpell = (spell, caster) => {
    const m = party[caster];
    const star = m.target;
    const ctar = star < 3 && party[star] ? party[star].charId : -1;
    B.spelldelay = 10;
    if (spell > 1 && spell <= 100) knight.k_didspell = 1;
    switch (spell) {
      case 2:
        if (knight.k_freeze[ctar]) {
          B.spelldelay = 15;
          break;
        }
        heal(star, healModify(m, m.mag * 5));
        B.spelldelay = 15;
        break;
      case 3: {
        room.create(0, 0, 'obj_pacifyspell', { target: knight, fail: 1 });
        B.spelldelay = 20;
        break;
      }
      case 4: {
        B.spelldelay = 70;
        let damage = Math.ceil(m.mag * 5 + m.at * 11 - KNIGHT.df * 3);
        damage = Math.ceil(damage * (knight.damagereduction + 0.65));
        const sus = room.heroes.find((h) => h.char === 'susie');
        room.create(sus.x, sus.y, 'obj_rudebuster_anim', { damage, star: 0, caster, target: knight });
        break;
      }
      case 8: {
        room.create(knight.monsterx, knight.monstery, 'obj_spell_mist', { target: knight, myself: 0, initdelay: 0 });
        B.spelldelay = 20 + 10;
        break;
      }
      case 9: {
        const minmag = Math.max(1, Math.min(999, m.mag - 10));
        B.spelldelay = 40;
        const damage = Math.ceil(minmag * 30 + 90 + rng.random(10));
        room.create(knight.monsterx, knight.monstery, 'obj_icespell', { damage, star: 0, caster, target: knight });
        break;
      }
      case 9.1: {
        // lower HP, more damage (up to x3.5 at 0 HP, below 75%)
        const curhp = m.hp;
        const mosthp = m.maxhp * 0.75;
        let hpmult = 1;
        if (curhp < mosthp) hpmult = 1.25 + 2.25 * ((mosthp - curhp) / mosthp);
        const cmag = Math.max(1, Math.min(999, m.mag));
        B.spelldelay = 40;
        let damage = Math.ceil(cmag * 18 + rng.random(40));
        damage *= hpmult;
        room.create(knight.monsterx, knight.monstery, 'obj_icespell', { fire: 1, damage, star: 0, caster, target: knight });
        break;
      }
      case 10: {
        // SnowGrave: the Knight catches it (no damage while he's here)
        B.spelldelay = 30;
        const damage = Math.ceil(m.mag * 40 + 600);
        room.create(0, 0, 'obj_spell_snowgrave', { caster, damage });
        B.spelldelay = 140;
        knight.k_sgcaster = caster;
        break;
      }
      case 11:
        if (knight.k_freeze[ctar]) {
          B.spelldelay = 15;
          break;
        }
        B.flag1045 = Math.min(5, B.flag1045 + 1);
        heal(star, Math.ceil(healModify(m, m.mag * 1.5 + 5 + 1 * B.flag1045)));
        B.spelldelay = 15;
        spellMenuSetup();
        break;
      case 100:
        // scr_mercyadd(0, sparepoint 0): a "+0" (shown as MISS), then the
        // Knight flashes yellow
        addDmg({ x: knight.monsterx, y: knight.monstery + 20 - knight.hittarget * 20, value: 0, message: 0, messageColor: '#ffffff', type: 5 });
        knight.hittarget++;
        room.create(0, 0, 'obj_pacifyspell', { target: knight, fail: 1, flashcolor: '#ffff00' });
        B.spelldelay = 0;
        break;
      default:
        if (spell >= 200) useItem(itemKey(spell), m, star);
        break;
    }
  };

  // ---- the enemy turn ------------------------------------------------------------
  // global.mnfight = 1 (enemytalk). The Knight's Step then makes the
  // darkener and, with no balloon this turn, goes straight to the attack.
  function beginEnemyTalk() {
    if (B.mnfight !== 1.5 && B.mnfight !== 2) B.mnfight = 1;
  }

  // obj_knight_enemy Step: enemytalk -> 1.5 -> kaizo_setAttack(0) -> 2,
  // then rtimer counts to 12 for kaizo_setAttack(1).
  // ---- Susie's speech bubbles (obj_knight_enemy Step, balloonturn) ---------
  let talked = 0;
  let talktimer = 0;
  let alarm6 = -1;
  const balloon = { turn: 0, con: 0, end: 1, writer: null, peek: null };
  const balloonWriting = () => !!(balloon.writer && !balloon.writer.dead);
  // _friendlist / _friender: who else is in the party
  function friends() {
    const list = [];
    const er = [];
    if (havechar(1)) { list.push('Kris'); er.push('them'); }
    if (havechar(3)) { list.push('Ralsei'); er.push('him'); }
    if (havechar(4)) { list.push('Noelle'); er.push('her'); }
    return { list, er, count: list.length };
  }
  const othersUp = () => [1, 3, 4].reduce((n, c) => n + (charUp(c) ? 1 : 0), 0);
  function susieBalloonTurn() {
    const su = party.find((m) => m.charId === 2);
    if (practice || sideB || !su || kflag(0)) balloon.turn = -1;
    if (!(su && (su.hp > 0 || knight.k_freeze[2]))) return false;
    balloon.turn++;
    const { list, er, count } = friends();
    let line = null;
    const t = balloon.turn;
    if (t === 6) { line = 'Heheh.../%'; balloon.con = 1; balloon.end = 0; }
    if (t === 7) { line = 'Thing is,&you actually.../%'; balloon.con = 2; balloon.end = 0; }
    if (t === 8) {
      line = count === 0 ? "You? You've got&nothing.../%" : "You? You're all&damn alone.../%";
      balloon.con = 3; balloon.end = 0;
    }
    if (t === 9) {
      line = 'Even... even if&you knock me down.../%';
      if (count === 0) line = knight.progamer ? "C'mon, try hitting&me ALL you want.../%" : 'You... you can&hit me all you like.../%';
      else if (count === 1) { if (othersUp() <= 0) line = `Even... even if&you knock ${er[0]} down.../%`; }
      else if (othersUp() <= 0) line = 'Even... even if&you knock them down.../%';
      balloon.con = 4; balloon.end = 0;
    }
    if (t === 10) {
      line = 'As long as I...&just keep myself going.../%';
      if (count >= 1) {
        if (othersUp() <= 0) line = count === 1 ? `As long as I'm here to&lift ${er[0]} back up.../%` : "As long as I'm here to&lift them back up.../%";
        else line = `As long as ${list[0]} has got&a hand to lift me up with.../%`;
      }
      balloon.con = 6; balloon.end = 0;
    }
    if (t === 11) { line = 'So... give up./%'; balloon.con = 0; balloon.end = 1; }
    if (t === 12) { line = "You know you can't&win... so... give up!/%"; balloon.con = 0; balloon.end = 1; }
    if (t === 13) { line = "... You won't even.../%"; balloon.con = 7; balloon.end = 0; }
    if (t === 14) { line = '... heh... heheheh.../%'; balloon.con = 8; balloon.end = 0; }
    if (!line) return false;
    if (knight.k_freeze[2]) {
      // frozen: her ice only shivers
      const h = heroOf(su.slot);
      if (h && h.herofrozen) shakeObj(room, h.herofrozen, 4, 1);
      return false;
    }
    showBalloon(line);
    return true;
  }
  // scr_enemyblcon(susie.x + 92, susie.y + 38, 14): a long balloon with the
  // tail on its left, sized to the text; scr_guardpeek if she's defending
  function showBalloon(line) {
    const su = party.find((m) => m.charId === 2);
    const h = heroOf(su.slot);
    const bx = h.x + 92;
    const by = h.y + 38;
    G.typer = 75;
    const w = createWriter(G, [line], { x: bx + 5, y: by + 3, rng, snd });
    const lines = line.replace(/\/%?$/, '').replace(/\^./g, '').split('&');
    const stringmax = Math.max(...lines.map((l) => l.length));
    const bw = stringmax * 9 + 10;
    const bh = (lines.length - 1 + 1) * 20 + 5;
    const wx = bx + 5;
    const wy = by + 3 - bh / 2;
    w.x = wx;
    w.y = wy;
    w.writingx = wx;
    w.writingy = wy;
    balloon.writer = w;
    if (su.faceaction === 4 && !balloon.peek) {
      h.image_alpha = 0;
      balloon.peek = { h, x: h.x + 8, y: h.y + 4 };
    }
    room.extras.push({
      id: newId(),
      depth: knight.depth - 100,
      draw: (g) => {
        if (w.dead) return;
        if (balloon.peek && balloon.peek.h === h && B.mnfight === 1) drawSprite(g, 'spr_susie_defend_peek', 0, balloon.peek.x, balloon.peek.y, 2, 2);
        const scale = bh < 40 ? 0.5 : 1;
        drawSprite(g, 'spr_battleblcon_parts', 4, bx - 20, by, -1, scale);
        g.fillStyle = '#ffffff';
        g.fillRect(wx - 10, wy - 5, bw + 10 + 1, bh + 1);
        g.fillRect(wx - 5, wy - 10, bw + 1, bh + 10 + 1);
        w.drawEvent(!!(lastInput && lastInput.pressed.confirm), !!(lastInput && lastInput.held.cancel));
        w.render(g);
      },
    });
  }
  function balloonStep() {
    // the peeking sprite stays while the enemy is talking
    if (balloon.peek && B.mnfight !== 1) {
      balloon.peek.h.image_alpha = 1;
      balloon.peek = null;
    }
    if (alarm6 > 0 && --alarm6 === 0) {
      alarm6 = -1;
      if (balloon.end === 1) talked = 1;
      else { talked = 0.6; talktimer = 0; }
    }
    if (talked === 0.5) {
      talktimer++;
      if ((lastInput && lastInput.pressed.menu && talktimer > 15) || !balloonWriting()) {
        if (balloon.writer) balloon.writer.destroy();
        alarm6 = 1;
        talked = 0.55; // (waiting on alarm 6)
      }
    }
    if (talked === 0.6) {
      talktimer++;
      if ((lastInput && lastInput.pressed.menu && talktimer > 15) || !balloonWriting()) {
        if (balloon.writer) balloon.writer.destroy();
        const { list, count } = friends();
        const up = othersUp();
        let line = '';
        const c = balloon.con;
        if (c === 1) line = count === 0 ? "Didn't... think&I'd still be&standing, did you?/%" : "Didn't... think&we'd still be&standing, did you?/%";
        else if (c === 2) line = count === 0 ? 'You actually messed up,&picking a fight with ME!/%' : 'You actually messed up,&picking a fight with US!/%';
        else if (c === 3) {
          if (count === 0) line = "Me? I've...&got friends I KNOW&would back me up./%";
          else if (count === 1) line = `Me? I got...&${list[0]} here&behind me./%`;
          else line = `Me? I got...&${list[0]} and ${list[1]}&behind me./%`;
        } else if (c === 4) {
          line = "As long as&I'm here.../%";
          if (count === 0) line = 'But as long as&I keep standing.../%';
          else if (count === 1) { if (up > 0) line = `As long as ${list[0]}&is right here.../%`; }
          else if (up > 0) line = `As long as ${list[0]},&${list[1]}, are here.../%`;
        } else if (c === 6) line = "Heh... you're never gonna&win, you hear me?!/%";
        else if (c === 7) line = '... say a thing, huh.../%';
        else if (c === 8) line = "Man, I'm done talking./%";
        else if (c === 9) line = '... people like you...&just piss me off./%';
        if (c === 8) { balloon.con = 9; balloon.end = 0; } else { balloon.con = 0; balloon.end = 1; }
        talked = 0.7;
        showBalloon(line);
        alarm6 = 1;
      }
    }
  }

  // ---- nobody in the party (obj_knight_enemy, _chartotal == 0) -------------
  // Only the SOUL is there. The Knight watches it, and if it comes near
  // (or, after a long while, wherever it is) he cuts it down: the game over,
  // and the next try is with Kris, Susie and Ralsei.
  const zp = { scene: 0, timer: 0, img: 0, zone: null, targ: [0, 0] };
  function zpStart() {
    knight.k_zpscene = 1;
    zp.zone = { x: knight.monsterx - 100, y: knight.monstery - 100, w: 200, h: 200 };
    const h = room.create(room.camera.x + 80 + 12, room.camera.y + 142 + 24, 'obj_heart');
    room.heart = h;
    B.myfight = 99;
    B.mnfight = 99;
    B.charturn = 3;
    knight.k_scenefloat = 1;
    knight.state = 10;
    knight.k_yoff = 0;
    room.g.inv = 0;
  }
  function zpStep() {
    const kn = knight;
    if (!(kn.k_zpscene > 0)) return;
    const heart = room.heart && !room.heart.dead ? room.heart : null;
    if (heart) zp.targ = [heart.x - 50, heart.y - 50];
    if (kn.k_zpscene === 1) {
      kn.k_zpscene = 2;
      zp.timer = 0;
      zp.img = 0;
    } else if (kn.k_zpscene === 2) {
      zp.timer++;
      if (zp.timer > 40) {
        zp.timer = 0;
        mus.volume(batmusic, 0, 1);
        kn.k_zpscene = 3;
        kn.state = 10;
        kn.sprite_index = 'spr_roaringknight_zpanim';
        kn.image_speed = 0;
        kn.image_index = 1;
        zp.img = 1;
        snd.play('snd_bump');
        shakeObj(room, kn);
      }
    } else if (kn.k_zpscene === 3) {
      zp.timer++;
      const t = zp.timer;
      if (!sideB) {
        const at = { 60: 2, 200: 3, 245: 2, 310: 4, 320: 5, 420: 4, 1350: 7, 2610: 3 };
        if (at[t] !== undefined) zp.img = at[t];
        if (t >= 336 && t < 410) zp.img = t % 16 >= 8 ? 6 : 5;
        if (t === 2700) { zp.img = 2; kn.hspeed = -0.4; }
      } else {
        if (t === 40) zp.img = 3;
        if (t === 76) { kn.k_zpscene = 4; zp.timer = 0; kn.k_scenefloat = 0; }
      }
      if (zp.timer > 60) kn.image_index = heart && heart.x > kn.x + 48 ? 3 : zp.img;
      // thefuckyouzone: 200x200 around the Knight; the whole screen after 2610
      zp.zone.x = kn.x;
      zp.zone.y = kn.y - 12;
      zp.zone.w = 200;
      zp.zone.h = 200;
      if (zp.timer >= 2610) {
        zp.zone.x = kn.x - 24;
        zp.zone.y = room.camera.y;
        zp.zone.w = 640;
        zp.zone.h = 480;
      }
      if (heart) {
        const px = heart.x + 10;
        const py = heart.y + 10;
        if (px >= zp.zone.x && px < zp.zone.x + zp.zone.w && py >= zp.zone.y && py < zp.zone.y + zp.zone.h) {
          kn.k_zpscene = 4;
          zp.timer = 0;
          kn.k_scenefloat = 0;
        }
      }
    } else if (kn.k_zpscene === 4) {
      zp.timer++;
      kn.x += (zp.targ[0] + 34 - kn.x) * 0.35;
      kn.y += (zp.targ[1] - kn.y) * 0.35;
      if (zp.timer === 1) {
        snd.play('snd_knight_puff');
        snd.play('snd_knight_jump_quick');
      }
      if (zp.timer === 2) {
        kn.sprite_index = 'spr_roaringknight_attack_ol';
        kn.image_index = 1;
      }
      if (zp.timer === 4) kn.image_index = 2;
      if (zp.timer === 11) {
        snd.play('snd_knight_cut2');
        snd.play('snd_impact');
        if (heart) heart.depth = kn.depth + 1;
        kn.image_index = 3;
        room.create(kn.x, kn.y, 'obj_shake');
      }
      if (zp.timer === 13) {
        soulShattered = true;
        setState('gameover');
      }
    }
    if (kn.state === 10 && kn.k_scenefloat) kn.y = kn.ystart + (kn.k_yoff || 0) + Math.cos(kn.siner2 / 8) * 8;
  }

  function knightTurnLogic() {
    if (B.mnfight === 1 && talked === 0 && knight.end_cutscene_version === 0) {
      if (!room.exists('obj_darkener')) room.create(0, 0, 'obj_darkener');
      rtimer = 0;
      attacked = 0;
      // Susie talks to the Knight on some turns (Side A, with her in it)
      if (susieBalloonTurn()) {
        talked = balloon.con === 0 ? 0.5 : 0.6;
        talktimer = 0;
      } else {
        B.mnfight = 1.5;
      }
    }
    balloonStep();
    if (talked === 1 && B.mnfight === 1 && !balloonWriting()) B.mnfight = 1.5;
    if (B.mnfight === 1.5) talked = 0;
    if (B.mnfight === 1.5) {
      startOfAttack();
      current = entry(knight.attack);
      // kaizo_setAttack(0) (or _sideb): the box, then the SOUL flies out of Kris.
      if (!room.exists('obj_growtangle') && current.choice !== -1) {
        const [bx, by] = boxPosition(current.choice, current.phase);
        const gt = room.create(room.camera.x + bx, room.camera.y + by, 'obj_growtangle');
        configureBox(gt, current.choice, current.phase, sideB, knight);
        room.box = gt;
      }
      if (!room.exists('obj_moveheart') && !room.exists('obj_heart') && current.choice !== -1) {
        room.g.inv = 0;
        const kris = room.heroes.find((h) => h.char === 'kris');
        const hx = kris ? kris.x + 10 : room.camera.x - 120;
        const hy = kris ? kris.y + 40 : room.camera.y + 170;
        const mh = room.create(hx, hy, 'obj_moveheart');
        const t = heartTarget(current.choice, current.phase, room.box);
        if (t) {
          [mh.distx, mh.disty] = t;
          mh.dist = pointDistance(mh.x, mh.y, mh.distx, mh.disty);
          mh.direction = pointDirection(mh.x, mh.y, mh.distx, mh.disty);
          mh.speed = mh.dist / mh.flytime;
        }
      }
      knight.idlesprite = 'spr_roaringknight_idle';
      room.attackChoice = current.choice;
      // myattackchoice / difficulty / phase, read by some attacks
      knight.myattackchoice = current.choice;
      knight.difficulty = current.diff;
      knight.phase = current.phase;
      B.mnfight = 2;
      if (room.g.turntimer < 90) room.g.turntimer = 90;
    }
    if (B.mnfight === 2 && attacked === 0) {
      rtimer += 1;
      if (rtimer === 12) {
        spawnAttack(room, current, knight);
        knight.kaizo_prevatk = knight.attack;
        if (knight.damagereduction >= 0.1 && knight.damagereduction < 0.3) knight.damagereduction += 0.004;
        G.typer = 6;
        G.fc = 0;
        attacked = 1;
      }
    }
  }

  // obj_battlecontroller Step: the turn timer, and the end of the turn.
  function controllerTurnLogic() {
    if (alarm2 > 0) {
      alarm2--;
      if (alarm2 === 0) {
        alarm2 = -1;
        reset = 0;
        mnendturn();
        return;
      }
    }
    if (B.mnfight === 2) {
      room.g.turntimer -= 1;
      if (room.g.turntimer <= 0 && reset === 0) {
        room.destroyAll('obj_bulletparent');
        room.destroyAll('obj_bulletgenparent');
        room.with('obj_darkener', (d) => { d.darken = 0; });
        room.with('obj_heart', (h) => {
          room.create(h.x, h.y, 'obj_returnheart');
          room.destroy(h);
        });
        room.heart = null;
        reset = 1;
        alarm2 = 15;
      }
    }
  }

  // scr_mnendturn: the parts of it that run again when a scene calls it
  // (the burn, the item snapshot)
  function mnendturnBody() {
    // a burning enemy takes its burn damage, two-thirds less each turn
    // (global.hittarget was already reset earlier in scr_mnendturn)
    if (Math.floor(knight.monsterstatus) === 10) {
      knight.hittarget = 0;
      knight.monsterstatus -= 0.1;
      damageEnemy(99, knight.burndmg, 2, 2.1);
      knight.burndmg = Math.round(knight.burndmg * 0.66);
      if (knight.burndmg < 1) knight.monsterstatus = 0;
      if (Math.abs(knight.monsterstatus - 10) <= 0.00001) knight.monsterstatus = 0;
    }
    for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) B.tempitem[i][j] = B.item[i];
  }
  function mnendturn() {
    turn++;
    mnendturnBody();
    if (practice) {
      message = practice.turnEndMessage(knight.attack);
    } else {
      message = nextAttack();
    }
    // Side B: once Frenzy 1 has been used (and before Roaring DELTA), the
    // Knight cuts the TP bar in half instead of the next menu turn.
    let scene = false;
    if (sideB && !practice) {
      const prevID = order().indexOf(knight.kaizo_prevatk);
      if (knight.k_tpscene === 0 && prevID >= 9 && !knight.haveusedroaring) {
        knight.k_tpscene = 1;
        scene = true;
      }
      // seven more turns without a hit after "Go ahead."
      if (knight.k_nhscene === 0 && knight.progamer && knight.turnsafternohit === 7) {
        knight.k_nhscene = 1;
        scene = true;
      }
    }
    if (scene) {
      knight.special_con = 1;
      B.myfight = 99;
      B.mnfight = 99;
      B.charturn = -1;
      return;
    }
    startMenu();
  }

  // The TP-bar scene (obj_knight_enemy Step, k_tpscene): the Knight leaps
  // to the top-left, slashes the TP bar in half (from then on TP can't go
  // past 50%), and floats back.
  function tpSceneStep() {
    const kn = knight;
    const L = 2;
    const delay = (v, n) => scriptDelayed(room, kn, n, (k) => { k.k_tpscene = v; });
    const cx = room.camera.x;
    const cy = room.camera.y;
    const t = kn.k_tpscene;
    // Tension Mode NONE: there's no TP to cut. The Knight leaps up, only
    // says "...", and goes back (and the second time, doesn't bother).
    if (t === 1 && kflag(1) === 1 && tempflag[77]) {
      kn.k_tpscene = 4.7;
    } else if (t === 1) {
      snd.play('snd_knight_jump_quick');
      B.charturn = -1;
      B.mnfight = 99;
      B.myfight = 99;
      kn.state = 10;
      kn.k_scenefloat = 0;
      kn.k_tpscene = 1.1;
      kn.sprite_index = 'spr_roaringknight_attack_ol';
      kn.image_speed = 0;
      kn.image_index = 0;
      delay(2, 8);
      kn.lerpA = lerpvar(room, kn, 'x', kn.x, kn.x + 32, 8, L, 'inout');
      kn.lerpB = lerpvar(room, kn, 'y', kn.y, kn.y - 40, 8, L, 'inout');
    } else if (t === 2) {
      kn.k_tpscene = 2.1;
      kn.image_index = 1;
      delay(3, 8);
      room.destroy(kn.lerpA);
      room.destroy(kn.lerpB);
      kn.lerpA = lerpvar(room, kn, 'x', kn.x, cx + 320, 8, L, 'in');
      kn.lerpB = lerpvar(room, kn, 'y', kn.y, cy + 24, 8, L, 'in');
    } else if (t === 3) {
      kn.k_tpscene = 3.1;
      kn.image_index = 2;
      room.destroy(kn.lerpA);
      room.destroy(kn.lerpB);
      if (kflag(1) === 1) {
        delay(4.2, 35);
        lerpvar(room, kn, 'x', kn.x, cx + 40, 14, L, 'out');
        lerpvar(room, kn, 'y', kn.y, cy + 64, 14, L, 'out');
      } else {
        delay(4, 7);
        lerpvar(room, kn, 'x', kn.x, cx + 48, 7, L, 'out');
        lerpvar(room, kn, 'y', kn.y, cy + 64, 7, L, 'out');
      }
    } else if (t === 4.2) {
      kn.k_tpscene = 4.3;
      kn.tpSceneText = battleTextDefault(['\\ck* .../%']);
      tempflag[77] = 1;
    } else if (t === 4.3 && !writerExists()) {
      kn.siner2 = 0;
      kn.k_tpscene = 4.4;
      delay(4.5, 12);
      lerpvar(room, kn, 'x', kn.x, kn.xstart, 25, L, 'inout');
      lerpvar(room, kn, 'y', kn.y, kn.ystart + Math.cos(kn.siner2 / 8) * 8, 25, L, 'inout');
    } else if (t === 4.5) {
      kn.sprite_index = 'spr_roaringknight_idle';
      kn.k_tpscene = 4.6;
      delay(4.7, 14);
    } else if (t === 4.7) {
      kn.k_tpscene = -2;
      sceneEndTurn(message);
      kn.special_con = 0;
      kn.state = 0;
    } else if (t === 4) {
      kn.remdepth = kn.depth;
      kn.depth = 1 - 1; // obj_tensionbar.depth - 1
      room.with('obj_afterimage', (a) => { if (a.hspeed === 2) a.depth = kn.depth + 1; });
      kn.k_tpscene = 4.1;
      delay(5, 1);
      snd.play('snd_knight_cut');
      lerpvar(room, kn, 'image_index', 3, 5, 3);
      lerpvar(room, kn, 'x', kn.x, kn.x - 64, 8, L, 'out');
    } else if (t === 5) {
      kn.k_tpscene = 10;
      delay(11, 24);
      snd.play('snd_impact');
      snd.play('snd_glassbreak', 1, 0.8);
      snd.play('snd_glassbreak', 0.9);
      // the top half of the bar falls away
      const d = room.create(cx + gmlRound(hud.tension.x), cy + 40, 'obj_marker');
      d.sprite_index = 'spr_tensionbar_sliced_top';
      d.image_speed = 0;
      d.depth = 1 + 1;
      d.image_angle = rng.range(1, 10);
      d.hspeed = rng.range(-5, -7);
      d.vspeed = rng.range(-2, -5);
      d.gravity = 0.25;
      kn.deadtp = d;
      const sh = room.create(kn.x, kn.y, 'obj_shake');
      if (!sh.dead) {
        sh.shakex = 8;
        sh.shakespeed = 1;
      }
    } else if (t === 11) {
      kn.depth = kn.remdepth;
      room.with('obj_afterimage', (a) => { if (a.hspeed === 2) a.depth = kn.depth + 1; });
      kn.siner2 = 0;
      kn.k_tpscene = 11.1;
      delay(11.2, 12);
      lerpvar(room, kn, 'x', kn.x, kn.xstart, 25, L, 'inout');
      lerpvar(room, kn, 'y', kn.y, kn.ystart + Math.cos(kn.siner2 / 8) * 8, 25, L, 'inout');
    } else if (t === 11.2) {
      kn.sprite_index = 'spr_roaringknight_idle';
      kn.k_tpscene = 11.1;
      delay(12, 14);
    } else if (t === 12) {
      kn.k_yoff = 0;
      kn.k_scenefloat = 1;
      let msg = message;
      if (kflag(1) !== 1) {
        msg = "\\ck* Let's keep this interesting.";
        if (!kn.k_didspell) {
          kn.k_nospellsaw = 1;
          msg = "\\ck* No spells yet...^1?&* Guess you didn't need that anyways.";
        }
        if (kn.deadtp && !kn.deadtp.dead) room.destroy(kn.deadtp);
      }
      if (havechar(3) && !havechar(1) && !havechar(2) && !havechar(4)) {
        // Ralsei alone learns FireShock (scr_spellget, then taken back out
        // of global.spell so only this battle's menu has it)
        const list = spellList[3];
        let slot = list.findIndex((v) => !v);
        if (slot < 0) slot = list.length;
        list[slot] = 9.1;
        spellMenuSetup();
        list[slot] = 0;
        kn.k_nospellsaw = 0;
        kn.tpSceneText = battleTextDefault(["\\ck* Even now^1, you still won't use the extent of your magic...^1?&* Fascinating./%"]);
        kn.siner2 = 0;
        kn.state = 0;
        kn.k_tpscene = 15;
      } else {
        kn.siner2 = 0;
        kn.k_tpscene = -1;
        sceneEndTurn(msg);
        kn.special_con = 0;
        kn.state = 0;
      }
    } else if (t === 15 && !writerExists()) {
      kn.k_fshock = 1;
      sceneEndTurn('* Ralsei feels a burning spark within^1.&* Something new is available.');
      kn.k_tpscene = -1;
      kn.special_con = 0;
      kn.state = 0;
    }
    if (kn.state === 10 && kn.k_scenefloat) kn.y = kn.ystart + (kn.k_yoff || 0) + Math.cos(kn.siner2 / 8) * 8;
  }
  // obj_battlecontroller Step: a burning enemy gives off flames, slower as
  // the burn wears off (10.3, 10.2, 10.1)
  const approx = (a, b) => Math.abs(a - b) <= 0.00001;
  function burnEffect() {
    const st = knight.monsterstatus;
    if (B.mnfight === 2 || !knight.visible || Math.floor(st) !== 10) return;
    let delay = 99;
    if (approx(st, 10.3)) delay = 4;
    if (approx(st, 10.2)) delay = 7;
    if (approx(st, 10.1)) delay = 12;
    if (room.time % delay !== 0) return;
    const xx = knight.monsterx + rng.range(-44, 44);
    const yy = knight.monstery + rng.range(-44, 44);
    const p = room.create(xx, yy, 'obj_marker');
    p.sprite_index = 'spr_fire_rain';
    p.image_speed = 0;
    p.image_xscale = rng.range(0.6, 0.95);
    p.image_yscale = p.image_xscale * 1.4;
    p.vspeed = rng.range(-1, -2);
    lerpvar(room, p, 'image_xscale', p.image_xscale, p.image_xscale / 5, 25);
    lerpvar(room, p, 'image_yscale', p.image_yscale, p.image_yscale / 5, 25);
    lerpvar(room, p, 'image_alpha', 0.75, 0, 25);
    doom(room, p, 25);
    p.depth = knight.depth - 1;
  }
  // The no-hit scene (k_nhscene): after "Go ahead." and seven more turns
  // of not being hit, the Knight points and a star kills Kris outright.
  function nhSceneStep() {
    const kn = knight;
    const t = kn.k_nhscene;
    const delay = (v, n) => scriptDelayed(room, kn, n, (k) => { k.k_nhscene = v; });
    if (t === 1) {
      kn.special_con = 1;
      kn.k_nhscene = 1.1;
      delay(2, 10);
    } else if (t === 2) {
      kn.k_nhscene = 3;
      kn.state = 10;
      kn.k_scenefloat = 1;
      kn.y = kn.ystart + Math.cos(kn.siner2 / 8) * 8;
      battleTextDefault(['\\ck* ^2.^2.^2.&* Well^1, if you truly insist...^4 ^3 ^3 %%']);
    } else if (t === 3) {
      if (!writerExists()) {
        kn.k_siner = kn.siner2;
        kn.k_scenefloat = 0;
        kn.sprite_index = 'spr_roaringknight_point_ol';
        kn.image_index = 0;
        kn.image_speed = 0;
        lerpvar(room, kn, 'image_index', 0, 4, 3);
        kn.k_nhscene = 3.1;
        delay(4, 20);
      }
    } else if (t === 4) {
      snd.play('snd_stardrop');
      snd.pause(batmusic);
      const h0 = heroOf(0);
      const tarX = h0.x + 16;
      const tarY = h0.y + h0.myheight - 24;
      kn.k_nhscene = 5;
      const st = room.create(kn.x + 28, kn.y + 60, 'obj_marker');
      st.sprite_index = 'spr_knight_bullet_star';
      st.image_speed = 0;
      st.targetX = tarX;
      st.targetY = tarY;
      st.depth = h0.depth - 1;
      st.image_xscale = 0.25;
      st.image_yscale = 0.25;
      st.image_index = 0;
      st.image_alpha = 0;
      lerpvar(room, st, 'image_alpha', 0, 1, 5);
      scriptRepeat(room, st, 100, 4, (o) => lerpvar(room, o, 'image_index', 0, 1, 2));
      lerpvar(room, st, 'x', st.x, tarX, 135, 2, 'out');
      lerpvar(room, st, 'y', st.y, tarY, 135, 2, 'out');
      kn.k_nhstar = st;
    } else if (t === 5) {
      const st = kn.k_nhstar;
      if (pointDistance(st.x, st.y, st.targetX, st.targetY) < 1 && nohit) {
        kn.progamer = false;
        kn.k_nhscene = 0;
        B.mnfight = 99;
        B.myfight = 99;
      } else if (pointDistance(st.x, st.y, st.targetX, st.targetY) < 1) {
        kn.progamer = false;
        kn.didfullnohit = false;
        kn.k_nhscene = 6;
        delay(7, 65);
        snd.play('snd_bageldefeat', 0.8, 0.8);
        snd.play('snd_damage');
        snd.play('snd_glassbreak', 0.8, 0.4);
        snd.play('snd_glassbreak', 0.6, 0.3);
        snd.play('snd_impact', 0.8, 0.5);
        addDmg({ x: st.x + 128, y: st.y, value: '999999999999999999' });
        // (type 12: SWOON, in red)
        for (let i = 0; i < 4; i++) {
          addDmg({ x: st.x + rng.range(-64, 64), y: st.y + rng.range(-60, 16), value: 0, message: 13, messageColor: '#ff0000', type: 12 });
        }
        shakeObj(room, heroOf(0));
        const k = party[0];
        k.hp = -999999999999999999;
        k.downed = true;
        k.action = 0;
        k.special = 0;
        room.destroy(st);
        kn.k_nhstar = null;
      }
    } else if (t === 7) {
      kn.k_nhscene = 8;
      kn.sprite_index = 'spr_roaringknight_idle2';
      battleTextDefault(['\\ck* There we go. ^4 ^3 ^3 %%']);
    } else if (t === 8) {
      if (!writerExists()) {
        kn.krisdownmessage = true;
        kn.susiedownmessage = true;
        kn.ralseidownmessage = true;
        kn.noelledownmessage = true;
        snd.resume(batmusic);
        kn.sprite_index = 'spr_roaringknight_idle';
        kn.siner2 = kn.k_siner;
        sceneEndTurn(`* ${party[0].charname} was..^3. uh..^3.&* Yeah^1, I've got nothing.`);
        kn.k_nhscene = -1;
        kn.special_con = 0;
        kn.state = 0;
      }
    }
    if (kn.state === 10 && kn.k_scenefloat) kn.y = kn.ystart + (kn.k_yoff || 0) + Math.cos(kn.siner2 / 8) * 8;
  }
  // obj_knight_enemy Step: the only game over in this fight (the damage
  // scripts never call scr_gameover while the Knight exists). With everyone
  // below 1 HP the enemy turn ends at once, and once it has ended, game over.
  // Outside the enemy turn (a scene killing the last one standing) nothing
  // happens until the next enemy turn.
  // No Hit mode (obj_knight_enemy Step): the first hit blacks the screen
  // out, everything stops with the sound of glass, and 30 frames later the
  // fight starts over. ESC leaves (obj_time: quitting restarts the room).
  let resetcon = 0;
  let resettimer = 0;
  let resetfade = null;
  function nohitStep() {
    if (!nohit) return false;
    const kn = knight;
    if (!kn.progamer && resetcon === 0) {
      resetcon = 0.5;
      room.g.turntimer = 0;
      for (const o of ['obj_lerpvar', 'obj_script_delayed', 'obj_afterimage_grow', 'obj_bulletparent', 'obj_collidebullet']) room.destroyAll(o);
      // obj_fadein at image_alpha 1.5, in front of everything
      resetfade = { alpha: 1.5 };
      room.extras.push({
        id: newId(),
        depth: -99999999,
        draw: viewFixed((g) => {
          resetfade.alpha -= 0.08;
          g.save();
          g.globalAlpha = Math.max(0, Math.min(1, resetfade.alpha));
          g.fillStyle = '#000000';
          g.fillRect(0, 0, 640, 480);
          g.restore();
        }),
      });
    }
    if (!kn.progamer && room.g.turntimer < 1 && resetcon === 0.5) {
      resettimer = 0;
      resetcon = 1;
      snd.stopAll();
      snd.play('snd_bageldefeat', 0.8, 0.8);
      snd.play('snd_damage');
      snd.play('snd_glassbreak', 0.8, 0.4);
      snd.play('snd_glassbreak', 0.6, 0.3);
      // scr_kaizo_killobjs
      for (const o of ['obj_bulletparent', 'obj_collidebullet', 'obj_afterimage', 'obj_bulletgenparent', 'obj_dbulletcontroller', 'obj_darkener', 'obj_growtangle', 'obj_heart']) room.destroyAll(o);
    }
    if (resetcon === 1) {
      resetfade.alpha = 1.5;
      resettimer++;
      if (resettimer === 30) onExit('retry');
      return true;
    }
    return false;
  }
  function partyDownCheck() {
    const hpOf = (i) => (party[i] ? party[i].hp : 0);
    const allDown = hpOf(0) < 1 && hpOf(1) < 1 && hpOf(2) < 1;
    if (!allDown) return;
    if (room.g.turntimer > 0) {
      room.g.turntimer = 0;
      room.destroyAll('obj_lerpvar');
      room.destroyAll('obj_script_delayed');
      room.destroyAll('obj_afterimage_grow');
    }
    if (B.mnfight === 2 && room.g.turntimer < 1 && knight.endcon === 0) {
      knight.endcon = 1;
      setState('gameover');
    }
  }
  // scr_picktarget_weighted(kris, susie, ralsei, noelle): a party slot,
  // members still standing weighted by character
  function pickTargetWeighted(w) {
    const arr = [];
    for (let c = 1; c <= 4; c++) {
      const m = party.find((pm) => pm.charId === c);
      if (m && m.hp > 0) for (let k = 0; k < w[c - 1]; k++) arr.push(m.slot);
    }
    return arr.length ? arr[rng.irandom(arr.length - 1)] : 0;
  }
  // The SnowGrave scene (obj_knight_enemy Step, k_sgscene): the Knight
  // gathers Noelle's snow around himself, cuts it loose and drives it into
  // one member, who freezes solid if it's enough to down them (Noelle only
  // takes a sixteenth and can't go down from it).
  function sgSceneStep() {
    const kn = knight;
    if (kn.k_sgscene === 0 && room.exists('obj_spell_snowgrave')) kn.k_sgscene = 1;
    if (!(kn.k_sgscene > 0)) return;
    const delay = (v, n) => scriptDelayed(room, kn, n, (k) => { k.k_sgscene = v; });
    const flakes = () => room.all('obj_spell_snowgrave_snowflake');
    const t = kn.k_sgscene;
    const snowS = 56;
    if (t > 1 && kn.k_sgvol > 0 && room.time % 2 === 0) snd.play('snd_wing', kn.k_sgvol, kn.k_sgpit + rng.random(0.5));
    if (t === 1) {
      kn.k_scenefloat = 1;
      kn.y = kn.ystart + Math.cos(kn.siner2 / 8) * 8;
      B.spelldelay = 999999;
      kn.k_sgtarget = pickTargetWeighted([5, 4, 3, 1]);
      kn.k_sgnum = 0;
      kn.k_sgpit = 0.7;
      kn.k_sgvol = 0;
      kn.k_sgcyc = 0;
      kn.k_sgscene = 1.1;
      delay(2, 17);
      kn.sprite_index = 'spr_roaringknight_idle';
      kn.state = 10;
    } else if (t === 2) {
      kn.k_sgscene = 2.1;
      delay(3.1, 2);
      kn.sprite_index = 'spr_roaringknight_point_ol';
      kn.image_index = 0;
      kn.image_speed = 0;
      lerpvar(room, kn, 'image_index', 0, 3, 3);
    } else if (t === 3.1) {
      kn.k_sgscene = 3;
      // After "Really pushing the limits...?" (k_lowc) the Knight doesn't
      // throw the snow back: the secret ending (4.2).
      if (kn.k_lowc >= 1) {
        delay(4.2, 75);
        mus.volume(batmusic, 0, 150);
      } else {
        delay(4, 75);
      }
      lerpvar(room, kn, 'k_sgpit', 0.7, 1.1, 75);
    } else if (t === 3) {
      const sx = 28;
      const sy = 60;
      const ksp = getSprite(kn.sprite_index);
      const kh = (ksp ? ksp.h : 0) * kn.image_yscale;
      for (const f of flakes()) {
        if (f.con === 1 && room.time % 5 === 0) {
          f.tarX = kn.x + sx + rng.range(-snowS, snowS);
          f.tarY = kn.y + sy + rng.range(-snowS, snowS);
          f.image_alpha = 0.05 + rng.random(0.4);
        }
        if (f.y < kn.y + kh + 40 && f.con === 0) {
          kn.k_sgcyc++;
          if (kn.k_sgcyc % 2 === 0) {
            kn.k_sgvol += 0.025;
            lerpvar(room, f, 'flakescale', 1, 0.32, 12);
            lerpvar(room, f, 'image_alpha', f.image_alpha, 0.1 + rng.random(0.2), 12);
            f.flakenum = kn.k_sgnum;
            kn.k_sgnum++;
            f.con = 1;
            f.tarX = kn.x + sx + rng.range(-snowS, snowS);
            f.tarY = kn.y + sy + rng.range(-snowS, snowS);
          } else {
            room.destroy(f);
          }
        }
      }
    } else if (t === 4) {
      kn.k_sgscene = 4.1;
      delay(5, 25);
      kn.sprite_index = 'spr_roaringknight_attack_ol';
      kn.image_index = 1;
      lerpvar(room, kn, 'image_index', 1, 2, 4);
      room.with('obj_spell_snowgrave', (sg) => { sg.timer = 89; });
      for (const f of flakes()) {
        if (f.con < 1) {
          lerpvar(room, f, 'flakescale', 1, 0.3, 8);
          lerpvar(room, f, 'image_alpha', f.image_alpha, 0.1 + rng.random(0.2), 8);
        }
        f.con = 1;
        f.tarX = kn.x + 136 + rng.range(-snowS, snowS);
        f.tarY = kn.y + 48 + rng.range(-snowS, snowS);
      }
    } else if (t === 4.1) {
      for (const f of flakes()) {
        if (f.con === 1 && room.time % 5 === 0) {
          f.image_alpha = 0.05 + rng.random(0.4);
          f.tarX = kn.x + 136 + rng.range(-snowS, snowS);
          f.tarY = kn.y + 48 + rng.range(-snowS, snowS);
        }
      }
    } else if (t === 5) {
      snd.play('snd_knight_cut');
      kn.k_sgscene = 5.1;
      lerpvar(room, kn, 'image_index', 3, 5, 3);
      const h = heroOf(kn.k_sgtarget);
      const tarX = h.x + 16;
      const tarY = h.y + h.myheight - 24;
      const tarDepth = h.depth - 1;
      kn.k_sgvol = 0;
      kn.k_sgdmg = 0;
      for (let i = 0; i < 3; i++) snd.play('snd_rocket_bc', 0.8, rng.range(0.3, 0.7));
      for (const f of flakes()) {
        f.x -= 48;
        f.y += 22;
        lerpvar(room, f, 'image_alpha', f.image_alpha, 1, 8);
        f.tardep = tarDepth;
        f.con = 2;
        f.tarX = tarX;
        f.tarY = tarY;
      }
    } else if (t === 6) {
      delay(7, 25);
      kn.k_sgscene = 6.1;
      if (nohit) {
        kn.progamer = false;
        kn.k_sgscene = 0;
        B.mnfight = 99;
        B.myfight = 99;
      }
    } else if (t === 6.1) {
      // every frame for 25 frames
      let frdmg = rng.irange(75, 125);
      const m = party[kn.k_sgtarget];
      const c = m.charId;
      if (room.time % 2 === 0 && c !== 4) snd.play('snd_damage', 0.75, 0.85 + rng.random(0.2));
      // scr_dead: their move for this turn is gone
      m.action = 0;
      m.special = 0;
      m.downed = true;
      if (c === 4) {
        frdmg = gmlRound(frdmg / 16);
        frdmg = Math.min(m.hp - 1, frdmg);
      }
      m.hp -= frdmg;
      kn.k_sgdmg += frdmg;
      kn.k_gloom[c] = Math.min(m.hp - 1, kn.k_gloom[c]);
      if (m.hp <= 0) {
        kn.k_freeze[c] = 1;
      } else {
        m.downed = false; // scr_revive
      }
    } else if (t === 7) {
      kn.state = 0;
      delay(8, 30);
      kn.k_sgscene = 7.1;
      const h = heroOf(kn.k_sgtarget);
      const m = party[kn.k_sgtarget];
      const tarX = h.x + 24;
      const tarY = h.y + h.myheight - 24;
      const caster = party[kn.k_sgcaster];
      addDmg({ x: tarX, y: tarY, value: kn.k_sgdmg, color: caster ? DMG_COLOR[caster.id] : '#ffffff' });
      m.faceaction = 0;
      if (m.charId !== 4) {
        if (m.hp <= 0) {
          const rt = room.create(tarX + 38, tarY - 32, 'obj_recruitanim');
          rt.image_index = 12; // FROZEN
        }
      } else {
        shakeObj(room, h, 4, 1);
      }
    } else if (t === 8) {
      room.destroyAll('obj_spell_snowgrave_snowflake');
      room.destroyAll('obj_spell_snowgrave');
      B.spelldelay = 1;
      kn.k_sgscene = 0;
      kn.k_scenefloat = 1;
      kn.k_yoff = 0;
    } else if (t === 4.2) {
      snowbreakFreeze();
    } else if (t === 4.3) {
      snowbreakAfter();
    }
    if (kn.state === 10 && kn.k_scenefloat) kn.y = kn.ystart + (kn.k_yoff || 0) + Math.cos(kn.siner2 / 8) * 8;
  }

  // ---- the secret ending (k_sgscene 4.2 / 4.3) ----------------------------
  const heroByChar = (id) => room.heroes.find((h) => h.char === id && h.member.hp > 0);
  const anyHero = (id) => room.heroes.find((h) => h.char === id);
  // scr_speaker
  function speaker(who) {
    G.typer = { silent: 36, susie: 47, ralsei: 45, noelle: 59 }[who];
    G.fc = { silent: 0, susie: 1, ralsei: 2, noelle: 3 }[who];
    G.fe = 0;
  }
  function sbText(msgs) {
    const t = battleText(msgs);
    knight.sbWriter = t.writer;
    return t;
  }
  const flakesNow = () => room.all('obj_spell_snowgrave_snowflake');
  const songs = []; // global.currentsong[1..11]
  // The snow gathers on the Knight, then freezes him solid.
  function snowbreakFreeze() {
    const kn = knight;
    kn.k_scscene++;
    const sc = kn.k_scscene;
    let snowX = 28;
    let snowY = 60;
    let snowS = 56;
    let snowD = 5;
    if (sc >= 25) {
      snowS = 72;
      let sh = 1;
      if (sc > 60) kn.aetimer = 1;
      if (sc >= 88) {
        sh = 0;
        if (kn.image_alpha < 1) kn.image_alpha += 0.1;
        if (kn.k_sgvol > 0) kn.k_sgvol -= 0.035;
        if (sc === 88) {
          // wind_highplace.ogg (pitch 0.66) and ten low drones of snd_ominous
          const wind = mus.loop('wind_highplace', 0, 0.66);
          if (wind) mus.volume(wind, 0.5, 90);
          songs.push(wind);
          for (let i = 0; i < 10; i++) {
            const o = mus.loop('snd_ominous', 0, 0.06 + i * 0.015);
            if (o) mus.volume(o, 0.3, 120 + i * 12);
            songs.push(o);
          }
        }
        if (kn.k_scrP > 0.02) {
          kn.k_scrP -= 0.01;
          snd.pitch(kn.k_scr, kn.k_scrP);
        }
        if (sc === 88) {
          for (const f of flakesNow()) {
            f.hspeed = rng.range(-5, 5);
            f.flakescale += 0.01;
            f.vspeed = rng.range(0.5, 1.5);
            f.gravity = -0.35;
            f.con = 5;
            doom(room, f, 45);
            lerpvar(room, f, 'image_alpha', f.image_alpha, 0, 45);
            lerpvar(room, f, 'image_angle', 0, rng.choose(-720, -360, 360, 720), 45);
          }
        }
        if (sc === 94) {
          const su = heroByChar('susie');
          if (su) {
            su.x += 4;
            su.y -= 1;
            Object.assign(su, { state: 8, hurt: 0, attacktimer: 0, sprite_index: 'spr_susie_surprised_step_back', image_speed: 0, image_index: 1 });
            shakeObj(room, su);
          }
          const ra = heroByChar('ralsei');
          if (ra) {
            ra.x -= 6;
            Object.assign(ra, { state: 8, hurt: 0, attacktimer: 0, sprite_index: 'spr_ralsei_shocked_more', image_speed: 0, image_index: 0, hspeed: -6, vspeed: -2, friction: 1 });
          }
          const no = anyHero('noelle');
          if (no) {
            Object.assign(no, { state: 8, hurt: 0, attacktimer: 0, sprite_index: 'spr_noelleb_idle_sideb', image_speed: 0, image_index: 0 });
            shakeObj(room, no);
          }
          snd.play('snd_wing');
        }
        if (sc === 100) {
          // the number SnowGrave would have done
          const caster = party[kn.k_sgcaster];
          let dmgv = Math.max(Math.ceil((caster ? caster.mag : 0) * 40), kn.hp) + rng.irandom(600);
          if (dmgv < 2000) dmgv = 2000 + rng.irandom(600);
          addDmg({ x: kn.monsterx, y: kn.monstery, value: dmgv, color: caster ? DMG_COLOR[caster.id] : '#ffffff' });
        }
        if (sc === 160) {
          hud.tension.hspeed = -15;
          setSnowbreak();
          setWon();
          kn.k_skiptextdelay = [];
          kn.k_rsh = 0;
          kn.k_nsh = 0;
          kn.k_sgscene = 4.3;
          kn.k_scscene = 1000;
          return;
        }
        for (const f of flakesNow()) afterimageFast(room, f, 0.16);
      } else if (sc >= 65) {
        if (sc === 80) {
          kn.image_alpha = 0;
          kn.sprite_index = 'spr_iceK';
          snd.play('snd_petrify', 1, 0.75);
          const a = room.create(kn.x + 120, kn.y + 40, 'obj_afterimage_screen');
          a.xrate = 0.01;
          a.yrate = 0.01;
          a.faderate = 0.05;
          a.draw_end = false;
          a.depth = 5 + 1; // obj_battlecontroller.depth + 1
        }
        if (kn.k_sgvol > 0) kn.k_sgvol -= 0.02;
        for (const f of flakesNow()) f.flakescale += 0.015;
        snowX = 115;
        snowY = 100;
        snowD = 3;
        snowS = 90 + (sc - 64) * 2;
        sh = 0;
        if (sc === 65) {
          shakeObj(room, kn, 4, 1);
          snd.play('snd_wing', 0.8, 0.7);
          kn.x += 34;
          kn.y += -46;
          kn.sprite_index = 'spr_roaringknight_flurry_prepare';
          kn.k_scr = snd.play('snd_knight_roar', 1, 1.2);
          kn.k_scrP = 0.9;
        } else {
          kn.k_scrP -= 0.01;
          snd.pitch(kn.k_scr, kn.k_scrP);
        }
        for (const f of flakesNow()) afterimageFast(room, f, 0.16);
      } else if (sc >= 55) {
        kn.image_index = 2;
        for (const f of flakesNow()) f.flakescale += 0.01;
        snowX = 92;
        snowY = 72;
        snowD = 4;
        sh = 5;
        snowS = 90;
        if (sc === 55) {
          snd.play('snd_wing', 0.8, 0.7);
          snd.play('snd_break1', 0.8, 0.7);
        }
        for (const f of flakesNow()) afterimageFast(room, f, 0.16);
      } else if (sc >= 40) {
        snowX = 56;
        snowY = 66;
        snowD = 4;
        sh = 3;
        snowS = 80;
        if (sc === 40) {
          snd.play('snd_wing');
          snd.play('snd_break1');
        }
        for (const f of flakesNow()) afterimageFast(room, f, 0.16);
      }
      kn.x = kn.k_scsceneX + rng.irange(-sh, sh);
    }
    const ys = Math.max(1, sc / 50);
    for (const f of flakesNow()) {
      if (f.con === 1 && room.time % snowD === 0) {
        f.image_alpha = 0.05 + sc / 130;
        f.tarX = kn.x + snowX + rng.range(-snowS, snowS);
        f.tarY = kn.y + snowY + rng.range(-snowS, snowS) * ys;
      }
    }
    if (sc === 1) {
      kn.k_scenefloat = 0;
      kn.image_index = 3;
      B.spelldelay = Infinity;
      kn.k_scsceneX = kn.x;
      snd.play('snd_wing');
      shakeObj(room, kn, 4, 1);
    } else if (sc === 25) {
      snd.play('snd_wing');
    }
  }

  // "Noelle became stronger." filling the background, a sentence at a time
  // (k_scwt: an obj_writer with special 7, rate -4 and ^X after each one).
  function createStronger() {
    const SENT = 'Noelle became stronger. ';
    const st = { shown: 0, target: 0, started: false, lines: [] };
    // obj_writer user event 5: break at the last space before 68 characters
    let line = '';
    for (let i = 0; i < 60; i++) {
      for (const word of SENT.trim().split(' ')) {
        const tt = line ? `${line} ${word}` : word;
        if (tt.length > 68) { st.lines.push(`${line} `); line = word; } else line = tt;
      }
    }
    const ox = room.camera.x - 68;
    const oy = room.camera.y - 18;
    st.next = () => { st.started = true; st.target += SENT.length; };
    const extra = {
      id: newId(),
      depth: 150000 - 1, // obj_bgfountaintest.depth - 1
      draw: (g) => {
        if (!st.started) return;
        st.shown = Math.min(st.target, st.shown + 4);
        let left = st.shown;
        g.save();
        g.translate(-room.camera.x, -room.camera.y);
        for (let li = 0; li < st.lines.length && left > 0; li++) {
          const l = st.lines[li];
          for (let ci = 0; ci < l.length && left > 0; ci++, left--) {
            const ch = l[ci];
            if (ch === ' ') continue;
            drawBitmapText(g, 'fnt_mainbig', ch, ox + ci * 16 + rng.random(1), oy + li * 36 + rng.random(1), { alpha: 0.15 });
          }
        }
        g.restore();
      },
    };
    room.extras.push(extra);
    return st;
  }

  // The party's reactions and Noelle's breakdown, then the credits.
  function snowbreakAfter() {
    const kn = knight;
    kn.aetimer = 1;
    const sc = kn.k_scscene - 1000;
    const su = () => heroByChar('susie');
    const ra = () => heroByChar('ralsei');
    const no = () => anyHero('noelle');
    if (kn.k_rsh > 0) {
      kn.k_rsh--;
      if (kn.k_rsh === 1) {
        if (ra()) shakeObj(room, ra(), 4, 1);
        kn.k_rsh = rng.irange(15, 45);
      }
    }
    if (kn.k_nsh > 0) {
      kn.k_nsh--;
      if (kn.k_nsh === 1) {
        if (no()) shakeObj(room, no(), 4, 1);
        kn.k_nsh = rng.irange(15, 45);
      }
    }
    if (sc === 0) snd.stop('snd_knight_roar');
    const set8 = (h, spr, idx) => { if (h) { h.state = 8; h.sprite_index = spr; if (idx !== undefined) h.image_index = idx; } };
    if (sc === 0 && !writerExists()) {
      let skip = 1;
      B.myfight = 99;
      B.mnfight = 99;
      speaker('silent');
      let msgs = [' ', '%%%'];
      if (su()) {
        skip = 0;
        su().image_index = 0;
        su().x -= 4;
        speaker('susie');
        msgs = ['\\EF* ^1.^1.^1./', '\\EG* Noelle...?/%'];
      }
      if (ra()) {
        ra().x += 22;
        ra().y += 2;
        set8(ra(), 'spr_ralsei_surprised_right_walk', 0);
      }
      if (skip) kn.k_skiptextdelay = [30];
      sbText(msgs);
      kn.k_scscene++;
    } else if (sc === 1 && !writerExists()) {
      speaker('silent');
      let msgs = [' ', '%%%'];
      if (su()) {
        su().y += 2;
        set8(su(), 'spr_susie_look_back');
        speaker('susie');
        msgs = ['\\EU* Wha^3t kind of spell was that...?/%'];
      }
      if (ra()) {
        ra().friction = 0;
        set8(ra(), 'spr_ralsei_walk_right_sad', 0);
      } else {
        // (friction = 0 applies to Ralsei even when he's down)
        const r0 = anyHero('ralsei');
        if (r0) r0.friction = 0;
      }
      if (no()) {
        set8(no(), 'spr_noelleb_pray', 0);
        shakeObj(room, no(), 4, 1);
        kn.k_nsh = 5;
      }
      if (msgs[0] === ' ') kn.k_skiptextdelay = [10];
      sbText(msgs);
      kn.k_scscene++;
    } else if (sc === 2 && !writerExists()) {
      speaker('silent');
      let msgs = [' ', '%%%'];
      set8(su(), 'spr_susie_look_back');
      set8(ra(), 'spr_ralsei_walk_up_sad', 0);
      if (no()) {
        speaker('noelle');
        G.fc = 0;
        G.fe = 0;
        msgs = ["* (I...^1)&* (No^1, I wasn't...)/%"];
        set8(no(), 'spr_noelleb_pray', 1);
      }
      sbText(msgs);
      kn.k_scscene++;
    } else if (sc === 3 && !writerExists()) {
      speaker('silent');
      let msgs = [' ', '%%%'];
      set8(su(), 'spr_susie_look_back');
      set8(ra(), 'spr_ralsei_walk_up_sad', 0);
      if (no()) {
        speaker('noelle');
        G.fe = 0;
        G.fc = 0;
        msgs = ['* (W-Why did...)/%'];
        set8(no(), 'spr_noelleb_defeat', 0);
      }
      sbText(msgs);
      kn.k_scscene++;
    } else if (sc === 4 && !writerExists()) {
      let skip = 1;
      speaker('silent');
      let msgs = [' ', '%%%'];
      if (su()) {
        su().x += 2;
        su().y -= 4;
        set8(su(), 'spr_susie_walk_down_dw_unhappy');
      }
      if (ra()) {
        skip = 0;
        speaker('ralsei');
        msgs = ["\\Eb* (This isn't how..^2. this fight was meant to...)/", "\\Ec* (What's..^1. going to happen now...?)/%"];
        set8(ra(), 'spr_ralsei_walk_left_sad', 0);
        shakeObj(room, ra(), 4, 1);
      }
      set8(no(), 'spr_noelleb_defeat', 0);
      if (skip) {
        if (no()) shakeObj(room, no(), 4, 1);
        snd.play('snd_bump');
        kn.k_skiptextdelay = [16];
      }
      sbText(msgs);
      kn.k_scscene++;
    } else if (sc === 5 && !writerExists()) {
      let skip = 1;
      speaker('silent');
      let msgs = [' ', '%%%'];
      if (su()) {
        skip = 0;
        speaker('susie');
        msgs = ['\\ER* I-..^1.&* Noelle, are you...- ', '%%%'];
        su().vspeed = 0.3;
        set8(su(), 'spr_susie_walk_down_dw_unhappy', 1);
        su().image_speed = 0.08;
      }
      set8(ra(), 'spr_ralsei_walk_left_sad', 0);
      set8(no(), 'spr_noelleb_defeat', 0);
      if (skip) {
        if (no()) shakeObj(room, no(), 4, 1);
        snd.play('snd_bump');
        kn.k_skiptextdelay = [14];
      } else {
        kn.k_skiptextdelay = [40];
      }
      sbText(msgs);
      kn.k_scscene++;
    } else if (sc === 6 && !writerExists()) {
      kn.k_scwt = createStronger();
      kn.k_ndelay = -1;
      kn.k_ntimer = -1;
      if (su()) {
        su().vspeed = -2;
        su().friction = 0.25;
        set8(su(), 'spr_susie_walk_down_dw_unhappy', 0);
        su().image_speed = 0;
      }
      if (ra()) {
        shakeObj(room, ra(), 4, 1);
        set8(ra(), 'spr_ralsei_walk_up_sad', 0);
      }
      let msgs = [' ^8 ^1 %%%'];
      if (no()) {
        speaker('noelle');
        G.fc = 0;
        G.fe = 0;
        msgs = [
          '* N-No...^2!&* T-This was done^1, right?^2!&* W-We stopped this^3! ',
          "* E-Everything was fine^2! N-Nothing was wrong^2! I didn't..^3. ",
          '* Nobody else needed t^1o^2.^2.^5.^4 ',
          '%%%',
        ];
        shakeObj(room, no());
        kn.k_nsh = 10;
        set8(no(), 'spr_noelleb_defeat', 0);
      } else {
        speaker('silent');
      }
      kn.k_skiptextdelay = [96, 94, 125];
      sbText(msgs);
      kn.k_scscene++;
    } else if (sc === 7 && !writerExists()) {
      speaker('silent');
      set8(su(), 'spr_susie_walk_right_look_down_dw', 0);
      if (su()) su().image_speed = 0;
      set8(ra(), 'spr_ralsei_walk_right_sad', 0);
      if (no()) {
        snd.play('snd_bump');
        shakeObj(room, no());
        set8(no(), 'spr_noelleb_defeat', 0);
      }
      kn.k_skiptextdelay = [5];
      sbText([' ', '%%%']);
      kn.k_scscene++;
    } else if (sc === 8 && !writerExists()) {
      // everything fades to black (in front of the HUD; the text stays)
      const b = room.create(-32, -32, 'obj_marker');
      b.sprite_index = 'spr_pxwhite';
      b.image_xscale = 2000;
      b.image_yscale = 2000;
      b.image_alpha = 0;
      b.image_blend = '#000000';
      b.depth = 5 - 1;
      lerpvar(room, b, 'image_alpha', 0, 1, 30);
      kn.blackall = b;
      speaker('silent');
      kn.k_skiptextdelay = [35];
      sbText([' ', '%%%']);
      kn.k_scscene++;
    } else if (sc === 9 && !writerExists()) {
      speaker('noelle');
      G.fc = 0;
      G.fe = 0;
      const t = sbText(["* I..^2.&* I-I don't.../%"]);
      t.writer.rate = 3;
      kn.k_scscene = 1009.5;
    } else if (sc === 9.5 && !writerExists()) {
      speaker('noelle');
      G.fc = 0;
      G.fe = 0;
      const t = sbText(["* I don't understand.../%"]);
      t.writer.rate = 3;
      t.writer.shake = 1;
      kn.k_scscene = 1010;
    } else if (sc === 10 && !writerExists()) {
      speaker('silent');
      kn.k_skiptextdelay = [45];
      sbText([' ', '%%%']);
      kn.k_scscene++;
    } else if (sc === 11 && !writerExists()) {
      // room_ed: the credits (global.tempflag[86])
      setState('credits');
      return;
    }
    // k_skiptextdelay: pages that turn on their own
    const sk = kn.k_skiptextdelay;
    if (sk && sk.length > 0 && sk[0] > 0) {
      sk[0]--;
      if (sk[0] <= 0) {
        if (kn.sbWriter && !kn.sbWriter.dead) kn.sbWriter.nextmsg();
        sk.shift();
      }
    }
    if (sc >= 7 && sc <= 9) {
      const n = anyHero('noelle');
      const nd = n ? n.depth : 140;
      for (const h of room.heroes) {
        if (h.char === 'kris') h.depth = nd + 5;
        if (h.char === 'susie') h.depth = nd + 4;
        if (h.char === 'ralsei') h.depth = nd + 3;
      }
      kn.depth = nd + 2;
      if (kn.k_ndelay === -1) {
        kn.k_ndelay = 16;
        kn.k_ntimer = 16;
      }
      kn.k_ntimer++;
      if (kn.k_ntimer >= kn.k_ndelay) {
        const afadd = (16 - kn.k_ndelay) * 0.14;
        room.with('obj_afterimage_screen', (a) => { a.faderate *= 1.24; });
        const a = room.create(room.camera.x + 320 + rng.range(-24, 24), room.camera.y + 240 + rng.range(-24, 24), 'obj_afterimage_screen');
        a.alpha = 0.01 + afadd;
        a.xrate = 0;
        a.yrate = 0;
        a.hspeed = rng.range(-0.15, 0.15);
        a.vspeed = rng.range(-0.15, 0.15);
        a.faderate = 0.022;
        a.depth = nd + 1;
        kn.k_ntimer -= kn.k_ndelay;
        kn.k_ndelay = Math.max(2, kn.k_ndelay - 0.4);
        const lv = snd.play('snd_dtrans_lw', 1, 2);
        snd.volume(lv, 0.05 + kn.k_ndelay / 100);
        const nm = party.find((m) => m.charId === 4);
        if (nm) {
          nm.hp = Math.min(nm.hp + 4, 999);
          nm.maxhp = Math.min(nm.maxhp + 4, 999);
        }
        if (kn.k_scwt) {
          if (!kn.k_scwt.started) {
            if (n) n.shX = n.x;
            kn.k_scwt.next();
          } else {
            if (n) {
              n.x = n.shX;
              shakeObj(room, n, 4, 1);
            }
            kn.k_scwt.next();
          }
        }
      }
    }
    if (kn.sbWriter && !kn.sbWriter.dead) kn.sbWriter.skippable = 0;
  }
  // a scene calling scr_mnendturn again, with its own battle message
  function sceneEndTurn(msg) {
    mnendturnBody();
    message = msg;
    startMenu();
  }
  // From the cut on, TP above 125 (50%) spills off the bar as orange sparks.
  function tpSliced() {
    if (!sideB || !(knight.k_tpscene >= 10 || knight.k_tpscene === -1)) return false;
    const x = room.camera.x + gmlRound(hud.tension.x);
    const y = room.camera.y + 40;
    const sh = 196;
    let i = 125.1;
    const sep = B.tension >= 200 ? 7.5 : 4;
    while (i <= B.tension) {
      const tpnum = i / 2.5;
      let dly = Math.ceil((i - 125) / 20);
      let hsp = [-1, 1];
      let vsp = [-2, -1];
      if (knight.k_tpscene >= 10) {
        dly = 0;
        hsp = [-3, -5];
        vsp = [-2, -5];
      }
      for (let h = 0; h < 3; h++) {
        const yy = h * 1.5 + (y + sh) - tpnum * 1.96;
        const sy = h * 1.5 + (y + sh) - 98;
        const p = room.create(x + 3.4 + h * 6.66, sy, 'obj_marker');
        p.sprite_index = 'spr_roaringknight_finalslash_mask';
        p.image_speed = 0;
        p.depth = 1 - 1;
        p.hspeed = rng.range(hsp[0], hsp[1]);
        p.vspeed = rng.range(vsp[0], vsp[1]);
        p.image_blend = '#ffa040';
        p.image_xscale = rng.range(0.46, 0.68);
        p.image_yscale = p.image_xscale / 1.75;
        p.gravity = 0.35;
        if (dly > 0) {
          lerpvar(room, p, 'vspeed', 0, p.vspeed, dly);
          lerpvar(room, p, 'y', sy, yy, dly);
          lerpvar(room, p, 'image_alpha', 1.5, 0, 25 + dly);
          doom(room, p, 35 + dly);
        } else {
          p.y = yy;
          lerpvar(room, p, 'image_alpha', 4.5, 0, 45);
          doom(room, p, 45);
        }
      }
      i += sep;
    }
    B.tension = Math.max(0, Math.min(B.tension, 125));
    hud.tension.apparent = Math.max(0, Math.min(hud.tension.apparent, 125));
    hud.tension.current = Math.max(0, Math.min(hud.tension.current, 125));
    return true;
  }

  function startMenu() {
    for (const row of B.bmenucoord) row.fill(0);
    B.mnfight = 0;
    B.myfight = 0;
    B.bmenuno = 0;
    B.charturn = 0;
    knight.hittarget = 0;
    for (const h of room.heroes) h.tu = 0;
    if (!charmove(0)) B.charturn = 1;
    if (B.charturn === 1 && !charmove(1)) B.charturn = 2;
    B.acting = [0, 0, 0];
    B.actingsingle = [0, 0, 0];
    B.actingsimul = [0, 0, 0];
    B.actingtarget = [0, 0, 0];
    for (let i = 0; i < 3; i++) B.temptension[i] = B.tension;
    for (const m of party) {
      m.special = 0;
      m.action = 0;
      m.faceaction = 0;
    }
    B.currentactingchar = 0;
    Object.assign(knight, { acting: 0, actingsus: 0, actingral: 0, actingnoe: 0 });
    // nobody left who can move (only after a scene has downed the last one
    // standing): the turn ends straight away
    if (B.charturn === 2 && !charmove(2)) endturn();
  }

  // obj_battlecontroller Step while choosing (global.myfight == 0)
  function updateMenu(input) {
    if (B.bmenuno === 0) {
      // battlewriter: the flavour text, remade if it's gone
      if (!menuText || menuText.writer.dead) {
        G.typer = 4;
        menuText = battleText([message], { menu: true });
      }
    } else if (menuText && !menuText.writer.dead) {
      menuText.writer.skipme = 1;
    }
    // practice mode: can_input = false (the overlay takes the input)
    menu.step(input, !practice);
  }

  function updateFight(input) {
    fight.step(input);
    for (const ev of fight.events.splice(0)) {
      const h = heroOf(ev.slot);
      h.points = ev.points;
      h.state = 1;
      h.attacktimer = 0;
    }
    if (fight.finished) {
      // attackpress: heroes stop attacking; global.mnfight = 1
      room.with('obj_heroparent', (h) => {
        if (h.state === 1) h.state = 0;
        h.attacked = 0;
        h.itemed = 0;
      });
      fight = null;
      beginEnemyTalk();
      B.myfight = -1;
    }
  }

  const scene = {
    room, // for debugging
    party,
    B,
    // for the test harness
    debug: {
      writerExists: () => writerExists(),
      state: () => state,
      message: () => message,
      turn: () => turn,
      sideB,
      gear,
      fight: () => fight,
    },
    // Leaving the battle: snd_free(global.batmusic[0]) / snd_stop_all
    dispose() {
      mus.stop(batmusic);
      snd.stopAll();
      if (endScene && endScene.dispose) endScene.dispose();
    },
    // ESC: leaves No Hit mode
    onEscape() { if (nohit) onExit('title'); },
    update(input) {
      room.input = input;
      lastInput = input;
      room.time = (room.time || 0) + 1; // global.time (obj_time Begin Step)
      // alarms: the text writers and the spell phase
      for (const t of texts) t.writer.alarms(!!input.held.cancel);
      if (balloonWriting()) balloon.writer.alarms(!!input.held.cancel);
      if (spellphase) spellphase.alarms();
      if (practice || endless) knight.hp = knight.maxhp;
      stateFrame++;
      dmg.step(rng);
      stepHud(hud, party, B.myfight === 0 ? B.charturn : -1, B.tension);

      if (state === 'credits' || state === 'gameover') {
        endScene.update(input);
        return;
      }
      // global.heartx / hearty (obj_heart Step), and tempflag[96]: the
      // Knight got under 60% HP this fight
      if (room.heart && !room.heart.dead) lastHeart = { x: room.heart.x + 2 - room.camera.x, y: room.heart.y + 2 - room.camera.y };
      if (knight.hp <= knight.maxhp * 0.6) knight.reachedFinal = true;
      if (state === 'victory' || state === 'endless') {
        if (stateFrame > 20 && input.pressed.confirm) onExit('retry');
        else if (stateFrame > 20 && input.pressed.cancel) onExit('title');
        return;
      }

      // obj_battlecontroller Step
      if (B.myfight === 0 && B.mnfight === 0) updateMenu(input);
      else if (B.myfight === 1 && fight) updateFight(input);
      controllerTurnLogic();
      burnEffect();
      B.onebuffer -= 1;
      B.twobuffer -= 1;
      B.lbuffer -= 1;
      B.rbuffer -= 1;
      // ThornRing (Noelle's weapon 13): every 12 frames in the Knight fight
      // (not in practice), Noelle loses 1 HP while above a third of her max.
      if (!practice && gear.weapon[4] === 13 && tSiner % 12 === 0) {
        const n = party.find((m) => m.charId === 4);
        if (n && n.hp > gmlRound(n.maxhp / 3)) n.hp--;
      }
      tSiner++;
      // obj_knight_enemy Step
      if (state === 'battle') {
        knightModStep();
        zpStep();
        if (knight.k_nhscene > 0) nhSceneStep();
        sgSceneStep();
        if (knight.k_tpscene > 0) tpSceneStep();
        knightTurnLogic();
        if (nohitStep()) return;
        partyDownCheck();
        if (B.myfight === 3) knightActLogic();
      }
      if (fightFade && fightFade !== fight) {
        fightFade.step(input);
        if (fightFade.done) fightFade = null;
      }
      room.inBullets = B.mnfight === 2;
      flushNoises();
      room.step();
      // obj_spellphase Step (after the heroes, which cast in theirs)
      if (spellphase) spellphase.step();
      pruneTexts();
      // (game over: obj_knight_enemy Step, partyDownCheck)
      knightEndStep();
    },

    draw(ctx, frame, debug) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, 640, 480);

      lastCanvas = ctx.canvas;
      if (state === 'credits' || state === 'gameover') {
        endScene.draw(ctx);
        return;
      }
      if (state === 'victory') {
        drawText(ctx, 'VICTORY!', 320, 170, { size: 24, align: 'center' });
        if (state === 'victory') drawText(ctx, `Total: ${turn} Turns`, 320, 215, { size: 16, align: 'center' });
        drawText(ctx, 'Z: retry    X: title', 320, 250, { size: 16, align: 'center', color: '#c0c0c0' });
        return;
      }
      if (state === 'endless') {
        const score = turn - 1;
        drawText(ctx, `ENDLESS - SIDE ${weird ? 'B' : 'A'}`, 320, 130, { size: 24, align: 'center' });
        drawText(ctx, `Survived ${score} Turn${score === 1 ? '' : 's'}  (Lap ${endlessRun.lap})`, 320, 185, { size: 16, align: 'center' });
        drawText(ctx, endlessRun.newBest ? 'NEW BEST!' : `Best: ${endlessRun.best}`, 320, 215, { size: 16, align: 'center', color: endlessRun.newBest ? '#ffff00' : '#ffffff' });
        drawText(ctx, 'Z: retry    X: title', 320, 265, { size: 16, align: 'center', color: '#c0c0c0' });
        return;
      }

      room.draw(ctx);
      // Draw GUI
      drawSpeed(ctx);
      if (endless) {
        drawText(ctx, `LAP ${endlessRun.lap}   TURN ${turn}   BEST ${endlessRun.best}`, 320, 6, { size: 12, align: 'center', color: '#ffffff' });
      }
      if (practice && lastInput) practice.gui(ctx, lastInput);
      if (debug.hitboxes && room.heart && !room.heart.dead) {
        const s = room.heart;
        ctx.save();
        ctx.translate(-room.camera.x, -room.camera.y);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.strokeRect(s.x + 10 - 25, s.y + 10 - 25, 50, 50);
        ctx.fillStyle = '#f0f';
        ctx.fillRect(s.x + 10 - 1.5, s.y + 10 - 1.5, 3, 3);
        ctx.restore();
      }
    },

    debugInfo() {
      return {
        turn, seed: rng.seed,
        myfight: B.myfight,
        mnfight: B.mnfight,
        bmenuno: B.bmenuno,
        charturn: B.charturn,
        attack: current ? current.name : '-',
        instances: room.instances.length,
        soul: room.heart && !room.heart.dead ? `${room.heart.x},${room.heart.y}` : '-',
        tp: `${B.tension.toFixed(1)}/${TENSION.max}`,
        turntimer: room.g.turntimer.toFixed(1),
        knightHp: knight.hp,
        dmgred: knight.damagereduction.toFixed(3),
      };
    },
  };

  // (with nobody in the party there's no menu: the SOUL scene starts)
  if (party.length) startMenu();
  else { B.myfight = 99; B.mnfight = 99; }
  return scene;
}
