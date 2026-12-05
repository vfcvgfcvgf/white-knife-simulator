// Main menu in Deltarune's Dark World menu style: the list in a box on the
// left, a preview of the selected row on the right. The mod's file select
// music (kaizo_fileselect) plays.

import { darkbox, text, soul, LAYOUT } from './menu-style.js';
import { drawSprite } from '../core/assets.js';
import { snd, audioSettings } from '../core/audio.js';
import { HEROES } from '../battle/config.js';
import { gearSummary } from './gear.js';
import { OPTIONS, loadSettings, hasWon, anyModifier, loadEndlessBest } from '../battle/settings.js';
import { swordColor } from '../gml/helpers.js';

const ROWS = [
  { id: 'normal', name: 'Normal', ready: true },
  { id: 'sideb', name: 'Side B', ready: true },
  { id: 'endless', name: 'Endless', ready: true, sided: true },
  { id: 'single', name: 'Single Attack', ready: true, sided: true },
  { id: 'nohit', name: 'No Hit', ready: true, sided: true },
  { id: 'party', name: 'Party', ready: true },
  { id: 'gear', name: 'Gear / Items', ready: true },
  { id: 'settings', name: 'Settings', ready: true },
  { id: 'volume', name: 'Volume', ready: true },
];

const ROW_Y = (i) => 104 + i * 40;

// Single Attack and No Hit can be played on either side (Left / Right)
const SIDES_KEY = 'kks.sides';
function loadSides() {
  try { return { single: false, nohit: false, endless: false, ...JSON.parse(localStorage.getItem(SIDES_KEY)) }; } catch { return { single: false, nohit: false, endless: false }; }
}

