// Tiny synthesized sound effects — no audio files, just WebAudio oscillators.
let context = null;
let muted = false;

function ensureContext() {
  if (!context) {
    const Factory = window.AudioContext || window.webkitAudioContext;
    if (!Factory) return null;
    context = new Factory();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, startOffset, duration, type, volume) {
  const ctx = ensureContext();
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + startOffset;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

export function playEvent(event) {
  if (muted) return;
  switch (event) {
    case 'step':
      tone(190 + Math.random() * 40, 0, 0.07, 'triangle', 0.05);
      break;
    case 'bump':
      tone(95, 0, 0.1, 'sine', 0.09);
      break;
    case 'shard':
      tone(880, 0, 0.16, 'sine', 0.12);
      tone(1318, 0.09, 0.22, 'sine', 0.1);
      break;
    case 'shears':
      tone(660, 0, 0.12, 'triangle', 0.1);
      tone(990, 0.08, 0.16, 'triangle', 0.09);
      break;
    case 'cut':
      tone(1400, 0, 0.06, 'square', 0.045);
      tone(700, 0.07, 0.14, 'triangle', 0.09);
      break;
    case 'vine':
    case 'locked':
      tone(220, 0, 0.14, 'sawtooth', 0.05);
      tone(185, 0.1, 0.18, 'sawtooth', 0.05);
      break;
    case 'thorn':
      tone(320, 0, 0.1, 'square', 0.07);
      tone(210, 0.07, 0.16, 'square', 0.07);
      break;
    case 'flare':
      tone(520, 0, 0.3, 'sine', 0.08);
      tone(1040, 0.12, 0.34, 'sine', 0.07);
      break;
    case 'chalk':
      tone(480, 0, 0.08, 'triangle', 0.06);
      break;
    case 'win':
      [523, 659, 784, 1046].forEach((freq, i) => tone(freq, i * 0.13, 0.34, 'sine', 0.11));
      break;
    default:
      break;
  }
}
