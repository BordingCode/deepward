// Soft procedural sound. Pentatonic notes, gentle envelopes, nothing harsh.
let ctx = null, master = null, muted = localStorage.getItem('deepward_muted') === '1';
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
  } catch (e) { ctx = null; }
}
export function isMuted() { return muted; }
export function setMuted(m) {
  muted = m; localStorage.setItem('deepward_muted', m ? '1' : '0');
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.55, ctx.currentTime, 0.05);
}

function tone(freq, { dur = 0.25, type = 'sine', vol = 0.2, attack = 0.005, delay = 0, slide = 0 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), gn = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.exponentialRampToValueAtTime(vol, t + attack);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dur + 0.02);
}

let noiseBuf = null;
function noise({ dur = 0.08, freq = 800, q = 1, vol = 0.25, delay = 0, type = 'lowpass' } = {}) {
  if (!ctx || muted) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const gn = ctx.createGain();
  gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(gn); gn.connect(master);
  src.start(t, Math.random() * 0.3); src.stop(t + dur + 0.02);
}
const note = (i, base = 392) => base * Math.pow(2, PENTA[i % PENTA.length] / 12);

export const sfx = {
  crumble(mat) { if (mat === 'glass') tone(1320, { dur: 0.3, type: 'triangle', vol: 0.08 }); noise({ dur: 0.22, freq: mat === 'hard' || mat === 'glass' ? 900 : 420, vol: 0.28 }); tone(110, { dur: 0.12, type: 'sine', vol: 0.12, slide: 0.6 }); },
  ore(n) { tone(note(n + 2), { dur: 0.35, type: 'triangle', vol: 0.16 }); tone(note(n + 4), { dur: 0.4, type: 'sine', vol: 0.1, delay: 0.07 }); },
  step() { noise({ dur: 0.03, freq: 300, vol: 0.06 }); },
  ladder() { tone(330, { dur: 0.07, type: 'triangle', vol: 0.12 }); tone(262, { dur: 0.08, type: 'triangle', vol: 0.1, delay: 0.06 }); },
  land(dmg) { noise({ dur: 0.14, freq: 260, vol: dmg ? 0.4 : 0.18 }); if (dmg) tone(196, { dur: 0.3, type: 'sine', vol: 0.18, slide: 0.5 }); },
  nope() { tone(220, { dur: 0.1, type: 'triangle', vol: 0.1 }); tone(196, { dur: 0.12, type: 'triangle', vol: 0.09, delay: 0.08 }); },
  low() { tone(note(3, 196), { dur: 0.4, vol: 0.14 }); tone(note(1, 196), { dur: 0.5, vol: 0.12, delay: 0.18 }); },
  beat() { tone(70, { dur: 0.13, vol: 0.28, slide: 0.7 }); tone(66, { dur: 0.13, vol: 0.2, delay: 0.17, slide: 0.7 }); },
  faint() { [4, 3, 1, 0].forEach((n, i) => tone(note(n, 262), { dur: 0.6, vol: 0.12, delay: i * 0.22, type: 'triangle' })); },
  surface() { [0, 2, 4].forEach((n, i) => tone(note(n, 392), { dur: 0.5, vol: 0.1, delay: i * 0.09 })); },
  recover() { [0, 2, 4, 5, 7].forEach((n, i) => tone(note(n, 392), { dur: 0.4, vol: 0.12, delay: i * 0.07, type: 'triangle' })); },
  reel() { for (let i = 0; i < 6; i++) tone(300 + i * 40, { dur: 0.05, type: 'triangle', vol: 0.07, delay: i * 0.07 }); },
  creak(mat) { // wood-and-stone groan: unmistakable, not harsh
    tone(mat === 'hard' ? 98 : 130, { dur: 0.5, type: 'triangle', vol: 0.12, slide: 0.85 });
    noise({ dur: 0.35, freq: 1400, q: 6, vol: 0.06, type: 'bandpass', delay: 0.05 });
    noise({ dur: 0.25, freq: 2200, q: 1, vol: 0.05, type: 'highpass', delay: 0.4 });
  },
  rumble() { noise({ dur: 0.4, freq: 160, vol: 0.3 }); },
  thud(dist) { noise({ dur: 0.25, freq: 200, vol: Math.min(0.5, 0.25 + dist * 0.05) }); tone(70, { dur: 0.25, vol: 0.2, slide: 0.6 }); },
  oil() { [0, 4, 7].forEach((n, i) => tone(note(n, 330), { dur: 0.35, type: 'sine', vol: 0.1, delay: i * 0.05 })); },
  dig(mat) {
    if (mat === 'glass') { tone(880 + Math.random() * 200, { dur: 0.08, type: 'triangle', vol: 0.08 }); noise({ dur: 0.05, freq: 3000, q: 3, vol: 0.12, type: 'bandpass' }); return; }
    if (mat === 'wood') { noise({ dur: 0.06, freq: 700, q: 2, vol: 0.2, type: 'bandpass' }); tone(240, { dur: 0.06, type: 'triangle', vol: 0.08 }); return; }
    if (mat === 'hard') { noise({ dur: 0.07, freq: 1800, q: 2, vol: 0.18, type: 'bandpass' }); tone(170 + Math.random() * 30, { dur: 0.06, type: 'triangle', vol: 0.08 }); }
    else noise({ dur: 0.09, freq: 520 + Math.random() * 120, vol: 0.26 });
  },
  crit() { tone(1175, { dur: 0.08, type: 'square', vol: 0.05 }); tone(1568, { dur: 0.12, type: 'triangle', vol: 0.07, delay: 0.04 }); },
  blast() { noise({ dur: 0.5, freq: 300, vol: 0.5 }); tone(60, { dur: 0.4, vol: 0.3, slide: 0.5 }); noise({ dur: 0.3, freq: 2400, vol: 0.12, type: 'highpass', delay: 0.05 }); },
  hiss() { noise({ dur: 0.9, freq: 5000, q: 1, vol: 0.12, type: 'highpass' }); },
  boom() { noise({ dur: 0.35, freq: 600, vol: 0.4 }); tone(90, { dur: 0.3, vol: 0.2, slide: 0.5 }); },
  lava() { for (let i = 0; i < 4; i++) tone(90 + Math.random() * 60, { dur: 0.12, type: 'sine', vol: 0.12, delay: i * 0.12, slide: 1.4 }); },
  tremor() { noise({ dur: 1.4, freq: 90, vol: 0.45 }); tone(45, { dur: 1.4, vol: 0.25 }); },
  offer() { [0, 4, 7, 12].forEach((n, i) => tone(note(n, 330), { dur: 0.4, type: 'triangle', vol: 0.09, delay: i * 0.06 })); },
  boon() { [7, 9, 12].forEach((n, i) => tone(note(n, 392), { dur: 0.35, type: 'sine', vol: 0.12, delay: i * 0.05 })); },
  curse() { [3, 1, 0].forEach((n, i) => tone(note(n, 147), { dur: 0.5, type: 'sawtooth', vol: 0.05, delay: i * 0.1 })); },
  gate() { [0, 2, 4, 7, 9, 12].forEach((n, i) => tone(note(n, 262), { dur: 0.5, type: 'triangle', vol: 0.1, delay: i * 0.08 })); },
  heartHit() { tone(70, { dur: 0.3, vol: 0.3, slide: 0.8 }); tone(140, { dur: 0.2, type: 'triangle', vol: 0.08 }); },
  drip(deep) { tone(note(5 + Math.floor(Math.random() * 4), 784), { dur: 0.18, vol: 0.035, slide: 0.55 }); if (deep) tone(55, { dur: 1.8, vol: 0.05, attack: 0.6 }); },
  heartBeat(ph) { tone(55, { dur: 0.25, vol: 0.4, slide: 0.7 }); tone(50, { dur: 0.3, vol: 0.35, slide: 0.7, delay: 0.22 }); if (ph > 1) noise({ dur: 0.5, freq: 120, vol: 0.2, delay: 0.1 }); },
  heartBreak() { noise({ dur: 1.5, freq: 400, vol: 0.5 }); [0, 4, 7, 12, 16, 19].forEach((n, i) => tone(note(n, 262), { dur: 1.2, type: 'sine', vol: 0.12, delay: 0.3 + i * 0.15 })); },
  buy() { tone(784, { dur: 0.1, type: 'triangle', vol: 0.1 }); tone(1175, { dur: 0.25, type: 'triangle', vol: 0.1, delay: 0.08 }); },
  mile() { [0, 4, 7, 12, 7, 12].forEach((n, i) => tone(note(n, 392), { dur: 0.3, type: 'triangle', vol: 0.09, delay: i * 0.08 })); },
  coin() { tone(988, { dur: 0.12, type: 'square', vol: 0.05 }); tone(1319, { dur: 0.25, type: 'square', vol: 0.05, delay: 0.07 }); },
  tick(home) { tone(home ? 1320 : 1046, { dur: 0.05, type: 'triangle', vol: 0.035 }); },
  ripple() { for (let i = 0; i < 3; i++) tone(600 + i * 180, { dur: 0.09, type: 'sine', vol: 0.05, delay: i * 0.08, slide: 1.5 }); },
  splash() { noise({ dur: 0.35, freq: 1400, vol: 0.22 }); tone(160, { dur: 0.2, vol: 0.12, slide: 0.5 }); },
  click() { tone(660, { dur: 0.05, type: 'triangle', vol: 0.07 }); },
};
