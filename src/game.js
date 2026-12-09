import { GAME_CONFIG, GAME_STATES } from './config.js';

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
  constructor({ state, input, renderer, onUiSync }) {
    this.state = state;
    this.input = input;
    this.renderer = renderer;
    this.onUiSync = onUiSync;

    this._rafId = null;
    this._lastTimestamp = 0;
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

    this._handleGlobalInputs();
    this._update(dt);
    this.renderer.render(this.state);
    this.onUiSync?.(this.state);
    this.input.endFrame();

    this._rafId = requestAnimationFrame(this._tick);
  }

  _handleGlobalInputs() {
    const { state, input } = this;

    // Sync mouse pointer into centralized state
    state.pointer.x = input.pointer.x;
    state.pointer.y = input.pointer.y;
    state.pointer.active = input.pointer.active;
    state.pointer.down = input.pointer.down;

    if (input.wasHelpPressed()) {
      if (state.mode === GAME_STATES.PLAYING || state.mode === GAME_STATES.PAUSED) {
        state.controlsModalOpen = !state.controlsModalOpen;
      }
    }

    if (input.wasPausePressed()) {
      if (state.controlsModalOpen) {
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

    if (state.mode !== GAME_STATES.PAUSED) {
      state.ambientTime += dt;
      this._updateSnow(dt);
      this._updateFrostPuffs(dt);
      this._updateSpotlight(dt);
    }

    if (state.mode === GAME_STATES.PLAYING && !state.controlsModalOpen) {
      state.elapsedTime += dt;
      this._updateTremorAndPlatforms(dt);
      this._updatePlayer(dt);
      this._updateStability(dt);
      this._checkWinLoseConditions();
    }
  }

  _updateSnow(dt) {
    const { width, height } = GAME_CONFIG.canvas;
    for (const flake of this.state.snow) {
      flake.y += flake.speedY * dt;
      flake.x += (flake.driftX + Math.sin(this.state.ambientTime * 1.3 + flake.phase) * 12) * dt;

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

  _updateSpotlight(dt) {
    const { spotlight } = this.state;
    const sweep =
      spotlight.baseAngle +
      Math.sin(this.state.ambientTime * spotlight.sweepSpeed) * spotlight.sweepAmplitude;

    // Gentle subtle responsiveness to mouse pointer while preserving sweep pattern
    if (this.state.mode === GAME_STATES.PLAYING && this.state.pointer.active) {
      const dx = this.state.pointer.x - spotlight.originX;
      const dy = Math.max(40, this.state.pointer.y - spotlight.originY);
      const pointerAngle = Math.atan2(dy, dx);
      const blend = 0.18;
      spotlight.angle = sweep * (1 - blend) + pointerAngle * blend;
    } else {
      spotlight.angle = sweep;
    }
    void dt;
  }

  _updateTremorAndPlatforms() {
    const { state } = this;
    const { tremorInterval, tremorDuration } = GAME_CONFIG.stability;

    state.tremorTimer = (state.elapsedTime % tremorInterval);
    state.tremorActive = state.tremorTimer >= tremorInterval - tremorDuration;

    state.level.platforms.forEach((plat, idx) => {
      if (plat.kind === 'bridge') {
        const maxRad = ((plat.maxTiltDeg || 4) * Math.PI) / 180;
        const amp = state.tremorActive ? 1.55 : 0.65;
        plat.tiltRad = Math.sin(state.ambientTime * 2.1 + idx * 1.4) * maxRad * amp;
      } else {
        plat.tiltRad = 0;
      }
    });
  }

  _updatePlayer(dt) {
    const { state, input } = this;
    const p = state.player;
    const cfg = GAME_CONFIG.player;
    const phys = GAME_CONFIG.physics;
    const solids = [...state.level.floors, ...state.level.platforms];

    const wasOnGround = p.onGround;
    const moveAxis = input.getMoveAxis();

    // Horizontal acceleration & friction
    if (moveAxis !== 0) {
      p.facing = moveAxis;
      const accel = p.onGround ? cfg.moveAccel : cfg.airAccel;
      p.vx = approach(p.vx, moveAxis * cfg.maxSpeed, accel * dt);
    } else {
      const friction = p.onGround ? cfg.groundFriction : cfg.airFriction;
      p.vx = approach(p.vx, 0, friction * dt);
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
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      state.spawnFrostPuff(p.x + p.width / 2, p.y + p.height, 7);
    }

    // Gravity
    p.vy = Math.min(phys.maxFallSpeed, p.vy + phys.gravity * dt);

    // Move & resolve X collisions
    p.x += p.vx * dt;
    p.x = Math.max(0, Math.min(GAME_CONFIG.canvas.width - p.width, p.x));

    for (const solid of solids) {
      if (rectsOverlap(p, solid)) {
        if (p.vx > 0) {
          p.x = solid.x - p.width;
          p.vx = 0;
        } else if (p.vx < 0) {
          p.x = solid.x + solid.width;
          p.vx = 0;
        }
      }
    }

    // Move & resolve Y collisions
    p.y += p.vy * dt;
    p.onGround = false;
    p.onBridge = false;

    for (const solid of solids) {
      if (rectsOverlap(p, solid)) {
        if (p.vy >= 0) {
          p.y = solid.y - p.height;
          p.vy = 0;
          p.onGround = true;
          if (solid.kind === 'bridge') {
            p.onBridge = true;
          }
        } else if (p.vy < 0) {
          p.y = solid.y + solid.height;
          p.vy = 0;
        }
      }
    }

    // Landing puff & walk animation
    if (!wasOnGround && p.onGround) {
      state.spawnFrostPuff(p.x + p.width / 2, p.y + p.height, 5);
    }

    if (p.onGround && Math.abs(p.vx) > 20) {
      p.walkCycle += dt * (Math.abs(p.vx) * 0.045);
    } else if (p.onGround) {
      p.walkCycle = 0;
    }
  }

  _updateStability(dt) {
    const { state } = this;
    const cfg = GAME_CONFIG.stability;

    let delta = 0;
    if (state.player.onBridge) {
      delta -= cfg.bridgeDrainPerSec;
    } else if (state.player.onGround) {
      delta += cfg.recoveryPerSec;
    }

    if (state.tremorActive) {
      delta -= cfg.tremorDrainPerSec;
    }

    state.stability = Math.max(0, Math.min(cfg.max, state.stability + delta * dt));
  }

  _checkWinLoseConditions() {
    const { state } = this;
    const p = state.player;

    if (rectsOverlap(p, state.level.goal)) {
      state.setMode(GAME_STATES.VICTORY);
      return;
    }

    if (p.y > GAME_CONFIG.physics.crevasseKillY) {
      state.stability = 0;
      state.failureReason = 'Fell into a glacial crevasse.';
      state.setMode(GAME_STATES.FAILURE);
      return;
    }

    if (state.stability <= 0) {
      state.failureReason = 'Bridge stability collapsed under glacial stress.';
      state.setMode(GAME_STATES.FAILURE);
    }
  }
}
