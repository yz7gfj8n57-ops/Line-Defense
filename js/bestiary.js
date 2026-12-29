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

// ============================================================================
// Zentrale Mapping-Tabelle für animierte 3-Frame-Detail-Sprite-Sheets (assets/bestiary/)
// - file: Dateiname im Ordner assets/bestiary/ (null/fehlend -> nahtloser Pixel-Sprite-Fallback)
// - floating: true bei schwebenden/springenden Einheiten (dynamisch reagierender Bodenschatten)
// - hasBakedShadow: optional true, falls das PNG bereits einen eigenen Schatten enthält
// ============================================================================
export const BESTIARY_DETAIL_ASSETS = {
  swarm:    { file: 'schwarm.png',         floating: false, hasBakedShadow: false },
  ghost:    { file: 'geist.png',           floating: true,  hasBakedShadow: false },
  brecher:  { file: 'brecher.png',         floating: false, hasBakedShadow: false },
  charger:  { file: 'sturm-laeufer.png',   floating: false, hasBakedShadow: false },
  healer:   { file: 'heiler.png',          floating: true,  hasBakedShadow: false },
  splitter: { file: 'splitter.png',        floating: false, hasBakedShadow: false },
  absorber: { file: 'blitzableiter.png',   floating: false, hasBakedShadow: false },
  phaser:   { file: 'phasen-springer.png', floating: true,  hasBakedShadow: false },
  sprenger: { file: 'sprenger.png',        floating: false, hasBakedShadow: false },
  springer: { file: 'springer.png',        floating: true,  hasBakedShadow: false },
  schild:   { file: 'schild_traeger.png',  floating: false, hasBakedShadow: false },

  // 9 Boss-Detail-Sprites (3:1 horizontale 3-Frame-PNGs auf transparentem Hintergrund)
  'boss:koloss':          { file: 'koloss.png',          floating: false, hasBakedShadow: false },
  'boss:schwarm_mutter':  { file: 'schwarm_mutter.png',  floating: false, hasBakedShadow: false },
  'boss:phasen_wanderer': { file: 'phasen_wanderer.png', floating: true,  hasBakedShadow: false },
  'boss:trickster':       { file: 'trickster.png',       floating: false, hasBakedShadow: false },
  'boss:assassine':       { file: 'assassine.png',       floating: false, hasBakedShadow: false },
  'boss:magier':          { file: 'magier.png',          floating: false, hasBakedShadow: false },
  'boss:schatten':        { file: 'schatten.png',        floating: true,  hasBakedShadow: false },
  'boss:eraser':          { file: 'radierer.png',        floating: false, hasBakedShadow: false },
  'boss:chrono':          { file: 'chrono-uhrwerk.png',  floating: false, hasBakedShadow: false },
};

export function getBestiaryDetailAsset(entryKey) {
  return BESTIARY_DETAIL_ASSETS[entryKey] || { file: null, floating: false, hasBakedShadow: false };
}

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

  /**
   * Unlocks all 11 enemies and 9 bosses (20/20) in the Bestiary while preserving existing kill counts.
   */
  unlockAll() {
    for (let i = 0; i < BESTIARY_ENTRIES.length; i++) {
      const key = BESTIARY_ENTRIES[i].key;
      const prev = this.entries[key];
      this.entries[key] = {
        discovered: true,
        kills: prev?.kills || 0,
      };
    }
    this._save();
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
