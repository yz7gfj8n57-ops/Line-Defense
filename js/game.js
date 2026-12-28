import { getWaveConfig, WALL_TYPES, GREED_CURSES } from './config.js';
import { GameState, PHASE } from './state.js';
import { Grid } from './grid.js';
import { EntityManager } from './entities.js';
import { Renderer } from './renderer.js';
import { InputHandler } from './input.js';
import { UIController } from './ui.js';
import {
  initSettings,
  hasSavedLanguage,
  setLanguage,
  toggleSound,
} from './i18n.js';
import { PixelTransition } from './transition.js';

class Game {
  constructor() {
    initSettings();

    this.canvas = document.getElementById('game-canvas');
    this.transition = new PixelTransition(document.getElementById('transition-canvas'));
    this.state = new GameState();
    this.grid = new Grid();
    this.entities = new EntityManager();
    this.renderer = new Renderer(this.canvas);
    this.waveConfig = getWaveConfig(1);
    this.consumedUrlParams = false;
    this.prevWaveWallSnapshot = null;
    this.inheritedWallSnapshot = null;
    this.pendingForcedCurse = null;
    this.isPaused = false;

    this.ui = new UIController({
      onFirstSelectLanguage: (code) => this.handleFirstSelectLanguage(code),
      onChangeLanguage: (code) => this.handleChangeLanguage(code),
      onToggleSound: () => this.handleToggleSound(),
      onStartRun: () => this.transitionTo(() => this.startNewRun(true)),
      onRetryRun: () => this.transitionTo(() => this.startNewRun(false)),
      onOpenMenu: () => this.transitionTo(() => this.openMenu()),
      onOpenShop: () => this.transitionTo(() => this.openShop()),
      onOpenSettings: () => this.transitionTo(() => this.openSettings()),
      onTogglePause: () => this.togglePause(),
      onResumeGame: () => this.setPaused(false),
      onResetWalls: () => this.resetWalls(),
      onStartWave: () => this.startWave(false),
      onSelectWallType: (typeKey) => this.selectWallType(typeKey),
      onBuyPermanentUpgrade: (id) => this.buyPermanentUpgrade(id),
      onBuyTacticalUnlock: (id) => this.buyTacticalUnlock(id),
      onSelectRunUpgrade: (id) => this.selectRunUpgrade(id),
      onRerollRunUpgrades: () => this.rerollRunUpgrades(),
      onBanRunUpgrade: (id) => this.banRunUpgrade(id),
      onSkipRunUpgrade: () => this.skipRunUpgrade(),
      onAcceptCurse: () => this.acceptCurse(),
      onSkipCurse: () => this.skipCurse(),
    });

    this.input = new InputHandler(this.canvas, {
      canDraw: () => this.isDrawingAllowed(),
      isRulerMode: () => this.state.hasCurse('ruler_only'),
      onRulerPreview: (line) => this.renderer.setRulerPreview(line),
      onStrokeSegment: (x0, y0, x1, y1) => this.handleDrawSegment(x0, y0, x1, y1),
    });

    window.addEventListener('resize', () => this.renderer.resize());
    window.addEventListener('keydown', (e) => {
      if (
        e.key === 'Escape' &&
        (this.state.phase === PHASE.BUILD || this.state.phase === PHASE.WAVE)
      ) {
        this.togglePause();
      }
    });

    this.lastFrameTime = performance.now();
    this.elapsedTime = 0;

    if (!hasSavedLanguage()) {
      this.openLanguageScreen();
    } else {
      this.openMenu();
    }

    requestAnimationFrame((now) => this.loop(now));

    // Optionales Dev-Panel (nur bei ?dev=1; vor Live-Gang einfach diese 3 Zeilen + js/debug.js löschen)
    if (new URLSearchParams(window.location.search).get('dev') === '1') {
      import('./debug.js').then((m) => m.mountDebugPanel(this));
    }
  }

  transitionTo(action) {
    this.input.cancelStroke();
    this.transition.play(() => action());
  }

  isDrawingAllowed() {
    if (this.isPaused || this.transition.active) return false;
    if (this.state.phase === PHASE.BUILD) return true;
    if (
      this.state.phase === PHASE.WAVE &&
      Boolean(this.waveConfig?.bossDef?.liveBuild)
    ) {
      return true;
    }
    return false;
  }

  openLanguageScreen() {
    this.isPaused = false;
    this.input.cancelStroke();
    this.grid.clearWalls();
    this.entities.reset();
    this.state.phase = PHASE.LANG;
    this.ui.syncPhase(this.state, this.waveConfig, false);
  }

