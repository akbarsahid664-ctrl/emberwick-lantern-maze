// Maze generation: carve a perfect maze, knock a few loops into it,
// then place the gate, ember shards, thorns, shears and vine gates.
import { makeRng } from './rng.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function key(x, y) {
  return x + ',' + y;
}

function blankCell(x, y) {
  return { x, y, walls: { n: true, e: true, s: true, w: true }, carved: false };
}

export function generateMaze(cols, rows, seed) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) cells.push(blankCell(x, y));
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);

  // Recursive backtracker, written iteratively so big levels never blow the stack.
  const stack = [at(0, rows - 1)];
  stack[0].carved = true;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = DIRS
      .map((dir) => ({ dir, next: at(cell.x + dir.dx, cell.y + dir.dy) }))
      .filter((option) => option.next && !option.next.carved);
    if (!options.length) {
      stack.pop();
      continue;
    }
    const { dir, next } = rng.pick(options);
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.carved = true;
    stack.push(next);
  }

  // Braid: remove a share of dead-end walls so wrong turns can loop back
  // instead of always forcing a full retreat. More loops = more route choice.
  const braidCount = Math.floor(cols * rows * 0.09);
  let braided = 0;
  for (const cell of rng.shuffle(cells)) {
    if (braided >= braidCount) break;
    const closed = DIRS.filter((dir) => cell.walls[dir.wall] && at(cell.x + dir.dx, cell.y + dir.dy));
    const openCount = DIRS.filter((dir) => !cell.walls[dir.wall]).length;
    if (openCount === 1 && closed.length) {
      const dir = rng.pick(closed);
      cell.walls[dir.wall] = false;
      at(cell.x + dir.dx, cell.y + dir.dy).walls[dir.opposite] = false;
      braided++;
    }
  }

  return { cols, rows, cells, at, rng };
}

