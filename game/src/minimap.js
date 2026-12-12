// The parchment map: blank at first, inked in wherever the lantern has been.
import { key } from './maze.js';
import { gateOpen } from './state.js';

function parchmentBase(ctx) {
  const { width, height } = ctx.canvas;
  const grad = ctx.createRadialGradient(width / 2, height / 2, 30, width / 2, height / 2, width * 0.72);
  grad.addColorStop(0, '#f7ead0');
  grad.addColorStop(0.75, '#eed9ae');
  grad.addColorStop(1, '#dcc08d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Age spots and a hand-drawn border.
  ctx.fillStyle = 'rgba(160, 120, 60, 0.16)';
  const spots = [[42, 58, 16], [268, 44, 11], [250, 262, 19], [58, 250, 12], [150, 282, 9]];
  for (const [x, y, r] of spots) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(122, 90, 44, 0.85)';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(9, 9, width - 18, height - 18);
  ctx.lineWidth = 1;
  ctx.strokeRect(15, 15, width - 30, height - 30);
}

export function drawMinimap(ctx, run, nowMs) {
  const { width, height } = ctx.canvas;
  parchmentBase(ctx);

  const pad = 26;
  const cell = Math.min((width - pad * 2) / run.maze.cols, (height - pad * 2) / run.maze.rows);
  const ox = (width - cell * run.maze.cols) / 2;
  const oy = (height - cell * run.maze.rows) / 2;
  const center = (x, y) => ({ px: ox + (x + 0.5) * cell, py: oy + (y + 0.5) * cell });

  // Explored corridors are washed in warm ink; the rest stays blank parchment.
  for (let y = 0; y < run.maze.rows; y++) {
    for (let x = 0; x < run.maze.cols; x++) {
      if (!run.explored.has(key(x, y))) continue;
      ctx.fillStyle = 'rgba(214, 164, 92, 0.5)';
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
    }
  }

  // Ink walls only where explored — the map literally fills as you go.
  ctx.strokeStyle = '#4a3517';
  ctx.lineWidth = Math.max(1.6, cell * 0.16);
  ctx.lineCap = 'round';
  for (let y = 0; y < run.maze.rows; y++) {
    for (let x = 0; x < run.maze.cols; x++) {
      if (!run.explored.has(key(x, y))) continue;
      const cellData = run.maze.at(x, y);
      const px = ox + x * cell;
      const py = oy + y * cell;
      ctx.beginPath();
      if (cellData.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (cellData.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (y === run.maze.rows - 1 && cellData.walls.s) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (x === run.maze.cols - 1 && cellData.walls.e) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      ctx.stroke();
    }
  }

  // Chalk crosses the keeper left behind.
  ctx.strokeStyle = '#7a4a8a';
  ctx.lineWidth = Math.max(1.6, cell * 0.14);
  for (const k of run.chalk) {
    const [x, y] = k.split(',').map(Number);
    const { px, py } = center(x, y);
    const s = cell * 0.26;
    ctx.beginPath();
    ctx.moveTo(px - s, py - s);
    ctx.lineTo(px + s, py + s);
    ctx.moveTo(px + s, py - s);
    ctx.lineTo(px - s, py + s);
    ctx.stroke();
  }

  // Thorns and vines the lantern has found.
  for (const k of run.thornSet) {
    if (!run.explored.has(k)) continue;
    const [x, y] = k.split(',').map(Number);
    const { px, py } = center(x, y);
    ctx.fillStyle = '#c94f6d';
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2, cell * 0.16), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const vine of run.vines) {
    if (!run.explored.has(key(vine.x, vine.y))) continue;
    const { px, py } = center(vine.x, vine.y);
    ctx.strokeStyle = vine.cut ? 'rgba(90,140,90,0.8)' : '#2e7d4e';
    ctx.lineWidth = Math.max(2, cell * 0.2);
    ctx.beginPath();
    ctx.moveTo(px - cell * 0.34, py + cell * 0.34);
    ctx.lineTo(px + cell * 0.34, py - cell * 0.34);
    ctx.stroke();
  }

  // Uncollected shards glimmer once seen.
  for (const shard of run.shards) {
    if (shard.taken || !run.explored.has(key(shard.x, shard.y))) continue;
    const { px, py } = center(shard.x, shard.y);
    const s = cell * 0.34;
    ctx.fillStyle = '#ff8c33';
    ctx.strokeStyle = '#a34d12';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px, py - s);
    ctx.lineTo(px + s * 0.62, py);
    ctx.lineTo(px, py + s);
    ctx.lineTo(px - s * 0.62, py);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // The gate is marked from the start — a rumour in the corner of the map.
  const gate = center(run.exit.x, run.exit.y);
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 380);
  ctx.fillStyle = gateOpen(run) ? '#3f9e4d' : '#c96a1e';
  ctx.strokeStyle = '#4a3517';
  ctx.lineWidth = 1.6;
  const gs = cell * (0.42 + pulse * 0.08);
  ctx.beginPath();
  ctx.moveTo(gate.px - gs, gate.py + gs);
  ctx.lineTo(gate.px - gs, gate.py - gs * 0.2);
  ctx.quadraticCurveTo(gate.px, gate.py - gs * 1.25, gate.px + gs, gate.py - gs * 0.2);
  ctx.lineTo(gate.px + gs, gate.py + gs);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#4a3517';
  const gateLabelW = Math.max(34, cell * 2.1);
  const gateLabelH = Math.max(13, cell * 0.72);
  const gateLabelY = Math.min(gate.py + gs + gateLabelH * 0.62, height - 30);
  ctx.beginPath();
  ctx.roundRect(gate.px - gateLabelW / 2, gateLabelY - gateLabelH / 2, gateLabelW, gateLabelH, 4);
  ctx.fill();
  ctx.fillStyle = '#ffe9bd';
  ctx.font = 'bold ' + Math.max(9, cell * 0.52) + 'px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GATE', gate.px, gateLabelY + 0.5);

  // Start flag.
  const start = center(run.start.x, run.start.y);
  ctx.fillStyle = '#4a3517';
  ctx.beginPath();
  ctx.arc(start.px, start.py, Math.max(2.2, cell * 0.18), 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold ' + Math.max(8, cell * 0.44) + 'px Georgia, serif';
  ctx.fillText('START', start.px + cell * 0.4, start.py - cell * 0.5);

  // The keeper, as a lantern dot with a soft halo.
  const me = center(run.renderPos.x, run.renderPos.y);
  const halo = ctx.createRadialGradient(me.px, me.py, 1, me.px, me.py, cell * 1.15);
  halo.addColorStop(0, 'rgba(255,170,60,0.75)');
  halo.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(me.px, me.py, cell * 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff7b33';
  ctx.strokeStyle = '#fff6dd';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(me.px, me.py, Math.max(3, cell * 0.3), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Compass rose in the blank corner.
  const cx = width - 42;
  const cy = 42;
  ctx.strokeStyle = 'rgba(122, 90, 44, 0.9)';
  ctx.fillStyle = 'rgba(122, 90, 44, 0.9)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - 14);
  ctx.lineTo(cx + 4.5, cy);
  ctx.lineTo(cx, cy + 14);
  ctx.lineTo(cx - 4.5, cy);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText('N', cx, cy - 21);

  // How much of the maze the map knows.
  const known = Math.round((run.explored.size / (run.maze.cols * run.maze.rows)) * 100);
  ctx.fillStyle = '#6a4c22';
  ctx.font = 'italic bold 13px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Mapped ' + known + '%', 24, height - 24);
}
