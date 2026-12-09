import { GAME_CONFIG } from './config.js';

function randomRange(min, max) {
  return min + Math.random() * Math.max(0, max - min);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Reusable environmental force system managing non-overlapping external jolts,
 * directional wind gusts, and future hooks for snowstorms and cornice hazards.
 */
export class EnvironmentController {
  constructor(levelOverrides = {}) {
    this.config = {
      ...GAME_CONFIG.environment,
      ...levelOverrides,
    };

    // Reserved state hooks for upcoming phases (snowstorms & cornice hazards)
    this.stormIntensity = 0;
    this.corniceHazards = [];

    this.reset();
  }

  reset() {
    const cfg = this.config;
    const freqScale = Math.max(0.25, cfg.joltFrequencyScale || 1);

    this.jolt = {
      phase: 'cooldown',
      timer: randomRange(cfg.joltCooldownMin, cfg.joltCooldownMax) / freqScale,
      duration: 1,
      direction: Math.random() < 0.5 ? -1 : 1,
      strength: cfg.joltStrengthMin,
      envelope: 0,
      warningProgress: 0,
      justStarted: false,
    };

    this.wind = {
      phase: 'calm',
      timer: randomRange(cfg.windCooldownMin * 0.7, cfg.windCooldownMax * 0.9),
      duration: 1,
      direction: Math.random() < 0.5 ? -1 : 1,
      peakStrength: 0,
      currentStrength: 0,
      signedVelocity: 0,
    };
  }

  update(dt, tiltingPlatforms = []) {
    if (dt <= 0) return;

    this._updateJolts(dt, tiltingPlatforms);
    this._updateWind(dt);
  }

  _pickFairJoltDirection(tiltingPlatforms) {
    let netTilt = 0;
    for (const plat of tiltingPlatforms) {
      netTilt += plat.angle;
    }

    // If bridges are already tilted noticeably one way, bias jolt toward recovery or alternate
    if (Math.abs(netTilt) > 0.14) {
      return Math.random() < 0.7 ? (netTilt > 0 ? -1 : 1) : -this.jolt.direction;
    }

    return Math.random() < 0.72 ? -this.jolt.direction : (Math.random() < 0.5 ? -1 : 1);
  }

  _updateJolts(dt, tiltingPlatforms) {
    const cfg = this.config;
    const j = this.jolt;
    j.justStarted = false;

    if (!cfg.joltEnabled) {
      j.phase = 'cooldown';
      j.envelope = 0;
      j.warningProgress = 0;
      return;
    }

    const freqScale = Math.max(0.25, cfg.joltFrequencyScale || 1);
    j.timer -= dt;

    if (j.phase === 'cooldown') {
      j.envelope = 0;
      j.warningProgress = 0;

      if (j.timer <= 0) {
        j.phase = 'warning';
        j.duration = cfg.joltWarningDuration;
        j.timer = cfg.joltWarningDuration;
        j.direction = this._pickFairJoltDirection(tiltingPlatforms);
        j.strength = randomRange(cfg.joltStrengthMin, cfg.joltStrengthMax);
      }
      return;
    }

    if (j.phase === 'warning') {
      j.warningProgress = clamp(1 - j.timer / Math.max(0.01, j.duration), 0, 1);
      j.envelope = 0;

      if (j.timer <= 0) {
        j.phase = 'active';
        j.duration = cfg.joltDuration;
        j.timer = cfg.joltDuration;
        j.warningProgress = 1;
        j.justStarted = true;
      }
      return;
    }

    if (j.phase === 'active') {
      const progress = clamp(1 - j.timer / Math.max(0.01, j.duration), 0, 1);
      // Smooth bell-shaped impulse envelope prevents instantaneous physics spikes
      j.envelope = Math.sin(progress * Math.PI);
      j.warningProgress = 0;

      if (j.timer <= 0) {
        j.phase = 'cooldown';
        j.envelope = 0;
        j.duration = randomRange(cfg.joltCooldownMin, cfg.joltCooldownMax) / freqScale;
        j.timer = j.duration;
      }
    }
  }

  _updateWind(dt) {
    const cfg = this.config;
    const w = this.wind;

    if (!cfg.windEnabled) {
      w.phase = 'calm';
      w.currentStrength = 0;
      w.signedVelocity = 0;
      return;
    }

    w.timer -= dt;

    if (w.phase === 'calm') {
      w.currentStrength = Math.max(0, w.currentStrength - dt * 1.5);
      w.signedVelocity = w.direction * w.currentStrength;

      if (w.timer <= 0) {
        w.phase = 'gust';
        w.duration = randomRange(cfg.windDurationMin, cfg.windDurationMax);
        w.timer = w.duration;
        w.direction = Math.random() < 0.65 ? -w.direction : (Math.random() < 0.5 ? -1 : 1);
        w.peakStrength = randomRange(cfg.windStrengthMin, cfg.windStrengthMax);
      }
      return;
    }

    if (w.phase === 'gust') {
      const progress = clamp(1 - w.timer / Math.max(0.01, w.duration), 0, 1);
      w.currentStrength = w.peakStrength * Math.sin(progress * Math.PI);
      w.signedVelocity = w.direction * w.currentStrength;

      if (w.timer <= 0) {
        w.phase = 'calm';
        w.currentStrength = 0;
        w.signedVelocity = 0;
        w.duration = randomRange(cfg.windCooldownMin, cfg.windCooldownMax);
        w.timer = w.duration;
      }
    }
  }

  /**
   * Computes bounded external torque (wind + non-overlapping jolt) for a tilting platform.
   */
  getExternalTorque() {
    const windTorque = this.wind.signedVelocity * this.config.windTorqueGain;
    const joltTorque =
      this.jolt.phase === 'active'
        ? this.jolt.direction * this.jolt.strength * this.jolt.envelope * 2.2
        : 0;

    return windTorque + joltTorque;
  }

  /**
   * Returns current environmental force telemetry for HUD & visual rendering.
   */
  getSummary() {
    const windPct = Math.round(this.wind.currentStrength * 100);
    const windArrow = this.wind.direction < 0 ? '◀' : '▶';
    const joltArrow = this.jolt.direction < 0 ? '◀' : '▶';

    let statusLabel = 'CALM';
    let statusKind = 'calm';

    if (this.jolt.phase === 'active') {
      statusLabel = `JOLT ${joltArrow}`;
      statusKind = 'jolt-active';
    } else if (this.jolt.phase === 'warning') {
      statusLabel = `WARN ${joltArrow}`;
      statusKind = 'jolt-warning';
    } else if (windPct >= 10) {
      statusLabel = `GUST ${windArrow}`;
      statusKind = 'wind';
    }

    const readoutText =
      this.jolt.phase === 'warning'
        ? `Jolt incoming ${joltArrow}`
        : this.jolt.phase === 'active'
          ? `Seismic surge ${joltArrow}`
          : windPct >= 10
            ? `Wind ${windPct}% ${windArrow}`
            : 'Winds nominal';

    return {
      joltPhase: this.jolt.phase,
      joltDirection: this.jolt.direction,
      joltWarningProgress: this.jolt.warningProgress,
      joltEnvelope: this.jolt.envelope,
      joltJustStarted: this.jolt.justStarted,
      windDirection: this.wind.direction,
      windStrength: this.wind.currentStrength,
      windSigned: this.wind.signedVelocity,
      windPct,
      statusLabel,
      statusKind,
      readoutText,
    };
  }
}
