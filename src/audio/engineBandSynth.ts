// src/audio/engineBandSynth.ts
export class EngineBandSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private combustionOsc: OscillatorNode | null = null;
  private harmonicOsc: OscillatorNode | null = null;
  private intakeFilter: BiquadFilterNode | null = null;

  public async start(): Promise<void> {
    if (this.ctx) return;
    this.ctx = new AudioContext();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.08;

    this.intakeFilter = this.ctx.createBiquadFilter();
    this.intakeFilter.type = 'lowpass';
    this.intakeFilter.frequency.value = 320;
    this.intakeFilter.Q.value = 2.4;

    // 4-stroke V8 firing frequency = (RPM / 60) * (8 / 2) = RPM / 15 Hz
    this.combustionOsc = this.ctx.createOscillator();
    this.combustionOsc.type = 'sawtooth';
    this.combustionOsc.frequency.value = 186;

    // 2nd harmonic / valvetrain choir overtone
    this.harmonicOsc = this.ctx.createOscillator();
    this.harmonicOsc.type = 'triangle';
    this.harmonicOsc.frequency.value = 372;

    this.combustionOsc.connect(this.intakeFilter);
    this.harmonicOsc.connect(this.intakeFilter);
    this.intakeFilter.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.combustionOsc.start();
    this.harmonicOsc.start();
  }

  public update(rpm: number, throttlePct: number, bandHarmonyIndex: number): void {
    if (!this.ctx || !this.combustionOsc || !this.harmonicOsc || !this.intakeFilter || !this.masterGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const firingHz = Math.max(30, rpm / 15);
    // When bandHarmonyIndex is high, overtone locks cleanly to 2.0x octave; detuned otherwise
    const detuneFactor = 2.0 + ((100 - bandHarmonyIndex) / 100) * 0.09;

    this.combustionOsc.frequency.setTargetAtTime(firingHz, now, 0.04);
    this.harmonicOsc.frequency.setTargetAtTime(firingHz * detuneFactor, now, 0.04);
    this.intakeFilter.frequency.setTargetAtTime(180 + throttlePct * 14, now, 0.05);
    this.masterGain.gain.setTargetAtTime(0.04 + (throttlePct / 100) * 0.12, now, 0.05);
  }

  public stop(): void {
    this.combustionOsc?.stop();
    this.harmonicOsc?.stop();
    this.ctx?.close();
    this.ctx = null;
  }
}
