/**
 * Procedural Web Audio V8 Firing-Order & 6-71 Roots Blower Synthesizer.
 * Clearly labeled SYNTHESIZED in the UI — never claimed to be a recording of Ray's engine.
 */

export class SynthesizedEngineAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private crankOsc: OscillatorNode | null = null;
  private harmonicOsc: OscillatorNode | null = null;
  private blowerOsc: OscillatorNode | null = null;
  private blowerGain: GainNode | null = null;
  private exhaustFilter: BiquadFilterNode | null = null;
  private running = false;
  private muted = false;
  private volume = 0.35;
  private lastRpm = 900;

  public get isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      (typeof window.AudioContext !== 'undefined' ||
        typeof (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext !==
          'undefined')
    );
  }

  public get isRunning(): boolean {
    return this.running;
  }

  private ensureContext(): boolean {
    if (!this.isSupported) return false;
    if (this.ctx) return true;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;

    const exhaustFilter = ctx.createBiquadFilter();
    exhaustFilter.type = 'lowpass';
    exhaustFilter.frequency.value = 340;
    exhaustFilter.Q.value = 2.4;

    // 4-stroke V8 fires 4 times per crank revolution: f_firing = (RPM / 60) * 4
    const crankOsc = ctx.createOscillator();
    crankOsc.type = 'sawtooth';
    crankOsc.frequency.value = 60;

    // Sub-harmonic exhaust rumble (0.5x cam / uneven header pulse character)
    const harmonicOsc = ctx.createOscillator();
    harmonicOsc.type = 'triangle';
    harmonicOsc.frequency.value = 30;

    const v8Gain = ctx.createGain();
    v8Gain.gain.value = 0.65;

    // 6-71 Roots blower dual-lobe whine (~3.2x crank speed -> ~450-2400 Hz)
    const blowerOsc = ctx.createOscillator();
    blowerOsc.type = 'sine';
    blowerOsc.frequency.value = 420;

    const blowerGain = ctx.createGain();
    blowerGain.gain.value = 0.04;

    crankOsc.connect(exhaustFilter);
    harmonicOsc.connect(exhaustFilter);
    exhaustFilter.connect(v8Gain);
    v8Gain.connect(masterGain);

    blowerOsc.connect(blowerGain);
    blowerGain.connect(masterGain);

    masterGain.connect(ctx.destination);

    crankOsc.start();
    harmonicOsc.start();
    blowerOsc.start();

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.crankOsc = crankOsc;
    this.harmonicOsc = harmonicOsc;
    this.blowerOsc = blowerOsc;
    this.blowerGain = blowerGain;
    this.exhaustFilter = exhaustFilter;
    return true;
  }

  public update(rpm: number, isEngineRunning: boolean, volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    this.lastRpm = Math.max(550, Math.min(7200, rpm));

    if (!isEngineRunning || muted || this.volume <= 0.001) {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      }
      this.running = isEngineRunning;
      return;
    }

    if (!this.ensureContext() || !this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    const r = this.lastRpm;
    const v8FireHz = (r / 60) * 4; // 4 combustion events per rev
    const blowerHz = (r / 60) * 18.5; // 6-71 3-lobe rotor whine ~1.35x overdrive
    const rpmNorm = Math.min(1, Math.max(0, (r - 650) / 5550));

    this.crankOsc?.frequency.setTargetAtTime(v8FireHz, now, 0.04);
    this.harmonicOsc?.frequency.setTargetAtTime(v8FireHz * 0.5, now, 0.04);
    this.blowerOsc?.frequency.setTargetAtTime(blowerHz, now, 0.05);

    if (this.exhaustFilter) {
      this.exhaustFilter.frequency.setTargetAtTime(220 + rpmNorm * 880, now, 0.05);
    }
    if (this.blowerGain) {
      this.blowerGain.gain.setTargetAtTime(0.025 + rpmNorm * 0.14, now, 0.06);
    }

    const gainLevel = this.volume * (0.18 + rpmNorm * 0.24);
    this.masterGain.gain.setTargetAtTime(gainLevel, now, 0.05);
    this.running = true;
  }

  public stop(): void {
    this.running = false;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  public dispose(): void {
    this.stop();
    try {
      this.crankOsc?.stop();
      this.harmonicOsc?.stop();
      this.blowerOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore audio teardown errors
    }
    this.ctx = null;
    this.masterGain = null;
    this.crankOsc = null;
    this.harmonicOsc = null;
    this.blowerOsc = null;
    this.blowerGain = null;
    this.exhaustFilter = null;
  }
}
