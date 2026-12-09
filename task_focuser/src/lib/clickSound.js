// A hollow wooden "tock", synthesized with the Web Audio API so no audio file
// is needed. Call it synchronously inside the tap handler: iOS Safari only lets
// audio start during a user gesture.
let ctx;

export function playClick() {
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime + 0.005;

    // The block's body: a warm tone that drops slightly in pitch, plus a faint overtone.
    tone(t, { f: 820, f2: 760, d: 0.09, g: 0.45 });
    tone(t, { f: 1640, d: 0.03, g: 0.08 });
    // The strike: a few milliseconds of band-passed noise.
    noise(t, { d: 0.01, ff: 1500, q: 3, g: 0.6 });
  } catch {
    // Audio is a nicety; never let it break completing a task.
  }
}

// A sine tone with a fast attack and exponential decay.
function tone(t, { f, f2 = f, a = 0.002, d, g }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.setValueAtTime(f, t);
  if (f2 !== f) osc.frequency.exponentialRampToValueAtTime(f2, t + d * 0.7);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(g, t + a);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + a + d + 0.02);
}

// A short burst of band-passed noise that fades out.
function noise(t, { d, ff, q, g }) {
  const len = Math.floor(ctx.sampleRate * d);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = ff;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.value = g;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t);
}
