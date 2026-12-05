import { gmlRound } from '../core/gml.js';
import { HEROES, DAMAGE, PARTY_ORDER } from './config.js';
import { charGear } from './loadout.js';

// Party members in battle. `slot` is the position in the party (0..2),
// matching global.char[slot] in the game. `gear` is the loadout
// (global.charweapon / chararmor1 / chararmor2).
export function createParty(memberIds, gear) {
  // scr_fixparty: the game always orders the party Kris, Susie, Ralsei, Noelle.
  const ordered = PARTY_ORDER.filter((id) => memberIds.includes(id));
  return ordered.map((id, slot) => {
    const base = HEROES[id];
    // global.battleat[slot] = at + itemat[0] + itemat[1] + itemat[2] (same
    // for df / mag). Kaizo's stat caps (_mymax in obj_knight_enemy) only
    // touch the base stats, which are already under them here.
    const cg = gear ? charGear(base.charId, gear) : null;
    return {
      id,
      slot,
      name: base.name,
      charId: base.charId,
      maxhp: base.maxhp,
      hp: base.maxhp,
      at: cg ? cg.at : base.at,     // global.battleat
      df: cg ? cg.df : base.df,     // global.battledf
      mag: cg ? cg.mag : base.mag,  // global.battlemag
      weapon: cg ? cg.weapon : 0,   // global.charweapon
      armor: cg ? cg.armor : [0, 0], // chararmor1 / chararmor2 (23 = Shadow Mantle)
      elements: cg ? cg.elements : [], // itemelement / itemelementamount [1], [2]
      action: 0,           // global.charaction (10 = DEFEND)
      defending: false,
      downed: false,
      hurtTimer: 0,
      gloom: 0,            // Kaizo Side B status, not active yet
    };
  });
}

export const aliveMembers = (party) => party.filter((m) => m.hp > 0);
export const isPartyDead = (party) => party.every((m) => m.hp <= 0);
const hasMantle = (m) => m.armor[0] === 23 || m.armor[1] === 23;

// scr_damage_calculation: every point of DF removes 3, 2 or 1 damage
// depending on how big the hit is compared to the target's max HP.
export function damageCalculation(damage, member) {
  let d = damage;
  const a = member.maxhp / 5;
  const b = member.maxhp / 8;
  for (let i = 0; i < member.df; i++) {
    if (d > a) d -= 3;
    else if (d > b) d -= 2;
    else d -= 1;
  }
  return Math.max(d, 1);
}

// scr_randomtarget_old: a random slot that can be targeted (3 if none can).
export function randomTargetOld(party, rng) {
  const can = (i) => !!party[i] && party[i].hp > 0; // global.charcantarget
  if (!can(0) && !can(1) && !can(2)) return 3;
  let t = rng.choose(0, 1, 2);
  while (!can(t)) t = rng.choose(0, 1, 2);
  return t;
}

// Who a single-target hit lands on, the way scr_damage / scr_damage_maxhp
// do it in the Knight fight. `preset` is the bullet's own `target`: if that
// member is already down, a random standing one is picked first
// (scr_randomtarget_old). Then scr_kaizo_target: a Shadow Mantle wearer
// draws the hit (at most twice in a row, damagecounter); otherwise the
// first slot is hit more often when the other two are healthy. When nobody
// it would pick is standing, the hit keeps the preset target.
export function kaizoTarget(party, rng, knight, preset = 0) {
  const bySlot = [party[0], party[1], party[2]];
  const hp = (m) => (m ? m.hp : 0);
  let target = preset;
  if (target < 3 && hp(bySlot[target]) <= 0) target = randomTargetOld(party, rng);

  let mantle = -1;
  bySlot.forEach((m, i) => { if (m && hasMantle(m) && m.hp > 0) mantle = i; });
  const mc = mantle;
  if (knight.damagecounter >= 2) mantle = -1;
  if (mantle === -1) {
    const sus = bySlot[1] ? Math.max(bySlot[1].hp / bySlot[1].maxhp, 0.45) : 0;
    const ral = bySlot[2] ? Math.max(bySlot[2].hp / bySlot[2].maxhp, 0.45) : 0;
    let krisRange = 2 - sus - ral;
    const hitstat = rng.range(0, 2);
    if (bySlot[0] && bySlot[0].hp < 0) krisRange = -1;
    if (hitstat > krisRange) {
      if (hp(bySlot[0]) > 0) target = 0;
      if (hp(bySlot[1]) > 0 && hp(bySlot[2]) > 0) target = rng.choose(1, 2);
      else if (hp(bySlot[1]) > 0) target = 1;
      else if (hp(bySlot[2]) > 0) target = 2;
    } else {
      target = 0;
    }
    if (target !== mc) knight.damagecounter = 0;
  } else {
    knight.damagecounter++;
    target = mantle;
  }
  return target;
}

// scr_element_damage_reduction(element, char): each armor of the bullet's
// element (9 = both 2 and 8, 10 = every element) takes its amount off.
export function elementDamageReduction(element, member) {
  let reduction = 1;
  if (element !== 0) {
    for (const e of member.elements || []) {
      if (e.element !== 0) {
        if (e.element === element) reduction -= e.amount;
        if (e.element === 9 && (element === 2 || element === 8)) reduction -= e.amount;
        if (e.element === 10) reduction -= e.amount;
      }
    }
  }
  if (reduction < 0.25) reduction = 0.25;
  return reduction;
}

// scr_armorcheck_equipped(char, armor): how many of the two armor slots hold it.
export const armorCount = (m, armor) => (m.armor[0] === armor ? 1 : 0) + (m.armor[1] === armor ? 1 : 0);
// scr_armorcheck_equipped_party(armor)
export const partyArmorCount = (party, armor) => party.reduce((t, m) => t + armorCount(m, armor), 0);

// scr_damage for a single-target bullet in the Knight fight.
export function applyBulletDamage(party, rawDamage, slot, practice = false, element = 0, truedamage = false) {
  const m = party[slot];
  if (!m) return null;
  let t = rawDamage;
  // (true damage, during Roaring DELTA: none of the reductions)
  if (!truedamage) {
    t = damageCalculation(rawDamage, m);
    let mantle = false;
    if (hasMantle(m)) { t = gmlRound(t * DAMAGE.shadowMantle); mantle = true; }
    if (m.id === 'noelle') t = gmlRound(t * DAMAGE.noelle);
    if (m.action === 10) t = Math.ceil((DAMAGE.defendNumerator * t) / DAMAGE.defendDenominator);
    if (!mantle) t = Math.ceil(t * elementDamageReduction(element, m));
  }
  if (t < DAMAGE.minimum) t = DAMAGE.minimum;

  let shown = t;
  // Practice mode: global.hp = maxhp + tdamage, so the hit leaves full HP.
  if (practice) m.hp = m.maxhp + t;
  if (m.hp <= 0) {
    // Already down: takes a quarter.
    shown = gmlRound(t / 4);
    m.hp -= shown;
  } else {
    m.hp -= t;
    if (m.hp <= 0) {
      shown = gmlRound(m.hp + 999);
      m.hp = DAMAGE.downedHp;
      m.downed = true;
    }
  }
  m.hurtTimer = 15;
  return { target: m, dmg: shown, downed: m.downed };
}
