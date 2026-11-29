// GRAVITAS renderer: draws the world on one canvas — sky, terrain, bodies
// with material texture, strained joints, particles, the build toolbar and
// the HUD. It reads state; it never changes it.
import {
  CHALLENGES,
  GAP_LEFT,
  GAP_RIGHT,
  GRAVITIES,
  GROUND_Y,
  MATERIALS,
  TARGET_PLATFORM,
  TOOLBAR_H,
  TOOLS,
  TOWER_LINE_Y,
  WORLD_H,
  WORLD_W,
} from './config.js';

const TOOL_W = 88;
const TOOL_GAP = 6;
const TOOL_X0 = 10;
const DRIVE_W = 104;
const CHAL_W = 86;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const state = {
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(window.innerWidth / WORLD_W, window.innerHeight / WORLD_H);
    state.dpr = dpr;
    state.scale = scale;
    state.offsetX = (window.innerWidth - WORLD_W * scale) / 2;
    state.offsetY = (window.innerHeight - WORLD_H * scale) / 2;
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
  }
  resize();
  window.addEventListener('resize', resize);
  return { ctx, state, resize };
}

/** Convert a client (mouse) point to world coordinates. */
export function toWorld(renderer, clientX, clientY) {
  const { scale, offsetX, offsetY } = renderer.state;
  return { x: (clientX - offsetX) / scale, y: (clientY - offsetY) / scale };
}

/** Toolbar button rectangles, in world coordinates. */
export function toolRects() {
  return TOOLS.map((tool, i) => ({
    tool,
    x: TOOL_X0 + i * (TOOL_W + TOOL_GAP),
    y: 8,
    w: TOOL_W,
    h: TOOLBAR_H - 16,
  }));
}

export function challengeRects() {
  const w = CHAL_W;
  const driveX = WORLD_W - 10 - DRIVE_W;
  const x0 = driveX - 10 - CHALLENGES.length * (w + TOOL_GAP) + TOOL_GAP;
  return CHALLENGES.map((challenge, i) => ({
    challenge,
    x: x0 + i * (w + TOOL_GAP),
    y: 8,
    w,
    h: TOOLBAR_H - 16,
  }));
}

