// ============================================================================
// Schwarm- & Pathfinding-Tuning (leicht anpassbar)
// ============================================================================
export const SWARM = {
  // Flow-Field Mauerkosten: cost = moveCost + wallBaseCost + wallHp * wallHpCostFactor
  // (Bei 10 pro leerer Zelle ergibt 8 + 3*12 = 44/Zelle einen lokalen Wirkungskreis
  // um Öffnungen & dünne/angeschlagene Stellen.)
  wallBaseCost: 8,
  wallHpCostFactor: 12,
  // Mindestabstand (Sek.) zwischen Flow-Field-Updates bei Teil-Schaden an Mauern
  partialDamageFlowInterval: 0.12,

  // Boids-Light: Separation (Abstand halten, damit keine 1-Pixel-Ameisenstraße entsteht)
  separationRadius: 24,
  separationStrength: 0.95,

  // Trichter-Spawn: enge Streuung direkt am Pfeil + initiales Auffächern
  spawnSpreadScale: 1.0,
  spawnFanAngleDeg: 42, // zufälliger Startwinkel ±42° um die Einfallsrichtung
  spawnFanDuration: 1.8, // Gesamtdauer (Sek.), bis das Flow-Field voll übernimmt
  spawnFanStrength: 1.0, // Anfangsgewicht des Austrittswinkels (0–1)
  // Timing-Varianz zwischen einzelnen Spawns (0.35 = ±35 % um das Intervall)
  spawnTimingJitter: 0.35,

  // Individuelle Gegner-Varianz
  speedVariance: 0.15, // ±15 % Geschwindigkeit
  wiggleStrength: 0.24, // sanfter organischer Drift

  // Persönlichkeits-Mix: Anteil Flow-Field vs. direkter Sturm aufs Herz
  flowWeightMin: 0.78,
  flowWeightMax: 0.92,
};

// ============================================================================
// 4-Slot-Palette: Standard-Mauer & 3 Element-Striche (Meilenstein 2)
// ============================================================================
export const SURFACE_IDS = {
  NONE: 0,
  OIL: 2,
  FIRE: 3,
  BURNING_OIL: 5,
  ACID_PUDDLE: 6,
};

export const WALL_TYPES = {
  standard: {
    id: 1,
    key: 'standard',
    label: 'Mauer',
    desc: 'Stabile Blockade',
    color: '#767d83',
    swatchColor: '#787f85',
    barColor: '#ffffff',
    solid: true,
    diameterCells: 2,
    baseTank: 400,
    hpMultiplier: 1.0,
    inkCostPerCell: 1.75,
  },
  oil: {
    id: 2,
    key: 'oil',
    label: 'Öl',
    desc: 'Verlangsamt & brennbar',
    color: '#2b2016',
    swatchColor: '#3b2b1d',
    barColor: '#8a6644',
    solid: false,
    surfaceId: SURFACE_IDS.OIL,
    diameterCells: 3,
    baseTank: 220,
    inkCostPerCell: 1.15,
    slowFactor: 0.48, // ~52 % langsamer auf Öl
    oilDuration: 3.5, // Gegner bleibt nach Kontakt kurz eingeölt
    burnDuration: 3.4, // Wie lange entzündetes Öl brennt
    burnDps: 3.4, // Schaden/Sek. auf brennendem Öl
    chainSpreadDelay: 0.026, // Sek. pro Ausbreitungsschritt (sichtbare Feuerwelle)
  },
  fire: {
    id: 3,
    key: 'fire',
    label: 'Feuer',
    desc: 'Entzündet Gegner & Öl',
    color: '#ff5a14',
    swatchColor: '#ff5a14',
    barColor: '#ff7b29',
    solid: false,
    surfaceId: SURFACE_IDS.FIRE,
    diameterCells: 1,
    baseTank: 150,
    baseCharges: 4, // Gegner-Kontakte pro Feuer-Pixel
    inkCostPerCell: 2.1,
    burnDuration: 2.6, // Brenndauer auf Gegnern
    burnDps: 1.35, // Schaden/Sek. (1-HP-Gegner laufen kurz brennend weiter!)
    oiledBurnMult: 2.2, // Eingeölte Gegner brennen deutlich stärker
  },
  acid: {
    id: 4,
    key: 'acid',
    label: 'Säure',
    desc: 'Hinterlässt Säure-Pfütze',
    color: '#43b82e',
    swatchColor: '#48c932',
    barColor: '#66eb4e',
    solid: true,
    diameterCells: 2,
    baseTank: 230,
    hpMultiplier: 0.72, // Mittlere Mauer-HP
    inkCostPerCell: 1.75,
    puddleDuration: 3.2, // ~3 Sek. Säure-Pfütze nach Zerstörung
    puddleDps: 2.8, // Schaden/Sek. in der Pfütze
  },
};

