import {
  BASE_STATS,
  PERMANENT_UPGRADES,
  TACTICAL_UNLOCKS,
  RUN_UPGRADES,
  WALL_TYPES,
  WAVE_EVENTS,
  BOSS_TYPES,
  ROTATION_BOSS_IDS,
  GREED_CURSES,
  RANDOM_START_ELEMENTS,
  getPermanentUpgradeCost,
  getRarityWeights,
} from './config.js';

const STORAGE_KEY = 'strich_verteidigung_save_v1';

export const PHASE = {
  LANG: 'lang',
  MENU: 'menu',
  SHOP: 'shop',
  SETTINGS: 'settings',
  BUILD: 'build',
  WAVE: 'wave',
  UPGRADE: 'upgrade',
  CURSE: 'curse',
  GAMEOVER: 'gameover',
};

function createDefaultMeta() {
  return {
    gold: 0,
    bestWave: 0,
    upgrades: {
      startInk: 0,
      baseWallHp: 0,
      baseHeartHp: 0,
      elementDamage: 0,
      goldMultiplier: 0,
      luck: 0,
    },
    tactics: {
      reroll: false,
      ban: false,
      threeCards: false,
      startElement: false,
    },
  };
}

function loadMeta() {
  const fallback = createDefaultMeta();

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);

    const upgrades = {};
    for (const def of PERMANENT_UPGRADES) {
      const val = Math.floor(parsed.upgrades?.[def.id] || 0);
      upgrades[def.id] = Math.max(0, Math.min(def.maxLevel, Number.isFinite(val) ? val : 0));
    }

    const tactics = {};
    for (const def of TACTICAL_UNLOCKS) {
      tactics[def.id] = Boolean(parsed.tactics?.[def.id]);
    }

    return {
      gold: Number.isFinite(parsed.gold) ? Math.max(0, Math.floor(parsed.gold)) : 0,
      bestWave: Number.isFinite(parsed.bestWave) ? Math.max(0, Math.floor(parsed.bestWave)) : 0,
      upgrades,
      tactics,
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

  hasTactic(id) {
    return Boolean(this.meta.tactics?.[id]);
  }

  hasCurse(id) {
    return Boolean(this.run?.activeCurses?.includes(id));
  }

  getElementDamageMultiplier() {
    const base = 1 + this.getPermanentBonus('elementDamage');
    return base * (this.hasCurse('glass_cannon') ? 1.4 : 1);
  }

  getGoldMultiplier() {
    const base = 1 + this.getPermanentBonus('goldMultiplier');
    return base * (this.hasCurse('ink_dropouts') ? 1.5 : 1);
  }

  getLuckLevel() {
    return this.meta.upgrades.luck || 0;
  }

  getUpgradeOfferCount() {
    return this.hasTactic('threeCards') ? 3 : 2;
  }

  /**
   * Mogul Run-Upgrade + Glaskanone Curse (+40 % damage for all walls & elements).
   */
  getWallDamageMultiplier() {
    const lvl = this.run.mogulLevel || 0;
    let mult = 1;
    if (lvl > 0 && this.run.runGold > 0) {
      const bonus = (this.run.runGold / 15) * 0.01 * lvl;
      mult = 1 + Math.min(2.5, bonus);
    }
    if (this.hasCurse('glass_cannon')) {
      mult *= 1.4;
    }
    return mult;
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

  buyTacticalUnlock(id) {
    const def = TACTICAL_UNLOCKS.find((t) => t.id === id);
    if (!def) return false;
    if (this.meta.tactics[id]) return false;
    if (this.meta.gold < def.cost) return false;

    this.meta.gold -= def.cost;
    this.meta.tactics[id] = true;
    this.saveMeta();
    return true;
  }

  /**
   * True Roguelike fresh run state: resets Wave to 1, clears all Run upgrades, bans &
   * unlocked element strokes, preserving ONLY persistent Gold & permanent Menu upgrades.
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
      mogulLevel: 0,
      hasNapalm: false,
      hasAcidBlast: false,
      hasHighVoltage: false,
      startElementAssigned: null,
      pendingSparfuchsGold: 0,
      unlockedSlots: ['standard'],
      selectedWallType: 'standard',
      tankMultByType: {
        standard: 1,
        oil: 1,
        fire: 1,
        acid: 1,
        poison: 1,
        lightning: 1,
        steel: 1,
      },
      inkByType: {
        standard: baseStandardInk,
        oil: WALL_TYPES.oil.baseTank,
        fire: WALL_TYPES.fire.baseTank,
        acid: WALL_TYPES.acid.baseTank,
        poison: WALL_TYPES.poison.baseTank,
        lightning: WALL_TYPES.lightning.baseTank,
        steel: WALL_TYPES.steel.baseTank,
      },
      bannedUpgradeIds: [],
      banUsedThisRun: false,
      rerollUsedThisWave: false,
      activeCurses: [],
      offeredCurse: null,
      lastBossId: null,
      seenRotationBosses: [],
      currentBossId: null,
      currentWaveInkMult: 1,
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
    const waveMult = this.run.currentWaveInkMult || 1;
    if (typeKey === 'steel') {
      return Math.round(WALL_TYPES.steel.baseTank * waveMult);
    }
    const mult = this.run.tankMultByType[typeKey] || 1;
    if (typeKey === 'standard') {
      return Math.round(this.run.baseStandardInk * mult * waveMult);
    }
    const def = WALL_TYPES[typeKey] || WALL_TYPES.standard;
    return Math.round((def.baseTank || 200) * mult * waveMult);
  }

  getCurrentInk(typeKey = this.run.selectedWallType) {
    return this.run.inkByType[typeKey] ?? 0;
  }

  spendInk(typeKey, amount) {
    const cur = this.getCurrentInk(typeKey);
    const next = Math.max(0, cur - amount);
    this.run.inkByType[typeKey] = next <= 0.1 ? 0 : next;
  }

  refundInk(typeKey, amount) {
    const cur = this.getCurrentInk(typeKey);
    const max = this.getMaxInk(typeKey);
    this.run.inkByType[typeKey] = Math.min(max, cur + amount);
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

  assignRandomStartElement() {
    const pool = RANDOM_START_ELEMENTS.filter(
      (k) => WALL_TYPES[k] && !this.run.unlockedSlots.includes(k)
    );
    if (pool.length === 0) return null;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    this.run.unlockedSlots.push(chosen);
    this.run.startElementAssigned = chosen;
    this.run.selectedWallType = 'standard';
    this.refillAllInk();
    return chosen;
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
   * Glaskanone Greed Curse doubles incoming Heart damage!
   */
  damageHeart(amount) {
    let remaining = this.hasCurse('glass_cannon') ? amount * 2 : amount;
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
   * Selects Boss for Boss waves: Wave 10 is ALWAYS Der Koloss; Wave 20, 30, ...
   * randomly rotates through the other 6 bosses without direct repetition.
   */
  selectBossForWave(waveNumber, forcedBossId = null) {
    if (waveNumber % 10 !== 0) {
      this.run.currentBossId = null;
      return null;
    }
    if (forcedBossId && BOSS_TYPES[forcedBossId]) {
      this.run.currentBossId = forcedBossId;
      return forcedBossId;
    }
    if (waveNumber === 10) {
      this.run.currentBossId = 'koloss';
      this.run.lastBossId = 'koloss';
      return 'koloss';
    }

    let pool = ROTATION_BOSS_IDS.filter(
      (id) => id !== this.run.lastBossId && !this.run.seenRotationBosses.includes(id)
    );
    if (pool.length === 0) {
      this.run.seenRotationBosses = [];
      pool = ROTATION_BOSS_IDS.filter((id) => id !== this.run.lastBossId);
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    this.run.currentBossId = chosen;
    this.run.lastBossId = chosen;
    this.run.seenRotationBosses.push(chosen);
    return chosen;
  }

  /**
   * Occasionally rolls a dynamic wave modifier starting at Wave 4 (~every 2–3 waves,
   * never on Boss waves, never repeating the same modifier back-to-back).
   * Mauer-Erbe is only eligible when intact solid walls exist from the previous wave.
   */
  rollWaveEvent(hasInheritedWalls = false) {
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

    const keys = Object.keys(WAVE_EVENTS).filter((k) => {
      if (k === 'wall_legacy' && !hasInheritedWalls) return false;
      return true;
    });
    const candidates = keys.filter((k) => k !== this.run.lastEventId);
    const pool = candidates.length > 0 ? candidates : keys;
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    this.run.currentEventId = chosen;
    this.run.lastEventId = chosen;
    this.run.wavesSinceEvent = 0;
    return chosen;
  }

  /**
   * Greed Curse occurs every 6 waves starting after Wave 5 (W5, W11, W17, W23, ...),
   * replacing the normal Run-Upgrade overlay.
   */
  isCurseWave(waveNumber = this.run.wave) {
    return waveNumber >= 5 && (waveNumber - 5) % 6 === 0;
  }

  rollCurseOffer(forcedCurseId = null) {
    if (forcedCurseId) {
      const forced = GREED_CURSES.find(
        (c) => c.id === forcedCurseId && !this.hasCurse(c.id)
      );
      if (forced) {
        this.run.offeredCurse = forced;
        return forced;
      }
    }
    const available = GREED_CURSES.filter((c) => !this.hasCurse(c.id));
    if (available.length === 0) {
      this.run.offeredCurse = null;
      return null;
    }
    const chosen = available[Math.floor(Math.random() * available.length)];
    this.run.offeredCurse = chosen;
    return chosen;
  }

  acceptCurse() {
    const curse = this.run.offeredCurse;
    if (!curse) return false;
    if (!this.run.activeCurses.includes(curse.id)) {
      this.run.activeCurses.push(curse.id);
      if (curse.id === 'ruler_only') {
        this.run.wallHpMultiplier *= 1.3;
      }
    }
    this.run.offeredCurse = null;
    this.run.wave += 1;
    this.refillAllInk();
    this.phase = PHASE.BUILD;
    return true;
  }

  skipCurse() {
    this.run.offeredCurse = null;
    this.run.wave += 1;
    this.refillAllInk();
    this.phase = PHASE.BUILD;
    return true;
  }

  startNewRun() {
    this.run = this.createFreshRun();
    this.lastWaveGoldEarned = 0;
    this.lastSparfuchsBonus = 0;
    this.offeredUpgrades = [];
    this.phase = PHASE.BUILD;
  }

  awardWaveGold(baseGold) {
    const goldMult = this.getGoldMultiplier();
    const scaledBase = Math.round(baseGold * goldMult);
    const rawSparfuchs = this.run.pendingSparfuchsGold || 0;
    const sparfuchsBonus = rawSparfuchs > 0 ? Math.max(1, Math.round(rawSparfuchs * goldMult)) : 0;

    this.run.pendingSparfuchsGold = 0;
    this.run.heartShield = 0;

    const totalEarned = scaledBase + sparfuchsBonus;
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

  getEligibleRunUpgrades(excludeIds = []) {
    const excluded = new Set([...this.run.bannedUpgradeIds, ...excludeIds]);
    return RUN_UPGRADES.filter(
      (u) => !excluded.has(u.id) && (!u.canOffer || u.canOffer(this.run))
    );
  }

  /**
   * Draws a single upgrade from `pool` weighted by its rarity tier and player's Luck level.
   * Removes and returns the picked upgrade from `pool`.
   */
  pickWeightedByRarity(pool) {
    if (pool.length === 0) return null;

    const weights = getRarityWeights(this.getLuckLevel());
    const buckets = { common: [], rare: [], epic: [] };
    for (let i = 0; i < pool.length; i++) {
      const r = pool[i].rarity || 'common';
      if (buckets[r]) {
        buckets[r].push(pool[i]);
      } else {
        buckets.common.push(pool[i]);
      }
    }

    const availableTiers = Object.entries(buckets).filter(([, list]) => list.length > 0);
    let totalWeight = 0;
    for (const [tier] of availableTiers) {
      totalWeight += weights[tier] || 10;
    }

    let roll = Math.random() * totalWeight;
    let chosenTier = availableTiers[availableTiers.length - 1][0];
    for (const [tier] of availableTiers) {
      roll -= weights[tier] || 10;
      if (roll <= 0) {
        chosenTier = tier;
        break;
      }
    }

    const list = buckets[chosenTier];
    const picked = list[Math.floor(Math.random() * list.length)];
    const poolIdx = pool.indexOf(picked);
    if (poolIdx !== -1) {
      pool.splice(poolIdx, 1);
    }
    return picked;
  }

  /**
   * Rolls 2 (or 3 with tactical unlock) distinct rarity-weighted Run Upgrades.
   * Guarantees an Element Unlock offer early in the run if < 2 slots unlocked.
   */
  rollRunUpgrades(count = this.getUpgradeOfferCount(), excludeIds = [], resetReroll = true) {
    if (resetReroll) {
      this.run.rerollUsedThisWave = false;
    }

    let eligible = this.getEligibleRunUpgrades(excludeIds);
    // If excluding previous cards leaves too few options (e.g. during Reroll), top up from full pool
    if (eligible.length < count && excludeIds.length > 0) {
      const fallbackPool = this.getEligibleRunUpgrades([]);
      const existingIds = new Set(eligible.map((u) => u.id));
      for (const u of fallbackPool) {
        if (!existingIds.has(u.id)) {
          eligible.push(u);
        }
      }
    }

    const picked = [];
    const pool = [...eligible];

    // Early waves (1–3): guarantee at least one new Element Stroke choice if < 2 unlocked
    if (this.run.wave <= 3 && this.run.unlockedSlots.length < 2) {
      const unlocks = pool.filter((u) => u.category === 'unlock');
      if (unlocks.length > 0) {
        const chosenUnlock = unlocks[Math.floor(Math.random() * unlocks.length)];
        picked.push(chosenUnlock);
        const idx = pool.indexOf(chosenUnlock);
        if (idx !== -1) pool.splice(idx, 1);
      }
    }

    while (picked.length < count && pool.length > 0) {
      const next = this.pickWeightedByRarity(pool);
      if (!next) break;
      picked.push(next);
    }

    this.offeredUpgrades = picked;
    return picked;
  }

  canReroll() {
    return this.hasTactic('reroll') && !this.run.rerollUsedThisWave;
  }

  rerollRunUpgrades() {
    if (!this.canReroll()) return false;
    const prevIds = this.offeredUpgrades.map((u) => u.id);
    this.run.rerollUsedThisWave = true;
    this.rollRunUpgrades(this.getUpgradeOfferCount(), prevIds, false);
    return true;
  }

  canBan() {
    return this.hasTactic('ban') && !this.run.banUsedThisRun;
  }

  banRunUpgrade(upgradeId) {
    if (!this.canBan()) return false;
    const slotIdx = this.offeredUpgrades.findIndex((u) => u.id === upgradeId);
    if (slotIdx === -1) return false;

    if (!this.run.bannedUpgradeIds.includes(upgradeId)) {
      this.run.bannedUpgradeIds.push(upgradeId);
    }
    this.run.banUsedThisRun = true;

    const currentIds = this.offeredUpgrades.map((u) => u.id);
    const replacementPool = this.getEligibleRunUpgrades(currentIds);
    const replacement = this.pickWeightedByRarity(replacementPool);

    if (replacement) {
      this.offeredUpgrades[slotIdx] = replacement;
    } else {
      this.offeredUpgrades.splice(slotIdx, 1);
    }
    return true;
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

  skipRunUpgrade() {
    this.offeredUpgrades = [];
    this.run.wave += 1;
    this.refillAllInk();
    this.phase = PHASE.BUILD;
    return true;
  }
}
