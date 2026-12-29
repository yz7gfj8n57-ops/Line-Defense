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
  separationRadius: 26,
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
  ICE: 10,
  GRAVITY: 11,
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
    corrodedDamageMult: 1.5, // +50 % mehr Schaden auf verätzte Gegner (Basis-Stapel 1)
    corrodedStackDamageBonus: 0.25, // Doppel-Destillat: +25 % pro extra Säure-Stapel (+75 % / +100 %)
    corrodedWallDamageMult: 0.8, // Verätzte Gegner machen −20 % weniger Mauerschaden
    corrodedStackWallDebuff: 0.075, // Doppel-Destillat: bis −35 % Mauerschaden bei 3 Stapeln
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
    heatedDuration: 10.0, // Synergie Glüh-Barriere (Stahl + Feuer): glüht 10 s
    heatedDps: 3.6, // Verbrennungsschaden entlang glühender Stahlmauer
  },
  ice: {
    id: 8,
    key: 'ice',
    label: 'Frost',
    desc: 'Verlangsamt stark & macht spröde (+35 % Mauer-/Explosionsschaden)',
    color: '#4ea8c9',
    swatchColor: '#5bc0de',
    barColor: '#9be7ff',
    solid: false,
    surfaceId: SURFACE_IDS.ICE,
    diameterCells: 2,
    baseTank: 210,
    baseCharges: 7,
    inkCostPerCell: 1.5,
    slowFactor: 0.48, // ~52 % Verlangsamung
    chillDuration: 2.6,
    brittleDamageMult: 1.35, // +35 % Schaden durch Mauern, Stahlmauern & Explosionen
    thermoRadius: 36, // Synergie Thermoschock: Dampf-Explosion
    thermoDamage: 5.4,
    shardCount: 3, // Upgrade Eissplitter
    shardRadius: 48,
    shardDamage: 1.2,
    shardChillDuration: 1.8,
  },
  gravity: {
    id: 9,
    key: 'gravity',
    label: 'Gravitation',
    desc: 'Anziehungsfeld: zieht Gegner seitlich an & bremst (~20 %)',
    color: '#0d0a14',
    swatchColor: '#e03c8a',
    barColor: '#ff7eb6',
    solid: false,
    surfaceId: SURFACE_IDS.GRAVITY,
    diameterCells: 2,
    baseTank: 175,
    baseCharges: 11,
    inkCostPerCell: 1.75,
    pullRadius: 64,
    pullStrength: 2.25,
    slowFactor: 0.66, // Spürbare Abbremsung während des aktiven Sogs
    maxPullDuration: 1.4, // Max. ~1,4 s aktiver Griff, danach zwingende Freigabe
    releaseImmuneDuration: 1.75, // ~1,75 s Immunität gegen erneutes Festhängen
    horizonDotMult: 1.35, // Synergie Ereignishorizont: +35 % DoT-Schaden
    implosionRadius: 44, // Synergie Implosions-Wall: Sog- & Quetsch-Radius bei Mauerbruch
    implosionDamage: 2.8, // Flächenschaden bei Mauer-Implosion
    implosionPullStrength: 22, // Ruckartiger Zusammenzug auf die Bruchstelle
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
  8: 'ice',
  9: 'gravity',
};