export const WALL_TYPE_BY_ID = {
  1: 'standard',
  2: 'oil',
  3: 'fire',
  4: 'acid',
};

// ============================================================================
// Gegner-Balancing (leicht anpassbar)
// ============================================================================
export const ENEMY_BALANCE = {
  // Standard-Schwarm Mauerschaden (+35 % gegenüber 1.0)
  swarmWallDamage: 1.35,
  // Sprenger Explosionsradius (leicht kompakter für taktische Breschen)
  sprengerExplosionRadius: 2.7,
  // Geist Materialisierungs-Linie (Anteil der Spielfeldhöhe: 0.5 = Mitte)
  ghostMaterializeYRatio: 0.5,
};

// ============================================================================
// Gegner-Typen (Pixel-Optik & Stats)
// ============================================================================
export const ENEMY_TYPES = {
  swarm: {
    id: 'swarm',
    label: 'Schwarm',
    color: '#1b1d1a',
    hp: 1,
    speedMult: 1.0,
    wallDamage: ENEMY_BALANCE.swarmWallDamage,
    heartDamage: 1,
    size: 5,
    flowWeightMin: SWARM.flowWeightMin,
    flowWeightMax: SWARM.flowWeightMax,
    chewCooldown: 0,
    breachSplash: 0,
    explosionRadius: 0,
  },
  ghost: {
    id: 'ghost',
    label: 'Geist',
    color: '#9ee6ff',
    hp: 1,
    speedMult: 0.95,
    wallDamage: 1.25,
    heartDamage: 1,
    size: 7,
    isGhost: true,
    flowWeightMin: SWARM.flowWeightMin,
    flowWeightMax: SWARM.flowWeightMax,
    chewCooldown: 0,
    breachSplash: 0,
    explosionRadius: 0,
  },
  brecher: {
    id: 'brecher',
    label: 'Brecher',
    color: '#6b1d5e',
    hp: 8,
    speedMult: 0.6,
    wallDamage: 4,
    heartDamage: 3,
    size: 9,
    flowWeightMin: 0.65,
    flowWeightMax: 0.78,
    chewCooldown: 0.085,
    breachSplash: 1,
    explosionRadius: 0,
  },
  sprenger: {
    id: 'sprenger',
    label: 'Sprenger',
    color: '#ff5a14',
    hp: 1,
    speedMult: 1.0,
    wallDamage: 99,
    heartDamage: 2,
    size: 6,
    flowWeightMin: 0.72,
    flowWeightMax: 0.84,
    chewCooldown: 0,
    breachSplash: 0,
    explosionRadius: ENEMY_BALANCE.sprengerExplosionRadius,
  },
  boss: {
    id: 'boss',
    label: 'Pixel-Titan',
    color: '#b8173b',
    hp: 46,
    speedMult: 0.42,
    wallDamage: 12,
    heartDamage: 10,
    size: 16,
    flowWeightMin: 0.6,
    flowWeightMax: 0.7,
    chewCooldown: 0.075,
    breachSplash: 2,
    explosionRadius: 0,
    isBoss: true,
  },
};

// ============================================================================
// Dynamische Wellen-Events (ab Welle 4 gelegentlich — Ansturm ersetzt durch Horde)
// ============================================================================
export const WAVE_EVENTS = {
  fog: {
    id: 'fog',
    label: 'Nebel',
    icon: '☁',
    desc: 'Spawn-Pfeile sind verborgen',
    hideSpawns: true,
    countMult: 1.0,
  },
  horde: {
    id: 'horde',
    label: 'Horde',
    icon: '▲',
    desc: '+30 % mehr Gegner',
    hideSpawns: false,
    countMult: 1.3,
  },
};

