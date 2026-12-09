import { GAME_CONFIG } from './config.js';

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

/**
 * Wraps an angle into (-PI, PI] for shortest-arc comparisons.
 */
export function normalizeAngle(rad) {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Signed shortest angular difference from `from` to `to` in (-PI, PI].
 */
export function shortestAngleDiff(from, to) {
  return normalizeAngle(to - from);
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Reusable 2D dual-gimbal gyroscope assembly with inertial response,
 * viscous damping, precession coupling, rotation trails, and target lock feedback.
 */
export class GyroscopeAssembly {
  constructor(definition, overrides = {}) {
    const cfg = { ...GAME_CONFIG.gyroscope, ...overrides };

    this.id = definition.id || 'gyro-1';
    this.label = definition.label || 'Gimbal Node';
    this.bridgeId = definition.bridgeId || null;
    this.x = definition.x;
    this.y = definition.y;
    this.radius = definition.radius || 50;
    this.innerRadius = this.radius * 0.66;
    this.rotorRadius = this.radius * 0.27;

    this.config = cfg;
    this.toleranceRad =
      (definition.toleranceDeg ?? cfg.alignmentToleranceDeg) * DEG_TO_RAD;

    this.outer = {
      angle: normalizeAngle((definition.initialOuterDeg ?? -35) * DEG_TO_RAD),
      angularVelocity: 0,
      angularAcceleration: 0,
      targetAngle: normalizeAngle((definition.targetOuterDeg ?? 0) * DEG_TO_RAD),
      error: 0,
      score: 0,
      aligned: false,
      trail: [],
    };

    this.inner = {
      angle: normalizeAngle((definition.initialInnerDeg ?? 25) * DEG_TO_RAD),
      angularVelocity: 0,
      angularAcceleration: 0,
      targetAngle: normalizeAngle((definition.targetInnerDeg ?? 0) * DEG_TO_RAD),
      error: 0,
      score: 0,
      aligned: false,
      trail: [],
    };

    this.rotorAngle = 0;
    this.rotorSpeed = cfg.rotorBaseSpeed;
    this.isAligned = false;
    this.alignmentScore = 0;
    this.coordinationScore = 0;
    this.hoveredRing = null;
    this.lockPulse = 0;
    this.precessionActive = false;
    this._trailAccumulator = 0;

    this._evaluateAlignment(false);
  }

  /**
   * Advances gimbal kinematics, precession coupling, damping, and trails.
   * @param {number} dt Delta time in seconds.
   * @param {object} control Player torque & impulse inputs.
   */
  update(dt, control = {}) {
    if (dt <= 0) return;

    const cfg = this.config;
    const sens = clamp(control.sensitivityScale ?? 1, 0.4, 2.2);
    const scale = (control.precision ? cfg.precisionMultiplier : 1) * sens;

    const outerAxis = clamp(control.outerAxis || 0, -1, 1);
    const innerAxis = clamp(control.innerAxis || 0, -1, 1);
    const mouseOuterDelta = clamp(
      control.mouseOuterDelta || 0,
      -cfg.maxDragStepRad,
      cfg.maxDragStepRad
    );
    const mouseInnerDelta = clamp(
      control.mouseInnerDelta || 0,
      -cfg.maxDragStepRad,
      cfg.maxDragStepRad
    );

    // 1. Direct player torque (keyboard) + responsive angular impulse (mouse drag/wheel)
    let outerTorque = outerAxis * cfg.outerTorqueAccel * scale;
    let innerTorque = innerAxis * cfg.innerTorqueAccel * scale;

    if (mouseOuterDelta !== 0) {
      this.outer.angularVelocity +=
        (mouseOuterDelta * cfg.mouseDragSensitivity * scale) / cfg.outerInertia;
    }
    if (mouseInnerDelta !== 0) {
      this.inner.angularVelocity +=
        (mouseInnerDelta * cfg.mouseDragSensitivity * scale) / cfg.innerInertia;
    }

    // 2. Precession coupling: rotating outer ring precesses the inner assembly;
    //    rotating inner ring imparts a subtle gyroscopic reaction onto outer ring.
    const precessionTorque =
      this.outer.angularVelocity *
      cfg.precessionCoupling *
      (0.75 + 0.25 * Math.cos(this.inner.angle));
    const reactionTorque = -this.inner.angularVelocity * cfg.reactionCoupling;

    innerTorque += precessionTorque * cfg.innerTorqueAccel * 0.44;
    outerTorque += reactionTorque * cfg.outerTorqueAccel * 0.32;

    const outerAccel = outerTorque / cfg.outerInertia;
    const innerAccel = innerTorque / cfg.innerInertia;
    this.outer.angularAcceleration = outerAccel;
    this.inner.angularAcceleration = innerAccel;

    this.precessionActive =
      Math.abs(this.outer.angularVelocity) > 0.22 ||
      Math.abs(this.inner.angularVelocity) > 0.22;

    // 3. Integrate angular velocities & enforce stability speed caps
    this.outer.angularVelocity = clamp(
      this.outer.angularVelocity + outerAccel * dt,
      -cfg.maxAngularVelocity,
      cfg.maxAngularVelocity
    );
    this.inner.angularVelocity = clamp(
      this.inner.angularVelocity + innerAccel * dt,
      -cfg.maxAngularVelocity,
      cfg.maxAngularVelocity
    );

    // 4. Viscous damping prevents uncontrolled spinning and settles rings cleanly
    const outerDecay = Math.exp(-cfg.outerDamping * dt);
    const innerDecay = Math.exp(-cfg.innerDamping * dt);

    if (outerAxis === 0 && mouseOuterDelta === 0) {
      this.outer.angularVelocity *= outerDecay;
    } else {
      this.outer.angularVelocity *= Math.exp(-cfg.outerDamping * 0.22 * dt);
    }

    if (innerAxis === 0 && mouseInnerDelta === 0) {
      this.inner.angularVelocity *= innerDecay;
    } else {
      this.inner.angularVelocity *= Math.exp(-cfg.innerDamping * 0.22 * dt);
    }

    if (Math.abs(this.outer.angularVelocity) < 0.004 && outerAxis === 0) {
      this.outer.angularVelocity = 0;
    }
    if (Math.abs(this.inner.angularVelocity) < 0.004 && innerAxis === 0) {
      this.inner.angularVelocity = 0;
    }

    // 5. Integrate angular positions
    this.outer.angle = normalizeAngle(
      this.outer.angle + this.outer.angularVelocity * dt
    );
    this.inner.angle = normalizeAngle(
      this.inner.angle + this.inner.angularVelocity * dt
    );

    // 6. Spin internal flywheel rotor smoothly
    const targetRotorSpeed = this.isAligned
      ? cfg.rotorAlignedSpeed
      : cfg.rotorBaseSpeed +
        (Math.abs(this.outer.angularVelocity) + Math.abs(this.inner.angularVelocity)) * 0.65;
    this.rotorSpeed += (targetRotorSpeed - this.rotorSpeed) * Math.min(1, dt * 4);
    this.rotorAngle = normalizeAngle(this.rotorAngle + this.rotorSpeed * dt);

    // 7. Trails & alignment evaluation
    this._updateTrails(dt);
    this._evaluateAlignment(true);

    if (this.lockPulse > 0) {
      this.lockPulse = Math.max(0, this.lockPulse - dt * 1.4);
    }
  }

  _updateTrails(dt) {
    const cfg = this.config;
    this._trailAccumulator += dt;

    if (this._trailAccumulator >= cfg.trailSampleInterval) {
      this._trailAccumulator = 0;

      if (Math.abs(this.outer.angularVelocity) > 0.14) {
        this.outer.trail.push({
          angle: this.outer.angle,
          life: 1,
          speed: Math.min(1, Math.abs(this.outer.angularVelocity) / cfg.maxAngularVelocity),
        });
        if (this.outer.trail.length > cfg.trailMaxPoints) {
          this.outer.trail.shift();
        }
      }

      if (Math.abs(this.inner.angularVelocity) > 0.14) {
        this.inner.trail.push({
          angle: this.inner.angle,
          life: 1,
          speed: Math.min(1, Math.abs(this.inner.angularVelocity) / cfg.maxAngularVelocity),
        });
        if (this.inner.trail.length > cfg.trailMaxPoints) {
          this.inner.trail.shift();
        }
      }
    }

    const fadeRate = dt * 2.35;
    this._fadeTrail(this.outer.trail, fadeRate);
    this._fadeTrail(this.inner.trail, fadeRate);
  }

  _fadeTrail(trail, fadeRate) {
    for (let i = trail.length - 1; i >= 0; i -= 1) {
      trail[i].life -= fadeRate;
      if (trail[i].life <= 0) {
        trail.splice(i, 1);
      }
    }
  }

  _evaluateAlignment(allowPulse) {
    const prevAligned = this.isAligned;

    this.outer.error = shortestAngleDiff(this.outer.angle, this.outer.targetAngle);
    this.inner.error = shortestAngleDiff(this.inner.angle, this.inner.targetAngle);

    this.outer.aligned = Math.abs(this.outer.error) <= this.toleranceRad;
    this.inner.aligned = Math.abs(this.inner.error) <= this.toleranceRad;
    this.isAligned = this.outer.aligned && this.inner.aligned;

    const falloffRad = (this.config.coordinationFalloffDeg || 75) * DEG_TO_RAD;
    this.outer.score = this.outer.aligned
      ? 1
      : clamp(1 - Math.abs(this.outer.error) / falloffRad, 0, 1);
    this.inner.score = this.inner.aligned
      ? 1
      : clamp(1 - Math.abs(this.inner.error) / falloffRad, 0, 1);

    const meanScore = (this.outer.score + this.inner.score) * 0.5;
    const synergyScore = Math.sqrt(this.outer.score * this.inner.score);
    this.coordinationScore = this.isAligned ? 1 : 0.25 * meanScore + 0.75 * synergyScore;
    this.alignmentScore = this.coordinationScore;

    if (allowPulse && !prevAligned && this.isAligned) {
      this.lockPulse = 1;
    }
  }

  /**
   * Returns 'inner', 'outer', or null for mouse hit-testing on gimbal rings.
   */
  hitTestRing(px, py) {
    const dist = Math.hypot(px - this.x, py - this.y);
    if (dist <= this.innerRadius + 7) return 'inner';
    if (dist <= this.radius + 18) return 'outer';
    return null;
  }

  /**
   * Returns true if a logical canvas coordinate hits this gyroscope assembly.
   */
  containsPoint(px, py, margin = 24) {
    const dx = px - this.x;
    const dy = py - this.y;
    return Math.hypot(dx, dy) <= this.radius + margin;
  }

  /**
   * Returns readable telemetry degrees for HUD & indicators.
   */
  getTelemetry() {
    return {
      outerDeg: Math.round(this.outer.angle * RAD_TO_DEG),
      innerDeg: Math.round(this.inner.angle * RAD_TO_DEG),
      outerErrDeg: Math.round(this.outer.error * RAD_TO_DEG),
      innerErrDeg: Math.round(this.inner.error * RAD_TO_DEG),
      outerScore: this.outer.score,
      innerScore: this.inner.score,
      coordinationPct: Math.round(this.coordinationScore * 100),
      outerVel: this.outer.angularVelocity,
      innerVel: this.inner.angularVelocity,
      outerAligned: this.outer.aligned,
      innerAligned: this.inner.aligned,
      isAligned: this.isAligned,
    };
  }
}
