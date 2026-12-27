import { getWaveConfig, WALL_TYPES } from './config.js';
import { GameState, PHASE } from './state.js';
import { Grid } from './grid.js';
import { EntityManager } from './entities.js';
import { Renderer } from './renderer.js';
import { InputHandler } from './input.js';
import { UIController } from './ui.js';

class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.state = new GameState();
    this.grid = new Grid();
    this.entities = new EntityManager();
    this.renderer = new Renderer(this.canvas);
    this.waveConfig = getWaveConfig(1);
    this.consumedUrlParams = false;

    this.ui = new UIController({
      onStartRun: () => this.startNewRun(true),
      onRetryRun: () => this.startNewRun(false),
      onOpenMenu: () => this.openMenu(),
      onResetWalls: () => this.resetWalls(),
      onStartWave: () => this.startWave(),
      onSelectWallType: (typeKey) => this.selectWallType(typeKey),
      onBuyPermanentUpgrade: (id) => this.buyPermanentUpgrade(id),
      onSelectRunUpgrade: (id) => this.selectRunUpgrade(id),
    });

    this.input = new InputHandler(this.canvas, {
      canDraw: () => this.state.phase === PHASE.BUILD,
      onStrokeSegment: (x0, y0, x1, y1) => this.handleDrawSegment(x0, y0, x1, y1),
    });

    window.addEventListener('resize', () => this.renderer.resize());

    this.lastFrameTime = performance.now();
    this.elapsedTime = 0;

    this.openMenu();
    requestAnimationFrame((now) => this.loop(now));
  }

  openMenu() {
    this.input.cancelStroke();
    this.grid.clearWalls();
    this.entities.reset();
    this.state.phase = PHASE.MENU;
    this.waveConfig = getWaveConfig(1);
    this.ui.syncPhase(this.state);
  }

  /**
   * Starts a fresh Roguelike run at Wave 1 with all Run upgrades & unlocked elements reset.
   * Optional URL test parameters (?wave=, ?event=, ?slots=) are only applied once on
   * initial menu launch, never on Game Over retries.
   */
  startNewRun(allowUrlParams = false) {
    this.input.cancelStroke();
    this.state.startNewRun();

    let forcedEvent = null;
    if (allowUrlParams && !this.consumedUrlParams) {
      this.consumedUrlParams = true;
      const params = new URLSearchParams(window.location.search);
      const paramWave = parseInt(params.get('wave') || '', 10);
      const paramEvent = params.get('event');
      const paramSlots = params.get('slots');

      if (Number.isFinite(paramWave) && paramWave >= 1) {
        this.state.run.wave = paramWave;
      }
      if (paramEvent) {
        forcedEvent = paramEvent;
      }
      if (paramSlots) {
        for (const raw of paramSlots.split(',')) {
          const key = raw.trim();
          if (WALL_TYPES[key] && !this.state.run.unlockedSlots.includes(key)) {
            this.state.run.unlockedSlots.push(key);
          }
        }
        this.state.refillAllInk();
      }
    }

    this.enterBuildPhase(forcedEvent);
  }

  enterBuildPhase(forcedEventId = null) {
    this.input.cancelStroke();
    this.entities.reset();
    this.grid.clearWalls();
    this.state.refillAllInk();
    this.state.run.heartShield = 0;
    this.state.phase = PHASE.BUILD;

    const eventId = forcedEventId || this.state.rollWaveEvent();
    this.state.run.currentEventId = eventId;
    this.waveConfig = getWaveConfig(this.state.run.wave, eventId);
    this.grid.rebuildNoDrawZones(this.waveConfig.spawns);

    this.ui.syncPhase(this.state);
    this.ui.updateWavePreview(this.waveConfig);
    this.ui.updateBuildButtons(false);
  }

  selectWallType(typeKey) {
    if (this.state.phase !== PHASE.BUILD) return;
    if (this.state.selectWallType(typeKey)) {
      this.ui.updatePaletteTanks(this.state);
    }
  }

  /**
   * Clears all drawn walls & floor surfaces of the current Build Phase and refills all tanks.
   */
  resetWalls() {
    if (this.state.phase !== PHASE.BUILD) return;
    this.input.cancelStroke();
    this.grid.clearWalls();
    this.state.refillAllInk();
    this.ui.updateBuildButtons(false);
    this.ui.updatePaletteTanks(this.state);
  }

  handleDrawSegment(x0, y0, x1, y1) {
    if (this.state.phase !== PHASE.BUILD) return;

    const activeType = this.state.run.selectedWallType;
    const availableInk = this.state.getCurrentInk(activeType);

    if (availableInk <= 0.1) {
      this.renderer.triggerInkEmptyAlert();
      return;
    }

    const result = this.grid.paintStroke(
      x0,
      y0,
      x1,
      y1,
      this.state.wallHp,
      availableInk,
      this.state.getBrushDiameter(activeType),
      activeType
    );

    if (result.hitNoDraw && result.cellsPainted === 0) {
      this.renderer.triggerNoDrawAlert();
    }

    if (result.inkSpent > 0) {
      this.state.spendInk(activeType, result.inkSpent);
      this.ui.hideBuildHint();
      this.ui.updateBuildButtons(this.grid.hasAnyDrawing);
      this.ui.updatePaletteTanks(this.state);

      if (this.state.getCurrentInk(activeType) <= 0.1) {
        this.renderer.triggerInkEmptyAlert();
      }
    }
  }

  startWave() {
    if (this.state.phase !== PHASE.BUILD) return;

    this.input.cancelStroke();
    this.state.applyUnusedInkBonuses();
    this.state.phase = PHASE.WAVE;

    // Trigger immediate chain reaction for any Oil touching a Fire line
    this.grid.triggerAdjacentOilIgnitions();

    const heartRadius = this.renderer.getHeartRadius(this.state);
    this.grid.recomputeFlowField(heartRadius);
    this.entities.startWave(this.waveConfig);

    this.ui.syncPhase(this.state);
    this.ui.updateWaveEnemies(this.entities.remainingCount);
    this.ui.showWaveBanner(this.state.run.wave, this.waveConfig.isBossWave);
  }

  handleWaveCleared() {
    this.grid.clearWalls();
    this.entities.reset();
    this.state.awardWaveGold(this.waveConfig.goldReward);
    this.state.rollRunUpgrades(2);
    this.state.phase = PHASE.UPGRADE;
    this.ui.syncPhase(this.state);
  }

  handleGameOver() {
    this.state.run.heartHp = 0;
    this.state.run.heartShield = 0;
    this.state.phase = PHASE.GAMEOVER;
    this.ui.syncPhase(this.state);
  }

  selectRunUpgrade(upgradeId) {
    if (this.state.phase !== PHASE.UPGRADE) return;
    if (this.state.applyRunUpgrade(upgradeId)) {
      this.enterBuildPhase();
    }
  }

  buyPermanentUpgrade(id) {
    if (this.state.buyPermanentUpgrade(id)) {
      this.ui.renderPermanentShop(this.state);
      this.ui.updateHUD(this.state);
    }
  }

  update(dt) {
    this.elapsedTime += dt;

    if (this.state.run.heartHitFlash > 0) {
      this.state.run.heartHitFlash = Math.max(0, this.state.run.heartHitFlash - dt * 4);
    }
    if (this.state.run.heartShake > 0) {
      this.state.run.heartShake = Math.max(0, this.state.run.heartShake - dt * 5);
    }

    if (this.state.phase === PHASE.BUILD) {
      // Keeps Fire line pixel flicker subtly animated while building
      this.grid.updateHazards(dt);
    } else if (this.state.phase === PHASE.WAVE) {
      const heartRadius = this.renderer.getHeartRadius(this.state);
      const { heartDamageTaken, waveCleared } = this.entities.updateWave(
        dt,
        this.grid,
        heartRadius,
        this.state.run.thornLevel
      );

      this.ui.updateWaveEnemies(this.entities.remainingCount);

      if (heartDamageTaken > 0) {
        this.state.damageHeart(heartDamageTaken);
        this.ui.updateHUD(this.state);

        if (this.state.run.heartHp <= 0) {
          this.handleGameOver();
          return;
        }
      }

      if (waveCleared) {
        this.handleWaveCleared();
      }
    } else if (this.state.phase === PHASE.GAMEOVER) {
      this.entities.updateGameOverAmbient(dt);
    }
  }

  loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    this.update(dt);
    this.renderer.render(
      dt,
      this.elapsedTime,
      this.state,
      this.grid,
      this.entities,
      this.waveConfig
    );

    requestAnimationFrame((t) => this.loop(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new Game();
});
