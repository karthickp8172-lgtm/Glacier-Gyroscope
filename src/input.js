import { GAME_CONFIG } from './config.js';

const PREVENT_DEFAULT_KEYS = new Set([
  'Space',
  'Tab',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/**
 * Handles keyboard and mouse input, mapping pointer coordinates to logical canvas space.
 */
export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.keysDown = new Set();
    this.keysJustPressed = new Set();
    this.gameplayCapture = false;

    this.pointer = {
      x: GAME_CONFIG.canvas.width * 0.5,
      y: GAME_CONFIG.canvas.height * 0.5,
      active: false,
      down: false,
      justClicked: false,
      wheelDelta: 0,
    };

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onBlur = this._handleBlur.bind(this);
    this._onMouseMove = this._handleMouseMove.bind(this);
    this._onMouseLeave = this._handleMouseLeave.bind(this);
    this._onMouseDown = this._handleMouseDown.bind(this);
    this._onMouseUp = this._handleMouseUp.bind(this);
    this._onWheel = this._handleWheel.bind(this);
    this._onTouchStart = this._handleTouchStart.bind(this);
    this._onTouchMove = this._handleTouchMove.bind(this);
    this._onTouchEnd = this._handleTouchEnd.bind(this);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);

    this.canvas.addEventListener('mousemove', this._onMouseMove);
    this.canvas.addEventListener('mouseleave', this._onMouseLeave);
    this.canvas.addEventListener('mousedown', this._onMouseDown);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
    this.canvas.addEventListener('touchstart', this._onTouchStart, { passive: false });
    this.canvas.addEventListener('touchmove', this._onTouchMove, { passive: false });
    window.addEventListener('touchend', this._onTouchEnd);
    window.addEventListener('touchcancel', this._onTouchEnd);
    window.addEventListener('mouseup', this._onMouseUp);
  }

  setGameplayCapture(active) {
    this.gameplayCapture = Boolean(active);
  }

  _handleKeyDown(event) {
    const activeTag = document.activeElement?.tagName;
    const uiControlFocused =
      activeTag === 'BUTTON' || activeTag === 'INPUT' || activeTag === 'SELECT';

    if (this.gameplayCapture && !uiControlFocused && PREVENT_DEFAULT_KEYS.has(event.code)) {
      event.preventDefault();
    }

    if (!this.keysDown.has(event.code)) {
      this.keysJustPressed.add(event.code);
    }
    this.keysDown.add(event.code);
  }

  _handleKeyUp(event) {
    this.keysDown.delete(event.code);
  }

  _handleBlur() {
    this.keysDown.clear();
    this.keysJustPressed.clear();
    this.pointer.down = false;
  }

  _updatePointerCoords(event) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const scaleX = GAME_CONFIG.canvas.width / rect.width;
    const scaleY = GAME_CONFIG.canvas.height / rect.height;

    this.pointer.x = Math.max(
      0,
      Math.min(GAME_CONFIG.canvas.width, (event.clientX - rect.left) * scaleX)
    );
    this.pointer.y = Math.max(
      0,
      Math.min(GAME_CONFIG.canvas.height, (event.clientY - rect.top) * scaleY)
    );
    this.pointer.active = true;
  }

  _handleMouseMove(event) {
    this._updatePointerCoords(event);
  }

  _handleMouseLeave() {
    this.pointer.active = false;
  }

  _handleMouseDown(event) {
    if (event.button !== 0) return;
    this._updatePointerCoords(event);
    this.pointer.down = true;
    this.pointer.justClicked = true;
  }

  _handleMouseUp(event) {
    if (event.button !== 0) return;
    this.pointer.down = false;
  }

  _handleWheel(event) {
    event.preventDefault();
    this._updatePointerCoords(event);
    this.pointer.wheelDelta += Math.sign(event.deltaY);
  }

  _handleTouchStart(event) {
    if (!event.touches || event.touches.length === 0) return;
    if (this.gameplayCapture) {
      event.preventDefault();
    }
    this._updatePointerCoords(event.touches[0]);
    this.pointer.down = true;
    this.pointer.justClicked = true;
  }

  _handleTouchMove(event) {
    if (!event.touches || event.touches.length === 0) return;
    if (this.gameplayCapture) {
      event.preventDefault();
    }
    this._updatePointerCoords(event.touches[0]);
  }

  _handleTouchEnd() {
    this.pointer.down = false;
  }

  isDown(code) {
    return this.keysDown.has(code);
  }

  wasPressed(code) {
    return this.keysJustPressed.has(code);
  }

  /**
   * Returns normalized horizontal movement intent (-1, 0, or +1).
   */
  getMoveAxis() {
    const left = this.isDown('ArrowLeft') || this.isDown('KeyA');
    const right = this.isDown('ArrowRight') || this.isDown('KeyD');
    if (left === right) return 0;
    return right ? 1 : -1;
  }

  wasJumpPressed() {
    return (
      this.wasPressed('Space') ||
      this.wasPressed('ArrowUp') ||
      this.wasPressed('KeyW')
    );
  }

  wasPausePressed() {
    return this.wasPressed('KeyP') || this.wasPressed('Escape');
  }

  wasRestartPressed() {
    return this.wasPressed('KeyR');
  }

  wasHelpPressed() {
    return this.wasPressed('KeyH');
  }

  wasMutePressed() {
    return this.wasPressed('KeyM');
  }

  /**
   * Returns outer gimbal torque intent (-1 CCW, 0, +1 CW) via Q / E.
   */
  getOuterGyroAxis() {
    const ccw = this.isDown('KeyQ');
    const cw = this.isDown('KeyE');
    if (ccw === cw) return 0;
    return cw ? 1 : -1;
  }

  /**
   * Returns inner gimbal torque intent (-1 CCW, 0, +1 CW) via Z/C or J/L.
   */
  getInnerGyroAxis() {
    const ccw = this.isDown('KeyZ') || this.isDown('KeyJ');
    const cw = this.isDown('KeyC') || this.isDown('KeyL');
    if (ccw === cw) return 0;
    return cw ? 1 : -1;
  }

  isPrecisionModifierDown() {
    return this.isDown('ShiftLeft') || this.isDown('ShiftRight');
  }

  wasCycleGyroPressed() {
    return this.wasPressed('Tab');
  }

  getDirectGyroSelection() {
    if (this.wasPressed('Digit1')) return 0;
    if (this.wasPressed('Digit2')) return 1;
    if (this.wasPressed('Digit3')) return 2;
    return -1;
  }

  endFrame() {
    this.keysJustPressed.clear();
    this.pointer.justClicked = false;
    this.pointer.wheelDelta = 0;
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.canvas.removeEventListener('mousemove', this._onMouseMove);
    this.canvas.removeEventListener('mouseleave', this._onMouseLeave);
    this.canvas.removeEventListener('mousedown', this._onMouseDown);
    this.canvas.removeEventListener('wheel', this._onWheel);
    this.canvas.removeEventListener('touchstart', this._onTouchStart);
    this.canvas.removeEventListener('touchmove', this._onTouchMove);
    window.removeEventListener('touchend', this._onTouchEnd);
    window.removeEventListener('touchcancel', this._onTouchEnd);
    window.removeEventListener('mouseup', this._onMouseUp);
  }
}
