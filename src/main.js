import { GAME_STATES } from './config.js';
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
    hudSpotlightStatus: document.getElementById('hud-spotlight-status'),
    hudObjective: document.getElementById('hud-objective'),
    hudEnvBadge: document.getElementById('hud-env-badge'),
    hudEnvReadout: document.getElementById('hud-env-readout'),
    hudGyroLabel: document.getElementById('hud-gyro-label'),
    hudGyroStatus: document.getElementById('hud-gyro-status'),
    hudGyroAngles: document.getElementById('hud-gyro-angles'),
    hudStabilityTrend: document.getElementById('hud-stability-trend'),
    hudStabilityValue: document.getElementById('hud-stability-value'),
    hudStabilityBar: document.getElementById('hud-stability-bar'),
    hudStabilityTrack: document.querySelector('.stability-track'),

    menuOverlay: document.getElementById('menu-overlay'),
    controlsPanel: document.getElementById('controls-panel'),
    btnStart: document.getElementById('btn-start'),
    btnControlsToggle: document.getElementById('btn-controls-toggle'),

    pauseOverlay: document.getElementById('pause-overlay'),
    pauseSectorLabel: document.getElementById('pause-sector-label'),
    btnResume: document.getElementById('btn-resume'),
    btnPauseRestart: document.getElementById('btn-pause-restart'),
    btnPauseControls: document.getElementById('btn-pause-controls'),
    btnPauseMenu: document.getElementById('btn-pause-menu'),

    victoryOverlay: document.getElementById('victory-overlay'),
    victorySummary: document.getElementById('victory-summary'),
    victoryStability: document.getElementById('victory-stability'),
    victoryTime: document.getElementById('victory-time'),
    btnNextLevel: document.getElementById('btn-next-level'),
    btnVictoryRestart: document.getElementById('btn-victory-restart'),
    btnVictoryMenu: document.getElementById('btn-victory-menu'),

    failureOverlay: document.getElementById('failure-overlay'),
    failureReason: document.getElementById('failure-reason'),
    btnFailureRestart: document.getElementById('btn-failure-restart'),
    btnFailureMenu: document.getElementById('btn-failure-menu'),

    quickControlsOverlay: document.getElementById('quick-controls-overlay'),
    btnCloseQuickControls: document.getElementById('btn-close-quick-controls'),

    btnHudControls: document.getElementById('btn-hud-controls'),
    btnHudRestart: document.getElementById('btn-hud-restart'),
    btnHudPause: document.getElementById('btn-hud-pause'),
  };
}

