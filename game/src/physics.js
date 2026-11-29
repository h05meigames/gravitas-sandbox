// GRAVITAS physics core: a small hand-rolled 2D rigid-body engine.
// Bodies are circles or boxes. Collisions use SAT, resolved with impulses
// plus Coulomb friction. Joints are position-based distance constraints:
// pins hold a point fixed, ropes only pull when they go taut, and both
// can snap when the tension gets too high. No libraries, no network.

export const TAU = Math.PI * 2;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function len(x, y) {
  return Math.sqrt(x * x + y * y);
}

let nextBodyId = 1;

export function makeBody(opts) {
  const b = {
    id: nextBodyId++,
    shape: opts.shape || 'box',
    x: opts.x || 0,
    y: opts.y || 0,
    vx: 0,
    vy: 0,
    angle: opts.angle || 0,
    angVel: 0,
    w: opts.w || 40,
    h: opts.h || 20,
    r: opts.r || 20,
    density: opts.density || 1,
    restitution: opts.restitution ?? 0.15,
    friction: opts.friction ?? 0.6,
    static: !!opts.static,
    color: opts.color || '#c98f4e',
    kind: opts.kind || 'part',
    label: opts.label || '',
    sleep: 0,
    dead: false,
  };
  if (b.static) {
    b.invMass = 0;
    b.invInertia = 0;
  } else if (b.shape === 'circle') {
    const m = Math.PI * b.r * b.r * b.density * 0.001;
    b.invMass = 1 / m;
    b.invInertia = 1 / (0.5 * m * b.r * b.r);
  } else {
    const m = b.w * b.h * b.density * 0.001;
    b.invMass = 1 / m;
    b.invInertia = 1 / ((m * (b.w * b.w + b.h * b.h)) / 12);
  }
  return b;
}

// Rotate a local point into world space around a body's centre.
export function toWorld(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

export function toLocal(body, wx, wy) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = wx - body.x;
  const dy = wy - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

export function boxCorners(body) {
  const hw = body.w / 2;
  const hh = body.h / 2;
  return [
    toWorld(body, -hw, -hh),
    toWorld(body, hw, -hh),
    toWorld(body, hw, hh),
    toWorld(body, -hw, hh),
  ];
}

function project(corners, ax, ay) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of corners) {
    const d = p.x * ax + p.y * ay;
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  return { lo, hi };
}

function deepestPoint(corners, nx, ny) {
  let best = corners[0];
  let bestD = best.x * nx + best.y * ny;
  for (const p of corners) {
    const d = p.x * nx + p.y * ny;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// Test two boxes with SAT. Returns {nx, ny, depth, px, py} or null.
export function collideBoxBox(a, b) {
  const ca = boxCorners(a);
  const cb = boxCorners(b);
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    axes.push({ x: c, y: s });
    axes.push({ x: -s, y: c });
  }
  let minOverlap = Infinity;
  let bestAxis = null;
  for (const ax of axes) {
    const pa = project(ca, ax.x, ax.y);
    const pb = project(cb, ax.x, ax.y);
    const overlap = Math.min(pa.hi, pb.hi) - Math.max(pa.lo, pb.lo);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = ax;
    }
  }
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const pa = deepestPoint(ca, nx, ny);
  const pb = deepestPoint(cb, -nx, -ny);
  return { nx, ny, depth: minOverlap, px: (pa.x + pb.x) / 2, py: (pa.y + pb.y) / 2 };
}

// Test a circle against a box. Returns a contact or null.
export function collideCircleBox(circle, box) {
  const local = toLocal(box, circle.x, circle.y);
  const hw = box.w / 2;
  const hh = box.h / 2;
  const cx = clamp(local.x, -hw, hw);
  const cy = clamp(local.y, -hh, hh);
  const dx = local.x - cx;
  const dy = local.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= circle.r * circle.r) return null;
  let nx;
  let ny;
  let depth;
  let px;
  let py;
  if (d2 > 1e-9) {
    const d = Math.sqrt(d2);
    const c = Math.cos(box.angle);
    const s = Math.sin(box.angle);
    nx = (dx / d) * c - (dy / d) * s;
    ny = (dx / d) * s + (dy / d) * c;
    depth = circle.r - d;
    const wp = toWorld(box, cx, cy);
    px = wp.x;
    py = wp.y;
  } else {
    // Centre inside the box: push out along the shallowest face.
    const ox = hw - Math.abs(local.x);
    const oy = hh - Math.abs(local.y);
    const c = Math.cos(box.angle);
    const s = Math.sin(box.angle);
    if (ox < oy) {
      const sx = local.x >= 0 ? 1 : -1;
      nx = sx * c;
      ny = sx * s;
      depth = circle.r + ox;
    } else {
      const sy = local.y >= 0 ? 1 : -1;
      nx = -sy * s;
      ny = sy * c;
      depth = circle.r + oy;
    }
    px = circle.x - nx * circle.r;
    py = circle.y - ny * circle.r;
  }
  return { nx, ny, depth, px, py };
}

