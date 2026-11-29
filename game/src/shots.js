// Screenshot scenes behind ?shot=build|collapse|bridge|tower. Each one plays
// the real game forward from a fresh world for a fixed number of steps, so
// the frame is what a short session really looks like and the same seed
// always gives the same frame.
import { GAP_LEFT, GAP_RIGHT, GROUND_Y, STEP } from './config.js';
import { createJoint } from './physics.js';
import { moveRover, spawnBall, spawnBeam, spawnBlock, spawnRope, spawnWheel, spawnWrecker, stepWorld } from './world.js';

function run(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepWorld(world, STEP);
}

/** A small starter tower of blocks and beams on the left cliff. */
function buildTowerBase(world, baseX) {
  for (let row = 0; row < 3; row += 1) {
    spawnBlock(world, baseX - 24, GROUND_Y - 23 - row * 46);
    spawnBlock(world, baseX + 24, GROUND_Y - 23 - row * 46);
  }
  spawnBeam(world, baseX - 60, GROUND_Y - 145, baseX + 60, GROUND_Y - 145);
  spawnBlock(world, baseX - 24, GROUND_Y - 175);
  spawnBlock(world, baseX + 24, GROUND_Y - 175);
}

/**
 * Set `world` to the named scene and return the score to show. Names:
 * build (a busy sandbox mid-play), collapse (a tower coming down under a
 * wrecking ball), bridge (a rover crossing a beam bridge), tower (a tower
 * standing at the gold line). Anything else is build.
 */
export function stageShot(name, world) {
  world.challenge = name === 'tower' ? 'tower' : name === 'bridge' ? 'bridge' : name === 'collapse' ? 'knockdown' : 'free';
  if (name === 'collapse') {
    // A tall, slightly leaning tower near the knockdown platform, then a
    // wrecking ball swung into its middle. Park the rover far left so the
    // debris does not launch it into the frame.
    moveRover(world, 120, 599);
    let x = 880;
    for (let row = 0; row < 7; row += 1) {
      spawnBlock(world, x - 24 + row, GROUND_Y - 23 - row * 46);
      spawnBlock(world, x + 24 + row, GROUND_Y - 23 - row * 46);
      if (row % 2 === 0) spawnBeam(world, x - 62 + row, GROUND_Y - 53 - row * 46, x + 62 + row, GROUND_Y - 53 - row * 46);
    }
    spawnBall(world, 760, 300);
    spawnBall(world, 820, 220);
    const wrecker = spawnWrecker(world, 760, 420);
    wrecker.vx = 420;
    run(world, 1.6);
    return { score: world.score };
  }
  if (name === 'bridge') {
    // One thin plank across the gap, slightly sloped so its left end dips
    // into the cliff edge and the wheels roll onto it with no vertical
    // face to climb, pinned to fixed points on both cliffs so it cannot
    // slide, with suspension ropes above it — and the rover driving over
    // it. The red ball waits on the far cliff, out of the rover's path.
    const plank = spawnBeam(world, GAP_LEFT - 40, GROUND_Y, GAP_RIGHT + 30, GROUND_Y - 8, 8);
    for (const side of [-1, 1]) {
      world.physics.joints.push(createJoint({
        a: null, ax: plank.x + side * (plank.w / 2) * Math.cos(plank.angle), ay: plank.y + side * (plank.w / 2) * Math.sin(plank.angle),
        b: plank, bx: side * (plank.w / 2), by: 0,
        rest: 0, kind: 'pin', breakForce: 60000,
      }));
    }
    spawnRope(world, GAP_LEFT + 10, GROUND_Y - 2, GAP_LEFT + 10, GROUND_Y - 84);
    spawnRope(world, GAP_RIGHT - 10, GROUND_Y - 6, GAP_RIGHT - 10, GROUND_Y - 88);
    spawnBall(world, 880, 300);
    spawnWheel(world, 980, 300);
    world.driving = true;
    run(world, 3.4);
    return { score: world.score };
  }
  if (name === 'tower') {
    // A tower that reaches the gold line, built from blocks and beams.
    // It stands left of the rover so the two never overlap at spawn.
    const baseX = 170;
    for (let row = 0; row < 9; row += 1) {
      spawnBlock(world, baseX - 24, GROUND_Y - 23 - row * 46);
      spawnBlock(world, baseX + 24, GROUND_Y - 23 - row * 46);
      if (row % 2 === 1) spawnBeam(world, baseX - 62, GROUND_Y - 53 - row * 46, baseX + 62, GROUND_Y - 53 - row * 46);
    }
    spawnBeam(world, baseX - 62, GROUND_Y - 421, baseX + 62, GROUND_Y - 421);
    spawnBall(world, baseX, GROUND_Y - 448);
    spawnBall(world, 700, 260);
    spawnWheel(world, 820, 320);
    run(world, 2.2);
    return { score: world.score };
  }
  // build: a busy sandbox — a half-built tower, beams, balls and a wheel.
  // The tower stands left of the rover so the two never overlap at spawn.
  buildTowerBase(world, 180);
  spawnBeam(world, 380, GROUND_Y - 90, 520, GROUND_Y - 200);
  spawnBall(world, 500, 240);
  spawnBall(world, 560, 180);
  spawnBall(world, 620, 300);
  spawnWheel(world, 760, 420);
  spawnWrecker(world, 980, 380);
  run(world, 2.4);
  return { score: world.score };
}
