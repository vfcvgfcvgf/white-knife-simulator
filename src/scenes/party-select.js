// Pick who joins the fight, like the mod's party sign: 1 to 3 members from
// Kris, Susie, Ralsei and Noelle. The battle always orders them the same way
// (scr_fixparty), whatever order they were picked in. Same Dark World
// layout as the main menu.

import { HEROES } from '../battle/config.js';
import { drawSprite } from '../core/assets.js';
import { darkbox, text, wrapText, soul, LAYOUT } from './menu-style.js';
import { snd } from '../core/audio.js';

const ORDER = ['kris', 'susie', 'ralsei', 'noelle'];
const MAX = 3;
const ROW_Y = (i) => 106 + i * 42;

export function createPartyScene({ party, onDone }) {
  const picked = new Set(party);
  let choice = 0;
  let warn = 0;
  let warnText = '';
  let t = 0;
  let jewel = 0;
  const rows = ORDER.length + 1; // + Done
  const done = () => {
    snd.play('snd_select');
    onDone(ORDER.filter((id) => picked.has(id)));
  };

  return {
    update(input) {
      t++;
      if (warn > 0) warn--;
      const lc = choice;
      if (input.pressed.up) choice--;
      if (input.pressed.down) choice++;
      if (choice === -1) choice = rows - 1;
      if (choice > rows - 1) choice = 0;
      if (choice !== lc) {
        snd.stop('snd_menumove');
        snd.play('snd_menumove');
      }
      if (input.pressed.cancel) { done(); return; }
      if (input.pressed.confirm) {
        if (choice === ORDER.length) { done(); return; }
        const id = ORDER[choice];
        if (picked.has(id)) {
          // (nobody at all is allowed: the mod has a scene for it)
          picked.delete(id);
          snd.play('snd_select');
        } else if (picked.size >= MAX) {
          warn = 60; warnText = 'The party holds 3 members at most.'; snd.play('snd_error');
        } else { picked.add(id); snd.play('snd_select'); }
      }
    },

    draw(g) {
      jewel++;
      g.fillStyle = '#000';
      g.fillRect(0, 0, 640, 480);
      darkbox(g, ...LAYOUT.title, jewel);
      text(g, 'PARTY', 320, 24, '#ffffff', { align: 'center' });

      darkbox(g, ...LAYOUT.list, jewel);
      ORDER.forEach((id, i) => {
        const on = picked.has(id);
        text(g, HEROES[id].name, 72, ROW_Y(i), on ? '#ffffff' : '#808080');
        text(g, on ? 'IN' : '-', 286, ROW_Y(i), on ? '#ffff00' : '#808080', { align: 'right' });
      });
      text(g, 'Done', 72, ROW_Y(ORDER.length + 1), '#ffffff');
      soul(g, 44, (choice === ORDER.length ? ROW_Y(ORDER.length + 1) : ROW_Y(choice)) + 8);

      // The party, in battle order.
      darkbox(g, ...LAYOUT.view, jewel);
      const members = ORDER.filter((id) => picked.has(id));
      const cx = (LAYOUT.view[0] + LAYOUT.view[2]) / 2;
      members.forEach((id, i) => {
        const x = cx + (i - (members.length - 1) / 2) * 86;
        const sel = ORDER[choice] === id;
        drawSprite(g, `spr_${HEROES[id].sprite}_idle`, sel ? t / 6 : 0, x - 26, 190, 2, 2);
        text(g, HEROES[id].name, x, 302, sel ? '#ffff00' : '#ffffff', { align: 'center', font: 'fnt_main' });
        text(g, `HP ${HEROES[id].maxhp}`, x, 320, '#808080', { align: 'center', font: 'fnt_main' });
      });

      if (warn > 0) wrapText(g, warnText, LAYOUT.view[0] + 30, 410, 240, '#ff8080');
    },
  };
}
