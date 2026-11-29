// GRAVITAS physics: a small hand-rolled rigid-body engine. Circles and
// boxes only, gravity, SAT collisions with impulse + friction, and distance
// joints (pins, ropes, springs) that carry a measured load and snap when it
// gets too big. No library, no network: this file is the whole engine.
import { GRAVITY_EARTH } from './config.js';

let nextBodyId = 1;

/** Make one body. shape is 'box' (w, h) or 'circle' (r). Static bodies never move. */
export function createBody(options) {
  const material = options.material ?? 'wood';
  const density = options.density ?? 1;
  let mass;
  let inertia;
  if (options.shape === 'circle') {
    mass = density * Math.PI * options.r * options.r * 0.001;
    inertia = (mass * options.r * options.r) / 2;
  } else {
    mass = density * options.w * options.h * 0.001;
    inertia = (mass * (options.w * options.w + options.h * options.h)) / 12;
  }
  const body = {
    id: nextBodyId++,
    shape: options.shape,
    w: options.w ?? 0,
    h: options.h ?? 0,
    r: options.r ?? 0,
    x: options.x,
    y: options.y,
    vx: 0,
    vy: 0,
    angle: options.angle ?? 0,
    angVel: 0,
    mass,
    invMass: options.static ? 0 : 1 / mass,
    inertia,
    invInertia: options.static ? 0 : 1 / inertia,
    static: !!options.static,
    material,
    kind: options.kind ?? 'block',
    restitution: options.restitution ?? 0.12,
    friction: options.friction ?? 0.6,
    color: options.color ?? null,
    playerBuilt: !!options.playerBuilt,
    target: !!options.target,
    motor: 0, // wheel drive torque, applied by the world each step
    removed: false,
    // How hard this body was hit recently (0..1); render.js flashes it.
    impact: 0,
    // Seconds spent nearly still; the world uses it to calm jitter.
    restTime: 0,
  };
  return body;
}

/** A distance joint between two anchor points. Either end may be a fixed world point. */
export function createJoint(options) {
  return {
    a: options.a ?? null, // body or null for a fixed point
    ax: options.ax ?? 0, // local offset on a (or world x when a is null)
    ay: options.ay ?? 0,
    b: options.b ?? null,
    bx: options.bx ?? 0,
    by: options.by ?? 0,
    rest: options.rest,
    kind: options.kind ?? 'pin', // 'pin' | 'rope' | 'spring' | 'mouse'
    breakForce: options.breakForce ?? Infinity,
    stiffness: options.stiffness ?? 1,
    stress: 0, // 0..1 of breakForce, for the renderer
    dead: false,
  };
}

export function createPhysics() {
  return {
    bodies: [],
    joints: [],
    gravity: GRAVITY_EARTH,
    // Contacts found this step, kept for the world to read impacts from.
    contacts: [],
  };
}

function rotate(x, y, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: x * c - y * s, y: x * s + y * c };
}

function worldPoint(body, lx, ly) {
  if (!body) return { x: lx, y: ly };
  const p = rotate(lx, ly, body.angle);
  return { x: body.x + p.x, y: body.y + p.y };
}

function bodyPointVelocity(body, wx, wy) {
  if (!body || body.static) return { x: 0, y: 0 };
  const rx = wx - body.x;
  const ry = wy - body.y;
  return { x: body.vx - body.angVel * ry, y: body.vy + body.angVel * rx };
}

function applyImpulse(body, wx, wy, ix, iy) {
  if (!body || body.static) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = wx - body.x;
  const ry = wy - body.y;
  body.angVel += body.invInertia * (rx * iy - ry * ix);
}

// ---- collision detection ----

function boxCorners(body) {
  const hw = body.w / 2;
  const hh = body.h / 2;
  return [
    rotate(-hw, -hh, body.angle),
    rotate(hw, -hh, body.angle),
    rotate(hw, hh, body.angle),
    rotate(-hw, hh, body.angle),
  ].map((p) => ({ x: body.x + p.x, y: body.y + p.y }));
}

function boxAxes(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return [
    { x: c, y: s },
    { x: -s, y: c },
  ];
}

