// ============================================================================
// Retro-Pixel-Laden Modul: Animierter Händler am Tresen, 12x12 Modul-Icons
// & Physisches Pixel-Rubbellos (Canvas destination-out + Brösel-Partikel)
// ============================================================================

const LCD = {
  lightest: '#a8b896',
  highlight: '#bfcfad',
  light: '#879978',
  dark: '#384830',
  darkest: '#162014',
};

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

// ============================================================================
// 1. Animierter Retro-Pixel-Händler am Tresen (56x38 logische Pixel)
// ============================================================================
export class ShopkeeperAnimator {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.running = false;
    this.rafId = null;
    this.startTime = 0;
    this.happyTimer = 0;
    this.brokeTimer = 0;
    this.lastFrame = 0;

    if (this.canvas) {
      this.canvas.width = 56;
      this.canvas.height = 38;
    }
  }

  start() {
    if (!this.canvas || !this.ctx || this.running) return;
    this.running = true;
    this.startTime = performance.now();
    this.lastFrame = this.startTime;
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      if (this.happyTimer > 0) this.happyTimer = Math.max(0, this.happyTimer - dt);
      if (this.brokeTimer > 0) this.brokeTimer = Math.max(0, this.brokeTimer - dt);

      this.draw((now - this.startTime) / 1000);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  triggerHappy() {
    this.brokeTimer = 0;
    this.happyTimer = 1.15;
  }

  triggerBroke() {
    this.happyTimer = 0;
    this.brokeTimer = 0.85;
  }

  draw(t) {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    // 1. Dithered shop back wall
    px(ctx, 0, 0, 56, 38, LCD.light);
    ctx.fillStyle = '#7a8c6c';
    for (let y = 0; y < 27; y += 2) {
      for (let x = (y % 4 === 0 ? 0 : 1); x < 56; x += 2) {
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // 2. Back shelves with tiny pixel potions & mystery card stacks
    px(ctx, 2, 11, 15, 2, LCD.darkest);
    px(ctx, 3, 11, 13, 1, LCD.dark);
    // Potion flasks on left shelf
    px(ctx, 4, 6, 4, 5, LCD.darkest);
    px(ctx, 5, 7, 2, 3, '#c92a2a');
    px(ctx, 5, 5, 2, 1, '#cfd9e3');
    px(ctx, 10, 7, 4, 4, LCD.darkest);
    px(ctx, 11, 8, 2, 2, '#38d9ff');
    px(ctx, 11, 6, 2, 1, '#cfd9e3');

    px(ctx, 40, 11, 14, 2, LCD.darkest);
    px(ctx, 41, 11, 12, 1, LCD.dark);
    // Card booster packs on right shelf
    px(ctx, 42, 5, 5, 6, LCD.darkest);
    px(ctx, 43, 6, 3, 4, '#cfd9e3');
    px(ctx, 44, 7, 1, 2, LCD.darkest);
    px(ctx, 48, 5, 5, 6, LCD.darkest);
    px(ctx, 49, 6, 3, 4, '#e8b931');
    px(ctx, 50, 7, 1, 2, LCD.darkest);

    // 3. Animated Pixel Shopkeeper (hooded retro merchant with square pixel glasses!)
    const bob =
      this.happyTimer > 0
        ? Math.floor(Math.sin(t * 24) * 1.6)
        : Math.floor(t * 1.5) % 2 === 0
          ? 0
          : 1;
    const shakeX =
      this.brokeTimer > 0 ? Math.round(Math.sin(t * 36) * 1.2) : 0;
    const blinkCycle = t % 3.6;
    const isBlinking = blinkCycle > 3.42 && this.happyTimer <= 0;

    const ox = 20 + shakeX;
    const oy = 7 + bob;

    // Cloak / Hood silhouette
    px(ctx, ox + 3, oy, 10, 2, LCD.darkest);
    px(ctx, ox + 1, oy + 2, 14, 11, LCD.darkest);
    px(ctx, ox, oy + 13, 16, 8, LCD.darkest);

    // Hood interior & robe shading
    px(ctx, ox + 3, oy + 1, 10, 2, LCD.dark);
    px(ctx, ox + 2, oy + 3, 12, 10, LCD.dark);
    px(ctx, ox + 1, oy + 13, 14, 7, LCD.dark);
    px(ctx, ox + 2, oy + 13, 12, 2, '#4f6344');

    // Warm golden clasp on cloak
    px(ctx, ox + 7, oy + 15, 2, 2, '#e8b931');

    // Face inside hood
    px(ctx, ox + 4, oy + 4, 8, 8, LCD.lightest);
    px(ctx, ox + 4, oy + 4, 8, 1, LCD.light);

    // Iconic square retro pixel glasses + blinking/happy eyes
    px(ctx, ox + 4, oy + 6, 4, 3, LCD.darkest);
    px(ctx, ox + 8, oy + 6, 4, 3, LCD.darkest);
    px(ctx, ox + 7, oy + 7, 2, 1, LCD.darkest); // bridge

    if (this.happyTimer > 0) {
      // Happy squinting "^ ^" gleam behind glasses
      px(ctx, ox + 5, oy + 7, 2, 1, '#fff48a');
      px(ctx, ox + 9, oy + 7, 2, 1, '#fff48a');
    } else if (isBlinking) {
      // Blinking closed eyelids
      px(ctx, ox + 5, oy + 7, 2, 1, LCD.light);
      px(ctx, ox + 9, oy + 7, 2, 1, LCD.light);
    } else {
      // Bright pixel glint in glasses
      px(ctx, ox + 5, oy + 7, 2, 1, LCD.highlight);
      px(ctx, ox + 9, oy + 7, 2, 1, LCD.highlight);
      px(ctx, ox + 6, oy + 7, 1, 1, '#ffffff');
      px(ctx, ox + 10, oy + 7, 1, 1, '#ffffff');
    }

    // Little smile / mustache
    if (this.happyTimer > 0) {
      px(ctx, ox + 6, oy + 10, 4, 1, LCD.darkest);
      px(ctx, ox + 7, oy + 11, 2, 1, LCD.darkest);
    } else {
      px(ctx, ox + 6, oy + 10, 4, 1, LCD.dark);
    }

    // Cheerful sparkles when happy OR sweat drop when broke
    if (this.happyTimer > 0 && Math.floor(t * 14) % 2 === 0) {
      px(ctx, ox - 3, oy + 2, 3, 1, '#fff48a');
      px(ctx, ox - 2, oy + 1, 1, 3, '#fff48a');
      px(ctx, ox + 16, oy + 3, 3, 1, '#fff48a');
      px(ctx, ox + 17, oy + 2, 1, 3, '#fff48a');
    } else if (this.brokeTimer > 0) {
      px(ctx, ox + 14, oy + 4, 2, 3, '#5ceeff');
      px(ctx, ox + 14, oy + 4, 1, 1, '#ffffff');
    }

    // 4. Foreground Retro Counter Desk + Small Display Cards on Counter
    px(ctx, 0, 26, 56, 2, LCD.darkest);
    px(ctx, 0, 28, 56, 10, LCD.dark);
    px(ctx, 0, 28, 56, 2, '#4e6143');
    // Pixel wood/LCD counter panel trim
    px(ctx, 3, 31, 50, 5, LCD.darkest);
    px(ctx, 4, 32, 48, 3, LCD.light);
    px(ctx, 4, 32, 48, 1, LCD.lightest);
    // Tiny silver & gold scratch tickets displayed on counter top
    px(ctx, 6, 23, 7, 4, LCD.darkest);
    px(ctx, 7, 24, 5, 2, '#cfd9e3');
    px(ctx, 43, 23, 7, 4, LCD.darkest);
    px(ctx, 44, 24, 5, 2, '#e8b931');
  }
}

// ============================================================================
// 2. Crisp 12x12 Pixel-Art Icons for Shop Modules & Scratch Tickets
// ============================================================================
export function renderShopIcon(canvas, iconId) {
  if (!canvas) return;
  canvas.width = 12;
  canvas.height = 12;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  px(ctx, 0, 0, 12, 12, LCD.lightest);

  switch (iconId) {
    case 'startInk': {
      // Vertical ink drop / bottle
      px(ctx, 4, 1, 4, 2, LCD.darkest);
      px(ctx, 3, 3, 6, 8, LCD.darkest);
      px(ctx, 4, 4, 4, 6, LCD.dark);
      px(ctx, 5, 5, 1, 3, LCD.highlight);
      break;
    }
    case 'baseWallHp': {
      // Brick wall block
      px(ctx, 1, 2, 10, 8, LCD.darkest);
      px(ctx, 2, 3, 3, 2, LCD.dark);
      px(ctx, 6, 3, 4, 2, LCD.dark);
      px(ctx, 2, 6, 4, 3, LCD.dark);
      px(ctx, 7, 6, 3, 3, LCD.dark);
      break;
    }
    case 'baseHeartHp': {
      // Crisp pixel red heart
      px(ctx, 2, 3, 3, 2, '#c92a2a');
      px(ctx, 7, 3, 3, 2, '#c92a2a');
      px(ctx, 2, 5, 8, 2, '#c92a2a');
      px(ctx, 3, 7, 6, 2, '#c92a2a');
      px(ctx, 5, 9, 2, 1, '#c92a2a');
      px(ctx, 3, 4, 1, 1, '#ff9494');
      break;
    }
    case 'elementDamage': {
      // Flame + lightning icon
      px(ctx, 5, 1, 2, 2, '#e64c12');
      px(ctx, 3, 3, 6, 4, '#ff6a14');
      px(ctx, 4, 7, 4, 3, '#e64c12');
      px(ctx, 5, 4, 2, 4, '#ffeb57');
      break;
    }
    case 'goldMultiplier': {
      // Gleaming gold coin
      px(ctx, 3, 1, 6, 10, LCD.darkest);
      px(ctx, 2, 3, 8, 6, LCD.darkest);
      px(ctx, 3, 2, 6, 8, '#e8b931');
      px(ctx, 4, 3, 2, 3, '#fff08a');
      px(ctx, 6, 4, 1, 4, '#9e7011');
      break;
    }
    case 'luck': {
      // 4-point pixel star
      px(ctx, 5, 1, 2, 10, LCD.darkest);
      px(ctx, 1, 5, 10, 2, LCD.darkest);
      px(ctx, 3, 3, 6, 6, '#e8b931');
      px(ctx, 5, 2, 2, 8, '#fff48a');
      px(ctx, 2, 5, 8, 2, '#fff48a');
      break;
    }
    case 'threeCards': {
      // Fanned 3 cards (+1 card slot premium emblem)
      px(ctx, 1, 3, 4, 7, LCD.darkest);
      px(ctx, 2, 4, 2, 5, '#cfd9e3');
      px(ctx, 7, 3, 4, 7, LCD.darkest);
      px(ctx, 8, 4, 2, 5, '#cfd9e3');
      px(ctx, 4, 1, 4, 8, LCD.darkest);
      px(ctx, 5, 2, 2, 6, '#e8b931');
      break;
    }
    case 'reroll': {
      // Pixel die
      px(ctx, 2, 2, 8, 8, LCD.darkest);
      px(ctx, 3, 3, 6, 6, LCD.highlight);
      px(ctx, 4, 4, 1, 1, LCD.darkest);
      px(ctx, 7, 4, 1, 1, LCD.darkest);
      px(ctx, 5, 5, 2, 2, LCD.darkest);
      px(ctx, 4, 7, 1, 1, LCD.darkest);
      px(ctx, 7, 7, 1, 1, LCD.darkest);
      break;
    }
    case 'ban': {
      // Crimson X badge
      px(ctx, 2, 2, 8, 8, LCD.darkest);
      px(ctx, 3, 3, 6, 6, '#c92a2a');
      px(ctx, 4, 4, 1, 1, '#fff8e6');
      px(ctx, 7, 4, 1, 1, '#fff8e6');
      px(ctx, 5, 5, 2, 2, '#fff8e6');
      px(ctx, 4, 7, 1, 1, '#fff8e6');
      px(ctx, 7, 7, 1, 1, '#fff8e6');
      break;
    }
    case 'startElement': {
      // 3-element triad dots
      px(ctx, 4, 1, 4, 4, '#ff6a14');
      px(ctx, 1, 7, 4, 4, '#38d9ff');
      px(ctx, 7, 7, 4, 4, '#48c932');
      break;
    }
    case 'silver': {
      // Silver Scratch-Off mystery ticket
      px(ctx, 1, 1, 10, 10, LCD.darkest);
      px(ctx, 2, 2, 8, 8, '#cfd9e3');
      px(ctx, 2, 2, 8, 1, '#ffffff');
      px(ctx, 4, 3, 4, 1, LCD.darkest);
      px(ctx, 7, 4, 1, 2, LCD.darkest);
      px(ctx, 5, 6, 2, 1, LCD.darkest);
      px(ctx, 5, 8, 2, 1, LCD.darkest);
      break;
    }
    case 'gold':
    default: {
      // Gold Scratch-Off prestige ticket
      px(ctx, 1, 1, 10, 10, LCD.darkest);
      px(ctx, 2, 2, 8, 8, '#e8b931');
      px(ctx, 2, 2, 8, 1, '#fff5a6');
      px(ctx, 3, 3, 1, 3, LCD.darkest);
      px(ctx, 5, 2, 2, 4, LCD.darkest);
      px(ctx, 8, 3, 1, 3, LCD.darkest);
      px(ctx, 3, 6, 6, 2, LCD.darkest);
      px(ctx, 4, 6, 4, 1, '#c92a2a');
      break;
    }
  }
}

// ============================================================================
// 3. Physisches Pixel-Rubbellos (Canvas destination-out + Brösel-Partikel)
// ============================================================================
const FOIL_W = 52;
const FOIL_H = 68;
const REVEAL_THRESHOLD = 0.62; // Auto-Enthüllung ab 62 % freigerubbelt

export class ScratchCardController {
  constructor(foilCanvas, fxCanvas, callbacks) {
    this.foilCanvas = foilCanvas;
    this.foilCtx = foilCanvas.getContext('2d');
    this.fxCanvas = fxCanvas;
    this.fxCtx = fxCanvas.getContext('2d');
    this.callbacks = callbacks || {};

    this.foilCanvas.width = FOIL_W;
    this.foilCanvas.height = FOIL_H;
    this.fxCanvas.width = 232;
    this.fxCanvas.height = 304;

    this.grid = new Uint8Array(FOIL_W * FOIL_H);
    this.clearedCount = 0;
    this.totalCells = FOIL_W * FOIL_H;
    this.tier = 'silver';
    this.isDrawing = false;
    this.lastPos = null;
    this.revealed = false;
    this.particles = [];
    this.flashAlpha = 0;
    this.rafId = null;
    this.lastTick = 0;

    this._onPointerDown = this._handleDown.bind(this);
    this._onPointerMove = this._handleMove.bind(this);
    this._onPointerUp = this._handleUp.bind(this);

    this.foilCanvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
  }

  /**
   * Resets the foil layer with a fresh metallic silver or gold dithered pixel cover.
   */
  reset(tier = 'silver') {
    this.tier = tier;
    this.grid.fill(0);
    this.clearedCount = 0;
    this.isDrawing = false;
    this.lastPos = null;
    this.revealed = false;
    this.particles.length = 0;
    this.flashAlpha = 0;

    this.foilCanvas.classList.remove('hidden');
    this.paintFoil();
    this.fxCtx.clearRect(0, 0, this.fxCanvas.width, this.fxCanvas.height);
    this._ensureLoop();
  }

  stop() {
    this.isDrawing = false;
    this.lastPos = null;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  paintFoil() {
    const ctx = this.foilCtx;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;

    const isGold = this.tier === 'gold';
    const base = isGold ? '#d4a62a' : '#aebcc7';
    const light = isGold ? '#f5da78' : '#dde7ef';
    const dark = isGold ? '#9e7414' : '#7b8c99';

    // 1. Dithered metallic pixel scratch foil
    px(ctx, 0, 0, FOIL_W, FOIL_H, base);
    for (let y = 0; y < FOIL_H; y++) {
      for (let x = 0; x < FOIL_W; x++) {
        const diag = (x + y) % 12;
        if (diag === 0 || diag === 1) {
          px(ctx, x, y, 1, 1, light);
        } else if (((x + y) & 1) === 0 && (x % 3 === 0 || y % 3 === 0)) {
          px(ctx, x, y, 1, 1, dark);
        }
      }
    }

    // 2. Crisp dark border & inner ornament
    px(ctx, 0, 0, FOIL_W, 2, LCD.darkest);
    px(ctx, 0, FOIL_H - 2, FOIL_W, 2, LCD.darkest);
    px(ctx, 0, 0, 2, FOIL_H, LCD.darkest);
    px(ctx, FOIL_W - 2, 0, 2, FOIL_H, LCD.darkest);
    px(ctx, 4, 4, FOIL_W - 8, 1, dark);
    px(ctx, 4, FOIL_H - 5, FOIL_W - 8, 1, dark);
    px(ctx, 4, 4, 1, FOIL_H - 8, dark);
    px(ctx, FOIL_W - 5, 4, 1, FOIL_H - 8, dark);

    // 3. Center dark medallion with big crisp pixel "?"
    px(ctx, 14, 18, 24, 28, LCD.darkest);
    px(ctx, 16, 20, 20, 24, isGold ? '#5c420c' : '#384830');
    const q = [
      ' 11111 ',
      '11   11',
      '     11',
      '    11 ',
      '   11  ',
      '   11  ',
      '       ',
      '   11  ',
    ];
    for (let r = 0; r < q.length; r++) {
      for (let c = 0; c < q[r].length; c++) {
        if (q[r][c] === '1') {
          px(ctx, 19 + c * 2, 24 + r * 2, 2, 2, light);
        }
      }
    }
  }

  _clientToFoil(clientX, clientY) {
    const rect = this.foilCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const fx = ((clientX - rect.left) / rect.width) * FOIL_W;
    const fy = ((clientY - rect.top) / rect.height) * FOIL_H;
    return {
      fx: Math.max(0, Math.min(FOIL_W - 1, fx)),
      fy: Math.max(0, Math.min(FOIL_H - 1, fy)),
    };
  }

  _handleDown(e) {
    if (this.revealed) return;
    e.preventDefault();
    this.isDrawing = true;
    const pos = this._clientToFoil(e.clientX, e.clientY);
    if (pos) {
      this.lastPos = pos;
      this._scratchAt(pos.fx, pos.fy);
    }
  }

  _handleMove(e) {
    if (!this.isDrawing || this.revealed) return;
    const pos = this._clientToFoil(e.clientX, e.clientY);
    if (!pos) return;
    if (this.lastPos) {
      const dx = pos.fx - this.lastPos.fx;
      const dy = pos.fy - this.lastPos.fy;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.ceil(dist / 2.2));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        this._scratchAt(this.lastPos.fx + dx * t, this.lastPos.fy + dy * t);
        if (this.revealed) break;
      }
    } else {
      this._scratchAt(pos.fx, pos.fy);
    }
    this.lastPos = pos;
  }

  _handleUp() {
    this.isDrawing = false;
    this.lastPos = null;
  }

  _scratchAt(fx, fy) {
    if (this.revealed) return;
    const cx = Math.round(fx);
    const cy = Math.round(fy);
    const radius = 5;
    const rSq = radius * radius + 2;

    const ctx = this.foilCtx;
    ctx.globalCompositeOperation = 'destination-out';

    let newlyErased = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      const ny = cy + dy;
      if (ny < 0 || ny >= FOIL_H) continue;
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > rSq) continue;
        const nx = cx + dx;
        if (nx < 0 || nx >= FOIL_W) continue;
        const idx = ny * FOIL_W + nx;
        if (this.grid[idx] === 0) {
          this.grid[idx] = 1;
          this.clearedCount++;
          newlyErased++;
        }
      }
    }

    // Erase crisp coarse pixel block on the foil canvas
    ctx.fillStyle = '#000000';
    ctx.fillRect(cx - radius, cy - radius, radius * 2 + 1, radius * 2 + 1);
    ctx.globalCompositeOperation = 'source-over';

    if (newlyErased > 0) {
      this._spawnFoilCrumbs(
        (fx / FOIL_W) * this.fxCanvas.width,
        (fy / FOIL_H) * this.fxCanvas.height,
        4
      );
      if (this.callbacks.onScratch) {
        this.callbacks.onScratch();
      }
    }

    if (this.clearedCount / this.totalCells >= REVEAL_THRESHOLD) {
      this.triggerReveal();
    }
  }

  /**
   * Immediately bursts away remaining foil (used at >=62% auto-reveal OR "Alle aufdecken").
   */
  triggerReveal() {
    if (this.revealed) return;
    this.revealed = true;
    this.isDrawing = false;
    this.lastPos = null;

    this.foilCtx.clearRect(0, 0, FOIL_W, FOIL_H);
    this.foilCanvas.classList.add('hidden');

    // Celebratory pixel flash + foil/glitter shower
    this.flashAlpha = 0.92;
    const cx = this.fxCanvas.width * 0.5;
    const cy = this.fxCanvas.height * 0.45;
    this._spawnFoilCrumbs(cx, cy, 28, true);

    if (this.callbacks.onRevealed) {
      this.callbacks.onRevealed();
    }
  }

  _spawnFoilCrumbs(x, y, count = 4, burst = false) {
    if (this.particles.length > 140) return;
    const isGold = this.tier === 'gold';
    const pal = burst
      ? isGold
        ? ['#fff5a6', '#e8b931', '#ffffff', '#ff941a']
        : ['#ffffff', '#cfd9e3', '#a8f4ff', '#fff48a']
      : isGold
        ? ['#f5da78', '#d4a62a', '#9e7414']
        : ['#eef5fa', '#aebcc7', '#7b8c99'];

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = burst ? 45 + Math.random() * 135 : 22 + Math.random() * 55;
      const life = burst ? 0.42 + Math.random() * 0.28 : 0.24 + Math.random() * 0.16;
      this.particles.push({
        x: x + (Math.random() - 0.5) * (burst ? 44 : 10),
        y: y + (Math.random() - 0.5) * (burst ? 56 : 10),
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - (burst ? 35 : 22),
        gravity: burst ? 240 : 210,
        size: Math.random() < 0.45 ? 4 : 3,
        life,
        maxLife: life,
        color: pal[Math.floor(Math.random() * pal.length)],
      });
    }
  }

  _ensureLoop() {
    if (this.rafId) return;
    this.lastTick = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - this.lastTick) / 1000);
      this.lastTick = now;

      const ctx = this.fxCtx;
      ctx.clearRect(0, 0, this.fxCanvas.width, this.fxCanvas.height);
      ctx.imageSmoothingEnabled = false;

      if (this.flashAlpha > 0.01) {
        ctx.fillStyle = `rgba(255, 252, 224, ${this.flashAlpha.toFixed(2)})`;
        ctx.fillRect(0, 0, this.fxCanvas.width, this.fxCanvas.height);
        this.flashAlpha = Math.max(0, this.flashAlpha - dt * 3.2);
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      ctx.globalAlpha = 1;

      if (!this.revealed || this.particles.length > 0 || this.flashAlpha > 0.01) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
