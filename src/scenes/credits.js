// The end of the secret ending: room_ed (obj_credits_ch3 with
// global.tempflag[86]: no song, no "To be continued", the wind and drones
// from the battle fading out), then obj_ch3_sn__b__ak: everything stops and
// the game shows an error and closes (show_error, then game_end).
import { drawBitmapText } from '../core/assets.js';
import { snd, mus } from '../core/audio.js';

const GRAY = '#949494';

// generate_credits() with global.tempflag[86] (credits[3] without
// "-Singing This Song-")
const C = (header, text, columns = 1) => ({ header, text, columns });
const CREDITS = [
  [C(['-Main Artist-', '-Main Animator-'], ['Temmie Chang'])],
  [C(['-Main Team-'], ["Sarah O'Donnell", 'Juju (Taxiderby)', 'Fred Wood', 'Jean Canellas', 'AlexMdle', 'PureQuestion', 'Robert Sephazon (Producer)'])],
  [C(['-BG Concept Art-'], ['(Original Board 1,2,3 Concept)', 'Gigi DG', '(Teevie World)', 'Tcheska Lynn B (chess)']), C(['-Costume Design-'], ['Gigi DG'])],
  [C(['-Guest Character Design-'], ['(Lancer, Rudinn, Hathy)', '(Clover, King, Jevil)', 'Kanotynes'])],
  [C(['-Guest Character Design-'], ['(Lanino, Elnina)', 'NELNAL']), C(['-Photoshop Edits & Weird Anim-'], ['Everdraed'])],
  [C(['-Pixel Art Assistance-'], ['Samanthuel Gillson (splendidland)', 'Shawn (puppiesandanime)', 'Kenju', 'Tcheska Lynn B (chess)', 'Satoshi Maruyama']), C(['-Development Tools (Cool)-'], ['Juju Adams'])],
  [C(['-3D Assets, Anim, Posing-'], ['Chelsea Saunders (pixelatedcrown)']), C(['-3D Tenna Pixel Cleanup-'], ['Clairevoire']), C(['-Cutscene Assistance-'], ['Tcheska Lynn B (chess)'])],
  [C(['-Chef Minigame Program-'], ['ondydev']), C(['-Cowboy Program & Other Detail-'], ['James Begg']), C(['-Tenna VHS Final Scene Assist-'], ['Smallbu Animation']), C(['-Additional Puzzle Design-'], ['NamaTakahashi'])],
  [C(['-Japanese Localization-'], ['8-4, Ltd.']), C(['-Translator-'], ['Keiko Fukuichi'])],
  [C(['-Localization Producers-'], ['Tina Carter', 'John Ricciardi']), C(['-Localization Support-'], ['Hiroyuki Matsushita', 'Yutaka Ohbuchi', 'Sami Ragone', 'Alissa Staples', 'JP Wentz'])],
  [C(['-Platform Programming-'], ["Sarah O'Donnell", 'Henri Beeres (Enjl)']), C(['-Programming Support-'], ['Gregg Tavares']), C(['-Japanese Graphics-'], ['256graph', 'Satoshi Maruyama'])],
  [C(['-QA-', 'DIGITAL HEARTS Co., Ltd.'], ['Yoshikazu Hironaka', 'Riku Shimizu', 'Akira Ishiki', 'Hidemi Miyauchi', 'Kazutaka Kawahara', 'Yuta Nishimura', 'Daisuke Nakaie', 'Shinji Yasue', 'Taishi Mukaigawara', 'Hiromasa Tokida', 'Yuki Takeuchi', 'Yu Takamori', 'Yuta Doi', 'Yuki Wada', 'Satoru Watanuki', 'Monami Katayama'], 2)],
  [C(['-Super Tester-'], ['Esteban Criado (DruidVorse)']), C(['-Website-'], ['Brian Coia'])],
  [C(['-Trailers & All Video Editing-'], ['Everdraed']), C(["-Tenna's Typography and Logos-"], ['Audrey Waner'])],
  [C(['-Special Thanks-'], ['Hiroko Minamoto', 'Graeme Howard', 'Yutaka Sato (Happy Ruika)', 'All 8-4 & Fangamer Staff', 'Claire & Andrew', 'Brian Lee', 'YoYo Games'])],
];
const TITLE = ['DELTARUNE', 'Chapter 3', ' ', 'by Toby Fox'];
const CONTINUED = [' ']; // ("To be continued" is blanked)
const STEPS = [100, 201, 302, 403, 503, 604, 705, 805, 906, 1007, 1108, 1208, 1309, 1410, 1511, 1611];