// Breadth-first distances / path over open passages. `blocked` is a Set of
// "x,y" cells that cannot be entered (uncut vine gates).
export function bfsPath(maze, from, to, blocked = new Set()) {
  if (from.x === to.x && from.y === to.y) return [{ x: from.x, y: from.y }];
  const cameFrom = new Map([[key(from.x, from.y), null]]);
  const queue = [{ x: from.x, y: from.y }];
  while (queue.length) {
    const cell = queue.shift();
    for (const dir of DIRS) {
      const here = maze.at(cell.x, cell.y);
      if (here.walls[dir.wall]) continue;
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      const k = key(nx, ny);
      if (cameFrom.has(k) || blocked.has(k)) continue;
      cameFrom.set(k, cell);
      if (nx === to.x && ny === to.y) {
        const path = [{ x: nx, y: ny }];
        let step = cell;
        while (step) {
          path.unshift({ x: step.x, y: step.y });
          step = cameFrom.get(key(step.x, step.y));
        }
        return path;
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

export function bfsDistances(maze, from, blocked = new Set()) {
  const dist = new Map([[key(from.x, from.y), 0]]);
  const queue = [{ x: from.x, y: from.y }];
  while (queue.length) {
    const cell = queue.shift();
    const d = dist.get(key(cell.x, cell.y));
    for (const dir of DIRS) {
      if (maze.at(cell.x, cell.y).walls[dir.wall]) continue;
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      const k = key(nx, ny);
      if (dist.has(k) || blocked.has(k)) continue;
      dist.set(k, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

function deadEnds(maze) {
  return maze.cells.filter(
    (cell) => DIRS.filter((dir) => !cell.walls[dir.wall]).length === 1,
  );
}

// Decide where everything lives for one level. Shards go to far dead ends so
// collecting them is a real detour; thorns sit on tempting corridors; a vine
// gate blocks one loop cell, with shears hidden on the long way round.
export function placeFeatures(maze, config) {
  const rng = maze.rng;
  const start = { x: 0, y: maze.rows - 1 };
  const distFromStart = bfsDistances(maze, start);

  let exit = start;
  for (const cell of maze.cells) {
    if ((distFromStart.get(key(cell.x, cell.y)) || 0) > (distFromStart.get(key(exit.x, exit.y)) || 0)) {
      exit = { x: cell.x, y: cell.y };
    }
  }
  const solution = bfsPath(maze, start, exit) || [];
  const onSolution = new Set(solution.map((p) => key(p.x, p.y)));
  const taken = new Set([key(start.x, start.y), key(exit.x, exit.y)]);

  const farDeadEnds = rng
    .shuffle(deadEnds(maze))
    .filter((cell) => !taken.has(key(cell.x, cell.y)))
    .sort((a, b) => (distFromStart.get(key(b.x, b.y)) || 0) - (distFromStart.get(key(a.x, a.y)) || 0));

  const shards = [];
  for (const cell of farDeadEnds) {
    if (shards.length >= config.shards) break;
    if (shards.some((s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) < 4)) continue;
    shards.push({ x: cell.x, y: cell.y, taken: false });
    taken.add(key(cell.x, cell.y));
  }
  // Top up from any far cell if dead ends ran short.
  for (const cell of rng.shuffle(maze.cells)) {
    if (shards.length >= config.shards) break;
    if (taken.has(key(cell.x, cell.y))) continue;
    if ((distFromStart.get(key(cell.x, cell.y)) || 0) < maze.cols) continue;
    shards.push({ x: cell.x, y: cell.y, taken: false });
    taken.add(key(cell.x, cell.y));
  }

  // Shears: a dead end off the solution, so the shortcut is earned.
  let shears = null;
  if (config.vines > 0) {
    const spot =
      farDeadEnds.find((cell) => !taken.has(key(cell.x, cell.y))) ||
      rng.shuffle(maze.cells).find(
        (cell) => !taken.has(key(cell.x, cell.y)) && (distFromStart.get(key(cell.x, cell.y)) || 0) > maze.cols,
      );
    if (spot) {
      shears = { x: spot.x, y: spot.y, taken: false };
      taken.add(key(spot.x, spot.y));
    }
  }

  // Vine gates: cells on a route worth taking (to the gate or a shard) whose
  // blockage still leaves a way round (checked with BFS), so cutting one is
  // a shortcut, never a lock.
  const vines = [];
  if (shears) {
    const routeCells = new Map();
    for (const target of [exit, ...shards]) {
      for (const p of bfsPath(maze, start, target) || []) routeCells.set(key(p.x, p.y), p);
    }
    const candidates = rng.shuffle(
      [...routeCells.values()].filter(
        (p) => !taken.has(key(p.x, p.y)) && (distFromStart.get(key(p.x, p.y)) || 0) > 3,
      ),
    );
    for (const spot of candidates) {
      if (vines.length >= config.vines) break;
      const blocked = new Set(vines.map((v) => key(v.x, v.y)));
      blocked.add(key(spot.x, spot.y));
      const stillSolvable =
        bfsPath(maze, start, exit, blocked) &&
        shards.every((s) => bfsPath(maze, start, s, blocked)) &&
        bfsPath(maze, start, shears, blocked);
      if (stillSolvable) {
        vines.push({ x: spot.x, y: spot.y, cut: false });
        taken.add(key(spot.x, spot.y));
      }
    }
  }

  // Thorns: corridors near (but not on) the solution, plus a few on it in
  // later levels — stepping in costs time, so route choice matters.
  const thorns = [];
  const thornPool = rng.shuffle(
    maze.cells.filter((cell) => {
      const k = key(cell.x, cell.y);
      if (taken.has(k)) return false;
      const d = distFromStart.get(k) || 0;
      return d > 3;
    }),
  );
  for (const cell of thornPool) {
    if (thorns.length >= config.thorns) break;
    const k = key(cell.x, cell.y);
    if (onSolution.has(k) && thorns.filter((t) => onSolution.has(key(t.x, t.y))).length >= config.thornsOnPath) {
      continue;
    }
    if (thorns.some((t) => Math.abs(t.x - cell.x) + Math.abs(t.y - cell.y) < 3)) continue;
    thorns.push({ x: cell.x, y: cell.y });
    taken.add(k);
  }

  return { start, exit, solution, shards, shears, vines, thorns };
}