export function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = len(dx, dy);
  const sum = a.r + b.r;
  if (d >= sum || d < 1e-9) return null;
  return { nx: dx / d, ny: dy / d, depth: sum - d, px: a.x + (dx / d) * a.r, py: a.y + (dy / d) * a.r };
}

export function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') {
    const c = collideCircleBox(a, b);
    return c ? { nx: -c.nx, ny: -c.ny, depth: c.depth, px: c.px, py: c.py } : null;
  }
  if (a.shape === 'box' && b.shape === 'circle') return collideCircleBox(b, a);
  return collideBoxBox(a, b);
}

function applyImpulse(body, ix, iy, px, py) {
  if (body.invMass === 0) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.angVel += body.invInertia * (rx * iy - ry * ix);
}

function pointVelocity(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return { x: body.vx - body.angVel * ry, y: body.vy + body.angVel * rx };
}

function resolveContact(a, b, c) {
  const va = pointVelocity(a, c.px, c.py);
  const vb = pointVelocity(b, c.px, c.py);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const vn = rvx * c.nx + rvy * c.ny;
  if (vn > 0) return;
  const rest = Math.max(a.restitution, b.restitution);
  const target = vn < -60 ? -vn * rest : 0;
  const rax = c.px - a.x;
  const ray = c.py - a.y;
  const rbx = c.px - b.x;
  const rby = c.py - b.y;
  const rnA = rax * c.ny - ray * c.nx;
  const rnB = rbx * c.ny - rby * c.nx;
  const kn = a.invMass + b.invMass + a.invInertia * rnA * rnA + b.invInertia * rnB * rnB;
  if (kn <= 0) return;
  const jn = (-(vn - target)) / kn;
  const ix = c.nx * jn;
  const iy = c.ny * jn;
  applyImpulse(a, -ix, -iy, c.px, c.py);
  applyImpulse(b, ix, iy, c.px, c.py);
  // Friction, applied after the normal impulse.
  const va2 = pointVelocity(a, c.px, c.py);
  const vb2 = pointVelocity(b, c.px, c.py);
  const tx = -c.ny;
  const ty = c.nx;
  const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
  const rtA = rax * ty - ray * tx;
  const rtB = rbx * ty - rby * tx;
  const kt = a.invMass + b.invMass + a.invInertia * rtA * rtA + b.invInertia * rtB * rtB;
  if (kt <= 0) return;
  const mu = Math.sqrt(a.friction * b.friction);
  let jt = -vt / kt;
  jt = clamp(jt, -jn * mu, jn * mu);
  applyImpulse(a, -tx * jt, -ty * jt, c.px, c.py);
  applyImpulse(b, tx * jt, ty * jt, c.px, c.py);
}

function positionalCorrection(a, b, c) {
  const total = a.invMass + b.invMass;
  if (total <= 0) return;
  const slop = 0.5;
  const corr = Math.max(c.depth - slop, 0) * 0.4;
  const shareA = (a.invMass / total) * corr;
  const shareB = (b.invMass / total) * corr;
  a.x -= c.nx * shareA;
  a.y -= c.ny * shareA;
  b.x += c.nx * shareB;
  b.y += c.ny * shareB;
}

// A joint between two bodies (or one body and a fixed world point).
// kind 'pin' holds the two anchor points together; kind 'rope' only
// pulls when the distance exceeds its rest length (a rope never pushes).
export function makeJoint(a, b, ax, ay, bx, by, kind, opts) {
  const o = opts || {};
  return {
    a,
    b,
    ax,
    ay,
    bx,
    by,
    kind: kind || 'pin',
    rest: o.rest ?? null,
    stiff: o.stiff ?? 0.8,
    breakForce: o.breakForce ?? Infinity,
    broken: false,
    tension: 0,
  };
}

export function jointWorldPoints(j) {
  const pa = j.a ? toWorld(j.a, j.ax, j.ay) : { x: j.ax, y: j.ay };
  const pb = j.b ? toWorld(j.b, j.bx, j.by) : { x: j.bx, y: j.by };
  return { pa, pb };
}

