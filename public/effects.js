// Small synthesized sounds (Web Audio, no files): reel ticks, a landing thunk, and a final chord.

let ac = null;
let look = 'modern'; // 'retro' swaps in clunkier, VCR-ish sounds
let muted = (() => {
  try {
    return localStorage.getItem('mp_muted') === '1';
  } catch {
    return false;
  }
})();

const audio = () => {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
};

function blip(a, { type = 'triangle', from, to, at = 0, peak = 0.15, len = 0.05 }) {
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}

export const sound = {
  get muted() {
    return muted;
  },
  setMuted(v) {
    muted = v;
    try {
      localStorage.setItem('mp_muted', v ? '1' : '0');
    } catch {}
  },
  setLook(v) {
    look = v;
  },
  unlock() {
    if (!muted) audio();
  },
  /** A reel card passing the payline. Pitch rises a little with speed. */
  tick(speed = 0) {
    if (muted) return;
    const a = audio();
    if (!a) return;
    if (look === 'retro') blip(a, { type: 'square', from: 420 + Math.min(speed, 4) * 60, to: 160, peak: 0.05, len: 0.03 });
    else blip(a, { from: 1300 + Math.min(speed, 4) * 180 + Math.random() * 100, to: 480, peak: 0.09, len: 0.035 });
  },
  /** A reel locking into place. In retro it's a tape dropping into a VCR. */
  land(index = 0) {
    if (muted) return;
    const a = audio();
    if (!a) return;
    if (look === 'retro') {
      blip(a, { type: 'square', from: 110, to: 45, peak: 0.16, len: 0.12 });
      blip(a, { type: 'sawtooth', from: 2200 - index * 200, to: 900, at: 0.05, peak: 0.03, len: 0.04 });
      return;
    }
    blip(a, { type: 'sine', from: 180, to: 70, peak: 0.32, len: 0.16 });
    blip(a, { type: 'square', from: 900 + index * 140, to: 600, peak: 0.05, len: 0.05 });
  },
  /** Paper sliding off the counter: a short burst of filtered noise. */
  rustle() {
    if (muted) return;
    const a = audio();
    if (!a) return;
    const len = 0.22;
    const buf = a.createBuffer(1, Math.floor(a.sampleRate * len), a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const src = a.createBufferSource();
    src.buffer = buf;
    const bp = a.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 0.8;
    const g = a.createGain();
    g.gain.value = 0.22;
    src.connect(bp).connect(g).connect(a.destination);
    src.start();
  },
  /** The ticket turns over. */
  reveal() {
    if (muted) return;
    const a = audio();
    if (!a) return;
    [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => blip(a, { type: 'sine', from: f, at: i * 0.06, peak: 0.1, len: i === 3 ? 0.8 : 0.35 }));
  },
  /** Three reels lined up on one title. */
  jackpot() {
    if (muted) return;
    const a = audio();
    if (!a) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => blip(a, { from: f, at: 0.04 + i * 0.075, peak: 0.13, len: i === 4 ? 0.9 : 0.4 }));
  },
  /** All reels have landed. */
  done() {
    if (muted) return;
    const a = audio();
    if (!a) return;
    [523.25, 659.25, 783.99].forEach((f, i) => blip(a, { from: f, at: 0.05 + i * 0.07, peak: 0.12, len: 0.45 }));
  },
};
