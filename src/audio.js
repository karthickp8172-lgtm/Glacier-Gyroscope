const AUDIO_STORAGE_KEY = 'glacier_gyroscope_audio_v1';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function loadAudioSettings() {
  const defaults = {
    masterVolume: 0.75,
    sfxVolume: 0.85,
    muted: false,
  };
  try {
    const raw = window.localStorage?.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;
    return {
      masterVolume: clamp(Number(parsed.masterVolume ?? defaults.masterVolume), 0, 1),
      sfxVolume: clamp(Number(parsed.sfxVolume ?? defaults.sfxVolume), 0, 1),
      muted: Boolean(parsed.muted),
    };
  } catch {
    return defaults;
  }
}

function saveAudioSettings(settings) {
  try {
    window.localStorage?.setItem(AUDIO_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

/**
 * Self-contained procedural Web Audio synthesizer for alpine wind, snowfall,
 * gyroscope mechanical resonance, platform stability cues, hazards, and player SFX.
 * Starts only after an explicit user interaction and enforces voice/cooldown caps.
 */
export class AudioSystem {
  constructor() {
    this.settings = loadAudioSettings();

    this.ctx = null;
    this.unlocked = false;
    this.masterGain = null;
    this.ambientGain = null;
    this.sfxGain = null;

    this._noiseBuffer = null;
    this._windFilter = null;
    this._windGain = null;
    this._snowGain = null;

    this._gyroOscA = null;
    this._gyroOscB = null;
    this._gyroFilter = null;
    this._gyroGain = null;

    this._lastPlayed = new Map();
    this._activeVoices = 0;
    this._maxVoices = 12;
  }

  getSettings() {
    return { ...this.settings };
  }

  setMasterVolume(value) {
    this.settings.masterVolume = clamp(value, 0, 1);
    saveAudioSettings(this.settings);
    this._applyGainSettings();
  }

  setSfxVolume(value) {
    this.settings.sfxVolume = clamp(value, 0, 1);
    saveAudioSettings(this.settings);
    this._applyGainSettings();
  }

  setMuted(muted) {
    this.settings.muted = Boolean(muted);
    saveAudioSettings(this.settings);
    this._applyGainSettings();
  }

  toggleMute() {
    this.setMuted(!this.settings.muted);
    return this.settings.muted;
  }

  /**
   * Lazily creates and resumes the AudioContext on user gesture.
   */
  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this._buildGraph();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    this.unlocked = true;
    this._applyGainSettings();
    return true;
  }

  _buildGraph() {
    const ctx = this.ctx;
    const now = ctx.currentTime;

    this.masterGain = ctx.createGain();
    this.ambientGain = ctx.createGain();
    this.sfxGain = ctx.createGain();

    this.ambientGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // Reusable 2-second white noise buffer for wind, snow, and icy scrapes
    const bufferLen = ctx.sampleRate * 2;
    this._noiseBuffer = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
    const data = this._noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferLen; i += 1) {
      const white = Math.random() * 2 - 1;
      // Gentle pink-tinted smoothing for natural alpine wind
      lastOut = (lastOut + 0.045 * white) / 1.045;
      data[i] = clamp(lastOut * 3.2 + white * 0.18, -1, 1);
    }

    // 1. Continuous alpine wind & snowfall loop (single source, modulated smoothly)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this._noiseBuffer;
    windSrc.loop = true;

    this._windFilter = ctx.createBiquadFilter();
    this._windFilter.type = 'bandpass';
    this._windFilter.frequency.setValueAtTime(240, now);
    this._windFilter.Q.setValueAtTime(1.8, now);

    this._windGain = ctx.createGain();
    this._windGain.gain.setValueAtTime(0.05, now);

    const snowFilter = ctx.createBiquadFilter();
    snowFilter.type = 'highpass';
    snowFilter.frequency.setValueAtTime(2400, now);

    this._snowGain = ctx.createGain();
    this._snowGain.gain.setValueAtTime(0.015, now);

    windSrc.connect(this._windFilter);
    this._windFilter.connect(this._windGain);
    this._windGain.connect(this.ambientGain);

    windSrc.connect(snowFilter);
    snowFilter.connect(this._snowGain);
    this._snowGain.connect(this.ambientGain);
    windSrc.start(now);

    // 2. Continuous gyroscope mechanical resonance loop (silent at rest, scales with spin)
    this._gyroOscA = ctx.createOscillator();
    this._gyroOscB = ctx.createOscillator();
    this._gyroOscA.type = 'triangle';
    this._gyroOscB.type = 'sine';
    this._gyroOscA.frequency.setValueAtTime(92, now);
    this._gyroOscB.frequency.setValueAtTime(184, now);

    this._gyroFilter = ctx.createBiquadFilter();
    this._gyroFilter.type = 'lowpass';
    this._gyroFilter.frequency.setValueAtTime(320, now);

    this._gyroGain = ctx.createGain();
    this._gyroGain.gain.setValueAtTime(0, now);

    this._gyroOscA.connect(this._gyroFilter);
    this._gyroOscB.connect(this._gyroFilter);
    this._gyroFilter.connect(this._gyroGain);
    this._gyroGain.connect(this.sfxGain);

    this._gyroOscA.start(now);
    this._gyroOscB.start(now);

    this._applyGainSettings();
  }

  _applyGainSettings() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume;
    const sfx = this.settings.sfxVolume;

    this.masterGain.gain.setTargetAtTime(master, now, 0.04);
    this.ambientGain.gain.setTargetAtTime(0.42 + sfx * 0.35, now, 0.06);
    this.sfxGain.gain.setTargetAtTime(sfx, now, 0.04);
  }

  /**
   * Smoothly modulates ambient wind, snowfall, and gyroscope resonance each frame.
   */
  updateContinuous({ playing = false, paused = false, windStrength = 0, gyroSpin = 0 } = {}) {
    if (!this.unlocked || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const activityScale = paused ? 0.28 : playing ? 1 : 0.45;
    const clampedWind = clamp(windStrength, 0, 1);

    const windVol = (0.045 + clampedWind * 0.16) * activityScale;
    const windFreq = 210 + clampedWind * 360;
    const snowVol = (0.014 + clampedWind * 0.045) * activityScale;

    this._windGain.gain.setTargetAtTime(windVol, now, 0.15);
    this._windFilter.frequency.setTargetAtTime(windFreq, now, 0.18);
    this._snowGain.gain.setTargetAtTime(snowVol, now, 0.15);

    // Gyroscope mechanical hum scales smoothly with angular speed
    const normSpin = playing && !paused ? clamp(gyroSpin / 5.5, 0, 1) : 0;
    const gyroVol = normSpin > 0.03 ? normSpin * 0.075 : 0;
    const baseFreq = 86 + normSpin * 74;

    this._gyroGain.gain.setTargetAtTime(gyroVol, now, 0.06);
    this._gyroOscA.frequency.setTargetAtTime(baseFreq, now, 0.07);
    this._gyroOscB.frequency.setTargetAtTime(baseFreq * 2.02, now, 0.07);
    this._gyroFilter.frequency.setTargetAtTime(280 + normSpin * 520, now, 0.08);
  }

  _canPlay(key, cooldownMs = 80) {
    if (!this.unlocked || !this.ctx || this.ctx.state !== 'running') return false;
    if (this.settings.muted || this.settings.masterVolume <= 0.005 || this.settings.sfxVolume <= 0.005) {
      return false;
    }
    if (this._activeVoices >= this._maxVoices) return false;

    const nowMs = performance.now();
    const prev = this._lastPlayed.get(key) || 0;
    if (nowMs - prev < cooldownMs) return false;
    this._lastPlayed.set(key, nowMs);
    return true;
  }

  _playTone({
    type = 'sine',
    freqStart = 440,
    freqEnd = 440,
    duration = 0.15,
    gainPeak = 0.12,
    delay = 0,
  }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const end = start + duration;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), end);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    this._activeVoices += 1;
    osc.onended = () => {
      this._activeVoices = Math.max(0, this._activeVoices - 1);
      osc.disconnect();
      gain.disconnect();
    };

    osc.start(start);
    osc.stop(end + 0.01);
  }

  _playNoiseBurst({
    filterType = 'bandpass',
    freqStart = 1200,
    freqEnd = 800,
    q = 1.4,
    duration = 0.12,
    gainPeak = 0.1,
    delay = 0,
  }) {
    if (!this.ctx || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const end = start + duration;

    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), start);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), end);
    }
    filter.Q.setValueAtTime(q, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    this._activeVoices += 1;
    src.onended = () => {
      this._activeVoices = Math.max(0, this._activeVoices - 1);
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };

    const offset = Math.random() * 0.8;
    src.start(start, offset, duration + 0.02);
  }

  playUiClick() {
    if (!this._canPlay('ui', 65)) return;
    this._playTone({
      type: 'sine',
      freqStart: 680,
      freqEnd: 880,
      duration: 0.06,
      gainPeak: 0.06,
    });
  }

  playGyroLock() {
    if (!this._canPlay('gyroLock', 450)) return;
    this._playTone({ type: 'sine', freqStart: 523.25, freqEnd: 523.25, duration: 0.14, gainPeak: 0.09 });
    this._playTone({ type: 'sine', freqStart: 783.99, freqEnd: 783.99, duration: 0.22, gainPeak: 0.08, delay: 0.05 });
  }

  playPlatformStabilized() {
    if (!this._canPlay('platSafe', 600)) return;
    this._playTone({ type: 'triangle', freqStart: 440, freqEnd: 440, duration: 0.14, gainPeak: 0.09 });
    this._playTone({ type: 'triangle', freqStart: 587.33, freqEnd: 587.33, duration: 0.16, gainPeak: 0.09, delay: 0.06 });
    this._playTone({ type: 'sine', freqStart: 880, freqEnd: 880, duration: 0.28, gainPeak: 0.1, delay: 0.12 });
  }

  playPlatformDestabilized() {
    if (!this._canPlay('platWarn', 1400)) return;
    this._playTone({ type: 'sawtooth', freqStart: 96, freqEnd: 56, duration: 0.34, gainPeak: 0.075 });
    this._playNoiseBurst({
      filterType: 'bandpass',
      freqStart: 650,
      freqEnd: 260,
      q: 2.5,
      duration: 0.22,
      gainPeak: 0.06,
    });
  }

  playJoltWarning() {
    if (!this._canPlay('joltWarn', 1200)) return;
    this._playTone({ type: 'sine', freqStart: 420, freqEnd: 320, duration: 0.11, gainPeak: 0.08 });
    this._playTone({ type: 'sine', freqStart: 420, freqEnd: 320, duration: 0.11, gainPeak: 0.08, delay: 0.16 });
  }

  playJoltImpact() {
    if (!this._canPlay('joltHit', 500)) return;
    this._playTone({ type: 'sine', freqStart: 120, freqEnd: 36, duration: 0.42, gainPeak: 0.19 });
    this._playNoiseBurst({
      filterType: 'lowpass',
      freqStart: 680,
      freqEnd: 140,
      q: 1.0,
      duration: 0.36,
      gainPeak: 0.14,
    });
  }

  playCorniceWarning() {
    if (!this._canPlay('corniceWarn', 1200)) return;
    this._playTone({ type: 'triangle', freqStart: 1450, freqEnd: 820, duration: 0.09, gainPeak: 0.065 });
    this._playNoiseBurst({
      filterType: 'highpass',
      freqStart: 2200,
      freqEnd: 1400,
      q: 1.6,
      duration: 0.14,
      gainPeak: 0.055,
      delay: 0.04,
    });
  }

  playCorniceShear() {
    if (!this._canPlay('corniceShear', 600)) return;
    this._playNoiseBurst({
      filterType: 'bandpass',
      freqStart: 1850,
      freqEnd: 380,
      q: 1.1,
      duration: 0.52,
      gainPeak: 0.14,
    });
    this._playTone({ type: 'triangle', freqStart: 210, freqEnd: 68, duration: 0.3, gainPeak: 0.09, delay: 0.08 });
  }

  playFootstep(onBridge = false) {
    if (!this._canPlay('footstep', 125)) return;
    const jitter = 0.9 + Math.random() * 0.2;
    if (onBridge) {
      this._playTone({
        type: 'triangle',
        freqStart: 280 * jitter,
        freqEnd: 140 * jitter,
        duration: 0.055,
        gainPeak: 0.05,
      });
    }
    this._playNoiseBurst({
      filterType: 'bandpass',
      freqStart: (onBridge ? 1750 : 1250) * jitter,
      freqEnd: 700,
      q: 1.6,
      duration: 0.065,
      gainPeak: onBridge ? 0.045 : 0.06,
    });
  }

  playIceSlide() {
    if (!this._canPlay('slide', 220)) return;
    this._playNoiseBurst({
      filterType: 'bandpass',
      freqStart: 2400,
      freqEnd: 1500,
      q: 2.2,
      duration: 0.11,
      gainPeak: 0.038,
    });
  }

  playJump() {
    if (!this._canPlay('jump', 140)) return;
    this._playTone({ type: 'sine', freqStart: 210, freqEnd: 410, duration: 0.13, gainPeak: 0.075 });
    this._playNoiseBurst({
      filterType: 'bandpass',
      freqStart: 1100,
      freqEnd: 1900,
      q: 1.3,
      duration: 0.1,
      gainPeak: 0.05,
    });
  }

  playLand(impact = 0.5) {
    if (!this._canPlay('land', 130)) return;
    const strength = clamp(impact, 0.25, 1);
    this._playTone({
      type: 'sine',
      freqStart: 130,
      freqEnd: 52,
      duration: 0.12 + strength * 0.08,
      gainPeak: 0.06 + strength * 0.08,
    });
    this._playNoiseBurst({
      filterType: 'lowpass',
      freqStart: 950,
      freqEnd: 320,
      q: 1.0,
      duration: 0.11,
      gainPeak: 0.05 + strength * 0.05,
    });
  }

  playVictory() {
    if (!this._canPlay('victory', 800)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      this._playTone({
        type: 'triangle',
        freqStart: freq,
        freqEnd: freq,
        duration: 0.28,
        gainPeak: 0.09,
        delay: idx * 0.08,
      });
    });
  }

  playFailure() {
    if (!this._canPlay('failure', 800)) return;
    this._playTone({ type: 'sawtooth', freqStart: 196, freqEnd: 65, duration: 0.55, gainPeak: 0.1 });
    this._playNoiseBurst({
      filterType: 'lowpass',
      freqStart: 540,
      freqEnd: 110,
      q: 1.2,
      duration: 0.48,
      gainPeak: 0.11,
    });
  }

  playCheckpoint() {
    if (!this._canPlay('checkpoint', 500)) return;
    this._playTone({ type: 'sine', freqStart: 587.33, freqEnd: 587.33, duration: 0.14, gainPeak: 0.08 });
    this._playTone({ type: 'sine', freqStart: 880, freqEnd: 880, duration: 0.2, gainPeak: 0.09, delay: 0.07 });
    this._playTone({ type: 'triangle', freqStart: 1174.66, freqEnd: 1174.66, duration: 0.24, gainPeak: 0.07, delay: 0.14 });
  }

  playRecovery() {
    if (!this._canPlay('recovery', 600)) return;
    this._playNoiseBurst({
      filterType: 'bandpass',
      freqStart: 600,
      freqEnd: 1800,
      q: 1.5,
      duration: 0.4,
      gainPeak: 0.08,
    });
    this._playTone({ type: 'sine', freqStart: 330, freqEnd: 660, duration: 0.35, gainPeak: 0.08, delay: 0.06 });
  }

  playAchievement() {
    if (!this._canPlay('achievement', 280)) return;
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((freq, idx) => {
      this._playTone({
        type: 'sine',
        freqStart: freq,
        freqEnd: freq,
        duration: 0.22,
        gainPeak: 0.085,
        delay: idx * 0.065,
      });
    });
  }
}
