import {
  WORLD,
  HEART,
  SPAWN_NO_DRAW_RADIUS,
  WALL_TYPES,
  ENEMY_BALANCE,
  STEEL_CORRIDOR,
} from './config.js';
import { PHASE } from './state.js';
import { t } from './i18n.js';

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

// 7 distinct sharp pixel-art Boss sprites:
// 1 = dark outline, 2 = main body, 3 = armor/accent highlight, 4 = glowing eyes/core
const BOSS_SPRITES = {
  koloss: {
    cell: 2, // 10x10 * 2 = 20x20 px massive armored block
    pixels: [
      ' 11111111 ',
      '1333333331',
      '1322222231',
      '1224224221',
      '1222222221',
      '1321111231',
      '1222222221',
      '1232222321',
      '1122112211',
      ' 111  111 ',
    ],
    palette: { '1': '#1c0512', '2': '#7d122d', '3': '#bd2a4c', '4': '#ffe03b' },
    flash: { '1': '#4a0c1d', '2': '#ff6b8b', '3': '#ffffff', '4': '#fff46b' },
    barColor: '#e8254f',
  },
  schwarm_mutter: {
    cell: 2, // 9x9 * 2 = 18x18 px brood queen
    pixels: [
      ' 11   11 ',
      '132111231',
      '122333221',
      '124232421',
      '122242221',
      ' 1232321 ',
      '122222221',
      '1 12221 1',
      '  1   1  ',
    ],
    palette: { '1': '#22062e', '2': '#6d1e85', '3': '#b955d9', '4': '#ffdf5c' },
    flash: { '1': '#3d1052', '2': '#df82ff', '3': '#ffffff', '4': '#ffffff' },
    barColor: '#c048e8',
  },
  phasen_wanderer: {
    cell: 2, // 8x8 * 2 = 16x16 px spectral crystal wraith
    pixels: [
      '  1111  ',
      ' 133331 ',
      '13222231',
      '12422421',
      '12233221',
      '12222221',
      '1 1221 1',
      '1  11  1',
    ],
    palette: { '1': '#0c2c40', '2': '#38bdf8', '3': '#bae6fd', '4': '#ffffff' },
    flash: { '1': '#38bdf8', '2': '#ffffff', '3': '#ffffff', '4': '#80e5ff' },
    barColor: '#38bdf8',
  },
  trickster: {
    cell: 2, // 8x8 * 2 = 16x16 px golden jester mask
    pixels: [
      '11    11',
      '14111141',
      ' 132231 ',
      '12422421',
      '12222221',
      '13244231',
      ' 122221 ',
      '  1111  ',
    ],
    palette: { '1': '#3b1d04', '2': '#d97706', '3': '#fbbf24', '4': '#fff380' },
    flash: { '1': '#6b3406', '2': '#fde047', '3': '#ffffff', '4': '#ffffff' },
    barColor: '#f59e0b',
  },
  assassine: {
    cell: 1, // 13x13 sleek dark-crimson razor
    pixels: [
      '      1      ',
      '     131     ',
      '    13231    ',
      '   1222221   ',
      '  122424221  ',
      ' 13222222231 ',
      '1322122212231',
      ' 12222222221 ',
      '  122323221  ',
      '   1222221   ',
      '    12121    ',
      '     1 1     ',
      '             ',
    ],
    palette: { '1': '#1a0408', '2': '#991b1b', '3': '#ef4444', '4': '#ffffff' },
    flash: { '1': '#450a0a', '2': '#fca5a5', '3': '#ffffff', '4': '#ffffff' },
    barColor: '#ef4444',
  },
  magier: {
    cell: 2, // 8x8 * 2 = 16x16 px arcane hooded mage
    pixels: [
      '   11   ',
      '  1331  ',
      ' 132231 ',
      '12422421',
      '12233221',
      '13244231',
      '12222221',
      '111  111',
    ],
    palette: { '1': '#16133d', '2': '#4338ca', '3': '#818cf8', '4': '#67e8f9' },
    flash: { '1': '#312e81', '2': '#a5b4fc', '3': '#ffffff', '4': '#ffffff' },
    barColor: '#6366f1',
  },
  schatten: {
    cell: 2, // 8x8 * 2 = 16x16 px void shadow phantom
    pixels: [
      ' 111111 ',
      '12222221',
      '12322321',
      '12422421',
      '12222221',
      '13222231',
      '12122121',
      '1 1  1 1',
    ],
    palette: { '1': '#09070d', '2': '#1f192b', '3': '#4c3d6b', '4': '#e879f9' },
    flash: { '1': '#2e1065', '2': '#a855f7', '3': '#ffffff', '4': '#ffffff' },
    barColor: '#a855f7',
  },
};

