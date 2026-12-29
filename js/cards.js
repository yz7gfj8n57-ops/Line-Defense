// ============================================================================
// Zentrale Sammelkarten-Datenbank, Sammel-Fortschritt & 24x18 Pixel-Art-Renderer
// ============================================================================
import { RUN_UPGRADES, GREED_CURSES, WALL_TYPES } from './config.js';

export const CARD_CONFIG = {
  baseCardChoices: 2, // Standard: 2 Karten pro Upgrade-Auswahl (nahtlos bereit für 3)
  collectionStorageKey: 'strich_verteidigung_cards_v1',
  unlocksStorageKey: 'strich_verteidigung_card_unlocks_v1',
};

export const CARD_RARITY_META = {
  common:    { id: 'common',    stars: '★',   order: 1 },
  rare:      { id: 'rare',      stars: '★★',  order: 2 },
  epic:      { id: 'epic',      stars: '★★★', order: 3 },
  legendary: { id: 'legendary', stars: '♛',   order: 4 },
  curse:     { id: 'curse',     stars: '☠',   order: 5 },
};

// Metadaten-Mapping für alle bestehenden Run-Upgrades (1:1 Migration in Sammelkarten)
const UPGRADE_CARD_META = {
  // Elemente (6)
  unlock_oil:       { category: 'element', artId: 'oil_drop',       typeTag: 'oil',       accent: WALL_TYPES.oil.swatchColor },
  unlock_fire:      { category: 'element', artId: 'fire_flame',     typeTag: 'fire',      accent: WALL_TYPES.fire.swatchColor },
  unlock_acid:      { category: 'element', artId: 'acid_flask',     typeTag: 'acid',      accent: WALL_TYPES.acid.swatchColor },
  unlock_poison:    { category: 'element', artId: 'poison_vial',    typeTag: 'poison',    accent: WALL_TYPES.poison.swatchColor },
  unlock_lightning: { category: 'element', artId: 'lightning_coil', typeTag: 'lightning', accent: WALL_TYPES.lightning.swatchColor },
  unlock_steel:     { category: 'element', artId: 'steel_beam',     typeTag: 'steel',     accent: WALL_TYPES.steel.swatchColor },

  // Synergien / Duo-Upgrades (3)
  duo_napalm:       { category: 'synergy', artId: 'napalm_bomb',    typeTag: 'synergy',   accent: '#e04810' },
  duo_acid_blast:   { category: 'synergy', artId: 'acid_blast',     typeTag: 'synergy',   accent: '#48c932' },
  duo_high_voltage: { category: 'synergy', artId: 'high_voltage',   typeTag: 'synergy',   accent: '#38d9ff' },

  // Upgrades (14)
  tank_standard:    { category: 'upgrade', artId: 'ink_wall',       typeTag: 'wall',      accent: '#384830' },
  tank_oil:         { category: 'upgrade', artId: 'tank_oil',       typeTag: 'oil',       accent: WALL_TYPES.oil.swatchColor },
  tank_fire:        { category: 'upgrade', artId: 'tank_fire',      typeTag: 'fire',      accent: WALL_TYPES.fire.swatchColor },
  tank_acid:        { category: 'upgrade', artId: 'tank_acid',      typeTag: 'acid',      accent: WALL_TYPES.acid.swatchColor },
  tank_poison:      { category: 'upgrade', artId: 'tank_poison',    typeTag: 'poison',    accent: WALL_TYPES.poison.swatchColor },
  tank_lightning:   { category: 'upgrade', artId: 'tank_lightning', typeTag: 'lightning', accent: WALL_TYPES.lightning.swatchColor },
  tank_ice:         { category: 'upgrade', artId: 'tank_ice',       typeTag: 'ice',       accent: WALL_TYPES.ice.swatchColor },
  tank_gravity:     { category: 'upgrade', artId: 'tank_gravity',   typeTag: 'gravity',   accent: WALL_TYPES.gravity.swatchColor },
  thick_standard:   { category: 'upgrade', artId: 'thick_brush',    typeTag: 'wall',      accent: '#384830' },
  steel_ink:        { category: 'upgrade', artId: 'fortress_wall',  typeTag: 'wall',      accent: '#8a99a8' },
  thorn_wall:       { category: 'upgrade', artId: 'thorn_wall',     typeTag: 'wall',      accent: '#596b4d' },
  sparfuchs:        { category: 'upgrade', artId: 'gold_coin',      typeTag: 'economy',   accent: '#d9a426' },
  ink_shield:       { category: 'upgrade', artId: 'ink_shield',     typeTag: 'defense',   accent: '#2488b8' },
  mogul:            { category: 'upgrade', artId: 'gold_crown',     typeTag: 'economy',   accent: '#e0b030' },
  heart_20:         { category: 'upgrade', artId: 'heart_plus',     typeTag: 'heart',     accent: '#c92a2a' },
  heart_heal:       { category: 'upgrade', artId: 'heart_heal',     typeTag: 'heart',     accent: '#c92a2a' },

  // 6 Exklusive Shop-Rubbellos-Karten (poolUnlocked: false bis freigerubbelt)
  shop_zuendfunke:        { category: 'synergy', artId: 'shop_spark',     typeTag: 'synergy', accent: '#ff941a', poolUnlocked: false, unlockSource: 'shop', shopTier: 'silver' },
  shop_stahl_reflex:      { category: 'upgrade', artId: 'shop_reflex',    typeTag: 'steel',   accent: '#cfd9e3', poolUnlocked: false, unlockSource: 'shop', shopTier: 'silver' },
  shop_seuchen_sprung:    { category: 'upgrade', artId: 'shop_plague',    typeTag: 'poison',  accent: '#b854f0', poolUnlocked: false, unlockSource: 'shop', shopTier: 'silver' },
  shop_notgroschen:       { category: 'upgrade', artId: 'shop_stash',     typeTag: 'economy', accent: '#e8b931', poolUnlocked: false, unlockSource: 'shop', shopTier: 'gold' },
  shop_aetzende_asche:    { category: 'synergy', artId: 'shop_ash',       typeTag: 'synergy', accent: '#66eb4e', poolUnlocked: false, unlockSource: 'shop', shopTier: 'gold' },
  shop_meister_architekt: { category: 'upgrade', artId: 'shop_architect', typeTag: 'wall',    accent: '#e8b931', poolUnlocked: false, unlockSource: 'shop', shopTier: 'gold' },

  // 7 Exklusive Legendäre Boss-Signaturkarten (poolUnlocked: false bis Boss besiegt)
  boss_koloss_bollwerk:   { category: 'boss', artId: 'boss_koloss',    typeTag: 'boss', accent: '#9e1b32', poolUnlocked: false, unlockSource: 'boss', bossId: 'koloss' },
  boss_schwarm_echo:      { category: 'boss', artId: 'boss_mutter',    typeTag: 'boss', accent: '#7c248f', poolUnlocked: false, unlockSource: 'boss', bossId: 'schwarm_mutter' },
  boss_phasen_schild:     { category: 'boss', artId: 'boss_phase',     typeTag: 'boss', accent: '#38bdf8', poolUnlocked: false, unlockSource: 'boss', bossId: 'phasen_wanderer' },
  boss_trickster_blatt:   { category: 'boss', artId: 'boss_trickster', typeTag: 'boss', accent: '#f59e0b', poolUnlocked: false, unlockSource: 'boss', bossId: 'trickster' },
  boss_assassinen_stich:  { category: 'boss', artId: 'boss_assassine', typeTag: 'boss', accent: '#dc2626', poolUnlocked: false, unlockSource: 'boss', bossId: 'assassine' },
  boss_magier_fokus:      { category: 'boss', artId: 'boss_magier',    typeTag: 'boss', accent: '#6366f1', poolUnlocked: false, unlockSource: 'boss', bossId: 'magier' },
  boss_schatten_tinte:    { category: 'boss', artId: 'boss_schatten',  typeTag: 'boss', accent: '#a855f7', poolUnlocked: false, unlockSource: 'boss', bossId: 'schatten' },
  boss_korrektur_tinte:   { category: 'boss', artId: 'boss_eraser',    typeTag: 'boss', accent: '#d96c88', poolUnlocked: false, unlockSource: 'boss', bossId: 'eraser' },
  boss_zeitlupe:          { category: 'boss', artId: 'boss_chrono',    typeTag: 'boss', accent: '#d9a426', poolUnlocked: false, unlockSource: 'boss', bossId: 'chrono' },

  // Phase 3: 10 neue Basis-Run-Karten
  unlock_ice:               { category: 'element', artId: 'ice_crystal',    typeTag: 'ice',       accent: WALL_TYPES.ice.swatchColor },
  syn_thermoschock:         { category: 'synergy', artId: 'thermo_blast',   typeTag: 'synergy',   accent: '#5bc0de' },
  upg_eissplitter:          { category: 'upgrade', artId: 'ice_shards',     typeTag: 'ice',       accent: WALL_TYPES.ice.swatchColor },
  upg_doppel_destillat:     { category: 'upgrade', artId: 'twin_flasks',    typeTag: 'acid',      accent: '#78c93e' },
  syn_oel_sumpf:            { category: 'synergy', artId: 'oil_swamp',      typeTag: 'synergy',   accent: '#8a6644' },
  upg_katalysator:          { category: 'upgrade', artId: 'catalyst_break', typeTag: 'acid',      accent: WALL_TYPES.acid.swatchColor },
  upg_schrott_verwerter:    { category: 'upgrade', artId: 'scrap_recycler', typeTag: 'economy',   accent: '#697885' },
  syn_hochspannungs_kette:  { category: 'synergy', artId: 'chain_arc',      typeTag: 'synergy',   accent: WALL_TYPES.lightning.swatchColor },
  upg_element_ueberdruck:   { category: 'upgrade', artId: 'elem_surge',     typeTag: 'synergy',   accent: '#ff7b29' },
  upg_ueberladung:          { category: 'upgrade', artId: 'overload_coil',  typeTag: 'lightning', accent: '#ffe74c' },

  // Phase 3: 6 neue exklusive Shop-Rubbellos-Karten (3 Silber + 3 Gold)
  unlock_gravity:           { category: 'element', artId: 'gravity_well',   typeTag: 'gravity',   accent: WALL_TYPES.gravity.swatchColor, poolUnlocked: false, unlockSource: 'shop', shopTier: 'silver' },
  syn_ereignishorizont:     { category: 'synergy', artId: 'event_horizon',  typeTag: 'synergy',   accent: '#e03c8a', poolUnlocked: false, unlockSource: 'shop', shopTier: 'silver' },
  upg_goldene_ruestung:     { category: 'upgrade', artId: 'golden_armor',   typeTag: 'wall',      accent: '#e8b931', poolUnlocked: false, unlockSource: 'shop', shopTier: 'silver' },
  syn_hochspannungs_pol:    { category: 'synergy', artId: 'voltage_pole',   typeTag: 'synergy',   accent: '#ff7eb6', poolUnlocked: false, unlockSource: 'shop', shopTier: 'gold' },
  upg_zinseszins:           { category: 'upgrade', artId: 'compound_gold',  typeTag: 'economy',   accent: '#e8b931', poolUnlocked: false, unlockSource: 'shop', shopTier: 'gold' },
  upg_blut_tinte:           { category: 'upgrade', artId: 'blood_ink',      typeTag: 'heart',     accent: '#c92a2a', poolUnlocked: false, unlockSource: 'shop', shopTier: 'gold' },

  // 4 neue Cross-Element-Synergien (Basis-Run-Pool -> 65 Karten gesamt)
  syn_supraleiter:          { category: 'synergy', artId: 'supraleiter',     typeTag: 'synergy',  accent: '#5bc0de' },
  syn_teer_seuche:          { category: 'synergy', artId: 'teer_seuche',     typeTag: 'synergy',  accent: '#9b3bd1' },
  syn_glueh_barriere:       { category: 'synergy', artId: 'glueh_barriere',  typeTag: 'synergy',  accent: '#ff6a14' },
  syn_implosions_wall:      { category: 'synergy', artId: 'implosions_wall', typeTag: 'synergy',  accent: '#e03c8a' },
};

