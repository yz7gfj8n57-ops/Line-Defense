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
// 4-Slot-Palette: Standard-Mauer (Slot 1) & 6 Element-Striche (Slots 2–4)
// ============================================================================
export const SURFACE_IDS = {
  NONE: 0,
  OIL: 2,
  FIRE: 3,
  BURNING_OIL: 5,
  ACID_PUDDLE: 6,
  LIGHTNING: 7,
  ACID: 8,
  POISON: 9,
};

// Erlaubter Korridor für die unzerstörbare Stahlmauer (y = 20 % bis 75 %)
export const STEEL_CORRIDOR = {
  minYRatio: 0.2,
  maxYRatio: 0.75,
};

export const WALL_TYPES = {
  standard: {
    id: 1,
    key: 'standard',
    label: 'Mauer',
    desc: 'Stabile Blockade',
    color: '#384830',
    swatchColor: '#384830',
    barColor: '#c4d4b2',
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
    desc: 'Verlangsamt & ölt dauerhaft ein',
    color: '#2b2016',
    swatchColor: '#3b2b1d',
    barColor: '#8a6644',
    solid: false,
    surfaceId: SURFACE_IDS.OIL,
    diameterCells: 3,
    baseTank: 220,
    baseCharges: 10, // Langsame Abnutzung beim Drüberlaufen
    inkCostPerCell: 1.15,
    slowFactor: 0.45, // Starke Verlangsamung auf Öl
    burnDuration: 3.6, // Brenndauer bei Inferno
    burnDps: 3.4, // Schaden/Sek. auf brennendem Öl
    chainSpreadDelay: 0.026, // Sek. pro Ausbreitungsschritt (sichtbare Feuerwelle)
    fireburstRadius: 28, // Öl+Feuer: Feuerstoß-Radius
    fireburstDamage: 1.8, // Öl+Feuer: Feuerstoß-Sofortschaden
  },
  fire: {
    id: 3,
    key: 'fire',
    label: 'Feuer',
    desc: 'Entzündet Gegner (DoT)',
    color: '#ff5a14',
    swatchColor: '#ff5a14',
    barColor: '#ff7b29',
    solid: false,
    surfaceId: SURFACE_IDS.FIRE,
    diameterCells: 1,
    baseTank: 150,
    baseCharges: 4, // Fragil: Gegner-Kontakte pro Feuer-Pixel
    inkCostPerCell: 2.1,
    burnDuration: 2.8, // Begrenzte Brenndauer
    burnDps: 1.4, // Schaden/Sek.
    oiledBurnMult: 1.9, // Eingeölte Gegner brennen stärker
    napalmDeathRadius: 28, // Duo Napalm: Explosionsradius sterbender brennender Gegner
    napalmDeathDamage: 2.4,
  },
  acid: {
    id: 4,
    key: 'acid',
    label: 'Säure',
    desc: 'Rüstungsbruch & Säure-Pfützen',
    color: '#43b82e',
    swatchColor: '#48c932',
    barColor: '#66eb4e',
    solid: false,
    surfaceId: SURFACE_IDS.ACID,
    diameterCells: 2,
    baseTank: 230,
    baseCharges: 7, // Nutzt sich beim Durchschreiten ab
    inkCostPerCell: 1.55,
    armorShredFraction: 0.16, // Dauerhafter HP-/Rüstungsbruch pro Kontakt
    armorShredMin: 1.2,
    corrodedDamageMult: 1.5, // +50 % mehr Schaden auf verätzte Gegner
    puddleDuration: 3.2, // ~3 Sek. Säure-Pfütze beim Tod verätzter Gegner
    puddleRadiusCells: 1,
    puddleDps: 1.4, // Verätzt & leichter DoT auf Säure/Pfütze
    blastRadius: 34, // Feuer+Säure: Säure-Verpuffung
    blastDamage: 5.5,
  },
  poison: {
    id: 5,
    key: 'poison',
    label: 'Gift',
    desc: 'Ansteckender Gift-DoT',
    color: '#8f30c4',
    swatchColor: '#9b3bd1',
    barColor: '#c46bff',
    solid: false,
    surfaceId: SURFACE_IDS.POISON,
    diameterCells: 2,
    baseTank: 230,
    baseCharges: 7, // Nutzt sich beim Durchschreiten ab
    inkCostPerCell: 1.55,
    poisonDuration: 3.2, // Kurzer Gift-DoT
    poisonDps: 1.2,
    spreadRadius: 25, // Ansteckungsradius für nahe Nachbarn
    spreadInterval: 0.36,
  },
  lightning: {
    id: 6,
    key: 'lightning',
    label: 'Blitz',
    desc: 'Kettenblitz auf bis zu 3 Nachbarn',
    color: '#38d9ff',
    swatchColor: '#4be1ff',
    barColor: '#ffe74c',
    solid: false,
    surfaceId: SURFACE_IDS.LIGHTNING,
    diameterCells: 1,
    baseTank: 115, // Teure dünne Linie
    baseCharges: 3, // Begrenzte Entladungen pro Pixel
    inkCostPerCell: 2.8,
    shockDamage: 2.2,
    chainTargets: 3, // Bis zu 3 nahe Nachbarn
    chainRadius: 56,
    chainFalloff: 0.82,
    corrosionMult: 2.0, // Säure+Blitz: doppelte HP-/Rüstungsreduktion
  },
  steel: {
    id: 7,
    key: 'steel',
    label: 'Stahl',
    desc: 'Unzerstörbar (nur Mittel-Korridor)',
    color: '#bcc7d1',
    swatchColor: '#cfd9e3',
    barColor: '#e2ebf2',
    solid: true,
    indestructible: true,
    diameterCells: 2,
    baseTank: 170, // Max. ~42–45 % Spielfeldbreite (niemals links-nach-rechts schließbar)
    inkCostPerCell: 2.25,
    electroDuration: 12.0, // Elektrozaun-Dauer ab Wellenstart
    electroDps: 3.8, // Blitz-Schaden entlang des geladenen Elektrozauns
    electroStunDuration: 0.45, // Duo Hochspannung: kurze Betäubung
  },
};

