// obj_writer, the battle text box. A port of its Create, Alarm 0/2 and Draw
// events plus scr_texttype / scr_textsound / scr_nextmsg.
//
// The writer types global.msg[0], [1], ... one after another. Control codes:
//   &        new line            ^n    pause (n = 1..9)
//   /        wait for Z          %     end of the message: with "/%" the
//                                      writer closes on Z, a lone "%" goes
//                                      straight to the next message
//   |        a blank character   `     print the next character as-is
//   \cX      colour (\ck = gray, shaking, silent: the Knight's voice)
//   \EX      face expression     \FX   face (S Susie, R Ralsei, N Noelle, 0 none)
//   \TX      text type (sound / spacing), \sX skippable
//
// Like the game, everything happens in the Draw event: the loop over the
// typed characters runs the codes (so faces and text types change as the
// text reaches them), and a held X shows the whole message at once. The
// battle scene calls alarms() at the start of a frame and drawEvent() where
// the Draw event would run; render() paints what drawEvent() laid out.
import { drawGlyphGradient } from '../core/assets.js';

// scr_texttype (Dark World, in battle): font, colour, charline, shake, rate,
// text sound, hspace, vspace, special.
export const TYPERS = {
  4: { font: 'fnt_mainbig', charline: 33, shake: 0, rate: 1, sound: 'snd_text', hspace: 16, vspace: 28, special: 1 },
  6: { font: 'fnt_mainbig', charline: 33, shake: 0, rate: 1, sound: 'snd_text', hspace: 16, vspace: 36, special: 1 },
  40: { font: 'fnt_main', charline: 33, shake: 0, rate: 2, sound: null, hspace: 8, vspace: 18, special: 0 },
  45: { font: 'fnt_mainbig', charline: 33, shake: 0, rate: 1, sound: 'snd_txtral', hspace: 16, vspace: 28, special: 1 },
  47: { font: 'fnt_mainbig', charline: 33, shake: 0, rate: 1, sound: 'snd_txtsus', hspace: 16, vspace: 28, special: 1 },
  // Susie's speech bubbles (black dotumche)
  75: { font: 'fnt_dotumche', color: '#000000', charline: 33, shake: 0, rate: 1, sound: 'snd_txtsus', hspace: 9, vspace: 20, special: 0 },
  // scr_speaker("silent") in the Dark World: no text sound
  36: { font: 'fnt_mainbig', charline: 33, shake: 0, rate: 1, sound: null, hspace: 16, vspace: 36, special: 1 },
  59: { font: 'fnt_mainbig', charline: 33, shake: 0, rate: 1, sound: 'snd_txtnoe', hspace: 16, vspace: 28, special: 1 },
};
// \T codes in a battle in the Dark World (global.fighting = 1, darkzone = 1)
const T_CODE = { 0: 6, X: 40, S: 47, R: 45, N: 59 };
// \F codes: global.fc
const F_CODE = { 0: 0, S: 1, R: 2, N: 3 };

const C = {
  R: '#ff0000', B: '#0000ff', Y: '#ffff00', G: '#00ff00', W: '#ffffff', X: '#000000', P: '#800080',
  M: '#800000', S: '#ff80ff', V: '#80ff80', I: '#81c0ff', k: '#808080',
};
const PAUSE = { 1: 5, 2: 10, 3: 15, 4: 20, 5: 30, 6: 40, 7: 60, 8: 90, 9: 150, X: 999999 };

// scr_textsound: no blip for spaces and punctuation.
const SILENT = new Set([' ', '^', '!', '.', '?', ',', ':', '/', '\\', '|', '*']);

// The text globals (global.typer / fc / fe) shared by the writer and the face.
export function createTextGlobals() {
  return { typer: 4, fc: 0, fe: 0 };
}

