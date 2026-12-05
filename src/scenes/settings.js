// KAIZO OPTIONS: the mod's settings page (obj_darkcontroller, CONFIG
// submenu 34.1). The selected option's description shows at the top; Z
// cycles its value, X or "Back" leaves. Picking Sword Color flips the
// sword preview over to the new colour; turning Custom Music on asks for a
// music file (scr_kaizo_gimmemymusic).
//
// Mouse: point to select, click to change, right-click to go back.
import { drawSprite, drawBitmapText, textWidth } from '../core/assets.js';
import { darkbox } from './menu-style.js';
import { snd, setCustomSong, canDecode } from '../core/audio.js';
import { swordColor } from '../gml/helpers.js';
import {
  OPTIONS, CUSTOM_SONG, loadSettings, saveSettings, storeCustomTrack, clearCustomTrack, customTrackName,
} from '../battle/settings.js';

const FONT = 'fnt_mainbig';
const WHITE = '#ffffff';
const YELLOW = '#ffff00';
const DKGRAY = '#404040';

// draw_text_ext(x, y, text, sep, w): word wrap at w pixels, lines sep apart
function textExt(g, str, x, y, sep, w, color) {
  const lines = [];
  for (const para of String(str).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const t = line ? `${line} ${word}` : word;
      if (line && textWidth(FONT, t) > w) { lines.push(line); line = word; } else line = t;
    }
    lines.push(line);
  }
  lines.forEach((l, i) => drawBitmapText(g, FONT, l, x, y + i * sep, { color }));
}

// draw_text_outline(x, y, text, c_black, size)
function textOutline(g, str, x, y, size, color) {
  for (const [dx, dy] of [[-size, 0], [-size, -size], [-size, size], [size, 0], [size, size], [size, -size], [0, size], [0, -size]]) {
    drawBitmapText(g, FONT, str, x + dx, y + dy, { color: '#000000' });
  }
  drawBitmapText(g, FONT, str, x, y, { color });
}

