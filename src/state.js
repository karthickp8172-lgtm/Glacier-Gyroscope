import { GAME_CONFIG, GAME_STATES, LEVELS } from './config.js';
import { EnvironmentController } from './environment.js';
import { GyroscopeAssembly } from './gyroscope.js';
import { TiltingPlatform } from './platform.js';
import { SpotlightSystem } from './spotlight.js';

/**
 * Creates ambient snow particles across the logical canvas.
 */
function createSnowParticles(count) {
  const { width, height } = GAME_CONFIG.canvas;
  const snow = [];
  for (let i = 0; i < count; i += 1) {
    snow.push({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 1 + Math.random() * 2.2,
      speedY: 18 + Math.random() * 34,
      driftX: -14 + Math.random() * 10,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.22 + Math.random() * 0.45,
    });
  }
  return snow;
}

/**
 * Creates static distant stars for the arctic night sky.
 */
function createStars(count) {
  const { width, height } = GAME_CONFIG.canvas;
  const stars = [];
  for (let i = 0; i < count; i += 1) {
    stars.push({
      x: Math.random() * width,
      y: Math.random() * (height * 0.46),
      radius: 0.7 + Math.random() * 1.4,
      twinkleOffset: Math.random() * Math.PI * 2,
    });
  }
  return stars;
}

/**
 * Centralized game state container for Glacier Gyroscope.
 */
export class GameState {
  constructor() {
    this.mode = GAME_STATES.MENU;
    this.levelIndex = 0;
    this.stability = GAME_CONFIG.stability.max;
    this.stabilityTrend = 0;
    this.elapsedTime = 0;
    this.ambientTime = 0;
    this.tremorTimer = 0;
    this.tremorActive = false;
    this.failureReason = '';
    this.controlsModalOpen = false;
    this.menuControlsExpanded = true;

    this.stars = createStars(GAME_CONFIG.atmosphere.starCount);
    this.snow = createSnowParticles(GAME_CONFIG.atmosphere.snowCount);
    this.frostPuffs = [];

    this.pointer = {
      x: GAME_CONFIG.canvas.width * 0.5,
      y: GAME_CONFIG.canvas.height * 0.5,
      active: false,
      down: false,
    };

    this.level = null;
    this.player = null;
    this.spotlight = null;
    this.gyroscopes = [];
    this.tiltingPlatforms = [];
    this.environment = null;
    this.activeGyroIndex = 0;
    this.joltState = {
      timer: GAME_CONFIG.platformPhysics.joltInterval,
      warningActive: false,
      nextDirection: 1,
      bannerTimer: 0,
    };
    this.gyroDrag = {
      active: false,
      ring: 'outer',
      lastAngle: 0,
    };

    this.loadLevel(0);
  }

  /**
   * Hydrates a level definition from LEVELS by index and resets actor state.
   */
  loadLevel(index) {
    const safeIndex = Math.max(0, Math.min(index, LEVELS.length - 1));
    const template = LEVELS[safeIndex];

    this.levelIndex = safeIndex;
    this.stability = template.initialStability ?? GAME_CONFIG.stability.max;
    this.stabilityTrend = 0;
    this.elapsedTime = 0;
    this.tremorTimer = 0;
    this.tremorActive = false;
    this.failureReason = '';
    this.frostPuffs = [];

    const joltInterval =
      template.platformPhysics?.joltInterval ?? GAME_CONFIG.platformPhysics.joltInterval;
    this.joltState = {
      timer: joltInterval,
      warningActive: false,
      nextDirection: 1,
      bannerTimer: 0,
    };

    this.level = {
      ...template,
      floors: template.floors.map((f) => ({ ...f })),
      crevasses: template.crevasses.map((c) => ({ ...c })),
      platforms: template.platforms.map((p) =>
        p.kind === 'bridge'
          ? new TiltingPlatform(p, template.platformPhysics)
          : { ...p, baseY: p.y, tiltRad: 0 }
      ),
      gyroAnchors: template.gyroAnchors.map((g) => ({ ...g })),
      goal: { ...template.goal },
    };

    this.tiltingPlatforms = this.level.platforms.filter(
      (p) => p instanceof TiltingPlatform
    );
    this.environment = new EnvironmentController(template.environment || {});

    this.player = {
      x: template.spawn.x,
      y: template.spawn.y,
      width: GAME_CONFIG.player.width,
      height: GAME_CONFIG.player.height,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: false,
      onBridge: false,
      bridgeId: null,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      walkCycle: 0,
    };

    this.spotlight = new SpotlightSystem(template.spotlight || {}, this.player);

    this.gyroscopes = template.gyroAnchors.map(
      (anchor) => new GyroscopeAssembly(anchor)
    );
    this.activeGyroIndex = 0;
    this.gyroDrag = {
      active: false,
      ring: 'outer',
      lastAngle: 0,
    };
  }

  getActiveGyroscope() {
    if (this.gyroscopes.length === 0) return null;
    const safeIdx = Math.max(0, Math.min(this.activeGyroIndex, this.gyroscopes.length - 1));
    return this.gyroscopes[safeIdx];
  }

  cycleActiveGyroscope() {
    if (this.gyroscopes.length <= 1) return;
    this.activeGyroIndex = (this.activeGyroIndex + 1) % this.gyroscopes.length;
  }

  /**
   * Starts gameplay from a specified level (defaults to Sector 01).
   */
  startGame(levelIndex = 0) {
    this.controlsModalOpen = false;
    this.loadLevel(levelIndex);
    this.mode = GAME_STATES.PLAYING;
  }

  /**
   * Restarts the active sector immediately.
   */
  restartLevel() {
    this.controlsModalOpen = false;
    this.loadLevel(this.levelIndex);
    this.mode = GAME_STATES.PLAYING;
  }

  /**
   * Advances to the next sector if available.
   */
  nextLevel() {
    if (this.hasNextLevel()) {
      this.startGame(this.levelIndex + 1);
    } else {
      this.startGame(0);
    }
  }

  /**
   * Returns to the title screen while keeping live background rendering active.
   */
  returnToMenu() {
    this.controlsModalOpen = false;
    this.loadLevel(0);
    this.mode = GAME_STATES.MENU;
  }

  setMode(nextMode) {
    this.mode = nextMode;
  }

  hasNextLevel() {
    return this.levelIndex < LEVELS.length - 1;
  }

  spawnFrostPuff(x, y, count = 6) {
    for (let i = 0; i < count; i += 1) {
      this.frostPuffs.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 4,
        vx: (Math.random() - 0.5) * 75,
        vy: -18 - Math.random() * 48,
        radius: 2 + Math.random() * 3,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }
}
