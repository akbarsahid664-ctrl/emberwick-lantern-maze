// Emberwick Lantern — wires state, rendering, input and HUD together.
import {
  LEVELS,
  createRun,
  stepInDirection,
  useFlare,
  toggleChalk,
  pathTo,
  elapsedSeconds,
  formatTime,
  shardsCollected,
  gateOpen,
  scoreRun,
} from './state.js';
import { drawBoard, cellFromPoint } from './render.js';
import { drawMinimap } from './minimap.js';
import { attachKeyboard, attachBoardMouse } from './input.js';
import { playEvent, setMuted, isMuted } from './audio.js';
import { seedFromText } from './rng.js';
import { SHOT_LEVELS, applyShot } from './shots.js';
import { key } from './maze.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const baseSeed = params.has('seed')
  ? Number(params.get('seed')) >>> 0
  : seedFromText('emberwick-' + new Date().toISOString().slice(0, 10));

const board = document.getElementById('board');
const boardCtx = board.getContext('2d');
const minimapCtx = document.getElementById('minimap').getContext('2d');
const el = (id) => document.getElementById(id);

let levelIndex = shot && shot in SHOT_LEVELS ? SHOT_LEVELS[shot] : 0;
if (params.has('level')) {
  levelIndex = Math.min(LEVELS.length - 1, Math.max(0, Number(params.get('level')) - 1));
}
let attempt = 0;
let run = createRun(levelIndex, baseSeed + levelIndex * 7919);
if (shot) applyShot(run, shot);

let walkQueue = [];
let nextStepAt = 0;
const STEP_MS = 145;

function bestKey() {
  return 'emberwick-best-' + levelIndex;
}

