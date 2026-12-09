import { GAME_CONFIG } from './config.js';
import { DEG_TO_RAD, RAD_TO_DEG } from './gyroscope.js';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function approachZero(value, amount) {
  if (value > 0) return Math.max(0, value - amount);
  if (value < 0) return Math.min(0, value + amount);
  return 0;
}

/**
 * Physics-driven tilting ice platform linked to a GyroscopeAssembly.
 * Tracks angle, angular velocity, angular acceleration, critical tilt timer,
 * stability percentage, and trend feedback.
 */
export class TiltingPlatform {
  constructor(definition, levelPhysics = {}) {
    const cfg = {
      ...GAME_CONFIG.platformPhysics,
      ...levelPhysics,
      ...(definition.physics || {}),
    };

    this.id = definition.id;
    this.x = definition.x;
    this.y = definition.y;
    this.baseY = definition.y;
    this.width = definition.width;
    this.height = definition.height;
    this.kind = definition.kind || 'bridge';
    this.config = cfg;

    this.safeTiltLimitRad = cfg.safeTiltDeg * DEG_TO_RAD;
    this.criticalTiltLimitRad = cfg.criticalTiltDeg * DEG_TO_RAD;
    this.maxPhysicalTiltRad = cfg.maxPhysicalTiltDeg * DEG_TO_RAD;
    this.maxCriticalHoldSec = cfg.maxCriticalHoldSec;

    this.angle = (definition.initialTiltDeg ?? 0) * DEG_TO_RAD;
    this.tiltRad = this.angle;
    this.angularVelocity = 0;
    this.angularAcceleration = 0;

    this.criticalTimer = 0;
    this.criticalRatio = 0;

    const initAbs = Math.abs(this.angle);
    this.zone =
      initAbs > this.criticalTiltLimitRad
        ? 'critical'
        : initAbs > this.safeTiltLimitRad
          ? 'warning'
          : 'safe';
    const initStability = clamp(
      100 - clamp(initAbs / this.criticalTiltLimitRad, 0, 1.15) * 62,
      0,
      100
    );
    this.stability = initStability;
    this.stabilityTrend = 0;
    this._smoothedStability = initStability;

    this.laneLabel = definition.laneLabel || '';
    this.crossed = false;
    this.requireStabilizedToCross = Boolean(definition.requireStabilizedToCross);
    this.isSafeToCross = !this.requireStabilizedToCross;
    this.safeUnlockPulse = 0;
    this.stabilizePulse = 0;
    this.blockedWarningTimer = 0;

    this.joltPulse = 0;
    this.joltDirection = 1;
    this.warningActive = false;
    this.gyroAssistStrength = 0;
  }

  getCenterX() {
    return this.x + this.width * 0.5;
  }

  getCenterY() {
    return this.y + this.height * 0.5;
  }

  /**
   * Computes the vertical world Y of the tilted top surface at a given X.
   */
  getSurfaceYAt(worldX) {
    const clampedX = clamp(worldX, this.x, this.x + this.width);
    const dx = clampedX - this.getCenterX();
    const halfThicknessOffset = (this.height * 0.5) / Math.max(0.75, Math.cos(this.angle));
    return this.getCenterY() + dx * Math.tan(this.angle) - halfThicknessOffset;
  }

  /**
   * Computes normalized dual-ring coordination + angular momentum stabilization factor (0..1).
   */
  _getGyroMetrics(linkedGyro) {
    if (!linkedGyro) {
      return { alignmentFactor: 0, momentumFactor: 0, outerVel: 0 };
    }

    const coord = linkedGyro.coordinationScore ?? linkedGyro.alignmentScore ?? 0;
    const alignmentFactor = linkedGyro.isAligned ? 1 : Math.pow(coord, 1.2);

    const totalSpin =
      Math.abs(linkedGyro.outer.angularVelocity) +
      Math.abs(linkedGyro.inner.angularVelocity);
    const maxSpin = linkedGyro.config.maxAngularVelocity * 1.4;
    const momentumFactor = clamp(totalSpin / maxSpin, 0, 1);

    return {
      alignmentFactor,
      momentumFactor,
      outerVel: linkedGyro.outer.angularVelocity + linkedGyro.inner.angularVelocity * 0.45,
    };
  }

