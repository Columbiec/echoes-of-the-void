const TONES = {
  shot: [260, 100, 0.045, 0.032, 'triangle'],
  hit: [130, 65, 0.10, 0.055, 'triangle'],
  hurt: [110, 39, 0.23, 0.10, 'sawtooth'],
  pickup: [580, 930, 0.13, 0.07, 'sine'],
  dash: [310, 120, 0.18, 0.075, 'sine'],
  signal: [270, 570, 0.34, 0.095, 'triangle'],
  win: [430, 920, 0.37, 0.09, 'sine'],
};

export class AudioEffects {
  constructor(muted) {
    this.muted = muted;
    this.context = null;
  }

  unlock() {
    if (this.muted) return;
    if (!this.context && window.AudioContext) this.context = new AudioContext();
    if (this.context?.state === 'suspended') this.context.resume().catch(() => {});
  }

  play(name) {
    const ctx = this.context;
    if (this.muted || ctx?.state !== 'running') return;
    const [frequency, end, duration, volume, type] = TONES[name];
    const start = ctx.currentTime;
    const wave = ctx.createOscillator();
    const gain = ctx.createGain();
    wave.type = type;
    wave.frequency.setValueAtTime(frequency, start);
    wave.frequency.exponentialRampToValueAtTime(end, start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    wave.connect(gain).connect(ctx.destination);
    wave.start(start);
    wave.stop(start + duration);
  }
}
