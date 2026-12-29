import { WORLD } from './config.js';

/**
 * Unified Pointer Events controller for smooth touch & mouse drawing.
 * Supports freehand mode and "Lineal-Zwang" straight-line mode (drag preview -> commit on release).
 */
export class InputHandler {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.activePointerId = null;
    this.lastX = 0;
    this.lastY = 0;
    this.rulerActive = false;
    this.rulerStartX = 0;
    this.rulerStartY = 0;

    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  toWorldCoords(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * WORLD.width;
    const y = ((event.clientY - rect.top) / rect.height) * WORLD.height;
    return {
      x: Math.max(0, Math.min(WORLD.width, x)),
      y: Math.max(0, Math.min(WORLD.height, y)),
    };
  }

  isRulerMode() {
    return typeof this.callbacks.isRulerMode === 'function' && this.callbacks.isRulerMode();
  }

  emitRulerPreview(line) {
    if (typeof this.callbacks.onRulerPreview === 'function') {
      this.callbacks.onRulerPreview(line);
    }
  }

  onPointerDown(event) {
    if (event.target !== this.canvas) return;
    if (!this.callbacks.canDraw()) return;
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') {
      return;
    }
    if (this.activePointerId !== null) return;

    event.preventDefault();
    this.activePointerId = event.pointerId;
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }

    const pos = this.toWorldCoords(event);
    this.lastX = pos.x;
    this.lastY = pos.y;
    if (typeof this.callbacks.onDrawingActiveChange === 'function') {
      this.callbacks.onDrawingActiveChange(true);
    }

    if (this.isRulerMode()) {
      this.rulerActive = true;
      this.rulerStartX = pos.x;
      this.rulerStartY = pos.y;
      this.emitRulerPreview({ x0: pos.x, y0: pos.y, x1: pos.x, y1: pos.y });
    } else {
      this.rulerActive = false;
      if (typeof this.callbacks.onStrokeStart === 'function') {
        this.callbacks.onStrokeStart();
      }
      this.callbacks.onStrokeSegment(pos.x, pos.y, pos.x, pos.y);
    }
  }

  onPointerMove(event) {
    if (event.pointerId !== this.activePointerId) return;
    if (!this.callbacks.canDraw()) {
      this.cancelStroke();
      return;
    }

    event.preventDefault();

    if (this.rulerActive) {
      const pos = this.toWorldCoords(event);
      this.lastX = pos.x;
      this.lastY = pos.y;
      this.emitRulerPreview({
        x0: this.rulerStartX,
        y0: this.rulerStartY,
        x1: pos.x,
        y1: pos.y,
      });
      return;
    }

    // Use coalesced events if available for ultra-smooth high-Hz curves on mobile
    const events =
      typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [event];
    const list = events.length > 0 ? events : [event];

    for (let i = 0; i < list.length; i++) {
      const pos = this.toWorldCoords(list[i]);
      this.callbacks.onStrokeSegment(this.lastX, this.lastY, pos.x, pos.y);
      this.lastX = pos.x;
      this.lastY = pos.y;
    }
  }

  onPointerUp(event) {
    if (event.pointerId !== this.activePointerId) return;

    const wasRuler = this.rulerActive;
    const startX = this.rulerStartX;
    const startY = this.rulerStartY;
    const pos = this.toWorldCoords(event);

    this.activePointerId = null;
    this.rulerActive = false;
    this.emitRulerPreview(null);

    try {
      if (this.canvas.hasPointerCapture(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore
    }

    if (wasRuler && event.type === 'pointerup' && this.callbacks.canDraw()) {
      if (typeof this.callbacks.onStrokeStart === 'function') {
        this.callbacks.onStrokeStart();
      }
      this.callbacks.onStrokeSegment(startX, startY, pos.x, pos.y);
      if (typeof this.callbacks.onStrokeEnd === 'function') {
        this.callbacks.onStrokeEnd();
      }
    } else if (!wasRuler) {
      if (typeof this.callbacks.onStrokeEnd === 'function') {
        this.callbacks.onStrokeEnd();
      }
    }
    if (typeof this.callbacks.onDrawingActiveChange === 'function') {
      this.callbacks.onDrawingActiveChange(false);
    }
  }

  cancelStroke() {
    const hadPointer = this.activePointerId !== null;
    const wasActive = hadPointer && !this.rulerActive;
    this.activePointerId = null;
    this.rulerActive = false;
    this.emitRulerPreview(null);
    if (wasActive && typeof this.callbacks.onStrokeEnd === 'function') {
      this.callbacks.onStrokeEnd();
    }
    if (hadPointer && typeof this.callbacks.onDrawingActiveChange === 'function') {
      this.callbacks.onDrawingActiveChange(false);
    }
  }
}
