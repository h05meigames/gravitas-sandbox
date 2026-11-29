// GRAVITAS terrain and spawners: the static ground the player builds on,
// the crane with its wrecking ball, the rover for the Bridge challenge,
// and the factory functions every tool and challenge uses to spawn parts.

import { makeBody, makeJoint, toLocal } from './physics.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const GROUND_Y = 660;

// The static terrain: ground slabs, a cliff ledge on the left, a high
// platform for Knockdown, and the two cliffs that frame the Bridge gap.
export function buildTerrain(world) {
  const statics = [];
  const add = (x, y, w, h, color, kind) => {
    const b = makeBody({ shape: 'box', x, y, w, h, static: true, color, kind: kind || 'terrain', friction: 0.9 });
    world.add(b);
    statics.push(b);
    return b;
  };
  // Main ground, split in two so the Bridge gap is a real hole.
  add(310, GROUND_Y + 30, 620, 60, '#5d4a33', 'ground');
  add(1070, GROUND_Y + 30, 420, 60, '#5d4a33', 'ground');
  // Left cliff ledge (Tower base sits on the flat at its foot).
  add(120, 560, 180, 24, '#6e5844', 'ledge');
  add(30, 610, 60, 100, '#6e5844', 'cliff');
  // High platform holding the star crates (Knockdown).
  add(1010, 470, 260, 22, '#7a5c38', 'platform');
  add(1140, 560, 22, 160, '#7a5c38', 'post');
  // Bridge gap: the two ground slabs end at x=620 and x=860, leaving a
  // 240 px hole. Nothing blocks the gap at ground level, so the rover
  // can drive straight across a deck the player builds.
  return statics;
}

// The crane: a static gantry across the top-left, with a wrecking ball
// hanging from a rope joint at its tip. The player grabs and swings it.
export function buildCrane(world) {
  const gantry = makeBody({ shape: 'box', x: 300, y: 46, w: 420, h: 26, static: true, color: '#8a6d3b', kind: 'crane' });
  world.add(gantry);
  const leg = makeBody({ shape: 'box', x: 120, y: 120, w: 24, h: 130, static: true, color: '#8a6d3b', kind: 'crane' });
  world.add(leg);
  const ball = makeBody({
    shape: 'circle', x: 470, y: 300, r: 26, density: 3,
    color: '#3c3f45', kind: 'wrecking', restitution: 0.2, friction: 0.4,
  });
  world.add(ball);
  const rope = makeJoint(null, ball, 480, 58, 0, 0, 'rope', { rest: 245, stiff: 0.9, breakForce: 9000 });
  world.addJoint(rope);
  return { gantry, leg, ball, rope, tipX: 480, tipY: 58 };
}

export function spawnBlock(world, x, y, w, h, color) {
  const b = makeBody({ shape: 'box', x, y, w: w || 56, h: h || 56, color: color || '#c98f4e', kind: 'block' });
  world.add(b);
  return b;
}

export function spawnBall(world, x, y, r, color) {
  const b = makeBody({ shape: 'circle', x, y, r: r || 22, color: color || '#d94f3d', kind: 'ball', restitution: 0.45 });
  world.add(b);
  return b;
}

export function spawnWheel(world, x, y, r) {
  const b = makeBody({ shape: 'circle', x, y, r: r || 26, density: 1.6, color: '#2e2f33', kind: 'wheel', friction: 0.9, restitution: 0.1 });
  world.add(b);
  return b;
}

