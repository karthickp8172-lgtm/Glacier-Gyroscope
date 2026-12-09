import { ACHIEVEMENTS, MASTERY_RANKS } from './config.js';

const ACHIEVEMENTS_STORAGE_KEY = 'glacier_gyroscope_achievements_v1';

const TARGET_TIME_BY_LEVEL = Object.freeze({
  1: 32.0,
  2: 55.0,
  3: 52.0,
  4: 58.0,
  5: 62.0,
  6: 68.0,
  7: 78.0,
});

function loadAchievementStorage() {
  const unlocked = {};
  try {
    const raw = window.localStorage?.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.unlocked && typeof parsed.unlocked === 'object') {
        for (const def of ACHIEVEMENTS) {
          const entry = parsed.unlocked[def.id];
          if (entry && typeof entry === 'object') {
            unlocked[def.id] = {
              unlockedAt: Number(entry.unlockedAt) || Date.now(),
              levelId: Number.isFinite(Number(entry.levelId)) ? Number(entry.levelId) : null,
              rewardPts: def.rewardPts,
            };
          }
        }
      }
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return unlocked;
}

function saveAchievementStorage(unlocked, totalRewardPoints) {
  try {
    window.localStorage?.setItem(
      ACHIEVEMENTS_STORAGE_KEY,
      JSON.stringify({
        unlocked,
        totalRewardPoints,
      })
    );
  } catch {
    // Ignore storage errors in restricted environments
  }
}

/**
 * Manages unlockable milestones, mastery rewards, localStorage persistence,
 * duplicate reward prevention, and queued toast notifications.
 */
export class AchievementSystem {
  constructor() {
    this.unlocked = loadAchievementStorage();
    this.totalRewardPoints = this._computeTotalRewardPoints();
    this.toastQueue = [];
    this.activeToast = null;
    this.toastTimer = 0;
    this.toastDuration = 3.6;
    this.toastGapTimer = 0;
    this.justShownToast = false;
  }

  _computeTotalRewardPoints() {
    let total = 0;
    for (const def of ACHIEVEMENTS) {
      if (this.unlocked[def.id]) {
        total += def.rewardPts;
      }
    }
    return total;
  }

  isUnlocked(id) {
    return Boolean(this.unlocked[id]);
  }

  /**
   * Unlocks an achievement once and awards its reward points without duplication.
   * Returns the unlocked achievement metadata if newly unlocked, or null otherwise.
   */
  unlock(id, meta = {}) {
    if (this.isUnlocked(id)) {
      return null;
    }
    const def = ACHIEVEMENTS.find((item) => item.id === id);
    if (!def) {
      return null;
    }

    this.unlocked[id] = {
      unlockedAt: Date.now(),
      levelId: meta.levelId ?? null,
      rewardPts: def.rewardPts,
    };
    this.totalRewardPoints = this._computeTotalRewardPoints();
    saveAchievementStorage(this.unlocked, this.totalRewardPoints);

    const payload = {
      ...def,
      levelId: meta.levelId ?? null,
    };
    this.toastQueue.push(payload);
    return payload;
  }

  /**
   * Evaluates end-of-level completion milestones and returns newly unlocked achievements.
   */
  evaluateLevelCompletion({
    levelId,
    elapsedTime,
    stability,
    minStability,
    recoveries,
    allGyrosAligned,
  }) {
    const newlyUnlocked = [];
    const tryUnlock = (id) => {
      const result = this.unlock(id, { levelId });
      if (result) {
        newlyUnlocked.push(result);
      }
    };

    if (levelId === 1) {
      tryUnlock('level1_clear');
    }
    if (levelId === 2) {
      tryUnlock('level2_clear');
    }
    if (recoveries === 0) {
      tryUnlock('no_fall_run');
    }
    if (minStability >= 55 && stability >= 80) {
      tryUnlock('high_stability_run');
    }
    const targetSec = TARGET_TIME_BY_LEVEL[levelId] ?? 60.0;
    if (elapsedTime <= targetSec) {
      tryUnlock('target_time_run');
    }
    if (allGyrosAligned) {
      tryUnlock('perfect_alignment');
    }
    if (levelId === 7) {
      tryUnlock('summit_master');
    }

    return newlyUnlocked;
  }

  /**
   * Advances queued achievement toast display timers.
   * Sets justShownToast = true on the frame a new toast becomes active so audio can chime.
   */
  update(dt) {
    this.justShownToast = false;
    if (this.activeToast) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.activeToast = null;
        this.toastTimer = 0;
        this.toastGapTimer = 0.28;
      }
    } else if (this.toastGapTimer > 0) {
      this.toastGapTimer = Math.max(0, this.toastGapTimer - dt);
    }

    if (!this.activeToast && this.toastGapTimer <= 0 && this.toastQueue.length > 0) {
      this.activeToast = this.toastQueue.shift();
      this.toastTimer = this.toastDuration;
      this.justShownToast = true;
    }
  }

  getRank() {
    let rank = MASTERY_RANKS[0].title;
    for (const tier of MASTERY_RANKS) {
      if (this.totalRewardPoints >= tier.minPts) {
        rank = tier.title;
      }
    }
    return rank;
  }

  reset() {
    this.unlocked = {};
    this.totalRewardPoints = 0;
    this.toastQueue = [];
    this.activeToast = null;
    this.toastTimer = 0;
    this.toastGapTimer = 0;
    this.justShownToast = false;
    saveAchievementStorage({}, 0);
  }

  getSummary() {
    const unlockedCount = Object.keys(this.unlocked).length;
    const totalCount = ACHIEVEMENTS.length;
    const maxPoints = ACHIEVEMENTS.reduce((sum, item) => sum + item.rewardPts, 0);
    return {
      unlockedCount,
      totalCount,
      totalRewardPoints: this.totalRewardPoints,
      maxPoints,
      rank: this.getRank(),
      items: ACHIEVEMENTS.map((def) => ({
        ...def,
        unlocked: Boolean(this.unlocked[def.id]),
        record: this.unlocked[def.id] || null,
      })),
    };
  }
}
