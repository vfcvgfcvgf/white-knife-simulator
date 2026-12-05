// On-screen controls for phones and tablets: a d-pad (slide your thumb
// around it, diagonals included) and the Z / X / C buttons, plus ESC and
// full screen. They feed the same actions as the keyboard (input.setVirtual).
// They show on touch screens, or as soon as the screen is touched.

const isTouchDevice = () => (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
  || ('ontouchstart' in window && navigator.maxTouchPoints > 0);

export function createTouchControls(input, { onLayout } = {}) {
  const root = document.createElement('div');
  root.id = 'touch';
  root.innerHTML = `
    <div class="tc-pad" data-role="pad">
      <div class="tc-arrow up"></div><div class="tc-arrow down"></div>
      <div class="tc-arrow left"></div><div class="tc-arrow right"></div>
    </div>
    <div class="tc-buttons">
      <div class="tc-btn tc-c" data-action="menu">C</div>
      <div class="tc-btn tc-x" data-action="cancel">X</div>
      <div class="tc-btn tc-z" data-action="confirm">Z</div>
    </div>
    <div class="tc-top">
      <div class="tc-small" data-key="Escape">ESC</div>
      <div class="tc-small" data-role="full">&#x26F6;</div>
    </div>`;
  document.body.appendChild(root);

  const state = { enabled: false };
  function enable() {
    if (state.enabled) return;
    state.enabled = true;
    document.body.classList.add('touch-on');
    if (onLayout) queueMicrotask(onLayout);
  }
  if (isTouchDevice()) enable();
  window.addEventListener('touchstart', enable, { capture: true, passive: true });

  // d-pad: the direction from the pad's centre, in 8 sectors
  const pad = root.querySelector('[data-role="pad"]');
  const arrows = {
    up: pad.querySelector('.up'), down: pad.querySelector('.down'),
    left: pad.querySelector('.left'), right: pad.querySelector('.right'),
  };
  let padPointer = null;
  const dirs = { up: false, down: false, left: false, right: false };
  function setDirs(next) {
    for (const d of Object.keys(dirs)) {
      if (dirs[d] !== next[d]) {
        dirs[d] = next[d];
        input.setVirtual(d, next[d]);
        arrows[d].classList.toggle('on', next[d]);
      }
    }
  }
  function padAt(e) {
    const r = pad.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const next = { up: false, down: false, left: false, right: false };
    if (Math.hypot(dx, dy) > r.width * 0.12) {
      const a = (Math.atan2(-dy, dx) * 180) / Math.PI; // 0 = right, 90 = up
      const sector = Math.round(((a + 360) % 360) / 45) % 8;
      if ([0, 1, 7].includes(sector)) next.right = true;
      if ([1, 2, 3].includes(sector)) next.up = true;
      if ([3, 4, 5].includes(sector)) next.left = true;
      if ([5, 6, 7].includes(sector)) next.down = true;
    }
    setDirs(next);
  }
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    padPointer = e.pointerId;
    try { pad.setPointerCapture(e.pointerId); } catch { /* (no real pointer) */ }
    padAt(e);
  });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === padPointer) padAt(e); });
  const padEnd = (e) => {
    if (e.pointerId !== padPointer) return;
    padPointer = null;
    setDirs({ up: false, down: false, left: false, right: false });
  };
  pad.addEventListener('pointerup', padEnd);
  pad.addEventListener('pointercancel', padEnd);

  // Z / X / C: held while touched
  for (const btn of root.querySelectorAll('[data-action]')) {
    const action = btn.dataset.action;
    const down = (e) => {
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch { /* (no real pointer) */ }
      btn.classList.add('on');
      input.setVirtual(action, true);
    };
    const up = () => {
      btn.classList.remove('on');
      input.setVirtual(action, false);
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
  }
  root.querySelector('[data-key="Escape"]').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    input.virtualTap('Escape');
  });
  root.querySelector('[data-role="full"]').addEventListener('pointerdown', async (e) => {
    e.preventDefault();
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await document.documentElement.requestFullscreen();
        // (phones: turn sideways where the browser allows it)
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      }
    } catch { /* not allowed here */ }
  });

  // no scrolling, zooming or long-press menus while playing
  document.addEventListener('touchmove', (e) => { if (state.enabled) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', (e) => { if (state.enabled) e.preventDefault(); });

  return state;
}
