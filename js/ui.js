import {
  PERMANENT_UPGRADES,
  TACTICAL_UNLOCKS,
  SCRATCH_TICKETS,
  ENEMY_TYPES,
  WALL_TYPES,
  GREED_CURSES,
  getPermanentUpgradeCost,
  getScratchTicketCost,
} from './config.js';
import { PHASE } from './state.js';
import { LANGUAGES, getLanguage, isSoundEnabled, t } from './i18n.js';
import {
  CARD_RARITY_META,
  CARD_SETS,
  getCardById,
  getCardsByFilter,
  renderCardArt,
} from './cards.js';
import { BESTIARY_ENTRIES } from './bestiary.js';
import { BestiaryDetailRenderer } from './bestiaryDetail.js';
import {
  ShopkeeperAnimator,
  ScratchCardController,
  renderShopIcon,
} from './shop.js';
import { renderEnemyMiniIcon, renderStrokePaletteIcon } from './renderer.js';
import { renderBossHudIcon, getBossBarColor, renderBestiarySprite } from './sprites.js';

const DUO_KEY_BY_UPGRADE = {
  duo_napalm: 'duo.oil_fire',
  duo_acid_blast: 'duo.fire_acid',
  duo_high_voltage: 'duo.lightning_steel',
  syn_thermoschock: 'duo.fire_ice',
  syn_hochspannungs_pol: 'duo.lightning_gravity',
  syn_supraleiter: 'duo.ice_lightning',
  syn_teer_seuche: 'duo.poison_oil',
  syn_glueh_barriere: 'duo.steel_fire',
  syn_implosions_wall: 'duo.gravity_wall',
};

