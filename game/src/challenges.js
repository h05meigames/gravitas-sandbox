// GRAVITAS challenges: three scored goals on top of free play.
// Tower: stack parts until one crosses the gold line. Knockdown: knock
// every star crate off its high platform. Bridge: span the gap, press
// DRIVE, and carry the rover to the far cliff. Best scores persist in
// localStorage, keyed per challenge.

import { spawnBlock, spawnRover, GROUND_Y } from './world.js';

export const GOLD_LINE_Y = 300;
export const TOWER_ZONE = { x0: 60, x1: 420 };
export const BRIDGE_GAP = { x0: 620, x1: 860 };
export const PLATFORM = { x0: 880, x1: 1140, y: 470 };

const BEST_KEY = 'gravitas-best-v1';

export function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveBest(best) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Private mode or no storage: best scores just do not persist.
  }
}

export function makeChallenges(world) {
  const state = {
    mode: 'free',
    best: loadBest(),
    tower: { height: 0, held: 0, won: false, score: 0 },
    knock: { crates: [], down: 0, total: 0, won: false, score: 0 },
    bridge: { rover: null, driving: false, won: false, score: 0, started: false },
    message: '',
    messageAt: 0,
  };

  function announce(text) {
    state.message = text;
    state.messageAt = world.time;
  }

  function setMode(mode) {
    state.mode = mode;
    state.tower = { height: 0, held: 0, won: false, score: 0 };
    state.knock = { crates: [], down: 0, total: 0, won: false, score: 0 };
    state.bridge = { rover: null, driving: false, won: false, score: 0, started: false };
    if (mode === 'knockdown') setupKnockdown();
    if (mode === 'bridge') setupBridge();
    if (mode === 'tower') announce('Build a tower up to the gold line!');
    if (mode === 'knockdown') announce('Knock every star crate off the platform!');
    if (mode === 'bridge') announce('Span the gap, then press DRIVE!');
  }

  function setupKnockdown() {
    for (let i = 0; i < 5; i++) {
      const crate = spawnBlock(world, 920 + i * 52, PLATFORM.y - 30, 46, 46, '#c9a227');
      crate.kind = 'crate';
      crate.label = '★';
      state.knock.crates.push(crate);
    }
    state.knock.total = state.knock.crates.length;
  }

  function setupBridge() {
    state.bridge.started = true;
  }

  function driveRover() {
    if (state.mode !== 'bridge') return;
    if (!state.bridge.rover) {
      state.bridge.rover = spawnRover(world, 480, GROUND_Y - 24);
      announce('Rover rolling — mind the gap!');
    }
    state.bridge.driving = !state.bridge.driving;
  }

  function recordBest(key, score) {
    if (score > (state.best[key] || 0)) {
      state.best[key] = score;
      saveBest(state.best);
      return true;
    }
    return false;
  }

  function update(dt) {
    if (state.mode === 'tower') {
      let top = GROUND_Y;
      for (const b of world.bodies) {
        if (b.dead || b.static || b.kind === 'wrecking' || b.kind === 'rover' || b.kind === 'rover-wheel') continue;
        if (b.x < TOWER_ZONE.x0 || b.x > TOWER_ZONE.x1) continue;
        const topY = b.y - (b.shape === 'circle' ? b.r : b.h / 2) - 10;
        if (topY < top) top = topY;
      }
      const height = Math.max(0, Math.round((GROUND_Y - top) / 10));
      state.tower.height = height;
      state.tower.score = height;
      if (top <= GOLD_LINE_Y) {
        state.tower.held += dt;
        if (state.tower.held > 2 && !state.tower.won) {
          state.tower.won = true;
          recordBest('tower', height);
          announce(`TOWER COMPLETE! ${height} m — new best!`);
        }
      } else {
        state.tower.held = 0;
      }
    }
    if (state.mode === 'knockdown') {
      let down = 0;
      for (const c of state.knock.crates) {
        if (c.dead) continue;
        const off = c.x < PLATFORM.x0 - 20 || c.x > PLATFORM.x1 + 20 || c.y > PLATFORM.y + 120;
        if (off) down++;
      }
      state.knock.down = down;
      state.knock.score = down * 20;
      if (down >= state.knock.total && state.knock.total > 0 && !state.knock.won) {
        state.knock.won = true;
        recordBest('knockdown', state.knock.score);
        announce('ALL CRATES DOWN! Knockdown complete!');
      }
    }
    if (state.mode === 'bridge') {
      const r = state.bridge.rover;
      if (r) {
        if (state.bridge.driving) {
          // Motor: spin the wheels at a steady rate and pull the chassis
          // toward cruising speed; the wheel/ground friction does the
          // actual pushing, so the rover climbs small steps.
          for (const w of r.wheels) w.angVel = 10;
          r.chassis.vx += (120 - r.chassis.vx) * 0.08;
        }
        if (r.chassis.x > BRIDGE_GAP.x1 + 40 && r.chassis.y < GROUND_Y + 10 && !state.bridge.won) {
          state.bridge.won = true;
          state.bridge.score = 100;
          recordBest('bridge', 100);
          announce('ROVER ACROSS! Bridge challenge complete!');
        }
      }
    }
  }

  function scoreLine() {
    if (state.mode === 'tower') return `Tower height: ${state.tower.height} m  ·  best ${state.best.tower || 0} m`;
    if (state.mode === 'knockdown') return `Crates down: ${state.knock.down}/${state.knock.total}  ·  score ${state.knock.score}  ·  best ${state.best.knockdown || 0}`;
    if (state.mode === 'bridge') return `Bridge: ${state.bridge.won ? 'CROSSED ✓' : state.bridge.rover ? (state.bridge.driving ? 'driving…' : 'rover ready') : 'build, then DRIVE'}  ·  best ${state.best.bridge || 0}`;
    return 'Free play — build anything, break everything.';
  }

  return { state, setMode, driveRover, update, scoreLine, announce };
}