// A beam dragged from (x1,y1) to (x2,y2): a long thin box. Its ends are
// pinned to whatever they touch (terrain, a body, or thin air, where the
// pin anchors to a fixed world point) so beams become real structure.
export function spawnBeam(world, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length < 24) return null;
  const beam = makeBody({
    shape: 'box', x: (x1 + x2) / 2, y: (y1 + y2) / 2,
    w: length, h: 14, angle: Math.atan2(dy, dx),
    color: '#b07a3e', kind: 'beam', friction: 0.7,
  });
  world.add(beam);
  const half = length / 2;
  for (const [sx, sy, lx] of [[x1, y1, -half], [x2, y2, half]]) {
    const anchor = findAnchor(world, beam, sx, sy);
    if (anchor.body) {
      const local = toLocal(anchor.body, sx, sy);
      world.addJoint(makeJoint(beam, anchor.body, lx, 0, local.x, local.y, 'pin', { stiff: 0.9, breakForce: 6000 }));
    } else {
      world.addJoint(makeJoint(beam, null, lx, 0, sx, sy, 'pin', { stiff: 0.9, breakForce: 6000 }));
    }
  }
  return beam;
}

function findAnchor(world, self, x, y) {
  // Prefer a static body (terrain) within reach: a beam end at the edge
  // of a cliff must hold fast. Otherwise take a dynamic body the end
  // actually touches, so beams can pin to each other and form trusses.
  let bestStatic = null;
  let bestStaticD = 46;
  let bestDynamic = null;
  let bestDynamicD = 18;
  for (const b of world.bodies) {
    if (b === self || b.dead) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (b.static) {
      if (d < bestStaticD) {
        bestStaticD = d;
        bestStatic = b;
      }
    } else {
      const reach = (b.shape === 'circle' ? b.r : Math.max(b.w, b.h) / 2) + 6;
      if (d < bestDynamicD && d < reach + 18) {
        bestDynamicD = d;
        bestDynamic = b;
      }
    }
  }
  return { body: bestStatic || bestDynamic };
}

// A rope between two points: clicks on bodies attach to them, clicks on
// empty space anchor to a fixed world point. Only pulls when taut.
export function spawnRope(world, x1, y1, x2, y2) {
  const a = bodyAt(world, x1, y1);
  const b = bodyAt(world, x2, y2);
  const rest = Math.hypot(x2 - x1, y2 - y1);
  if (rest < 20) return null;
  let j;
  if (a && b) {
    const la = toLocal(a, x1, y1);
    const lb = toLocal(b, x2, y2);
    j = makeJoint(a, b, la.x, la.y, lb.x, lb.y, 'rope', { rest, stiff: 0.85, breakForce: 1800 });
  } else if (a) {
    const la = toLocal(a, x1, y1);
    j = makeJoint(a, null, la.x, la.y, x2, y2, 'rope', { rest, stiff: 0.85, breakForce: 1800 });
  } else if (b) {
    const lb = toLocal(b, x2, y2);
    j = makeJoint(null, b, x1, y1, lb.x, lb.y, 'rope', { rest, stiff: 0.85, breakForce: 1800 });
  } else {
    return null;
  }
  world.addJoint(j);
  return j;
}

export function bodyAt(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of world.bodies) {
    if (b.dead || b.static) continue;
    const local = toLocal(b, x, y);
    let inside = false;
    let d = Infinity;
    if (b.shape === 'circle') {
      d = Math.hypot(local.x, local.y);
      inside = d <= b.r + 4;
    } else {
      inside = Math.abs(local.x) <= b.w / 2 + 4 && Math.abs(local.y) <= b.h / 2 + 4;
      d = Math.hypot(x - b.x, y - b.y);
    }
    if (inside && d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

// The rover: a chassis box on two driven wheels, held by pin joints at
// the wheel hubs. DRIVE spins the wheels; it is the Bridge challenge's
// vehicle and a toy in free play.
export function spawnRover(world, x, y) {
  const chassis = makeBody({ shape: 'box', x, y: y - 26, w: 96, h: 22, color: '#3f7d4e', kind: 'rover', density: 1.2 });
  world.add(chassis);
  const wheels = [];
  for (const ox of [-32, 32]) {
    const wheel = spawnWheel(world, x + ox, y, 24);
    wheel.kind = 'rover-wheel';
    const j = makeJoint(chassis, wheel, ox, 12, 0, 0, 'pin', { stiff: 1, breakForce: Infinity });
    world.addJoint(j);
    wheels.push(wheel);
  }
  return { chassis, wheels };
}
