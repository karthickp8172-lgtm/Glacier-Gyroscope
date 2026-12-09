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
  constructor(levelOverrides = {}, corniceDefinitions = []) {
    this.config = {
      ...GAME_CONFIG.environment,
      ...levelOverrides,
    };

    this._corniceDefs = corniceDefinitions;
    this.stormIntensity = 0;
    this.cornices = [];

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

    this.cornices = this._corniceDefs.map((def, idx) => ({
      ...def,
      direction: def.side === 'left' ? -1 : 1,
      phase: 'intact',
      crackProgress: 0,
      shearProgress: 0,
      regrowProgress: 1,
      swayPhase: idx * 1.3 + Math.random() * 1.2,
    }));

    this.corniceHazard = {
      phase: 'cooldown',
      timer: randomRange(cfg.corniceCooldownMin * 0.65, cfg.corniceCooldownMax * 0.9),
      duration: 1,
      activeIndex: -1,
      nextCursor: 0,
      envelope: 0,
      warningProgress: 0,
      justStartedShear: false,
    };
  }

  update(dt, tiltingPlatforms = []) {
    if (dt <= 0) return;

    this._updateJolts(dt, tiltingPlatforms);
    this._updateWind(dt);
    this._updateCornices(dt, tiltingPlatforms);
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
        // Avoid overlapping a major jolt with an active cornice shear
        if (this.corniceHazard.phase !== 'cooldown') {
          j.timer = 0.9;
          return;
        }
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

  _pickFairCorniceIndex(tiltingPlatforms) {
    if (this.cornices.length === 0) return -1;

    for (let offset = 0; offset < this.cornices.length; offset += 1) {
      const idx = (this.corniceHazard.nextCursor + offset) % this.cornices.length;
      const cor = this.cornices[idx];
      if (cor.phase !== 'intact') continue;

      const plat = tiltingPlatforms.find((p) => p.id === cor.targetBridgeId);
      if (plat && Math.abs(plat.angle) > plat.criticalTiltLimitRad * 0.7) {
        continue;
      }

      this.corniceHazard.nextCursor = (idx + 1) % this.cornices.length;
      return idx;
    }

    const fallback = this.corniceHazard.nextCursor % this.cornices.length;
    this.corniceHazard.nextCursor = (fallback + 1) % this.cornices.length;
    return this.cornices[fallback].phase === 'intact' ? fallback : -1;
  }

  _updateCornices(dt, tiltingPlatforms) {
    const cfg = this.config;
    const ch = this.corniceHazard;
    ch.justStartedShear = false;

    // Regrow sheared cornices smoothly
    for (const cor of this.cornices) {
      if (cor.phase === 'regrowing') {
        cor.regrowProgress = Math.min(
          1,
          cor.regrowProgress + dt / Math.max(0.5, cfg.corniceRegrowDuration)
        );
        if (cor.regrowProgress >= 1) {
          cor.phase = 'intact';
          cor.crackProgress = 0;
          cor.shearProgress = 0;
        }
      }
    }

    if (!cfg.corniceEnabled || this.cornices.length === 0) {
      ch.phase = 'cooldown';
      ch.envelope = 0;
      ch.warningProgress = 0;
      return;
    }

    ch.timer -= dt;

    if (ch.phase === 'cooldown') {
      ch.envelope = 0;
      ch.warningProgress = 0;

      if (ch.timer <= 0) {
        if (this.jolt.phase !== 'cooldown') {
          ch.timer = 0.9;
          return;
        }
        const idx = this._pickFairCorniceIndex(tiltingPlatforms);
        if (idx < 0) {
          ch.timer = 1.0;
          return;
        }

        ch.activeIndex = idx;
        ch.phase = 'warning';
        ch.duration = cfg.corniceWarningDuration;
        ch.timer = cfg.corniceWarningDuration;
        this.cornices[idx].phase = 'cracking';
        this.cornices[idx].crackProgress = 0;
      }
      return;
    }

    const activeCor = this.cornices[ch.activeIndex];
    if (!activeCor) {
      ch.phase = 'cooldown';
      ch.timer = cfg.corniceCooldownMin;
      return;
    }

    if (ch.phase === 'warning') {
      const prog = clamp(1 - ch.timer / Math.max(0.01, ch.duration), 0, 1);
      ch.warningProgress = prog;
      activeCor.crackProgress = prog;
      ch.envelope = 0;

      if (ch.timer <= 0) {
        ch.phase = 'shearing';
        ch.duration = cfg.corniceShearDuration;
        ch.timer = cfg.corniceShearDuration;
        ch.warningProgress = 1;
        ch.justStartedShear = true;
        activeCor.phase = 'shearing';
        activeCor.shearProgress = 0;
      }
      return;
    }

    if (ch.phase === 'shearing') {
      const prog = clamp(1 - ch.timer / Math.max(0.01, ch.duration), 0, 1);
      ch.envelope = Math.sin(prog * Math.PI);
      ch.warningProgress = 0;
      activeCor.shearProgress = prog;

      if (ch.timer <= 0) {
        activeCor.phase = 'regrowing';
        activeCor.regrowProgress = 0;
        activeCor.crackProgress = 0;
        activeCor.shearProgress = 1;
        ch.phase = 'cooldown';
        ch.activeIndex = -1;
        ch.envelope = 0;
        ch.duration = randomRange(cfg.corniceCooldownMin, cfg.corniceCooldownMax);
        ch.timer = ch.duration;
      }
    }
  }

  /**
   * Computes bounded external torque (wind + jolt + directional cornice shear) for a platform.
   */
  getExternalTorque(bridgeId = null) {
    const windTorque = this.wind.signedVelocity * this.config.windTorqueGain;
    const joltTorque =
      this.jolt.phase === 'active'
        ? this.jolt.direction *
          this.jolt.strength *
          this.jolt.envelope *
          (this.config.joltTorqueMultiplier ?? 2.0)
        : 0;

    let corniceTorque = 0;
    if (this.corniceHazard.phase === 'shearing') {
      const cor = this.cornices[this.corniceHazard.activeIndex];
      if (cor && (!bridgeId || cor.targetBridgeId === bridgeId)) {
        corniceTorque =
          cor.direction *
          this.config.corniceTorqueStrength *
          this.corniceHazard.envelope *
          (this.config.corniceTorqueMultiplier ?? 1.25);
      }
    }

    return windTorque + joltTorque + corniceTorque;
  }

  /**
   * Returns current environmental force telemetry for HUD & visual rendering.
   */
  getSummary() {
    const windPct = Math.round(this.wind.currentStrength * 100);
    const windArrow = this.wind.direction < 0 ? '◀' : '▶';
    const joltArrow = this.jolt.direction < 0 ? '◀' : '▶';
    const activeCor =
      this.corniceHazard.activeIndex >= 0
        ? this.cornices[this.corniceHazard.activeIndex]
        : null;
    const corArrow = activeCor && activeCor.direction < 0 ? '◀' : '▶';

    let statusLabel = 'CALM';
    let statusKind = 'calm';

    if (this.jolt.phase === 'active') {
      statusLabel = `JOLT ${joltArrow}`;
      statusKind = 'jolt-active';
    } else if (this.corniceHazard.phase === 'shearing') {
      statusLabel = `SHEAR ${corArrow}`;
      statusKind = 'jolt-active';
    } else if (this.jolt.phase === 'warning') {
      statusLabel = `WARN ${joltArrow}`;
      statusKind = 'jolt-warning';
    } else if (this.corniceHazard.phase === 'warning') {
      statusLabel = `CORNICE ${corArrow}`;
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
          : this.corniceHazard.phase === 'warning'
            ? `Shear warn · ${activeCor?.laneLabel || 'RIM'}`
            : this.corniceHazard.phase === 'shearing'
              ? `Snow shear · ${activeCor?.laneLabel || 'RIM'}`
              : windPct >= 10
                ? `Wind ${windPct}% ${windArrow}`
                : 'Winds nominal';

    return {
      joltPhase: this.jolt.phase,
      joltDirection: this.jolt.direction,
      joltWarningProgress: this.jolt.warningProgress,
      joltEnvelope: this.jolt.envelope,
      joltJustStarted: this.jolt.justStarted,
      cornicePhase: this.corniceHazard.phase,
      corniceWarningProgress: this.corniceHazard.warningProgress,
      corniceEnvelope: this.corniceHazard.envelope,
      corniceJustStarted: this.corniceHazard.justStartedShear,
      activeCornice: activeCor,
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
