// Deterministic screenshot scenes: ?shot=cover|map|win|deep&seed=N
// Each scene really walks the keeper through the maze, so the explored
// fog, the parchment map, steps and pickups are exactly what play produces.
import { stepInDirection, pathTo, revealAround, LANTERN_RADIUS } from './state.js';
import { key } from './maze.js';

export const SHOT_LEVELS = {
  cover: 0,
  map: 1,
  win: 0,
  deep: 3,
};

function walkTo(run, target, maxSteps = 400) {
  let clock = 1000;
  let taken = 0;
  while (taken < maxSteps) {
    if (run.player.x === target.x && run.player.y === target.y) break;
    const path = pathTo(run, target);
    if (!path || path.length < 2) break;
    const next = path[1];
    const dir =
      next.x > run.player.x ? 'east'
      : next.x < run.player.x ? 'west'
      : next.y > run.player.y ? 'south'
      : 'north';
    clock += 240;
    stepInDirection(run, dir, clock);
    taken++;
    if (run.won) break;
  }
  return taken;
}

function walkPartway(run, target, fraction) {
  const path = pathTo(run, target);
  if (!path || path.length < 3) return;
  const stop = path[Math.max(1, Math.floor(path.length * fraction))];
  walkTo(run, stop);
}

function freezeClock(run, seconds, penalty) {
  run.startedAt = null;
  run.frozenSeconds = seconds;
  run.penaltySeconds = penalty;
  run.shakeUntil = 0;
  run.renderPos = { x: run.player.x, y: run.player.y };
}

function collectAllShards(run) {
  for (const shard of run.shards) {
    if (!shard.taken) walkTo(run, shard);
  }
}

export function applyShot(run, shot) {
  if (shot === 'cover') {
    // Mid-run: one shard in hand, chalk on a dead end, gate still locked.
    const first = run.shards[0];
    walkTo(run, first);
    walkPartway(run, run.exit, 0.42);
    run.chalk.add(key(run.player.x, run.player.y));
    revealAround(run, run.player, LANTERN_RADIUS);
    freezeClock(run, 41.6, 0);
    run.message = 'One ember shard found. The gate wants ' + run.shards.length + ' — follow the glow.';
  } else if (shot === 'map') {
    // Late run: every shard collected, map well inked, gate open ahead.
    collectAllShards(run);
    if (run.shearsPickup && !run.shearsPickup.taken) walkTo(run, run.shearsPickup);
    const path = pathTo(run, run.exit);
    if (path && path.length > 4) walkTo(run, path[path.length - 4]);
    run.chalk.add(key(run.start.x + 1, run.start.y));
    freezeClock(run, 96.3, 5);
    run.message = 'The last shard clicks in — the gate is open!';
  } else if (shot === 'win') {
    collectAllShards(run);
    walkTo(run, run.exit);
    freezeClock(run, 58.9, 0);
    run.message = 'Through the gate, lantern high. Level complete!';
  } else if (shot === 'deep') {
    // A harder level: flare burning, shears in hand, thorns already bitten.
    if (run.shearsPickup) walkTo(run, run.shearsPickup);
    walkTo(run, run.shards[0]);
    walkPartway(run, run.exit, 0.35);
    run.chalk.add(key(run.player.x, run.player.y));
    run.flaresLeft = Math.max(0, run.flaresLeft - 1);
    run.flareUntil = performance.now() + 2400;
    revealAround(run, run.player, 5.2);
    freezeClock(run, 128.4, 10);
    run.message = 'Flare up! The map inks a wide ring around you.';
  }
  return run;
}