function createUiController(els, state) {
  let lastMode = null;
  let lastLevelCode = null;
  let lastStabilityPct = null;
  let lastStabilityTrendKey = null;
  let lastEnvSummaryKey = null;
  let lastVisibilityKey = null;
  let lastGyroSummary = null;
  let lastControlsModal = null;
  let lastMenuControlsExpanded = null;

  function sync(currentState) {
    const { mode, level, stability, controlsModalOpen, menuControlsExpanded } = currentState;
    const stabilityPct = Math.round(stability);

    if (mode !== lastMode || controlsModalOpen !== lastControlsModal) {
      els.menuOverlay.classList.toggle('hidden', mode !== GAME_STATES.MENU);
      els.pauseOverlay.classList.toggle(
        'hidden',
        mode !== GAME_STATES.PAUSED || controlsModalOpen
      );
      els.victoryOverlay.classList.toggle('hidden', mode !== GAME_STATES.VICTORY);
      els.failureOverlay.classList.toggle('hidden', mode !== GAME_STATES.FAILURE);
      els.quickControlsOverlay.classList.toggle('hidden', !controlsModalOpen);

      const showHud = mode === GAME_STATES.PLAYING || mode === GAME_STATES.PAUSED;
      els.hud.classList.toggle('hidden', !showHud);

      if (mode === GAME_STATES.PAUSED) {
        els.pauseSectorLabel.textContent = `Sector ${level.code} · ${level.name}`;
      }

      if (mode === GAME_STATES.VICTORY) {
        const hasNext = currentState.hasNextLevel();
        els.btnNextLevel.textContent = hasNext ? 'Next Sector' : 'Play From Sector 01';
        els.victorySummary.textContent = hasNext
          ? `Sector ${level.code} (${level.name}) stabilized. Ready for next ridge.`
          : 'All sectors cleared with dual-gimbal stabilization active.';
        els.victoryStability.textContent = `${stabilityPct}%`;
        els.victoryTime.textContent = `${currentState.elapsedTime.toFixed(1)}s`;
      }

      if (mode === GAME_STATES.FAILURE) {
        els.failureReason.textContent =
          currentState.failureReason || 'Traversal failed.';
      }

      lastMode = mode;
      lastControlsModal = controlsModalOpen;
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

    if (stabilityPct !== lastStabilityPct) {
      els.hudStabilityValue.textContent = `${stabilityPct}%`;
      els.hudStabilityBar.style.width = `${stabilityPct}%`;
      els.hudStabilityTrack.setAttribute('aria-valuenow', String(stabilityPct));

      els.hudStabilityBar.classList.toggle('warn', stabilityPct <= 60 && stabilityPct > 30);
      els.hudStabilityBar.classList.toggle('critical', stabilityPct <= 30);
      lastStabilityPct = stabilityPct;
    }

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
    } else if (currentState.joltState.warningActive) {
      trendLabel = 'JOLT SOON';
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
      const statusText = tel.isAligned ? 'LOCKED' : 'TRACKING';
      const anglesText = `OUT ${fmt(tel.outerErrDeg)} · IN ${fmt(tel.innerErrDeg)}`;
      const summary = `${activeGyro.label}|${statusText}|${anglesText}`;

      if (summary !== lastGyroSummary) {
        els.hudGyroLabel.textContent = activeGyro.label;
        els.hudGyroStatus.textContent = statusText;
        els.hudGyroStatus.classList.toggle('locked', tel.isAligned);
        els.hudGyroAngles.textContent = anglesText;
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
  }

  // Bind UI button handlers
  els.btnStart.addEventListener('click', () => {
    state.startGame(0);
    els.btnStart.blur();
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

  els.btnHudControls.addEventListener('click', () => {
    state.controlsModalOpen = true;
    els.btnHudControls.blur();
  });

  els.btnResume.addEventListener('click', () => {
    state.setMode(GAME_STATES.PLAYING);
  });

  els.btnPauseRestart.addEventListener('click', () => {
    state.restartLevel();
  });

  els.btnPauseControls.addEventListener('click', () => {
    state.controlsModalOpen = true;
  });

  els.btnPauseMenu.addEventListener('click', () => {
    state.returnToMenu();
  });

  els.btnCloseQuickControls.addEventListener('click', () => {
    state.controlsModalOpen = false;
  });

  els.btnNextLevel.addEventListener('click', () => {
    state.nextLevel();
  });

  els.btnVictoryRestart.addEventListener('click', () => {
    state.restartLevel();
  });

  els.btnVictoryMenu.addEventListener('click', () => {
    state.returnToMenu();
  });

  els.btnFailureRestart.addEventListener('click', () => {
    state.restartLevel();
  });

  els.btnFailureMenu.addEventListener('click', () => {
    state.returnToMenu();
  });

  return { sync };
}

function bootstrap() {
  const els = getElements();
  const state = new GameState();
  const input = new InputManager(els.canvas);
  const renderer = new Renderer(els.canvas);
  const ui = createUiController(els, state);

  const engine = new GameEngine({
    state,
    input,
    renderer,
    onUiSync: ui.sync,
  });

  const handleResize = () => renderer.resize();
  window.addEventListener('resize', handleResize);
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
