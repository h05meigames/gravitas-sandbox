// GRAVITAS input: mouse placement (click to drop, drag to span beams and
// ropes, drag bodies with Grab), toolbar clicks, and keyboard shortcuts.
// It owns the ghost preview and the mouse joint; the world owns the rest.
import { TOOLBAR_H } from './config.js';
import { bodyAt, eraseAt, spawnBall, spawnBeam, spawnBlock, spawnRope, spawnWheel, spawnWrecker } from './world.js';
import { createJoint } from './physics.js';
import { challengeRects, driveRect, toWorld, toolRects } from './render.js';

export const ACTION_PAUSE = 1;
export const ACTION_DRIVE = 2;
export const ACTION_GRAVITY = 4;
export const ACTION_RESET = 8;
export const ACTION_CLEAR = 16;

export function createInput(canvas, renderer, world, hooks) {
  const input = {
    mouse: { x: 0, y: 0, down: false },
    tool: 'beam',
    ghost: null,
    actions: 0,
    dragStart: null,
    mouseJoint: null,
    grabbed: null,
  };

  function updateGhost() {
    const { x, y } = input.mouse;
    const tool = input.tool;
    if (y < TOOLBAR_H + 4) {
      input.ghost = null;
      return;
    }
    if (tool === 'beam' && input.dragStart) {
      input.ghost = { tool, x: input.dragStart.x, y: input.dragStart.y, x2: x, y2: y, activeTool: tool };
    } else if (tool === 'rope' && input.dragStart) {
      input.ghost = { tool, x: input.dragStart.x, y: input.dragStart.y, x2: x, y2: y, activeTool: tool };
    } else if (tool === 'block') {
      input.ghost = { tool, x, y, angle: 0, activeTool: tool };
    } else if (tool === 'ball' || tool === 'wheel' || tool === 'wrecker') {
      input.ghost = { tool, x, y, activeTool: tool };
    } else {
      input.ghost = { tool, x, y, activeTool: tool };
    }
  }

  function toolbarHit(x, y) {
    if (y > TOOLBAR_H) return false;
    for (const rect of toolRects()) {
      if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) {
        input.tool = rect.tool.id;
        input.dragStart = null;
        updateGhost();
        return true;
      }
    }
    for (const rect of challengeRects()) {
      if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) {
        hooks.setChallenge(rect.challenge.id);
        return true;
      }
    }
    const drive = driveRect();
    if (x >= drive.x && x <= drive.x + drive.w && y >= drive.y && y <= drive.y + drive.h) {
      input.actions |= ACTION_DRIVE;
      return true;
    }
    return false;
  }

  function onMouseMove(event) {
    const p = toWorld(renderer, event.clientX, event.clientY);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    if (input.mouseJoint) {
      input.mouseJoint.ax = p.x;
      input.mouseJoint.ay = p.y;
    }
    updateGhost();
  }

  function onMouseDown(event) {
    const p = toWorld(renderer, event.clientX, event.clientY);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.down = true;
    if (toolbarHit(p.x, p.y)) return;
    if (p.y < TOOLBAR_H + 4) return;
    const tool = input.tool;
    if (tool === 'beam' || tool === 'rope') {
      input.dragStart = { x: p.x, y: p.y };
    } else if (tool === 'block') {
      spawnBlock(world, p.x, p.y);
    } else if (tool === 'ball') {
      spawnBall(world, p.x, p.y);
    } else if (tool === 'wheel') {
      spawnWheel(world, p.x, p.y);
    } else if (tool === 'wrecker') {
      spawnWrecker(world, p.x, p.y);
    } else if (tool === 'erase') {
      eraseAt(world, p.x, p.y);
    } else if (tool === 'grab') {
      const body = bodyAt(world, p.x, p.y, 34);
      if (body) {
        input.grabbed = body;
        const joint = createJoint({
          a: null, ax: p.x, ay: p.y,
          b: body, bx: 0, by: 0,
          rest: 0, kind: 'mouse', breakForce: Infinity,
        });
        // Anchor at the grabbed point, not the centre, so it does not spin wildly.
        const dx = p.x - body.x;
        const dy = p.y - body.y;
        const c = Math.cos(-body.angle);
        const s = Math.sin(-body.angle);
        joint.bx = dx * c - dy * s;
        joint.by = dx * s + dy * c;
        input.mouseJoint = joint;
        world.physics.joints.push(joint);
      }
    }
    updateGhost();
  }

  function onMouseUp(event) {
    const p = toWorld(renderer, event.clientX, event.clientY);
    input.mouse.down = false;
    if (input.mouseJoint) {
      world.physics.joints = world.physics.joints.filter((j) => j !== input.mouseJoint);
      input.mouseJoint = null;
      input.grabbed = null;
    }
    if (input.dragStart) {
      const start = input.dragStart;
      input.dragStart = null;
      if (input.tool === 'beam') {
        spawnBeam(world, start.x, start.y, p.x, p.y);
      } else if (input.tool === 'rope') {
        spawnRope(world, start.x, start.y, p.x, p.y);
      }
    }
    updateGhost();
  }

  function onKeyDown(event) {
    const key = event.key.toLowerCase();
    const toolByKey = { 1: 'beam', 2: 'block', 3: 'ball', 4: 'wheel', 5: 'rope', 6: 'wrecker', 7: 'grab', 8: 'erase' };
    if (toolByKey[key]) {
      input.tool = toolByKey[key];
      input.dragStart = null;
      updateGhost();
      return;
    }
    if (key === ' ') {
      input.actions |= ACTION_PAUSE;
      event.preventDefault();
    } else if (key === 'd') {
      input.actions |= ACTION_DRIVE;
    } else if (key === 'g') {
      input.actions |= ACTION_GRAVITY;
    } else if (key === 'r') {
      input.actions |= ACTION_RESET;
    } else if (key === 'c') {
      input.actions |= ACTION_CLEAR;
    }
  }

  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('keydown', onKeyDown);
  updateGhost();

  input.takeActions = () => {
    const taken = input.actions;
    input.actions = 0;
    return taken;
  };
  return input;
}
