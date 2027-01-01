import type { AmbientPresetId } from "../types/music";

/**
 * Zero-dependency Web Audio procedural reading soundscapes:
 * - rain: soft filtered noise with gentle droplet modulation
 * - brown: warm deep Brownian noise (library / fireplace ambiance)
 * - wind: slowly breathing bandpass pink-ish noise
 */
class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private lfo: OscillatorNode | null = null;
  private currentPreset: AmbientPresetId = "none";
  private volume = 0.25;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public stop(): void {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // ignore
      }
      this.activeSource = null;
    }
    if (this.lfo) {
      try {
        this.lfo.stop();
        this.lfo.disconnect();
      } catch {
        // ignore
      }
      this.lfo = null;
    }
    this.currentPreset = "none";
  }

  public start(preset: AmbientPresetId): void {
    if (preset === "none") {
      this.stop();
      return;
    }
    if (this.currentPreset === preset && this.activeSource) {
      return;
    }
    this.stop();

    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const sampleRate = ctx.sampleRate;
    const duration = 6; // seamless 6s noise loop
    const length = sampleRate * duration;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (preset === "brown") {
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 2.8;
        }
      } else {
        // Pink noise base for rain and wind
        let b0 = 0,
          b1 = 0,
          b2 = 0,
          b3 = 0,
          b4 = 0,
          b5 = 0,
          b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.969 * b2 + white * 0.153852;
          b3 = 0.8665 * b3 + white * 0.3104856;
          b4 = 0.55 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.016898;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
          b6 = white * 0.115926;
        }
      }
      // Crossfade loop ends smoothly
      const fadeSamples = Math.floor(sampleRate * 0.15);
      for (let i = 0; i < fadeSamples; i++) {
        const ratio = i / fadeSamples;
        data[length - fadeSamples + i] =
          data[length - fadeSamples + i] * (1 - ratio) + data[i] * ratio;
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    if (preset === "rain") {
      filter.type = "bandpass";
      filter.frequency.value = 1150;
      filter.Q.value = 0.55;
    } else if (preset === "brown") {
      filter.type = "lowpass";
      filter.frequency.value = 420;
    } else {
      filter.type = "bandpass";
      filter.frequency.value = 520;
      filter.Q.value = 1.4;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 220;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      this.lfo = lfo;
    }

    source.connect(filter);
    filter.connect(this.masterGain);
    source.start();

    this.activeSource = source;
    this.currentPreset = preset;
  }
}

export const ambientEngine = new AmbientSoundEngine();
