// GRAVITAS input: mouse tools and keyboard shortcuts.
// Tools: Beam (drag two points), Block, Ball, Wheel (click to drop),
// Rope (click two anchor points), Grab (pick up and throw anything).
// Keys: Space pause, G gravity, R reset, C clear, 1-6 tools, D drive.

import { bodyAt, spawnBall, spawnBeam, spawnBlock, spawnRope, spawnWheel } from './world.js';
import { makeJoint, toLocal } from './physics.js';

export const TOOLS = [
  { id: 'beam', key: '1', label: 'Beam' },
  { id: 'block', key: '2', label: 'Block' },
  { id: 'ball', key: '3', label: 'Ball' },
  { id: 'wheel', key: '4', label: 'Wheel' },
  { id: 'rope', key: '5', label: 'Rope' },
  { id: 'grab', key: '6', label: 'Grab' },
];

export function makeInput(canvas, game) {
  const ui = {
    tool: 'beam',
    drag: null,
    ropeStart: null,
    grabbed: null,
    grabJoint: null,
    mouse: { x: 0, y: 0, down: false },
  };

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function startGrab(body, p) {
    const local = toLocal(body, p.x, p.y);
    ui.grabbed = body;
    ui.grabJoint = makeJoint(null, body, p.x, p.y, local.x, local.y, 'pin', { stiff: 0.25, breakForce: Infinity });
    game.world.addJoint(ui.grabJoint);
  }

  function endGrab(throwIt) {
    if (!ui.grabJoint) return;
    if (throwIt && ui.grabbed) {
      const b = ui.grabbed;
      const dx = ui.mouse.x - (ui.grabJoint.ax || 0);
      const dy = ui.mouse.y - (ui.grabJoint.ay || 0);
      b.vx += dx * 2.2;
      b.vy += dy * 2.2;
      b.angVel += dx * 0.002;
    }
    game.world.joints = game.world.joints.filter((j) => j !== ui.grabJoint);
    ui.grabJoint = null;
    ui.grabbed = null;
  }

  canvas.addEventListener('mousedown', (e) => {
    const p = canvasPos(e);
    ui.mouse.x = p.x;
    ui.mouse.y = p.y;
    ui.mouse.down = true;
    if (game.paused) return;
    if (ui.tool === 'beam') {
      ui.drag = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
    } else if (ui.tool === 'block') {
      spawnBlock(game.world, p.x, p.y);
    } else if (ui.tool === 'ball') {
      spawnBall(game.world, p.x, p.y);
    } else if (ui.tool === 'wheel') {
      spawnWheel(game.world, p.x, p.y);
    } else if (ui.tool === 'rope') {
      if (!ui.ropeStart) {
        ui.ropeStart = { x: p.x, y: p.y };
      } else {
        spawnRope(game.world, ui.ropeStart.x, ui.ropeStart.y, p.x, p.y);
        ui.ropeStart = null;
      }
    } else if (ui.tool === 'grab') {
      const body = bodyAt(game.world, p.x, p.y);
      if (body) startGrab(body, p);
    }
  });

  canvas.addEventListener('mousemove', (e) => {
    const p = canvasPos(e);
    ui.mouse.x = p.x;
    ui.mouse.y = p.y;
    if (ui.drag) {
      ui.drag.x2 = p.x;
      ui.drag.y2 = p.y;
    }
    if (ui.grabJoint) {
      ui.grabJoint.ax = p.x;
      ui.grabJoint.ay = p.y;
    }
  });

  window.addEventListener('mouseup', () => {
    ui.mouse.down = false;
    if (ui.drag) {
      spawnBeam(game.world, ui.drag.x1, ui.drag.y1, ui.drag.x2, ui.drag.y2);
      ui.drag = null;
    }
    if (ui.grabbed) endGrab(true);
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === ' ') {
      e.preventDefault();
      game.togglePause();
    } else if (k === 'g') {
      game.cycleGravity();
    } else if (k === 'r') {
      game.resetDynamics();
    } else if (k === 'c') {
      game.clearBuilt();
    } else if (k === 'd') {
      game.drive();
    } else {
      const tool = TOOLS.find((t) => t.key === k);
      if (tool) {
        ui.tool = tool.id;
        ui.ropeStart = null;
        game.refreshToolbar();
      }
    }
  });

  function setTool(id) {
    ui.tool = id;
    ui.ropeStart = null;
    ui.drag = null;
  }

  return { ui, setTool };
}
