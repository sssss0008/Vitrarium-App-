import type { WeatherMode } from '../types/terrarium';

/**
 * 100% procedural Web Audio API soundscape synthesizer.
 * Generates layered filtered noise for rain/wind, distant thunder rumbles,
 * and subtle crystalline night shimmer with zero external audio files.
 */
export class TerrariumAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private nightGain: GainNode | null = null;
  private initialized = false;
  private enabled = false;
  private thunderTimer = 0;
  private nextThunderDelay = 4.5;

  public init(): void {
    if (this.initialized) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.0;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Shared pink-ish noise buffer (4 seconds looping)
      const bufferSize = ctx.sampleRate * 4;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
        b6 = white * 0.115926;
      }

      // Rain patter layer (bandpass-filtered pink noise)
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1850;
      rainFilter.Q.value = 0.65;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainFilter).connect(rainGain).connect(master);
      rainSrc.start();
      this.rainFilter = rainFilter;
      this.rainGain = rainGain;

      // Soft wind hush layer (lowpass sweeping pink noise)
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 320;
      windFilter.Q.value = 1.4;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter).connect(windGain).connect(master);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Subtle warm harmonic night bed (soft cricket-like gentle drone)
      const nightOsc = ctx.createOscillator();
      nightOsc.type = 'sine';
      nightOsc.frequency.value = 174.61; // soft F3
      const nightOsc2 = ctx.createOscillator();
      nightOsc2.type = 'triangle';
      nightOsc2.frequency.value = 261.63; // C4
      const nightFilter = ctx.createBiquadFilter();
      nightFilter.type = 'lowpass';
      nightFilter.frequency.value = 420;
      const nightGain = ctx.createGain();
      nightGain.gain.value = 0;
      nightOsc.connect(nightFilter);
      nightOsc2.connect(nightFilter);
      nightFilter.connect(nightGain).connect(master);
      nightOsc.start();
      nightOsc2.start();
      this.nightGain = nightGain;

      this.initialized = true;
    } catch {
      // Ignore audio errors on restricted environments
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled && !this.initialized) {
      this.init();
    }
    if (this.ctx && this.ctx.state === 'suspended' && enabled) {
      this.ctx.resume().catch(() => {});
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.55 : 0, this.ctx.currentTime, 0.25);
    }
  }

  public triggerThunder(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const dur = 2.6 + Math.random() * 1.4;
    const bufLen = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      const t = i / bufLen;
      const env = Math.sin(Math.min(1, t * 7) * Math.PI * 0.5) * Math.pow(1 - t, 1.8);
      data[i] = last * env * 2.8;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(140, now);
    lp.frequency.exponentialRampToValueAtTime(52, now + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.95, now);
    src.connect(lp).connect(gain).connect(this.masterGain);
    src.start(now);
  }

  public update(dt: number, elapsed: number, weather: WeatherMode, intensity: number, nightFactor: number): void {
    if (!this.enabled || !this.ctx || !this.rainGain || !this.windGain || !this.nightGain || !this.windFilter || !this.rainFilter) {
      return;
    }

    const now = this.ctx.currentTime;
    const rainTarget = weather === 'rain' ? 0.34 * intensity : weather === 'storm' ? 0.58 * intensity : weather === 'mist' ? 0.05 : 0;
    const windTarget = weather === 'storm' ? 0.42 * intensity : weather === 'snow' ? 0.24 * intensity : weather === 'mist' ? 0.14 : weather === 'rain' ? 0.18 * intensity : 0.09;
    const nightTarget = nightFactor * (weather === 'storm' ? 0.02 : 0.075);

    this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.35);
    this.rainFilter.frequency.setTargetAtTime(weather === 'storm' ? 1450 : 2100, now, 0.4);
    this.windGain.gain.setTargetAtTime(windTarget, now, 0.4);
    this.windFilter.frequency.setTargetAtTime(220 + Math.sin(elapsed * 0.45) * 90 + (weather === 'storm' ? 220 : 0), now, 0.3);
    this.nightGain.gain.setTargetAtTime(nightTarget, now, 0.6);

    if (weather === 'storm') {
      this.thunderTimer += dt;
      if (this.thunderTimer >= this.nextThunderDelay) {
        this.thunderTimer = 0;
        this.nextThunderDelay = 7 + Math.random() * 8;
        // Thunder rumble synced gently when called from lightning or independent timer
      }
    }
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