function projectBox(body, axis) {
  const corners = boxCorners(body);
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const d = p.x * axis.x + p.y * axis.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function projectCircle(body, axis) {
  const d = body.x * axis.x + body.y * axis.y;
  return { min: d - body.r, max: d + body.r };
}

function pointInBox(px, py, body) {
  const local = rotate(px - body.x, py - body.y, -body.angle);
  return Math.abs(local.x) <= body.w / 2 + 0.5 && Math.abs(local.y) <= body.h / 2 + 0.5;
}

function closestPointOnBox(cx, cy, body) {
  const local = rotate(cx - body.x, cy - body.y, -body.angle);
  const clamped = {
    x: Math.max(-body.w / 2, Math.min(body.w / 2, local.x)),
    y: Math.max(-body.h / 2, Math.min(body.h / 2, local.y)),
  };
  const world = rotate(clamped.x, clamped.y, body.angle);
  return { x: body.x + world.x, y: body.y + world.y };
}

/**
 * Find contacts between two bodies. Returns an array of {x, y, nx, ny,
 * depth} with the normal pointing from a into b, or [] when separated.
 */
function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const minDist = a.r + b.r;
    if (dist >= minDist || dist === 0) return [];
    const nx = dx / dist;
    const ny = dy / dist;
    return [{ x: a.x + nx * a.r, y: a.y + ny * a.r, nx, ny, depth: minDist - dist }];
  }
  if (a.shape === 'circle' && b.shape === 'box') {
    return collideCircleBox(a, b).map((c) => ({ ...c, nx: -c.nx, ny: -c.ny }));
  }
  if (a.shape === 'box' && b.shape === 'circle') {
    return collideCircleBox(b, a);
  }
  return collideBoxBox(a, b);
}

function collideCircleBox(circle, box) {
  const closest = closestPointOnBox(circle.x, circle.y, box);
  const dx = circle.x - closest.x;
  const dy = circle.y - closest.y;
  const distSq = dx * dx + dy * dy;
  if (distSq >= circle.r * circle.r) return [];
  // Centre inside the box: push out along the smallest penetration axis.
  if (distSq < 0.0001) {
    const local = rotate(circle.x - box.x, circle.y - box.y, -box.angle);
    const px = box.w / 2 - Math.abs(local.x);
    const py = box.h / 2 - Math.abs(local.y);
    if (px < py) {
      const sign = local.x >= 0 ? 1 : -1;
      const n = rotate(sign, 0, box.angle);
      return [{ x: closest.x, y: closest.y, nx: n.x, ny: n.y, depth: px + circle.r }];
    }
    const sign = local.y >= 0 ? 1 : -1;
    const n = rotate(0, sign, box.angle);
    return [{ x: closest.x, y: closest.y, nx: n.x, ny: n.y, depth: py + circle.r }];
  }
  const dist = Math.sqrt(distSq);
  return [{
    x: closest.x,
    y: closest.y,
    nx: dx / dist,
    ny: dy / dist,
    depth: circle.r - dist,
  }];
}

