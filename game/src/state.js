// Game state: levels, the run clock, steps, tools and win scoring.
import { generateMaze, placeFeatures, bfsPath, key, DIRS } from './maze.js';

export const LEVELS = [
  { name: 'Hedge Gate', cols: 14, rows: 12, shards: 3, thorns: 3, thornsOnPath: 0, vines: 0, flares: 2 },
  { name: 'Thorn Hollow', cols: 16, rows: 14, shards: 3, thorns: 6, thornsOnPath: 1, vines: 1, flares: 2 },
  { name: 'Vine Crossing', cols: 18, rows: 15, shards: 4, thorns: 9, thornsOnPath: 2, vines: 2, flares: 3 },
  { name: 'The Long Dusk', cols: 21, rows: 17, shards: 4, thorns: 13, thornsOnPath: 3, vines: 2, flares: 3 },
  { name: 'Emberwick Heart', cols: 24, rows: 19, shards: 5, thorns: 18, thornsOnPath: 4, vines: 3, flares: 4 },
];

export const THORN_PENALTY_SECONDS = 5;
export const LANTERN_RADIUS = 2.6;

export function formatTime(seconds) {
  const whole = Math.floor(seconds);
  const tenths = Math.floor((seconds - whole) * 10);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return minutes + ':' + String(rest).padStart(2, '0') + '.' + tenths;
}

export function createRun(levelIndex, seed) {
  const config = LEVELS[levelIndex];
  const maze = generateMaze(config.cols, config.rows, seed);
  const features = placeFeatures(maze, config);
  const run = {
    levelIndex,
    config,
    seed,
    maze,
    start: features.start,
    exit: features.exit,
    solutionLength: Math.max(1, features.solution.length - 1),
    shards: features.shards,
    shearsPickup: features.shears,
    vines: features.vines,
    thornSet: new Set(features.thorns.map((t) => key(t.x, t.y))),
    player: { x: features.start.x, y: features.start.y },
    // Smooth render position, in cell units; logic position stays integral.
    renderPos: { x: features.start.x, y: features.start.y },
    facing: 'east',
    explored: new Set(),
    chalk: new Set(),
    steps: 0,
    penaltySeconds: 0,
    startedAt: null,
    frozenSeconds: null,
    flaresLeft: config.flares,
    flareUntil: 0,
    hasShears: false,
    shearsUsed: 0,
    won: false,
    message: 'Find the ember shards, then reach the gate.',
    shakeUntil: 0,
    lastThornKey: null,
  };
  revealAround(run, run.player, LANTERN_RADIUS);
  return run;
}

export function shardsCollected(run) {
  return run.shards.filter((s) => s.taken).length;
}

export function gateOpen(run) {
  return shardsCollected(run) >= run.shards.length;
}

export function elapsedSeconds(run, nowMs) {
  if (run.frozenSeconds !== null) return run.frozenSeconds + run.penaltySeconds;
  if (run.startedAt === null) return run.penaltySeconds;
  return (nowMs - run.startedAt) / 1000 + run.penaltySeconds;
}

export function revealAround(run, center, radius) {
  const r = Math.ceil(radius);
  for (let y = center.y - r; y <= center.y + r; y++) {
    for (let x = center.x - r; x <= center.x + r; x++) {
      if (!run.maze.at(x, y)) continue;
      const dx = x - center.x;
      const dy = y - center.y;
      if (Math.sqrt(dx * dx + dy * dy) <= radius) run.explored.add(key(x, y));
    }
  }
}

function blockedCells(run) {
  return new Set(run.vines.filter((v) => !v.cut).map((v) => key(v.x, v.y)));
}

export function pathTo(run, target) {
  return bfsPath(run.maze, run.player, target, blockedCells(run));
}

// One step in a direction. Returns an event name for sound/message handling.
export function stepInDirection(run, dirName, nowMs) {
  if (run.won) return 'none';
  const dir = DIRS.find((d) => d.name === dirName);
  run.facing = dirName;
  const here = run.maze.at(run.player.x, run.player.y);
  if (here.walls[dir.wall]) return 'bump';

  const nx = run.player.x + dir.dx;
  const ny = run.player.y + dir.dy;
  const vine = run.vines.find((v) => !v.cut && v.x === nx && v.y === ny);
  if (vine) {
    if (run.hasShears) {
      vine.cut = true;
      run.shearsUsed++;
      run.hasShears = false;
      run.message = 'Snip! The vine gate falls — a shortcut opens.';
      return 'cut';
    }
    run.message = 'A vine gate blocks the way. Find the shears to cut it.';
    return 'vine';
  }

  if (run.startedAt === null && run.frozenSeconds === null) run.startedAt = nowMs;
  run.player = { x: nx, y: ny };
  run.steps++;
  revealAround(run, run.player, LANTERN_RADIUS);

  const hereKey = key(nx, ny);
  if (run.thornSet.has(hereKey) && run.lastThornKey !== hereKey) {
    run.lastThornKey = hereKey;
    run.penaltySeconds += THORN_PENALTY_SECONDS;
    run.shakeUntil = nowMs + 320;
    run.message = 'Thorns! +' + THORN_PENALTY_SECONDS + 's penalty.';
    return 'thorn';
  }
  if (!run.thornSet.has(hereKey)) run.lastThornKey = null;

  const shard = run.shards.find((s) => !s.taken && s.x === nx && s.y === ny);
  if (shard) {
    shard.taken = true;
    run.message = gateOpen(run)
      ? 'The last shard clicks in — the gate is open!'
      : 'Ember shard ' + shardsCollected(run) + ' of ' + run.shards.length + '. The gate still sleeps.';
    return 'shard';
  }

  if (run.shearsPickup && !run.shearsPickup.taken && run.shearsPickup.x === nx && run.shearsPickup.y === ny) {
    run.shearsPickup.taken = true;
    run.hasShears = true;
    run.message = 'You found the vine shears. Walk into a vine gate to cut it.';
    return 'shears';
  }

  if (nx === run.exit.x && ny === run.exit.y) {
    if (gateOpen(run)) {
      run.won = true;
      run.frozenSeconds = run.startedAt === null ? 0 : (nowMs - run.startedAt) / 1000;
      run.message = 'Through the gate, lantern high. Level complete!';
      return 'win';
    }
    run.message = 'The gate is locked. It wants ' + run.shards.length + ' ember shards.';
    return 'locked';
  }
  return 'step';
}

export function useFlare(run, nowMs) {
  if (run.won || run.flaresLeft <= 0) return false;
  run.flaresLeft--;
  run.flareUntil = nowMs + 2600;
  revealAround(run, run.player, 5.2);
  run.message = 'Flare up! The map inks a wide ring around you.';
  return true;
}

export function toggleChalk(run) {
  const k = key(run.player.x, run.player.y);
  if (run.chalk.has(k)) {
    run.chalk.delete(k);
    run.message = 'Chalk mark rubbed out.';
  } else {
    run.chalk.add(k);
    run.message = 'Chalk cross left here. Dead ends, beware.';
  }
  return run.chalk.size;
}

// Stars reward a clean run: few wasted steps and a brisk clock.
export function scoreRun(run) {
  const seconds = elapsedSeconds(run, performance.now());
  const stepRatio = run.steps / run.solutionLength;
  let stars = 1;
  if (stepRatio <= 2.2 && seconds <= run.solutionLength * 2.4) stars = 2;
  if (stepRatio <= 1.45 && seconds <= run.solutionLength * 1.5) stars = 3;
  return { stars, seconds, stepRatio };
}
