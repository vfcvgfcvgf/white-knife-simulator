// The Kaizo Knight's attack order (Side A), extracted from
// obj_knight_enemy user event 14 (Other_24) of Kaizo Roaring Knight v3.0.
// choice = attackChoice (which bullet setup), diff = attackdiff,
// phase = attackPhase, next = the attack that follows.
// `ported` marks attacks that run in the simulator so far.

export const ATTACK_TABLE = {
  atk_Starstorm1: { name: "Starstorm 1", msg: "* Suddenly, a supernova.", choice: 1, diff: 0, phase: 1, next: "atk_CrescentSlash" },
  atk_CrescentSlash: { name: "Crescent Slash", msg: "* Cold bursts of wind rush past your face.", choice: 0, diff: 0, phase: 1, next: "atk_Vortex1" },
  atk_Vortex1: { name: "Vortex 1", msg: "* Blades encircle your head.", choice: 2, diff: 5, phase: 1, next: "atk_Splitter1" },
  atk_Splitter1: { name: "Splitter 1", msg: "* Suddenly, a tempest.", choice: 109, diff: 2, phase: 1, next: "atk_Tunnel1" },
  atk_Tunnel1: { name: "Tunnel 1", msg: "* Your vision narrows.&* ... You feel cornered.", choice: 13, diff: 0, phase: 1, next: "atk_RisingAbyssB" },
  atk_RisingAbyssB: { name: "Rising Abyss", msg: "* The ground shudders beneath you.", choice: 3, diff: 0, phase: 1, next: "atk_Multislash1" },
  atk_Multislash1: { name: "Multislash 1", msg: "* Your gaze falters.&* You're seeing double.", choice: 5, diff: 0, phase: 1, next: "atk_DiamondStorm" },
  atk_DiamondStorm: { name: "Diamond Storm", msg: "* You felt lightheaded.&* You saw diamonds, falling like snow...", choice: 12, diff: 0, phase: 1, next: "atk_Swords1" },
  atk_Swords1: { name: "Swords 1", msg: "* You felt something behind your head, hovering closer than ever.", choice: 17, diff: 0, phase: 1, next: "atk_Frenzy1" },
  atk_Frenzy1: { name: "Frenzy 1", msg: "* You feel a tug on your SOUL.", choice: 7, diff: 0, phase: 1, next: "atk_Starstorm2" },
  atk_Starstorm2: { name: "Starstorm 2", msg: "* You felt lightheaded.&* You saw a storm of shining stars...", choice: 1, diff: 1, phase: 2, next: "atk_Quickslash" },
  atk_Quickslash: { name: "Quickslash", msg: "* Sharp gusts rush past you as fast as can be.", choice: 105, diff: 0, phase: 2, next: "atk_Splitter2" },
  atk_Splitter2: { name: "Splitter 2", msg: "* Suddenly, swift winds slice through like a hurricane.", choice: 2, diff: 1, phase: 2, next: "atk_Vortex2" },
  atk_Vortex2: { name: "Vortex 2", msg: "* Your gaze falters.&* ... Your head is spinning.", choice: 13, diff: 3, phase: 2, next: "atk_PierceBlades" },
  atk_PierceBlades: { name: "Pierce Blades", msg: "* You feel trapped, pinned against the dark.", choice: 110, diff: 0, phase: 2, next: "atk_Frenzy2B" },
  atk_Frenzy2B: { name: "Frenzy 2", msg: "* The ground quakes under you.&* The sky cracks fiercely.", choice: 102, diff: 0, phase: 2, next: "atk_Tunnel2" },
  atk_Tunnel2: { name: "Tunnel 2", msg: "* Your vision narrows.&* Your mind twists and turns.", choice: 15, diff: 0, phase: 2, next: "atk_Swords2" },
  atk_Swords2: { name: "Swords 2", msg: "* You felt something behind your head.&* Your gaze falters.", choice: 16, diff: 0, phase: 2, next: "atk_Multislash2" },
  atk_Multislash2: { name: "Multislash 2", msg: "* Your gaze shatters.&* You're seeing double.", choice: 5, diff: 1, phase: 2, next: "atk_Starstorm3" },
  atk_Starstorm3: { name: "Starstorm 3", msg: "* You felt lightheaded.&* The onslaught of stars blinds you.", choice: 1, diff: 2, phase: 3, next: "atk_Splitter3" },
  atk_Splitter3: { name: "Splitter 3", msg: "* Suddenly, swift winds blast through like a cyclone.", choice: 108, diff: 0, phase: 3, next: "atk_XAttacks" },
  atk_XAttacks: { name: "Sword Storm", msg: "* The air splits apart, crashing down.", choice: 107, diff: 0, phase: 3, next: "atk_Vortex3" },
  atk_Vortex3: { name: "Vortex 3", msg: "* Your gaze falters.&* Blades enclose around you.", choice: 111, diff: 0, phase: 3, next: "atk_Swords3" },
  atk_Swords3: { name: "Swords 3", msg: "* You feel a storm of swords surround you.", choice: 14, diff: 0, phase: 3, next: "atk_Frenzy3" },
  atk_Frenzy3: { name: "Frenzy 3", msg: "* Your SOUL feels torn apart.", choice: 106, diff: 0, phase: 3, next: "atk_Starstorm4" },
  atk_Starstorm4: { name: "Starstorm 4", msg: "* You felt lightheaded.&* ... The night sky spins around you.", choice: 20, diff: 0, phase: 4, next: "atk_Multislash3" },
  atk_Multislash3: { name: "Multislash 3", msg: "* Your gaze spirals out of control.", choice: 5, diff: 2, phase: 4, next: "atk_Quickslash" },
  atk_Starstorm4Final: { name: "Starstorm 4", msg: "* You felt lightheaded.&* ... The night sky spins around you.", choice: 20, diff: 0, phase: 4, next: "atk_Multislash3Final" },
  atk_Multislash3Final: { name: "Multislash 3", msg: "* Your gaze spirals out of control.", choice: 5, diff: 2, phase: 4, next: "atk_KnightGlow" },
  atk_KnightGlow: { name: "Suspense", msg: "* Your mind grows hazy.", choice: -1, diff: 1, phase: 4, next: "atk_RoaringDelta" },
  atk_RoaringDelta: { name: "Roaring DELTA", msg: "* The Knight's form becomes blinding. A strange energy fills the area...", choice: 104, diff: 0, phase: 4, next: "AfterFinal" },
};

