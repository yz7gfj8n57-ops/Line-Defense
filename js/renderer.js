import {
  WORLD,
  HEART,
  SPAWN_NO_DRAW_RADIUS,
  WALL_TYPES,
  ENEMY_BALANCE,
} from './config.js';
import { PHASE } from './state.js';

// Crisp 13x12 pixel-art heart sprite:
// 1 = dark outline, 2 = main red fill, 3 = bright shine, 4 = deep crimson shade
const HEART_PIXELS = [
  '  111   111  ',
  ' 12221 12221 ',
  '1233221222221',
  '1232222222241',
  '1222222222241',
  '1222222222441',
  ' 12222222241 ',
  '  122222241  ',
  '   1222241   ',
  '    12241    ',
  '     141     ',
  '      1      ',
];
const HEART_GRID_W = HEART_PIXELS[0].length; // 13
const HEART_GRID_H = HEART_PIXELS.length; // 12

// Crisp 7x7 pixel-art Ghost sprite (1px per pixel = 7x7 px):
// 1 = outline, 2 = ghostly body, 3 = pixel eyes
const GHOST_PIXELS = [
  ' 11111 ',
  '1222221',
  '1232321',
  '1222221',
  '1222221',
  '1222221',
  '1 1 1 1',
];

// Crisp 8x8 pixel-art Boss-Titan sprite (rendered at 2px/pixel = 16x16 px):
// 1 = dark outline, 2 = heavy armor, 3 = armor highlight, 4 = glowing eyes
const BOSS_PIXELS = [
  '11    11',
  '13111131',
  '12222221',
  '12422421',
  '12222221',
  '13211231',
  '12222221',
  '111  111',
];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.noDrawAlertTimer = 0;
    this.inkEmptyAlertTimer = 0;
    this.resize();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(WORLD.width * this.dpr);
    this.canvas.height = Math.round(WORLD.height * this.dpr);
  }

  triggerNoDrawAlert() {
    this.noDrawAlertTimer = 0.4;
  }

  triggerInkEmptyAlert() {
    this.inkEmptyAlertTimer = 0.4;
  }

  getHeartRadius(state) {
    const maxHp = Math.max(1, state.run.maxHeartHp);
    const ratio = Math.max(0, state.run.heartHp / maxHp);
    if (ratio <= 0) return 0;
    return HEART.minRadius + (HEART.maxRadius - HEART.minRadius) * Math.pow(ratio, 0.72);
  }

  render(dt, time, state, grid, entities, waveConfig) {
    if (this.noDrawAlertTimer > 0) this.noDrawAlertTimer = Math.max(0, this.noDrawAlertTimer - dt);
    if (this.inkEmptyAlertTimer > 0) this.inkEmptyAlertTimer = Math.max(0, this.inkEmptyAlertTimer - dt);

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.imageSmoothingEnabled = false;

    // 1. Playfield background (muted sage grey-green from sketches)
    ctx.fillStyle = '#9aa392';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    const hideSpawns = Boolean(waveConfig.event && waveConfig.event.hideSpawns);

    // 2. Subtle no-draw zones (plus subtle Ghost materialization midline when wave has Ghosts)
    if (state.phase === PHASE.BUILD) {
      const hasGhosts = Boolean(waveConfig.composition?.ghost);
      this.drawNoDrawZones(ctx, waveConfig.spawns, hideSpawns, hasGhosts);
    }

    // 3. Spawn arrows/indicators (hidden during Build Phase if "Nebel" event is active)
    if (
      (state.phase === PHASE.BUILD && !hideSpawns) ||
      state.phase === PHASE.WAVE
    ) {
      this.drawSpawnIndicators(ctx, waveConfig.spawns, time, state.phase === PHASE.BUILD);
    }

    // 4. Floor surfaces / hazards (Oil, Fire, Burning Oil, Acid Puddles)
    if (grid.surfaceCellCount > 0 || grid.surfaceVisualDirty) {
      grid.syncSurfaceCanvas();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(grid.surfaceCanvas, 0, 0, WORLD.width, WORLD.height);
    }

    // 5. Drawn solid walls (Standard grey & Acid green)
    if (grid.wallCellCount > 0 || grid.wallVisualDirty) {
      grid.syncWallCanvas();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(grid.wallCanvas, 0, 0, WORLD.width, WORLD.height);
    }

    // 6. Heart (shrinks visually with HP; shows crisp pixel Ink Shield when active)
    const heartRadius = this.getHeartRadius(state);
    if (heartRadius > 0) {
      this.drawHeart(ctx, state, heartRadius, time);
    }

    // 7. Enemies (sharp square pixel-art sprites + elemental status pixels)
    this.drawEnemies(ctx, entities.enemies, time);

    // 8. Pixel explosions & impact particles
    this.drawExplosions(ctx, entities.explosions);
    this.drawParticles(ctx, entities.particles);

    // 9. Vertical Ink Bar on right edge during Build Phase (reflects active stroke color & tank)
    if (state.phase === PHASE.BUILD) {
      this.drawInkBar(ctx, state);
    }

    ctx.restore();
  }

  drawNoDrawZones(ctx, spawns, hideSpawns = false, hasGhosts = false) {
    const alertBoost = this.noDrawAlertTimer > 0 ? this.noDrawAlertTimer / 0.4 : 0;
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle =
      alertBoost > 0
        ? `rgba(223, 41, 41, ${0.22 + alertBoost * 0.45})`
        : 'rgba(29, 32, 27, 0.16)';

    ctx.beginPath();
    ctx.arc(HEART.x, HEART.y, HEART.noDrawRadius, 0, Math.PI * 2);
    ctx.stroke();

    if (!hideSpawns) {
      for (let i = 0; i < spawns.length; i++) {
        const sp = spawns[i];
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, SPAWN_NO_DRAW_RADIUS, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Subtle visual cue for where Ghosts materialize (50% height)
    if (hasGhosts) {
      const midY = Math.round(WORLD.height * ENEMY_BALANCE.ghostMaterializeYRatio) + 0.5;
      ctx.strokeStyle = 'rgba(220, 248, 255, 0.34)';
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(14, midY);
      ctx.lineTo(WORLD.width - 14, midY);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawSpawnIndicators(ctx, spawns, time, prominent) {
    const pulse = prominent ? Math.sin(time * 4.5) * 3.2 : 0;

    ctx.save();
    for (let i = 0; i < spawns.length; i++) {
      const sp = spawns[i];
      const angle = Math.atan2(sp.dirY, sp.dirX);
      const offset = (prominent ? 14 : 9) + pulse;
      const cx = sp.x + sp.dirX * offset;
      const cy = sp.y + sp.dirY * offset;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      if (prominent) {
        ctx.fillStyle = '#1d201b';
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-5, -6.5);
        ctx.lineTo(-2.5, 0);
        ctx.lineTo(-5, 6.5);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(29, 32, 27, 0.48)';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-9, -5);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-9, 5);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(29, 32, 27, 0.35)';
        ctx.beginPath();
        ctx.moveTo(5, 0);
        ctx.lineTo(-3, -4);
        ctx.lineTo(-3, 4);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }
    ctx.restore();
  }

  drawHeart(ctx, state, radius, time) {
    const hitFlash = state.run.heartHitFlash;
    const shakeAmt = state.run.heartShake * 4.5;
    const shakeX = shakeAmt > 0 ? Math.round((Math.random() - 0.5) * 2 * shakeAmt) : 0;
    const shakeY = shakeAmt > 0 ? Math.round((Math.random() - 0.5) * 2 * shakeAmt) : 0;

    const pulse =
      state.phase === PHASE.BUILD || state.phase === PHASE.MENU
        ? 1 + Math.sin(time * 3.2) * 0.035
        : 1;

    const pixelSize = Math.max(1.25, (radius * 2 * pulse) / HEART_GRID_W);
    const totalW = HEART_GRID_W * pixelSize;
    const totalH = HEART_GRID_H * pixelSize;
    const startX = Math.round(HEART.x - totalW * 0.5 + shakeX);
    const startY = Math.round(HEART.y - totalH * 0.5 + shakeY);

    // Optional crisp pixel Ink Shield aura when Tinten-Schild is active
    if (state.run.heartShield > 0) {
      const sr = Math.round(radius + 8);
      const sx = Math.round(HEART.x + shakeX);
      const sy = Math.round(HEART.y + shakeY);
      ctx.fillStyle = 'rgba(69, 200, 245, 0.22)';
      ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(sx - sr, sy - sr, sr * 2, 2);
      ctx.fillRect(sx - sr, sy + sr - 2, sr * 2, 2);
      ctx.fillRect(sx - sr, sy - sr, 2, sr * 2);
      ctx.fillRect(sx + sr - 2, sy - sr, 2, sr * 2);
    }

    // Crisp pixelated grounding shadow
    const shadowW = Math.round(totalW * 0.54);
    const shadowH = Math.max(2, Math.round(pixelSize));
    ctx.fillStyle = 'rgba(29, 32, 27, 0.16)';
    ctx.fillRect(
      Math.round(HEART.x - shadowW * 0.5 + shakeX),
      Math.round(startY + totalH + Math.max(1, pixelSize * 0.25)),
      shadowW,
      shadowH
    );

    const colors = hitFlash > 0
      ? {
          '1': '#5a1616',
          '2': '#ff6b6b',
          '3': '#ffffff',
          '4': '#f24b4b',
        }
      : {
          '1': '#3d1010',
          '2': '#df2929',
          '3': '#ff9e9e',
          '4': '#b31b1b',
        };

    for (let row = 0; row < HEART_GRID_H; row++) {
      const line = HEART_PIXELS[row];
      const y0 = Math.round(startY + row * pixelSize);
      const y1 = Math.round(startY + (row + 1) * pixelSize);
      const h = Math.max(1, y1 - y0);

      for (let col = 0; col < HEART_GRID_W; col++) {
        const ch = line[col];
        if (ch === ' ') continue;
        const x0 = Math.round(startX + col * pixelSize);
        const x1 = Math.round(startX + (col + 1) * pixelSize);
        ctx.fillStyle = colors[ch];
        ctx.fillRect(x0, y0, Math.max(1, x1 - x0), h);
      }
    }
  }

  /**
   * Renders all enemy types as crisp, sharp-cornered pixel-art sprites + status pixels.
   */
  drawEnemies(ctx, enemies, time) {
    if (enemies.length === 0) return;

    // Batch 1: Swarm (pure sharp 5x5 dark charcoal squares)
    ctx.fillStyle = '#1b1d1a';
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.type !== 'swarm') continue;
      const px = Math.round(e.x);
      const py = Math.round(e.y);
      ctx.fillRect(px - 2, py - 2, 5, 5);
    }

    // Batch 2: Sprenger (sharp 6x6 orange/red blinking bomb square with bright fuse pixel)
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.type !== 'sprenger') continue;
      const px = Math.round(e.x);
      const py = Math.round(e.y);
      const blinkHot = Math.floor((time * 9 + e.driftPhase) % 2) === 0;
      ctx.fillStyle = '#4f0c00';
      ctx.fillRect(px - 3, py - 3, 6, 6);
      ctx.fillStyle = blinkHot ? '#ff6d00' : '#e01b1b';
      ctx.fillRect(px - 2, py - 2, 4, 4);
      ctx.fillStyle = blinkHot ? '#fff066' : '#ff9f1c';
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }

    // Batch 3: Brecher (sharp 9x9 dark violet/crimson heavy pixel tank + HP bar when damaged)
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.type !== 'brecher') continue;
      const px = Math.round(e.x);
      const py = Math.round(e.y);
      const flash = e.hitFlash > 0;
      ctx.fillStyle = '#240826';
      ctx.fillRect(px - 4, py - 4, 9, 9);
      ctx.fillStyle = flash ? '#d95fc2' : '#5e1758';
      ctx.fillRect(px - 3, py - 3, 7, 7);
      ctx.fillStyle = flash ? '#ffffff' : '#942c7e';
      ctx.fillRect(px - 2, py - 3, 5, 2);

      if (e.hp < e.maxHp) {
        this.drawUnitHpBar(ctx, px, py - 8, 12, 3, e.hp / e.maxHp, '#c43ba8');
      }
    }

    // Batch 4: Pixel-Titan Boss (crisp 16x16 sprite + always-visible pixel HP bar)
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.type !== 'boss') continue;
      this.drawBossSprite(ctx, e);
    }

    // Batch 4b: Ghost (crisp 7x7 pixel sprite: translucent in upper half, solid + flash below 50%)
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.type !== 'ghost') continue;
      this.drawGhostSprite(ctx, e);
    }

    // Batch 5: Elemental Status Overlays (Burning flame pixel, Oiled sheen, Acid sizzle)
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.burnTimer <= 0 && e.oiledTimer <= 0 && e.acidFlash <= 0) continue;
      const px = Math.round(e.x);
      const py = Math.round(e.y);
      const topOff = Math.ceil(e.size * 0.5) + 1;

      if (e.burnTimer > 0) {
        const flick = Math.floor((time * 14 + e.driftPhase) % 2) === 0;
        ctx.fillStyle = flick ? '#ff6a00' : '#ffdf38';
        ctx.fillRect(px - 1, py - topOff - 2, 3, 3);
      } else if (e.acidFlash > 0) {
        ctx.fillStyle = '#6dff4d';
        ctx.fillRect(px - 1, py - topOff - 1, 2, 2);
      } else if (e.oiledTimer > 0) {
        ctx.fillStyle = '#5e4026';
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    }
  }

  drawBossSprite(ctx, e) {
    const px = Math.round(e.x);
    const py = Math.round(e.y);
    const cell = 2; // 8x8 matrix * 2px = 16x16 px
    const startX = px - 8;
    const startY = py - 8;
    const flash = e.hitFlash > 0;

    const palette = flash
      ? {
          '1': '#4a0c1d',
          '2': '#ff6b8b',
          '3': '#ffffff',
          '4': '#fff46b',
        }
      : {
          '1': '#1c051a',
          '2': '#6e1036',
          '3': '#a81e4f',
          '4': '#ffe03b',
        };

    for (let r = 0; r < BOSS_PIXELS.length; r++) {
      const row = BOSS_PIXELS[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === ' ') continue;
        ctx.fillStyle = palette[ch];
        ctx.fillRect(startX + c * cell, startY + r * cell, cell, cell);
      }
    }

    this.drawUnitHpBar(ctx, px, startY - 6, 26, 4, e.hp / e.maxHp, '#e8254f');
  }

  drawGhostSprite(ctx, e) {
    const px = Math.round(e.x);
    const py = Math.round(e.y);
    const startX = px - 3;
    const startY = py - 3;

    ctx.save();
    if (e.isPhased) {
      // Phase 1: Ghostly 36% opacity white/ice-blue sprite floating above y = 50%
      ctx.globalAlpha = 0.36;
    }

    const flash = e.materializeFlash > 0;
    const palette = flash
      ? {
          '1': '#ffffff',
          '2': '#ffffff',
          '3': '#80e5ff',
        }
      : e.isPhased
        ? {
            '1': '#7bc9e8',
            '2': '#ebfbff',
            '3': '#3f728a',
          }
        : {
            '1': '#193547',
            '2': '#9be6ff',
            '3': '#10202b',
          };

    // Brief crisp pixel aura on materialization pop
    if (flash) {
      ctx.fillStyle = `rgba(220, 250, 255, ${(e.materializeFlash * 0.65).toFixed(2)})`;
      ctx.fillRect(startX - 2, startY - 2, 11, 11);
    }

    for (let r = 0; r < GHOST_PIXELS.length; r++) {
      const row = GHOST_PIXELS[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === ' ') continue;
        ctx.fillStyle = palette[ch];
        ctx.fillRect(startX + c, startY + r, 1, 1);
      }
    }
    ctx.restore();
  }

  drawUnitHpBar(ctx, cx, topY, width, height, ratio, fillColor) {
    const clamped = Math.max(0, Math.min(1, ratio));
    const x = Math.round(cx - width * 0.5);
    const y = Math.round(topY);
    ctx.fillStyle = '#1b1d1a';
    ctx.fillRect(x - 1, y - 1, width + 2, height + 2);
    ctx.fillStyle = '#40453e';
    ctx.fillRect(x, y, width, height);
    const fillW = Math.round(width * clamped);
    if (fillW > 0) {
      ctx.fillStyle = fillColor;
      ctx.fillRect(x, y, fillW, height);
    }
  }

  drawExplosions(ctx, explosions) {
    for (let i = 0; i < explosions.length; i++) {
      const ex = explosions[i];
      const progress = 1 - ex.life / ex.maxLife;
      const r = Math.max(4, Math.round(ex.maxRadius * (0.45 + progress * 0.65)));
      const px = Math.round(ex.x);
      const py = Math.round(ex.y);
      const alpha = Math.max(0, 1 - progress);

      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = progress < 0.35 ? '#fff07c' : '#ff6a00';
      const inner = Math.max(4, Math.round(r * (1 - progress * 0.5)));
      ctx.fillRect(px - inner, py - inner, inner * 2, inner * 2);

      ctx.fillStyle = '#e02400';
      const t = 3;
      ctx.fillRect(px - r, py - r, r * 2, t);
      ctx.fillRect(px - r, py + r - t, r * 2, t);
      ctx.fillRect(px - r, py - r, t, r * 2);
      ctx.fillRect(px + r - t, py - r, t, r * 2);
      ctx.restore();
    }
  }

  drawParticles(ctx, particles) {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      const sz = Math.max(2, Math.round(p.size));
      ctx.fillRect(Math.round(p.x - sz * 0.5), Math.round(p.y - sz * 0.5), sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * High-contrast vertical "Verbrauch / Strichkraft" bar on the right edge.
   * Dynamically shows the color and remaining tank of the currently selected stroke.
   */
  drawInkBar(ctx, state) {
    const barW = 14;
    const barH = 166;
    const shake =
      this.inkEmptyAlertTimer > 0
        ? Math.sin(this.inkEmptyAlertTimer * 55) * 3
        : 0;
    const x = WORLD.width - barW - 10 + shake;
    const y = 215;

    const activeDef = WALL_TYPES[state.run.selectedWallType] || WALL_TYPES.standard;
    const ratio = Math.max(0, Math.min(1, state.currentInk / Math.max(1, state.maxInk)));

    ctx.save();

    // Dark track (consumed portion at top)
    ctx.fillStyle = '#1b1d1a';
    this.roundRect(ctx, x, y, barW, barH, 5);
    ctx.fill();

    // Active stroke's tank fill from bottom
    const pad = 2.5;
    const innerW = barW - pad * 2;
    const innerMaxH = barH - pad * 2;
    const fillH = Math.round(innerMaxH * ratio);

    if (fillH > 0) {
      ctx.fillStyle = activeDef.barColor || '#ffffff';
      this.roundRect(ctx, x + pad, y + pad + (innerMaxH - fillH), innerW, fillH, 2.5);
      ctx.fill();
    }

    if (this.inkEmptyAlertTimer > 0) {
      ctx.strokeStyle = '#df2929';
      ctx.lineWidth = 2;
      this.roundRect(ctx, x - 1, y - 1, barW + 2, barH + 2, 6);
      ctx.stroke();
    }

    ctx.restore();
  }

  roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}
