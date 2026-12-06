// kaizo_setAttack / kaizo_setAttack_sideb (obj_knight_enemy user event 13,
// Other_23). Step 0 makes the box and sends the SOUL to it; step 1 (12 frames
// into the enemy turn) creates the bullet controllers and sets the minimum
// turn length. Side B (the Weird Route) has its own copy of both steps with
// different boxes, difficulties and timers.
import { bulletSpawner, hasControllerType } from '../gml/controller.js';
import { KNIGHT } from '../battle/config.js';
import './starstorm.js';
import './crescent.js';
import './vortex.js';
import './splitter.js';
import './tunnel.js';
import './abyss.js';
import './multislash.js';
import './diamond.js';
import './combo.js';
import './quickslash.js';
import './pierce.js';
import './stream.js';
import './roaring.js';

// Where obj_growtangle is created (view-relative).
export function boxPosition(choice, phase) {
  if (choice === 0) return [300 - 152, 170];
  if (choice === 11) return [320, 190];
  if (choice === 13 && phase !== 2) return [300, 190];
  return [320, 170];
}

// The box settings set right after it is created. `k` is the Knight
// (two attacks copy the Knight's x / y into the box's xstart / ystart: a bug
// in the mod that is kept as is).
export function configureBox(gt, choice, phase, sideB, k) {
  const set = (mx, my) => { if (mx !== undefined) gt.maxxscale = mx; if (my !== undefined) gt.maxyscale = my; };
  if (!sideB) {
    if (choice === 0) { set(0.8); gt.megakeep = 1; gt.keep = 1; }
    if (choice === 1) set(2.25, 1.75);
    if (choice === 4) set(3.5, 3.5);
    if (choice === 10) set(3.5, 1.75);
    if (choice === 11) set(1.5, 1.5);
    if (choice === 12) set(2.5);
    if (choice === 13 && phase !== 2) set(3);
    if (choice === 14) set(1.75, 1.75);
    if (choice === 15) set(2.5);
    if (choice === 17) set(1, 1);
    if (choice === 20) set(2.25, 1.75);
    if (choice === 101) { set(3, 1.5); gt.y -= 64; gt.ystart = k.y; }
    if (choice === 102) { set(3.25, 3); gt.y += 32; }
    if (choice === 103) set(3.5, 1.75);
    if (choice === 107) set(3.5, 3.5);
    if (choice === 110) { set(1.5, 2.5); gt.x -= 110; gt.xstart = k.x; }
    if (choice === 111) set(3);
  } else {
    if (choice === 0) { set(0.6); gt.megakeep = 1; gt.keep = 1; }
    if (choice === 1) set(2.25, 1.5);
    if (choice === 4) set(3.5, 3.5);
    if (choice === 10) set(3.5, 1.75);
    if (choice === 11) set(1.5, 1.5);
    if (choice === 12) set(2.5, 1.4);
    if (choice === 13 && phase !== 2) set(3);
    if (choice === 14) set(1.35, 1.35);
    if (choice === 15) set(2.5);
    if (choice === 17) set(0.8, 0.8);
    if (choice === 20) set(2.25, 1.75);
    if (choice === 101) { set(3, 1.5); gt.y -= 56; gt.ystart = k.y; gt.keep = 1; gt.megakeep = 1; }
    if (choice === 102) { set(3.25, 3); gt.y += 32; }
    if (choice === 103) set(3.5, 1.75);
    if (choice === 107) set(3.5, 3.5);
    if (choice === 110) { set(1.5, 2.5); gt.x -= 110; gt.xstart = k.x; }
    if (choice === 111) set(3);
    if (choice === 112) set(2.5, 2.5);
  }
}

// Some attacks send the SOUL somewhere other than the box centre.
export function heartTarget(choice, phase, gt) {
  if ((choice === 13 && phase !== 2) || choice === 15) return [gt.x - 40, gt.y - 8];
  if (choice === 101) return [gt.x - 10, gt.y + 20];
  return null;
}

