import {
  PERMANENT_UPGRADES,
  TACTICAL_UNLOCKS,
  ENEMY_TYPES,
  WALL_TYPES,
  GREED_CURSES,
  getPermanentUpgradeCost,
} from './config.js';
import { PHASE } from './state.js';
import { LANGUAGES, getLanguage, isSoundEnabled, t } from './i18n.js';

const DUO_KEY_BY_UPGRADE = {
  duo_napalm: 'duo.oil_fire',
  duo_acid_blast: 'duo.fire_acid',
  duo_high_voltage: 'duo.lightning_steel',
};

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
    this.bossHudName = document.getElementById('boss-hud-name');
    this.bossHudHp = document.getElementById('boss-hud-hp');
    this.bossHudFill = document.getElementById('boss-hud-fill');

    this.buildHint = document.getElementById('build-hint');
    this.wavePreview = document.getElementById('wave-preview');
    this.waveEventBanner = document.getElementById('wave-event-banner');
    this.waveEnemyChips = document.getElementById('wave-enemy-chips');
    this.strokePalette = document.getElementById('stroke-palette');
    this.buildControls = document.getElementById('build-controls');
    this.waveStatus = document.getElementById('wave-status');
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
    this.btnStartRun = document.getElementById('btn-start-run');
    this.btnOpenShopMenu = document.getElementById('btn-open-shop-menu');
    this.btnOpenSettings = document.getElementById('btn-open-settings');

    // Dedicated Gold Shop screen
    this.shopOverlay = document.getElementById('shop-overlay');
    this.shopTitle = document.getElementById('shop-title');
    this.shopGold = document.getElementById('shop-gold');
    this.shopBaseTitle = document.getElementById('shop-base-title');
    this.shopTacticsTitle = document.getElementById('shop-tactics-title');
    this.permanentUpgradesList = document.getElementById('permanent-upgrades-list');
    this.tacticalUnlocksList = document.getElementById('tactical-unlocks-list');
    this.btnShopBack = document.getElementById('btn-shop-back');

    // Dedicated Settings screen
    this.settingsOverlay = document.getElementById('settings-overlay');
    this.settingsTitle = document.getElementById('settings-title');
    this.settingsSoundLabel = document.getElementById('settings-sound-label');
    this.btnToggleSound = document.getElementById('btn-toggle-sound');
    this.settingsLangLabel = document.getElementById('settings-lang-label');
    this.settingsLangList = document.getElementById('settings-lang-list');
    this.settingsFutureNote = document.getElementById('settings-future-note');
    this.btnSettingsBack = document.getElementById('btn-settings-back');

    // Pause Overlay
    this.pauseOverlay = document.getElementById('pause-overlay');
    this.pauseTitle = document.getElementById('pause-title');
    this.btnPauseResume = document.getElementById('btn-pause-resume');
    this.btnPauseRestart = document.getElementById('btn-pause-restart');
    this.btnPauseMenu = document.getElementById('btn-pause-menu');

    // Upgrade Overlay
    this.upgradeOverlay = document.getElementById('upgrade-overlay');
    this.upgradeWaveCleared = document.getElementById('upgrade-wave-cleared');
    this.upgradeTitle = document.getElementById('upgrade-title');
    this.upgradeGoldEarned = document.getElementById('upgrade-gold-earned');
    this.runUpgradeChoices = document.getElementById('run-upgrade-choices');
    this.btnRerollUpgrades = document.getElementById('btn-reroll-upgrades');
    this.btnSkipUpgrade = document.getElementById('btn-skip-upgrade');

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
    for (const btn of [this.btnResetWalls, this.btnStartWave, this.btnPause]) {
      btn.addEventListener('pointerdown', blockPointer);
      btn.addEventListener('touchstart', blockPointer, { passive: true });
    }

    this.btnPause.addEventListener('click', () => this.handlers.onTogglePause());
    this.btnPauseResume.addEventListener('click', () => this.handlers.onResumeGame());
    this.btnPauseRestart.addEventListener('click', () => this.handlers.onRetryRun());
    this.btnPauseMenu.addEventListener('click', () => this.handlers.onOpenMenu());

    this.btnResetWalls.addEventListener('click', () => this.handlers.onUndoStroke());
    this.btnStartWave.addEventListener('click', () => this.handlers.onStartWave());

    this.btnStartRun.addEventListener('click', () => this.handlers.onStartRun());
    this.btnOpenShopMenu.addEventListener('click', () => this.handlers.onOpenShop());
    this.btnOpenSettings.addEventListener('click', () => this.handlers.onOpenSettings());
    this.btnShopBack.addEventListener('click', () => this.handlers.onOpenMenu());
    this.btnSettingsBack.addEventListener('click', () => this.handlers.onOpenMenu());
    this.btnToggleSound.addEventListener('click', () => this.handlers.onToggleSound());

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

  renderSettingsScreen() {
    const soundOn = isSoundEnabled();
    this.btnToggleSound.textContent = soundOn ? t('settings.soundOn') : t('settings.soundOff');
    this.btnToggleSound.classList.toggle('is-on', soundOn);

    const activeLang = getLanguage();
    this.settingsLangList.innerHTML = '';
    for (const lang of LANGUAGES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        `btn btn-secondary btn-settings-lang` +
        `${lang.code === 'ja' ? ' btn-lang--ja' : ''}` +
        `${lang.code === activeLang ? ' is-selected' : ''}`;
      btn.textContent = lang.nativeName;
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
    this.btnOpenShopMenu.textContent = t('menu.shop');
    this.btnOpenSettings.textContent = t('menu.settings');

    this.shopTitle.textContent = t('shop.title');
    this.shopBaseTitle.textContent = t('shop.baseStats');
    this.shopTacticsTitle.textContent = t('shop.tactics');
    this.btnShopBack.textContent = t('shop.back');

    this.settingsTitle.textContent = t('settings.title');
    this.settingsSoundLabel.textContent = t('settings.sound');
    this.settingsLangLabel.textContent = t('settings.language');
    this.settingsFutureNote.textContent = t('settings.futureNote');
    this.btnSettingsBack.textContent = t('settings.back');

    this.pauseTitle.textContent = t('pause.title');
    this.btnPauseResume.textContent = t('pause.resume');
    this.btnPauseRestart.textContent = t('pause.restart');
    this.btnPauseMenu.textContent = t('pause.menu');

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
    this.btnSkipUpgrade.textContent = t('upgrade.skip');

    this.curseTitle.textContent = t('curse.title');
    this.btnAcceptCurse.textContent = t('curse.accept');
    this.btnSkipCurse.textContent = t('curse.skip');

    this.gameoverTitle.textContent = t('gameover.title');
    this.goWaveLabel.textContent = t('gameover.wave');
    this.goRunGoldLabel.textContent = t('gameover.runGold');
    this.goTotalGoldLabel.textContent = t('gameover.totalGold');
    this.btnRetryRun.textContent = t('gameover.restart');
    this.btnGameoverMenu.textContent = t('gameover.menu');

    this.renderSettingsScreen();
  }

  setPaused(isPaused) {
    this.stageFrame.classList.toggle('is-paused', isPaused);
    this.pauseOverlay.classList.toggle('hidden', !isPaused);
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
    this.shopOverlay.classList.toggle('hidden', phase !== PHASE.SHOP);
    this.settingsOverlay.classList.toggle('hidden', phase !== PHASE.SETTINGS);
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
  }

  updateBossHUD(boss, fallbackDef = null, hpScale = 1) {
    if (!boss && !fallbackDef) {
      this.bossHud.classList.add('hidden');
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

    this.bossHud.classList.remove('hidden');
    this.bossHudName.textContent = boss?.isPhased
      ? t('hud.bossPhased', { name })
      : name;
    this.bossHudHp.textContent = `${hp}/${maxHp}`;
    this.bossHudFill.style.width = `${pct}%`;
    this.bossHudFill.style.backgroundColor = fallbackDef?.color || '#c92a2a';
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
      swatch.style.backgroundColor = def.swatchColor;

      const track = document.createElement('span');
      track.className = 'palette-tank-track';

      const fill = document.createElement('span');
      fill.className = 'palette-tank-fill';
      fill.style.backgroundColor = def.barColor;
      track.appendChild(fill);

      btn.appendChild(swatch);
      btn.appendChild(track);

      btn.addEventListener('pointerdown', blockPointer);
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
      this.waveEventBanner.classList.add('wave-event-banner--boss');
      this.waveEventBanner.textContent = b
        ? t('preview.boss', {
            name: t(`boss.${b.id}.label`),
            subtitle: t(`boss.${b.id}.subtitle`),
          })
        : t('preview.bossGeneric');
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
      'brecher',
      'springer',
      'splitter',
      'ghost',
      'swarm',
    ];
    this.waveEnemyChips.innerHTML = '';

    for (const typeKey of displayOrder) {
      const count = waveConfig.composition?.[typeKey];
      if (!count) continue;
      const def =
        typeKey === 'boss' && waveConfig.bossDef
          ? waveConfig.bossDef
          : ENEMY_TYPES[typeKey];
      if (!def) continue;

      const chip = document.createElement('span');
      chip.className = 'enemy-chip';

      const swatch = document.createElement('span');
      swatch.className = 'enemy-chip-swatch';
      swatch.style.backgroundColor = def.color;

      const text = document.createElement('span');
      text.textContent =
        typeKey === 'boss' && waveConfig.bossDef
          ? t(`boss.${waveConfig.bossDef.id}.label`)
          : t(`enemy.${typeKey}`);

      chip.appendChild(swatch);
      chip.appendChild(text);
      this.waveEnemyChips.appendChild(chip);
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

  renderPermanentShop(state) {
    this.renderMainMenuStats(state);
    this.shopGold.textContent = String(state.meta.gold);

    this.permanentUpgradesList.innerHTML = '';

    for (const def of PERMANENT_UPGRADES) {
      const level = state.meta.upgrades[def.id] || 0;
      const isMax = level >= def.maxLevel;
      const cost = getPermanentUpgradeCost(def, level);
      const canAfford = !isMax && state.meta.gold >= cost;

      const row = document.createElement('div');
      row.className = 'shop-item';

      const info = document.createElement('div');
      info.className = 'shop-item-info';

      const title = document.createElement('div');
      title.className = 'shop-item-title';
      title.textContent = `${t(`perm.${def.id}.title`)} (${t('shop.level', { level, max: def.maxLevel })})`;

      const meta = document.createElement('div');
      meta.className = 'shop-item-meta';
      meta.textContent = t(`perm.${def.id}.desc`);

      info.appendChild(title);
      info.appendChild(meta);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-buy';
      btn.disabled = !canAfford;
      btn.textContent = isMax ? t('shop.max') : `${cost} G`;
      btn.addEventListener('click', () => this.handlers.onBuyPermanentUpgrade(def.id));

      row.appendChild(info);
      row.appendChild(btn);
      this.permanentUpgradesList.appendChild(row);
    }

    this.tacticalUnlocksList.innerHTML = '';

    for (const def of TACTICAL_UNLOCKS) {
      const owned = state.hasTactic(def.id);
      const canAfford = !owned && state.meta.gold >= def.cost;

      const row = document.createElement('div');
      row.className = owned
        ? 'shop-item shop-item--tactic shop-item--owned'
        : 'shop-item shop-item--tactic';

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
      btn.className = owned ? 'btn btn-buy is-owned' : 'btn btn-buy';
      btn.disabled = owned || !canAfford;
      btn.textContent = owned ? t('shop.active') : `${def.cost} G`;
      if (!owned) {
        btn.addEventListener('click', () => this.handlers.onBuyTacticalUnlock(def.id));
      }

      row.appendChild(info);
      row.appendChild(btn);
      this.tacticalUnlocksList.appendChild(row);
    }
  }

  renderRunUpgrades(state) {
    this.upgradeWaveCleared.textContent = t('upgrade.cleared', { wave: state.run.wave });
    if (state.lastSparfuchsBonus > 0) {
      this.upgradeGoldEarned.textContent = t('upgrade.goldSparfuchs', {
        gold: state.lastWaveGoldEarned,
        bonus: state.lastSparfuchsBonus,
      });
    } else {
      this.upgradeGoldEarned.textContent = t('upgrade.goldEarned', {
        gold: state.lastWaveGoldEarned,
      });
    }

    const canBan = state.canBan();
    this.runUpgradeChoices.innerHTML = '';

    for (const upg of state.offeredUpgrades) {
      const rarityKey = upg.rarity || 'common';
      const upgTitle = t(`runupg.${upg.id}.title`);
      const upgDesc = t(`runupg.${upg.id}.desc`);

      const wrapper = document.createElement('div');
      wrapper.className = 'run-upgrade-item';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `run-upgrade-card run-upgrade-card--${rarityKey}${canBan ? ' has-ban-btn' : ''}`;

      const icon = document.createElement('div');
      icon.className = 'run-upgrade-icon';
      icon.textContent = upg.icon;
      if (upg.swatch) {
        icon.style.color = upg.swatch;
        icon.style.fontSize = '20px';
      }

      const body = document.createElement('div');
      body.className = 'run-upgrade-body';

      const head = document.createElement('div');
      head.className = 'run-upgrade-head';

      const title = document.createElement('span');
      title.className = 'run-upgrade-title';
      title.textContent = upgTitle;

      const badge = document.createElement('span');
      badge.className = `rarity-badge rarity-badge--${rarityKey}`;
      badge.textContent = t(`rarity.${rarityKey}`);

      head.appendChild(title);
      head.appendChild(badge);

      if (DUO_KEY_BY_UPGRADE[upg.id]) {
        const duoBadge = document.createElement('span');
        duoBadge.className = 'rarity-badge rarity-badge--duo';
        duoBadge.textContent = t('upgrade.duoPrefix', {
          label: t(DUO_KEY_BY_UPGRADE[upg.id]),
        });
        head.appendChild(duoBadge);
      }

      const desc = document.createElement('div');
      desc.className = 'run-upgrade-desc';
      desc.textContent = upgDesc;

      body.appendChild(head);
      body.appendChild(desc);

      btn.appendChild(icon);
      btn.appendChild(body);
      btn.addEventListener('click', () => this.handlers.onSelectRunUpgrade(upg.id));

      wrapper.appendChild(btn);

      if (canBan) {
        const banBtn = document.createElement('button');
        banBtn.type = 'button';
        banBtn.className = 'btn-ban-card';
        banBtn.title = t('upgrade.banTitle');
        banBtn.setAttribute('aria-label', t('upgrade.banAria', { title: upgTitle }));
        banBtn.textContent = '✕';
        banBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.handlers.onBanRunUpgrade(upg.id);
        });
        wrapper.appendChild(banBtn);
      }

      this.runUpgradeChoices.appendChild(wrapper);
    }

    const hasReroll = state.hasTactic('reroll');
    this.btnRerollUpgrades.classList.toggle('hidden', !hasReroll);
    if (hasReroll) {
      const canReroll = state.canReroll();
      this.btnRerollUpgrades.disabled = !canReroll;
      this.btnRerollUpgrades.textContent = t('upgrade.reroll', { left: canReroll ? 1 : 0 });
    }
  }

  renderCurseOverlay(state) {
    const curse = state.run.offeredCurse;
    this.curseWaveCleared.textContent = t('curse.cleared', { wave: state.run.wave });
    if (state.lastSparfuchsBonus > 0) {
      this.curseGoldEarned.textContent = t('upgrade.goldSparfuchs', {
        gold: state.lastWaveGoldEarned,
        bonus: state.lastSparfuchsBonus,
      });
    } else {
      this.curseGoldEarned.textContent = t('upgrade.goldEarned', {
        gold: state.lastWaveGoldEarned,
      });
    }

    this.curseCardSlot.innerHTML = '';
    if (!curse) return;

    const head = document.createElement('div');
    head.className = 'curse-card-head';

    const icon = document.createElement('div');
    icon.className = 'curse-icon';
    icon.textContent = curse.icon;

    const title = document.createElement('div');
    title.className = 'curse-title';
    title.textContent = t(`curse.${curse.id}.title`);

    head.appendChild(icon);
    head.appendChild(title);

    const effects = document.createElement('div');
    effects.className = 'curse-effects';

    const down = document.createElement('div');
    down.className = 'curse-effect curse-effect--downside';
    down.textContent = t('curse.downside', { text: t(`curse.${curse.id}.downside`) });

    const up = document.createElement('div');
    up.className = 'curse-effect curse-effect--upside';
    up.textContent = t('curse.upside', { text: t(`curse.${curse.id}.upside`) });

    effects.appendChild(down);
    effects.appendChild(up);

    this.curseCardSlot.appendChild(head);
    this.curseCardSlot.appendChild(effects);
  }

  renderGameOver(state) {
    this.goWave.textContent = String(state.run.wave);
    this.goRunGold.textContent = `+${state.run.runGold}`;
    this.goTotalGold.textContent = String(state.meta.gold);
  }
}
