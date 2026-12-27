import {
  PERMANENT_UPGRADES,
  ENEMY_TYPES,
  WALL_TYPES,
  getPermanentUpgradeCost,
} from './config.js';
import { PHASE } from './state.js';

export class UIController {
  constructor(handlers) {
    this.handlers = handlers;

    this.stageFrame = document.querySelector('.stage-frame');
    this.hud = document.getElementById('hud');
    this.hudWave = document.getElementById('hud-wave');
    this.hudHp = document.getElementById('hud-hp');
    this.hudGold = document.getElementById('hud-gold');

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

    this.menuOverlay = document.getElementById('menu-overlay');
    this.menuGold = document.getElementById('menu-gold');
    this.menuBestWave = document.getElementById('menu-best-wave');
    this.permanentUpgradesList = document.getElementById('permanent-upgrades-list');

    this.upgradeOverlay = document.getElementById('upgrade-overlay');
    this.upgradeWaveCleared = document.getElementById('upgrade-wave-cleared');
    this.upgradeGoldEarned = document.getElementById('upgrade-gold-earned');
    this.runUpgradeChoices = document.getElementById('run-upgrade-choices');

    this.gameoverOverlay = document.getElementById('gameover-overlay');
    this.goWave = document.getElementById('go-wave');
    this.goRunGold = document.getElementById('go-run-gold');
    this.goTotalGold = document.getElementById('go-total-gold');

    this.btnResetWalls = document.getElementById('btn-reset-walls');
    this.btnStartWave = document.getElementById('btn-start-wave');
    this.btnStartRun = document.getElementById('btn-start-run');
    this.btnRetryRun = document.getElementById('btn-retry-run');
    this.btnOpenShop = document.getElementById('btn-open-shop');

    this.bannerTimeout = null;
    this.paletteTankFills = new Map();
    this.paletteButtons = new Map();
    this.bindEvents();
  }

  bindEvents() {
    const blockPointer = (e) => e.stopPropagation();
    for (const btn of [this.btnResetWalls, this.btnStartWave]) {
      btn.addEventListener('pointerdown', blockPointer);
      btn.addEventListener('touchstart', blockPointer, { passive: true });
    }

    this.btnResetWalls.addEventListener('click', () => this.handlers.onResetWalls());
    this.btnStartWave.addEventListener('click', () => this.handlers.onStartWave());
    this.btnStartRun.addEventListener('click', () => this.handlers.onStartRun());
    this.btnRetryRun.addEventListener('click', () => this.handlers.onRetryRun());
    this.btnOpenShop.addEventListener('click', () => this.handlers.onOpenMenu());
  }

