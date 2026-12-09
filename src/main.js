import { AudioSystem } from './audio.js';
import { DIFFICULTY_PRESETS, GAME_STATES, LEVELS, SHAKE_PRESETS } from './config.js';
import { GameEngine } from './game.js';
import { InputManager } from './input.js';
import { Renderer } from './renderer.js';
import { GameState } from './state.js';

function getElements() {
  return {
    stageWrapper: document.getElementById('stage-wrapper'),
    canvas: document.getElementById('game-canvas'),
    hud: document.getElementById('hud'),
    hudLevel: document.getElementById('hud-level'),
    hudTimer: document.getElementById('hud-timer'),
    hudCompletionStatus: document.getElementById('hud-completion-status'),
    hudSpotlightStatus: document.getElementById('hud-spotlight-status'),
    hudObjective: document.getElementById('hud-objective'),
    hudCheckpoints: document.getElementById('hud-checkpoints'),
    hudEnvCard: document.getElementById('hud-env-card'),
    hudEnvBadge: document.getElementById('hud-env-badge'),
    hudEnvReadout: document.getElementById('hud-env-readout'),
    hudGyroLabel: document.getElementById('hud-gyro-label'),
    hudGyroStatus: document.getElementById('hud-gyro-status'),
    hudGyroOuter: document.getElementById('hud-gyro-outer'),
    hudGyroInner: document.getElementById('hud-gyro-inner'),
    hudGyroSyncBar: document.getElementById('hud-gyro-sync-bar'),
    hudStabilityTrend: document.getElementById('hud-stability-trend'),
    hudStabilityValue: document.getElementById('hud-stability-value'),
    hudStabilityBar: document.getElementById('hud-stability-bar'),
    hudLanesStrip: document.getElementById('hud-lanes-strip'),
    hudStabilityTrack: document.querySelector('.stability-track'),

    menuOverlay: document.getElementById('menu-overlay'),
    campaignSummary: document.getElementById('campaign-summary'),
    difficultyDesc: document.getElementById('difficulty-desc'),
    difficultyButtons: [
      document.getElementById('btn-diff-relaxed'),
      document.getElementById('btn-diff-standard'),
      document.getElementById('btn-diff-alpine'),
    ],
    controlsPanel: document.getElementById('controls-panel'),
    btnStart: document.getElementById('btn-start'),
    btnReplayTutorial: document.getElementById('btn-replay-tutorial'),
    btnControlsToggle: document.getElementById('btn-controls-toggle'),
    btnMenuAudio: document.getElementById('btn-menu-audio'),
    btnMenuAchievements: document.getElementById('btn-menu-achievements'),
    btnResetCampaign: document.getElementById('btn-reset-campaign'),
    levelButtons: [
      document.getElementById('btn-level-0'),
      document.getElementById('btn-level-1'),
      document.getElementById('btn-level-2'),
      document.getElementById('btn-level-3'),
      document.getElementById('btn-level-4'),
      document.getElementById('btn-level-5'),
      document.getElementById('btn-level-6'),
    ],

    tutorialPanel: document.getElementById('tutorial-panel'),
    tutorialBadge: document.getElementById('tutorial-badge'),
    tutorialTitle: document.getElementById('tutorial-title'),
    tutorialBody: document.getElementById('tutorial-body'),
    btnTutorialNext: document.getElementById('btn-tutorial-next'),
    btnTutorialSkip: document.getElementById('btn-tutorial-skip'),

    achievementToast: document.getElementById('achievement-toast'),
    achievementToastIcon: document.getElementById('achievement-toast-icon'),
    achievementToastReward: document.getElementById('achievement-toast-reward'),
    achievementToastTitle: document.getElementById('achievement-toast-title'),
    achievementToastDesc: document.getElementById('achievement-toast-desc'),

    pauseOverlay: document.getElementById('pause-overlay'),
    pauseSectorLabel: document.getElementById('pause-sector-label'),
    btnResume: document.getElementById('btn-resume'),
    btnPauseRestart: document.getElementById('btn-pause-restart'),
    btnPauseTutorial: document.getElementById('btn-pause-tutorial'),
    btnPauseAudio: document.getElementById('btn-pause-audio'),
    btnPauseControls: document.getElementById('btn-pause-controls'),
    btnPauseMenu: document.getElementById('btn-pause-menu'),

    victoryOverlay: document.getElementById('victory-overlay'),
    victoryCard: document.getElementById('victory-card'),
    victoryEyebrow: document.getElementById('victory-eyebrow'),
    victoryTitle: document.getElementById('victory-title'),
    victorySummary: document.getElementById('victory-summary'),
    victoryUnlockBanner: document.getElementById('victory-unlock-banner'),
    victoryCampaign: document.getElementById('victory-campaign'),
    victoryMasteryLine: document.getElementById('victory-mastery-line'),
    victoryAchievementsBanner: document.getElementById('victory-achievements-banner'),
    victoryScore: document.getElementById('victory-score'),
    victoryStability: document.getElementById('victory-stability'),
    victoryTime: document.getElementById('victory-time'),
    btnNextLevel: document.getElementById('btn-next-level'),
    btnVictoryRestart: document.getElementById('btn-victory-restart'),
    btnVictoryMenu: document.getElementById('btn-victory-menu'),

    failureOverlay: document.getElementById('failure-overlay'),
    failureReason: document.getElementById('failure-reason'),
    failureTip: document.getElementById('failure-tip'),
    btnFailureRestart: document.getElementById('btn-failure-restart'),
    btnFailureMenu: document.getElementById('btn-failure-menu'),

    quickControlsOverlay: document.getElementById('quick-controls-overlay'),
    btnCloseQuickControls: document.getElementById('btn-close-quick-controls'),

    audioOverlay: document.getElementById('audio-overlay'),
    sliderMasterVol: document.getElementById('slider-master-vol'),
    valMasterVol: document.getElementById('val-master-vol'),
    sliderSfxVol: document.getElementById('slider-sfx-vol'),
    valSfxVol: document.getElementById('val-sfx-vol'),
    sliderControlSens: document.getElementById('slider-control-sens'),
    valControlSens: document.getElementById('val-control-sens'),
    valShakeMode: document.getElementById('val-shake-mode'),
    shakeButtons: [
      document.getElementById('btn-shake-off'),
      document.getElementById('btn-shake-reduced'),
      document.getElementById('btn-shake-full'),
    ],
    btnReducedMotion: document.getElementById('btn-reduced-motion'),
    btnAudioMute: document.getElementById('btn-audio-mute'),
    btnCloseAudio: document.getElementById('btn-close-audio'),

    achievementsOverlay: document.getElementById('achievements-overlay'),
    achTotalUnlocked: document.getElementById('ach-total-unlocked'),
    achTotalPoints: document.getElementById('ach-total-points'),
    achMasteryRank: document.getElementById('ach-mastery-rank'),
    achievementsList: document.getElementById('achievements-list'),
    btnCloseAchievements: document.getElementById('btn-close-achievements'),

    resetConfirmOverlay: document.getElementById('reset-confirm-overlay'),
    btnCancelReset: document.getElementById('btn-cancel-reset'),
    btnConfirmReset: document.getElementById('btn-confirm-reset'),

    btnHudMute: document.getElementById('btn-hud-mute'),
    btnHudAudio: document.getElementById('btn-hud-audio'),
    btnHudControls: document.getElementById('btn-hud-controls'),
    btnHudRestart: document.getElementById('btn-hud-restart'),
    btnHudPause: document.getElementById('btn-hud-pause'),
  };
}