  handleFirstSelectLanguage(code) {
    setLanguage(code);
    this.transitionTo(() => {
      this.ui.applyStaticTranslations();
      this.openMenu();
    });
  }

  handleChangeLanguage(code) {
    setLanguage(code);
    this.transitionTo(() => {
      this.ui.applyStaticTranslations();
      this.ui.syncPhase(this.state, this.waveConfig, this.isPaused);
    });
  }

  handleToggleSound() {
    toggleSound();
    this.ui.renderSettingsScreen();
  }

  openMenu() {
    this.isPaused = false;
    this.input.cancelStroke();
    this.grid.clearWalls();
    this.entities.reset();
    this.prevWaveWallSnapshot = null;
    this.inheritedWallSnapshot = null;
    this.state.phase = PHASE.MENU;
    this.waveConfig = getWaveConfig(1);
    this.ui.syncPhase(this.state, this.waveConfig, false);
  }

  openShop() {
    this.isPaused = false;
    this.input.cancelStroke();
    this.state.phase = PHASE.SHOP;
    this.ui.syncPhase(this.state, this.waveConfig, false);
  }

  openSettings() {
    this.isPaused = false;
    this.input.cancelStroke();
    this.state.phase = PHASE.SETTINGS;
    this.ui.syncPhase(this.state, this.waveConfig, false);
  }

  togglePause() {
    if (this.state.phase !== PHASE.BUILD && this.state.phase !== PHASE.WAVE) return;
    this.setPaused(!this.isPaused);
  }

  setPaused(paused) {
    this.isPaused = Boolean(paused);
    if (this.isPaused) {
      this.input.cancelStroke();
    }
    this.ui.setPaused(this.isPaused);
  }

  /**
   * Starts a fresh Roguelike run at Wave 1 with all Run upgrades, curses & unlocked
   * elements reset. Optional URL test params (?wave=, ?event=, ?slots=, ?boss=, ?curse=, ?applyCurse=)
   * are only applied once on initial menu launch, never on Game Over retries.
   */
  startNewRun(allowUrlParams = false) {
    this.isPaused = false;
    this.input.cancelStroke();
    this.prevWaveWallSnapshot = null;
    this.inheritedWallSnapshot = null;
    this.pendingForcedCurse = null;
    this.state.startNewRun();

    let forcedEvent = null;
    let forcedBoss = null;
    let hasUrlSlots = false;

    if (allowUrlParams && !this.consumedUrlParams) {
      this.consumedUrlParams = true;
      const params = new URLSearchParams(window.location.search);
      const paramWave = parseInt(params.get('wave') || '', 10);
      const paramEvent = params.get('event');
      const paramSlots = params.get('slots');
      const paramBoss = params.get('boss');
      const paramCurse = params.get('curse');
      const paramApplyCurse = params.get('applyCurse');

      if (Number.isFinite(paramWave) && paramWave >= 1) {
        this.state.run.wave = paramWave;
      }
      if (paramEvent) {
        forcedEvent = paramEvent;
      }
      if (paramBoss) {
        forcedBoss = paramBoss;
      }
      if (paramCurse) {
        this.pendingForcedCurse = paramCurse;
      }
      if (paramApplyCurse) {
        for (const raw of paramApplyCurse.split(',')) {
          const cid = raw.trim();
          if (GREED_CURSES.some((c) => c.id === cid) && !this.state.hasCurse(cid)) {
            this.state.run.activeCurses.push(cid);
            if (cid === 'ruler_only') {
              this.state.run.wallHpMultiplier *= 1.3;
            }
          }
        }
      }
      if (paramSlots) {
        hasUrlSlots = true;
        for (const raw of paramSlots.split(',')) {
          const key = raw.trim();
          if (WALL_TYPES[key] && !this.state.run.unlockedSlots.includes(key)) {
            this.state.run.unlockedSlots.push(key);
          }
        }
        this.state.refillAllInk();
      }
    }

    if (this.state.hasTactic('startElement') && !hasUrlSlots) {
      this.state.assignRandomStartElement();
    }

    this.enterBuildPhase(forcedEvent, forcedBoss);
  }