// Side B (Weird Route) swaps these (Other_24 "Alternate Adjustments").
export const SIDE_B_CHANGES = {
  atk_RisingAbyssB: { choice: 101 },
  atk_Swords1: { choice: 112 },
  atk_KnightGlow: { msg: '* The air grows cold.' },
  atk_RoaringDelta: { msg: '* ...' },
  atk_Quickslash: { choice: 105.1 },
};

export const FIRST_ATTACK = 'atk_Starstorm1';

// kaizo_atkorder (no shuffle): the 27 attacks, then Suspense and Roaring
// DELTA. The Knight goes through it by index (obj_knight_enemy Step at the
// end of each enemy turn); the `next` fields above aren't used for that.
export const ATTACK_ORDER = [
  'atk_Starstorm1', 'atk_CrescentSlash', 'atk_Vortex1', 'atk_Splitter1', 'atk_Tunnel1', 'atk_RisingAbyssB',
  'atk_Multislash1', 'atk_DiamondStorm', 'atk_Swords1', 'atk_Frenzy1', 'atk_Starstorm2', 'atk_Quickslash',
  'atk_Splitter2', 'atk_Vortex2', 'atk_PierceBlades', 'atk_Frenzy2B', 'atk_Tunnel2', 'atk_Swords2',
  'atk_Multislash2', 'atk_Starstorm3', 'atk_Splitter3', 'atk_XAttacks', 'atk_Vortex3', 'atk_Swords3',
  'atk_Frenzy3', 'atk_Starstorm4', 'atk_Multislash3', 'atk_KnightGlow', 'atk_RoaringDelta',
];