function solveJoint(j) {
  if (j.broken) return;
  const { pa, pb } = jointWorldPoints(j);
  let dx = pb.x - pa.x;
  let dy = pb.y - pa.y;
  const dist = len(dx, dy);
  const rest = j.rest === null ? 0 : j.rest;
  const err = dist - rest;
  if (j.kind === 'rope' && err <= 0) {
    j.tension = 0;
    return;
  }
  if (dist < 1e-6) return;
  dx /= dist;
  dy /= dist;
  const invA = j.a ? j.a.invMass : 0;
  const invB = j.b ? j.b.invMass : 0;
  const invIA = j.a ? j.a.invInertia : 0;
  const invIB = j.b ? j.b.invInertia : 0;
  j.tension = Math.abs(err) * 60;
  if (j.tension > j.breakForce) {
    j.broken = true;
    return;
  }
  // Positional correction applied at the anchor points, not just at the
  // centres: a pin must resist rotation too, or a beam pinned at both
  // ends would still spin around its middle and tear its pins out.
  const rax = pa.x - (j.a ? j.a.x : pa.x);
  const ray = pa.y - (j.a ? j.a.y : pa.y);
  const rbx = pb.x - (j.b ? j.b.x : pb.x);
  const rby = pb.y - (j.b ? j.b.y : pb.y);
  const rnA = rax * dy - ray * dx;
  const rnB = rbx * dy - rby * dx;
  const kn = invA + invB + invIA * rnA * rnA + invIB * rnB * rnB;
  if (kn <= 0) return;
  const lambda = (err * j.stiff) / kn;
  const cx = dx * lambda;
  const cy = dy * lambda;
  if (j.a) {
    j.a.x += cx * invA;
    j.a.y += cy * invA;
    j.a.angle += invIA * (rax * cy - ray * cx);
  }
  if (j.b) {
    j.b.x -= cx * invB;
    j.b.y -= cy * invB;
    j.b.angle -= invIB * (rbx * cy - rby * cx);
  }
  // Velocity level: a position-only joint lets a pinned body gather
  // speed while its position is held (gravity feeds it every step, and
  // anything resting on it sinks with it). Remove the relative velocity
  // at the anchors along the constraint, so the joint holds still.
  const p2 = jointWorldPoints(j);
  const va = j.a ? pointVelocity(j.a, p2.pa.x, p2.pa.y) : { x: 0, y: 0 };
  const vb = j.b ? pointVelocity(j.b, p2.pb.x, p2.pb.y) : { x: 0, y: 0 };
  const rvn = (vb.x - va.x) * dx + (vb.y - va.y) * dy;
  if (Math.abs(rvn) < 1e-9) return;
  const jimp = -rvn / kn;
  if (j.a) applyImpulse(j.a, -dx * jimp, -dy * jimp, p2.pa.x, p2.pa.y);
  if (j.b) applyImpulse(j.b, dx * jimp, dy * jimp, p2.pb.x, p2.pb.y);
}

export class World {
  constructor(gravity) {
    this.gravity = gravity ?? 980;
    this.bodies = [];
    this.joints = [];
    this.time = 0;
  }

  add(body) {
    this.bodies.push(body);
    return body;
  }

  addJoint(joint) {
    this.joints.push(joint);
    return joint;
  }

  removeBody(body) {
    body.dead = true;
    this.joints = this.joints.filter((j) => j.a !== body && j.b !== body);
  }

  step(dt) {
    const sub = 2;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      for (const b of this.bodies) {
        if (b.static || b.dead) continue;
        b.vy += this.gravity * h;
        b.vx *= 0.999;
        b.vy *= 0.999;
        b.angVel *= 0.995;
      }
      for (const b of this.bodies) {
        if (b.static || b.dead) continue;
        b.x += b.vx * h;
        b.y += b.vy * h;
        b.angle += b.angVel * h;
      }
      const contacts = [];
      const list = this.bodies;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (a.dead) continue;
        for (let k = i + 1; k < list.length; k++) {
          const b = list[k];
          if (b.dead) continue;
          if (a.static && b.static) continue;
          if (Math.abs(a.x - b.x) > 320 || Math.abs(a.y - b.y) > 320) continue;
          const c = collide(a, b);
          if (c) contacts.push([a, b, c]);
        }
      }
      for (let it = 0; it < 8; it++) {
        for (const [a, b, c] of contacts) resolveContact(a, b, c);
        for (const j of this.joints) solveJoint(j);
      }
      for (const [a, b, c] of contacts) positionalCorrection(a, b, c);
      for (const j of this.joints) solveJoint(j);
      // Safety net: nothing leaves the world.
      for (const b of this.bodies) {
        if (b.static || b.dead) continue;
        if (b.y > 1400) {
          b.y = 1400;
          b.vy = 0;
          b.vx *= 0.9;
        }
        if (b.x < -200) b.x = -200;
        if (b.x > 1500) b.x = 1500;
      }
    }
    this.bodies = this.bodies.filter((b) => !b.dead);
    this.joints = this.joints.filter((j) => !j.broken);
    this.time += dt;
  }
}