// obj_writer user event 5: the automatic line breaks. A line holds
// `charline` characters (33, or 26 next to a face); a break goes in at the
// last space (or mid-word if there is none), and when the text started with
// "* ", the next line is indented by two blank characters ("||", autoaster)
// so it lines up after the asterisk. Control codes take no room.
export function formatText(text, charline = 33, autoaster = 1) {
  let s = String(text);
  const at = (i) => (i >= 1 ? s.charAt(i - 1) : '');
  const insert = (sub, pos) => { s = s.slice(0, pos - 1) + sub + s.slice(pos - 1); };
  const del = (pos) => { s = s.slice(0, pos - 1) + s.slice(pos); };
  let length = s.length;
  let charpos = -1;
  let remspace = -1;
  let aster = 0;
  const asterskip = (i) => {
    if (aster === 1 && autoaster === 1) {
      length += 2;
      insert('||', i);
    }
    if (aster === 2) aster = 1;
  };
  for (let i = 0; i < length + 1; i++) {
    let skip = 0;
    const thischar = at(i);
    if (thischar === '`') {
      i++;
    } else if (thischar === '/' || thischar === '%') {
      if (charpos > -1) charpos -= 1;
    } else if (thischar === '^') {
      if (charpos > -1) charpos -= 2;
    } else if (thischar === '\\') {
      if (charpos > -1) charpos -= 3;
    } else if (thischar === '&' || thischar === '\n') {
      remspace = -1;
      charpos = 0;
      skip = 1;
      const next = at(i + 1);
      if (aster === 1 && autoaster === 1 && next !== '*') {
        charpos = 2;
        length += 2;
        insert('||', i + 1);
        i += 2;
      }
    }
    if (skip === 0) {
      if (thischar === ' ') remspace = i;
      if (thischar === '*') aster = 1;
      if (charpos >= charline) {
        if (remspace > 2) {
          del(remspace);
          insert('&', remspace);
          i = remspace + 1;
          remspace = -1;
          charpos = 1;
          asterskip(i);
        } else {
          insert('&', i);
          length += 1;
          charpos = 1;
          remspace = -1;
          i += 1;
          asterskip(i);
        }
      } else {
        charpos += 1;
      }
    }
  }
  return s;
}