const CURSE_CARD_META = {
  ink_dropouts:       { artId: 'curse_dropouts', accent: '#c92a2a' },
  ruler_only:         { artId: 'curse_ruler',    accent: '#c92a2a' },
  glass_cannon:       { artId: 'curse_glass',    accent: '#df2929' },
  ink_tax:            { artId: 'curse_ink_tax',  accent: '#d9a426' },
  fragile_foundation: { artId: 'curse_fragile',  accent: '#c92a2a' },
};

// Zentrale Karten-Registry (alle 26 Karten; bereit für spätere Shop-/Boss-Karten)
export const CARD_REGISTRY = [
  ...RUN_UPGRADES.map((u) => {
    const meta = UPGRADE_CARD_META[u.id] || {
      category: 'upgrade',
      artId: 'ink_wall',
      typeTag: 'wall',
      accent: '#384830',
    };
    return {
      id: u.id,
      category: meta.category,
      rarity: u.rarity || 'common',
      poolUnlocked: meta.poolUnlocked !== false,
      unlockSource: meta.unlockSource || 'base',
      shopTier: meta.shopTier || null,
      bossId: meta.bossId || u.bossId || null,
      artId: meta.artId,
      typeTag: meta.typeTag,
      accentColor: meta.accent,
      isCurse: false,
      sourceDef: u,
    };
  }),
  ...GREED_CURSES.map((c) => {
    const meta = CURSE_CARD_META[c.id] || { artId: 'curse_dropouts', accent: '#c92a2a' };
    return {
      id: c.id,
      category: 'curse',
      rarity: 'curse',
      poolUnlocked: true,
      unlockSource: 'base',
      artId: meta.artId,
      typeTag: 'curse',
      accentColor: meta.accent,
      isCurse: true,
      sourceDef: c,
    };
  }),
];

const CARD_BY_ID = new Map(CARD_REGISTRY.map((c) => [c.id, c]));

export function getCardById(id) {
  return CARD_BY_ID.get(id) || null;
}

export function getCardsByFilter(filter = 'all') {
  if (filter === 'all') return CARD_REGISTRY;
  return CARD_REGISTRY.filter((c) => c.category === filter);
}

export function getBossCardForBossId(bossId) {
  if (!bossId) return null;
  return CARD_REGISTRY.find((c) => c.unlockSource === 'boss' && c.bossId === bossId) || null;
}

// ============================================================================
// 5 Thematische 3er-Karten-Sets (Deck-Synergien im laufenden Run)
// ============================================================================
export const CARD_SETS = [
  { id: 'inferno',  required: 3, icon: '🔥', accent: '#e04810' },
  { id: 'alchemy',  required: 3, icon: '☣', accent: '#48c932' },
  { id: 'storm',    required: 3, icon: '⚡', accent: '#38d9ff' },
  { id: 'fortress', required: 3, icon: '▣', accent: '#697885' },
  { id: 'gold',     required: 3, icon: '●', accent: '#d9a426' },
];

const SET_EXTRA_CARDS = {
  inferno: new Set([
    'duo_napalm',
    'duo_acid_blast',
    'shop_zuendfunke',
    'shop_aetzende_asche',
    'syn_glueh_barriere',
    'syn_teer_seuche',
  ]),
  alchemy: new Set([
    'duo_acid_blast',
    'shop_seuchen_sprung',
    'shop_aetzende_asche',
    'syn_teer_seuche',
  ]),
  storm: new Set([
    'duo_high_voltage',
    'shop_zuendfunke',
    'boss_zeitlupe',
    'boss_magier_fokus',
  ]),
  fortress: new Set([
    'duo_high_voltage',
    'boss_koloss_bollwerk',
    'boss_phasen_schild',
    'boss_schatten_tinte',
    'boss_korrektur_tinte',
    'syn_glueh_barriere',
    'syn_implosions_wall',
    'upg_goldene_ruestung',
  ]),
  gold: new Set([
    'boss_trickster_blatt',
    'upg_goldene_ruestung',
    'upg_zinseszins',
  ]),
};

export function getCardSetIds(cardId) {
  const card = CARD_BY_ID.get(cardId);
  if (!card || card.isCurse) return [];
  const sets = [];
  const tag = card.typeTag;
  const elems = card.sourceDef?.synergyElements || [];

  if (
    tag === 'fire' ||
    tag === 'oil' ||
    elems.includes('fire') ||
    elems.includes('oil') ||
    SET_EXTRA_CARDS.inferno.has(cardId)
  ) {
    sets.push('inferno');
  }
  if (
    tag === 'acid' ||
    tag === 'poison' ||
    elems.includes('acid') ||
    elems.includes('poison') ||
    SET_EXTRA_CARDS.alchemy.has(cardId)
  ) {
    sets.push('alchemy');
  }
  if (
    tag === 'lightning' ||
    tag === 'ice' ||
    tag === 'gravity' ||
    elems.includes('lightning') ||
    elems.includes('ice') ||
    elems.includes('gravity') ||
    SET_EXTRA_CARDS.storm.has(cardId)
  ) {
    sets.push('storm');
  }
  if (
    tag === 'wall' ||
    tag === 'steel' ||
    tag === 'heart' ||
    tag === 'defense' ||
    SET_EXTRA_CARDS.fortress.has(cardId)
  ) {
    sets.push('fortress');
  }
  if (tag === 'economy' || SET_EXTRA_CARDS.gold.has(cardId)) {
    sets.push('gold');
  }
  return sets;
}