export function createTitleScene({ onSelect, getParty, startMusic, fadeMusic, preload = () => {}, initialChoice = 0 }) {
  let choice = initialChoice;
  let exittime = 0;
  let exitTo = null;
  let jewel = 0;
  let t = 0;
  const sides = loadSides();
  startMusic();

  // DEVICE_MENU: the code for the modifier menu (up, up, down, down, left,
  // right, left, right). Once the fight has been won, its keys slowly fade
  // in at the top of the screen as a hint.
  const KONAMI = ['1000', '1000', '0100', '0100', '0010', '0001', '0010', '0001'];
  let kaizokonami = 0;
  let konamihint = hasWon() ? 0 : -1;
  let konamialpha = 0;
  function konami(input) {
    const p = input.pressed;
    const bc = `${+!!p.up}${+!!p.down}${+!!p.left}${+!!p.right}`;
    if (bc === '0000') return false;
    if (bc === KONAMI[kaizokonami]) kaizokonami++;
    else kaizokonami = 0;
    return kaizokonami === 8;
  }
  function drawKonami(g) {
    if (konamihint <= -1) return;
    konamihint++;
    if (konamihint > 600 && konamialpha < 0.45) konamialpha += 0.0006;
    if (konamialpha > 0.45) konamialpha = 0.45;
    if (konamialpha <= 0) return;
    for (let i = 0; i < 8; i++) {
      const on = kaizokonami > i;
      const spr = on ? 'spr_kaizami_key' : 'spr_kaizami_key_inactive';
      const blend = on ? null : '#c0c0c0';
      const h = konamihint;
      drawSprite(g, spr, i, 150 + Math.cos(h / 30 + i / 2) * 3, 6 + Math.sin(h / 30 + i / 2) * 3, 1, 1, 0, konamialpha * 0.1, blend);
      drawSprite(g, spr, i, 150 + Math.cos(h / 40 + i / 2) * 4, 6 + Math.sin(h / 40 + i / 2) * 4, 1, 1, 0, konamialpha * 0.15, blend);
      drawSprite(g, spr, i, 150 + Math.sin(h / 50 + i / 2) * 2, 6 + Math.cos(h / 50 + i / 2) * 2, 1, 1, 0, konamialpha * 0.5, blend);
    }
  }

  const volumeText = () => (audioSettings.muted ? 'MUTED' : `${Math.round(audioSettings.volume * 100)}%`);

  // Right box: a picture of what the row does.
  function drawView(g, row) {
    const [x1, y1, x2, y2] = LAYOUT.view;
    const cx = (x1 + x2) / 2;
    const party = getParty();
    const bob = Math.round(Math.sin(t / 24) * 3);
    if (row.id === 'party') {
      party.forEach((id, i) => {
        const x = cx + (i - (party.length - 1) / 2) * 86;
        drawSprite(g, `spr_${HEROES[id].sprite}_idle`, t / 6, x - 26, 190, 2, 2);
        text(g, HEROES[id].name, x, 302, '#ffffff', { align: 'center', font: 'fnt_main' });
        text(g, `HP ${HEROES[id].maxhp}`, x, 320, '#808080', { align: 'center', font: 'fnt_main' });
      });
      return;
    }
    if (row.id === 'volume') {
      text(g, volumeText(), cx, 230, '#ffffff', { align: 'center' });
      const w = 200;
      g.fillStyle = '#404040';
      g.fillRect(cx - w / 2, 280, w, 12);
      g.fillStyle = audioSettings.muted ? '#808080' : '#ffffff';
      g.fillRect(cx - w / 2, 280, w * audioSettings.volume, 12);
      return;
    }
    if (row.id === 'settings') {
      // the KAIZO OPTIONS and what each is set to
      const st = loadSettings();
      OPTIONS.forEach((o, i) => {
        const y = 110 + i * 52;
        text(g, o.name, x1 + 24, y, '#ffffff', { font: 'fnt_main' });
        text(g, o.optlist[st[o.varname]], x2 - 24, y, '#c0c0c0', { font: 'fnt_main', align: 'right' });
        if (o.varname === 'swordtype') drawSprite(g, 'spr_roaringknight_sword_ol', 0, x2 - 110, y + 8, 1, 1, 0, 1, swordColor(st.swordtype));
      });
      return;
    }
    if (row.id === 'gear') {
      // what each member has on, and their battle stats with it
      gearSummary(party).forEach((m, i) => {
        const y = 100 + i * 88;
        drawSprite(g, `spr_head${m.id}`, 0, x1 + 24, y + 2);
        text(g, m.weapon, x1 + 70, y, '#ffffff', { font: 'fnt_main' });
        text(g, m.armor[0] === ' ' ? '-' : m.armor[0], x1 + 70, y + 18, '#c0c0c0', { font: 'fnt_main' });
        text(g, m.armor[1] === ' ' ? '-' : m.armor[1], x1 + 70, y + 36, '#c0c0c0', { font: 'fnt_main' });
        text(g, `AT ${m.at}  DF ${m.df}  MG ${m.mag}`, x1 + 70, y + 56, '#808080', { font: 'fnt_main' });
      });
      return;
    } else {
      // The Knight (greyed out for modes that aren't in yet).
      const col = row.ready ? null : '#606060';
      drawSprite(g, 'spr_roaringknight_idle', 0, cx - 101, 220 - 80 + bob, 2, 2, 0, 1, col);
      if (row.sided) text(g, `<  ${sides[row.id] ? 'Side B' : 'Side A'}  >`, cx, 100, '#ffffff', { align: 'center' });
      if (row.id === 'endless') text(g, `Best: ${loadEndlessBest(!!sides.endless)} turns`, cx, 340, '#c0c0c0', { align: 'center', font: 'fnt_main' });
    }
    // The party along the bottom.
    party.forEach((id, i) => {
      const x = cx + (i - (party.length - 1) / 2) * 90;
      drawSprite(g, `spr_head${id}`, 0, x - 16, 380);
      text(g, HEROES[id].name, x, 410, '#ffffff', { align: 'center', font: 'fnt_main' });
    });
  }

  return {
    update(input) {
      t++;
      if (exittime > 0) {
        exittime++;
        if (exittime >= 30) onSelect(exitTo, choice, { sideB: !!sides[exitTo] });
        return;
      }
      if (konami(input)) {
        onSelect('modifiers', choice);
        return;
      }
      const lc = choice;
      if (input.pressed.up) choice--;
      if (input.pressed.down) choice++;
      if (choice === -1) choice = ROWS.length - 1;
      if (choice > ROWS.length - 1) choice = 0;
      if (choice !== lc) {
        snd.stop('snd_menumove');
        snd.play('snd_menumove');
      }
      const row = ROWS[choice];
      if (row.sided && (input.pressed.left || input.pressed.right)) {
        sides[row.id] = !sides[row.id];
        try { localStorage.setItem(SIDES_KEY, JSON.stringify(sides)); } catch { /* ignore */ }
        snd.stop('snd_menumove');
        snd.play('snd_menumove');
      }
      if (row.id === 'volume') {
        let d = 0;
        if (input.pressed.left) d = -0.1;
        if (input.pressed.right || input.pressed.confirm) d = 0.1;
        if (d) {
          if (audioSettings.muted) audioSettings.muted = false;
          let v = audioSettings.volume + d;
          if (input.pressed.confirm && v > 1.001) v = 0;
          audioSettings.volume = Math.min(1, Math.max(0, v));
          snd.play('snd_select');
        }
        return;
      }
      if (input.pressed.confirm) {
        if (!row.ready || (row.id === 'gear' && getParty().length === 0)) {
          // (no gear to change with nobody in the party)
          snd.play('snd_error');
        } else if (row.id === 'party' || row.id === 'gear' || row.id === 'settings') {
          snd.play('snd_select');
          onSelect(row.id, choice);
        } else {
          snd.play('snd_select');
          exittime = 1;
          exitTo = row.id;
          fadeMusic(29);
          preload(row.id, !!sides[row.id]); // decode the battle music during the fade
        }
      }
    },

    draw(g) {
      jewel++;
      g.fillStyle = '#000';
      g.fillRect(0, 0, 640, 480);
      darkbox(g, ...LAYOUT.title, jewel);
      text(g, 'WHITE KNIFE SIMULATOR', 320, 24, '#ffffff', { align: 'center' });

      darkbox(g, ...LAYOUT.list, jewel);
      ROWS.forEach((row, i) => {
        const y = ROW_Y(i);
        const col = row.ready ? '#ffffff' : '#808080';
        // with a modifier on, the mod labels Practice "---" (it still works)
        const name = row.id === 'single' && anyModifier() ? '---' : row.name;
        text(g, name, 72, y, col);
        if (row.id === 'volume') text(g, volumeText(), 286, y, col, { align: 'right' });
      });
      if (exittime === 0) soul(g, 44, ROW_Y(choice) + 8);

      darkbox(g, ...LAYOUT.view, jewel);
      drawView(g, ROWS[choice]);

      drawKonami(g);

      if (exittime > 0) {
        g.save();
        g.globalAlpha = Math.min(1, exittime / 30);
        g.fillStyle = '#000';
        g.fillRect(0, 0, 640, 480);
        g.restore();
      }
    },
  };
}

