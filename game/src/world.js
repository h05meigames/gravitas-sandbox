// GRAVITAS world: the terrain, the pieces the player builds, the three
// challenges and the score. Physics lives in physics.js; this file decides
// what exists and what counts.
import {
  CHALLENGES,
  GAP_LEFT,
  GAP_RIGHT,
  GRAVITIES,
  GROUND_Y,
  MATERIALS,
  TARGET_PLATFORM,
  TOWER_LINE_Y,
  WORLD_H,
  WORLD_W,
} from './config.js';
import { createBody, createJoint, createPhysics, removeBody, stepPhysics } from './physics.js';

export const EVENT_NONE = 0;
export const EVENT_SCORE = 1;
export const EVENT_TOWER_DONE = 2;
export const EVENT_KNOCK_DONE = 4;
export const EVENT_BRIDGE_DONE = 8;

const BEAM_BREAK = 40000;
const ROPE_BREAK = 25000;

/** Local offset of a world point on a body (for joint anchors). */
function localOf(body, wx, wy) {
  const dx = wx - body.x;
  const dy = wy - body.y;
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

/** The body under a point, topmost first, within `radius` of it. */
export function bodyAt(world, x, y, radius = 26) {
  return bodyAtInternal(world, x, y, radius, false);
}

/**
 * Like bodyAt, but static terrain (ground, cliffs, platform) counts too.
 * Used when a beam end should anchor to the world itself: without this,
 * a beam dragged onto a cliff edge never pinned to anything and a bridge
 * could not be anchored at either end. `exclude` skips one body (the beam
 * being placed: its own ends are distance 0 from it, so without the
 * exclusion it always shadowed the ground behind it and the pin was lost).
 */
export function bodyAtIncludingStatic(world, x, y, radius = 26, exclude = null) {
  return bodyAtInternal(world, x, y, radius, true, exclude);
}

function bodyAtInternal(world, x, y, radius, includeStatic, exclude = null) {
  const found = [];
  for (const body of world.physics.bodies) {
    if (body.removed || body === exclude) continue;
    if (body.static && !includeStatic) continue;
    let d;
    if (body.shape === 'circle') {
      d = Math.hypot(body.x - x, body.y - y) - body.r;
    } else {
      const local = localOf(body, x, y);
      const dx = Math.max(Math.abs(local.x) - body.w / 2, 0);
      const dy = Math.max(Math.abs(local.y) - body.h / 2, 0);
      d = Math.hypot(dx, dy);
    }
    if (d <= radius) found.push({ body, d });
  }
  found.sort((a, b) => a.d - b.d);
  return found.length > 0 ? found[0].body : null;
}

export function createWorld(random) {
  const physics = createPhysics();
  const world = {
    physics,
    random,
    challenge: 'free',
    score: 0,
    best: 0,
    pieces: 0,
    gravityIndex: 1,
    paused: false,
    driving: false,
    message: '',
    messageTime: 0,
    towerBest: 0, // highest top edge reached by a player piece (px above ground)
    towerDone: false,
    knocked: 0, // starred crates knocked off
    knockDone: false,
    bridgeDone: false,
    rover: null,
    particles: [],
    clouds: [],
    // Stats for the HUD.
    builtCount: 0,
    brokenCount: 0,
  };
  for (let i = 0; i < 6; i += 1) {
    world.clouds.push({
      x: random.range(0, WORLD_W),
      y: random.range(70, 200),
      scale: random.range(0.6, 1.4),
      speed: random.range(3, 9),
    });
  }
  buildTerrain(world);
  buildKnockdownTargets(world);
  buildRover(world);
  return world;
}

function addStatic(world, options) {
  const body = createBody({ ...options, static: true });
  world.physics.bodies.push(body);
  return body;
}

function buildTerrain(world) {
  // Left and right cliffs with the gap between them; the pit floor below.
  addStatic(world, { shape: 'box', x: GAP_LEFT / 2, y: GROUND_Y + 30, w: GAP_LEFT, h: 60, material: 'stone', kind: 'ground' });
  addStatic(world, { shape: 'box', x: (GAP_RIGHT + WORLD_W) / 2, y: GROUND_Y + 30, w: WORLD_W - GAP_RIGHT, h: 60, material: 'stone', kind: 'ground' });
  addStatic(world, { shape: 'box', x: (GAP_LEFT + GAP_RIGHT) / 2, y: WORLD_H - 4, w: GAP_RIGHT - GAP_LEFT, h: 8, material: 'stone', kind: 'pit' });
  // Walls so nothing rolls off the world.
  addStatic(world, { shape: 'box', x: -20, y: WORLD_H / 2, w: 40, h: WORLD_H, material: 'stone', kind: 'wall' });
  addStatic(world, { shape: 'box', x: WORLD_W + 20, y: WORLD_H / 2, w: 40, h: WORLD_H, material: 'stone', kind: 'wall' });
  // The knockdown platform.
  addStatic(world, {
    shape: 'box', x: TARGET_PLATFORM.x + TARGET_PLATFORM.w / 2, y: TARGET_PLATFORM.y + TARGET_PLATFORM.h / 2,
    w: TARGET_PLATFORM.w, h: TARGET_PLATFORM.h, material: 'steel', kind: 'platform',
  });
  // Two posts holding the platform.
  addStatic(world, { shape: 'box', x: TARGET_PLATFORM.x + 14, y: TARGET_PLATFORM.y + 60, w: 12, h: 90, material: 'steel', kind: 'post' });
  addStatic(world, { shape: 'box', x: TARGET_PLATFORM.x + TARGET_PLATFORM.w - 14, y: TARGET_PLATFORM.y + 60, w: 12, h: 90, material: 'steel', kind: 'post' });
}

function buildKnockdownTargets(world) {
  const px = TARGET_PLATFORM.x;
  const py = TARGET_PLATFORM.y;
  const spots = [
    { x: px + 45, y: py - 21 },
    { x: px + 110, y: py - 21 },
    { x: px + 175, y: py - 21 },
    { x: px + 77, y: py - 63 },
    { x: px + 143, y: py - 63 },
  ];
  world.targets = [];
  for (const spot of spots) {
    const crate = createBody({
      shape: 'box', x: spot.x, y: spot.y, w: 42, h: 42,
      material: 'target', kind: 'target', target: true,
    });
    world.physics.bodies.push(crate);
    world.targets.push(crate);
  }
}

function buildRover(world) {
  // The axle pins hold the wheels 40 px below the chassis centre, so the
  // chassis hangs from the axles with a small gap above the tyre tread:
  // if the chassis box rested on the wheels, tread friction would brake it.
  const chassis = createBody({
    shape: 'box', x: 300, y: 599, w: 110, h: 26,
    material: 'steel', kind: 'rover', color: '#e0a32e',
  });
  const wheelA = createBody({
    shape: 'circle', x: 265, y: 639, r: 22,
    material: 'rubber', kind: 'wheel', friction: 0.95, restitution: 0.2,
  });
  const wheelB = createBody({
    shape: 'circle', x: 335, y: 639, r: 22,
    material: 'rubber', kind: 'wheel', friction: 0.95, restitution: 0.2,
  });
  world.physics.bodies.push(chassis, wheelA, wheelB);
  for (const wheel of [wheelA, wheelB]) {
    world.physics.joints.push(createJoint({
      a: chassis, ax: wheel.x - chassis.x, ay: wheel.y - chassis.y,
      b: wheel, bx: 0, by: 0, rest: 0, kind: 'pin', breakForce: 60000,
    }));
  }
  world.rover = { chassis, wheelA, wheelB };
}

/** Teleport the rover (chassis + wheels) to a spot, for staging a scene. */
export function moveRover(world, x, y) {
  const rover = world.rover;
  if (!rover) return;
  const dx = x - rover.chassis.x;
  const dy = y - rover.chassis.y;
  for (const body of [rover.chassis, rover.wheelA, rover.wheelB]) {
    body.x += dx;
    body.y += dy;
    body.vx = 0;
    body.vy = 0;
    body.angVel = 0;
  }
}

/** Reset the world to a fresh state (keeps the best score). */
export function resetWorld(world) {
  const best = world.best;
  const challenge = world.challenge;
  const fresh = createWorld(world.random);
  fresh.best = best;
  fresh.challenge = challenge;
  Object.keys(world).forEach((key) => { delete world[key]; });
  Object.assign(world, fresh);
}

/** Remove every player-built piece and reset the challenges. */
export function clearBuilt(world) {
  for (const body of [...world.physics.bodies]) {
    if (body.playerBuilt) removeBody(world.physics, body);
  }
  world.builtCount = 0;
  world.towerBest = 0;
  world.towerDone = false;
  world.knocked = 0;
  world.knockDone = false;
  world.bridgeDone = false;
  world.driving = false;
  world.particles = [];
  for (const target of world.targets) target.knocked = false;
}

// ---- spawning (each returns the body, or null) ----

function spawnBody(world, options) {
  const body = createBody({ ...options, playerBuilt: true });
  world.physics.bodies.push(body);
  world.builtCount += 1;
  return body;
}

export function spawnBeam(world, x1, y1, x2, y2, thickness = 14) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length < 30) return null;
  const clamped = Math.min(length, 280);
  const angle = Math.atan2(dy, dx);
  const cx = x1 + (dx / length) * (clamped / 2);
  const cy = y1 + (dy / length) * (clamped / 2);
  const beam = spawnBody(world, {
    shape: 'box', x: cx, y: cy, w: clamped, h: thickness, angle,
    material: 'wood', kind: 'beam',
  });
  // Pin each end to whatever it touches — including static terrain, so a
  // beam can anchor to a cliff edge or the ground (the Bridge challenge
  // depends on this: without it a bridge had nothing to hang from).
  for (const end of [{ x: x1, y: y1 }, { x: x2, y: y2 }]) {
    const other = bodyAtIncludingStatic(world, end.x, end.y, 30, beam);
    if (other && other !== beam) {
      const local = localOf(other, end.x, end.y);
      const beamLocal = localOf(beam, end.x, end.y);
      world.physics.joints.push(createJoint({
        a: beam, ax: beamLocal.x, ay: beamLocal.y,
        b: other, bx: local.x, by: local.y,
        rest: 0, kind: 'pin', breakForce: BEAM_BREAK,
      }));
    }
  }
  return beam;
}

