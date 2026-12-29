// ============================================================================
// Persistentes Bestiarium (11 Gegner + 9 Bosse = 20 Einträge)
// Speichert pro Klasse: discovered (beim 1. Spawn!) & kills (Gesamt-Besiegt)
// ============================================================================
import { ENEMY_TYPES, BOSS_TYPES } from './config.js';

export const BESTIARY_STORAGE_KEY = 'strich_verteidigung_bestiary_v1';

export const BESTIARY_ENEMY_ORDER = [
  'swarm',
  'ghost',
  'brecher',
  'charger',
  'healer',
  'splitter',
  'absorber',
  'phaser',
  'sprenger',
  'springer',
  'schild',
];

export const BESTIARY_BOSS_ORDER = [
  'koloss',
  'schwarm_mutter',
  'phasen_wanderer',
  'trickster',
  'assassine',
  'magier',
  'schatten',
  'eraser',
  'chrono',
];

export const BESTIARY_ENTRIES = [
  ...BESTIARY_ENEMY_ORDER.map((id) => ({
    key: id,
    id,
    isBoss: false,
    def: ENEMY_TYPES[id],
  })),
  ...BESTIARY_BOSS_ORDER.map((bossId) => ({
    key: `boss:${bossId}`,
    id: bossId,
    isBoss: true,
    def: BOSS_TYPES[bossId],
  })),
];

export function getBestiaryKey(typeKey, bossId = null) {
  if (typeKey === 'boss') {
    return `boss:${bossId || 'koloss'}`;
  }
  return typeKey;
}

export class BestiaryTracker {
  constructor() {
    this.entries = this._load();
  }

  _load() {
    try {
      const raw = window.localStorage.getItem(BESTIARY_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  _save() {
    try {
      window.localStorage.setItem(BESTIARY_STORAGE_KEY, JSON.stringify(this.entries));
    } catch {
      // Ignore storage errors
    }
  }

  isDiscovered(key) {
    return Boolean(this.entries[key]?.discovered);
  }

  isEnemyDiscovered(typeKey, bossId = null) {
    return this.isDiscovered(getBestiaryKey(typeKey, bossId));
  }

  getKills(key) {
    return this.entries[key]?.kills || 0;
  }

  /**
   * Marks an enemy or boss as discovered the moment it spawns in combat for the first time.
   * Returns true if this was a brand-new discovery.
   */
  markDiscovered(typeKey, bossId = null) {
    const key = getBestiaryKey(typeKey, bossId);
    if (!key) return false;
    const prev = this.entries[key];
    if (prev && prev.discovered) return false;
    this.entries[key] = {
      discovered: true,
      kills: prev?.kills || 0,
    };
    this._save();
    return true;
  }

  /**
   * Increments lifetime kill counter for an enemy or boss (also ensures discovered = true).
   */
  recordKill(typeKey, bossId = null) {
    const key = getBestiaryKey(typeKey, bossId);
    if (!key) return;
    const prev = this.entries[key];
    this.entries[key] = {
      discovered: true,
      kills: (prev?.kills || 0) + 1,
    };
    this._save();
  }

  getStats() {
    const total = BESTIARY_ENTRIES.length;
    let discovered = 0;
    for (let i = 0; i < BESTIARY_ENTRIES.length; i++) {
      if (this.isDiscovered(BESTIARY_ENTRIES[i].key)) discovered++;
    }
    return { discovered, total };
  }

  reset() {
    this.entries = {};
    try {
      window.localStorage.removeItem(BESTIARY_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}