export function driveRect() {
  return { x: WORLD_W - 10 - DRIVE_W, y: 8, w: DRIVE_W, h: TOOLBAR_H - 16 };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, world, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, '#7ec3ee');
  sky.addColorStop(0.55, '#bfe3f7');
  sky.addColorStop(1, '#f7e8c9');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Sun with a soft halo.
  const sunX = 1120;
  const sunY = 96;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 90);
  halo.addColorStop(0, 'rgba(255, 236, 160, 0.9)');
  halo.addColorStop(1, 'rgba(255, 236, 160, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 90, sunY - 90, 180, 180);
  ctx.fillStyle = '#ffdf6b';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
  ctx.fill();
  // Distant hills.
  ctx.fillStyle = '#a8c98f';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(220, 560, 480, GROUND_Y);
  ctx.quadraticCurveTo(760, 590, 1040, GROUND_Y);
  ctx.quadraticCurveTo(1180, 600, WORLD_W, GROUND_Y);
  ctx.lineTo(WORLD_W, WORLD_H);
  ctx.lineTo(0, WORLD_H);
  ctx.closePath();
  ctx.fill();
  // Clouds.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (const cloud of world.clouds) {
    const { x, y, scale } = cloud;
    ctx.beginPath();
    ctx.arc(x, y, 22 * scale, 0, Math.PI * 2);
    ctx.arc(x + 24 * scale, y - 8 * scale, 18 * scale, 0, Math.PI * 2);
    ctx.arc(x + 48 * scale, y, 20 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  void time;
}

function drawTerrain(ctx, world) {
  // Pit water at the bottom of the gap.
  const waterY = 686;
  ctx.fillStyle = '#4d9ecf';
  ctx.fillRect(GAP_LEFT, waterY, GAP_RIGHT - GAP_LEFT, WORLD_H - waterY);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const wx = GAP_LEFT + 20 + i * 48 + ((world.particles.length * 7 + i * 31) % 20);
    ctx.beginPath();
    ctx.moveTo(wx, waterY + 10 + i * 8);
    ctx.quadraticCurveTo(wx + 12, waterY + 6 + i * 8, wx + 24, waterY + 10 + i * 8);
    ctx.stroke();
  }
  // Cliffs: rock faces with grass tops.
  for (const [x0, x1] of [[0, GAP_LEFT], [GAP_RIGHT, WORLD_W]]) {
    ctx.fillStyle = '#8a6b4a';
    ctx.fillRect(x0, GROUND_Y, x1 - x0, WORLD_H - GROUND_Y);
    ctx.fillStyle = '#6d5439';
    for (let x = x0 + 14; x < x1; x += 46) {
      ctx.fillRect(x, GROUND_Y + 14 + ((x * 7) % 18), 10, 8);
    }
    ctx.fillStyle = '#69a84f';
    ctx.fillRect(x0, GROUND_Y - 6, x1 - x0, 10);
    ctx.fillStyle = '#4e7d38';
    ctx.fillRect(x0, GROUND_Y + 2, x1 - x0, 3);
  }
  // Tower goal line.
  ctx.save();
  ctx.strokeStyle = '#d9a514';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.moveTo(60, TOWER_LINE_Y);
  ctx.lineTo(WORLD_W - 60, TOWER_LINE_Y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#8a6d00';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TOWER LINE', 72, TOWER_LINE_Y - 10);
  // A little flag at the line's left end.
  ctx.strokeStyle = '#8a6d00';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(60, TOWER_LINE_Y);
  ctx.lineTo(60, TOWER_LINE_Y - 34);
  ctx.stroke();
  ctx.fillStyle = '#d9a514';
  ctx.beginPath();
  ctx.moveTo(60, TOWER_LINE_Y - 34);
  ctx.lineTo(88, TOWER_LINE_Y - 26);
  ctx.lineTo(60, TOWER_LINE_Y - 18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Knockdown platform label.
  ctx.fillStyle = '#5b6673';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KNOCK THEM ALL OFF', TARGET_PLATFORM.x + TARGET_PLATFORM.w / 2, TARGET_PLATFORM.y - 96);
  // Gap label.
  ctx.fillStyle = '#2f6d8f';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('BRIDGE THE GAP', (GAP_LEFT + GAP_RIGHT) / 2, GROUND_Y - 14);
}

function drawBody(ctx, body) {
  const mat = MATERIALS[body.material] ?? MATERIALS.wood;
  const fill = body.color ?? mat.fill;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  if (body.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, body.r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = mat.dark;
    ctx.stroke();
    if (body.kind === 'wheel' || body.kind === 'rover') {
      // Hub and spokes so spin is visible.
      ctx.fillStyle = mat.light;
      ctx.beginPath();
      ctx.arc(0, 0, body.r * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = mat.dark;
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * body.r * 0.9, Math.sin(a) * body.r * 0.9);
        ctx.stroke();
      }
    } else {
      // Shine so balls read as round.
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(-body.r * 0.35, -body.r * 0.4, body.r * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }
    if (body.kind === 'wrecker') {
      ctx.fillStyle = '#ffd34d';
      ctx.font = `bold ${Math.round(body.r * 0.9)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
    }
  } else {
    const w = body.w;
    const h = body.h;
    roundRect(ctx, -w / 2, -h / 2, w, h, 4);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = mat.dark;
    ctx.stroke();
    if (body.kind === 'beam') {
      // Wood grain along the beam.
      ctx.strokeStyle = mat.dark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 6, -h / 4);
      ctx.lineTo(w / 2 - 6, -h / 4);
      ctx.moveTo(-w / 2 + 6, h / 4);
      ctx.lineTo(w / 2 - 6, h / 4);
      ctx.stroke();
      ctx.fillStyle = mat.dark;
      ctx.beginPath();
      ctx.arc(-w / 2 + 7, 0, 2.5, 0, Math.PI * 2);
      ctx.arc(w / 2 - 7, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (body.kind === 'block' || body.kind === 'target') {
      // Crate cross-planks.
      ctx.strokeStyle = mat.dark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 3, -h / 2 + 3);
      ctx.lineTo(w / 2 - 3, h / 2 - 3);
      ctx.moveTo(w / 2 - 3, -h / 2 + 3);
      ctx.lineTo(-w / 2 + 3, h / 2 - 3);
      ctx.stroke();
      if (body.kind === 'target') {
        ctx.fillStyle = '#fff2d9';
        ctx.font = 'bold 22px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', 0, 1);
      }
    } else if (body.kind === 'rover') {
      ctx.fillStyle = '#fff2d9';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ROVER', 0, 1);
    } else if (body.kind === 'ground' || body.kind === 'wall' || body.kind === 'pit') {
      // Terrain bodies are drawn by drawTerrain; skip the box here.
    }
    // Impact flash: a white edge that fades with body.impact.
    if (body.impact > 0.05) {
      ctx.globalAlpha = body.impact * 0.7;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      roundRect(ctx, -w / 2, -h / 2, w, h, 4);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function drawJoints(ctx, world) {
  for (const joint of world.physics.joints) {
    if (joint.dead) continue;
    const a = joint.a ? { x: joint.a.x, y: joint.a.y } : { x: joint.ax, y: joint.ay };
    const b = joint.b ? { x: joint.b.x, y: joint.b.y } : { x: joint.bx, y: joint.by };
    // Resolve local anchors to world points.
    let pa = a;
    let pb = b;
    if (joint.a) {
      const c = Math.cos(joint.a.angle);
      const s = Math.sin(joint.a.angle);
      pa = { x: joint.a.x + joint.ax * c - joint.ay * s, y: joint.a.y + joint.ax * s + joint.ay * c };
    }
    if (joint.b) {
      const c = Math.cos(joint.b.angle);
      const s = Math.sin(joint.b.angle);
      pb = { x: joint.b.x + joint.bx * c - joint.by * s, y: joint.b.y + joint.bx * s + joint.by * c };
    }
    if (joint.kind === 'pin') {
      ctx.fillStyle = '#3c4654';
      ctx.beginPath();
      ctx.arc(pa.x, pa.y, 4, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    // Ropes and springs: strain colours them from brown to red.
    const strain = joint.stress ?? 0;
    const red = Math.round(120 + 135 * strain);
    const green = Math.round(90 - 60 * strain);
    ctx.strokeStyle = `rgb(${red}, ${green}, 40)`;
    ctx.lineWidth = joint.kind === 'rope' ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    if (joint.kind === 'rope') {
      // A slight sag between the ends.
      const mx = (pa.x + pb.x) / 2;
      const my = (pa.y + pb.y) / 2 + Math.min(18, Math.hypot(pb.x - pa.x, pb.y - pa.y) * 0.06);
      ctx.quadraticCurveTo(mx, my, pb.x, pb.y);
    } else {
      ctx.lineTo(pb.x, pb.y);
    }
    ctx.stroke();
    // Anchor bolts.
    ctx.fillStyle = '#3c4654';
    ctx.beginPath();
    ctx.arc(pa.x, pa.y, 3.5, 0, Math.PI * 2);
    ctx.arc(pb.x, pb.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.8;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, ghost) {
  if (!ghost) return;
  ctx.save();
  ctx.globalAlpha = 0.55;
  if (ghost.tool === 'beam') {
    const dx = ghost.x2 - ghost.x;
    const dy = ghost.y2 - ghost.y;
    const len = Math.hypot(dx, dy);
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = '#b07a3f';
    roundRect(ctx, 0, -7, Math.max(len, 4), 14, 4);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (ghost.tool === 'block') {
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(ghost.angle ?? 0);
    ctx.fillStyle = '#c98f4a';
    roundRect(ctx, -23, -23, 46, 46, 4);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (ghost.tool === 'ball' || ghost.tool === 'wheel' || ghost.tool === 'wrecker') {
    const r = ghost.tool === 'wrecker' ? 26 : ghost.tool === 'wheel' ? 24 : 20;
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, r, 0, Math.PI * 2);
    ctx.fillStyle = ghost.tool === 'wrecker' ? '#8d99a8' : '#4c9be2';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (ghost.tool === 'wrecker') {
      ctx.strokeStyle = '#8d99a8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ghost.x, 40);
      ctx.lineTo(ghost.x, ghost.y - r);
      ctx.stroke();
    }
  } else if (ghost.tool === 'rope') {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(ghost.x, ghost.y);
    ctx.lineTo(ghost.x2, ghost.y2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawToolbar(ctx, world, activeTool) {
  // Bar.
  ctx.fillStyle = 'rgba(20, 28, 40, 0.92)';
  ctx.fillRect(0, 0, WORLD_W, TOOLBAR_H);
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // Title sits above the tools? No: title is the first cell, tools follow.
  // Tools.
  for (const rect of toolRects()) {
    const active = rect.tool.id === activeTool;
    ctx.fillStyle = active ? '#ffd34d' : '#2c3a4e';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
    ctx.fill();
    ctx.strokeStyle = active ? '#8a6d00' : '#4a5a70';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = active ? '#221a00' : '#e8eef5';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(rect.tool.label, rect.x + rect.w / 2, rect.y + 22);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = active ? '#5c4d00' : '#9fb0c3';
    ctx.fillText(`[${rect.tool.key}] ${rect.tool.hint}`, rect.x + rect.w / 2, rect.y + 40, rect.w - 6);
  }
  // Challenge tabs.
  for (const rect of challengeRects()) {
    const active = rect.challenge.id === world.challenge;
    ctx.fillStyle = active ? '#57b25e' : '#2c3a4e';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
    ctx.fill();
    ctx.strokeStyle = active ? '#2f6d34' : '#4a5a70';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(rect.challenge.label, rect.x + rect.w / 2, rect.y + 30);
  }
  // Drive button (bridge).
  const drive = driveRect();
  ctx.fillStyle = world.driving ? '#e2574c' : '#2c7a3f';
  roundRect(ctx, drive.x, drive.y, drive.w, drive.h, 8);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(world.driving ? '■ STOP [D]' : '▶ DRIVE [D]', drive.x + drive.w / 2, drive.y + 30);
}

function drawHud(ctx, world) {
  const info = CHALLENGES.find((c) => c.id === world.challenge) ?? CHALLENGES[0];
  // Score panel, top-right under the toolbar.
  const px = WORLD_W - 258;
  const py = TOOLBAR_H + 10;
  ctx.fillStyle = 'rgba(20, 28, 40, 0.85)';
  roundRect(ctx, px, py, 248, 96, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`SCORE ${world.score}`, px + 14, py + 30);
  ctx.fillStyle = '#e8eef5';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`Best ${world.best}   •   Pieces ${world.builtCount}`, px + 14, py + 54);
  ctx.fillStyle = '#9fb0c3';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`${info.label}: ${info.blurb}`, px + 14, py + 78, 224);
  // Challenge progress line under the panel, on a dark pill so it reads on sky.
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  let progress = '';
  if (world.challenge === 'tower') {
    progress = world.towerDone ? '✓ Tower complete!' : `Tower height ${Math.round(world.towerBest)}px — line at ${GROUND_Y - TOWER_LINE_Y}px`;
  } else if (world.challenge === 'knockdown') {
    progress = `Targets down: ${world.knocked}/${world.targets.length}`;
  } else if (world.challenge === 'bridge') {
    progress = world.bridgeDone ? '✓ Rover crossed!' : 'Build a bridge, then press DRIVE';
  } else {
    progress = `Gravity: ${GRAVITIES[world.gravityIndex].name}  •  Joints broken: ${world.brokenCount}`;
  }
  const pw = ctx.measureText(progress).width;
  ctx.fillStyle = 'rgba(20, 28, 40, 0.75)';
  roundRect(ctx, WORLD_W - 10 - pw - 16, TOOLBAR_H + 108, pw + 32, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(progress, WORLD_W - 10, TOOLBAR_H + 127);
  ctx.textAlign = 'left';
  // Title + controls hint, bottom-left.
  ctx.fillStyle = 'rgba(20, 28, 40, 0.75)';
  roundRect(ctx, 10, WORLD_H - 66, 560, 56, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('GRAVITAS — physics sandbox', 22, WORLD_H - 40);
  ctx.fillStyle = '#c8d4e2';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Space pause  •  G gravity  •  R reset  •  C clear  •  drag beams, click to drop pieces', 22, WORLD_H - 20);
  // Centre message (score events, gravity changes).
  if (world.message && world.messageTime > 0) {
    ctx.globalAlpha = Math.min(1, world.messageTime);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(world.message).width;
    ctx.fillStyle = 'rgba(20, 28, 40, 0.85)';
    roundRect(ctx, WORLD_W / 2 - tw / 2 - 18, 84, tw + 36, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#ffd34d';
    ctx.fillText(world.message, WORLD_W / 2, 114);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }
  if (world.paused) {
    ctx.fillStyle = 'rgba(20, 28, 40, 0.55)';
    ctx.fillRect(0, TOOLBAR_H, WORLD_W, WORLD_H - TOOLBAR_H);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', WORLD_W / 2, WORLD_H / 2 - 10);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Press Space to keep building', WORLD_W / 2, WORLD_H / 2 + 24);
    ctx.textAlign = 'left';
  }
}

export function draw(renderer, world, ghost, time) {
  const { ctx, state } = renderer;
  const { dpr, scale, offsetX, offsetY } = state;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);
  drawSky(ctx, world, time);
  drawTerrain(ctx, world);
  for (const body of world.physics.bodies) {
    if (body.removed) continue;
    if (body.kind === 'ground' || body.kind === 'wall' || body.kind === 'pit' || body.kind === 'platform' || body.kind === 'post') {
      if (body.kind === 'platform' || body.kind === 'post') {
        ctx.save();
        ctx.translate(body.x, body.y);
        ctx.rotate(body.angle);
        ctx.fillStyle = MATERIALS.steel.fill;
        roundRect(ctx, -body.w / 2, -body.h / 2, body.w, body.h, 3);
        ctx.fill();
        ctx.strokeStyle = MATERIALS.steel.dark;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
      continue;
    }
    drawBody(ctx, body);
  }
  drawJoints(ctx, world);
  drawParticles(ctx, world);
  drawGhost(ctx, ghost);
  drawToolbar(ctx, world, ghost?.activeTool ?? 'beam');
  drawHud(ctx, world);
}