// msgs: global.msg[0..]. G: the text globals. snd: the audio module.
// dialoguer / facer: set by scr_battletext (the text makes room for a face
// and closes it when done).
export function createWriter(G, msgs, { x = 30, y = 376, rng = null, snd = null, dialoguer = 0, facer = 0, f = 2, face = null } = {}) {
  const w = {
    x, y,
    dead: false,
    glyphs: [],
    msgs: msgs.slice(),
    face,
    // Create
    skipme: 0,
    charline: 33,
    originalcharline: 33,
    shake: 0,
    skippable: 1,
    autoaster: 1,
    drawaster: 1,
    pos: 2,
    halt: 0,
    reachedend: 0,
    xcolor: '#000000',
    wxskip: 0,
    msgno: 0,
    first_alarm: 0,
    firstnoise: 0,
    formatted: 0,
    colorchange: 0,
    sound_timer: 0,
    siner: 0,
    prevent_mash_buffer: 0,
    dialoguer,
    facer,
    alarm0: -1,
    alarm2: -1,
  };

  // scr_textsetup
  function texttype() {
    const t = TYPERS[G.typer] || TYPERS[4];
    w.myfont = t.font;
    w.mycolor = t.color || '#ffffff';
    w.writingx = w.x;
    w.writingy = w.y;
    w.charline = t.charline;
    w.shake = t.shake;
    w.rate = t.rate;
    w.textsound = t.sound;
    w.hspace = t.hspace;
    w.vspace = t.vspace;
    w.special = t.special;
    w.colorchange = 1;
    w.xcolor = w.mycolor;
  }
  texttype();
  w.mystring = w.msgs[0] ?? '';
  w.length = w.mystring.length;
  w.alarm0 = w.rate;
  if (w.rate < 3) w.alarm2 = 1;

  const at = (i) => w.mystring.charAt(i - 1);

  // scr_textsound
  function textsound(skipHeld) {
    let play = 1;
    if (skipHeld) play = 0;
    if (w.skippable === 0) play = 1;
    if (!play) return;
    let ch = w.rate <= 2 ? at(w.pos) : at(w.pos - 1);
    if (ch === '&' || ch === '\n') ch = at(w.pos + 1);
    if (SILENT.has(ch)) return;
    if (w.textsound && snd) snd.play(w.textsound);
  }

  // scr_nextmsg
  function nextmsg() {
    w.msgno += 1;
    w.halt = 0;
    w.pos = 1;
    w.alarm0 = 1;
    w.drawaster = 1;
    w.autoaster = 1;
    w.mystring = w.msgs[w.msgno] ?? '';
    w.formatted = 0;
    w.wxskip = 0;
    w.reachedend = 0;
    if (w.rate < 3) {
      w.firstnoise = 0;
      w.alarm2 = 1;
    }
  }

  // Alarm 0: type the next character.
  function alarm0Event(skipHeld) {
    let playsound = 0;
    if (w.rate <= 2) {
      w.sound_timer--;
      if (w.first_alarm === 1 && w.pos >= 2 && w.sound_timer <= 0) playsound = 1;
    }
    if (w.pos <= w.length) w.alarm0 = w.rate;
    else w.reachedend = 1;
    if (w.first_alarm === 0) {
      w.pos += at(1) === '\\' ? 3 : 1;
      w.first_alarm = 1;
    } else {
      let c = at(w.pos);
      let n = at(w.pos + 1);
      if (c === '`') { w.pos += 2; return; }
      if (c === '&' || c === '\n') w.pos += 1;
      if (c === '\\') w.pos += 3;
      if (c === '/') {
        w.halt = 1;
        if (n === '%') w.halt = 2;
        w.alarm0 = -1;
      }
      c = at(w.pos);
      n = at(w.pos + 1);
      if (c === '|') w.pos += 2;
      if (c === '^') {
        w.pos += 2;
        if (w.alarm0 > 0 && PAUSE[n]) w.alarm0 += PAUSE[n];
      }
      w.pos += 1;
    }
    if (playsound) textsound(skipHeld);
  }

  // Run the alarms (GameMaker counts them down before the Step event).
  w.alarms = (skipHeld = false) => {
    if (w.dead) return;
    if (w.alarm0 > 0) {
      w.alarm0--;
      if (w.alarm0 === 0) alarm0Event(skipHeld);
    }
    if (w.alarm2 > 0) {
      w.alarm2--;
      if (w.alarm2 === 0 && w.firstnoise === 0) {
        w.firstnoise = 1;
        textsound(skipHeld);
      }
    }
  };

  w.destroy = () => {
    w.dead = true;
    if (w.face) w.face.dead = true;
  };

  // The Draw event. button1: Z pressed this frame; button2: X held.
  w.drawEvent = (button1 = false, button2 = false) => {
    if (w.dead) return;
    if (w.prevent_mash_buffer > 0) { button1 = false; button2 = false; }
    w.prevent_mash_buffer--;
    if (w.dialoguer === 1 && w.formatted === 0) {
      if (G.fc === 0) {
        w.charline = w.originalcharline;
        w.writingx = w.x;
      } else {
        w.charline = 26;
        w.writingx = w.x + 58 * f;
      }
    }
    if (w.formatted === 0) {
      w.mystring = formatText(w.mystring, w.charline, w.autoaster);
      w.length = w.mystring.length;
      w.formatted = 1;
    }
    let wx = w.writingx;
    let wy = w.writingy;
    w.colorchange = 0;
    if (w.halt === 0 && button2 && w.pos < w.length && w.skippable === 1) w.skipme = 1;
    if (w.skipme === 1) {
      w.pos = w.mystring.length + 1;
      w.reachedend = 1;
      w.alarm0 = -1;
    }
    const glyphs = [];
    const rnd = (v) => (v && rng ? rng.random(v) : 0);
    for (let n = 1; n < w.pos; n++) {
      let accept = 1;
      let ch = at(n);
      if (ch === '`') {
        n++;
        ch = at(n);
      } else if (ch === '&' || ch === '\n') {
        accept = 0;
        wx = w.writingx;
        if (w.wxskip === 1) wx = w.writingx + 58;
        wy += w.vspace;
      } else if (ch === '|') {
        accept = 0;
        wx += w.hspace;
      } else if (ch === '^') {
        accept = 0;
        n += 1;
      } else if (ch === '/') {
        w.halt = 1;
        if (at(n + 1) === '%') w.halt = 2;
        w.reachedend = 1;
        accept = 0;
      } else if (ch === '%') {
        accept = 0;
        if (at(n - 1) === '/') w.halt = 2;
        if (at(n + 1) === '%') w.destroy();
        else if (w.halt !== 2) nextmsg();
      } else if (ch === '\\') {
        const nc = at(n + 1);
        const nc2 = at(n + 2);
        if (nc === 'E') {
          const o = nc2.charCodeAt(0);
          if (o >= 48 && o <= 57) G.fe = o - 48;
          else if (o >= 65 && o <= 90) G.fe = o - 55;
          else if (o >= 97 && o <= 122) G.fe = o - 61;
        }
        if (nc === 'F' && nc2 in F_CODE) {
          G.fc = F_CODE[nc2];
          if (w.dialoguer === 1) {
            if (G.fc === 0) {
              w.charline = w.originalcharline;
              wx = w.x;
            } else {
              w.charline = 26;
              wx = w.x + 58 * f;
            }
          }
        }
        if (nc === 'T' && nc2 in T_CODE) {
          G.typer = T_CODE[nc2];
          texttype();
          if (w.dialoguer === 1) {
            if (G.fc === 0) {
              w.charline = w.originalcharline;
              wx = w.x;
            } else {
              w.wxskip = 1;
            }
          }
        }
        if (nc === 's') {
          if (nc2 === '0') w.skippable = 0;
          if (nc2 === '1') w.skippable = 1;
        }
        if (nc === 'c') {
          w.colorchange = 1;
          if (C[nc2]) w.xcolor = C[nc2];
          if (nc2 === 'k') {
            w.textsound = null;
            w.shake = 1;
          }
          if (nc2 === '0') w.xcolor = w.mycolor;
        }
        accept = 0;
        n += 2;
      }
      if (accept === 1) {
        if (w.drawaster === 0 && ch === '*') ch = ' ';
        const color = w.colorchange === 1 ? w.xcolor : w.mycolor;
        // (past the end of the text, string_char_at gives "": nothing drawn)
        if (ch !== '#' && ch !== ' ' && ch !== '') {
          if (w.special === 0) {
            glyphs.push({ font: w.myfont, ch, x: wx + rnd(w.shake), y: wy + rnd(w.shake), top: color, bottom: color, a: 1 });
          } else if (color !== '#ffffff' && color !== '#000000') {
            glyphs.push({ font: w.myfont, ch, x: wx + rnd(w.shake) + 1, y: wy + rnd(w.shake) + 1, top: w.xcolor, bottom: w.xcolor, a: 0.3 });
            glyphs.push({ font: w.myfont, ch, x: wx + rnd(w.shake), y: wy + rnd(w.shake), top: '#ffffff', bottom: w.xcolor, a: 1 });
          } else {
            glyphs.push({ font: w.myfont, ch, x: wx + rnd(w.shake) + 1, y: wy + rnd(w.shake) + 1, top: '#404040', bottom: '#000080', a: 1 });
            glyphs.push({ font: w.myfont, ch, x: wx + rnd(w.shake), y: wy + rnd(w.shake), top: color, bottom: color, a: 1 });
          }
        }
        wx += w.hspace;
      }
    }
    w.glyphs = glyphs;
    if (w.halt !== 0 && button1 && w.siner > 0) {
      if (w.halt === 1) nextmsg();
      else if (w.halt === 2) {
        if (w.facer === 1 && w.face) w.face.dead = true;
        w.destroy();
      }
    }
    w.skipme = 0;
    w.siner += 1;
  };

  w.nextmsg = nextmsg;
  w.render = (g) => {
    if (w.dead) return;
    for (const gl of w.glyphs) drawGlyphGradient(g, gl.font, gl.ch, gl.x, gl.y, gl.top, gl.bottom, gl.a);
  };

  return w;
}

// obj_face: the speaker's portrait beside the text (scr_battletext makes it
// at view (26, 380)). It follows global.fc / fe, waiting a few frames after
// the face changes (facechange) before drawing the new one.
const FACES = {
  1: { sprite: 'spr_face_susie_alt', dx: -5, dy: 0 },
  2: { sprite: 'spr_face_r_nohat', dx: -15, dy: -10 },
  3: { sprite: 'spr_face_n_matome', dx: -12, dy: -10 },
};
export function createFace(G, x = 26, y = 380, f = 2) {
  const face = {
    x, y, dead: false,
    nowface: G.fc,
    facechange: 2,
    // the Draw event (drawing happens with the rest of the battle)
    draw(g, drawSprite) {
      if (face.dead) return;
      face.facechange -= 1;
      if (face.nowface !== G.fc) face.facechange = 3;
      if (face.facechange <= 0) {
        const d = FACES[G.fc];
        if (d) {
          let spr = d.sprite;
          let idx = G.fe;
          if (G.fe === 61) { spr = 'spr_face_placeholder'; idx = 0; }
          drawSprite(g, spr, idx, face.x + d.dx, face.y + d.dy, f, f);
        }
      }
      face.nowface = G.fc;
    },
  };
  return face;
}
