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
  SCRATCH_TICKETS,
  getPermanentUpgradeCost,
  getScratchTicketCost,
  getRarityWeights,
} from './config.js';
import { CARD_CONFIG, CardCollection, getCardById, computeActiveSets } from './cards.js';
import { BestiaryTracker } from './bestiary.js';

const STORAGE_KEY = 'strich_verteidigung_save_v1';
const RUN_SAVE_KEY = 'strich_verteidigung_run_v1';

export const PHASE = {
  LANG: 'lang',
  MENU: 'menu',
  ALBUM: 'album',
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
    this.collection = new CardCollection();
    this.bestiary = new BestiaryTracker();
    this.phase = PHASE.MENU;
    this.run = this.createFreshRun();
    this.lastWaveGoldEarned = 0;
    this.lastSparfuchsBonus = 0;
    this.lastInterestBonus = 0;
    this.lastNewlyActivatedSets = [];
    this.offeredUpgrades = [];
  }

  saveMeta() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.meta));
    } catch {
      // Ignore storage quota or private-mode failures
    }
  }

  /**
   * Auto-saves the current run at the start of Build Phase so Mobile tab reloads never wipe progress.
   */
  saveActiveRun(inheritedWallsSerialized = null) {
    if (!this.run || this.run.heartHp <= 0) return;
    try {
      const payload = {
        v: 1,
        run: this.run,
        inheritedWalls: inheritedWallsSerialized || null,
      };
      window.localStorage.setItem(RUN_SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / private-mode failures
    }
  }

  loadSavedRunPayload() {
    try {
      const raw = window.localStorage.getItem(RUN_SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.run || typeof parsed.run !== 'object') return null;
      if (!Number.isFinite(parsed.run.wave) || parsed.run.wave < 1) return null;
      if (!Number.isFinite(parsed.run.heartHp) || parsed.run.heartHp <= 0) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  getSavedRunInfo() {
    const payload = this.loadSavedRunPayload();
    if (!payload) return null;
    return { wave: Math.max(1, Math.floor(payload.run.wave)) };
  }

  restoreSavedRun() {
    const payload = this.loadSavedRunPayload();
    if (!payload) return null;

    const fresh = this.createFreshRun();
    const saved = payload.run;
    this.run = {
      ...fresh,
      ...saved,
      tankMultByType: { ...fresh.tankMultByType, ...(saved.tankMultByType || {}) },
      inkByType: { ...fresh.inkByType, ...(saved.inkByType || {}) },
      inkSpentByType: { ...fresh.inkSpentByType, ...(saved.inkSpentByType || {}) },
      totalKills: Number.isFinite(saved.totalKills) ? saved.totalKills : 0,
      unlockedSlots: Array.isArray(saved.unlockedSlots) && saved.unlockedSlots.length > 0
        ? saved.unlockedSlots.filter((k) => Boolean(WALL_TYPES[k]))
        : ['standard'],
      activeCurses: Array.isArray(saved.activeCurses) ? [...saved.activeCurses] : [],
      bannedUpgradeIds: Array.isArray(saved.bannedUpgradeIds) ? [...saved.bannedUpgradeIds] : [],
      collectedCardIds: Array.isArray(saved.collectedCardIds) ? [...saved.collectedCardIds] : [],
      seenRotationBosses: Array.isArray(saved.seenRotationBosses) ? [...saved.seenRotationBosses] : [],
    };
    if (!this.run.unlockedSlots.includes('standard')) {
      this.run.unlockedSlots.unshift('standard');
    }
    if (!this.run.unlockedSlots.includes(this.run.selectedWallType)) {
      this.run.selectedWallType = 'standard';
    }
    this.lastWaveGoldEarned = 0;
    this.lastSparfuchsBonus = 0;
    this.lastInterestBonus = 0;
    this.offeredUpgrades = [];
    this.phase = PHASE.BUILD;
    return payload;
  }

  clearSavedRun() {
    try {
      window.localStorage.removeItem(RUN_SAVE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  /**
   * Permanently resets all gameplay progress (Gold, Shop upgrades, Tactical unlocks, Best Wave,
   * Card Album, active & saved run) while leaving Language and Audio settings untouched.
   */
  resetProgress() {
    this.meta = createDefaultMeta();
    this.collection.reset();
    this.bestiary.reset();
    this.clearSavedRun();
    this.run = this.createFreshRun();
    this.lastWaveGoldEarned = 0;
    this.lastSparfuchsBonus = 0;
    this.lastInterestBonus = 0;
    this.offeredUpgrades = [];
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    this.saveMeta();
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
    let mult = 1 + this.getPermanentBonus('elementDamage');
    if (this.hasCurse('glass_cannon')) mult *= 1.4;
    if (this.run?.hasAssassinenStich) mult *= 1.35;
    if (this.run?.hasMagierFokus) mult *= 1.35;
    if (this.run?.hasElementUeberdruck) mult *= 1.4;
    return mult;
  }

  getSetProgress() {
    return computeActiveSets(this.run?.collectedCardIds || []);
  }

  hasSetBonus(setId) {
    const { activeIds } = this.getSetProgress();
    return activeIds.includes(setId);
  }

  getGoldMultiplier() {
    let mult = 1 + this.getPermanentBonus('goldMultiplier');
    if (this.hasCurse('ink_dropouts')) mult *= 1.5;
    if (this.hasCurse('ink_tax')) mult *= 1.35;
    if (this.run?.hasTricksterBlatt) mult *= 1.2;
    if (this.hasSetBonus('gold')) mult *= 1.2;
    return mult;
  }

  getLuckLevel() {
    return this.meta.upgrades.luck || 0;
  }

  getUpgradeOfferCount() {
    return this.hasTactic('threeCards') ? 3 : CARD_CONFIG.baseCardChoices;
  }

  /**
   * Mogul Run-Upgrade + Glaskanone Curse + Boss signature wall damage bonuses.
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
    if (this.run?.hasAssassinenStich) {
      mult *= 1.35;
    }
    if (this.run?.hasSchattenTinte) {
      mult *= 2.0;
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
   * Duplicate-protected Scratch-Off ticket purchase in the Retro Shop.
   * Returns { ok, reason, card, remainingAfter } without spending gold if sold out or unaffordable.
   */
  buyScratchTicket(ticketId) {
    const ticket = SCRATCH_TICKETS.find((t) => t.id === ticketId);
    if (!ticket) return { ok: false, reason: 'invalid' };

    const remainingIds = this.collection.getLockedCardIdsFrom(ticket.cardIds);
    if (remainingIds.length === 0) {
      return { ok: false, reason: 'sold_out' };
    }
    const unlockedInTier = ticket.cardIds.length - remainingIds.length;
    const currentCost = getScratchTicketCost(ticket, unlockedInTier);
    if (this.meta.gold < currentCost) {
      return { ok: false, reason: 'no_gold' };
    }

    const pickedId = remainingIds[Math.floor(Math.random() * remainingIds.length)];
    const card = getCardById(pickedId);
    if (!card) return { ok: false, reason: 'invalid' };

    this.meta.gold -= currentCost;
    this.saveMeta();
    this.collection.unlockCardToPool(pickedId);

    return {
      ok: true,
      card,
      ticket,
      remainingAfter: remainingIds.length - 1,
    };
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
      // Phase 2 exclusive Shop & Boss card flags
      hasZuendfunke: false,
      hasStahlReflex: false,
      hasSeuchenSprung: false,
      notgroschenLevel: 0,
      hasAetzendeAsche: false,
      architectLevel: 0,
      hasKolossBollwerk: false,
      hasSchwarmEcho: false,
      hasPhasenSchild: false,
      hasTricksterBlatt: false,
      hasAssassinenStich: false,
      hasMagierFokus: false,
      hasSchattenTinte: false,
      hasKorrekturTinte: false,
      waveCorrectionInk: 0,
      waveCorrectionMaxInk: 0,
      hasZeitlupe: false,
      // Phase 3 build-around & synergy flags
      hasThermoschock: false,
      hasEissplitter: false,
      hasDoppelDestillat: false,
      hasOelSumpf: false,
      hasKatalysator: false,
      schrottLevel: 0,
      hasHochspannungsKette: false,
      hasElementUeberdruck: false,
      hasUeberladung: false,
      hasEreignishorizont: false,
      hasGoldeneRuestung: false,
      hasHochspannungsPol: false,
      hasZinseszins: false,
      hasBlutTinte: false,
      // 4 new cross-element synergy flags
      hasSupraleiter: false,
      hasTeerSeuche: false,
      hasGluehBarriere: false,
      hasImplosionsWall: false,
      nextWaveBonusInkRatio: 0,
      blutTinteTriggeredThisWave: false,
      guaranteedHighRarityNext: false,
      lastWaveWasBoss: false,
      instantGoldBonus: 0,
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
        ice: 1,
        gravity: 1,
      },
      inkByType: {
        standard: baseStandardInk,
        oil: WALL_TYPES.oil.baseTank,
        fire: WALL_TYPES.fire.baseTank,
        acid: WALL_TYPES.acid.baseTank,
        poison: WALL_TYPES.poison.baseTank,
        lightning: WALL_TYPES.lightning.baseTank,
        steel: WALL_TYPES.steel.baseTank,
        ice: WALL_TYPES.ice.baseTank,
        gravity: WALL_TYPES.gravity.baseTank,
      },
      inkSpentByType: {
        standard: 0,
        oil: 0,
        fire: 0,
        acid: 0,
        poison: 0,
        lightning: 0,
        steel: 0,
        ice: 0,
        gravity: 0,
      },
      totalKills: 0,
      bannedUpgradeIds: [],
      collectedCardIds: [],
      banUsedThisRun: false,
      rerollsUsedThisWave: 0,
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
    const taxMult = this.hasCurse('ink_tax') ? 0.85 : 1;
    const bonusMult = 1 + (this.run.nextWaveBonusInkRatio || 0);
    if (typeKey === 'steel') {
      return Math.round(WALL_TYPES.steel.baseTank * waveMult * taxMult);
    }
    const mult = this.run.tankMultByType[typeKey] || 1;
    if (typeKey === 'standard') {
      return Math.round(this.run.baseStandardInk * mult * waveMult * taxMult * bonusMult);
    }
    const def = WALL_TYPES[typeKey] || WALL_TYPES.standard;
    return Math.round((def.baseTank || 200) * mult * waveMult * taxMult * bonusMult);
  }

  getCurrentInk(typeKey = this.run.selectedWallType) {
    return this.run.inkByType[typeKey] ?? 0;
  }

  getCorrectionMaxInk() {
    return Math.max(40, Math.round(this.getMaxInk('standard') * 0.25));
  }

  refillCorrectionInk() {
    if (this.run.hasKorrekturTinte) {
      const max = this.getCorrectionMaxInk();
      this.run.waveCorrectionMaxInk = max;
      this.run.waveCorrectionInk = max;
    } else {
      this.run.waveCorrectionMaxInk = 0;
      this.run.waveCorrectionInk = 0;
    }
  }

  spendCorrectionInk(amount) {
    const next = Math.max(0, (this.run.waveCorrectionInk || 0) - amount);
    this.run.waveCorrectionInk = next <= 0.1 ? 0 : next;
    this.recordInkSpent('standard', amount);
  }

  spendInk(typeKey, amount) {
    const cur = this.getCurrentInk(typeKey);
    const next = Math.max(0, cur - amount);
    this.run.inkByType[typeKey] = next <= 0.1 ? 0 : next;
    this.recordInkSpent(typeKey, amount);
  }

  recordInkSpent(typeKey, amount) {
    if (!this.run.inkSpentByType) this.run.inkSpentByType = {};
    this.run.inkSpentByType[typeKey] = (this.run.inkSpentByType[typeKey] || 0) + Math.max(0, amount);
  }

  getFavoriteStroke() {
    const map = this.run.inkSpentByType || {};
    let bestKey = 'standard';
    let bestAmt = -1;
    for (const [k, v] of Object.entries(map)) {
      if (v > bestAmt && WALL_TYPES[k]) {
        bestAmt = v;
        bestKey = k;
      }
    }
    return bestKey;
  }

  refundInk(typeKey, amount) {
    const cur = this.getCurrentInk(typeKey);
    const max = this.getMaxInk(typeKey);
    this.run.inkByType[typeKey] = Math.min(max, cur + amount);
    if (this.run.inkSpentByType && this.run.inkSpentByType[typeKey] > 0) {
      this.run.inkSpentByType[typeKey] = Math.max(0, this.run.inkSpentByType[typeKey] - amount);
    }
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
    const goldArmorMult = this.run.hasGoldeneRuestung
      ? 1 + Math.min(0.6, Math.floor((this.run.runGold || 0) / 25) * 0.02)
      : 1;
    const fragileMult = this.hasCurse('fragile_foundation') ? 0.75 : 1;
    const fortressMult = this.hasSetBonus('fortress') ? 1.2 : 1;
    return Math.max(
      2,
      Math.round(
        this.run.baseWallHp * this.run.wallHpMultiplier * goldArmorMult * fragileMult * fortressMult
      )
    );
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

    const goldSaverLevel =
      (this.run.sparfuchsLevel || 0) + (this.run.notgroschenLevel || 0) * 1.5;
    if (goldSaverLevel > 0 && unusedRatio > 0.05) {
      const basePool = 10 + this.run.wave * 2;
      this.run.pendingSparfuchsGold = Math.max(
        1,
        Math.round(unusedRatio * basePool * goldSaverLevel)
      );
    } else {
      this.run.pendingSparfuchsGold = 0;
    }

    let shield = (this.run.hasPhasenSchild ? 6 : 0) + (this.hasSetBonus('fortress') ? 3 : 0);
    if (this.run.inkShieldLevel > 0 && unusedRatio > 0.05) {
      shield += Math.max(1, Math.round(unusedRatio * (5 + this.run.inkShieldLevel * 4)));
    }
    this.run.heartShield = shield;
  }

  /**
   * Applies damage to the Heart, absorbing with temporary Ink Shield first.
   * Glaskanone Greed Curse doubles incoming Heart damage!
   */
  damageHeart(amount, extraShieldStrip = 0) {
    if (extraShieldStrip > 0 && this.run.heartShield > 0) {
      this.run.heartShield = Math.max(0, this.run.heartShield - extraShieldStrip);
    }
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
      } else if (curse.id === 'fragile_foundation') {
        this.meta.gold += 80;
        this.run.runGold += 80;
        this.run.guaranteedHighRarityNext = true;
        this.saveMeta();
      }
    }
    this.collection.markDiscovered(curse.id);
    if (!Array.isArray(this.run.collectedCardIds)) this.run.collectedCardIds = [];
    this.run.collectedCardIds.push(curse.id);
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
    this.clearSavedRun();
    this.run = this.createFreshRun();
    this.lastWaveGoldEarned = 0;
    this.lastSparfuchsBonus = 0;
    this.lastInterestBonus = 0;
    this.offeredUpgrades = [];
    this.phase = PHASE.BUILD;
  }

  awardWaveGold(baseGold) {
    const goldMult = this.getGoldMultiplier();
    const scaledBase = Math.round(baseGold * goldMult);
    const rawSparfuchs = this.run.pendingSparfuchsGold || 0;
    const sparfuchsBonus = rawSparfuchs > 0 ? Math.max(1, Math.round(rawSparfuchs * goldMult)) : 0;

    // Zinseszins: +10 % interest on current Run-Gold at end of wave (capped at +50 G/wave)
    const interestBonus =
      this.run.hasZinseszins && this.run.runGold > 0
        ? Math.min(50, Math.floor(this.run.runGold * 0.1))
        : 0;

    this.run.pendingSparfuchsGold = 0;
    this.run.heartShield = 0;

    const totalEarned = scaledBase + sparfuchsBonus + interestBonus;
    this.lastWaveGoldEarned = totalEarned;
    this.lastSparfuchsBonus = sparfuchsBonus;
    this.lastInterestBonus = interestBonus;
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
    return RUN_UPGRADES.filter((u) => {
      if (excluded.has(u.id)) return false;
      if (!this.collection.isPoolUnlocked(u.id)) return false;
      return !u.canOffer || u.canOffer(this.run);
    });
  }

  /**
   * Draws a single upgrade from `pool` weighted by dynamic wave/boss/luck rarity tiers
   * and gives a 2x intra-tier synergy boost when the player already owns matching elements.
   */
  pickWeightedByRarity(pool, { forceHighRarity = false } = {}) {
    if (pool.length === 0) return null;

    const weights = getRarityWeights(
      this.getLuckLevel(),
      this.run.wave,
      Boolean(this.run.lastWaveWasBoss)
    );
    const buckets = { common: [], rare: [], epic: [], legendary: [] };
    for (let i = 0; i < pool.length; i++) {
      const r = pool[i].rarity || 'common';
      if (buckets[r]) {
        buckets[r].push(pool[i]);
      } else {
        buckets.common.push(pool[i]);
      }
    }

    let availableTiers = Object.entries(buckets).filter(
      ([tier, list]) => list.length > 0 && (weights[tier] || 0) > 0
    );
    if (availableTiers.length === 0) {
      availableTiers = Object.entries(buckets).filter(([, list]) => list.length > 0);
    }

    if (forceHighRarity) {
      const highOnly = availableTiers.filter(
        ([tier]) => tier === 'epic' || tier === 'legendary'
      );
      if (highOnly.length > 0) {
        availableTiers = highOnly;
      }
    }

    let totalWeight = 0;
    for (const [tier] of availableTiers) {
      totalWeight += Math.max(1, weights[tier] || 10);
    }

    let roll = Math.random() * totalWeight;
    let chosenTier = availableTiers[availableTiers.length - 1][0];
    for (const [tier] of availableTiers) {
      roll -= Math.max(1, weights[tier] || 10);
      if (roll <= 0) {
        chosenTier = tier;
        break;
      }
    }

    const list = buckets[chosenTier];
    // Smart synergy weighting: favor cards matching already-owned run elements
    let cardWeightSum = 0;
    const cardWeights = list.map((u) => {
      let w = 1;
      if (Array.isArray(u.synergyElements)) {
        const ownedMatches = u.synergyElements.filter((el) =>
          this.run.unlockedSlots.includes(el)
        ).length;
        if (ownedMatches > 0) w += ownedMatches * 0.9;
      } else if (u.category === 'duo') {
        w += 0.9;
      }
      cardWeightSum += w;
      return w;
    });

    let cRoll = Math.random() * cardWeightSum;
    let picked = list[list.length - 1];
    for (let i = 0; i < list.length; i++) {
      cRoll -= cardWeights[i];
      if (cRoll <= 0) {
        picked = list[i];
        break;
      }
    }

    const poolIdx = pool.indexOf(picked);
    if (poolIdx !== -1) {
      pool.splice(poolIdx, 1);
    }
    return picked;
  }

  /**
   * Rolls 2 (or 3 with tactical unlock) distinct rarity-weighted Run Upgrades.
   * Guarantees an Element Unlock offer early in the run if < 2 slots unlocked,
   * and honors Brüchiges Fundament's guaranteed Epic/Legendary offer.
   */
  rollRunUpgrades(count = this.getUpgradeOfferCount(), excludeIds = [], resetReroll = true) {
    if (resetReroll) {
      this.run.rerollsUsedThisWave = 0;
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

    // Brüchiges Fundament Curse: guarantee at least one Epic or Legendary card!
    if (this.run.guaranteedHighRarityNext && pool.length > 0) {
      const highCard = this.pickWeightedByRarity(pool, { forceHighRarity: true });
      if (highCard) {
        picked.push(highCard);
      }
      this.run.guaranteedHighRarityNext = false;
    }

    // Early waves (1–3): guarantee at least one new Element Stroke choice if < 2 unlocked
    if (this.run.wave <= 3 && this.run.unlockedSlots.length < 2 && picked.length < count) {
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

  getMaxRerollsPerWave() {
    return (
      (this.hasTactic('reroll') ? 1 : 0) +
      (this.run.hasTricksterBlatt ? 2 : 0) +
      (this.hasSetBonus('gold') ? 1 : 0)
    );
  }

  getRerollsLeft() {
    return Math.max(0, this.getMaxRerollsPerWave() - (this.run.rerollsUsedThisWave || 0));
  }

  canReroll() {
    return this.getRerollsLeft() > 0;
  }

  rerollRunUpgrades() {
    if (!this.canReroll()) return false;
    const prevIds = this.offeredUpgrades.map((u) => u.id);
    this.run.rerollsUsedThisWave = (this.run.rerollsUsedThisWave || 0) + 1;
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
    const prevActive = new Set(this.getSetProgress().activeIds);
    upgrade.apply(this.run);
    if (this.run.instantGoldBonus > 0) {
      this.meta.gold += this.run.instantGoldBonus;
      this.run.runGold += this.run.instantGoldBonus;
      this.run.instantGoldBonus = 0;
      this.saveMeta();
    }
    this.collection.markDiscovered(upgrade.id);
    if (!Array.isArray(this.run.collectedCardIds)) this.run.collectedCardIds = [];
    this.run.collectedCardIds.push(upgrade.id);
    const nextActive = this.getSetProgress().activeIds;
    this.lastNewlyActivatedSets = nextActive.filter((id) => !prevActive.has(id));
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
