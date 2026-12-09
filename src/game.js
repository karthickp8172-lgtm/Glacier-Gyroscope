import { GAME_CONFIG, GAME_STATES } from './config.js';
import { shortestAngleDiff } from './gyroscope.js';

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function approach(current, target, maxDelta) {
  if (current < target) return Math.min(current + maxDelta, target);
  if (current > target) return Math.max(current - maxDelta, target);
  return target;
}

/**
 * Core game loop, physics, collision handling, and state transitions.
 */
export class GameEngine {
  constructor({ state, input, renderer, audio = null, onUiSync }) {
    this.state = state;
    this.input = input;
    this.renderer = renderer;
    this.audio = audio;
    this.onUiSync = onUiSync;

    this._rafId = null;
    this._lastTimestamp = 0;
    this._prevJoltPhase = 'cooldown';
    this._prevCornicePhase = 'cooldown';
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this._rafId !== null) return;
    this._lastTimestamp = performance.now();
    this.onUiSync?.(this.state);
    this._rafId = requestAnimationFrame(this._tick);
  }

  stop() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  _tick(timestamp) {
    const rawDt = (timestamp - this._lastTimestamp) / 1000;
    this._lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), GAME_CONFIG.physics.maxDeltaSeconds);

    const activePlay =
      this.state.mode === GAME_STATES.PLAYING &&
      !this.state.controlsModalOpen &&
      !this.state.audioModalOpen &&
      !this.state.achievementsModalOpen &&
      !this.state.resetConfirmModalOpen;
    this.input.setGameplayCapture(activePlay);

    this._handleGlobalInputs();
    this._update(dt);
    this._syncContinuousAudio();
    this.renderer.render(this.state);
    this.onUiSync?.(this.state);
    this.input.endFrame();

    this._rafId = requestAnimationFrame(this._tick);
  }

  _syncContinuousAudio() {
    if (!this.audio) return;
    const { state } = this;
    const windStrength = state.environment?.wind.currentStrength || 0;
    const activeGyro = state.getActiveGyroscope();
    const gyroSpin = activeGyro
      ? Math.abs(activeGyro.outer.angularVelocity) +
        Math.abs(activeGyro.inner.angularVelocity)
      : 0;

    this.audio.updateContinuous({
      playing:
        state.mode === GAME_STATES.PLAYING &&
        !state.controlsModalOpen &&
        !state.audioModalOpen,
      paused:
        state.mode === GAME_STATES.PAUSED ||
        state.controlsModalOpen ||
        state.audioModalOpen,
      windStrength,
      gyroSpin,
    });
  }

  _handleGlobalInputs() {
    const { state, input } = this;

    // Sync mouse pointer into centralized state
    state.pointer.x = input.pointer.x;
    state.pointer.y = input.pointer.y;
    state.pointer.active = input.pointer.active;
    state.pointer.down = input.pointer.down;

    if (input.wasMutePressed()) {
      this.audio?.unlock();
      this.audio?.toggleMute();
    }

    if (
      state.mode === GAME_STATES.PAUSED ||
      state.controlsModalOpen ||
      state.audioModalOpen ||
      state.achievementsModalOpen ||
      state.resetConfirmModalOpen
    ) {
      state.gyroDrag.active = false;
    }

    if (input.wasHelpPressed()) {
      if (state.mode === GAME_STATES.PLAYING || state.mode === GAME_STATES.PAUSED) {
        state.audioModalOpen = false;
        state.achievementsModalOpen = false;
        state.resetConfirmModalOpen = false;
        state.controlsModalOpen = !state.controlsModalOpen;
      }
    }

    if (input.wasPausePressed()) {
      if (state.resetConfirmModalOpen) {
        state.resetConfirmModalOpen = false;
      } else if (state.achievementsModalOpen) {
        state.achievementsModalOpen = false;
      } else if (state.audioModalOpen) {
        state.audioModalOpen = false;
      } else if (state.controlsModalOpen) {
        state.controlsModalOpen = false;
      } else if (state.mode === GAME_STATES.PLAYING) {
        state.setMode(GAME_STATES.PAUSED);
      } else if (state.mode === GAME_STATES.PAUSED) {
        state.setMode(GAME_STATES.PLAYING);
      }
    }

    if (input.wasRestartPressed()) {
      if (
        state.mode === GAME_STATES.PLAYING ||
        state.mode === GAME_STATES.PAUSED ||
        state.mode === GAME_STATES.VICTORY ||
        state.mode === GAME_STATES.FAILURE
      ) {
        state.restartLevel();
      }
    }
  }

  _update(dt) {
    const { state } = this;

    state.achievements?.update(dt);
    if (state.achievements?.justShownToast) {
      this.audio?.playAchievement();
    }

    if (state.mode !== GAME_STATES.PAUSED) {
      state.ambientTime += dt;
      state.shakeTrauma = Math.max(0, (state.shakeTrauma || 0) - dt * 1.65);
      state.impactFlash = Math.max(0, (state.impactFlash || 0) - dt * 2.2);
      this._updateSnow(dt);
      this._updateFrostPuffs(dt);
      this._updateDebris(dt);
      if (state.mode === GAME_STATES.MENU) {
        state.player.idleTime += dt;
        for (const gyro of state.gyroscopes) {
          gyro.update(dt, {});
        }
        this._updateSpotlight(dt);
      }
    }

    if (
      state.mode === GAME_STATES.PLAYING &&
      !state.controlsModalOpen &&
      !state.audioModalOpen &&
      !state.achievementsModalOpen &&
      !state.resetConfirmModalOpen
    ) {
      if (state.victoryTransition?.active) {
        this._updateVictoryTransition(dt);
        this._updateSpotlight(dt);
        return;
      }
      if (state.recoveryTransition.active) {
        this._updateRecoveryTransition(dt);
        this._updateSpotlight(dt);
        return;
      }

      state.elapsedTime += dt;
      this._updateGyroscopes(dt);
      this._updatePlatformsAndJolts(dt);
      this._updateBreakaways(dt);
      this._updatePlayer(dt);
      this._updateCheckpoints(dt);
      this._updateSpotlight(dt);
      this._updateStability(dt);
      this._updateTutorial(dt);
      this._checkWinLoseConditions();
    } else if (state.mode === GAME_STATES.VICTORY || state.mode === GAME_STATES.FAILURE) {
      this._updateSpotlight(dt);
    }
  }

  _updateSnow(dt) {
    const { width, height } = GAME_CONFIG.canvas;
    const windSigned =
      this.state.mode === GAME_STATES.PLAYING && this.state.environment
        ? this.state.environment.wind.signedVelocity
        : 0;
    const windBoostX = windSigned * GAME_CONFIG.environment.windSnowBoostX;

    for (const flake of this.state.snow) {
      const wScale = flake.windScale ?? 1;
      flake.y += (flake.speedY + Math.abs(windSigned) * 16 * wScale) * dt;
      flake.x +=
        (flake.driftX +
          windBoostX * wScale +
          Math.sin(this.state.ambientTime * 1.3 + flake.phase) * 12 * wScale) *
        dt;

      if (flake.y > height + 6) {
        flake.y = -6;
        flake.x = Math.random() * width;
      }
      if (flake.x < -8) flake.x = width + 8;
      if (flake.x > width + 8) flake.x = -8;
    }
  }

  _updateFrostPuffs(dt) {
    const puffs = this.state.frostPuffs;
    for (let i = puffs.length - 1; i >= 0; i -= 1) {
      const puff = puffs[i];
      puff.life -= dt;
      if (puff.life <= 0) {
        puffs.splice(i, 1);
        continue;
      }
      puff.x += puff.vx * dt;
      puff.y += puff.vy * dt;
      puff.vy += 90 * dt;
    }
  }

  _updateDebris(dt) {
    const debris = this.state.debrisParticles;
    const windPush =
      this.state.mode === GAME_STATES.PLAYING && this.state.environment
        ? this.state.environment.wind.signedVelocity * 45
        : 0;

    for (let i = debris.length - 1; i >= 0; i -= 1) {
      const d = debris[i];
      d.life -= dt;
      if (d.life <= 0 || d.y > GAME_CONFIG.canvas.height + 24) {
        debris.splice(i, 1);
        continue;
      }

      d.vy += 520 * dt;
      d.vx += windPush * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rotation += d.rotSpeed * dt;

      if (!d.bounced && d.y >= d.impactY) {
        d.bounced = true;
        d.vy = -(75 + Math.random() * 90);
        d.vx = d.vx * 0.6 + (Math.random() - 0.5) * 90;
        if (Math.random() < 0.45) {
          this.state.spawnFrostPuff(d.x, d.impactY, 2);
        }
      }
    }
  }

  _updateSpotlight(dt) {
    const { state } = this;
    const windSigned =
      state.mode === GAME_STATES.PLAYING && state.environment
        ? state.environment.wind.signedVelocity
        : 0;

    state.spotlight.update(dt, {
      player: state.player,
      pointer: state.pointer,
      playing: state.mode === GAME_STATES.PLAYING && !state.controlsModalOpen,
      windSigned,
    });
  }

  _updateGyroscopes(dt) {
    const { state, input } = this;
    const { pointer } = input;

    if (input.wasCycleGyroPressed()) {
      state.cycleActiveGyroscope();
      state.gyroDrag.active = false;
    }

    const directIdx = input.getDirectGyroSelection();
    if (directIdx >= 0 && directIdx < state.gyroscopes.length) {
      state.activeGyroIndex = directIdx;
      state.gyroDrag.active = false;
    }

    // Update hover ring detection for visual mouse feedback
    state.gyroscopes.forEach((gyro) => {
      gyro.hoveredRing = pointer.active ? gyro.hitTestRing(pointer.x, pointer.y) : null;
    });

    // Select gyroscope on click & initiate angular drag (inner vs outer ring)
    if (pointer.justClicked) {
      for (let i = 0; i < state.gyroscopes.length; i += 1) {
        if (state.gyroscopes[i].containsPoint(pointer.x, pointer.y, 26)) {
          state.activeGyroIndex = i;
          break;
        }
      }

      const active = state.getActiveGyroscope();
      if (active) {
        const dx = pointer.x - active.x;
        const dy = pointer.y - active.y;
        const hit = active.hitTestRing(pointer.x, pointer.y);
        state.gyroDrag.active = true;
        state.gyroDrag.ring =
          hit === 'inner' || input.isPrecisionModifierDown() ? 'inner' : 'outer';
        state.gyroDrag.lastAngle = Math.atan2(dy, dx);
      }
    }

    if (!pointer.down) {
      state.gyroDrag.active = false;
    }

    let mouseOuterDelta = 0;
    let mouseInnerDelta = 0;
    const activeGyro = state.getActiveGyroscope();

    if (activeGyro && state.gyroDrag.active && pointer.down) {
      const dx = pointer.x - activeGyro.x;
      const dy = pointer.y - activeGyro.y;
      if (Math.hypot(dx, dy) > 10) {
        const currentAngle = Math.atan2(dy, dx);
        const delta = shortestAngleDiff(state.gyroDrag.lastAngle, currentAngle);
        state.gyroDrag.lastAngle = currentAngle;

        if (state.gyroDrag.ring === 'inner') {
          mouseInnerDelta += delta;
        } else {
          mouseOuterDelta += delta;
        }
      }
    }

    if (activeGyro && pointer.wheelDelta !== 0) {
      const hit = activeGyro.hitTestRing(pointer.x, pointer.y);
      const wheelStep =
        pointer.wheelDelta * GAME_CONFIG.gyroscope.wheelSensitivity * 0.14;
      if (hit === 'inner' || input.isPrecisionModifierDown()) {
        mouseInnerDelta += wheelStep;
      } else {
        mouseOuterDelta += wheelStep;
      }
    }

    const outerAxis = input.getOuterGyroAxis();
    const innerAxis = input.getInnerGyroAxis();
    const precision = input.isPrecisionModifierDown();
    const sensitivityScale =
      typeof state.getControlSensitivity === 'function'
        ? state.getControlSensitivity()
        : 1;

    state.gyroscopes.forEach((gyro, index) => {
      const wasAligned = gyro.isAligned;
      const control =
        index === state.activeGyroIndex
          ? {
              outerAxis,
              innerAxis,
              mouseOuterDelta,
              mouseInnerDelta,
              precision,
              sensitivityScale,
            }
          : {};

      gyro.update(dt, control);

      if (!wasAligned && gyro.isAligned) {
        state.spawnFrostPuff(gyro.x, gyro.y, 10);
        this.audio?.playGyroLock();
      }
    });
  }

  _updatePlatformsAndJolts(dt) {
    const { state } = this;
    const env = state.environment;

    env.update(dt, state.tiltingPlatforms);
    const summary = env.getSummary();

    if (summary.joltPhase === 'warning' && this._prevJoltPhase !== 'warning') {
      this.audio?.playJoltWarning();
    }
    if (summary.joltJustStarted) {
      this.audio?.playJoltImpact();
      state.addShakeTrauma(0.65);
      state.impactFlash = Math.max(state.impactFlash || 0, 0.72);
    }
    if (summary.cornicePhase === 'warning' && this._prevCornicePhase !== 'warning') {
      this.audio?.playCorniceWarning();
    }
    if (summary.corniceJustStarted) {
      this.audio?.playCorniceShear();
      state.addShakeTrauma(0.52);
      state.impactFlash = Math.max(state.impactFlash || 0, 0.55);
    }
    this._prevJoltPhase = summary.joltPhase;
    this._prevCornicePhase = summary.cornicePhase;

    // Sync lightweight jolt/shear banner & tremor state
    if (summary.joltJustStarted) {
      state.joltState.bannerTimer = 1.35;
    } else if (state.joltState.bannerTimer > 0) {
      state.joltState.bannerTimer = Math.max(0, state.joltState.bannerTimer - dt);
    }
    state.joltState.warningActive = summary.joltPhase === 'warning';
    state.tremorActive =
      summary.joltPhase === 'active' ||
      summary.joltPhase === 'warning' ||
      summary.cornicePhase === 'shearing';

    if (summary.joltPhase === 'active' || summary.cornicePhase === 'shearing') {
      state.shakeTrauma = Math.max(state.shakeTrauma, 0.24);
    } else if (summary.joltPhase === 'warning') {
      state.shakeTrauma = Math.max(state.shakeTrauma, 0.08);
    }

    if (summary.activeCornice) {
      const cor = summary.activeCornice;
      const targetPlat = state.tiltingPlatforms.find(
        (pl) => pl.id === cor.targetBridgeId
      );
      const impactY = targetPlat ? targetPlat.y : cor.y + 85;

      if (summary.cornicePhase === 'warning' && Math.random() < dt * 11) {
        state.spawnCorniceDebris(cor, 1, impactY, true);
      } else if (summary.corniceJustStarted) {
        state.spawnCorniceDebris(cor, 18, impactY, false);
        if (targetPlat) {
          targetPlat.joltPulse = 1;
          state.spawnFrostPuff(
            cor.side === 'left'
              ? targetPlat.x + 28
              : targetPlat.x + targetPlat.width - 28,
            targetPlat.y,
            8
          );
        }
      } else if (summary.cornicePhase === 'shearing' && Math.random() < dt * 18) {
        state.spawnCorniceDebris(cor, 1, impactY, false);
      }
    }

    const p = state.player;
    const playerCenterX = p.x + p.width * 0.5;

    for (const plat of state.tiltingPlatforms) {
      const linkedGyro =
        state.gyroscopes.find((g) => g.bridgeId === plat.id) || null;

      if (summary.joltJustStarted) {
        plat.joltPulse = 1;
        state.spawnFrostPuff(plat.getCenterX(), plat.getCenterY(), 9);
      } else if (summary.windStrength > 0.35 && Math.random() < dt * 3.5) {
        state.spawnFrostPuff(
          plat.getCenterX() + (Math.random() - 0.5) * plat.width,
          plat.getCenterY() - 6,
          1
        );
      }

      const playerOnPlatform = p.onBridge && p.bridgeId === plat.id;
      const playerOffsetNorm = playerOnPlatform
        ? (playerCenterX - plat.getCenterX()) / (plat.width * 0.5)
        : 0;

      const prevZone = plat.zone;
      const prevSafe = plat.isSafeToCross;
      const activeGyro = state.getActiveGyroscope();
      const isEngaged = playerOnPlatform || activeGyro?.bridgeId === plat.id;
      const rawExternalTorque = env.getExternalTorque(plat.id);
      const externalTorque = isEngaged
        ? rawExternalTorque
        : rawExternalTorque * (plat.config.distantHazardScale ?? 0.5);
      plat.update(dt, {
        playerOnPlatform,
        playerOffsetNorm,
        linkedGyro,
        warningActive:
          summary.joltPhase === 'warning' ||
          (summary.cornicePhase === 'warning' &&
            summary.activeCornice?.targetBridgeId === plat.id),
        externalTorque,
        joltDirection: summary.joltDirection,
      });

      if (!prevSafe && plat.isSafeToCross) {
        this.audio?.playPlatformStabilized();
      } else if (prevZone === 'safe' && plat.zone !== 'safe') {
        this.audio?.playPlatformDestabilized();
      }
    }
  }

  _updatePlayer(dt) {
    const { state, input } = this;
    const p = state.player;
    const cfg = GAME_CONFIG.player;
    const phys = GAME_CONFIG.physics;
    const staticSolids = [
      ...state.level.floors,
      ...state.level.platforms.filter(
        (plat) => plat.kind !== 'bridge' && plat.breakState !== 'fallen'
      ),
    ];

    const wasOnGround = p.onGround;
    const prevBridge = p.onBridge
      ? state.tiltingPlatforms.find((plat) => plat.id === p.bridgeId)
      : null;
    const moveAxis = input.getMoveAxis();

    // Responsive icy acceleration, snappy directional reversal, and controllable slide friction
    p.isSliding = false;
    if (moveAxis !== 0) {
      const reversing = Math.sign(p.vx) === -moveAxis && Math.abs(p.vx) > 65;
      p.facing = moveAxis;
      const accel = p.onGround
        ? reversing
          ? cfg.turnAccel
          : cfg.moveAccel
        : cfg.airAccel;
      p.vx = approach(p.vx, moveAxis * cfg.maxSpeed, accel * dt);
      if (p.onGround && reversing) {
        p.isSliding = true;
      }
    } else {
      const friction = p.onGround
        ? p.onBridge
          ? cfg.bridgeFriction
          : cfg.groundFriction
        : cfg.airFriction;
      p.vx = approach(p.vx, 0, friction * dt);
      if (p.onGround && Math.abs(p.vx) > 45) {
        p.isSliding = true;
      }
    }

    // Slope slide along tilted ice bridge
    if (prevBridge) {
      p.vx += Math.sin(prevBridge.angle) * prevBridge.config.slopeSlideAccel * dt;
      p.vx = Math.max(-cfg.maxSpeed * 1.15, Math.min(cfg.maxSpeed * 1.15, p.vx));
    }

    // Coyote time & jump buffer
    if (p.onGround) {
      p.coyoteTimer = cfg.coyoteTime;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (input.wasJumpPressed()) {
      p.jumpBufferTimer = cfg.jumpBufferTime;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = -cfg.jumpVelocity;
      p.onGround = false;
      p.onBridge = false;
      p.bridgeId = null;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.squashX = 0.85;
      p.squashY = 1.18;
      state.spawnFrostPuff(p.x + p.width / 2, p.y + p.height, 7);
      this.audio?.playJump();
    }

    // Gravity
    p.vy = Math.min(phys.maxFallSpeed, p.vy + phys.gravity * dt);
    const preLandVy = p.vy;

    // Move & resolve X collisions against static floors/ledges with crevasse-rim step-over forgiveness
    p.x += p.vx * dt;
    p.x = Math.max(0, Math.min(GAME_CONFIG.canvas.width - p.width, p.x));

    for (const solid of staticSolids) {
      if (rectsOverlap(p, solid)) {
        const lipDepth = p.y + p.height - solid.y;
        if (lipDepth > 0 && lipDepth <= cfg.stepOverHeight && p.vy >= -60) {
          p.y = solid.y - p.height;
          p.vy = 0;
          p.onGround = true;
        } else if (p.vx > 0) {
          p.x = solid.x - p.width;
          p.vx = 0;
        } else if (p.vx < 0) {
          p.x = solid.x + solid.width;
          p.vx = 0;
        }
      }
    }

    // Safety barrier before an unstabilized bridge (only blocks approaching from left ledge)
    for (const bridge of state.tiltingPlatforms) {
      if (
        bridge.requireStabilizedToCross &&
        !bridge.isSafeToCross &&
        prevBridge?.id !== bridge.id &&
        p.y + p.height > bridge.y - 68 &&
        p.y < bridge.y + 24
      ) {
        const barrierX = bridge.x - 14;
        if (p.x < bridge.x + 6 && p.x + p.width > barrierX) {
          p.x = barrierX - p.width;
          if (p.vx > 0) p.vx = 0;
          bridge.blockedWarningTimer = 1.4;
        }
      }
    }

    // Move & resolve Y collisions (static solids + sloped tilting bridges)
    const prevBottom = p.y + p.height;
    p.y += p.vy * dt;
    p.onGround = false;
    p.onBridge = false;
    p.bridgeId = null;

    for (const solid of staticSolids) {
      if (rectsOverlap(p, solid)) {
        if (p.vy >= 0) {
          p.y = solid.y - p.height;
          p.vy = 0;
          p.onGround = true;
        } else if (p.vy < 0) {
          p.y = solid.y + solid.height;
          p.vy = 0;
        }
      }
    }

    const playerCenterX = p.x + p.width * 0.5;
    for (const bridge of state.tiltingPlatforms) {
      if (
        p.x + p.width > bridge.x + 2 &&
        p.x < bridge.x + bridge.width - 2
      ) {
        const surfaceY = bridge.getSurfaceYAt(playerCenterX);
        if (
          p.vy >= 0 &&
          prevBottom <= surfaceY + 14 &&
          p.y + p.height >= surfaceY - 4
        ) {
          p.y = surfaceY - p.height;
          p.vy = 0;
          p.onGround = true;
          p.onBridge = true;
          p.bridgeId = bridge.id;
          bridge.crossed = true;
        }
      }
    }

    // Landing feedback (squash-and-stretch + impact snow burst)
    if (!wasOnGround && p.onGround) {
      const impact = Math.max(0.25, Math.min(1, preLandVy / 650));
      p.squashX = 1 + 0.22 * impact;
      p.squashY = 1 - 0.18 * impact;
      p.landPulse = impact;
      state.spawnFrostPuff(
        p.x + p.width / 2,
        p.y + p.height,
        Math.round(4 + impact * 6)
      );
      this.audio?.playLand(impact);
    }

    // Spring squash-and-stretch back to neutral
    const spring = Math.min(1, dt * 13);
    p.squashX += (1 - p.squashX) * spring;
    p.squashY += (1 - p.squashY) * spring;
    if (p.landPulse > 0) {
      p.landPulse = Math.max(0, p.landPulse - dt * 3.2);
    }

    // Smooth facing blend, lean, idle breath, walk cycle, and footstep dust
    p.idleTime += dt;
    p.facingBlend += (p.facing - p.facingBlend) * Math.min(1, dt * 15);
    const targetLean = (p.vx / cfg.maxSpeed) * (p.isSliding ? -0.1 : 0.12);
    p.leanAngle += (targetLean - p.leanAngle) * Math.min(1, dt * 12);

    const activeBridge = p.onBridge
      ? state.tiltingPlatforms.find((plat) => plat.id === p.bridgeId)
      : null;

    if (p.onGround && Math.abs(p.vx) > 22 && !p.isSliding) {
      p.walkCycle += dt * (Math.abs(p.vx) * 0.045);
      p.strideBlend += (Math.min(1, Math.abs(p.vx) / 180) - p.strideBlend) * Math.min(1, dt * 14);
      p.stepDistance += Math.abs(p.vx) * dt;
      if (p.stepDistance >= 42) {
        p.stepDistance -= 42;
        state.spawnFootstepDust(
          p.x + p.width * 0.5,
          p.y + p.height,
          Math.sign(p.vx) || p.facing,
          2
        );
        this.audio?.playFootstep(p.onBridge);
      }
    } else {
      p.strideBlend += (0 - p.strideBlend) * Math.min(1, dt * 11);
      if (p.onGround && p.isSliding && Math.abs(p.vx) > 85 && Math.random() < dt * 18) {
        state.spawnFootstepDust(
          p.x + p.width * 0.5,
          p.y + p.height,
          Math.sign(p.vx) || p.facing,
          1
        );
        this.audio?.playIceSlide();
      }
    }

    // Detect lost-footing state (steeply tilted bridge OR falling below rim into crevasse)
    const overCrevasse = state.level.crevasses.some(
      (c) => playerCenterX >= c.x && playerCenterX <= c.x + c.width
    );
    const bridgeUnder = state.tiltingPlatforms.find(
      (pl) => playerCenterX >= pl.x && playerCenterX <= pl.x + pl.width
    );
    const solidUnder = state.level.platforms.find(
      (pl) =>
        pl.kind !== 'bridge' &&
        pl.breakState !== 'fallen' &&
        playerCenterX >= pl.x &&
        playerCenterX <= pl.x + pl.width
    );
    const crevasseRimY = bridgeUnder
      ? bridgeUnder.y + 24
      : solidUnder
        ? solidUnder.y + 24
        : 540;
    const fallingIntoCrevasse =
      !p.onGround &&
      !p.onBridge &&
      overCrevasse &&
      p.vy > 160 &&
      p.y + p.height > crevasseRimY;
    const unstableBridgeFooting = Boolean(activeBridge && activeBridge.zone !== 'safe');
    p.losingFooting = fallingIntoCrevasse || unstableBridgeFooting;
    if (p.losingFooting && Math.random() < dt * 12) {
      state.spawnFrostPuff(p.x + p.width * 0.5, p.y + p.height - 4, 1);
    }
  }

  _updateBreakaways(dt) {
    const { state } = this;
    const p = state.player;
    const footProbe = {
      x: p.x + 2,
      y: p.y + p.height - 2,
      width: Math.max(4, p.width - 4),
      height: 6,
    };

    for (const plat of state.level.platforms) {
      if (plat.kind !== 'breakaway') continue;

      if (plat.breakState === 'intact') {
        if (p.onGround && rectsOverlap(footProbe, plat)) {
          plat.breakState = 'cracking';
          plat.breakTimer = plat.crackDelay ?? 0.8;
          state.spawnFrostPuff(plat.x + plat.width * 0.5, plat.y, 5);
          this.audio?.playCorniceWarning();
        }
      } else if (plat.breakState === 'cracking') {
        plat.breakTimer -= dt;
        if (Math.random() < dt * 10) {
          state.spawnFrostPuff(
            plat.x + Math.random() * plat.width,
            plat.y + plat.height,
            1
          );
        }
        if (plat.breakTimer <= 0) {
          plat.breakState = 'fallen';
          plat.breakTimer = plat.respawnDelay ?? 3.0;
          this.audio?.playCorniceShear();
          state.spawnCorniceDebris(
            {
              x: plat.x + plat.width * 0.5,
              y: plat.y,
              width: plat.width * 0.5,
              height: plat.height,
              side: 'left',
            },
            10,
            720,
            false
          );
        }
      } else if (plat.breakState === 'fallen') {
        plat.breakTimer -= dt;
        if (plat.breakTimer <= 0) {
          plat.breakState = 'intact';
          plat.breakTimer = 0;
          state.spawnFrostPuff(plat.x + plat.width * 0.5, plat.y + plat.height * 0.5, 6);
        }
      }
    }
  }

  _updateStability() {
    const { state } = this;
    if (state.tiltingPlatforms.length === 0) {
      state.stability = GAME_CONFIG.stability.max;
      state.stabilityTrend = 0;
      return;
    }

    let worstPlat = state.tiltingPlatforms[0];
    for (const plat of state.tiltingPlatforms) {
      if (plat.stability < worstPlat.stability) {
        worstPlat = plat;
      }
    }

    state.stability = worstPlat.stability;
    state.stabilityTrend = worstPlat.stabilityTrend;
    if (state.runStats) {
      state.runStats.minStability = Math.min(state.runStats.minStability, state.stability);
    }
  }

  _updateTutorial(dt) {
    const { state } = this;
    const step = state.getCurrentTutorialStep();
    if (!step) return;

    const tut = state.tutorial;
    tut.stepElapsed += dt;

    const activeGyro = state.getActiveGyroscope();
    if (activeGyro) {
      tut.ringRotationAccum +=
        (Math.abs(activeGyro.outer.angularVelocity) +
          Math.abs(activeGyro.inner.angularVelocity)) *
        dt;
    }

    const bridge = state.tiltingPlatforms[0] || null;
    if (bridge?.isSafeToCross) {
      tut.stabilizedOnce = true;
    }
    if (state.player.onBridge) {
      tut.crossedBridge = true;
    }

    if (step.id === 'rotate-rings') {
      if (tut.ringRotationAccum >= 0.5 || activeGyro?.isAligned) {
        state.advanceTutorialStep();
      }
    } else if (step.id === 'stabilize-bridge') {
      if (bridge?.isSafeToCross) {
        state.advanceTutorialStep();
      }
    } else if (step.id === 'stability-limits') {
      if (tut.crossedBridge || tut.stepElapsed >= 4.8) {
        state.advanceTutorialStep();
      }
    } else if (step.id === 'spotlight-intro') {
      if (state.player.x >= 700 || tut.stepElapsed >= 4.8) {
        state.advanceTutorialStep();
      }
    }
  }

  _updateRecoveryTransition(dt) {
    const rec = this.state.recoveryTransition;
    rec.timer -= dt;
    if (!rec.restored && rec.timer <= rec.duration * 0.55) {
      rec.restored = true;
      this.state.applyCheckpointRestore();
      this._prevJoltPhase = 'cooldown';
      this._prevCornicePhase = 'cooldown';
    }
    if (rec.timer <= 0) {
      rec.active = false;
      rec.timer = 0;
    }
  }

  _updateVictoryTransition(dt) {
    const vic = this.state.victoryTransition;
    vic.timer -= dt;
    if (Math.random() < dt * 18) {
      this.state.spawnBeaconBurst(vic.beaconX, vic.beaconY, 2);
    }
    if (vic.timer <= 0) {
      vic.active = false;
      vic.timer = 0;
      this.state.completeCurrentLevel();
    }
  }

  _updateCheckpoints(dt) {
    const { state } = this;
    if (state.checkpointBanner.timer > 0) {
      state.checkpointBanner.timer = Math.max(0, state.checkpointBanner.timer - dt);
    }

    for (const cp of state.checkpoints) {
      if (cp.activatePulse > 0) {
        cp.activatePulse = Math.max(0, cp.activatePulse - dt * 1.25);
      }

      if (!cp.activated && rectsOverlap(state.player, cp)) {
        if (state.activateCheckpoint(cp)) {
          this.audio?.playCheckpoint();
        }
      }
    }
  }

  _checkWinLoseConditions() {
    const { state } = this;
    const p = state.player;

    if (rectsOverlap(p, state.level.goal)) {
      if (state.triggerVictoryTransition()) {
        this.audio?.playVictory();
      }
      return;
    }

    if (p.y > GAME_CONFIG.physics.crevasseKillY) {
      const reason = 'Fell into a glacial crevasse.';
      if (state.triggerCheckpointRecovery(reason)) {
        this.audio?.playRecovery();
        return;
      }
      state.stability = 0;
      state.failureReason = reason;
      state.failureTip =
        state.tiltingPlatforms.length > 1
          ? 'Stabilize each bridge to SAFE before stepping onto it, and watch for sloped ice drift near crevasse rims.'
          : 'Bring the ice bridge into the green SAFE zone before crossing, and jump cleanly over the crevasse rim.';
      state.setMode(GAME_STATES.FAILURE);
      this.audio?.playFailure();
      return;
    }

    const collapsedPlat = state.tiltingPlatforms.find(
      (plat) => plat.criticalTimer >= plat.maxCriticalHoldSec
    );
    if (collapsedPlat) {
      const reason =
        'Ice bridge exceeded its critical tilt threshold for too long.';
      if (state.triggerCheckpointRecovery(reason)) {
        this.audio?.playRecovery();
        return;
      }
      state.stability = 0;
      state.failureReason = reason;
      state.failureTip =
        state.tiltingPlatforms.length > 1
          ? 'Press Tab to swap between G1 and G2 gyroscopes, and align both rings (Q/E + Z/C) to dampen heavy jolts and snow shears.'
          : 'Rotate both Outer (Q/E) and Inner (Z/C) gimbal rings toward the target markers to counter external jolts before the hold limit expires.';
      state.setMode(GAME_STATES.FAILURE);
      this.audio?.playFailure();
    }
  }
}