// Crisp 9x9 pixel-art Schild-Träger sprite (1px per pixel = 9x9 px):
// 1 = dark steel outline, 2 = cobalt steel body, 3 = bright shield rim, 4 = ward crest
const SHIELD_PIXELS = [
  ' 1111111 ',
  '133333331',
  '132242231',
  '132444231',
  '132242231',
  '132242231',
  ' 1322231 ',
  '  13331  ',
  '   111   ',
];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.noDrawAlertTimer = 0;
    this.inkEmptyAlertTimer = 0;
    this.screenShake = 0;
    this.rulerPreview = null;
    this.resize();
  }

  addScreenShake(intensity) {
    if (intensity > this.screenShake) {
      this.screenShake = Math.min(6.5, intensity);
    }
  }

  setRulerPreview(line) {
    this.rulerPreview = line;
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
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 24);

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.imageSmoothingEnabled = false;

    // 1. Pocket-LCD lightest green background (#a8b896)
    ctx.fillStyle = '#a8b896';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    // Subtle integer-snapped camera screen-shake for explosions, boss hits & heart damage
    if (this.screenShake > 0.15) {
      const sx = Math.round((Math.random() * 2 - 1) * this.screenShake);
      const sy = Math.round((Math.random() * 2 - 1) * this.screenShake);
      ctx.translate(sx, sy);
    }

    const hideSpawns = Boolean(waveConfig.event && waveConfig.event.hideSpawns);
    const hasEdgeFog = Boolean(waveConfig.event && waveConfig.event.edgeFog);
    const isLiveBuild =
      state.phase === PHASE.WAVE && Boolean(waveConfig.bossDef && waveConfig.bossDef.liveBuild);
    const isDrawingActive = state.phase === PHASE.BUILD || isLiveBuild;
    const isBlindBuild =
      state.phase === PHASE.BUILD && Boolean(waveConfig.bossDef && waveConfig.bossDef.blindBuild);

    // 2. Subtle no-draw zones (plus Ghost midline & Steel corridor when drawing is active)
    if (isDrawingActive) {
      const hasGhosts = Boolean(waveConfig.composition?.ghost);
      const showSteelCorridor = state.run.selectedWallType === 'steel';
      this.drawNoDrawZones(ctx, waveConfig.spawns, hideSpawns, hasGhosts, showSteelCorridor);
    }

    // 3. Spawn arrows/indicators (hidden during Build Phase if "Nebel" event is active)
    if (
      (state.phase === PHASE.BUILD && !hideSpawns) ||
      state.phase === PHASE.WAVE
    ) {
      this.drawSpawnIndicators(ctx, waveConfig.spawns, time, state.phase === PHASE.BUILD);
    }

    // 4 & 5. Drawn floor surfaces & solid walls (hidden during Schatten's Blind-Build phase!)
    if (!isBlindBuild) {
      if (grid.surfaceCellCount > 0 || grid.surfaceVisualDirty) {
        grid.syncSurfaceCanvas();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(grid.surfaceCanvas, 0, 0, WORLD.width, WORLD.height);
      }

      if (grid.wallCellCount > 0 || grid.wallVisualDirty) {
        grid.syncWallCanvas();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(grid.wallCanvas, 0, 0, WORLD.width, WORLD.height);
      }
    }

    // Lineal-Zwang straight-line preview while dragging
    if (isDrawingActive && this.rulerPreview) {
      this.drawRulerPreview(ctx, state, this.rulerPreview, isBlindBuild);
    }

    // 6. Heart (shrinks visually with HP; shows crisp pixel Ink Shield when active)
    const heartRadius = this.getHeartRadius(state);
    if (heartRadius > 0) {
      this.drawHeart(ctx, state, heartRadius, time);
    }

    // 7. Enemies (sharp square pixel-art sprites + elemental status pixels)
    this.drawEnemies(ctx, entities.enemies, time);

    // 8. Pixel explosions, chain lightning bolts & impact particles
    this.drawExplosions(ctx, entities.explosions);
    this.drawLightningBolts(ctx, entities.lightningBolts);
    this.drawParticles(ctx, entities.particles);

    // 8b. Nebel event: subtle stepped pixel fog along screen borders
    if (hasEdgeFog && (state.phase === PHASE.BUILD || state.phase === PHASE.WAVE)) {
      this.drawEdgePixelFog(ctx, time);
    }

    // 9. Vertical Ink Bar on right edge during Build Phase & Trickster Live-Build
    if (isDrawingActive) {
      this.drawInkBar(ctx, state);
    }

    ctx.restore();
  }

  drawNoDrawZones(ctx, spawns, hideSpawns = false, hasGhosts = false, showSteelCorridor = false) {
    const alertBoost = this.noDrawAlertTimer > 0 ? this.noDrawAlertTimer / 0.4 : 0;
    ctx.save();

    // Subtle allowed-corridor overlay when Stahlmauer is selected (y = 20% to 75%)
    if (showSteelCorridor) {
      const minY = Math.round(WORLD.height * STEEL_CORRIDOR.minYRatio);
      const maxY = Math.round(WORLD.height * STEEL_CORRIDOR.maxYRatio);

      // Gently shade forbidden top & bottom zones
      ctx.fillStyle =
        alertBoost > 0
          ? `rgba(223, 41, 41, ${(0.08 + alertBoost * 0.12).toFixed(2)})`
          : 'rgba(29, 32, 27, 0.14)';
      ctx.fillRect(0, 0, WORLD.width, minY);
      ctx.fillRect(0, maxY, WORLD.width, WORLD.height - maxY);

      // Crisp dashed corridor border lines
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle =
        alertBoost > 0
          ? `rgba(223, 41, 41, ${(0.55 + alertBoost * 0.4).toFixed(2)})`
          : 'rgba(226, 236, 245, 0.72)';
      ctx.beginPath();
      ctx.moveTo(0, minY + 0.5);
      ctx.lineTo(WORLD.width, minY + 0.5);
      ctx.moveTo(0, maxY + 0.5);
      ctx.lineTo(WORLD.width, maxY + 0.5);
      ctx.stroke();

      // Subtle crisp corridor label inside top edge of allowed band
      ctx.setLineDash([]);
      ctx.font = '7px "Press Start 2P", "DotGothic16", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#162014';
      ctx.fillText(t('canvas.steelCorridor'), WORLD.width * 0.5, minY + 13);
    }

    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle =
      alertBoost > 0
        ? `rgba(201, 42, 42, ${0.35 + alertBoost * 0.55})`
        : 'rgba(22, 32, 20, 0.28)';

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
        ctx.fillStyle = '#162014';
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-5, -6.5);
        ctx.lineTo(-2.5, 0);
        ctx.lineTo(-5, 6.5);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(56, 72, 48, 0.65)';
        ctx.lineWidth = 2;
        ctx.lineCap = 'square';
        ctx.lineJoin = 'miter';
        ctx.beginPath();
        ctx.moveTo(-9, -5);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-9, 5);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(22, 32, 20, 0.4)';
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

    // Batch 1: Swarm (pure sharp 5x5 deepest LCD black-green squares)
    ctx.fillStyle = '#162014';
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.type !== 'swarm') continue;
      const px = Math.round(e.x);
      const py = Math.round(e.y - (e.jumpHeight || 0));
      ctx.fillRect(px - 2, py - 2, 5, 5);
    }

    // Batch 2: Sprenger (sharp 6x6 orange/red blinking bomb square with bright fuse pixel)
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.type !== 'sprenger') continue;
      const px = Math.round(e.x);
      const py = Math.round(e.y - (e.jumpHeight || 0));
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
      const py = Math.round(e.y - (e.jumpHeight || 0));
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

    // Batch 3b: Splitter (sharp 8x8 amber segmented pixel block that splits into 3 Swarm)
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.type !== 'splitter') continue;
      const px = Math.round(e.x);
      const py = Math.round(e.y - (e.jumpHeight || 0));
      const flash = e.hitFlash > 0;
      ctx.fillStyle = '#3d2805';
      ctx.fillRect(px - 4, py - 4, 8, 8);
      ctx.fillStyle = flash ? '#fff6b3' : '#e6ab22';
      ctx.fillRect(px - 3, py - 3, 6, 6);
      // 3-way split seam + bright core pixels
      ctx.fillStyle = '#5c3b07';
      ctx.fillRect(px, py - 3, 1, 3);
      ctx.fillRect(px - 3, py, 6, 1);
      ctx.fillStyle = flash ? '#ffffff' : '#fff299';
      ctx.fillRect(px - 2, py - 2, 1, 1);
      ctx.fillRect(px + 1, py - 2, 1, 1);
      ctx.fillRect(px - 1, py + 1, 2, 1);

      if (e.hp < e.maxHp) {
        this.drawUnitHpBar(ctx, px, py - 8, 10, 3, e.hp / e.maxHp, '#f0b829');
      }
    }

    // Batch 3c: Springer (sharp 7x7 teal jumper with spring crest & airborne arc shadow)
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.type !== 'springer') continue;
      const px = Math.round(e.x);
      const groundY = Math.round(e.y);
      const lift = e.jumpHeight > 0 ? Math.round(e.jumpHeight) : 0;
      const py = groundY - lift;
      const flash = e.hitFlash > 0;

      if (lift > 0) {
        ctx.fillStyle = 'rgba(20, 30, 26, 0.34)';
        ctx.fillRect(px - 3, groundY + 2, 6, 2);
      }

      ctx.fillStyle = '#0b3d30';
      ctx.fillRect(px - 3, py - 3, 7, 7);
      ctx.fillStyle = flash ? '#c4fff0' : '#20c997';
      ctx.fillRect(px - 2, py - 2, 5, 5);
      // Bright spring chevron when jump is ready; muted once jump is used
      ctx.fillStyle = flash
        ? '#ffffff'
        : !e.hasJumped
          ? '#a6ffe2'
          : '#137a5d';
      ctx.fillRect(px - 1, py - 2, 3, 1);
      ctx.fillRect(px, py - 1, 1, 2);

      if (e.hp < e.maxHp) {
        this.drawUnitHpBar(ctx, px, py - 7, 10, 3, e.hp / e.maxHp, '#20c997');
      }
    }

    // Batch 3d: Schild-Träger (sharp 9x9 steel shield sprite, immune to elemental effects)
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.type !== 'schild') continue;
      this.drawShieldSprite(ctx, e);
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

    // Batch 5: Elemental Status Overlays (Poison mist, Burning flame, Corroded, Oiled, Stun)
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const isBurning = e.burnTimer > 0 || e.burnPermanent;
      if (
        !isBurning &&
        !e.isOiled &&
        !e.corroded &&
        e.poisonTimer <= 0 &&
        e.stunTimer <= 0 &&
        e.acidFlash <= 0
      ) {
        continue;
      }

      const px = Math.round(e.x);
      const py = Math.round(e.y - (e.jumpHeight || 0));
      const half = Math.ceil(e.size * 0.5);
      const topOff = half + 1;

      // Subtle purple contagion mist around poisoned enemies
      if (e.poisonTimer > 0) {
        const drift = Math.floor(time * 8 + e.driftPhase) & 1;
        ctx.fillStyle = 'rgba(176, 76, 240, 0.32)';
        ctx.fillRect(px - half - 2, py - half - 2, e.size + 4, e.size + 4);
        ctx.fillStyle = '#d48cff';
        ctx.fillRect(px - half - 2 + drift, py - half - 1, 2, 2);
        ctx.fillRect(px + half - drift, py + half - 1, 2, 2);
      }

      if (isBurning) {
        const flick = Math.floor((time * 14 + e.driftPhase) % 2) === 0;
        ctx.fillStyle = e.burnPermanent
          ? flick
            ? '#ffffff'
            : '#ff5a14'
          : flick
            ? '#ff6a00'
            : '#ffdf38';
        ctx.fillRect(px - 1, py - topOff - 2, 3, 3);
      }

      if (e.corroded || e.acidFlash > 0) {
        ctx.fillStyle = '#6dff4d';
        ctx.fillRect(px + half - 1, py - half, 2, 2);
      }

      if (e.isOiled && !isBurning) {
        ctx.fillStyle = '#5e4026';
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }

      if (e.stunTimer > 0) {
        const z = Math.floor(time * 20) & 1;
        ctx.fillStyle = z ? '#ffe74c' : '#59e5ff';
        ctx.fillRect(px - 2 + z, py - topOff - 4, 4, 2);
      }
    }
  }

  drawBossSprite(ctx, e) {
    const px = Math.round(e.x);
    const py = Math.round(e.y);
    const sprite = BOSS_SPRITES[e.bossId] || BOSS_SPRITES.koloss;
    const cell = sprite.cell;
    const rows = sprite.pixels.length;
    const cols = sprite.pixels[0].length;
    const w = cols * cell;
    const h = rows * cell;
    const startX = Math.round(px - w * 0.5);
    const startY = Math.round(py - h * 0.5);
    const flash = e.hitFlash > 0 || e.materializeFlash > 0;
    const palette = flash ? sprite.flash : sprite.palette;

    ctx.save();
    if (e.isPhased) {
      ctx.globalAlpha = 0.36;
    }

    if (e.materializeFlash > 0) {
      ctx.fillStyle = `rgba(186, 230, 253, ${(e.materializeFlash * 0.55).toFixed(2)})`;
      ctx.fillRect(startX - 3, startY - 3, w + 6, h + 6);
    }

    for (let r = 0; r < rows; r++) {
      const row = sprite.pixels[r];
      for (let c = 0; c < cols; c++) {
        const ch = row[c];
        if (ch === ' ') continue;
        ctx.fillStyle = palette[ch];
        ctx.fillRect(startX + c * cell, startY + r * cell, cell, cell);
      }
    }
    ctx.restore();

    this.drawUnitHpBar(ctx, px, startY - 6, Math.max(22, w + 8), 4, e.hp / e.maxHp, sprite.barColor);
  }

  drawRulerPreview(ctx, state, line, isBlindBuild) {
    if (isBlindBuild) return;
    const activeDef = WALL_TYPES[state.run.selectedWallType] || WALL_TYPES.standard;
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = Math.max(2, state.getBrushDiameter() * 1.4);
    ctx.strokeStyle = activeDef.swatchColor || '#1d201b';
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(Math.round(line.x0), Math.round(line.y0));
    ctx.lineTo(Math.round(line.x1), Math.round(line.y1));
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(line.x0) - 2, Math.round(line.y0) - 2, 5, 5);
    ctx.fillRect(Math.round(line.x1) - 2, Math.round(line.y1) - 2, 5, 5);
    ctx.restore();
  }

  /**
   * Nebel Wave-Event: subtle retro pixel fog blocks drifting along top, left & right edges.
   */
  drawEdgePixelFog(ctx, time) {
    const block = 8;
    const stepTime = Math.floor(time * 2.5);
    ctx.save();

    // Left & right border pixel mist
    for (let y = 0; y < WORLD.height; y += block) {
      const hL = ((y * 73 + stepTime * 19) & 15);
      const hR = ((y * 97 + stepTime * 23) & 15);
      const depthL = hL < 5 ? 3 : hL < 11 ? 2 : 1;
      const depthR = hR < 5 ? 3 : hR < 11 ? 2 : 1;

      for (let d = 0; d < depthL; d++) {
        ctx.fillStyle = `rgba(224, 234, 236, ${(0.38 - d * 0.11).toFixed(2)})`;
        ctx.fillRect(d * block, y, block, block);
      }
      for (let d = 0; d < depthR; d++) {
        ctx.fillStyle = `rgba(224, 234, 236, ${(0.38 - d * 0.11).toFixed(2)})`;
        ctx.fillRect(WORLD.width - (d + 1) * block, y, block, block);
      }
    }

    // Top edge pixel mist (covers top spawn region subtly)
    for (let x = 0; x < WORLD.width; x += block) {
      const hT = ((x * 61 + stepTime * 17) & 15);
      const depthT = hT < 5 ? 3 : hT < 11 ? 2 : 1;
      for (let d = 0; d < depthT; d++) {
        ctx.fillStyle = `rgba(224, 234, 236, ${(0.36 - d * 0.1).toFixed(2)})`;
        ctx.fillRect(x, d * block, block, block);
      }
    }

    ctx.restore();
  }

  drawShieldSprite(ctx, e) {
    const px = Math.round(e.x);
    const py = Math.round(e.y);
    const startX = px - 4;
    const startY = py - 4;
    const flash = e.hitFlash > 0;

    const palette = flash
      ? {
          '1': '#1f3b5c',
          '2': '#8ec5ff',
          '3': '#ffffff',
          '4': '#ffffff',
        }
      : {
          '1': '#142338',
          '2': '#3a5f8f',
          '3': '#8fb8eb',
          '4': '#e0f2ff',
        };

    for (let r = 0; r < SHIELD_PIXELS.length; r++) {
      const row = SHIELD_PIXELS[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === ' ') continue;
        ctx.fillStyle = palette[ch];
        ctx.fillRect(startX + c, startY + r, 1, 1);
      }
    }

    if (e.hp < e.maxHp) {
      this.drawUnitHpBar(ctx, px, startY - 5, 12, 3, e.hp / e.maxHp, '#60a5fa');
    }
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
      const isAcid = ex.style === 'acid';

      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = isAcid
        ? progress < 0.35
          ? '#d6ff82'
          : '#56e835'
        : progress < 0.35
          ? '#fff07c'
          : '#ff6a00';
      const inner = Math.max(4, Math.round(r * (1 - progress * 0.5)));
      ctx.fillRect(px - inner, py - inner, inner * 2, inner * 2);

      ctx.fillStyle = isAcid ? '#ff7b1c' : '#e02400';
      const t = 3;
      ctx.fillRect(px - r, py - r, r * 2, t);
      ctx.fillRect(px - r, py + r - t, r * 2, t);
      ctx.fillRect(px - r, py - r, t, r * 2);
      ctx.fillRect(px + r - t, py - r, t, r * 2);
      ctx.restore();
    }
  }

  drawLightningBolts(ctx, bolts) {
    if (!bolts || bolts.length === 0) return;
    ctx.save();
    for (let i = 0; i < bolts.length; i++) {
      const bolt = bolts[i];
      const alpha = Math.max(0, bolt.life / bolt.maxLife);
      const pts = bolt.points;
      if (pts.length < 2) continue;

      ctx.globalAlpha = alpha;
      for (let s = 0; s < pts.length - 1; s++) {
        const a = pts[s];
        const b = pts[s + 1];
        const midX = Math.round((a.x + b.x) * 0.5 + (Math.random() - 0.5) * 8);
        const midY = Math.round((a.y + b.y) * 0.5 + (Math.random() - 0.5) * 8);

        ctx.strokeStyle = bolt.color || '#59e5ff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(Math.round(a.x), Math.round(a.y));
        ctx.lineTo(midX, midY);
        ctx.lineTo(Math.round(b.x), Math.round(b.y));
        ctx.stroke();

        ctx.strokeStyle = '#fff699';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.restore();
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
   * High-contrast crisp square vertical LCD "Strichkraft" bar on the right edge.
   * Dynamically shows the color and remaining tank of the currently selected stroke.
   */
  drawInkBar(ctx, state) {
    const barW = 14;
    const barH = 166;
    const shake =
      this.inkEmptyAlertTimer > 0
        ? Math.round(Math.sin(this.inkEmptyAlertTimer * 55) * 3)
        : 0;
    const x = WORLD.width - barW - 10 + shake;
    const y = 215;

    const activeDef = WALL_TYPES[state.run.selectedWallType] || WALL_TYPES.standard;
    const ratio = Math.max(0, Math.min(1, state.currentInk / Math.max(1, state.maxInk)));

    ctx.save();

    // Hard offset LCD shadow behind bar
    ctx.fillStyle = 'rgba(22, 32, 20, 0.35)';
    ctx.fillRect(x + 2, y + 2, barW, barH);

    // Crisp square dark LCD track (consumed portion at top)
    ctx.fillStyle = '#162014';
    ctx.fillRect(x, y, barW, barH);

    // Active stroke's tank fill from bottom (sharp square pixels)
    const pad = 2;
    const innerW = barW - pad * 2;
    const innerMaxH = barH - pad * 2;
    const fillH = Math.round(innerMaxH * ratio);

    if (fillH > 0) {
      ctx.fillStyle = activeDef.barColor || '#c4d4b2';
      ctx.fillRect(x + pad, y + pad + (innerMaxH - fillH), innerW, fillH);
    }

    if (this.inkEmptyAlertTimer > 0) {
      ctx.strokeStyle = '#c92a2a';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 1, y - 1, barW + 2, barH + 2);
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
