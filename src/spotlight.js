import { GAME_CONFIG } from './config.js';
import { normalizeAngle, shortestAngleDiff } from './gyroscope.js';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function createMotes(count) {
  const { width, height } = GAME_CONFIG.canvas;
  const motes = [];
  for (let i = 0; i < count; i += 1) {
    motes.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 24,
      vy: 6 + Math.random() * 18,
      size: 1 + Math.random() * 2.1,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return motes;
}

/**
 * Configurable rotating/sweeping alpine spotlight cone with illumination queries,
 * atmospheric beam motes, and off-cone objective visibility metrics.
 */
export class SpotlightSystem {
  constructor(levelOverrides = {}, initialPlayer = null) {
    this.config = {
      ...GAME_CONFIG.spotlight,
      ...levelOverrides,
    };

    this.mode = this.config.mode;
    this.focalMode = this.config.focalMode;
    this.rotationDirection = this.config.rotationDirection >= 0 ? 1 : -1;
    this.rotationSpeed = this.config.rotationSpeed;
    this.sweepSpeed = this.config.sweepSpeed;
    this.sweepAmplitude = this.config.sweepAmplitude;
    this.coneHalfAngle = this.config.coneHalfAngle;
    this.radius = this.config.radius ?? this.config.range ?? 740;
    this.range = this.radius;
    this.darknessAlpha = this.config.darknessAlpha;
    this.playerAuraRadius = this.config.playerAuraRadius;

    this.originX =
      this.focalMode === 'player' && initialPlayer
        ? initialPlayer.x + initialPlayer.width * 0.5
        : this.config.originX;
    this.originY =
      this.focalMode === 'player' && initialPlayer
        ? initialPlayer.y + initialPlayer.height * 0.4
        : this.config.originY;

    this.playerCenterX = initialPlayer
      ? initialPlayer.x + initialPlayer.width * 0.5
      : this.originX;
    this.playerCenterY = initialPlayer
      ? initialPlayer.y + initialPlayer.height * 0.5
      : this.originY;

    this._sweepTime = 0;
    this._continuousAngle = this.config.baseAngle;
    this.angle = this.config.baseAngle;
    this.motes = createMotes(this.config.moteCount);
  }

  update(dt, { player, pointer, playing = false, windSigned = 0 } = {}) {
    if (dt <= 0) return;

    if (player) {
      this.playerCenterX = player.x + player.width * 0.5;
      this.playerCenterY = player.y + player.height * 0.45;
    }

    // Smooth focal point tracking
    if (this.focalMode === 'player' && player) {
      const lerp = 1 - Math.exp(-dt * 9);
      this.originX += (this.playerCenterX - this.originX) * lerp;
      this.originY += (this.playerCenterY - this.originY) * lerp;
    } else {
      this.originX = this.config.originX;
      this.originY = this.config.originY;
    }

    // Advance beam orientation
    let baseBeamAngle;
    if (this.mode === 'rotate') {
      this._continuousAngle = normalizeAngle(
        this._continuousAngle + this.rotationDirection * this.rotationSpeed * dt
      );
      baseBeamAngle = this._continuousAngle;
    } else {
      this._sweepTime += dt;
      baseBeamAngle =
        this.config.baseAngle +
        Math.sin(this._sweepTime * this.sweepSpeed * this.rotationDirection) *
          this.sweepAmplitude;
    }

    // Subtle bounded mouse pointer influence when playing
    if (playing && pointer?.active && this.config.pointerInfluence > 0) {
      const dx = pointer.x - this.originX;
      const dy = pointer.y - this.originY;
      if (Math.hypot(dx, dy) > 20) {
        const pointerAngle = Math.atan2(dy, dx);
        const offset = shortestAngleDiff(baseBeamAngle, pointerAngle);
        const clampedOffset = clamp(offset, -0.55, 0.55);
        this.angle = normalizeAngle(
          baseBeamAngle + clampedOffset * this.config.pointerInfluence
        );
      } else {
        this.angle = baseBeamAngle;
      }
    } else {
      this.angle = baseBeamAngle;
    }

    this._updateMotes(dt, windSigned);
  }

  _updateMotes(dt, windSigned) {
    const { width, height } = GAME_CONFIG.canvas;
    for (const mote of this.motes) {
      mote.x += (mote.vx + windSigned * 95) * dt;
      mote.y += mote.vy * dt;

      if (mote.y > height + 8) {
        mote.y = -8;
        mote.x = Math.random() * width;
      }
      if (mote.x < -8) mote.x = width + 8;
      if (mote.x > width + 8) mote.x = -8;
    }
  }

  /**
   * Computes smooth illumination factor (0..1) at a world coordinate.
   * Purely visual — never affects physics or collision detection.
   */
  getIlluminationFactor(x, y, margin = 0) {
    // 1. Cone illumination
    const dx = x - this.originX;
    const dy = y - this.originY;
    const dist = Math.hypot(dx, dy);

    let coneFactor = 0;
    if (dist <= this.radius + margin) {
      const angleToPoint = Math.atan2(dy, dx);
      const angDiff = Math.abs(shortestAngleDiff(this.angle, angleToPoint));
      const softMargin = 0.08;
      if (angDiff <= this.coneHalfAngle + softMargin) {
        const angularFalloff = clamp(
          1 - Math.max(0, angDiff - (this.coneHalfAngle - 0.05)) / (softMargin + 0.05),
          0,
          1
        );
        const radialFalloff = clamp(
          1 - Math.max(0, dist - this.radius * 0.72) / (this.radius * 0.28 + margin),
          0,
          1
        );
        coneFactor = angularFalloff * radialFalloff;
      }
    }

    // 2. Close-range player headlamp aura
    const pdx = x - this.playerCenterX;
    const pdy = y - this.playerCenterY;
    const pDist = Math.hypot(pdx, pdy);
    const auraFactor =
      pDist < this.playerAuraRadius
        ? clamp(1 - pDist / this.playerAuraRadius, 0, 1) * 0.72
        : 0;

    return Math.max(coneFactor, auraFactor);
  }

  isPointIlluminated(x, y, threshold = 0.2) {
    return this.getIlluminationFactor(x, y) >= threshold;
  }

  getSummary(goal, gyroscopes = []) {
    const goalCx = goal.x + goal.width * 0.5;
    const goalCy = goal.y + goal.height * 0.5;
    const goalIllum = this.getIlluminationFactor(goalCx, goalCy, 24);
    const playerIllum = this.getIlluminationFactor(
      this.playerCenterX,
      this.playerCenterY
    );

    let illuminatedGyros = 0;
    for (const gyro of gyroscopes) {
      if (this.isPointIlluminated(gyro.x, gyro.y, 0.22)) {
        illuminatedGyros += 1;
      }
    }

    return {
      mode: this.mode,
      focalMode: this.focalMode,
      goalIlluminated: goalIllum >= 0.24,
      playerInBeam: playerIllum >= 0.75,
      illuminatedGyros,
      totalGyros: gyroscopes.length,
      label:
        this.mode === 'rotate'
          ? `ROTATE ${this.rotationDirection > 0 ? '↻' : '↺'}`
          : 'SWEEP',
    };
  }
}