export function computeActiveSets(collectedCardIds = []) {
  const counts = {
    inferno: 0,
    alchemy: 0,
    storm: 0,
    fortress: 0,
    gold: 0,
  };
  for (let i = 0; i < collectedCardIds.length; i++) {
    const ids = getCardSetIds(collectedCardIds[i]);
    for (let j = 0; j < ids.length; j++) {
      counts[ids[j]] = (counts[ids[j]] || 0) + 1;
    }
  }
  const activeIds = [];
  for (let i = 0; i < CARD_SETS.length; i++) {
    const s = CARD_SETS[i];
    if ((counts[s.id] || 0) >= s.required) {
      activeIds.push(s.id);
    }
  }
  return { counts, activeIds };
}

// ============================================================================
// Persistenter Sammel- & Freischalt-Fortschritt (localStorage)
// ============================================================================
export class CardCollection {
  constructor() {
    this.entries = this._load();
    this.unlockedIds = this._loadUnlocks();
  }

  _load() {
    try {
      const raw = window.localStorage.getItem(CARD_CONFIG.collectionStorageKey);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return {};

      const clean = {};
      for (const [id, entry] of Object.entries(parsed)) {
        if (!CARD_BY_ID.has(id) || !entry || typeof entry !== 'object') continue;
        if (entry.discovered) {
          clean[id] = {
            discovered: true,
            timesPicked: Math.max(1, Math.floor(Number(entry.timesPicked) || 1)),
          };
        }
      }
      return clean;
    } catch {
      return {};
    }
  }

  _loadUnlocks() {
    const set = new Set();
    try {
      const raw = window.localStorage.getItem(CARD_CONFIG.unlocksStorageKey);
      if (!raw) return set;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (CARD_BY_ID.has(id)) set.add(id);
        }
      }
    } catch {
      // Ignore storage errors
    }
    return set;
  }

  _save() {
    try {
      window.localStorage.setItem(
        CARD_CONFIG.collectionStorageKey,
        JSON.stringify(this.entries)
      );
    } catch {
      // Ignore storage quota or private-mode failures
    }
  }

  _saveUnlocks() {
    try {
      window.localStorage.setItem(
        CARD_CONFIG.unlocksStorageKey,
        JSON.stringify(Array.from(this.unlockedIds))
      );
    } catch {
      // Ignore storage errors
    }
  }

  isPoolUnlocked(cardId) {
    const card = CARD_BY_ID.get(cardId);
    if (!card) return false;
    return card.poolUnlocked || this.unlockedIds.has(cardId);
  }

  /**
   * Permanently unlocks an exclusive Shop or Boss card into the Run Pool.
   * Returns true if newly unlocked, false if already unlocked.
   */
  unlockCardToPool(cardId) {
    const card = CARD_BY_ID.get(cardId);
    if (!card) return false;
    if (card.poolUnlocked || this.unlockedIds.has(cardId)) return false;
    this.unlockedIds.add(cardId);
    this._saveUnlocks();
    return true;
  }

  getLockedCardIdsFrom(cardIds) {
    return cardIds.filter((id) => !this.isPoolUnlocked(id));
  }

  isDiscovered(cardId) {
    return Boolean(this.entries[cardId]?.discovered);
  }

  /**
   * Visible in Album if discovered in a run OR freshly unlocked via Shop Scratch-Off / Boss defeat.
   */
  isVisibleInAlbum(cardId) {
    const card = CARD_BY_ID.get(cardId);
    if (!card) return false;
    if (this.isDiscovered(cardId)) return true;
    return !card.poolUnlocked && this.unlockedIds.has(cardId);
  }

  getTimesPicked(cardId) {
    return this.entries[cardId]?.timesPicked || 0;
  }

  markDiscovered(cardId) {
    if (!CARD_BY_ID.has(cardId)) return;
    const prev = this.entries[cardId];
    this.entries[cardId] = {
      discovered: true,
      timesPicked: (prev?.timesPicked || 0) + 1,
    };
    this._save();
  }

  getStats() {
    let discovered = 0;
    for (let i = 0; i < CARD_REGISTRY.length; i++) {
      if (this.isVisibleInAlbum(CARD_REGISTRY[i].id)) {
        discovered++;
      }
    }
    return { discovered, total: CARD_REGISTRY.length };
  }

  reset() {
    this.entries = {};
    this.unlockedIds.clear();
    try {
      window.localStorage.removeItem(CARD_CONFIG.collectionStorageKey);
      window.localStorage.removeItem(CARD_CONFIG.unlocksStorageKey);
    } catch {
      // Ignore storage errors
    }
  }
}

// ============================================================================
// Handgefertigter 24x18 Retro-LCD Pixel-Art-Renderer (Zero System-Emojis!)
// ============================================================================
const ART_W = 24;
const ART_H = 18;

const LCD = {
  lightest: '#a8b896',
  highlight: '#bfcfad',
  light: '#879978',
  dark: '#384830',
  darkest: '#162014',
};

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function drawDitherBackdrop(ctx, isCurse = false) {
  ctx.fillStyle = isCurse ? '#162014' : '#96a884';
  ctx.fillRect(0, 0, ART_W, ART_H);

  ctx.fillStyle = isCurse ? '#22301e' : '#899b78';
  for (let y = 0; y < ART_H; y += 2) {
    for (let x = (y % 4 === 0 ? 0 : 1); x < ART_W; x += 2) {
      ctx.fillRect(x, y, 1, 1);
    }
  }
  // Ground horizon line for classic Game Boy card diorama feel
  px(ctx, 0, 15, ART_W, 3, isCurse ? '#261414' : '#7b8d6b');
  px(ctx, 0, 15, ART_W, 1, isCurse ? '#4f1818' : '#384830');
}

function drawMiniTank(ctx, liquidMain, liquidBright, liquidDark) {
  // Retro pixel ink canister with glowing liquid level + "+" boost sign
  px(ctx, 6, 3, 10, 12, LCD.darkest);
  px(ctx, 8, 2, 6, 2, LCD.darkest);
  px(ctx, 9, 2, 4, 1, '#cfd9e3');
  px(ctx, 7, 4, 8, 10, LCD.lightest);
  // Liquid fill inside canister
  px(ctx, 7, 7, 8, 7, liquidMain);
  px(ctx, 7, 7, 8, 1, liquidBright);
  px(ctx, 13, 8, 2, 6, liquidDark);
  px(ctx, 8, 8, 1, 4, liquidBright);
  // Tank gauge ticks
  px(ctx, 7, 6, 2, 1, LCD.darkest);
  px(ctx, 7, 9, 2, 1, LCD.darkest);
  px(ctx, 7, 12, 2, 1, LCD.darkest);
  // Crisp "+" boost emblem top-right
  px(ctx, 17, 4, 5, 5, LCD.darkest);
  px(ctx, 19, 5, 1, 3, LCD.highlight);
  px(ctx, 18, 6, 3, 1, LCD.highlight);
}

function drawPixelHeart(ctx, ox, oy, mainColor = '#c92a2a', bright = '#ff9494', dark = '#8a1616') {
  const rows = [
    ' 11 11 ',
    '1221221',
    '1322241',
    '1222241',
    ' 12241 ',
    '  141  ',
    '   1   ',
  ];
  const pal = { '1': LCD.darkest, '2': mainColor, '3': bright, '4': dark };
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const ch = rows[r][c];
      if (ch !== ' ') px(ctx, ox + c, oy + r, 1, 1, pal[ch]);
    }
  }
}

/**
 * Renders a crisp 24x18 logical pixel-art illustration onto a card's <canvas>.
 */
