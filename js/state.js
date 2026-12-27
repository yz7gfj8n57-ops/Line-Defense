import {
  BASE_STATS,
  PERMANENT_UPGRADES,
  RUN_UPGRADES,
  WALL_TYPES,
  WAVE_EVENTS,
  getPermanentUpgradeCost,
} from './config.js';

const STORAGE_KEY = 'strich_verteidigung_save_v1';

export const PHASE = {
  MENU: 'menu',
  BUILD: 'build',
  WAVE: 'wave',
  UPGRADE: 'upgrade',
  GAMEOVER: 'gameover',
};

function loadMeta() {
  const fallback = {
    gold: 0,
    bestWave: 0,
    upgrades: {
      startInk: 0,
      baseWallHp: 0,
      baseHeartHp: 0,
    },
  };

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      gold: Number.isFinite(parsed.gold) ? Math.max(0, Math.floor(parsed.gold)) : 0,
      bestWave: Number.isFinite(parsed.bestWave) ? Math.max(0, Math.floor(parsed.bestWave)) : 0,
      upgrades: {
        startInk: Math.max(0, Math.floor(parsed.upgrades?.startInk || 0)),
        baseWallHp: Math.max(0, Math.floor(parsed.upgrades?.baseWallHp || 0)),
        baseHeartHp: Math.max(0, Math.floor(parsed.upgrades?.baseHeartHp || 0)),
      },
    };
  } catch {
    return fallback;
  }
}

export class GameState {
  constructor() {
    this.meta = loadMeta();
    this.phase = PHASE.MENU;
    this.run = this.createFreshRun();
    this.lastWaveGoldEarned = 0;
    this.lastSparfuchsBonus = 0;
    this.offeredUpgrades = [];
  }