export const WALL_TYPE_BY_ID = {
  1: 'standard',
  2: 'oil',
  3: 'fire',
  4: 'acid',
  5: 'poison',
  6: 'lightning',
  7: 'steel',
};

// Zufällige Start-Elemente (Taktik-Freischaltung: alle Spezial-Striche außer Stahlmauer)
export const RANDOM_START_ELEMENTS = ['oil', 'fire', 'acid', 'poison', 'lightning'];

// ============================================================================
// Gegner-Balancing (leicht anpassbar)
// ============================================================================
export const ENEMY_BALANCE = {
  // Standard-Schwarm Mauerschaden (+35 % gegenüber 1.0)
  swarmWallDamage: 1.35,
  // Boss-HP-Multiplikator (leicht anpassbar; 2.8x macht Welle-10-Koloss & Folgebosse deutlich härter)
  bossHpMultiplier: 2.8,
  // Boss-HP-Skalierung pro 10er-Stufe (Welle 20, 30, ...)
  bossTierHpStep: 0.95,
  // Sprenger Explosionsradius (leicht kompakter für taktische Breschen)
  sprengerExplosionRadius: 2.7,
  // Geist Materialisierungs-Linie (Anteil der Spielfeldhöhe: 0.5 = Mitte)
  ghostMaterializeYRatio: 0.5,
  // Performance-Obergrenze gleichzeitig aktiver Pixel (gestaffeltes Spawning ab Welle 11+)
  maxActiveEnemies: 92,
  maxActiveEnemiesHorde: 108,
  // Springer: max. Wandtiefe (px), die beim ersten Mauerkontakt übersprungen werden kann
  springerMaxJumpPx: 28,
  springerJumpDuration: 0.24,
  springerJumpArcHeight: 14,
};