export function spawnBlock(world, x, y, angle = 0) {
  return spawnBody(world, {
    shape: 'box', x, y, w: 46, h: 46, angle,
    material: 'crate', kind: 'block',
  });
}

export function spawnBall(world, x, y) {
  return spawnBody(world, {
    shape: 'circle', x, y, r: 20,
    material: 'rubber', kind: 'ball', restitution: 0.55,
    color: world.random.pick(['#e2574c', '#4c9be2', '#57b25e', '#e0a32e', '#9b6bd3']),
  });
}

export function spawnWheel(world, x, y) {
  return spawnBody(world, {
    shape: 'circle', x, y, r: 24,
    material: 'rubber', kind: 'wheel', friction: 0.95, restitution: 0.25,
  });
}

export function spawnRope(world, x1, y1, x2, y2) {
  const a = bodyAt(world, x1, y1, 30);
  const b = bodyAt(world, x2, y2, 30);
  const rest = Math.hypot(x2 - x1, y2 - y1);
  if (rest < 20) return null;
  const joint = createJoint({
    a, ax: a ? localOf(a, x1, y1).x : x1, ay: a ? localOf(a, x1, y1).y : y1,
    b, bx: b ? localOf(b, x2, y2).x : x2, by: b ? localOf(b, x2, y2).y : y2,
    rest, kind: 'rope', breakForce: ROPE_BREAK,
  });
  world.physics.joints.push(joint);
  world.builtCount += 1;
  return joint;
}