export function createSettingsScene({ onExit }) {
  const settings = loadSettings();
  const cmax = OPTIONS.length; // the row after the options is "Back"
  let choice = 0;              // global.submenucoord[9]
  let jewel = 0;
  let buffer = 2;              // onebuffer / twobuffer
  let km_yoff = 0;
  let km_tyoff = 0;
  let swordtype_con = 0;
  let swordtype_cur = settings.swordtype;
  let picking = false;         // the file picker is open
  let leaving = false;

  const rowY = (i) => 110 + i * 35 - km_yoff;
  const move = () => { snd.stop('snd_menumove'); snd.play('snd_menumove'); };

  // scr_kaizo_gimmemymusic: the player picks a track. Cancelling (or a file
  // the browser can't play) is an error sound and leaves the option OFF.
  function gimmeMyMusic() {
    const el = document.createElement('input');
    el.type = 'file';
    el.accept = 'audio/*,.ogg,.mp3,.wav,.m4a,.flac';
    picking = true;
    const fail = () => { picking = false; snd.play('snd_error'); };
    el.addEventListener('cancel', fail);
    el.addEventListener('change', async () => {
      const file = el.files && el.files[0];
      if (!file) { fail(); return; }
      const bytes = await file.arrayBuffer();
      if (!(await canDecode(bytes))) { fail(); return; }
      await storeCustomTrack(file.name, bytes);
      setCustomSong(CUSTOM_SONG, bytes);
      settings.custommusic = 1;
      saveSettings(settings);
      picking = false;
    });
    el.click();
  }

  function leave() {
    snd.play('snd_select');
    leaving = true;
    onExit();
  }

  function activate() {
    if (choice === cmax) { leave(); return; }
    const opt = OPTIONS[choice];
    const lval = settings[opt.varname];
    let cval = lval + 1;
    if (cval >= opt.optlist.length) cval = 0;
    settings[opt.varname] = cval;
    if (opt.varname === 'swordtype') {
      snd.stop('snd_knight_jump_quick');
      snd.play('snd_knight_jump_quick', 1, 1.35);
      swordtype_cur = lval;
      swordtype_con = 1;
    } else if (opt.varname === 'custommusic') {
      if (cval === 1) {
        settings[opt.varname] = lval;
        gimmeMyMusic();
      } else {
        clearCustomTrack();
        setCustomSong(CUSTOM_SONG, null);
      }
    } else {
      snd.play('snd_select');
    }
    saveSettings(settings);
  }

  function keys(input) {
    const p = input.pressed;
    if (p.up) {
      move();
      choice--;
      if (choice < 0) choice = cmax;
    }
    if (p.down) {
      move();
      choice++;
      if (choice > cmax) choice = 0;
    }
    if (p.confirm && buffer < 0) activate();
    else if (p.cancel && buffer < 0) leave();
  }

  function mouse(m) {
    if (!m.inside) return;
    for (let i = 0; i <= cmax; i++) {
      const hit = i === cmax
        ? m.y >= 356 && m.y < 392 && Math.abs(m.x - 320) < 90
        : m.y >= rowY(i) - 2 && m.y < rowY(i) + 33 && m.x >= 70 && m.x < 560;
      if (!hit) continue;
      if (m.moved && choice !== i) { choice = i; move(); }
      if (m.click && buffer < 0) { choice = i; activate(); }
      break;
    }
    if (m.rclick && buffer < 0) leave();
  }

  return {
    update(input) {
      buffer--;
      if (leaving || picking) return;
      keys(input);
      if (!leaving && input.mouse) mouse(input.mouse);
    },

    draw(g) {
      jewel++;
      g.fillStyle = '#000';
      g.fillRect(0, 0, 640, 480);
      // the CONFIG menu's box
      darkbox(g, 50, 80, 590, 420, jewel);

      // keep the selected row in view
      const selY = choice * 35;
      if (choice !== cmax) {
        if (selY >= km_tyoff + 245) km_tyoff = selY - 210;
        else if (selY <= km_tyoff - 35) km_tyoff = selY;
      }
      km_yoff += (km_tyoff - km_yoff) * 0.3;
      if (Math.abs(km_yoff - km_tyoff) < 1) km_yoff = km_tyoff;

      // the sword preview flips over to the new colour
      let swordYS = 1;
      if (swordtype_con >= 1) {
        swordtype_con++;
        swordYS = Math.abs(swordtype_con - 4) / 3;
        if (swordtype_con === 4) swordtype_cur = settings.swordtype;
        if (swordtype_con === 7) swordtype_con = 0;
      }

      const title = 'KAIZO OPTIONS';
      const titleX = 320 - Math.round(textWidth(FONT, title) / 2);
      textOutline(g, title, titleX, 74, 4, WHITE);
      textOutline(g, title, titleX, 74, 2, WHITE);

      const xPos = 110;
      const minY = 110;
      const maxY = 110 + 210;
      for (let i = 0; i < cmax; i++) {
        let optY = rowY(i);
        const opt = OPTIONS[i];
        const val = opt.optlist[settings[opt.varname]];
        let optYS = 1;
        if (optY < minY) optYS = 1 - (minY - optY) / 35;
        if (optY > maxY) optYS = 1 - (optY - maxY) / 35;
        let col = WHITE;
        if (choice === i) {
          textExt(g, opt.desc, 20, 10, 32, 580, WHITE);
          col = YELLOW;
        }
        if (optYS <= 0) continue;
        optY = Math.max(optY, minY);
        const w = textWidth(FONT, opt.name);
        const optXS = w > 250 ? 250 / w : 1;
        if (choice === i) drawSprite(g, 'spr_heart', 0, xPos - 24, optY + 10 * optYS, 1, optYS, 0, optYS);
        drawBitmapText(g, FONT, opt.name, xPos, optY, { color: col, xs: optXS, ys: optYS, alpha: optYS });
        if (opt.varname === 'swordtype') {
          drawSprite(g, 'spr_roaringknight_sword_ol', 0, 436, optY + 17 * optYS, 1, swordYS * optYS, 0, optYS, swordColor(swordtype_cur));
        }
        drawBitmapText(g, FONT, val, 540, optY, { color: col, align: 'right', ys: optYS, alpha: optYS });
      }

      const back = 'Back';
      const backX = 320 - Math.round(textWidth(FONT, back) / 2);
      if (choice === cmax) drawSprite(g, 'spr_heart', 0, backX - 24, 370);
      drawBitmapText(g, FONT, back, backX, 360, { color: choice === cmax ? YELLOW : WHITE });

      // which track Custom Music plays
      const track = customTrackName();
      if (track && settings.custommusic) {
        drawBitmapText(g, 'fnt_main', `Custom track: ${track}`, 60, 440, { color: DKGRAY });
      }
      if (picking) drawBitmapText(g, 'fnt_main', 'Choose a music file...', 580, 440, { color: DKGRAY, align: 'right' });
    },
  };
}
