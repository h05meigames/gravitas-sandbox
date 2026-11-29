// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there.
//
// ?seed=N fixes the random pattern. ?shot=build|collapse|bridge|tower (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { clearBuilt, createWorld, cycleGravity, resetWorld, stepWorld } from './world.js';
import { ACTION_CLEAR, ACTION_DRIVE, ACTION_GRAVITY, ACTION_PAUSE, ACTION_RESET, createInput } from './input.js';
import { createRenderer, draw } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score lasts this visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  world.best = Math.max(readBest(), scene.score);
  world.score = scene.score;
  let painted = 0;
  function paint() {
    draw(renderer, world, { activeTool: 'beam' }, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer, world, {
    setChallenge(id) {
      world.challenge = id;
      world.message = id === 'free' ? 'Free Play — build anything' : `Challenge: ${id}`;
      world.messageTime = 1.6;
    },
  });
  let best = readBest();
  world.best = best;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_PAUSE) {
      world.paused = !world.paused;
      announce(world.paused ? 'Paused.' : 'Playing.');
    }
    if (actions & ACTION_DRIVE) {
      world.driving = !world.driving;
      announce(world.driving ? 'Rover driving.' : 'Rover stopped.');
    }
    if (actions & ACTION_GRAVITY) {
      cycleGravity(world);
      announce(`Gravity: ${world.physics.gravity}.`);
    }
    if (actions & ACTION_RESET) {
      resetWorld(world);
      world.best = best;
      announce('World reset.');
    }
    if (actions & ACTION_CLEAR) {
      clearBuilt(world);
      announce('Built pieces cleared.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP) {
      stepWorld(world, STEP);
      accumulator -= STEP;
    }
    if (world.score > best) {
      best = world.score;
      world.best = best;
      saveBest(best);
    }
    draw(renderer, world, input.ghost, now / 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !world.paused) {
      world.paused = true;
      announce('Paused.');
    }
  });

  announce('Gravitas. Pick a tool and build; press D to drive the rover.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