/** A heavy steel ball hung from a fixed point above the click, ready to swing. */
export function spawnWrecker(world, x, y) {
  const anchorY = 40;
  const ball = spawnBody(world, {
    shape: 'circle', x, y: Math.max(y, anchorY + 90), r: 26,
    material: 'steel', kind: 'wrecker', density: 3.2, restitution: 0.1,
  });
  world.physics.joints.push(createJoint({
    a: null, ax: x, ay: anchorY,
    b: ball, bx: 0, by: 0,
    rest: ball.y - anchorY, kind: 'rope', breakForce: 30000,
  }));
  return ball;
}

export function eraseAt(world, x, y) {
  const body = bodyAt(world, x, y, 30);
  if (!body || !body.playerBuilt) return false;
  removeBody(world.physics, body);
  return true;
}

// ---- scoring and goals ----

function burst(world, x, y, count, color) {
  for (let i = 0; i < count; i += 1) {
    const angle = world.random.next() * Math.PI * 2;
    const speed = world.random.range(40, 260);
    world.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      life: world.random.range(0.4, 0.9),
      maxLife: 0.9,
      size: world.random.range(2, 5),
      color,
    });
  }
}

function addScore(world, points, message) {
  world.score += points;
  if (world.score > world.best) world.best = world.score;
  world.message = message;
  world.messageTime = 2.5;
  return EVENT_SCORE;
}