  saveMeta() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.meta));
    } catch {
      // Ignore storage quota or private-mode failures
    }
  }

  getPermanentBonus(id) {
    const def = PERMANENT_UPGRADES.find((u) => u.id === id);
    if (!def) return 0;
    return (this.meta.upgrades[id] || 0) * def.perLevel;
  }

  buyPermanentUpgrade(id) {
    const def = PERMANENT_UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    const lvl = this.meta.upgrades[id] || 0;
    if (lvl >= def.maxLevel) return false;
    const cost = getPermanentUpgradeCost(def, lvl);
    if (this.meta.gold < cost) return false;

    this.meta.gold -= cost;
    this.meta.upgrades[id] = lvl + 1;
    this.saveMeta();
    return true;
  }

  /**
   * True Roguelike fresh run state: resets Wave to 1, clears all Run upgrades & unlocked
   * element strokes, preserving ONLY persistent Gold & permanent Menu upgrades.
   */
  createFreshRun() {
    const maxHeartHp = BASE_STATS.heartHp + this.getPermanentBonus('baseHeartHp');
    const baseStandardInk = BASE_STATS.ink + this.getPermanentBonus('startInk');
    const baseWallHp = BASE_STATS.wallHp + this.getPermanentBonus('baseWallHp');

    const run = {
      wave: 1,
      heartHp: maxHeartHp,
      maxHeartHp,
      heartShield: 0,
      baseStandardInk,
      baseWallHp,
      wallHpMultiplier: 1,
      standardBrushBonus: 0,
      thornLevel: 0,
      sparfuchsLevel: 0,
      inkShieldLevel: 0,
      pendingSparfuchsGold: 0,
      unlockedSlots: ['standard'],
      selectedWallType: 'standard',
      tankMultByType: {
        standard: 1,
        oil: 1,
        fire: 1,
        acid: 1,
      },
      inkByType: {
        standard: baseStandardInk,
        oil: WALL_TYPES.oil.baseTank,
        fire: WALL_TYPES.fire.baseTank,
        acid: WALL_TYPES.acid.baseTank,
      },
      runGold: 0,
      heartHitFlash: 0,
      heartShake: 0,
      currentEventId: null,
      lastEventId: null,
      wavesSinceEvent: 0,
    };

    return run;
  }

  getMaxInk(typeKey = this.run.selectedWallType) {
    const mult = this.run.tankMultByType[typeKey] || 1;
    if (typeKey === 'standard') {
      return Math.round(this.run.baseStandardInk * mult);
    }
    const def = WALL_TYPES[typeKey] || WALL_TYPES.standard;
    return Math.round((def.baseTank || 200) * mult);
  }

  getCurrentInk(typeKey = this.run.selectedWallType) {
    return this.run.inkByType[typeKey] ?? 0;
  }

  spendInk(typeKey, amount) {
    const cur = this.getCurrentInk(typeKey);
    const next = Math.max(0, cur - amount);
    this.run.inkByType[typeKey] = next <= 0.1 ? 0 : next;
  }

  getBrushDiameter(typeKey = this.run.selectedWallType) {
    const def = WALL_TYPES[typeKey] || WALL_TYPES.standard;
    if (typeKey === 'standard') {
      return def.diameterCells + this.run.standardBrushBonus;
    }
    return def.diameterCells;
  }

  // Backward-compatible getters for renderer ink bar
  get maxInk() {
    return this.getMaxInk(this.run.selectedWallType);
  }

  get currentInk() {
    return this.getCurrentInk(this.run.selectedWallType);
  }

  get wallHp() {
    return Math.max(2, Math.round(this.run.baseWallHp * this.run.wallHpMultiplier));
  }

  selectWallType(typeKey) {
    if (!this.run.unlockedSlots.includes(typeKey)) return false;
    this.run.selectedWallType = typeKey;
    return true;
  }

  refillAllInk() {
    for (const key of Object.keys(WALL_TYPES)) {
      this.run.inkByType[key] = this.getMaxInk(key);
    }
  }

  /**
   * Average fraction (0..1) of unused ink across all currently unlocked stroke slots.
   */
  getUnusedInkRatio() {
    const slots = this.run.unlockedSlots;
    if (slots.length === 0) return 0;
    let sum = 0;
    for (const key of slots) {
      const max = Math.max(1, this.getMaxInk(key));
      sum += Math.max(0, Math.min(1, this.getCurrentInk(key) / max));
    }
    return sum / slots.length;
  }

  /**
   * Computes Sparfuchs (pending bonus gold on wave clear) & Tinten-Schild (wave shield)
   * based on unused ink left at the end of Build Phase.
   */
  applyUnusedInkBonuses() {
    const unusedRatio = this.getUnusedInkRatio();

    if (this.run.sparfuchsLevel > 0 && unusedRatio > 0.05) {
      const basePool = 10 + this.run.wave * 2;
      this.run.pendingSparfuchsGold = Math.max(
        1,
        Math.round(unusedRatio * basePool * this.run.sparfuchsLevel)
      );
    } else {
      this.run.pendingSparfuchsGold = 0;
    }

    if (this.run.inkShieldLevel > 0 && unusedRatio > 0.05) {
      this.run.heartShield = Math.max(
        1,
        Math.round(unusedRatio * (5 + this.run.inkShieldLevel * 4))
      );
    } else {
      this.run.heartShield = 0;
    }
  }

  /**
   * Applies damage to the Heart, absorbing with temporary Ink Shield first.
   */
  damageHeart(amount) {
    let remaining = amount;
    if (this.run.heartShield > 0) {
      const absorbed = Math.min(this.run.heartShield, remaining);
      this.run.heartShield -= absorbed;
      remaining -= absorbed;
    }
    if (remaining > 0) {
      this.run.heartHp = Math.max(0, this.run.heartHp - remaining);
    }
    this.run.heartHitFlash = 1;
    this.run.heartShake = 1;
  }

  /**
   * Occasionally rolls a dynamic wave modifier starting at Wave 4 (~every 2–3 waves,
   * never on Boss waves, never repeating the same modifier back-to-back).
   */
  rollWaveEvent() {
    const w = this.run.wave;
    const isBossWave = w % 10 === 0;
    if (w < 4 || isBossWave) {
      this.run.currentEventId = null;
      this.run.wavesSinceEvent += 1;
      return null;
    }

    const shouldTrigger =
      w === 4 ||
      this.run.wavesSinceEvent >= 3 ||
      (this.run.wavesSinceEvent >= 2 && Math.random() < 0.55);

    if (!shouldTrigger) {
      this.run.currentEventId = null;
      this.run.wavesSinceEvent += 1;
      return null;
    }

    const keys = Object.keys(WAVE_EVENTS);
    const candidates = keys.filter((k) => k !== this.run.lastEventId);
    const pool = candidates.length > 0 ? candidates : keys;
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    this.run.currentEventId = chosen;
    this.run.lastEventId = chosen;
    this.run.wavesSinceEvent = 0;
    return chosen;
  }

  startNewRun() {
    this.run = this.createFreshRun();
    this.lastWaveGoldEarned = 0;
    this.lastSparfuchsBonus = 0;
    this.offeredUpgrades = [];
    this.phase = PHASE.BUILD;
  }

  awardWaveGold(baseGold) {
    const sparfuchsBonus = this.run.pendingSparfuchsGold || 0;
    this.run.pendingSparfuchsGold = 0;
    this.run.heartShield = 0;

    const totalEarned = baseGold + sparfuchsBonus;
    this.lastWaveGoldEarned = totalEarned;
    this.lastSparfuchsBonus = sparfuchsBonus;
    this.run.runGold += totalEarned;
    this.meta.gold += totalEarned;

    if (this.run.wave > this.meta.bestWave) {
      this.meta.bestWave = this.run.wave;
    }
    this.saveMeta();
    return totalEarned;
  }

  /**
   * Rolls 2 distinct dynamic Run Upgrades. Guarantees an Element Unlock offer early
   * in the run so players quickly unlock elemental synergies.
   */
  rollRunUpgrades(count = 2) {
    const eligible = RUN_UPGRADES.filter((u) => !u.canOffer || u.canOffer(this.run));
    const unlocks = eligible.filter((u) => u.category === 'unlock');
    const others = eligible.filter((u) => u.category !== 'unlock');
    const picked = [];

    // Early waves (1–3): guarantee at least one new Element Stroke choice if < 2 unlocked
    if (
      this.run.wave <= 3 &&
      this.run.unlockedSlots.length < 2 &&
      unlocks.length > 0
    ) {
      const idx = Math.floor(Math.random() * unlocks.length);
      picked.push(unlocks.splice(idx, 1)[0]);
    }

    const combinedPool = [...unlocks, ...others];
    while (picked.length < count && combinedPool.length > 0) {
      const idx = Math.floor(Math.random() * combinedPool.length);
      picked.push(combinedPool.splice(idx, 1)[0]);
    }

    this.offeredUpgrades = picked;
    return picked;
  }

  applyRunUpgrade(upgradeId) {
    const upgrade = this.offeredUpgrades.find((u) => u.id === upgradeId);
    if (!upgrade) return false;
    upgrade.apply(this.run);
    this.offeredUpgrades = [];
    this.run.wave += 1;
    this.refillAllInk();
    this.phase = PHASE.BUILD;
    return true;
  }
}