export const WORLD = {
  width: 360,
  height: 640,
  cellSize: 4,
  get cols() {
    return this.width / this.cellSize; // 90
  },
  get rows() {
    return this.height / this.cellSize; // 160
  },
};

export const HEART = {
  x: 180,
  y: 586,
  maxRadius: 26,
  minRadius: 8,
  noDrawRadius: 42,
};

export const BRUSH = {
  // Standard-Strichbreite in Grid-Zellen (2 = 8 px; durch Run-Upgrades erweiterbar)
  diameterCells: 2,
  inkCostPerCell: 1.75,
};

export const SPAWN_NO_DRAW_RADIUS = 24;

export const SPAWN_POINTS = {
  top: {
    id: 'top',
    x: 180,
    y: 10,
    dirX: 0,
    dirY: 1,
    spreadX: 10,
    spreadY: 4,
  },
  left_mid: {
    id: 'left_mid',
    x: 10,
    y: 230,
    dirX: 1,
    dirY: 0,
    spreadX: 4,
    spreadY: 10,
  },
  right_mid: {
    id: 'right_mid',
    x: 350,
    y: 230,
    dirX: -1,
    dirY: 0,
    spreadX: 4,
    spreadY: 10,
  },
  top_left: {
    id: 'top_left',
    x: 14,
    y: 72,
    dirX: 0.85,
    dirY: 0.52,
    spreadX: 5,
    spreadY: 9,
  },
  top_right: {
    id: 'top_right',
    x: 346,
    y: 72,
    dirX: -0.85,
    dirY: 0.52,
    spreadX: 5,
    spreadY: 9,
  },
  left_low: {
    id: 'left_low',
    x: 10,
    y: 410,
    dirX: 0.96,
    dirY: 0.28,
    spreadX: 4,
    spreadY: 10,
  },
  right_low: {
    id: 'right_low',
    x: 350,
    y: 410,
    dirX: -0.96,
    dirY: 0.28,
    spreadX: 4,
    spreadY: 10,
  },
};

export const BASE_STATS = {
  ink: 400,
  wallHp: 3,
  heartHp: 20,
};

export const PERMANENT_UPGRADES = [
  {
    id: 'startInk',
    title: 'Start-Strichkraft',
    desc: '+45 Strichkraft pro Stufe',
    baseCost: 20,
    costScale: 1.55,
    maxLevel: 12,
    perLevel: 45,
  },
  {
    id: 'baseWallHp',
    title: 'Basis-Mauer-HP',
    desc: '+1 Mauer-Stabilität pro Stufe',
    baseCost: 30,
    costScale: 1.65,
    maxLevel: 10,
    perLevel: 1,
  },
  {
    id: 'baseHeartHp',
    title: 'Basis-Herz-HP',
    desc: '+5 Herz-Leben pro Stufe',
    baseCost: 25,
    costScale: 1.55,
    maxLevel: 12,
    perLevel: 5,
  },
];