function checkGoals(world) {
  let events = EVENT_NONE;
  // Tower: the highest top edge of any player-built piece.
  if (world.challenge === 'tower' || world.challenge === 'free') {
    let top = GROUND_Y;
    for (const body of world.physics.bodies) {
      if (!body.playerBuilt || body.removed) continue;
      const extent = body.shape === 'circle' ? body.r : Math.hypot(body.w, body.h) / 2;
      top = Math.min(top, body.y - extent * 0.7);
    }
    const height = Math.max(0, GROUND_Y - top);
    if (height > world.towerBest) {
      const prevPoints = Math.floor(world.towerBest / 20);
      world.towerBest = height;
      const points = Math.floor(height / 20);
      if (points > prevPoints && world.challenge === 'tower') {
        // Milestone points as the tower climbs.
        events |= addScore(world, 5, `Tower ${Math.round(height)}px high! +5`);
      }
    }
    if (world.challenge === 'tower' && !world.towerDone && top <= TOWER_LINE_Y) {
      world.towerDone = true;
      events |= addScore(world, 100, 'TOWER REACHED THE LINE! +100');
      events |= EVENT_TOWER_DONE;
    }
  }
  // Knockdown: starred crates that fell off the platform.
  if (world.challenge === 'knockdown' || world.challenge === 'free') {
    for (const target of world.targets) {
      if (target.knocked || target.removed) continue;
      const offPlatform = target.y > TARGET_PLATFORM.y + 90
        || target.x < TARGET_PLATFORM.x - 40
        || target.x > TARGET_PLATFORM.x + TARGET_PLATFORM.w + 40;
      if (offPlatform) {
        target.knocked = true;
        world.knocked += 1;
        burst(world, target.x, target.y, 18, '#e88a7d');
        events |= addScore(world, 25, `Target down! ${world.knocked}/5 +25`);
        if (world.challenge === 'knockdown' && world.knocked >= world.targets.length && !world.knockDone) {
          world.knockDone = true;
          events |= addScore(world, 100, 'ALL TARGETS DOWN! +100');
          events |= EVENT_KNOCK_DONE;
        }
      }
    }
  }
  // Bridge: the rover's chassis crossing onto the right cliff.
  if (!world.bridgeDone && world.rover && world.rover.chassis.x > GAP_RIGHT + 60 && world.rover.chassis.y < GROUND_Y) {
    world.bridgeDone = true;
    burst(world, world.rover.chassis.x, world.rover.chassis.y, 26, '#ffd34d');
    events |= addScore(world, 150, 'ROVER CROSSED THE GAP! +150');
    events |= EVENT_BRIDGE_DONE;
  }
  return events;
}

/** One fixed step of the game: drive the rover, run physics, score, particles. */
export function stepWorld(world, dt) {
  if (world.paused) return EVENT_NONE;
  const rover = world.rover;
  if (rover) {
    // The rover's engine pushes the chassis forward when its wheels have
    // traction (near the ground). The wheels are spun up to the chassis
    // speed BEFORE the physics step, so the contact solver sees them
    // already rolling and does not brake the drive away as slip.
    const onGround = rover.wheelA.y > 625 || rover.wheelB.y > 625;
    if (world.driving && onGround) {
      rover.chassis.vx = Math.min(rover.chassis.vx + 350 * dt, 200);
    }
    for (const wheel of [rover.wheelA, rover.wheelB]) {
      wheel.angVel = rover.chassis.vx / Math.max(wheel.r, 1);
    }
  }
  const jointsBefore = world.physics.joints.length;
  stepPhysics(world.physics, dt);
  if (rover) {
    // Keep the wheels rolling at the speed they actually travel.
    for (const wheel of [rover.wheelA, rover.wheelB]) {
      wheel.angVel = wheel.vx / Math.max(wheel.r, 1);
    }
  }
  if (world.physics.joints.length < jointsBefore) {
    world.brokenCount += jointsBefore - world.physics.joints.length;
  }
  // Dust where hard contacts happened.
  for (const contact of world.physics.contacts) {
    if (contact.hard && contact.hard > 0.45) {
      burst(world, contact.x, contact.y, 3, '#c9b18a');
    }
  }
  // Particles drift and fade.
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 500 * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  // Clouds drift.
  for (const cloud of world.clouds) {
    cloud.x += cloud.speed * dt;
    if (cloud.x > WORLD_W + 90) cloud.x = -90;
  }
  if (world.messageTime > 0) world.messageTime -= dt;
  return checkGoals(world);
}

export function cycleGravity(world) {
  world.gravityIndex = (world.gravityIndex + 1) % GRAVITIES.length;
  world.physics.gravity = GRAVITIES[world.gravityIndex].value;
  world.message = `Gravity: ${GRAVITIES[world.gravityIndex].name}`;
  world.messageTime = 1.6;
}

export function gravityName(world) {
  return GRAVITIES[world.gravityIndex].name;
}

export function challengeInfo(world) {
  return CHALLENGES.find((c) => c.id === world.challenge) ?? CHALLENGES[0];
}
