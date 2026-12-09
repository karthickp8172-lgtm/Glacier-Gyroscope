import { AchievementSystem } from './achievements.js';
import {
  DIFFICULTY_PRESETS,
  GAME_CONFIG,
  GAME_STATES,
  LEVELS,
  SHAKE_PRESETS,
} from './config.js';
import { EnvironmentController } from './environment.js';
import { GyroscopeAssembly } from './gyroscope.js';
import { TiltingPlatform } from './platform.js';
import { SpotlightSystem } from './spotlight.js';

/**
 * Creates depth-layered ambient snow particles across the logical canvas.
 */
function createSnowParticles(count) {
  const { width, height } = GAME_CONFIG.canvas;
  const snow = [];
  for (let i = 0; i < count; i += 1) {
    const roll = i % 10;
    const depth = roll < 4 ? 0 : roll < 8 ? 1 : 2;
    const depthScale = depth === 0 ? 0.58 : depth === 1 ? 0.92 : 1.38;
    snow.push({
      x: Math.random() * width,
      y: Math.random() * height,
      depth,
      radius: (0.85 + Math.random() * 1.45) * depthScale,
      speedY: (16 + Math.random() * 28) * depthScale,
      driftX: (-10 + Math.random() * 7) * depthScale,
      windScale: 0.45 + depth * 0.45,
      phase: Math.random() * Math.PI * 2,
      alpha: depth === 0 ? 0.16 + Math.random() * 0.18 : depth === 1 ? 0.28 + Math.random() * 0.25 : 0.45 + Math.random() * 0.28,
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

const PROGRESS_STORAGE_KEY = 'glacier_gyroscope_unlocked_level';
const CAMPAIGN_STORAGE_KEY = 'glacier_gyroscope_campaign_v1';
const DIFFICULTY_STORAGE_KEY = 'glacier_gyroscope_difficulty_v1';
const VISUAL_STORAGE_KEY = 'glacier_gyroscope_visual_v1';

function loadVisualSettings() {
  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const defaults = {
    shakeIntensity: prefersReduced ? 'off' : 'full',
    reducedMotion: Boolean(prefersReduced),
    controlSensitivity: 1.0,
  };

  try {
    const raw = window.localStorage?.getItem(VISUAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const shakeIntensity = SHAKE_PRESETS[parsed.shakeIntensity]
          ? parsed.shakeIntensity
          : defaults.shakeIntensity;
        const reducedMotion =
          typeof parsed.reducedMotion === 'boolean'
            ? parsed.reducedMotion
            : defaults.reducedMotion;
        const rawSens = Number(parsed.controlSensitivity);
        const controlSensitivity = Number.isFinite(rawSens)
          ? Math.max(0.5, Math.min(1.8, Number(rawSens.toFixed(2))))
          : defaults.controlSensitivity;
        return { shakeIntensity, reducedMotion, controlSensitivity };
      }
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return defaults;
}

function saveVisualSettings(settings) {
  try {
    window.localStorage?.setItem(VISUAL_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function loadSavedDifficulty() {
  try {
    const saved = window.localStorage?.getItem(DIFFICULTY_STORAGE_KEY);
    if (saved && DIFFICULTY_PRESETS[saved]) {
      return saved;
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return 'standard';
}

function saveDifficulty(difficultyId) {
  try {
    window.localStorage?.setItem(DIFFICULTY_STORAGE_KEY, difficultyId);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function loadCampaignProgress() {
  let unlockedLevel = 1;
  let completedLevels = {};

  try {
    const legacyRaw = window.localStorage?.getItem(PROGRESS_STORAGE_KEY);
    const legacyNum = Number.parseInt(legacyRaw || '1', 10);
    if (Number.isFinite(legacyNum) && legacyNum >= 1 && legacyNum <= LEVELS.length) {
      unlockedLevel = legacyNum;
    }

    const raw = window.localStorage?.getItem(CAMPAIGN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const savedUnlocked = Number.parseInt(String(parsed.unlockedLevel || '1'), 10);
        if (Number.isFinite(savedUnlocked)) {
          unlockedLevel = Math.max(
            unlockedLevel,
            Math.min(LEVELS.length, Math.max(1, savedUnlocked))
          );
        }
        if (parsed.completedLevels && typeof parsed.completedLevels === 'object') {
          completedLevels = parsed.completedLevels;
        }
      }
    }

    // Migrate returning Phase 20 players who completed Level 2 so Level 3 is unlocked seamlessly
    if (completedLevels['2']?.completions > 0 && unlockedLevel < 3 && LEVELS.length >= 3) {
      unlockedLevel = 3;
    }
  } catch {
    // Ignore storage errors in restricted environments
  }

  return { unlockedLevel, completedLevels };
}

function saveCampaignProgress(unlockedLevel, completedLevels) {
  try {
    window.localStorage?.setItem(PROGRESS_STORAGE_KEY, String(unlockedLevel));
    window.localStorage?.setItem(
      CAMPAIGN_STORAGE_KEY,
      JSON.stringify({ unlockedLevel, completedLevels })
    );
  } catch {
    // Ignore storage errors in restricted environments
  }
}

/**
 * Centralized game state container for Glacier Gyroscope.
 */
export class GameState {
  constructor() {
    const saved = loadCampaignProgress();
    this.mode = GAME_STATES.MENU;
    this.levelIndex = 0;
    this.difficulty = loadSavedDifficulty();
    this.visualSettings = loadVisualSettings();
    this.shakeTrauma = 0;
    this.impactFlash = 0;
    this.unlockedLevel = saved.unlockedLevel;
    this.completedLevels = saved.completedLevels;
    this.achievements = new AchievementSystem();
    this.lastVictoryScore = 0;
    this.newlyUnlockedLevel = null;
    this.newlyUnlockedAchievements = [];
    this.runStats = {
      recoveries: 0,
      minStability: GAME_CONFIG.stability.max,
    };
    this.stability = GAME_CONFIG.stability.max;
    this.stabilityTrend = 0;
    this.elapsedTime = 0;
    this.ambientTime = 0;
    this.tremorTimer = 0;
    this.tremorActive = false;
    this.failureReason = '';
    this.failureTip = '';
    this.controlsModalOpen = false;
    this.audioModalOpen = false;
    this.achievementsModalOpen = false;
    this.resetConfirmModalOpen = false;
    this.menuControlsExpanded = true;
    this.tutorial = {
      enabled: false,
      dismissed: false,
      stepIndex: 0,
      stepElapsed: 0,
      ringRotationAccum: 0,
      stabilizedOnce: false,
      crossedBridge: false,
    };

    this.stars = createStars(GAME_CONFIG.atmosphere.starCount);
    this.snow = createSnowParticles(GAME_CONFIG.atmosphere.snowCount);
    this.frostPuffs = [];
    this.debrisParticles = [];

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
    this.checkpoints = [];
    this.activeCheckpoint = null;
    this.checkpointBanner = { timer: 0, label: '' };
    this.recoveryTransition = {
      active: false,
      timer: 0,
      duration: 1.05,
      label: '',
      reason: '',
    };
    this.victoryTransition = {
      active: false,
      timer: 0,
      duration: 1.35,
      beaconX: 0,
      beaconY: 0,
    };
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
    this.shakeTrauma = 0;
    this.impactFlash = 0;
    this.failureReason = '';
    this.failureTip = '';
    this.frostPuffs = [];
    this.debrisParticles = [];
    if (this.victoryTransition) {
      this.victoryTransition.active = false;
      this.victoryTransition.timer = 0;
    }

    const diff = this.getDifficultyPreset();
    const basePlatPhys = {
      ...GAME_CONFIG.platformPhysics,
      ...(template.platformPhysics || {}),
    };
    const tunedPlatPhys = {
      ...basePlatPhys,
      maxCriticalHoldSec: Number(
        (basePlatPhys.maxCriticalHoldSec * diff.criticalHoldMultiplier).toFixed(2)
      ),
      joltStrength: Number(
        (basePlatPhys.joltStrength * diff.joltMultiplier).toFixed(2)
      ),
      gyroShieldMax: Math.max(
        0.55,
        Math.min(0.88, basePlatPhys.gyroShieldMax + diff.gyroShieldBonus)
      ),
      gyroAlignmentShield: Math.max(
        0.42,
        Math.min(0.75, basePlatPhys.gyroAlignmentShield + diff.gyroShieldBonus)
      ),
    };

    const joltInterval = tunedPlatPhys.joltInterval;
    this.joltState = {
      timer: joltInterval,
      warningActive: false,
      nextDirection: 1,
      bannerTimer: 0,
    };

    this.level = {
      ...template,
      platformPhysics: tunedPlatPhys,
      floors: template.floors.map((f) => ({ ...f })),
      crevasses: template.crevasses.map((c) => ({ ...c })),
      platforms: template.platforms.map((p) =>
        p.kind === 'bridge'
          ? new TiltingPlatform(p, tunedPlatPhys)
          : p.kind === 'breakaway'
            ? {
                ...p,
                baseY: p.y,
                tiltRad: 0,
                breakState: 'intact',
                breakTimer: 0,
                crackDelay: p.crackDelay ?? 0.8,
                respawnDelay: p.respawnDelay ?? 3.0,
              }
            : { ...p, baseY: p.y, tiltRad: 0 }
      ),
      gyroAnchors: template.gyroAnchors.map((g) => ({ ...g })),
      checkpoints: (template.checkpoints || []).map((c) => ({
        ...c,
        activated: false,
        activatePulse: 0,
      })),
      goal: { ...template.goal },
    };

    this.checkpoints = this.level.checkpoints;
    this.activeCheckpoint = null;
    this.checkpointBanner = { timer: 0, label: '' };
    this.recoveryTransition = {
      active: false,
      timer: 0,
      duration: 1.05,
      label: '',
      reason: '',
    };
    this.victoryTransition = {
      active: false,
      timer: 0,
      duration: 1.35,
      beaconX: 0,
      beaconY: 0,
    };

    this.tiltingPlatforms = this.level.platforms.filter(
      (p) => p instanceof TiltingPlatform
    );
    if (this.tiltingPlatforms.length > 0) {
      this.stability = this.tiltingPlatforms[0].stability;
    }
    const baseEnv = {
      ...GAME_CONFIG.environment,
      ...(template.environment || {}),
    };
    const tunedEnv = {
      ...baseEnv,
      joltStrengthMin: Number((baseEnv.joltStrengthMin * diff.joltMultiplier).toFixed(2)),
      joltStrengthMax: Number((baseEnv.joltStrengthMax * diff.joltMultiplier).toFixed(2)),
      windStrengthMin: Number((baseEnv.windStrengthMin * diff.windMultiplier).toFixed(2)),
      windStrengthMax: Number((baseEnv.windStrengthMax * diff.windMultiplier).toFixed(2)),
      corniceTorqueStrength: Number(
        (baseEnv.corniceTorqueStrength * diff.corniceMultiplier).toFixed(2)
      ),
    };
    this.environment = new EnvironmentController(
      tunedEnv,
      template.cornices || []
    );
    this.lastVictoryScore = 0;
    this.newlyUnlockedLevel = null;
    this.newlyUnlockedAchievements = [];
    this.runStats = {
      recoveries: 0,
      minStability: this.stability,
    };
    this.tutorial = {
      enabled: Boolean(template.tutorialSteps && template.tutorialSteps.length > 0),
      dismissed: false,
      stepIndex: 0,
      stepElapsed: 0,
      ringRotationAccum: 0,
      stabilizedOnce: false,
      crossedBridge: false,
    };

    this.player = {
      x: template.spawn.x,
      y: template.spawn.y,
      width: GAME_CONFIG.player.width,
      height: GAME_CONFIG.player.height,
      vx: 0,
      vy: 0,
      facing: 1,
      facingBlend: 1,
      onGround: false,
      onBridge: false,
      bridgeId: null,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      walkCycle: 0,
      strideBlend: 0,
      idleTime: 0,
      leanAngle: 0,
      squashX: 1,
      squashY: 1,
      stepDistance: 0,
      isSliding: false,
      losingFooting: false,
      landPulse: 0,
    };

    const baseSpot = {
      ...GAME_CONFIG.spotlight,
      ...(template.spotlight || {}),
    };
    const tunedSpot = {
      ...baseSpot,
      darknessAlpha: Math.max(
        0.52,
        Math.min(0.88, baseSpot.darknessAlpha + diff.spotlightDarknessDelta)
      ),
    };
    this.spotlight = new SpotlightSystem(tunedSpot, this.player);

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

  getDifficultyPreset() {
    return DIFFICULTY_PRESETS[this.difficulty] || DIFFICULTY_PRESETS.standard;
  }

  isReducedMotion() {
    return Boolean(this.visualSettings?.reducedMotion);
  }

  setReducedMotion(enabled) {
    this.visualSettings = {
      ...this.visualSettings,
      reducedMotion: Boolean(enabled),
    };
    saveVisualSettings(this.visualSettings);
  }

  getControlSensitivity() {
    const val = Number(this.visualSettings?.controlSensitivity);
    return Number.isFinite(val) ? Math.max(0.5, Math.min(1.8, val)) : 1.0;
  }

  setControlSensitivity(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(0.5, Math.min(1.8, Number(num.toFixed(2))));
    this.visualSettings = {
      ...this.visualSettings,
      controlSensitivity: clamped,
    };
    saveVisualSettings(this.visualSettings);
  }

  getShakeScale() {
    if (this.isReducedMotion()) return 0;
    const preset = SHAKE_PRESETS[this.visualSettings?.shakeIntensity] || SHAKE_PRESETS.full;
    return preset.scale;
  }

  setShakeIntensity(mode) {
    if (!SHAKE_PRESETS[mode]) return;
    this.visualSettings = { ...this.visualSettings, shakeIntensity: mode };
    saveVisualSettings(this.visualSettings);
  }

  addShakeTrauma(amount) {
    this.shakeTrauma = Math.min(1, Math.max(this.shakeTrauma, 0) + amount);
  }

  triggerVictoryTransition() {
    if (this.victoryTransition.active) return false;
    const goal = this.level.goal;
    const bx = goal.x + goal.width * 0.5;
    const by = goal.y + goal.height * 0.35;
    this.victoryTransition = {
      active: true,
      timer: this.victoryTransition.duration,
      duration: this.victoryTransition.duration,
      beaconX: bx,
      beaconY: by,
    };
    this.spawnBeaconBurst(bx, by, 26);
    return true;
  }

  spawnBeaconBurst(x, y, count = 22) {
    for (let i = 0; i < count; i += 1) {
      if (this.frostPuffs.length >= 110) this.frostPuffs.shift();
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const speed = 55 + Math.random() * 145;
      this.frostPuffs.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 16,
        vx: Math.cos(angle) * speed * 0.75,
        vy: Math.sin(angle) * speed - 65,
        radius: 2 + Math.random() * 3.2,
        life: 0.65 + Math.random() * 0.55,
        maxLife: 1.2,
        tint: i % 3 === 0 ? 'gold' : 'cyan',
      });
    }
  }

  setDifficulty(difficultyId) {
    if (!DIFFICULTY_PRESETS[difficultyId]) return;
    this.difficulty = difficultyId;
    saveDifficulty(difficultyId);
    if (this.mode === GAME_STATES.MENU) {
      this.loadLevel(this.levelIndex);
    }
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
    this.audioModalOpen = false;
    this.achievementsModalOpen = false;
    this.resetConfirmModalOpen = false;
    this.loadLevel(levelIndex);
    this.mode = GAME_STATES.PLAYING;
  }

  /**
   * Restarts the active sector immediately.
   */
  restartLevel() {
    this.controlsModalOpen = false;
    this.audioModalOpen = false;
    this.achievementsModalOpen = false;
    this.resetConfirmModalOpen = false;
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
    this.audioModalOpen = false;
    this.achievementsModalOpen = false;
    this.resetConfirmModalOpen = false;
    this.loadLevel(0);
    this.mode = GAME_STATES.MENU;
  }

  /**
   * Clears campaign unlocks, best records, and achievements while preserving audio/accessibility settings.
   */
  resetCampaign() {
    this.unlockedLevel = 1;
    this.completedLevels = {};
    this.lastVictoryScore = 0;
    this.newlyUnlockedLevel = null;
    this.newlyUnlockedAchievements = [];
    saveCampaignProgress(this.unlockedLevel, this.completedLevels);
    this.achievements.reset();
    this.resetConfirmModalOpen = false;
    this.loadLevel(0);
    this.mode = GAME_STATES.MENU;
  }

  setMode(nextMode) {
    this.mode = nextMode;
  }

  hasNextLevel() {
    return this.levelIndex < LEVELS.length - 1;
  }

  isLevelUnlocked(levelIndex) {
    return levelIndex + 1 <= this.unlockedLevel;
  }

  getCurrentTutorialStep() {
    if (!this.tutorial.enabled || this.tutorial.dismissed) return null;
    const steps = this.level?.tutorialSteps || [];
    if (this.tutorial.stepIndex >= steps.length) return null;
    return steps[this.tutorial.stepIndex];
  }

  advanceTutorialStep() {
    const steps = this.level?.tutorialSteps || [];
    if (this.tutorial.stepIndex < steps.length - 1) {
      this.tutorial.stepIndex += 1;
      this.tutorial.stepElapsed = 0;
    } else {
      this.tutorial.dismissed = true;
    }
  }

  dismissTutorial() {
    this.tutorial.dismissed = true;
  }

  replayTutorial() {
    this.startGame(0);
  }

  getLevelRecord(levelId) {
    return this.completedLevels[String(levelId)] || null;
  }

  getCampaignSummary() {
    let clearedCount = 0;
    let totalScore = 0;
    for (const lvl of LEVELS) {
      const rec = this.completedLevels[String(lvl.id)];
      if (rec && rec.completions > 0) {
        clearedCount += 1;
        totalScore += rec.bestScore || 0;
      }
    }
    return {
      clearedCount,
      totalLevels: LEVELS.length,
      totalScore,
      unlockedLevel: this.unlockedLevel,
    };
  }

  /**
   * Computes live objective checkpoints and completion status for the active level.
   */
  getCheckpoints() {
    const levelId = this.level?.id || 1;
    const p = this.player;
    const plats = this.tiltingPlatforms;
    const gyros = this.gyroscopes;

    let raw = [];
    if (levelId === 1) {
      raw = [
        { label: 'Gimbal Lock', done: Boolean(plats[0]?.isSafeToCross) },
        { label: 'Checkpoint', done: Boolean(this.checkpoints[0]?.activated) },
        { label: 'Beacon', done: this.mode === GAME_STATES.VICTORY },
      ];
    } else if (levelId === 2) {
      raw = [
        { label: 'Lane 01', done: Boolean(this.checkpoints[0]?.activated || plats[0]?.crossed) },
        { label: 'Summit CP', done: Boolean(this.checkpoints[1]?.activated) },
        { label: 'Lane 02', done: Boolean(plats[1]?.crossed || p.x >= 1055) },
        { label: 'Exit', done: this.mode === GAME_STATES.VICTORY },
      ];
    } else {
      const milestones = [];
      plats.forEach((pl, idx) => {
        milestones.push({
          x: pl.x,
          label: pl.laneLabel || `Span 0${idx + 1}`,
          done: Boolean(pl.crossed || p.x >= pl.x + pl.width),
        });
      });
      this.checkpoints.forEach((cp, idx) => {
        milestones.push({
          x: cp.x,
          label: `CP 0${idx + 1}`,
          done: Boolean(cp.activated),
        });
      });
      milestones.sort((a, b) => a.x - b.x);
      raw = [
        ...milestones.map(({ label, done }) => ({ label, done })),
        { label: 'Beacon', done: this.mode === GAME_STATES.VICTORY },
      ];
    }

    let foundActive = false;
    const items = raw.map((cp) => {
      if (!cp.done && !foundActive) {
        foundActive = true;
        return { ...cp, status: 'active' };
      }
      return { ...cp, status: cp.done ? 'done' : 'pending' };
    });

    const doneCount = items.filter((c) => c.status === 'done').length;
    const completionStatus =
      this.mode === GAME_STATES.VICTORY
        ? 'CLEARED'
        : this.mode === GAME_STATES.FAILURE
          ? 'FAILED'
          : doneCount === items.length - 1
            ? 'BEACON READY'
            : `${doneCount}/${items.length} DONE`;

    return { items, doneCount, total: items.length, completionStatus };
  }

  /**
   * Activates a checkpoint once and snapshots player respawn + platform/gyro states.
   */
  activateCheckpoint(cp) {
    if (!cp || cp.activated || this.activeCheckpoint?.id === cp.id) {
      return false;
    }

    cp.activated = true;
    cp.activatePulse = 1;

    this.activeCheckpoint = {
      id: cp.id,
      label: cp.label,
      respawnX: cp.respawnX,
      respawnY: cp.respawnY,
      focusGyroIndex: cp.focusGyroIndex ?? this.activeGyroIndex,
      platforms: this.tiltingPlatforms.map((plat) => ({
        id: plat.id,
        angle: plat.angle,
        isSafeToCross: plat.isSafeToCross,
        crossed: plat.crossed,
      })),
      gyroscopes: this.gyroscopes.map((gyro) => ({
        id: gyro.id,
        outerAngle: gyro.outer.angle,
        innerAngle: gyro.inner.angle,
      })),
    };

    if (
      typeof cp.focusGyroIndex === 'number' &&
      cp.focusGyroIndex >= 0 &&
      cp.focusGyroIndex < this.gyroscopes.length
    ) {
      this.activeGyroIndex = cp.focusGyroIndex;
    }

    this.checkpointBanner = { timer: 2.1, label: cp.label };
    this.spawnFrostPuff(cp.x + cp.width * 0.5, cp.y + cp.height * 0.6, 12);
    return true;
  }

  /**
   * Begins a short checkpoint recovery transition instead of restarting the level.
   */
  triggerCheckpointRecovery(reason) {
    if (!this.activeCheckpoint || this.recoveryTransition.active) {
      return false;
    }
    this.runStats.recoveries += 1;
    this.recoveryTransition = {
      active: true,
      restored: false,
      timer: this.recoveryTransition.duration,
      duration: this.recoveryTransition.duration,
      label: this.activeCheckpoint.label,
      reason,
    };
    return true;
  }

  /**
   * Restores player position and saved platform/gyroscope states at the active checkpoint.
   */
  applyCheckpointRestore() {
    const cp = this.activeCheckpoint;
    if (!cp) return;

    this.player.x = cp.respawnX;
    this.player.y = cp.respawnY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.onGround = true;
    this.player.onBridge = false;
    this.player.bridgeId = null;
    this.player.coyoteTimer = GAME_CONFIG.player.coyoteTime;
    this.player.jumpBufferTimer = 0;
    this.player.losingFooting = false;
    this.player.isSliding = false;
    this.player.squashX = 0.88;
    this.player.squashY = 1.14;

    for (const snap of cp.platforms) {
      const plat = this.tiltingPlatforms.find((pl) => pl.id === snap.id);
      if (!plat) continue;
      const safeCap = plat.safeTiltLimitRad * 0.45;
      plat.angle = Math.max(-safeCap, Math.min(safeCap, snap.angle));
      plat.tiltRad = plat.angle;
      plat.angularVelocity = 0;
      plat.angularAcceleration = 0;
      plat.criticalTimer = 0;
      plat.criticalRatio = 0;
      plat.zone = 'safe';
      plat.isSafeToCross = snap.isSafeToCross;
      plat.crossed = snap.crossed;
      plat.joltPulse = 0;
      plat.safeUnlockPulse = 0;
      plat.stabilizePulse = 0;
      plat.blockedWarningTimer = 0;
      plat.warningActive = false;
      plat._smoothedStability = Math.max(82, 100 - Math.abs(plat.angle / plat.criticalTiltLimitRad) * 62);
      plat.stability = plat._smoothedStability;
      plat.stabilityTrend = 0;
    }

    for (const gSnap of cp.gyroscopes) {
      const gyro = this.gyroscopes.find((g) => g.id === gSnap.id);
      if (!gyro) continue;
      gyro.outer.angle = gSnap.outerAngle;
      gyro.inner.angle = gSnap.innerAngle;
      gyro.outer.angularVelocity = 0;
      gyro.inner.angularVelocity = 0;
      gyro._evaluateAlignment(false);
    }

    if (
      typeof cp.focusGyroIndex === 'number' &&
      cp.focusGyroIndex >= 0 &&
      cp.focusGyroIndex < this.gyroscopes.length
    ) {
      this.activeGyroIndex = cp.focusGyroIndex;
    }

    this.environment?.reset();
    for (const plat of this.level.platforms) {
      if (plat.kind === 'breakaway') {
        plat.breakState = 'intact';
        plat.breakTimer = 0;
      }
    }
    this.debrisParticles = [];
    this.tremorActive = false;
    this.joltState.warningActive = false;
    this.joltState.bannerTimer = 0;

    this.spawnFrostPuff(
      this.player.x + this.player.width * 0.5,
      this.player.y + this.player.height,
      14
    );
  }

  completeCurrentLevel() {
    const levelNum = this.level.id;
    const alignedCount = this.gyroscopes.filter((g) => g.isAligned).length;
    const baseScore = 1000 * levelNum;
    const stabilityBonus = Math.round(this.stability * 10);
    const timeBonus = Math.max(0, Math.round((90 - this.elapsedTime) * 15));
    const gyroBonus = alignedCount * 250;

    this.lastVictoryScore = baseScore + stabilityBonus + timeBonus + gyroBonus;
    this.newlyUnlockedLevel = null;

    const key = String(levelNum);
    const prev = this.completedLevels[key] || {
      bestScore: 0,
      bestTime: null,
      bestStability: 0,
      completions: 0,
    };

    const elapsedRounded = Number(this.elapsedTime.toFixed(1));
    const stabilityPct = Math.round(this.stability);

    this.completedLevels[key] = {
      bestScore: Math.max(prev.bestScore || 0, this.lastVictoryScore),
      bestTime:
        prev.bestTime === null
          ? elapsedRounded
          : Math.min(prev.bestTime, elapsedRounded),
      bestStability: Math.max(prev.bestStability || 0, stabilityPct),
      completions: (prev.completions || 0) + 1,
    };

    if (levelNum >= this.unlockedLevel && levelNum < LEVELS.length) {
      this.unlockedLevel = levelNum + 1;
      this.newlyUnlockedLevel = this.unlockedLevel;
    }

    this.newlyUnlockedAchievements = this.achievements.evaluateLevelCompletion({
      levelId: levelNum,
      elapsedTime: this.elapsedTime,
      stability: this.stability,
      minStability: this.runStats.minStability,
      recoveries: this.runStats.recoveries,
      allGyrosAligned:
        this.gyroscopes.length > 0 && alignedCount === this.gyroscopes.length,
    });

    saveCampaignProgress(this.unlockedLevel, this.completedLevels);
    this.setMode(GAME_STATES.VICTORY);
  }

  spawnFrostPuff(x, y, count = 6) {
    for (let i = 0; i < count; i += 1) {
      if (this.frostPuffs.length >= 90) this.frostPuffs.shift();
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

  spawnFootstepDust(x, y, moveDir = 1, count = 3) {
    for (let i = 0; i < count; i += 1) {
      if (this.frostPuffs.length >= 90) this.frostPuffs.shift();
      this.frostPuffs.push({
        x: x - moveDir * (4 + Math.random() * 6),
        y: y - Math.random() * 3,
        vx: -moveDir * (22 + Math.random() * 36),
        vy: -10 - Math.random() * 26,
        radius: 1.4 + Math.random() * 2.1,
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
      });
    }
  }

  spawnCorniceDebris(cornice, count = 12, impactY = 540, trickle = false) {
    const maxCap = GAME_CONFIG.environment.maxDebrisParticles || 130;
    const lipX =
      cornice.side === 'left'
        ? cornice.x + cornice.width * 0.65
        : cornice.x - cornice.width * 0.65;
    const inwardDir = cornice.side === 'left' ? 1 : -1;

    for (let i = 0; i < count; i += 1) {
      if (this.debrisParticles.length >= maxCap) {
        this.debrisParticles.shift();
      }
      const isShard = !trickle && Math.random() < 0.45;
      this.debrisParticles.push({
        x: lipX + (Math.random() - 0.5) * 18,
        y: cornice.y + cornice.height * 0.6 + (Math.random() - 0.5) * 6,
        vx: trickle
          ? (Math.random() - 0.5) * 28
          : inwardDir * (35 + Math.random() * 85),
        vy: trickle ? 10 + Math.random() * 25 : 25 + Math.random() * 65,
        size: trickle ? 1.8 + Math.random() * 1.6 : isShard ? 3.5 + Math.random() * 4 : 3 + Math.random() * 3.5,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 10,
        kind: isShard ? 'shard' : 'snowball',
        impactY,
        bounced: false,
        life: trickle ? 0.65 + Math.random() * 0.35 : 1.15 + Math.random() * 0.45,
        maxLife: trickle ? 1.0 : 1.6,
      });
    }
  }
}
