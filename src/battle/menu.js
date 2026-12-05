// obj_battlecontroller while the party picks its moves (global.myfight 0):
// the Step event's menu logic for each global.bmenuno, and the Draw event's
// menus in the text box.
//
//   0  the buttons (FIGHT / ACT or MAGIC / ITEM / SPARE / DEFEND)
//   1  FIGHT: pick the enemy            11  ACT (Kris): pick the enemy
//   2  MAGIC: the spell list            9   ACT (Kris): the ACT list
//   3  spell: pick the enemy            12  SPARE: pick the enemy
//   8  spell: pick a party member       13  ACT (others): pick the enemy
//   4  ITEM: the item list              7   item: pick a party member
//
// Every cursor position lives in bmenucoord[menu][charturn], reset at the
// end of each turn (scr_battlecursor_memory_reset, no cursor memory).
import { drawSprite, drawBitmapText, textWidth } from '../core/assets.js';

const FONT = 'fnt_mainbig';
// obj_battlecontroller hpcolorsoft = merge_color(hpcolor, c_white, 0.5)
export const HPCOLOR_SOFT = { 1: '#80ffff', 2: '#ff80ff', 3: '#80ff80', 4: '#ffff80' };
const C_ORANGE = '#ffa040';
const C_GRAY = '#808080';
const C_MAROON = '#800000';
const C_LIME = '#00ff00';
const MERCY_BAR = '#ff5020'; // merge_color(c_orange, c_red, 0.5)