  enterBuildPhase(forcedEventId = null, forcedBossId = null) {
    this.isPaused = false;
    this.input.cancelStroke();
    this.entities.reset();
    this.state.run.heartShield = 0;

    const w = this.state.run.wave;
    const isBossWave = w % 10 === 0;
    const bossId = isBossWave ? this.state.selectBossForWave(w, forcedBossId) : null;
    const eventId = isBossWave
      ? null
      : forcedEventId || this.state.rollWaveEvent(Boolean(this.prevWaveWallSnapshot));

    this.state.run.currentEventId = eventId;
    this.waveConfig = getWaveConfig(w, eventId, bossId);
    this.state.run.currentWaveInkMult = this.waveConfig.event?.inkMult || 1;
    this.state.refillAllInk();

    if (this.waveConfig.event?.keepWalls && this.prevWaveWallSnapshot) {
      this.inheritedWallSnapshot = this.prevWaveWallSnapshot;
      this.grid.restoreWallSnapshot(this.inheritedWallSnapshot);
    } else {
      this.inheritedWallSnapshot = null;
      this.grid.clearWalls();
    }
    this.prevWaveWallSnapshot = null;

    this.grid.rebuildNoDrawZones(this.waveConfig.spawns);

    if (this.waveConfig.bossDef?.liveBuild) {
      this.state.phase = PHASE.BUILD;
      this.startWave(true);
      return;
    }

    this.state.phase = PHASE.BUILD;
    this.ui.syncPhase(this.state, this.waveConfig, false);
    this.ui.updateWavePreview(this.waveConfig, this.state);
    this.ui.updateBuildButtons(false);
  }

  selectWallType(typeKey) {
    if (!this.isDrawingAllowed()) return;
    if (this.state.selectWallType(typeKey)) {
      this.ui.updatePaletteTanks(this.state);
    }
  }

  resetWalls() {
    if (this.state.phase !== PHASE.BUILD || this.isPaused) return;
    this.input.cancelStroke();
    if (this.inheritedWallSnapshot) {
      this.grid.restoreWallSnapshot(this.inheritedWallSnapshot);
    } else {
      this.grid.clearWalls();
    }
    this.state.refillAllInk();
    this.ui.updateBuildButtons(false);
    this.ui.updatePaletteTanks(this.state);
  }

  handleDrawSegment(x0, y0, x1, y1) {
    if (!this.isDrawingAllowed()) return;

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
      activeType,
      this.state.hasCurse('ink_dropouts')
    );

    if (result.hitNoDraw && result.cellsPainted === 0) {
      this.renderer.triggerNoDrawAlert();
    }

