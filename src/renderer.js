import { GAME_CONFIG, GAME_STATES } from './config.js';
import { RAD_TO_DEG } from './gyroscope.js';

/**
 * Renders the alpine puzzle arena, atmospheric background, platforms,
 * dual-gimbal gyroscope assemblies, player, spotlight cone, and particles.
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.logicalWidth = GAME_CONFIG.canvas.width;
    this.logicalHeight = GAME_CONFIG.canvas.height;
    this.dpr = 1;

    // Reusable half-resolution offscreen lighting mask for fast volumetric darkness compositing
    this._lightScale = 0.5;
    this._lightCanvas = document.createElement('canvas');
    this._lightCanvas.width = Math.round(this.logicalWidth * this._lightScale);
    this._lightCanvas.height = Math.round(this.logicalHeight * this._lightScale);
    this._lightCtx = this._lightCanvas.getContext('2d');

    this.resize();
  }

  /**
   * Scales backing canvas buffer to match container size & devicePixelRatio
   * while keeping drawing commands in 1280x720 logical coordinates.
   */
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const cssWidth = rect.width || this.logicalWidth;
    const cssHeight = rect.height || this.logicalHeight;

    this.dpr = Math.min(window.devicePixelRatio || 1, GAME_CONFIG.canvas.maxDpr);
    const targetWidth = Math.max(1, Math.round(cssWidth * this.dpr));
    const targetHeight = Math.max(1, Math.round(cssHeight * this.dpr));

    if (this.canvas.width !== targetWidth || this.canvas.height !== targetHeight) {
      this.canvas.width = targetWidth;
      this.canvas.height = targetHeight;
    }

    const scaleX = targetWidth / this.logicalWidth;
    const scaleY = targetHeight / this.logicalHeight;
    this.ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  }

  render(state) {
    const { ctx } = this;
    const { width, height } = GAME_CONFIG.canvas;

    ctx.save();
    ctx.clearRect(0, 0, width, height);

    // Accessibility-aware trauma camera shake while playing
    const shakeScale =
      typeof state.getShakeScale === 'function' ? state.getShakeScale() : 1;
    const trauma = state.shakeTrauma || 0;
    if (state.mode === GAME_STATES.PLAYING && shakeScale > 0 && trauma > 0.005) {
      const mag = trauma * trauma * 7.5 * shakeScale;
      const t = state.ambientTime * 46;
      const shakeX = (Math.sin(t * 1.3) * 0.65 + (Math.random() - 0.5) * 0.7) * mag;
      const shakeY = (Math.cos(t * 1.7) * 0.65 + (Math.random() - 0.5) * 0.7) * mag * 0.75;
      ctx.translate(shakeX, shakeY);
    }

    this._drawSkyAndAurora(ctx, state);
    this._drawMountains(ctx, state);
    this._drawSnowLayer(ctx, state, 0, 1);
    this._drawCrevasses(ctx, state);
    this._drawFloors(ctx, state);
    this._drawCornices(ctx, state);
    this._drawGyroscopes(ctx, state);
    this._drawPlatforms(ctx, state);
    this._drawCheckpoints(ctx, state);
    this._drawGoalBeacon(ctx, state);
    this._drawPlayer(ctx, state);
    this._drawParticles(ctx, state);
    this._drawSpotlight(ctx, state);
    this._drawEnvironmentalFeedback(ctx, state);
    this._drawCheckpointAndRecoveryOverlay(ctx, state);
    this._drawVictoryTransition(ctx, state);
    this._drawPointerReticle(ctx, state);

    ctx.restore();
  }

  _drawSkyAndAurora(ctx, state) {
    const { width, height } = GAME_CONFIG.canvas;
    const { theme } = GAME_CONFIG;
    const reducedMotion =
      typeof state.isReducedMotion === 'function' && state.isReducedMotion();

    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, theme.skyTop);
    skyGrad.addColorStop(0.55, theme.skyMid);
    skyGrad.addColorStop(1, theme.skyHorizon);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Twinkling stars (steady when reduced motion is enabled)
    for (const star of state.stars) {
      const twinkle = reducedMotion
        ? 0.65
        : 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(state.ambientTime * 1.8 + star.twinkleOffset));
      ctx.fillStyle = `rgba(210, 245, 255, ${twinkle.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft aurora ribbons
    ctx.save();
    const t = reducedMotion ? 0 : state.ambientTime * 0.45;
    for (let band = 0; band < 2; band += 1) {
      ctx.beginPath();
      const baseY = 125 + band * 55;
      ctx.moveTo(0, baseY);
      for (let x = 0; x <= width; x += 64) {
        const wave =
          Math.sin(x * 0.005 + t + band * 1.7) * 26 +
          Math.cos(x * 0.011 - t * 0.8) * 14;
        ctx.lineTo(x, baseY + wave);
      }
      ctx.lineTo(width, baseY + 130);
      ctx.lineTo(0, baseY + 130);
      ctx.closePath();

      const auroraGrad = ctx.createLinearGradient(0, baseY - 30, 0, baseY + 130);
      auroraGrad.addColorStop(0, 'rgba(92, 225, 230, 0)');
      auroraGrad.addColorStop(0.45, band === 0 ? theme.auroraPrimary : theme.auroraSecondary);
      auroraGrad.addColorStop(1, 'rgba(92, 225, 230, 0)');
      ctx.fillStyle = auroraGrad;
      ctx.fill();
    }
    ctx.restore();
  }

  _drawMountains(ctx, state) {
    const { width, height } = GAME_CONFIG.canvas;
    const { theme } = GAME_CONFIG;

    // Far mountain range
    const farPeaks = [
      [0, 490], [110, 355], [240, 430], [385, 295], [530, 420],
      [690, 275], [840, 395], [990, 305], [1145, 390], [width, 330], [width, height], [0, height],
    ];
    ctx.fillStyle = theme.mountainFar;
    ctx.beginPath();
    ctx.moveTo(farPeaks[0][0], farPeaks[0][1]);
    for (let i = 1; i < farPeaks.length; i += 1) {
      ctx.lineTo(farPeaks[i][0], farPeaks[i][1]);
    }
    ctx.closePath();
    ctx.fill();

    // Mid mountain range with glacial ridge highlight
    const midPeaks = [
      [0, 520], [95, 435], [215, 490], [340, 385], [475, 485],
      [615, 370], [775, 470], [920, 390], [1075, 475], [1205, 405], [width, 465], [width, height], [0, height],
    ];
    ctx.fillStyle = theme.mountainMid;
    ctx.beginPath();
    ctx.moveTo(midPeaks[0][0], midPeaks[0][1]);
    for (let i = 1; i < midPeaks.length; i += 1) {
      ctx.lineTo(midPeaks[i][0], midPeaks[i][1]);
    }
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(155, 228, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < midPeaks.length - 2; i += 1) {
      const [px, py] = midPeaks[i];
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Distant alpine valley atmospheric haze separating mountains from foreground shelves
    const fogGrad = ctx.createLinearGradient(0, 390, 0, 560);
    fogGrad.addColorStop(0, 'rgba(13, 38, 66, 0)');
    fogGrad.addColorStop(0.65, 'rgba(20, 58, 92, 0.24)');
    fogGrad.addColorStop(1, 'rgba(9, 26, 46, 0)');
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, 390, width, 170);
  }

  _drawSnowLayer(ctx, state, minDepth, maxDepth) {
    const windSigned =
      state.mode === GAME_STATES.PLAYING && state.environment
        ? state.environment.wind.signedVelocity
        : 0;

    for (const flake of state.snow) {
      const depth = flake.depth ?? 1;
      if (depth < minDepth || depth > maxDepth) continue;
      const windStreakX = windSigned * 12 * (flake.windScale ?? 1);

      if (Math.abs(windStreakX) > 2.2) {
        ctx.strokeStyle = `rgba(218, 246, 255, ${(flake.alpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, flake.radius * 0.8);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(flake.x, flake.y);
        ctx.lineTo(flake.x - windStreakX, flake.y - 3.2 * (0.6 + depth * 0.3));
        ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(220, 246, 255, ${flake.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _drawCrevasses(ctx, state) {
    const { height } = GAME_CONFIG.canvas;
    const { theme } = GAME_CONFIG;

    for (const crevasse of state.level.crevasses) {
      const topY = 420;
      const abyssGrad = ctx.createLinearGradient(0, topY, 0, height);
      abyssGrad.addColorStop(0, 'rgba(5, 16, 30, 0)');
      abyssGrad.addColorStop(0.24, theme.crevasseTop);
      abyssGrad.addColorStop(1, theme.crevasseBottom);

      ctx.fillStyle = abyssGrad;
      ctx.fillRect(crevasse.x, topY, crevasse.width, height - topY);

      // Deep glacial chasm wall silhouettes fading down either rim
      ctx.save();
      ctx.beginPath();
      ctx.rect(crevasse.x, topY, crevasse.width, height - topY);
      ctx.clip();

      const wallW = Math.min(44, crevasse.width * 0.16);
      const leftWallGrad = ctx.createLinearGradient(crevasse.x, 0, crevasse.x + wallW, 0);
      leftWallGrad.addColorStop(0, 'rgba(26, 72, 110, 0.34)');
      leftWallGrad.addColorStop(1, 'rgba(5, 16, 30, 0)');
      ctx.fillStyle = leftWallGrad;
      ctx.fillRect(crevasse.x, 510, wallW, height - 510);

      const rightX = crevasse.x + crevasse.width;
      const rightWallGrad = ctx.createLinearGradient(rightX, 0, rightX - wallW, 0);
      rightWallGrad.addColorStop(0, 'rgba(26, 72, 110, 0.34)');
      rightWallGrad.addColorStop(1, 'rgba(5, 16, 30, 0)');
      ctx.fillStyle = rightWallGrad;
      ctx.fillRect(rightX - wallW, 510, wallW, height - 510);

      // Drifting dual-band atmospheric fog rising from the crevasse abyss
      const driftA = Math.sin(state.ambientTime * 0.85 + crevasse.x * 0.01) * 18;
      const driftB = Math.cos(state.ambientTime * 0.65 + crevasse.x * 0.02) * 24;
      for (let band = 0; band < 2; band += 1) {
        const bandY = height - (band === 0 ? 115 : 78) + (band === 0 ? driftA * 0.3 : driftB * 0.25);
        const fogBand = ctx.createLinearGradient(0, bandY, 0, height);
        fogBand.addColorStop(0, 'rgba(108, 229, 255, 0)');
        fogBand.addColorStop(0.55, band === 0 ? 'rgba(108, 229, 255, 0.11)' : theme.crevasseMist);
        fogBand.addColorStop(1, 'rgba(84, 212, 245, 0.2)');
        ctx.fillStyle = fogBand;
        ctx.beginPath();
        ctx.ellipse(
          crevasse.x + crevasse.width * 0.5 + (band === 0 ? driftA : -driftB),
          height - (band === 0 ? 34 : 10),
          crevasse.width * 0.62,
          band === 0 ? 64 : 48,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.restore();

      // Subtle warning floor datum line in crevasse depth
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.22)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(crevasse.x + 8, height - 16);
      ctx.lineTo(crevasse.x + crevasse.width - 8, height - 16);
      ctx.stroke();
    }
  }

  _drawFloors(ctx, state) {
    const { theme } = GAME_CONFIG;

    for (const floor of state.level.floors) {
      const bodyGrad = ctx.createLinearGradient(0, floor.y, 0, floor.y + floor.height);
      bodyGrad.addColorStop(0, theme.iceBodyTop);
      bodyGrad.addColorStop(1, theme.iceBodyBottom);

      ctx.fillStyle = bodyGrad;
      ctx.fillRect(floor.x, floor.y, floor.width, floor.height);

      // Diagonal crystalline facet stripes
      ctx.save();
      ctx.beginPath();
      ctx.rect(floor.x, floor.y, floor.width, floor.height);
      ctx.clip();

      ctx.fillStyle = 'rgba(148, 230, 255, 0.06)';
      for (let fx = floor.x - 40; fx < floor.x + floor.width + 60; fx += 68) {
        ctx.beginPath();
        ctx.moveTo(fx, floor.y + 12);
        ctx.lineTo(fx + 26, floor.y + 12);
        ctx.lineTo(fx - 18, floor.y + floor.height);
        ctx.lineTo(fx - 44, floor.y + floor.height);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Frosted top snow/ice crust with crisp specular rim highlight
      const crustGrad = ctx.createLinearGradient(0, floor.y, 0, floor.y + 12);
      crustGrad.addColorStop(0, theme.iceSurfaceTop);
      crustGrad.addColorStop(1, theme.iceSurfaceMid);
      ctx.fillStyle = crustGrad;
      ctx.fillRect(floor.x, floor.y, floor.width, 10);

      ctx.fillStyle = 'rgba(235, 252, 255, 0.55)';
      ctx.fillRect(floor.x + 1, floor.y, floor.width - 2, 2);

      // Crisp ice edge outline
      ctx.strokeStyle = theme.iceEdgeStroke;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(floor.x + 0.5, floor.y + 0.5, floor.width - 1, floor.height - 1);
    }
  }

  _drawGyroscopes(ctx, state) {
    for (let i = 0; i < state.gyroscopes.length; i += 1) {
      const gyro = state.gyroscopes[i];
      const isActive = i === state.activeGyroIndex;
      const bridge = state.level.platforms.find((p) => p.id === gyro.bridgeId);

      // Tether connecting gyroscope assembly to its linked crevasse bridge
      if (bridge) {
        const bx = bridge.x + bridge.width / 2;
        const by = bridge.y + bridge.height / 2;
        const isDeteriorating = bridge.stabilityTrend < 0 || bridge.zone === 'critical';
        const isImproving = bridge.stabilityTrend > 0 || gyro.isAligned;
        ctx.save();
        ctx.strokeStyle = isDeteriorating
          ? 'rgba(251, 113, 133, 0.58)'
          : isImproving
            ? 'rgba(94, 252, 232, 0.55)'
            : 'rgba(108, 229, 255, 0.28)';
        ctx.lineWidth = gyro.isAligned || isDeteriorating ? 2.1 : 1.4;
        if (!gyro.isAligned) ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(gyro.x, gyro.y);
        ctx.lineTo(bx, by);
        ctx.stroke();

        // Animated stabilization pulse traveling down the tether when actively stabilizing
        if (gyro.precessionActive || gyro.isAligned) {
          const flowT = (state.ambientTime * 1.4) % 1;
          const fx = gyro.x + (bx - gyro.x) * flowT;
          const fy = gyro.y + (by - gyro.y) * flowT;
          ctx.fillStyle = isDeteriorating ? '#fb7185' : '#5efce8';
          ctx.beginPath();
          ctx.arc(fx, fy, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(gyro.x, gyro.y);

      const rOut = gyro.radius;
      const rIn = gyro.innerRadius;
      const rCore = gyro.rotorRadius;

      // Ambient radial aura & harmonic alignment corona
      const auraR = rOut + (gyro.isAligned ? 28 : 20);
      const auraGrad = ctx.createRadialGradient(0, 0, rCore * 0.4, 0, 0, auraR);
      if (gyro.isAligned) {
        const alignPulse = 0.24 + 0.08 * Math.sin(state.ambientTime * 4.5);
        auraGrad.addColorStop(0, `rgba(94, 252, 232, ${alignPulse.toFixed(3)})`);
        auraGrad.addColorStop(0.55, 'rgba(108, 229, 255, 0.14)');
      } else {
        const syncGlow = 0.11 + (gyro.coordinationScore || 0) * 0.11;
        auraGrad.addColorStop(0, `rgba(92, 225, 230, ${syncGlow.toFixed(3)})`);
      }
      auraGrad.addColorStop(1, 'rgba(92, 225, 230, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();

      // Secondary harmonic resonance halo when both gimbal rings lock
      if (gyro.isAligned) {
        const haloPulse = 0.45 + 0.3 * Math.sin(state.ambientTime * 5.2);
        ctx.strokeStyle = `rgba(94, 252, 232, ${(haloPulse * 0.55).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, rOut + 9 + haloPulse * 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Target lock shockwave feedback
      if (gyro.lockPulse > 0) {
        const pulseR = rOut + (1 - gyro.lockPulse) * 44;
        ctx.strokeStyle = `rgba(94, 252, 232, ${(gyro.lockPulse * 0.85).toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Active selection reticle
      if (isActive && state.mode === GAME_STATES.PLAYING) {
        ctx.save();
        ctx.rotate(state.ambientTime * 0.35);
        ctx.strokeStyle = 'rgba(182, 245, 255, 0.42)';
        ctx.lineWidth = 1.3;
        const selR = rOut + 11;
        for (let q = 0; q < 4; q += 1) {
          const a = (q * Math.PI) / 2;
          ctx.beginPath();
          ctx.arc(0, 0, selR, a - 0.22, a + 0.22);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Fixed mounting chassis track & target orientation brackets
      ctx.strokeStyle = 'rgba(124, 232, 255, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, rOut + 5, 0, Math.PI * 2);
      ctx.stroke();

      this._drawTargetBracket(
        ctx,
        rOut + 5,
        gyro.outer.targetAngle,
        gyro.toleranceRad,
        gyro.outer.aligned
      );
      this._drawTargetBracket(
        ctx,
        rIn + 4,
        gyro.inner.targetAngle,
        gyro.toleranceRad,
        gyro.inner.aligned
      );

      // Misalignment error arcs guiding each ring toward its target bracket
      if (!gyro.outer.aligned) {
        this._drawMisalignmentArc(
          ctx,
          rOut + 5,
          gyro.outer.angle,
          gyro.outer.error
        );
      }
      if (!gyro.inner.aligned) {
        this._drawMisalignmentArc(
          ctx,
          rIn + 4,
          gyro.inner.angle,
          gyro.inner.error
        );
      }

      // Hover / active-drag ring feedback
      const grabbedRing =
        isActive && state.gyroDrag.active ? state.gyroDrag.ring : gyro.hoveredRing;
      if (grabbedRing === 'outer' && state.mode === GAME_STATES.PLAYING) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        ctx.arc(0, 0, rOut, 0, Math.PI * 2);
        ctx.stroke();
      } else if (grabbedRing === 'inner' && state.mode === GAME_STATES.PLAYING) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.arc(0, 0, rIn, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Motion rotation trails (outer & inner)
      this._drawRingTrail(ctx, gyro.outer.trail, rOut, '108, 229, 255', 3.4);
      this._drawRingTrail(ctx, gyro.inner.trail, rIn, '182, 245, 255', 2.8);

      // Angular velocity arcs
      this._drawVelocityArc(
        ctx,
        rOut + 8,
        gyro.outer.angle,
        gyro.outer.angularVelocity,
        gyro.config.maxAngularVelocity,
        'rgba(108, 229, 255, 0.85)'
      );
      this._drawVelocityArc(
        ctx,
        rIn - 6,
        gyro.inner.angle,
        gyro.inner.angularVelocity,
        gyro.config.maxAngularVelocity,
        'rgba(182, 245, 255, 0.85)'
      );

      // Outer Gimbal Ring (layered glow avoids expensive Canvas2D shadowBlur pass)
      ctx.save();
      ctx.rotate(gyro.outer.angle);
      ctx.strokeStyle = gyro.outer.aligned
        ? 'rgba(94, 252, 232, 0.24)'
        : isActive
          ? 'rgba(124, 232, 255, 0.18)'
          : 'rgba(73, 166, 209, 0.12)';
      ctx.lineWidth = gyro.isAligned ? 9.5 : 7.5;
      ctx.beginPath();
      ctx.arc(0, 0, rOut, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = gyro.outer.aligned
        ? '#5efce8'
        : isActive
          ? '#7ce8ff'
          : '#49a6d1';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, 0, rOut, 0, Math.PI * 2);
      ctx.stroke();

      // Calibration ticks on outer ring
      ctx.strokeStyle = 'rgba(224, 248, 255, 0.45)';
      ctx.lineWidth = 1.2;
      for (let t = 0; t < 12; t += 1) {
        const a = (t * Math.PI) / 6;
        const innerTick = t % 3 === 0 ? rOut - 6 : rOut - 3.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * innerTick, Math.sin(a) * innerTick);
        ctx.lineTo(Math.cos(a) * (rOut + 1), Math.sin(a) * (rOut + 1));
        ctx.stroke();
      }

      // Outer-to-inner gimbal pivot lugs (along +/- Y in outer frame)
      ctx.strokeStyle = 'rgba(182, 245, 255, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -rOut + 2);
      ctx.lineTo(0, -rIn - 2);
      ctx.moveTo(0, rOut - 2);
      ctx.lineTo(0, rIn + 2);
      ctx.stroke();

      // Outer orientation pointer beacon (at local +X, i.e., outer.angle)
      ctx.fillStyle = gyro.outer.aligned ? '#5efce8' : '#ffffff';
      ctx.beginPath();
      ctx.arc(rOut, 0, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Inner Gimbal Ring
      ctx.save();
      ctx.rotate(gyro.inner.angle);
      ctx.strokeStyle = gyro.inner.aligned
        ? 'rgba(94, 252, 232, 0.22)'
        : isActive
          ? 'rgba(182, 245, 255, 0.16)'
          : 'rgba(91, 184, 222, 0.10)';
      ctx.lineWidth = gyro.isAligned ? 7.5 : 6;
      ctx.beginPath();
      ctx.arc(0, 0, rIn, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = gyro.inner.aligned
        ? '#5efce8'
        : isActive
          ? '#b6f5ff'
          : '#5bb8de';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, rIn, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle foreshortened precession ellipse inside inner gimbal
      const tiltScale = 0.28 + 0.22 * Math.abs(Math.cos(gyro.outer.angle - gyro.inner.angle));
      ctx.strokeStyle = gyro.precessionActive
        ? 'rgba(124, 232, 255, 0.55)'
        : 'rgba(168, 240, 255, 0.26)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, rIn - 3, (rIn - 3) * tiltScale, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Inner cross-axis rotor struts
      ctx.strokeStyle = 'rgba(168, 240, 255, 0.5)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-rIn + 2, 0);
      ctx.lineTo(-rCore - 2, 0);
      ctx.moveTo(rIn - 2, 0);
      ctx.lineTo(rCore + 2, 0);
      ctx.stroke();

      // Inner orientation pointer beacon (at local +X, i.e., inner.angle)
      ctx.fillStyle = gyro.inner.aligned ? '#5efce8' : '#7ce8ff';
      ctx.beginPath();
      ctx.arc(rIn, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Central Spinning Rotor / Flywheel
      ctx.save();
      ctx.rotate(gyro.rotorAngle);
      ctx.fillStyle = '#0c2742';
      ctx.strokeStyle = gyro.isAligned ? '#5efce8' : '#7ce8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, rCore, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(182, 245, 255, 0.72)';
      ctx.lineWidth = 1.6;
      for (let s = 0; s < 3; s += 1) {
        const sa = (s * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(sa) * (rCore - 2), Math.sin(sa) * (rCore - 2));
        ctx.stroke();
      }

      ctx.fillStyle = gyro.isAligned ? '#5efce8' : '#b6f5ff';
      ctx.beginPath();
      ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Combined dual-ring coordination sync ring around the central rotor
      const syncRatio = Math.max(0, Math.min(1, gyro.coordinationScore || 0));
      if (syncRatio > 0.02) {
        ctx.save();
        ctx.strokeStyle = gyro.isAligned
          ? 'rgba(94, 252, 232, 0.92)'
          : syncRatio >= 0.65
            ? 'rgba(124, 232, 255, 0.78)'
            : 'rgba(251, 191, 36, 0.7)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(
          0,
          0,
          rCore + 5,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * syncRatio
        );
        ctx.stroke();
        ctx.restore();
      }

      // Compact orientation / coordination tag above gyroscope
      const outerErr = Math.round(gyro.outer.error * RAD_TO_DEG);
      const innerErr = Math.round(gyro.inner.error * RAD_TO_DEG);
      const syncPct = Math.round(syncRatio * 100);
      const statusText = gyro.isAligned
        ? `${gyro.label} · LOCKED`
        : `SYNC ${syncPct}% · OUT ${outerErr >= 0 ? '+' : ''}${outerErr}° IN ${innerErr >= 0 ? '+' : ''}${innerErr}°`;
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = gyro.isAligned
        ? 'rgba(94, 252, 232, 0.95)'
        : isActive
          ? 'rgba(214, 246, 255, 0.9)'
          : 'rgba(158, 197, 220, 0.65)';
      ctx.fillText(statusText, 0, -rOut - 18);

      ctx.restore();
    }
  }

  _drawTargetBracket(ctx, radius, targetAngle, toleranceRad, aligned) {
    ctx.save();
    ctx.strokeStyle = aligned
      ? 'rgba(94, 252, 232, 0.9)'
      : 'rgba(251, 191, 36, 0.65)';
    ctx.lineWidth = aligned ? 2.4 : 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, radius, targetAngle - toleranceRad, targetAngle + toleranceRad);
    ctx.stroke();

    const tipR = radius + 4;
    const baseR = radius + 9;
    const tx = Math.cos(targetAngle) * tipR;
    const ty = Math.sin(targetAngle) * tipR;
    const perpX = -Math.sin(targetAngle) * 3.5;
    const perpY = Math.cos(targetAngle) * 3.5;
    const bx = Math.cos(targetAngle) * baseR;
    const by = Math.sin(targetAngle) * baseR;

    ctx.fillStyle = aligned ? '#5efce8' : '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(bx + perpX, by + perpY);
    ctx.lineTo(bx - perpX, by - perpY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawMisalignmentArc(ctx, radius, currentAngle, errorRad) {
    if (Math.abs(errorRad) < 0.04) return;
    ctx.save();
    ctx.strokeStyle =
      Math.abs(errorRad) > 0.75
        ? 'rgba(251, 113, 133, 0.55)'
        : 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    if (errorRad >= 0) {
      ctx.arc(0, 0, radius, currentAngle, currentAngle + errorRad);
    } else {
      ctx.arc(0, 0, radius, currentAngle + errorRad, currentAngle);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  _drawRingTrail(ctx, trail, radius, rgb, pointSize) {
    if (!trail || trail.length === 0) return;

    // Connected glowing trail segments for smooth motion continuity
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < trail.length; i += 1) {
      const a = trail[i - 1];
      const b = trail[i];
      if (Math.abs(b.angle - a.angle) > 1.2) continue;
      const life = Math.min(a.life, b.life);
      const alpha = Math.max(0, life * 0.42);
      ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = pointSize * (0.7 + life * 0.9);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a.angle) * radius, Math.sin(a.angle) * radius);
      ctx.lineTo(Math.cos(b.angle) * radius, Math.sin(b.angle) * radius);
      ctx.stroke();
    }

    // Tapered glowing ember nodes
    for (const sample of trail) {
      const x = Math.cos(sample.angle) * radius;
      const y = Math.sin(sample.angle) * radius;
      const alpha = Math.max(0, sample.life * 0.62);
      ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, pointSize * (0.4 + 0.6 * sample.life), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawVelocityArc(ctx, radius, angle, velocity, maxVel, color) {
    if (Math.abs(velocity) < 0.08) return;
    const ratio = Math.min(1, Math.abs(velocity) / maxVel);
    const span = ratio * 0.95 * Math.sign(velocity);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (span >= 0) {
      ctx.arc(0, 0, radius, angle, angle + span);
    } else {
      ctx.arc(0, 0, radius, angle + span, angle);
    }
    ctx.stroke();
    ctx.restore();
  }

  _drawPlatforms(ctx, state) {
    const { theme } = GAME_CONFIG;

    for (const plat of state.level.platforms) {
      const isBreakaway = plat.kind === 'breakaway';
      if (isBreakaway && plat.breakState === 'fallen') {
        // Ghost reforming outline while breakaway slab regenerates
        ctx.save();
        ctx.strokeStyle = 'rgba(124, 232, 255, 0.24)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(plat.x + 1, plat.y + 1, plat.width - 2, plat.height - 2);
        ctx.restore();
        continue;
      }

      const cx = plat.x + plat.width / 2;
      const cy = plat.y + plat.height / 2;
      const isBridge = plat.kind === 'bridge';
      const isCracking = isBreakaway && plat.breakState === 'cracking';

      // Draw underside tilt limit gauge & jolt feedback before rotated deck
      if (isBridge && typeof plat.getTiltDegrees === 'function') {
        this._drawBridgeGauge(ctx, state, plat, cx, cy);
      }

      const shakeScale =
        typeof state.getShakeScale === 'function' ? state.getShakeScale() : 1;
      const crackVib = isCracking && shakeScale > 0 ? (Math.random() - 0.5) * 2.4 * shakeScale : 0;

      ctx.save();
      ctx.translate(cx + crackVib, cy + (isCracking ? 1.5 : 0));
      ctx.rotate(plat.angle ?? plat.tiltRad ?? 0);

      const hw = plat.width / 2;
      const hh = plat.height / 2;

      let topColor = isBridge
        ? theme.platformBridgeTop
        : isCracking
          ? '#fbbf24'
          : isBreakaway
            ? '#9eeeff'
            : theme.platformIceTop;
      let borderColor = isBridge
        ? 'rgba(124, 232, 255, 0.78)'
        : isCracking
          ? '#fb7185'
          : isBreakaway
            ? 'rgba(124, 232, 255, 0.85)'
            : 'rgba(198, 244, 255, 0.6)';
      let bodyColor = isBridge
        ? theme.platformBridgeBody
        : isCracking
          ? '#4a2420'
          : isBreakaway
            ? '#1e5078'
            : '#184467';

      if (isBridge) {
        if (plat.zone === 'critical') {
          const pulse = 0.55 + 0.45 * Math.sin(state.ambientTime * 14);
          topColor = '#fb7185';
          borderColor = `rgba(251, 113, 133, ${pulse.toFixed(3)})`;
          bodyColor = '#4c182a';
        } else if (plat.zone === 'warning') {
          topColor = '#fbbf24';
          borderColor = 'rgba(251, 191, 36, 0.85)';
          bodyColor = '#3c3118';
        } else if (plat.gyroAssistStrength > 0.75) {
          topColor = '#7efce8';
          borderColor = 'rgba(94, 252, 232, 0.88)';
        }
      }

      // Jolt or stabilization aura around platform (fast layered stroke)
      if (isBridge && (plat.joltPulse > 0 || plat.stabilizePulse > 0)) {
        const isJolt = plat.joltPulse >= plat.stabilizePulse;
        const glowAlpha = isJolt ? plat.joltPulse * 0.36 : plat.stabilizePulse * 0.34;
        ctx.strokeStyle = isJolt
          ? `rgba(251, 191, 36, ${glowAlpha.toFixed(3)})`
          : `rgba(94, 252, 232, ${glowAlpha.toFixed(3)})`;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.roundRect(-hw - 2, -hh - 2, plat.width + 4, plat.height + 4, 7);
        ctx.stroke();
      }

      // Layered icy body gradient + diagonal crystalline facets
      const deckGrad = ctx.createLinearGradient(0, -hh, 0, hh);
      deckGrad.addColorStop(0, bodyColor);
      deckGrad.addColorStop(1, '#091b2e');
      ctx.fillStyle = deckGrad;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, plat.width, plat.height, 5);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, plat.width, plat.height, 5);
      ctx.clip();

      ctx.fillStyle = 'rgba(182, 245, 255, 0.08)';
      for (let fx = -hw - 20; fx < hw + 40; fx += 44) {
        ctx.beginPath();
        ctx.moveTo(fx, -hh + 6);
        ctx.lineTo(fx + 14, -hh + 6);
        ctx.lineTo(fx - 4, hh);
        ctx.lineTo(fx - 18, hh);
        ctx.closePath();
        ctx.fill();
      }

      // Stabilization shimmer wave sweeping across deck when stabilizing
      if (isBridge && plat.stabilizePulse > 0.02) {
        const waveX = -hw + (1 - plat.stabilizePulse) * (plat.width + 80) - 40;
        const sweepGrad = ctx.createLinearGradient(waveX - 42, 0, waveX + 42, 0);
        sweepGrad.addColorStop(0, 'rgba(94, 252, 232, 0)');
        sweepGrad.addColorStop(
          0.5,
          `rgba(164, 255, 242, ${(plat.stabilizePulse * 0.55).toFixed(3)})`
        );
        sweepGrad.addColorStop(1, 'rgba(94, 252, 232, 0)');
        ctx.fillStyle = sweepGrad;
        ctx.fillRect(-hw, -hh, plat.width, plat.height);
      }

      // Top ice/alloy surface strip + reflective specular glint
      ctx.fillStyle = topColor;
      ctx.fillRect(-hw, -hh, plat.width, 7);

      ctx.fillStyle = 'rgba(240, 253, 255, 0.55)';
      ctx.fillRect(-hw + 4, -hh + 1, plat.width - 8, 1.6);
      ctx.restore();

      // Fracture lines across cracking breakaway slab
      if (isCracking) {
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.92)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-hw * 0.45, -hh + 2);
        ctx.lineTo(-hw * 0.2, 2);
        ctx.lineTo(-hw * 0.3, hh - 1);
        ctx.moveTo(hw * 0.25, -hh + 2);
        ctx.lineTo(hw * 0.12, 1);
        ctx.lineTo(hw * 0.34, hh - 1);
        ctx.stroke();
      }

      // Border
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = isBridge && plat.zone === 'critical' ? 2 : 1.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, plat.width, plat.height, 5);
      ctx.stroke();

      // Stabilization ring pulse around bridge center
      if (isBridge && plat.stabilizePulse > 0.02) {
        const pulseScale = 1 - plat.stabilizePulse;
        ctx.strokeStyle = `rgba(94, 252, 232, ${(plat.stabilizePulse * 0.68).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(
          -hw - pulseScale * 18,
          -hh - pulseScale * 10,
          plat.width + pulseScale * 36,
          plat.height + pulseScale * 20,
          8
        );
        ctx.stroke();
      }

      // Mechanical pivot trunnion on crevasse-bridge platforms
      if (isBridge) {
        ctx.fillStyle = '#0a2238';
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 2, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = topColor;
        ctx.beginPath();
        ctx.arc(0, 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // Safe-crossing gate & visual lock feedback for stabilized-crossing bridges
      if (isBridge && plat.requireStabilizedToCross) {
        this._drawBridgeCrossingStatus(ctx, state, plat, cx, cy);
      }
    }
  }

  _drawBridgeCrossingStatus(ctx, state, plat, cx, cy) {
    ctx.save();

    if (!plat.isSafeToCross) {
      const gateX = plat.x - 14;
      const gateTop = plat.y - 68;
      const gateBottom = plat.y + 18;
      const pulse =
        plat.blockedWarningTimer > 0
          ? 0.75 + 0.25 * Math.sin(state.ambientTime * 18)
          : 0.45 + 0.2 * Math.sin(state.ambientTime * 4);

      ctx.strokeStyle = `rgba(251, 191, 36, ${pulse.toFixed(3)})`;
      ctx.lineWidth = plat.blockedWarningTimer > 0 ? 3 : 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(gateX, gateTop);
      ctx.lineTo(gateX, gateBottom);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(gateX, gateBottom, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = plat.blockedWarningTimer > 0 ? '#fde68a' : 'rgba(253, 230, 138, 0.85)';
      const lanePrefix = plat.laneLabel ? `${plat.laneLabel} · ` : '';
      ctx.fillText(
        plat.blockedWarningTimer > 0 ? `${lanePrefix}ALIGN GIMBAL` : `${lanePrefix}UNSTABILIZED`,
        cx,
        plat.y - 24
      );
    } else {
      if (plat.safeUnlockPulse > 0) {
        const ringR = 26 + (1 - plat.safeUnlockPulse) * 90;
        ctx.strokeStyle = `rgba(94, 252, 232, ${(plat.safeUnlockPulse * 0.85).toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(94, 252, 232, 0.92)';
      const lanePrefix = plat.laneLabel ? `${plat.laneLabel} · ` : '';
      ctx.fillText(
        plat.crossed ? `${lanePrefix}CROSSED ✓` : `${lanePrefix}SAFE`,
        cx,
        plat.y - 20
      );
    }

    ctx.restore();
  }

  _drawBridgeGauge(ctx, state, plat, cx, cy) {
    const gaugeR = 32;
    const baseAngle = Math.PI / 2;

    ctx.save();
    ctx.translate(cx, cy + 8);

    // Safe zone arc (centered at bottom)
    ctx.strokeStyle = 'rgba(108, 229, 255, 0.32)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(
      0,
      0,
      gaugeR,
      baseAngle - plat.safeTiltLimitRad,
      baseAngle + plat.safeTiltLimitRad
    );
    ctx.stroke();

    // Critical boundary markers
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.6)';
    ctx.lineWidth = 2;
    for (const dir of [-1, 1]) {
      const a = baseAngle + dir * plat.criticalTiltLimitRad;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (gaugeR - 4), Math.sin(a) * (gaugeR - 4));
      ctx.lineTo(Math.cos(a) * (gaugeR + 4), Math.sin(a) * (gaugeR + 4));
      ctx.stroke();
    }

    // Current tilt indicator needle
    const needleA = baseAngle + plat.angle;
    ctx.strokeStyle =
      plat.zone === 'critical'
        ? '#fb7185'
        : plat.zone === 'warning'
          ? '#fbbf24'
          : '#7ce8ff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(needleA) * (gaugeR + 2), Math.sin(needleA) * (gaugeR + 2));
    ctx.stroke();

    // Incoming jolt warning ring or impact shockwave
    if (plat.warningActive) {
      const blink = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(state.ambientTime * 16));
      ctx.strokeStyle = `rgba(251, 191, 36, ${blink.toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, -8, plat.width * 0.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (plat.joltPulse > 0) {
      const shockR = 16 + (1 - plat.joltPulse) * 48;
      ctx.strokeStyle = `rgba(251, 191, 36, ${(plat.joltPulse * 0.75).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -8, shockR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Critical collapse countdown bar beneath gauge
    if (plat.criticalRatio > 0) {
      const barW = 56;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(-barW / 2, gaugeR + 9, barW, 5);
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(-barW / 2, gaugeR + 9, barW * plat.criticalRatio, 5);
    }

    // Compact tilt angle & trend readout
    const deg = plat.getTiltDegrees();
    const trendGlyph =
      plat.stabilityTrend > 0 ? ' ▲' : plat.stabilityTrend < 0 ? ' ▼' : '';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle =
      plat.zone === 'critical'
        ? '#fb7185'
        : plat.zone === 'warning'
          ? '#fbbf24'
          : plat.stabilityTrend > 0
            ? '#5efce8'
            : 'rgba(198, 244, 255, 0.8)';
    const stabPct = Math.round(plat.stability);
    ctx.fillText(
      `${deg >= 0 ? '+' : ''}${deg.toFixed(1)}° · ${stabPct}%${trendGlyph}`,
      0,
      gaugeR + (plat.criticalRatio > 0 ? 26 : 16)
    );

    ctx.restore();
  }

  _drawCheckpoints(ctx, state) {
    const checkpoints = state.checkpoints;
    if (!checkpoints || checkpoints.length === 0) return;

    for (const cp of checkpoints) {
      const cx = cp.x + cp.width * 0.5;
      const baseY = cp.y + cp.height;
      const active = Boolean(cp.activated);
      const pulse = 0.5 + 0.5 * Math.sin(state.ambientTime * 3.2);

      ctx.save();

      // Activation shockwave ring
      if (cp.activatePulse > 0) {
        const ringR = 18 + (1 - cp.activatePulse) * 64;
        ctx.strokeStyle = `rgba(94, 252, 232, ${(cp.activatePulse * 0.9).toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(cx, cp.y + 24, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Base anchor pad
      ctx.fillStyle = active ? '#134e4a' : '#13314d';
      ctx.strokeStyle = active ? '#5efce8' : 'rgba(158, 197, 220, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(cp.x + 2, baseY - 8, cp.width - 4, 8, 3);
      ctx.fill();
      ctx.stroke();

      // Vertical beacon rod
      ctx.fillStyle = active ? '#2dd4bf' : '#335d82';
      ctx.fillRect(cx - 2.5, cp.y + 18, 5, cp.height - 26);

      // Orbiting crystal diamond
      const coreY = cp.y + 16 + (active ? Math.sin(state.ambientTime * 3) * 3 : 0);
      if (active) {
        ctx.fillStyle = `rgba(94, 252, 232, ${(0.18 + pulse * 0.14).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(cx, coreY, 14 + pulse * 4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = active ? '#5efce8' : '#8ec6e6';
      ctx.beginPath();
      ctx.moveTo(cx, coreY - 9);
      ctx.lineTo(cx + 7, coreY);
      ctx.lineTo(cx, coreY + 9);
      ctx.lineTo(cx - 7, coreY);
      ctx.closePath();
      ctx.fill();

      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = active ? 'rgba(94, 252, 232, 0.95)' : 'rgba(182, 224, 248, 0.72)';
      ctx.fillText(active ? 'CP SAVED' : 'CP', cx, cp.y - 4);

      ctx.restore();
    }
  }

  _drawGoalBeacon(ctx, state) {
    const { goal } = state.level;
    const { theme } = GAME_CONFIG;
    const cx = goal.x + goal.width / 2;
    const baseY = goal.y + goal.height;
    const pulse = 0.5 + 0.5 * Math.sin(state.ambientTime * 3.4);

    ctx.save();

    // Vertical extraction beam
    const beamGrad = ctx.createLinearGradient(0, goal.y - 120, 0, baseY);
    beamGrad.addColorStop(0, 'rgba(124, 232, 255, 0)');
    beamGrad.addColorStop(0.6, `rgba(124, 232, 255, ${(0.14 + pulse * 0.1).toFixed(3)})`);
    beamGrad.addColorStop(1, 'rgba(124, 232, 255, 0.34)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(cx - 18, goal.y - 120, 36, goal.height + 120);

    // Base pedestal
    ctx.fillStyle = '#123452';
    ctx.strokeStyle = 'rgba(168, 240, 255, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(goal.x + 6, baseY - 14, goal.width - 12, 14, 4);
    ctx.fill();
    ctx.stroke();

    // Pylon spine
    ctx.fillStyle = '#1e4e73';
    ctx.fillRect(cx - 5, goal.y + 18, 10, goal.height - 32);

    // Floating crystalline core
    const coreY = goal.y + 22 + Math.sin(state.ambientTime * 2.5) * 4;
    ctx.fillStyle = theme.beaconGlow;
    ctx.beginPath();
    ctx.arc(cx, coreY, 18 + pulse * 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = theme.beaconCore;
    ctx.beginPath();
    ctx.moveTo(cx, coreY - 13);
    ctx.lineTo(cx + 10, coreY);
    ctx.lineTo(cx, coreY + 13);
    ctx.lineTo(cx - 10, coreY);
    ctx.closePath();
    ctx.fill();

    // Label tag
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(202, 244, 255, 0.82)';
    ctx.fillText('BEACON', cx, goal.y - 6);

    ctx.restore();
  }

  _drawPlayer(ctx, state) {
    const p = state.player;
    const { theme } = GAME_CONFIG;
    const cx = p.x + p.width / 2;
    const bottomY = p.y + p.height;
    const dir = p.facingBlend ?? p.facing ?? 1;
    const facingSign = dir >= 0 ? 1 : -1;
    const windSigned = state.environment ? state.environment.wind.signedVelocity : 0;
    const reducedMotion =
      typeof state.isReducedMotion === 'function' && state.isReducedMotion();
    const isRecovery = Boolean(state.recoveryTransition?.active);

    // Ground contact shadow & landing shock ring
    if (p.onGround) {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 12, 0.56)';
      ctx.beginPath();
      ctx.ellipse(cx, bottomY + 1, p.width * 0.52 * (p.squashX || 1), 4.2, 0, 0, Math.PI * 2);
      ctx.fill();

      if (p.landPulse > 0.02) {
        const ringR = 14 + (1 - p.landPulse) * 24;
        ctx.strokeStyle = `rgba(250, 204, 21, ${(p.landPulse * 0.45).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(cx, bottomY, ringR, 4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(cx, bottomY);
    ctx.scale(p.squashX || 1, p.squashY || 1);
    ctx.rotate(p.leanAngle || 0);

    // Subtle restrained golden rim halo so the dark silhouette stays readable in blizzards & shadow
    const haloGrad = ctx.createRadialGradient(0, -28, 4, 0, -28, 34);
    haloGrad.addColorStop(0, 'rgba(250, 204, 21, 0.14)');
    haloGrad.addColorStop(0.6, 'rgba(124, 232, 255, 0.06)');
    haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(0, -28, 34, 0, Math.PI * 2);
    ctx.fill();

    const idleBob =
      p.onGround && p.strideBlend < 0.15 && !reducedMotion
        ? Math.sin((p.idleTime || state.ambientTime) * 2.6) * 1.15
        : 0;
    const walkBob =
      p.onGround && p.strideBlend > 0.05
        ? -Math.abs(Math.sin(p.walkCycle)) * 2.2 * p.strideBlend
        : 0;
    const bodyOffsetY = idleBob + walkBob;

    // 1. Flowing Scalloped Dark Cape (idle flutter, run trail, jump flare, fall wing-spread, land billow)
    const speedRatio = Math.min(1, Math.abs(p.vx) / 340);
    const capeBackDir = -facingSign;
    const waveFreq = reducedMotion ? 0 : state.ambientTime * 5.2 + (p.walkCycle || 0) * 0.6;
    const idleWave = reducedMotion ? 0 : Math.sin(state.ambientTime * 3.0) * 2.4;
    const runBillow = Math.sin(waveFreq) * (2.2 + speedRatio * 3.8);
    const landFlare = (p.landPulse || 0) * 9;
    const fallLift = !p.onGround ? Math.max(-9, Math.min(20, p.vy * 0.036)) : 0;
    const airSpread = !p.onGround ? 10 : isRecovery ? 8 : 0;

    const collarX = capeBackDir * 4;
    const collarY = -34 + bodyOffsetY;
    const capeReach =
      15 + speedRatio * 14 + airSpread + landFlare + Math.abs(windSigned) * 7;
    const capeTipX = capeBackDir * capeReach + windSigned * 11 - p.vx * 0.025;
    const capeTipY = -6 + bodyOffsetY - fallLift + runBillow * 0.55 + idleWave * 0.5;
    const midOuterX =
      capeBackDir * (capeReach * 0.68) + windSigned * 6 - p.vx * 0.015;
    const midOuterY = -22 + bodyOffsetY - fallLift * 0.5 + idleWave * 0.4;

    const capeGrad = ctx.createLinearGradient(0, collarY, capeTipX, capeTipY);
    capeGrad.addColorStop(0, '#070b12');
    capeGrad.addColorStop(0.65, '#121926');
    capeGrad.addColorStop(1, '#1d2738');

    const pointA_X = capeTipX;
    const pointA_Y = capeTipY;
    const pointB_X = capeTipX * 0.62;
    const pointB_Y = Math.min(-2, capeTipY + 3.5 + runBillow * 0.3);
    const pointC_X = capeTipX * 0.25;
    const pointC_Y = Math.min(-3, -6 + bodyOffsetY - fallLift * 0.35 + idleWave * 0.3);

    ctx.fillStyle = capeGrad;
    ctx.strokeStyle = '#020408';
    ctx.lineWidth = 1.3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(facingSign * 5, collarY);
    ctx.lineTo(collarX, collarY);
    ctx.quadraticCurveTo(midOuterX, midOuterY, pointA_X, pointA_Y);
    ctx.quadraticCurveTo(
      (pointA_X + pointB_X) * 0.5,
      Math.min(pointA_Y, pointB_Y) - 4,
      pointB_X,
      pointB_Y
    );
    ctx.quadraticCurveTo(
      (pointB_X + pointC_X) * 0.5,
      Math.min(pointB_Y, pointC_Y) - 3.5,
      pointC_X,
      pointC_Y
    );
    ctx.lineTo(facingSign * 2, -16 + bodyOffsetY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle golden rim accent along cape leading edge for snow/shadow separation
    ctx.strokeStyle = theme.playerRim;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(collarX, collarY);
    ctx.quadraticCurveTo(midOuterX, midOuterY, pointA_X, pointA_Y);
    ctx.stroke();

    // 2. Articulated Armored Legs & Tactical Boots
    let leftFootX = -4.5;
    let rightFootX = 4.5;
    let leftFootY = -2;
    let rightFootY = -2;

    if (p.losingFooting && !p.onGround) {
      const flail = reducedMotion ? 2 : Math.sin(state.ambientTime * 22) * 6.5;
      leftFootX = -6.5 + flail;
      rightFootX = 6.5 - flail;
      leftFootY = -4 - Math.abs(flail) * 0.35;
      rightFootY = -4 - Math.abs(flail) * 0.35;
    } else if (!p.onGround) {
      const lift = p.vy < 0 ? -4 : -1;
      leftFootX = -5 - facingSign * 2;
      rightFootX = 5 - facingSign * 1;
      leftFootY = -4 + lift;
      rightFootY = -2;
    } else if (p.isSliding) {
      leftFootX = -8;
      rightFootX = 8;
    } else {
      const stride = Math.sin(p.walkCycle) * 7 * (p.strideBlend || 0);
      leftFootX = -4.5 - stride;
      rightFootX = 4.5 + stride;
      leftFootY = -2 - Math.max(0, -Math.cos(p.walkCycle)) * 3 * (p.strideBlend || 0);
      rightFootY = -2 - Math.max(0, Math.cos(p.walkCycle)) * 3 * (p.strideBlend || 0);
    }

    // Dark suit legs with charcoal outline
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#03060c';
    ctx.lineWidth = 7.4;
    ctx.beginPath();
    ctx.moveTo(-4, -17 + bodyOffsetY);
    ctx.lineTo(leftFootX, leftFootY);
    ctx.moveTo(4, -17 + bodyOffsetY);
    ctx.lineTo(rightFootX, rightFootY);
    ctx.stroke();

    ctx.strokeStyle = '#18202c';
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.moveTo(-4, -17 + bodyOffsetY);
    ctx.lineTo(leftFootX, leftFootY);
    ctx.moveTo(4, -17 + bodyOffsetY);
    ctx.lineTo(rightFootX, rightFootY);
    ctx.stroke();

    // Armored combat boots with metallic cuff highlight
    for (const [fx, fy] of [
      [leftFootX, leftFootY],
      [rightFootX, rightFootY],
    ]) {
      ctx.fillStyle = '#0a0e16';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.roundRect(fx - 3.6, fy - 2.6, 7.6, 4.4, 1.5);
      ctx.fill();
      ctx.stroke();
    }

    // 3. Back Arm Swing (with scalloped gauntlet fin)
    const armSwing = p.onGround
      ? Math.sin(p.walkCycle) * 6 * (p.strideBlend || 0)
      : p.losingFooting
        ? -9
        : -4;
    const backHandX = -dir * 7 - armSwing;
    const backHandY = -20 + bodyOffsetY + (p.losingFooting ? -7 : 0);

    ctx.strokeStyle = '#03060c';
    ctx.lineWidth = 5.8;
    ctx.beginPath();
    ctx.moveTo(-dir * 5, -31 + bodyOffsetY);
    ctx.lineTo(backHandX, backHandY);
    ctx.stroke();

    ctx.strokeStyle = '#141c28';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-dir * 5, -31 + bodyOffsetY);
    ctx.lineTo(backHandX, backHandY);
    ctx.stroke();

    // 4. Charcoal-Black Armored Torso with Metallic Chest Plating
    const torsoGrad = ctx.createLinearGradient(-12, -37 + bodyOffsetY, 12, -14 + bodyOffsetY);
    torsoGrad.addColorStop(0, '#273244');
    torsoGrad.addColorStop(0.45, '#17202d');
    torsoGrad.addColorStop(1, '#0c111a');

    ctx.fillStyle = torsoGrad;
    ctx.strokeStyle = '#020408';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-12.5, -35 + bodyOffsetY);
    ctx.lineTo(12.5, -35 + bodyOffsetY);
    ctx.lineTo(10.5, -14 + bodyOffsetY);
    ctx.lineTo(-10.5, -14 + bodyOffsetY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle metallic shoulder & pectoral armor sheen
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-10.5, -33.5 + bodyOffsetY);
    ctx.lineTo(10.5, -33.5 + bodyOffsetY);
    ctx.moveTo(-7, -29 + bodyOffsetY);
    ctx.lineTo(-1.5, -26.5 + bodyOffsetY);
    ctx.moveTo(7, -29 + bodyOffsetY);
    ctx.lineTo(1.5, -26.5 + bodyOffsetY);
    ctx.stroke();

    // Recognizable Bat-Shaped Chest Emblem (subtle golden oval + crisp black bat crest)
    const emblemX = dir * 2.2;
    const emblemY = -26.5 + bodyOffsetY;
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.ellipse(emblemX, emblemY, 6.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#05080f';
    ctx.beginPath();
    ctx.moveTo(emblemX, emblemY - 2.4);
    ctx.lineTo(emblemX + 1.1, emblemY - 1.2);
    ctx.lineTo(emblemX + 4.8, emblemY - 1.9);
    ctx.lineTo(emblemX + 3.1, emblemY + 0.4);
    ctx.lineTo(emblemX + 4.0, emblemY + 1.6);
    ctx.lineTo(emblemX + 1.5, emblemY + 0.9);
    ctx.lineTo(emblemX, emblemY + 2.4);
    ctx.lineTo(emblemX - 1.5, emblemY + 0.9);
    ctx.lineTo(emblemX - 4.0, emblemY + 1.6);
    ctx.lineTo(emblemX - 3.1, emblemY + 0.4);
    ctx.lineTo(emblemX - 4.8, emblemY - 1.9);
    ctx.lineTo(emblemX - 1.1, emblemY - 1.2);
    ctx.closePath();
    ctx.fill();

    // 5. Golden-Yellow Utility Belt & Buckle
    const beltY = -18.5 + bodyOffsetY;
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = '#422006';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.roundRect(-11, beltY, 22, 4.2, 1.4);
    ctx.fill();
    ctx.stroke();

    // Segmented utility pouches & central buckle
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-8.5, beltY + 0.7, 3.5, 2.8);
    ctx.fillRect(5, beltY + 0.7, 3.5, 2.8);
    ctx.fillRect(-2.4 + dir * 0.8, beltY - 0.3, 4.8, 4.8);

    // 6. Front Arm & Scalloped Gauntlet
    const frontHandX = dir * 8.5 + armSwing;
    const frontHandY = p.losingFooting
      ? -38 + bodyOffsetY + (reducedMotion ? 0 : Math.sin(state.ambientTime * 20) * 3.5)
      : p.isSliding
        ? -24 + bodyOffsetY
        : -19 + bodyOffsetY;

    ctx.strokeStyle = '#03060c';
    ctx.lineWidth = 5.8;
    ctx.beginPath();
    ctx.moveTo(dir * 5, -31 + bodyOffsetY);
    ctx.lineTo(frontHandX, frontHandY);
    ctx.stroke();

    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(dir * 5, -31 + bodyOffsetY);
    ctx.lineTo(frontHandX, frontHandY);
    ctx.stroke();

    // Metallic wrist gauntlet & subtle golden knuckle/edge glint
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(frontHandX, frontHandY, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.playerRim;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // 7. Black Bat Cowl, Pointed Ears, Jaw Cutout & Expressive White Eye Slits
    const headY = -41 + bodyOffsetY;
    const earSweep = -facingSign * 1.4;

    ctx.fillStyle = '#090d14';
    ctx.strokeStyle = '#020408';
    ctx.lineWidth = 1.2;

    // Base rounded cowl cranium
    ctx.beginPath();
    ctx.arc(0, headY, 9.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Left & right pointed bat ears seamlessly merged on top of cowl
    ctx.beginPath();
    ctx.moveTo(-8.4, headY - 2.5);
    ctx.lineTo(-8.8 + earSweep, headY - 15.0);
    ctx.lineTo(-2.0, headY - 7.8);
    ctx.lineTo(2.0, headY - 7.8);
    ctx.lineTo(8.8 + earSweep, headY - 15.0);
    ctx.lineTo(8.4, headY - 2.5);
    ctx.closePath();
    ctx.fill();

    // Crisp outer outline on ear silhouette
    ctx.beginPath();
    ctx.moveTo(-8.4, headY - 2.5);
    ctx.lineTo(-8.8 + earSweep, headY - 15.0);
    ctx.lineTo(-2.0, headY - 7.8);
    ctx.moveTo(2.0, headY - 7.8);
    ctx.lineTo(8.8 + earSweep, headY - 15.0);
    ctx.lineTo(8.4, headY - 2.5);
    ctx.stroke();

    // Golden rim light along upper cowl & ear tips for blizzard/snow visibility
    ctx.strokeStyle = theme.playerRim;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(-8.8 + earSweep, headY - 15.0);
    ctx.lineTo(-2.0, headY - 7.8);
    ctx.lineTo(2.0, headY - 7.8);
    ctx.lineTo(8.8 + earSweep, headY - 15.0);
    ctx.stroke();

    // Subtle metallic cowl brow plate
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, headY, 7.6, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.stroke();

    // Exposed chin / jaw cutout
    const lookX = dir * 3.8;
    ctx.fillStyle = '#d6b092';
    ctx.beginPath();
    ctx.roundRect(lookX - 3.6, headY + 2.2, 7.2, 5.2, 2.2);
    ctx.fill();

    // Expressive angled white cowl eye slits
    const slitColor = p.losingFooting ? '#fde047' : theme.playerVisor;
    ctx.fillStyle = slitColor;
    ctx.beginPath();
    if (facingSign >= 0) {
      // Forward & slightly angled determined white bat-eyes
      ctx.moveTo(lookX - 2.6, headY - 3.2);
      ctx.lineTo(lookX + 0.6, headY - 1.8);
      ctx.lineTo(lookX - 2.2, headY - 1.1);
      ctx.closePath();

      ctx.moveTo(lookX + 1.8, headY - 1.8);
      ctx.lineTo(lookX + 5.2, headY - 3.2);
      ctx.lineTo(lookX + 4.8, headY - 1.1);
      ctx.closePath();
    } else {
      ctx.moveTo(lookX - 5.2, headY - 3.2);
      ctx.lineTo(lookX - 1.8, headY - 1.8);
      ctx.lineTo(lookX - 4.8, headY - 1.1);
      ctx.closePath();

      ctx.moveTo(lookX - 0.6, headY - 1.8);
      ctx.lineTo(lookX + 2.6, headY - 3.2);
      ctx.lineTo(lookX + 2.2, headY - 1.1);
      ctx.closePath();
    }
    ctx.fill();

    ctx.restore();

    // Lost-footing / slipping visual cue above player
    if (p.losingFooting && state.mode === GAME_STATES.PLAYING) {
      ctx.save();
      const blink = 0.6 + 0.4 * Math.sin(state.ambientTime * 16);
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = p.onGround
        ? `rgba(253, 230, 138, ${blink.toFixed(3)})`
        : `rgba(251, 113, 133, ${blink.toFixed(3)})`;
      ctx.fillText(
        p.onGround ? '! SLIPPING' : '! LOST FOOTING',
        cx,
        p.y - 12
      );
      ctx.restore();
    }
  }

  _drawParticles(ctx, state) {
    // Frost puffs & beacon extraction bursts
    for (const puff of state.frostPuffs) {
      const alpha = Math.max(0, puff.life / puff.maxLife) * 0.78;
      ctx.fillStyle =
        puff.tint === 'gold'
          ? `rgba(253, 224, 71, ${alpha.toFixed(3)})`
          : `rgba(196, 244, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp foreground falling snow layer (depth === 2)
    this._drawSnowLayer(ctx, state, 2, 2);

    // Dynamic cornice icy shards & snow chunks
    for (const d of state.debrisParticles) {
      const alpha = Math.max(0, Math.min(1, (d.life / d.maxLife) * 1.3));
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rotation);

      if (d.kind === 'shard') {
        ctx.fillStyle = `rgba(168, 244, 255, ${alpha.toFixed(3)})`;
        ctx.strokeStyle = `rgba(232, 251, 255, ${(alpha * 0.8).toFixed(3)})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(0, -d.size);
        ctx.lineTo(d.size * 0.7, d.size * 0.35);
        ctx.lineTo(-d.size * 0.55, d.size * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(230, 248, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(0, 0, d.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  _drawCornices(ctx, state) {
    const cornices = state.environment?.cornices;
    if (!cornices || cornices.length === 0) return;

    for (const cor of cornices) {
      const dir = cor.side === 'left' ? 1 : -1;
      const baseFloorY = cor.anchorFloorY ?? cor.y + 50;
      const spurW = 20;

      ctx.save();

      // Glacial ice spur anchoring the cornice rim to the shelf below
      const spurX = cor.side === 'left' ? cor.x - spurW : cor.x;
      const spurGrad = ctx.createLinearGradient(0, cor.y, 0, baseFloorY);
      spurGrad.addColorStop(0, '#2a628d');
      spurGrad.addColorStop(1, '#0d2640');
      ctx.fillStyle = spurGrad;
      ctx.beginPath();
      ctx.moveTo(spurX, baseFloorY);
      ctx.lineTo(spurX, cor.y + 4);
      ctx.lineTo(cor.x, cor.y);
      ctx.lineTo(cor.x, baseFloorY);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(168, 240, 255, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Compute cornice overhang scale & animation offsets
      let scale = 1;
      let offsetX = 0;
      let offsetY = 0;
      let alpha = 1;

      const shakeScale =
        typeof state.getShakeScale === 'function' ? state.getShakeScale() : 1;
      const flutter = Math.sin(state.ambientTime * 2.3 + cor.swayPhase) * 1.1;

      if (cor.phase === 'cracking') {
        const vib = (0.8 + cor.crackProgress * 2.2) * shakeScale;
        offsetX = (Math.random() - 0.5) * vib;
        offsetY = cor.crackProgress * 3 + (Math.random() - 0.5) * vib;
      } else if (cor.phase === 'shearing') {
        offsetX = dir * cor.shearProgress * 18;
        offsetY = cor.shearProgress * 24;
        scale = Math.max(0.2, 1 - cor.shearProgress * 0.75);
        alpha = Math.max(0, 1 - cor.shearProgress);
      } else if (cor.phase === 'regrowing') {
        scale = 0.22 + cor.regrowProgress * 0.78;
        alpha = 0.35 + cor.regrowProgress * 0.65;
      }

      ctx.translate(cor.x + offsetX, cor.y + offsetY + flutter * 0.4);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;

      // Sculpted overhanging snow cornice curve
      const tipX = dir * cor.width;
      const h = cor.height;
      const snowGrad = ctx.createLinearGradient(0, -4, tipX, h);
      snowGrad.addColorStop(0, '#eefaff');
      snowGrad.addColorStop(0.65, '#bfefff');
      snowGrad.addColorStop(1, '#6cc7e8');

      ctx.fillStyle =
        cor.phase === 'cracking'
          ? 'rgba(254, 240, 199, 0.96)'
          : snowGrad;

      ctx.beginPath();
      ctx.moveTo(-dir * 16, 0);
      ctx.quadraticCurveTo(dir * (cor.width * 0.55), -6, tipX, h * 0.35);
      ctx.quadraticCurveTo(dir * (cor.width * 0.55), h * 0.95, 0, h * 0.72);
      ctx.lineTo(-dir * 16, h * 0.45);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle =
        cor.phase === 'cracking'
          ? 'rgba(251, 191, 36, 0.9)'
          : 'rgba(218, 248, 255, 0.75)';
      ctx.lineWidth = cor.phase === 'cracking' ? 1.8 : 1.2;
      ctx.stroke();

      // Fracture lines during warning phase
      if (cor.phase === 'cracking') {
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(dir * 3, 1);
        ctx.lineTo(dir * 9, h * 0.36);
        ctx.lineTo(dir * 5, h * 0.64);
        ctx.stroke();
      }

      ctx.restore();

      // Warning badge above cracking cornice
      if (cor.phase === 'cracking') {
        ctx.save();
        const blink = 0.6 + 0.4 * Math.sin(state.ambientTime * 15);
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = `rgba(253, 230, 138, ${blink.toFixed(3)})`;
        ctx.fillText('⚠ SHEAR', cor.x + dir * 12, cor.y - 12);
        ctx.restore();
      }
    }
  }

  _drawSpotlight(ctx, state) {
    const { spotlight } = state;
    const { width, height } = GAME_CONFIG.canvas;
    const { theme } = GAME_CONFIG;

    // 1. Render optimized half-resolution darkness mask onto offscreen lightCanvas
    const lctx = this._lightCtx;
    const s = this._lightScale;
    const lw = this._lightCanvas.width;
    const lh = this._lightCanvas.height;

    lctx.save();
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, lw, lh);
    lctx.fillStyle = `rgba(2, 9, 20, ${spotlight.darknessAlpha.toFixed(3)})`;
    lctx.fillRect(0, 0, lw, lh);

    // Cut out illuminated zones cleanly with smooth radial falloff
    lctx.globalCompositeOperation = 'destination-out';

    const ox = spotlight.originX * s;
    const oy = spotlight.originY * s;
    const rScaled = spotlight.radius * s;
    const softEdge = spotlight.coneHalfAngle + 0.08;
    const leftCut = spotlight.angle - softEdge;
    const rightCut = spotlight.angle + softEdge;

    const coneCutGrad = lctx.createRadialGradient(ox, oy, 8 * s, ox, oy, rScaled);
    coneCutGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    coneCutGrad.addColorStop(0.7, 'rgba(255, 255, 255, 0.96)');
    coneCutGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    lctx.beginPath();
    lctx.moveTo(ox, oy);
    lctx.arc(ox, oy, rScaled, leftCut, rightCut);
    lctx.closePath();
    lctx.fillStyle = coneCutGrad;
    lctx.fill();

    // Soft close-range player headlamp aura so footing remains readable
    const px = spotlight.playerCenterX * s;
    const py = spotlight.playerCenterY * s;
    const auraR = spotlight.playerAuraRadius * s;
    const auraGrad = lctx.createRadialGradient(px, py, 4 * s, px, py, auraR);
    auraGrad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    auraGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.42)');
    auraGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    lctx.fillStyle = auraGrad;
    lctx.beginPath();
    lctx.arc(px, py, auraR, 0, Math.PI * 2);
    lctx.fill();

    lctx.restore();

    // Composite darkness mask over the arena
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this._lightCanvas, 0, 0, width, height);

    // 2. Projector housing (for fixed focal mount) or player emitter halo
    if (spotlight.focalMode === 'point') {
      ctx.fillStyle = '#153a5b';
      ctx.strokeStyle = 'rgba(166, 240, 255, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(spotlight.originX - 18, 0, 36, 24, [0, 0, 8, 8]);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = '#c8f6ff';
    ctx.beginPath();
    ctx.arc(
      spotlight.originX,
      spotlight.focalMode === 'point' ? spotlight.originY - 6 : spotlight.originY,
      spotlight.focalMode === 'point' ? 7 : 4.5,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // 3. Blue-white volumetric spotlight cone & crisp ray edges
    const leftAngle = spotlight.angle - spotlight.coneHalfAngle;
    const rightAngle = spotlight.angle + spotlight.coneHalfAngle;
    const lx = spotlight.originX + Math.cos(leftAngle) * spotlight.radius;
    const ly = spotlight.originY + Math.sin(leftAngle) * spotlight.radius;
    const rx = spotlight.originX + Math.cos(rightAngle) * spotlight.radius;
    const ry = spotlight.originY + Math.sin(rightAngle) * spotlight.radius;

    const beamGrad = ctx.createRadialGradient(
      spotlight.originX,
      spotlight.originY,
      10,
      spotlight.originX,
      spotlight.originY,
      spotlight.radius
    );
    beamGrad.addColorStop(0, 'rgba(212, 249, 255, 0.24)');
    beamGrad.addColorStop(0.55, theme.spotlightColor);
    beamGrad.addColorStop(1, 'rgba(166, 240, 255, 0)');

    ctx.beginPath();
    ctx.moveTo(spotlight.originX, spotlight.originY);
    ctx.arc(spotlight.originX, spotlight.originY, spotlight.radius, leftAngle, rightAngle);
    ctx.closePath();
    ctx.fillStyle = beamGrad;
    ctx.fill();

    ctx.strokeStyle = theme.spotlightEdge;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(spotlight.originX, spotlight.originY);
    ctx.lineTo(lx, ly);
    ctx.moveTo(spotlight.originX, spotlight.originY);
    ctx.lineTo(rx, ry);
    ctx.stroke();

    // 4. Icy atmospheric diamond-dust motes shimmering inside the illuminated beam
    for (const mote of spotlight.motes) {
      const illum = spotlight.getIlluminationFactor(mote.x, mote.y);
      if (illum <= 0.16) continue;
      const shimmer = 0.45 + 0.55 * Math.sin(state.ambientTime * 3.8 + mote.phase);
      const alpha = illum * shimmer * 0.72;
      ctx.fillStyle = `rgba(214, 249, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.size * (0.75 + illum * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Off-cone visibility indicators for darkened objectives
    this._drawOffConeIndicators(ctx, state);

    ctx.restore();
  }

  _drawOffConeIndicators(ctx, state) {
    if (state.mode !== GAME_STATES.PLAYING) return;

    const { spotlight, level } = state;
    const goal = level.goal;
    const gx = goal.x + goal.width * 0.5;
    const gy = goal.y + goal.height * 0.5;
    const pulse = 0.5 + 0.5 * Math.sin(state.ambientTime * 4.2);

    // Extraction Beacon ping & directional compass when outside the illuminated area
    if (!spotlight.isPointIlluminated(gx, gy, 0.24)) {
      ctx.save();
      ctx.strokeStyle = `rgba(124, 232, 255, ${(0.38 + pulse * 0.35).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(gx, gy - 10, 14 + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(182, 245, 255, 0.85)';
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('BEACON', gx, gy - 32);

      // Directional chevron orbiting player toward Extraction Beacon
      const dx = gx - spotlight.playerCenterX;
      const dy = gy - spotlight.playerCenterY;
      const dist = Math.hypot(dx, dy);
      if (dist > 70) {
        const dirAngle = Math.atan2(dy, dx);
        const ringR = 54;
        const cx = spotlight.playerCenterX + Math.cos(dirAngle) * ringR;
        const cy = spotlight.playerCenterY + Math.sin(dirAngle) * ringR;

        ctx.translate(cx, cy);
        ctx.rotate(dirAngle);
        ctx.fillStyle = 'rgba(124, 232, 255, 0.82)';
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-4, -5);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-4, 5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Off-cone subtle telemetry ping on darkened gyroscopes
    state.gyroscopes.forEach((gyro, idx) => {
      if (spotlight.isPointIlluminated(gyro.x, gyro.y, 0.22)) return;

      ctx.save();
      const color = gyro.isAligned
        ? 'rgba(94, 252, 232, 0.55)'
        : 'rgba(251, 191, 36, 0.58)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(gyro.x, gyro.y, 16 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = color;
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      const tag = state.gyroscopes.length > 1 ? `[${idx + 1}] ` : '';
      ctx.fillText(`${tag}${gyro.isAligned ? 'LOCKED' : 'GIMBAL'}`, gyro.x, gyro.y - 24);
      ctx.restore();
    });

    // Off-cone alert ping if any darkened bridge enters warning/critical stability
    for (const plat of state.tiltingPlatforms) {
      const px = plat.getCenterX();
      const py = plat.getCenterY();
      if (spotlight.isPointIlluminated(px, py, 0.22)) continue;
      if (plat.zone === 'safe') continue;

      ctx.save();
      const alertColor = plat.zone === 'critical' ? '#fb7185' : '#fbbf24';
      ctx.strokeStyle = alertColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, 18 + pulse * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = alertColor;
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `${plat.laneLabel || 'BRIDGE'} · ${Math.round(plat.stability)}%`,
        px,
        py + 30
      );
      ctx.restore();
    }

    // Off-cone warning ping on cracking/shearing snow cornices
    const activeCor = state.environment?.getSummary().activeCornice;
    if (activeCor && !spotlight.isPointIlluminated(activeCor.x, activeCor.y, 0.22)) {
      ctx.save();
      const isShear = activeCor.phase === 'shearing';
      const corColor = isShear ? '#fb7185' : '#fbbf24';
      ctx.strokeStyle = corColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(activeCor.x, activeCor.y, 16 + pulse * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = corColor;
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(isShear ? '❄ SHEAR' : '⚠ CORNICE', activeCor.x, activeCor.y - 20);
      ctx.restore();
    }
  }

  _drawEnvironmentalFeedback(ctx, state) {
    if (state.mode !== GAME_STATES.PLAYING || !state.environment) return;

    const env = state.environment.getSummary();
    const { width, height } = GAME_CONFIG.canvas;
    const reducedMotion =
      typeof state.isReducedMotion === 'function' && state.isReducedMotion();

    // Subtle edge pulse when a jolt or cornice shear impacts (skipped under reduced motion)
    if (!reducedMotion && (state.impactFlash || 0) > 0.02) {
      ctx.save();
      const edgeGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        width * 0.28,
        width * 0.5,
        height * 0.5,
        width * 0.65
      );
      edgeGrad.addColorStop(0, 'rgba(251, 191, 36, 0)');
      edgeGrad.addColorStop(
        1,
        `rgba(251, 146, 60, ${(state.impactFlash * 0.22).toFixed(3)})`
      );
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Subtle horizontal wind gust streaks across the arena
    if (env.windStrength > 0.12) {
      ctx.save();
      const alpha = Math.min(0.28, env.windStrength * 0.34);
      ctx.strokeStyle = `rgba(166, 240, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';

      const speed = env.windDirection * 240 * (0.6 + env.windStrength);
      for (let i = 0; i < 9; i += 1) {
        const y = 140 + i * 44;
        const rawX = (i * 193 + state.ambientTime * speed) % (width + 180);
        const x = rawX < -90 ? rawX + width + 180 : rawX;
        const len = 36 + (i % 3) * 24 * env.windStrength;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len * env.windDirection, y + 3);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Telegraph banner before and during a major seismic jolt or cornice shear
    const showJolt = env.joltPhase === 'warning' || env.joltPhase === 'active';
    const showCornice =
      env.cornicePhase === 'warning' || env.cornicePhase === 'shearing';

    if (showJolt || showCornice) {
      ctx.save();
      const isCornice = !showJolt && showCornice;
      const isWarning = isCornice
        ? env.cornicePhase === 'warning'
        : env.joltPhase === 'warning';
      const dir = isCornice
        ? (env.activeCornice?.direction ?? 1)
        : env.joltDirection;
      const arrow = dir < 0 ? '◀' : '▶';
      const pulse = isWarning
        ? 0.65 + 0.35 * Math.sin(state.ambientTime * 16)
        : 0.9;
      const boxW = 268;
      const boxH = 34;
      const bx = width * 0.5 - boxW * 0.5;
      const by = 84;

      ctx.fillStyle = isWarning
        ? `rgba(42, 28, 10, ${(0.78 * pulse).toFixed(3)})`
        : 'rgba(64, 18, 28, 0.86)';
      ctx.strokeStyle = isWarning ? '#fbbf24' : '#fb7185';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = isWarning ? '#fde68a' : '#fecdd3';
      const labelText = isCornice
        ? isWarning
          ? `⚠ CORNICE SHEAR · ${env.activeCornice?.laneLabel || 'RIM'} ${arrow}`
          : `❄ SNOW SHEAR IMPACT · ${env.activeCornice?.laneLabel || 'RIM'} ${arrow}`
        : isWarning
          ? `⚠ SEISMIC JOLT INCOMING ${arrow}`
          : `⚡ EXTERNAL JOLT SURGE ${arrow}`;
      ctx.fillText(labelText, width * 0.5, by + 16);

      // Progress bar showing imminent impact or active surge decay
      const fillRatio = isCornice
        ? isWarning
          ? env.corniceWarningProgress
          : env.corniceEnvelope
        : isWarning
          ? env.joltWarningProgress
          : env.joltEnvelope;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(bx + 14, by + 23, boxW - 28, 4);
      ctx.fillStyle = isWarning ? '#fbbf24' : '#fb7185';
      ctx.fillRect(bx + 14, by + 23, (boxW - 28) * fillRatio, 4);

      ctx.restore();
    }
  }

  _drawCheckpointAndRecoveryOverlay(ctx, state) {
    const { width, height } = GAME_CONFIG.canvas;

    // Floating checkpoint-saved confirmation banner
    if (state.mode === GAME_STATES.PLAYING && state.checkpointBanner.timer > 0) {
      const alpha = Math.min(1, state.checkpointBanner.timer * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      const boxW = 280;
      const boxH = 30;
      const bx = width * 0.5 - boxW * 0.5;
      const by = 124;

      ctx.fillStyle = 'rgba(7, 46, 44, 0.88)';
      ctx.strokeStyle = '#5efce8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#9bfef2';
      ctx.fillText(
        `✓ CHECKPOINT SAVED · ${state.checkpointBanner.label.toUpperCase()}`,
        width * 0.5,
        by + 19
      );
      ctx.restore();
    }

    // Short icy recovery transition veil & banner
    const rec = state.recoveryTransition;
    if (rec && rec.active) {
      const progress = 1 - Math.max(0, rec.timer / Math.max(0.01, rec.duration));
      const veilAlpha = Math.sin(progress * Math.PI) * 0.68;

      ctx.save();
      ctx.fillStyle = `rgba(6, 22, 38, ${veilAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);

      const boxW = 360;
      const boxH = 56;
      const bx = width * 0.5 - boxW * 0.5;
      const by = height * 0.5 - boxH * 0.5;
      ctx.fillStyle = 'rgba(7, 25, 44, 0.94)';
      ctx.strokeStyle = '#7ce8ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 13px "Space Grotesk", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#b6f5ff';
      ctx.fillText(
        `Recovering at Checkpoint: ${rec.label}`,
        width * 0.5,
        by + 24
      );
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#7ce8ff';
      ctx.fillText(
        `${rec.reason} Restoring platform & explorer state...`,
        width * 0.5,
        by + 42
      );
      ctx.restore();
    }
  }

  _drawVictoryTransition(ctx, state) {
    const vic = state.victoryTransition;
    if (!vic || !vic.active) return;

    const { width, height } = GAME_CONFIG.canvas;
    const progress = 1 - Math.max(0, vic.timer / Math.max(0.01, vic.duration));
    const easeOut = 1 - Math.pow(1 - progress, 3);

    ctx.save();

    // Expanding luminous extraction beam at beacon
    const beamW = 36 + easeOut * 140;
    const beamGrad = ctx.createLinearGradient(
      vic.beaconX - beamW * 0.5,
      0,
      vic.beaconX + beamW * 0.5,
      0
    );
    beamGrad.addColorStop(0, 'rgba(124, 232, 255, 0)');
    beamGrad.addColorStop(0.5, `rgba(190, 250, 255, ${(0.55 * (1 - progress * 0.35)).toFixed(3)})`);
    beamGrad.addColorStop(1, 'rgba(124, 232, 255, 0)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(vic.beaconX - beamW * 0.5, 0, beamW, height);

    // Concentric extraction shockwaves
    for (let ring = 0; ring < 2; ring += 1) {
      const rp = (progress + ring * 0.22) % 1;
      const r = 24 + rp * 220;
      ctx.strokeStyle =
        ring === 0
          ? `rgba(94, 252, 232, ${((1 - rp) * 0.78).toFixed(3)})`
          : `rgba(253, 224, 71, ${((1 - rp) * 0.52).toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(vic.beaconX, vic.beaconY, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Soft icy-bright fade near transition handoff to Victory screen
    if (progress > 0.55) {
      const fadeAlpha = ((progress - 0.55) / 0.45) * 0.42;
      ctx.fillStyle = `rgba(182, 245, 255, ${fadeAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  _drawPointerReticle(ctx, state) {
    if (state.mode !== GAME_STATES.PLAYING || !state.pointer.active) return;

    const { x, y } = state.pointer;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = 'rgba(124, 232, 255, 0.62)';
    ctx.lineWidth = 1.25;

    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.lineTo(-6, 0);
    ctx.moveTo(6, 0);
    ctx.lineTo(15, 0);
    ctx.moveTo(0, -15);
    ctx.lineTo(0, -6);
    ctx.moveTo(0, 6);
    ctx.lineTo(0, 15);
    ctx.stroke();

    ctx.restore();
  }
}