// Which attacks the simulator can run so far.
export function isPorted(entry) {
  const c = entry.choice;
  if (c === 1) return hasControllerType(98);
  if (c === 0) return hasControllerType(109) && hasControllerType(151);
  if (c === 2 && entry.phase === 1) return hasControllerType(108) && hasControllerType(154);
  if (c === 2) return hasControllerType(99);
  if (c === 109) return hasControllerType(99);
  if (c === 13 && entry.phase === 1) return hasControllerType(153) && hasControllerType(151);
  if (c === 13 && entry.phase === 2) return hasControllerType(104) && hasControllerType(154);
  if (c === 13 && entry.phase === 3) return hasControllerType(104) && hasControllerType(151);
  if (c === 3) return hasControllerType(106);
  if (c === 101) return hasControllerType(106) && hasControllerType(153);
  if (c === 5) return hasControllerType(104);
  if (c === 12) return hasControllerType(152) && hasControllerType(151);
  if (c === 17 || c === 112) return hasControllerType(151);
  if (c === 7) return hasControllerType(105);
  if (c === 105) return hasControllerType(1001);
  if (c === 105.1) return hasControllerType(97.1);
  if (c === 110) return hasControllerType(101);
  if (c === 102) return hasControllerType(106) && hasControllerType(108);
  if (c === 15) return hasControllerType(102) && hasControllerType(151);
  if (c === 16) return hasControllerType(104) && hasControllerType(151);
  if (c === 14) return hasControllerType(151);
  if (c === 106) return hasControllerType(105) && hasControllerType(1001);
  if (c === 107) return hasControllerType(103);
  if (c === 108) return hasControllerType(99);
  if (c === 111) return hasControllerType(154) && hasControllerType(104);
  if (c === 20) return hasControllerType(98) && hasControllerType(154);
  if (c === -1) return true;
  if (c === 104) return hasControllerType(107);
  return false;
}

const turntimer = (r, t) => { if (r.g.turntimer < t) r.g.turntimer = t; };

// "underboxattack" + "swords falling" (Frenzy 2)
function frenzy2(r, spawner) {
  let dc = spawner();
  dc.type = 106;
  dc.damage = 103;
  dc = spawner();
  dc.type = 108;
  dc.difficulty = 10;
  dc.damage = 103;
  r.g.invc = 0.66;
  turntimer(r, 270);
  // (the sword rain isn't made yet, so this changes nothing)
  r.with('obj_knight_swordfall', (o) => { o.turn_time = 40; });
}

// "quickslash" (105) / "quickslash true" (105.1)
function quickslash(r, spawner, choice) {
  const dc = spawner();
  dc.type = choice === 105 ? 1001 : 97.1;
  dc.damage = 80;
  r.g.invc = 0.4;
  turntimer(r, 9999);
}

// The attacks above 100 that both sides set up the same way.
function phase3(r, spawner, knight, choice) {
  if (choice === 106) {
    // "combinationattack" (Frenzy 3): Quickslash -> Multislash -> Rising Abyss
    knight.first_attack = 1;
    knight.second_attack = 2;
    knight.third_attack = 5;
    const dc = spawner();
    dc.type = 105;
    dc.damage = 80;
    r.g.invc = 0.4;
    turntimer(r, 480);
  } else if (choice === 107) {
    // "xattacks" (Sword Storm)
    const dc = spawner();
    dc.type = 103;
    dc.damage = 206;
    r.g.invc = 0.4;
    turntimer(r, 240);
  } else if (choice === 108) {
    // "Flurry" (Splitter 3)
    const dc = spawner();
    dc.type = 99;
    dc.difficulty = 5;
    r.g.invc = 0.4;
    turntimer(r, 530);
  } else if (choice === 111) {
    // "sword vortex" + "rotatingslash" (Vortex 3; no invc of its own)
    let dc = spawner();
    dc.type = 154;
    dc.difficulty = 3;
    dc.damage = 120;
    dc = spawner();
    dc.type = 104;
    dc.difficulty = 8;
  }
}

