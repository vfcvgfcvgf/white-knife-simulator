// Input is sampled once per simulation frame, like GameMaker's
// keyboard_check / keyboard_check_pressed. A key tapped between two frames
// still registers as "pressed" on the next frame, so fast taps are never lost.

export const ACTIONS = ['up', 'down', 'left', 'right', 'confirm', 'cancel', 'menu'];

// Deltarune defaults: Z/Enter confirm, X/Shift cancel, C/Ctrl menu.
const DEFAULT_KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  KeyZ: 'confirm', Enter: 'confirm',
  KeyX: 'cancel', ShiftLeft: 'cancel', ShiftRight: 'cancel',
  KeyC: 'menu', ControlLeft: 'menu', ControlRight: 'menu',
};

// Standard gamepad layout: A = confirm, B = cancel, Y = menu, d-pad / left stick.
const PAD_BUTTONS = { 0: 'confirm', 1: 'cancel', 3: 'menu', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const STICK_DEADZONE = 0.5;

export function createInput(target) {
  const keyHeld = new Set();      // actions held via keyboard right now
  const tappedSinceFrame = new Set(); // actions that went down since last sample
  const debugTaps = new Set();    // raw debug keys (F3, F4...)

  const virtualHeld = new Set(); // actions held on the touch controls
  const held = {};
  const pressed = {};
  const released = {};
  for (const a of ACTIONS) { held[a] = false; pressed[a] = false; released[a] = false; }

  function onKeyDown(e) {
    if (e.code === 'F3' || e.code === 'F4' || e.code === 'KeyM' || e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) debugTaps.add(e.code);
      return;
    }
    const action = DEFAULT_KEYS[e.code];
    if (!action) return;
    e.preventDefault();
    if (e.repeat) return;
    keyHeld.add(e.code);
    tappedSinceFrame.add(action);
  }

  function onKeyUp(e) {
    if (DEFAULT_KEYS[e.code]) keyHeld.delete(e.code);
  }

  function onBlur() { keyHeld.clear(); virtualHeld.clear(); }

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  function padActions() {
    const out = new Set();
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad) continue;
      for (const [idx, action] of Object.entries(PAD_BUTTONS)) {
        if (pad.buttons[idx] && pad.buttons[idx].pressed) out.add(action);
      }
      const [lx = 0, ly = 0] = pad.axes;
      if (lx < -STICK_DEADZONE) out.add('left');
      if (lx > STICK_DEADZONE) out.add('right');
      if (ly < -STICK_DEADZONE) out.add('up');
      if (ly > STICK_DEADZONE) out.add('down');
    }
    return out;
  }

  // Call exactly once at the start of every simulation frame.
  function sample() {
    const nowHeld = new Set();
    for (const code of keyHeld) nowHeld.add(DEFAULT_KEYS[code]);
    for (const a of padActions()) nowHeld.add(a);
    for (const a of virtualHeld) nowHeld.add(a);

    for (const a of ACTIONS) {
      const was = held[a];
      const tapped = tappedSinceFrame.has(a);
      // A tap shorter than one frame still counts as held for this frame.
      const is = nowHeld.has(a) || tapped;
      pressed[a] = tapped || (is && !was);
      released[a] = was && !is;
      held[a] = is;
    }
    tappedSinceFrame.clear();
  }

  function takeDebugTap(code) {
    if (debugTaps.has(code)) { debugTaps.delete(code); return true; }
    return false;
  }

  // The mouse, for the menus: position in game pixels (640x480), clicks and
  // the wheel, collected between frames like the keys.
  const mouse = { x: -1, y: -1, moved: false, click: false, rclick: false, wheel: 0, inside: false };
  const pend = { moved: false, click: false, rclick: false, wheel: 0 };
  function attachPointer(canvas, w = 640, h = 480) {
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) / r.width) * w;
      mouse.y = ((e.clientY - r.top) / r.height) * h;
      mouse.inside = mouse.x >= 0 && mouse.y >= 0 && mouse.x < w && mouse.y < h;
    };
    canvas.addEventListener('pointermove', (e) => { pos(e); pend.moved = true; });
    canvas.addEventListener('pointerdown', (e) => {
      pos(e);
      pend.moved = true;
      if (e.button === 0) pend.click = true;
      if (e.button === 2) pend.rclick = true;
    });
    canvas.addEventListener('pointerleave', () => { mouse.inside = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); pos(e); pend.wheel += Math.sign(e.deltaY); }, { passive: false });
  }
  function sampleMouse() {
    mouse.moved = pend.moved;
    mouse.click = pend.click;
    mouse.rclick = pend.rclick;
    mouse.wheel = pend.wheel;
    pend.moved = pend.click = pend.rclick = false;
    pend.wheel = 0;
  }

  // The on-screen buttons (touch screens): press / release an action, or
  // tap a raw key (ESC).
  function setVirtual(action, down) {
    if (down) {
      if (!virtualHeld.has(action)) tappedSinceFrame.add(action);
      virtualHeld.add(action);
    } else {
      virtualHeld.delete(action);
    }
  }
  const virtualTap = (code) => debugTaps.add(code);

  return {
    held, pressed, released, mouse, attachPointer, takeDebugTap, setVirtual, virtualTap,
    sample() { sample(); sampleMouse(); },
  };
}
