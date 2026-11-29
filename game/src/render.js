// GRAVITAS renderer: everything the player sees, drawn on one canvas.
// Sky gradient, textured terrain, wooden beams, iron balls, rope sag,
// the gold tower line, the star crates, dust puffs on hard impacts, and
// the drag preview while a beam is being aimed.

import { TAU, toWorld, jointWorldPoints } from './physics.js';
import { GROUND_Y } from './world.js';
import { GOLD_LINE_Y, TOWER_ZONE, BRIDGE_GAP, PLATFORM } from './challenges.js';

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const particles = [];

  function burst(x, y, color, n) {
    for (let i = 0; i < (n || 8); i++) {
      const a = Math.random() * TAU;
      const sp = 40 + Math.random() * 120;
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.5 + Math.random() * 0.4, color });
    }
  }

  function drawBody(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    if (b.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, TAU);
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = shade(b.color, -40);
      ctx.stroke();
      // Hub + spoke so spin is visible.
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3, b.r * 0.22), 0, TAU);
      ctx.fillStyle = shade(b.color, -60);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(b.r * 0.85, 0);
      ctx.lineWidth = 3;
      ctx.strokeStyle = shade(b.color, 50);
      ctx.stroke();
      if (b.kind === 'wrecking') {
        ctx.beginPath();
        ctx.arc(-b.r * 0.3, -b.r * 0.3, b.r * 0.18, 0, TAU);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fill();
      }
    } else {
      const hw = b.w / 2;
      const hh = b.h / 2;
      ctx.fillStyle = b.color;
      ctx.fillRect(-hw, -hh, b.w, b.h);
      ctx.lineWidth = 2;
      ctx.strokeStyle = shade(b.color, -45);
      ctx.strokeRect(-hw, -hh, b.w, b.h);
      if (b.kind === 'beam') {
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-hw + 4, 0);
        ctx.lineTo(hw - 4, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-hw + 6, 0, 3, 0, TAU);
        ctx.arc(hw - 6, 0, 3, 0, TAU);
        ctx.fillStyle = '#2e2f33';
        ctx.fill();
      }
      if (b.kind === 'crate') {
        ctx.strokeStyle = '#7a5c10';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-hw, -hh);
        ctx.lineTo(hw, hh);
        ctx.moveTo(hw, -hh);
        ctx.lineTo(-hw, hh);
        ctx.stroke();
      }
      if (b.kind === 'terrain' || b.kind === 'ground' || b.kind === 'cliff' || b.kind === 'ledge' || b.kind === 'platform' || b.kind === 'post') {
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(-hw, -hh, b.w, 6);
      }
    }
    if (b.label) {
      ctx.rotate(-b.angle);
      ctx.fillStyle = '#fff8e0';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, 0, 1);
    }
    ctx.restore();
  }

  function drawJoint(j) {
    const { pa, pb } = jointWorldPoints(j);
    if (j.kind === 'rope') {
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const dist = Math.hypot(dx, dy);
      const slack = Math.max(0, (j.rest || 0) - dist);
      const mx = (pa.x + pb.x) / 2;
      const my = (pa.y + pb.y) / 2 + slack * 0.45 + 6;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.quadraticCurveTo(mx, my, pb.x, pb.y);
      ctx.lineWidth = 3;
      ctx.strokeStyle = slack > 4 ? '#8a7a5a' : '#e8dcc0';
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(pa.x, pa.y, 5, 0, TAU);
      ctx.fillStyle = '#222';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#f5d76e';
      ctx.stroke();
    }
  }

  function drawScene(world, challenges, ui) {
    const W = canvas.width;
    const H = canvas.height;
    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1d2b45');
    sky.addColorStop(0.55, '#3a5a7d');
    sky.addColorStop(1, '#7d94a8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Sun + clouds.
    ctx.beginPath();
    ctx.arc(1120, 90, 42, 0, TAU);
    ctx.fillStyle = '#f7dc6f';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (const [cx, cy, r] of [[220, 110, 34], [260, 100, 26], [760, 70, 30], [800, 62, 22]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#2c4636';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(320, 520, 640, GROUND_Y);
    ctx.quadraticCurveTo(960, 540, 1280, GROUND_Y);
    ctx.lineTo(1280, 720);
    ctx.lineTo(0, 720);
    ctx.closePath();
    ctx.fill();

    // Tower gold line.
    if (challenges.state.mode === 'tower' || challenges.state.mode === 'free') {
      ctx.save();
      ctx.strokeStyle = '#f5d76e';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(TOWER_ZONE.x0, GOLD_LINE_Y);
      ctx.lineTo(TOWER_ZONE.x1, GOLD_LINE_Y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#f5d76e';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('★ GOLD LINE — build past me!', TOWER_ZONE.x0 + 6, GOLD_LINE_Y - 8);
      ctx.restore();
    }
    // Bridge gap marker.
    if (challenges.state.mode === 'bridge' || challenges.state.mode === 'free') {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('— GAP —', (BRIDGE_GAP.x0 + BRIDGE_GAP.x1) / 2, GROUND_Y - 130);
      ctx.fillText('★ PLATFORM', (PLATFORM.x0 + PLATFORM.x1) / 2, PLATFORM.y - 44);
    }

    for (const j of world.joints) drawJoint(j);
    for (const b of world.bodies) drawBody(b);

    // Particles.
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= 1 / 60;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx / 60;
      p.y += p.vy / 60;
      p.vy += 300 / 60;
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // Beam drag preview.
    if (ui.drag) {
      const { x1, y1, x2, y2 } = ui.drag;
      ctx.save();
      ctx.strokeStyle = '#f5d76e';
      ctx.lineWidth = 5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(x1, y1, 7, 0, TAU);
      ctx.arc(x2, y2, 7, 0, TAU);
      ctx.fillStyle = '#f5d76e';
      ctx.fill();
      ctx.restore();
    }
    // Rope aim preview.
    if (ui.ropeStart) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(ui.ropeStart.x, ui.ropeStart.y, 7, 0, TAU);
      ctx.fillStyle = '#e8dcc0';
      ctx.fill();
      ctx.restore();
    }
    // Grabbed body highlight.
    if (ui.grabbed) {
      ctx.save();
      ctx.strokeStyle = '#7df0a0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ui.grabbed.x, ui.grabbed.y, (ui.grabbed.shape === 'circle' ? ui.grabbed.r : Math.max(ui.grabbed.w, ui.grabbed.h) / 2) + 8, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  return { drawScene, burst, particles };
}