// Zufällige Start-Elemente (Taktik-Freischaltung: Basis-Spezial-Striche außer Stahl & Shop-Exklusiv)
export const RANDOM_START_ELEMENTS = ['oil', 'fire', 'acid', 'poison', 'lightning', 'ice'];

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
  // Anti-Steckenbleiben-KI & Softlock-Failsafe (z. B. bei Stahlmauer-Taschen)
  stuckUnstickTime: 1.2,       // Sek. ohne Fortschritt -> 100 % Flow-Field-Ausbruch
  stuckFailsafeTime: 6.0,      // Sek. echt gefangen -> sauberes Auflösen (kein Softlock)
  stuckBossUnstickTime: 14.0,  // Sek. bevor ein festsitzender Boss sich freischlägt
  stuckBossFailsafeTime: 32.0, // Deutlich längerer Zeitraum für Bosse (kein Stun-Lock-Exploit)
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
    shieldElementHits: 3, // Schild bricht nach 3 Element-Treffern oder unter 50 % HP durch physischen Schaden
  },
  charger: {
    id: 'charger',
    label: 'Sturm-Läufer',
    color: '#c94a1e',
    hp: 5,
    speedMult: 0.86,
    wallDamage: 2.8,
    heartDamage: 2,
    size: 8,
    flowWeightMin: 0.68,
    flowWeightMax: 0.80,
    chewCooldown: 0.085,
    breachSplash: 0,
    explosionRadius: 0,
    isCharger: true,
    chargeMaxMult: 1.75,
    chargeRampRate: 0.48,
    chargeWallBonus: 1.7,
  },
  healer: {
    id: 'healer',
    label: 'Heiler',
    color: '#2fa866',
    hp: 5,
    speedMult: 0.78,
    wallDamage: 1.6,
    heartDamage: 2,
    size: 8,
    flowWeightMin: 0.74,
    flowWeightMax: 0.86,
    chewCooldown: 0.09,
    breachSplash: 0,
    explosionRadius: 0,
    isHealer: true,
    healInterval: 3.0,
    healRadius: 56,
    healAmount: 2.2,
  },
  absorber: {
    id: 'absorber',
    label: 'Blitzableiter',
    color: '#2b7a94',
    hp: 6,
    speedMult: 0.82,
    wallDamage: 2.0,
    heartDamage: 2,
    size: 8,
    flowWeightMin: 0.72,
    flowWeightMax: 0.84,
    chewCooldown: 0.085,
    breachSplash: 0,
    explosionRadius: 0,
    isAbsorber: true,
    lightningResistMult: 0.22,
    attractRadius: 74,
  },
  phaser: {
    id: 'phaser',
    label: 'Phasen-Springer',
    color: '#8f46c9',
    hp: 4,
    speedMult: 0.94,
    wallDamage: 2.0,
    heartDamage: 2,
    size: 8,
    flowWeightMin: 0.75,
    flowWeightMax: 0.88,
    chewCooldown: 0.08,
    breachSplash: 0,
    explosionRadius: 0,
    isPhaser: true,
    phaserChargeDuration: 0.8,
    phaserMaxJumpPx: 26,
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
    heartDamage: 10,
    heartPattern: 'brood_crash',
    broodCount: 5,
    broodType: 'swarm',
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
    heartDamage: 3,
    heartPattern: 'drain',
    drainInterval: 0.9,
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
    heartDamage: 3,
    heartPattern: 'flurry',
    flurryStrikes: 3,
    flurryInterval: 0.45,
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
    heartDamage: 4,
    heartPattern: 'flurry',
    flurryStrikes: 3,
    flurryInterval: 0.42,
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
    heartDamage: 3,
    heartPattern: 'drain',
    drainInterval: 0.9,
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
    heartDamage: 10,
    heartPattern: 'brood_crash',
    broodCount: 4,
    broodType: 'swarm',
    size: 16,
    flowWeightMin: 0.64,
    flowWeightMax: 0.74,
    chewCooldown: 0.08,
    breachSplash: 1,
    blindBuild: true,
  },
  eraser: {
    id: 'eraser',
    label: 'Der Radierer',
    subtitle: 'Radiert alle 4,5 s Mauern & Elemente vor sich weg (außer Stahl)',
    color: '#d96c88',
    hp: 66,
    speedMult: 0.40,
    wallDamage: 10,
    heartDamage: 4,
    heartPattern: 'gnaw',
    size: 18,
    flowWeightMin: 0.62,
    flowWeightMax: 0.72,
    chewCooldown: 0.08,
    breachSplash: 1,
    eraseInterval: 4.5,
    eraseTelegraphDuration: 0.72,
    eraseRangePx: 54,
    eraseHalfAngleRad: 0.68,
  },
  chrono: {
    id: 'chrono',
    label: 'Chrono-Uhrwerk',
    subtitle: 'Zeit-Stoß (+Tempo & Begleiter) · Rückspul-Glitch unter 50 % HP',
    color: '#b88a24',
    hp: 64,
    speedMult: 0.42,
    wallDamage: 9,
    heartDamage: 3,
    heartPattern: 'drain',
    drainInterval: 0.9,
    size: 18,
    flowWeightMin: 0.64,
    flowWeightMax: 0.74,
    chewCooldown: 0.08,
    breachSplash: 1,
    chronoInterval: 5.0,
    chronoTelegraphDuration: 0.68,
    chronoBoostDuration: 1.8,
    chronoBoostMult: 1.55,
    chronoCompanionCount: 3,
    chronoRewindHealRatio: 0.10,
  },
};

export const ROTATION_BOSS_IDS = [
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
  {
    id: 'ink_tax',
    icon: '¤',
    shortLabel: 'Steuer',
    title: 'Tinten-Steuer',
    downside: 'Jede Welle startet mit −15 % weniger Tinte',
    upside: '+35 % mehr Gold aus allen Quellen',
  },
  {
    id: 'fragile_foundation',
    icon: '╳',
    shortLabel: 'Brüchig',
    title: 'Brüchiges Fundament',
    downside: 'Alle Mauern halten −25 % weniger aus',
    upside: 'Sofort +80 Gold & nächste Wahl garantiert Episch/Legendär',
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
    baseCost: 25,
    costScale: 1.88,
    maxLevel: 12,
    perLevel: 45,
  },
  {
    id: 'baseWallHp',
    title: 'Basis-Mauer-HP',
    desc: '+1 Mauer-Stabilität pro Stufe',
    baseCost: 35,
    costScale: 1.95,
    maxLevel: 10,
    perLevel: 1,
  },
  {
    id: 'baseHeartHp',
    title: 'Basis-Herz-HP',
    desc: '+5 Herz-Leben pro Stufe',
    baseCost: 30,
    costScale: 1.88,
    maxLevel: 12,
    perLevel: 5,
  },
  {
    id: 'elementDamage',
    title: 'Element-Synergie-Schaden',
    desc: '+15 % Feuer-, Öl- & Säure-Schaden pro Stufe',
    baseCost: 40,
    costScale: 1.98,
    maxLevel: 10,
    perLevel: 0.15,
  },
  {
    id: 'goldMultiplier',
    title: 'Gold-Multiplikator',
    desc: '+10 % mehr Gold pro Stufe',
    baseCost: 50,
    costScale: 2.02,
    maxLevel: 10,
    perLevel: 0.1,
  },
  {
    id: 'luck',
    title: 'Glück',
    desc: 'Erhöht Chance auf Seltene & Epische Run-Karten',
    baseCost: 55,
    costScale: 2.05,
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
    cost: 900,
  },
  {
    id: 'ban',
    title: 'Bannen',
    desc: '1× pro Run: Eine Upgrade-Karte dauerhaft aus dem Run entfernen.',
    cost: 1400,
  },
  {
    id: 'threeCards',
    title: '3 statt 2 Karten',
    desc: 'Zeigt nach jeder Welle 3 statt 2 Upgrade-Optionen.',
    cost: 2200,
  },
  {
    id: 'startElement',
    title: 'Start-Element',
    desc: 'Startet Welle 1 mit einem zufälligen Element-Strich (außer Stahlmauer).',
    cost: 3200,
  },
];

