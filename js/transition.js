// ============================================================================
// Animierter Retro-LCD Pixel-Übergang (~380 ms, feines zufälliges Pixel-Rauschen)
// ============================================================================

// 4 klassische LCD-Grüntöne als [R, G, B] für blitzschnelles ImageData-Static-Rauschen
const LCD_SHADES_RGB = [
  [168, 184, 150], // #a8b896 (hellstes LCD-Grün)
  [135, 153, 120], // #879978 (mittel-hell)
  [56, 72, 48],    // #384830 (dunkelgrün)
  [22, 32, 20],    // #162014 (tiefstes LCD-Schwarzgrün)
];

// Deutlich feinere Pixelblöcke (max 10 px statt 20 px)
const BLOCK_STEPS_IN = [2, 4, 6, 8, 10];
const BLOCK_STEPS_OUT = [10, 8, 6, 4, 2];

export class PixelTransition {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.offscreen = document.createElement('canvas');
    this.offCtx = this.offscreen.getContext('2d');
    this.active = false;
    this.rafId = null;
  }

  /**
   * Plays a snappy ~380 ms fine random LCD pixel-noise dissolve:
   * 0..190 ms: screen bursts into fine random 4-shade LCD static noise
   * 190 ms: executes `onMidpoint()` cleanly under full pixel static
   * 190..380 ms: static noise clears sharply onto the new screen
   */
  play(onMidpoint, durationMs = 380) {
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
    let frameCounter = ((Math.random() * 0x7fffffff) | 0) ^ 0x5bd1e995;

    const tick = (now) => {
      const elapsed = Math.max(0, now - startTime);
      const p = Math.max(0, Math.min(1, elapsed / durationMs));

      if (p >= 0.5 && !swapped) {
        swapped = true;
        if (onMidpoint) onMidpoint();
      }

      frameCounter = (frameCounter + 1) | 0;
      this.drawFrame(w, h, p, frameCounter);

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

  drawFrame(w, h, p, frameSeed) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;

    const inPhase = p < 0.5;
    const localT = Math.max(0, Math.min(1, inPhase ? p * 2 : (p - 0.5) * 2));

    const steps = inPhase ? BLOCK_STEPS_IN : BLOCK_STEPS_OUT;
    const stepIdx = Math.max(0, Math.min(steps.length - 1, Math.floor(localT * steps.length)));
    const block = steps[stepIdx] || 4;

    // Smoothly ramp static density up to 100% around midpoint, then clear out
    const coverage = inPhase
      ? Math.min(1, Math.pow(localT, 0.85) * 1.18)
      : Math.max(0, 1 - Math.pow(localT, 0.9) * 1.14);
    if (coverage <= 0.01) return;

    const cols = Math.max(1, Math.ceil(w / block));
    const rows = Math.max(1, Math.ceil(h / block));

    if (this.offscreen.width !== cols || this.offscreen.height !== rows) {
      this.offscreen.width = cols;
      this.offscreen.height = rows;
    }

    const img = this.offCtx.createImageData(cols, rows);
    const data = img.data;
    const total = cols * rows;
    const threshold = Math.round(coverage * 255);

    // Fast xorshift32 PRNG per frame for authentic uncorrelated LCD static noise
    let rng = (frameSeed * 1664525 + 1013904223) | 0;
    if (rng === 0) rng = 0x12345678;

    for (let i = 0; i < total; i++) {
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;

      const p4 = i << 2;
      if ((rng & 255) > threshold) {
        data[p4 + 3] = 0;
        continue;
      }

      // Uncorrelated random selection across all 4 classic LCD green shades
      const shade = LCD_SHADES_RGB[(rng >>> 8) & 3];
      data[p4] = shade[0];
      data[p4 + 1] = shade[1];
      data[p4 + 2] = shade[2];
      data[p4 + 3] = 255;
    }

    this.offCtx.putImageData(img, 0, 0);
    ctx.drawImage(this.offscreen, 0, 0, cols, rows, 0, 0, cols * block, rows * block);
  }
}
