// Board rendering: dusk hedges, lantern light, fog of unexplored corridors.
import { key, DIRS } from './maze.js';
import { gateOpen, shardsCollected } from './state.js';

export function boardGeometry(run, canvas) {
  const pad = 26;
  const cell = Math.min(
    (canvas.width - pad * 2) / run.maze.cols,
    (canvas.height - pad * 2) / run.maze.rows,
  );
  return {
    cell,
    ox: (canvas.width - cell * run.maze.cols) / 2,
    oy: (canvas.height - cell * run.maze.rows) / 2,
  };
}

function hash2(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function cellCenter(geo, x, y) {
  return { px: geo.ox + (x + 0.5) * geo.cell, py: geo.oy + (y + 0.5) * geo.cell };
}

function drawGround(ctx, run, geo, nowMs) {
  const { cols, rows } = run.maze;
  const grad = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height);
  grad.addColorStop(0, '#232c52');
  grad.addColorStop(1, '#161d38');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  // Fireflies drifting over the dusk garden.
  for (let i = 0; i < 26; i++) {
    const fx = (hash2(i, 7, 1) * ctx.canvas.width + nowMs * 0.004 * (0.4 + hash2(i, 7, 2))) % ctx.canvas.width;
    const fy = hash2(i, 13, 3) * ctx.canvas.height + Math.sin(nowMs / 900 + i) * 7;
    const glow = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(nowMs / 420 + i * 1.7));
    ctx.fillStyle = 'rgba(255, 214, 130,' + glow.toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(fx, fy, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const seen = run.explored.has(key(x, y));
      const px = geo.ox + x * geo.cell;
      const py = geo.oy + y * geo.cell;
      if (seen) {
        const warm = 0.9 + hash2(x, y, 4) * 0.2;
        ctx.fillStyle = 'rgb(' + Math.round(96 * warm) + ',' + Math.round(88 * warm) + ',' + Math.round(58 * warm) + ')';
      } else {
        ctx.fillStyle = hash2(x, y, 5) > 0.5 ? '#1d2748' : '#1a2342';
      }
      ctx.fillRect(px, py, geo.cell + 0.5, geo.cell + 0.5);
      if (seen) {
        // Cobble speckle on lit corridors.
        ctx.fillStyle = 'rgba(255, 236, 190, 0.13)';
        for (let s = 0; s < 3; s++) {
          const sx = px + hash2(x, y, 10 + s) * geo.cell;
          const sy = py + hash2(x, y, 20 + s) * geo.cell;
          ctx.beginPath();
          ctx.arc(sx, sy, geo.cell * 0.045, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

function drawHedges(ctx, run, geo) {
  const { cols, rows } = run.maze;
  const thick = Math.max(5, geo.cell * 0.24);
  ctx.lineCap = 'round';

  const segment = (x1, y1, x2, y2, seen, seedA, seedB) => {
    // Shadow pass, body pass, leafy highlight pass.
    ctx.strokeStyle = 'rgba(6, 10, 8, 0.55)';
    ctx.lineWidth = thick + 3;
    ctx.beginPath();
    ctx.moveTo(x1, y1 + 2);
    ctx.lineTo(x2, y2 + 2);
    ctx.stroke();

    ctx.strokeStyle = seen ? '#2e5d40' : '#22355c';
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = seen ? 'rgba(110, 190, 120, 0.75)' : 'rgba(90, 120, 190, 0.5)';
    ctx.lineWidth = Math.max(2, thick * 0.34);
    ctx.beginPath();
    ctx.moveTo(x1, y1 - thick * 0.16);
    ctx.lineTo(x2, y2 - thick * 0.16);
    ctx.stroke();

    // Leaf blobs so hedges read as plants, not lines.
    const blobs = 3;
    for (let i = 0; i < blobs; i++) {
      const t = (i + 0.5) / blobs;
      const bx = x1 + (x2 - x1) * t + (hash2(seedA, seedB, i) - 0.5) * thick * 0.5;
      const by = y1 + (y2 - y1) * t + (hash2(seedB, seedA, i + 9) - 0.5) * thick * 0.5;
      ctx.fillStyle = seen
        ? 'rgba(' + (52 + Math.round(hash2(seedA, i, 3) * 40)) + ',128,74,0.9)'
        : 'rgba(46,66,116,0.9)';
      ctx.beginPath();
      ctx.arc(bx, by, thick * (0.34 + hash2(seedA, seedB, i + 4) * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }
  };

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cell = run.maze.at(x, y);
      const seen = run.explored.has(key(x, y));
      const px = geo.ox + x * geo.cell;
      const py = geo.oy + y * geo.cell;
      if (cell.walls.n) segment(px, py, px + geo.cell, py, seen, x * 3 + 1, y * 5);
      if (cell.walls.w) segment(px, py, px, py + geo.cell, seen, x * 7, y * 3 + 2);
      if (y === rows - 1 && cell.walls.s) segment(px, py + geo.cell, px + geo.cell, py + geo.cell, seen, x * 3, y * 5 + 1);
      if (x === cols - 1 && cell.walls.e) segment(px + geo.cell, py, px + geo.cell, py + geo.cell, seen, x * 7 + 1, y * 3);
    }
  }
}

function drawGate(ctx, run, geo, nowMs) {
  const { px, py } = cellCenter(geo, run.exit.x, run.exit.y);
  const open = gateOpen(run);
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 380);
  const radius = geo.cell * (0.95 + pulse * 0.22);

  // Beacon: the way out is always findable, locked or not.
  const beacon = ctx.createRadialGradient(px, py, 2, px, py, radius * 1.9);
  beacon.addColorStop(0, open ? 'rgba(150,255,170,0.55)' : 'rgba(255,170,70,0.5)');
  beacon.addColorStop(1, 'rgba(255,170,70,0)');
  ctx.fillStyle = beacon;
  ctx.beginPath();
  ctx.arc(px, py, radius * 1.9, 0, Math.PI * 2);
  ctx.fill();

  const w = geo.cell * 0.72;
  const h = geo.cell * 0.92;
  // Stone arch.
  ctx.fillStyle = '#8d93b8';
  ctx.strokeStyle = '#565e86';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px - w / 2, py + h / 2);
  ctx.lineTo(px - w / 2, py - h * 0.08);
  ctx.quadraticCurveTo(px, py - h * 0.72, px + w / 2, py - h * 0.08);
  ctx.lineTo(px + w / 2, py + h / 2);
  ctx.lineTo(px + w * 0.3, py + h / 2);
  ctx.lineTo(px + w * 0.3, py - h * 0.02);
  ctx.quadraticCurveTo(px, py - h * 0.44, px - w * 0.3, py - h * 0.02);
  ctx.lineTo(px - w * 0.3, py + h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Door glow inside the arch.
  const door = ctx.createLinearGradient(px, py - h / 2, px, py + h / 2);
  if (open) {
    door.addColorStop(0, '#d8ffd2');
    door.addColorStop(1, '#5ecf6e');
  } else {
    door.addColorStop(0, '#ffd98a');
    door.addColorStop(1, '#c96a1e');
  }
  ctx.fillStyle = door;
  ctx.beginPath();
  ctx.moveTo(px - w * 0.3, py + h / 2);
  ctx.lineTo(px - w * 0.3, py - h * 0.02);
  ctx.quadraticCurveTo(px, py - h * 0.44, px + w * 0.3, py - h * 0.02);
  ctx.lineTo(px + w * 0.3, py + h / 2);
  ctx.closePath();
  ctx.fill();

  if (!open) {
    // Padlock + shard pips showing what the gate still wants.
    ctx.strokeStyle = '#3a2c18';
    ctx.lineWidth = Math.max(2, geo.cell * 0.07);
    ctx.beginPath();
    ctx.arc(px, py + geo.cell * 0.02, geo.cell * 0.13, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#4a3517';
    const lockW = geo.cell * 0.34;
    const lockH = geo.cell * 0.3;
    ctx.beginPath();
    ctx.roundRect(px - lockW / 2, py + geo.cell * 0.02, lockW, lockH, 3);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(px, py + geo.cell * 0.15, geo.cell * 0.045, 0, Math.PI * 2);
    ctx.fill();

    const total = run.shards.length;
    const got = shardsCollected(run);
    for (let i = 0; i < total; i++) {
      const pipX = px + (i - (total - 1) / 2) * geo.cell * 0.22;
      const pipY = py - geo.cell * 0.62;
      ctx.fillStyle = i < got ? '#ffb347' : 'rgba(20,26,46,0.85)';
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pipX, pipY - geo.cell * 0.09);
      ctx.lineTo(pipX + geo.cell * 0.07, pipY);
      ctx.lineTo(pipX, pipY + geo.cell * 0.09);
      ctx.lineTo(pipX - geo.cell * 0.07, pipY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

function drawShard(ctx, geo, shard, nowMs) {
  const { px, py } = cellCenter(geo, shard.x, shard.y);
  const bob = Math.sin(nowMs / 340 + shard.x * 1.3 + shard.y) * geo.cell * 0.05;
  const glow = ctx.createRadialGradient(px, py + bob, 1, px, py + bob, geo.cell * 0.85);
  glow.addColorStop(0, 'rgba(255,180,80,0.65)');
  glow.addColorStop(1, 'rgba(255,140,50,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py + bob, geo.cell * 0.85, 0, Math.PI * 2);
  ctx.fill();

  const s = geo.cell * 0.3;
  ctx.fillStyle = '#ffb347';
  ctx.strokeStyle = '#ff7b33';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px, py + bob - s);
  ctx.lineTo(px + s * 0.62, py + bob);
  ctx.lineTo(px, py + bob + s);
  ctx.lineTo(px - s * 0.62, py + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.moveTo(px, py + bob - s * 0.55);
  ctx.lineTo(px + s * 0.3, py + bob);
  ctx.lineTo(px, py + bob + s * 0.55);
  ctx.lineTo(px - s * 0.3, py + bob);
  ctx.closePath();
  ctx.fill();
}

function drawThorns(ctx, geo, x, y) {
  const { px, py } = cellCenter(geo, x, y);
  ctx.strokeStyle = '#7a2e44';
  ctx.lineWidth = Math.max(2, geo.cell * 0.06);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const angle = hash2(x, y, i) * Math.PI * 2;
    const len = geo.cell * (0.24 + hash2(y, x, i) * 0.18);
    const x1 = px + Math.cos(angle) * len * 0.3;
    const y1 = py + Math.sin(angle) * len * 0.3;
    const x2 = px + Math.cos(angle) * len;
    const y2 = py + Math.sin(angle) * len;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2 + (hash2(x, i, 8) - 0.5) * 8, (y1 + y2) / 2, x2, y2);
    ctx.stroke();
    ctx.fillStyle = '#c94f6d';
    ctx.beginPath();
    ctx.arc(x2, y2, Math.max(1.8, geo.cell * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawVine(ctx, geo, vine) {
  const { px, py } = cellCenter(geo, vine.x, vine.y);
  const half = geo.cell * 0.46;
  ctx.lineCap = 'round';
  if (vine.cut) {
    ctx.strokeStyle = 'rgba(90,140,90,0.7)';
    ctx.lineWidth = Math.max(2, geo.cell * 0.07);
    ctx.beginPath();
    ctx.moveTo(px - half, py + half * 0.7);
    ctx.quadraticCurveTo(px, py + half, px + half * 0.4, py + half * 0.55);
    ctx.stroke();
    return;
  }
  for (let i = 0; i < 5; i++) {
    const offset = (i - 2) * geo.cell * 0.17;
    ctx.strokeStyle = i % 2 ? '#3f7d4e' : '#2e5d40';
    ctx.lineWidth = Math.max(3, geo.cell * 0.11);
    ctx.beginPath();
    ctx.moveTo(px + offset, py - half);
    ctx.bezierCurveTo(px + offset + geo.cell * 0.22, py - half * 0.3, px + offset - geo.cell * 0.22, py + half * 0.3, px + offset, py + half);
    ctx.stroke();
    ctx.fillStyle = '#6abe78';
    ctx.beginPath();
    ctx.ellipse(px + offset + geo.cell * 0.1, py - half * 0.35, geo.cell * 0.11, geo.cell * 0.06, 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Little sign: this way is shut until cut.
  ctx.fillStyle = '#f3e5c3';
  ctx.strokeStyle = '#8a6a3a';
  ctx.lineWidth = 1.4;
  const signW = geo.cell * 0.52;
  const signH = geo.cell * 0.3;
  ctx.beginPath();
  ctx.roundRect(px - signW / 2, py - signH / 2, signW, signH, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5a4020';
  ctx.font = 'bold ' + Math.max(9, geo.cell * 0.2) + 'px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VINE', px, py + 1);
}

function drawShearsPickup(ctx, geo, spot, nowMs) {
  const { px, py } = cellCenter(geo, spot.x, spot.y);
  const bob = Math.sin(nowMs / 300) * geo.cell * 0.04;
  const glow = ctx.createRadialGradient(px, py + bob, 1, px, py + bob, geo.cell * 0.7);
  glow.addColorStop(0, 'rgba(127,212,193,0.55)');
  glow.addColorStop(1, 'rgba(127,212,193,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py + bob, geo.cell * 0.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#bff3e6';
  ctx.lineWidth = Math.max(2.4, geo.cell * 0.08);
  ctx.lineCap = 'round';
  const s = geo.cell * 0.3;
  ctx.beginPath();
  ctx.moveTo(px - s, py + bob - s);
  ctx.lineTo(px + s * 0.55, py + bob + s * 0.4);
  ctx.moveTo(px - s, py + bob + s);
  ctx.lineTo(px + s * 0.55, py + bob - s * 0.4);
  ctx.stroke();
  for (const dy of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(px + s * 0.78, py + bob + dy * s * 0.55, geo.cell * 0.11, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawChalk(ctx, geo, k) {
  const [x, y] = k.split(',').map(Number);
  const { px, py } = cellCenter(geo, x, y);
  const s = geo.cell * 0.24;
  ctx.strokeStyle = 'rgba(255,250,235,0.92)';
  ctx.lineWidth = Math.max(2.4, geo.cell * 0.08);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px - s, py - s);
  ctx.lineTo(px + s, py + s);
  ctx.moveTo(px + s, py - s);
  ctx.lineTo(px - s, py + s);
  ctx.stroke();
}

function drawKeeper(ctx, run, geo, nowMs) {
  const px = geo.ox + (run.renderPos.x + 0.5) * geo.cell;
  const py = geo.oy + (run.renderPos.y + 0.5) * geo.cell;
  const cell = geo.cell;

  // Lantern light pool.
  const flicker = 1 + Math.sin(nowMs / 130) * 0.035 + Math.sin(nowMs / 47) * 0.02;
  const light = ctx.createRadialGradient(px, py, cell * 0.2, px, py, cell * 2.7 * flicker);
  light.addColorStop(0, 'rgba(255, 205, 110, 0.5)');
  light.addColorStop(0.55, 'rgba(255, 170, 80, 0.18)');
  light.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(px, py, cell * 2.7 * flicker, 0, Math.PI * 2);
  ctx.fill();

  const bob = Math.sin(nowMs / 180) * cell * 0.02;
  const face = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[run.facing] || [1, 0];

  // Cloak.
  ctx.fillStyle = '#7a3b2e';
  ctx.strokeStyle = '#54261c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px, py - cell * 0.34 + bob);
  ctx.quadraticCurveTo(px + cell * 0.34, py - cell * 0.05 + bob, px + cell * 0.3, py + cell * 0.38);
  ctx.quadraticCurveTo(px, py + cell * 0.48, px - cell * 0.3, py + cell * 0.38);
  ctx.quadraticCurveTo(px - cell * 0.34, py - cell * 0.05 + bob, px, py - cell * 0.34 + bob);
  ctx.fill();
  ctx.stroke();

  // Hood + face.
  ctx.fillStyle = '#93503c';
  ctx.beginPath();
  ctx.arc(px, py - cell * 0.2 + bob, cell * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd9b0';
  ctx.beginPath();
  ctx.arc(px + face[0] * cell * 0.05, py - cell * 0.18 + bob + face[1] * cell * 0.03, cell * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#33241a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(
      px + face[0] * cell * 0.09 + side * cell * 0.055 * (face[1] !== 0 ? 1 : 0.4),
      py - cell * 0.19 + bob + face[1] * cell * 0.05,
      Math.max(1.4, cell * 0.028),
      0, Math.PI * 2,
    );
    ctx.fill();
  }

  // Lantern held out toward the facing direction.
  const lx = px + (face[0] || 0.8) * cell * 0.42;
  const ly = py + cell * 0.08 + face[1] * cell * 0.2 + bob;
  ctx.strokeStyle = '#3a2c18';
  ctx.lineWidth = Math.max(2, cell * 0.05);
  ctx.beginPath();
  ctx.moveTo(px + face[0] * cell * 0.2, py + cell * 0.02 + bob);
  ctx.lineTo(lx, ly - cell * 0.16);
  ctx.stroke();
  const lampGlow = ctx.createRadialGradient(lx, ly, 1, lx, ly, cell * 0.55);
  lampGlow.addColorStop(0, 'rgba(255,230,160,0.95)');
  lampGlow.addColorStop(1, 'rgba(255,170,70,0)');
  ctx.fillStyle = lampGlow;
  ctx.beginPath();
  ctx.arc(lx, ly, cell * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a3517';
  const lampW = cell * 0.24;
  const lampH = cell * 0.32;
  ctx.beginPath();
  ctx.roundRect(lx - lampW / 2, ly - lampH / 2, lampW, lampH, 3);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.roundRect(lx - lampW * 0.32, ly - lampH * 0.34, lampW * 0.64, lampH * 0.68, 2);
  ctx.fill();
}

export function drawBoard(ctx, run, nowMs) {
  const geo = boardGeometry(run, ctx.canvas);
  ctx.save();
  if (nowMs < run.shakeUntil) {
    const t = Math.min(1, (run.shakeUntil - nowMs) / 320);
    ctx.translate(Math.sin(nowMs / 22) * 5 * t, Math.cos(nowMs / 19) * 4 * t);
  }

  drawGround(ctx, run, geo, nowMs);

  // Start marker, nudged inward so the label never clips the hedge.
  const startC = cellCenter(geo, run.start.x, run.start.y);
  ctx.fillStyle = 'rgba(20,26,46,0.72)';
  const labelW = geo.cell * 1.5;
  const labelH = geo.cell * 0.42;
  const labelX = Math.max(geo.ox + labelW / 2, Math.min(startC.px + geo.cell * 0.3, geo.ox + run.maze.cols * geo.cell - labelW / 2));
  ctx.beginPath();
  ctx.roundRect(labelX - labelW / 2, startC.py - labelH - geo.cell * 0.04, labelW, labelH, 5);
  ctx.fill();
  ctx.fillStyle = '#f3e5c3';
  ctx.font = 'bold ' + Math.max(10, geo.cell * 0.3) + 'px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('START', labelX, startC.py - labelH / 2 - geo.cell * 0.04);

  for (const k of run.thornSet) {
    const [x, y] = k.split(',').map(Number);
    if (run.explored.has(k)) drawThorns(ctx, geo, x, y);
  }
  for (const shard of run.shards) {
    if (!shard.taken && run.explored.has(key(shard.x, shard.y))) drawShard(ctx, geo, shard, nowMs);
  }
  if (run.shearsPickup && !run.shearsPickup.taken && run.explored.has(key(run.shearsPickup.x, run.shearsPickup.y))) {
    drawShearsPickup(ctx, geo, run.shearsPickup, nowMs);
  }
  for (const vine of run.vines) {
    if (run.explored.has(key(vine.x, vine.y))) drawVine(ctx, geo, vine);
  }
  for (const k of run.chalk) drawChalk(ctx, geo, k);

  drawHedges(ctx, run, geo);
  drawGate(ctx, run, geo, nowMs);
  drawKeeper(ctx, run, geo, nowMs);

  // Flare ring.
  if (nowMs < run.flareUntil) {
    const left = (run.flareUntil - nowMs) / 2600;
    const px = geo.ox + (run.renderPos.x + 0.5) * geo.cell;
    const py = geo.oy + (run.renderPos.y + 0.5) * geo.cell;
    ctx.strokeStyle = 'rgba(255, 220, 150,' + (0.75 * left).toFixed(3) + ')';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px, py, geo.cell * 5.2 * (1 - left * 0.55), 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
  return geo;
}

// Which cell a board click landed on (null outside the maze).
export function cellFromPoint(run, canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const px = (clientX - rect.left) * scaleX;
  const py = (clientY - rect.top) * scaleY;
  const geo = boardGeometry(run, canvas);
  const x = Math.floor((px - geo.ox) / geo.cell);
  const y = Math.floor((py - geo.oy) / geo.cell);
  if (!run.maze.at(x, y)) return null;
  return { x, y };
}

export { DIRS };
