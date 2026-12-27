import { WORLD } from './config.js';

/**
 * Unified Pointer Events controller for smooth touch & mouse drawing.
 */
export class InputHandler {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.activePointerId = null;
    this.lastX = 0;
    this.lastY = 0;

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
    this.callbacks.onStrokeSegment(pos.x, pos.y, pos.x, pos.y);
  }

  onPointerMove(event) {
    if (event.pointerId !== this.activePointerId) return;
    if (!this.callbacks.canDraw()) {
      this.activePointerId = null;
      return;
    }

    event.preventDefault();

    // Use coalesced events if available for ultra-smooth high-Hz curves on mobile
    const events = typeof event.getCoalescedEvents === 'function'
      ? event.getCoalescedEvents()
      : [event];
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
    this.activePointerId = null;
    try {
      if (this.canvas.hasPointerCapture(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore
    }
  }

  cancelStroke() {
    this.activePointerId = null;
  }
}
