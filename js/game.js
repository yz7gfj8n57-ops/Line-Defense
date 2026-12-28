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
  isSoundEnabled,
  toggleSound,
} from './i18n.js';
import { PixelTransition } from './transition.js';
import { AudioManager } from './audioManager.js';

class Game {
  constructor() {
    initSettings();

    this.canvas = document.getElementById('game-canvas');
    this.transition = new PixelTransition(document.getElementById('transition-canvas'));
    this.audio = new AudioManager({ enabled: isSoundEnabled() });
    this.state = new GameState();
    this.grid = new Grid();
    this.entities = new EntityManager();
    this.renderer = new Renderer(this.canvas);
    this.waveConfig = getWaveConfig(1);
    this.consumedUrlParams = false;
    this.prevWaveWallSnapshot = null;
    this.inheritedWallSnapshot = null;
    this.pendingForcedCurse = null;
    this.undoStack = [];
    this.activeStroke = null;
    this.drawParticleDist = 0;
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
      onUndoStroke: () => this.undoLastStroke(),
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
      onStrokeStart: () => this.handleStrokeStart(),
      onStrokeSegment: (x0, y0, x1, y1) => this.handleDrawSegment(x0, y0, x1, y1),
      onStrokeEnd: () => this.handleStrokeEnd(),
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
    this.syncMusic();
  }

  /**
   * Maps the current game phase & boss/pause state to the matching background loop
   * and smoothly crossfades or dims via AudioManager.
   */
  syncMusic() {
    const phase = this.state.phase;
    if (
      phase === PHASE.LANG ||
      phase === PHASE.MENU ||
      phase === PHASE.SHOP ||
      phase === PHASE.SETTINGS ||
      phase === PHASE.GAMEOVER
    ) {
      this.audio.playMusic('menu', { duckMode: 'normal' });
    } else if (phase === PHASE.BUILD) {
      this.audio.playMusic('build', {
        duckMode: this.isPaused ? 'paused' : 'normal',
      });
    } else if (phase === PHASE.WAVE) {
      const track = this.waveConfig?.isBossWave ? 'boss' : 'wave';
      this.audio.playMusic(track, {
        duckMode: this.isPaused ? 'paused' : 'normal',
      });
    } else if (phase === PHASE.UPGRADE || phase === PHASE.CURSE) {
      this.audio.playMusic('wave', { duckMode: 'dimmed' });
    }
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
    const enabled = toggleSound();
    this.audio.setEnabled(enabled);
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
    this.syncMusic();
  }

  openShop() {
    this.isPaused = false;
    this.input.cancelStroke();
    this.state.phase = PHASE.SHOP;
    this.ui.syncPhase(this.state, this.waveConfig, false);
    this.syncMusic();
  }

  openSettings() {
    this.isPaused = false;
    this.input.cancelStroke();
    this.state.phase = PHASE.SETTINGS;
    this.ui.syncPhase(this.state, this.waveConfig, false);
    this.syncMusic();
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
    this.syncMusic();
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
    this.undoStack.length = 0;
    this.activeStroke = null;
    this.drawParticleDist = 0;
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
    this.syncMusic();
  }

  selectWallType(typeKey) {
    if (!this.isDrawingAllowed()) return;
    if (this.state.selectWallType(typeKey)) {
      this.ui.updatePaletteTanks(this.state);
    }
  }

  handleStrokeStart() {
    if (!this.isDrawingAllowed()) return;
    if (this.state.hasCurse('ink_dropouts')) {
      this.grid.resetDropoutState();
    }
    this.drawParticleDist = 8; // immediate crisp crumb burst on first painted pixel
    if (this.state.phase === PHASE.BUILD) {
      this.activeStroke = {
        typeKey: this.state.run.selectedWallType,
        inkSpent: 0,
        changes: new Map(),
      };
    } else {
      this.activeStroke = null;
    }
  }

  handleStrokeEnd() {
    if (!this.activeStroke) return;
    if (this.activeStroke.changes.size > 0) {
      this.undoStack.push({
        typeKey: this.activeStroke.typeKey,
        inkSpent: this.activeStroke.inkSpent,
        changes: Array.from(this.activeStroke.changes.values()),
      });
    }
    this.activeStroke = null;
    if (this.state.phase === PHASE.BUILD) {
      this.ui.updateBuildButtons(this.undoStack.length > 0);
    }
  }

  /**
   * Undoes only the most recently drawn stroke and refunds its exact ink to that slot.
   */
  undoLastStroke() {
    if (this.state.phase !== PHASE.BUILD || this.isPaused) return;
    this.input.cancelStroke();
    if (this.undoStack.length === 0) return;

    const entry = this.undoStack.pop();
    this.grid.revertStroke(entry.changes);
    this.state.refundInk(entry.typeKey, entry.inkSpent);

    this.ui.updateBuildButtons(this.undoStack.length > 0);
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
      this.state.hasCurse('ink_dropouts'),
      this.activeStroke ? this.activeStroke.changes : null
    );

    if (result.hitNoDraw && result.cellsPainted === 0) {
      this.renderer.triggerNoDrawAlert();
    }

    if (result.inkSpent > 0) {
      this.state.spendInk(activeType, result.inkSpent);
      if (this.activeStroke) {
        this.activeStroke.inkSpent += result.inkSpent;
      }

      // Emit weighty 2–3 px drawing crumbs / sparks / droplets directly at pointer
      const segDist = Math.hypot(x1 - x0, y1 - y0);
      this.drawParticleDist += Math.max(4, segDist);
      if (this.drawParticleDist >= 8) {
        this.drawParticleDist = 0;
        const isBlind =
          this.state.phase === PHASE.BUILD &&
          Boolean(this.waveConfig?.bossDef?.blindBuild);
        if (!isBlind) {
          this.entities.spawnDrawParticles(x1, y1, activeType);
        }
      }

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
      this.ui.updateBossHUD(
        this.entities.getActiveBoss(),
        this.waveConfig.bossDef,
        this.waveConfig.hpScale
      );
    }
    this.ui.showWaveBanner(
      this.state.run.wave,
      this.waveConfig.isBossWave,
      this.waveConfig.bossDef
    );
    this.syncMusic();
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
        this.syncMusic();
        return;
      }
    }

    this.state.rollRunUpgrades();
    this.state.phase = PHASE.UPGRADE;
    this.ui.syncPhase(this.state, this.waveConfig, false);
    this.syncMusic();
  }

  handleGameOver() {
    this.isPaused = false;
    this.input.cancelStroke();
    this.state.run.heartHp = 0;
    this.state.run.heartShield = 0;
    this.renderer.addScreenShake(5.5);
    this.state.phase = PHASE.GAMEOVER;
    this.ui.syncPhase(this.state, this.waveConfig, false);
    this.syncMusic();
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
      this.entities.updateParticles(dt);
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
        this.ui.updateBossHUD(
          activeBoss,
          activeBoss ? this.waveConfig.bossDef : null,
          this.waveConfig.hpScale
        );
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
