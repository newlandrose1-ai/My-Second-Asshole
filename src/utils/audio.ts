// Custom Web Audio API Cartoon Sound Synthesizer for "My Second Asshole"
// Zero external asset dependencies - 100% reliable and instantaneous!
import type { PlayerSkinId } from '../types/game';
import type { AssSlapTone } from './assEngine';

export interface AudioEffectVisualizerSnapshot {
  strainIntensity: number;
  fartIntensity: number;
  combinedIntensity: number;
  strainBands: Float32Array;
  fartBands: Float32Array;
}

export type AmbienceContext = 'mall' | 'foodcourt' | 'toilet';

class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled: boolean = true;

  private strainBus: GainNode | null = null;
  private strainAnalyser: AnalyserNode | null = null;
  private strainTimeData: Uint8Array<ArrayBuffer> | null = null;
  private strainFreqData: Uint8Array<ArrayBuffer> | null = null;

  private fartBus: GainNode | null = null;
  private fartAnalyser: AnalyserNode | null = null;
  private fartTimeData: Uint8Array<ArrayBuffer> | null = null;
  private fartFreqData: Uint8Array<ArrayBuffer> | null = null;

  // Multi-layer Mall / Supermarket / Food Court / Public Toilet Ambience
  private ambienceStarted: boolean = false;
  private ambienceContext: AmbienceContext = 'mall';
  private ambienceMaster: GainNode | null = null;
  private mallBus: GainNode | null = null;
  private toiletBus: GainNode | null = null;
  private ambienceNodes: AudioNode[] = [];
  private ambienceSources: Array<AudioBufferSourceNode | OscillatorNode> = [];
  private ambienceTimer: number | null = null;
  private lastFlushAmbienceAt: number = 0;
  private lastEventKind: string = '';

  // Character-specific ambient world loop & musical fart state
  private ambienceCharacter: PlayerSkinId | null = null;
  private charAmbienceBus: GainNode | null = null;
  private charAmbienceTimer: number | null = null;
  private charPhraseStep: number = 0;
  private bubbaFartNoteStep: number = 0;

  private readonly strainBandsOut = new Float32Array(16);
  private readonly fartBandsOut = new Float32Array(16);
  private readonly snapshot: AudioEffectVisualizerSnapshot = {
    strainIntensity: 0,
    fartIntensity: 0,
    combinedIntensity: 0,
    strainBands: this.strainBandsOut,
    fartBands: this.fartBandsOut
  };

  private setupAnalysisBus(ctx: AudioContext): {
    bus: GainNode;
    analyser: AnalyserNode;
    timeData: Uint8Array<ArrayBuffer>;
    freqData: Uint8Array<ArrayBuffer>;
  } {
    const bus = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = 0.72;
    bus.connect(analyser);
    analyser.connect(ctx.destination);
    const binCount = analyser.frequencyBinCount;
    return {
      bus,
      analyser,
      timeData: new Uint8Array(new ArrayBuffer(analyser.fftSize)),
      freqData: new Uint8Array(new ArrayBuffer(binCount))
    };
  }

  private getContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (this.enabled && !this.ambienceStarted) {
          this.startAmbience();
        }
      }).catch(() => {});
    }
    if (this.ctx && !this.strainAnalyser) {
      const strain = this.setupAnalysisBus(this.ctx);
      this.strainBus = strain.bus;
      this.strainAnalyser = strain.analyser;
      this.strainTimeData = strain.timeData;
      this.strainFreqData = strain.freqData;

      const fart = this.setupAnalysisBus(this.ctx);
      this.fartBus = fart.bus;
      this.fartAnalyser = fart.analyser;
      this.fartTimeData = fart.timeData;
      this.fartFreqData = fart.freqData;
    }
    if (this.ctx && this.ctx.state === 'running' && !this.ambienceStarted) {
      this.startAmbience();
    }
    return this.ctx;
  }

  public setEnabled(next: boolean) {
    this.enabled = next;
    if (!next) {
      this.stopAmbience();
    } else {
      this.unlockAndStartAmbience();
    }
  }

  public unlockAndStartAmbience() {
    if (!this.enabled) return;
    const ctx = this.getContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        if (this.enabled && !this.ambienceStarted) {
          this.startAmbience();
        }
      }).catch(() => {});
    } else if (!this.ambienceStarted) {
      this.startAmbience();
    }
  }

  public setAmbienceContext(nextContext: AmbienceContext, characterId?: PlayerSkinId | null) {
    this.ambienceContext = nextContext;
    if (characterId !== undefined) {
      this.setAmbienceCharacter(characterId);
    }
    if (!this.ctx || !this.mallBus || !this.toiletBus || !this.enabled) return;
    const now = this.ctx.currentTime;
    const mallGain = nextContext === 'foodcourt' ? 1.15 : nextContext === 'toilet' ? 0.58 : 0.95;
    const toiletGain = nextContext === 'toilet' ? 1.18 : nextContext === 'foodcourt' ? 0.55 : 0.85;
    this.mallBus.gain.setTargetAtTime(mallGain, now, 0.45);
    this.toiletBus.gain.setTargetAtTime(toiletGain, now, 0.45);
  }

  public setAmbienceCharacter(characterId: PlayerSkinId | null) {
    const changed = this.ambienceCharacter !== characterId;
    this.ambienceCharacter = characterId;
    if (!changed && this.charAmbienceTimer !== null) return;

    if (this.charAmbienceTimer !== null) {
      window.clearTimeout(this.charAmbienceTimer);
      this.charAmbienceTimer = null;
    }

    if (this.ctx && this.charAmbienceBus) {
      const now = this.ctx.currentTime;
      const hasCharAmb = Boolean(
        characterId === 'big_pete' ||
          characterId === 'ol_nancy' ||
          characterId === 'bubba_joe' ||
          characterId === 'tina_mae' ||
          characterId === 'pride_percy' ||
          characterId === 'norman_nomad' ||
          characterId === 'jen_and_jan' ||
          characterId === 'fat_jackson'
      );
      this.charAmbienceBus.gain.setTargetAtTime(hasCharAmb && this.enabled ? 0.88 : 0.0001, now, 0.25);
    }

    if (changed) {
      this.charPhraseStep = 0;
    }

    if (characterId && this.ambienceStarted && this.enabled) {
      this.scheduleCharacterAmbienceLoop(true);
    }
  }

  private duckAmbience(duckDurationSec: number = 0.42) {
    if (!this.ctx || !this.ambienceMaster || !this.ambienceStarted || !this.enabled) return;
    const now = this.ctx.currentTime;
    try {
      this.ambienceMaster.gain.cancelScheduledValues(now);
      this.ambienceMaster.gain.setTargetAtTime(0.042, now, 0.03);
      this.ambienceMaster.gain.setTargetAtTime(0.095, now + duckDurationSec, 0.25);
    } catch {
      // ignore scheduling edge cases
    }
  }

  // Tactile button click
  playClick() {
    const ctx = this.getContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(400, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.05);

    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.06);
  }

  // Straining push sound (comic low groan/pulse — or Br0d1e's dot-matrix/inkjet printer stepper buzz!)
  playStrain(intensity: number = 0.5, volumeScale: number = 1.0, playerSkinId?: PlayerSkinId) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clampedIntensity = Math.max(0, Math.min(1, intensity));
    const scale = Math.max(0.1, volumeScale);

    if (playerSkinId === 'br0d1e') {
      // Dot-matrix / inkjet printer stepper motor & printhead ratchet pulse
      const motorOsc = ctx.createOscillator();
      const motorGain = ctx.createGain();
      const motorFilter = ctx.createBiquadFilter();
      motorOsc.type = 'sawtooth';
      const stepFreq = 210 + clampedIntensity * 135 + (Math.random() > 0.5 ? 28 : -18);
      motorOsc.frequency.setValueAtTime(stepFreq, now);
      motorOsc.frequency.setValueAtTime(stepFreq * 1.18, now + 0.035);
      motorOsc.frequency.setValueAtTime(stepFreq * 0.94, now + 0.07);

      motorFilter.type = 'bandpass';
      motorFilter.frequency.setValueAtTime(1150 + clampedIntensity * 650, now);
      motorFilter.Q.setValueAtTime(2.6, now);

      motorGain.gain.setValueAtTime(0.001, now);
      motorGain.gain.linearRampToValueAtTime(0.14 * scale, now + 0.01);
      motorGain.gain.setValueAtTime(0.11 * scale, now + 0.085);
      motorGain.gain.exponentialRampToValueAtTime(0.005, now + 0.125);

      motorOsc.connect(motorFilter);
      motorFilter.connect(motorGain);
      motorGain.connect(this.strainBus ?? ctx.destination);
      motorOsc.start(now);
      motorOsc.stop(now + 0.13);

      // Tiny crisp printhead pin / gear ticks
      [0, 0.042, 0.082].forEach((offset, i) => {
        const tick = ctx.createOscillator();
        const tickGain = ctx.createGain();
        tick.type = 'square';
        tick.frequency.setValueAtTime(1650 + i * 240, now + offset);
        tick.frequency.exponentialRampToValueAtTime(720, now + offset + 0.016);
        tickGain.gain.setValueAtTime((0.055 + clampedIntensity * 0.04) * scale, now + offset);
        tickGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.018);
        tick.connect(tickGain);
        tickGain.connect(this.strainBus ?? ctx.destination);
        tick.start(now + offset);
        tick.stop(now + offset + 0.02);
      });
      return;
    }

    const osc = ctx.createOscillator();
    const subOsc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    subOsc.type = 'sine';

    const baseFreq = 70 + clampedIntensity * 35;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.linearRampToValueAtTime(baseFreq + (Math.random() * 20 - 10), now + 0.08);

    subOsc.frequency.setValueAtTime(baseFreq * 0.5, now);

    const peakGain = (0.1 + clampedIntensity * 0.1) * scale;
    gain.gain.setValueAtTime(peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);

    // Subtle low-pass filter to make it squishy rather than harsh
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320 + clampedIntensity * 200, now);

    osc.connect(filter);
    subOsc.connect(filter);
    filter.connect(gain);
    gain.connect(this.strainBus ?? ctx.destination);

    osc.start(now);
    subOsc.start(now);
    osc.stop(now + 0.13);
    subOsc.stop(now + 0.13);
  }

  // Cute squishy emergence squeak — or Br0d1e's print carriage servo zip!
  playSqueak(pitch: number = 1.0, playerSkinId?: PlayerSkinId) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (playerSkinId === 'br0d1e') {
      // Rapid inkjet printhead zip-zip micro-carriage sweep
      const zip = ctx.createOscillator();
      const zipGain = ctx.createGain();
      const bp = ctx.createBiquadFilter();
      zip.type = 'square';
      const base = 780 * Math.min(1.4, Math.max(0.8, pitch));
      zip.frequency.setValueAtTime(base, now);
      zip.frequency.linearRampToValueAtTime(base * 1.48, now + 0.035);
      zip.frequency.setValueAtTime(base * 1.15, now + 0.05);
      zip.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.11);

      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, now);
      bp.Q.setValueAtTime(3.0, now);

      zipGain.gain.setValueAtTime(0.075, now);
      zipGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      zip.connect(bp);
      bp.connect(zipGain);
      zipGain.connect(ctx.destination);
      zip.start(now);
      zip.stop(now + 0.125);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    const startFreq = 300 * pitch;
    const endFreq = 650 * pitch;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.8, now + 0.15);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  // High tension warning tick
  playTensionWarning() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.04);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  // Quality Tier Up Sparkle Chime (Plays on advancing quality level)
  playQualityTierUp(tierLevel: number = 1) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const baseFreqs = [523.25, 659.25, 783.99, 1046.50, 1318.51]; // C5, E5, G5, C6, E6
    const baseFreq = baseFreqs[Math.min(tierLevel, baseFreqs.length - 1)];

    [0, 1, 2].forEach((idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const time = now + idx * 0.055;
      const freq = baseFreq * (1 + idx * 0.25);

      osc.frequency.setValueAtTime(freq, time);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.05, time + 0.18);

      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(0.12, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + 0.24);
    });
  }

  private lastHoverChoirAt: number = 0;

  // Gentle Heavenly Choir shimmer on stall door hover / highlight
  playStallHoverChoir() {
    const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (perfNow - this.lastHoverChoirAt < 420) return;

    const ctx = this.getContext();
    if (!ctx) return;

    const triggerVoices = () => {
      if (!this.enabled || ctx.state !== 'running') return;
      const playNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (playNow - this.lastHoverChoirAt < 420) return;
      this.lastHoverChoirAt = playNow;

      const now = ctx.currentTime;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1650, now);
      lp.frequency.exponentialRampToValueAtTime(2400, now + 0.35);
      lp.connect(ctx.destination);

      // Warm airy D-major9 pastel choir voicing
      const voices = [
        { freq: 293.66, detune: -4, amp: 0.045 },
        { freq: 440.0, detune: 5, amp: 0.05 },
        { freq: 554.37, detune: -5, amp: 0.045 },
        { freq: 659.25, detune: 4, amp: 0.036 },
        { freq: 880.0, detune: 0, amp: 0.022 }
      ];

      voices.forEach((v) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(v.freq, now);
        osc.detune.setValueAtTime(v.detune, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(v.amp, now + 0.14);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.85);

        osc.connect(gain);
        gain.connect(lp);
        osc.start(now);
        osc.stop(now + 0.9);
      });
    };

    if (ctx.state === 'running') {
      triggerVoices();
    } else {
      ctx.resume().then(triggerVoices).catch(() => {});
    }
  }

  // Radiant Heavenly Choir swell + soft stall hinge creak + porcelain water plonk on door open
  playStallOpenChoirAndPlonk() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Soft pastel stall hinge creak (0 - 380ms)
    const creakOsc = ctx.createOscillator();
    const creakGain = ctx.createGain();
    const creakFilter = ctx.createBiquadFilter();
    creakFilter.type = 'bandpass';
    creakFilter.frequency.setValueAtTime(340, now);
    creakFilter.Q.setValueAtTime(3.2, now);

    creakOsc.type = 'triangle';
    creakOsc.frequency.setValueAtTime(118, now);
    creakOsc.frequency.linearRampToValueAtTime(164, now + 0.22);
    creakOsc.frequency.exponentialRampToValueAtTime(98, now + 0.42);

    creakGain.gain.setValueAtTime(0.001, now);
    creakGain.gain.linearRampToValueAtTime(0.09, now + 0.06);
    creakGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

    creakOsc.connect(creakFilter);
    creakFilter.connect(creakGain);
    creakGain.connect(ctx.destination);
    creakOsc.start(now);
    creakOsc.stop(now + 0.46);

    // 2. Full Heavenly Choir crescendo chord blooming with golden light spill
    const choirBus = ctx.createBiquadFilter();
    choirBus.type = 'lowpass';
    choirBus.frequency.setValueAtTime(1200, now);
    choirBus.frequency.exponentialRampToValueAtTime(3600, now + 0.65);
    choirBus.frequency.exponentialRampToValueAtTime(1800, now + 1.55);
    choirBus.connect(ctx.destination);

    const chord = [
      { freq: 220.0, type: 'triangle' as OscillatorType, detune: -3, amp: 0.065 },
      { freq: 293.66, type: 'sine' as OscillatorType, detune: 5, amp: 0.075 },
      { freq: 440.0, type: 'sine' as OscillatorType, detune: -6, amp: 0.085 },
      { freq: 440.0, type: 'sine' as OscillatorType, detune: 6, amp: 0.07 },
      { freq: 554.37, type: 'sine' as OscillatorType, detune: -4, amp: 0.072 },
      { freq: 659.25, type: 'sine' as OscillatorType, detune: 5, amp: 0.062 },
      { freq: 880.0, type: 'sine' as OscillatorType, detune: 0, amp: 0.044 },
      { freq: 1108.73, type: 'sine' as OscillatorType, detune: 3, amp: 0.024 }
    ];

    chord.forEach((voice) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = voice.type;
      osc.frequency.setValueAtTime(voice.freq, now);
      osc.detune.setValueAtTime(voice.detune, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(voice.amp, now + 0.34);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.55);

      osc.connect(gain);
      gain.connect(choirBus);
      osc.start(now);
      osc.stop(now + 1.6);
    });

    // 3. Delayed signature water-plonk as door swings wide into Main Menu
    window.setTimeout(() => {
      if (this.enabled) {
        this.playPlonkTransition(0.95);
      }
    }, 620);
  }

  // Heavenly Choral Sparkle for Transcendent Golden Log (Tier 5)
  playTranscendentChoir() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [440, 554.37, 659.25, 880]; // A major heavenly triad

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.08 / (idx + 1), now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.9);
    });
  }

  // THE SNIP! Sharp scissor cut / clean pinch sound
  playSnip() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Metallic snip component
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.09);

    oscGain.gain.setValueAtTime(0.25, now);
    oscGain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);

    // High frequency white-noise snip whoosh
    const bufferSize = ctx.sampleRate * 0.07;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(2200, now);
    noiseFilter.Q.setValueAtTime(3, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.3, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.07);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(ctx.destination);

    osc.start(now);
    noise.start(now);
    osc.stop(now + 0.1);
    noise.stop(now + 0.08);
  }

  // Satisfying water splash / PLOP — or Br0d1e's printer paper-feed ratchet & ready blip!
  playPlop(sizeRatio: number = 1.0, playerSkinId?: PlayerSkinId) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (playerSkinId === 'br0d1e') {
      // Crisp printer roller clunk + two-tone office-printer blip
      const clunk = ctx.createOscillator();
      const clunkGain = ctx.createGain();
      clunk.type = 'triangle';
      clunk.frequency.setValueAtTime(240, now);
      clunk.frequency.exponentialRampToValueAtTime(75, now + 0.08);
      clunkGain.gain.setValueAtTime(0.24, now);
      clunkGain.gain.exponentialRampToValueAtTime(0.005, now + 0.09);
      clunk.connect(clunkGain);
      clunkGain.connect(ctx.destination);
      clunk.start(now);
      clunk.stop(now + 0.1);

      [880, 1174.66].forEach((freq, idx) => {
        const t = now + 0.04 + idx * 0.06;
        const beep = ctx.createOscillator();
        const bGain = ctx.createGain();
        beep.type = 'sine';
        beep.frequency.setValueAtTime(freq, t);
        bGain.gain.setValueAtTime(0.11, t);
        bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
        beep.connect(bGain);
        bGain.connect(ctx.destination);
        beep.start(t);
        beep.stop(t + 0.06);
      });
      return;
    }

    // Deep water body thump
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    const baseF = Math.max(70, 160 - sizeRatio * 40);
    osc1.frequency.setValueAtTime(baseF, now);
    osc1.frequency.exponentialRampToValueAtTime(35, now + 0.25);

    gain1.gain.setValueAtTime(0.35, now);
    gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.28);

    // Water droplet bubble "bloop"
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(300, now + 0.04);
    osc2.frequency.exponentialRampToValueAtTime(800, now + 0.16);

    gain2.gain.setValueAtTime(0, now);
    gain2.gain.setValueAtTime(0.2, now + 0.04);
    gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.22);

    osc1.connect(gain1);
    gain1.connect(ctx.destination);

    osc2.connect(gain2);
    gain2.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now + 0.04);
    osc1.stop(now + 0.3);
    osc2.stop(now + 0.25);
  }

  // Heavy organic mass plonking into porcelain bowl water (page transition SFX)
  playPlonkTransition(intensity: number = 1.0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.35, Math.min(1.15, intensity));

    // 1. Mass entry drop whoosh into water surface (0 - 65ms)
    const dropOsc = ctx.createOscillator();
    const dropGain = ctx.createGain();
    dropOsc.type = 'triangle';
    dropOsc.frequency.setValueAtTime(145, now);
    dropOsc.frequency.exponentialRampToValueAtTime(52, now + 0.07);
    dropGain.gain.setValueAtTime(0.22 * vol, now);
    dropGain.gain.exponentialRampToValueAtTime(0.01, now + 0.075);
    dropOsc.connect(dropGain);
    dropGain.connect(ctx.destination);
    dropOsc.start(now);
    dropOsc.stop(now + 0.08);

    // 2. Deep resonant water-cavity "PLONK" (40 - 270ms)
    const cavityOsc = ctx.createOscillator();
    const cavityGain = ctx.createGain();
    cavityOsc.type = 'sine';
    cavityOsc.frequency.setValueAtTime(195, now + 0.035);
    cavityOsc.frequency.exponentialRampToValueAtTime(44, now + 0.25);
    cavityGain.gain.setValueAtTime(0.001, now);
    cavityGain.gain.linearRampToValueAtTime(0.42 * vol, now + 0.05);
    cavityGain.gain.exponentialRampToValueAtTime(0.004, now + 0.27);
    cavityOsc.connect(cavityGain);
    cavityGain.connect(ctx.destination);
    cavityOsc.start(now + 0.03);
    cavityOsc.stop(now + 0.28);

    // 3. Wet water splash burst (filtered noise 45 - 260ms)
    const splashLen = Math.floor(ctx.sampleRate * 0.23);
    const splashBuf = ctx.createBuffer(1, splashLen, ctx.sampleRate);
    const splashData = splashBuf.getChannelData(0);
    for (let i = 0; i < splashLen; i++) {
      splashData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.065));
    }
    const splashSrc = ctx.createBufferSource();
    splashSrc.buffer = splashBuf;

    const splashFilter = ctx.createBiquadFilter();
    splashFilter.type = 'bandpass';
    splashFilter.frequency.setValueAtTime(1050, now + 0.04);
    splashFilter.frequency.exponentialRampToValueAtTime(320, now + 0.25);
    splashFilter.Q.setValueAtTime(2.2, now + 0.04);

    const splashGain = ctx.createGain();
    splashGain.gain.setValueAtTime(0.28 * vol, now + 0.04);
    splashGain.gain.exponentialRampToValueAtTime(0.008, now + 0.25);

    splashSrc.connect(splashFilter);
    splashFilter.connect(splashGain);
    splashGain.connect(ctx.destination);
    splashSrc.start(now + 0.04);
    splashSrc.stop(now + 0.26);

    // 4. Twin rising porcelain-bowl water bubble bloops ("bloop-bloop")
    const bubbles = [
      { delay: 0.085, startF: 280, endF: 860, amp: 0.23, dur: 0.14 },
      { delay: 0.165, startF: 430, endF: 1090, amp: 0.14, dur: 0.11 }
    ];
    bubbles.forEach((b) => {
      const bOsc = ctx.createOscillator();
      const bGain = ctx.createGain();
      const t = now + b.delay;
      bOsc.type = 'sine';
      bOsc.frequency.setValueAtTime(b.startF, t);
      bOsc.frequency.exponentialRampToValueAtTime(b.endF, t + b.dur);

      bGain.gain.setValueAtTime(0.001, t);
      bGain.gain.linearRampToValueAtTime(b.amp * vol, t + 0.015);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + b.dur + 0.03);

      bOsc.connect(bGain);
      bGain.connect(ctx.destination);
      bOsc.start(t);
      bOsc.stop(t + b.dur + 0.04);
    });
  }

  // Sad premature break / rubber snap
  playSnapBreak() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(500, now);
    osc.frequency.linearRampToValueAtTime(120, now + 0.15);

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  // Victory fanfare chords
  playFanfare() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [261.63, 329.63, 392.0, 523.25]; // C, E, G, C (Major Chord)

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);

      gain.gain.setValueAtTime(0, now);
      gain.gain.setValueAtTime(0.18, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8 + idx * 0.1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + 1.0);
    });
  }

  // Heavy thunk impact SFX on toilet bowl — or Br0d1e's printer tray eject clunk + print-complete chime!
  playHeavyThunk(sizeRatio: number = 1.0, playerSkinId?: PlayerSkinId) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const clampedRatio = Math.max(0.5, Math.min(3.0, sizeRatio));

    if (playerSkinId === 'br0d1e') {
      // Heavy mechanical output-tray drop + roller eject whirr + 2-note laser-printer "job done" chime
      const trayOsc = ctx.createOscillator();
      const trayGain = ctx.createGain();
      trayOsc.type = 'triangle';
      trayOsc.frequency.setValueAtTime(165, now);
      trayOsc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
      trayGain.gain.setValueAtTime(0.45, now);
      trayGain.gain.exponentialRampToValueAtTime(0.004, now + 0.22);
      trayOsc.connect(trayGain);
      trayGain.connect(ctx.destination);
      trayOsc.start(now);
      trayOsc.stop(now + 0.24);

      const whirr = ctx.createOscillator();
      const wGain = ctx.createGain();
      const wFilter = ctx.createBiquadFilter();
      whirr.type = 'sawtooth';
      whirr.frequency.setValueAtTime(220, now + 0.03);
      whirr.frequency.linearRampToValueAtTime(340, now + 0.18);
      whirr.frequency.exponentialRampToValueAtTime(150, now + 0.3);
      wFilter.type = 'bandpass';
      wFilter.frequency.setValueAtTime(920, now);
      wFilter.Q.setValueAtTime(2.5, now);
      wGain.gain.setValueAtTime(0.14, now + 0.03);
      wGain.gain.exponentialRampToValueAtTime(0.005, now + 0.31);
      whirr.connect(wFilter);
      wFilter.connect(wGain);
      wGain.connect(ctx.destination);
      whirr.start(now + 0.03);
      whirr.stop(now + 0.32);

      // Office printer "Print Complete" beep-boop
      [1046.5, 1318.51].forEach((freq, i) => {
        const t = now + 0.16 + i * 0.09;
        const beep = ctx.createOscillator();
        const bGain = ctx.createGain();
        beep.type = 'sine';
        beep.frequency.setValueAtTime(freq, t);
        bGain.gain.setValueAtTime(0.15, t);
        bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        beep.connect(bGain);
        bGain.connect(ctx.destination);
        beep.start(t);
        beep.stop(t + 0.12);
      });
      return;
    }

    // 1. Sub-bass visceral room rumble (30Hz - 90Hz)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(95, now);
    subOsc.frequency.exponentialRampToValueAtTime(32, now + 0.35);

    const subVol = Math.min(0.7, 0.35 + clampedRatio * 0.15);
    subGain.gain.setValueAtTime(subVol, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    subOsc.connect(subGain);
    subGain.connect(ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + 0.5);

    // 2. Ceramic porcelain "THUNK" resonance (hollow porcelain thud)
    const thunkOsc = ctx.createOscillator();
    const thunkGain = ctx.createGain();
    thunkOsc.type = 'triangle';
    thunkOsc.frequency.setValueAtTime(190, now);
    thunkOsc.frequency.exponentialRampToValueAtTime(55, now + 0.14);

    thunkGain.gain.setValueAtTime(0.45, now);
    thunkGain.gain.exponentialRampToValueAtTime(0.01, now + 0.16);

    thunkOsc.connect(thunkGain);
    thunkGain.connect(ctx.destination);
    thunkOsc.start(now);
    thunkOsc.stop(now + 0.18);

    // 3. Water body impact slap (filtered burst)
    const bufferSize = Math.floor(ctx.sampleRate * 0.22);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.05));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(450 + clampedRatio * 200, now);
    filter.frequency.exponentialRampToValueAtTime(100, now + 0.2);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.4, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.22);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);

    noise.start(now);
    noise.stop(now + 0.25);

    // 4. Secondary water droplet ring
    const dropOsc = ctx.createOscillator();
    const dropGain = ctx.createGain();
    dropOsc.type = 'sine';
    dropOsc.frequency.setValueAtTime(260, now + 0.06);
    dropOsc.frequency.exponentialRampToValueAtTime(900, now + 0.18);

    dropGain.gain.setValueAtTime(0, now);
    dropGain.gain.setValueAtTime(0.2, now + 0.06);
    dropGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    dropOsc.connect(dropGain);
    dropGain.connect(ctx.destination);
    dropOsc.start(now + 0.06);
    dropOsc.stop(now + 0.25);
  }

  // Cheek spread sound: rubbery elastic stretch + release whoosh
  playCheekSpread() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.1);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  // Quick snip razor pinch
  playQuickSnip() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // High velocity metallic snap
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2100, now);
    osc.frequency.exponentialRampToValueAtTime(450, now + 0.05);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.06);

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(600, now);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  // Hilarious brassy cartoon fart boost sound — or Bubba Joe's soulful musical-note saxophone farts!
  playFartBoost(volumeScale: number = 1.0, playerSkinId?: PlayerSkinId) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scale = Math.max(0.1, volumeScale);

    if (playerSkinId === 'bubba_joe') {
      // Bubba Joe: farts sound like soulful jazz-sax / brass musical notes!
      const bluesScale = [116.54, 138.59, 155.56, 164.81, 174.61, 207.65, 233.08, 174.61];
      const baseNote = bluesScale[this.bubbaFartNoteStep % bluesScale.length];
      const nextNote = bluesScale[(this.bubbaFartNoteStep + 2) % bluesScale.length];
      this.bubbaFartNoteStep++;

      // Lead reed/sax musical fart voice
      const saxOsc = ctx.createOscillator();
      const saxSub = ctx.createOscillator();
      const saxFormant = ctx.createBiquadFilter();
      const vibOsc = ctx.createOscillator();
      const vibGain = ctx.createGain();
      const saxGain = ctx.createGain();

      saxOsc.type = 'sawtooth';
      saxOsc.frequency.setValueAtTime(baseNote * 0.92, now);
      saxOsc.frequency.exponentialRampToValueAtTime(baseNote, now + 0.045);
      saxOsc.frequency.setValueAtTime(baseNote, now + 0.21);
      saxOsc.frequency.exponentialRampToValueAtTime(nextNote, now + 0.27);

      saxSub.type = 'triangle';
      saxSub.frequency.setValueAtTime(baseNote * 2, now);
      saxSub.frequency.setValueAtTime(nextNote * 2, now + 0.27);

      vibOsc.frequency.setValueAtTime(6.2, now);
      vibGain.gain.setValueAtTime(4.5, now);
      vibOsc.connect(vibGain);
      vibGain.connect(saxOsc.frequency);

      saxFormant.type = 'bandpass';
      saxFormant.frequency.setValueAtTime(620, now);
      saxFormant.Q.setValueAtTime(2.6, now);

      saxGain.gain.setValueAtTime(0.001, now);
      saxGain.gain.linearRampToValueAtTime(0.42 * scale, now + 0.03);
      saxGain.gain.setValueAtTime(0.36 * scale, now + 0.26);
      saxGain.gain.exponentialRampToValueAtTime(0.008, now + 0.41);

      saxOsc.connect(saxFormant);
      saxSub.connect(saxFormant);
      saxFormant.connect(saxGain);
      saxGain.connect(this.fartBus ?? ctx.destination);

      // Subtle comical bass toot undercurrent so it still unmistakably reads as a musical fart
      const tootOsc = ctx.createOscillator();
      const tootLP = ctx.createBiquadFilter();
      const tootGain = ctx.createGain();
      tootOsc.type = 'sawtooth';
      tootOsc.frequency.setValueAtTime(baseNote * 0.5, now);
      tootLP.type = 'lowpass';
      tootLP.frequency.setValueAtTime(260, now);
      tootGain.gain.setValueAtTime(0.18 * scale, now);
      tootGain.gain.exponentialRampToValueAtTime(0.008, now + 0.32);
      tootOsc.connect(tootLP);
      tootLP.connect(tootGain);
      tootGain.connect(this.fartBus ?? ctx.destination);

      saxOsc.start(now);
      saxSub.start(now);
      vibOsc.start(now);
      tootOsc.start(now);
      saxOsc.stop(now + 0.43);
      saxSub.stop(now + 0.43);
      vibOsc.stop(now + 0.43);
      tootOsc.stop(now + 0.34);
      return;
    }

    if (playerSkinId === 'guy_manson') {
      // Guy Manson: Retro sci-fi ray gun laser SFX farts! (pew-pew-ZZAP!)
      const zaps = [
        { delay: 0, startF: 2350, endF: 220, dur: 0.16, amp: 0.34 },
        { delay: 0.11, startF: 1850, endF: 165, dur: 0.14, amp: 0.26 },
        { delay: 0.22, startF: 2680, endF: 140, dur: 0.19, amp: 0.3 }
      ];
      zaps.forEach(({ delay, startF, endF, dur, amp }) => {
        const t = now + delay;
        const laser = ctx.createOscillator();
        const wobble = ctx.createOscillator();
        const wobbleGain = ctx.createGain();
        const bp = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        laser.type = 'sawtooth';
        laser.frequency.setValueAtTime(startF, t);
        laser.frequency.exponentialRampToValueAtTime(endF, t + dur);

        // Classic retro ray-gun vibrato FM shimmer
        wobble.type = 'sine';
        wobble.frequency.setValueAtTime(42, t);
        wobbleGain.gain.setValueAtTime(160, t);
        wobble.connect(wobbleGain);
        wobbleGain.connect(laser.frequency);

        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(startF * 0.72, t);
        bp.frequency.exponentialRampToValueAtTime(endF * 1.4, t + dur);
        bp.Q.setValueAtTime(2.2, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(amp * scale, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.004, t + dur);

        laser.connect(bp);
        bp.connect(gain);
        gain.connect(this.fartBus ?? ctx.destination);

        laser.start(t);
        wobble.start(t);
        laser.stop(t + dur + 0.02);
        wobble.stop(t + dur + 0.02);
      });

      // Sub-alien plasma punch underneath the pew-pew
      const plasma = ctx.createOscillator();
      const pGain = ctx.createGain();
      plasma.type = 'triangle';
      plasma.frequency.setValueAtTime(190, now);
      plasma.frequency.exponentialRampToValueAtTime(52, now + 0.34);
      pGain.gain.setValueAtTime(0.2 * scale, now);
      pGain.gain.exponentialRampToValueAtTime(0.005, now + 0.36);
      plasma.connect(pGain);
      pGain.connect(this.fartBus ?? ctx.destination);
      plasma.start(now);
      plasma.stop(now + 0.38);
      return;
    }

    if (playerSkinId === 'br0d1e') {
      // Br0d1e: Flatbed optical scanner carriage sweep SFX!
      // 1. Optical lock-in click
      const click = ctx.createOscillator();
      const clickGain = ctx.createGain();
      click.type = 'square';
      click.frequency.setValueAtTime(1400, now);
      click.frequency.exponentialRampToValueAtTime(420, now + 0.022);
      clickGain.gain.setValueAtTime(0.16 * scale, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
      click.connect(clickGain);
      clickGain.connect(this.fartBus ?? ctx.destination);
      click.start(now);
      click.stop(now + 0.03);

      // 2. Rising glass-bed scanner servo hum & rapid return sweep
      const scan = ctx.createOscillator();
      const scanSub = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const bp = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      scan.type = 'sawtooth';
      scan.frequency.setValueAtTime(215, now + 0.025);
      scan.frequency.linearRampToValueAtTime(640, now + 0.23);
      scan.frequency.exponentialRampToValueAtTime(260, now + 0.36);

      scanSub.type = 'sine';
      scanSub.frequency.setValueAtTime(430, now + 0.025);
      scanSub.frequency.linearRampToValueAtTime(1280, now + 0.23);
      scanSub.frequency.exponentialRampToValueAtTime(520, now + 0.36);

      mod.type = 'square';
      mod.frequency.setValueAtTime(24, now + 0.025);
      modGain.gain.setValueAtTime(16, now + 0.025);
      mod.connect(modGain);
      modGain.connect(scan.frequency);

      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1050, now + 0.025);
      bp.Q.setValueAtTime(3.2, now + 0.025);

      gain.gain.setValueAtTime(0.001, now + 0.02);
      gain.gain.linearRampToValueAtTime(0.24 * scale, now + 0.05);
      gain.gain.setValueAtTime(0.2 * scale, now + 0.28);
      gain.gain.exponentialRampToValueAtTime(0.004, now + 0.39);

      scan.connect(bp);
      scanSub.connect(bp);
      bp.connect(gain);
      gain.connect(this.fartBus ?? ctx.destination);

      scan.start(now + 0.025);
      scanSub.start(now + 0.025);
      mod.start(now + 0.025);
      scan.stop(now + 0.41);
      scanSub.stop(now + 0.41);
      mod.stop(now + 0.41);

      // 3. Laser-sensor scan-complete beep
      const beep = ctx.createOscillator();
      const bGain = ctx.createGain();
      beep.type = 'sine';
      beep.frequency.setValueAtTime(1568, now + 0.34);
      bGain.gain.setValueAtTime(0.11 * scale, now + 0.34);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      beep.connect(bGain);
      bGain.connect(this.fartBus ?? ctx.destination);
      beep.start(now + 0.34);
      beep.stop(now + 0.43);
      return;
    }

    // 1. Modulated rasp / rumble oscillator
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const baseFreq = 85 + Math.random() * 30;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.linearRampToValueAtTime(baseFreq * 0.7, now + 0.1);
    osc.frequency.linearRampToValueAtTime(baseFreq * 1.3, now + 0.2);
    osc.frequency.exponentialRampToValueAtTime(35, now + 0.38);

    // Filter to give it brassy bathroom acoustics
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(380, now);
    filter.Q.setValueAtTime(4, now);

    gain.gain.setValueAtTime(0.4 * scale, now);
    gain.gain.linearRampToValueAtTime(0.45 * scale, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.fartBus ?? ctx.destination);

    // 2. High squeak flutter
    const squeak = ctx.createOscillator();
    const squeakGain = ctx.createGain();
    squeak.type = 'sine';
    squeak.frequency.setValueAtTime(320, now);
    squeak.frequency.exponentialRampToValueAtTime(140, now + 0.25);
    squeakGain.gain.setValueAtTime(0.2 * scale, now);
    squeakGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    squeak.connect(squeakGain);
    squeakGain.connect(this.fartBus ?? ctx.destination);

    osc.start(now);
    squeak.start(now);
    osc.stop(now + 0.42);
    squeak.stop(now + 0.3);
  }

  // Wet, bubbly comic "Shart" burst + tiny poop droplet splatters hitting porcelain
  playShart() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Wet choppy sawtooth splutter
    const osc = ctx.createOscillator();
    const oscFilter = ctx.createBiquadFilter();
    const oscGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.linearRampToValueAtTime(58, now + 0.06);
    osc.frequency.linearRampToValueAtTime(96, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.28);

    oscFilter.type = 'bandpass';
    oscFilter.frequency.setValueAtTime(520, now);
    oscFilter.frequency.linearRampToValueAtTime(260, now + 0.25);
    oscFilter.Q.setValueAtTime(3.2, now);

    oscGain.gain.setValueAtTime(0.42, now);
    oscGain.gain.linearRampToValueAtTime(0.32, now + 0.09);
    oscGain.gain.exponentialRampToValueAtTime(0.01, now + 0.29);

    osc.connect(oscFilter);
    oscFilter.connect(oscGain);
    oscGain.connect(this.fartBus ?? ctx.destination);
    osc.start(now);
    osc.stop(now + 0.31);

    // 2. Wet squelch noise burst
    const dur = 0.24;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / ctx.sampleRate;
      const flutter = 0.55 + 0.45 * Math.sin(t * 95);
      data[i] = (Math.random() * 2 - 1) * flutter * Math.exp(-t * 9.5);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const sqFilter = ctx.createBiquadFilter();
    sqFilter.type = 'bandpass';
    sqFilter.frequency.setValueAtTime(620, now);
    sqFilter.frequency.exponentialRampToValueAtTime(1450, now + 0.14);
    sqFilter.Q.setValueAtTime(2.4, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.48, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + dur);

    noise.connect(sqFilter);
    sqFilter.connect(noiseGain);
    noiseGain.connect(this.fartBus ?? ctx.destination);
    noise.start(now);

    // 3. Tiny porcelain splat droplet pops right after
    [0.08, 0.14, 0.2].forEach((delay, idx) => {
      const t = now + delay;
      const drop = ctx.createOscillator();
      const dropGain = ctx.createGain();
      drop.type = 'sine';
      const base = 240 + idx * 55;
      drop.frequency.setValueAtTime(base, t);
      drop.frequency.exponentialRampToValueAtTime(base * 2.1, t + 0.045);

      dropGain.gain.setValueAtTime(0.14, t);
      dropGain.gain.exponentialRampToValueAtTime(0.005, t + 0.055);

      drop.connect(dropGain);
      dropGain.connect(ctx.destination);
      drop.start(t);
      drop.stop(t + 0.06);
    });
  }

  // Visceral skin-slap transient driven by Adaptable Ass Engine acoustic profile + outcome cue
  playButtSmack(
    survived: boolean = true,
    toneOrMetal:
      | boolean
      | { tone?: AssSlapTone; volumeScale?: number; pitchMult?: number } = false
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const opts =
      typeof toneOrMetal === 'boolean'
        ? { tone: (toneOrMetal ? 'cold_metal' : 'crisp_firm') as AssSlapTone, volumeScale: 1.0, pitchMult: 1.0 }
        : {
            tone: toneOrMetal.tone ?? 'crisp_firm',
            volumeScale: toneOrMetal.volumeScale ?? 1.0,
            pitchMult: toneOrMetal.pitchMult ?? 1.0
          };
    const vol = Math.max(0.6, Math.min(1.6, opts.volumeScale));
    const pitch = Math.max(0.65, Math.min(1.45, opts.pitchMult));

    if (opts.tone === 'cold_metal') {
      // Cold solid steel plate "THUNK" — heavy dead chassis thud + dampened icy metal clang, zero fleshy squish
      const thudOsc = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thudOsc.type = 'triangle';
      thudOsc.frequency.setValueAtTime(155 * pitch, now);
      thudOsc.frequency.exponentialRampToValueAtTime(52 * pitch, now + 0.09);
      thudGain.gain.setValueAtTime(0.68 * vol, now);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      thudOsc.connect(thudGain);
      thudGain.connect(ctx.destination);
      thudOsc.start(now);
      thudOsc.stop(now + 0.15);

      // Deadened cold sheet-metal overtone partials
      [318, 492, 865].forEach((freq, idx) => {
        const f = freq * pitch;
        const metalOsc = ctx.createOscillator();
        const metalGain = ctx.createGain();
        metalOsc.type = idx === 0 ? 'square' : 'sine';
        metalOsc.frequency.setValueAtTime(f, now);
        metalOsc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 0.11);

        const lp = ctx.createBiquadFilter();
        lp.type = 'bandpass';
        lp.frequency.setValueAtTime(f, now);
        lp.Q.setValueAtTime(4.5, now);

        metalGain.gain.setValueAtTime((idx === 0 ? 0.18 : 0.14) * vol, now);
        metalGain.gain.exponentialRampToValueAtTime(0.001, now + (0.09 + idx * 0.02));

        metalOsc.connect(lp);
        lp.connect(metalGain);
        metalGain.connect(ctx.destination);
        metalOsc.start(now);
        metalOsc.stop(now + 0.16);
      });

      // Short cold crisp impact transient
      const bufLen = Math.floor(ctx.sampleRate * 0.032);
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.007));
      }
      const clickSrc = ctx.createBufferSource();
      clickSrc.buffer = buf;
      const clickFilter = ctx.createBiquadFilter();
      clickFilter.type = 'highpass';
      clickFilter.frequency.setValueAtTime(1600, now);
      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(0.32 * vol, now);
      clickGain.gain.exponentialRampToValueAtTime(0.005, now + 0.03);
      clickSrc.connect(clickFilter);
      clickFilter.connect(clickGain);
      clickGain.connect(ctx.destination);
      clickSrc.start(now);
      clickSrc.stop(now + 0.035);
    } else {
      const isFirm = opts.tone === 'crisp_firm';
      const isHeavy = opts.tone === 'heavy_fleshy';
      const isFlappy = opts.tone === 'flappy_wet';
      const isBoney = opts.tone === 'light_boney';
      const isAlien = opts.tone === 'rubbery_alien';

      const emitNoiseCrack = (startAt: number, gainAmp: number, bpFreq: number, decaySec: number) => {
        const dur = isHeavy ? 0.11 : 0.085;
        const bufferSize = Math.floor(ctx.sampleRate * dur);
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * decaySec));
        }

        const noise = ctx.createBufferSource();
        noise.buffer = buffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(bpFreq * pitch, startAt);
        bp.Q.setValueAtTime(isFirm ? 1.7 : isHeavy ? 0.95 : 1.35, startAt);

        const slapGain = ctx.createGain();
        slapGain.gain.setValueAtTime(Math.min(1.0, gainAmp * vol), startAt);
        slapGain.gain.exponentialRampToValueAtTime(0.01, startAt + dur);

        noise.connect(bp);
        bp.connect(slapGain);
        slapGain.connect(ctx.destination);
        noise.start(startAt);
        noise.stop(startAt + dur + 0.01);
      };

      // 1. Primary skin-slap transient tuned by character tissue firmness
      const crackFreq = isFirm ? 1520 : isBoney ? 1850 : isHeavy ? 780 : isFlappy ? 1050 : 1220;
      const crackDecay = isFirm ? 0.013 : isHeavy ? 0.024 : isBoney ? 0.011 : 0.017;
      emitNoiseCrack(now, isFirm ? 0.78 : isHeavy ? 0.62 : 0.64, crackFreq, crackDecay);

      // Extra high-snap whip layer on firm cheeks (Big Pete cracks loud!)
      if (isFirm) {
        emitNoiseCrack(now, 0.42, 2650, 0.008);
      }

      // Secondary trailing cheek flap slap for Nigel's loose flapping cheeks
      if (isFlappy) {
        emitNoiseCrack(now + 0.048, 0.38, 860, 0.018);
      }

      // 2. Body resonance thwack (taut firm drum-pop vs heavy pillow thud vs alien boing)
      const thumpOsc = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thumpOsc.type = isAlien ? 'triangle' : 'sine';
      const startHz = (isFirm ? 215 : isHeavy ? 148 : isBoney ? 290 : isAlien ? 320 : 230) * pitch;
      const endHz = (isFirm ? 62 : isHeavy ? 42 : isBoney ? 115 : isAlien ? 145 : 68) * pitch;
      const bodyDur = isHeavy ? 0.15 : isFirm ? 0.095 : 0.11;

      thumpOsc.frequency.setValueAtTime(startHz, now);
      thumpOsc.frequency.exponentialRampToValueAtTime(endHz, now + bodyDur);
      if (isAlien) {
        thumpOsc.frequency.exponentialRampToValueAtTime(220 * pitch, now + 0.16);
      }

      thumpGain.gain.setValueAtTime(Math.min(0.9, (isFirm ? 0.54 : isHeavy ? 0.56 : 0.4) * vol), now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + bodyDur + (isAlien ? 0.06 : 0.02));

      thumpOsc.connect(thumpGain);
      thumpGain.connect(ctx.destination);
      thumpOsc.start(now);
      thumpOsc.stop(now + bodyDur + 0.08);

      // Subtle firm-cheek ripple shimmer pulse 24ms after impact (for crisp_firm)
      if (isFirm) {
        const ripOsc = ctx.createOscillator();
        const ripGain = ctx.createGain();
        ripOsc.type = 'sine';
        ripOsc.frequency.setValueAtTime(165 * pitch, now + 0.024);
        ripOsc.frequency.exponentialRampToValueAtTime(78 * pitch, now + 0.11);
        ripGain.gain.setValueAtTime(0.22 * vol, now + 0.024);
        ripGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        ripOsc.connect(ripGain);
        ripGain.connect(ctx.destination);
        ripOsc.start(now + 0.024);
        ripOsc.stop(now + 0.13);
      }
    }

    // 3. Outcome cue: Bright bonus ding vs Oops early drop slide
    const cueOsc = ctx.createOscillator();
    const cueGain = ctx.createGain();
    if (survived) {
      cueOsc.type = 'triangle';
      cueOsc.frequency.setValueAtTime(523.25, now + 0.06);
      cueOsc.frequency.setValueAtTime(783.99, now + 0.13);
      cueGain.gain.setValueAtTime(0, now);
      cueGain.gain.setValueAtTime(0.18, now + 0.06);
      cueGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      cueOsc.connect(cueGain);
      cueGain.connect(ctx.destination);
      cueOsc.start(now + 0.06);
      cueOsc.stop(now + 0.3);
    } else {
      cueOsc.type = 'sawtooth';
      cueOsc.frequency.setValueAtTime(420, now + 0.05);
      cueOsc.frequency.exponentialRampToValueAtTime(110, now + 0.28);
      cueGain.gain.setValueAtTime(0, now);
      cueGain.gain.setValueAtTime(0.16, now + 0.05);
      cueGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      cueOsc.connect(cueGain);
      cueGain.connect(ctx.destination);
      cueOsc.start(now + 0.05);
      cueOsc.stop(now + 0.32);
    }
  }

  // Squish sound for bending soft-body segments
  playSquish() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.12);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  // Toilet flush with vortex rushing water and comical drain suction pop
  playFlush(withSuctionPop: boolean = true) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const duration = withSuctionPop ? 2.2 : 1.5;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    // Resonant swirling low-pass filter
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.linearRampToValueAtTime(1200, now + 0.6);
    filter.frequency.exponentialRampToValueAtTime(140, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.linearRampToValueAtTime(0.42, now + 0.5);
    gain.gain.exponentialRampToValueAtTime(0.01, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    noise.start(now);
    noise.stop(now + duration);

    // Deep vortex whirlpool hum
    const swirlOsc = ctx.createOscillator();
    const swirlGain = ctx.createGain();
    swirlOsc.type = 'sine';
    swirlOsc.frequency.setValueAtTime(130, now);
    swirlOsc.frequency.linearRampToValueAtTime(85, now + 1.2);
    swirlOsc.frequency.exponentialRampToValueAtTime(40, now + duration);

    swirlGain.gain.setValueAtTime(0.22, now);
    swirlGain.gain.exponentialRampToValueAtTime(0.01, now + duration);

    swirlOsc.connect(swirlGain);
    swirlGain.connect(ctx.destination);
    swirlOsc.start(now);
    swirlOsc.stop(now + duration);

    // Final drain suction pop "SLURP!"
    if (withSuctionPop) {
      const popTime = now + 1.4;
      const popOsc = ctx.createOscillator();
      const popGain = ctx.createGain();
      popOsc.type = 'triangle';
      popOsc.frequency.setValueAtTime(650, popTime);
      popOsc.frequency.exponentialRampToValueAtTime(90, popTime + 0.16);

      popGain.gain.setValueAtTime(0, popTime);
      popGain.gain.setValueAtTime(0.35, popTime + 0.01);
      popGain.gain.exponentialRampToValueAtTime(0.001, popTime + 0.2);

      popOsc.connect(popGain);
      popGain.connect(ctx.destination);
      popOsc.start(popTime);
      popOsc.stop(popTime + 0.22);
    }
  }

  private sampleAnalyser(
    analyser: AnalyserNode | null,
    timeData: Uint8Array<ArrayBuffer> | null,
    freqData: Uint8Array<ArrayBuffer> | null,
    bandsOut: Float32Array,
    rmsBoost: number
  ): number {
    if (!analyser || !timeData || !freqData || !this.enabled || !this.ctx || this.ctx.state !== 'running') {
      bandsOut.fill(0);
      return 0;
    }

    analyser.getByteTimeDomainData(timeData);
    analyser.getByteFrequencyData(freqData);

    let sumSq = 0;
    for (let i = 0; i < timeData.length; i++) {
      const centered = (timeData[i] - 128) / 128;
      sumSq += centered * centered;
    }
    const rms = Math.sqrt(sumSq / timeData.length);

    let lowMidAvg = 0;
    const count = Math.min(bandsOut.length, freqData.length);
    for (let i = 0; i < count; i++) {
      const norm = freqData[i] / 255;
      bandsOut[i] = norm;
      if (i < 8) lowMidAvg += norm;
    }
    lowMidAvg /= 8;

    return Math.min(1, Math.max(rms * rmsBoost, lowMidAvg * 0.95));
  }

  // Aggressive, mouth-watering cartoon bite SFX for Confirm & Eat sequence
  playChompBite(biteIndex: number = 0, crunchy: boolean = true) {
    const ctx = this.getContext();
    if (!ctx) return;
    this.duckAmbience(0.45);
    const now = ctx.currentTime;
    const pitchBoost = 1 + biteIndex * 0.09;

    // 1. Heavy jaw-slam impact (sub punch + crisp bone/jaw transient)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(175 * pitchBoost, now);
    subOsc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    subGain.gain.setValueAtTime(0.46, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.125);
    subOsc.connect(subGain);
    subGain.connect(ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + 0.13);

    const jawOsc = ctx.createOscillator();
    const jawGain = ctx.createGain();
    jawOsc.type = 'triangle';
    jawOsc.frequency.setValueAtTime(340 * pitchBoost, now);
    jawOsc.frequency.exponentialRampToValueAtTime(88, now + 0.07);
    jawGain.gain.setValueAtTime(0.34, now);
    jawGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    jawOsc.connect(jawGain);
    jawGain.connect(ctx.destination);
    jawOsc.start(now);
    jawOsc.stop(now + 0.09);

    // 2. Layered high-energy crunch/shred noise bursts + meaty chew tear
    const burstCount = crunchy ? 4 : 3;
    for (let b = 0; b < burstCount; b++) {
      const startOffset = now + b * (crunchy ? 0.024 : 0.032);
      const dur = crunchy ? 0.055 : 0.072;
      const bufSize = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        const snap = crunchy && i < bufSize * 0.25 ? 1.55 : 1.0;
        data[i] = (Math.random() * 2 - 1) * snap * Math.exp(-i / (bufSize * 0.45));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(
        (crunchy ? 2150 : 760) * pitchBoost + b * (crunchy ? 480 : -95),
        startOffset
      );
      filter.Q.value = crunchy ? 2.1 : 3.2;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(crunchy ? 0.34 : 0.26, startOffset);
      nGain.gain.exponentialRampToValueAtTime(0.001, startOffset + dur);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(startOffset);
      noise.stop(startOffset + dur + 0.015);
    }

    // 3. Juicy mouth-watering wet squelch / lip smack
    const wetTime = now + 0.042;
    const wetOsc = ctx.createOscillator();
    const wetFilter = ctx.createBiquadFilter();
    const wetGain = ctx.createGain();
    wetOsc.type = 'sawtooth';
    wetOsc.frequency.setValueAtTime(290 * pitchBoost, wetTime);
    wetOsc.frequency.exponentialRampToValueAtTime(145, wetTime + 0.06);
    wetOsc.frequency.exponentialRampToValueAtTime(430, wetTime + 0.11);
    wetFilter.type = 'bandpass';
    wetFilter.frequency.setValueAtTime(920, wetTime);
    wetFilter.frequency.exponentialRampToValueAtTime(1650, wetTime + 0.1);
    wetFilter.Q.value = 3.6;
    wetGain.gain.setValueAtTime(0.14, wetTime);
    wetGain.gain.exponentialRampToValueAtTime(0.001, wetTime + 0.12);
    wetOsc.connect(wetFilter);
    wetFilter.connect(wetGain);
    wetGain.connect(ctx.destination);
    wetOsc.start(wetTime);
    wetOsc.stop(wetTime + 0.13);

    // 4. Final devour swallow + satisfied "MMMPH!" hum + sparkle chime
    if (biteIndex >= 3) {
      const gulpTime = now + 0.095;
      const gulpOsc = ctx.createOscillator();
      const gulpGain = ctx.createGain();
      gulpOsc.type = 'sine';
      gulpOsc.frequency.setValueAtTime(520, gulpTime);
      gulpOsc.frequency.exponentialRampToValueAtTime(96, gulpTime + 0.14);
      gulpGain.gain.setValueAtTime(0.32, gulpTime);
      gulpGain.gain.exponentialRampToValueAtTime(0.001, gulpTime + 0.16);
      gulpOsc.connect(gulpGain);
      gulpGain.connect(ctx.destination);
      gulpOsc.start(gulpTime);
      gulpOsc.stop(gulpTime + 0.17);

      const mmmOsc = ctx.createOscillator();
      const mmmGain = ctx.createGain();
      mmmOsc.type = 'triangle';
      mmmOsc.frequency.setValueAtTime(175, gulpTime + 0.06);
      mmmOsc.frequency.linearRampToValueAtTime(215, gulpTime + 0.2);
      mmmGain.gain.setValueAtTime(0.14, gulpTime + 0.06);
      mmmGain.gain.exponentialRampToValueAtTime(0.001, gulpTime + 0.25);
      mmmOsc.connect(mmmGain);
      mmmGain.connect(ctx.destination);
      mmmOsc.start(gulpTime + 0.06);
      mmmOsc.stop(gulpTime + 0.27);

      const chimeOsc = ctx.createOscillator();
      const chimeGain = ctx.createGain();
      chimeOsc.type = 'sine';
      chimeOsc.frequency.setValueAtTime(880, gulpTime + 0.06);
      chimeOsc.frequency.exponentialRampToValueAtTime(1318.5, gulpTime + 0.18);
      chimeGain.gain.setValueAtTime(0.16, gulpTime + 0.06);
      chimeGain.gain.exponentialRampToValueAtTime(0.001, gulpTime + 0.3);
      chimeOsc.connect(chimeGain);
      chimeGain.connect(ctx.destination);
      chimeOsc.start(gulpTime + 0.06);
      chimeOsc.stop(gulpTime + 0.32);
    }
  }

  // Heavy vacuum slurp, icy fizz crackle & refreshing gulp SFX for Drinks
  playSlurpSip(sipIndex: number = 0, fizzy: boolean = true) {
    const ctx = this.getContext();
    if (!ctx) return;
    this.duckAmbience(0.4);
    const now = ctx.currentTime;
    const pitchBoost = 1 + sipIndex * 0.12;

    // 1. Deep straw suction pull
    const sipOsc = ctx.createOscillator();
    const sipGain = ctx.createGain();
    sipOsc.type = 'sine';
    sipOsc.frequency.setValueAtTime(230 * pitchBoost, now);
    sipOsc.frequency.exponentialRampToValueAtTime(780 * pitchBoost, now + 0.12);
    sipOsc.frequency.exponentialRampToValueAtTime(420 * pitchBoost, now + 0.17);
    sipGain.gain.setValueAtTime(0.24, now);
    sipGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    sipOsc.connect(sipGain);
    sipGain.connect(ctx.destination);
    sipOsc.start(now);
    sipOsc.stop(now + 0.2);

    // 2. Bandpass straw slurp air / loud fizzy bubble crackle
    const dur = 0.17;
    const bufSize = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      const env = Math.sin((i / bufSize) * Math.PI);
      const pop = fizzy && Math.random() < 0.12 ? 2.2 : 0.85;
      data[i] = (Math.random() * 2 - 1) * env * pop;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(680 * pitchBoost, now);
    filter.frequency.exponentialRampToValueAtTime(fizzy ? 3100 : 1750, now + dur);
    filter.Q.value = 2.8;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.3, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + dur + 0.015);

    // 3. Final cup drain bottom-straw vacuum gulp & crisp ice clink
    if (sipIndex >= 3) {
      const doneTime = now + 0.085;
      const gulp = ctx.createOscillator();
      const gulpGain = ctx.createGain();
      gulp.type = 'sine';
      gulp.frequency.setValueAtTime(580, doneTime);
      gulp.frequency.exponentialRampToValueAtTime(110, doneTime + 0.14);
      gulpGain.gain.setValueAtTime(0.28, doneTime);
      gulpGain.gain.exponentialRampToValueAtTime(0.001, doneTime + 0.16);
      gulp.connect(gulpGain);
      gulpGain.connect(ctx.destination);
      gulp.start(doneTime);
      gulp.stop(doneTime + 0.17);

      const clink = ctx.createOscillator();
      const clinkGain = ctx.createGain();
      clink.type = 'triangle';
      clink.frequency.setValueAtTime(1174, doneTime + 0.03);
      clink.frequency.exponentialRampToValueAtTime(1760, doneTime + 0.14);
      clinkGain.gain.setValueAtTime(0.18, doneTime + 0.03);
      clinkGain.gain.exponentialRampToValueAtTime(0.001, doneTime + 0.27);
      clink.connect(clinkGain);
      clinkGain.connect(ctx.destination);
      clink.start(doneTime + 0.03);
      clink.stop(doneTime + 0.29);
    }
  }

  // Crisp ceramic-wood tap when switching course tabs
  playMenuTab() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.048);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  // Uplifting two-note tray stamp chime when unlocking next course or confirming contender
  playStepUnlock() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.065;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.03, t + 0.14);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.21);
    });
  }

  // Course-specific appetizing selection SFX (plate tap + sizzle / crunch / frosted glass clink)
  playMealSelect(category: 'side' | 'main' | 'drink', itemId: string) {
    const ctx = this.getContext();
    if (!ctx) return;
    this.duckAmbience(0.28);
    const now = ctx.currentTime;

    // Tactile porcelain tray plop
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(category === 'main' ? 195 : category === 'drink' ? 320 : 260, now);
    thud.frequency.exponentialRampToValueAtTime(92, now + 0.065);
    thudGain.gain.setValueAtTime(0.16, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    thud.connect(thudGain);
    thudGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.08);

    if (category === 'drink') {
      // Bright glass clink + subtle cold fizz shimmer
      const clinkF = itemId === 'triple_espresso' || itemId === 'garlic_ramen' ? 1180 : 1620;
      [clinkF, clinkF * 1.48].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + 0.015);
        gain.gain.setValueAtTime(idx === 0 ? 0.09 : 0.06, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + 0.015);
        osc.stop(now + 0.24);
      });

      const dur = 0.1;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.45));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2600, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.08, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now + 0.01);
      noise.stop(now + dur + 0.02);
    } else if (category === 'main') {
      // Warm savory platter sizzle + satisfying chime
      const dur = 0.12;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.5));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3200, now);
      bp.frequency.exponentialRampToValueAtTime(1400, now + dur);
      bp.Q.value = 1.6;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.11, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now + 0.01);
      noise.stop(now + dur + 0.02);

      const chime = ctx.createOscillator();
      const cGain = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(523.25, now + 0.02);
      chime.frequency.exponentialRampToValueAtTime(659.25, now + 0.12);
      cGain.gain.setValueAtTime(0.09, now + 0.02);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      chime.connect(cGain);
      cGain.connect(ctx.destination);
      chime.start(now + 0.02);
      chime.stop(now + 0.2);
    } else {
      // Crisp starter tray crackle + bright snack pop
      const pop = ctx.createOscillator();
      const popGain = ctx.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(540, now + 0.015);
      pop.frequency.exponentialRampToValueAtTime(784, now + 0.09);
      popGain.gain.setValueAtTime(0.11, now + 0.015);
      popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      pop.connect(popGain);
      popGain.connect(ctx.destination);
      pop.start(now + 0.015);
      pop.stop(now + 0.16);
    }
  }

  // ---- Subtle Procedural Mall / Supermarket / Food Court / Public Toilet Ambience ----

  private connectWithPan(ctx: AudioContext, node: AudioNode, target: AudioNode, pan: number) {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      node.connect(panner);
      panner.connect(target);
    } else {
      node.connect(target);
    }
  }

  private createSoftNoiseBuffer(ctx: AudioContext, seconds: number, warmth: number = 0.92): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * warmth + white * (1 - warmth);
      // Crossfade edges smoothly for seamless looping
      const fadeSamples = Math.min(2048, Math.floor(length * 0.06));
      let env = 1;
      if (i < fadeSamples) env = i / fadeSamples;
      else if (i > length - fadeSamples) env = (length - i) / fadeSamples;
      data[i] = last * env * 2.4;
    }
    return buf;
  }

  public startAmbience() {
    if (!this.enabled || !this.ctx || this.ambienceStarted) return;
    const ctx = this.ctx;
    if (ctx.state !== 'running') return;

    this.ambienceStarted = true;
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.setTargetAtTime(0.095, now, 0.75);
    master.connect(ctx.destination);
    this.ambienceMaster = master;

    const mallBus = ctx.createGain();
    mallBus.gain.setValueAtTime(
      this.ambienceContext === 'foodcourt' ? 1.15 : this.ambienceContext === 'toilet' ? 0.58 : 0.95,
      now
    );
    mallBus.connect(master);
    this.mallBus = mallBus;

    const toiletBus = ctx.createGain();
    toiletBus.gain.setValueAtTime(
      this.ambienceContext === 'toilet' ? 1.18 : this.ambienceContext === 'foodcourt' ? 0.55 : 0.85,
      now
    );
    toiletBus.connect(master);
    this.toiletBus = toiletBus;

    const charBus = ctx.createGain();
    charBus.gain.setValueAtTime(this.ambienceCharacter ? 0.88 : 0.0001, now);
    charBus.connect(master);
    this.charAmbienceBus = charBus;

    this.ambienceNodes = [master, mallBus, toiletBus, charBus];
    this.ambienceSources = [];

    // Layer 1: Distant shopping centre / food court concourse HVAC + crowd wash
    const mallAir = ctx.createBufferSource();
    mallAir.buffer = this.createSoftNoiseBuffer(ctx, 5.5, 0.955);
    mallAir.loop = true;

    const mallLP = ctx.createBiquadFilter();
    mallLP.type = 'lowpass';
    mallLP.frequency.setValueAtTime(760, now);

    const mallWarmBP = ctx.createBiquadFilter();
    mallWarmBP.type = 'peaking';
    mallWarmBP.frequency.setValueAtTime(340, now);
    mallWarmBP.gain.setValueAtTime(4.5, now);

    const mallBedGain = ctx.createGain();
    mallBedGain.gain.setValueAtTime(0.22, now);

    mallAir.connect(mallLP);
    mallLP.connect(mallWarmBP);
    mallWarmBP.connect(mallBedGain);
    mallBedGain.connect(mallBus);
    mallAir.start(now);
    this.ambienceSources.push(mallAir);

    // Layer 2: Public toilet extractor vent air + subtle fluorescent tube hum
    const ventNoise = ctx.createBufferSource();
    ventNoise.buffer = this.createSoftNoiseBuffer(ctx, 4.2, 0.91);
    ventNoise.loop = true;

    const ventBP = ctx.createBiquadFilter();
    ventBP.type = 'bandpass';
    ventBP.frequency.setValueAtTime(210, now);
    ventBP.Q.setValueAtTime(1.1, now);

    const ventGain = ctx.createGain();
    ventGain.gain.setValueAtTime(0.14, now);

    ventNoise.connect(ventBP);
    ventBP.connect(ventGain);
    ventGain.connect(toiletBus);
    ventNoise.start(now);
    this.ambienceSources.push(ventNoise);

    // Ultra-quiet fluorescent ceiling ballast hum (120Hz + soft 240Hz)
    const hum1 = ctx.createOscillator();
    const hum1Gain = ctx.createGain();
    hum1.type = 'sine';
    hum1.frequency.setValueAtTime(120, now);
    hum1Gain.gain.setValueAtTime(0.022, now);
    hum1.connect(hum1Gain);
    hum1Gain.connect(toiletBus);
    hum1.start(now);

    const hum2 = ctx.createOscillator();
    const hum2Gain = ctx.createGain();
    hum2.type = 'sine';
    hum2.frequency.setValueAtTime(240, now);
    hum2Gain.gain.setValueAtTime(0.009, now);
    hum2.connect(hum2Gain);
    hum2Gain.connect(toiletBus);
    hum2.start(now);
    this.ambienceSources.push(hum1, hum2);

    this.scheduleNextAmbientEvent(true);
    if (this.ambienceCharacter) {
      this.scheduleCharacterAmbienceLoop(true);
    }
  }

  public stopAmbience() {
    this.ambienceStarted = false;
    if (this.ambienceTimer !== null) {
      window.clearTimeout(this.ambienceTimer);
      this.ambienceTimer = null;
    }
    if (this.charAmbienceTimer !== null) {
      window.clearTimeout(this.charAmbienceTimer);
      this.charAmbienceTimer = null;
    }

    const ctx = this.ctx;
    if (ctx && this.ambienceMaster) {
      const now = ctx.currentTime;
      try {
        this.ambienceMaster.gain.cancelScheduledValues(now);
        this.ambienceMaster.gain.setTargetAtTime(0.0001, now, 0.04);
      } catch {
        // ignore
      }
    }

    const sources = this.ambienceSources;
    const nodes = this.ambienceNodes;
    this.ambienceSources = [];
    this.ambienceNodes = [];
    this.ambienceMaster = null;
    this.mallBus = null;
    this.toiletBus = null;
    this.charAmbienceBus = null;

    window.setTimeout(() => {
      sources.forEach((src) => {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // ignore already stopped
        }
      });
      nodes.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      });
    }, 180);
  }

  // ---- Character-Specific Signature Ambient Soundscapes ----

  private scheduleCharacterAmbienceLoop(immediate: boolean = false) {
    if (this.charAmbienceTimer !== null) {
      window.clearTimeout(this.charAmbienceTimer);
      this.charAmbienceTimer = null;
    }
    if (!this.ambienceStarted || !this.enabled || !this.ambienceCharacter) return;

    const getCycleDelayMs = () => {
      switch (this.ambienceCharacter) {
        case 'big_pete':
          return 2500;
        case 'ol_nancy':
          return 2250;
        case 'bubba_joe':
          return 2150;
        case 'tina_mae':
          return 2400;
        case 'pride_percy':
          return 1900;
        case 'norman_nomad':
          return 2600;
        case 'jen_and_jan':
          return 1960;
        case 'fat_jackson':
          return 2120;
        default:
          return 2600;
      }
    };

    const delayMs = immediate ? 240 : getCycleDelayMs();
    this.charAmbienceTimer = window.setTimeout(() => {
      if (!this.ambienceStarted || !this.enabled || !this.ambienceCharacter) return;
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        this.triggerCharacterAmbienceBar(this.ambienceCharacter);
      }
      this.scheduleCharacterAmbienceLoop(false);
    }, delayMs);
  }

  private triggerCharacterAmbienceBar(skinId: PlayerSkinId) {
    if (!this.ctx || !this.charAmbienceBus || this.ctx.state !== 'running') return;
    const step = this.charPhraseStep++;
    switch (skinId) {
      case 'big_pete':
        this.playPete70sTinnyBandBar(step);
        break;
      case 'ol_nancy':
        this.playNancy1930sSwingBar(step);
        break;
      case 'bubba_joe':
        this.playBubbaSaloonBar(step);
        break;
      case 'tina_mae':
        this.playTinaMaeChairAndTruckBar(step);
        break;
      case 'pride_percy':
        this.playPercyFestivalSpeakerBar(step);
        break;
      case 'norman_nomad':
        this.playNormanRoadsideBar(step);
        break;
      case 'jen_and_jan':
        this.playJenAndJanDualPopBar(step);
        break;
      case 'fat_jackson':
        this.playFatJacksonAngstyRockBar(step);
        break;
    }
  }

  // Big Pete: Boring 70s soft-rock band muffled through bad tinny cassette/AM playback
  private playPete70sTinnyBandBar(step: number) {
    const ctx = this.ctx!;
    const out = this.charAmbienceBus!;
    const now = ctx.currentTime;
    const dur = 2.45;

    // Bad tinny speaker bandpass + slight nasal honk + tape hiss
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(590, now);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2050, now);
    const honk = ctx.createBiquadFilter();
    honk.type = 'peaking';
    honk.frequency.setValueAtTime(1220, now);
    honk.gain.setValueAtTime(5.5, now);

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.46, now);
    bus.connect(hp);
    hp.connect(lp);
    lp.connect(honk);
    this.connectWithPan(ctx, honk, out, 0.28);

    // Cassette tape hiss bed
    const hissLen = Math.floor(ctx.sampleRate * dur);
    const hissBuf = ctx.createBuffer(1, hissLen, ctx.sampleRate);
    const hissData = hissBuf.getChannelData(0);
    for (let i = 0; i < hissLen; i++) {
      hissData[i] = (Math.random() * 2 - 1) * 0.14;
    }
    const hiss = ctx.createBufferSource();
    hiss.buffer = hissBuf;
    const hissGain = ctx.createGain();
    hissGain.gain.setValueAtTime(0.065, now);
    hiss.connect(hissGain);
    hissGain.connect(bus);
    hiss.start(now);
    hiss.stop(now + dur);

    // Boring plodding 70s bassline + cheesy organ drone (Em7 -> A7 alternation)
    const isAlt = step % 2 === 1;
    const bassNotes = isAlt ? [110, 110, 130.81, 146.83] : [82.41, 82.41, 98.0, 110.0];
    const chord = isAlt ? [220, 277.18, 329.63, 392.0] : [164.81, 196.0, 246.94, 293.66];

    // Cheesy Farfisa organ pad with subtle cheap tape wow wobble
    chord.forEach((f) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 0.992, now + 1.2);
      osc.frequency.linearRampToValueAtTime(f * 1.005, now + 2.3);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.042, now + 0.15);
      g.gain.setValueAtTime(0.038, now + 2.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
      osc.connect(g);
      g.connect(bus);
      osc.start(now);
      osc.stop(now + 2.44);
    });

    // Plodding muffled bass & cardboard snare ticks
    bassNotes.forEach((bf, idx) => {
      const t = now + idx * 0.6;
      const bass = ctx.createOscillator();
      const bg = ctx.createGain();
      bass.type = 'triangle';
      bass.frequency.setValueAtTime(bf * 2, t);
      bg.gain.setValueAtTime(0.001, t);
      bg.gain.linearRampToValueAtTime(0.14, t + 0.02);
      bg.gain.exponentialRampToValueAtTime(0.002, t + 0.45);
      bass.connect(bg);
      bg.connect(bus);
      bass.start(t);
      bass.stop(t + 0.48);

      // Tinny snare/hat tick on beats 2 & 4
      if (idx === 1 || idx === 3) {
        const tickLen = Math.floor(ctx.sampleRate * 0.055);
        const tickBuf = ctx.createBuffer(1, tickLen, ctx.sampleRate);
        const td = tickBuf.getChannelData(0);
        for (let i = 0; i < tickLen; i++) {
          td[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.015));
        }
        const tickSrc = ctx.createBufferSource();
        tickSrc.buffer = tickBuf;
        const tg = ctx.createGain();
        tg.gain.setValueAtTime(0.16, t);
        tickSrc.connect(tg);
        tg.connect(bus);
        tickSrc.start(t);
      }
    });
  }

  // Ol' Nancy: Old 1930s NY club folk-jazz swing record player (vinyl crackle + stride swing + brass/clarinet)
  private playNancy1930sSwingBar(step: number) {
    const ctx = this.ctx!;
    const out = this.charAmbienceBus!;
    const now = ctx.currentTime;
    const dur = 2.2;

    // 78rpm shellac phonograph filter
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(340, now);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2480, now);
    const warm = ctx.createBiquadFilter();
    warm.type = 'peaking';
    warm.frequency.setValueAtTime(1020, now);
    warm.gain.setValueAtTime(4.0, now);

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.52, now);
    bus.connect(hp);
    hp.connect(lp);
    lp.connect(warm);
    this.connectWithPan(ctx, warm, out, -0.22);

    // Warm 78rpm shellac hiss + tiny random vinyl dust crackle pops
    const vinylLen = Math.floor(ctx.sampleRate * dur);
    const vinylBuf = ctx.createBuffer(1, vinylLen, ctx.sampleRate);
    const vd = vinylBuf.getChannelData(0);
    for (let i = 0; i < vinylLen; i++) {
      const dustPop = Math.random() < 0.0011 ? (Math.random() * 2 - 1) * 0.95 : 0;
      vd[i] = (Math.random() * 2 - 1) * 0.065 + dustPop;
    }
    const vinyl = ctx.createBufferSource();
    vinyl.buffer = vinylBuf;
    const vg = ctx.createGain();
    vg.gain.setValueAtTime(0.11, now);
    vinyl.connect(vg);
    vg.connect(bus);
    vinyl.start(now);
    vinyl.stop(now + dur);

    // 1930s Swing progression: C6 -> A7 -> Dm7 -> G7
    const barIdx = step % 4;
    const bassSeq = [
      [130.81, 164.81, 196.0, 220.0], // C stride
      [110.0, 138.59, 164.81, 196.0], // A7 stride
      [146.83, 174.61, 220.0, 261.63], // Dm7 stride
      [98.0, 123.47, 146.83, 174.61] // G7 stride
    ][barIdx];

    const chordSeq = [
      [261.63, 329.63, 392.0, 440.0],
      [220.0, 277.18, 329.63, 392.0],
      [293.66, 349.23, 440.0, 523.25],
      [196.0, 246.94, 293.66, 349.23]
    ][barIdx];

    const clarinetMelody = [
      [523.25, 659.25, 587.33, 523.25],
      [554.37, 659.25, 493.88, 440.0],
      [587.33, 698.46, 659.25, 587.33],
      [587.33, 523.25, 493.88, 392.0]
    ][barIdx];

    const beatDur = 0.54;
    for (let b = 0; b < 4; b++) {
      const t = now + b * beatDur;

      // Walking bass note
      const bass = ctx.createOscillator();
      const bg = ctx.createGain();
      bass.type = 'triangle';
      bass.frequency.setValueAtTime(bassSeq[b], t);
      bg.gain.setValueAtTime(0.001, t);
      bg.gain.linearRampToValueAtTime(0.16, t + 0.02);
      bg.gain.exponentialRampToValueAtTime(0.003, t + beatDur * 0.88);
      bass.connect(bg);
      bg.connect(bus);
      bass.start(t);
      bass.stop(t + beatDur * 0.92);

      // Folk-jazz guitar/banjo comp stab on swung beats 2 & 4 (plus swung skip)
      if (b === 1 || b === 3) {
        chordSeq.forEach((cf) => {
          const osc = ctx.createOscillator();
          const cg = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(cf, t);
          cg.gain.setValueAtTime(0.001, t);
          cg.gain.linearRampToValueAtTime(0.045, t + 0.01);
          cg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
          osc.connect(cg);
          cg.connect(bus);
          osc.start(t);
          osc.stop(t + 0.18);
        });
      }

      // Swung brushed-snare triplet pulse ("spang-a-lang")
      [0, beatDur * 0.66].forEach((swOff, sIdx) => {
        if (b % 2 === 0 && sIdx === 1) return;
        const st = t + swOff;
        const bLen = Math.floor(ctx.sampleRate * 0.04);
        const bBuf = ctx.createBuffer(1, bLen, ctx.sampleRate);
        const bd = bBuf.getChannelData(0);
        for (let i = 0; i < bLen; i++) {
          bd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.014));
        }
        const bSrc = ctx.createBufferSource();
        bSrc.buffer = bBuf;
        const bgain = ctx.createGain();
        bgain.gain.setValueAtTime(sIdx === 0 ? 0.075 : 0.055, st);
        bSrc.connect(bgain);
        bgain.connect(bus);
        bSrc.start(st);
      });

      // Jaunty 1930s NY clarinet / folk-jazz horn melody
      const melT = t + (b % 2 === 1 ? 0.06 : 0);
      const mel = ctx.createOscillator();
      const mg = ctx.createGain();
      mel.type = 'sine';
      mel.frequency.setValueAtTime(clarinetMelody[b], melT);
      mg.gain.setValueAtTime(0.001, melT);
      mg.gain.linearRampToValueAtTime(0.095, melT + 0.025);
      mg.gain.exponentialRampToValueAtTime(0.002, melT + beatDur * 0.78);
      mel.connect(mg);
      mg.connect(bus);
      mel.start(melT);
      mel.stop(melT + beatDur * 0.82);
    }
  }

  // Bubba Joe: Wild West barroom & detuned honky-tonk saloon piano ambient sounds
  private playBubbaSaloonBar(step: number) {
    const ctx = this.ctx!;
    const out = this.charAmbienceBus!;
    const now = ctx.currentTime;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3400, now);
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.48, now);
    bus.connect(lp);
    this.connectWithPan(ctx, lp, out, 0.12);

    const playTackNote = (freq: number, start: number, dur: number, amp: number) => {
      // Honky-tonk detuned dual upright piano strings
      [-0.006, 0.006].forEach((det) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq * (1 + det), start);
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime(amp, start + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.connect(g);
        g.connect(bus);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    };

    const bar = step % 4;
    const roots = [130.81, 174.61, 130.81, 196.0]; // C, F, C, G
    const root = roots[bar];
    const chords = [
      [261.63, 329.63, 392.0],
      [349.23, 440.0, 523.25],
      [261.63, 329.63, 392.0],
      [293.66, 392.0, 493.88]
    ][bar];
    const ragLick = [
      [523.25, 659.25, 587.33, 523.25, 659.25, 783.99],
      [698.46, 659.25, 587.33, 523.25, 587.33, 698.46],
      [523.25, 493.88, 523.25, 659.25, 587.33, 523.25],
      [587.33, 659.25, 783.99, 659.25, 587.33, 493.88]
    ][bar];

    // Boom-chuck ragtime left hand (beats 1, 2, 3, 4)
    [0, 0.52, 1.04, 1.56].forEach((off, idx) => {
      const t = now + off;
      if (idx % 2 === 0) {
        playTackNote(idx === 0 ? root : root * 1.5, t, 0.36, 0.11);
      } else {
        chords.forEach((cf) => playTackNote(cf, t, 0.24, 0.048));
      }
    });

    // Syncopated saloon right-hand ragtime run
    ragLick.forEach((nf, idx) => {
      playTackNote(nf, now + idx * 0.34 + (idx % 2 === 1 ? 0.04 : 0), 0.28, 0.068);
    });

    // Occasional barroom glass clink or wooden saloon creak
    if (Math.random() < 0.72) {
      const clinkT = now + 0.65 + Math.random() * 0.9;
      [2150, 3290].forEach((cf, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(cf + Math.random() * 140, clinkT + i * 0.03);
        g.gain.setValueAtTime(0.001, clinkT + i * 0.03);
        g.gain.linearRampToValueAtTime(0.045, clinkT + i * 0.03 + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0008, clinkT + i * 0.03 + 0.18);
        osc.connect(g);
        this.connectWithPan(ctx, g, out, -0.52);
        osc.start(clinkT + i * 0.03);
        osc.stop(clinkT + i * 0.03 + 0.2);
      });
    }
  }

  // Tina-Mae: Buckling chair metal & plastic creaks + distant reversing vehicle backup beeper
  private playTinaMaeChairAndTruckBar(step: number) {
    const ctx = this.ctx!;
    const out = this.charAmbienceBus!;
    const now = ctx.currentTime;

    // 1. Distant reversing vehicle backup alarm ("beep... beep... beep...") muffled outside the stall
    const truckPan = 0.52;
    [0.12, 1.08, 2.04].forEach((off) => {
      const t = now + off;
      const beep = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      beep.type = 'square';
      beep.frequency.setValueAtTime(1120, t);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(980, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.068, t + 0.012);
      g.gain.setValueAtTime(0.064, t + 0.26);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.32);

      beep.connect(lp);
      lp.connect(g);
      this.connectWithPan(ctx, g, out, truckPan);
      beep.start(t);
      beep.stop(t + 0.34);
    });

    // Subtle distant truck engine rumble underneath the backup alarm
    const diesel = ctx.createOscillator();
    const dieselLP = ctx.createBiquadFilter();
    const dieselG = ctx.createGain();
    diesel.type = 'sawtooth';
    diesel.frequency.setValueAtTime(54, now);
    dieselLP.type = 'lowpass';
    dieselLP.frequency.setValueAtTime(140, now);
    dieselG.gain.setValueAtTime(0.001, now);
    dieselG.gain.linearRampToValueAtTime(0.085, now + 0.3);
    dieselG.gain.setValueAtTime(0.08, now + 1.9);
    dieselG.gain.exponentialRampToValueAtTime(0.001, now + 2.35);
    diesel.connect(dieselLP);
    dieselLP.connect(dieselG);
    this.connectWithPan(ctx, dieselG, out, truckPan);
    diesel.start(now);
    diesel.stop(now + 2.38);

    // 2. Strained metal chair groan buckling under heavy weight
    const creakAt = now + (step % 2 === 0 ? 0.35 : 0.72);
    const metal = ctx.createOscillator();
    const metalBP = ctx.createBiquadFilter();
    const metalG = ctx.createGain();
    metal.type = 'sawtooth';
    metal.frequency.setValueAtTime(98 + (step % 3) * 14, creakAt);
    metal.frequency.linearRampToValueAtTime(162, creakAt + 0.22);
    metal.frequency.linearRampToValueAtTime(86, creakAt + 0.56);

    metalBP.type = 'bandpass';
    metalBP.frequency.setValueAtTime(460, creakAt);
    metalBP.Q.setValueAtTime(5.2, creakAt);

    metalG.gain.setValueAtTime(0.001, creakAt);
    metalG.gain.linearRampToValueAtTime(0.24, creakAt + 0.09);
    metalG.gain.linearRampToValueAtTime(0.18, creakAt + 0.38);
    metalG.gain.exponentialRampToValueAtTime(0.001, creakAt + 0.62);

    metal.connect(metalBP);
    metalBP.connect(metalG);
    this.connectWithPan(ctx, metalG, out, -0.18);
    metal.start(creakAt);
    metal.stop(creakAt + 0.65);

    // 3. Sharp brittle plastic shell creaks & buckle snaps
    [creakAt + 0.14, creakAt + 0.44, creakAt + 1.25].forEach((pt, idx) => {
      const pLen = Math.floor(ctx.sampleRate * 0.045);
      const pBuf = ctx.createBuffer(1, pLen, ctx.sampleRate);
      const pd = pBuf.getChannelData(0);
      for (let i = 0; i < pLen; i++) {
        pd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.01));
      }
      const pSrc = ctx.createBufferSource();
      pSrc.buffer = pBuf;
      const pBP = ctx.createBiquadFilter();
      pBP.type = 'bandpass';
      pBP.frequency.setValueAtTime(1450 + idx * 380, pt);
      pBP.Q.setValueAtTime(4.8, pt);
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(0.22, pt);
      pg.gain.exponentialRampToValueAtTime(0.002, pt + 0.045);
      pSrc.connect(pBP);
      pBP.connect(pg);
      this.connectWithPan(ctx, pg, out, idx % 2 === 0 ? -0.3 : 0.2);
      pSrc.start(pt);
    });
  }

  // Pride Month Percy: God-awful doof-doof festival EDM blown out of a cheap speaker (kept at gentle ambient level)
  private playPercyFestivalSpeakerBar(step: number) {
    const ctx = this.ctx!;
    const out = this.charAmbienceBus!;
    const now = ctx.currentTime;
    const beatDur = 0.465; // ~129 BPM relentless doof-doof

    // Blown tiny speaker waveshaper distortion + box rattle EQ, padded down so it stays ambient
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 255 - 1;
      curve[i] = Math.tanh(x * 7.5);
    }
    shaper.curve = curve;

    const speakerBox = ctx.createBiquadFilter();
    speakerBox.type = 'bandpass';
    speakerBox.frequency.setValueAtTime(980, now);
    speakerBox.Q.setValueAtTime(0.85, now);

    const grillBuzz = ctx.createBiquadFilter();
    grillBuzz.type = 'peaking';
    grillBuzz.frequency.setValueAtTime(2400, now);
    grillBuzz.gain.setValueAtTime(5.5, now);

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.3, now);
    shaper.connect(speakerBox);
    speakerBox.connect(grillBuzz);
    grillBuzz.connect(bus);
    this.connectWithPan(ctx, bus, out, 0.25);

    const bassNote = [65.41, 65.41, 58.27, 51.91][step % 4];
    const synthChord = [
      [261.63, 311.13, 392.0],
      [261.63, 311.13, 392.0],
      [233.08, 293.66, 349.23],
      [207.65, 261.63, 311.13]
    ][step % 4];

    for (let b = 0; b < 4; b++) {
      const t = now + b * beatDur;

      // Blown "DOOF" kick pounding the cheap cone into clipping
      const kick = ctx.createOscillator();
      const kg = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(145, t);
      kick.frequency.exponentialRampToValueAtTime(48, t + 0.14);
      kg.gain.setValueAtTime(0.95, t);
      kg.gain.exponentialRampToValueAtTime(0.01, t + 0.26);
      kick.connect(kg);
      kg.connect(shaper);
      kick.start(t);
      kick.stop(t + 0.28);

      // Plastic grill rattle burst synchronized with every doof kick
      const rattleLen = Math.floor(ctx.sampleRate * 0.06);
      const rattleBuf = ctx.createBuffer(1, rattleLen, ctx.sampleRate);
      const rd = rattleBuf.getChannelData(0);
      for (let i = 0; i < rattleLen; i++) {
        rd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.016));
      }
      const rSrc = ctx.createBufferSource();
      rSrc.buffer = rattleBuf;
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.24, t);
      rSrc.connect(rg);
      rg.connect(shaper);
      rSrc.start(t);

      // Off-beat cheesy festival supersaw stab + sizzling hi-hat
      const offT = t + beatDur * 0.5;
      synthChord.forEach((f, ci) => {
        const sOsc = ctx.createOscillator();
        const sg = ctx.createGain();
        sOsc.type = 'sawtooth';
        sOsc.frequency.setValueAtTime(f * (ci === 1 ? 1.008 : 0.994), offT);
        sg.gain.setValueAtTime(0.001, offT);
        sg.gain.linearRampToValueAtTime(0.14, offT + 0.015);
        sg.gain.exponentialRampToValueAtTime(0.004, offT + 0.18);
        sOsc.connect(sg);
        sg.connect(shaper);
        sOsc.start(offT);
        sOsc.stop(offT + 0.2);
      });

      // Off-beat bass pump
      const bOsc = ctx.createOscillator();
      const bg = ctx.createGain();
      bOsc.type = 'sawtooth';
      bOsc.frequency.setValueAtTime(bassNote, offT);
      bg.gain.setValueAtTime(0.28, offT);
      bg.gain.exponentialRampToValueAtTime(0.008, offT + 0.2);
      bOsc.connect(bg);
      bg.connect(shaper);
      bOsc.start(offT);
      bOsc.stop(offT + 0.22);
    }
  }

  // Norman the Nomad: Outdoor crows cawing + distant cars honking & passing roadside rumble
  private playNormanRoadsideBar(step: number) {
    const ctx = this.ctx!;
    const out = this.charAmbienceBus!;
    const now = ctx.currentTime;

    // 1. Subtle distant roadside traffic whoosh
    if (step % 2 === 0) {
      const wDur = 1.9;
      const wBuf = this.createSoftNoiseBuffer(ctx, wDur, 0.45);
      const wSrc = ctx.createBufferSource();
      wSrc.buffer = wBuf;
      const wLP = ctx.createBiquadFilter();
      wLP.type = 'lowpass';
      wLP.frequency.setValueAtTime(320, now);
      wLP.frequency.linearRampToValueAtTime(620, now + 0.9);
      wLP.frequency.linearRampToValueAtTime(260, now + wDur);
      const wg = ctx.createGain();
      wg.gain.setValueAtTime(0.001, now);
      wg.gain.linearRampToValueAtTime(0.075, now + 0.85);
      wg.gain.exponentialRampToValueAtTime(0.001, now + wDur);
      wSrc.connect(wLP);
      wLP.connect(wg);
      this.connectWithPan(ctx, wg, out, step % 4 === 0 ? -0.35 : 0.35);
      wSrc.start(now);
      wSrc.stop(now + wDur + 0.04);
    }

    // 2. Raspy crows cawing ("CAW! CAW! CAW!")
    const crowPan = step % 2 === 0 ? -0.58 : 0.54;
    const cawCount = step % 3 === 0 ? 3 : 2;
    for (let c = 0; c < cawCount; c++) {
      const ct = now + 0.16 + c * 0.42 + (Math.random() * 0.05);
      const cDur = 0.25 + Math.random() * 0.05;
      const caw = ctx.createOscillator();
      const vib = ctx.createOscillator();
      const vibGain = ctx.createGain();
      const formant = ctx.createBiquadFilter();
      const lp = ctx.createBiquadFilter();
      const cg = ctx.createGain();

      caw.type = 'sawtooth';
      const fStart = 640 + (c % 2) * 55;
      caw.frequency.setValueAtTime(fStart, ct);
      caw.frequency.exponentialRampToValueAtTime(fStart * 0.72, ct + cDur);

      // Harsh vocal fry vibrato for crow rasp
      vib.type = 'sine';
      vib.frequency.setValueAtTime(42, ct);
      vibGain.gain.setValueAtTime(38, ct);
      vib.connect(vibGain);
      vibGain.connect(caw.frequency);

      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(1240, ct);
      formant.Q.setValueAtTime(3.2, ct);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, ct);

      cg.gain.setValueAtTime(0.001, ct);
      cg.gain.linearRampToValueAtTime(0.145, ct + 0.035);
      cg.gain.setValueAtTime(0.125, ct + cDur * 0.6);
      cg.gain.exponentialRampToValueAtTime(0.001, ct + cDur);

      caw.connect(formant);
      formant.connect(lp);
      lp.connect(cg);
      this.connectWithPan(ctx, cg, out, crowPan);
      caw.start(ct);
      vib.start(ct);
      caw.stop(ct + cDur + 0.02);
      vib.stop(ct + cDur + 0.02);
    }

    // 3. Distant dual-tone car horn honk ("HONK-HONK!")
    const honkPan = crowPan > 0 ? -0.45 : 0.48;
    const honkStarts = step % 2 === 1 ? [1.28, 1.54] : [1.45];
    honkStarts.forEach((hOff, hi) => {
      const ht = now + hOff;
      const hDur = hi === 0 && honkStarts.length > 1 ? 0.14 : 0.34;
      [392.0, 493.88].forEach((hf) => {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const hg = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(hf, ht);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(860, ht); // muffled distance
        hg.gain.setValueAtTime(0.001, ht);
        hg.gain.linearRampToValueAtTime(0.048, ht + 0.018);
        hg.gain.setValueAtTime(0.044, ht + hDur - 0.04);
        hg.gain.exponentialRampToValueAtTime(0.0008, ht + hDur);
        osc.connect(lp);
        lp.connect(hg);
        this.connectWithPan(ctx, hg, out, honkPan);
        osc.start(ht);
        osc.stop(ht + hDur + 0.02);
      });
    });
  }

  // Jen & Jan: Two separate, conflicting, equally dreadful pop songs with a muffled whining lady singing
  private playJenAndJanDualPopBar(step: number) {
    const ctx = this.ctx!;
    const out = this.charAmbienceBus!;
    const now = ctx.currentTime;

    // Song A (Left ear): Cheesy 126 BPM C-major bubblegum pop + nasally whining vocalist
    const songALp = ctx.createBiquadFilter();
    songALp.type = 'lowpass';
    songALp.frequency.setValueAtTime(1650, now);
    const songAGain = ctx.createGain();
    songAGain.gain.setValueAtTime(0.32, now);
    songALp.connect(songAGain);
    this.connectWithPan(ctx, songAGain, out, -0.52);

    const chordsA = [
      [261.63, 329.63, 392.0],
      [196.0, 246.94, 293.66],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63]
    ][step % 4];
    const beatA = 0.475;
    for (let b = 0; b < 4; b++) {
      const t = now + b * beatA;
      chordsA.forEach((f) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.06, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.002, t + 0.24);
        osc.connect(g);
        g.connect(songALp);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    }

    // Whining lady A (muffled nasal vibrato sliding flat across notes)
    const whineA = [587.33, 659.25, 523.25][step % 3];
    const vOscA = ctx.createOscillator();
    const vNasalA = ctx.createBiquadFilter();
    const vGainA = ctx.createGain();
    vOscA.type = 'sawtooth';
    vOscA.frequency.setValueAtTime(whineA, now + 0.12);
    vOscA.frequency.linearRampToValueAtTime(whineA * 0.94, now + 0.95);
    vOscA.frequency.linearRampToValueAtTime(whineA * 1.03, now + 1.55);
    vNasalA.type = 'bandpass';
    vNasalA.frequency.setValueAtTime(1180, now + 0.12);
    vNasalA.Q.setValueAtTime(4.2, now + 0.12);
    vGainA.gain.setValueAtTime(0.001, now + 0.12);
    vGainA.gain.linearRampToValueAtTime(0.24, now + 0.28);
    vGainA.gain.setValueAtTime(0.2, now + 1.25);
    vGainA.gain.exponentialRampToValueAtTime(0.001, now + 1.68);
    vOscA.connect(vNasalA);
    vNasalA.connect(vGainA);
    vGainA.connect(songALp);
    vOscA.start(now + 0.12);
    vOscA.stop(now + 1.72);

    // Song B (Right ear): Conflicting 109 BPM Db-major/Bbm tragic-electro pop + whining lady B
    const songBLp = ctx.createBiquadFilter();
    songBLp.type = 'lowpass';
    songBLp.frequency.setValueAtTime(1550, now);
    const songBGain = ctx.createGain();
    songBGain.gain.setValueAtTime(0.32, now);
    songBLp.connect(songBGain);
    this.connectWithPan(ctx, songBGain, out, 0.54);

    const chordsB = [
      [277.18, 349.23, 415.3], // Db
      [207.65, 261.63, 311.13], // Ab
      [233.08, 277.18, 349.23], // Bbm
      [185.0, 233.08, 277.18] // Gb
    ][(step + 1) % 4];
    const beatB = 0.55;
    for (let b = 0; b < 3; b++) {
      const t = now + 0.18 + b * beatB;
      chordsB.forEach((f) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.065, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.002, t + 0.34);
        osc.connect(g);
        g.connect(songBLp);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    }

    // Whining lady B (overlapping flat-pitched melodramatic wail)
    const whineB = [622.25, 554.37, 466.16][step % 3];
    const vOscB = ctx.createOscillator();
    const vNasalB = ctx.createBiquadFilter();
    const vGainB = ctx.createGain();
    vOscB.type = 'sawtooth';
    vOscB.frequency.setValueAtTime(whineB * 0.96, now + 0.35);
    vOscB.frequency.linearRampToValueAtTime(whineB * 1.04, now + 0.85);
    vOscB.frequency.linearRampToValueAtTime(whineB * 0.89, now + 1.82);
    vNasalB.type = 'bandpass';
    vNasalB.frequency.setValueAtTime(1040, now + 0.35);
    vNasalB.Q.setValueAtTime(4.5, now + 0.35);
    vGainB.gain.setValueAtTime(0.001, now + 0.35);
    vGainB.gain.linearRampToValueAtTime(0.24, now + 0.52);
    vGainB.gain.setValueAtTime(0.19, now + 1.45);
    vGainB.gain.exponentialRampToValueAtTime(0.001, now + 1.88);
    vOscB.connect(vNasalB);
    vNasalB.connect(vGainB);
    vGainB.connect(songBLp);
    vOscB.start(now + 0.35);
    vOscB.stop(now + 1.92);
  }

  // Fat Jackson: Overly serious corny 2000s butt-rock / angsty edge-lord power-chord ballad
  private playFatJacksonAngstyRockBar(step: number) {
    const ctx = this.ctx!;
    const out = this.charAmbienceBus!;
    const now = ctx.currentTime;

    // Distorted amp stack filtered nicely so it sits comfortably in background ambience
    const ampClip = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 255 - 1;
      curve[i] = Math.tanh(x * 5.2);
    }
    ampClip.curve = curve;

    const cabLP = ctx.createBiquadFilter();
    cabLP.type = 'lowpass';
    cabLP.frequency.setValueAtTime(2150, now);

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.32, now);
    ampClip.connect(cabLP);
    cabLP.connect(bus);
    this.connectWithPan(ctx, bus, out, -0.15);

    // Melodramatic minor Drop-D progression: Dm5 -> Bb5 -> Gm5 -> A5
    const barIdx = step % 4;
    const rootFreq = [73.42, 58.27, 98.0, 110.0][barIdx];
    const leadNote = [587.33, 466.16, 523.25, 440.0][barIdx];
    const arpNotes = [rootFreq * 2, rootFreq * 3, rootFreq * 4.76, rootFreq * 4]; // dark minor arpeggio

    // 1. Overly dramatic clean/chorus "sad verses" arpeggio
    arpNotes.forEach((af, i) => {
      const t = now + i * 0.48;
      const aOsc = ctx.createOscillator();
      const ag = ctx.createGain();
      aOsc.type = 'triangle';
      aOsc.frequency.setValueAtTime(af, t);
      ag.gain.setValueAtTime(0.001, t);
      ag.gain.linearRampToValueAtTime(0.16, t + 0.02);
      ag.gain.exponentialRampToValueAtTime(0.003, t + 0.56);
      aOsc.connect(ag);
      ag.connect(bus);
      aOsc.start(t);
      aOsc.stop(t + 0.58);
    });

    // 2. Heavy angsty power-chord chugs (root + 5th + octave through tube crunch)
    [0, 0.52, 1.04, 1.38, 1.68].forEach((off, ci) => {
      const t = now + off;
      const chordDur = ci === 0 || ci === 2 ? 0.42 : 0.24;
      [rootFreq, rootFreq * 1.498, rootFreq * 2].forEach((pf) => {
        const gOsc = ctx.createOscillator();
        const gg = ctx.createGain();
        gOsc.type = 'sawtooth';
        gOsc.frequency.setValueAtTime(pf, t);
        gg.gain.setValueAtTime(0.001, t);
        gg.gain.linearRampToValueAtTime(0.13, t + 0.015);
        gg.gain.exponentialRampToValueAtTime(0.004, t + chordDur);
        gOsc.connect(gg);
        gg.connect(ampClip);
        gOsc.start(t);
        gOsc.stop(t + chordDur + 0.03);
      });
    });

    // 3. Overblown dramatic rock drums (BOOM... CRACK... crash)
    [0, 1.36].forEach((kt) => {
      const t = now + kt;
      const k = ctx.createOscillator();
      const kg = ctx.createGain();
      k.type = 'sine';
      k.frequency.setValueAtTime(115, t);
      k.frequency.exponentialRampToValueAtTime(42, t + 0.16);
      kg.gain.setValueAtTime(0.28, t);
      kg.gain.exponentialRampToValueAtTime(0.004, t + 0.22);
      k.connect(kg);
      kg.connect(bus);
      k.start(t);
      k.stop(t + 0.24);
    });
    const snareT = now + 1.04;
    const sLen = Math.floor(ctx.sampleRate * 0.18);
    const sBuf = ctx.createBuffer(1, sLen, ctx.sampleRate);
    const sd = sBuf.getChannelData(0);
    for (let i = 0; i < sLen; i++) {
      sd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.055));
    }
    const sSrc = ctx.createBufferSource();
    sSrc.buffer = sBuf;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.22, snareT);
    sSrc.connect(sg);
    sg.connect(bus);
    sSrc.start(snareT);

    // 4. Weeping overly earnest pinch-harmonic guitar bend
    if (step % 2 === 1) {
      const lT = now + 0.6;
      const lead = ctx.createOscillator();
      const vib = ctx.createOscillator();
      const vg = ctx.createGain();
      const lg = ctx.createGain();
      lead.type = 'sawtooth';
      lead.frequency.setValueAtTime(leadNote * 0.89, lT);
      lead.frequency.linearRampToValueAtTime(leadNote, lT + 0.35);
      vib.frequency.setValueAtTime(6.2, lT);
      vg.gain.setValueAtTime(11, lT);
      vib.connect(vg);
      vg.connect(lead.frequency);
      lg.gain.setValueAtTime(0.001, lT);
      lg.gain.linearRampToValueAtTime(0.11, lT + 0.12);
      lg.gain.exponentialRampToValueAtTime(0.002, lT + 1.25);
      lead.connect(lg);
      lg.connect(ampClip);
      lead.start(lT);
      vib.start(lT);
      lead.stop(lT + 1.28);
      vib.stop(lT + 1.28);
    }
  }

  private scheduleNextAmbientEvent(initial: boolean = false) {
    if (this.ambienceTimer !== null) {
      window.clearTimeout(this.ambienceTimer);
      this.ambienceTimer = null;
    }
    if (!this.ambienceStarted || !this.enabled) return;

    const delayMs = initial ? 900 + Math.random() * 900 : 2100 + Math.random() * 2500;
    this.ambienceTimer = window.setTimeout(() => {
      if (!this.ambienceStarted || !this.enabled) return;
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        this.triggerRandomAmbientVignette();
      }
      this.scheduleNextAmbientEvent(false);
    }, delayMs);
  }

  private triggerRandomAmbientVignette() {
    if (!this.ctx || !this.mallBus || !this.toiletBus || this.ctx.state !== 'running') return;
    const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const canFlush = perfNow - this.lastFlushAmbienceAt > 11500;

    // Weighted vignette pool tuned subtly per room context
    const pool: string[] =
      this.ambienceContext === 'toilet'
        ? ['chatter', 'drip', 'drip', 'trolley', 'checkout', 'pa', ...(canFlush ? ['flush', 'flush'] : [])]
        : this.ambienceContext === 'foodcourt'
        ? ['chatter', 'chatter', 'trolley', 'trolley', 'checkout', 'checkout', 'pa', ...(canFlush ? ['flush'] : [])]
        : ['chatter', 'chatter', 'trolley', 'checkout', 'checkout', 'drip', 'pa', ...(canFlush ? ['flush'] : [])];

    const filtered = pool.filter((k) => k !== this.lastEventKind || pool.length <= 2);
    const pick = filtered[Math.floor(Math.random() * filtered.length)] ?? 'chatter';
    this.lastEventKind = pick;

    switch (pick) {
      case 'checkout':
        this.playAmbientCheckoutBuzzAndBeep();
        break;
      case 'trolley':
        this.playAmbientSupermarketTrolley();
        break;
      case 'chatter':
        this.playAmbientCrowdChatter();
        break;
      case 'flush':
        this.lastFlushAmbienceAt = perfNow;
        this.playAmbientDistantFlush();
        break;
      case 'drip':
        this.playAmbientToiletDrip();
        break;
      case 'pa':
        this.playAmbientMallIntercom();
        break;
    }
  }

  // 1. Distant supermarket checkout conveyor buzz & barcode scanner beep
  private playAmbientCheckoutBuzzAndBeep() {
    if (!this.ctx || !this.mallBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pan = Math.random() < 0.5 ? -0.55 - Math.random() * 0.2 : 0.45 + Math.random() * 0.25;

    // Muffled belt buzz
    const buzz = ctx.createOscillator();
    const buzzLP = ctx.createBiquadFilter();
    const buzzGain = ctx.createGain();
    buzz.type = 'sawtooth';
    buzz.frequency.setValueAtTime(106 + Math.random() * 14, now);
    buzzLP.type = 'lowpass';
    buzzLP.frequency.setValueAtTime(390, now);
    buzzGain.gain.setValueAtTime(0.0001, now);
    buzzGain.gain.linearRampToValueAtTime(0.055, now + 0.08);
    buzzGain.gain.setValueAtTime(0.05, now + 0.48);
    buzzGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
    buzz.connect(buzzLP);
    buzzLP.connect(buzzGain);
    this.connectWithPan(ctx, buzzGain, this.mallBus, pan);
    buzz.start(now);
    buzz.stop(now + 0.76);

    // Distant double barcode beep muffled through the mall wall
    const beepFreq = Math.random() < 0.5 ? 2080 : 2390;
    [0.14, 0.29].forEach((offset, idx) => {
      if (idx === 1 && Math.random() < 0.35) return;
      const t = now + offset;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(beepFreq, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1350, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.055);
      osc.connect(lp);
      lp.connect(g);
      this.connectWithPan(ctx, g, this.mallBus!, pan);
      osc.start(t);
      osc.stop(t + 0.065);
    });
  }

  // 2. Distant rolling supermarket trolley rattle & faint squeaky wheel
  private playAmbientSupermarketTrolley() {
    if (!this.ctx || !this.mallBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pan = (Math.random() - 0.5) * 1.2;
    const ticks = 6 + Math.floor(Math.random() * 5);
    const step = 0.085 + Math.random() * 0.035;

    for (let i = 0; i < ticks; i++) {
      const t = now + i * step;
      const dur = 0.026;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let j = 0; j < data.length; j++) {
        data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (data.length * 0.35));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1050 + (i % 2) * 320, t);
      bp.Q.setValueAtTime(2.6, t);

      const envAmp = Math.sin(((i + 0.5) / ticks) * Math.PI) * 0.085;
      const g = ctx.createGain();
      g.gain.setValueAtTime(envAmp, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      src.connect(bp);
      bp.connect(g);
      this.connectWithPan(ctx, g, this.mallBus, pan);
      src.start(t);
      src.stop(t + dur + 0.01);
    }

    // Occasional faint squeaky trolley wheel caster
    if (Math.random() < 0.55) {
      const squeakTime = now + 0.16;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2350, squeakTime);
      osc.frequency.linearRampToValueAtTime(2720, squeakTime + 0.09);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1750, squeakTime);
      g.gain.setValueAtTime(0.0001, squeakTime);
      g.gain.linearRampToValueAtTime(0.024, squeakTime + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0006, squeakTime + 0.12);
      osc.connect(lp);
      lp.connect(g);
      this.connectWithPan(ctx, g, this.mallBus, pan);
      osc.start(squeakTime);
      osc.stop(squeakTime + 0.14);
    }
  }

  // 3. Soft muffled food court / shopping centre crowd chatter murmur
  private playAmbientCrowdChatter() {
    if (!this.ctx || !this.mallBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pan = (Math.random() - 0.5) * 1.1;
    const syllables = 3 + Math.floor(Math.random() * 3);

    let cursor = now;
    for (let s = 0; s < syllables; s++) {
      const dur = 0.16 + Math.random() * 0.14;
      const pitch = 135 + Math.random() * 85;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(pitch, cursor);
      osc.frequency.linearRampToValueAtTime(pitch * (0.88 + Math.random() * 0.25), cursor + dur);

      // Muffled formant filter so it reads as distant conversational murmur
      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(420 + Math.random() * 440, cursor);
      formant.Q.setValueAtTime(2.8, cursor);

      const muffle = ctx.createBiquadFilter();
      muffle.type = 'lowpass';
      muffle.frequency.setValueAtTime(980, cursor);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, cursor);
      g.gain.linearRampToValueAtTime(0.068, cursor + dur * 0.3);
      g.gain.exponentialRampToValueAtTime(0.0008, cursor + dur);

      osc.connect(formant);
      formant.connect(muffle);
      muffle.connect(g);
      this.connectWithPan(ctx, g, this.mallBus, pan);
      osc.start(cursor);
      osc.stop(cursor + dur + 0.02);

      cursor += dur * 0.82 + Math.random() * 0.09;
    }
  }

  // 4. Distant public toilet stall flush (muffled swirling porcelain vortex)
  private playAmbientDistantFlush() {
    if (!this.ctx || !this.toiletBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const duration = 2.1;
    const pan = Math.random() < 0.5 ? -0.45 - Math.random() * 0.25 : 0.45 + Math.random() * 0.25;

    const buf = this.createSoftNoiseBuffer(ctx, duration, 0.82);
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    lp.frequency.linearRampToValueAtTime(880, now + 0.45);
    lp.frequency.exponentialRampToValueAtTime(175, now + duration);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.25);
    g.gain.linearRampToValueAtTime(0.11, now + 0.9);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(lp);
    lp.connect(g);
    this.connectWithPan(ctx, g, this.toiletBus, pan);
    noise.start(now);
    noise.stop(now + duration + 0.03);

    // Subtle adjacent-stall pipe resonance
    const pipe = ctx.createOscillator();
    const pipeG = ctx.createGain();
    pipe.type = 'sine';
    pipe.frequency.setValueAtTime(124, now);
    pipe.frequency.exponentialRampToValueAtTime(52, now + 1.6);
    pipeG.gain.setValueAtTime(0.0001, now);
    pipeG.gain.linearRampToValueAtTime(0.055, now + 0.22);
    pipeG.gain.exponentialRampToValueAtTime(0.0008, now + 1.7);
    pipe.connect(pipeG);
    this.connectWithPan(ctx, pipeG, this.toiletBus, pan);
    pipe.start(now);
    pipe.stop(now + 1.75);
  }

  // 5. Public toilet tiled sink water drip with short ceramic slap echo
  private playAmbientToiletDrip() {
    if (!this.ctx || !this.toiletBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pan = (Math.random() - 0.5) * 0.9;
    const baseF = 760 + Math.random() * 240;

    [0, 0.085].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseF, t);
      osc.frequency.exponentialRampToValueAtTime(baseF * 1.55, t + 0.045);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.065 : 0.025, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 0.065);
      osc.connect(g);
      this.connectWithPan(ctx, g, this.toiletBus!, pan);
      osc.start(t);
      osc.stop(t + 0.075);
    });
  }

  // 6. Very quiet distant shopping centre PA two-tone chime
  private playAmbientMallIntercom() {
    if (!this.ctx || !this.mallBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = [587.33, 440.0];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.22;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(920, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.042, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 0.42);
      osc.connect(lp);
      lp.connect(g);
      this.connectWithPan(ctx, g, this.mallBus!, 0.15);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  // Zero-allocation live Web Audio telemetry for straining & farting effects
  getVisualizerSnapshot(): AudioEffectVisualizerSnapshot {
    const strainIntensity = this.sampleAnalyser(
      this.strainAnalyser,
      this.strainTimeData,
      this.strainFreqData,
      this.strainBandsOut,
      5.2
    );
    const fartIntensity = this.sampleAnalyser(
      this.fartAnalyser,
      this.fartTimeData,
      this.fartFreqData,
      this.fartBandsOut,
      3.1
    );

    this.snapshot.strainIntensity = strainIntensity;
    this.snapshot.fartIntensity = fartIntensity;
    this.snapshot.combinedIntensity = Math.min(1, strainIntensity * 0.85 + fartIntensity);
    return this.snapshot;
  }

  // Olympic Judges: brief attentive murmur/chirp before lifting scorecards
  playJudgeReact() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [330, 415].forEach((freq, idx) => {
      const t = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.07);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.075, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    });
  }

  // Olympic Judges: snappy placard snap + ascending bell per judge (0, 1, 2)
  playJudgeCardLift(judgeIndex: number, score: number) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
    const pitchBoost = score >= 9 ? 1.122 : score <= 4 ? 0.89 : 1.0;
    const freq = (notes[judgeIndex] || 587.33) * pitchBoost;

    // Crisp card flip thwack
    const thwack = ctx.createOscillator();
    const thwackGain = ctx.createGain();
    thwack.type = 'triangle';
    thwack.frequency.setValueAtTime(210, now);
    thwack.frequency.exponentialRampToValueAtTime(95, now + 0.055);
    thwackGain.gain.setValueAtTime(0.14, now);
    thwackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    thwack.connect(thwackGain);
    thwackGain.connect(ctx.destination);
    thwack.start(now);
    thwack.stop(now + 0.065);

    // Bright placard chime
    const bell = ctx.createOscillator();
    const bellGain = ctx.createGain();
    bell.type = 'sine';
    bell.frequency.setValueAtTime(freq, now + 0.015);
    bellGain.gain.setValueAtTime(0.001, now + 0.015);
    bellGain.gain.linearRampToValueAtTime(0.15, now + 0.035);
    bellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    bell.connect(bellGain);
    bellGain.connect(ctx.destination);
    bell.start(now + 0.015);
    bell.stop(now + 0.36);
  }

  // Olympic Judges: cumulative /30 slam + crowd chord (win) or comic brass drop (loss)
  playJudgeVerdict(won: boolean, isPerfect: boolean = false) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (won) {
      const chord = isPerfect
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((freq, idx) => {
        const t = now + idx * 0.045;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.48);
      });
    } else {
      const sadNotes = [311.13, 277.18, 233.08];
      sadNotes.forEach((freq, idx) => {
        const t = now + idx * 0.14;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(750, t);
        osc.frequency.setValueAtTime(freq, t);
        if (idx === 2) {
          osc.frequency.linearRampToValueAtTime(freq * 0.88, t + 0.28);
        }
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.075, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + (idx === 2 ? 0.34 : 0.16));
        osc.connect(lp);
        lp.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    }
  }
}

// Haptic feedback trigger for tactile devices
export function triggerHaptic(pattern: number[] = [70, 40, 140, 50, 220, 60, 350]) {
  try {
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Graceful fallback for environments without Vibration API
  }
}

export const sounds = new SoundEngine();
