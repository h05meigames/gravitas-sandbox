// GRAVITAS entry point: wires the world, the challenges, the input and
// the renderer together, runs the fixed-step loop, and owns the HUD.
// URL ?shot=1..4 stages a preset scene for screenshots: it builds the
// scene with the same spawn functions the player uses, steps the physics
// a fixed number of ticks, and leaves the game running from there.

import { World, makeBody } from './physics.js';
import { buildTerrain, buildCrane, spawnBall, spawnBeam, spawnBlock, spawnRover, spawnWheel, GROUND_Y } from './world.js';
import { makeChallenges, GOLD_LINE_Y } from './challenges.js';
import { makeRenderer } from './render.js';
import { makeInput, TOOLS } from './input.js';

const canvas = document.getElementById('game');
const scoreEl = document.getElementById('score');
const messageEl = document.getElementById('message');
const gravityEl = document.getElementById('gravity-label');
const pauseEl = document.getElementById('pause-label');

const GRAVITIES = [
  { name: 'Moon', g: 160 },
  { name: 'Earth', g: 980 },
  { name: 'Jupiter', g: 2450 },
];

const game = {
  world: null,
  crane: null,
  challenges: null,
  renderer: null,
  input: null,
  paused: false,
  gravityIndex: 1,
  lastTime: 0,
  accumulator: 0,
};

function freshWorld() {
  const world = new World(GRAVITIES[game.gravityIndex].g);
  buildTerrain(world);
  game.crane = buildCrane(world);
  return world;
}

function init() {
  game.world = freshWorld();
  game.challenges = makeChallenges(game.world);
  game.renderer = makeRenderer(canvas);
  game.input = makeInput(canvas, game);
  buildToolbar();
  buildChallengeButtons();
  document.getElementById('btn-pause').addEventListener('click', () => game.togglePause());
  document.getElementById('btn-gravity').addEventListener('click', () => game.cycleGravity());
  document.getElementById('btn-reset').addEventListener('click', () => game.resetDynamics());
  document.getElementById('btn-clear').addEventListener('click', () => game.clearBuilt());
  document.getElementById('btn-drive').addEventListener('click', () => game.drive());
  document.getElementById('btn-rover').addEventListener('click', () => {
    spawnRover(game.world, 480, GROUND_Y - 24);
  });
  refreshLabels();
  const shot = new URLSearchParams(location.search).get('shot');
  if (shot) {
    stageShot(Number(shot));
  } else {
    // A friendly opening scene: a small starter stack and a ball.
    spawnBlock(game.world, 240, GROUND_Y - 28, 56, 56, '#c98f4e');
    spawnBlock(game.world, 240, GROUND_Y - 84, 56, 56, '#7d9bb5');
    spawnBall(game.world, 420, 300);
  }
  requestAnimationFrame(loop);
}

function buildToolbar() {
  const bar = document.getElementById('toolbar');
  bar.innerHTML = '';
  for (const t of TOOLS) {
    const btn = document.createElement('button');
    btn.textContent = `${t.label} (${t.key})`;
    btn.dataset.tool = t.id;
    btn.addEventListener('click', () => {
      game.input.setTool(t.id);
      refreshToolbar();
    });
    bar.appendChild(btn);
  }
  refreshToolbar();
}

function buildChallengeButtons() {
  const bar = document.getElementById('challenges');
  const modes = [
    ['free', 'Free Play'],
    ['tower', 'Tower'],
    ['knockdown', 'Knockdown'],
    ['bridge', 'Bridge'],
  ];
  for (const [mode, label] of modes) {
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.dataset.mode = mode;
    btn.addEventListener('click', () => {
      game.challenges.setMode(mode);
      refreshChallengeButtons();
      refreshLabels();
    });
    bar.appendChild(btn);
  }
  refreshChallengeButtons();
}

function refreshToolbar() {
  for (const btn of document.querySelectorAll('#toolbar button')) {
    btn.classList.toggle('active', btn.dataset.tool === game.input.ui.tool);
  }
}

function refreshChallengeButtons() {
  for (const btn of document.querySelectorAll('#challenges button')) {
    btn.classList.toggle('active', btn.dataset.mode === game.challenges.state.mode);
  }
}

function refreshLabels() {
  gravityEl.textContent = `Gravity: ${GRAVITIES[game.gravityIndex].name} (G)`;
  pauseEl.textContent = game.paused ? '▶ Resume (Space)' : '⏸ Pause (Space)';
}

game.refreshToolbar = refreshToolbar;

game.togglePause = () => {
  game.paused = !game.paused;
  refreshLabels();
};

game.cycleGravity = () => {
  game.gravityIndex = (game.gravityIndex + 1) % GRAVITIES.length;
  game.world.gravity = GRAVITIES[game.gravityIndex].g;
  refreshLabels();
};

