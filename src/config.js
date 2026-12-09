/**
 * Central configuration, state enums, visual theme constants,
 * and declarative level definitions for Glacier Gyroscope.
 */

export const GAME_STATES = Object.freeze({
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  VICTORY: 'victory',
  FAILURE: 'failure',
});

export const GAME_CONFIG = Object.freeze({
  canvas: {
    width: 1280,
    height: 720,
    maxDpr: 2,
  },
  physics: {
    gravity: 1550,
    maxFallSpeed: 980,
    crevasseKillY: 735,
    maxDeltaSeconds: 0.05,
  },
  player: {
    width: 34,
    height: 52,
    moveAccel: 2550,
    airAccel: 1850,
    maxSpeed: 335,
    groundFriction: 2250,
    airFriction: 550,
    jumpVelocity: 645,
    coyoteTime: 0.11,
    jumpBufferTime: 0.11,
  },
  stability: {
    max: 100,
    bridgeDrainPerSec: 4.5,
    recoveryPerSec: 8.0,
    tremorInterval: 9.0,
    tremorDuration: 1.5,
    tremorDrainPerSec: 3.5,
  },
  atmosphere: {
    snowCount: 72,
    starCount: 44,
  },
  theme: {
    skyTop: '#040d1a',
    skyMid: '#0a2038',
    skyHorizon: '#143959',
    auroraPrimary: 'rgba(92, 225, 230, 0.14)',
    auroraSecondary: 'rgba(130, 198, 255, 0.10)',
    mountainFar: '#0b2136',
    mountainMid: '#102e4a',
    iceSurfaceTop: '#c4f2ff',
    iceSurfaceMid: '#58b4db',
    iceBodyTop: '#1c4d73',
    iceBodyBottom: '#0a1e33',
    iceEdgeStroke: 'rgba(196, 244, 255, 0.65)',
    platformIceTop: '#d7f7ff',
    platformBridgeTop: '#7ce8ff',
    platformBridgeBody: '#1b4768',
    crevasseTop: 'rgba(3, 10, 20, 0.72)',
    crevasseBottom: '#01050b',
    crevasseMist: 'rgba(108, 229, 255, 0.14)',
    spotlightColor: 'rgba(166, 240, 255, 0.14)',
    spotlightEdge: 'rgba(166, 240, 255, 0.28)',
    shadowVeil: 'rgba(2, 8, 17, 0.34)',
    playerCoat: '#38bdf8',
    playerTrim: '#e0f7ff',
    playerVisor: '#7ce8ff',
    beaconCore: '#7ce8ff',
    beaconGlow: 'rgba(108, 229, 255, 0.35)',
  },
});

/**
 * Easy-to-extend level architecture.
 * Future phases can attach full gimbal ring parameters to `platforms` (kind: 'bridge')
 * and `gyroAnchors` without restructuring the arena pipeline.
 */