// ============================================================================
// Dynamische Roguelike Run-Upgrades (Meilenstein 2)
// ============================================================================
export const RUN_UPGRADES = [
  // --- Neue Element-Striche freischalten (max 4 Slots) ---
  {
    id: 'unlock_oil',
    category: 'unlock',
    icon: '■',
    swatch: WALL_TYPES.oil.swatchColor,
    title: 'Öl-Strich freischalten',
    desc: 'Verlangsamt Gegner stark & brennt bei Feuer-Kontakt komplett ab.',
    canOffer(run) {
      return run.unlockedSlots.length < 4 && !run.unlockedSlots.includes('oil');
    },
    apply(run) {
      if (!run.unlockedSlots.includes('oil')) {
        run.unlockedSlots.push('oil');
      }
      run.selectedWallType = 'oil';
    },
  },
  {
    id: 'unlock_fire',
    category: 'unlock',
    icon: '■',
    swatch: WALL_TYPES.fire.swatchColor,
    title: 'Feuer-Strich freischalten',
    desc: 'Dünne Feuer-Linie: entzündet Gegner (DoT) & zündet Öl-Spuren an.',
    canOffer(run) {
      return run.unlockedSlots.length < 4 && !run.unlockedSlots.includes('fire');
    },
    apply(run) {
      if (!run.unlockedSlots.includes('fire')) {
        run.unlockedSlots.push('fire');
      }
      run.selectedWallType = 'fire';
    },
  },
  {
    id: 'unlock_acid',
    category: 'unlock',
    icon: '■',
    swatch: WALL_TYPES.acid.swatchColor,
    title: 'Säure-Strich freischalten',
    desc: 'Giftgrüne Mauer: hinterlässt bei Zerstörung 3 s eine Säure-Pfütze.',
    canOffer(run) {
      return run.unlockedSlots.length < 4 && !run.unlockedSlots.includes('acid');
    },
    apply(run) {
      if (!run.unlockedSlots.includes('acid')) {
        run.unlockedSlots.push('acid');
      }
      run.selectedWallType = 'acid';
    },
  },

  // --- Strich-Verbesserungen (nur für bereits freigeschaltete Striche) ---
  {
    id: 'tank_standard',
    category: 'stroke',
    icon: '✎',
    title: '+25 % Mauer-Tank',
    desc: 'Erhöht die Strichkraft deiner Standard-Mauer um 25 %.',
    apply(run) {
      run.tankMultByType.standard *= 1.25;
    },
  },
  {
    id: 'tank_oil',
    category: 'stroke',
    icon: '■',
    swatch: WALL_TYPES.oil.swatchColor,
    title: '+30 % Öl-Tank',
    desc: 'Mehr Öl-Strichkraft für größere Verlangsamungs- & Feuer-Fallen.',
    canOffer(run) {
      return run.unlockedSlots.includes('oil');
    },
    apply(run) {
      run.tankMultByType.oil *= 1.3;
    },
  },
  {
    id: 'tank_fire',
    category: 'stroke',
    icon: '■',
    swatch: WALL_TYPES.fire.swatchColor,
    title: '+30 % Feuer-Tank',
    desc: 'Mehr Feuer-Strichkraft für längere Flammenlinien.',
    canOffer(run) {
      return run.unlockedSlots.includes('fire');
    },
    apply(run) {
      run.tankMultByType.fire *= 1.3;
    },
  },
  {
    id: 'tank_acid',
    category: 'stroke',
    icon: '■',
    swatch: WALL_TYPES.acid.swatchColor,
    title: '+30 % Säure-Tank',
    desc: 'Mehr Säure-Strichkraft für breitere Gift-Barrieren.',
    canOffer(run) {
      return run.unlockedSlots.includes('acid');
    },
    apply(run) {
      run.tankMultByType.acid *= 1.3;
    },
  },
  {
    id: 'thick_standard',
    category: 'stroke',
    icon: '▬',
    title: 'Dickerer Standard-Pinsel',
    desc: 'Verbreitert deine Standard-Mauer um +1 Grid-Zelle.',
    canOffer(run) {
      return run.standardBrushBonus < 2;
    },
    apply(run) {
      run.standardBrushBonus += 1;
    },
  },
  {
    id: 'steel_ink',
    category: 'stroke',
    icon: '▣',
    title: 'Stahl-Tinte (+40 % Mauer-HP)',
    desc: 'Alle festen Mauern halten 40 % mehr Schaden aus.',
    apply(run) {
      run.wallHpMultiplier *= 1.4;
    },
  },
  {
    id: 'thorn_wall',
    category: 'stroke',
    icon: '✦',
    title: 'Dornen-Mauer',
    desc: 'Zerstörte Standard-Mauer-Pixel schädigen nahe Gegner mit Splittern.',
    canOffer(run) {
      return run.thornLevel < 3;
    },
    apply(run) {
      run.thornLevel += 1;
    },
  },

  // --- Risiko- & Ökonomie-Upgrades ---
  {
    id: 'sparfuchs',
    category: 'economy',
    icon: '●',
    title: 'Sparfuchs',
    desc: 'Ungenutzte Strichkraft am Wellenstart wird in Bonus-Gold umgewandelt.',
    canOffer(run) {
      return run.sparfuchsLevel < 3;
    },
    apply(run) {
      run.sparfuchsLevel += 1;
    },
  },
  {
    id: 'ink_shield',
    category: 'economy',
    icon: '◈',
    title: 'Tinten-Schild',
    desc: 'Ungenutzte Strichkraft gibt dem Herz einen temporären Wellen-Schild.',
    canOffer(run) {
      return run.inkShieldLevel < 3;
    },
    apply(run) {
      run.inkShieldLevel += 1;
    },
  },
  {
    id: 'heart_20',
    category: 'survival',
    icon: '♥',
    title: '+20 % Herz-Leben',
    desc: 'Erhöht maximale Herz-HP um 20 % und heilt diesen Betrag.',
    apply(run) {
      const add = Math.max(2, Math.round(run.maxHeartHp * 0.2));
      run.maxHeartHp += add;
      run.heartHp = Math.min(run.maxHeartHp, run.heartHp + add);
    },
  },
  {
    id: 'heart_heal',
    category: 'survival',
    icon: '✚',
    title: 'Herz regenerieren',
    desc: 'Stellt 35 % deiner maximalen Herz-HP wieder her.',
    canOffer(run) {
      return run.heartHp < run.maxHeartHp;
    },
    apply(run) {
      const heal = Math.max(3, Math.round(run.maxHeartHp * 0.35));
      run.heartHp = Math.min(run.maxHeartHp, run.heartHp + heal);
    },
  },
];