function collideBoxBox(a, b) {
  const axes = [...boxAxes(a), ...boxAxes(b)];
  let minOverlap = Infinity;
  let minAxis = null;
  for (const axis of axes) {
    const pa = projectBox(a, axis);
    const pb = projectBox(b, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return [];
    if (overlap < minOverlap) {
      minOverlap = overlap;
      minAxis = axis;
    }
  }
  // Face the normal from a toward b.
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx * minAxis.x + dy * minAxis.y < 0) minAxis = { x: -minAxis.x, y: -minAxis.y };
  // Contact points: vertices of each box that lie inside the other.
  const points = [];
  for (const p of boxCorners(a)) if (pointInBox(p.x, p.y, b)) points.push(p);
  for (const p of boxCorners(b)) if (pointInBox(p.x, p.y, a)) points.push(p);
  if (points.length === 0) {
    points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  // Keep at most the two farthest-apart points, for a stable stack.
  let kept = points;
  if (points.length > 2) {
    let bestPair = [points[0], points[1]];
    let bestDist = -1;
    for (let i = 0; i < points.length; i += 1) {
      for (let j = i + 1; j < points.length; j += 1) {
        const d = (points[i].x - points[j].x) ** 2 + (points[i].y - points[j].y) ** 2;
        if (d > bestDist) {
          bestDist = d;
          bestPair = [points[i], points[j]];
        }
      }
    }
    kept = bestPair;
  }
  return kept.map((p) => ({ x: p.x, y: p.y, nx: minAxis.x, ny: minAxis.y, depth: minOverlap }));
}

// ---- solver ----

function solveContact(contact, a, b) {
  const { x, y, nx, ny } = contact;
  const va = bodyPointVelocity(a, x, y);
  const vb = bodyPointVelocity(b, x, y);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const vn = rvx * nx + rvy * ny;
  const restitution = Math.min(a.restitution, b.restitution);
  const invMassSum = a.invMass + b.invMass;
  if (invMassSum === 0) return;
  // Normal impulse (restitution only when the hit is fast enough to bounce).
  const bounce = vn < -60 ? restitution : 0;
  let jn = -(vn * (1 + bounce)) / invMassSum;
  // Angular part: recompute with the rotational terms included.
  const ra = { x: x - a.x, y: y - a.y };
  const rb = { x: x - b.x, y: y - b.y };
  const rnA = ra.x * ny - ra.y * nx;
  const rnB = rb.x * ny - rb.y * nx;
  const denom = invMassSum + a.invInertia * rnA * rnA + b.invInertia * rnB * rnB;
  if (denom > 0) jn = (-(vn * (1 + bounce))) / denom;
  if (jn <= 0 && vn > -1) {
    // Resting contact: still apply friction below.
    jn = 0;
  }
  if (jn > 0) {
    applyImpulse(a, x, y, -nx * jn, -ny * jn);
    applyImpulse(b, x, y, nx * jn, ny * jn);
  }
  // Friction impulse, capped by Coulomb's law.
  const tx = -ny;
  const ty = nx;
  const vt = rvx * tx + rvy * ty;
  const rtA = ra.x * ty - ra.y * tx;
  const rtB = rb.x * ty - rb.y * tx;
  const denomT = invMassSum + a.invInertia * rtA * rtA + b.invInertia * rtB * rtB;
  if (denomT > 0) {
    let jt = -vt / denomT;
    const mu = Math.sqrt(a.friction * b.friction);
    const maxFriction = mu * Math.max(jn, 0.001);
    jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
    applyImpulse(a, x, y, -tx * jt, -ty * jt);
    applyImpulse(b, x, y, tx * jt, ty * jt);
  }
}

function correctPosition(contact, a, b) {
  const percent = 0.45;
  const slop = 0.5;
  const invMassSum = a.invMass + b.invMass;
  if (invMassSum === 0) return;
  const correction = (Math.max(contact.depth - slop, 0) / invMassSum) * percent;
  const cx = contact.nx * correction;
  const cy = contact.ny * correction;
  if (!a.static) {
    a.x -= cx * a.invMass;
    a.y -= cy * a.invMass;
  }
  if (!b.static) {
    b.x += cx * b.invMass;
    b.y += cy * b.invMass;
  }
}

function solveJoint(joint, dt) {
  const pa = worldPoint(joint.a, joint.ax, joint.ay);
  const pb = worldPoint(joint.b, joint.bx, joint.by);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.0001) return;
  // Ropes only pull when taut; pins and springs always pull.
  if (joint.kind === 'rope' && dist <= joint.rest) {
    joint.stress = 0;
    return;
  }
  const nx = dx / dist;
  const ny = dy / dist;
  const error = dist - joint.rest;
  // Sequential impulse: correct the relative velocity along the line, with a
  // Baumgarte bias that closes the positional error over a few substeps.
  // (A purely positional impulse, re-applied while the positions have not
  // moved yet, feeds energy into the system instead of converging.)
  const va = bodyPointVelocity(joint.a, pa.x, pa.y);
  const vb = bodyPointVelocity(joint.b, pb.x, pb.y);
  const relVel = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
  const ra = { x: pa.x - (joint.a ? joint.a.x : pa.x), y: pa.y - (joint.a ? joint.a.y : pa.y) };
  const rb = { x: pb.x - (joint.b ? joint.b.x : pb.x), y: pb.y - (joint.b ? joint.b.y : pb.y) };
  const rnA = ra.x * ny - ra.y * nx;
  const rnB = rb.x * ny - rb.y * nx;
  const invMass = (joint.a ? joint.a.invMass : 0) + (joint.a ? joint.a.invInertia * rnA * rnA : 0)
    + (joint.b ? joint.b.invMass : 0) + (joint.b ? joint.b.invInertia * rnB * rnB : 0);
  if (invMass === 0) return;
  const bias = (0.15 / dt) * error;
  let lambda = -(relVel + bias) / invMass;
  const stiffness = joint.kind === 'spring' ? 0.25 : joint.kind === 'mouse' ? 0.35 : 1;
  // Measure the load so the joint can snap and the renderer can show strain.
  const force = Math.abs(lambda) / Math.max(dt, 0.0001);
  joint.stress = joint.breakForce === Infinity ? 0 : Math.min(1, force / joint.breakForce);
  if (joint.breakForce !== Infinity && force > joint.breakForce) {
    joint.dead = true;
    return;
  }
  lambda *= stiffness;
  applyImpulse(joint.a, pa.x, pa.y, -nx * lambda, -ny * lambda);
  applyImpulse(joint.b, pb.x, pb.y, nx * lambda, ny * lambda);
}