  syncPhase(state) {
    const phase = state.phase;

    this.stageFrame.classList.remove(
      'phase-menu',
      'phase-build',
      'phase-wave',
      'phase-upgrade',
      'phase-gameover'
    );
    this.stageFrame.classList.add(`phase-${phase}`);

    this.hud.classList.toggle('hidden', phase === PHASE.MENU);
    this.menuOverlay.classList.toggle('hidden', phase !== PHASE.MENU);
    this.upgradeOverlay.classList.toggle('hidden', phase !== PHASE.UPGRADE);
    this.gameoverOverlay.classList.toggle('hidden', phase !== PHASE.GAMEOVER);

    this.buildControls.classList.toggle('hidden', phase !== PHASE.BUILD);
    this.wavePreview.classList.toggle('hidden', phase !== PHASE.BUILD);
    this.waveStatus.classList.toggle('hidden', phase !== PHASE.WAVE);

    const showPalette = phase === PHASE.BUILD && state.run.unlockedSlots.length >= 2;
    this.strokePalette.classList.toggle('hidden', !showPalette);
    if (showPalette) {
      this.renderStrokePalette(state);
    }

    this.buildHint.classList.toggle(
      'hidden',
      phase !== PHASE.BUILD || state.run.wave > 1
    );

    this.updateHUD(state);

    if (phase === PHASE.MENU) {
      this.renderPermanentShop(state);
    } else if (phase === PHASE.UPGRADE) {
      this.renderRunUpgrades(state);
    } else if (phase === PHASE.GAMEOVER) {
      this.renderGameOver(state);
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

  updateBuildButtons(hasDrawing) {
    this.btnResetWalls.disabled = !hasDrawing;
  }

  hideBuildHint() {
    this.buildHint.classList.add('hidden');
  }

  updateWaveEnemies(count) {
    this.waveEnemiesLeft.textContent = `Gegner: ${count}`;
  }

  renderStrokePalette(state) {
    this.strokePalette.innerHTML = '';
    this.paletteTankFills.clear();
    this.paletteButtons.clear();

    const blockPointer = (e) => e.stopPropagation();

    for (const key of state.run.unlockedSlots) {
      const def = WALL_TYPES[key];
      if (!def) continue;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-slot';
      btn.title = `${def.label}: ${def.desc}`;
      btn.setAttribute('aria-label', `${def.label} wählen`);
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

  updateWavePreview(waveConfig) {
    this.waveEventBanner.className = 'wave-event-banner';
    if (waveConfig.isBossWave) {
      this.waveEventBanner.classList.add('wave-event-banner--boss');
      this.waveEventBanner.textContent = '★ BOSS-WELLE · Pixel-Titan naht!';
    } else if (waveConfig.event) {
      const ev = waveConfig.event;
      this.waveEventBanner.classList.add(`wave-event-banner--${ev.id}`);
      this.waveEventBanner.textContent = `${ev.icon} ${ev.label.toUpperCase()} · ${ev.desc}`;
    } else {
      this.waveEventBanner.classList.add('hidden');
      this.waveEventBanner.textContent = '';
    }

    const displayOrder = ['boss', 'sprenger', 'brecher', 'ghost', 'swarm'];
    this.waveEnemyChips.innerHTML = '';

    for (const typeKey of displayOrder) {
      const count = waveConfig.composition?.[typeKey];
      if (!count) continue;
      const def = ENEMY_TYPES[typeKey];
      if (!def) continue;

      const chip = document.createElement('span');
      chip.className = 'enemy-chip';

      const swatch = document.createElement('span');
      swatch.className = 'enemy-chip-swatch';
      swatch.style.backgroundColor = def.color;

      const text = document.createElement('span');
      text.textContent = def.label;

      chip.appendChild(swatch);
      chip.appendChild(text);
      this.waveEnemyChips.appendChild(chip);
    }
  }

  showWaveBanner(waveNumber, isBossWave = false) {
    if (this.bannerTimeout) {
      clearTimeout(this.bannerTimeout);
      this.bannerTimeout = null;
    }

    this.waveBannerText.textContent = isBossWave
      ? `BOSS · WELLE ${waveNumber}`
      : `WELLE ${waveNumber}`;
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
    this.menuGold.textContent = String(state.meta.gold);
    this.menuBestWave.textContent =
      state.meta.bestWave > 0 ? `Welle ${state.meta.bestWave}` : '–';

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
      title.textContent = `${def.title} (St. ${level})`;

      const meta = document.createElement('div');
      meta.className = 'shop-item-meta';
      meta.textContent = def.desc;

      info.appendChild(title);
      info.appendChild(meta);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-buy';
      btn.disabled = !canAfford;
      btn.textContent = isMax ? 'MAX' : `${cost} G`;
      btn.addEventListener('click', () => this.handlers.onBuyPermanentUpgrade(def.id));

      row.appendChild(info);
      row.appendChild(btn);
      this.permanentUpgradesList.appendChild(row);
    }
  }

  renderRunUpgrades(state) {
    this.upgradeWaveCleared.textContent = `Welle ${state.run.wave} geschafft!`;
    if (state.lastSparfuchsBonus > 0) {
      this.upgradeGoldEarned.textContent =
        `+${state.lastWaveGoldEarned} Gold (inkl. +${state.lastSparfuchsBonus} Sparfuchs)`;
    } else {
      this.upgradeGoldEarned.textContent = `+${state.lastWaveGoldEarned} Gold erhalten`;
    }

    this.runUpgradeChoices.innerHTML = '';

    for (const upg of state.offeredUpgrades) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'run-upgrade-card';

      const icon = document.createElement('div');
      icon.className = 'run-upgrade-icon';
      icon.textContent = upg.icon;
      if (upg.swatch) {
        icon.style.color = upg.swatch;
        icon.style.fontSize = '22px';
      }

      const body = document.createElement('div');

      const title = document.createElement('div');
      title.className = 'run-upgrade-title';
      title.textContent = upg.title;

      const desc = document.createElement('div');
      desc.className = 'run-upgrade-desc';
      desc.textContent = upg.desc;

      body.appendChild(title);
      body.appendChild(desc);

      btn.appendChild(icon);
      btn.appendChild(body);

      btn.addEventListener('click', () => this.handlers.onSelectRunUpgrade(upg.id));
      this.runUpgradeChoices.appendChild(btn);
    }
  }

  renderGameOver(state) {
    this.goWave.textContent = String(state.run.wave);
    this.goRunGold.textContent = `+${state.run.runGold}`;
    this.goTotalGold.textContent = String(state.meta.gold);
  }
}
