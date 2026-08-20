export type SoundName = 'click' | 'collect' | 'combo' | 'golden' | 'portal' | 'collision' | 'record' | 'unlock' | 'pause';

type AudioContextWithWebkit = typeof AudioContext & { new (): AudioContext };

export class AudioManager {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private soundEnabled = true;
  private musicEnabled = true;

  setPreferences(sound: boolean, music: boolean): void {
    this.soundEnabled = sound;
    this.musicEnabled = music;
    if (this.sfxGain) this.sfxGain.gain.value = sound ? 0.42 : 0;
    if (this.musicGain) this.musicGain.gain.value = music ? 0.07 : 0;
    if (!music) this.stopMusic();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.context) {
      const AudioCtor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: AudioContextWithWebkit }).webkitAudioContext;
      if (!AudioCtor) return null;
      this.context = new AudioCtor();
      this.master = this.context.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(this.context.destination);
      this.musicGain = this.context.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.07 : 0;
      this.musicGain.connect(this.master);
      this.sfxGain = this.context.createGain();
      this.sfxGain.gain.value = this.soundEnabled ? 0.42 : 0;
      this.sfxGain.connect(this.master);
    }
    if (this.context.state === 'suspended') void this.context.resume();
    return this.context;
  }

  private tone(frequency: number, duration: number, type: OscillatorType, destination: GainNode, at = 0, volume = 0.16): void {
    const context = this.ensureContext();
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, context.currentTime + at);
    gain.gain.setValueAtTime(0.0001, context.currentTime + at);
    gain.gain.exponentialRampToValueAtTime(volume, context.currentTime + at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + at + duration);
    oscillator.connect(gain);
    gain.connect(destination);
    oscillator.start(context.currentTime + at);
    oscillator.stop(context.currentTime + at + duration + 0.02);
  }

  play(name: SoundName): void {
    if (!this.soundEnabled) return;
    const context = this.ensureContext();
    if (!context || !this.sfxGain) return;
    const notes: Record<SoundName, number[]> = {
      click: [260],
      collect: [420, 620],
      combo: [520, 700, 880],
      golden: [440, 660, 990, 1320],
      portal: [260, 520, 780],
      collision: [180, 130, 90],
      record: [523, 659, 784, 1046],
      unlock: [392, 523, 659, 784],
      pause: [330, 220],
    };
    notes[name].forEach((frequency, index) => this.tone(frequency, name === 'collision' ? 0.14 : 0.1, name === 'collision' ? 'sawtooth' : 'triangle', this.sfxGain!, index * 0.065, name === 'collision' ? 0.13 : 0.1));
  }

  startMusic(): void {
    if (!this.musicEnabled || this.musicTimer !== null) return;
    const context = this.ensureContext();
    if (!context || !this.musicGain) return;
    const melody = [261.63, 329.63, 392, 523.25, 392, 329.63, 293.66, 392];
    const playStep = () => {
      if (!this.musicEnabled || !this.musicGain) return;
      this.tone(melody[this.musicStep % melody.length], 0.26, 'sine', this.musicGain, 0, 0.11);
      if (this.musicStep % 4 === 0) this.tone(melody[(this.musicStep + 2) % melody.length] / 2, 0.5, 'sine', this.musicGain, 0, 0.055);
      this.musicStep += 1;
      this.musicTimer = window.setTimeout(playStep, 535);
    };
    playStep();
  }

  stopMusic(): void {
    if (this.musicTimer !== null && typeof window !== 'undefined') window.clearTimeout(this.musicTimer);
    this.musicTimer = null;
    this.musicStep = 0;
  }

  dispose(): void {
    this.stopMusic();
    if (this.context) void this.context.close();
    this.context = null;
  }
}