export function renderCardArt(canvas, artId, { isCurse = false, isBack = false, isLocked = false } = {}) {
  if (!canvas) return;
  canvas.width = ART_W;
  canvas.height = ART_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.imageSmoothingEnabled = false;

  if (isBack) {
    // Mysterious dithered retro card back with bold pixel "?" (+ pixel padlock if locked!)
    ctx.fillStyle = isLocked ? '#24301f' : LCD.dark;
    ctx.fillRect(0, 0, ART_W, ART_H);
    ctx.fillStyle = isLocked ? '#1a2417' : '#2d3b26';
    for (let y = 0; y < ART_H; y++) {
      for (let x = (y & 1); x < ART_W; x += 2) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // Inner frame ornament
    const frameCol = isLocked ? '#8a99a8' : LCD.light;
    px(ctx, 2, 2, 20, 1, frameCol);
    px(ctx, 2, 15, 20, 1, frameCol);
    px(ctx, 2, 2, 1, 14, frameCol);
    px(ctx, 21, 2, 1, 14, frameCol);

    if (isLocked) {
      // Bold pixel padlock centered for locked Shop/Boss cards
      px(ctx, 9, 4, 6, 4, '#cfd9e3');
      px(ctx, 10, 5, 4, 3, '#1a2417');
      px(ctx, 7, 8, 10, 6, LCD.darkest);
      px(ctx, 8, 9, 8, 4, '#cfd9e3');
      px(ctx, 8, 9, 8, 1, '#eef5fa');
      px(ctx, 11, 10, 2, 2, LCD.darkest);
      // Small "?" beside lock
      px(ctx, 18, 4, 2, 1, LCD.lightest);
      px(ctx, 19, 5, 1, 1, LCD.lightest);
      px(ctx, 18, 7, 1, 1, LCD.lightest);
      return;
    }

    // Bold centered pixel "?"
    const q = [
      ' 1111 ',
      '11  11',
      '    11',
      '   11 ',
      '  11  ',
      '  11  ',
      '      ',
      '  11  ',
    ];
    for (let r = 0; r < q.length; r++) {
      for (let c = 0; c < q[r].length; c++) {
        if (q[r][c] === '1') {
          px(ctx, 10 + c, 5 + r, 1, 1, LCD.darkest);
          px(ctx, 9 + c, 4 + r, 1, 1, LCD.lightest);
        }
      }
    }
    return;
  }

  drawDitherBackdrop(ctx, isCurse);

  switch (artId) {
    case 'oil_drop': {
      // Glossy dark oil slick + falling droplet
      px(ctx, 4, 13, 16, 3, '#1a130c');
      px(ctx, 6, 12, 12, 2, '#2b2016');
      px(ctx, 8, 13, 4, 1, '#6b5038');
      // Big teardrop
      px(ctx, 11, 2, 2, 2, LCD.darkest);
      px(ctx, 10, 4, 4, 2, LCD.darkest);
      px(ctx, 9, 6, 6, 4, LCD.darkest);
      px(ctx, 10, 10, 4, 1, LCD.darkest);
      px(ctx, 11, 4, 2, 2, '#3a2a1d');
      px(ctx, 10, 6, 4, 3, '#2b2016');
      px(ctx, 10, 6, 1, 2, '#8a6644');
      break;
    }

    case 'fire_flame': {
      // Layered blazing pixel flame over dark embers
      px(ctx, 5, 14, 14, 2, '#4a1808');
      px(ctx, 7, 13, 10, 2, '#99280a');
      // Outer red-orange flame silhouette
      px(ctx, 11, 2, 2, 2, '#d93814');
      px(ctx, 10, 4, 4, 2, '#e64c12');
      px(ctx, 8, 6, 8, 3, '#ff6a14');
      px(ctx, 7, 9, 10, 4, '#e64c12');
      px(ctx, 6, 7, 2, 3, '#ff6a14');
      px(ctx, 16, 8, 2, 3, '#d93814');
      // Inner hot yellow core
      px(ctx, 11, 6, 2, 2, '#ffbd26');
      px(ctx, 10, 8, 4, 4, '#ffeb57');
      px(ctx, 11, 10, 2, 3, '#fff9b3');
      // Rising sparks
      px(ctx, 7, 3, 1, 1, '#ffbd26');
      px(ctx, 17, 4, 1, 1, '#ff6a14');
      break;
    }

    case 'acid_flask': {
      // Erlenmeyer flask with neon green bubbling acid
      px(ctx, 10, 2, 4, 1, LCD.darkest);
      px(ctx, 10, 3, 1, 4, LCD.darkest);
      px(ctx, 13, 3, 1, 4, LCD.darkest);
      px(ctx, 11, 3, 2, 4, LCD.highlight);
      // Flask body outline
      px(ctx, 9, 7, 6, 1, LCD.darkest);
      px(ctx, 7, 8, 10, 6, LCD.darkest);
      px(ctx, 8, 8, 8, 5, '#c8d6bd');
      // Toxic green acid fill
      px(ctx, 8, 10, 8, 3, '#43b82e');
      px(ctx, 8, 10, 8, 1, '#82ff59');
      px(ctx, 9, 11, 2, 1, '#bfff78');
      px(ctx, 13, 12, 2, 1, '#2a7d1c');
      // Rising acid bubbles
      px(ctx, 11, 5, 1, 1, '#66eb4e');
      px(ctx, 15, 4, 2, 2, '#43b82e');
      px(ctx, 15, 4, 1, 1, '#bfff78');
      break;
    }

    case 'poison_vial': {
      // Round toxic purple potion + fumes
      px(ctx, 10, 2, 4, 2, '#6b5038'); // cork
      px(ctx, 9, 4, 6, 1, LCD.darkest);
      px(ctx, 7, 5, 10, 9, LCD.darkest);
      px(ctx, 8, 6, 8, 7, '#7c24ad');
      px(ctx, 8, 6, 8, 2, '#b854f0');
      px(ctx, 9, 7, 2, 2, '#e8baff');
      // Mini skull mark on bottle
      px(ctx, 11, 9, 3, 2, LCD.lightest);
      px(ctx, 11, 10, 1, 1, LCD.darkest);
      px(ctx, 13, 10, 1, 1, LCD.darkest);
      // Floating poison bubbles
      px(ctx, 5, 4, 2, 2, '#9b3bd1');
      px(ctx, 5, 4, 1, 1, '#df9eff');
      px(ctx, 18, 6, 2, 2, '#9b3bd1');
      break;
    }

    case 'lightning_coil': {
      // Tesla tower emitting jagged electric bolts
      px(ctx, 10, 11, 4, 4, LCD.darkest);
      px(ctx, 11, 6, 2, 6, LCD.darkest);
      px(ctx, 11, 7, 2, 4, '#cfd9e3');
      px(ctx, 9, 4, 6, 3, LCD.darkest);
      px(ctx, 10, 5, 4, 1, '#5ceeff');
      // Left & right jagged cyan/white/yellow arcs
      px(ctx, 4, 5, 3, 1, '#38d9ff');
      px(ctx, 6, 6, 3, 1, '#ffffff');
      px(ctx, 3, 7, 3, 1, '#fff466');
      px(ctx, 15, 5, 3, 1, '#38d9ff');
      px(ctx, 17, 6, 3, 1, '#ffffff');
      px(ctx, 18, 8, 3, 1, '#fff466');
      px(ctx, 11, 2, 2, 2, '#fff466');
      break;
    }

    case 'steel_beam': {
      // Heavy riveted silver steel barricade
      px(ctx, 3, 5, 18, 9, LCD.darkest);
      px(ctx, 4, 6, 16, 7, '#99a8b5');
      px(ctx, 4, 6, 16, 2, '#e2ebf2');
      px(ctx, 4, 11, 16, 2, '#697885');
      // Diagonal metallic sheen
      px(ctx, 7, 8, 2, 3, '#eef5fa');
      px(ctx, 14, 8, 2, 3, '#d0dce6');
      // Rivets
      px(ctx, 5, 7, 1, 1, LCD.darkest);
      px(ctx, 18, 7, 1, 1, LCD.darkest);
      px(ctx, 5, 11, 1, 1, LCD.darkest);
      px(ctx, 18, 11, 1, 1, LCD.darkest);
      break;
    }

    case 'napalm_bomb': {
      // Blazing oil barrel + huge inferno explosion
      px(ctx, 8, 8, 8, 7, LCD.darkest);
      px(ctx, 9, 9, 6, 5, '#2b2016');
      px(ctx, 9, 11, 6, 1, '#d93814');
      // Roaring napalm flames around barrel
      px(ctx, 6, 5, 12, 4, '#ff6a14');
      px(ctx, 9, 2, 6, 4, '#ffbd26');
      px(ctx, 10, 4, 4, 4, '#fff275');
      px(ctx, 4, 9, 3, 4, '#e04810');
      px(ctx, 17, 9, 3, 4, '#e04810');
      px(ctx, 5, 3, 2, 2, '#ff6a14');
      px(ctx, 18, 4, 2, 2, '#ffbd26');
      break;
    }

    case 'acid_blast': {
      // Explosive green-orange acid detonation
      px(ctx, 7, 4, 10, 10, '#e65c14');
      px(ctx, 5, 6, 14, 6, '#48c932');
      px(ctx, 8, 5, 8, 8, '#82ff59');
      px(ctx, 10, 7, 4, 4, '#fff68f');
      // Outward blast rays
      px(ctx, 3, 3, 2, 2, '#66eb4e');
      px(ctx, 19, 3, 2, 2, '#ff7b1c');
      px(ctx, 3, 12, 2, 2, '#ff7b1c');
      px(ctx, 19, 12, 2, 2, '#66eb4e');
      break;
    }

    case 'high_voltage': {
      // Electrified steel fence with crackling arcs
      px(ctx, 3, 7, 18, 5, LCD.darkest);
      px(ctx, 4, 8, 16, 3, '#b8c8d6');
      px(ctx, 4, 8, 16, 1, '#e6f2fa');
      // Zigzag high-voltage arcs above & below
      px(ctx, 5, 4, 3, 2, '#38d9ff');
      px(ctx, 8, 6, 2, 1, '#ffffff');
      px(ctx, 11, 3, 3, 2, '#fff466');
      px(ctx, 13, 5, 2, 2, '#38d9ff');
      px(ctx, 16, 4, 3, 2, '#ffffff');
      px(ctx, 7, 12, 3, 2, '#fff466');
      px(ctx, 14, 12, 3, 2, '#38d9ff');
      break;
    }

    case 'ink_wall': {
      drawMiniTank(ctx, '#384830', '#637858', '#162014');
      break;
    }
    case 'tank_oil': {
      drawMiniTank(ctx, '#2b2016', '#6b5038', '#140e09');
      break;
    }
    case 'tank_fire': {
      drawMiniTank(ctx, '#e04810', '#ffeb57', '#8f1f08');
      break;
    }
    case 'tank_acid': {
      drawMiniTank(ctx, '#43b82e', '#bfff78', '#226b16');
      break;
    }
    case 'tank_poison': {
      drawMiniTank(ctx, '#8f30c4', '#df9eff', '#511673');
      break;
    }
    case 'tank_lightning': {
      drawMiniTank(ctx, '#38d9ff', '#fff466', '#167594');
      break;
    }
    case 'tank_ice': {
      drawMiniTank(ctx, '#64c8eb', '#e6fbff', '#25769c');
      break;
    }
    case 'tank_gravity': {
      drawMiniTank(ctx, '#0d0a14', '#ff7eb6', '#e03c8a');
      break;
    }

    case 'thick_brush': {
      // Wide bold pixel brush painting thick stone wall
      px(ctx, 3, 10, 12, 5, LCD.darkest);
      px(ctx, 4, 11, 10, 3, LCD.dark);
      px(ctx, 4, 11, 4, 1, '#586e4c');
      // Angled pixel brush handle & tip
      px(ctx, 15, 3, 5, 3, LCD.darkest);
      px(ctx, 16, 4, 3, 1, '#8a6644');
      px(ctx, 13, 6, 4, 3, LCD.darkest);
      px(ctx, 14, 7, 2, 1, '#cfd9e3');
      px(ctx, 11, 8, 4, 3, LCD.darkest);
      break;
    }

    case 'fortress_wall': {
      // Reinforced castle battlements with steel plating
      px(ctx, 3, 4, 4, 3, LCD.darkest);
      px(ctx, 10, 4, 4, 3, LCD.darkest);
      px(ctx, 17, 4, 4, 3, LCD.darkest);
      px(ctx, 3, 7, 18, 8, LCD.darkest);
      px(ctx, 4, 5, 2, 2, '#99a8b5');
      px(ctx, 11, 5, 2, 2, '#99a8b5');
      px(ctx, 18, 5, 2, 2, '#99a8b5');
      px(ctx, 4, 8, 16, 6, LCD.dark);
      px(ctx, 4, 8, 16, 1, '#cfd9e3');
      px(ctx, 6, 10, 4, 2, '#536648');
      px(ctx, 13, 10, 5, 2, '#536648');
      break;
    }

    case 'thorn_wall': {
      // Stone wall bristling with sharp spikes
      px(ctx, 4, 8, 16, 7, LCD.darkest);
      px(ctx, 5, 9, 14, 5, LCD.dark);
      // Sharp spikes across top
      for (const sx of [5, 9, 13, 17]) {
        px(ctx, sx, 6, 2, 2, LCD.darkest);
        px(ctx, sx, 4, 1, 2, '#e2ebf2');
      }
      // Splinter sparks
      px(ctx, 7, 3, 1, 1, '#ffbd26');
      px(ctx, 16, 2, 1, 1, '#ffbd26');
      break;
    }

    case 'gold_coin': {
      // Stamped retro gold coin with shine
      px(ctx, 8, 3, 8, 11, LCD.darkest);
      px(ctx, 7, 5, 10, 7, LCD.darkest);
      px(ctx, 9, 4, 6, 9, '#d9a426');
      px(ctx, 8, 5, 8, 7, '#e8b931');
      px(ctx, 9, 5, 2, 3, '#fff08a');
      px(ctx, 11, 6, 2, 5, '#9e7011');
      px(ctx, 16, 3, 2, 2, '#fff5a6');
      break;
    }

    case 'ink_shield': {
      // Cyan-rimmed pixel shield protecting a mini heart
      px(ctx, 7, 3, 10, 8, LCD.darkest);
      px(ctx, 8, 11, 8, 2, LCD.darkest);
      px(ctx, 10, 13, 4, 2, LCD.darkest);
      px(ctx, 8, 4, 8, 7, '#2488b8');
      px(ctx, 9, 11, 6, 2, '#1d6f96');
      px(ctx, 8, 4, 8, 1, '#7ce8ff');
      // Mini heart inside shield
      px(ctx, 10, 6, 1, 1, '#df2929');
      px(ctx, 13, 6, 1, 1, '#df2929');
      px(ctx, 10, 7, 4, 2, '#df2929');
      px(ctx, 11, 9, 2, 1, '#df2929');
      break;
    }

    case 'gold_crown': {
      // Royal gold crown over coins (Mogul)
      px(ctx, 5, 6, 14, 7, LCD.darkest);
      px(ctx, 6, 4, 2, 3, LCD.darkest);
      px(ctx, 11, 3, 2, 4, LCD.darkest);
      px(ctx, 16, 4, 2, 3, LCD.darkest);
      px(ctx, 6, 7, 12, 5, '#e8b931');
      px(ctx, 6, 5, 2, 2, '#fff08a');
      px(ctx, 11, 4, 2, 3, '#fff08a');
      px(ctx, 16, 5, 2, 2, '#fff08a');
      // Jewels on crown band
      px(ctx, 8, 9, 2, 2, '#c92a2a');
      px(ctx, 11, 9, 2, 2, '#2488b8');
      px(ctx, 14, 9, 2, 2, '#c92a2a');
      break;
    }

    case 'heart_plus': {
      drawPixelHeart(ctx, 6, 5);
      // Crisp white/green "+" badge
      px(ctx, 15, 4, 5, 5, LCD.darkest);
      px(ctx, 17, 5, 1, 3, '#ffffff');
      px(ctx, 16, 6, 3, 1, '#ffffff');
      break;
    }

    case 'heart_heal': {
      drawPixelHeart(ctx, 8, 5, '#df2929', '#ffb3b3', '#9e1919');
      // Healing sparkles around heart
      px(ctx, 4, 5, 3, 1, '#ffffff');
      px(ctx, 5, 4, 1, 3, '#ffffff');
      px(ctx, 17, 8, 3, 1, '#bfff78');
      px(ctx, 18, 7, 1, 3, '#bfff78');
      break;
    }

    case 'curse_dropouts': {
      // Broken dashed cursed line with crimson drips & skull eye
      px(ctx, 3, 8, 5, 3, '#a8b896');
      px(ctx, 10, 8, 4, 3, '#c92a2a');
      px(ctx, 16, 8, 5, 3, '#a8b896');
      px(ctx, 8, 11, 1, 3, '#c92a2a');
      px(ctx, 14, 11, 1, 3, '#c92a2a');
      // Cursed dark skull mark above
      px(ctx, 9, 2, 6, 5, '#a8b896');
      px(ctx, 10, 4, 1, 1, '#162014');
      px(ctx, 13, 4, 1, 1, '#162014');
      break;
    }

    case 'curse_ruler': {
      // Rigid steel straightedge ruler with crimson lock ticks
      px(ctx, 3, 6, 18, 6, '#cfd9e3');
      px(ctx, 3, 6, 18, 1, '#ffffff');
      px(ctx, 3, 11, 18, 1, '#697885');
      for (let rx = 5; rx <= 19; rx += 3) {
        px(ctx, rx, 7, 1, rx % 2 === 0 ? 3 : 2, '#162014');
      }
      // Red curse X
      px(ctx, 10, 2, 1, 1, '#df2929');
      px(ctx, 13, 2, 1, 1, '#df2929');
      px(ctx, 11, 3, 2, 1, '#df2929');
      px(ctx, 10, 4, 1, 1, '#df2929');
      px(ctx, 13, 4, 1, 1, '#df2929');
      break;
    }

    case 'curse_glass': {
      // Cracked crimson glass heart (Glass Cannon)
      drawPixelHeart(ctx, 8, 4, '#df2929', '#ffb8b8', '#7a1212');
      // Jagged bright crack down the middle
      px(ctx, 11, 5, 1, 2, '#162014');
      px(ctx, 12, 7, 1, 2, '#ffffff');
      px(ctx, 11, 9, 1, 2, '#162014');
      // Shatter shards
      px(ctx, 5, 6, 2, 1, '#ff9494');
      px(ctx, 17, 7, 2, 1, '#ff9494');
      break;
    }

    // --- 6 Exclusive Shop Scratch-Off Card Motifs ---
    case 'shop_spark': {
      // Lightning bolt striking dark oil slick & igniting orange flame
      px(ctx, 3, 13, 18, 3, '#2b2016');
      px(ctx, 11, 2, 3, 2, '#5ceeff');
      px(ctx, 9, 4, 4, 2, '#ffffff');
      px(ctx, 11, 6, 3, 2, '#fff466');
      px(ctx, 10, 8, 2, 3, '#5ceeff');
      // Ignition flames bursting from oil
      px(ctx, 6, 9, 12, 4, '#e64c12');
      px(ctx, 8, 10, 8, 3, '#ffbd26');
      px(ctx, 10, 11, 4, 2, '#fff9b3');
      break;
    }

    case 'shop_reflex': {
      // Silver steel wall rebounding jagged bright crimson/white spikes
      px(ctx, 4, 8, 16, 7, LCD.darkest);
      px(ctx, 5, 9, 14, 5, '#b8c8d6');
      px(ctx, 5, 9, 14, 1, '#ffffff');
      for (const sx of [6, 11, 16]) {
        px(ctx, sx, 4, 2, 4, '#ffffff');
        px(ctx, sx, 3, 1, 2, '#ff6b6b');
      }
      px(ctx, 3, 6, 2, 2, '#ffbd26');
      px(ctx, 19, 6, 2, 2, '#ffbd26');
      break;
    }

    case 'shop_plague': {
      // Poison skull cloud leaping to 2 targets
      px(ctx, 9, 4, 6, 6, '#7c24ad');
      px(ctx, 10, 5, 4, 4, '#df9eff');
      px(ctx, 10, 6, 1, 1, LCD.darkest);
      px(ctx, 13, 6, 1, 1, LCD.darkest);
      // Jumping purple arcs left & right
      px(ctx, 4, 9, 4, 4, '#9b3bd1');
      px(ctx, 5, 10, 2, 2, '#f5dbff');
      px(ctx, 16, 9, 4, 4, '#9b3bd1');
      px(ctx, 17, 10, 2, 2, '#f5dbff');
      px(ctx, 7, 7, 2, 1, '#df9eff');
      px(ctx, 15, 7, 2, 1, '#df9eff');
      break;
    }

    case 'shop_stash': {
      // Overflowing retro pixel piggy/vault chest of gold coins
      px(ctx, 5, 6, 14, 9, LCD.darkest);
      px(ctx, 6, 7, 12, 7, '#6b5038');
      px(ctx, 6, 7, 12, 2, '#997352');
      px(ctx, 6, 10, 12, 1, LCD.darkest);
      // Gold coins spilling out top
      px(ctx, 8, 4, 8, 3, '#e8b931');
      px(ctx, 9, 3, 6, 2, '#fff08a');
      px(ctx, 11, 9, 2, 3, '#e8b931');
      break;
    }

    case 'shop_ash': {
      // Burning embers melting into glowing neon-green acid puddle
      px(ctx, 4, 12, 16, 4, '#43b82e');
      px(ctx, 6, 12, 12, 2, '#82ff59');
      px(ctx, 8, 5, 8, 6, '#e64c12');
      px(ctx, 10, 3, 4, 5, '#ffbd26');
      px(ctx, 11, 6, 2, 3, '#fff9b3');
      px(ctx, 7, 10, 2, 2, '#bfff78');
      px(ctx, 15, 10, 2, 2, '#bfff78');
      break;
    }

    case 'shop_architect': {
      // Golden compass & pixel blueprint fortress
      px(ctx, 4, 8, 16, 7, LCD.darkest);
      px(ctx, 5, 9, 14, 5, '#384830');
      px(ctx, 5, 9, 14, 1, '#e8b931');
      px(ctx, 7, 4, 10, 4, LCD.darkest);
      px(ctx, 8, 5, 8, 2, '#e8b931');
      px(ctx, 11, 2, 2, 3, '#fff08a');
      px(ctx, 7, 11, 3, 2, '#cfd9e3');
      px(ctx, 14, 11, 3, 2, '#cfd9e3');
      break;
    }

    // --- 7 Exclusive Legendary Boss Signature Card Motifs ---
    case 'boss_koloss': {
      // Massive crimson-armored Koloss bastion wall & glowing eyes
      px(ctx, 4, 4, 16, 11, LCD.darkest);
      px(ctx, 5, 5, 14, 9, '#7a1226');
      px(ctx, 5, 5, 14, 2, '#c92a42');
      px(ctx, 8, 8, 2, 2, '#fff08a');
      px(ctx, 14, 8, 2, 2, '#fff08a');
      px(ctx, 7, 12, 10, 2, '#cfd9e3');
      break;
    }

    case 'boss_mutter': {
      // Violet Swarm-Mother hive emitting shockwave rings
      px(ctx, 8, 5, 8, 8, LCD.darkest);
      px(ctx, 9, 6, 6, 6, '#7c248f');
      px(ctx, 10, 7, 4, 4, '#d975f0');
      px(ctx, 11, 8, 2, 2, '#fff48a');
      // Outward shockwave pixels
      px(ctx, 4, 7, 2, 4, '#c46bff');
      px(ctx, 18, 7, 2, 4, '#c46bff');
      px(ctx, 10, 2, 4, 2, '#c46bff');
      break;
    }

    case 'boss_phase': {
      // Spectral cyan phase shield around glowing core
      px(ctx, 6, 3, 12, 12, '#1d6f96');
      px(ctx, 7, 4, 10, 10, '#38bdf8');
      px(ctx, 8, 5, 8, 8, '#c9f3ff');
      px(ctx, 10, 7, 4, 4, '#ffffff');
      px(ctx, 4, 6, 1, 6, '#7ce8ff');
      px(ctx, 19, 6, 1, 6, '#7ce8ff');
      break;
    }

    case 'boss_trickster': {
      // Golden Trickster jester card & dice emblem
      px(ctx, 6, 3, 12, 12, LCD.darkest);
      px(ctx, 7, 4, 10, 10, '#f59e0b');
      px(ctx, 8, 5, 8, 8, '#fef08a');
      px(ctx, 9, 6, 2, 2, LCD.darkest);
      px(ctx, 13, 6, 2, 2, LCD.darkest);
      px(ctx, 11, 9, 2, 2, '#c92a2a');
      px(ctx, 4, 4, 2, 2, '#fff48a');
      px(ctx, 18, 11, 2, 2, '#fff48a');
      break;
    }

    case 'boss_assassine': {
      // Crimson precision twin pixel daggers crossing
      px(ctx, 5, 4, 3, 3, '#eef5fa');
      px(ctx, 8, 7, 3, 3, '#cfd9e3');
      px(ctx, 11, 10, 4, 4, '#dc2626');
      px(ctx, 16, 4, 3, 3, '#eef5fa');
      px(ctx, 13, 7, 3, 3, '#cfd9e3');
      px(ctx, 9, 10, 4, 4, '#dc2626');
      px(ctx, 11, 8, 2, 2, '#fff08a');
      break;
    }

    case 'boss_magier': {
      // Arcane indigo elemental prism orb radiating fire/cyan/green
      px(ctx, 8, 4, 8, 10, LCD.darkest);
      px(ctx, 9, 5, 6, 8, '#4338ca');
      px(ctx, 10, 6, 4, 6, '#818cf8');
      px(ctx, 11, 7, 2, 3, '#ffffff');
      px(ctx, 4, 5, 2, 2, '#ff6a14');
      px(ctx, 18, 5, 2, 2, '#38d9ff');
      px(ctx, 11, 2, 2, 2, '#66eb4e');
      break;
    }

    case 'boss_schatten': {
      // Void purple-black shadow ink wall with glowing magenta eyes
      px(ctx, 4, 5, 16, 10, '#09070d');
      px(ctx, 5, 6, 14, 8, '#2b1d42');
      px(ctx, 5, 6, 14, 1, '#a855f7');
      px(ctx, 8, 9, 2, 2, '#f0abfc');
      px(ctx, 14, 9, 2, 2, '#f0abfc');
      px(ctx, 6, 3, 2, 2, '#e879f9');
      px(ctx, 16, 3, 2, 2, '#e879f9');
      break;
    }

    case 'boss_eraser': {
      // Two-tone retro pink/blue eraser block leaving gleaming reinforced ink crumbs
      px(ctx, 4, 4, 16, 10, LCD.darkest);
      px(ctx, 5, 5, 9, 8, '#d96c88');
      px(ctx, 5, 5, 9, 2, '#f5a6ba');
      px(ctx, 13, 5, 2, 8, '#e6edd8');
      px(ctx, 15, 5, 4, 8, '#3e6d9e');
      // Glowing eyes & eraser crumbs
      px(ctx, 7, 8, 2, 2, '#ffe852');
      px(ctx, 11, 8, 2, 2, '#ffe852');
      px(ctx, 3, 14, 2, 1, '#ffffff');
      px(ctx, 18, 14, 3, 1, '#ffffff');
      px(ctx, 11, 2, 2, 2, '#fff08a');
      break;
    }

    case 'boss_chrono': {
      // Golden brass clockwork dial with spinning hands & cyan time aura
      px(ctx, 7, 3, 10, 12, LCD.darkest);
      px(ctx, 5, 5, 14, 8, LCD.darkest);
      px(ctx, 8, 4, 8, 10, '#d9a426');
      px(ctx, 6, 6, 12, 6, '#f2d06b');
      px(ctx, 8, 6, 8, 6, '#e6edd8');
      // Clock hands
      px(ctx, 11, 6, 2, 4, LCD.darkest);
      px(ctx, 12, 9, 3, 1, '#c92a2a');
      // Side gears & cyan time sparks
      px(ctx, 3, 7, 2, 4, '#b88a24');
      px(ctx, 19, 7, 2, 4, '#b88a24');
      px(ctx, 4, 3, 2, 2, '#38bdf8');
      px(ctx, 18, 3, 2, 2, '#38bdf8');
      break;
    }

    // --- Phase 3: 18 Bespoke 24x18 Retro-LCD Card Motifs ---
    case 'ice_crystal': {
      // Crisp geometric pixel snowflake / frost crystal spire
      px(ctx, 11, 2, 2, 13, '#1f5b73');
      px(ctx, 5, 7, 14, 2, '#1f5b73');
      px(ctx, 11, 3, 2, 11, '#5bc0de');
      px(ctx, 6, 7, 12, 2, '#5bc0de');
      px(ctx, 8, 4, 2, 2, '#9be7ff');
      px(ctx, 14, 4, 2, 2, '#9be7ff');
      px(ctx, 8, 10, 2, 2, '#9be7ff');
      px(ctx, 14, 10, 2, 2, '#9be7ff');
      px(ctx, 11, 7, 2, 2, '#ffffff');
      px(ctx, 11, 3, 1, 2, '#ffffff');
      px(ctx, 4, 4, 1, 1, '#e0faff');
      px(ctx, 19, 11, 1, 1, '#e0faff');
      break;
    }

    case 'thermo_blast': {
      // Fire + Ice colliding into a white-hot steam explosion
      px(ctx, 3, 6, 7, 6, '#e64c12');
      px(ctx, 4, 7, 4, 4, '#ffbd26');
      px(ctx, 14, 6, 7, 6, '#3b95b8');
      px(ctx, 16, 7, 4, 4, '#9be7ff');
      // Central steam shockwave
      px(ctx, 9, 3, 6, 11, '#ffffff');
      px(ctx, 10, 5, 4, 7, '#d4f1f9');
      px(ctx, 11, 7, 2, 3, '#fff475');
      px(ctx, 7, 2, 2, 2, '#ffffff');
      px(ctx, 15, 2, 2, 2, '#ffffff');
      break;
    }

    case 'ice_shards': {
      // 3 sharp jagged flying ice splinters radiating outward
      px(ctx, 9, 9, 6, 5, '#2b6d85');
      px(ctx, 10, 10, 4, 3, '#9be7ff');
      // Top-left shard
      px(ctx, 4, 3, 4, 2, '#5bc0de');
      px(ctx, 5, 4, 3, 2, '#e0faff');
      // Top-center shard
      px(ctx, 11, 2, 2, 5, '#5bc0de');
      px(ctx, 11, 2, 1, 4, '#ffffff');
      // Top-right shard
      px(ctx, 16, 4, 4, 2, '#5bc0de');
      px(ctx, 16, 5, 3, 2, '#e0faff');
      break;
    }

    case 'twin_flasks': {
      // Bubbling twin green Acid + purple Poison beakers with x3 pips
      px(ctx, 4, 5, 6, 9, LCD.darkest);
      px(ctx, 5, 6, 4, 7, '#43b82e');
      px(ctx, 5, 6, 4, 2, '#bfff78');
      px(ctx, 14, 5, 6, 9, LCD.darkest);
      px(ctx, 15, 6, 4, 7, '#8f30c4');
      px(ctx, 15, 6, 4, 2, '#df9eff');
      // Connecting glass bridge + 3 potency droplets
      px(ctx, 10, 8, 4, 2, '#cfd9e3');
      px(ctx, 6, 2, 2, 2, '#82ff59');
      px(ctx, 11, 3, 2, 2, '#ffffff');
      px(ctx, 16, 2, 2, 2, '#df9eff');
      break;
    }

    case 'oil_swamp': {
      // Deep glossy oil bog with rising embers
      px(ctx, 2, 10, 20, 5, '#17110b');
      px(ctx, 4, 9, 16, 3, '#2b2016');
      px(ctx, 6, 11, 5, 1, '#6b5038');
      px(ctx, 13, 12, 4, 1, '#6b5038');
      // Flickering flame tongues licking the bog
      px(ctx, 7, 5, 3, 4, '#e64c12');
      px(ctx, 8, 4, 1, 3, '#ffeb57');
      px(ctx, 14, 4, 3, 5, '#ff6a14');
      px(ctx, 15, 3, 1, 4, '#fff275');
      break;
    }

    case 'catalyst_break': {
      // Cracked blue enemy shield dissolving under bright green acid
      px(ctx, 7, 3, 10, 10, LCD.darkest);
      px(ctx, 8, 4, 8, 8, '#3a5f8f');
      px(ctx, 8, 4, 8, 1, '#8fb8eb');
      // Acid crack splitting the shield in two
      px(ctx, 11, 3, 2, 4, '#43b82e');
      px(ctx, 10, 7, 3, 3, '#82ff59');
      px(ctx, 12, 10, 2, 4, '#43b82e');
      px(ctx, 5, 12, 14, 2, '#43b82e');
      px(ctx, 7, 12, 10, 1, '#bfff78');
      break;
    }

    case 'scrap_recycler': {
      // Crumbled stone bricks feeding into a pixel ink vial
      px(ctx, 3, 9, 4, 4, LCD.darkest);
      px(ctx, 4, 10, 2, 2, '#586e4c');
      px(ctx, 6, 12, 4, 3, LCD.darkest);
      px(ctx, 7, 13, 2, 1, '#697885');
      // Recycle arrow -> ink canister
      px(ctx, 9, 7, 4, 2, '#eef5fa');
      px(ctx, 11, 6, 2, 4, '#eef5fa');
      px(ctx, 14, 4, 7, 10, LCD.darkest);
      px(ctx, 15, 5, 5, 8, LCD.lightest);
      px(ctx, 15, 8, 5, 5, '#384830');
      px(ctx, 16, 9, 1, 3, '#c4d4b2');
      break;
    }

    case 'chain_arc': {
      // 3 dark targets linked by razor-sharp branching lightning bolts
      px(ctx, 3, 9, 4, 4, LCD.darkest);
      px(ctx, 10, 4, 4, 4, LCD.darkest);
      px(ctx, 17, 9, 4, 4, LCD.darkest);
      // Electric chain arcs between targets
      px(ctx, 6, 8, 3, 1, '#38d9ff');
      px(ctx, 8, 7, 3, 1, '#ffffff');
      px(ctx, 14, 6, 3, 1, '#38d9ff');
      px(ctx, 15, 7, 3, 1, '#fff466');
      px(ctx, 7, 11, 10, 1, '#38d9ff');
      px(ctx, 11, 10, 2, 2, '#fff466');
      break;
    }

    case 'elem_surge': {
      // Cracked stone base unleashing a blazing multi-element energy orb
      px(ctx, 4, 12, 6, 3, '#384830');
      px(ctx, 14, 12, 6, 3, '#384830');
      px(ctx, 9, 4, 6, 7, '#ff6a14');
      px(ctx, 8, 5, 8, 5, '#38d9ff');
      px(ctx, 10, 5, 4, 5, '#ffeb57');
      px(ctx, 11, 6, 2, 3, '#ffffff');
      px(ctx, 5, 4, 2, 2, '#ff6a14');
      px(ctx, 17, 4, 2, 2, '#66eb4e');
      break;
    }

    case 'overload_coil': {
      // Twin overcharged golden-cyan Tesla coils sparking rapidly
      px(ctx, 5, 7, 4, 8, LCD.darkest);
      px(ctx, 6, 8, 2, 6, '#cfd9e3');
      px(ctx, 15, 7, 4, 8, LCD.darkest);
      px(ctx, 16, 8, 2, 6, '#cfd9e3');
      px(ctx, 5, 5, 4, 2, '#ffe74c');
      px(ctx, 15, 5, 4, 2, '#ffe74c');
      // Double arc between coils
      px(ctx, 9, 5, 6, 1, '#ffffff');
      px(ctx, 10, 6, 4, 1, '#38d9ff');
      px(ctx, 9, 8, 6, 1, '#fff466');
      px(ctx, 11, 3, 2, 2, '#ffffff');
      break;
    }

    case 'gravity_well': {
      // Deep Singularity Black core framed by glowing Neon-Magenta/Rosé Event Horizon + inward streaks
      px(ctx, 6, 3, 12, 11, '#e03c8a');
      px(ctx, 7, 4, 10, 9, '#ff7eb6');
      px(ctx, 8, 5, 8, 7, '#0d0a14');
      px(ctx, 10, 7, 4, 3, '#050308');
      px(ctx, 11, 8, 2, 1, '#ff7eb6');
      // Accelerating inward suction streaks
      px(ctx, 2, 8, 3, 1, '#ff7eb6');
      px(ctx, 19, 8, 3, 1, '#ff7eb6');
      px(ctx, 11, 1, 2, 2, '#ffffff');
      px(ctx, 11, 14, 2, 2, '#ffffff');
      px(ctx, 4, 5, 2, 1, '#ffffff');
      px(ctx, 18, 11, 2, 1, '#ffffff');
      break;
    }

    case 'event_horizon': {
      // Singularity Black hole with bright Neon-Rosé Event Horizon ringed by DoT sparks
      px(ctx, 7, 4, 10, 10, '#e03c8a');
      px(ctx, 8, 5, 8, 8, '#ff7eb6');
      px(ctx, 9, 6, 6, 6, '#0d0a14');
      px(ctx, 11, 8, 2, 2, '#ffffff');
      // Orbiting DoT sparks (fire, acid, poison)
      px(ctx, 4, 5, 2, 2, '#ff6a14');
      px(ctx, 18, 5, 2, 2, '#66eb4e');
      px(ctx, 5, 12, 2, 2, '#df9eff');
      px(ctx, 17, 12, 2, 2, '#ffeb57');
      break;
    }

    case 'golden_armor': {
      // Gold-plated stone bastion wall gleaming with rivets
      px(ctx, 3, 5, 18, 10, LCD.darkest);
      px(ctx, 4, 6, 16, 8, '#c7921e');
      px(ctx, 4, 6, 16, 2, '#fff08a');
      px(ctx, 4, 12, 16, 2, '#8a600e');
      px(ctx, 6, 9, 4, 2, '#e8b931');
      px(ctx, 13, 9, 5, 2, '#e8b931');
      px(ctx, 5, 7, 1, 1, LCD.darkest);
      px(ctx, 18, 7, 1, 1, LCD.darkest);
      break;
    }

    case 'voltage_pole': {
      // Singularity Black + Neon-Magenta horizon charged by a cyan-gold lightning pillar
      px(ctx, 5, 6, 14, 8, '#e03c8a');
      px(ctx, 6, 7, 12, 6, '#0d0a14');
      // Central high-voltage lightning rod
      px(ctx, 11, 2, 2, 13, '#38d9ff');
      px(ctx, 11, 3, 1, 11, '#ffffff');
      // Horizontal shock arcs inside field
      px(ctx, 6, 9, 5, 1, '#fff466');
      px(ctx, 13, 10, 5, 1, '#fff466');
      px(ctx, 4, 4, 2, 2, '#ff7eb6');
      px(ctx, 18, 4, 2, 2, '#ff7eb6');
      break;
    }

    case 'compound_gold': {
      // Ascending pixel bar-chart stacks of gleaming gold coins
      px(ctx, 4, 11, 4, 4, LCD.darkest);
      px(ctx, 5, 12, 2, 2, '#d9a426');
      px(ctx, 10, 8, 4, 7, LCD.darkest);
      px(ctx, 11, 9, 2, 5, '#e8b931');
      px(ctx, 16, 4, 4, 11, LCD.darkest);
      px(ctx, 17, 5, 2, 9, '#fff08a');
      // Upward growth pixel arrow
      px(ctx, 5, 8, 3, 1, '#fff08a');
      px(ctx, 8, 6, 3, 1, '#fff08a');
      px(ctx, 11, 4, 3, 1, '#ffffff');
      break;
    }

    case 'blood_ink': {
      // Crimson pixel heart radiating a dark-red shockwave & ink drop
      drawPixelHeart(ctx, 8, 4, '#c92a2a', '#ff9494', '#751010');
      // Outward crimson shockwave brackets
      px(ctx, 4, 5, 1, 6, '#df2929');
      px(ctx, 2, 6, 1, 4, '#ff9494');
      px(ctx, 19, 5, 1, 6, '#df2929');
      px(ctx, 21, 6, 1, 4, '#ff9494');
      // Ink drop below
      px(ctx, 11, 12, 2, 3, '#162014');
      px(ctx, 11, 13, 1, 1, '#c92a2a');
      break;
    }

    case 'curse_ink_tax': {
      // Draining ink bottle pouring into a cursed golden coin stack
      px(ctx, 4, 5, 6, 9, '#a8b896');
      px(ctx, 5, 9, 4, 4, '#c92a2a');
      px(ctx, 10, 8, 3, 1, '#df2929');
      px(ctx, 14, 5, 6, 9, '#d9a426');
      px(ctx, 15, 6, 4, 7, '#fff08a');
      px(ctx, 16, 7, 2, 5, '#8a5d0b');
      break;
    }

    case 'curse_fragile': {
      // Shattering stone wall with bright red cracks + golden gleam
      px(ctx, 4, 7, 16, 8, '#6e7d62');
      px(ctx, 5, 8, 14, 6, '#384830');
      // Jagged crimson fracture line
      px(ctx, 11, 7, 2, 2, '#df2929');
      px(ctx, 10, 9, 2, 2, '#ff6b6b');
      px(ctx, 12, 11, 2, 2, '#df2929');
      px(ctx, 11, 13, 2, 2, '#162014');
      // Gleaming epic star above
      px(ctx, 11, 2, 2, 4, '#fff08a');
      px(ctx, 10, 3, 4, 2, '#fff08a');
      break;
    }

    case 'supraleiter': {
      // Frozen crystal-blue conduit supercharging a bright jagged yellow-cyan lightning arc
      px(ctx, 3, 5, 6, 8, LCD.darkest);
      px(ctx, 4, 6, 4, 6, '#5bc0de');
      px(ctx, 4, 6, 4, 1, '#e6fbff');
      px(ctx, 15, 5, 6, 8, LCD.darkest);
      px(ctx, 16, 6, 4, 6, '#5bc0de');
      px(ctx, 16, 6, 4, 1, '#e6fbff');
      // Zero-loss superconductor bolt bridging across
      px(ctx, 8, 8, 3, 2, '#38d9ff');
      px(ctx, 10, 6, 3, 2, '#fff466');
      px(ctx, 12, 9, 4, 2, '#ffffff');
      px(ctx, 11, 3, 2, 2, '#e6fbff');
      px(ctx, 11, 13, 2, 2, '#fff466');
      break;
    }

    case 'teer_seuche': {
      // Dark glossy tar slick bubbling with toxic purple-green plague spores
      px(ctx, 3, 10, 18, 5, LCD.darkest);
      px(ctx, 4, 11, 16, 3, '#3b2b1d');
      px(ctx, 5, 11, 6, 1, '#8a6644');
      // Rising toxic purple plague bubbles
      px(ctx, 6, 6, 4, 4, LCD.darkest);
      px(ctx, 7, 7, 2, 2, '#b854f0');
      px(ctx, 13, 4, 5, 5, LCD.darkest);
      px(ctx, 14, 5, 3, 3, '#9b3bd1');
      px(ctx, 14, 5, 1, 1, '#df9eff');
      px(ctx, 10, 8, 2, 2, '#df9eff');
      break;
    }

    case 'glueh_barriere': {
      // Riveted steel wall glowing red-hot orange with rising pixel flames
      px(ctx, 3, 7, 18, 8, LCD.darkest);
      px(ctx, 4, 8, 16, 6, '#9aa8b5');
      px(ctx, 4, 8, 16, 2, '#ff6a14');
      px(ctx, 5, 10, 14, 2, '#ff941a');
      px(ctx, 6, 12, 12, 1, '#ffe852');
      // Rising flame tongues on top of heated steel
      px(ctx, 6, 4, 2, 4, '#ff5a14');
      px(ctx, 7, 5, 1, 2, '#fff066');
      px(ctx, 11, 3, 3, 5, '#ff5a14');
      px(ctx, 12, 4, 1, 3, '#fff066');
      px(ctx, 16, 5, 2, 3, '#ff7b1c');
      break;
    }

    case 'implosions_wall': {
      // Fractured stone wall collapsing inward into a Singularity Black + Neon-Rosé vortex
      px(ctx, 2, 7, 6, 5, LCD.darkest);
      px(ctx, 3, 8, 4, 3, '#384830');
      px(ctx, 16, 7, 6, 5, LCD.darkest);
      px(ctx, 17, 8, 4, 3, '#384830');
      // Implosion singularity core in the breach
      px(ctx, 8, 4, 8, 10, '#e03c8a');
      px(ctx, 9, 5, 6, 8, '#ff7eb6');
      px(ctx, 10, 6, 4, 6, '#0d0a14');
      px(ctx, 11, 8, 2, 2, '#ffffff');
      // Inward pull streaks
      px(ctx, 6, 4, 2, 1, '#ff7eb6');
      px(ctx, 16, 4, 2, 1, '#ff7eb6');
      px(ctx, 6, 13, 2, 1, '#ff7eb6');
      px(ctx, 16, 13, 2, 1, '#ff7eb6');
      break;
    }

    case 'boss_crown':
    default: {
      // Ornate boss/legendary crown emblem
      px(ctx, 5, 5, 14, 8, LCD.darkest);
      px(ctx, 6, 6, 12, 6, '#e8b931');
      px(ctx, 6, 3, 2, 3, '#fff08a');
      px(ctx, 11, 2, 2, 4, '#fff08a');
      px(ctx, 16, 3, 2, 3, '#fff08a');
      px(ctx, 11, 8, 2, 2, '#c92a2a');
      break;
    }
  }
}