    if (result.inkSpent > 0) {
      this.state.spendInk(activeType, result.inkSpent);
      this.ui.hideBuildHint();
      if (this.state.phase === PHASE.BUILD) {
        this.ui.updateBuildButtons(true);
      } else if (
        this.state.phase === PHASE.WAVE &&
        (activeType === 'lightning' || activeType === 'steel')
      ) {
        this.grid.triggerElectroFenceConnections();
      }
      this.ui.updatePaletteTanks(this.state);

      if (this.state.getCurrentInk(activeType) <= 0.1) {
        this.renderer.triggerInkEmptyAlert();
      }
    }
  }

  startWave(isLiveBuildStart = false) {
    if (this.state.phase !== PHASE.BUILD || this.isPaused) return;

    this.input.cancelStroke();
    if (!isLiveBuildStart) {
      this.state.applyUnusedInkBonuses();
    } else {
      this.state.run.pendingSparfuchsGold = 0;
      this.state.run.heartShield = 0;
    }
    this.state.phase = PHASE.WAVE;

    this.grid.triggerElectroFenceConnections();

    const heartRadius = this.renderer.getHeartRadius(this.state);
    this.grid.recomputeFlowField(heartRadius);
    this.entities.startWave(this.waveConfig);

    this.ui.syncPhase(this.state, this.waveConfig, false);
    this.ui.updateWaveEnemies(this.entities.remainingCount);
    if (this.waveConfig.isBossWave) {
      this.ui.updateBossHUD(this.entities.getActiveBoss(), this.waveConfig.bossDef);
    }
    this.ui.showWaveBanner(
      this.state.run.wave,
      this.waveConfig.isBossWave,
      this.waveConfig.bossDef
    );
  }

  handleWaveCleared() {
    this.isPaused = false;
    this.input.cancelStroke();

    this.prevWaveWallSnapshot = this.grid.hasSolidWalls()
      ? this.grid.captureWallSnapshot()
      : null;
    this.inheritedWallSnapshot = null;

    this.grid.clearWalls();
    this.entities.reset();
    this.state.awardWaveGold(this.waveConfig.goldReward);

    const triggerCurse =
      this.state.isCurseWave() || Boolean(this.pendingForcedCurse);
    if (triggerCurse) {
      const curse = this.state.rollCurseOffer(this.pendingForcedCurse);
      this.pendingForcedCurse = null;
      if (curse) {
        this.state.phase = PHASE.CURSE;
        this.ui.syncPhase(this.state, this.waveConfig, false);
        return;
      }
    }

    this.state.rollRunUpgrades();
    this.state.phase = PHASE.UPGRADE;
    this.ui.syncPhase(this.state, this.waveConfig, false);
  }

  handleGameOver() {
    this.isPaused = false;
    this.input.cancelStroke();
    this.state.run.heartHp = 0;
    this.state.run.heartShield = 0;
    this.renderer.addScreenShake(5.5);
    this.state.phase = PHASE.GAMEOVER;
    this.ui.syncPhase(this.state, this.waveConfig, false);
  }

  selectRunUpgrade(upgradeId) {
    if (this.state.phase !== PHASE.UPGRADE) return;
    if (this.state.applyRunUpgrade(upgradeId)) {
      this.enterBuildPhase();
    }
  }

  rerollRunUpgrades() {
    if (this.state.phase !== PHASE.UPGRADE) return;
    if (this.state.rerollRunUpgrades()) {
      this.ui.renderRunUpgrades(this.state);
    }
  }

  banRunUpgrade(upgradeId) {
    if (this.state.phase !== PHASE.UPGRADE) return;
    if (this.state.banRunUpgrade(upgradeId)) {
      this.ui.renderRunUpgrades(this.state);
    }
  }

  skipRunUpgrade() {
    if (this.state.phase !== PHASE.UPGRADE) return;
    if (this.state.skipRunUpgrade()) {
      this.enterBuildPhase();
    }
  }

  acceptCurse() {
    if (this.state.phase !== PHASE.CURSE) return;
    if (this.state.acceptCurse()) {
      this.enterBuildPhase();
    }
  }

  skipCurse() {
    if (this.state.phase !== PHASE.CURSE) return;
    if (this.state.skipCurse()) {
      this.enterBuildPhase();
    }
  }

  buyPermanentUpgrade(id) {
    if (this.state.buyPermanentUpgrade(id)) {
      this.ui.renderPermanentShop(this.state);
      this.ui.updateHUD(this.state);
    }
  }

  buyTacticalUnlock(id) {
    if (this.state.buyTacticalUnlock(id)) {
      this.ui.renderPermanentShop(this.state);
      this.ui.updateHUD(this.state);
    }
  }

  update(dt) {
    if (this.isPaused) return;

    this.elapsedTime += dt;

    if (this.state.run.heartHitFlash > 0) {
      this.state.run.heartHitFlash = Math.max(0, this.state.run.heartHitFlash - dt * 4);
    }
    if (this.state.run.heartShake > 0) {
      this.state.run.heartShake = Math.max(0, this.state.run.heartShake - dt * 5);
    }

    if (this.state.phase === PHASE.BUILD) {
      this.grid.updateHazards(dt);
    } else if (this.state.phase === PHASE.WAVE) {
      const heartRadius = this.renderer.getHeartRadius(this.state);
      const { heartDamageTaken, waveCleared } = this.entities.updateWave(
        dt,
        this.grid,
        heartRadius,
        {
          thornLevel: this.state.run.thornLevel,
          wallDamageMult: this.state.getWallDamageMultiplier(),
          elementDamageMult: this.state.getElementDamageMultiplier(),
          hasNapalm: this.state.run.hasNapalm,
          hasAcidBlast: this.state.run.hasAcidBlast,
          hasHighVoltage: this.state.run.hasHighVoltage,
        }
      );

      // Forward explosion / boss / lightning screen-shake impulses to Renderer
      const shakeImpulse = this.entities.consumeShake();
      if (shakeImpulse > 0) {
        this.renderer.addScreenShake(shakeImpulse);
      }

      this.ui.updateWaveEnemies(this.entities.remainingCount);
      if (this.waveConfig.isBossWave) {
        const activeBoss = this.entities.getActiveBoss();
        this.ui.updateBossHUD(activeBoss, activeBoss ? this.waveConfig.bossDef : null);
      }

      if (heartDamageTaken > 0) {
        this.state.damageHeart(heartDamageTaken);
        this.renderer.addScreenShake(Math.min(5.5, 2.2 + heartDamageTaken * 0.55));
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