  /**
   * Applies an external jolt disturbance to the platform, softened by gyroscope stabilization.
   */
  applyJolt(direction, strengthMultiplier = 1, linkedGyro = null) {
    const cfg = this.config;
    const { alignmentFactor, momentumFactor } = this._getGyroMetrics(linkedGyro);
    const shield = clamp(
      alignmentFactor * (cfg.gyroAlignmentShield ?? 0.62) +
        momentumFactor * (cfg.gyroMomentumShield ?? 0.25),
      0,
      cfg.gyroShieldMax ?? 0.78
    );
    const effectiveImpulse = cfg.joltStrength * strengthMultiplier * (1 - shield);

    this.joltDirection = direction >= 0 ? 1 : -1;
    this.angularVelocity += this.joltDirection * effectiveImpulse;
    this.joltPulse = 1;
  }

  /**
   * Advances platform tilt dynamics, stabilization torques, damping, and critical-limit checks.
   */
  update(
    dt,
    {
      playerOnPlatform = false,
      playerOffsetNorm = 0,
      linkedGyro = null,
      warningActive = false,
      externalTorque = 0,
      joltDirection = 1,
    } = {}
  ) {
    if (dt <= 0) return { collapsed: false };

    const cfg = this.config;
    this.warningActive = warningActive;
    this.joltDirection = joltDirection >= 0 ? 1 : -1;

    if (this.joltPulse > 0) {
      this.joltPulse = Math.max(0, this.joltPulse - dt * 1.6);
    }
    if (this.safeUnlockPulse > 0) {
      this.safeUnlockPulse = Math.max(0, this.safeUnlockPulse - dt * 1.1);
    }
    if (this.stabilizePulse > 0) {
      this.stabilizePulse = Math.max(0, this.stabilizePulse - dt * 0.95);
    }
    if (this.blockedWarningTimer > 0) {
      this.blockedWarningTimer = Math.max(0, this.blockedWarningTimer - dt);
    }

    const { alignmentFactor, momentumFactor, outerVel } = this._getGyroMetrics(linkedGyro);
    this.gyroAssistStrength = clamp(alignmentFactor * 0.75 + momentumFactor * 0.35, 0, 1);

    // 1. Gravity-driven torques:
    //    - Top-heavy tilt amplification when off-level
    //    - Player weight offset torque when standing on the bridge
    const gravityDestabilize = Math.sin(this.angle) * cfg.gravityTorqueGain;
    const playerWeightTorque = playerOnPlatform
      ? clamp(playerOffsetNorm, -1, 1) *
        cfg.playerWeightTorque *
        (1 - alignmentFactor * (cfg.playerWeightDampening ?? 0.55))
      : 0;

    // 2. Bounded external forces (wind gusts + non-overlapping jolts), attenuated by gyroscope shield
    const forceShield = clamp(
      alignmentFactor * (cfg.gyroAlignmentShield ?? 0.62) +
        momentumFactor * (cfg.gyroMomentumShield ?? 0.25),
      0,
      cfg.gyroShieldMax ?? 0.78
    );
    const boundedExternal = clamp(
      externalTorque,
      -cfg.maxExternalTorque,
      cfg.maxExternalTorque
    );
    const netExternalTorque = boundedExternal * (1 - forceShield);

    // 3. Baseline hinge stiffness + Gyroscope stabilization torque (orientation + angular momentum)
    const structuralRestoring = -this.angle * cfg.structuralStiffness;
    const gyroRestoring =
      -this.angle *
      (alignmentFactor * cfg.gyroRestoringGain + momentumFactor * cfg.momentumRigidityGain);
    const precessionControlTorque = -outerVel * cfg.precessionTorqueGain;

    // 4. Viscous damping (baseline + gyroscope angular-momentum damping)
    const totalDamping =
      cfg.baseDamping +
      alignmentFactor * cfg.gyroDampingGain +
      momentumFactor * cfg.momentumRigidityGain * 0.8;
    const dampingTorque = -this.angularVelocity * totalDamping;

    // Total angular acceleration
    this.angularAcceleration =
      gravityDestabilize +
      playerWeightTorque +
      netExternalTorque +
      structuralRestoring +
      gyroRestoring +
      precessionControlTorque +
      dampingTorque;

    // Integrate velocity, clamp to safe ceiling, & apply bearing friction
    this.angularVelocity = clamp(
      this.angularVelocity + this.angularAcceleration * dt,
      -cfg.maxAngularVelocity,
      cfg.maxAngularVelocity
    );
    if (Math.abs(this.angularAcceleration) < 0.25) {
      this.angularVelocity = approachZero(this.angularVelocity, cfg.bearingFriction * dt);
    }

    // Integrate angle & clamp to hard physical stops
    this.angle += this.angularVelocity * dt;
    if (this.angle > this.maxPhysicalTiltRad) {
      this.angle = this.maxPhysicalTiltRad;
      if (this.angularVelocity > 0) this.angularVelocity = 0;
    } else if (this.angle < -this.maxPhysicalTiltRad) {
      this.angle = -this.maxPhysicalTiltRad;
      if (this.angularVelocity < 0) this.angularVelocity = 0;
    }

    this.tiltRad = this.angle;

    // Evaluate safe vs warning vs critical tilt zones
    const prevZone = this.zone;
    const absAngle = Math.abs(this.angle);
    if (absAngle > this.criticalTiltLimitRad) {
      this.zone = 'critical';
      this.criticalTimer = Math.min(this.maxCriticalHoldSec, this.criticalTimer + dt);
    } else {
      this.zone = absAngle > this.safeTiltLimitRad ? 'warning' : 'safe';
      this.criticalTimer = Math.max(0, this.criticalTimer - dt * 1.45);
    }

    if (prevZone !== 'safe' && this.zone === 'safe') {
      this.stabilizePulse = Math.max(this.stabilizePulse, 0.85);
    }

    this.criticalRatio = clamp(this.criticalTimer / this.maxCriticalHoldSec, 0, 1);

    // Compute instantaneous platform stability (0..100) and smooth trend
    const tiltPenalty = clamp(absAngle / this.criticalTiltLimitRad, 0, 1.15) * 62;
    const criticalPenalty = this.criticalRatio * 38;
    const targetStability = clamp(100 - tiltPenalty - criticalPenalty, 0, 100);

    const prevSmoothed = this._smoothedStability;
    this._smoothedStability += (targetStability - this._smoothedStability) * Math.min(1, dt * 8);
    this.stability = this._smoothedStability;

    const deltaPerSec = (this._smoothedStability - prevSmoothed) / dt;
    if (deltaPerSec > 2.2) {
      this.stabilityTrend = 1;
    } else if (deltaPerSec < -2.2) {
      this.stabilityTrend = -1;
    } else {
      this.stabilityTrend = 0;
    }

    if (this.requireStabilizedToCross) {
      const prevSafe = this.isSafeToCross;
      const gyroLocked = Boolean(linkedGyro?.isAligned);
      if (!prevSafe) {
        this.isSafeToCross = gyroLocked && absAngle <= this.safeTiltLimitRad * 0.72;
      } else {
        this.isSafeToCross =
          this.zone !== 'critical' && (gyroLocked || absAngle <= this.safeTiltLimitRad);
      }

      if (!prevSafe && this.isSafeToCross) {
        this.safeUnlockPulse = 1;
        this.stabilizePulse = 1;
      }
    }

    return {
      collapsed: this.criticalTimer >= this.maxCriticalHoldSec,
    };
  }

  getTiltDegrees() {
    return this.angle * RAD_TO_DEG;
  }
}
