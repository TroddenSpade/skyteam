/** Tiny synthesised sound palette — no audio files, no network, gentle volumes. */

type Tone = 'click' | 'dice' | 'place' | 'good' | 'bad' | 'win' | 'lose';

let context: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!context) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    return null;
  }
}

function blip(
  ctx: AudioContext,
  frequency: number,
  duration: number,
  options: { type?: OscillatorType; delay?: number; gain?: number; slideTo?: number } = {},
) {
  const start = ctx.currentTime + (options.delay ?? 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = options.type ?? 'sine';
  osc.frequency.setValueAtTime(frequency, start);
  if (options.slideTo) osc.frequency.exponentialRampToValueAtTime(options.slideTo, start + duration);
  const peak = options.gain ?? 0.045;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.03);
}

function noiseBurst(ctx: AudioContext, duration: number, gainValue: number, delay = 0) {
  const sampleRate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(sampleRate * duration)), sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.value = gainValue;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(ctx.currentTime + delay);
}

export function playSound(kind: Tone): void {
  const ctx = getContext();
  if (!ctx) return;
  switch (kind) {
    case 'click':
      blip(ctx, 620, 0.06, { type: 'triangle', gain: 0.025 });
      break;
    case 'dice':
      for (let i = 0; i < 4; i += 1) noiseBurst(ctx, 0.05, 0.035, i * 0.045);
      blip(ctx, 300, 0.08, { type: 'triangle', delay: 0.18, gain: 0.025 });
      break;
    case 'place':
      blip(ctx, 330, 0.09, { type: 'triangle', gain: 0.04 });
      blip(ctx, 495, 0.12, { type: 'sine', delay: 0.06, gain: 0.04 });
      break;
    case 'good':
      blip(ctx, 523.25, 0.12, { type: 'sine', gain: 0.04 });
      blip(ctx, 659.25, 0.14, { type: 'sine', delay: 0.09, gain: 0.04 });
      blip(ctx, 783.99, 0.22, { type: 'sine', delay: 0.18, gain: 0.04 });
      break;
    case 'bad':
      blip(ctx, 220, 0.18, { type: 'sawtooth', gain: 0.035, slideTo: 150 });
      blip(ctx, 165, 0.25, { type: 'sawtooth', delay: 0.12, gain: 0.03, slideTo: 110 });
      break;
    case 'win':
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) =>
        blip(ctx, freq, 0.3, { type: 'triangle', delay: i * 0.12, gain: 0.045 }),
      );
      break;
    case 'lose':
      [392, 329.63, 261.63, 196].forEach((freq, i) =>
        blip(ctx, freq, 0.32, { type: 'sawtooth', delay: i * 0.14, gain: 0.03 }),
      );
      break;
  }
}
