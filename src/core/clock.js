// Fixed-timestep clock. Deltarune runs its game logic at 30 FPS, and every
// attack is timed in frames, so the simulation always steps at exactly 30 Hz
// no matter how fast the monitor refreshes. Rendering happens once per
// browser frame on top of the latest simulation state.

export const FPS = 30;
export const MS_PER_FRAME = 1000 / FPS;

// If the tab stalls (background tab, breakpoint), don't try to "catch up"
// hundreds of frames at once. Drop the backlog instead.
const MAX_STEPS_PER_TICK = 4;

export function createClock(step) {
  let msPerFrame = MS_PER_FRAME;
  let last = null;
  let acc = 0;
  let simFrames = 0;
  let fpsWindowStart = 0;
  let fpsWindowFrames = 0;
  let measuredFps = FPS;

  function tick(now) {
    if (last === null) {
      last = now;
      fpsWindowStart = now;
    }
    acc += now - last;
    last = now;

    let steps = 0;
    const maxSteps = Math.max(MAX_STEPS_PER_TICK, Math.ceil((MAX_STEPS_PER_TICK * MS_PER_FRAME) / msPerFrame));
    while (acc >= msPerFrame && steps < maxSteps) {
      step();
      acc -= msPerFrame;
      steps++;
      simFrames++;
      fpsWindowFrames++;
    }
    if (steps === maxSteps) acc = 0;

    if (now - fpsWindowStart >= 1000) {
      measuredFps = (fpsWindowFrames * 1000) / (now - fpsWindowStart);
      fpsWindowStart = now;
      fpsWindowFrames = 0;
    }
  }

  return {
    tick,
    get frames() { return simFrames; },
    get fps() { return measuredFps; },
    reset() { last = null; acc = 0; },
    // room_speed (the mod's Speedy Strikes raises it above 30)
    get roomSpeed() { return 1000 / msPerFrame; },
    set roomSpeed(v) { msPerFrame = 1000 / Math.max(1, v); },
  };
}