export function createSnowbreakEnd({ songs = [], rng, onDone }) {
  // obj_credits_ch3, drawn in its 320x240 view
  const view = document.createElement('canvas');
  view.width = 320;
  view.height = 240;
  const vg = view.getContext('2d');
  vg.imageSmoothingEnabled = false;
  let timer = 0;
  let creditIndex = -1;
  let creditalpha = 1;
  const xPos = 160;
  const lineHeight = 20;
  // obj_ch3_sn__b__ak
  let ended = false;
  let frozen = -32;
  let invalid = 0;
  let errorShown = false;
  let closed = 0;

  function text(str, x, y, color, align = 'center') {
    drawBitmapText(vg, 'fnt_main', str, x, y, { color, align });
  }
  function drawCredits() {
    vg.clearRect(0, 0, 320, 240);
    vg.save();
    vg.globalAlpha = Math.max(0, Math.min(1, creditalpha));
    const H = 240;
    if (creditIndex < 0) {
      const yoff = (H - (TITLE.length + 1) * 16) / 2;
      TITLE.forEach((l, i) => text(l, xPos, lineHeight * i + yoff, '#ffffff'));
    } else if (creditIndex < CREDITS.length) {
      const page = CREDITS[creditIndex];
      let total = 0;
      for (const c of page) {
        total += c.header.length + c.text.length + 1;
        if (c.columns === 2) total -= 8;
      }
      let yoff = (H - (total + 1) * 16) / 2;
      let amount = 0;
      let offset = 1;
      if (page.length > 3) {
        offset = 0.5;
        yoff += 10;
      }
      for (const c of page) {
        const yy = amount * lineHeight;
        c.header.forEach((h, j) => text(h, xPos, yy + lineHeight * j + yoff, GRAY));
        const ty = lineHeight * c.header.length;
        if (c.columns === 1) {
          c.text.forEach((t, k) => text(t, xPos, yy + ty + lineHeight * k + yoff, '#ffffff'));
          amount += c.header.length + c.text.length + offset;
        } else {
          const half = c.text.length / 2;
          for (let k = 0; k < half; k++) text(c.text[k], 168, yy + ty + lineHeight * k + yoff, '#ffffff', 'left');
          for (let k = half; k < c.text.length; k++) text(c.text[k], 152, yy + ty + lineHeight * (k - half) + yoff, '#ffffff', 'right');
          amount += c.header.length + half + 1;
        }
      }
    } else {
      const yoff = (H - (CONTINUED.length + 1) * 16) / 2;
      CONTINUED.forEach((l, i) => text(l, xPos, lineHeight * i + yoff, '#ffffff'));
    }
    vg.restore();
  }

  return {
    update(input) {
      if (errorShown) {
        if (closed > 0) {
          if (++closed > 45) onDone();
        } else if (input.pressed.confirm || input.pressed.cancel || (input.mouse && input.mouse.click)) {
          closed = 1;
        }
        return;
      }
      if (ended) {
        // obj_ch3_sn__b__ak Step
        if (!invalid) invalid = rng.irange(-66, -35);
        frozen--;
        if (frozen === invalid) errorShown = true;
        return;
      }
      timer++;
      if (STEPS.includes(timer)) creditIndex++;
      if ([302, 604, 805].includes(timer)) creditalpha = 1;
      if (timer === 1611) {
        for (const sg of songs) if (sg) mus.volume(sg, 0, 120);
        creditalpha = 0;
      }
      if (timer > 1641 && timer < 1711 && creditalpha !== 1) creditalpha += 0.02;
      if (timer === 1780) {
        // scr_kaizo_trigger_sn__b__ak(-2): the screen freezes, all sound stops
        drawCredits();
        snd.stopAll();
        ended = true;
      }
    },
    draw(g) {
      g.fillStyle = '#000';
      g.fillRect(0, 0, 640, 480);
      if (closed > 0) return;
      if (!ended) drawCredits();
      g.save();
      g.imageSmoothingEnabled = false;
      g.drawImage(view, 0, 0, 640, 480);
      g.restore();
      if (errorShown) {
        // show_error: a system message box
        const w = 470;
        const h = 150;
        const x = (640 - w) / 2;
        const y = (480 - h) / 2;
        const font = (px) => `${px}px "Segoe UI", Tahoma, Arial, sans-serif`;
        g.save();
        g.fillStyle = '#f0f0f0';
        g.fillRect(x, y, w, h);
        g.strokeStyle = '#808080';
        g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        g.fillStyle = '#ffffff';
        g.fillRect(x + 1, y + 1, w - 2, 28);
        g.fillStyle = '#000000';
        g.textBaseline = 'middle';
        g.textAlign = 'left';
        g.font = font(12);
        g.fillText('DELTARUNE', x + 12, y + 15);
        // the error icon
        g.fillStyle = '#c42b1c';
        g.beginPath();
        g.arc(x + 34, y + 62, 14, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(x + 28, y + 56); g.lineTo(x + 40, y + 68);
        g.moveTo(x + 40, y + 56); g.lineTo(x + 28, y + 68);
        g.stroke();
        g.fillStyle = '#000000';
        g.font = font(13);
        g.fillText('Chapter 4 initialization failed due to a missing instance.', x + 60, y + 54);
        g.fillText('Terminating the connection.', x + 60, y + 72);
        g.fillStyle = '#e1e1e1';
        g.fillRect(x + w - 96, y + h - 40, 80, 26);
        g.strokeStyle = '#0078d7';
        g.lineWidth = 1;
        g.strokeRect(x + w - 95.5, y + h - 39.5, 79, 25);
        g.fillStyle = '#000000';
        g.textAlign = 'center';
        g.fillText('OK', x + w - 56, y + h - 27);
        g.restore();
      }
    },
  };
}