export function getPermanentUpgradeCost(upgradeDef, currentLevel) {
  return Math.round(upgradeDef.baseCost * Math.pow(upgradeDef.costScale, currentLevel));
}

// ============================================================================
// Gestreckte 10-Wellen-Kurve + stetig steigende Kurve ab Welle 11+ (kein Abflachen!)
// ============================================================================
const EARLY_WAVES = {
  1: {
    spawns: ['top'],
    baseCount: 22,
    interval: 0.25,
    mix: { swarm: 1.0 },
    sprengerCount: 0,
    gold: 16,
  },
  2: {
    spawns: ['top', 'left_mid'],
    baseCount: 30,
    interval: 0.22,
    mix: { swarm: 1.0 },
    sprengerCount: 0,
    gold: 20,
  },
  3: {
    spawns: ['top', 'left_mid', 'right_mid'],
    baseCount: 40,
    interval: 0.19,
    mix: { swarm: 1.0 },
    sprengerCount: 0,
    gold: 26,
  },
  4: {
    spawns: ['top', 'left_mid', 'right_mid'],
    baseCount: 46,
    interval: 0.17,
    mix: { swarm: 0.82, ghost: 0.18 }, // Erste kleine Geister-Gruppe (~8)
    sprengerCount: 0,
    gold: 32,
  },
  5: {
    spawns: ['top', 'left_mid', 'right_mid'],
    baseCount: 54,
    interval: 0.155,
    mix: { swarm: 0.7, ghost: 0.18, brecher: 0.12 },
    sprengerCount: 0,
    gold: 38,
  },
  6: {
    spawns: ['top', 'left_mid', 'right_mid'],
    baseCount: 64,
    interval: 0.14,
    mix: { swarm: 0.64, ghost: 0.18, brecher: 0.18 },
    sprengerCount: 0,
    gold: 44,
  },
  7: {
    spawns: ['top', 'left_mid', 'right_mid', 'top_left', 'top_right'],
    baseCount: 74,
    interval: 0.125,
    mix: { swarm: 0.6, ghost: 0.2, brecher: 0.2 },
    sprengerCount: 1, // Erster einzelner Sprenger ab Welle 7
    gold: 50,
  },
  8: {
    spawns: ['top', 'left_mid', 'right_mid', 'top_left', 'top_right'],
    baseCount: 82,
    interval: 0.115,
    mix: { swarm: 0.58, ghost: 0.2, brecher: 0.22 },
    sprengerCount: 2, // Gezielt 2 Sprenger
    gold: 58,
  },
  9: {
    spawns: ['top', 'left_mid', 'right_mid', 'top_left', 'top_right', 'left_low', 'right_low'],
    baseCount: 92,
    interval: 0.1,
    mix: { swarm: 0.56, ghost: 0.2, brecher: 0.24 },
    sprengerCount: 3, // Langsamer Anstieg auf 3 Sprenger
    gold: 66,
  },
};

const ALL_SPAWNS = [
  'top',
  'left_mid',
  'right_mid',
  'top_left',
  'top_right',
  'left_low',
  'right_low',
];

