/**
 * Procedural Web Audio synthesizer for crispy burger bites and fresh respawn chimes.
 * Generates zero-dependency audio effects that work cleanly in Meta Quest 3 and desktop browsers.
 */
export class BiteAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  /**
   * Ensures an AudioContext exists and is resumed (call on user gesture or XR session start).
   */
  public unlock(): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.4);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // Slightly shaped noise for crisp lettuce & toasted bun texture.
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = white * 0.78 - last * 0.22;
      last = white;
    }
    return buffer;
  }

  /**
   * Plays a layered, appetizing bite/crunch sound effect.
   * @param biteNumber 1-based index of the current bite.
   * @param maxBites Total bites to finish the burger.
   */
  public playBite(biteNumber: number, maxBites: number): void {
    this.unlock();
    if (!this.ctx || !this.noiseBuffer) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pitchJitter = 0.92 + Math.random() * 0.16;

    // 1. Jaw chomp low-mid thump
    const chompOsc = ctx.createOscillator();
    const chompGain = ctx.createGain();
    chompOsc.type = 'triangle';
    chompOsc.frequency.setValueAtTime(190 * pitchJitter, now);
    chompOsc.frequency.exponentialRampToValueAtTime(58, now + 0.085);

    chompGain.gain.setValueAtTime(0.001, now);
    chompGain.gain.linearRampToValueAtTime(0.32, now + 0.008);
    chompGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    chompOsc.connect(chompGain);
    chompGain.connect(ctx.destination);
    chompOsc.start(now);
    chompOsc.stop(now + 0.1);

    // 2. Multi-burst crispy crunch (lettuce + toasted sesame bun)
    const bursts = [
      {offset: 0.0, duration: 0.075, freq: 1850 * pitchJitter, q: 1.4, gain: 0.55},
      {offset: 0.042, duration: 0.08, freq: 2450 * pitchJitter, q: 1.8, gain: 0.45},
      {offset: 0.088, duration: 0.07, freq: 1500 * pitchJitter, q: 1.2, gain: 0.28},
    ];

    for (const burst of bursts) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(burst.freq, now + burst.offset);
      filter.Q.setValueAtTime(burst.q, now + burst.offset);

      const gain = ctx.createGain();
      const start = now + burst.offset;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(burst.gain, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, start + burst.duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(start, Math.random() * 0.12, burst.duration + 0.02);
    }

    // 3. Celebratory "mmm!" finish chime on the final bite
    if (biteNumber >= maxBites) {
      const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + 0.13 + idx * 0.065;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.12, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.24);
      });
    }
  }

  /**
   * Plays a soft warm pop when a fresh burger arrives.
   */
  public playRespawn(): void {
    this.unlock();
    if (!this.ctx) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.11);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.noiseBuffer = null;
  }
}