function readBest() {
  try {
    const raw = window.localStorage.getItem(bestKey());
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveBest(seconds, steps) {
  try {
    const best = readBest();
    if (!best || seconds < best.seconds) {
      window.localStorage.setItem(bestKey(), JSON.stringify({ seconds, steps }));
    }
  } catch {
    // Storage may be unavailable (file:// in some browsers); the game plays on.
  }
}

function startLevel(index, keepSeed = false) {
  levelIndex = index;
  if (!keepSeed) attempt++;
  run = createRun(levelIndex, baseSeed + levelIndex * 7919 + attempt * 104729);
  walkQueue = [];
  el('banner').hidden = true;
  buildLevelPicker();
  refreshHud(performance.now());
}

function buildLevelPicker() {
  const picker = el('level-picker');
  picker.innerHTML = '';
  LEVELS.forEach((level, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Lv ' + (index + 1);
    button.title = level.name;
    if (index === levelIndex) button.className = 'current';
    button.addEventListener('click', () => startLevel(index));
    picker.appendChild(button);
  });
}

function showWinBanner() {
  const { stars, seconds } = scoreRun(run);
  saveBest(seconds, run.steps);
  const mapped = Math.round((run.explored.size / (run.maze.cols * run.maze.rows)) * 100);
  const last = levelIndex >= LEVELS.length - 1;
  const banner = el('banner');
  banner.innerHTML =
    '<h2>Through the Ember Gate!</h2>' +
    '<div class="stars">' + '★'.repeat(stars) + '☆'.repeat(3 - stars) + '</div>' +
    '<p>Level ' + (levelIndex + 1) + ' · ' + run.config.name + ' cleared in <strong>' +
    formatTime(seconds) + '</strong> with <strong>' + run.steps + ' steps</strong></p>' +
    '<p>Map inked: ' + mapped + '% · Shards: ' + shardsCollected(run) + '/' + run.shards.length +
    (run.penaltySeconds ? ' · Thorn penalty: +' + run.penaltySeconds + 's' : ' · No thorn penalty') + '</p>';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = last ? 'Play the Heart again' : 'Next level: ' + LEVELS[levelIndex + 1].name;
  button.addEventListener('click', () => startLevel(last ? levelIndex : levelIndex + 1));
  banner.appendChild(button);
  banner.hidden = false;
}

function handleEvent(event) {
  playEvent(event);
  if (event === 'win') showWinBanner();
  if (event === 'bump' || event === 'vine' || event === 'locked') walkQueue = [];
  refreshHud(performance.now());
}

function doStep(dir, nowMs) {
  const event = stepInDirection(run, dir, nowMs);
  handleEvent(event);
  return event;
}

const keyboard = attachKeyboard({
  onDirection(dir) {
    walkQueue = [];
    const now = performance.now();
    if (now >= nextStepAt) {
      doStep(dir, now);
      nextStepAt = now + STEP_MS;
    }
  },
  onFlare() {
    if (useFlare(run, performance.now())) playEvent('flare');
    refreshHud(performance.now());
  },
  onChalk() {
    toggleChalk(run);
    playEvent('chalk');
    refreshHud(performance.now());
  },
  onShearsHint() {
    // Step into an adjacent vine gate to cut it, if one is in reach.
    const dirs = [
      ['north', 0, -1], ['east', 1, 0], ['south', 0, 1], ['west', -1, 0],
    ];
    const near = dirs.find(([, dx, dy]) =>
      run.vines.some((v) => !v.cut && v.x === run.player.x + dx && v.y === run.player.y + dy));
    if (near) {
      doStep(near[0], performance.now());
    } else {
      run.message = run.hasShears
        ? 'Shears ready — walk into a vine gate to cut it.'
        : 'No shears yet. They hide in a dead end, off the main path.';
      refreshHud(performance.now());
    }
  },
  onRestart() {
    startLevel(levelIndex);
  },
  onConfirm() {
    if (run.won) startLevel(levelIndex >= LEVELS.length - 1 ? levelIndex : levelIndex + 1);
  },
});

attachBoardMouse(board, {
  onBoardClick(clientX, clientY) {
    if (run.won) return;
    const cell = cellFromPoint(run, board, clientX, clientY);
    if (!cell) return;
    if (cell.x === run.player.x && cell.y === run.player.y) {
      toggleChalk(run);
      playEvent('chalk');
      refreshHud(performance.now());
      return;
    }
    const path = pathTo(run, cell);
    if (!path || path.length < 2) {
      run.message = run.explored.has(key(cell.x, cell.y))
        ? 'No open corridor leads there — a vine gate may block it.'
        : 'Darkness there. Walk closer and let the lantern look.';
      refreshHud(performance.now());
      return;
    }
    walkQueue = path.slice(1);
    run.message = 'Walking the corridor you picked…';
    refreshHud(performance.now());
  },
  onBoardRightClick(clientX, clientY) {
    const cell = cellFromPoint(run, board, clientX, clientY);
    if (!cell || !run.explored.has(key(cell.x, cell.y))) return;
    const k = key(cell.x, cell.y);
    if (run.chalk.has(k)) run.chalk.delete(k);
    else run.chalk.add(k);
    playEvent('chalk');
    run.message = 'Chalk cross ' + (run.chalk.has(k) ? 'left' : 'rubbed out') + ' on the map.';
    refreshHud(performance.now());
  },
});

el('btn-flare').addEventListener('click', () => {
  if (useFlare(run, performance.now())) playEvent('flare');
  refreshHud(performance.now());
});
el('btn-chalk').addEventListener('click', () => {
  toggleChalk(run);
  playEvent('chalk');
  refreshHud(performance.now());
});
el('btn-shears').addEventListener('click', () => {
  run.message = run.hasShears
    ? 'Shears ready — walk into a vine gate to cut it.'
    : 'No shears yet. They hide in a dead end, off the main path.';
  refreshHud(performance.now());
});
el('btn-restart').addEventListener('click', () => startLevel(levelIndex));
el('btn-sound').addEventListener('click', (event) => {
  setMuted(!isMuted());
  event.currentTarget.textContent = 'Sound: ' + (isMuted() ? 'off' : 'on');
});

const hudCache = new Map();
function setHud(id, value) {
  if (hudCache.get(id) !== value) {
    hudCache.set(id, value);
    el(id).textContent = value;
  }
}

function refreshHud(nowMs) {
  setHud('hud-level', levelIndex + 1 + ' / ' + LEVELS.length);
  setHud('hud-time', formatTime(elapsedSeconds(run, nowMs)));
  setHud('hud-steps', String(run.steps));
  setHud('hud-shards', shardsCollected(run) + ' / ' + run.shards.length);
  const gate = el('hud-gate');
  const open = gateOpen(run);
  setHud('hud-gate', open ? 'OPEN' : 'Locked');
  gate.className = 'hud-value ' + (open ? 'open' : 'locked');
  setHud('flare-count', 'x' + run.flaresLeft);
  setHud('chalk-count', 'x' + run.chalk.size);
  setHud('shears-count', run.hasShears ? 'ready' : 'x0');
  el('btn-flare').disabled = run.flaresLeft <= 0 || run.won;
  el('btn-shears').disabled = !run.hasShears;
  setHud('message', run.message);
  const best = readBest();
  setHud('best', best
    ? 'Best on ' + run.config.name + ': ' + formatTime(best.seconds) + ' · ' + best.steps + ' steps'
    : run.config.name + ' — no clear yet. Par: about ' + run.solutionLength + ' steps.');
}

function frame(nowMs) {
  // Queued click-to-walk steps, then held-key walking.
  if (!run.won && nowMs >= nextStepAt) {
    if (walkQueue.length) {
      const next = walkQueue[0];
      const dir =
        next.x > run.player.x ? 'east'
        : next.x < run.player.x ? 'west'
        : next.y > run.player.y ? 'south'
        : 'north';
      walkQueue.shift();
      doStep(dir, nowMs);
      nextStepAt = nowMs + STEP_MS;
    } else {
      const held = keyboard.heldDirection();
      if (held) {
        doStep(held, nowMs);
        nextStepAt = nowMs + STEP_MS;
      }
    }
  }

  // Smooth glide toward the logic cell so movement answers at once but feels soft.
  const ease = 0.32;
  run.renderPos.x += (run.player.x - run.renderPos.x) * ease;
  run.renderPos.y += (run.player.y - run.renderPos.y) * ease;
  if (Math.abs(run.player.x - run.renderPos.x) < 0.002) run.renderPos.x = run.player.x;
  if (Math.abs(run.player.y - run.renderPos.y) < 0.002) run.renderPos.y = run.player.y;

  drawBoard(boardCtx, run, nowMs);
  drawMinimap(minimapCtx, run, nowMs);
  refreshHud(nowMs);
  requestAnimationFrame(frame);
}

buildLevelPicker();
if (shot === 'win' && run.won) showWinBanner();
refreshHud(performance.now());
requestAnimationFrame(frame);