const hash = (s) => String(s ?? '').replace(/#/g, '\n');

// draw_rectangle(x1, y1, x2, y2, false): both corners included.
function rect(g, x1, y1, x2, y2, color) {
  const l = Math.min(x1, x2);
  const t = Math.min(y1, y2);
  g.fillStyle = color;
  g.fillRect(Math.round(l), Math.round(t), Math.round(Math.abs(x2 - x1)) + 1, Math.round(Math.abs(y2 - y1)) + 1);
}
// draw_line_width_color
function line(g, x1, y1, x2, y2, w, color) {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

// ctx: { B, party, knight, heroes, noise, nexthero, prevhero, endturnHelpers... }
export function createMenu(ctx) {
  const { B, party } = ctx;
  const coord = (menu) => B.bmenucoord[menu];
  const member = () => party[B.charturn];
  const charOf = (slot) => (party[slot] ? party[slot].charId : 0);

  // scr_actinfo_temp: the current member's ACTs on the enemy.
  function actinfo(enemy) {
    return ctx.knightActs(charOf(B.charturn), enemy);
  }

  // scr_actselect
  function actselect(enemy, choice, acts) {
    const m = member();
    const kn = ctx.knight;
    const c = m.charId;
    if (c === 1) kn.acting = choice + 1;
    if (c === 2) kn.actingsus = choice + 1;
    if (c === 3) kn.actingral = choice + 1;
    if (c === 4) kn.actingnoe = choice + 1;
    const act = acts[choice] || {};
    if (c === 1) {
      B.actingsimul[0] = act.simul || 0;
      B.acting[0] = 1;
      B.actingsingle[0] = 1;
      B.actingtarget[B.charturn] = enemy;
      if (act.actor === 2) B.acting[ctx.charpos(2)] = 1;
      if (act.actor === 3) B.acting[ctx.charpos(3)] = 1;
      if (act.actor === 4) { B.acting[2] = 1; B.acting[1] = 1; }
      if (act.actor === 5) B.acting[ctx.charpos(4)] = 1;
      for (let i = 0; i < 3; i++) {
        if (B.acting[i] === 1 && party[i]) {
          party[i].faceaction = 6;
          party[i].action = 9;
        }
      }
    } else {
      B.actingtarget[B.charturn] = enemy;
      B.actingsingle[B.charturn] = 1;
      B.actingsimul[B.charturn] = act.simul || 0;
      m.faceaction = 6;
      m.action = 9;
    }
  }

  // --- Step -----------------------------------------------------------------
  function step(input, canInput) {
    const p = input.pressed;
    const m = member();
    if (!m) return;
    const t = B.charturn;

    if (B.bmenuno === 0) {
      if (p.left && B.lbuffer < 0 && canInput) {
        coord(0)[t] = coord(0)[t] === 0 ? 4 : coord(0)[t] - 1;
        ctx.noise('move');
        B.rbuffer = 1;
      }
      if (p.right && B.rbuffer < 0 && canInput) {
        coord(0)[t] = coord(0)[t] === 4 ? 0 : coord(0)[t] + 1;
        ctx.noise('move');
        B.lbuffer = 1;
      }
      if (p.confirm && B.twobuffer < 0 && canInput) {
        B.onebuffer = 1;
        ctx.noise('sel');
        const c0 = coord(0)[t];
        if (c0 === 0) B.bmenuno = 1;
        if (c0 === 1 && m.charId !== 1) {
          B.onebuffer = 1;
          B.bmenuno = 2;
        } else if (c0 === 1) {
          B.onebuffer = 1;
          B.bmenuno = 11;
        }
        if (c0 === 2 && ctx.tempitem(0, t) !== 0) {
          B.onebuffer = 1;
          B.bmenuno = 4;
          for (let i = 0; i < 12; i++) {
            if (ctx.tempitem(coord(4)[t], t) === 0 && coord(4)[t] > 0) coord(4)[t] -= 1;
          }
        }
        if (c0 === 3) {
          B.onebuffer = 1;
          B.bmenuno = 12;
        }
        if (c0 === 4) {
          ctx.tensionheal(40);
          m.faceaction = 4;
          m.action = 10;
          ctx.nexthero();
        }
      }
      if (p.cancel && B.onebuffer < 0 && B.charturn > 0) {
        B.twobuffer = 1;
        ctx.noise('move');
        ctx.prevhero();
      }
      return;
    }

    if (B.bmenuno === 2) {
      const list = B.battlespell[t];
      const sc = () => coord(2)[t];
      if (p.right || p.left) {
        let cango = 1;
        const spellcoord = sc();
        if (spellcoord < 11) {
          if (list[spellcoord + 1].spell === 0) {
            cango = 0;
            if (spellcoord % 2 === 1 && spellcoord > 0) coord(2)[t] -= 1;
          }
        } else {
          coord(2)[t] -= 1;
          cango = 0;
        }
        if (cango === 1) {
          if (spellcoord % 2 === 0) coord(2)[t] += 1;
          else coord(2)[t] -= 1;
        }
      }
      if (p.down) {
        const spellcoord = sc();
        let cango = 1;
        if (spellcoord >= 10) cango = 0;
        else {
          if (list[spellcoord + 2].spell === 0) cango = 0;
          if (spellcoord === 5 && list[6].spell !== 0 && list[7].spell === 0) cango = 2;
        }
        if (cango === 1) coord(2)[t] += 2;
        if (cango === 2) coord(2)[t] = 6;
      }
      if (p.up) {
        if (sc() > 1) coord(2)[t] -= 2;
      }
      const sel = list[sc()];
      B.tensionselect = sel.cost;
      if (p.confirm && sel.spell !== 0 && B.onebuffer < 0) {
        if (sel.cost <= B.tension) {
          B.onebuffer = 2;
          B.bmenuno = 0;
          ctx.noise('sel');
          if (sel.spell !== -1) {
            const info = ctx.spellinfo(sel.spell);
            if (info.target === 0) ctx.spellconsumeb(info.cost);
            if (info.target === 1) B.bmenuno = 8;
            if (info.target === 2) B.bmenuno = 3;
            B.pendingCost = info.cost;
          } else {
            B.bmenuno = 13;
          }
        }
      }
      if (p.cancel && B.onebuffer < 0) {
        B.tensionselect = 0;
        B.twobuffer = 1;
        B.bmenuno = 0;
        ctx.noise('move');
      }
      return;
    }

    if (B.bmenuno === 4) {
      const ti = (i) => ctx.tempitem(i, t);
      const ic = () => coord(4)[t];
      if (ti(ic()) === 0) coord(4)[t] -= 1;
      if (p.right) {
        let cango = 1;
        const itemcoord = ic();
        if (itemcoord < 11) {
          if (ti(itemcoord + 1) === 0) {
            cango = 0;
            if (itemcoord % 2 === 1 && itemcoord > 0) coord(4)[t] -= 1;
          }
        } else {
          coord(4)[t] -= 1;
          cango = 0;
        }
        if (cango === 1) {
          if (itemcoord % 2 === 0) coord(4)[t] += 1;
          else coord(4)[t] -= 1;
        }
      }
      if (p.left) {
        const itemcoord = ic();
        if (ti(1) !== 0) {
          if (itemcoord % 2 === 0) coord(4)[t] += 1;
          else coord(4)[t] -= 1;
        }
      }
      if (p.down) {
        const itemcoord = ic();
        let cango = 1;
        if (itemcoord >= 10) cango = 0;
        else {
          if (ti(itemcoord + 2) === 0) cango = 0;
          if (itemcoord === 5 && ti(6) !== 0 && ti(7) === 0) cango = 2;
        }
        if (cango === 1) coord(4)[t] += 2;
        if (cango === 2) coord(4)[t] = 6;
      }
      if (p.up) {
        if (ic() > 1) coord(4)[t] -= 2;
      }
      if (ti(ic()) === 0) coord(4)[t] -= 1;
      if (p.confirm && ti(ic()) !== 0 && B.onebuffer < 0) {
        B.onebuffer = 2;
        B.bmenuno = 0;
        ctx.noise('sel');
        // Shuffled Items: what you picked becomes this turn's secret item
        if (ctx.kaizoflag(3)) B.tempitem[ic()][t] = B.k_pitem[t];
        const id = ti(ic());
        const info = ctx.itemInfo(id);
        if (info.target === 0 || info.target === 2) {
          // TensionBit / TensionGem / TensionMax work right away
          let tp = 0;
          if (id === 27) tp = 80;
          if (id === 28) tp = Math.ceil(250 / 2);
          if (id === 29) tp = Math.ceil(250);
          if (tp) {
            ctx.tensionItem(tp);
            ctx.itemshiftTemp(ic(), t);
            ctx.nexthero();
          } else {
            ctx.itemconsumeb();
          }
        }
        if (info.target === 1) B.bmenuno = 7;
      }
      if (p.cancel && B.onebuffer < 0) {
        B.twobuffer = 1;
        B.bmenuno = 0;
        ctx.noise('move');
      }
      return;
    }

    if (B.bmenuno === 9) {
      const enemy = coord(11)[t];
      const acts = actinfo(enemy);
      const can = (i) => (acts[i] ? acts[i].can : 0);
      if (p.right) {
        let cango = 1;
        const ac = coord(9)[t];
        if (ac < 5) {
          if (can(ac + 1) === 0) {
            cango = 0;
            if (ac % 2 === 1 && ac > 0) coord(9)[t] -= 1;
          }
        } else {
          coord(9)[t] -= 1;
          cango = 0;
        }
        if (cango === 1) {
          if (ac % 2 === 0) coord(9)[t] += 1;
          else coord(9)[t] -= 1;
        }
      }
      if (p.left) {
        const ac = coord(9)[t];
        if (ac % 2 === 0) {
          if (can(ac + 1) !== 0) coord(9)[t] += 1;
        } else {
          coord(9)[t] -= 1;
        }
      }
      if (p.down) {
        const ac = coord(9)[t];
        if (ac < 4 && can(ac + 2) !== 0) coord(9)[t] += 2;
      }
      if (p.up) {
        if (coord(9)[t] > 1) coord(9)[t] -= 2;
      }
      const sel = acts[coord(9)[t]] || { cost: 0, actor: 0, can: 0 };
      B.tensionselect = sel.cost;
      let canpress = 1;
      if (m.charId === 1) {
        // X-Slash (actor 11): only once everyone else is down
        if (sel.actor === 11 && ctx.othersStanding()) canpress = 0;
        if ((sel.actor === 2 || sel.actor === 4) && !ctx.charUp(2)) canpress = 0;
        if ((sel.actor === 3 || sel.actor === 4) && !ctx.charUp(3)) canpress = 0;
        if (sel.actor === 5 && !ctx.charUp(4)) canpress = 0;
      }
      if (canpress === 1) {
        if (p.confirm && sel.can === 1 && B.tension >= B.tensionselect && B.onebuffer < 0) {
          B.onebuffer = 2;
          B.bmenuno = 0;
          ctx.noise('sel');
          B.actingchoice[t] = coord(9)[t];
          B.tension -= sel.cost;
          B.tensionselect = 0;
          actselect(enemy, coord(9)[t], acts);
          coord(9)[t] = 0;
          ctx.nexthero();
        }
      }
      if (p.cancel && B.onebuffer < 0) {
        coord(9)[t] = 0;
        B.tensionselect = 0;
        B.twobuffer = 1;
        B.bmenuno = 11;
        ctx.noise('move');
      }
      return;
    }

    if ([1, 3, 7, 8, 11, 12, 13].includes(B.bmenuno)) {
      if (p.cancel && B.onebuffer < 0) {
        B.twobuffer = 1;
        if (B.bmenuno === 1 || B.bmenuno === 11 || B.bmenuno === 12) B.bmenuno = 0;
        if (B.bmenuno === 7) B.bmenuno = 4;
        if (B.bmenuno === 8 || B.bmenuno === 3 || B.bmenuno === 13) B.bmenuno = 2;
        ctx.noise('move');
      }
      if ([1, 3, 7, 8, 11, 12, 13].includes(B.bmenuno)) {
        const mn = B.bmenuno;
        const ht = mn === 8 || mn === 7
          ? [0, 1, 2].map((i) => (party[i] ? 1 : 0))
          : [0, 1, 2].map((i) => (i === 0 ? 1 : 0)); // the Knight is alone
        const cc = coord(mn);
        if (cc[t] === 2 && ht[2] === 0) cc[t] = 0;
        if (cc[t] === 0 && ht[0] === 0) cc[t] = 1;
        if (cc[t] === 1 && ht[1] === 0) cc[t] = 0;
        if (cc[t] === 0 && ht[0] === 0) cc[t] = 2;
        if (p.down) {
          const order = { 0: [1, 2], 1: [2, 0], 2: [0, 1] }[cc[t]];
          for (const k of order) {
            if (ht[k] === 1) { ctx.noise('move'); cc[t] = k; break; }
          }
        }
        if (p.up) {
          const order = { 0: [2, 1], 1: [0, 2], 2: [1, 0] }[cc[t]];
          for (const k of order) {
            if (ht[k] === 1) { ctx.noise('move'); cc[t] = k; break; }
          }
        }
        if (p.confirm && B.onebuffer < 0) {
          B.onebuffer = 1;
          ctx.noise('sel');
          if (mn === 1) {
            m.target = cc[t];
            m.faceaction = 1;
            m.action = 1;
            ctx.nexthero();
          }
          if (mn === 7) {
            m.target = cc[t];
            // the drinks that also give 16% TP
            const id = ctx.tempitem(coord(4)[t], t);
            if (id === 67 || id === 68 || id === 69) ctx.tensionItem(Math.ceil(250 * 0.16));
            ctx.itemconsumeb();
          }
          if (mn === 8 || mn === 3) {
            m.target = cc[t];
            ctx.spellconsumeb(B.pendingCost);
          }
          if (mn === 11) {
            B.bmenuno = 9;
            const acts = actinfo(coord(11)[t]);
            const ac = coord(9)[t];
            for (let i = 0; i < 6; i++) {
              if (!acts[ac] || acts[ac].can === 0) {
                if (ac > 0) coord(9)[t] -= 1;
              }
            }
            B.onebuffer = 1;
          }
          if (mn === 12) {
            m.faceaction = 10;
            m.target = cc[t];
            m.action = 2;
            m.special = 100;
            ctx.nexthero();
          }
          if (mn === 13) {
            B.onebuffer = 2;
            B.bmenuno = 0;
            ctx.noise('sel');
            B.actingchoice[t] = coord(2)[t];
            B.tension -= B.battlespell[t][coord(2)[t]].cost;
            B.tensionselect = 0;
            actselect(coord(13)[t], coord(2)[t], actinfo(coord(13)[t]));
            ctx.nexthero();
          }
        }
      }
    }
  }

  // --- Draw (view coordinates) ---------------------------------------------
  function flashKnight() {
    const kn = ctx.knight;
    if (kn.flash === 0) kn.fsiner = 0;
    kn.flash = 1;
    kn.becomeflash = 1;
  }

  function text(g, str, x, y, color = '#ffffff', xs = 1, ys = 1) {
    drawBitmapText(g, FONT, hash(str), x, y, { color, xs, ys });
  }

  function draw(g) {
    if (B.myfight !== 0) return;
    const t = B.charturn;
    const m = member();
    if (!m) return;
    const mn = B.bmenuno;
    const name = ctx.knightName();

    if ([1, 3, 11, 12, 13].includes(mn)) {
      drawSprite(g, 'spr_heart', 0, 55, 385 + coord(mn)[t] * 30);
      const namewidth = textWidth(FONT, name);
      flashKnight();
      const i = 0;
      text(g, name, 80, 375 + i * 30);
      if (mn !== 13) {
        const kn = ctx.knight;
        const hpcap = Math.min(kn.hp / kn.maxhp, 1);
        rect(g, 420, 380 + i * 30, 500, 380 + i * 30 + 15, C_MAROON);
        rect(g, 420, 380 + i * 30, 420 + hpcap * 80, 380 + i * 30 + 15, C_LIME);
        text(g, 'HP', 424, 364, '#ffffff', 1, 0.5);
        // Kaizo: the Knight's HP stays hidden unless "Visible HP" is on
        if (ctx.showHp()) text(g, `${Math.floor((kn.hp / kn.maxhp) * 100)}%`, 424, 380 + i * 30, '#ffffff', 1, 0.5);
        else text(g, '???', 424, 380 + i * 30, '#ffffff', 1, 0.5);
      } else {
        // the ACT's name, in the actor's colour ("Standard" for S/R/N-Action)
        const acts = actinfo(i);
        let actname = 'Standard';
        const a = acts[coord(2)[t]];
        if (m.charId !== 1 && a) actname = a.name;
        if (actname === 'S-Action' || actname === 'R-Action' || actname === 'N-Action') actname = 'Standard';
        const x = 80 + namewidth + 60;
        const w = textWidth(FONT, actname);
        const maxw = 514 - x;
        text(g, actname, x, 375 + i * 30, HPCOLOR_SOFT[m.charId], w > maxw ? maxw / w : 1, 1);
      }
      // MERCY: the Knight can't be spared (cantspare), so the bar is crossed out
      rect(g, 520, 380 + i * 30, 600, 380 + i * 30 + 15, MERCY_BAR);
      text(g, 'MERCY', 524, 364, '#ffffff', 1, 0.5);
      line(g, 520 - 1, 380 + i * 30, 600, 380 + i * 30 + 15, 2, C_MAROON);
      line(g, 520 - 1, 380 + i * 30 + 15, 600, 380 + i * 30, 2, C_MAROON);
    }

    if (mn === 2) {
      let spellcoord = coord(2)[t];
      let page = 0;
      if (spellcoord > 5) { page = 1; spellcoord -= 6; }
      let icx = 10;
      let icy = 385;
      if (spellcoord % 2 === 1) icx = 230;
      if (spellcoord > 1 && spellcoord < 4) icy = 415;
      if (spellcoord > 3) icy = 445;
      drawSprite(g, 'spr_heart', 0, icx, icy);
      const list = B.battlespell[t];
      for (let i = 0; i < 3; i++) {
        for (let n = 0; n < 2; n++) {
          const e = list[page * 6 + i * 2 + n];
          let color = '#ffffff';
          if (e.special >= 1) color = HPCOLOR_SOFT[m.charId];
          if (B.tension < e.cost) color = C_GRAY;
          text(g, e.name, 30 + n * 230, 375 + i * 30, color);
        }
      }
      const sel = list[page * 6 + spellcoord];
      text(g, sel.desc, 500, 375, C_GRAY);
      const thiscost = Math.floor((sel.cost / 250) * 100);
      if (thiscost > 0) text(g, `${thiscost}% TP`, 500, 440, C_ORANGE);
    }

    if (mn === 9) {
      const ac = coord(9)[t];
      const acts = actinfo(coord(11)[t]);
      let icx = 10;
      let icy = 385;
      if (ac % 2 === 1) icx = 230;
      if (ac > 1 && ac < 4) icy = 415;
      if (ac > 3) icy = 445;
      drawSprite(g, 'spr_heart', 0, icx, icy);
      for (let i = 0; i < 6; i++) {
        const a = acts[i] || { name: '', cost: 0, actor: 0 };
        let cant = 0;
        const chartime = m.charId === 1 ? a.actor : 0;
        let charoffset = 0;
        const xoffset = i % 2 === 1 ? 230 : 0;
        const yoffset = i >= 4 ? 60 : i >= 2 ? 30 : 0;
        if (chartime === 11) {
          if (ctx.othersStanding()) cant = 1;
          charoffset = 30 * ctx.othersInParty();
        }
        if (chartime === 2 || chartime === 4) { if (!ctx.charUp(2)) cant = 1; charoffset = 30; }
        if (chartime === 3 || chartime === 4) { if (!ctx.charUp(3)) cant = 1; charoffset = 30; }
        if (chartime === 5) { if (!ctx.charUp(4)) cant = 1; charoffset = 30; }
        if (B.tension < a.cost) cant = 1;
        if (chartime === 4) charoffset *= 2;
        const color = cant ? C_GRAY : '#ffffff';
        const w = Math.max(1, textWidth(FONT, a.name));
        let xs = (206 - charoffset) / w;
        if (xs > 1) xs = 1;
        if (xs < 0.5) xs = 0.5;
        text(g, a.name, 30 + charoffset + xoffset, 375 + yoffset, color, xs, 1);
      }
      const sel = acts[ac] || { desc: '', cost: 0 };
      text(g, sel.desc, 500, 375, C_GRAY);
      if (B.tensionselect > 0) text(g, `${Math.round((sel.cost / 250) * 100)}% TP`, 500, 440, C_ORANGE);
      flashKnight();
    }

    if (mn === 4) {
      let itemcoord = coord(4)[t];
      // Shuffled Items: every name is "???" and there's no description
      const itemshuffle = ctx.kaizoflag(3);
      const desc = itemshuffle ? '   ' : ctx.itemInfo(ctx.tempitem(itemcoord, t)).descb;
      let page = 0;
      if (itemcoord > 5) { page = 1; itemcoord -= 6; }
      let icx = 10;
      let icy = 385;
      if (itemcoord === 1 || itemcoord === 3 || itemcoord === 5) icx = 230;
      if (itemcoord > 1 && itemcoord < 4) icy = 415;
      if (itemcoord > 3) icy = 445;
      drawSprite(g, 'spr_heart', 0, icx, icy);
      for (let i = 0; i < 3; i++) {
        for (let n = 0; n < 2; n++) {
          const iid = ctx.tempitem(page * 6 + i * 2 + n, t);
          let nm = hash(ctx.itemInfo(iid).nameb);
          if (itemshuffle) nm = iid > 0 ? '???' : '';
          const w = textWidth(FONT, nm);
          const xs = w > 0 ? Math.min(1, 200 / w) : 1;
          text(g, nm, 30 + n * 230, 375 + i * 30, '#ffffff', xs, 1);
        }
      }
      // (s_siner never counts up in obj_battlecontroller, so the arrow stays still)
      const sSiner = 0;
      if (page === 0 && B.item[6] !== 0) drawSprite(g, 'spr_morearrow', 0, 470, 445 + Math.sin(sSiner / 10) * 2);
      if (page === 1) drawSprite(g, 'spr_morearrow', 0, 470, 395 - Math.sin(sSiner / 10) * 2, 1, -1);
      text(g, desc, 500, 375, C_GRAY);
    }

    if (mn === 8 || mn === 7) {
      drawSprite(g, 'spr_heart', 0, 55, 385 + coord(mn)[t] * 30);
      for (let i = 0; i < 3; i++) {
        const pm = party[i];
        if (!pm) continue;
        const sel = ctx.heroes[coord(mn)[t]];
        if (sel) {
          if (sel.flash === 0) sel.fsiner = 0;
          sel.flash = 1;
          sel.becomeflash = 1;
        }
        text(g, pm.charname, 80, 375 + i * 30);
        rect(g, 400, 380 + i * 30, 500, 380 + i * 30 + 15, C_MAROON);
        let hp = (pm.hp / pm.maxhp) * 100;
        if (hp <= -100) hp = -100;
        rect(g, 400, 380 + i * 30, 400 + hp, 380 + i * 30 + 15, C_LIME);
      }
    }
  }

  return { step, draw };
}
