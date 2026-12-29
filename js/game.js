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
import { getBossCardForBossId } from './cards.js';
import { preloadAllBestiaryDetailSheets } from './bestiaryDetail.js';

const DRAW_SFX_BY_WALL_TYPE = {
  standard: 'drawWall',
  steel: 'drawSteel',
  fire: 'drawFire',
  lightning: 'drawLightning',
  oil: 'drawOil',
  acid: 'drawAcid',
  poison: 'drawPoison',
  ice: 'drawIce',
  gravity: 'drawGravity',
};

class Game {
  constructor() {
    initSettings();

    this.canvas = document.getElementById('game-canvas');
    this.transition = new PixelTransition(document.getElementById('transition-canvas'));
    this.audio = new AudioManager({ enabled: isSoundEnabled() });
    window.testSFX = (name) => this.audio.testSfx(name);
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
    this.waveSpeed = 1;
    this.lastWaveBossSlainByCombat = false;

    this.ui = new UIController({
      onFirstSelectLanguage: (code) => this.handleFirstSelectLanguage(code),
      onChangeLanguage: (code) => this.handleChangeLanguage(code),
      onToggleSound: () => this.handleToggleSound(),
      onOpenSettingsAudio: () => this.openSettingsSubView('audio'),
      onOpenSettingsLang: () => this.openSettingsSubView('lang'),
      onBackToSettingsMain: () => this.openSettingsSubView('main'),
      onChangeMasterVolume: (val) => this.audio.setMasterVolume(val),
      onChangeMusicVolume: (val) => this.audio.setMusicVolume(val),
      onChangeSfxVolume: (val, preview) => this.audio.setSfxVolume(val, { preview }),
      onOpenResetConfirm: () => this.openResetConfirm(),
      onCancelResetProgress: () => this.cancelResetProgress(),
      onConfirmResetProgress: () => this.confirmResetProgress(),
      onContinueRun: () => {
        this.audio.playSfx('click');
        this.transitionTo(() => this.continueSavedRun());
      },
      onStartRun: () => {
        this.audio.playSfx('click');
        this.transitionTo(() => this.startNewRun(true));
      },
      onRetryRun: () => {
        this.audio.playSfx('click');
        this.transitionTo(() => this.startNewRun(false));
      },
      onOpenMenu: () => {
        this.audio.playSfx('click');
        this.transitionTo(() => this.openMenu());
      },
      onOpenAlbum: () => {
        this.audio.playSfx('click');
        this.transitionTo(() => this.openAlbum());
      },
      onOpenShop: () => {
        this.audio.playSfx('click');
        this.transitionTo(() => this.openShop());
      },
      onAlbumUiClick: () => this.audio.playSfx('click'),
      onInspectHandCard: () => this.audio.playSfx('click'),
      onOpenSettings: () => {
        this.audio.playSfx('click');
        this.transitionTo(() => this.openSettings());
      },
      onTogglePause: () => {
        this.audio.playSfx('click');
        this.togglePause();
      },
      onResumeGame: () => {
        this.audio.playSfx('click');
        this.setPaused(false);
      },
      onOpenRunDeck: () => {
        this.audio.playSfx('click');
        this.ui.openRunDeckModal(this.state);
      },
      onCloseRunDeck: () => {
        this.audio.playSfx('click');
        this.ui.closeRunDeckModal();
      },
      onToggleWaveSpeed: () => this.toggleWaveSpeed(),
      onUndoStroke: () => this.undoLastStroke(),
      onClearAllStrokes: () => this.clearAllBuiltStrokes(),
      onStartWave: () => this.startWave(false),
      onSelectWallType: (typeKey) => this.selectWallType(typeKey),
      onBuyPermanentUpgrade: (id) => this.buyPermanentUpgrade(id),
      onBuyTacticalUnlock: (id) => this.buyTacticalUnlock(id),
      onBuyScratchTicket: (ticketId) => this.buyScratchTicket(ticketId),
      onScratchMove: () => this.audio.playSfx('scratch'),
      onScratchRevealed: () => this.audio.playSfx('reveal'),
      onScratchCollected: () => {
        this.audio.playSfx('click');
        this.ui.renderPermanentShop(this.state);
      },
      onContinueAfterBossUnlock: () => this.continueAfterBossUnlock(),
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
      onDrawingActiveChange: (active) => {
        this.ui.setDrawingFade(active);
        this.renderer.setDrawingFade(active);
        if (active) this.ui.hideAllTooltips();
      },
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

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('bestiary') === 'all') {
      this.state.bestiary.unlockAll();
    }

    if (!hasSavedLanguage()) {
      this.openLanguageScreen();
    } else {
      this.openMenu();
    }

    requestAnimationFrame((now) => this.loop(now));

    // Alle 20 Bestiarium-Detail-Sprites (11 Gegner + 9 Bosse) non-blocking im Hintergrund vorladen
    window.setTimeout(() => preloadAllBestiaryDetailSheets(), 200);

    // Optionales Dev-Panel (nur bei ?dev=1; vor Live-Gang einfach diese 3 Zeilen + js/debug.js löschen)
    if (urlParams.get('dev') === '1') {
      import('./debug.js').then((m) => m.mountDebugPanel(this));
    }
  }

  transitionTo(action) {
    this.input.cancelStroke();
    this.transition.play(() => action());
  }

  isCorrectionDrawMode() {
    return (
      this.state.phase === PHASE.WAVE &&
      !this.waveConfig?.bossDef?.liveBuild &&
      Boolean(this.state.run.hasKorrekturTinte) &&
      (this.state.run.waveCorrectionInk || 0) > 0.1
    );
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
    if (this.isCorrectionDrawMode()) {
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
      phase === PHASE.ALBUM ||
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
    this.audio.playSfx('click');
    setLanguage(code);
    this.transitionTo(() => {
      this.ui.applyStaticTranslations();
      this.openMenu();
    });
  }

  handleChangeLanguage(code) {
    this.audio.playSfx('click');
    setLanguage(code);
    this.ui.applyStaticTranslations();
    this.ui.renderSettingsScreen(this.audio.getVolumes());
    this.ui.renderMainMenuStats(this.state);
  }

  handleToggleSound() {
    const enabled = toggleSound();
    this.audio.setEnabled(enabled);
    if (enabled) {
      this.audio.playSfx('click');
    }
    this.ui.renderSettingsScreen(this.audio.getVolumes());
  }

  openSettingsSubView(view) {
    this.audio.playSfx('click');
    this.ui.showResetConfirm(false);
    this.ui.hideResetDoneNotice();
    this.ui.setSettingsSubView(view);
    this.ui.renderSettingsScreen(this.audio.getVolumes());
  }

  openResetConfirm() {
    this.audio.playSfx('click');
    this.ui.hideResetDoneNotice();
    this.ui.showResetConfirm(true);
  }

  cancelResetProgress() {
    this.audio.playSfx('click');
    this.ui.showResetConfirm(false);
  }

  confirmResetProgress() {
    this.state.resetProgress();
    this.prevWaveWallSnapshot = null;
    this.inheritedWallSnapshot = null;
    this.pendingForcedCurse = null;
    this.undoStack.length = 0;
    this.activeStroke = null;
    this.grid.clearWalls();
    this.entities.reset();

    this.ui.renderMainMenuStats(this.state);
    this.ui.renderPermanentShop(this.state);
    this.ui.updateHUD(this.state);
    this.ui.showResetConfirm(false);
    this.ui.showResetDoneNotice();
    this.audio.playSfx('undo');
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

  openAlbum() {
    this.isPaused = false;
    this.input.cancelStroke();
    this.state.phase = PHASE.ALBUM;
    this.ui.syncPhase(this.state, this.waveConfig, false);
    this.syncMusic();
  }

  openShop() {
    this.isPaused = false;
    this.input.cancelStroke();
    this.state.phase = PHASE.SHOP;
    this.ui.setShopTab('scratch');
    this.ui.setShopSpeech('shop.speechWelcome');
    this.ui.syncPhase(this.state, this.waveConfig, false);
    this.syncMusic();
  }

  openSettings() {
    this.isPaused = false;
    this.input.cancelStroke();
    this.state.phase = PHASE.SETTINGS;
    this.ui.setSettingsSubView('main');
    this.ui.showResetConfirm(false);
    this.ui.hideResetDoneNotice();
    this.ui.syncPhase(this.state, this.waveConfig, false);
    this.ui.renderSettingsScreen(this.audio.getVolumes());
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

  /**
   * Restores an auto-saved Run from localStorage (survives mobile background tab reloads).
   */
  continueSavedRun() {
    this.isPaused = false;
    this.input.cancelStroke();
    const payload = this.state.restoreSavedRun();
    if (!payload) {
      this.startNewRun(false);
      return;
    }
    this.prevWaveWallSnapshot = this.grid.deserializeWallSnapshot(payload.inheritedWalls);
    this.inheritedWallSnapshot = null;
    this.pendingForcedCurse = null;

    this.enterBuildPhase(
      this.state.run.currentEventId || null,
      this.state.run.currentBossId || null,
      true
    );
  }

  enterBuildPhase(forcedEventId = null, forcedBossId = null, isRestoringSave = false) {
    this.isPaused = false;
    this.input.cancelStroke();
    this.undoStack.length = 0;
    this.activeStroke = null;
    this.drawParticleDist = 0;
    this.entities.reset();
    this.state.run.heartShield = 0;

    const w = this.state.run.wave;
    const isBossWave = w % 10 === 0;
    const bossId = isBossWave
      ? isRestoringSave && forcedBossId
        ? forcedBossId
        : this.state.selectBossForWave(w, forcedBossId)
      : null;
    const eventId = isBossWave
      ? null
      : isRestoringSave
        ? forcedEventId || null
        : forcedEventId || this.state.rollWaveEvent(Boolean(this.prevWaveWallSnapshot));

    this.state.run.currentEventId = eventId;
    this.state.run.currentBossId = bossId;
    this.waveConfig = getWaveConfig(w, eventId, bossId);
    this.state.run.currentWaveInkMult = this.waveConfig.event?.inkMult || 1;
    this.state.refillAllInk();
    this.state.refillCorrectionInk();

    if (this.waveConfig.event?.keepWalls && this.prevWaveWallSnapshot) {
      this.inheritedWallSnapshot = this.prevWaveWallSnapshot;
      this.grid.restoreWallSnapshot(this.inheritedWallSnapshot);
    } else {
      this.inheritedWallSnapshot = null;
      this.grid.clearWalls();
    }
    this.prevWaveWallSnapshot = null;

    this.grid.rebuildNoDrawZones(this.waveConfig.spawns);

    // Auto-save at start of every Build Phase so mobile tab reloads never lose the run!
    this.state.saveActiveRun(this.grid.serializeWallSnapshot(this.inheritedWallSnapshot));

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
    const prevType = this.state.run.selectedWallType;
    if (this.state.selectWallType(typeKey)) {
      if (typeKey !== prevType) {
        this.audio.playSfx('click');
      }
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
   * Undoes only the most recently drawn stroke and refunds 100 % of its ink.
   */
  undoLastStroke() {
    if (this.state.phase !== PHASE.BUILD || this.isPaused) return;
    this.input.cancelStroke();
    if (this.undoStack.length === 0) return;

    const entry = this.undoStack.pop();
    this.grid.revertStroke(entry.changes);
    this.state.refundInk(entry.typeKey, entry.inkSpent);
    this.audio.playSfx('undo');

    this.ui.updateBuildButtons(this.undoStack.length > 0);
    this.ui.updatePaletteTanks(this.state);
  }

  /**
   * Long-press (0.55s) on Undo: clears ALL strokes drawn in this Build Phase
   * (preserving inherited Mauer-Erbe walls!) and refunds 100 % of their ink.
   */
  clearAllBuiltStrokes() {
    if (this.state.phase !== PHASE.BUILD || this.isPaused) return;
    this.input.cancelStroke();
    if (this.undoStack.length === 0) return;

    while (this.undoStack.length > 0) {
      const entry = this.undoStack.pop();
      this.grid.revertStroke(entry.changes);
      this.state.refundInk(entry.typeKey, entry.inkSpent);
    }
    this.audio.playSfx('undo');

    this.ui.updateBuildButtons(false);
    this.ui.updatePaletteTanks(this.state);
  }

  toggleWaveSpeed() {
    if (this.state.phase !== PHASE.WAVE || this.waveConfig?.bossDef?.liveBuild) return;
    this.waveSpeed = this.waveSpeed === 1 ? 2 : 1;
    this.audio.playSfx('click');
    this.ui.updateWaveSpeedButton(this.waveSpeed, false);
  }

  handleDrawSegment(x0, y0, x1, y1) {
    if (!this.isDrawingAllowed()) return;

    const isCorrectionMode = this.isCorrectionDrawMode();
    const activeType = isCorrectionMode ? 'standard' : this.state.run.selectedWallType;
    const availableInk = isCorrectionMode
      ? this.state.run.waveCorrectionInk
      : this.state.getCurrentInk(activeType);

    if (availableInk <= 0.1) {
      this.renderer.triggerInkEmptyAlert();
      return;
    }

    const inkCostMult =
      !isCorrectionMode && activeType === 'lightning' && this.state.run.hasUeberladung
        ? 1.25
        : 1;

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
      this.activeStroke ? this.activeStroke.changes : null,
      inkCostMult
    );

    if (result.hitNoDraw && result.cellsPainted === 0) {
      this.renderer.triggerNoDrawAlert();
    }

    if (result.inkSpent > 0) {
      if (isCorrectionMode) {
        this.state.spendCorrectionInk(result.inkSpent);
      } else {
        this.state.spendInk(activeType, result.inkSpent);
      }
      if (this.activeStroke) {
        this.activeStroke.inkSpent += result.inkSpent;
      }

      // Throttled procedural 8-bit drawing SFX per active stroke type
      const drawSfx = isCorrectionMode
        ? 'correctionDraw'
        : DRAW_SFX_BY_WALL_TYPE[activeType] || 'drawWall';
      this.audio.playSfx(drawSfx);

      // Emit weighty 2–3 px drawing crumbs / sparks / droplets directly at pointer
      const isBlind =
        this.state.phase === PHASE.BUILD &&
        Boolean(this.waveConfig?.bossDef?.blindBuild);
      if (isBlind) {
        this.renderer.addBlindTrail(x1, y1, WALL_TYPES[activeType]?.swatchColor || '#5e4b7d');
      }
      const segDist = Math.hypot(x1 - x0, y1 - y0);
      this.drawParticleDist += Math.max(4, segDist);
      if (this.drawParticleDist >= 8) {
        this.drawParticleDist = 0;
        this.entities.spawnDrawParticles(x1, y1, activeType);
      }

      this.ui.hideBuildHint();
      if (this.state.phase === PHASE.BUILD) {
        this.ui.updateBuildButtons(true);
      } else if (
        !isCorrectionMode &&
        this.state.phase === PHASE.WAVE &&
        (activeType === 'lightning' || activeType === 'steel' || activeType === 'fire')
      ) {
        if (activeType === 'lightning' || activeType === 'steel') {
          this.grid.triggerElectroFenceConnections();
        }
        if (this.state.run.hasGluehBarriere && (activeType === 'fire' || activeType === 'steel')) {
          this.grid.triggerHeatedSteelConnections();
        }
      }
      this.ui.updatePaletteTanks(this.state);

      const remainingAfter = isCorrectionMode
        ? this.state.run.waveCorrectionInk
        : this.state.getCurrentInk(activeType);
      if (remainingAfter <= 0.1) {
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
      this.state.run.heartShield =
        (this.state.run.hasPhasenSchild ? 6 : 0) + (this.state.hasSetBonus('fortress') ? 3 : 0);
    }
    this.state.phase = PHASE.WAVE;
    // Consume one-wave bonus ink ratio (from Schrott-Verwerter / Blut-Tinte) & reset wave stats
    this.state.run.nextWaveBonusInkRatio = 0;
    this.state.run.blutTinteTriggeredThisWave = false;
    this.lastWaveBossSlainByCombat = false;
    this.grid.resetWaveStats();
    // Boss Card Korrektur-Tinte: fresh 25% live emergency wall ink during the wave!
    this.state.refillCorrectionInk();
    if (isLiveBuildStart && this.state.run.hasKorrekturTinte) {
      // For Trickster (already full live build), add the 25% bonus straight to standard ink
      this.state.run.inkByType.standard += this.state.getCorrectionMaxInk();
    }

    this.grid.triggerElectroFenceConnections();
    if (this.state.run.hasGluehBarriere) {
      this.grid.triggerHeatedSteelConnections();
    }

    const heartRadius = this.renderer.getHeartRadius(this.state);
    this.grid.recomputeFlowField(heartRadius);
    this.entities.startWave(this.waveConfig);

    this.ui.syncPhase(this.state, this.waveConfig, false);
    this.ui.updateWaveEnemies(this.entities.remainingCount);
    this.ui.updateWaveSpeedButton(this.waveSpeed, Boolean(this.waveConfig?.bossDef?.liveBuild));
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
    if (this.waveConfig.isBossWave) {
      this.audio.playSfx('bossAlarm');
    } else if (!isLiveBuildStart) {
      this.audio.playSfx('click');
    }
    this.syncMusic();
  }

  handleWaveCleared() {
    this.isPaused = false;
    this.input.cancelStroke();

    // Only capture destructible solid walls for Mauer-Erbe (indestructible Steel is never inherited!)
    this.prevWaveWallSnapshot = this.grid.hasInheritableWalls()
      ? this.grid.captureWallSnapshot()
      : null;
    this.inheritedWallSnapshot = null;

    // Schrott-Verwerter: convert destroyed wall sections into capped bonus ink for next Build Phase
    if (this.state.run.schrottLevel > 0 && this.grid.destroyedWallCount > 0) {
      const scrapRatio = Math.min(
        0.35,
        (this.grid.destroyedWallCount / 65) * 0.14 * this.state.run.schrottLevel
      );
      this.state.run.nextWaveBonusInkRatio = Math.min(
        0.65,
        (this.state.run.nextWaveBonusInkRatio || 0) + scrapRatio
      );
    }

    this.state.run.lastWaveWasBoss = Boolean(this.waveConfig?.isBossWave);

    this.grid.clearWalls();
    this.entities.reset();
    this.state.awardWaveGold(this.waveConfig.goldReward);

    // Check first-time Boss victory -> unlock Boss Signature Legendary Card ONLY if slain in combat!
    if (this.waveConfig?.isBossWave && this.waveConfig.bossDef && this.lastWaveBossSlainByCombat) {
      const bossCard = getBossCardForBossId(this.waveConfig.bossDef.id);
      if (bossCard && this.state.collection.unlockCardToPool(bossCard.id)) {
        this.audio.playSfx('reveal');
        this.ui.openBossUnlockModal(bossCard);
        return;
      }
    }

    this.audio.playSfx('waveClear');
    this.proceedAfterWaveCleared();
  }

  continueAfterBossUnlock() {
    this.audio.playSfx('click');
    this.proceedAfterWaveCleared();
  }

  proceedAfterWaveCleared() {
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
    this.state.clearSavedRun();
    this.state.run.heartHp = 0;
    this.state.run.heartShield = 0;
    this.renderer.addScreenShake(5.5);
    this.audio.playSfx('gameOver');
    this.state.phase = PHASE.GAMEOVER;
    this.ui.syncPhase(this.state, this.waveConfig, false);
    this.syncMusic();
  }

  selectRunUpgrade(upgradeId) {
    if (this.state.phase !== PHASE.UPGRADE) return;
    if (this.state.applyRunUpgrade(upgradeId)) {
      this.audio.playSfx('upgrade');
      const newSets = this.state.lastNewlyActivatedSets || [];
      this.state.lastNewlyActivatedSets = [];
      this.enterBuildPhase();
      if (newSets.length > 0) {
        this.ui.showSetActivatedBanner(newSets[0]);
      }
    }
  }

  rerollRunUpgrades() {
    if (this.state.phase !== PHASE.UPGRADE) return;
    if (this.state.rerollRunUpgrades()) {
      this.audio.playSfx('click');
      this.ui.renderRunUpgrades(this.state);
    }
  }

  banRunUpgrade(upgradeId) {
    if (this.state.phase !== PHASE.UPGRADE) return;
    if (this.state.banRunUpgrade(upgradeId)) {
      this.audio.playSfx('click');
      this.ui.renderRunUpgrades(this.state);
    }
  }

  skipRunUpgrade() {
    if (this.state.phase !== PHASE.UPGRADE) return;
    if (this.state.skipRunUpgrade()) {
      this.audio.playSfx('click');
      this.enterBuildPhase();
    }
  }

  acceptCurse() {
    if (this.state.phase !== PHASE.CURSE) return;
    if (this.state.acceptCurse()) {
      this.audio.playSfx('curse');
      this.enterBuildPhase();
    }
  }

  skipCurse() {
    if (this.state.phase !== PHASE.CURSE) return;
    if (this.state.skipCurse()) {
      this.audio.playSfx('click');
      this.enterBuildPhase();
    }
  }

  buyPermanentUpgrade(id) {
    if (this.state.buyPermanentUpgrade(id)) {
      this.audio.playSfx('shopBuy');
      this.ui.setShopSpeech('shop.speechBoughtUpgrade', 'happy');
      this.ui.renderPermanentShop(this.state);
      this.ui.updateHUD(this.state);
    } else {
      this.audio.playSfx('click');
      this.ui.setShopSpeech('shop.speechNoGold', 'broke');
    }
  }

  buyTacticalUnlock(id) {
    if (this.state.buyTacticalUnlock(id)) {
      this.audio.playSfx('shopBuy');
      this.ui.setShopSpeech('shop.speechBoughtUpgrade', 'happy');
      this.ui.renderPermanentShop(this.state);
      this.ui.updateHUD(this.state);
    } else {
      this.audio.playSfx('click');
      this.ui.setShopSpeech('shop.speechNoGold', 'broke');
    }
  }

  buyScratchTicket(ticketId) {
    const res = this.state.buyScratchTicket(ticketId);
    if (res.ok && res.card) {
      this.audio.playSfx('shopBuy');
      this.ui.setShopSpeech('shop.speechBoughtTicket', 'happy');
      this.ui.renderPermanentShop(this.state);
      this.ui.updateHUD(this.state);
      this.ui.openScratchModal(res.card, res.ticket.tier);
    } else if (res.reason === 'no_gold') {
      this.audio.playSfx('click');
      this.ui.setShopSpeech('shop.speechNoGold', 'broke');
    } else if (res.reason === 'sold_out') {
      this.audio.playSfx('click');
      this.ui.setShopSpeech('shop.speechAllSoldOut');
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
      const isLive = Boolean(this.waveConfig?.bossDef?.liveBuild);
      const subSteps = isLive ? 1 : this.waveSpeed === 2 ? 2 : 1;
      const activeSets = this.state.getSetProgress().activeIds;
      const combatMods = {
        thornLevel: this.state.run.thornLevel,
        wallDamageMult: this.state.getWallDamageMultiplier(),
        elementDamageMult: this.state.getElementDamageMultiplier(),
        hasNapalm: this.state.run.hasNapalm,
        hasAcidBlast: this.state.run.hasAcidBlast,
        hasHighVoltage: this.state.run.hasHighVoltage,
        hasZuendfunke: this.state.run.hasZuendfunke,
        hasStahlReflex: this.state.run.hasStahlReflex,
        hasSeuchenSprung: this.state.run.hasSeuchenSprung,
        hasAetzendeAsche: this.state.run.hasAetzendeAsche,
        hasSchwarmEcho: this.state.run.hasSchwarmEcho,
        hasThermoschock: this.state.run.hasThermoschock,
        hasEissplitter: this.state.run.hasEissplitter,
        hasDoppelDestillat: this.state.run.hasDoppelDestillat,
        hasOelSumpf: this.state.run.hasOelSumpf,
        hasKatalysator: this.state.run.hasKatalysator,
        hasHochspannungsKette: this.state.run.hasHochspannungsKette,
        hasUeberladung: this.state.run.hasUeberladung,
        hasEreignishorizont: this.state.run.hasEreignishorizont,
        hasHochspannungsPol: this.state.run.hasHochspannungsPol,
        hasZeitlupe: this.state.run.hasZeitlupe,
        hasSupraleiter: this.state.run.hasSupraleiter,
        hasTeerSeuche: this.state.run.hasTeerSeuche,
        hasGluehBarriere: this.state.run.hasGluehBarriere,
        hasImplosionsWall: this.state.run.hasImplosionsWall,
        hasSetInferno: activeSets.includes('inferno'),
        hasSetAlchemy: activeSets.includes('alchemy'),
        hasSetStorm: activeSets.includes('storm'),
      };

      for (let stepIdx = 0; stepIdx < subSteps; stepIdx++) {
        const heartRadius = this.renderer.getHeartRadius(this.state);
        const { heartDamageTaken, heartShieldStrip, waveCleared, bossSlainByCombat } =
          this.entities.updateWave(dt, this.grid, heartRadius, combatMods);

        const bev = this.entities.consumeBestiaryEvents();
        if (bev) {
          for (let i = 0; i < bev.spawned.length; i++) {
            this.state.bestiary.markDiscovered(bev.spawned[i].type, bev.spawned[i].bossId);
          }
          for (let i = 0; i < bev.killed.length; i++) {
            this.state.bestiary.recordKill(bev.killed[i].type, bev.killed[i].bossId);
            this.state.run.totalKills = (this.state.run.totalKills || 0) + 1;
          }
        }

        if (bossSlainByCombat) {
          this.lastWaveBossSlainByCombat = true;
        }

        // Forward explosion / boss / lightning screen-shake impulses to Renderer
        const shakeImpulse = this.entities.consumeShake();
        if (shakeImpulse > 0) {
          this.renderer.addScreenShake(shakeImpulse);
        }

        // Trigger queued combat SFX (wallHit, lightningKill, explosion — throttled in AudioManager)
        const combatSfx = this.entities.consumeSfx();
        if (combatSfx) {
          for (let i = 0; i < combatSfx.length; i++) {
            this.audio.playSfx(combatSfx[i]);
          }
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
          this.state.damageHeart(heartDamageTaken, heartShieldStrip || 0);
          this.renderer.addScreenShake(Math.min(5.5, 2.2 + heartDamageTaken * 0.55));
          this.ui.updateHUD(this.state);

          if (this.state.run.heartHp <= 0) {
            this.handleGameOver();
            return;
          }
          // Shop Legendary Card Blut-Tinte: knockback wave + +30 % bonus ink next build phase!
          if (this.state.run.hasBlutTinte) {
            this.entities.triggerHeartKnockback(heartRadius);
            if (!this.state.run.blutTinteTriggeredThisWave) {
              this.state.run.blutTinteTriggeredThisWave = true;
              this.state.run.nextWaveBonusInkRatio = Math.min(
                0.65,
                (this.state.run.nextWaveBonusInkRatio || 0) + 0.3
              );
            }
          }
          this.audio.playSfx('heartHit');
        }

        if (waveCleared) {
          this.handleWaveCleared();
          return;
        }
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
