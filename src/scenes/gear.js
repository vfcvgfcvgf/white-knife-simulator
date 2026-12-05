// Gear / Items: the party's equipment and inventory, on one screen in the
// Dark World menu style. Everything is unlocked; equipping still follows the
// game's rules (scr_weaponinfo / scr_armorinfo "who can equip"), and the
// character says their line about what you put on them (or try to), like
// scr_itemcomment in the Dark World EQUIP menu.
//
// Keyboard: arrows move, Z picks, X goes back, C removes an item, Left /
// Right on the left list switch between EQUIP and ITEMS.
// Mouse: click to pick, scroll the lists, right-click to go back or remove.
import { drawSprite, drawBitmapText, textWidth } from '../core/assets.js';
import { darkbox, wrapText } from './menu-style.js';
import { snd } from '../core/audio.js';
import { HEROES, PARTY_ORDER } from '../battle/config.js';
import {
  loadGear, saveGear, resetLayout, partyLabel, weaponInfo, armorInfo, itemInfo, charGear, ITEM_POOL, DEFAULT_GEAR,
} from '../battle/loadout.js';
import { WEAPONS, ARMORS, BLUE_RIBBON_RALSEI } from '../data/gear.js';

const FONT = 'fnt_mainbig';
const WHITE = '#ffffff';
const GRAY = '#808080';
const DKGRAY = '#404040';
const ORANGE = '#ffa040';
const YELLOW = '#ffff00';
const RED = '#ff0000';
const HPCOLOR = { 1: '#00ffff', 2: '#ff00ff', 3: '#00ff00', 4: '#ffff00' };
const CHARNAME = { 1: 'Kris', 2: 'Susie', 3: 'Ralsei', 4: 'Noelle' };

const BOX_TITLE = [20, 8, 619, 71];
const BOX_LEFT = [20, 80, 309, 445];
const BOX_RIGHT = [320, 80, 619, 445];
const ROW = 27;
const TOP = 98;              // first row's y in both boxes
const EQUIP_PICK_ROWS = 7;   // picker rows when choosing equipment
const ITEM_PICK_ROWS = 9;    // picker rows when choosing an item
const TABS = ['EQUIP', 'ITEMS', 'RESET', 'CLEAR', 'DONE'];
const TAB_X = [50, 168, 286, 404, 522];