export function getWaveConfig(waveNumber, eventId = null) {
  const w = Math.max(1, waveNumber);
  const isBossWave = w % 10 === 0;
  const bossTier = isBossWave ? Math.floor(w / 10) : 0; // 1 at W10, 2 at W20, ...

  const event = !isBossWave && eventId && WAVE_EVENTS[eventId] ? WAVE_EVENTS[eventId] : null;
  const eventCountMult = event ? event.countMult : 1.0;

  let spawnIds;
  let baseCount;
  let interval;
  let mix;
  let sprengerCount = 0;
  let goldReward;
  let hpScale = 1.0;
  let bossCount = 0;

  if (isBossWave) {
    // Höhepunkt alle 10 Wellen: Pixel-Titan Boss + koordinierte Eskorte
    spawnIds = bossTier === 1
      ? ['top', 'left_mid', 'right_mid', 'top_left', 'top_right']
      : [...ALL_SPAWNS];
    baseCount = Math.round(62 + (bossTier - 1) * 30);
    interval = Math.max(0.055, 0.115 - (bossTier - 1) * 0.015);
    mix = {
      swarm: Math.max(0.46, 0.6 - (bossTier - 1) * 0.04),
      ghost: 0.2,
      brecher: Math.min(0.34, 0.2 + (bossTier - 1) * 0.04),
    };
    sprengerCount = Math.min(10, 3 + (bossTier - 1) * 2);
    hpScale = 1 + (bossTier - 1) * 0.75;
    bossCount = 1;
    goldReward = Math.round(140 + (bossTier - 1) * 85);
  } else if (w <= 9) {
    const tpl = EARLY_WAVES[w];
    spawnIds = [...tpl.spawns];
    baseCount = tpl.baseCount;
    interval = tpl.interval;
    mix = tpl.mix;
    sprengerCount = tpl.sprengerCount || 0;
    goldReward = tpl.gold;
    hpScale = 1.0;
  } else {
    // Ab Welle 11+: Nahtlose Steigerung direkt ab Welle-9-Niveau (kein Zurückfallen!)
    const extra = w - 9; // 2 bei Welle 11, 3 bei Welle 12, ...
    spawnIds = [...ALL_SPAWNS];
    baseCount = Math.round(92 + extra * 11);
    interval = Math.max(0.04, 0.095 - extra * 0.003);
    const brecherShare = Math.min(0.34, 0.24 + extra * 0.006);
    const ghostShare = 0.2;
    const swarmShare = Math.max(0.46, 1 - brecherShare - ghostShare);
    mix = { swarm: swarmShare, ghost: ghostShare, brecher: brecherShare };
    // Sprenger skalieren nur sehr langsam als gezielte taktische Bedrohung
    sprengerCount = Math.min(11, 3 + Math.floor(extra / 2));
    hpScale = 1 + extra * 0.085;
    goldReward = Math.round(66 + extra * 8);
  }

  // Konstante, angenehme Grundgeschwindigkeit (kein Tempo-Spam)
  const enemySpeed = Math.min(96, 72 + Math.min(w - 1, 15) * 1.4);
  const regularTotal = Math.round(baseCount * eventCountMult);

  const composition = {};
  const mixEntries = Object.entries(mix);
  let assigned = 0;
  for (let i = 0; i < mixEntries.length; i++) {
    const [typeKey, ratio] = mixEntries[i];
    let count;
    if (i === mixEntries.length - 1) {
      count = Math.max(1, regularTotal - assigned);
    } else {
      count = Math.max(1, Math.round(regularTotal * ratio));
      assigned += count;
    }
    composition[typeKey] = count;
  }

  // Sprenger als gezielte kleine Festanzahl (bei Horde-Event max +1)
  if (sprengerCount > 0) {
    composition.sprenger = event?.id === 'horde' ? sprengerCount + 1 : sprengerCount;
  }

  if (bossCount > 0) {
    composition.boss = bossCount;
  }

  const totalCount = Object.values(composition).reduce((sum, n) => sum + n, 0);

  return {
    wave: w,
    isBossWave,
    bossTier,
    event,
    spawnIds,
    spawns: spawnIds.map((id) => SPAWN_POINTS[id]),
    composition,
    activeTypes: Object.keys(composition),
    enemyCount: totalCount,
    spawnInterval: interval,
    enemySpeed,
    hpScale,
    goldReward,
  };
}