/** Advance the simulation by dt seconds (called with the fixed step). */
export function stepPhysics(physics, dt) {
  const sub = 2;
  const h = dt / sub;
  for (let s = 0; s < sub; s += 1) {
    for (const body of physics.bodies) {
      if (body.static || body.removed) continue;
      body.vy += physics.gravity * h;
      // Wheel motors spin their wheels; the ground does the rest.
      if (body.motor !== 0) body.angVel += body.motor * h * 0.02;
      // Gentle damping keeps tall stacks from jittering forever.
      const damp = Math.pow(0.995, h * 60);
      body.vx *= damp;
      body.vy *= damp;
      body.angVel *= Math.pow(0.985, h * 60);
      body.x += body.vx * h;
      body.y += body.vy * h;
      body.angle += body.angVel * h;
      const speed = Math.hypot(body.vx, body.vy);
      body.restTime = speed < 6 && Math.abs(body.angVel) < 0.1 ? body.restTime + h : 0;
      if (body.restTime > 1.5) {
        body.vx *= 0.9;
        body.vy *= 0.9;
        body.angVel *= 0.9;
      }
      body.impact = Math.max(0, body.impact - h * 2);
    }
    // Joints first, so ropes hold before contacts push apart.
    for (let i = 0; i < 6; i += 1) {
      for (const joint of physics.joints) {
        if (!joint.dead) solveJoint(joint, h);
      }
    }
    physics.joints = physics.joints.filter((j) => !j.dead);
    // Contacts.
    physics.contacts = [];
    const bodies = physics.bodies;
    for (let i = 0; i < bodies.length; i += 1) {
      const a = bodies[i];
      if (a.removed) continue;
      for (let j = i + 1; j < bodies.length; j += 1) {
        const b = bodies[j];
        if (b.removed || (a.static && b.static)) continue;
        // Cheap broad phase: bounding circles.
        const ra = a.shape === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
        const rb = b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
        const contacts = collide(a, b);
        for (const c of contacts) {
          c.a = a;
          c.b = b;
          physics.contacts.push(c);
        }
      }
    }
    for (let i = 0; i < 8; i += 1) {
      for (const contact of physics.contacts) solveContact(contact, contact.a, contact.b);
    }
    for (const contact of physics.contacts) correctPosition(contact, contact.a, contact.b);
    // Record hard hits for particles and flash.
    for (const contact of physics.contacts) {
      if (contact.depth > 2.5) {
        const va = bodyPointVelocity(contact.a, contact.x, contact.y);
        const vb = bodyPointVelocity(contact.b, contact.x, contact.y);
        const speed = Math.hypot(vb.x - va.x, vb.y - va.y);
        if (speed > 160) {
          const hit = Math.min(1, (speed - 160) / 500);
          if (contact.a && !contact.a.static) contact.a.impact = Math.max(contact.a.impact, hit);
          if (contact.b && !contact.b.static) contact.b.impact = Math.max(contact.b.impact, hit);
          contact.hard = hit;
        }
      }
    }
  }
}

/** Remove a body and every joint attached to it. */
export function removeBody(physics, body) {
  body.removed = true;
  physics.bodies = physics.bodies.filter((b) => b !== body);
  physics.joints = physics.joints.filter((j) => j.a !== body && j.b !== body);
}