export const LEVELS = [
  {
    id: 1,
    code: '01',
    name: 'Outer Ice Shelf',
    objective: 'Cross the crevasse shelf to reach the Extraction Beacon.',
    initialStability: 100,
    spawn: { x: 86, y: 500 },
    goal: { x: 1148, y: 472, width: 54, height: 88 },
    floors: [
      { id: 'f1', x: 0, y: 560, width: 380, height: 160, kind: 'glacier' },
      { id: 'f2', x: 525, y: 560, width: 255, height: 160, kind: 'glacier' },
      { id: 'f3', x: 925, y: 560, width: 355, height: 160, kind: 'glacier' },
    ],
    crevasses: [
      { id: 'c1', x: 380, width: 145, label: 'Crevasse Alpha' },
      { id: 'c2', x: 780, width: 145, label: 'Crevasse Beta' },
    ],
    platforms: [
      { id: 'p1', x: 225, y: 472, width: 120, height: 22, kind: 'ice' },
      { id: 'b1', x: 396, y: 522, width: 114, height: 22, kind: 'bridge', maxTiltDeg: 4 },
      { id: 'p2', x: 794, y: 492, width: 116, height: 22, kind: 'ice' },
    ],
    gyroAnchors: [
      { x: 453, y: 533, radius: 34, label: 'Gimbal Node 01' },
    ],
    spotlight: {
      originX: 640,
      originY: 36,
      baseAngle: Math.PI / 2,
      sweepAmplitude: 0.56,
      sweepSpeed: 0.45,
      coneHalfAngle: 0.26,
      range: 820,
    },
  },
  {
    id: 2,
    code: '02',
    name: 'Twin Crevasse Span',
    objective: 'Navigate the suspended bridge platforms across both crevasses.',
    initialStability: 100,
    spawn: { x: 74, y: 510 },
    goal: { x: 1152, y: 472, width: 54, height: 88 },
    floors: [
      { id: 'f1', x: 0, y: 570, width: 270, height: 150, kind: 'glacier' },
      { id: 'f2', x: 545, y: 510, width: 165, height: 210, kind: 'glacier' },
      { id: 'f3', x: 1010, y: 560, width: 270, height: 160, kind: 'glacier' },
    ],
    crevasses: [
      { id: 'c1', x: 270, width: 275, label: 'West Chasm' },
      { id: 'c2', x: 710, width: 300, label: 'East Chasm' },
    ],
    platforms: [
      { id: 'b1', x: 292, y: 526, width: 108, height: 20, kind: 'bridge', maxTiltDeg: 5 },
      { id: 'p1', x: 426, y: 472, width: 102, height: 20, kind: 'ice' },
      { id: 'p2', x: 738, y: 462, width: 110, height: 20, kind: 'ice' },
      { id: 'b2', x: 884, y: 516, width: 108, height: 20, kind: 'bridge', maxTiltDeg: 5 },
    ],
    gyroAnchors: [
      { x: 346, y: 536, radius: 32, label: 'Gimbal Node 01' },
      { x: 938, y: 526, radius: 32, label: 'Gimbal Node 02' },
    ],
    spotlight: {
      originX: 628,
      originY: 36,
      baseAngle: Math.PI / 2,
      sweepAmplitude: 0.68,
      sweepSpeed: 0.58,
      coneHalfAngle: 0.24,
      range: 840,
    },
  },
  {
    id: 3,
    code: '03',
    name: 'Glacial Spire Crossing',
    objective: 'Ascend the fractured ice ledges above the central abyss.',
    initialStability: 100,
    spawn: { x: 70, y: 520 },
    goal: { x: 1164, y: 472, width: 54, height: 88 },
    floors: [
      { id: 'f1', x: 0, y: 580, width: 230, height: 140, kind: 'glacier' },
      { id: 'f2', x: 1085, y: 560, width: 195, height: 160, kind: 'glacier' },
    ],
    crevasses: [
      { id: 'c1', x: 230, width: 855, label: 'Great Rift' },
    ],
    platforms: [
      { id: 'p1', x: 264, y: 515, width: 116, height: 22, kind: 'ice' },
      { id: 'p2', x: 438, y: 446, width: 118, height: 22, kind: 'ice' },
      { id: 'b1', x: 616, y: 386, width: 132, height: 22, kind: 'bridge', maxTiltDeg: 6 },
      { id: 'p3', x: 806, y: 454, width: 118, height: 22, kind: 'ice' },
      { id: 'p4', x: 966, y: 518, width: 102, height: 22, kind: 'ice' },
    ],
    gyroAnchors: [
      { x: 682, y: 397, radius: 38, label: 'Apex Gimbal' },
    ],
    spotlight: {
      originX: 640,
      originY: 34,
      baseAngle: Math.PI / 2,
      sweepAmplitude: 0.78,
      sweepSpeed: 0.66,
      coneHalfAngle: 0.23,
      range: 860,
    },
  },
];