// Phase 4 (both sides alike)
function phase4(r, spawner, knight, choice) {
  if (choice === -1) {
    // Suspense: the Knight glows (obj_knight_enemy Step, chargeupcon 1)
    knight.chargeupcon = 1;
  } else if (choice === 20) {
    // "Stars" + "sword vortex" (Starstorm 4)
    let dc = spawner();
    dc.type = 98;
    dc.difficulty = 3.3;
    r.g.invc = 1;
    dc = spawner();
    dc.type = 154;
    dc.difficulty = 3.1;
    dc.damage = 120;
  } else if (choice === 104) {
    // "roaring" (Roaring DELTA)
    const dc = spawner();
    dc.type = 107;
    r.g.invc = 0.5;
  }
}

// Step 1: create the bullet controllers and set the minimum turn length.
export function spawnAttack(r, entry, knight) {
  const { choice, phase } = entry;
  const difficulty = entry.diff;
  const kx = knight.x;
  const ky = knight.y;
  const spawner = () => bulletSpawner(r, kx, ky, KNIGHT.at, knight);

  if (!r.sideB) {
    if (choice === 0) {
      let dc = spawner();
      dc.type = 109;
      dc.difficulty = difficulty;
      r.g.invc = 1;
      dc = spawner();
      dc.type = 151;
      dc.difficulty = 6;
      dc.damage = 153;
      r.g.invc = 1;
    } else if (choice === 2) {
      if (phase === 1) {
        let dc = spawner();
        dc.type = 108;
        dc.difficulty = 0;
        r.g.invc = 0.4;
        dc = spawner();
        dc.type = 154;
        dc.difficulty = 3;
        dc.damage = 120;
      } else if (phase === 2 || phase === 3) {
        // "Flurry"
        const dc = spawner();
        dc.type = 99;
        dc.difficulty = 2;
        r.g.invc = 0.4;
      }
    } else if (choice === 1) {
      const dc = spawner();
      dc.type = 98;
      if (phase === 1) dc.difficulty = 1;
      else if (phase === 2) dc.difficulty = 3;
      else if (phase === 3) dc.difficulty = 3.1;
      r.g.invc = 1;
    } else if (choice === 13) {
      if (phase === 1) {
        // "sword tunnel new" + "tracking swords"
        let dc = spawner();
        dc.type = 153;
        dc.difficulty = 4;
        dc.damage = 62;
        r.g.invc = 0.14;
        dc = spawner();
        dc.type = 151;
        dc.difficulty = 4;
        dc.damage = 206;
        r.g.invc = 0.24;
      } else if (phase === 2) {
        // "rotatingslash" + "sword vortex" (no invc of its own)
        let dc = spawner();
        dc.type = 104;
        dc.difficulty = 1;
        dc = spawner();
        dc.type = 154;
        dc.difficulty = 3;
        dc.damage = 206;
      } else if (phase === 3) {
        let dc = spawner();
        dc.type = 104;
        dc.difficulty = 0;
        dc = spawner();
        dc.type = 104;
        dc.difficulty = 0;
        dc = spawner();
        dc.type = 151;
        dc.difficulty = 0;
        dc.damage = 206;
        r.g.invc = 0.4;
      }
    } else if (choice === 15) {
      // "swordtunnel" + "tracking swords"
      let dc = spawner();
      dc.type = 102;
      r.g.invc = 0.4;
      dc = spawner();
      dc.type = 151;
      dc.difficulty = 7;
      dc.damage = 135;
      r.g.invc = 0.4;
    } else if (choice === 16) {
      // "rotatingslash" + two "tracking swords"
      let dc = spawner();
      dc.type = 104;
      dc.difficulty = 0;
      for (let n = 0; n < 2; n++) {
        dc = spawner();
        dc.type = 151;
        dc.difficulty = 0;
        dc.damage = 206;
        r.g.invc = 0.4;
      }
    } else if (choice === 102) {
      frenzy2(r, spawner);
    } else if (choice === 105 || choice === 105.1) {
      quickslash(r, spawner, choice);
    } else if (choice === 110) {
      // "knightlines"
      const dc = spawner();
      dc.type = 101;
      r.g.invc = 0.4;
      dc.damage = 103;
    } else if (choice === 14) {
      // two "tracking swords" (variant 10)
      for (let n = 0; n < 2; n++) {
        const dc = spawner();
        dc.type = 151;
        dc.difficulty = 10;
        dc.damage = 100;
        r.g.invc = 0.8;
      }
    } else if (choice >= 106 && choice <= 108 || choice === 111) {
      phase3(r, spawner, knight, choice);
    } else if (choice === -1 || choice === 20 || choice === 104) {
      phase4(r, spawner, knight, choice);
    } else if (choice === 7) {
      // "combinationattack" (Frenzy 1): sword rain -> Multislash -> Tunnel slasher
      knight.first_attack = 4;
      knight.second_attack = 2;
      knight.third_attack = 3;
      const dc = spawner();
      dc.type = 105;
      r.g.invc = 0.4;
    } else if (choice === 17) {
      // "tracking swords"
      const dc = spawner();
      dc.type = 151;
      dc.difficulty = 3;
      dc.damage = 206;
      r.g.invc = 0.4;
    } else if (choice === 12) {
      // "diagonal bullets" + "tracking swords"
      let dc = spawner();
      dc.type = 152;
      dc.difficulty = difficulty;
      r.g.invc = 1;
      dc = spawner();
      dc.type = 151;
      dc.difficulty = 7;
      dc.damage = 135;
      r.g.invc = 0.4;
    } else if (choice === 5) {
      // "rotatingslash" (Multislash), made twice
      for (let n = 0; n < 2; n++) {
        const dc = spawner();
        dc.type = 104;
        dc.difficulty = difficulty;
        r.g.invc = 1;
      }
    } else if (choice === 3) {
      // "underboxattack" (Rising Abyss)
      const dc = spawner();
      dc.type = 106;
      dc.damage = 87;
      r.g.invc = 0.4;
    } else if (choice === 109) {
      // "Flurry"
      const dc = spawner();
      dc.type = 99;
      dc.difficulty = 3;
      r.g.invc = 0.4;
      turntimer(r, 350);
    }
    if (choice < 100) {
      if (choice === 7) turntimer(r, 270);
      else if (choice === 2) turntimer(r, 350);
      else if (choice === 0 && difficulty === 0) turntimer(r, 300);
      else if (choice === 0 && difficulty === 1) turntimer(r, 300);
      else if (choice === 11 && difficulty === 0) turntimer(r, 292);
      else if (choice === 11) turntimer(r, 300);
      else if (choice === 12) turntimer(r, 340);
      else if (choice === 13 && difficulty === 3) turntimer(r, 360);
      else if (choice === 13 && phase === 1) turntimer(r, 450);
      else if (choice === 13) turntimer(r, 330);
      else if (choice === 14) turntimer(r, 420);
      else if (choice === 15) turntimer(r, 360);
      else turntimer(r, 240);
    }
  } else {
    turntimer(r, 240);
    if (choice === 0) {
      let dc = spawner();
      dc.type = 109;
      dc.difficulty = difficulty;
      dc = spawner();
      dc.type = 151;
      dc.difficulty = 6.1;
      dc.damage = 153;
      r.g.invc = 1;
      turntimer(r, 300);
    } else if (choice === 2) {
      turntimer(r, 350);
      if (phase === 1) {
        let dc = spawner();
        dc.type = 108;
        dc.difficulty = 1;
        r.g.invc = 0.4;
        dc = spawner();
        dc.type = 154;
        dc.difficulty = 3;
        dc.damage = 120;
      } else if (phase === 2 || phase === 3) {
        const dc = spawner();
        dc.type = 99;
        dc.difficulty = 2;
        r.g.invc = 0.4;
      }
    } else if (choice === 1) {
      const dc = spawner();
      dc.type = 98;
      if (phase === 1) dc.difficulty = 0.17;
      else if (phase === 2) dc.difficulty = 3;
      else if (phase === 3) dc.difficulty = 3.1;
      r.g.invc = 1;
    } else if (choice === 13) {
      if (phase === 1) {
        let dc = spawner();
        dc.type = 153;
        dc.difficulty = 4;
        dc.damage = 62;
        r.g.invc = 0.14;
        dc = spawner();
        dc.type = 151;
        dc.difficulty = 4;
        dc.damage = 206;
        r.g.invc = 0.24;
        turntimer(r, 470);
      } else if (phase === 2) {
        let dc = spawner();
        dc.type = 104;
        dc.difficulty = 2;
        dc = spawner();
        dc.type = 154;
        dc.difficulty = 3;
        dc.damage = 206;
        turntimer(r, 360);
      } else if (phase === 3) {
        let dc = spawner();
        dc.type = 104;
        dc.difficulty = 0;
        dc = spawner();
        dc.type = 104;
        dc.difficulty = 0;
        dc = spawner();
        dc.type = 151;
        dc.difficulty = 0;
        dc.damage = 206;
        r.g.invc = 0.4;
        turntimer(r, 330);
      }
    } else if (choice === 15) {
      let dc = spawner();
      dc.type = 102;
      r.g.invc = 0.4;
      dc = spawner();
      dc.type = 151;
      dc.difficulty = 7;
      dc.damage = 135;
      r.g.invc = 0.4;
      turntimer(r, 360);
    } else if (choice === 16) {
      let dc = spawner();
      dc.type = 104;
      dc.difficulty = 1;
      for (let n = 0; n < 2; n++) {
        dc = spawner();
        dc.type = 151;
        dc.difficulty = 0;
        dc.damage = 206;
        r.g.invc = 0.4;
      }
    } else if (choice === 102) {
      frenzy2(r, spawner);
    } else if (choice === 105 || choice === 105.1) {
      quickslash(r, spawner, choice);
    } else if (choice === 110) {
      const dc = spawner();
      dc.type = 101;
      r.g.invc = 0.4;
      dc.damage = 103;
    } else if (choice === 14) {
      for (let n = 0; n < 2; n++) {
        const dc = spawner();
        dc.type = 151;
        dc.difficulty = 10;
        dc.damage = 100;
        r.g.invc = 0.4;
      }
      turntimer(r, 420);
    } else if (choice >= 106 && choice <= 108 || choice === 111) {
      phase3(r, spawner, knight, choice);
    } else if (choice === -1 || choice === 20 || choice === 104) {
      phase4(r, spawner, knight, choice);
    } else if (choice === 7) {
      // "combinationattack" (Frenzy 1): sword rain -> Multislash -> Tunnel slasher
      knight.first_attack = 4;
      knight.second_attack = 2;
      knight.third_attack = 3;
      const dc = spawner();
      dc.type = 105;
      r.g.invc = 0.4;
      turntimer(r, 270);
    } else if (choice === 17) {
      // "tracking swords"
      const dc = spawner();
      dc.type = 151;
      dc.difficulty = 3.1;
      dc.damage = 206;
      r.g.invc = 0.4;
    } else if (choice === 112) {
      // Swords 1 in Side B
      const dc = spawner();
      dc.type = 151;
      dc.difficulty = 11;
      dc.damage = 206;
      r.g.invc = 0.4;
      turntimer(r, 460);
    } else if (choice === 12) {
      // "diagonal bullets" + "tracking swords"
      let dc = spawner();
      dc.type = 152;
      dc.difficulty = difficulty;
      r.g.invc = 1;
      dc = spawner();
      dc.type = 151;
      dc.difficulty = 7;
      dc.damage = 135;
      r.g.invc = 0.4;
      turntimer(r, 340);
    } else if (choice === 5) {
      for (let n = 0; n < 2; n++) {
        const dc = spawner();
        dc.type = 104;
        dc.difficulty = difficulty;
        r.g.invc = 1;
      }
    } else if (choice === 101) {
      // Side B Rising Abyss: "underboxattack" plus "sword tunnel new"
      let dc = spawner();
      dc.type = 106;
      dc.damage = 103;
      r.g.invc = 1;
      dc = spawner();
      dc.type = 153;
      dc.difficulty = 10;
      dc.damage = 62;
      turntimer(r, 240);
    } else if (choice === 3) {
      if (phase === 1) {
        const dc = spawner();
        dc.type = 106;
        dc.damage = 103;
        r.g.invc = 1;
      }
    } else if (choice === 109) {
      const dc = spawner();
      dc.type = 99;
      dc.difficulty = 3;
      r.g.invc = 0.4;
      turntimer(r, 350);
    }
    // Side B never gives more than 0.7 s of invulnerability
    if (r.g.invc > 0.7) r.g.invc = 0.7;
  }
}
