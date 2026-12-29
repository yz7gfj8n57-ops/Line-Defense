/**
 * Standalone Dev/Test Panel — ONLY loaded when URL contains `?dev=1`.
 *
 * ZUM ENTFERNEN VOR LIVE-GANG:
 * 1. Diese Datei `js/debug.js` löschen.
 * 2. Den 3-Zeilen-Block `if (...get('dev') === '1')` in `js/game.js` entfernen.
 * (Keine weiteren Dateien wurden für dieses Debug-Panel verändert.)
 */
import {
  BOSS_TYPES,
  WAVE_EVENTS,
  WALL_TYPES,
  GREED_CURSES,
  TACTICAL_UNLOCKS,
} from './config.js';
import { PHASE } from './state.js';

const SPECIAL_STROKES = ['oil', 'fire', 'acid', 'poison', 'lightning', 'steel', 'ice', 'gravity'];

function injectStyles() {
  if (document.getElementById('dev-panel-styles')) return;
  const style = document.createElement('style');
  style.id = 'dev-panel-styles';
  style.textContent = `
    .dev-toggle-btn {
      position: fixed;
      top: 10px;
      left: 10px;
      z-index: 9999;
      padding: 6px 10px;
      border-radius: 10px;
      border: 1.5px solid #f59e0b;
      background: rgba(20, 22, 20, 0.92);
      color: #fde68a;
      font: 800 11px/1 system-ui, sans-serif;
      letter-spacing: 0.04em;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
    }
    .dev-drawer {
      position: fixed;
      top: 44px;
      left: 10px;
      width: 248px;
      max-height: calc(100dvh - 58px);
      overflow-y: auto;
      z-index: 9998;
      padding: 10px;
      border-radius: 14px;
      border: 1.5px solid rgba(245, 158, 11, 0.55);
      background: rgba(18, 20, 18, 0.95);
      color: #f3f4f6;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 11px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .dev-drawer.is-collapsed {
      display: none;
    }
    .dev-group {
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    }
    .dev-group:last-child {
      border-bottom: none;
      padding-bottom: 0;
    }
    .dev-title {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #fbbf24;
    }
    .dev-row {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      align-items: center;
    }
    .dev-btn {
      flex: 1 1 auto;
      padding: 5px 7px;
      border-radius: 7px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: #272b26;
      color: #f3f4f6;
      font: 700 10.5px/1.2 inherit;
      cursor: pointer;
    }
    .dev-btn:hover {
      background: #363c35;
    }
    .dev-btn.is-on {
      background: #14532d;
      border-color: #4ade80;
      color: #dcfce7;
    }
    .dev-btn.is-danger {
      background: #450a0a;
      border-color: #f87171;
      color: #fee2e2;
    }
    .dev-input, .dev-select {
      padding: 4px 6px;
      border-radius: 7px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: #111311;
      color: #ffffff;
      font: 700 11px inherit;
      min-width: 0;
    }
    .dev-input {
      width: 58px;
    }
    .dev-select {
      flex: 1;
    }
    .dev-status {
      font-size: 10px;
      color: #9ca3af;
      line-height: 1.3;
    }
  `;
  document.head.appendChild(style);
}