function appendHighlightedEffectText(container, text) {
  const regex = /(\+?\d+(?:[.,]\d+)?\s?%|−\d+(?:[.,]\d+)?\s?%|\d+×|\+\d+)/g;
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    const span = document.createElement('span');
    span.className = 'tcg-val-hi';
    span.textContent = match[0];
    container.appendChild(span);
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

export class UIController {
  constructor(handlers) {
    this.handlers = handlers;

    this.stageFrame = document.querySelector('.stage-frame');
    this.hud = document.getElementById('hud');
    this.hudWavePill = document.getElementById('hud-wave-pill');
    this.hudWaveLabel = document.getElementById('hud-wave-label');
    this.hudWave = document.getElementById('hud-wave');
    this.hudHpPill = document.getElementById('hud-hp-pill');
    this.hudHp = document.getElementById('hud-hp');
    this.hudGoldPill = document.getElementById('hud-gold-pill');
    this.hudGold = document.getElementById('hud-gold');
    this.btnPause = document.getElementById('btn-pause');

    this.bossHud = document.getElementById('boss-hud');
    this.bossHudIcon = document.getElementById('boss-hud-icon');
    this.bossHudName = document.getElementById('boss-hud-name');
    this.bossHudHp = document.getElementById('boss-hud-hp');
    this.bossHudTrail = document.getElementById('boss-hud-trail');
    this.bossHudFill = document.getElementById('boss-hud-fill');
    this.lastBossHudId = null;
    if (this.bossHudIcon) {
      renderBossHudIcon(this.bossHudIcon);
    }

    this.buildHint = document.getElementById('build-hint');
    this.wavePreview = document.getElementById('wave-preview');
    this.waveEventBanner = document.getElementById('wave-event-banner');
    this.waveEnemyChips = document.getElementById('wave-enemy-chips');
    this.paletteTooltip = document.getElementById('palette-tooltip');
    this.strokePalette = document.getElementById('stroke-palette');
    this.buildControls = document.getElementById('build-controls');
    this.waveStatus = document.getElementById('wave-status');
    this.btnWaveSpeed = document.getElementById('btn-wave-speed');
    this.waveEnemiesLeft = document.getElementById('wave-enemies-left');

    this.waveBanner = document.getElementById('wave-banner');
    this.waveBannerText = document.getElementById('wave-banner-text');

    // Language first-start screen
    this.langOverlay = document.getElementById('lang-overlay');
    this.langTitle = document.getElementById('lang-title');
    this.langSubtitle = document.getElementById('lang-subtitle');
    this.langButtonList = document.getElementById('lang-button-list');

    // Main Menu screen
    this.menuOverlay = document.getElementById('menu-overlay');
    this.menuSubtitle = document.getElementById('menu-subtitle');
    this.menuGoldLabel = document.getElementById('menu-gold-label');
    this.menuRecordLabel = document.getElementById('menu-record-label');
    this.menuGold = document.getElementById('menu-gold');
    this.menuBestWave = document.getElementById('menu-best-wave');
    this.btnContinueRun = document.getElementById('btn-continue-run');
    this.btnStartRun = document.getElementById('btn-start-run');
    this.btnOpenAlbum = document.getElementById('btn-open-album');
    this.btnOpenShopMenu = document.getElementById('btn-open-shop-menu');
    this.btnOpenSettings = document.getElementById('btn-open-settings');

    // Dedicated Card Collection & Bestiary Album screen
    this.albumOverlay = document.getElementById('album-overlay');
    this.albumTitle = document.getElementById('album-title');
    this.albumProgress = document.getElementById('album-progress');
    this.btnAlbumTabCards = document.getElementById('btn-album-tab-cards');
    this.btnAlbumTabBestiary = document.getElementById('btn-album-tab-bestiary');
    this.albumPanelCards = document.getElementById('album-panel-cards');
    this.albumPanelBestiary = document.getElementById('album-panel-bestiary');
    this.bestiaryEnemiesTitle = document.getElementById('bestiary-enemies-title');
    this.bestiaryEnemiesGrid = document.getElementById('bestiary-enemies-grid');
    this.bestiaryBossesTitle = document.getElementById('bestiary-bosses-title');
    this.bestiaryBossesGrid = document.getElementById('bestiary-bosses-grid');
    this.albumFilters = document.getElementById('album-filters');
    this.albumGrid = document.getElementById('album-grid');
    this.btnAlbumBack = document.getElementById('btn-album-back');
    this.activeAlbumTab = 'cards';
    this.activeAlbumFilter = 'all';
    this.lastAlbumState = null;
    this.bestiaryAnimRaf = null;
    this.bestiaryAnimCanvases = [];
    this.bestiaryDetail = new BestiaryDetailRenderer();

    // Album Full Card Inspection Modal
    this.cardInspectOverlay = document.getElementById('card-inspect-overlay');
    this.cardInspectStage = document.getElementById('card-inspect-stage');
    this.cardInspectMeta = document.getElementById('card-inspect-meta');
    this.btnInspectClose = document.getElementById('btn-inspect-close');

    // Dedicated Retro Pixel Shop screen (Shopkeeper + 2 Tabs + Scratch-Off)
    this.shopOverlay = document.getElementById('shop-overlay');
    this.shopTitle = document.getElementById('shop-title');
    this.shopGold = document.getElementById('shop-gold');
    this.shopkeeperCanvas = document.getElementById('shopkeeper-canvas');
    this.shopSpeechText = document.getElementById('shop-speech-text');
    this.btnShopTabScratch = document.getElementById('btn-shop-tab-scratch');
    this.btnShopTabUpgrades = document.getElementById('btn-shop-tab-upgrades');
    this.shopPanelScratch = document.getElementById('shop-panel-scratch');
    this.shopPanelUpgrades = document.getElementById('shop-panel-upgrades');
    this.scratchTicketsList = document.getElementById('scratch-tickets-list');
    this.shopBaseTitle = document.getElementById('shop-base-title');
    this.shopTacticsTitle = document.getElementById('shop-tactics-title');
    this.permanentUpgradesList = document.getElementById('permanent-upgrades-list');
    this.tacticalUnlocksList = document.getElementById('tactical-unlocks-list');
    this.btnShopBack = document.getElementById('btn-shop-back');
    this.activeShopTab = 'scratch';
    this.shopSpeechKey = 'shop.speechWelcome';
    this.shopkeeper = new ShopkeeperAnimator(this.shopkeeperCanvas);

    // Physical Scratch-Off Card Modal
    this.scratchOverlay = document.getElementById('scratch-overlay');
    this.scratchTitle = document.getElementById('scratch-title');
    this.scratchHint = document.getElementById('scratch-hint');
    this.scratchRevealedCard = document.getElementById('scratch-revealed-card');
    this.scratchFoilCanvas = document.getElementById('scratch-foil-canvas');
    this.scratchFxCanvas = document.getElementById('scratch-fx-canvas');
    this.btnScratchRevealAll = document.getElementById('btn-scratch-reveal-all');
    this.scratchUnlockedBanner = document.getElementById('scratch-unlocked-banner');
    this.btnScratchCollect = document.getElementById('btn-scratch-collect');
    this.scratchSkipTimer = null;
    this.scratchCard = new ScratchCardController(
      this.scratchFoilCanvas,
      this.scratchFxCanvas,
      {
        onScratch: () => this.handlers.onScratchMove(),
        onRevealed: () => this.handleScratchRevealed(),
      }
    );

    // Boss Signature Card Unlock Celebration Modal
    this.bossUnlockOverlay = document.getElementById('boss-unlock-overlay');
    this.bossUnlockTitle = document.getElementById('boss-unlock-title');
    this.bossUnlockCardStage = document.getElementById('boss-unlock-card-stage');
    this.bossUnlockNote = document.getElementById('boss-unlock-note');
    this.btnBossUnlockContinue = document.getElementById('btn-boss-unlock-continue');

    // Dedicated Settings screen (3 Categories + Audio Manager + Language + Reset Modal)
    this.settingsOverlay = document.getElementById('settings-overlay');
    this.settingsViewMain = document.getElementById('settings-view-main');
    this.settingsViewAudio = document.getElementById('settings-view-audio');
    this.settingsViewLang = document.getElementById('settings-view-lang');

    this.settingsTitle = document.getElementById('settings-title');
    this.btnSettingsAudio = document.getElementById('btn-settings-audio');
    this.btnSettingsLang = document.getElementById('btn-settings-lang');
    this.btnSettingsReset = document.getElementById('btn-settings-reset');
    this.settingsResetStatus = document.getElementById('settings-reset-status');
    this.btnSettingsBack = document.getElementById('btn-settings-back');

    this.settingsAudioTitle = document.getElementById('settings-audio-title');
    this.settingsSoundLabel = document.getElementById('settings-sound-label');
    this.btnToggleSound = document.getElementById('btn-toggle-sound');
    this.audioSlidersList = document.getElementById('audio-sliders-list');
    this.labelMasterVol = document.getElementById('label-master-vol');
    this.labelMusicVol = document.getElementById('label-music-vol');
    this.labelSfxVol = document.getElementById('label-sfx-vol');
    this.sliderMaster = document.getElementById('slider-master');
    this.sliderMusic = document.getElementById('slider-music');
    this.sliderSfx = document.getElementById('slider-sfx');
    this.valMaster = document.getElementById('val-master');
    this.valMusic = document.getElementById('val-music');
    this.valSfx = document.getElementById('val-sfx');
    this.btnAudioBack = document.getElementById('btn-audio-back');

    this.settingsLangTitle = document.getElementById('settings-lang-title');
    this.settingsLangList = document.getElementById('settings-lang-list');
    this.btnLangBack = document.getElementById('btn-lang-back');

    // Progress Reset Confirmation Pop-Up
    this.resetConfirmOverlay = document.getElementById('reset-confirm-overlay');
    this.resetConfirmTitle = document.getElementById('reset-confirm-title');
    this.resetConfirmWarning = document.getElementById('reset-confirm-warning');
    this.btnResetNo = document.getElementById('btn-reset-no');
    this.btnResetYes = document.getElementById('btn-reset-yes');

    this.settingsSubView = 'main';
    this.resetStatusTimeout = null;

    // Pause Overlay & Active Run Deck Modal
    this.pauseOverlay = document.getElementById('pause-overlay');
    this.pauseTitle = document.getElementById('pause-title');
    this.btnPauseResume = document.getElementById('btn-pause-resume');
    this.btnPauseDeck = document.getElementById('btn-pause-deck');
    this.btnPauseRestart = document.getElementById('btn-pause-restart');
    this.btnPauseMenu = document.getElementById('btn-pause-menu');

    this.runDeckOverlay = document.getElementById('run-deck-overlay');
    this.runDeckTitle = document.getElementById('run-deck-title');
    this.runDeckWavePill = document.getElementById('run-deck-wave-pill');
    this.runDeckStats = document.getElementById('run-deck-stats');
    this.runDeckSets = document.getElementById('run-deck-sets');
    this.runDeckCards = document.getElementById('run-deck-cards');
    this.runDeckEmpty = document.getElementById('run-deck-empty');
    this.btnRunDeckBack = document.getElementById('btn-run-deck-back');

    this.undoHoldTimer = null;
    this.undoLongPressFired = false;

    // Upgrade Card Hand Overlay
    this.upgradeOverlay = document.getElementById('upgrade-overlay');
    this.upgradeWaveCleared = document.getElementById('upgrade-wave-cleared');
    this.upgradeTitle = document.getElementById('upgrade-title');
    this.upgradeGoldEarned = document.getElementById('upgrade-gold-earned');
    this.runUpgradeChoices = document.getElementById('run-upgrade-choices');
    this.handTapHint = document.getElementById('hand-tap-hint');
    this.btnConfirmCard = document.getElementById('btn-confirm-card');
    this.btnRerollUpgrades = document.getElementById('btn-reroll-upgrades');
    this.btnSkipUpgrade = document.getElementById('btn-skip-upgrade');
    this.focusedCardId = null;
    this.handSlotEls = new Map();

    // Greed Curse Overlay
    this.curseOverlay = document.getElementById('curse-overlay');
    this.curseWaveCleared = document.getElementById('curse-wave-cleared');
    this.curseTitle = document.getElementById('curse-title');
    this.curseGoldEarned = document.getElementById('curse-gold-earned');
    this.curseCardSlot = document.getElementById('curse-card-slot');
    this.btnAcceptCurse = document.getElementById('btn-accept-curse');
    this.btnSkipCurse = document.getElementById('btn-skip-curse');

    // Game Over Overlay (Exact 2 buttons: Restart & Main Menu)
    this.gameoverOverlay = document.getElementById('gameover-overlay');
    this.gameoverTitle = document.getElementById('gameover-title');
    this.goWaveLabel = document.getElementById('go-wave-label');
    this.goRunGoldLabel = document.getElementById('go-run-gold-label');
    this.goTotalGoldLabel = document.getElementById('go-total-gold-label');
    this.goWave = document.getElementById('go-wave');
    this.goRunGold = document.getElementById('go-run-gold');
    this.goTotalGold = document.getElementById('go-total-gold');
    this.goKillsLabel = document.getElementById('go-kills-label');
    this.goKills = document.getElementById('go-kills');
    this.goFavLabel = document.getElementById('go-fav-label');
    this.goFavIcon = document.getElementById('go-fav-icon');
    this.goFavStroke = document.getElementById('go-fav-stroke');
    this.goCardsLabel = document.getElementById('go-cards-label');
    this.goCardsCount = document.getElementById('go-cards-count');
    this.btnRetryRun = document.getElementById('btn-retry-run');
    this.btnGameoverMenu = document.getElementById('btn-gameover-menu');

    // Build controls
    this.btnResetWalls = document.getElementById('btn-reset-walls');
    this.btnResetLabel = document.getElementById('btn-reset-label');
    this.btnStartWave = document.getElementById('btn-start-wave');
    this.btnStartWaveLabel = document.getElementById('btn-start-wave-label');

    this.bannerTimeout = null;
    this.paletteTankFills = new Map();
    this.paletteButtons = new Map();

    this.renderLanguagePicker();
    this.bindEvents();
    this.applyStaticTranslations();
  }

  bindEvents() {
    const blockPointer = (e) => e.stopPropagation();
    for (const btn of [this.btnResetWalls, this.btnStartWave, this.btnPause, this.btnWaveSpeed]) {
      btn.addEventListener('pointerdown', blockPointer);
      btn.addEventListener('touchstart', blockPointer, { passive: true });
    }

    this.btnPause.addEventListener('click', () => this.handlers.onTogglePause());
    this.btnPauseResume.addEventListener('click', () => this.handlers.onResumeGame());
    this.btnPauseDeck.addEventListener('click', () => this.handlers.onOpenRunDeck());
    this.btnRunDeckBack.addEventListener('click', () => this.handlers.onCloseRunDeck());
    this.btnPauseRestart.addEventListener('click', () => this.handlers.onRetryRun());
    this.btnPauseMenu.addEventListener('click', () => this.handlers.onOpenMenu());

    this.btnWaveSpeed.addEventListener('click', () => this.handlers.onToggleWaveSpeed());

    // Undo button: Short tap = undo last stroke; Hold 0.55s = clear all strokes of this Build Phase!
    const cancelUndoHold = () => {
      if (this.undoHoldTimer) {
        clearTimeout(this.undoHoldTimer);
        this.undoHoldTimer = null;
      }
      this.btnResetWalls.classList.remove('is-holding');
    };
    this.btnResetWalls.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (this.btnResetWalls.disabled) return;
      this.undoLongPressFired = false;
      cancelUndoHold();
      this.btnResetWalls.classList.add('is-holding');
      this.undoHoldTimer = window.setTimeout(() => {
        this.undoHoldTimer = null;
        this.btnResetWalls.classList.remove('is-holding');
        this.undoLongPressFired = true;
        this.handlers.onClearAllStrokes();
      }, 550);
    });
    this.btnResetWalls.addEventListener('pointerup', cancelUndoHold);
    this.btnResetWalls.addEventListener('pointercancel', cancelUndoHold);
    this.btnResetWalls.addEventListener('pointerleave', cancelUndoHold);
    this.btnResetWalls.addEventListener('click', () => {
      if (this.undoLongPressFired) {
        this.undoLongPressFired = false;
        return;
      }
      this.handlers.onUndoStroke();
    });
    this.btnStartWave.addEventListener('click', () => this.handlers.onStartWave());

    this.btnContinueRun.addEventListener('click', () => this.handlers.onContinueRun());
    this.btnStartRun.addEventListener('click', () => this.handlers.onStartRun());
    this.btnOpenAlbum.addEventListener('click', () => this.handlers.onOpenAlbum());
    this.btnOpenShopMenu.addEventListener('click', () => this.handlers.onOpenShop());
    this.btnOpenSettings.addEventListener('click', () => this.handlers.onOpenSettings());
    this.btnAlbumBack.addEventListener('click', () => this.handlers.onOpenMenu());
    this.btnShopBack.addEventListener('click', () => this.handlers.onOpenMenu());

    this.btnAlbumTabCards.addEventListener('click', () => {
      if (this.activeAlbumTab === 'cards') return;
      this.handlers.onAlbumUiClick();
      this.setAlbumTab('cards');
      if (this.lastAlbumState) this.renderAlbum(this.lastAlbumState);
    });
    this.btnAlbumTabBestiary.addEventListener('click', () => {
      if (this.activeAlbumTab === 'bestiary') return;
      this.handlers.onAlbumUiClick();
      this.setAlbumTab('bestiary');
      if (this.lastAlbumState) this.renderAlbum(this.lastAlbumState);
    });

    this.btnShopTabScratch.addEventListener('click', () => {
      if (this.activeShopTab === 'scratch') return;
      this.handlers.onAlbumUiClick();
      this.setShopTab('scratch');
      if (this.lastShopState) this.renderPermanentShop(this.lastShopState);
    });
    this.btnShopTabUpgrades.addEventListener('click', () => {
      if (this.activeShopTab === 'upgrades') return;
      this.handlers.onAlbumUiClick();
      this.setShopTab('upgrades');
      if (this.lastShopState) this.renderPermanentShop(this.lastShopState);
    });
    this.btnScratchRevealAll.addEventListener('click', () => {
      this.scratchCard.triggerReveal();
    });
    this.btnScratchCollect.addEventListener('click', () => {
      this.closeScratchModal();
      this.handlers.onScratchCollected();
    });
    this.btnBossUnlockContinue.addEventListener('click', () => {
      this.closeBossUnlockModal();
      this.handlers.onContinueAfterBossUnlock();
    });

    this.albumFilters.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-filter');
      if (!btn || !btn.dataset.filter) return;
      if (this.activeAlbumFilter === btn.dataset.filter) return;
      this.activeAlbumFilter = btn.dataset.filter;
      this.handlers.onAlbumUiClick();
      if (this.lastAlbumState) {
        this.renderAlbum(this.lastAlbumState);
      }
    });

    this.btnInspectClose.addEventListener('click', () => {
      this.handlers.onAlbumUiClick();
      this.closeCardInspect();
    });
    this.cardInspectOverlay.addEventListener('click', (e) => {
      if (e.target === this.cardInspectOverlay) {
        this.handlers.onAlbumUiClick();
        this.closeCardInspect();
      }
    });

    this.btnConfirmCard.addEventListener('click', () => {
      if (this.focusedCardId) {
        this.handlers.onSelectRunUpgrade(this.focusedCardId);
      }
    });
    this.btnSettingsBack.addEventListener('click', () => this.handlers.onOpenMenu());

    this.btnSettingsAudio.addEventListener('click', () => this.handlers.onOpenSettingsAudio());
    this.btnSettingsLang.addEventListener('click', () => this.handlers.onOpenSettingsLang());
    this.btnSettingsReset.addEventListener('click', () => this.handlers.onOpenResetConfirm());
    this.btnAudioBack.addEventListener('click', () => this.handlers.onBackToSettingsMain());
    this.btnLangBack.addEventListener('click', () => this.handlers.onBackToSettingsMain());
    this.btnToggleSound.addEventListener('click', () => this.handlers.onToggleSound());

    this.sliderMaster.addEventListener('input', () => {
      const pct = Math.max(0, Math.min(100, Number(this.sliderMaster.value) || 0));
      this.syncSingleSlider(this.sliderMaster, this.valMaster, pct);
      this.handlers.onChangeMasterVolume(pct / 100);
    });
    this.sliderMusic.addEventListener('input', () => {
      const pct = Math.max(0, Math.min(100, Number(this.sliderMusic.value) || 0));
      this.syncSingleSlider(this.sliderMusic, this.valMusic, pct);
      this.handlers.onChangeMusicVolume(pct / 100);
    });
    const handleSfxInput = () => {
      const pct = Math.max(0, Math.min(100, Number(this.sliderSfx.value) || 0));
      this.syncSingleSlider(this.sliderSfx, this.valSfx, pct);
      this.handlers.onChangeSfxVolume(pct / 100, true);
    };
    this.sliderSfx.addEventListener('input', handleSfxInput);
    this.sliderSfx.addEventListener('change', handleSfxInput);

    this.btnResetNo.addEventListener('click', () => this.handlers.onCancelResetProgress());
    this.btnResetYes.addEventListener('click', () => this.handlers.onConfirmResetProgress());
    this.resetConfirmOverlay.addEventListener('click', (e) => {
      if (e.target === this.resetConfirmOverlay) {
        this.handlers.onCancelResetProgress();
      }
    });

    this.btnRetryRun.addEventListener('click', () => this.handlers.onRetryRun());
    this.btnGameoverMenu.addEventListener('click', () => this.handlers.onOpenMenu());

    this.btnRerollUpgrades.addEventListener('click', () => this.handlers.onRerollRunUpgrades());
    this.btnSkipUpgrade.addEventListener('click', () => this.handlers.onSkipRunUpgrade());
    this.btnAcceptCurse.addEventListener('click', () => this.handlers.onAcceptCurse());
    this.btnSkipCurse.addEventListener('click', () => this.handlers.onSkipCurse());
  }

  renderLanguagePicker() {
    this.langButtonList.innerHTML = '';
    for (const lang of LANGUAGES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn btn-secondary btn-block btn-lang${lang.code === 'ja' ? ' btn-lang--ja' : ''}`;
      btn.textContent = lang.nativeName;
      btn.addEventListener('click', () => this.handlers.onFirstSelectLanguage(lang.code));
      this.langButtonList.appendChild(btn);
    }
  }

  syncSingleSlider(sliderEl, valueEl, pct) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct / 5) * 5));
    sliderEl.value = String(clamped);
    sliderEl.style.setProperty('--fill-pct', `${clamped}%`);
    valueEl.textContent = `${clamped}%`;
  }

  setSettingsSubView(view = 'main') {
    this.settingsSubView = view;
    this.settingsViewMain.classList.toggle('hidden', view !== 'main');
    this.settingsViewAudio.classList.toggle('hidden', view !== 'audio');
    this.settingsViewLang.classList.toggle('hidden', view !== 'lang');
  }

  showResetConfirm(visible) {
    this.resetConfirmOverlay.classList.toggle('hidden', !visible);
  }

  showResetDoneNotice() {
    if (this.resetStatusTimeout) {
      clearTimeout(this.resetStatusTimeout);
      this.resetStatusTimeout = null;
    }
    this.settingsResetStatus.textContent = t('reset.done');
    this.settingsResetStatus.classList.remove('hidden');
    this.resetStatusTimeout = window.setTimeout(() => {
      this.settingsResetStatus.classList.add('hidden');
      this.resetStatusTimeout = null;
    }, 3500);
  }

  hideResetDoneNotice() {
    if (this.resetStatusTimeout) {
      clearTimeout(this.resetStatusTimeout);
      this.resetStatusTimeout = null;
    }
    this.settingsResetStatus.classList.add('hidden');
  }

  renderAudioSliders(volumes) {
    if (!volumes) return;
    this.syncSingleSlider(this.sliderMaster, this.valMaster, volumes.master * 100);
    this.syncSingleSlider(this.sliderMusic, this.valMusic, volumes.music * 100);
    this.syncSingleSlider(this.sliderSfx, this.valSfx, volumes.sfx * 100);
  }

  renderSettingsScreen(volumes = null) {
    const soundOn = isSoundEnabled();
    this.btnToggleSound.textContent = soundOn ? t('settings.soundOn') : t('settings.soundOff');
    this.btnToggleSound.classList.toggle('is-on', soundOn);
    this.audioSlidersList.classList.toggle('is-muted', !soundOn);

    if (volumes) {
      this.renderAudioSliders(volumes);
    }

    const activeLang = getLanguage();
    this.settingsLangList.innerHTML = '';
    for (const lang of LANGUAGES) {
      const isSelected = lang.code === activeLang;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        `btn btn-secondary btn-block btn-settings-lang` +
        `${lang.code === 'ja' ? ' btn-lang--ja' : ''}` +
        `${isSelected ? ' is-selected' : ''}`;
      btn.textContent = isSelected ? `▶ ${lang.nativeName}` : lang.nativeName;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      btn.addEventListener('click', () => this.handlers.onChangeLanguage(lang.code));
      this.settingsLangList.appendChild(btn);
    }
  }

  /**
   * Translates all static DOM labels, titles, and buttons to the active language.
   */
  applyStaticTranslations() {
    this.langTitle.textContent = t('lang.title');
    this.langSubtitle.textContent = t('lang.subtitle');

    this.menuSubtitle.textContent = t('menu.subtitle');
    this.menuGoldLabel.textContent = t('menu.gold');
    this.menuRecordLabel.textContent = t('menu.record');
    this.btnStartRun.textContent = t('menu.start');
    this.btnOpenAlbum.textContent = t('menu.cards');
    this.btnOpenShopMenu.textContent = t('menu.shop');
    this.btnOpenSettings.textContent = t('menu.settings');

    this.albumTitle.textContent = t('album.title');
    this.btnAlbumTabCards.textContent = t('album.tabCards');
    this.btnAlbumTabBestiary.textContent = t('album.tabBestiary');
    this.bestiaryEnemiesTitle.textContent = t('bestiary.enemiesTitle');
    this.bestiaryBossesTitle.textContent = t('bestiary.bossesTitle');
    this.btnAlbumBack.textContent = t('shop.back');
    this.btnInspectClose.textContent = t('album.close');
    const filterKeyMap = {
      all: 'album.filterAll',
      upgrade: 'album.filterUpgrade',
      element: 'album.filterElement',
      synergy: 'album.filterSynergy',
      boss: 'album.filterBoss',
      curse: 'album.filterCurse',
    };
    for (const btn of this.albumFilters.querySelectorAll('.btn-filter')) {
      const k = filterKeyMap[btn.dataset.filter];
      if (k) btn.textContent = t(k);
    }

    this.shopTitle.textContent = t('shop.title');
    this.btnShopTabScratch.textContent = t('shop.tabScratch');
    this.btnShopTabUpgrades.textContent = t('shop.tabUpgrades');
    this.shopBaseTitle.textContent = t('shop.baseStats');
    this.shopTacticsTitle.textContent = t('shop.tactics');
    this.btnShopBack.textContent = t('shop.back');
    this.shopSpeechText.textContent = t(this.shopSpeechKey);

    this.scratchTitle.textContent = t('scratch.title');
    this.scratchHint.textContent = t('scratch.hint');
    this.btnScratchRevealAll.textContent = t('scratch.revealAll');
    this.scratchUnlockedBanner.textContent = t('scratch.unlocked');
    this.btnScratchCollect.textContent = t('scratch.pocket');

    this.bossUnlockTitle.textContent = t('bossUnlock.title');
    this.bossUnlockNote.textContent = t('scratch.unlocked');
    this.btnBossUnlockContinue.textContent = t('bossUnlock.continue');

    this.settingsTitle.textContent = t('settings.title');
    this.btnSettingsAudio.textContent = t('settings.audio');
    this.btnSettingsLang.textContent = t('settings.language');
    this.btnSettingsReset.textContent = t('settings.reset');
    this.settingsResetStatus.textContent = t('reset.done');
    this.btnSettingsBack.textContent = t('settings.back');

    this.settingsAudioTitle.textContent = t('settings.audioTitle');
    this.settingsSoundLabel.textContent = t('settings.sound');
    this.labelMasterVol.textContent = t('settings.masterVol');
    this.labelMusicVol.textContent = t('settings.musicVol');
    this.labelSfxVol.textContent = t('settings.sfxVol');
    this.btnAudioBack.textContent = t('settings.back');

    this.settingsLangTitle.textContent = t('settings.langTitle');
    this.btnLangBack.textContent = t('settings.back');

    this.resetConfirmTitle.textContent = t('reset.title');
    this.resetConfirmWarning.textContent = t('reset.warning');
    this.btnResetNo.textContent = t('reset.no');
    this.btnResetYes.textContent = t('reset.yes');

    this.pauseTitle.textContent = t('pause.title');
    this.btnPauseResume.textContent = t('pause.resume');
    this.btnPauseDeck.textContent = t('pause.runDeck');
    this.btnPauseRestart.textContent = t('pause.restart');
    this.btnPauseMenu.textContent = t('pause.menu');

    this.runDeckTitle.textContent = t('runDeck.title');
    this.runDeckEmpty.textContent = t('runDeck.empty');
    this.btnRunDeckBack.textContent = t('shop.back');
    this.btnWaveSpeed.title = t('hud.speedTitle');

    this.hudWaveLabel.textContent = t('hud.wave');
    this.hudWavePill.title = t('hud.waveTitle');
    this.hudHpPill.title = t('hud.hpTitle');
    this.hudGoldPill.title = t('hud.goldTitle');
    this.btnPause.title = t('hud.pauseTitle');
    this.btnPause.setAttribute('aria-label', t('pause.title'));

    this.btnResetLabel.textContent = t('hud.reset');
    this.btnResetWalls.title = t('hud.resetTitle');
    this.btnStartWaveLabel.textContent = t('hud.startWave');
    this.strokePalette.setAttribute('aria-label', t('hud.paletteLabel'));

    this.upgradeTitle.textContent = t('upgrade.title');
    this.handTapHint.textContent = t('card.tapHint');
    this.btnConfirmCard.textContent = t('card.choose');
    this.btnSkipUpgrade.textContent = t('upgrade.skip');

    this.curseTitle.textContent = t('curse.title');
    this.btnAcceptCurse.textContent = t('curse.accept');
    this.btnSkipCurse.textContent = t('curse.skip');

    this.gameoverTitle.textContent = t('gameover.title');
    this.goWaveLabel.textContent = t('gameover.wave');
    this.goRunGoldLabel.textContent = t('gameover.runGold');
    this.goKillsLabel.textContent = t('gameover.kills');
    this.goFavLabel.textContent = t('gameover.favStroke');
    this.goCardsLabel.textContent = t('gameover.cards');
    this.goTotalGoldLabel.textContent = t('gameover.totalGold');
    this.btnRetryRun.textContent = t('gameover.restart');
    this.btnGameoverMenu.textContent = t('gameover.menu');

    this.renderSettingsScreen();
  }

  setPaused(isPaused) {
    this.stageFrame.classList.toggle('is-paused', isPaused);
    this.pauseOverlay.classList.toggle('hidden', !isPaused);
    if (!isPaused) {
      this.closeRunDeckModal();
    }
  }

  setDrawingFade(active) {
    this.stageFrame.classList.toggle('is-drawing', Boolean(active));
  }

  hideAllTooltips() {
    if (this.paletteTooltip) {
      this.paletteTooltip.classList.add('hidden');
      this.paletteTooltip.textContent = '';
    }
    const waveTip = this.wavePreview?.querySelector('.wave-preview-tooltip');
    if (waveTip) {
      waveTip.classList.add('hidden');
      waveTip.textContent = '';
    }
    for (const el of this.waveEnemyChips?.querySelectorAll('.enemy-chip--icon.is-selected') || []) {
      el.classList.remove('is-selected');
    }
  }

  updateWaveSpeedButton(speed = 1, isLiveBuild = false) {
    if (!this.btnWaveSpeed) return;
    this.btnWaveSpeed.classList.toggle('hidden', Boolean(isLiveBuild));
    this.btnWaveSpeed.textContent = `${speed}×`;
    this.btnWaveSpeed.classList.toggle('is-fast', speed >= 2);
  }

  openRunDeckModal(state) {
    this.runDeckWavePill.textContent = `${t('hud.wave')} ${state.run.wave}`;

    const stats = [
      { label: t('runDeck.statWallHp'), value: String(state.wallHp) },
      { label: t('runDeck.statWallDmg'), value: `×${state.getWallDamageMultiplier().toFixed(2)}` },
      { label: t('runDeck.statElemDmg'), value: `×${state.getElementDamageMultiplier().toFixed(2)}` },
      { label: t('runDeck.statGold'), value: `×${state.getGoldMultiplier().toFixed(2)}` },
    ];
    this.runDeckStats.innerHTML = '';
    for (const st of stats) {
      const box = document.createElement('div');
      box.className = 'run-deck-stat';
      const lbl = document.createElement('span');
      lbl.className = 'run-deck-stat-label';
      lbl.textContent = st.label;
      const val = document.createElement('span');
      val.className = 'run-deck-stat-val';
      val.textContent = st.value;
      box.append(lbl, val);
      this.runDeckStats.appendChild(box);
    }

    const { counts, activeIds } = state.getSetProgress();
    this.runDeckSets.innerHTML = '';
    for (const s of CARD_SETS) {
      const cnt = counts[s.id] || 0;
      const isActive = activeIds.includes(s.id);
      const chip = document.createElement('div');
      chip.className = `run-set-chip${isActive ? ' is-active' : ''}`;
      chip.title = `${t(`set.${s.id}.title`)}: ${t(`set.${s.id}.desc`)}`;

      const head = document.createElement('div');
      head.className = 'run-set-head';
      const title = document.createElement('span');
      title.textContent = `${s.icon} ${t(`set.${s.id}.title`)}`;
      const prog = document.createElement('span');
      prog.className = 'run-set-prog';
      prog.textContent = isActive ? `✓ ${cnt}/${s.required}` : `${cnt}/${s.required}`;
      head.append(title, prog);
      chip.appendChild(head);

      if (isActive) {
        const desc = document.createElement('div');
        desc.className = 'run-set-desc';
        desc.textContent = t(`set.${s.id}.desc`);
        chip.appendChild(desc);
      }
      this.runDeckSets.appendChild(chip);
    }

    const countsById = new Map();
    const order = [];
    for (const id of state.run.collectedCardIds || []) {
      if (!countsById.has(id)) {
        countsById.set(id, 0);
        order.push(id);
      }
      countsById.set(id, countsById.get(id) + 1);
    }

    this.runDeckCards.innerHTML = '';
    this.runDeckEmpty.classList.toggle('hidden', order.length > 0);

    for (const cardId of order) {
      const card = getCardById(cardId);
      if (!card) continue;
      const miniEl = this.createCardElement(card, {
        variant: 'mini',
        isNew: false,
        discovered: true,
        locked: false,
      });
      const cnt = countsById.get(cardId) || 1;
      if (cnt > 1) {
        const badge = document.createElement('span');
        badge.className = 'run-deck-count-badge';
        badge.textContent = `×${cnt}`;
        miniEl.appendChild(badge);
      }
      miniEl.setAttribute('role', 'button');
      miniEl.setAttribute('tabindex', '0');
      const inspect = () => {
        this.handlers.onAlbumUiClick();
        this.openCardInspect(card, state);
      };
      miniEl.addEventListener('click', inspect);
      miniEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inspect();
        }
      });
      this.runDeckCards.appendChild(miniEl);
    }

    this.runDeckOverlay.classList.remove('hidden');
  }

  closeRunDeckModal() {
    if (this.runDeckOverlay) {
      this.runDeckOverlay.classList.add('hidden');
    }
    this.closeCardInspect();
  }

  syncPhase(state, waveConfig = null, isPaused = false) {
    const phase = state.phase;
    const isLiveBuild =
      phase === PHASE.WAVE && Boolean(waveConfig?.bossDef?.liveBuild);
    const inGamePhase =
      phase === PHASE.BUILD ||
      phase === PHASE.WAVE ||
      phase === PHASE.UPGRADE ||
      phase === PHASE.CURSE ||
      phase === PHASE.GAMEOVER;

    this.stageFrame.classList.remove(
      'phase-lang',
      'phase-menu',
      'phase-album',
      'phase-shop',
      'phase-settings',
      'phase-build',
      'phase-wave',
      'phase-upgrade',
      'phase-curse',
      'phase-gameover',
      'is-live-build'
    );
    this.stageFrame.classList.add(`phase-${phase}`);
    if (isLiveBuild) {
      this.stageFrame.classList.add('is-live-build');
    }

    this.hud.classList.toggle('hidden', !inGamePhase);
    this.btnPause.classList.toggle(
      'hidden',
      phase !== PHASE.BUILD && phase !== PHASE.WAVE
    );

    this.langOverlay.classList.toggle('hidden', phase !== PHASE.LANG);
    this.menuOverlay.classList.toggle('hidden', phase !== PHASE.MENU);
    this.albumOverlay.classList.toggle('hidden', phase !== PHASE.ALBUM);
    if (phase !== PHASE.ALBUM) {
      this.stopBestiaryAnim();
      this.closeCardInspect();
    }
    this.shopOverlay.classList.toggle('hidden', phase !== PHASE.SHOP);
    if (phase === PHASE.SHOP) {
      this.shopkeeper.start();
    } else {
      this.shopkeeper.stop();
      this.closeScratchModal();
    }
    this.settingsOverlay.classList.toggle('hidden', phase !== PHASE.SETTINGS);
    if (phase !== PHASE.SETTINGS) {
      this.showResetConfirm(false);
    }
    this.upgradeOverlay.classList.toggle('hidden', phase !== PHASE.UPGRADE);
    this.curseOverlay.classList.toggle('hidden', phase !== PHASE.CURSE);
    this.gameoverOverlay.classList.toggle('hidden', phase !== PHASE.GAMEOVER);
    this.setPaused(isPaused && (phase === PHASE.BUILD || phase === PHASE.WAVE));

    this.buildControls.classList.toggle('hidden', phase !== PHASE.BUILD);
    this.wavePreview.classList.toggle('hidden', phase !== PHASE.BUILD);
    this.waveStatus.classList.toggle('hidden', phase !== PHASE.WAVE);

    if (phase !== PHASE.WAVE || !waveConfig?.isBossWave) {
      this.bossHud.classList.add('hidden');
    }

    this.setDrawingFade(false);
    this.hideAllTooltips();

    const showPalette =
      (phase === PHASE.BUILD || isLiveBuild) && state.run.unlockedSlots.length >= 2;
    this.strokePalette.classList.toggle('hidden', !showPalette);
    if (showPalette) {
      this.renderStrokePalette(state);
    }

    const showBuildHint =
      phase === PHASE.BUILD &&
      (state.run.wave === 1 || Boolean(waveConfig?.bossDef?.blindBuild));
    this.buildHint.classList.toggle('hidden', !showBuildHint);
    if (showBuildHint) {
      if (waveConfig?.bossDef?.blindBuild) {
        this.buildHint.textContent = t('hint.blindBuild');
      } else {
        const startKey = state.run.startElementAssigned;
        this.buildHint.textContent =
          startKey && WALL_TYPES[startKey]
            ? t('hint.startElement', { label: t(`wall.${startKey}.label`) })
            : t('hint.drawWalls');
      }
    }

    this.updateHUD(state);

    if (phase === PHASE.MENU) {
      this.renderMainMenuStats(state);
    } else if (phase === PHASE.ALBUM) {
      this.renderAlbum(state);
    } else if (phase === PHASE.SHOP) {
      this.renderPermanentShop(state);
    } else if (phase === PHASE.SETTINGS) {
      this.renderSettingsScreen();
    } else if (phase === PHASE.UPGRADE) {
      this.renderRunUpgrades(state);
    } else if (phase === PHASE.CURSE) {
      this.renderCurseOverlay(state);
    } else if (phase === PHASE.GAMEOVER) {
      this.renderGameOver(state);
    }
  }

  renderMainMenuStats(state) {
    this.menuGold.textContent = String(state.meta.gold);
    this.menuBestWave.textContent =
      state.meta.bestWave > 0
        ? t('menu.waveRecord', { wave: state.meta.bestWave })
        : '–';

    const savedRun = state.getSavedRunInfo();
    if (savedRun) {
      this.btnContinueRun.textContent = t('menu.continue', { wave: savedRun.wave });
      this.btnContinueRun.classList.remove('hidden');
      this.btnStartRun.classList.remove('btn-primary');
      this.btnStartRun.classList.add('btn-secondary');
    } else {
      this.btnContinueRun.classList.add('hidden');
      this.btnStartRun.classList.add('btn-primary');
      this.btnStartRun.classList.remove('btn-secondary');
    }
  }

  updateBossHUD(boss, fallbackDef = null, hpScale = 1) {
    if (!boss && !fallbackDef) {
      this.bossHud.classList.add('hidden');
      this.lastBossHudId = null;
      return;
    }

    const bossId = boss?.bossId || fallbackDef?.id;
    const name = bossId ? t(`boss.${bossId}.label`) : t('enemy.boss');
    const scaledFallbackHp = fallbackDef
      ? Math.max(1, Math.round(fallbackDef.hp * hpScale))
      : 1;
    const hp = boss ? Math.max(0, Math.ceil(boss.hp)) : scaledFallbackHp;
    const maxHp = boss ? Math.max(1, Math.ceil(boss.maxHp)) : scaledFallbackHp;
    const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));

    const isFreshBoss = this.lastBossHudId !== bossId || this.bossHud.classList.contains('hidden');
    this.lastBossHudId = bossId;

    this.bossHud.classList.remove('hidden');
    this.bossHudName.textContent = boss?.isPhased
      ? t('hud.bossPhased', { name })
      : name;
    this.bossHudHp.textContent = `${hp}/${maxHp}`;
    this.bossHudFill.style.width = `${pct}%`;
    this.bossHudFill.style.backgroundColor =
      getBossBarColor(bossId) || fallbackDef?.color || '#c92a2a';

    if (this.bossHudTrail) {
      if (isFreshBoss) {
        this.bossHudTrail.style.transition = 'none';
        this.bossHudTrail.style.width = `${pct}%`;
        void this.bossHudTrail.offsetWidth;
        this.bossHudTrail.style.transition = '';
      } else {
        this.bossHudTrail.style.width = `${pct}%`;
      }
    }
  }

  updateHUD(state) {
    this.hudWave.textContent = String(state.run.wave);

    const hpText = `${Math.max(0, Math.ceil(state.run.heartHp))}/${state.run.maxHeartHp}`;
    if (state.run.heartShield > 0) {
      this.hudHp.innerHTML = `${hpText}<span class="hud-shield">+${Math.ceil(state.run.heartShield)}</span>`;
    } else {
      this.hudHp.textContent = hpText;
    }

    this.hudGold.textContent = String(state.meta.gold);
  }

  updateBuildButtons(canUndo) {
    this.btnResetWalls.disabled = !canUndo;
  }

  hideBuildHint() {
    this.buildHint.classList.add('hidden');
  }

  updateWaveEnemies(count) {
    this.waveEnemiesLeft.textContent = t('hud.enemies', { count });
  }

  renderStrokePalette(state) {
    this.strokePalette.innerHTML = '';
    this.paletteTankFills.clear();
    this.paletteButtons.clear();

    const blockPointer = (e) => e.stopPropagation();

    for (const key of state.run.unlockedSlots) {
      const def = WALL_TYPES[key];
      if (!def) continue;

      const label = t(`wall.${key}.label`);
      const desc = t(`wall.${key}.desc`);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-slot';
      btn.title = `${label}: ${desc}`;
      btn.setAttribute('aria-label', t('hud.selectStroke', { label }));
      if (state.run.selectedWallType === key) {
        btn.classList.add('is-active');
      }

      const swatch = document.createElement('span');
      swatch.className = 'palette-swatch';
      if (key === 'gravity') {
        swatch.style.borderColor = '#e03c8a';
        swatch.style.backgroundColor = '#0d0a14';
      } else {
        swatch.style.borderColor = def.swatchColor;
        swatch.style.backgroundColor = '#a8b896';
      }

      const iconCanvas = document.createElement('canvas');
      iconCanvas.className = 'palette-icon-canvas';
      renderStrokePaletteIcon(iconCanvas, key);
      swatch.appendChild(iconCanvas);

      const track = document.createElement('span');
      track.className = 'palette-tank-track';

      const fill = document.createElement('span');
      fill.className = 'palette-tank-fill';
      fill.style.backgroundColor = def.barColor;
      track.appendChild(fill);

      btn.appendChild(swatch);
      btn.appendChild(track);

      const showSlotTip = () => {
        if (!this.paletteTooltip) return;
        this.paletteTooltip.textContent = `${label.toUpperCase()} · ${desc}`;
        this.paletteTooltip.classList.remove('hidden');
      };
      const hideSlotTip = () => {
        if (!this.paletteTooltip) return;
        this.paletteTooltip.classList.add('hidden');
      };

      btn.addEventListener('pointerdown', (e) => {
        blockPointer(e);
        showSlotTip();
      });
      btn.addEventListener('pointerup', hideSlotTip);
      btn.addEventListener('pointercancel', hideSlotTip);
      btn.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') showSlotTip();
      });
      btn.addEventListener('pointerleave', hideSlotTip);
      btn.addEventListener('touchstart', blockPointer, { passive: true });
      btn.addEventListener('click', () => this.handlers.onSelectWallType(key));

      this.strokePalette.appendChild(btn);
      this.paletteTankFills.set(key, fill);
      this.paletteButtons.set(key, btn);
    }

    this.updatePaletteTanks(state);
  }

  updatePaletteTanks(state) {
    for (const key of state.run.unlockedSlots) {
      const fill = this.paletteTankFills.get(key);
      const btn = this.paletteButtons.get(key);
      if (!fill || !btn) continue;

      const max = Math.max(1, state.getMaxInk(key));
      const cur = state.getCurrentInk(key);
      const pct = Math.max(0, Math.min(100, (cur / max) * 100));
      fill.style.width = `${pct}%`;

      btn.classList.toggle('is-active', state.run.selectedWallType === key);
      btn.classList.toggle('is-empty', cur <= 0.1);
    }
  }

  updateWavePreview(waveConfig, state = null) {
    this.waveEventBanner.className = 'wave-event-banner';
    if (waveConfig.isBossWave) {
      const b = waveConfig.bossDef;
      const bossKnown = !state || state.bestiary.isEnemyDiscovered('boss', b?.id || 'koloss');
      this.waveEventBanner.classList.add('wave-event-banner--boss');
      this.waveEventBanner.textContent =
        b && bossKnown
          ? t('preview.boss', {
              name: t(`boss.${b.id}.label`),
              subtitle: t(`boss.${b.id}.subtitle`),
            })
          : t('preview.bossUnknown');
    } else if (waveConfig.event) {
      const ev = waveConfig.event;
      this.waveEventBanner.classList.add(`wave-event-banner--${ev.id}`);
      const evLabel = t(`event.${ev.id}.label`).toUpperCase();
      const evDesc = t(`event.${ev.id}.desc`);
      this.waveEventBanner.textContent = `${ev.icon} ${evLabel} · ${evDesc}`;
    } else {
      this.waveEventBanner.classList.add('hidden');
      this.waveEventBanner.textContent = '';
    }

    const displayOrder = [
      'boss',
      'sprenger',
      'schild',
      'phaser',
      'absorber',
      'healer',
      'charger',
      'brecher',
      'springer',
      'splitter',
      'ghost',
      'swarm',
    ];
    this.waveEnemyChips.innerHTML = '';

    // Compact tap/hover tooltip bubble under icon badges (shows localized name & counter tip)
    let tooltipEl = this.wavePreview.querySelector('.wave-preview-tooltip');
    if (!tooltipEl) {
      tooltipEl = document.createElement('div');
      tooltipEl.className = 'wave-preview-tooltip hidden';
      this.wavePreview.appendChild(tooltipEl);
    }
    tooltipEl.classList.add('hidden');
    tooltipEl.textContent = '';

    const blockPointer = (e) => e.stopPropagation();
    let activeTooltipBadge = null;

    for (const typeKey of displayOrder) {
      const count = waveConfig.composition?.[typeKey];
      if (!count) continue;
      const def =
        typeKey === 'boss' && waveConfig.bossDef
          ? waveConfig.bossDef
          : ENEMY_TYPES[typeKey];
      if (!def) continue;

      const isSpecial = typeKey !== 'swarm';
      const isKnown =
        !state || state.bestiary.isEnemyDiscovered(typeKey, waveConfig.bossDef?.id || null);
      const label = !isKnown
        ? '???'
        : typeKey === 'boss' && waveConfig.bossDef
          ? t(`boss.${waveConfig.bossDef.id}.label`)
          : t(`enemy.${typeKey}`);
      const tipText = !isKnown
        ? typeKey === 'boss'
          ? t('bestiary.unknownBossTip')
          : t('bestiary.unknownEnemyTip')
        : typeKey === 'boss' && waveConfig.bossDef
          ? t(`boss.${waveConfig.bossDef.id}.subtitle`)
          : t(`enemy.tip.${typeKey}`);

      const badge = document.createElement('button');
      badge.type = 'button';
      badge.className = `enemy-chip enemy-chip--icon${isSpecial ? ' enemy-chip--special' : ''}${!isKnown ? ' enemy-chip--unknown' : ''}`;
      badge.title = `${label}: ${tipText}`;
      badge.setAttribute('aria-label', `${label} (${count})`);

      const iconCanvas = document.createElement('canvas');
      iconCanvas.className = 'enemy-icon-canvas';
      renderEnemyMiniIcon(iconCanvas, typeKey, waveConfig.bossDef?.id || null, !isKnown);

      badge.appendChild(iconCanvas);

      // Compact count tag (e.g. ×4) for quick tactical reading without cluttering the screen
      if (typeKey !== 'boss') {
        const cnt = document.createElement('span');
        cnt.className = 'enemy-chip-count';
        cnt.textContent = `×${count}`;
        badge.appendChild(cnt);
      }

      const showTip = () => {
        if (activeTooltipBadge && activeTooltipBadge !== badge) {
          activeTooltipBadge.classList.remove('is-selected');
        }
        activeTooltipBadge = badge;
        badge.classList.add('is-selected');
        tooltipEl.textContent = `${label} · ${tipText}`;
        tooltipEl.classList.remove('hidden');
      };
      const hideTip = () => {
        if (activeTooltipBadge === badge) {
          activeTooltipBadge = null;
        }
        badge.classList.remove('is-selected');
        tooltipEl.classList.add('hidden');
      };

      // Hold-to-Inspect on touch (lift finger -> closes immediately) + hover on desktop
      badge.addEventListener('pointerdown', (e) => {
        blockPointer(e);
        showTip();
      });
      badge.addEventListener('pointerup', hideTip);
      badge.addEventListener('pointercancel', hideTip);
      badge.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') showTip();
      });
      badge.addEventListener('pointerleave', hideTip);
      badge.addEventListener('touchstart', blockPointer, { passive: true });

      this.waveEnemyChips.appendChild(badge);
    }

    if (state?.run?.activeCurses?.length > 0) {
      for (const curseId of state.run.activeCurses) {
        const cDef = GREED_CURSES.find((c) => c.id === curseId);
        if (!cDef) continue;
        const chip = document.createElement('span');
        chip.className = 'enemy-chip enemy-chip--curse';
        chip.textContent = `${cDef.icon} ${t(`curse.${cDef.id}.short`)}`;
        this.waveEnemyChips.appendChild(chip);
      }
    }
  }

  showWaveBanner(waveNumber, isBossWave = false, bossDef = null) {
    if (this.bannerTimeout) {
      clearTimeout(this.bannerTimeout);
      this.bannerTimeout = null;
    }

    if (isBossWave && bossDef) {
      const bName = t(`boss.${bossDef.id}.label`).toUpperCase();
      this.waveBannerText.textContent = bossDef.liveBuild
        ? t('banner.bossLive', { name: bName })
        : bName;
    } else {
      this.waveBannerText.textContent = isBossWave
        ? t('banner.bossWave', { wave: waveNumber })
        : t('banner.wave', { wave: waveNumber });
    }
    this.waveBanner.classList.remove('hidden');

    this.waveBannerText.style.animation = 'none';
    void this.waveBannerText.offsetWidth;
    this.waveBannerText.style.animation = '';

    this.bannerTimeout = window.setTimeout(() => {
      this.waveBanner.classList.add('hidden');
      this.bannerTimeout = null;
    }, 1350);
  }

  showSetActivatedBanner(setId) {
    if (this.bannerTimeout) {
      clearTimeout(this.bannerTimeout);
      this.bannerTimeout = null;
    }
    this.waveBannerText.textContent = t('set.activated', {
      name: t(`set.${setId}.title`).toUpperCase(),
    });
    this.waveBanner.classList.remove('hidden');
    this.waveBannerText.style.animation = 'none';
    void this.waveBannerText.offsetWidth;
    this.waveBannerText.style.animation = '';
    this.bannerTimeout = window.setTimeout(() => {
      this.waveBanner.classList.add('hidden');
      this.bannerTimeout = null;
    }, 1650);
  }

  setShopTab(tab = 'scratch') {
    this.activeShopTab = tab;
    const isScratch = tab === 'scratch';
    this.btnShopTabScratch.classList.toggle('is-active', isScratch);
    this.btnShopTabScratch.setAttribute('aria-selected', isScratch ? 'true' : 'false');
    this.btnShopTabUpgrades.classList.toggle('is-active', !isScratch);
    this.btnShopTabUpgrades.setAttribute('aria-selected', !isScratch ? 'true' : 'false');
    this.shopPanelScratch.classList.toggle('hidden', !isScratch);
    this.shopPanelUpgrades.classList.toggle('hidden', isScratch);
  }

  setShopSpeech(key, mood = null) {
    this.shopSpeechKey = key;
    this.shopSpeechText.textContent = t(key);
    if (mood === 'happy') this.shopkeeper.triggerHappy();
    if (mood === 'broke') this.shopkeeper.triggerBroke();
  }

  renderPermanentShop(state) {
    this.lastShopState = state;
    this.renderMainMenuStats(state);
    this.shopGold.textContent = String(state.meta.gold);

    // Tab 1: Silver & Gold Mystery Scratch-Off Tickets (Duplicate-Protected)
    this.scratchTicketsList.innerHTML = '';
    let totalRemainingTickets = 0;

    for (const ticket of SCRATCH_TICKETS) {
      const remaining = state.collection.getLockedCardIdsFrom(ticket.cardIds).length;
      const total = ticket.cardIds.length;
      const unlockedInTier = total - remaining;
      const ticketCost = getScratchTicketCost(ticket, unlockedInTier);
      totalRemainingTickets += remaining;
      const soldOut = remaining <= 0;
      const canAfford = !soldOut && state.meta.gold >= ticketCost;

      const card = document.createElement('div');
      card.className = `ticket-card ticket-card--${ticket.tier}${soldOut ? ' is-sold-out' : ''}`;

      const top = document.createElement('div');
      top.className = 'ticket-top';

      const iconBox = document.createElement('div');
      iconBox.className = 'shop-icon-box';
      const iconCanvas = document.createElement('canvas');
      iconCanvas.className = 'shop-icon-canvas';
      renderShopIcon(iconCanvas, ticket.tier);
      iconBox.appendChild(iconCanvas);

      const info = document.createElement('div');
      info.className = 'ticket-info';

      const title = document.createElement('div');
      title.className = 'ticket-title';
      title.textContent =
        ticket.tier === 'silver'
          ? t('shop.ticketSilverTitle')
          : t('shop.ticketGoldTitle');

      const desc = document.createElement('div');
      desc.className = 'ticket-desc';
      desc.textContent =
        ticket.tier === 'silver'
          ? t('shop.ticketSilverDesc')
          : t('shop.ticketGoldDesc');

      info.appendChild(title);
      info.appendChild(desc);
      top.appendChild(iconBox);
      top.appendChild(info);

      const footer = document.createElement('div');
      footer.className = 'ticket-footer';

      const rem = document.createElement('span');
      rem.className = 'ticket-remaining';
      rem.textContent = soldOut
        ? t('shop.soldOut')
        : t('shop.ticketLeft', { left: remaining, total });

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn btn-ticket-buy${!soldOut && !canAfford ? ' is-cant-afford' : ''}`;
      btn.disabled = soldOut;
      btn.textContent = soldOut ? t('shop.soldOut') : `${ticketCost} G`;
      if (!soldOut) {
        btn.addEventListener('click', () => this.handlers.onBuyScratchTicket(ticket.id));
      }

      footer.appendChild(rem);
      footer.appendChild(btn);

      card.appendChild(top);
      card.appendChild(footer);
      this.scratchTicketsList.appendChild(card);
    }

    if (totalRemainingTickets === 0 && this.shopSpeechKey === 'shop.speechWelcome') {
      this.setShopSpeech('shop.speechAllSoldOut');
    }

    // Tab 2A: Special Modules (featuring Premium "Karten-Fächer +1" first!)
    this.tacticalUnlocksList.innerHTML = '';
    const orderedTactics = [
      ...TACTICAL_UNLOCKS.filter((d) => d.id === 'threeCards'),
      ...TACTICAL_UNLOCKS.filter((d) => d.id !== 'threeCards'),
    ];

    for (const def of orderedTactics) {
      const owned = state.hasTactic(def.id);
      const canAfford = !owned && state.meta.gold >= def.cost;
      const isPremium = def.id === 'threeCards';

      const row = document.createElement('div');
      row.className =
        `shop-item shop-item--module` +
        `${isPremium && !owned ? ' shop-item--premium' : ' shop-item--tactic'}` +
        `${owned ? ' shop-item--owned' : ''}`;

      const iconWrap = document.createElement('div');
      iconWrap.className = 'shop-module-icon';
      const iconCanvas = document.createElement('canvas');
      iconCanvas.className = 'shop-icon-canvas';
      renderShopIcon(iconCanvas, def.id);
      iconWrap.appendChild(iconCanvas);

      const info = document.createElement('div');
      info.className = 'shop-item-info';

      const title = document.createElement('div');
      title.className = 'shop-item-title';
      title.textContent = t(`tactic.${def.id}.title`);

      const meta = document.createElement('div');
      meta.className = 'shop-item-meta';
      meta.textContent = t(`tactic.${def.id}.desc`);

      info.appendChild(title);
      info.appendChild(meta);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = owned
        ? 'btn btn-buy is-owned'
        : `btn btn-buy${!canAfford ? ' is-cant-afford' : ''}`;
      btn.disabled = owned;
      btn.textContent = owned ? t('shop.active') : `${def.cost} G`;
      if (!owned) {
        btn.addEventListener('click', () => this.handlers.onBuyTacticalUnlock(def.id));
      }

      row.appendChild(iconWrap);
      row.appendChild(info);
      row.appendChild(btn);
      this.tacticalUnlocksList.appendChild(row);
    }

    // Tab 2B: Base Stat Modules with 12x12 Pixel Icons & Filled Pixel Level Blocks
    this.permanentUpgradesList.innerHTML = '';

    for (const def of PERMANENT_UPGRADES) {
      const level = state.meta.upgrades[def.id] || 0;
      const isMax = level >= def.maxLevel;
      const cost = getPermanentUpgradeCost(def, level);
      const canAfford = !isMax && state.meta.gold >= cost;

      const row = document.createElement('div');
      row.className = 'shop-item shop-item--module';

      const iconWrap = document.createElement('div');
      iconWrap.className = 'shop-module-icon';
      const iconCanvas = document.createElement('canvas');
      iconCanvas.className = 'shop-icon-canvas';
      renderShopIcon(iconCanvas, def.id);
      iconWrap.appendChild(iconCanvas);

      const info = document.createElement('div');
      info.className = 'shop-item-info';

      const title = document.createElement('div');
      title.className = 'shop-item-title';
      title.textContent = t(`perm.${def.id}.title`);

      const meta = document.createElement('div');
      meta.className = 'shop-item-meta';
      meta.textContent = t(`perm.${def.id}.desc`);

      // Tactile pixel level blocks instead of plain "2/10" text
      const blocks = document.createElement('div');
      blocks.className = 'level-blocks';
      blocks.setAttribute('aria-label', t('shop.level', { level, max: def.maxLevel }));
      for (let i = 0; i < def.maxLevel; i++) {
        const blk = document.createElement('span');
        blk.className = i < level ? 'level-block is-filled' : 'level-block';
        blocks.appendChild(blk);
      }

      info.appendChild(title);
      info.appendChild(meta);
      info.appendChild(blocks);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = isMax
        ? 'btn btn-buy is-owned'
        : `btn btn-buy${!canAfford ? ' is-cant-afford' : ''}`;
      btn.disabled = isMax;
      btn.textContent = isMax ? t('shop.max') : `${cost} G`;
      if (!isMax) {
        btn.addEventListener('click', () => this.handlers.onBuyPermanentUpgrade(def.id));
      }

      row.appendChild(iconWrap);
      row.appendChild(info);
      row.appendChild(btn);
      this.permanentUpgradesList.appendChild(row);
    }
  }

  openScratchModal(card, tier = 'silver') {
    if (this.scratchSkipTimer) {
      clearTimeout(this.scratchSkipTimer);
      this.scratchSkipTimer = null;
    }

    this.scratchRevealedCard.innerHTML = '';
    const fullCard = this.createCardElement(card, {
      variant: 'inspect',
      isNew: false,
      discovered: true,
    });
    this.scratchRevealedCard.appendChild(fullCard);

    this.scratchTitle.textContent =
      tier === 'gold' ? t('shop.ticketGoldTitle') : t('shop.ticketSilverTitle');
    this.scratchHint.textContent = t('scratch.hint');
    this.scratchHint.classList.remove('hidden');
    this.btnScratchRevealAll.classList.add('hidden');
    this.scratchUnlockedBanner.classList.add('hidden');
    this.btnScratchCollect.classList.add('hidden');

    this.scratchOverlay.classList.remove('hidden');
    this.scratchCard.reset(tier);

    // Subtle comfort link after 2 seconds for impatient players
    this.scratchSkipTimer = window.setTimeout(() => {
      if (!this.scratchCard.revealed) {
        this.btnScratchRevealAll.classList.remove('hidden');
      }
      this.scratchSkipTimer = null;
    }, 2000);
  }

  handleScratchRevealed() {
    if (this.scratchSkipTimer) {
      clearTimeout(this.scratchSkipTimer);
      this.scratchSkipTimer = null;
    }
    this.scratchHint.classList.add('hidden');
    this.btnScratchRevealAll.classList.add('hidden');
    this.scratchUnlockedBanner.classList.remove('hidden');
    this.btnScratchCollect.classList.remove('hidden');
    this.handlers.onScratchRevealed();
  }

  closeScratchModal() {
    if (this.scratchSkipTimer) {
      clearTimeout(this.scratchSkipTimer);
      this.scratchSkipTimer = null;
    }
    this.scratchCard.stop();
    this.scratchOverlay.classList.add('hidden');
  }

  openBossUnlockModal(card) {
    this.bossUnlockCardStage.innerHTML = '';
    const fullCard = this.createCardElement(card, {
      variant: 'inspect',
      isNew: false,
      discovered: true,
    });
    this.bossUnlockCardStage.appendChild(fullCard);
    this.bossUnlockOverlay.classList.remove('hidden');
  }

  closeBossUnlockModal() {
    this.bossUnlockOverlay.classList.add('hidden');
  }

  /**
   * Reusable Retro-LCD Pokémon-style trading card builder (Hand, Curse, Album Mini & Inspect Modal).
   */
  createCardElement(
    card,
    { variant = 'hand', isNew = false, discovered = true, locked = false, inRunPoolOnly = false } = {}
  ) {
    const rarity = card.rarity || 'common';
    const rarityMeta = CARD_RARITY_META[rarity] || CARD_RARITY_META.common;
    const isMini = variant === 'mini';

    const el = document.createElement('div');
    const stateClass = locked ? 'locked' : discovered ? rarity : 'unknown';
    el.className = `tcg-card tcg-card--${stateClass}${isMini ? ' tcg-card--mini' : ''}`;

    if (locked || !discovered) {
      const artFrame = document.createElement('div');
      artFrame.className = 'tcg-art-frame';
      const canvas = document.createElement('canvas');
      canvas.className = 'tcg-art-canvas';
      renderCardArt(canvas, card.artId, { isBack: true, isLocked: locked });
      artFrame.appendChild(canvas);

      const label = document.createElement('div');
      label.className = 'tcg-unknown-label';
      label.textContent = locked ? 'LOCKED' : '???';

      el.appendChild(artFrame);
      el.appendChild(label);
      return el;
    }

    if (isNew) {
      const badge = document.createElement('span');
      badge.className = 'tcg-new-badge';
      badge.textContent = t('card.new');
      el.appendChild(badge);
    }

    if (isMini && inRunPoolOnly) {
      const poolBadge = document.createElement('span');
      poolBadge.className = 'tcg-pool-badge';
      poolBadge.textContent = t('album.inRunPool');
      el.appendChild(poolBadge);
    }

    // 1. Header: Title + Rarity Stars
    const header = document.createElement('div');
    header.className = 'tcg-card-header';

    const title = document.createElement('span');
    title.className = 'tcg-card-title';
    title.textContent = card.isCurse
      ? t(`curse.${card.id}.title`)
      : t(`runupg.${card.id}.title`);

    const stars = document.createElement('span');
    stars.className = 'tcg-card-stars';
    stars.textContent = rarityMeta.stars;

    header.appendChild(title);
    header.appendChild(stars);
    el.appendChild(header);

    // 2. Artwork Window (24x18 Pixel Art + Holo Sheen & Sparkles for Epic / Legendary)
    const artFrame = document.createElement('div');
    artFrame.className = 'tcg-art-frame';

    const canvas = document.createElement('canvas');
    canvas.className = 'tcg-art-canvas';
    renderCardArt(canvas, card.artId, { isCurse: card.isCurse, isBack: false });
    artFrame.appendChild(canvas);

    if (rarity === 'epic') {
      const sheen = document.createElement('div');
      sheen.className = 'tcg-holo-sheen';
      artFrame.appendChild(sheen);

      for (let s = 1; s <= 3; s++) {
        const sp = document.createElement('span');
        sp.className = `tcg-sparkle tcg-sparkle--${s}`;
        artFrame.appendChild(sp);
      }
    } else if (rarity === 'legendary') {
      // Legendary: Sparkles in art + full-card Holo-Foil sweep over the entire card!
      for (let s = 1; s <= 3; s++) {
        const sp = document.createElement('span');
        sp.className = `tcg-sparkle tcg-sparkle--${s}`;
        artFrame.appendChild(sp);
      }

      const fullClip = document.createElement('div');
      fullClip.className = 'tcg-card-holo-clip';
      const sheen = document.createElement('div');
      sheen.className = 'tcg-holo-sheen tcg-holo-sheen--full';
      fullClip.appendChild(sheen);
      el.appendChild(fullClip);
    }

    el.appendChild(artFrame);

    if (isMini) {
      return el;
    }

    // 3. Type Tag Strip
    const typeBar = document.createElement('div');
    typeBar.className = 'tcg-type-bar';

    const typeLeft = document.createElement('span');
    typeLeft.className = 'tcg-type-left';

    const dot = document.createElement('span');
    dot.className = 'tcg-type-dot';
    dot.style.backgroundColor = card.accentColor || '#384830';

    const tagText = document.createElement('span');
    tagText.textContent = `[${t(`cardtype.${card.typeTag}`)}]`;

    typeLeft.appendChild(dot);
    typeLeft.appendChild(tagText);

    const rarityLabel = document.createElement('span');
    rarityLabel.className = 'tcg-type-rarity';
    rarityLabel.textContent = DUO_KEY_BY_UPGRADE[card.id]
      ? t(DUO_KEY_BY_UPGRADE[card.id])
      : t(`rarity.${rarity}`);

    typeBar.appendChild(typeLeft);
    typeBar.appendChild(rarityLabel);
    el.appendChild(typeBar);

    // 4. Effect Box
    const effectBox = document.createElement('div');
    effectBox.className = 'tcg-effect-box';

    if (card.isCurse) {
      const down = document.createElement('div');
      down.className = 'tcg-curse-line--down';
      appendHighlightedEffectText(
        down,
        t('curse.downside', { text: t(`curse.${card.id}.downside`) })
      );

      const up = document.createElement('div');
      up.className = 'tcg-curse-line--up';
      appendHighlightedEffectText(
        up,
        t('curse.upside', { text: t(`curse.${card.id}.upside`) })
      );

      effectBox.appendChild(down);
      effectBox.appendChild(up);
    } else {
      appendHighlightedEffectText(effectBox, t(`runupg.${card.id}.desc`));
    }

    el.appendChild(effectBox);
    return el;
  }

  formatWaveGoldEarned(state) {
    const sf = state.lastSparfuchsBonus || 0;
    const zi = state.lastInterestBonus || 0;
    if (sf > 0 && zi > 0) {
      return t('upgrade.goldBonus', {
        gold: state.lastWaveGoldEarned,
        bonus: sf + zi,
      });
    }
    if (sf > 0) {
      return t('upgrade.goldSparfuchs', {
        gold: state.lastWaveGoldEarned,
        bonus: sf,
      });
    }
    if (zi > 0) {
      return t('upgrade.goldInterest', {
        gold: state.lastWaveGoldEarned,
        bonus: zi,
      });
    }
    return t('upgrade.goldEarned', {
      gold: state.lastWaveGoldEarned,
    });
  }

  /**
   * Renders the interactive 2-step Trading Card Hand (2 or 3 fanned cards).
   * Step 1: Tap a card to inspect it straight in foreground.
   * Step 2: Tap "KARTE WÄHLEN" to lock in the inspected card.
   */
  renderRunUpgrades(state) {
    this.upgradeWaveCleared.textContent = t('upgrade.cleared', { wave: state.run.wave });
    this.upgradeGoldEarned.textContent = this.formatWaveGoldEarned(state);

    const canBan = state.canBan();
    const offers = state.offeredUpgrades;
    const count = offers.length;

    // Reset focus if previously focused card is no longer offered
    if (!offers.some((u) => u.id === this.focusedCardId)) {
      this.focusedCardId = null;
    }

    this.runUpgradeChoices.innerHTML = '';
    this.runUpgradeChoices.classList.toggle('is-three-cards', count >= 3);
    this.runUpgradeChoices.classList.toggle('has-focus', Boolean(this.focusedCardId));
    this.handSlotEls.clear();

    const layouts =
      count >= 3
        ? [
            { rot: -9, x: 0, y: 6, unfocusX: -14, z: 2 },
            { rot: 0, x: 0, y: -4, unfocusX: 0, z: 3 },
            { rot: 9, x: 0, y: 6, unfocusX: 14, z: 2 },
          ]
        : count === 2
          ? [
              { rot: -6, x: 0, y: 2, unfocusX: -12, z: 2 },
              { rot: 6, x: 0, y: 2, unfocusX: 12, z: 3 },
            ]
          : [{ rot: 0, x: 0, y: 0, unfocusX: 0, z: 3 }];

    offers.forEach((upg, idx) => {
      const card = getCardById(upg.id) || {
        id: upg.id,
        category: 'upgrade',
        rarity: upg.rarity || 'common',
        artId: 'ink_wall',
        typeTag: 'wall',
        accentColor: '#384830',
        isCurse: false,
      };
      const isNew = !state.collection.isDiscovered(card.id);
      const layout = layouts[idx] || layouts[0];

      const slot = document.createElement('div');
      slot.className = 'tcg-hand-slot';
      slot.style.setProperty('--fan-rot', `${layout.rot}deg`);
      slot.style.setProperty('--fan-x', `${layout.x}px`);
      slot.style.setProperty('--fan-y', `${layout.y}px`);
      slot.style.setProperty('--unfocus-x', `${layout.unfocusX}px`);
      slot.style.setProperty('--base-z', String(layout.z));

      const cardEl = this.createCardElement(card, {
        variant: 'hand',
        isNew,
        discovered: true,
      });
      cardEl.setAttribute('role', 'button');
      cardEl.setAttribute('tabindex', '0');
      cardEl.setAttribute('aria-label', t(`runupg.${card.id}.title`));

      const selectFocus = () => this.focusHandCard(card.id);
      cardEl.addEventListener('click', selectFocus);
      cardEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectFocus();
        }
      });

      slot.appendChild(cardEl);

      if (canBan) {
        const banBtn = document.createElement('button');
        banBtn.type = 'button';
        banBtn.className = 'tcg-ban-btn';
        banBtn.title = t('upgrade.banTitle');
        banBtn.setAttribute('aria-label', t('upgrade.banAria', { title: t(`runupg.${card.id}.title`) }));
        banBtn.textContent = '✕';
        banBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.handlers.onBanRunUpgrade(card.id);
        });
        slot.appendChild(banBtn);
      }

      if (this.focusedCardId === card.id) {
        slot.classList.add('is-focused');
      }

      this.runUpgradeChoices.appendChild(slot);
      this.handSlotEls.set(card.id, slot);
    });

    this.syncHandConfirmState();

    const maxRerolls = state.getMaxRerollsPerWave();
    const hasReroll = maxRerolls > 0;
    this.btnRerollUpgrades.classList.toggle('hidden', !hasReroll);
    if (hasReroll) {
      const left = state.getRerollsLeft();
      this.btnRerollUpgrades.disabled = left <= 0;
      this.btnRerollUpgrades.textContent = t('upgrade.reroll', { left, max: maxRerolls });
    }
  }

  focusHandCard(cardId) {
    if (this.focusedCardId === cardId) return;
    this.focusedCardId = cardId;
    this.handlers.onInspectHandCard();

    this.runUpgradeChoices.classList.add('has-focus');
    for (const [id, slot] of this.handSlotEls.entries()) {
      slot.classList.toggle('is-focused', id === cardId);
    }
    this.syncHandConfirmState();
  }

  syncHandConfirmState() {
    const hasFocus = Boolean(this.focusedCardId);
    this.handTapHint.classList.toggle('hidden', hasFocus);
    this.btnConfirmCard.classList.toggle('hidden', !hasFocus);
  }

  renderCurseOverlay(state) {
    const curse = state.run.offeredCurse;
    this.curseWaveCleared.textContent = t('curse.cleared', { wave: state.run.wave });
    this.curseGoldEarned.textContent = this.formatWaveGoldEarned(state);

    this.curseCardSlot.innerHTML = '';
    if (!curse) return;

    const card = getCardById(curse.id) || {
      id: curse.id,
      category: 'curse',
      rarity: 'curse',
      artId: 'curse_dropouts',
      typeTag: 'curse',
      accentColor: '#c92a2a',
      isCurse: true,
    };
    const isNew = !state.collection.isDiscovered(card.id);
    const cardEl = this.createCardElement(card, {
      variant: 'curse',
      isNew,
      discovered: true,
    });
    this.curseCardSlot.appendChild(cardEl);
  }

  setAlbumTab(tab = 'cards') {
    this.activeAlbumTab = tab;
    const isCards = tab === 'cards';
    this.btnAlbumTabCards.classList.toggle('is-active', isCards);
    this.btnAlbumTabCards.setAttribute('aria-selected', isCards ? 'true' : 'false');
    this.btnAlbumTabBestiary.classList.toggle('is-active', !isCards);
    this.btnAlbumTabBestiary.setAttribute('aria-selected', !isCards ? 'true' : 'false');
    this.albumPanelCards.classList.toggle('hidden', !isCards);
    this.albumPanelBestiary.classList.toggle('hidden', isCards);
    if (isCards) {
      this.stopBestiaryAnim();
    }
  }

  startBestiaryAnim() {
    if (this.bestiaryAnimRaf !== null) return;
    let lastDraw = 0;
    const tick = (now) => {
      if (this.albumOverlay.classList.contains('hidden')) {
        this.stopBestiaryAnim();
        return;
      }
      if (now - lastDraw >= 120) {
        lastDraw = now;
        const sec = now * 0.001;
        for (let i = 0; i < this.bestiaryAnimCanvases.length; i++) {
          const item = this.bestiaryAnimCanvases[i];
          renderBestiarySprite(item.canvas, item.typeKey, item.bossId, sec, {
            silhouette: false,
            size: item.size,
          });
        }
      }
      this.bestiaryAnimRaf = requestAnimationFrame(tick);
    };
    this.bestiaryAnimRaf = requestAnimationFrame(tick);
  }

  stopBestiaryAnim() {
    if (this.bestiaryAnimRaf !== null) {
      cancelAnimationFrame(this.bestiaryAnimRaf);
      this.bestiaryAnimRaf = null;
    }
    this.bestiaryDetail.stop();
  }

  /**
   * Renders the Card Collection & Live-Animated Bestiary Album ("KARTEN" | "BESTIARIUM").
   */
  renderAlbum(state) {
    this.lastAlbumState = state;
    this.setAlbumTab(this.activeAlbumTab);

    if (this.activeAlbumTab === 'bestiary') {
      this.renderBestiary(state);
      return;
    }

    const stats = state.collection.getStats();
    this.albumProgress.textContent = t('album.discovered', {
      found: stats.discovered,
      total: stats.total,
    });

    for (const btn of this.albumFilters.querySelectorAll('.btn-filter')) {
      btn.classList.toggle('is-active', btn.dataset.filter === this.activeAlbumFilter);
    }

    const cards = getCardsByFilter(this.activeAlbumFilter);
    this.albumGrid.innerHTML = '';

    for (const card of cards) {
      const poolUnlocked = state.collection.isPoolUnlocked(card.id);
      const picked = state.collection.isDiscovered(card.id);
      const visible = state.collection.isVisibleInAlbum(card.id);
      const inRunPoolOnly = poolUnlocked && visible && !picked;

      const miniEl = this.createCardElement(card, {
        variant: 'mini',
        isNew: false,
        discovered: visible,
        locked: !poolUnlocked,
        inRunPoolOnly,
      });
      miniEl.setAttribute('role', 'button');
      miniEl.setAttribute('tabindex', '0');

      const inspect = () => {
        this.handlers.onAlbumUiClick();
        this.openCardInspect(card, state);
      };
      miniEl.addEventListener('click', inspect);
      miniEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inspect();
        }
      });

      this.albumGrid.appendChild(miniEl);
    }
  }

  renderBestiary(state) {
    const bStats = state.bestiary.getStats();
    this.albumProgress.textContent = t('album.discovered', {
      found: bStats.discovered,
      total: bStats.total,
    });

    this.bestiaryEnemiesGrid.innerHTML = '';
    this.bestiaryBossesGrid.innerHTML = '';
    this.bestiaryAnimCanvases = [];

    for (const entry of BESTIARY_ENTRIES) {
      const discovered = state.bestiary.isDiscovered(entry.key);
      const kills = state.bestiary.getKills(entry.key);
      const typeKey = entry.isBoss ? 'boss' : entry.id;
      const bossId = entry.isBoss ? entry.id : null;
      const size = entry.isBoss ? 34 : 32;

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `bestiary-tile${entry.isBoss ? ' bestiary-tile--boss' : ''}${!discovered ? ' is-unknown' : ''}`;

      const frame = document.createElement('div');
      frame.className = 'bestiary-sprite-frame';
      const canvas = document.createElement('canvas');
      canvas.className = 'bestiary-sprite-canvas';
      renderBestiarySprite(canvas, typeKey, bossId, 0, { silhouette: !discovered, size });
      frame.appendChild(canvas);

      if (discovered) {
        this.bestiaryAnimCanvases.push({ canvas, typeKey, bossId, size });
      }

      const name = document.createElement('div');
      name.className = 'bestiary-name';
      name.textContent = !discovered
        ? '???'
        : entry.isBoss
          ? t(`boss.${entry.id}.label`)
          : t(`enemy.${entry.id}`);

      const sub = document.createElement('div');
      sub.className = 'bestiary-kills';
      sub.textContent = discovered ? `×${kills}` : '?';

      tile.append(frame, name, sub);
      tile.addEventListener('click', () => {
        this.handlers.onAlbumUiClick();
        this.openBestiaryInspect(entry, state);
      });

      if (entry.isBoss) {
        this.bestiaryBossesGrid.appendChild(tile);
      } else {
        this.bestiaryEnemiesGrid.appendChild(tile);
      }
    }

    if (this.bestiaryAnimCanvases.length > 0) {
      this.startBestiaryAnim();
    } else {
      this.stopBestiaryAnim();
    }
  }

  openBestiaryInspect(entry, state) {
    this.bestiaryDetail.stop();
    this.cardInspectStage.innerHTML = '';

    const discovered = state.bestiary.isDiscovered(entry.key);
    const kills = state.bestiary.getKills(entry.key);

    const box = document.createElement('div');
    box.className = `card bestiary-dossier${entry.isBoss ? ' bestiary-dossier--boss' : ''}`;

    // 1. Fixed exact square 160x160 Retro-LCD Stage Window
    const stage = document.createElement('div');
    stage.className = 'bestiary-dossier-stage';
    const canvas = document.createElement('canvas');
    canvas.className = 'bestiary-dossier-canvas';
    canvas.width = 160;
    canvas.height = 160;
    stage.appendChild(canvas);

    // 2. Fixed-height centered Name Row
    const title = document.createElement('h3');
    title.className = 'overlay-title bestiary-dossier-title';
    title.textContent = !discovered
      ? entry.isBoss
        ? t('bestiary.unknownBossTitle')
        : t('bestiary.unknownEnemyTitle')
      : entry.isBoss
        ? t(`boss.${entry.id}.label`)
        : t(`enemy.${entry.id}`);

    // 3. Fixed-height vertically centered Description Box (zero height jump 1-line vs 3-line!)
    const desc = document.createElement('p');
    desc.className = 'bestiary-dossier-desc';
    desc.textContent = !discovered
      ? t('bestiary.unknownDesc')
      : entry.isBoss
        ? t(`boss.${entry.id}.subtitle`)
        : t(`enemy.tip.${entry.id}`);

    // 4. Fixed-position 3-column Stat Bar (always rendered at identical Y for every entry)
    const statRow = document.createElement('div');
    statRow.className = 'bestiary-stat-row';

    const hpPill = document.createElement('span');
    hpPill.textContent = discovered && entry.def ? `HP ${entry.def.hp}` : 'HP ?';

    const wallPill = document.createElement('span');
    wallPill.textContent =
      discovered && entry.def
        ? `${t('bestiary.statWall')} ${Math.round(entry.def.wallDamage * 10) / 10}`
        : `${t('bestiary.statWall')} ?`;

    const killPill = document.createElement('span');
    killPill.textContent = discovered
      ? t('bestiary.killsCount', { count: kills })
      : t('bestiary.killsCount', { count: '?' });

    statRow.append(hpPill, wallPill, killPill);
    box.append(stage, title, desc, statRow);

    this.cardInspectStage.appendChild(box);
    this.cardInspectOverlay.querySelector('.inspect-modal-shell')?.classList.add('is-bestiary');
    this.cardInspectMeta.classList.add('hidden');
    this.cardInspectOverlay.classList.remove('hidden');

    // Mount dedicated 3-frame Ping-Pong / Boss-fallback detail renderer
    this.bestiaryDetail.mount(canvas, entry, discovered);
  }

  openCardInspect(card, state) {
    this.bestiaryDetail.stop();
    this.cardInspectOverlay.querySelector('.inspect-modal-shell')?.classList.remove('is-bestiary');
    this.cardInspectStage.innerHTML = '';
    const poolUnlocked = state.collection.isPoolUnlocked(card.id);
    const picked = state.collection.isDiscovered(card.id);
    const visible = state.collection.isVisibleInAlbum(card.id);

    if (visible) {
      const fullEl = this.createCardElement(card, {
        variant: 'inspect',
        isNew: false,
        discovered: true,
      });
      this.cardInspectStage.appendChild(fullEl);

      if (picked) {
        const picks = state.collection.getTimesPicked(card.id);
        this.cardInspectMeta.textContent = t('album.pickedCount', { count: picks });
      } else {
        this.cardInspectMeta.textContent = t('album.inRunPool');
      }
      this.cardInspectMeta.classList.remove('hidden');
    } else {
      const isLocked = !poolUnlocked;
      const box = document.createElement('div');
      box.className = 'card card--unknown-info';

      const artFrame = document.createElement('div');
      artFrame.className = 'tcg-art-frame';
      const canvas = document.createElement('canvas');
      canvas.className = 'tcg-art-canvas';
      renderCardArt(canvas, card.artId, { isBack: true, isLocked });
      artFrame.appendChild(canvas);

      const title = document.createElement('h3');
      title.className = 'overlay-title';
      title.textContent = isLocked ? t('album.lockedTitle') : t('album.unknownTitle');

      const desc = document.createElement('p');
      desc.className = 'confirm-warning';
      if (!isLocked) {
        desc.textContent = t('album.unknownDesc');
      } else if (card.unlockSource === 'boss' && card.bossId) {
        desc.textContent = t('album.lockedBoss', {
          boss: t(`boss.${card.bossId}.label`),
        });
      } else if (card.shopTier === 'gold') {
        desc.textContent = t('album.lockedShopGold');
      } else {
        desc.textContent = t('album.lockedShopSilver');
      }

      box.appendChild(artFrame);
      box.appendChild(title);
      box.appendChild(desc);

      this.cardInspectStage.appendChild(box);
      this.cardInspectMeta.classList.add('hidden');
    }

    this.cardInspectOverlay.classList.remove('hidden');
  }

  closeCardInspect() {
    this.bestiaryDetail.stop();
    this.cardInspectOverlay.classList.add('hidden');
  }

  renderGameOver(state) {
    this.goWave.textContent = String(state.run.wave);
    this.goRunGold.textContent = `+${state.run.runGold}`;
    this.goTotalGold.textContent = String(state.meta.gold);
    this.goKills.textContent = String(state.run.totalKills || 0);
    const favKey = state.getFavoriteStroke();
    renderStrokePaletteIcon(this.goFavIcon, favKey);
    this.goFavStroke.textContent = t(`wall.${favKey}.label`);
    this.goCardsCount.textContent = String(state.run.collectedCardIds?.length || 0);
  }
}