// ============================================================================
// Gegner-Typen (Pixel-Optik & Stats)
// ============================================================================
export const ENEMY_TYPES = {
  swarm: {
    id: 'swarm',
    label: 'Schwarm',
    color: '#162014',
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
  splitter: {
    id: 'splitter',
    label: 'Splitter',
    color: '#e6ab22',
    hp: 4,
    speedMult: 0.86,
    wallDamage: 2.2,
    heartDamage: 2,
    size: 8,
    flowWeightMin: 0.72,
    flowWeightMax: 0.86,
    chewCooldown: 0.08,
    breachSplash: 0,
    explosionRadius: 0,
    splitCount: 3,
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
  springer: {
    id: 'springer',
    label: 'Springer',
    color: '#20c997',
    hp: 3,
    speedMult: 1.04,
    wallDamage: 2.0,
    heartDamage: 2,
    size: 7,
    flowWeightMin: 0.76,
    flowWeightMax: 0.88,
    chewCooldown: 0.08,
    breachSplash: 0,
    explosionRadius: 0,
    canJumpWall: true,
  },
  schild: {
    id: 'schild',
    label: 'Schild-Träger',
    color: '#4a74a8',
    hp: 11,
    speedMult: 0.64,
    wallDamage: 3.2,
    heartDamage: 3,
    size: 9,
    flowWeightMin: 0.66,
    flowWeightMax: 0.78,
    chewCooldown: 0.085,
    breachSplash: 0,
    explosionRadius: 0,
    elementImmune: true,
  },
  boss: {
    id: 'boss',
    label: 'Boss',
    color: '#b8173b',
    hp: 60,
    speedMult: 0.42,
    wallDamage: 10,
    heartDamage: 12,
    size: 16,
    flowWeightMin: 0.6,
    flowWeightMax: 0.7,
    chewCooldown: 0.08,
    breachSplash: 1,
    explosionRadius: 0,
    isBoss: true,
  },
};

// ============================================================================
// 7 Boss-Typen (Welle 10 = immer Der Koloss; ab Welle 20 Zufalls-Rotation)
// ============================================================================
export const BOSS_TYPES = {
  koloss: {
    id: 'koloss',
    label: 'Der Koloss',
    subtitle: 'Verliert bei Schaden regelmäßig Schwarm-Pixel',
    color: '#9e1b32',
    hp: 78,
    speedMult: 0.34,
    wallDamage: 12,
    heartDamage: 4, // Frisst sekündlich 4 HP am Herz (nimmt dabei Herz-Gegenschaden)
    heartPattern: 'gnaw',
    size: 20,
    flowWeightMin: 0.58,
    flowWeightMax: 0.66,
    chewCooldown: 0.08,
    breachSplash: 2,
    spawnSwarmThreshold: 0.12, // Alle 12 % HP-Verlust spawnen 2 Schwarm-Pixel
    spawnSwarmCount: 2,
  },
  schwarm_mutter: {
    id: 'schwarm_mutter',
    label: 'Die Schwarm-Mutter',
    subtitle: 'Zickzack-Kurs · Spawnt Geister & Splitter',
    color: '#7c248f',
    hp: 64,
    speedMult: 0.44,
    wallDamage: 9,
    heartDamage: 14,
    heartPattern: 'proportional',
    size: 18,
    flowWeightMin: 0.62,
    flowWeightMax: 0.72,
    chewCooldown: 0.08,
    breachSplash: 1,
    zigzagAmp: 0.78,
    zigzagFreq: 2.3,
    minionInterval: 2.5,
  },
  phasen_wanderer: {
    id: 'phasen_wanderer',
    label: 'Der Phasen-Wanderer',
    subtitle: 'Wechselt alle 2,5 s zwischen Geister- & fester Form',
    color: '#38bdf8',
    hp: 58,
    speedMult: 0.48,
    wallDamage: 10,
    heartDamage: 13,
    heartPattern: 'proportional',
    size: 16,
    flowWeightMin: 0.64,
    flowWeightMax: 0.74,
    chewCooldown: 0.08,
    breachSplash: 1,
    phaseToggleInterval: 2.5,
  },
  trickster: {
    id: 'trickster',
    label: 'Der Trickster',
    subtitle: 'Keine Aufbauphase · Zeichne LIVE im Kampf!',
    color: '#f59e0b',
    hp: 52,
    speedMult: 0.34,
    wallDamage: 8,
    heartDamage: 12,
    heartPattern: 'proportional',
    size: 16,
    flowWeightMin: 0.6,
    flowWeightMax: 0.72,
    chewCooldown: 0.085,
    breachSplash: 1,
    liveBuild: true,
    erraticMove: true,
  },
  assassine: {
    id: 'assassine',
    label: 'Der Assassine',
    subtitle: 'Schnell · Nutzt jede noch so kleine Lücke',
    color: '#dc2626',
    hp: 36,
    speedMult: 0.92,
    wallDamage: 7,
    heartDamage: 14,
    heartPattern: 'proportional',
    size: 13,
    flowWeightMin: 0.96,
    flowWeightMax: 0.99,
    chewCooldown: 0.075,
    breachSplash: 0,
    gapHunter: true,
  },
  magier: {
    id: 'magier',
    label: 'Der Magier',
    subtitle: '−50 % Element-Schaden · 2× durch Standard-Mauer',
    color: '#6366f1',
    hp: 62,
    speedMult: 0.44,
    wallDamage: 9,
    heartDamage: 13,
    heartPattern: 'proportional',
    size: 16,
    flowWeightMin: 0.64,
    flowWeightMax: 0.74,
    chewCooldown: 0.08,
    breachSplash: 1,
    elementResistMult: 0.5,
    mechanicalWeakMult: 2.0,
  },
  schatten: {
    id: 'schatten',
    label: 'Der Schatten',
    subtitle: 'Blind-Zeichnen · Linien erscheinen erst bei Kampfstart',
    color: '#342c44',
    hp: 56,
    speedMult: 0.44,
    wallDamage: 9,
    heartDamage: 13,
    heartPattern: 'proportional',
    size: 16,
    flowWeightMin: 0.64,
    flowWeightMax: 0.74,
    chewCooldown: 0.08,
    breachSplash: 1,
    blindBuild: true,
  },
};

export const ROTATION_BOSS_IDS = [
  'schwarm_mutter',
  'phasen_wanderer',
  'trickster',
  'assassine',
  'magier',
  'schatten',
];

// ============================================================================
// Dynamische Wellen-Events (ab Welle 4 gelegentlich, niemals in Boss-Wellen)
// ============================================================================
export const WAVE_EVENTS = {
  fog: {
    id: 'fog',
    label: 'Nebel',
    icon: '☁',
    desc: 'Spawn-Pfeile verborgen · Pixel-Nebel am Rand',
    hideSpawns: true,
    edgeFog: true,
    countMult: 1.0,
    inkMult: 1.0,
    goldMult: 1.0,
    keepWalls: false,
    positive: false,
  },
  horde: {
    id: 'horde',
    label: 'Horde',
    icon: '▲',
    desc: '+30 % mehr Gegner',
    hideSpawns: false,
    edgeFog: false,
    countMult: 1.3,
    inkMult: 1.0,
    goldMult: 1.0,
    keepWalls: false,
    positive: false,
  },
  ink_shortage: {
    id: 'ink_shortage',
    label: 'Tinten-Knappheit',
    icon: '▼',
    desc: '−30 % Strichkraft · 2× Gold bei Sieg',
    hideSpawns: false,
    edgeFog: false,
    countMult: 1.0,
    inkMult: 0.7,
    goldMult: 2.0,
    keepWalls: false,
    positive: false,
  },
  wall_legacy: {
    id: 'wall_legacy',
    label: 'Mauer-Erbe',
    icon: '★',
    desc: 'Intakte Mauern bleiben stehen + frische Tinte!',
    hideSpawns: false,
    edgeFog: false,
    countMult: 1.0,
    inkMult: 1.0,
    goldMult: 1.0,
    keepWalls: true,
    positive: true,
  },
};

// ============================================================================
// Gier-Flüche (alle 6 Wellen ab Welle 5: W5, W11, W17, ... STATT Upgrade)
// ============================================================================
export const GREED_CURSES = [
  {
    id: 'ink_dropouts',
    icon: '⋯',
    shortLabel: 'Aussetzer',
    title: 'Tinten-Aussetzer',
    downside: 'Zufällige kleine Aussetzer & Lücken beim Zeichnen',
    upside: '+50 % Gold im gesamten Run',
  },
  {
    id: 'ruler_only',
    icon: '╱',
    shortLabel: 'Lineal',
    title: 'Lineal-Zwang',
    downside: 'Nur noch gerade Linien zeichenbar (Start → Ziel)',
    upside: '+30 % Mauer-HP für alle festen Mauern',
  },
  {
    id: 'glass_cannon',
    icon: '❖',
    shortLabel: 'Glaskanone',
    title: 'Glaskanone',
    downside: 'Das Herz erleidet doppelten Schaden',
    upside: '+40 % Schaden für alle Mauern & Elemente',
  },
];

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

// ============================================================================
// Permanenter Gold-Shop: A) Basis-Werte (exponentielle Kosten, linearer Effekt)
// ============================================================================
export const PERMANENT_UPGRADES = [
  {
    id: 'startInk',
    title: 'Start-Strichkraft',
    desc: '+45 Standard-Strichkraft pro Stufe',
    baseCost: 20,
    costScale: 1.58,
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
    costScale: 1.58,
    maxLevel: 12,
    perLevel: 5,
  },
  {
    id: 'elementDamage',
    title: 'Element-Synergie-Schaden',
    desc: '+15 % Feuer-, Öl- & Säure-Schaden pro Stufe',
    baseCost: 35,
    costScale: 1.65,
    maxLevel: 10,
    perLevel: 0.15,
  },
  {
    id: 'goldMultiplier',
    title: 'Gold-Multiplikator',
    desc: '+10 % mehr Gold pro Stufe',
    baseCost: 40,
    costScale: 1.68,
    maxLevel: 10,
    perLevel: 0.1,
  },
  {
    id: 'luck',
    title: 'Glück',
    desc: 'Erhöht Chance auf Seltene & Epische Run-Karten',
    baseCost: 45,
    costScale: 1.7,
    maxLevel: 10,
    perLevel: 1,
  },
];

// ============================================================================
// Permanenter Gold-Shop: B) Taktik-Freischaltungen (teure Einmal-Käufe)
// ============================================================================
export const TACTICAL_UNLOCKS = [
  {
    id: 'reroll',
    title: 'Reroll',
    desc: '1× pro Welle: Upgrade-Karten neu würfeln.',
    cost: 650,
  },
  {
    id: 'ban',
    title: 'Bannen',
    desc: '1× pro Run: Eine Upgrade-Karte dauerhaft aus dem Run entfernen.',
    cost: 950,
  },
  {
    id: 'threeCards',
    title: '3 statt 2 Karten',
    desc: 'Zeigt nach jeder Welle 3 statt 2 Upgrade-Optionen.',
    cost: 1400,
  },
  {
    id: 'startElement',
    title: 'Start-Element',
    desc: 'Startet Welle 1 mit einem zufälligen Element-Strich (außer Stahlmauer).',
    cost: 1950,
  },
];

// ============================================================================
// Upgrade-Seltenheiten & Glück-Gewichtung
// ============================================================================
export const UPGRADE_RARITIES = {
  common: {
    id: 'common',
    label: 'Gewöhnlich',
    baseWeight: 68,
  },
  rare: {
    id: 'rare',
    label: 'Selten',
    baseWeight: 25,
  },
  epic: {
    id: 'epic',
    label: 'Episch',
    baseWeight: 7,
  },
};

export function getRarityWeights(luckLevel = 0) {
  const lvl = Math.max(0, luckLevel);
  return {
    common: Math.max(24, UPGRADE_RARITIES.common.baseWeight - lvl * 4.2),
    rare: UPGRADE_RARITIES.rare.baseWeight + lvl * 2.4,
    epic: UPGRADE_RARITIES.epic.baseWeight + lvl * 1.8,
  };
}

// ============================================================================
// Dynamische Roguelike Run-Upgrades (6 Spezial-Striche, Duo-Upgrades & Mogul)
// ============================================================================
export const RUN_UPGRADES = [
  // --- Neue Spezial-Striche freischalten (Slots 2–4 aus 6 Optionen) ---
  {
    id: 'unlock_oil',
    category: 'unlock',
    rarity: 'rare',
    icon: '■',
    swatch: WALL_TYPES.oil.swatchColor,
    title: 'Öl-Strich freischalten',
    desc: 'Boden-Spur: verlangsamt stark & ölt Gegner dauerhaft ein (Synergie: Feuer).',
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
    rarity: 'rare',
    icon: '■',
    swatch: WALL_TYPES.fire.swatchColor,
    title: 'Feuer-Strich freischalten',
    desc: 'Fragile Linie: entzündet Gegner (DoT). Reagiert mit Öl & Säure.',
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
    rarity: 'rare',
    icon: '■',
    swatch: WALL_TYPES.acid.swatchColor,
    title: 'Säure-Strich freischalten',
    desc: 'Rüstungsbruch-Mauer: schwächt Brecher/Bosse & hinterlässt Pfützen bei Gegner-Tod.',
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
  {
    id: 'unlock_poison',
    category: 'unlock',
    rarity: 'rare',
    icon: '■',
    swatch: WALL_TYPES.poison.swatchColor,
    title: 'Gift-Strich freischalten',
    desc: 'Blubbernde lila Mauer: vergiftet Gegner & steckt nahe Nachbarn an.',
    canOffer(run) {
      return run.unlockedSlots.length < 4 && !run.unlockedSlots.includes('poison');
    },
    apply(run) {
      if (!run.unlockedSlots.includes('poison')) {
        run.unlockedSlots.push('poison');
      }
      run.selectedWallType = 'poison';
    },
  },
  {
    id: 'unlock_lightning',
    category: 'unlock',
    rarity: 'rare',
    icon: '⚡',
    swatch: WALL_TYPES.lightning.swatchColor,
    title: 'Blitz-Strich freischalten',
    desc: 'Kettenblitz auf bis zu 3 Nachbarn. Reagiert mit Säure & Stahlmauer.',
    canOffer(run) {
      return run.unlockedSlots.length < 4 && !run.unlockedSlots.includes('lightning');
    },
    apply(run) {
      if (!run.unlockedSlots.includes('lightning')) {
        run.unlockedSlots.push('lightning');
      }
      run.selectedWallType = 'lightning';
    },
  },
  {
    id: 'unlock_steel',
    category: 'unlock',
    rarity: 'rare',
    icon: '■',
    swatch: WALL_TYPES.steel.swatchColor,
    title: 'Stahlmauer freischalten',
    desc: 'Unzerstörbare Trichter-Mauer im Mittel-Korridor (Synergie: Blitz → Elektrozaun).',
    canOffer(run) {
      return run.unlockedSlots.length < 4 && !run.unlockedSlots.includes('steel');
    },
    apply(run) {
      if (!run.unlockedSlots.includes('steel')) {
        run.unlockedSlots.push('steel');
      }
      run.selectedWallType = 'steel';
    },
  },

  // --- Duo-Upgrades (erfordern beide passenden Elemente im laufenden Run) ---
  {
    id: 'duo_napalm',
    category: 'duo',
    rarity: 'epic',
    duoLabel: 'Öl + Feuer',
    icon: '🔥',
    title: 'Napalm',
    desc: 'Brennendes Öl hält doppelt so lange & sterbende brennende Gegner explodieren.',
    canOffer(run) {
      return (
        !run.hasNapalm &&
        run.unlockedSlots.includes('oil') &&
        run.unlockedSlots.includes('fire')
      );
    },
    apply(run) {
      run.hasNapalm = true;
    },
  },
  {
    id: 'duo_acid_blast',
    category: 'duo',
    rarity: 'epic',
    duoLabel: 'Feuer + Säure',
    icon: '☣',
    title: 'Ätz-Explosion',
    desc: 'Säure-Verpuffung erhält größeren Explosionsradius & +50 % Schaden.',
    canOffer(run) {
      return (
        !run.hasAcidBlast &&
        run.unlockedSlots.includes('fire') &&
        run.unlockedSlots.includes('acid')
      );
    },
    apply(run) {
      run.hasAcidBlast = true;
    },
  },
  {
    id: 'duo_high_voltage',
    category: 'duo',
    rarity: 'epic',
    duoLabel: 'Blitz + Stahl',
    icon: '⚡',
    title: 'Hochspannung',
    desc: 'Der Elektrozaun betäubt Gegner bei Kontakt kurz.',
    canOffer(run) {
      return (
        !run.hasHighVoltage &&
        run.unlockedSlots.includes('lightning') &&
        run.unlockedSlots.includes('steel')
      );
    },
    apply(run) {
      run.hasHighVoltage = true;
    },
  },

  // --- Strich-Verbesserungen (nur für bereits freigeschaltete Striche; kein Tank für Stahl) ---
  {
    id: 'tank_standard',
    category: 'stroke',
    rarity: 'common',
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
    rarity: 'common',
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
    rarity: 'common',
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
    rarity: 'common',
    icon: '■',
    swatch: WALL_TYPES.acid.swatchColor,
    title: '+30 % Säure-Tank',
    desc: 'Mehr Säure-Strichkraft für breitere Rüstungsbruch-Barrieren.',
    canOffer(run) {
      return run.unlockedSlots.includes('acid');
    },
    apply(run) {
      run.tankMultByType.acid *= 1.3;
    },
  },
  {
    id: 'tank_poison',
    category: 'stroke',
    rarity: 'common',
    icon: '■',
    swatch: WALL_TYPES.poison.swatchColor,
    title: '+30 % Gift-Tank',
    desc: 'Mehr Gift-Strichkraft für größere Ansteckungs-Zonen.',
    canOffer(run) {
      return run.unlockedSlots.includes('poison');
    },
    apply(run) {
      run.tankMultByType.poison *= 1.3;
    },
  },
  {
    id: 'tank_lightning',
    category: 'stroke',
    rarity: 'common',
    icon: '⚡',
    swatch: WALL_TYPES.lightning.swatchColor,
    title: '+30 % Blitz-Tank',
    desc: 'Mehr Blitz-Strichkraft für längere Kettenblitz- & Zaun-Verbindungen.',
    canOffer(run) {
      return run.unlockedSlots.includes('lightning');
    },
    apply(run) {
      run.tankMultByType.lightning *= 1.3;
    },
  },
  {
    id: 'thick_standard',
    category: 'stroke',
    rarity: 'rare',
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
    rarity: 'epic',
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
    rarity: 'epic',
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
    rarity: 'rare',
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
    rarity: 'rare',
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
    id: 'mogul',
    category: 'economy',
    rarity: 'epic',
    icon: '◆',
    title: 'Mogul',
    desc: 'Gegen-Schaden deiner Mauern & Dornen steigt um +1 % pro 15 Run-Gold.',
    canOffer(run) {
      return run.mogulLevel < 3;
    },
    apply(run) {
      run.mogulLevel += 1;
    },
  },
  {
    id: 'heart_20',
    category: 'survival',
    rarity: 'rare',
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
    rarity: 'common',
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
// Entzerrte Gegner-Skalierung & zufälliger, steigender Wellen-Mix
// Freischaltung:
// - W1: Schwarm | W4: Geist | W5: Brecher | W8: Splitter
// - W11+: Sprenger (sehr selten startend) | W13+: Springer | W15+: Schild-Träger
// ============================================================================
const EARLY_WAVE_BASE = {
  1: { spawns: ['top'], baseCount: 22, interval: 0.26, gold: 16 },
  2: { spawns: ['top', 'left_mid'], baseCount: 30, interval: 0.23, gold: 20 },
  3: { spawns: ['top', 'left_mid', 'right_mid'], baseCount: 40, interval: 0.2, gold: 26 },
  4: { spawns: ['top', 'left_mid', 'right_mid'], baseCount: 46, interval: 0.19, gold: 32 },
  5: { spawns: ['top', 'left_mid', 'right_mid'], baseCount: 54, interval: 0.175, gold: 38 },
  6: { spawns: ['top', 'left_mid', 'right_mid'], baseCount: 64, interval: 0.16, gold: 44 },
  7: {
    spawns: ['top', 'left_mid', 'right_mid', 'top_left', 'top_right'],
    baseCount: 74,
    interval: 0.15,
    gold: 50,
  },
  8: {
    spawns: ['top', 'left_mid', 'right_mid', 'top_left', 'top_right'],
    baseCount: 82,
    interval: 0.14,
    gold: 58,
  },
  9: {
    spawns: ['top', 'left_mid', 'right_mid', 'top_left', 'top_right', 'left_low', 'right_low'],
    baseCount: 92,
    interval: 0.13,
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

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

/**
 * Generates a randomized, escalating enemy composition from unlocked types.
 * Guarantees newly unlocked enemy types appear on their debut wave while varying
 * ratios and active subsets so non-boss waves never feel rigidly identical.
 */
function buildRandomWaveMix(waveNumber) {
  if (waveNumber <= 3) {
    return { swarm: 1.0 };
  }

  // Unlocked pool of regular special enemy types (Sprenger is added separately as small tactical count)
  const unlockedSpecials = [];
  if (waveNumber >= 4) unlockedSpecials.push('ghost');
  if (waveNumber >= 5) unlockedSpecials.push('brecher');
  if (waveNumber >= 8) unlockedSpecials.push('splitter');
  if (waveNumber >= 13) unlockedSpecials.push('springer');
  if (waveNumber >= 15) unlockedSpecials.push('schild');

  // Guaranteed debut types on their introduction wave
  const mandatory = new Set();
  if (waveNumber === 4) mandatory.add('ghost');
  if (waveNumber === 5) mandatory.add('brecher');
  if (waveNumber === 8) mandatory.add('splitter');
  if (waveNumber === 13) mandatory.add('springer');
  if (waveNumber === 15) mandatory.add('schild');

  // Pick a random subset of unlocked specials for variety (always >= 2 once >= 2 unlocked)
  const chosenSpecials = [...mandatory];
  const remaining = unlockedSpecials.filter((t) => !mandatory.has(t));
  for (let i = remaining.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = remaining[i];
    remaining[i] = remaining[j];
    remaining[j] = tmp;
  }

  const maxActiveSpecials =
    unlockedSpecials.length <= 2
      ? unlockedSpecials.length
      : Math.min(unlockedSpecials.length, waveNumber < 11 ? 3 : 4);
  const minActiveSpecials = Math.min(unlockedSpecials.length, waveNumber < 11 ? 2 : 3);
  const targetSpecialCount =
    minActiveSpecials +
    Math.floor(Math.random() * (Math.max(0, maxActiveSpecials - minActiveSpecials) + 1));

  while (chosenSpecials.length < targetSpecialCount && remaining.length > 0) {
    chosenSpecials.push(remaining.pop());
  }

  // Escalating special-enemy budget: gentle in W4 (~20%), climbing to ~55–66% late game
  const progress = Math.min(1, (waveNumber - 4) / 18);
  const baseSpecialBudget = 0.2 + progress * 0.38;
  const specialBudget = Math.max(
    0.16,
    Math.min(0.68, baseSpecialBudget + randRange(-0.05, 0.06))
  );
  const swarmShare = 1 - specialBudget;

  // Assign random weights to each chosen special (heavy units naturally weighted slightly lower)
  const typeWeightCap = {
    ghost: 1.0,
    brecher: 0.72,
    splitter: 0.88,
    springer: 0.85,
    schild: 0.65,
  };

  const rawWeights = {};
  let totalWeight = 0;
  for (const key of chosenSpecials) {
    const cap = typeWeightCap[key] || 0.85;
    const debutBoost = mandatory.has(key) ? 0.35 : 0;
    const w = (0.35 + Math.random() * 0.95) * cap + debutBoost;
    rawWeights[key] = w;
    totalWeight += w;
  }

  const mix = { swarm: swarmShare };
  for (const key of chosenSpecials) {
    mix[key] = specialBudget * (rawWeights[key] / Math.max(0.001, totalWeight));
  }

  return mix;
}

export function getWaveConfig(waveNumber, eventId = null, bossId = null) {
  const w = Math.max(1, waveNumber);
  const isBossWave = w % 10 === 0;
  const bossTier = isBossWave ? Math.floor(w / 10) : 0; // 1 at W10, 2 at W20, ...

  const event = !isBossWave && eventId && WAVE_EVENTS[eventId] ? WAVE_EVENTS[eventId] : null;
  const eventCountMult = event ? event.countMult : 1.0;
  const eventGoldMult = event ? event.goldMult || 1.0 : 1.0;

  let spawnIds;
  let baseCount;
  let interval;
  let mix;
  let sprengerCount = 0;
  let goldReward;
  let hpScale = 1.0;
  let wallDamageScale = 1.0;
  let bossCount = 0;
  let resolvedBossId = null;
  let bossDef = null;

  if (isBossWave) {
    // Reine Solo-Bosskämpfe alle 10 Wellen (W10 = immer Der Koloss; ab W20 Rotation)
    resolvedBossId =
      bossId && BOSS_TYPES[bossId]
        ? bossId
        : bossTier === 1
          ? 'koloss'
          : ROTATION_BOSS_IDS[0];
    bossDef = BOSS_TYPES[resolvedBossId] || BOSS_TYPES.koloss;

    spawnIds = ['top'];
    baseCount = 0;
    interval = 0.25;
    mix = {};
    sprengerCount = 0;
    hpScale =
      ENEMY_BALANCE.bossHpMultiplier *
      (1 + (bossTier - 1) * ENEMY_BALANCE.bossTierHpStep);
    wallDamageScale = 1 + (bossTier - 1) * 0.3;
    bossCount = 1;
    goldReward = Math.round(150 + (bossTier - 1) * 95);
  } else if (w <= 9) {
    const tpl = EARLY_WAVE_BASE[w];
    spawnIds = [...tpl.spawns];
    baseCount = tpl.baseCount;
    interval = tpl.interval;
    mix = buildRandomWaveMix(w);
    sprengerCount = 0; // Sprenger erst ab Welle 11+
    goldReward = Math.round(tpl.gold * eventGoldMult);
    hpScale = 1.0;
    wallDamageScale = 1.0;
  } else {
    // Ab Welle 11+: Nahtlose Steigerung direkt ab Welle-9-Niveau
    // Ziel-Kampfdauer: 15–25 s, im späten Spiel über gestaffeltes Spawning bis ~40 s
    const extra = w - 9; // 2 bei Welle 11, 3 bei Welle 12, ...
    spawnIds = [...ALL_SPAWNS];
    baseCount = Math.round(92 + extra * 11);
    interval = Math.max(0.068, 0.13 - extra * 0.0022);
    mix = buildRandomWaveMix(w);

    // Sprenger: erst ab Welle 11+, anfangs sehr selten (1) und langsam steigend
    const baseSprenger = 1 + Math.floor((w - 11) / 3);
    const sprengerVariance = w >= 13 && Math.random() < 0.35 ? 1 : 0;
    sprengerCount = Math.min(9, baseSprenger + sprengerVariance);

    hpScale = 1 + extra * 0.095;
    wallDamageScale = 1 + extra * 0.045;
    goldReward = Math.round((66 + extra * 9) * eventGoldMult);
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
  const maxActiveEnemies =
    event?.id === 'horde'
      ? ENEMY_BALANCE.maxActiveEnemiesHorde
      : ENEMY_BALANCE.maxActiveEnemies;

  return {
    wave: w,
    isBossWave,
    bossTier,
    bossId: resolvedBossId,
    bossDef,
    event,
    spawnIds,
    spawns: spawnIds.map((id) => SPAWN_POINTS[id]),
    composition,
    activeTypes: Object.keys(composition),
    enemyCount: totalCount,
    maxActiveEnemies,
    spawnInterval: interval,
    enemySpeed,
    hpScale,
    wallDamageScale,
    goldReward,
  };
}