game.resetDynamics = () => {
  const keep = game.world.bodies.filter((b) => b.static);
  game.world.bodies = keep;
  game.world.joints = [];
  game.crane = buildCrane(game.world);
  game.challenges.setMode(game.challenges.state.mode);
};

game.clearBuilt = () => {
  const keep = game.world.bodies.filter((b) => b.static || b.kind === 'wrecking');
  const wrecking = keep.find((b) => b.kind === 'wrecking');
  game.world.bodies = keep;
  game.world.joints = game.world.joints.filter((j) => j.a === wrecking || j.b === wrecking);
  if (game.challenges.state.mode === 'knockdown') game.challenges.setMode('knockdown');
  if (game.challenges.state.mode === 'bridge') game.challenges.state.bridge.rover = null;
};

game.drive = () => {
  game.challenges.driveRover();
};

// Stage a screenshot scene with the same tools the player has, then run
// the physics forward a fixed number of ticks so the frame catches the
// action mid-flight. Deterministic: same scene, same ticks, same frame.
function stageShot(n) {
  const w = game.world;
  const step = (count) => {
    for (let i = 0; i < count; i++) {
      w.step(1 / 60);
      game.challenges.update(1 / 60);
    }
  };
  if (n === 1) {
    // Built parts in motion: a beam frame, blocks stacked, balls dropping.
    spawnBeam(w, 180, 500, 380, 500);
    spawnBeam(w, 200, 500, 200, 380);
    spawnBeam(w, 360, 500, 360, 380);
    spawnBlock(w, 240, 470, 56, 56, '#7d9bb5');
    spawnBlock(w, 300, 470, 56, 56, '#c98f4e');
    spawnBlock(w, 270, 414, 56, 56, '#d9a441');
    spawnBall(w, 240, 180, 22, '#d94f3d');
    spawnBall(w, 340, 120, 22, '#4e8f6a');
    spawnWheel(w, 480, 200, 26);
    step(40);
  } else if (n === 2) {
    // A tower mid-collapse: the wrecking ball swung into a tall stack
    // standing on solid ground (left of the gap).
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 3; col++) {
        spawnBlock(w, 330 + col * 58, GROUND_Y - 28 - row * 56, 54, 54, row % 2 ? '#7d9bb5' : '#c98f4e');
      }
    }
    spawnBeam(w, 320, 380, 470, 380);
    const ball = game.crane.ball;
    ball.x = 620;
    ball.y = 200;
    ball.vx = -320;
    ball.vy = 40;
    step(60);
  } else if (n === 3) {
    // Toolbar on show: a tidy little build, mid-settle.
    spawnBeam(w, 200, 560, 420, 560);
    spawnBeam(w, 220, 560, 220, 440);
    spawnBeam(w, 400, 560, 400, 440);
    spawnBeam(w, 220, 440, 400, 440);
    spawnBlock(w, 310, 412, 56, 56, '#d9a441');
    spawnBall(w, 520, 240, 22, '#d94f3d');
    spawnWheel(w, 620, 300, 26);
    step(30);
  } else {
    // The player's construction, finished: a beam bridge over the gap
    // with the rover driving across it at ground level.
    game.challenges.setMode('bridge');
    spawnBeam(w, 610, 667, 870, 667);
    spawnBeam(w, 610, 640, 870, 640);
    spawnBeam(w, 660, 667, 660, 640);
    spawnBeam(w, 740, 667, 740, 640);
    spawnBeam(w, 820, 667, 820, 640);
    spawnBlock(w, 700, 600, 50, 50, '#7d9bb5');
    const rover = spawnRover(w, 400, GROUND_Y - 24);
    game.challenges.state.bridge.rover = rover;
    game.challenges.state.bridge.driving = true;
    step(150);
  }
  // Freeze the staged moment: the loop keeps rendering, but the physics
  // stops here, so a screenshot always catches the same action frame.
  game.paused = true;
  refreshLabels();
}

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - game.lastTime) / 1000 || 0.016);
  game.lastTime = now;
  if (!game.paused) {
    game.accumulator += dt;
    while (game.accumulator >= 1 / 60) {
      game.world.step(1 / 60);
      game.accumulator -= 1 / 60;
    }
    game.challenges.update(dt);
  }
  game.renderer.drawScene(game.world, game.challenges, game.input.ui);
  scoreEl.textContent = game.challenges.scoreLine();
  const msg = game.challenges.state.message;
  messageEl.textContent = game.world.time - game.challenges.state.messageAt < 6 ? msg : '';
  messageEl.style.opacity = game.world.time - game.challenges.state.messageAt < 6 ? '1' : '0';
}

init();