const hash = (s) => String(s ?? '').replace(/#/g, '\n');
const oneLine = (s) => String(s ?? '').replace(/#/g, ' ').trim();
const blank = (s) => !s || String(s).trim() === '';

function rect(g, x1, y1, x2, y2, color, alpha = 1) {
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.fillRect(Math.round(x1), Math.round(y1), Math.round(x2 - x1) + 1, Math.round(y2 - y1) + 1);
  g.restore();
}
// fnt_mainbig text squeezed to fit `maxw` pixels if it's too long
function text(g, str, x, y, color = WHITE, { font = FONT, maxw = 0, align = 'left', alpha = 1 } = {}) {
  const s = String(str ?? '');
  const w = textWidth(font, s);
  const xs = maxw > 0 && w > maxw ? maxw / w : 1;
  drawBitmapText(g, font, s, x, y, { color, xs, align, alpha });
}
// draw_item_icon: spr_dmenu_items at 2x in the draw colour
function icon(g, x, y, frame, color = WHITE) {
  drawSprite(g, 'spr_dmenu_items', frame, x, y, 2, 2, 0, 1, color);
}
const inside = (m, x1, y1, x2, y2) => m.inside && m.x >= x1 && m.x < x2 && m.y >= y1 && m.y < y2;

export function createGearScene({ partyIds, onExit }) {
  // this party's own equipment layout (items are shared by every party)
  const gear = loadGear(partyIds);
  const layoutName = partyLabel(partyIds);
  // global.char: the party in scr_fixparty order
  const chars = PARTY_ORDER.filter((id) => partyIds.includes(id)).map((id) => HEROES[id].charId);
  const weaponIds = Object.keys(WEAPONS).map(Number).filter((n) => n > 0).sort((a, b) => a - b);
  const armorIds = Object.keys(ARMORS).map(Number).filter((n) => n > 0).sort((a, b) => a - b);

  let tab = 0;          // 0 EQUIP, 1 ITEMS
  let focus = 'left';   // 'tabs' | 'left' | 'pick'
  let tabCur = 0;
  let row = 0;          // EQUIP: char * 3 + slot (0 weapon, 1-2 armor); ITEMS: bag slot
  let pick = 0;
  let scroll = 0;
  let pickList = [];    // ids shown in the picker
  let comment = null;   // { who, msg, life }
  let jewel = 0;
  let exiting = false;
  const hold = { up: 0, down: 0 };

  const save = () => saveGear(gear);
  const leftRows = () => (tab === 0 ? chars.length * 3 : 12);
  const pickRows = () => (tab === 0 ? EQUIP_PICK_ROWS : ITEM_PICK_ROWS);
  const rowChar = () => chars[Math.floor(row / 3)];
  const rowSlot = () => row % 3;
  const slotId = (charId, slot) => (slot === 0 ? gear.weapon[charId] : slot === 1 ? gear.armor1[charId] : gear.armor2[charId]);
  const slotInfo = (slot) => (slot === 0 ? weaponInfo : armorInfo);

  // y of a left-list row
  function leftY(i) {
    if (tab === 1) return TOP + i * ROW;
    const ci = Math.floor(i / 3);
    return TOP + (ci * 4 + 1 + (i % 3)) * ROW;
  }

  function say(who, msg) {
    if (blank(msg)) return;
    comment = { who, msg: oneLine(msg), life: 120 };
  }

  // ---- the picker -------------------------------------------------------------
  function openPick() {
    if (tab === 0) {
      const charId = rowChar();
      const slot = rowSlot();
      const ids = slot === 0 ? weaponIds : armorIds;
      const info = slotInfo(slot);
      // what they can wear first, then the rest (greyed out, like the game)
      const can = ids.filter((id) => info(id).chars[charId] === 1);
      const cant = ids.filter((id) => info(id).chars[charId] !== 1);
      pickList = slot === 0 ? [...can, ...cant] : [0, ...can, ...cant];
      pick = Math.max(0, pickList.indexOf(slotId(charId, slot)));
    } else {
      pickList = ITEM_POOL.slice();
      const cur = gear.items[row];
      pick = cur ? Math.max(0, pickList.indexOf(cur)) : 0;
    }
    scroll = Math.max(0, Math.min(pick - Math.floor(pickRows() / 2), pickList.length - pickRows()));
    focus = 'pick';
    snd.play('snd_select');
  }
  function clampScroll() {
    const n = pickRows();
    if (pick < scroll) scroll = pick;
    if (pick >= scroll + n) scroll = pick - n + 1;
    scroll = Math.max(0, Math.min(scroll, Math.max(0, pickList.length - n)));
  }

  function choose() {
    const id = pickList[pick];
    if (tab === 0) {
      const charId = rowChar();
      const slot = rowSlot();
      const info = slotInfo(slot)(id);
      let msg = charId > 1 ? info.msg[charId] : ' ';
      // BlueRibbon: Ralsei's cheer goes one line further each time
      if (slot > 0 && charId === 3 && id === 26) msg = BLUE_RIBBON_RALSEI[gear.ribbon];
      if (info.chars[charId] === 1) {
        if (slot === 0) gear.weapon[charId] = id;
        if (slot === 1) gear.armor1[charId] = id;
        if (slot === 2) gear.armor2[charId] = id;
        if (slot > 0 && charId === 3 && id === 26 && gear.ribbon < 15) gear.ribbon++;
        save();
        snd.play('snd_equip');
        focus = 'left';
      } else {
        snd.play('snd_cantselect');
      }
      say(charId, msg);
    } else {
      const items = gear.items;
      let slot = row;
      if (slot >= items.length) {
        if (items.length >= 12) return;
        items.push(id);
        slot = items.length - 1;
      } else {
        items[slot] = id;
      }
      save();
      snd.play('snd_select');
      // the next slot, so filling the bag is quick
      row = Math.min(slot + 1, 11);
      focus = 'left';
    }
  }

  function removeItem(i) {
    if (i < gear.items.length) {
      gear.items.splice(i, 1);
      save();
      snd.play('snd_smallswing');
      if (row > gear.items.length) row = gear.items.length;
    } else {
      snd.play('snd_cantselect');
    }
  }

  function activateTab(i) {
    if (i === 0 || i === 1) {
      if (tab !== i) { tab = i; row = 0; }
      focus = 'left';
      snd.play('snd_select');
    } else if (i === 2) {
      // RESET: back to the defaults (the Chapter 3 save) for this tab
      if (tab === 0) {
        // this party's layout back to the default one
        gear.ribbon = DEFAULT_GEAR.ribbon;
        resetLayout(gear);
      } else {
        gear.items = DEFAULT_GEAR.items.slice();
        save();
      }
      snd.play('snd_equip');
      comment = { who: 0, msg: tab === 0 ? `${layoutName}: equipment back to the default.` : 'Items back to the defaults.', life: 90 };
    } else if (i === 3) {
      if (tab === 1 && gear.items.length) {
        gear.items = [];
        save();
        snd.play('snd_smallswing');
        comment = { who: 0, msg: 'The bag is empty.', life: 90 };
      } else snd.play('snd_cantselect');
    } else if (i === 4) {
      exit();
    }
  }

  function exit() {
    if (exiting) return;
    exiting = true;
    snd.play('snd_smallswing');
    onExit();
  }

  // held up/down repeat (8 frames, then every 2)
  function repeat(input, dir) {
    if (!input.held[dir]) { hold[dir] = 0; return false; }
    hold[dir]++;
    if (input.pressed[dir]) return true;
    if (hold[dir] >= 8) { hold[dir] = 6; return true; }
    return false;
  }
  const move = () => { snd.stop('snd_menumove'); snd.play('snd_menumove'); };

  // ---- keyboard ---------------------------------------------------------------
  function keys(input) {
    const p = input.pressed;
    const up = repeat(input, 'up');
    const down = repeat(input, 'down');

    if (focus === 'tabs') {
      if (p.left) { tabCur = (tabCur + TABS.length - 1) % TABS.length; move(); }
      if (p.right) { tabCur = (tabCur + 1) % TABS.length; move(); }
      if (down) { focus = 'left'; move(); }
      if (p.confirm) activateTab(tabCur);
      else if (p.cancel) exit();
      return;
    }

    if (focus === 'left') {
      if (up) {
        if (row === 0) { focus = 'tabs'; tabCur = tab; } else row--;
        move();
      }
      if (down && row < leftRows() - 1) { row++; move(); }
      if (p.left || p.right) {
        tab = tab === 0 ? 1 : 0;
        row = 0;
        move();
      }
      if (p.confirm) openPick();
      else if (p.menu && tab === 1) removeItem(row);
      else if (p.cancel) exit();
      return;
    }

    if (focus === 'pick') {
      const n = pickList.length;
      if (up && pick > 0) { pick--; move(); }
      if (down && pick < n - 1) { pick++; move(); }
      if (p.left) { pick = Math.max(0, pick - pickRows()); move(); }
      if (p.right) { pick = Math.min(n - 1, pick + pickRows()); move(); }
      clampScroll();
      if (p.confirm) choose();
      else if (p.cancel) { focus = 'left'; snd.play('snd_smallswing'); }
    }
  }

  // ---- mouse ------------------------------------------------------------------
  function mouse(m) {
    if (!m.inside) return;
    // the tabs
    for (let i = 0; i < TABS.length; i++) {
      const w = textWidth(FONT, TABS[i]);
      if (inside(m, TAB_X[i] - 26, 20, TAB_X[i] + w + 8, 58)) {
        if (m.moved && focus !== 'pick' && (focus !== 'tabs' || tabCur !== i)) { focus = 'tabs'; tabCur = i; move(); }
        if (m.click) { tabCur = i; activateTab(i); }
        return;
      }
    }
    // the left list
    for (let i = 0; i < leftRows(); i++) {
      const y = leftY(i);
      if (inside(m, 30, y - 2, 300, y + ROW - 2)) {
        if (m.moved && focus !== 'pick' && (focus !== 'left' || row !== i)) { focus = 'left'; row = i; move(); }
        if (m.click) { row = i; openPick(); }
        if (m.rclick && tab === 1) { row = i; removeItem(i); }
        return;
      }
    }
    // the picker
    if (focus === 'pick') {
      if (inside(m, BOX_RIGHT[0], BOX_RIGHT[1], BOX_RIGHT[2], BOX_RIGHT[3]) && m.wheel) {
        scroll = Math.max(0, Math.min(scroll + m.wheel * 2, Math.max(0, pickList.length - pickRows())));
        pick = Math.max(scroll, Math.min(pick, scroll + pickRows() - 1));
      }
      for (let j = 0; j < pickRows(); j++) {
        const i = scroll + j;
        if (i >= pickList.length) break;
        const y = TOP + j * ROW;
        if (inside(m, 330, y - 2, 600, y + ROW - 2)) {
          if (m.moved && pick !== i) { pick = i; move(); }
          if (m.click) { pick = i; choose(); }
          break;
        }
      }
      if (m.rclick) { focus = 'left'; snd.play('snd_smallswing'); }
    }
  }

  // ---- drawing ----------------------------------------------------------------
  function drawTabs(g) {
    darkbox(g, ...BOX_TITLE, jewel);
    TABS.forEach((t, i) => {
      let c = WHITE;
      if (i === tab) c = YELLOW;
      if (i === 3 && (tab !== 1 || !gear.items.length)) c = GRAY;
      text(g, t, TAB_X[i], 24, c);
      if (focus === 'tabs' && tabCur === i) drawSprite(g, 'spr_heart', 0, TAB_X[i] - 24, 32);
    });
  }

  function drawStatLines(g, x, y, cg, next) {
    const lines = [['Attack', cg.at, 1], ['Defense', cg.df, 4], ['Magic', cg.mag, 5]];
    lines.forEach(([label, v, ic], i) => {
      const yy = y + i * ROW;
      icon(g, x, yy + 6, ic);
      text(g, label, x + 22, yy);
      if (next) {
        const nv = next[i];
        const d = nv - v;
        const col = d > 0 ? YELLOW : d < 0 ? RED : WHITE;
        text(g, `${v}`, x + 160, yy, GRAY);
        text(g, `${nv}`, x + 210, yy, col);
        drawBitmapText(g, 'fnt_main', '>', x + 194, yy + 6, { color: GRAY });
      } else {
        text(g, `${v}`, x + 160, yy);
      }
    });
  }

  function drawEquipLeft(g) {
    chars.forEach((charId, ci) => {
      const hy = TOP + ci * 4 * ROW;
      const cg = charGear(charId, gear);
      text(g, CHARNAME[charId], 44, hy, HPCOLOR[charId]);
      drawBitmapText(g, 'fnt_main', `AT${cg.at} DF${cg.df} MG${cg.mag}`, 292, hy + 8, { color: GRAY, align: 'right' });
      const bicon = charId === 4 ? 5 : charId - 1;
      for (let k = 0; k < 3; k++) {
        const i = ci * 3 + k;
        const y = leftY(i);
        const sel = (focus === 'left' || focus === 'pick') && row === i;
        if (sel) drawSprite(g, 'spr_heart', 0, 44, y + 8);
        else drawSprite(g, 'spr_dmenu_equip', k === 0 ? bicon : k + 2, 40, y + 2, 2, 2, 0, 0.6);
        const id = slotId(charId, k);
        const info = slotInfo(k)(id);
        if (id) {
          icon(g, 70, y + 6, info.icon, sel && focus === 'pick' ? ORANGE : WHITE);
          text(g, info.name, 90, y, sel && focus === 'pick' ? ORANGE : WHITE, { maxw: 200 });
        } else {
          text(g, '(Nothing)', 90, y, DKGRAY);
        }
      }
    });
  }

  function drawAbilities(g, x, y, abil) {
    abil.forEach((a, i) => {
      const yy = y + i * 18;
      if (blank(a.text)) drawBitmapText(g, 'fnt_main', '(No ability.)', x + 22, yy, { color: a.color === WHITE ? DKGRAY : a.color });
      else {
        icon(g, x, yy + 2, a.icon, ORANGE);
        drawBitmapText(g, 'fnt_main', a.text, x + 22, yy, { color: a.color });
      }
    });
  }

  function drawEquipRight(g) {
    const charId = rowChar();
    const slot = rowSlot();
    const cg = charGear(charId, gear);
    if (focus !== 'pick') {
      text(g, CHARNAME[charId], 340, TOP, HPCOLOR[charId]);
      drawStatLines(g, 340, TOP + ROW + 4, cg, null);
      drawAbilities(g, 340, TOP + ROW * 4 + 12, cg.slots.map((s) => ({ text: s.ability, icon: s.abilityicon, color: WHITE })));
      rect(g, 340, 284, 600, 285, DKGRAY);
      const id = slotId(charId, slot);
      const info = slotInfo(slot)(id);
      const name = id ? info.name : '(Nothing)';
      text(g, name, 340, 292, id ? WHITE : DKGRAY, { maxw: 255 });
      if (id) wrapText(g, hash(info.desc), 340, 324, 255, GRAY);
      return;
    }
    // the picker
    const n = EQUIP_PICK_ROWS;
    const info = slotInfo(slot);
    for (let j = 0; j < n; j++) {
      const i = scroll + j;
      if (i >= pickList.length) break;
      const id = pickList[i];
      const it = info(id);
      const ok = it.chars[charId] === 1;
      const y = TOP + j * ROW;
      const col = ok ? WHITE : GRAY;
      if (i === pick) drawSprite(g, 'spr_heart', 0, 338, y + 8);
      if (id) {
        icon(g, 360, y + 6, it.icon, col);
        text(g, it.name, 380, y, i === slotId(charId, slot) ? YELLOW : col, { maxw: 205 });
      } else {
        text(g, '(Nothing)', 380, y, ok ? WHITE : DKGRAY);
      }
    }
    drawScrollbar(g, pickList.length, n);
    // what it would change
    const id = pickList[pick];
    const it = info(id);
    const ok = it.chars[charId] === 1;
    const now = cg.slots[slot];
    const y0 = TOP + n * ROW + 8;
    if (ok) {
      const next = [cg.at + it.at - now.at, cg.df + it.df - now.df, cg.mag + it.mag - now.mag];
      const lab = ['AT', 'DF', 'MG'];
      [cg.at, cg.df, cg.mag].forEach((v, k) => {
        const d = next[k] - v;
        const col = d > 0 ? YELLOW : d < 0 ? RED : WHITE;
        drawBitmapText(g, 'fnt_main', `${lab[k]} ${v} > `, 340 + k * 88, y0, { color: GRAY });
        drawBitmapText(g, 'fnt_main', `${next[k]}`, 340 + k * 88 + textWidth('fnt_main', `${lab[k]} ${v} > `), y0, { color: col });
      });
      if (!blank(it.ability)) {
        icon(g, 340, y0 + 20, it.abilityicon, ORANGE);
        drawBitmapText(g, 'fnt_main', it.ability, 362, y0 + 18, { color: it.ability === now.ability ? WHITE : YELLOW });
      } else if (!blank(now.ability)) {
        drawBitmapText(g, 'fnt_main', `(loses ${now.ability})`, 362, y0 + 18, { color: RED });
      }
    } else {
      drawBitmapText(g, 'fnt_main', `${CHARNAME[charId]} can't equip this.`, 340, y0, { color: GRAY });
    }
    if (id) wrapText(g, hash(it.desc), 340, y0 + 40, 255, GRAY);
  }

  function drawScrollbar(g, total, n) {
    if (total <= n) return;
    const x = 602;
    const y1 = TOP + 4;
    const y2 = TOP + n * ROW - 6;
    rect(g, x, y1, x + 3, y2, DKGRAY);
    const h = Math.max(8, ((y2 - y1) * n) / total);
    const top = y1 + ((y2 - y1 - h) * scroll) / Math.max(1, total - n);
    rect(g, x, top, x + 3, top + h, WHITE);
  }

  function drawItemsLeft(g) {
    for (let i = 0; i < 12; i++) {
      const y = leftY(i);
      const id = gear.items[i];
      const sel = (focus === 'left' || focus === 'pick') && row === i;
      if (sel) drawSprite(g, 'spr_heart', 0, 44, y + 8);
      drawBitmapText(g, 'fnt_main', `${i + 1}`, 82, y + 8, { color: DKGRAY, align: 'right' });
      if (id) text(g, itemInfo(id).name, 92, y, sel && focus === 'pick' ? ORANGE : WHITE, { maxw: 196 });
      else text(g, '---', 92, y, DKGRAY);
    }
  }

  function drawItemInfo(g, id, y) {
    const it = itemInfo(id);
    drawBitmapText(g, 'fnt_main', `In battle: ${oneLine(it.descb)}`, 340, y, { color: YELLOW });
    if (!blank(it.desc) && it.desc !== '---') wrapText(g, hash(it.desc), 340, y + 20, 255, GRAY);
  }

  function drawItemsRight(g) {
    if (focus !== 'pick') {
      const id = gear.items[row];
      if (!id) {
        text(g, 'Empty slot', 340, TOP, DKGRAY);
        wrapText(g, 'Pick an item to put here.', 340, TOP + 36, 255, GRAY);
      } else {
        text(g, itemInfo(id).name, 340, TOP, WHITE, { maxw: 255 });
        drawItemInfo(g, id, TOP + 36);
      }
      drawBitmapText(g, 'fnt_main', `${gear.items.length} / 12 items`, 340, 412, { color: GRAY });
      return;
    }
    const n = ITEM_PICK_ROWS;
    for (let j = 0; j < n; j++) {
      const i = scroll + j;
      if (i >= pickList.length) break;
      const id = pickList[i];
      const y = TOP + j * ROW;
      if (i === pick) drawSprite(g, 'spr_heart', 0, 338, y + 8);
      text(g, itemInfo(id).name, 360, y, id === gear.items[row] ? YELLOW : WHITE, { maxw: 230 });
    }
    drawScrollbar(g, pickList.length, n);
    drawItemInfo(g, pickList[pick], TOP + n * ROW + 8);
  }

  function hint() {
    if (focus === 'tabs') return 'Left/Right: choose   Z: select   X: done';
    if (focus === 'pick') {
      return tab === 0 ? 'Z: equip   X: back   Left/Right: page' : 'Z: put in the bag   X: back   Left/Right: page';
    }
    return tab === 0 ? 'Z: change   Left/Right: ITEMS   X: done' : 'Z: change   C: remove   Left/Right: EQUIP   X: done';
  }

  return {
    update(input) {
      jewel++;
      if (comment && --comment.life <= 0) comment = null;
      if (exiting) return;
      keys(input);
      if (!exiting && input.mouse) mouse(input.mouse);
      if (row > leftRows() - 1) row = leftRows() - 1;
    },
    draw(g) {
      g.fillStyle = '#000';
      g.fillRect(0, 0, 640, 480);
      drawTabs(g);
      darkbox(g, ...BOX_LEFT, jewel);
      darkbox(g, ...BOX_RIGHT, jewel);
      if (tab === 0) { drawEquipLeft(g); drawEquipRight(g); } else { drawItemsLeft(g); drawItemsRight(g); }
      // the character's line about it (obj_menuwriter), or the controls
      if (comment) {
        const a = Math.min(1, comment.life / 20);
        const who = comment.who ? `${CHARNAME[comment.who]}: ` : '';
        drawBitmapText(g, 'fnt_main', who, 30, 454, { color: comment.who ? HPCOLOR[comment.who] : WHITE, alpha: a });
        drawBitmapText(g, 'fnt_main', comment.msg, 30 + textWidth('fnt_main', who), 454, { color: WHITE, alpha: a });
      } else {
        drawBitmapText(g, 'fnt_main', hint(), 30, 454, { color: GRAY });
        // whose layout this is (each party keeps its own)
        if (tab === 0) text(g, `${layoutName} layout`, 610, 454, DKGRAY, { font: 'fnt_main', align: 'right' });
      }
    },
  };
}

// For the title's preview box: each member's battle stats with this gear.
export function gearSummary(partyIds) {
  const gear = loadGear(partyIds);
  return PARTY_ORDER.filter((id) => partyIds.includes(id)).map((id) => {
    const cid = HEROES[id].charId;
    const cg = charGear(cid, gear);
    return { id, at: cg.at, df: cg.df, mag: cg.mag, weapon: weaponInfo(cg.weapon).name, armor: cg.armor.map((a) => armorInfo(a).name) };
  });
}
