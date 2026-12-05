// A line of text in the battle text box before something starts (the mod's
// "Press ESC at any time to exit No Hit mode." before a No Hit fight).
// Z continues once the text is out.
import { drawBitmapText } from '../core/assets.js';
import { snd } from '../core/audio.js';

export function createNoteScene({ text, onDone }) {
  let shown = 0;
  let t = 0;
  let done = false;
  return {
    update(input) {
      t++;
      if (shown < text.length) {
        shown++;
        if (text[shown - 1] !== ' ' && t % 2 === 0) snd.play('snd_text');
        if (input.pressed.cancel) shown = text.length;
        return;
      }
      if (!done && input.pressed.confirm) {
        done = true;
        onDone();
      }
    },
    draw(g) {
      g.fillStyle = '#000';
      g.fillRect(0, 0, 640, 480);
      drawBitmapText(g, 'fnt_mainbig', text.slice(0, shown), 30, 376);
    },
  };
}