// ============================================================================
// Upgrade-Seltenheiten & Glück-Gewichtung (inkl. Legendär für Shop-/Boss-Karten)
// ============================================================================
export const UPGRADE_RARITIES = {
  common: {
    id: 'common',
    label: 'Gewöhnlich',
    baseWeight: 66,
  },
  rare: {
    id: 'rare',
    label: 'Selten',
    baseWeight: 23,
  },
  epic: {
    id: 'epic',
    label: 'Episch',
    baseWeight: 7,
  },
  legendary: {
    id: 'legendary',
    label: 'Legendär',
    baseWeight: 4,
  },
};

/**
 * Dynamische Wellen- & Glück-abhängige Seltenheits-Gewichtung:
 * - W1–4 (Einstieg): überwiegend Gewöhnlich & Selten, kaum Episch, noch kein Legendär
 * - W5–10 (Mittelspiel): spürbar mehr Selten & Episch, erste kleine Legendär-Chance
 * - W11+ & nach Boss-Sieg: deutlich erhöhte Episch- & Legendär-Chancen
 */
export function getRarityWeights(luckLevel = 0, waveNumber = 1, afterBoss = false) {
  const lvl = Math.max(0, luckLevel);
  const w = Math.max(1, waveNumber);

  let common;
  let rare;
  let epic;
  let legendary;

  if (w <= 4) {
    common = 68;
    rare = 27;
    epic = 5;
    legendary = lvl > 0 ? Math.min(2, lvl * 0.25) : 0;
  } else if (w <= 10) {
    common = 46;
    rare = 34;
    epic = 16;
    legendary = 4;
  } else {
    const deepBoost = Math.min(6, Math.floor((w - 11) / 5) * 1.5);
    common = Math.max(24, 34 - deepBoost);
    rare = 32;
    epic = 24 + deepBoost * 0.5;
    legendary = 10 + deepBoost * 0.5;
  }

  if (afterBoss) {
    common = Math.max(14, common - 14);
    epic += 8;
    legendary += 9;
  }

  return {
    common: Math.max(14, common - lvl * 3.4),
    rare: rare + lvl * 1.7,
    epic: epic + lvl * 1.35,
    legendary: Math.max(0, legendary + (w >= 5 || afterBoss ? lvl * 0.85 : 0)),
  };
}