export function mountDebugPanel(game) {
  if (document.getElementById('dev-panel-root')) return;
  injectStyles();

  const root = document.createElement('div');
  root.id = 'dev-panel-root';

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'dev-toggle-btn';
  toggleBtn.textContent = '🛠 DEV';

  const drawer = document.createElement('aside');
  drawer.className = 'dev-drawer';

  toggleBtn.addEventListener('click', () => {
    drawer.classList.toggle('is-collapsed');
  });

  // Prevent canvas drawing when interacting with the debug drawer
  for (const ev of ['pointerdown', 'touchstart']) {
    root.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  }

  const refreshUI = () => {
    game.ui.syncPhase(game.state, game.waveConfig);
    if (game.state.phase === PHASE.BUILD) {
      game.ui.updateWavePreview(game.waveConfig, game.state);
    }
    game.ui.updateHUD(game.state);
    syncToggleStates();
  };

  const ensureInRun = () => {
    if (game.state.phase === PHASE.MENU || game.state.phase === PHASE.GAMEOVER) {
      game.startNewRun(false);
    }
  };

  // --- 1. Gold & Shop ---
  const gShop = document.createElement('div');
  gShop.className = 'dev-group';
  gShop.innerHTML = `<div class="dev-title">Gold &amp; Shop</div>`;
  const rShop = document.createElement('div');
  rShop.className = 'dev-row';

  const btnGold = document.createElement('button');
  btnGold.type = 'button';
  btnGold.className = 'dev-btn';
  btnGold.textContent = '+5.000 Gold';
  btnGold.addEventListener('click', () => {
    game.state.meta.gold += 5000;
    game.state.saveMeta();
    refreshUI();
  });

  const btnTactics = document.createElement('button');
  btnTactics.type = 'button';
  btnTactics.className = 'dev-btn';
  btnTactics.textContent = 'Alle Taktiken';
  btnTactics.addEventListener('click', () => {
    for (const t of TACTICAL_UNLOCKS) {
      game.state.meta.tactics[t.id] = true;
    }
    game.state.saveMeta();
    refreshUI();
  });

  const btnBestiary = document.createElement('button');
  btnBestiary.type = 'button';
  btnBestiary.className = 'dev-btn';
  btnBestiary.textContent = 'Bestiarium 20/20';
  btnBestiary.addEventListener('click', () => {
    game.state.bestiary.unlockAll();
    refreshUI();
  });

  const btnResetSave = document.createElement('button');
  btnResetSave.type = 'button';
  btnResetSave.className = 'dev-btn is-danger';
  btnResetSave.textContent = 'Save Reset';
  btnResetSave.addEventListener('click', () => {
    window.localStorage.removeItem('strich_verteidigung_save_v1');
    window.localStorage.removeItem('strich_verteidigung_run_v1');
    window.localStorage.removeItem('strich_verteidigung_bestiary_v1');
    window.location.reload();
  });

  rShop.append(btnGold, btnTactics, btnBestiary, btnResetSave);
  gShop.appendChild(rShop);

  // --- 2. Welle & Kampf ---
  const gWave = document.createElement('div');
  gWave.className = 'dev-group';
  gWave.innerHTML = `<div class="dev-title">Welle &amp; Kampf</div>`;

  const rJump = document.createElement('div');
  rJump.className = 'dev-row';
  const waveInput = document.createElement('input');
  waveInput.type = 'number';
  waveInput.min = '1';
  waveInput.value = String(game.state.run.wave || 1);
  waveInput.className = 'dev-input';
  const btnJump = document.createElement('button');
  btnJump.type = 'button';
  btnJump.className = 'dev-btn';
  btnJump.textContent = 'Zu Welle';
  btnJump.addEventListener('click', () => {
    const w = Math.max(1, parseInt(waveInput.value, 10) || 1);
    ensureInRun();
    game.state.run.wave = w;
    game.enterBuildPhase(null, null);
    syncToggleStates();
  });
  rJump.append(waveInput, btnJump);

  const rCombat = document.createElement('div');
  rCombat.className = 'dev-row';

  const btnWin = document.createElement('button');
  btnWin.type = 'button';
  btnWin.className = 'dev-btn';
  btnWin.textContent = 'Welle gewinnen';
  btnWin.addEventListener('click', () => {
    ensureInRun();
    if (game.waveConfig?.isBossWave) {
      game.lastWaveBossSlainByCombat = true;
    }
    game.handleWaveCleared();
    syncToggleStates();
  });

  const btnHeal = document.createElement('button');
  btnHeal.type = 'button';
  btnHeal.className = 'dev-btn';
  btnHeal.textContent = '+50 Herz-HP';
  btnHeal.addEventListener('click', () => {
    ensureInRun();
    game.state.run.maxHeartHp += 50;
    game.state.run.heartHp = game.state.run.maxHeartHp;
    game.state.refillAllInk();
    refreshUI();
  });

  rCombat.append(btnWin, btnHeal);
  gWave.append(rJump, rCombat);

  // --- 3. 7 Bosse (1-Klick) ---
  const gBoss = document.createElement('div');
  gBoss.className = 'dev-group';
  gBoss.innerHTML = `<div class="dev-title">Boss testen</div>`;
  const rBoss = document.createElement('div');
  rBoss.className = 'dev-row';

  const bossSelect = document.createElement('select');
  bossSelect.className = 'dev-select';
  for (const b of Object.values(BOSS_TYPES)) {
    const opt = document.createElement('option');
    opt.value = b.id;
    opt.textContent = b.label;
    bossSelect.appendChild(opt);
  }

  const btnBoss = document.createElement('button');
  btnBoss.type = 'button';
  btnBoss.className = 'dev-btn';
  btnBoss.textContent = 'Start';
  btnBoss.addEventListener('click', () => {
    const bossId = bossSelect.value;
    ensureInRun();
    game.state.run.wave = bossId === 'koloss' ? 10 : 20;
    waveInput.value = String(game.state.run.wave);
    game.enterBuildPhase(null, bossId);
    syncToggleStates();
  });

  rBoss.append(bossSelect, btnBoss);
  gBoss.appendChild(rBoss);

  // --- 4. Wellen-Events (1-Klick) ---
  const gEvent = document.createElement('div');
  gEvent.className = 'dev-group';
  gEvent.innerHTML = `<div class="dev-title">Wellen-Event</div>`;
  const rEvent = document.createElement('div');
  rEvent.className = 'dev-row';

  for (const ev of Object.values(WAVE_EVENTS)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dev-btn';
    btn.textContent = ev.label;
    btn.addEventListener('click', () => {
      ensureInRun();
      if (game.state.run.wave % 10 === 0) {
        game.state.run.wave += 1;
      }
      if (ev.id === 'wall_legacy') {
        // Ensure there is a wall snapshot to inherit (current walls or a sample wall)
        if (!game.grid.hasSolidWalls()) {
          game.grid.paintStroke(80, 320, 280, 320, game.state.wallHp, 400, 2, 'standard');
        }
        game.prevWaveWallSnapshot = game.grid.captureWallSnapshot();
      }
      game.enterBuildPhase(ev.id, null);
      syncToggleStates();
    });
    rEvent.appendChild(btn);
  }
  gEvent.appendChild(rEvent);

  // --- 5. Elemente & Duo-Upgrades ---
  const gElem = document.createElement('div');
  gElem.className = 'dev-group';
  gElem.innerHTML = `<div class="dev-title">Element-Slots (max 4) &amp; Duos</div>`;
  const rElem = document.createElement('div');
  rElem.className = 'dev-row';
  const strokeButtons = new Map();

  for (const key of SPECIAL_STROKES) {
    const def = WALL_TYPES[key];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dev-btn';
    btn.textContent = def.label;
    btn.addEventListener('click', () => {
      ensureInRun();
      const slots = game.state.run.unlockedSlots;
      const idx = slots.indexOf(key);
      if (idx !== -1) {
        slots.splice(idx, 1);
        if (game.state.run.selectedWallType === key) {
          game.state.run.selectedWallType = 'standard';
        }
      } else {
        if (slots.length >= 4) {
          // Replace oldest special slot (index 1, keeping 'standard' at 0)
          slots.splice(1, 1);
        }
        slots.push(key);
        game.state.run.selectedWallType = key;
      }
      game.state.refillAllInk();
      refreshUI();
    });
    strokeButtons.set(key, btn);
    rElem.appendChild(btn);
  }

  const rDuos = document.createElement('div');
  rDuos.className = 'dev-row';
  const duoDefs = [
    { prop: 'hasNapalm', label: 'Napalm' },
    { prop: 'hasAcidBlast', label: 'Ätz-Expl.' },
    { prop: 'hasHighVoltage', label: 'Hochsp.' },
  ];
  const duoButtons = new Map();

  for (const d of duoDefs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dev-btn';
    btn.textContent = d.label;
    btn.addEventListener('click', () => {
      ensureInRun();
      game.state.run[d.prop] = !game.state.run[d.prop];
      syncToggleStates();
    });
    duoButtons.set(d.prop, btn);
    rDuos.appendChild(btn);
  }
  gElem.append(rElem, rDuos);

  // --- 6. Gier-Flüche ---
  const gCurse = document.createElement('div');
  gCurse.className = 'dev-group';
  gCurse.innerHTML = `<div class="dev-title">Gier-Flüche</div>`;
  const rCurse = document.createElement('div');
  rCurse.className = 'dev-row';
  const curseButtons = new Map();

  for (const c of GREED_CURSES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dev-btn';
    btn.textContent = c.shortLabel;
    btn.addEventListener('click', () => {
      ensureInRun();
      const list = game.state.run.activeCurses;
      const idx = list.indexOf(c.id);
      if (idx !== -1) {
        list.splice(idx, 1);
        if (c.id === 'ruler_only') game.state.run.wallHpMultiplier /= 1.3;
      } else {
        list.push(c.id);
        if (c.id === 'ruler_only') game.state.run.wallHpMultiplier *= 1.3;
      }
      refreshUI();
    });
    curseButtons.set(c.id, btn);
    rCurse.appendChild(btn);
  }

  const btnOpenCurse = document.createElement('button');
  btnOpenCurse.type = 'button';
  btnOpenCurse.className = 'dev-btn';
  btnOpenCurse.textContent = 'Fluch-Overlay zeigen';
  btnOpenCurse.addEventListener('click', () => {
    ensureInRun();
    const c = game.state.rollCurseOffer() || GREED_CURSES[0];
    game.state.run.offeredCurse = c;
    game.state.phase = PHASE.CURSE;
    refreshUI();
  });

  gCurse.append(rCurse, btnOpenCurse);

  const footer = document.createElement('div');
  footer.className = 'dev-status';
  footer.textContent = 'Aktiv über ?dev=1 · Zum Entfernen js/debug.js löschen.';

  drawer.append(gShop, gWave, gBoss, gEvent, gElem, gCurse, footer);
  root.append(toggleBtn, drawer);
  document.body.appendChild(root);

  function syncToggleStates() {
    waveInput.value = String(game.state.run.wave || 1);
    for (const [key, btn] of strokeButtons.entries()) {
      btn.classList.toggle('is-on', game.state.run.unlockedSlots.includes(key));
    }
    for (const [prop, btn] of duoButtons.entries()) {
      btn.classList.toggle('is-on', Boolean(game.state.run[prop]));
    }
    for (const [cid, btn] of curseButtons.entries()) {
      btn.classList.toggle('is-on', game.state.hasCurse(cid));
    }
  }

  syncToggleStates();
}