function createUiController(els, state, audio) {
  let lastMode = null;
  let lastLevelCode = null;
  let lastElapsedText = null;
  let lastCheckpointsKey = null;
  let lastStabilityPct = null;
  let lastLanesKey = null;
  let lastStabilityTrendKey = null;
  let lastEnvSummaryKey = null;
  let lastVisibilityKey = null;
  let lastGyroSummary = null;
  let lastTutorialKey = null;
  let lastCampaignKey = null;
  let lastDifficultyKey = null;
  let lastAchievementsKey = null;
  let lastToastKey = null;
  let lastAudioKey = null;
  let lastShakeKey = null;
  let lastControlSensKey = null;
  let lastReducedMotionKey = null;
  let lastControlsModal = null;
  let lastAudioModal = null;
  let lastAchievementsModal = null;
  let lastResetModal = null;
  let lastMenuControlsExpanded = null;

  function sync(currentState) {
    const {
      mode,
      level,
      stability,
      controlsModalOpen,
      audioModalOpen,
      achievementsModalOpen,
      resetConfirmModalOpen,
      menuControlsExpanded,
    } = currentState;
    const stabilityPct = Math.round(stability);

    if (
      mode !== lastMode ||
      controlsModalOpen !== lastControlsModal ||
      audioModalOpen !== lastAudioModal ||
      achievementsModalOpen !== lastAchievementsModal ||
      resetConfirmModalOpen !== lastResetModal
    ) {
      const hideMenu =
        mode !== GAME_STATES.MENU ||
        audioModalOpen ||
        achievementsModalOpen ||
        resetConfirmModalOpen;
      const hidePause =
        mode !== GAME_STATES.PAUSED ||
        controlsModalOpen ||
        audioModalOpen ||
        achievementsModalOpen ||
        resetConfirmModalOpen;
      const hideVictory = mode !== GAME_STATES.VICTORY;
      const hideFailure = mode !== GAME_STATES.FAILURE;
      const hideControls = !controlsModalOpen;
      const hideAudio = !audioModalOpen;
      const hideAchievements = !achievementsModalOpen;
      const hideResetConfirm = !resetConfirmModalOpen;

      els.menuOverlay.classList.toggle('hidden', hideMenu);
      els.pauseOverlay.classList.toggle('hidden', hidePause);
      els.victoryOverlay.classList.toggle('hidden', hideVictory);
      els.failureOverlay.classList.toggle('hidden', hideFailure);
      els.quickControlsOverlay.classList.toggle('hidden', hideControls);
      els.audioOverlay.classList.toggle('hidden', hideAudio);
      els.achievementsOverlay.classList.toggle('hidden', hideAchievements);
      els.resetConfirmOverlay.classList.toggle('hidden', hideResetConfirm);

      els.menuOverlay.setAttribute('aria-hidden', String(hideMenu));
      els.pauseOverlay.setAttribute('aria-hidden', String(hidePause));
      els.victoryOverlay.setAttribute('aria-hidden', String(hideVictory));
      els.failureOverlay.setAttribute('aria-hidden', String(hideFailure));
      els.quickControlsOverlay.setAttribute('aria-hidden', String(hideControls));
      els.audioOverlay.setAttribute('aria-hidden', String(hideAudio));
      els.achievementsOverlay.setAttribute('aria-hidden', String(hideAchievements));
      els.resetConfirmOverlay.setAttribute('aria-hidden', String(hideResetConfirm));

      const showHud = mode === GAME_STATES.PLAYING || mode === GAME_STATES.PAUSED;
      els.hud.classList.toggle('hidden', !showHud);
      els.hud.setAttribute('aria-hidden', String(!showHud));

      if (mode === GAME_STATES.PAUSED) {
        els.pauseSectorLabel.textContent = `Sector ${level.code} · ${level.name} (${currentState.elapsedTime.toFixed(1)}s)`;
      }

      if (mode === GAME_STATES.VICTORY) {
        const hasNext = currentState.hasNextLevel();
        const campaign = currentState.getCampaignSummary();
        const ach = currentState.achievements?.getSummary();
        const isCampaignFinal = !hasNext;

        els.victoryCard.classList.toggle('campaign-complete', isCampaignFinal);
        els.victoryEyebrow.textContent = isCampaignFinal
          ? 'Campaign Complete · All Sectors Stabilized'
          : 'Extraction Beacon Reached';
        els.victoryTitle.textContent = isCampaignFinal
          ? 'Glacier Expedition Mastered'
          : 'Level Complete';

        els.btnNextLevel.textContent = hasNext
          ? `Next: Level ${LEVELS[currentState.levelIndex + 1].code}`
          : 'Replay Campaign (Level 01)';
        els.btnVictoryRestart.textContent = `Replay Level ${level.code}`;
        const nextLvlInfo = hasNext ? LEVELS[currentState.levelIndex + 1] : null;
        els.victorySummary.textContent = isCampaignFinal
          ? 'Congratulations! You conquered all 7 alpine expedition sectors from the tutorial shelf to The Frozen Summit.'
          : `Level ${level.code} (${level.name}) complete.${nextLvlInfo ? ` Level ${nextLvlInfo.code}: ${nextLvlInfo.name} awaits!` : ''}`;
        els.victoryScore.textContent = String(currentState.lastVictoryScore);
        els.victoryStability.textContent = `${stabilityPct}%`;
        els.victoryTime.textContent = `${currentState.elapsedTime.toFixed(1)}s`;
        els.victoryCampaign.textContent = `Campaign: ${campaign.clearedCount} / ${campaign.totalLevels} Cleared · Total Score: ${campaign.totalScore}`;

        if (isCampaignFinal && ach) {
          els.victoryMasteryLine.textContent = `Achievements: ${ach.unlockedCount} / ${ach.totalCount} · Mastery Rewards: +${ach.totalRewardPoints} pts (${ach.rank})`;
          els.victoryMasteryLine.classList.remove('hidden');
        } else {
          els.victoryMasteryLine.classList.add('hidden');
        }

        if (currentState.newlyUnlockedLevel) {
          const nextLvl = LEVELS[currentState.newlyUnlockedLevel - 1];
          els.victoryUnlockBanner.textContent = `Level ${nextLvl.code} Unlocked: ${nextLvl.name}`;
          els.victoryUnlockBanner.classList.remove('hidden');
        } else {
          els.victoryUnlockBanner.classList.add('hidden');
        }

        const earnedList = currentState.newlyUnlockedAchievements || [];
        els.victoryAchievementsBanner.innerHTML = '';
        if (earnedList.length > 0) {
          for (const ach of earnedList) {
            const pill = document.createElement('span');
            pill.className = 'victory-ach-pill';
            pill.textContent = `${ach.icon} ${ach.title} (+${ach.rewardPts} pts)`;
            els.victoryAchievementsBanner.appendChild(pill);
          }
          els.victoryAchievementsBanner.classList.remove('hidden');
        } else {
          els.victoryAchievementsBanner.classList.add('hidden');
        }
      }

      if (mode === GAME_STATES.FAILURE) {
        els.failureReason.textContent =
          currentState.failureReason || 'Traversal failed.';
        els.failureTip.textContent =
          currentState.failureTip ||
          'Align both gimbal rings with Q/E and Z/C to stabilize bridges before crossing.';
      }

      const prevAudioModal = lastAudioModal;
      const prevAchievementsModal = lastAchievementsModal;
      const prevResetModal = lastResetModal;
      lastMode = mode;
      lastControlsModal = controlsModalOpen;
      lastAudioModal = audioModalOpen;
      lastAchievementsModal = achievementsModalOpen;
      lastResetModal = resetConfirmModalOpen;

      // Move keyboard focus cleanly when dialogs or game-state overlays open
      if (resetConfirmModalOpen) {
        els.btnCancelReset?.focus({ preventScroll: true });
      } else if (achievementsModalOpen) {
        els.btnCloseAchievements?.focus({ preventScroll: true });
      } else if (audioModalOpen) {
        els.btnCloseAudio?.focus({ preventScroll: true });
      } else if (controlsModalOpen) {
        els.btnCloseQuickControls?.focus({ preventScroll: true });
      } else if (mode === GAME_STATES.PAUSED) {
        els.btnResume?.focus({ preventScroll: true });
      } else if (
        mode === GAME_STATES.MENU &&
        (prevAudioModal || prevAchievementsModal || prevResetModal)
      ) {
        (prevResetModal
          ? els.btnResetCampaign
          : prevAchievementsModal
            ? els.btnMenuAchievements
            : els.btnMenuAudio
        )?.focus({
          preventScroll: true,
        });
      } else if (mode === GAME_STATES.VICTORY) {
        els.btnNextLevel?.focus({ preventScroll: true });
      } else if (mode === GAME_STATES.FAILURE) {
        els.btnFailureRestart?.focus({ preventScroll: true });
      } else if (mode === GAME_STATES.PLAYING) {
        if (document.activeElement && document.activeElement !== document.body) {
          document.activeElement.blur();
        }
      }
    }

    if (menuControlsExpanded !== lastMenuControlsExpanded) {
      els.controlsPanel.classList.toggle('hidden', !menuControlsExpanded);
      els.btnControlsToggle.setAttribute('aria-expanded', String(menuControlsExpanded));
      lastMenuControlsExpanded = menuControlsExpanded;
    }

    if (level.code !== lastLevelCode) {
      els.hudLevel.textContent = `${level.code} · ${level.name}`;
      els.hudObjective.textContent = level.objective;
      lastLevelCode = level.code;
    }

    const elapsedText = `${currentState.elapsedTime.toFixed(1)}s`;
    if (elapsedText !== lastElapsedText) {
      els.hudTimer.textContent = elapsedText;
      lastElapsedText = elapsedText;
    }

    const cpState = currentState.getCheckpoints();
    const cpKey = `${cpState.completionStatus}|${cpState.items.map((c) => `${c.label}:${c.status}`).join(',')}`;
    if (cpKey !== lastCheckpointsKey) {
      els.hudCompletionStatus.textContent = cpState.completionStatus;
      els.hudCompletionStatus.classList.toggle(
        'ready',
        cpState.completionStatus === 'BEACON READY' ||
          cpState.completionStatus === 'CLEARED'
      );

      els.hudCheckpoints.innerHTML = '';
      for (const item of cpState.items) {
        const pill = document.createElement('span');
        pill.className = `cp-pill ${item.status}`;
        pill.textContent = item.status === 'done' ? `✓ ${item.label}` : item.label;
        els.hudCheckpoints.appendChild(pill);
      }
      lastCheckpointsKey = cpKey;
    }

    if (stabilityPct !== lastStabilityPct) {
      els.hudStabilityValue.textContent = `${stabilityPct}%`;
      els.hudStabilityBar.style.width = `${stabilityPct}%`;
      els.hudStabilityTrack.setAttribute('aria-valuenow', String(stabilityPct));

      els.hudStabilityBar.classList.toggle('warn', stabilityPct <= 60 && stabilityPct > 30);
      els.hudStabilityBar.classList.toggle('critical', stabilityPct <= 30);
      lastStabilityPct = stabilityPct;
    }

    if (currentState.tiltingPlatforms.length > 1) {
      const lanesKey = currentState.tiltingPlatforms
        .map((plat, i) => `L${i + 1}:${Math.round(plat.stability)}:${plat.zone}:${plat.crossed ? 1 : 0}`)
        .join('|');
      if (lanesKey !== lastLanesKey) {
        els.hudLanesStrip.classList.remove('hidden');
        els.hudLanesStrip.innerHTML = '';
        currentState.tiltingPlatforms.forEach((plat, i) => {
          const chip = document.createElement('span');
          const zoneCls =
            plat.zone === 'critical'
              ? ' critical'
              : plat.zone === 'warning'
                ? ' warn'
                : '';
          chip.className = `lane-chip${zoneCls}`;
          chip.textContent = `L${i + 1} ${Math.round(plat.stability)}%${plat.crossed ? ' ✓' : ''}`;
          els.hudLanesStrip.appendChild(chip);
        });
        lastLanesKey = lanesKey;
      }
    } else if (lastLanesKey !== 'single') {
      els.hudLanesStrip.classList.add('hidden');
      els.hudLanesStrip.innerHTML = '';
      lastLanesKey = 'single';
    }

    const envSummary = currentState.environment
      ? currentState.environment.getSummary()
      : null;
    const hasCriticalBridge = currentState.tiltingPlatforms.some(
      (plat) => plat.zone === 'critical'
    );
    let trendLabel = 'STEADY';
    let trendClass = '';
    if (hasCriticalBridge) {
      trendLabel = 'CRITICAL';
      trendClass = 'critical';
    } else if (currentState.joltState.bannerTimer > 0.25) {
      trendLabel = 'JOLT HIT';
      trendClass = 'jolt';
    } else if (envSummary?.cornicePhase === 'shearing') {
      trendLabel = 'SHEAR HIT';
      trendClass = 'jolt';
    } else if (currentState.joltState.warningActive) {
      trendLabel = 'JOLT SOON';
      trendClass = 'jolt';
    } else if (envSummary?.cornicePhase === 'warning') {
      trendLabel = 'SHEAR WARN';
      trendClass = 'jolt';
    } else if (currentState.stabilityTrend > 0) {
      trendLabel = '▲ RISING';
      trendClass = 'improving';
    } else if (currentState.stabilityTrend < 0) {
      trendLabel = '▼ DROPPING';
      trendClass = 'deteriorating';
    }

    const trendKey = `${trendLabel}|${trendClass}`;
    if (trendKey !== lastStabilityTrendKey) {
      els.hudStabilityTrend.textContent = trendLabel;
      els.hudStabilityTrend.className = trendClass
        ? `stability-trend ${trendClass}`
        : 'stability-trend';
      lastStabilityTrendKey = trendKey;
    }

    const activeGyro = currentState.getActiveGyroscope();
    if (activeGyro) {
      const tel = activeGyro.getTelemetry();
      const fmt = (n) => `${n >= 0 ? '+' : ''}${n}°`;
      const statusText = tel.isAligned ? 'LOCKED' : `SYNC ${tel.coordinationPct}%`;
      const outerText = `OUT ${fmt(tel.outerErrDeg)}`;
      const innerText = `IN ${fmt(tel.innerErrDeg)}`;
      const summary = `${activeGyro.label}|${statusText}|${outerText}|${innerText}|${tel.outerAligned}|${tel.innerAligned}|${tel.coordinationPct}`;

      if (summary !== lastGyroSummary) {
        els.hudGyroLabel.textContent = activeGyro.label;
        els.hudGyroStatus.textContent = statusText;
        els.hudGyroStatus.classList.toggle('locked', tel.isAligned);

        els.hudGyroOuter.textContent = outerText;
        els.hudGyroOuter.classList.toggle('aligned', tel.outerAligned);

        els.hudGyroInner.textContent = innerText;
        els.hudGyroInner.classList.toggle('aligned', tel.innerAligned);

        els.hudGyroSyncBar.style.width = `${tel.coordinationPct}%`;
        els.hudGyroSyncBar.classList.toggle('locked', tel.isAligned);
        lastGyroSummary = summary;
      }
    }

    if (currentState.environment) {
      const env = currentState.environment.getSummary();
      const envKey = `${env.statusKind}|${env.statusLabel}|${env.readoutText}`;
      if (envKey !== lastEnvSummaryKey) {
        els.hudEnvBadge.textContent = env.statusLabel;
        els.hudEnvBadge.className = `env-badge ${env.statusKind}`;
        els.hudEnvReadout.textContent = env.readoutText;
        els.hudEnvCard.classList.toggle(
          'alert-warn',
          env.statusKind === 'jolt-warning'
        );
        els.hudEnvCard.classList.toggle(
          'alert-danger',
          env.statusKind === 'jolt-active'
        );
        lastEnvSummaryKey = envKey;
      }
    }

    if (currentState.spotlight && typeof currentState.spotlight.getSummary === 'function') {
      const vis = currentState.spotlight.getSummary(
        currentState.level.goal,
        currentState.gyroscopes
      );
      const visLabel = vis.goalIlluminated
        ? `${vis.label} · BEACON LIT`
        : `${vis.label} · BEACON DARK`;
      const visClass = vis.goalIlluminated ? 'vis-badge lit' : 'vis-badge dark';
      const visKey = `${visLabel}|${visClass}`;
      if (visKey !== lastVisibilityKey) {
        els.hudSpotlightStatus.textContent = visLabel;
        els.hudSpotlightStatus.className = visClass;
        lastVisibilityKey = visKey;
      }
    }

    const tutStep =
      mode === GAME_STATES.PLAYING && !controlsModalOpen
        ? currentState.getCurrentTutorialStep()
        : null;
    const tutKey = tutStep ? `${tutStep.id}|${tutStep.badge}` : 'hidden';
    if (tutKey !== lastTutorialKey) {
      els.tutorialPanel.classList.toggle('hidden', !tutStep);
      if (tutStep) {
        els.tutorialBadge.textContent = tutStep.badge;
        els.tutorialTitle.textContent = tutStep.title;
        els.tutorialBody.textContent = tutStep.body;
        els.btnTutorialNext.textContent =
          currentState.tutorial.stepIndex >=
          (currentState.level.tutorialSteps?.length || 1) - 1
            ? 'Done'
            : 'Next';
      }
      lastTutorialKey = tutKey;
    }

    const campaign = currentState.getCampaignSummary();
    const achSummary = currentState.achievements?.getSummary();
    const campaignKey = `${campaign.unlockedLevel}|${campaign.clearedCount}|${campaign.totalScore}|${achSummary?.unlockedCount || 0}|${achSummary?.totalRewardPoints || 0}|${JSON.stringify(currentState.completedLevels)}`;
    if (campaignKey !== lastCampaignKey) {
      const masterySuffix =
        achSummary && achSummary.totalRewardPoints > 0
          ? ` · Mastery: +${achSummary.totalRewardPoints} pts (${achSummary.rank})`
          : '';
      els.campaignSummary.textContent = `Campaign Progress: ${campaign.clearedCount} / ${campaign.totalLevels} Sectors Cleared · Total Score: ${campaign.totalScore}${masterySuffix}`;
      const nextCode = String(
        Math.min(campaign.unlockedLevel, LEVELS.length)
      ).padStart(2, '0');
      els.btnStart.textContent =
        campaign.clearedCount >= campaign.totalLevels
          ? 'Play Campaign'
          : campaign.unlockedLevel > 1
            ? `Continue (Level ${nextCode})`
            : 'Start Game';

      els.levelButtons.forEach((btn, idx) => {
        if (!btn) return;
        const lvl = LEVELS[idx];
        const unlocked = currentState.isLevelUnlocked(idx);
        const rec = currentState.getLevelRecord(lvl.id);
        btn.disabled = !unlocked;
        btn.classList.toggle('unlocked', unlocked);
        btn.classList.toggle('locked', !unlocked);

        const codeSpan = btn.querySelector('.level-pill-code');
        const metaSpan = btn.querySelector('.level-pill-meta');
        if (codeSpan) {
          codeSpan.textContent = !unlocked
            ? `LEVEL ${lvl.code} · LOCKED`
            : rec
              ? `LEVEL ${lvl.code} · CLEARED`
              : lvl.isTutorial
                ? `LEVEL ${lvl.code} · TUTORIAL`
                : `LEVEL ${lvl.code} · READY`;
        }
        if (metaSpan) {
          metaSpan.textContent = !unlocked
            ? `Clear Level 0${lvl.id - 1} to unlock`
            : rec
              ? `Best ${rec.bestScore} · ${rec.bestTime}s`
              : 'Available';
        }
      });
      lastCampaignKey = campaignKey;
    }

    if (achSummary) {
      const achKey = `${achSummary.unlockedCount}|${achSummary.totalRewardPoints}|${achievementsModalOpen}`;
      if (achKey !== lastAchievementsKey) {
        els.btnMenuAchievements.textContent = `Achievements (${achSummary.unlockedCount}/${achSummary.totalCount})`;
        els.achTotalUnlocked.textContent = `${achSummary.unlockedCount} / ${achSummary.totalCount}`;
        els.achTotalPoints.textContent = String(achSummary.totalRewardPoints);
        els.achMasteryRank.textContent = achSummary.rank;

        if (achievementsModalOpen) {
          els.achievementsList.innerHTML = '';
          for (const item of achSummary.items) {
            const card = document.createElement('div');
            card.className = `ach-card ${item.unlocked ? 'unlocked' : 'locked'}`;
            card.setAttribute('role', 'listitem');

            const iconEl = document.createElement('div');
            iconEl.className = 'ach-card-icon';
            iconEl.textContent = item.unlocked ? item.icon : '🔒';

            const contentEl = document.createElement('div');
            contentEl.className = 'ach-card-content';

            const topEl = document.createElement('div');
            topEl.className = 'ach-card-top';

            const titleEl = document.createElement('span');
            titleEl.className = 'ach-card-title';
            titleEl.textContent = item.title;

            const statusEl = document.createElement('span');
            statusEl.className = 'ach-status-badge';
            statusEl.textContent = item.unlocked ? 'UNLOCKED' : 'LOCKED';

            topEl.appendChild(titleEl);
            topEl.appendChild(statusEl);

            const descEl = document.createElement('div');
            descEl.className = 'ach-card-desc';
            descEl.textContent = item.description;

            const rewardEl = document.createElement('div');
            rewardEl.className = 'ach-card-reward';
            rewardEl.textContent = item.unlocked
              ? `Reward Claimed: +${item.rewardPts} Mastery Pts · Title "${item.rewardBadge}"`
              : `Reward: +${item.rewardPts} Mastery Pts · Title "${item.rewardBadge}"`;

            contentEl.appendChild(topEl);
            contentEl.appendChild(descEl);
            contentEl.appendChild(rewardEl);
            card.appendChild(iconEl);
            card.appendChild(contentEl);
            els.achievementsList.appendChild(card);
          }
        }
        lastAchievementsKey = achKey;
      }
    }

    const activeToast = currentState.achievements?.activeToast || null;
    const toastKey = activeToast ? activeToast.id : 'none';
    if (toastKey !== lastToastKey) {
      if (activeToast) {
        els.achievementToastIcon.textContent = activeToast.icon;
        els.achievementToastReward.textContent = `+${activeToast.rewardPts} PTS`;
        els.achievementToastTitle.textContent = activeToast.title;
        els.achievementToastDesc.textContent = activeToast.description;
        els.achievementToast.classList.remove('hidden');
      } else {
        els.achievementToast.classList.add('hidden');
      }
      lastToastKey = toastKey;
    }

    const diffPreset = currentState.getDifficultyPreset();
    if (diffPreset.id !== lastDifficultyKey) {
      els.difficultyDesc.textContent = diffPreset.description;
      els.difficultyButtons.forEach((btn) => {
        if (!btn) return;
        const active = btn.dataset.difficulty === diffPreset.id;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      lastDifficultyKey = diffPreset.id;
    }

    const aud = audio.getSettings();
    const masterPct = Math.round(aud.masterVolume * 100);
    const sfxPct = Math.round(aud.sfxVolume * 100);
    const audKey = `${masterPct}|${sfxPct}|${aud.muted}`;
    if (audKey !== lastAudioKey) {
      els.sliderMasterVol.value = String(masterPct);
      els.valMasterVol.textContent = `${masterPct}%`;
      els.sliderSfxVol.value = String(sfxPct);
      els.valSfxVol.textContent = `${sfxPct}%`;
      els.btnAudioMute.textContent = aud.muted ? 'Unmute Audio' : 'Mute Audio';
      els.btnHudMute.textContent = aud.muted ? '🔇' : '🔊';
      els.btnHudMute.classList.toggle('muted', aud.muted);
      lastAudioKey = audKey;
    }

    const shakeMode = currentState.visualSettings?.shakeIntensity || 'full';
    if (shakeMode !== lastShakeKey) {
      const shakePreset = SHAKE_PRESETS[shakeMode] || SHAKE_PRESETS.full;
      els.valShakeMode.textContent = shakePreset.label;
      els.shakeButtons.forEach((btn) => {
        if (!btn) return;
        const active = btn.dataset.shake === shakePreset.id;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      lastShakeKey = shakeMode;
    }

    const sensPct = Math.round(
      (typeof currentState.getControlSensitivity === 'function'
        ? currentState.getControlSensitivity()
        : 1) * 100
    );
    if (sensPct !== lastControlSensKey) {
      els.sliderControlSens.value = String(sensPct);
      els.valControlSens.textContent = `${sensPct}%`;
      lastControlSensKey = sensPct;
    }

    const reducedMotion =
      typeof currentState.isReducedMotion === 'function'
        ? currentState.isReducedMotion()
        : false;
    if (reducedMotion !== lastReducedMotionKey) {
      document.body.dataset.reducedMotion = String(reducedMotion);
      els.btnReducedMotion.textContent = reducedMotion
        ? 'Reduced Motion: On'
        : 'Reduced Motion: Off';
      els.btnReducedMotion.setAttribute('aria-pressed', String(reducedMotion));
      lastReducedMotionKey = reducedMotion;
    }
  }

  const unlockAndClick = () => {
    audio.unlock();
    audio.playUiClick();
  };

  // Bind UI button handlers
  els.btnStart.addEventListener('click', () => {
    unlockAndClick();
    const startIdx = Math.min(state.unlockedLevel - 1, LEVELS.length - 1);
    state.startGame(startIdx);
    els.btnStart.blur();
  });

  els.btnReplayTutorial.addEventListener('click', () => {
    unlockAndClick();
    state.replayTutorial();
    els.btnReplayTutorial.blur();
  });

  els.btnMenuAudio.addEventListener('click', () => {
    unlockAndClick();
    state.achievementsModalOpen = false;
    state.resetConfirmModalOpen = false;
    state.audioModalOpen = true;
    els.btnMenuAudio.blur();
  });

  els.btnMenuAchievements.addEventListener('click', () => {
    unlockAndClick();
    state.audioModalOpen = false;
    state.resetConfirmModalOpen = false;
    state.achievementsModalOpen = true;
    els.btnMenuAchievements.blur();
  });

  els.btnResetCampaign.addEventListener('click', () => {
    unlockAndClick();
    state.audioModalOpen = false;
    state.achievementsModalOpen = false;
    state.resetConfirmModalOpen = true;
    els.btnResetCampaign.blur();
  });

  els.btnCancelReset.addEventListener('click', () => {
    unlockAndClick();
    state.resetConfirmModalOpen = false;
  });

  els.btnConfirmReset.addEventListener('click', () => {
    unlockAndClick();
    state.resetCampaign();
    els.btnStart?.focus({ preventScroll: true });
  });

  els.difficultyButtons.forEach((btn) => {
    if (!btn) return;
    btn.addEventListener('click', (e) => {
      unlockAndClick();
      const diffId = btn.dataset.difficulty;
      if (diffId && DIFFICULTY_PRESETS[diffId]) {
        state.setDifficulty(diffId);
      }
      if (e.detail > 0) btn.blur();
    });
  });

  els.levelButtons.forEach((btn, idx) => {
    if (!btn) return;
    btn.addEventListener('click', () => {
      if (state.isLevelUnlocked(idx)) {
        unlockAndClick();
        state.startGame(idx);
        btn.blur();
      }
    });
  });

  els.btnTutorialNext.addEventListener('click', () => {
    state.advanceTutorialStep();
    els.btnTutorialNext.blur();
  });

  els.btnTutorialSkip.addEventListener('click', () => {
    state.dismissTutorial();
    els.btnTutorialSkip.blur();
  });

  els.btnControlsToggle.addEventListener('click', () => {
    state.menuControlsExpanded = !state.menuControlsExpanded;
  });

  els.btnHudPause.addEventListener('click', () => {
    if (state.mode === GAME_STATES.PLAYING) {
      state.setMode(GAME_STATES.PAUSED);
    } else if (state.mode === GAME_STATES.PAUSED) {
      state.setMode(GAME_STATES.PLAYING);
    }
    els.btnHudPause.blur();
  });

  els.btnHudRestart.addEventListener('click', () => {
    state.restartLevel();
    els.btnHudRestart.blur();
  });

  els.btnHudMute.addEventListener('click', () => {
    audio.unlock();
    audio.toggleMute();
    audio.playUiClick();
    els.btnHudMute.blur();
  });

  els.btnHudAudio.addEventListener('click', () => {
    unlockAndClick();
    state.controlsModalOpen = false;
    state.audioModalOpen = true;
    els.btnHudAudio.blur();
  });

  els.btnHudControls.addEventListener('click', () => {
    unlockAndClick();
    state.audioModalOpen = false;
    state.controlsModalOpen = true;
    els.btnHudControls.blur();
  });

  els.btnResume.addEventListener('click', () => {
    unlockAndClick();
    state.setMode(GAME_STATES.PLAYING);
  });

  els.btnPauseRestart.addEventListener('click', () => {
    unlockAndClick();
    state.restartLevel();
  });

  els.btnPauseTutorial.addEventListener('click', () => {
    unlockAndClick();
    state.replayTutorial();
  });

  els.btnPauseAudio.addEventListener('click', () => {
    unlockAndClick();
    state.controlsModalOpen = false;
    state.audioModalOpen = true;
  });

  els.btnPauseControls.addEventListener('click', () => {
    unlockAndClick();
    state.audioModalOpen = false;
    state.controlsModalOpen = true;
  });

  els.btnPauseMenu.addEventListener('click', () => {
    unlockAndClick();
    state.returnToMenu();
  });

  els.btnCloseQuickControls.addEventListener('click', () => {
    unlockAndClick();
    state.controlsModalOpen = false;
  });

  els.sliderMasterVol.addEventListener('input', (e) => {
    audio.unlock();
    audio.setMasterVolume(Number(e.target.value) / 100);
  });

  els.sliderSfxVol.addEventListener('input', (e) => {
    audio.unlock();
    audio.setSfxVolume(Number(e.target.value) / 100);
  });

  els.btnAudioMute.addEventListener('click', () => {
    audio.unlock();
    audio.toggleMute();
    audio.playUiClick();
  });

  els.shakeButtons.forEach((btn) => {
    if (!btn) return;
    btn.addEventListener('click', (e) => {
      unlockAndClick();
      const mode = btn.dataset.shake;
      if (mode && SHAKE_PRESETS[mode]) {
        state.setShakeIntensity(mode);
      }
      if (e.detail > 0) btn.blur();
    });
  });

  els.sliderControlSens.addEventListener('input', (e) => {
    audio.unlock();
    state.setControlSensitivity(Number(e.target.value) / 100);
  });

  els.btnReducedMotion.addEventListener('click', (e) => {
    unlockAndClick();
    state.setReducedMotion(!state.isReducedMotion());
    if (e.detail > 0) els.btnReducedMotion.blur();
  });

  els.btnCloseAudio.addEventListener('click', () => {
    unlockAndClick();
    state.audioModalOpen = false;
  });

  els.btnCloseAchievements.addEventListener('click', () => {
    unlockAndClick();
    state.achievementsModalOpen = false;
  });

  els.btnNextLevel.addEventListener('click', () => {
    unlockAndClick();
    state.nextLevel();
  });

  els.btnVictoryRestart.addEventListener('click', () => {
    unlockAndClick();
    state.restartLevel();
  });

  els.btnVictoryMenu.addEventListener('click', () => {
    unlockAndClick();
    state.returnToMenu();
  });

  els.btnFailureRestart.addEventListener('click', () => {
    unlockAndClick();
    state.restartLevel();
  });

  els.btnFailureMenu.addEventListener('click', () => {
    unlockAndClick();
    state.returnToMenu();
  });

  return { sync };
}

function bootstrap() {
  const els = getElements();
  const state = new GameState();
  const input = new InputManager(els.canvas);
  const renderer = new Renderer(els.canvas);
  const audio = new AudioSystem();
  const ui = createUiController(els, state, audio);

  // Ensure Web Audio unlocks cleanly only after user interaction
  const unlockOnce = () => {
    audio.unlock();
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });
  window.addEventListener('keydown', unlockOnce, { passive: true });

  const engine = new GameEngine({
    state,
    input,
    renderer,
    audio,
    onUiSync: ui.sync,
  });

  const handleResize = () => renderer.resize();
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(handleResize);
    observer.observe(els.stageWrapper);
  }

  engine.start();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
