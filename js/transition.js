// ============================================================================
// Animierter Retro-LCD Pixel-Übergang (~390 ms) bei Screen-Wechseln
// ============================================================================

const LCD_SHADES = ['#a8b896', '#879978', '#384830', '#162014'];
const BLOCK_STEPS_IN = [6, 12, 20, 32, 46];
const BLOCK_STEPS_OUT = [46, 32, 20, 12, 6];

export class PixelTransition {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.active = false;
    this.rafId = null;
  }

  /**
   * Plays a snappy ~390 ms pixelation dissolve:
   * 0..195 ms: screen pixelates into increasingly coarse LCD blocks
   * 195 ms: executes `onMidpoint()` cleanly under full pixelation
   * 195..390 ms: resolves back down to crisp sharp UI
   */
  play(onMidpoint, durationMs = 390) {
    if (!this.canvas || !this.ctx) {
      if (onMidpoint) onMidpoint();
      return;
    }

    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const rect = this.canvas.parentElement.getBoundingClientRect();
    const w = Math.max(180, Math.round(rect.width));
    const h = Math.max(320, Math.round(rect.height));
    this.canvas.width = w;
    this.canvas.height = h;
    this.canvas.classList.remove('hidden');

    this.active = true;
    const startTime = performance.now();
    let swapped = false;
    const seed = (Math.random() * 1000) | 0;

    const tick = (now) => {
      const elapsed = now - startTime;
      const p = Math.min(1, elapsed / durationMs);

      if (p >= 0.5 && !swapped) {
        swapped = true;
        if (onMidpoint) onMidpoint();
      }

      this.drawFrame(w, h, p, seed);

      if (p < 1) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.ctx.clearRect(0, 0, w, h);
        this.canvas.classList.add('hidden');
        this.active = false;
        this.rafId = null;
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  drawFrame(w, h, p, seed) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;

    const inPhase = p < 0.5;
    const localT = inPhase ? p * 2 : (p - 0.5) * 2; // 0 -> 1 inside each half

    // Step through discrete retro pixel block sizes
    const steps = inPhase ? BLOCK_STEPS_IN : BLOCK_STEPS_OUT;
    const stepIdx = Math.min(steps.length - 1, Math.floor(localT * steps.length));
    const block = steps[stepIdx];

    // Coverage ramps cleanly from 0 -> 1.05 (solid at peak) -> 0
    const coverage = inPhase ? Math.min(1, localT * 1.18) : Math.max(0, 1 - localT * 1.12);
    if (coverage <= 0.01) return;

    const cols = Math.ceil(w / block);
    const rows = Math.ceil(h / block);

    for (let r = 0; r < rows; r++) {
      const y = r * block;
      for (let c = 0; c < cols; c++) {
        // Deterministic Bayer-like retro dither hash so pixels dissolve evenly across screen
        const hash = (((c * 37 + r * 73 + seed) ^ (c * r * 13)) & 31) / 31;
        if (hash > coverage) continue;

        // Near peak, bias toward deeper LCD greens for a snappy Game-Boy screen-wipe feel
        const shadeBias = coverage > 0.85 ? 2 : 0;
        const shadeIdx = Math.min(
          3,
          Math.floor((((c + r + stepIdx + shadeBias) & 3) + (coverage > 0.7 ? 1 : 0)) % 4)
        );
        ctx.fillStyle = LCD_SHADES[shadeIdx];
        ctx.fillRect(c * block, y, block, block);
      }
    }
  }
}