// ============================================================================
// Rubbellos-Stufen im Retro-Shop (Duplikat-geschützt: je 6 Silber & 6 Gold)
// ============================================================================
export const SCRATCH_TICKETS = [
  {
    id: 'silver',
    cost: 450,
    costStep: 75,
    tier: 'silver',
    cardIds: [
      'shop_zuendfunke',
      'shop_stahl_reflex',
      'shop_seuchen_sprung',
      'unlock_gravity',
      'syn_ereignishorizont',
      'upg_goldene_ruestung',
    ],
  },
  {
    id: 'gold',
    cost: 1250,
    costStep: 200,
    tier: 'gold',
    cardIds: [
      'shop_notgroschen',
      'shop_aetzende_asche',
      'shop_meister_architekt',
      'syn_hochspannungs_pol',
      'upg_zinseszins',
      'upg_blut_tinte',
    ],
  },
];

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
    id: 'tank_ice',
    category: 'stroke',
    rarity: 'common',
    icon: '❄',
    swatch: WALL_TYPES.ice.swatchColor,
    title: '+30 % Frost-Tank',
    desc: 'Mehr Frost-Strichkraft für längere Eis-Barrieren & Slow-Zonen.',
    canOffer(run) {
      return run.unlockedSlots.includes('ice');
    },
    apply(run) {
      run.tankMultByType.ice *= 1.3;
    },
  },
  {
    id: 'tank_gravity',
    category: 'stroke',
    rarity: 'common',
    icon: '◎',
    swatch: WALL_TYPES.gravity.swatchColor,
    title: '+30 % Gravitations-Tank',
    desc: 'Mehr Gravitations-Strichkraft für stärkere Sog-Killboxen.',
    canOffer(run) {
      return run.unlockedSlots.includes('gravity');
    },
    apply(run) {
      run.tankMultByType.gravity *= 1.3;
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

  // ==========================================================================
  // 6 Exklusive Shop-Rubbellos-Karten (poolUnlocked: false bis freigerubbelt!)
  // ==========================================================================
  {
    id: 'shop_zuendfunke',
    category: 'duo',
    rarity: 'rare',
    icon: '⚡',
    title: 'Zündfunke',
    desc: 'Blitze entzünden getroffene Öl-Flächen sofort in Flammen.',
    canOffer(run) {
      return (
        !run.hasZuendfunke &&
        run.unlockedSlots.includes('lightning') &&
        run.unlockedSlots.includes('oil')
      );
    },
    apply(run) {
      run.hasZuendfunke = true;
    },
  },
  {
    id: 'shop_stahl_reflex',
    category: 'stroke',
    rarity: 'rare',
    icon: '▣',
    title: 'Stahl-Reflex',
    desc: 'Gegner, die gegen Stahlmauern schlagen, erleiden sofortigen Dornenschaden.',
    canOffer(run) {
      return !run.hasStahlReflex && run.unlockedSlots.includes('steel');
    },
    apply(run) {
      run.hasStahlReflex = true;
    },
  },
  {
    id: 'shop_seuchen_sprung',
    category: 'stroke',
    rarity: 'epic',
    icon: '☣',
    title: 'Seuchen-Sprung',
    desc: 'Stirbt ein vergifteter Gegner, springt das Gift auf bis zu 2 nahe Gegner über.',
    canOffer(run) {
      return !run.hasSeuchenSprung && run.unlockedSlots.includes('poison');
    },
    apply(run) {
      run.hasSeuchenSprung = true;
    },
  },
  {
    id: 'shop_notgroschen',
    category: 'economy',
    rarity: 'epic',
    icon: '●',
    title: 'Notgroschen',
    desc: 'Sofort +25 Gold & ungenutzte Tinte gibt zusätzlich +50 % Bonus-Gold.',
    canOffer(run) {
      return run.notgroschenLevel < 2;
    },
    apply(run) {
      run.notgroschenLevel += 1;
      run.instantGoldBonus = (run.instantGoldBonus || 0) + 25;
    },
  },
  {
    id: 'shop_aetzende_asche',
    category: 'duo',
    rarity: 'epic',
    icon: '🔥',
    title: 'Ätzende Asche',
    desc: 'Gegner, die durch Feuer sterben, hinterlassen eine 3-Sek.-Säure-Pfütze.',
    canOffer(run) {
      return !run.hasAetzendeAsche && run.unlockedSlots.includes('fire');
    },
    apply(run) {
      run.hasAetzendeAsche = true;
    },
  },
  {
    id: 'shop_meister_architekt',
    category: 'stroke',
    rarity: 'legendary',
    icon: '♛',
    title: 'Meister-Architekt',
    desc: '+25 % maximale Tinte für alle Striche UND Mauern halten +20 % mehr aus.',
    canOffer(run) {
      return run.architectLevel < 2;
    },
    apply(run) {
      run.architectLevel += 1;
      run.wallHpMultiplier *= 1.2;
      for (const k of Object.keys(run.tankMultByType)) {
        run.tankMultByType[k] *= 1.25;
      }
    },
  },

  // ==========================================================================
  // 7 Legendäre Boss-Signaturkarten (poolUnlocked: false bis Boss besiegt!)
  // ==========================================================================
  {
    id: 'boss_koloss_bollwerk',
    category: 'boss',
    rarity: 'legendary',
    bossId: 'koloss',
    icon: '♛',
    title: 'Koloss-Bollwerk',
    desc: 'Alle festen Mauern erhalten +60 % HP und +1 Pinselbreite.',
    canOffer(run) {
      return !run.hasKolossBollwerk;
    },
    apply(run) {
      run.hasKolossBollwerk = true;
      run.wallHpMultiplier *= 1.6;
      run.standardBrushBonus = Math.min(3, run.standardBrushBonus + 1);
    },
  },
  {
    id: 'boss_schwarm_echo',
    category: 'boss',
    rarity: 'legendary',
    bossId: 'schwarm_mutter',
    icon: '♛',
    title: 'Schwarm-Echo',
    desc: 'Jeder 5. besiegte Gegner löst eine Schockwelle auf nahe Feinde aus.',
    canOffer(run) {
      return !run.hasSchwarmEcho;
    },
    apply(run) {
      run.hasSchwarmEcho = true;
    },
  },
  {
    id: 'boss_phasen_schild',
    category: 'boss',
    rarity: 'legendary',
    bossId: 'phasen_wanderer',
    icon: '♛',
    title: 'Phasen-Schild',
    desc: 'Das Herz startet jede Welle mit +6 Schild & +15 % max. Herz-HP.',
    canOffer(run) {
      return !run.hasPhasenSchild;
    },
    apply(run) {
      run.hasPhasenSchild = true;
      const add = Math.max(2, Math.round(run.maxHeartHp * 0.15));
      run.maxHeartHp += add;
      run.heartHp = Math.min(run.maxHeartHp, run.heartHp + add);
    },
  },
  {
    id: 'boss_trickster_blatt',
    category: 'boss',
    rarity: 'legendary',
    bossId: 'trickster',
    icon: '♛',
    title: 'Trickster-Blatt',
    desc: '+2 Gratis-Rerolls pro Welle & +20 % mehr Gold im gesamten Run.',
    canOffer(run) {
      return !run.hasTricksterBlatt;
    },
    apply(run) {
      run.hasTricksterBlatt = true;
    },
  },
  {
    id: 'boss_assassinen_stich',
    category: 'boss',
    rarity: 'legendary',
    bossId: 'assassine',
    icon: '♛',
    title: 'Assassinen-Stich',
    desc: 'Alle Mauern, Dornen & Elemente verursachen +35 % Schaden.',
    canOffer(run) {
      return !run.hasAssassinenStich;
    },
    apply(run) {
      run.hasAssassinenStich = true;
    },
  },
  {
    id: 'boss_magier_fokus',
    category: 'boss',
    rarity: 'legendary',
    bossId: 'magier',
    icon: '♛',
    title: 'Magier-Fokus',
    desc: '+40 % Element-Tinte für alle Elemente & +35 % Element-Schaden.',
    canOffer(run) {
      return !run.hasMagierFokus;
    },
    apply(run) {
      run.hasMagierFokus = true;
      for (const k of ['oil', 'fire', 'acid', 'poison', 'lightning', 'ice', 'gravity']) {
        run.tankMultByType[k] *= 1.4;
      }
    },
  },
  {
    id: 'boss_schatten_tinte',
    category: 'boss',
    rarity: 'legendary',
    bossId: 'schatten',
    icon: '♛',
    title: 'Schatten-Tinte',
    desc: '+40 % Standard-Tinte, +30 % Mauer-HP & doppelter Mauer-Gegenschaden.',
    canOffer(run) {
      return !run.hasSchattenTinte;
    },
    apply(run) {
      run.hasSchattenTinte = true;
      run.tankMultByType.standard *= 1.4;
      run.wallHpMultiplier *= 1.3;
    },
  },
  {
    id: 'boss_korrektur_tinte',
    category: 'boss',
    rarity: 'legendary',
    bossId: 'eraser',
    icon: '♛',
    title: 'Korrektur-Tinte',
    desc: 'Gewährt in jeder Kampfwelle 25 % Live-Mauer-Tinte zum Nachzeichnen & Flicken.',
    canOffer(run) {
      return !run.hasKorrekturTinte;
    },
    apply(run) {
      run.hasKorrekturTinte = true;
    },
  },
  {
    id: 'boss_zeitlupe',
    category: 'boss',
    rarity: 'legendary',
    bossId: 'chrono',
    icon: '♛',
    title: 'Zeitlupe',
    desc: 'Element-Striche verlangsamen Gegner 2 s extra & alle Element-DoTs dauern +25 % länger.',
    canOffer(run) {
      return !run.hasZeitlupe;
    },
    apply(run) {
      run.hasZeitlupe = true;
    },
  },

  // ==========================================================================
  // Phase 3: 10 neue Basis-Run-Karten (Frost, Synergien & Build-Arounds)
  // ==========================================================================
  {
    id: 'unlock_ice',
    category: 'unlock',
    rarity: 'rare',
    icon: '❄',
    swatch: WALL_TYPES.ice.swatchColor,
    title: 'Frost-Linie',
    desc: 'Kristall-Spur: verlangsamt Gegner stark & macht sie spröde (+35 % Mauer-/Explosionsschaden).',
    canOffer(run) {
      return run.unlockedSlots.length < 4 && !run.unlockedSlots.includes('ice');
    },
    apply(run) {
      if (!run.unlockedSlots.includes('ice')) {
        run.unlockedSlots.push('ice');
      }
      run.selectedWallType = 'ice';
    },
  },
  {
    id: 'syn_thermoschock',
    category: 'duo',
    rarity: 'epic',
    duoLabel: 'Feuer + Frost',
    synergyElements: ['fire', 'ice'],
    icon: '❖',
    title: 'Thermoschock',
    desc: 'Trifft Feuer auf unterkühlte Gegner, entsteht eine Dampf-Explosion mit Flächenschaden.',
    canOffer(run) {
      if (run.hasThermoschock) return false;
      const hasFire = run.unlockedSlots.includes('fire');
      const hasIce = run.unlockedSlots.includes('ice');
      return (hasFire && hasIce) || (run.unlockedSlots.length < 4 && (hasFire || hasIce));
    },
    apply(run) {
      run.hasThermoschock = true;
    },
  },
  {
    id: 'upg_eissplitter',
    category: 'stroke',
    rarity: 'rare',
    synergyElements: ['ice'],
    icon: '❄',
    title: 'Eissplitter',
    desc: 'Stirbt ein unterkühlter Gegner, fliegen 3 Eispixel ab und frieren nahe Feinde ein.',
    canOffer(run) {
      return !run.hasEissplitter && run.unlockedSlots.includes('ice');
    },
    apply(run) {
      run.hasEissplitter = true;
    },
  },
  {
    id: 'upg_doppel_destillat',
    category: 'stroke',
    rarity: 'rare',
    synergyElements: ['acid', 'poison'],
    icon: '☣',
    title: 'Doppel-Destillat',
    desc: 'Säure (bis +100 % Schaden & −35 % Mauer-Angriff) & Gift stapeln bis 3×.',
    canOffer(run) {
      return (
        !run.hasDoppelDestillat &&
        (run.unlockedSlots.includes('acid') || run.unlockedSlots.includes('poison'))
      );
    },
    apply(run) {
      run.hasDoppelDestillat = true;
    },
  },
  {
    id: 'syn_oel_sumpf',
    category: 'duo',
    rarity: 'rare',
    synergyElements: ['oil', 'fire'],
    icon: '■',
    title: 'Öl-Sumpf',
    desc: 'Gegner auf Öl sind noch langsamer und erleiden +30 % Feuerschaden.',
    canOffer(run) {
      return !run.hasOelSumpf && run.unlockedSlots.includes('oil');
    },
    apply(run) {
      run.hasOelSumpf = true;
    },
  },
  {
    id: 'upg_katalysator',
    category: 'stroke',
    rarity: 'epic',
    synergyElements: ['acid'],
    icon: '☣',
    title: 'Katalysator',
    desc: 'Säure löst Gegner-Schilde sofort auf & verursacht +35 % Schaden gegen Panzer/Bosse.',
    canOffer(run) {
      return !run.hasKatalysator && run.unlockedSlots.includes('acid');
    },
    apply(run) {
      run.hasKatalysator = true;
    },
  },
  {
    id: 'upg_schrott_verwerter',
    category: 'economy',
    rarity: 'common',
    icon: '▣',
    title: 'Schrott-Verwerter',
    desc: 'Zerstörte Mauer-Abschnitte geben dir in der nächsten Welle Bonus-Tinte (bis +35 %).',
    canOffer(run) {
      return (run.schrottLevel || 0) < 3;
    },
    apply(run) {
      run.schrottLevel = (run.schrottLevel || 0) + 1;
    },
  },
  {
    id: 'syn_hochspannungs_kette',
    category: 'duo',
    rarity: 'epic',
    synergyElements: ['lightning'],
    icon: '⚡',
    title: 'Hochspannungs-Kette',
    desc: 'Stirbt ein Gegner durch Blitz, springt ein Sekundär-Blitz auf bis zu 2 nahe Gegner.',
    canOffer(run) {
      return !run.hasHochspannungsKette && run.unlockedSlots.includes('lightning');
    },
    apply(run) {
      run.hasHochspannungsKette = true;
    },
  },
  {
    id: 'upg_element_ueberdruck',
    category: 'stroke',
    rarity: 'epic',
    icon: '◆',
    title: 'Element-Überdruck',
    desc: 'Alle Element-Linien machen +40 % Schaden, aber feste Mauern haben −20 % HP.',
    canOffer(run) {
      return (
        !run.hasElementUeberdruck &&
        run.unlockedSlots.some((k) => k !== 'standard' && k !== 'steel')
      );
    },
    apply(run) {
      run.hasElementUeberdruck = true;
      run.wallHpMultiplier *= 0.8;
    },
  },
  {
    id: 'upg_ueberladung',
    category: 'stroke',
    rarity: 'rare',
    synergyElements: ['lightning'],
    icon: '⚡',
    title: 'Überladung',
    desc: 'Blitze schlagen doppelt so schnell zu, kosten beim Zeichnen aber +25 % mehr Tinte.',
    canOffer(run) {
      return !run.hasUeberladung && run.unlockedSlots.includes('lightning');
    },
    apply(run) {
      run.hasUeberladung = true;
    },
  },

  // ==========================================================================
  // Phase 3: 6 neue exklusive Shop-Rubbellos-Karten (3 Silber + 3 Gold)
  // ==========================================================================
  {
    id: 'unlock_gravity',
    category: 'unlock',
    rarity: 'rare',
    icon: '◎',
    swatch: WALL_TYPES.gravity.swatchColor,
    title: 'Gravitations-Linie',
    desc: 'Anziehungsfeld: lenkt Gegner seitlich in deine Fallen & bremst sie um 20 %.',
    canOffer(run) {
      return run.unlockedSlots.length < 4 && !run.unlockedSlots.includes('gravity');
    },
    apply(run) {
      if (!run.unlockedSlots.includes('gravity')) {
        run.unlockedSlots.push('gravity');
      }
      run.selectedWallType = 'gravity';
    },
  },
  {
    id: 'syn_ereignishorizont',
    category: 'duo',
    rarity: 'epic',
    synergyElements: ['gravity'],
    icon: '◎',
    title: 'Ereignishorizont',
    desc: 'Gegner im Gravitationsfeld erleiden +35 % mehr Schaden durch Feuer, Säure & Gift.',
    canOffer(run) {
      return !run.hasEreignishorizont && run.unlockedSlots.includes('gravity');
    },
    apply(run) {
      run.hasEreignishorizont = true;
    },
  },
  {
    id: 'upg_goldene_ruestung',
    category: 'economy',
    rarity: 'epic',
    icon: '▣',
    title: 'Goldene Rüstung',
    desc: 'Alle Mauern erhalten +2 % HP pro 25 gesammeltem Run-Gold (max. +60 %).',
    canOffer(run) {
      return !run.hasGoldeneRuestung;
    },
    apply(run) {
      run.hasGoldeneRuestung = true;
    },
  },
  {
    id: 'syn_hochspannungs_pol',
    category: 'duo',
    rarity: 'legendary',
    duoLabel: 'Blitz + Gravitation',
    synergyElements: ['lightning', 'gravity'],
    icon: '⚡',
    title: 'Hochspannungs-Pol',
    desc: 'Trifft ein Blitz eine Gravitations-Linie, werden alle Gegner im Feld gleichzeitig geschockt.',
    canOffer(run) {
      if (run.hasHochspannungsPol) return false;
      const hasGrav = run.unlockedSlots.includes('gravity');
      const hasBolt = run.unlockedSlots.includes('lightning');
      return hasGrav && (hasBolt || run.unlockedSlots.length < 4);
    },
    apply(run) {
      run.hasHochspannungsPol = true;
    },
  },
  {
    id: 'upg_zinseszins',
    category: 'economy',
    rarity: 'legendary',
    icon: '●',
    title: 'Zinseszins',
    desc: 'Nach jeder Welle erhältst du +10 % Zinsen auf dein aktuelles Run-Gold (max. +50 G).',
    canOffer(run) {
      return !run.hasZinseszins;
    },
    apply(run) {
      run.hasZinseszins = true;
    },
  },
  {
    id: 'upg_blut_tinte',
    category: 'survival',
    rarity: 'legendary',
    icon: '♥',
    title: 'Blut-Tinte',
    desc: 'Bei Herz-Schaden stößt eine Druckwelle Gegner zurück & gibt +30 % Bonus-Tinte nächste Welle.',
    canOffer(run) {
      return !run.hasBlutTinte;
    },
    apply(run) {
      run.hasBlutTinte = true;
    },
  },

  // ==========================================================================
  // 4 neue Cross-Element-Synergien (Supraleiter, Teer-Seuche, Glüh-Barriere, Implosions-Wall)
  // ==========================================================================
  {
    id: 'syn_supraleiter',
    category: 'duo',
    rarity: 'epic',
    duoLabel: 'Frost + Blitz',
    synergyElements: ['ice', 'lightning'],
    icon: '⚡',
    title: 'Supraleiter',
    desc: 'Kettenblitze zwischen unterkühlten Gegnern ohne Schadensverlust & +50 % Reichweite.',
    canOffer(run) {
      return (
        !run.hasSupraleiter &&
        run.unlockedSlots.includes('ice') &&
        run.unlockedSlots.includes('lightning')
      );
    },
    apply(run) {
      run.hasSupraleiter = true;
    },
  },
  {
    id: 'syn_teer_seuche',
    category: 'duo',
    rarity: 'rare',
    duoLabel: 'Gift + Öl',
    synergyElements: ['poison', 'oil'],
    icon: '☣',
    title: 'Teer-Seuche',
    desc: 'Vergiftete Gegner auf Öl kriechen doppelt langsam & ziehen giftige Sporen nach sich.',
    canOffer(run) {
      return (
        !run.hasTeerSeuche &&
        run.unlockedSlots.includes('poison') &&
        run.unlockedSlots.includes('oil')
      );
    },
    apply(run) {
      run.hasTeerSeuche = true;
    },
  },
  {
    id: 'syn_glueh_barriere',
    category: 'duo',
    rarity: 'epic',
    duoLabel: 'Stahl + Feuer',
    synergyElements: ['steel', 'fire'],
    icon: '🔥',
    title: 'Glüh-Barriere',
    desc: 'Feuer an einer Stahlmauer erhitzt sie 10 s lang zur glühenden Brand-Wand.',
    canOffer(run) {
      return (
        !run.hasGluehBarriere &&
        run.unlockedSlots.includes('steel') &&
        run.unlockedSlots.includes('fire')
      );
    },
    apply(run) {
      run.hasGluehBarriere = true;
    },
  },
  {
    id: 'syn_implosions_wall',
    category: 'duo',
    rarity: 'epic',
    duoLabel: 'Gravitation + Mauer',
    synergyElements: ['gravity'],
    icon: '◎',
    title: 'Implosions-Wall',
    desc: 'Bricht eine Mauer im Gravitationsfeld, zieht die Implosion Feinde zusammen & quetscht sie.',
    canOffer(run) {
      return !run.hasImplosionsWall && run.unlockedSlots.includes('gravity');
    },
    apply(run) {
      run.hasImplosionsWall = true;
    },
  },
];

export function getPermanentUpgradeCost(upgradeDef, currentLevel) {
  return Math.round(upgradeDef.baseCost * Math.pow(upgradeDef.costScale, currentLevel));
}

export function getScratchTicketCost(ticketDef, unlockedInTier = 0) {
  const base = ticketDef.cost || 0;
  const step = ticketDef.costStep || 0;
  return base + Math.max(0, unlockedInTier) * step;
}

// ============================================================================
// 3-Phasen-Roguelike-Schwierigkeitskurve (zentral & leicht anpassbar)
// - Phase 1 (W1–4): Fairer Einstieg, erste Synergien bauen (W4: Geist)
// - Phase 2 (W5–10): Taktischer Druck (W5 Brecher, W6 Sturm-Läufer, W7 Heiler,
//   W8 Splitter + Blitzableiter, W9 Phasen-Springer) & harter W10-Boss-Check
// - Phase 3 (W11+): Echtes Endgame mit leicht exponentiellem HP-/Mengen-Anstieg,
//   gefährlichen Kombis (W11+ Sprenger, W13+ Springer, W15+ Schild-Träger + Heiler)
// ============================================================================
export const DIFFICULTY_CURVE = {
  // Phase 2 (W5–W9): spürbar ansteigender HP-Multiplikator vor dem 1. Boss
  midHpByWave: { 5: 1.08, 6: 1.18, 7: 1.28, 8: 1.40, 9: 1.54 },
  midWallDmgByWave: { 5: 1.02, 6: 1.05, 7: 1.08, 8: 1.12, 9: 1.16 },
  // Phase 3 (W11+): leicht exponentielle Skalierung
  endgameHpBase: 1.62,
  endgameHpExpRate: 1.085, // pro Welle ab W11 (~2.4x bei W15, ~3.6x bei W20)
  endgameBossExpRate: 1.88, // Boss-Tier-Multiplikator (W20, W30, ...)
};

const EARLY_WAVE_BASE = {
  1: { spawns: ['top'], baseCount: 22, interval: 0.26, gold: 16 },
  2: { spawns: ['top', 'left_mid'], baseCount: 30, interval: 0.23, gold: 20 },
  3: { spawns: ['top', 'left_mid', 'right_mid'], baseCount: 40, interval: 0.2, gold: 26 },
  4: { spawns: ['top', 'left_mid', 'right_mid'], baseCount: 46, interval: 0.19, gold: 32 },
  5: { spawns: ['top', 'left_mid', 'right_mid'], baseCount: 56, interval: 0.17, gold: 38 },
  6: { spawns: ['top', 'left_mid', 'right_mid'], baseCount: 66, interval: 0.155, gold: 45 },
  7: {
    spawns: ['top', 'left_mid', 'right_mid', 'top_left', 'top_right'],
    baseCount: 76,
    interval: 0.145,
    gold: 52,
  },
  8: {
    spawns: ['top', 'left_mid', 'right_mid', 'top_left', 'top_right'],
    baseCount: 86,
    interval: 0.135,
    gold: 60,
  },
  9: {
    spawns: ['top', 'left_mid', 'right_mid', 'top_left', 'top_right', 'left_low', 'right_low'],
    baseCount: 96,
    interval: 0.125,
    gold: 68,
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
 * Generates a randomized, escalating enemy composition across all 3 difficulty phases.
 * Guarantees newly unlocked enemy types appear on their debut wave and pairs dangerous
 * tactical combos (e.g. Schild+Heiler, Phasen-Springer+Sprenger) in Wave 11+ Endgame.
 */
function buildRandomWaveMix(waveNumber) {
  if (waveNumber <= 3) {
    return { swarm: 1.0 };
  }

  // Unlocked pool of regular special enemy types (Sprenger is added separately as tactical count)
  const unlockedSpecials = [];
  if (waveNumber >= 4) unlockedSpecials.push('ghost');
  if (waveNumber >= 5) unlockedSpecials.push('brecher');
  if (waveNumber >= 6) unlockedSpecials.push('charger');
  if (waveNumber >= 7) unlockedSpecials.push('healer');
  if (waveNumber >= 8) unlockedSpecials.push('splitter', 'absorber');
  if (waveNumber >= 9) unlockedSpecials.push('phaser');
  if (waveNumber >= 13) unlockedSpecials.push('springer');
  if (waveNumber >= 15) unlockedSpecials.push('schild');

  // Guaranteed debut types on their introduction wave
  const mandatory = new Set();
  if (waveNumber === 4) mandatory.add('ghost');
  if (waveNumber === 5) mandatory.add('brecher');
  if (waveNumber === 6) mandatory.add('charger');
  if (waveNumber === 7) mandatory.add('healer');
  if (waveNumber === 8) {
    mandatory.add('splitter');
    mandatory.add('absorber');
  }
  if (waveNumber === 9) mandatory.add('phaser');
  if (waveNumber === 13) mandatory.add('springer');
  if (waveNumber === 15) {
    mandatory.add('schild');
    mandatory.add('healer');
  }

  // Phase 3 Endgame (W11+): occasionally pair dangerous tactical synergy squads!
  if (waveNumber >= 11 && mandatory.size === 0) {
    const roll = Math.random();
    if (waveNumber >= 15 && roll < 0.36) {
      mandatory.add('schild');
      mandatory.add('healer');
    } else if (roll < 0.68) {
      mandatory.add('phaser');
      mandatory.add('charger');
    } else {
      mandatory.add('absorber');
      mandatory.add('healer');
    }
  }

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
      : Math.min(unlockedSpecials.length, waveNumber < 11 ? 3 : 5);
  const minActiveSpecials = Math.min(unlockedSpecials.length, waveNumber < 11 ? 2 : 3);
  const targetSpecialCount =
    minActiveSpecials +
    Math.floor(Math.random() * (Math.max(0, maxActiveSpecials - minActiveSpecials) + 1));

  while (chosenSpecials.length < targetSpecialCount && remaining.length > 0) {
    chosenSpecials.push(remaining.pop());
  }

  // Escalating special-enemy budget: ~20% in W4, ~42% in W9, up to ~70% in deep endgame
  const progress = Math.min(1, (waveNumber - 4) / 16);
  const baseSpecialBudget = 0.22 + progress * 0.44;
  const specialBudget = Math.max(
    0.18,
    Math.min(0.72, baseSpecialBudget + randRange(-0.04, 0.06))
  );
  const swarmShare = 1 - specialBudget;

  const typeWeightCap = {
    ghost: 0.95,
    brecher: 0.72,
    charger: 0.85,
    healer: 0.52,
    splitter: 0.86,
    absorber: 0.72,
    phaser: 0.74,
    springer: 0.82,
    schild: 0.65,
  };

  const rawWeights = {};
  let totalWeight = 0;
  for (const key of chosenSpecials) {
    const cap = typeWeightCap[key] || 0.8;
    const debutBoost = mandatory.has(key) ? 0.35 : 0;
    const w = (0.35 + Math.random() * 0.9) * cap + debutBoost;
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
      Math.pow(DIFFICULTY_CURVE.endgameBossExpRate, bossTier - 1);
    wallDamageScale = 1 + (bossTier - 1) * 0.38;
    bossCount = 1;
    goldReward = Math.round(150 + (bossTier - 1) * 110);
  } else if (w <= 9) {
    const tpl = EARLY_WAVE_BASE[w];
    spawnIds = [...tpl.spawns];
    baseCount = tpl.baseCount;
    interval = tpl.interval;
    mix = buildRandomWaveMix(w);
    sprengerCount = 0; // Sprenger erst ab Welle 11+
    goldReward = Math.round(tpl.gold * eventGoldMult);
    hpScale = DIFFICULTY_CURVE.midHpByWave[w] || 1.0;
    wallDamageScale = DIFFICULTY_CURVE.midWallDmgByWave[w] || 1.0;
  } else {
    // Phase 3 (ab Welle 11+): Echtes Roguelike-Endgame mit leicht exponentieller Skalierung
    const extra = w - 10; // 1 bei Welle 11, 2 bei Welle 12, ...
    spawnIds = [...ALL_SPAWNS];
    baseCount = Math.round(98 + extra * 12 + Math.pow(extra, 1.25) * 1.4);
    interval = Math.max(0.062, 0.125 - extra * 0.0024);
    mix = buildRandomWaveMix(w);

    // Sprenger: ab Welle 11+, anfangs 1–2, im späten Spiel gezielt steigend
    const baseSprenger = 1 + Math.floor((w - 11) / 3);
    const sprengerVariance = w >= 12 && Math.random() < 0.4 ? 1 : 0;
    sprengerCount = Math.min(10, baseSprenger + sprengerVariance);

    hpScale =
      DIFFICULTY_CURVE.endgameHpBase *
      Math.pow(DIFFICULTY_CURVE.endgameHpExpRate, extra);
    wallDamageScale = 1.16 + extra * 0.055;
    goldReward = Math.round((70 + extra * 10) * eventGoldMult);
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
