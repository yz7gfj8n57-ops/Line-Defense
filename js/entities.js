import {
  WORLD,
  HEART,
  SWARM,
  ENEMY_TYPES,
  BOSS_TYPES,
  ENEMY_BALANCE,
  SPAWN_POINTS,
  SURFACE_IDS,
  WALL_TYPES,
} from './config.js';

const SEP_CELL_SIZE = 24;
const SEP_COLS = Math.ceil(WORLD.width / SEP_CELL_SIZE);
const SEP_ROWS = Math.ceil(WORLD.height / SEP_CELL_SIZE);
const SEP_BUCKETS = SEP_COLS * SEP_ROWS;

/**
 * Zero-allocation Spatial Hash Grid for O(N) separation, thorn, poison, lightning & AoE queries.
 */
class SeparationGrid {
  constructor() {
    this.heads = new Int32Array(SEP_BUCKETS);
    this.next = new Int32Array(512);
  }

  rebuild(enemies) {
    const count = enemies.length;
    if (count > this.next.length) {
      this.next = new Int32Array(Math.max(count * 2, 512));
    }

    this.heads.fill(-1);

    for (let i = 0; i < count; i++) {
      const e = enemies[i];
      const bx = Math.max(0, Math.min(SEP_COLS - 1, (e.x / SEP_CELL_SIZE) | 0));
      const by = Math.max(0, Math.min(SEP_ROWS - 1, (e.y / SEP_CELL_SIZE) | 0));
      const bIdx = by * SEP_COLS + bx;
      this.next[i] = this.heads[bIdx];
      this.heads[bIdx] = i;
    }
  }
}

export class EntityManager {
  constructor() {
    this.enemies = [];
    this.particles = [];
    this.explosions = [];
    this.lightningBolts = [];
    this.healRings = [];
    this.eraseCones = [];
    this.floatingPopups = [];
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.spawnInterval = 0.2;
    this.totalWaveEnemies = 0;
    this.maxActiveEnemies = ENEMY_BALANCE.maxActiveEnemies;
    this.waveEnemySpeed = 72;
    this.waveWallDamageScale = 1;
    this.pendingShake = 0;
    this.pendingSfx = [];
    this.waveKillCounter = 0;
    this.bossSlainByCombat = false;
    this.hochspannungsPolCooldown = 0;
    this.implosionCooldown = 0;
    this.popupLastTime = new Map();
    this.pendingSpawnEvents = [];
    this.pendingKillEvents = [];
    this.sepGrid = new SeparationGrid();
  }

  consumeBestiaryEvents() {
    if (this.pendingSpawnEvents.length === 0 && this.pendingKillEvents.length === 0) {
      return null;
    }
    const spawned = this.pendingSpawnEvents.splice(0, this.pendingSpawnEvents.length);
    const killed = this.pendingKillEvents.splice(0, this.pendingKillEvents.length);
    return { spawned, killed };
  }

  /**
   * Spawns a crisp, throttled rising retro pixel status pop-up (max 7 active, 240 ms dedup/key).
   */
  spawnPopup(x, y, textKey, color = '#ffffff') {
    if (this.floatingPopups.length >= 7) return;
    const now = performance.now();
    const last = this.popupLastTime.get(textKey) || 0;
    if (now - last < 240) return;
    this.popupLastTime.set(textKey, now);
    this.floatingPopups.push({
      x: Math.max(36, Math.min(WORLD.width - 36, Math.round(x))),
      y: Math.max(54, Math.min(WORLD.height - 40, Math.round(y))),
      textKey,
      color,
      life: 0.68,
      maxLife: 0.68,
    });
  }

  addShake(amount) {
    if (amount > this.pendingShake) {
      this.pendingShake = Math.min(6, amount);
    }
  }

  consumeShake() {
    const val = this.pendingShake;
    this.pendingShake = 0;
    return val;
  }

  queueSfx(name) {
    if (!this.pendingSfx.includes(name)) {
      this.pendingSfx.push(name);
    }
  }

  consumeSfx() {
    if (this.pendingSfx.length === 0) return null;
    const list = this.pendingSfx.slice();
    this.pendingSfx.length = 0;
    return list;
  }

  reset() {
    this.enemies.length = 0;
    this.particles.length = 0;
    this.explosions.length = 0;
    this.lightningBolts.length = 0;
    this.healRings.length = 0;
    this.eraseCones.length = 0;
    this.floatingPopups.length = 0;
    this.popupLastTime.clear();
    this.pendingSpawnEvents.length = 0;
    this.pendingKillEvents.length = 0;
    this.spawnQueue.length = 0;
    this.spawnTimer = 0;
    this.totalWaveEnemies = 0;
    this.pendingShake = 0;
    this.pendingSfx.length = 0;
    this.waveKillCounter = 0;
    this.bossSlainByCombat = false;
    this.hochspannungsPolCooldown = 0;
    this.implosionCooldown = 0;
  }

  startWave(waveConfig) {
    this.enemies.length = 0;
    this.particles.length = 0;
    this.explosions.length = 0;
    this.lightningBolts.length = 0;
    this.healRings.length = 0;
    this.eraseCones.length = 0;
    this.floatingPopups.length = 0;
    this.popupLastTime.clear();
    this.pendingSpawnEvents.length = 0;
    this.pendingKillEvents.length = 0;
    this.spawnQueue.length = 0;
    this.pendingSfx.length = 0;
    this.waveKillCounter = 0;
    this.bossSlainByCombat = false;
    this.hochspannungsPolCooldown = 0;
    this.implosionCooldown = 0;
    this.spawnInterval = waveConfig.spawnInterval;
    this.spawnTimer = 0.22;
    this.totalWaveEnemies = waveConfig.enemyCount;
    this.maxActiveEnemies = waveConfig.maxActiveEnemies || ENEMY_BALANCE.maxActiveEnemies;
    this.waveEnemySpeed = waveConfig.enemySpeed || 72;
    this.waveWallDamageScale = waveConfig.wallDamageScale || 1;
    this.waveHpScale = waveConfig.hpScale || 1;

    const spawns = waveConfig.spawns;
    const speedVar = SWARM.speedVariance;
    const hpScale = this.waveHpScale;
    const wallDamageScale = this.waveWallDamageScale;
    const composition = waveConfig.composition || { swarm: waveConfig.enemyCount };

    if (waveConfig.isBossWave) {
      this.spawnTimer = 0.12;
      const bossDef = waveConfig.bossDef || BOSS_TYPES.koloss;
      const maxHp = Math.max(bossDef.hp, Math.round(bossDef.hp * hpScale));
      const fwMin = bossDef.flowWeightMin ?? 0.6;
      const fwMax = bossDef.flowWeightMax ?? 0.7;

      this.spawnQueue.push({
        type: 'boss',
        bossId: bossDef.id,
        bossLabel: bossDef.label,
        spawn: SPAWN_POINTS.top,
        speed: waveConfig.enemySpeed * bossDef.speedMult,
        hp: maxHp,
        maxHp,
        wallDamage: bossDef.wallDamage * wallDamageScale,
        heartDamage: bossDef.heartDamage,
        heartPattern: bossDef.heartPattern || 'proportional',
        flurryStrikes: bossDef.flurryStrikes || 3,
        flurryInterval: bossDef.flurryInterval || 0.45,
        drainInterval: bossDef.drainInterval || 0.9,
        broodCount: bossDef.broodCount || 4,
        broodType: bossDef.broodType || 'swarm',
        size: bossDef.size,
        flowWeight: fwMin + Math.random() * Math.max(0, fwMax - fwMin),
        chewCooldown: bossDef.chewCooldown,
        breachSplash: bossDef.breachSplash,
        explosionRadius: 0,
        isBoss: true,
        isGhost: false,
        splitCount: 0,
        canJumpWall: false,
        elementImmune: false,
        spawnSwarmThreshold: bossDef.spawnSwarmThreshold || 0,
        spawnSwarmCount: bossDef.spawnSwarmCount || 0,
        zigzagAmp: bossDef.zigzagAmp || 0,
        zigzagFreq: bossDef.zigzagFreq || 0,
        minionInterval: bossDef.minionInterval || 0,
        phaseToggleInterval: bossDef.phaseToggleInterval || 0,
        erraticMove: Boolean(bossDef.erraticMove),
        gapHunter: Boolean(bossDef.gapHunter),
        elementResistMult: bossDef.elementResistMult || 1,
        mechanicalWeakMult: bossDef.mechanicalWeakMult || 1,
        // Phase 4 new boss mechanics (Eraser & Chrono)
        eraseInterval: bossDef.eraseInterval || 0,
        eraseTelegraphDuration: bossDef.eraseTelegraphDuration || 0.72,
        eraseRangePx: bossDef.eraseRangePx || 54,
        eraseHalfAngleRad: bossDef.eraseHalfAngleRad || 0.68,
        chronoInterval: bossDef.chronoInterval || 0,
        chronoTelegraphDuration: bossDef.chronoTelegraphDuration || 0.68,
        chronoBoostDuration: bossDef.chronoBoostDuration || 1.8,
        chronoBoostMult: bossDef.chronoBoostMult || 1.55,
        chronoCompanionCount: bossDef.chronoCompanionCount || 3,
        chronoRewindHealRatio: bossDef.chronoRewindHealRatio || 0.1,
      });
      return;
    }

    const regularTypes = [];
    for (const [typeKey, count] of Object.entries(composition)) {
      if (typeKey === 'boss') continue;
      for (let i = 0; i < count; i++) {
        regularTypes.push(typeKey);
      }
    }

    for (let i = regularTypes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = regularTypes[i];
      regularTypes[i] = regularTypes[j];
      regularTypes[j] = tmp;
    }

    const createSpec = (typeKey, spawnPoint) => {
      const def = ENEMY_TYPES[typeKey] || ENEMY_TYPES.swarm;
      const speedFactor = def.isBoss ? 1 : 1 + (Math.random() * 2 - 1) * speedVar;
      const fwMin = def.flowWeightMin ?? SWARM.flowWeightMin;
      const fwMax = def.flowWeightMax ?? SWARM.flowWeightMax;
      const maxHp = def.hp > 1 ? Math.max(def.hp, Math.round(def.hp * hpScale)) : 1;
      const scaledWallDmg =
        def.explosionRadius > 0 ? def.wallDamage : def.wallDamage * wallDamageScale;

      return {
        type: def.id,
        spawn: spawnPoint,
        speed: waveConfig.enemySpeed * def.speedMult * speedFactor,
        hp: maxHp,
        maxHp,
        wallDamage: scaledWallDmg,
        heartDamage: def.heartDamage,
        size: def.size,
        flowWeight: fwMin + Math.random() * Math.max(0, fwMax - fwMin),
        chewCooldown: def.chewCooldown,
        breachSplash: def.breachSplash,
        explosionRadius: def.explosionRadius,
        isBoss: Boolean(def.isBoss),
        isGhost: Boolean(def.isGhost),
        splitCount: def.splitCount || 0,
        canJumpWall: Boolean(def.canJumpWall),
        elementImmune: Boolean(def.elementImmune),
        shieldElementHits: def.shieldElementHits || 0,
        isCharger: Boolean(def.isCharger),
        chargeMaxMult: def.chargeMaxMult || 1,
        chargeRampRate: def.chargeRampRate || 0,
        chargeWallBonus: def.chargeWallBonus || 0,
        isHealer: Boolean(def.isHealer),
        healInterval: def.healInterval || 0,
        healRadius: def.healRadius || 0,
        healAmount: def.healAmount || 0,
        isAbsorber: Boolean(def.isAbsorber),
        lightningResistMult: def.lightningResistMult || 1,
        attractRadius: def.attractRadius || 0,
        isPhaser: Boolean(def.isPhaser),
        phaserChargeDuration: def.phaserChargeDuration || 0,
        phaserMaxJumpPx: def.phaserMaxJumpPx || 26,
      };
    };

    const materializeY = WORLD.height * ENEMY_BALANCE.ghostMaterializeYRatio;
    const upperSpawns = spawns.filter((s) => s.y < materializeY);
    const ghostSpawns = upperSpawns.length > 0 ? upperSpawns : spawns;

    for (let i = 0; i < regularTypes.length; i++) {
      const typeKey = regularTypes[i];
      const pool = typeKey === 'ghost' ? ghostSpawns : spawns;
      const sp = pool[i % pool.length];
      this.spawnQueue.push(createSpec(typeKey, sp));
    }

    for (let i = this.spawnQueue.length - 1; i > 0; i--) {
      const swapRange = Math.min(i, spawns.length * 3);
      const j = i - Math.floor(Math.random() * (swapRange + 1));
      const tmp = this.spawnQueue[i];
      this.spawnQueue[i] = this.spawnQueue[j];
      this.spawnQueue[j] = tmp;
    }

    const bossCount = composition.boss || 0;
    for (let b = 0; b < bossCount; b++) {
      const bossSpawn = SPAWN_POINTS.top;
      const insertIdx = Math.max(0, this.spawnQueue.length - Math.min(6, this.spawnQueue.length));
      this.spawnQueue.splice(insertIdx, 0, createSpec('boss', bossSpawn));
    }
  }

  get remainingCount() {
    return this.enemies.length + this.spawnQueue.length;
  }

  getActiveBoss() {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.isBoss && (!e.dead || e.dying)) return e;
    }
    return null;
  }

  spawnImpactParticles(x, y, color, count = 4, speedBoost = 1) {
    if (this.particles.length > 220) return;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (22 + Math.random() * 52) * speedBoost;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 0,
        life: 0.22 + Math.random() * 0.2,
        maxLife: 0.42,
        size: 2 + Math.random() * 2,
        color,
      });
    }
  }

  /**
   * Weighty 2×2 & 3×3 px drawing crumbs, sparks & droplets emitted directly at the cursor/finger.
   */
  spawnDrawParticles(x, y, wallTypeKey) {
    if (this.particles.length > 340) return;

    let palette;
    let count = 5;
    let gravity = 215;
    let vyBias = -38;
    let spreadSpeed = 58;
    let lifeBase = 0.30;

    if (wallTypeKey === 'steel') {
      palette = ['#e6eff5', '#9aa8b5', '#ffffff', '#637380'];
      count = 6;
      gravity = 240;
      vyBias = -46;
      spreadSpeed = 72;
      lifeBase = 0.28;
    } else if (wallTypeKey === 'fire') {
      palette = ['#ff731d', '#ffe852', '#d93814', '#fff599'];
      count = 5;
      gravity = -145; // punchy rising sparks!
      vyBias = -42;
      spreadSpeed = 44;
      lifeBase = 0.36;
    } else if (wallTypeKey === 'lightning') {
      palette = ['#5ceeff', '#fff466', '#ffffff', '#38d9ff'];
      count = 5;
      gravity = 0;
      vyBias = 0;
      spreadSpeed = 92;
      lifeBase = 0.19;
    } else if (wallTypeKey === 'oil') {
      palette = ['#2b2016', '#5e4229', '#162014', '#7a5a3c'];
      count = 5;
      gravity = 185;
      vyBias = -26;
      spreadSpeed = 44;
      lifeBase = 0.28;
    } else if (wallTypeKey === 'acid') {
      palette = ['#4de036', '#b8ff7a', '#2c8a1f', '#82ff59'];
      count = 5;
      gravity = 185;
      vyBias = -30;
      spreadSpeed = 48;
      lifeBase = 0.30;
    } else if (wallTypeKey === 'poison') {
      palette = ['#9b3bd1', '#df9eff', '#5b1e82', '#c46bff'];
      count = 5;
      gravity = 175;
      vyBias = -28;
      spreadSpeed = 46;
      lifeBase = 0.30;
    } else if (wallTypeKey === 'ice') {
      palette = ['#9be7ff', '#ffffff', '#4ea8c9', '#d4f6ff'];
      count = 5;
      gravity = 115;
      vyBias = -22;
      spreadSpeed = 42;
      lifeBase = 0.36;
    } else if (wallTypeKey === 'gravity') {
      palette = ['#0d0a14', '#e03c8a', '#ff7eb6', '#ffffff'];
      count = 6;
      gravity = -40;
      vyBias = -6;
      spreadSpeed = 42;
      lifeBase = 0.34;
    } else {
      // Standard LCD stone wall crumbs — heavy tactile masonry chips
      palette = ['#384830', '#162014', '#6b7d5e', '#4c5e42'];
      count = 6;
      gravity = 230;
      vyBias = -42;
      spreadSpeed = 62;
      lifeBase = 0.31;
    }

    for (let i = 0; i < count; i++) {
      const vx = (Math.random() * 2 - 1) * spreadSpeed;
      const vy = vyBias + (Math.random() * 2 - 1) * (spreadSpeed * 0.72);
      const life = lifeBase + Math.random() * 0.16;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 6,
        vx,
        vy,
        gravity,
        life,
        maxLife: life,
        size: Math.random() < 0.42 ? 3 : 2,
        color: palette[Math.floor(Math.random() * palette.length)],
      });
    }
  }

  spawnExplosionEffect(x, y, radiusPx, style = 'fire') {
    this.explosions.push({
      x,
      y,
      maxRadius: radiusPx,
      life: 0.28,
      maxLife: 0.28,
      style,
    });
    // Crisp, subtle screen-shake & retro boom SFX on Sprenger / Acid / Fireburst / Boss explosions
    this.addShake(Math.min(5.0, 2.0 + radiusPx * 0.085));
    this.queueSfx('explosion');
  }

  spawnLightningBolt(points, color = '#59e5ff') {
    if (this.lightningBolts.length > 28 || points.length < 2) return;
    this.lightningBolts.push({
      points,
      color,
      life: 0.24,
      maxLife: 0.24,
    });
    this.addShake(1.1);
  }

  createEnemyObject(base) {
    return {
      type: base.type,
      x: base.x,
      y: base.y,
      speed: base.speed,
      hp: base.hp,
      maxHp: base.maxHp,
      wallDamage: base.wallDamage,
      heartDamage: base.heartDamage,
      size: base.size,
      flowWeight: base.flowWeight,
      chewCooldown: base.chewCooldown,
      chewTimer: 0,
      breachSplash: base.breachSplash,
      explosionRadius: base.explosionRadius,
      isBoss: Boolean(base.isBoss),
      isGhost: Boolean(base.isGhost),
      isPhased: Boolean(base.isPhased),
      splitCount: base.splitCount || 0,
      hasSplit: Boolean(base.hasSplit),
      canJumpWall: Boolean(base.canJumpWall),
      hasJumped: false,
      jumpTimer: 0,
      jumpDuration: ENEMY_BALANCE.springerJumpDuration,
      jumpStartX: 0,
      jumpStartY: 0,
      jumpEndX: 0,
      jumpEndY: 0,
      jumpHeight: 0,
      elementImmune: Boolean(base.elementImmune),
      shieldBroken: false,
      shieldHitsLeft: base.shieldElementHits || 0,
      shieldHitCooldown: 0,
      // Phase 3 new tactical enemy fields
      isCharger: Boolean(base.isCharger),
      chargeMaxMult: base.chargeMaxMult || 1,
      chargeRampRate: base.chargeRampRate || 0,
      chargeWallBonus: base.chargeWallBonus || 0,
      chargeRatio: 0,
      isHealer: Boolean(base.isHealer),
      healInterval: base.healInterval || 0,
      healRadius: base.healRadius || 0,
      healAmount: base.healAmount || 0,
      healTimer: base.healInterval ? base.healInterval * (0.55 + Math.random() * 0.4) : 0,
      isAbsorber: Boolean(base.isAbsorber),
      lightningResistMult: base.lightningResistMult || 1,
      attractRadius: base.attractRadius || 0,
      isPhaser: Boolean(base.isPhaser),
      phaserChargeDuration: base.phaserChargeDuration || 0.8,
      phaserMaxJumpPx: base.phaserMaxJumpPx || 26,
      phaserCharging: false,
      phaserChargeTimer: 0,
      phaserDirX: 0,
      phaserDirY: 1,
      hasPhasedJump: false,
      bossId: base.bossId || null,
      bossLabel: base.bossLabel || '',
      heartPattern: base.heartPattern || 'proportional',
      flurryStrikes: base.flurryStrikes || 3,
      flurryInterval: base.flurryInterval || 0.45,
      flurryRemaining: 0,
      flurryTimer: 0,
      drainInterval: base.drainInterval || 0.9,
      drainingHeart: false,
      drainTimer: 0,
      broodCount: base.broodCount || 4,
      broodType: base.broodType || 'swarm',
      spawnSwarmThreshold: base.spawnSwarmThreshold || 0,
      spawnSwarmCount: base.spawnSwarmCount || 0,
      nextSwarmThreshold: base.spawnSwarmThreshold ? 1 - base.spawnSwarmThreshold : -1,
      zigzagAmp: base.zigzagAmp || 0,
      zigzagFreq: base.zigzagFreq || 0,
      bossPhase: Math.random() * Math.PI * 2,
      minionInterval: base.minionInterval || 0,
      minionTimer: base.minionInterval ? base.minionInterval * 0.75 : 0,
      minionToggle: false,
      phaseToggleInterval: base.phaseToggleInterval || 0,
      phaseToggleTimer: base.phaseToggleInterval || 0,
      erraticMove: Boolean(base.erraticMove),
      erraticTimer: 0.6,
      erraticSway: 0,
      gapHunter: Boolean(base.gapHunter),
      elementResistMult: base.elementResistMult || 1,
      mechanicalWeakMult: base.mechanicalWeakMult || 1,
      // Boss telegraph, Phase-2 smoke, 0.9s multi-explosion death & new boss state
      telegraphTimer: 0,
      telegraphAction: null,
      dying: false,
      deathTimer: 0,
      deathBurstTimer: 0,
      smokeTimer: 0,
      eraseInterval: base.eraseInterval || 0,
      eraseTelegraphDuration: base.eraseTelegraphDuration || 0.72,
      eraseRangePx: base.eraseRangePx || 54,
      eraseHalfAngleRad: base.eraseHalfAngleRad || 0.68,
      eraseTimer: base.eraseInterval ? base.eraseInterval * 0.7 : 0,
      chronoInterval: base.chronoInterval || 0,
      chronoTelegraphDuration: base.chronoTelegraphDuration || 0.68,
      chronoBoostDuration: base.chronoBoostDuration || 1.8,
      chronoBoostMult: base.chronoBoostMult || 1.55,
      chronoCompanionCount: base.chronoCompanionCount || 3,
      chronoRewindHealRatio: base.chronoRewindHealRatio || 0.1,
      chronoTimer: base.chronoInterval ? base.chronoInterval * 0.65 : 0,
      rewindTriggered: false,
      rewindGlitchTimer: 0,
      speedBoostTimer: base.speedBoostTimer || 0,
      speedBoostMult: base.speedBoostMult || 1,
      zeitlupeSlowTimer: 0,
      zeitlupeTriggered: false,
      dustTimer: 0,
      gnawingHeart: false,
      gnawTimer: 0,
      materializeFlash: 0,
      hitFlash: base.hitFlash || 0,
      // Element Matrix statuses
      isOiled: false,
      burnTimer: 0,
      burnPermanent: false,
      corroded: false,
      acidStacks: 0,
      poisonTimer: 0,
      poisonStacks: 0,
      hasBeenPoisoned: false,
      poisonSpreadCooldown: 0.2,
      chillTimer: 0,
      inGravityField: false,
      gravityPullTimer: 0,
      gravityImmuneTimer: 0,
      gravityReleaseBoostTimer: 0,
      lastDamageWasLightning: false,
      stunTimer: 0,
      stunImmuneTimer: 0,
      acidFlash: 0,
      oilWearCooldown: 0,
      fireWearCooldown: 0,
      acidWearCooldown: 0,
      poisonWearCooldown: 0,
      iceWearCooldown: 0,
      gravityWearCooldown: 0,
      shockCooldown: 0,
      tarSporeCooldown: 0,
      stuckTimer: 0,
      stuckAnchorX: base.x,
      stuckAnchorY: base.y,
      forceFlowTimer: 0,
      fireburstCooldown: 0,
      sparkCooldown: Math.random() * 0.2,
      driftPhase: Math.random() * Math.PI * 2,
      driftFreq: 2.6 + Math.random() * 2.4,
      fanX: base.fanX,
      fanY: base.fanY,
      fanTimer: base.fanTimer,
      dead: false,
      deathProcessed: false,
    };
  }

  spawnEnemyFromSpec(spec) {
    const sp = spec.spawn;
    const spreadScale = spec.isBoss ? 0.25 : SWARM.spawnSpreadScale;
    const sx = sp.spreadX * spreadScale;
    const sy = sp.spreadY * spreadScale;

    const x = Math.max(8, Math.min(WORLD.width - 8, sp.x + (Math.random() * 2 - 1) * sx));
    const y = Math.max(8, Math.min(WORLD.height - 8, sp.y + (Math.random() * 2 - 1) * sy));

    const baseAngle = Math.atan2(sp.dirY, sp.dirX);
    const maxFanRad = ((spec.isBoss ? 8 : SWARM.spawnFanAngleDeg) * Math.PI) / 180;
    const fanAngle = baseAngle + (Math.random() * 2 - 1) * maxFanRad;

    const materializeY = WORLD.height * ENEMY_BALANCE.ghostMaterializeYRatio;

    this.enemies.push(
      this.createEnemyObject({
        ...spec,
        x,
        y,
        isPhased: Boolean(spec.isGhost && y < materializeY),
        fanX: Math.cos(fanAngle),
        fanY: Math.sin(fanAngle),
        fanTimer: spec.isBoss ? 0.4 : SWARM.spawnFanDuration,
      })
    );
    this.pendingSpawnEvents.push({ type: spec.type, bossId: spec.bossId || null });
  }

  /**
   * Queries spatial hash for live, solid-phase enemies within `radius` of (x, y).
   */
  forEachNearbyEnemy(x, y, radius, callback) {
    const radiusSq = radius * radius;
    const enemies = this.enemies;
    const sepHeads = this.sepGrid.heads;
    const sepNext = this.sepGrid.next;

    const cellSpan = Math.max(1, Math.ceil(radius / SEP_CELL_SIZE));
    const bx = Math.max(0, Math.min(SEP_COLS - 1, (x / SEP_CELL_SIZE) | 0));
    const by = Math.max(0, Math.min(SEP_ROWS - 1, (y / SEP_CELL_SIZE) | 0));
    const minBx = Math.max(0, bx - cellSpan);
    const maxBx = Math.min(SEP_COLS - 1, bx + cellSpan);
    const minBy = Math.max(0, by - cellSpan);
    const maxBy = Math.min(SEP_ROWS - 1, by + cellSpan);

    for (let ny = minBy; ny <= maxBy; ny++) {
      const rowOff = ny * SEP_COLS;
      for (let nx = minBx; nx <= maxBx; nx++) {
        let j = sepHeads[rowOff + nx];
        while (j !== -1) {
          const target = enemies[j];
          if (!target.dead && !target.dying && !target.isPhased && target.jumpTimer <= 0) {
            const dx = target.x - x;
            const dy = target.y - y;
            const dSq = dx * dx + dy * dy;
            if (dSq <= radiusSq) {
              callback(target, j, dSq);
            }
          }
          j = sepNext[j];
        }
      }
    }
  }

  /**
   * Boss damage triggers:
   * - Koloss sheds Swarm pixels every 12% HP lost
   * - Chrono-Uhrwerk triggers a one-time <50% HP Rewind Glitch (steps back, shifts lane, +10% heal reduced by Poison!)
   */
  checkBossDamageTriggers(e, grid, pendingSpawns) {
    if (!e.isBoss || e.dead || e.dying) return;
    const ratio = e.hp / Math.max(1, e.maxHp);

    // Chrono-Uhrwerk: one-time <50% HP Rewind Glitch
    if (e.bossId === 'chrono' && !e.rewindTriggered && e.hp > 0 && ratio < 0.5) {
      e.rewindTriggered = true;
      e.rewindGlitchTimer = 0.48;
      // Rewind slightly up & shift lane away from current wall focus
      const prevX = e.x;
      const prevY = e.y;
      e.y = Math.max(30, e.y - 30);
      const shiftDir = e.x < WORLD.width * 0.5 ? 1 : -1;
      e.x = Math.max(28, Math.min(WORLD.width - 28, e.x + shiftDir * 34));

      // One-time ~10% HP rewind heal (Poison applies -60% Anti-Heal!)
      const antiHeal = e.poisonTimer > 0 ? 0.4 : 1.0;
      const healAmt = Math.max(2, Math.round(e.maxHp * (e.chronoRewindHealRatio || 0.1) * antiHeal));
      e.hp = Math.min(e.maxHp, e.hp + healAmt);

      this.healRings.push({
        x: prevX,
        y: prevY,
        maxRadius: 56,
        life: 0.42,
        maxLife: 0.42,
        color: '#38bdf8',
      });
      this.spawnLightningBolt([{ x: prevX, y: prevY }, { x: e.x, y: e.y }], '#38bdf8');
      this.spawnImpactParticles(e.x, e.y, '#38bdf8', 10, 1.3);
      this.spawnImpactParticles(e.x, e.y, '#f2d06b', 8, 1.15);
      this.spawnPopup(e.x, e.y - 16, 'fx.rewind', '#f2d06b');
      this.addShake(2.6);
      this.queueSfx('timeWarp');
    }

    if (e.spawnSwarmThreshold <= 0) return;
    let safety = 0;
    while (ratio <= e.nextSwarmThreshold && e.nextSwarmThreshold > 0.02 && safety < 3) {
      e.nextSwarmThreshold -= e.spawnSwarmThreshold;
      safety++;
      this.spawnBossMinion(e, 'swarm', e.spawnSwarmCount || 2, grid, pendingSpawns);
    }
  }

  /**
   * Starts the epic 0.92s multi-explosion Boss Death finale (5 staggered explosions + shake)
   * before marking the boss dead and triggering wave clear / boss card unlock!
   */
  startBossDeath(e) {
    if (e.dying || e.dead) return;
    e.hp = 0;
    e.dying = true;
    e.deathTimer = 0.92;
    e.deathBurstTimer = 0;
    e.gnawingHeart = false;
    e.telegraphTimer = 0;
    e.telegraphAction = null;
    this.bossSlainByCombat = true;
    this.addShake(4.2);
  }

  /**
   * Spawns minion enemies (Swarm for Koloss & Chrono; Ghosts & Splitters for Schwarm-Mutter) near a boss.
   */
  spawnBossMinion(boss, typeKey, count, grid, pendingSpawns, extraProps = null) {
    const def = ENEMY_TYPES[typeKey] || ENEMY_TYPES.swarm;
    const cols = grid.cols;
    const wallHp = grid.wallHp;
    const baseAngle = Math.random() * Math.PI * 2;
    const hpScale = this.waveHpScale || 1;
    const materializeY = WORLD.height * ENEMY_BALANCE.ghostMaterializeYRatio;

    for (let k = 0; k < count; k++) {
      const angle = baseAngle + (k * Math.PI * 2) / Math.max(1, count);
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      let sx = Math.max(8, Math.min(WORLD.width - 8, boss.x + dirX * 14));
      let sy = Math.max(8, Math.min(WORLD.height - 8, boss.y + dirY * 14));

      if (wallHp[grid.worldToCellY(sy) * cols + grid.worldToCellX(sx)] > 0) {
        sx = boss.x;
        sy = boss.y;
      }

      const speedFactor = 1 + (Math.random() * 2 - 1) * SWARM.speedVariance;
      const fwMin = def.flowWeightMin ?? SWARM.flowWeightMin;
      const fwMax = def.flowWeightMax ?? SWARM.flowWeightMax;
      const maxHp = def.hp > 1 ? Math.max(def.hp, Math.round(def.hp * hpScale * 0.75)) : 1;

      pendingSpawns.push(
        this.createEnemyObject({
          type: def.id,
          x: sx,
          y: sy,
          speed: this.waveEnemySpeed * def.speedMult * speedFactor,
          hp: maxHp,
          maxHp,
          wallDamage: def.wallDamage * this.waveWallDamageScale,
          heartDamage: def.heartDamage,
          size: def.size,
          flowWeight: fwMin + Math.random() * Math.max(0, fwMax - fwMin),
          chewCooldown: def.chewCooldown,
          breachSplash: def.breachSplash,
          explosionRadius: 0,
          isGhost: Boolean(def.isGhost),
          isPhased: Boolean(def.isGhost && sy < materializeY),
          splitCount: def.splitCount || 0,
          hitFlash: 0.4,
          fanX: dirX,
          fanY: dirY,
          fanTimer: 0.3,
          ...(extraProps || {}),
        })
      );
    }

    this.spawnImpactParticles(boss.x, boss.y, def.color, 5, 1.0);
  }

  /**
   * Acid Debuff multiplier: +50 % incoming damage at 1 stack, +75 % at 2, +100 % at 3 (Doppel-Destillat).
   */
  getAcidDamageAmp(e) {
    if (!e.corroded) return 1;
    const stacks = Math.max(1, e.acidStacks || 1);
    return (
      WALL_TYPES.acid.corrodedDamageMult +
      (stacks - 1) * (WALL_TYPES.acid.corrodedStackDamageBonus || 0.25)
    );
  }

  /**
   * Acid Debuff wall-damage reduction: corroded enemies deal −20 % wall damage (−27.5 % / −35 % with stacks).
   */
  getEnemyWallDamage(e, baseDmg = e.wallDamage) {
    if (!e.corroded) return baseDmg;
    const stacks = Math.max(1, e.acidStacks || 1);
    const mult = Math.max(
      0.55,
      (WALL_TYPES.acid.corrodedWallDamageMult || 0.8) -
        (stacks - 1) * (WALL_TYPES.acid.corrodedStackWallDebuff || 0.075)
    );
    return baseDmg * mult;
  }

  /**
   * Shatters a Schild-Träger's element-immunity shield with crisp blue/silver pixel shards.
   */
  breakShield(e) {
    if (!e || e.shieldBroken || !e.elementImmune) return;
    e.shieldBroken = true;
    e.elementImmune = false;
    e.shieldHitsLeft = 0;
    e.hitFlash = 1.0;
    this.spawnImpactParticles(e.x, e.y, '#8fb8eb', 8, 1.35);
    this.spawnImpactParticles(e.x, e.y, '#ffffff', 5, 1.15);
    this.spawnPopup(e.x, e.y - 10, 'fx.shieldBreak', '#7ce8ff');
    this.queueSfx('wallHit');
  }

  /**
   * Schild-Träger absorbs up to 3 elemental hits (throttled) before its shield breaks!
   */
  absorbShieldElementHit(e) {
    if (!e || !e.elementImmune || e.shieldBroken) return;
    if (e.shieldHitCooldown > 0) return;
    e.shieldHitCooldown = 0.22;
    e.hitFlash = Math.max(e.hitFlash, 0.55);
    this.spawnImpactParticles(e.x, e.y, '#8fb8eb', 3, 0.85);
    if (e.shieldHitsLeft > 0) {
      e.shieldHitsLeft -= 1;
      if (e.shieldHitsLeft <= 0) {
        this.breakShield(e);
      }
    }
  }

  /**
   * Synergy Implosions-Wall (Gravitation + Mauer): when a Standard Wall cell breaks inside
   * a Gravity field, the breach collapses inward, pulling nearby foes tight & crushing them!
   */
  triggerWallImplosion(x, y, grid, mods, pendingSpawns) {
    if (!mods.hasImplosionsWall || this.implosionCooldown > 0) return;
    const gDef = WALL_TYPES.gravity;
    const radius = gDef.implosionRadius || 44;
    if (!grid.hasGravityNear(x, y, radius)) return;

    this.implosionCooldown = 0.45;
    const dmg = (gDef.implosionDamage || 2.8) * mods.wallDamageMult;
    const pullDist = gDef.implosionPullStrength || 22;

    this.healRings.push({
      x,
      y,
      maxRadius: radius,
      life: 0.34,
      maxLife: 0.34,
      color: '#e03c8a',
    });
    this.spawnImpactParticles(x, y, '#0d0a14', 8, 1.3);
    this.spawnImpactParticles(x, y, '#ff7eb6', 7, 1.25);
    this.spawnPopup(x, y - 10, 'fx.implode', '#ff7eb6');
    this.addShake(2.2);
    this.queueSfx('explosion');

    this.forEachNearbyEnemy(x, y, radius, (target) => {
      const dx = x - target.x;
      const dy = y - target.y;
      const d = Math.hypot(dx, dy);
      if (d > 2) {
        const pull = Math.min(d * 0.72, pullDist * (target.isBoss ? 0.35 : 1));
        target.x = Math.max(6, Math.min(WORLD.width - 6, target.x + (dx / d) * pull));
        target.y = Math.max(6, Math.min(WORLD.height - 6, target.y + (dy / d) * pull));
      }
      if (target.isCharger) target.chargeRatio = 0;
      this.applyDamageToEnemy(target, dmg, false, grid, mods, pendingSpawns, 1, 'explosion');
    });
  }

  /**
   * Applies damage to an enemy, honoring Acid Rüstungsbruch (+50 % / +75 % / +100 %),
   * Frost Brittle (+35 % vs walls/steel/explosions), Öl-Sumpf (+30 % Fire), Ereignishorizont (+35 % DoTs),
   * Katalysator (+35 % vs armored/Boss), Blitzableiter (−78 % Lightning) & Magier resist (−50 %).
   */
  applyDamageToEnemy(
    e,
    rawDamage,
    isElemental,
    grid,
    mods,
    pendingSpawns,
    chainDepth = 0,
    dmgTag = 'normal'
  ) {
    if (e.dead || e.dying || rawDamage <= 0) return false;
    if (isElemental && e.elementImmune) {
      this.absorbShieldElementHit(e);
      return false;
    }

    let mult = isElemental ? e.elementResistMult || 1 : 1;
    if (e.corroded) {
      mult *= this.getAcidDamageAmp(e);
    }
    if (
      e.chillTimer > 0 &&
      (dmgTag === 'wall' || dmgTag === 'steel' || dmgTag === 'explosion')
    ) {
      mult *= WALL_TYPES.ice.brittleDamageMult;
    }
    if (dmgTag === 'lightning' && e.isAbsorber) {
      mult *= e.lightningResistMult;
    }
    if (dmgTag === 'fire' && e.isOiled && mods.hasOelSumpf) {
      mult *= 1.3;
    }
    if (
      e.inGravityField &&
      mods.hasEreignishorizont &&
      (dmgTag === 'fire' || dmgTag === 'acid' || dmgTag === 'poison')
    ) {
      mult *= WALL_TYPES.gravity.horizonDotMult;
    }
    if (
      dmgTag === 'acid' &&
      mods.hasKatalysator &&
      (e.type === 'brecher' || e.type === 'schild' || e.isBoss)
    ) {
      mult *= 1.35;
    }

    e.hp -= rawDamage * mult;
    e.hitFlash = Math.max(e.hitFlash, 0.75);
    e.lastDamageWasLightning = dmgTag === 'lightning';

    // Physical damage breaks Schild-Träger's shield once below 50 % HP!
    if (!isElemental && e.elementImmune && !e.shieldBroken && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
      this.breakShield(e);
    }

    this.checkBossDamageTriggers(e, grid, pendingSpawns);

    if (e.hp <= 0) {
      if (e.isBoss) {
        this.startBossDeath(e);
      } else {
        e.dead = true;
        this.onEnemyKilled(e, grid, mods, pendingSpawns, chainDepth);
      }
      return true;
    }
    return false;
  }

  /**
   * Synergy: Thermoschock — Fire hitting a chilled enemy triggers an instant steam blast
   * and consumes the Frost status.
   */
  triggerThermoShock(x, y, grid, mods, pendingSpawns, chainDepth = 0) {
    const iceDef = WALL_TYPES.ice;
    const radius = iceDef.thermoRadius * (mods.hasSetInferno ? 1.15 : 1);
    const dmg = iceDef.thermoDamage * mods.elementDamageMult;

    this.spawnExplosionEffect(x, y, radius, 'steam');
    this.spawnImpactParticles(x, y, '#ffffff', 10, 1.4);
    this.spawnImpactParticles(x, y, '#9be7ff', 7, 1.2);
    this.spawnPopup(x, y - 10, 'fx.thermo', '#9be7ff');

    this.forEachNearbyEnemy(x, y, radius, (target) => {
      if (target.elementImmune) return;
      this.applyDamageToEnemy(
        target,
        dmg,
        true,
        grid,
        mods,
        pendingSpawns,
        chainDepth + 1,
        'explosion'
      );
    });
  }

  /**
   * Upgrade: Eissplitter — dying chilled enemy fires 3 ice shards chilling & lightly damaging nearby enemies.
   */
  triggerIceShards(e, grid, mods, pendingSpawns, chainDepth = 0) {
    const iceDef = WALL_TYPES.ice;
    const dmg = iceDef.shardDamage * mods.elementDamageMult;
    const candidates = [];

    this.forEachNearbyEnemy(e.x, e.y, iceDef.shardRadius, (target, idx, dSq) => {
      if (target === e || target.elementImmune) return;
      candidates.push({ target, dSq });
    });
    candidates.sort((a, b) => a.dSq - b.dSq);

    const hitCount = Math.min(iceDef.shardCount, candidates.length);
    const durMult = (mods.hasZeitlupe ? 1.25 : 1.0) * (mods.hasSetStorm ? 1.2 : 1.0);
    for (let k = 0; k < hitCount; k++) {
      const t = candidates[k].target;
      // Symmetric Thermoschock: Ice shards hitting a burning foe trigger steam blast!
      if (mods.hasThermoschock && (t.burnTimer > 0 || t.burnPermanent) && chainDepth < 2) {
        t.burnTimer = 0;
        t.burnPermanent = false;
        this.triggerThermoShock(t.x, t.y, grid, mods, pendingSpawns, chainDepth + 1);
      } else {
        t.chillTimer = Math.max(t.chillTimer, iceDef.shardChillDuration * durMult);
      }
      if (t.isCharger) t.chargeRatio = 0;
      if (t.speedBoostTimer > 0) t.speedBoostTimer = 0;
      if (t.phaserCharging) {
        t.phaserCharging = false;
        t.phaserChargeTimer = 0;
      }
      this.spawnLightningBolt([{ x: e.x, y: e.y }, { x: t.x, y: t.y }], '#9be7ff');
      this.spawnImpactParticles(t.x, t.y, '#9be7ff', 4, 1.0);
      this.applyDamageToEnemy(t, dmg, true, grid, mods, pendingSpawns, chainDepth + 1, 'ice');
    }
    this.spawnImpactParticles(e.x, e.y, '#d4f6ff', 6, 1.25);
  }

  /**
   * Healer enemy: pulses a visible pixel healing ring every ~3s healing nearby allies.
   * Poison applies −60 % Anti-Heal!
   */
  triggerHealerPulse(healer) {
    const radius = healer.healRadius || 56;
    const baseHeal = healer.healAmount || 2.2;
    const healerPoisoned = healer.poisonTimer > 0;

    this.healRings.push({
      x: healer.x,
      y: healer.y,
      maxRadius: radius,
      life: 0.48,
      maxLife: 0.48,
      color: healerPoisoned ? '#9b59b6' : '#4ade80',
    });
    this.queueSfx('healPulse');

    this.forEachNearbyEnemy(healer.x, healer.y, radius, (ally) => {
      if (ally.hp >= ally.maxHp) return;
      const antiHeal = healerPoisoned || ally.poisonTimer > 0 ? 0.4 : 1.0;
      const healAmt = baseHeal * antiHeal;
      ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
      this.spawnImpactParticles(ally.x, ally.y, antiHeal < 1 ? '#b854f0' : '#4ade80', 2, 0.55);
    });
  }

  /**
   * Shop Legendary Card: Blut-Tinte — when the Heart takes damage, a crimson shockwave
   * knocks nearby enemies backward!
   */
  triggerHeartKnockback(heartRadius) {
    const radius = Math.max(96, heartRadius + 82);
    this.healRings.push({
      x: HEART.x,
      y: HEART.y,
      maxRadius: radius,
      life: 0.36,
      maxLife: 0.36,
      color: '#df2929',
    });
    this.spawnImpactParticles(HEART.x, HEART.y, '#ff6b6b', 12, 1.6);

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dead || e.isPhased) continue;
      const dx = e.x - HEART.x;
      const dy = e.y - HEART.y;
      const d = Math.hypot(dx, dy);
      if (d > radius) continue;
      const nx = d > 0.01 ? dx / d : 0;
      const ny = d > 0.01 ? dy / d : -1;
      const push = e.isBoss ? 18 : 42;
      e.x = Math.max(8, Math.min(WORLD.width - 8, e.x + nx * push));
      e.y = Math.max(8, Math.min(WORLD.height - 8, e.y + ny * push));
      if (e.isCharger) e.chargeRatio = 0;
      e.hitFlash = 0.6;
    }
  }

  /**
   * Synergy: Öl + Feuer (Feuerstoß) — oiled enemy hits Fire -> small flame burst igniting neighbors.
   */
  triggerFireburst(x, y, grid, mods, pendingSpawns, chainDepth = 0) {
    const oilDef = WALL_TYPES.oil;
    const fireDef = WALL_TYPES.fire;
    const radius = oilDef.fireburstRadius * (mods.hasSetInferno ? 1.15 : 1);
    const dmg = oilDef.fireburstDamage * mods.elementDamageMult;
    const fireDur = fireDef.burnDuration * (mods.hasSetInferno ? 1.2 : 1);

    this.spawnExplosionEffect(x, y, radius, 'fire');
    this.spawnImpactParticles(x, y, '#ff7b1c', 7, 1.3);
    this.spawnImpactParticles(x, y, '#ffe44d', 4, 1.0);
    grid.igniteOilInRadius(x, y, radius, (mods.hasNapalm ? 2 : 1) * (mods.hasSetInferno ? 1.2 : 1));

    this.forEachNearbyEnemy(x, y, radius, (target) => {
      if (target.elementImmune) return;
      target.burnTimer = Math.max(target.burnTimer, fireDur);
      this.applyDamageToEnemy(target, dmg, true, grid, mods, pendingSpawns, chainDepth + 1, 'explosion');
    });
  }

  /**
   * Synergy: Feuer + Säure (Säure-Verpuffung) — burning enemy hits Acid Puddle or dies
   * while burning & corroded -> instant high-damage AoE blast (boosted by Ätz-Explosion duo).
   */
  triggerAcidBlast(x, y, grid, mods, pendingSpawns, chainDepth = 0) {
    const acidDef = WALL_TYPES.acid;
    const radius =
      acidDef.blastRadius *
      (mods.hasAcidBlast ? 1.45 : 1) *
      (mods.hasSetInferno ? 1.15 : 1);
    const dmg = acidDef.blastDamage * mods.elementDamageMult * (mods.hasAcidBlast ? 1.5 : 1);

    this.spawnExplosionEffect(x, y, radius, 'acid');
    this.spawnImpactParticles(x, y, '#72ff4d', 9, 1.45);
    this.spawnImpactParticles(x, y, '#ff8c1a', 6, 1.25);
    this.spawnPopup(x, y - 10, 'fx.blast', '#82ff59');

    this.forEachNearbyEnemy(x, y, radius, (target) => {
      if (target.elementImmune) return;
      target.corroded = true;
      target.acidStacks = Math.max(1, target.acidStacks || 1);
      target.acidFlash = 0.85;
      this.applyDamageToEnemy(target, dmg, true, grid, mods, pendingSpawns, chainDepth + 1, 'explosion');
    });
  }

  /**
   * Duo-Upgrade: Napalm — dying burning enemy explodes, damaging & igniting nearby enemies.
   */
  triggerNapalmExplosion(x, y, grid, mods, pendingSpawns, chainDepth = 0) {
    const fireDef = WALL_TYPES.fire;
    const radius = fireDef.napalmDeathRadius * (mods.hasSetInferno ? 1.15 : 1);
    const dmg = fireDef.napalmDeathDamage * mods.elementDamageMult;
    const fireDur = fireDef.burnDuration * (mods.hasSetInferno ? 1.2 : 1);

    this.spawnExplosionEffect(x, y, radius, 'fire');
    this.spawnImpactParticles(x, y, '#ff5a14', 8, 1.35);
    this.spawnImpactParticles(x, y, '#fff066', 4, 1.1);

    this.forEachNearbyEnemy(x, y, radius, (target) => {
      if (target.elementImmune) return;
      target.burnTimer = Math.max(target.burnTimer, fireDur);
      this.applyDamageToEnemy(target, dmg, true, grid, mods, pendingSpawns, chainDepth + 1, 'explosion');
    });
  }

  /**
   * Element: Blitz + Säure+Blitz (Korrosion) + Blitzableiter (attracts hops & resists −78 %)
   * + Überladung (+1 hop) + Hochspannungs-Pol (shocks ALL enemies in Gravity field simultaneously!).
   */
  triggerChainLightning(primary, primaryIndex, grid, mods, pendingSpawns) {
    const boltDef = WALL_TYPES.lightning;
    const baseDmg = boltDef.shockDamage * mods.elementDamageMult;
    const visited = new Set([primaryIndex]);
    const boltPoints = [{ x: primary.x, y: primary.y }];

    const shockTarget = (target, hopDmg) => {
      const isCorroded = target.corroded;
      const mult = isCorroded ? boltDef.corrosionMult : 1;
      const armorMelt = isCorroded ? Math.max(0, target.maxHp * 0.1) : 0;
      const totalDmg = (hopDmg + armorMelt) * mult;

      this.spawnImpactParticles(
        target.x,
        target.y,
        target.isAbsorber ? '#ffe74c' : isCorroded ? '#7dff7a' : '#59e5ff',
        isCorroded ? 6 : 4,
        1.15
      );
      // Shop Card Zündfunke: Lightning ignites nearby Oil slicks immediately!
      if (mods.hasZuendfunke) {
        grid.igniteOilInRadius(target.x, target.y, 26, mods.hasNapalm ? 2 : 1);
      }
      if (
        this.applyDamageToEnemy(
          target,
          totalDmg,
          true,
          grid,
          mods,
          pendingSpawns,
          0,
          'lightning'
        )
      ) {
        this.queueSfx('lightningKill');
      }
    };

    const triggerGravityPoleIfHit = (sourceTarget) => {
      if (!mods.hasHochspannungsPol || this.hochspannungsPolCooldown > 0) return;
      if (!sourceTarget.inGravityField && !grid.hasGravityNear(sourceTarget.x, sourceTarget.y, 32)) {
        return;
      }
      this.hochspannungsPolCooldown = 0.35;
      const poleDmg = baseDmg * 0.9;
      for (let k = 0; k < this.enemies.length; k++) {
        const gTarget = this.enemies[k];
        if (visited.has(k) || gTarget.dead || gTarget.dying || gTarget.isPhased || gTarget.elementImmune) {
          continue;
        }
        if (!gTarget.inGravityField) continue;
        visited.add(k);
        this.spawnLightningBolt(
          [{ x: sourceTarget.x, y: sourceTarget.y }, { x: gTarget.x, y: gTarget.y }],
          '#ff7eb6'
        );
        shockTarget(gTarget, poleDmg);
      }
    };

    shockTarget(primary, baseDmg);
    triggerGravityPoleIfHit(primary);

    // Blitzableiter (absorber) grounds/terminates the lightning chain immediately on contact!
    if (primary.isAbsorber) {
      this.spawnImpactParticles(primary.x, primary.y, '#ffe852', 7, 1.2);
      return;
    }

    let currentX = primary.x;
    let currentY = primary.y;
    let prevChilled = primary.chillTimer > 0;
    let hopDmg = baseDmg;
    let usedSuperconductor = false;
    const maxHops = boltDef.chainTargets + (mods.hasUeberladung ? 1 : 0);

    const baseChainRadius = boltDef.chainRadius * (mods.hasSetStorm ? 1.15 : 1);
    for (let hop = 0; hop < maxHops; hop++) {
      const superRange =
        mods.hasSupraleiter && prevChilled ? baseChainRadius * 1.5 : baseChainRadius;
      const queryRadius = Math.max(superRange, 74);

      let bestTarget = null;
      let bestIdx = -1;
      let bestDistSq = Infinity;

      // Blitzableiter (absorber) attracts nearby chain lightning bolts onto itself first!
      let absorberTarget = null;
      let absorberIdx = -1;
      let absorberDistSq = Infinity;

      this.forEachNearbyEnemy(currentX, currentY, queryRadius, (cand, idx, dSq) => {
        if (visited.has(idx)) return;
        if (cand.elementImmune) return;
        if (cand.isAbsorber && dSq <= cand.attractRadius * cand.attractRadius) {
          if (dSq < absorberDistSq) {
            absorberDistSq = dSq;
            absorberTarget = cand;
            absorberIdx = idx;
          }
          return;
        }
        // Supraleiter: chilled targets can also be reached from +50 % further away!
        const allowedRadius =
          mods.hasSupraleiter && (prevChilled || cand.chillTimer > 0)
            ? baseChainRadius * 1.5
            : baseChainRadius;
        if (dSq <= allowedRadius * allowedRadius && dSq < bestDistSq) {
          bestDistSq = dSq;
          bestTarget = cand;
          bestIdx = idx;
        }
      });

      if (absorberTarget) {
        bestTarget = absorberTarget;
        bestIdx = absorberIdx;
      }

      if (!bestTarget) break;

      const isSuperHop = mods.hasSupraleiter && (prevChilled || bestTarget.chillTimer > 0);
      if (isSuperHop) {
        usedSuperconductor = true;
      } else {
        hopDmg *= boltDef.chainFalloff;
      }

      visited.add(bestIdx);
      boltPoints.push({ x: bestTarget.x, y: bestTarget.y });
      currentX = bestTarget.x;
      currentY = bestTarget.y;
      prevChilled = bestTarget.chillTimer > 0;
      shockTarget(bestTarget, hopDmg);
      triggerGravityPoleIfHit(bestTarget);

      // Blitzableiter grounds the chain so no further jumps leave it!
      if (bestTarget.isAbsorber) {
        this.spawnImpactParticles(bestTarget.x, bestTarget.y, '#ffe852', 6, 1.15);
        break;
      }
    }

    if (boltPoints.length >= 2) {
      this.spawnLightningBolt(boltPoints, usedSuperconductor ? '#c2f5ff' : '#66ebff');
    }
  }

  /**
   * Element: Gift contagion — poisoned enemy spreads poison to nearby uninfected enemies
   * (max 1 infection per enemy per wave).
   */
  spreadPoisonFrom(e, radiusMult = 1) {
    const poisonDef = WALL_TYPES.poison;
    this.forEachNearbyEnemy(e.x, e.y, poisonDef.spreadRadius * radiusMult, (other) => {
      if (other === e || other.elementImmune || other.hasBeenPoisoned) return;
      other.hasBeenPoisoned = true;
      other.poisonTimer = poisonDef.poisonDuration;
      other.poisonSpreadCooldown = poisonDef.spreadInterval;
      this.spawnImpactParticles(other.x, other.y, '#c46bff', 3, 0.7);
    });
  }

  /**
   * Unified death handler for ALL lethal damage (walls, thorns, DoTs, synergies):
   * 1. Splitter splits into 3 Swarm pixels on ANY lethal damage.
   * 2. Corroded enemy leaves behind a ~3s Acid Puddle (or triggers Säure-Verpuffung if also burning!).
   * 3. Duo Napalm: burning enemy explodes on death.
   */
  onEnemyKilled(e, grid, mods, pendingSpawns, chainDepth = 0) {
    if (!e || e.deathProcessed) return;
    e.deathProcessed = true;
    this.pendingKillEvents.push({ type: e.type, bossId: e.bossId || null });

    const isBurning = e.burnTimer > 0 || e.burnPermanent;
    const puddleDurMult = mods.hasZeitlupe ? 1.25 : 1.0;
    const puddleRad = WALL_TYPES.acid.puddleRadiusCells * (mods.hasSetAlchemy ? 1.3 : 1.0);

    // 1. Feuer + Säure (Säure-Verpuffung) when dying while both burning & corroded
    if (isBurning && e.corroded && chainDepth < 2) {
      this.triggerAcidBlast(e.x, e.y, grid, mods, pendingSpawns, chainDepth + 1);
    } else if (e.corroded) {
      // Säure: corroded enemy leaves behind a ~3s Acid Puddle on death (+25% Zeitlupe, +30% radius Alchemie-Set!)
      grid.spawnAcidPuddle(e.x, e.y, puddleRad, puddleDurMult);
      this.spawnImpactParticles(e.x, e.y, '#62eb46', 5, 0.9);
    }

    // 2. Duo Napalm: dying burning enemies explode
    if (mods.hasNapalm && isBurning && !(isBurning && e.corroded) && chainDepth < 2) {
      this.triggerNapalmExplosion(e.x, e.y, grid, mods, pendingSpawns, chainDepth + 1);
    }

    // 2b. Shop Card Ätzende Asche: enemies killed while burning drop a 3s Acid Puddle
    if (mods.hasAetzendeAsche && isBurning && !e.corroded) {
      grid.spawnAcidPuddle(e.x, e.y, puddleRad, puddleDurMult);
      this.spawnImpactParticles(e.x, e.y, '#66eb4e', 5, 0.9);
    }

    // 2c. Shop Card Seuchen-Sprung: dying poisoned enemy leaps poison to up to 2 nearby enemies!
    if (mods.hasSeuchenSprung && e.poisonTimer > 0) {
      const poisonDef = WALL_TYPES.poison;
      let jumped = 0;
      this.forEachNearbyEnemy(e.x, e.y, 48, (other) => {
        if (jumped >= 2 || other === e || other.elementImmune || other.poisonTimer > 0.4) return;
        other.hasBeenPoisoned = true;
        other.poisonTimer = poisonDef.poisonDuration;
        other.poisonStacks = Math.max(1, other.poisonStacks || 1);
        other.poisonSpreadCooldown = poisonDef.spreadInterval;
        this.spawnImpactParticles(other.x, other.y, '#df9eff', 4, 0.85);
        jumped++;
      });
    }

    // 2c-2. Upgrade Eissplitter: dying chilled enemy bursts 3 ice shards chilling nearby enemies!
    if (mods.hasEissplitter && e.chillTimer > 0 && chainDepth < 2) {
      this.triggerIceShards(e, grid, mods, pendingSpawns, chainDepth);
    }

    // 2c-3. Synergy Hochspannungs-Kette: lightning kill arcs a secondary bolt to up to 2 nearby enemies!
    if (mods.hasHochspannungsKette && e.lastDamageWasLightning && chainDepth < 2) {
      const secDmg = WALL_TYPES.lightning.shockDamage * 0.72 * mods.elementDamageMult;
      const nearby = [];
      this.forEachNearbyEnemy(e.x, e.y, 58, (other, idx, dSq) => {
        if (other === e || other.elementImmune) return;
        nearby.push({ other, dSq });
      });
      nearby.sort((a, b) => a.dSq - b.dSq);
      const count = Math.min(2, nearby.length);
      for (let k = 0; k < count; k++) {
        const t = nearby[k].other;
        this.spawnLightningBolt([{ x: e.x, y: e.y }, { x: t.x, y: t.y }], '#ffe74c');
        this.applyDamageToEnemy(
          t,
          secDmg,
          true,
          grid,
          mods,
          pendingSpawns,
          chainDepth + 1,
          'lightning'
        );
      }
    }

    // 2d. Boss Card Schwarm-Echo: every 5th defeated enemy triggers a violet shockwave AoE!
    this.waveKillCounter++;
    if (mods.hasSchwarmEcho && this.waveKillCounter % 5 === 0 && chainDepth < 2) {
      this.spawnImpactParticles(e.x, e.y, '#d975f0', 8, 1.3);
      this.forEachNearbyEnemy(e.x, e.y, 38, (other) => {
        if (other === e || other.dead) return;
        this.applyDamageToEnemy(
          other,
          2.2 * mods.wallDamageMult,
          false,
          grid,
          mods,
          pendingSpawns,
          chainDepth + 1
        );
      });
    }

    // 3. Splitter splits into 3 small Swarm pixels on ANY damage death
    if (e.splitCount > 0 && !e.hasSplit) {
      e.hasSplit = true;

      const def = ENEMY_TYPES.swarm;
      const baseAngle = Math.random() * Math.PI * 2;
      const count = e.splitCount;
      const cols = grid.cols;
      const wallHp = grid.wallHp;

      this.spawnImpactParticles(e.x, e.y, '#f5c542', 7, 1.2);
      this.spawnImpactParticles(e.x, e.y, '#1b1d1a', 4, 1.0);

      for (let k = 0; k < count; k++) {
        const angle = baseAngle + (k * Math.PI * 2) / count + (Math.random() - 0.5) * 0.35;
        const dirX = Math.cos(angle);
        const dirY = Math.sin(angle);

        let sx = Math.max(6, Math.min(WORLD.width - 6, e.x + dirX * 5.5));
        let sy = Math.max(6, Math.min(WORLD.height - 6, e.y + dirY * 5.5));

        if (wallHp[grid.worldToCellY(sy) * cols + grid.worldToCellX(sx)] > 0) {
          const altX = Math.max(6, Math.min(WORLD.width - 6, e.x - dirX * 4));
          const altY = Math.max(6, Math.min(WORLD.height - 6, e.y - dirY * 4));
          if (wallHp[grid.worldToCellY(altY) * cols + grid.worldToCellX(altX)] <= 0) {
            sx = altX;
            sy = altY;
          }
        }

        const speedFactor = 1 + (Math.random() * 2 - 1) * SWARM.speedVariance;
        const fwMin = def.flowWeightMin ?? SWARM.flowWeightMin;
        const fwMax = def.flowWeightMax ?? SWARM.flowWeightMax;

        pendingSpawns.push(
          this.createEnemyObject({
            type: 'swarm',
            x: sx,
            y: sy,
            speed: this.waveEnemySpeed * def.speedMult * speedFactor,
            hp: 1,
            maxHp: 1,
            wallDamage: def.wallDamage * this.waveWallDamageScale,
            heartDamage: def.heartDamage,
            size: def.size,
            flowWeight: fwMin + Math.random() * Math.max(0, fwMax - fwMin),
            chewCooldown: 0,
            breachSplash: 0,
            explosionRadius: 0,
            hasSplit: true,
            hitFlash: 0.5,
            fanX: dirX,
            fanY: dirY,
            fanTimer: 0.28,
          })
        );
      }
    }
  }

  /**
   * Springer / Phasen-Springer leap helper: leaps cleanly over a thin wall (up to maxDist px).
   * Double walls block the leap naturally!
   */
  trySpringerJump(e, dirX, dirY, grid, heartRadius, maxDistOverride = null) {
    if (e.jumpTimer > 0) return false;
    if (!maxDistOverride && (!e.canJumpWall || e.hasJumped)) return false;

    const len = Math.hypot(dirX, dirY);
    const dx = len > 0.01 ? dirX / len : 0;
    const dy = len > 0.01 ? dirY / len : 1;

    const cols = grid.cols;
    const wallHp = grid.wallHp;
    const maxDist = maxDistOverride || ENEMY_BALANCE.springerMaxJumpPx;

    let seenWall = false;
    let landX = null;
    let landY = null;

    for (let dist = 2; dist <= maxDist; dist += 2) {
      const tx = e.x + dx * dist;
      const ty = e.y + dy * dist;
      if (tx < 6 || tx > WORLD.width - 6 || ty < 6 || ty > WORLD.height - 6) break;

      const cx = grid.worldToCellX(tx);
      const cy = grid.worldToCellY(ty);
      const isWall = wallHp[cy * cols + cx] > 0;

      if (isWall) {
        seenWall = true;
      } else if (seenWall) {
        const clearX = Math.max(6, Math.min(WORLD.width - 6, tx + dx * 3));
        const clearY = Math.max(6, Math.min(WORLD.height - 6, ty + dy * 3));
        const ccx = grid.worldToCellX(clearX);
        const ccy = grid.worldToCellY(clearY);
        const useClear = wallHp[ccy * cols + ccx] <= 0;

        landX = useClear ? clearX : tx;
        landY = useClear ? clearY : ty;
        break;
      }
    }

    if (landX === null || landY === null) return false;

    const hdx = landX - HEART.x;
    const hdy = landY - HEART.y;
    if (hdx * hdx + hdy * hdy < (heartRadius + 4) * (heartRadius + 4)) {
      return false;
    }

    e.hasJumped = true;
    e.jumpDuration = ENEMY_BALANCE.springerJumpDuration;
    e.jumpTimer = e.jumpDuration;
    e.jumpStartX = e.x;
    e.jumpStartY = e.y;
    e.jumpEndX = landX;
    e.jumpEndY = landY;
    e.jumpHeight = 0;

    this.spawnImpactParticles(e.x, e.y, e.isPhaser ? '#d896ff' : '#7efce2', 5, 1.0);
    return true;
  }

  /**
   * Phasen-Springer: stops before a thin wall and visibly charges for 0.8s before leaping.
   * Frost interrupts the charge-up! Double walls cannot be jumped.
   */
  tryStartPhaserCharge(e, dirX, dirY, grid) {
    if (!e.isPhaser || e.hasPhasedJump || e.phaserCharging || e.chillTimer > 0) return false;
    const len = Math.hypot(dirX, dirY);
    const dx = len > 0.01 ? dirX / len : 0;
    const dy = len > 0.01 ? dirY / len : 1;

    // Verify there's an open landing spot behind this thin wall before committing to charge
    const cols = grid.cols;
    const wallHp = grid.wallHp;
    let seenWall = false;
    let canLand = false;
    for (let dist = 2; dist <= e.phaserMaxJumpPx; dist += 2) {
      const tx = e.x + dx * dist;
      const ty = e.y + dy * dist;
      if (tx < 6 || tx > WORLD.width - 6 || ty < 6 || ty > WORLD.height - 6) break;
      const isWall = wallHp[grid.worldToCellY(ty) * cols + grid.worldToCellX(tx)] > 0;
      if (isWall) seenWall = true;
      else if (seenWall) {
        canLand = true;
        break;
      }
    }
    if (!canLand) return false;

    e.phaserCharging = true;
    e.phaserChargeTimer = e.phaserChargeDuration;
    e.phaserDirX = dx;
    e.phaserDirY = dy;
    this.spawnImpactParticles(e.x, e.y, '#c46bff', 4, 0.8);
    return true;
  }

  /**
   * Thorn-Wall upgrade: destroyed standard wall pixels burst physical splinters onto nearby enemies.
   */
  triggerThornBurst(x, y, mods, ignoreIndex, grid, pendingSpawns) {
    if (mods.thornLevel <= 0) return;

    const radius = 18 + (mods.thornLevel - 1) * 7;
    const dmg = mods.thornLevel * mods.wallDamageMult;
    this.spawnImpactParticles(x, y, '#eef2eb', 4, 1.25);

    this.forEachNearbyEnemy(x, y, radius, (target, idx) => {
      if (idx === ignoreIndex) return;
      const mechMult = target.mechanicalWeakMult || 1;
      const killed = this.applyDamageToEnemy(
        target,
        dmg * mechMult,
        false,
        grid,
        mods,
        pendingSpawns,
        0,
        'wall'
      );
      if (killed) {
        this.spawnImpactParticles(target.x, target.y, '#c8d0c4', 4);
      }
    });
  }

  /**
   * Pocket-escape fallback when an enemy is blocked against an indestructible Steel wall
   * or concave Steel+Wall corner: steers cleanly toward the open neighbor with lowest
   * Dijkstra distance, or attacks an adjacent destructible wall if fully enclosed.
   */
  tryEscapeWallPocket(e, enemyIndex, cx, cy, step, grid, mods, pendingSpawns) {
    const cols = grid.cols;
    const rows = grid.rows;
    const wallHp = grid.wallHp;
    const wallType = grid.wallType;
    const dist = grid.dist;
    const steelId = WALL_TYPES.steel.id;

    let bestOpenCx = -1;
    let bestOpenCy = -1;
    let bestDist = Infinity;

    let destWallCx = -1;
    let destWallCy = -1;

    for (let dy = -1; dy <= 1; dy++) {
      const ny = cy + dy;
      if (ny < 0 || ny >= rows) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        if (nx < 0 || nx >= cols) continue;
        const nIdx = ny * cols + nx;

        if (wallHp[nIdx] <= 0) {
          // Prevent diagonal squeeze through two blocking orthogonal wall cells
          if (dx !== 0 && dy !== 0) {
            if (wallHp[cy * cols + nx] > 0 && wallHp[ny * cols + cx] > 0) continue;
          }
          const d = dist[nIdx];
          if (d < bestDist) {
            bestDist = d;
            bestOpenCx = nx;
            bestOpenCy = ny;
          }
        } else if (destWallCx === -1 && wallType[nIdx] !== steelId) {
          destWallCx = nx;
          destWallCy = ny;
        }
      }
    }

    if (bestOpenCx !== -1) {
      const targetX = (bestOpenCx + 0.5) * grid.cellSize;
      const targetY = (bestOpenCy + 0.5) * grid.cellSize;
      const dx = targetX - e.x;
      const dy = targetY - e.y;
      const len = Math.hypot(dx, dy) || 1;
      e.x = Math.max(4, Math.min(WORLD.width - 4, e.x + (dx / len) * step));
      e.y = Math.max(4, Math.min(WORLD.height - 4, e.y + (dy / len) * step));
      e.forceFlowTimer = Math.max(e.forceFlowTimer, 1.4);
      return true;
    }

    if (destWallCx !== -1) {
      const wx = (destWallCx + 0.5) * grid.cellSize;
      const wy = (destWallCy + 0.5) * grid.cellSize;
      this.resolveWallContact(e, enemyIndex, destWallCx, destWallCy, wx, wy, grid, mods, pendingSpawns);
      return true;
    }

    return false;
  }

  /**
   * Resolves solid wall contact for all enemy types (Standard, Acid, Poison, Steel).
   */
  resolveWallContact(e, enemyIndex, wcx, wcy, impactX, impactY, grid, mods, pendingSpawns) {
    const touchedType = grid.getWallType(wcx, wcy);

    // 0. Indestructible Steel wall: deals 0 contact damage & never breaks
    // (unless Shop Card Stahl-Reflex is active, which reflects thorn damage back!)
    if (touchedType === 'steel') {
      if (e.explosionRadius > 0) {
        grid.explodeWallRadius(wcx, wcy, e.explosionRadius, e.wallDamage);
        this.spawnExplosionEffect(impactX, impactY, e.explosionRadius * grid.cellSize, 'fire');
        this.spawnImpactParticles(impactX, impactY, '#ff6a00', 8, 1.45);
        this.spawnImpactParticles(impactX, impactY, '#d5e0eb', 5, 1.1);
        e.dead = true;
      } else if (mods.hasStahlReflex && e.chewTimer <= 0) {
        e.chewTimer = Math.max(0.28, e.chewCooldown);
        this.queueSfx('wallHit');
        this.spawnImpactParticles(impactX, impactY, '#e2ebf2', 4, 1.1);
        this.applyDamageToEnemy(e, 2.2 * mods.wallDamageMult, false, grid, mods, pendingSpawns, 0, 'steel');
      }
      return;
    }

    // 1. Sprenger explodes on contact -> circular crater (steel cells remain intact)
    if (e.explosionRadius > 0) {
      grid.explodeWallRadius(wcx, wcy, e.explosionRadius, e.wallDamage);
      this.spawnExplosionEffect(impactX, impactY, e.explosionRadius * grid.cellSize, 'fire');
      this.spawnImpactParticles(impactX, impactY, '#ff6a00', 8, 1.45);
      this.spawnImpactParticles(impactX, impactY, '#ffe44d', 5, 1.1);
      this.spawnImpactParticles(impactX, impactY, '#6d747a', 5, 1.25);
      e.dead = true;
      return;
    }

    // 2. Multi-HP enemies (Brecher, Splitter, Springer, Schild-Träger, Charger, Healer, Absorber, Phaser, Boss)
    if (e.maxHp > 1) {
      if (e.chewTimer > 0) return;

      // Sturm-Läufer (charger): unleashes built-up ram momentum on first wall hit!
      let hitWallDmg = this.getEnemyWallDamage(e, e.wallDamage);
      if (e.isCharger && e.chargeRatio > 0.08) {
        hitWallDmg = hitWallDmg * (1 + e.chargeRatio * e.chargeWallBonus);
        this.spawnImpactParticles(impactX, impactY, '#ff6a14', 7, 1.35);
        this.addShake(1.6 * e.chargeRatio);
        e.chargeRatio = 0;
      }

      const primary = grid.damageWallCell(wcx, wcy, hitWallDmg);
      let totalWallDmg = primary.damageDealt;

      if (primary.destroyed && primary.type === 'standard') {
        if (mods.thornLevel > 0) {
          this.triggerThornBurst(impactX, impactY, mods, -1, grid, pendingSpawns);
        }
        if (mods.hasImplosionsWall) {
          this.triggerWallImplosion(impactX, impactY, grid, mods, pendingSpawns);
        }
      }

      if (e.breachSplash > 0) {
        const splashRadius = e.breachSplash;
        const splashDmg = e.isBoss ? hitWallDmg : Math.max(2, Math.ceil(hitWallDmg * 0.6));
        for (let dy = -splashRadius; dy <= splashRadius; dy++) {
          for (let dx = -splashRadius; dx <= splashRadius; dx++) {
            if (dx === 0 && dy === 0) continue;
            if (!e.isBoss && Math.abs(dx) + Math.abs(dy) > 1) continue;
            if (e.isBoss && dx * dx + dy * dy > 2) continue;
            const res = grid.damageWallCell(wcx + dx, wcy + dy, splashDmg);
            totalWallDmg += res.damageDealt;
          }
        }
      }

      if (totalWallDmg > 0) {
        this.queueSfx('wallHit');
        const baseHpCost = e.isBoss
          ? Math.max(1, totalWallDmg * 0.6)
          : Math.max(1, primary.damageDealt + (totalWallDmg - primary.damageDealt) * 0.25);
        // Der Magier takes 2x damage from hard mechanical Standard walls!
        const mechMult = primary.type === 'standard' ? e.mechanicalWeakMult || 1 : 1;
        const brittleMult = e.chillTimer > 0 ? WALL_TYPES.ice.brittleDamageMult : 1;
        const hpCost = baseHpCost * mods.wallDamageMult * mechMult * brittleMult;

        const armorMult = this.getAcidDamageAmp(e);
        e.hp -= hpCost * armorMult;
        e.chewTimer = e.chewCooldown;
        e.hitFlash = 1;

        // Physical wall damage breaks Schild-Träger's shield once below 50 % HP!
        if (e.elementImmune && !e.shieldBroken && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
          this.breakShield(e);
        }

        this.checkBossDamageTriggers(e, grid, pendingSpawns);

        const impactColor =
          primary.type === 'acid'
            ? '#5be33d'
            : primary.type === 'poison'
              ? '#b454eb'
              : e.isBoss
                ? '#b8173b'
                : e.type === 'splitter'
                  ? '#e6ab22'
                  : e.type === 'springer'
                    ? '#20c997'
                    : e.type === 'schild'
                      ? '#8fb8eb'
                      : '#7b286b';

        this.spawnImpactParticles(impactX, impactY, impactColor, e.isBoss ? 6 : 4, 1.1);
        this.spawnImpactParticles(impactX, impactY, '#6d747a', 3, 0.9);

        if (e.hp <= 0) {
          if (e.isBoss) {
            this.startBossDeath(e);
          } else {
            e.dead = true;
            this.spawnImpactParticles(e.x, e.y, impactColor, 8, 1.15);
            this.onEnemyKilled(e, grid, mods, pendingSpawns, 0);
          }
        }
      }
      return;
    }

    // 3. Standard 1-HP enemy (Swarm, materialized Ghost)
    const res = grid.damageWallCell(wcx, wcy, this.getEnemyWallDamage(e, e.wallDamage));
    if (res.hit && !res.indestructible) {
      this.queueSfx('wallHit');
    }
    this.spawnImpactParticles(impactX, impactY, '#5f666c', 4);
    if (res.destroyed && res.type === 'standard') {
      if (mods.thornLevel > 0) {
        this.triggerThornBurst(impactX, impactY, mods, enemyIndex, grid, pendingSpawns);
      }
      if (mods.hasImplosionsWall) {
        this.triggerWallImplosion(impactX, impactY, grid, mods, pendingSpawns);
      }
    }
    e.dead = true;
    this.onEnemyKilled(e, grid, mods, pendingSpawns, 0);
  }

  /**
   * Updates swarm enemies, floor hazards, chain reactions, status DoTs, and duo upgrades.
   * Returns { heartDamageTaken, waveCleared }.
   */
  updateWave(dt, grid, heartRadius, combatMods = {}) {
    const mods = {
      thornLevel: typeof combatMods === 'number' ? combatMods : combatMods.thornLevel || 0,
      wallDamageMult:
        typeof combatMods === 'object' && combatMods.wallDamageMult
          ? combatMods.wallDamageMult
          : 1,
      elementDamageMult:
        typeof combatMods === 'object' && combatMods.elementDamageMult
          ? combatMods.elementDamageMult
          : 1,
      hasNapalm: Boolean(combatMods.hasNapalm),
      hasAcidBlast: Boolean(combatMods.hasAcidBlast),
      hasHighVoltage: Boolean(combatMods.hasHighVoltage),
      hasZuendfunke: Boolean(combatMods.hasZuendfunke),
      hasStahlReflex: Boolean(combatMods.hasStahlReflex),
      hasSeuchenSprung: Boolean(combatMods.hasSeuchenSprung),
      hasAetzendeAsche: Boolean(combatMods.hasAetzendeAsche),
      hasSchwarmEcho: Boolean(combatMods.hasSchwarmEcho),
      hasThermoschock: Boolean(combatMods.hasThermoschock),
      hasEissplitter: Boolean(combatMods.hasEissplitter),
      hasDoppelDestillat: Boolean(combatMods.hasDoppelDestillat),
      hasOelSumpf: Boolean(combatMods.hasOelSumpf),
      hasKatalysator: Boolean(combatMods.hasKatalysator),
      hasHochspannungsKette: Boolean(combatMods.hasHochspannungsKette),
      hasUeberladung: Boolean(combatMods.hasUeberladung),
      hasEreignishorizont: Boolean(combatMods.hasEreignishorizont),
      hasHochspannungsPol: Boolean(combatMods.hasHochspannungsPol),
      hasZeitlupe: Boolean(combatMods.hasZeitlupe),
      hasSupraleiter: Boolean(combatMods.hasSupraleiter),
      hasTeerSeuche: Boolean(combatMods.hasTeerSeuche),
      hasGluehBarriere: Boolean(combatMods.hasGluehBarriere),
      hasImplosionsWall: Boolean(combatMods.hasImplosionsWall),
      hasSetInferno: Boolean(combatMods.hasSetInferno),
      hasSetAlchemy: Boolean(combatMods.hasSetAlchemy),
      hasSetStorm: Boolean(combatMods.hasSetStorm),
    };

    if (this.hochspannungsPolCooldown > 0) {
      this.hochspannungsPolCooldown = Math.max(0, this.hochspannungsPolCooldown - dt);
    }
    if (this.implosionCooldown > 0) {
      this.implosionCooldown = Math.max(0, this.implosionCooldown - dt);
    }

    // 1. Staggered spawning with clean performance cap on simultaneously active enemies
    if (this.spawnQueue.length > 0) {
      if (this.enemies.length < this.maxActiveEnemies) {
        this.spawnTimer -= dt;
        while (
          this.spawnTimer <= 0 &&
          this.spawnQueue.length > 0 &&
          this.enemies.length < this.maxActiveEnemies
        ) {
          const spec = this.spawnQueue.pop();
          this.spawnEnemyFromSpec(spec);
          const jitter = 1 + (Math.random() * 2 - 1) * SWARM.spawnTimingJitter;
          this.spawnTimer += Math.max(0.015, this.spawnInterval * jitter);
        }
      } else {
        this.spawnTimer = Math.min(this.spawnTimer, 0.04);
      }
    }

    // 2. Advance Inferno oil-fire wave & timed hazards (burning oil, acid puddles, electro-fence)
    const freshlyIgnited = grid.updateHazards(dt);
    for (let i = 0; i < freshlyIgnited.length; i++) {
      this.spawnImpactParticles(freshlyIgnited[i].x, freshlyIgnited[i].y, '#ff8c1a', 2, 0.75);
    }

    // 3. Refresh weighted flow field immediately on wall break, or throttled on partial damage
    if (grid.flowCooldown > 0) {
      grid.flowCooldown = Math.max(0, grid.flowCooldown - dt);
    }
    if (grid.flowDirty || (grid.flowSoftDirty && grid.flowCooldown <= 0)) {
      grid.recomputeFlowField(heartRadius);
    }

    // 4. Build O(N) spatial hash for separation, lightning, poison & AoE queries
    const enemies = this.enemies;
    this.sepGrid.rebuild(enemies);
    const sepHeads = this.sepGrid.heads;
    const sepNext = this.sepGrid.next;

    const sepRadius = SWARM.separationRadius;
    const sepRadiusSq = sepRadius * sepRadius;
    const sepStrength = SWARM.separationStrength;
    const wiggleStrength = SWARM.wiggleStrength;

    let heartDamageTaken = 0;
    let heartShieldStrip = 0;
    const pendingSpawns = [];
    const cols = grid.cols;
    const wallHp = grid.wallHp;
    const surfaceType = grid.surfaceType;
    const flowX = grid.flowX;
    const flowY = grid.flowY;
    const flowTargetsWall = grid.flowTargetsWall;

    const oilDef = WALL_TYPES.oil;
    const fireDef = WALL_TYPES.fire;
    const acidDef = WALL_TYPES.acid;
    const poisonDef = WALL_TYPES.poison;
    const steelDef = WALL_TYPES.steel;
    const boltDef = WALL_TYPES.lightning;
    const iceDef = WALL_TYPES.ice;
    const gravityDef = WALL_TYPES.gravity;
    const materializeY = WORLD.height * ENEMY_BALANCE.ghostMaterializeYRatio;

    // 5. Steer, apply floor hazards, synergies & status DoTs, resolve wall/heart collisions
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;

      // Epic 0.92s staggered multi-explosion Boss Death sequence!
      if (e.dying) {
        e.deathTimer -= dt;
        e.deathBurstTimer -= dt;
        if (e.deathBurstTimer <= 0) {
          e.deathBurstTimer = 0.175;
          const ox = (Math.random() - 0.5) * 26;
          const oy = (Math.random() - 0.5) * 26;
          this.spawnExplosionEffect(e.x + ox, e.y + oy, 18 + Math.random() * 12, 'fire');
          this.spawnImpactParticles(e.x + ox, e.y + oy, '#ffe852', 7, 1.35);
          this.spawnImpactParticles(e.x + ox, e.y + oy, '#e4f2d0', 5, 1.2);
        }
        if (e.deathTimer <= 0) {
          this.spawnExplosionEffect(e.x, e.y, 34, 'fire');
          this.spawnImpactParticles(e.x, e.y, '#ff385c', 18, 1.6);
          this.spawnImpactParticles(e.x, e.y, '#ffffff', 12, 1.45);
          e.dying = false;
          e.dead = true;
          this.onEnemyKilled(e, grid, mods, pendingSpawns, 0);
        }
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 11);
      if (e.materializeFlash > 0) e.materializeFlash = Math.max(0, e.materializeFlash - dt * 3.2);
      if (e.acidFlash > 0) e.acidFlash = Math.max(0, e.acidFlash - dt * 3);
      if (e.chewTimer > 0) e.chewTimer = Math.max(0, e.chewTimer - dt);
      if (e.oilWearCooldown > 0) e.oilWearCooldown = Math.max(0, e.oilWearCooldown - dt);
      if (e.fireWearCooldown > 0) e.fireWearCooldown = Math.max(0, e.fireWearCooldown - dt);
      if (e.acidWearCooldown > 0) e.acidWearCooldown = Math.max(0, e.acidWearCooldown - dt);
      if (e.poisonWearCooldown > 0) e.poisonWearCooldown = Math.max(0, e.poisonWearCooldown - dt);
      if (e.iceWearCooldown > 0) e.iceWearCooldown = Math.max(0, e.iceWearCooldown - dt);
      if (e.gravityWearCooldown > 0) e.gravityWearCooldown = Math.max(0, e.gravityWearCooldown - dt);
      if (e.shockCooldown > 0) e.shockCooldown = Math.max(0, e.shockCooldown - dt);
      if (e.shieldHitCooldown > 0) e.shieldHitCooldown = Math.max(0, e.shieldHitCooldown - dt);
      if (e.tarSporeCooldown > 0) e.tarSporeCooldown = Math.max(0, e.tarSporeCooldown - dt);
      if (e.fireburstCooldown > 0) e.fireburstCooldown = Math.max(0, e.fireburstCooldown - dt);
      if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - dt);
      if (e.speedBoostTimer > 0) e.speedBoostTimer = Math.max(0, e.speedBoostTimer - dt);
      if (e.zeitlupeSlowTimer > 0) e.zeitlupeSlowTimer = Math.max(0, e.zeitlupeSlowTimer - dt);
      if (e.rewindGlitchTimer > 0) e.rewindGlitchTimer = Math.max(0, e.rewindGlitchTimer - dt);
      if (e.gravityImmuneTimer > 0) e.gravityImmuneTimer = Math.max(0, e.gravityImmuneTimer - dt);
      if (e.gravityReleaseBoostTimer > 0) {
        e.gravityReleaseBoostTimer = Math.max(0, e.gravityReleaseBoostTimer - dt);
      }
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
      if (e.stunImmuneTimer > 0) e.stunImmuneTimer = Math.max(0, e.stunImmuneTimer - dt);
      if (e.forceFlowTimer > 0) e.forceFlowTimer = Math.max(0, e.forceFlowTimer - dt);
      if (e.sparkCooldown > 0) e.sparkCooldown -= dt;
      e.inGravityField = false;

      // Frost breaks Chrono speed boost!
      if (e.chillTimer > 0 && e.speedBoostTimer > 0) {
        e.speedBoostTimer = 0;
      }

      // --- Healer periodic heal pulse (every ~3s; Poison applies −60 % Anti-Heal!) ---
      if (e.isHealer && !e.isPhased && e.jumpTimer <= 0) {
        e.healTimer -= dt;
        if (e.healTimer <= 0) {
          e.healTimer = e.healInterval;
          this.triggerHealerPulse(e);
        }
      }

      // --- Springer Airborne Arc: leaps over first encountered wall line ---
      if (e.jumpTimer > 0) {
        e.jumpTimer = Math.max(0, e.jumpTimer - dt);
        const t = e.jumpDuration > 0 ? 1 - e.jumpTimer / e.jumpDuration : 1;
        e.x = e.jumpStartX + (e.jumpEndX - e.jumpStartX) * t;
        e.y = e.jumpStartY + (e.jumpEndY - e.jumpStartY) * t;
        e.jumpHeight = Math.sin(t * Math.PI) * ENEMY_BALANCE.springerJumpArcHeight;

        if (e.jumpTimer <= 0) {
          e.jumpHeight = 0;
          this.spawnImpactParticles(e.x, e.y, '#6fffe9', 4, 0.85);
        }
        continue;
      }

      // --- Boss-specific periodic timers, Telegraphs, Phase-2 Smoke & New Bosses (Eraser, Chrono) ---
      if (e.isBoss) {
        e.bossPhase += dt;

        // Phase 2 (<50% HP): rising pixel sparks / damage smoke!
        if (e.hp < e.maxHp * 0.5) {
          e.smokeTimer -= dt;
          if (e.smokeTimer <= 0) {
            e.smokeTimer = 0.24 + Math.random() * 0.14;
            this.particles.push({
              x: e.x + (Math.random() - 0.5) * 18,
              y: e.y - 6 + (Math.random() - 0.5) * 10,
              vx: (Math.random() - 0.5) * 16,
              vy: -24 - Math.random() * 18,
              gravity: -18,
              life: 0.34,
              maxLife: 0.34,
              size: Math.random() < 0.5 ? 2 : 3,
              color: Math.random() < 0.45 ? '#ff6a14' : '#384830',
            });
          }
        }

        // 1) Gnaw pattern (Koloss & Radierer): bites every ~0.95s & takes Heart recoil!
        if (e.gnawingHeart) {
          e.gnawTimer -= dt;
          if (e.gnawTimer <= 0) {
            e.gnawTimer = 0.95;
            heartDamageTaken += e.heartDamage;
            if (e.bossId === 'eraser') {
              heartShieldStrip += 2;
              this.spawnImpactParticles(HEART.x, HEART.y, '#f5a6ba', 7, 1.2);
            }
            const recoil = Math.max(10, e.maxHp * 0.16);
            e.hp -= recoil;
            e.hitFlash = 1;
            this.spawnImpactParticles(e.x, e.y, '#df2929', 9, 1.3);
            this.checkBossDamageTriggers(e, grid, pendingSpawns);
            if (e.hp <= 0) {
              this.startBossDeath(e);
            }
          }
          continue;
        }

        // 2) Flurry pattern (Assassine & Trickster): 3 rapid strikes with snappy bounce-back!
        if (e.flurryRemaining > 0) {
          e.flurryTimer -= dt;
          if (e.flurryTimer <= 0) {
            e.flurryRemaining -= 1;
            e.flurryTimer = e.flurryInterval || 0.45;
            heartDamageTaken += e.heartDamage;
            const recoil = Math.max(6, e.maxHp * 0.14);
            e.hp -= recoil;
            e.hitFlash = 1;
            // Snappy knockback bounce & visual slash toward Heart
            const dx = e.x - HEART.x;
            const dy = e.y - HEART.y;
            const d = Math.hypot(dx, dy) || 1;
            const bounce = e.flurryRemaining > 0 ? 18 : 6;
            e.x = Math.max(14, Math.min(WORLD.width - 14, HEART.x + (dx / d) * (heartRadius + bounce)));
            e.y = Math.max(14, Math.min(WORLD.height - 14, HEART.y + (dy / d) * (heartRadius + bounce)));
            this.spawnLightningBolt([{ x: e.x, y: e.y }, { x: HEART.x, y: HEART.y }], '#ff6b6b');
            this.spawnImpactParticles(HEART.x, HEART.y, '#df2929', 8, 1.35);
            this.checkBossDamageTriggers(e, grid, pendingSpawns);
            if (e.hp <= 0) {
              this.startBossDeath(e);
            } else if (e.flurryRemaining <= 0) {
              this.spawnExplosionEffect(e.x, e.y, 18, 'fire');
              e.dead = true;
            }
          }
          continue;
        }

        // 3) Drain pattern (Magier, Chrono & Phasen-Wanderer): channels energy siphon beams from just outside Heart!
        if (e.drainingHeart) {
          e.isPhased = false;
          // Active DoTs (Burn / Poison) still tick while boss channels siphon!
          if (e.burnTimer > 0 || e.burnPermanent) {
            if (!e.burnPermanent) e.burnTimer = Math.max(0, e.burnTimer - dt);
            const dps = fireDef.burnDps * mods.elementDamageMult * (e.isOiled ? fireDef.oiledBurnMult : 1);
            this.applyDamageToEnemy(e, dps * dt, true, grid, mods, pendingSpawns, 0, 'fire');
            if (e.dead || e.dying) continue;
          }
          if (e.poisonTimer > 0) {
            e.poisonTimer = Math.max(0, e.poisonTimer - dt);
            const pStacks = Math.max(1, e.poisonStacks || 1);
            const pMult = 1 + (pStacks - 1) * 0.55;
            this.applyDamageToEnemy(
              e,
              poisonDef.poisonDps * pMult * mods.elementDamageMult * dt,
              true,
              grid,
              mods,
              pendingSpawns,
              0,
              'poison'
            );
            if (e.dead || e.dying) continue;
          }

          e.drainTimer -= dt;
          if (e.drainTimer <= 0) {
            e.drainTimer = e.drainInterval || 0.9;
            heartDamageTaken += e.heartDamage;
            const recoil = Math.max(8, e.maxHp * 0.14);
            e.hp -= recoil;
            e.hitFlash = 1;
            const beamColor =
              e.bossId === 'chrono' ? '#f2d06b' : e.bossId === 'phasen_wanderer' ? '#38bdf8' : '#818cf8';
            this.spawnLightningBolt([{ x: HEART.x, y: HEART.y }, { x: e.x, y: e.y }], beamColor);
            this.spawnImpactParticles(HEART.x, HEART.y, beamColor, 7, 1.15);
            this.checkBossDamageTriggers(e, grid, pendingSpawns);
            if (e.hp <= 0) {
              this.startBossDeath(e);
            }
          }
          continue;
        }

        // Handle active Boss Telegraph countdown -> execute special ability when timer reaches 0!
        if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          if (e.telegraphTimer <= 0) {
            const action = e.telegraphAction;
            e.telegraphAction = null;

            if (action === 'erase') {
              // Der Radierer: fires forward erase-cone pulse sparing Steel walls!
              const toHX = HEART.x - e.x;
              const toHY = HEART.y - e.y;
              const eraseRes = grid.eraseCone(
                e.x,
                e.y,
                toHX,
                toHY,
                e.eraseRangePx,
                e.eraseHalfAngleRad
              );
              const dLen = Math.hypot(toHX, toHY) || 1;
              const coneCx = e.x + (toHX / dLen) * 26;
              const coneCy = e.y + (toHY / dLen) * 26;
              this.eraseCones.push({
                originX: e.x,
                originY: e.y,
                angle: Math.atan2(toHY, toHX),
                halfAngle: e.eraseHalfAngleRad || 0.68,
                maxRange: e.eraseRangePx || 54,
                life: 0.36,
                maxLife: 0.36,
              });
              for (let p = 0; p < eraseRes.erasedPoints.length; p++) {
                const pt = eraseRes.erasedPoints[p];
                this.spawnImpactParticles(pt.x, pt.y, '#ffffff', 2, 0.9);
              }
              // Always spray crisp white eraser crumbs forward so the pulse reads unmistakably!
              this.spawnImpactParticles(coneCx, coneCy, '#ffffff', 9, 1.25);
              this.spawnImpactParticles(coneCx, coneCy, '#f5a6ba', 5, 1.0);
              this.addShake(2.2);
              this.queueSfx('undo');
            } else if (action === 'chrono') {
              // Chrono-Uhrwerk: emits golden Time-Pulse ring + spawns 2–3 boosted Swarm companions!
              this.healRings.push({
                x: e.x,
                y: e.y,
                maxRadius: 72,
                life: 0.48,
                maxLife: 0.48,
                color: '#f2d06b',
              });
              if (e.chillTimer <= 0) {
                e.speedBoostTimer = e.chronoBoostDuration;
                e.speedBoostMult = e.chronoBoostMult;
              }
              // Boost any existing nearby companions
              this.forEachNearbyEnemy(e.x, e.y, 92, (ally) => {
                if (ally === e || ally.chillTimer > 0) return;
                ally.speedBoostTimer = Math.max(ally.speedBoostTimer, e.chronoBoostDuration);
                ally.speedBoostMult = Math.max(ally.speedBoostMult, 1.45);
              });
              // Spawn 2–3 boosted Swarm companions
              const compCount = e.chronoCompanionCount || 3;
              this.spawnBossMinion(e, 'swarm', compCount, grid, pendingSpawns, {
                speedBoostTimer: e.chronoBoostDuration,
                speedBoostMult: 1.45,
              });
              this.spawnImpactParticles(e.x, e.y, '#f2d06b', 10, 1.3);
              this.spawnImpactParticles(e.x, e.y, '#38bdf8', 6, 1.1);
              this.addShake(1.8);
              this.queueSfx('timeWarp');
            }
          }
        }

        // Der Radierer (eraser): periodic erase-cone timer -> triggers 0.72s telegraph!
        if (e.eraseInterval > 0 && e.telegraphTimer <= 0) {
          e.eraseTimer -= dt;
          if (e.eraseTimer <= 0) {
            e.eraseTimer = e.eraseInterval;
            e.telegraphTimer = e.eraseTelegraphDuration;
            e.telegraphAction = 'erase';
          }
        }

        // Chrono-Uhrwerk (chrono): periodic Time-Pulse timer -> triggers 0.68s telegraph!
        if (e.chronoInterval > 0 && e.telegraphTimer <= 0) {
          e.chronoTimer -= dt;
          if (e.chronoTimer <= 0) {
            e.chronoTimer = e.chronoInterval;
            e.telegraphTimer = e.chronoTelegraphDuration;
            e.telegraphAction = 'chrono';
          }
        }

        // Phasen-Wanderer: telegraphs 0.55s before toggling Ghost <-> Solid every 2.5 seconds!
        if (e.phaseToggleInterval > 0) {
          e.phaseToggleTimer -= dt;
          if (e.phaseToggleTimer <= 0.55 && e.phaseToggleTimer > 0 && e.telegraphTimer <= 0) {
            e.telegraphTimer = 0.55;
            e.telegraphAction = 'phase';
          }
          if (e.phaseToggleTimer <= 0) {
            e.phaseToggleTimer = e.phaseToggleInterval;
            e.isPhased = !e.isPhased;
            e.materializeFlash = 1.0;
            this.spawnImpactParticles(e.x, e.y, e.isPhased ? '#9be6ff' : '#38bdf8', 9, 1.15);

            if (!e.isPhased) {
              const mcx = grid.worldToCellX(e.x);
              const mcy = grid.worldToCellY(e.y);
              if (wallHp[mcy * cols + mcx] > 0) {
                this.resolveWallContact(e, i, mcx, mcy, e.x, e.y, grid, mods, pendingSpawns);
                if (e.dead || e.dying) continue;
              }
            }
          }
        }

        // Schwarm-Mutter: telegraphs briefly before spawning Ghosts & Splitters!
        if (e.minionInterval > 0) {
          e.minionTimer -= dt;
          if (e.minionTimer <= 0.5 && e.minionTimer > 0 && e.telegraphTimer <= 0) {
            e.telegraphTimer = 0.5;
            e.telegraphAction = 'minion';
          }
          if (e.minionTimer <= 0) {
            e.minionTimer = e.minionInterval;
            e.minionToggle = !e.minionToggle;
            this.spawnBossMinion(
              e,
              e.minionToggle ? 'ghost' : 'splitter',
              1,
              grid,
              pendingSpawns
            );
          }
        }

        // Trickster: unpredictable weaving pattern
        if (e.erraticMove) {
          e.erraticTimer -= dt;
          if (e.erraticTimer <= 0) {
            e.erraticTimer = 1.0 + Math.random() * 0.9;
            e.erraticSway = (Math.random() * 2 - 1) * 0.85;
          }
        }
      }

      // --- Ghost / Phasen-Wanderer Ethereal Phase: ignores walls & all floor hazards ---
      if (e.isPhased) {
        const toHeartX = HEART.x - e.x;
        const toHeartY = HEART.y - e.y;
        const toHeartLen = Math.hypot(toHeartX, toHeartY) || 1;
        let steerX = toHeartX / toHeartLen;
        let steerY = toHeartY / toHeartLen;

        if (e.fanTimer > 0) {
          e.fanTimer = Math.max(0, e.fanTimer - dt);
          const fanRatio = SWARM.spawnFanDuration > 0 ? e.fanTimer / SWARM.spawnFanDuration : 0;
          const w = Math.min(1, fanRatio * 1.45) * SWARM.spawnFanStrength;
          steerX = steerX * (1 - w) + e.fanX * w;
          steerY = steerY * (1 - w) + e.fanY * w;
          const sLen = Math.hypot(steerX, steerY) || 1;
          steerX /= sLen;
          steerY /= sLen;
        }

        e.driftPhase += dt * e.driftFreq;
        const wiggle = Math.sin(e.driftPhase) * (e.isBoss ? 0.12 : wiggleStrength * 0.9);
        let moveX = steerX - steerY * wiggle;
        let moveY = steerY + steerX * wiggle;
        const mLen = Math.hypot(moveX, moveY) || 1;
        moveX /= mLen;
        moveY /= mLen;

        const step = e.speed * dt;
        e.x = Math.max(4, Math.min(WORLD.width - 4, e.x + moveX * step));
        e.y = Math.max(4, Math.min(WORLD.height - 4, e.y + moveY * step));

        // Regular Ghosts materialize below y = 50% (Phasen-Wanderer uses its 2.5s timer!)
        if (e.isGhost && e.y >= materializeY) {
          e.isPhased = false;
          e.materializeFlash = 1.0;
          this.spawnImpactParticles(e.x, e.y, '#c9f3ff', 6, 1.05);

          const mcx = grid.worldToCellX(e.x);
          const mcy = grid.worldToCellY(e.y);
          if (wallHp[mcy * cols + mcx] > 0) {
            this.resolveWallContact(e, i, mcx, mcy, e.x, e.y, grid, mods, pendingSpawns);
          }
        }

        // Check Heart collision even if phased (Phasen-Wanderer enters Siphon Drain!)
        if (e.isBoss) {
          const hitDist =
            heartRadius + e.size * 0.45 + (e.heartPattern === 'drain' ? 18 : 0);
          const hdx = e.x - HEART.x;
          const hdy = e.y - HEART.y;
          if (hdx * hdx + hdy * hdy <= hitDist * hitDist) {
            if (e.heartPattern === 'drain') {
              e.isPhased = false;
              e.drainingHeart = true;
              e.drainTimer = 0.12;
            } else {
              const ratio = Math.max(0.15, e.hp / Math.max(1, e.maxHp));
              heartDamageTaken += Math.max(2, Math.ceil(ratio * e.heartDamage));
              this.spawnImpactParticles(e.x, e.y, '#df2929', 14, 1.4);
              this.spawnExplosionEffect(e.x, e.y, 22, 'fire');
              e.dead = true;
            }
          }
        }
        continue;
      }

      const cx = grid.worldToCellX(e.x);
      const cy = grid.worldToCellY(e.y);
      const idx = cy * cols + cx;

      // Immediate wall impact if standing inside a solid wall cell
      if (wallHp[idx] > 0) {
        if (
          e.canJumpWall &&
          !e.hasJumped &&
          this.trySpringerJump(e, HEART.x - e.x, HEART.y - e.y, grid, heartRadius)
        ) {
          continue;
        }
        this.resolveWallContact(e, i, cx, cy, e.x, e.y, grid, mods, pendingSpawns);
        continue;
      }

      // --- Floor Surfaces, Element Statuses & Synergy Chain Reactions ---
      // Katalysator: Acid immediately strips Schild-Träger's element immunity shield!
      let surfaceSpeedMult = 1.0;
      const surf = surfaceType[idx];
      if (
        e.elementImmune &&
        mods.hasKatalysator &&
        (surf === SURFACE_IDS.ACID || surf === SURFACE_IDS.ACID_PUDDLE)
      ) {
        this.breakShield(e);
        e.corroded = true;
        e.acidStacks = 1;
        e.acidFlash = 1.0;
        this.spawnImpactParticles(e.x, e.y, '#82ff59', 8, 1.35);
      } else if (
        e.elementImmune &&
        !e.shieldBroken &&
        ((surf !== SURFACE_IDS.NONE && surf !== SURFACE_IDS.OIL && surf !== SURFACE_IDS.GRAVITY) ||
          grid.hasAdjacentChargedSteel(cx, cy) ||
          grid.hasAdjacentHeatedSteel(cx, cy))
      ) {
        // Any non-Katalysator elemental hazard chips away 1 of the Schild-Träger's 3 shield charges!
        this.absorbShieldElementHit(e);
      }

      // Gravity Black-Hole suction with mandatory max-hold release & immunity cooldown
      // (strong visible pull into traps, guaranteed release so enemies NEVER get stuck forever!)
      let gravPullX = 0;
      let gravPullY = 0;
      const effGravRadius = gravityDef.pullRadius * (mods.hasSetStorm ? 1.15 : 1);
      if (!e.elementImmune && e.gravityImmuneTimer <= 0 && grid.gravityCellCount > 0) {
        const gPull = grid.findGravityPull(e.x, e.y, effGravRadius);
        if (gPull) {
          e.gravityPullTimer += dt;
          if (e.gravityPullTimer >= (gravityDef.maxPullDuration || 1.4)) {
            // Mandatory release: grant gravity immunity + brief forward impulse toward Heart!
            e.gravityPullTimer = 0;
            e.gravityImmuneTimer = gravityDef.releaseImmuneDuration || 1.75;
            e.gravityReleaseBoostTimer = 0.28;
            this.spawnImpactParticles(e.x, e.y, '#ff7eb6', 3, 0.75);
          } else {
            e.inGravityField = true;
            surfaceSpeedMult *= gravityDef.slowFactor;
            if (e.isCharger) {
              e.chargeRatio = Math.max(0, e.chargeRatio - dt * 1.8);
            }
            // Strong suction outside the core; smoothly tapers near center (dist <= 3 px)
            // so enemies pull tightly onto the line and slide along without freezing!
            if (gPull.dist > 3) {
              const falloff = 1 - gPull.dist / effGravRadius;
              const centerTaper = Math.min(1, (gPull.dist - 3) / 6);
              const basePull = (gravityDef.pullStrength || 2.25) * (0.75 + falloff * 0.85);
              const pullWeight = basePull * centerTaper * (e.isBoss ? 0.45 : 1.0);
              gravPullX = (gPull.dx / gPull.dist) * pullWeight;
              gravPullY = (gPull.dy / gPull.dist) * pullWeight;
            }
            if (e.gravityWearCooldown <= 0) {
              grid.wearSurfaceCell(gPull.cx, gPull.cy, SURFACE_IDS.GRAVITY, 0.45);
              e.gravityWearCooldown = 0.38;
            }
          }
        } else if (e.gravityPullTimer > 0) {
          e.gravityPullTimer = Math.max(0, e.gravityPullTimer - dt * 1.2);
        }
      } else if (e.gravityPullTimer > 0) {
        e.gravityPullTimer = Math.max(0, e.gravityPullTimer - dt * 1.2);
      }

      // Brief forward exit impulse right after Gravity releases an enemy
      if (e.gravityReleaseBoostTimer > 0) {
        surfaceSpeedMult *= 1.24;
      }

      if (!e.elementImmune) {
        const isBurning = e.burnTimer > 0 || e.burnPermanent;
        const maxStacks = mods.hasDoppelDestillat ? 3 : 1;
        const durMult = mods.hasZeitlupe ? 1.25 : 1.0;
        const fireDurMult = durMult * (mods.hasSetInferno ? 1.2 : 1.0);
        const iceDurMult = durMult * (mods.hasSetStorm ? 1.2 : 1.0);

        // Boss Card Zeitlupe: first 2s after entering ANY element stroke adds extra slow!
        if (mods.hasZeitlupe && surf !== SURFACE_IDS.NONE && !e.zeitlupeTriggered) {
          e.zeitlupeTriggered = true;
          e.zeitlupeSlowTimer = 2.0;
        }

        if (surf === SURFACE_IDS.OIL) {
          // Öl: slows strongly (even slower with Öl-Sumpf / Teer-Seuche), marks enemy permanently as oiled
          e.isOiled = true;
          surfaceSpeedMult *= mods.hasOelSumpf ? oilDef.slowFactor * 0.72 : oilDef.slowFactor;
          // Synergy Teer-Seuche (Gift + Öl): poisoned foes on Oil crawl twice as slow & shed toxic spores!
          if (mods.hasTeerSeuche && e.poisonTimer > 0) {
            surfaceSpeedMult *= 0.55;
            if (e.tarSporeCooldown <= 0) {
              e.tarSporeCooldown = 0.38;
              this.spawnImpactParticles(e.x, e.y, '#b854f0', 4, 0.75);
              this.forEachNearbyEnemy(e.x, e.y, 32, (other) => {
                if (other === e || other.elementImmune) return;
                other.hasBeenPoisoned = true;
                other.poisonTimer = Math.max(other.poisonTimer, poisonDef.poisonDuration * durMult);
                other.poisonStacks = Math.min(maxStacks, Math.max(1, other.poisonStacks || 1));
                other.poisonSpreadCooldown = poisonDef.spreadInterval;
              });
            }
          }
          if (e.oilWearCooldown <= 0) {
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.OIL, 1);
            e.oilWearCooldown = 0.24;
          }
          // Synergy Öl + Feuer (Inferno): burning enemy on Oil ignites whole Oil trail!
          if (isBurning) {
            if (grid.igniteOilAt(cx, cy, (mods.hasNapalm ? 2 : 1) * fireDurMult)) {
              this.spawnPopup(e.x, e.y - 10, 'fx.inferno', '#ff941a');
            }
          }
        } else if (surf === SURFACE_IDS.ICE) {
          // Symmetric Thermoschock: Frost hitting a burning enemy triggers instant steam explosion!
          if (mods.hasThermoschock && isBurning) {
            e.burnTimer = 0;
            e.burnPermanent = false;
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.ICE, 1);
            this.triggerThermoShock(e.x, e.y, grid, mods, pendingSpawns, 0);
            if (e.dead || e.dying) continue;
          }
          // Frost: strong slow (~52 %) + Brittle (+35 % wall/steel/explosion dmg); interrupts Charger, Chrono & Phaser!
          e.chillTimer = Math.max(e.chillTimer, iceDef.chillDuration * iceDurMult);
          if (e.speedBoostTimer > 0) e.speedBoostTimer = 0;
          if (e.isCharger) e.chargeRatio = 0;
          if (e.phaserCharging) {
            e.phaserCharging = false;
            e.phaserChargeTimer = 0;
          }
          if (e.iceWearCooldown <= 0) {
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.ICE, 1);
            e.iceWearCooldown = 0.24;
          }
          if (e.sparkCooldown <= 0) {
            this.spawnImpactParticles(e.x, e.y, '#9be7ff', 2, 0.5);
            e.sparkCooldown = 0.25;
          }
        } else if (surf === SURFACE_IDS.FIRE) {
          // Synergy Thermoschock: Fire hitting chilled enemy triggers instant steam explosion!
          if (mods.hasThermoschock && e.chillTimer > 0) {
            e.chillTimer = 0;
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.FIRE, 1);
            this.triggerThermoShock(e.x, e.y, grid, mods, pendingSpawns, 0);
            if (e.dead || e.dying) continue;
          }
          // Feuer: fragile line, ignites enemy for limited duration (+25% Zeitlupe, +20% Inferno-Set!)
          e.burnTimer = Math.max(e.burnTimer, fireDef.burnDuration * fireDurMult);
          if (e.fireWearCooldown <= 0) {
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.FIRE, 1);
            e.fireWearCooldown = 0.16;
          }
          // Synergy Öl + Feuer (Feuerstoß): oiled enemy in Fire triggers small flame burst!
          if (e.isOiled && e.fireburstCooldown <= 0) {
            e.fireburstCooldown = 0.6;
            this.triggerFireburst(e.x, e.y, grid, mods, pendingSpawns, 0);
            if (e.dead || e.dying) continue;
          }
          if (e.sparkCooldown <= 0) {
            this.spawnImpactParticles(e.x, e.y, '#ff7b1c', 2, 0.7);
            e.sparkCooldown = 0.18;
          }
        } else if (surf === SURFACE_IDS.BURNING_OIL) {
          // Synergy Thermoschock on burning oil too
          if (mods.hasThermoschock && e.chillTimer > 0) {
            e.chillTimer = 0;
            this.triggerThermoShock(e.x, e.y, grid, mods, pendingSpawns, 0);
            if (e.dead || e.dying) continue;
          }
          // Inferno: enemies ignited by burning oil burn permanently until death!
          e.burnPermanent = true;
          e.burnTimer = Math.max(e.burnTimer, fireDef.burnDuration * durMult);
          e.isOiled = true;
          surfaceSpeedMult *= 0.72;
          this.applyDamageToEnemy(
            e,
            oilDef.burnDps * mods.elementDamageMult * dt,
            true,
            grid,
            mods,
            pendingSpawns,
            0,
            'fire'
          );
          if (e.dead || e.dying) continue;
        } else if (surf === SURFACE_IDS.ACID) {
          // Walkable Säure line: deals NO direct damage — strictly corrodes/weakens enemies
          e.corroded = true;
          e.acidFlash = 0.7;
          if (e.acidWearCooldown <= 0) {
            e.acidStacks = Math.min(maxStacks, (e.acidStacks || 0) + 1);
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.ACID, 1);
            e.acidWearCooldown = 0.22;
          }
          if (e.burnTimer > 0 || e.burnPermanent) {
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.ACID, 99);
            this.triggerAcidBlast(e.x, e.y, grid, mods, pendingSpawns, 0);
            if (e.dead || e.dying) continue;
          } else if (e.sparkCooldown <= 0) {
            this.spawnImpactParticles(e.x, e.y, '#62eb46', 2, 0.55);
            e.sparkCooldown = 0.22;
          }
        } else if (surf === SURFACE_IDS.POISON) {
          // Walkable Gift line: poisons enemy (stacks up to 3x with Doppel-Destillat, +25% dur with Zeitlupe!)
          e.poisonTimer = Math.max(e.poisonTimer, poisonDef.poisonDuration * durMult);
          e.hasBeenPoisoned = true;
          if (e.poisonWearCooldown <= 0) {
            e.poisonStacks = Math.min(maxStacks, (e.poisonStacks || 0) + 1);
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.POISON, 1);
            e.poisonWearCooldown = 0.22;
          }
          if (e.sparkCooldown <= 0) {
            this.spawnImpactParticles(e.x, e.y, '#c46bff', 2, 0.55);
            e.sparkCooldown = 0.22;
          }
        } else if (surf === SURFACE_IDS.ACID_PUDDLE) {
          // Säure-Pfütze: corrodes further enemies + stacked acid DoT
          e.corroded = true;
          e.acidStacks = Math.max(1, e.acidStacks || 1);
          e.acidFlash = 0.5;
          // Synergy Feuer + Säure (Säure-Verpuffung): burning enemy in Acid Puddle explodes it!
          if (e.burnTimer > 0 || e.burnPermanent) {
            grid.consumeAcidPuddleCluster(cx, cy, 4);
            this.triggerAcidBlast(e.x, e.y, grid, mods, pendingSpawns, 0);
            if (e.dead) continue;
          } else {
            const stackMult = 1 + Math.max(0, e.acidStacks - 1) * 0.55;
            this.applyDamageToEnemy(
              e,
              acidDef.puddleDps * stackMult * mods.elementDamageMult * dt,
              true,
              grid,
              mods,
              pendingSpawns,
              0,
              'acid'
            );
            if (e.dead) continue;
            if (e.sparkCooldown <= 0) {
              this.spawnImpactParticles(e.x, e.y, '#62eb46', 2, 0.55);
              e.sparkCooldown = 0.22;
            }
          }
        } else if (surf === SURFACE_IDS.LIGHTNING) {
          // Blitz: shocks enemy (2x faster with Überladung!), triggers Chain Lightning
          if (e.shockCooldown <= 0) {
            e.shockCooldown = mods.hasUeberladung ? 0.14 : 0.28;
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.LIGHTNING, 1);
            this.triggerChainLightning(e, i, grid, mods, pendingSpawns);
            if (e.dead) continue;
          }
        }

        // Ongoing Chill slow (Frost lasts ~2.6s after leaving Ice strip)
        if (e.chillTimer > 0) {
          surfaceSpeedMult *= iceDef.slowFactor;
        }

        // Synergy Stahlmauer + Blitz (Elektrozaun): enemies walking along charged steel take lightning damage!
        if (grid.hasAdjacentChargedSteel(cx, cy)) {
          const fenceMult = e.corroded ? boltDef.corrosionMult : 1;
          const killedByFence = this.applyDamageToEnemy(
            e,
            steelDef.electroDps * mods.elementDamageMult * fenceMult * dt,
            true,
            grid,
            mods,
            pendingSpawns,
            0,
            'lightning'
          );
          if (killedByFence) {
            this.queueSfx('lightningKill');
          }
          if (e.dead) continue;

          // Duo Hochspannung: Electro-Fence briefly stuns enemies on contact!
          if (mods.hasHighVoltage && e.stunImmuneTimer <= 0) {
            e.stunTimer = steelDef.electroStunDuration;
            e.stunImmuneTimer = 1.15;
            this.spawnImpactParticles(e.x, e.y, '#ffe74c', 4, 0.9);
          } else if (e.sparkCooldown <= 0) {
            this.spawnImpactParticles(e.x, e.y, '#59e5ff', 2, 0.8);
            e.sparkCooldown = 0.18;
          }
        }

        // Synergy Stahlmauer + Feuer (Glüh-Barriere): red-hot steel ignites & sears touching enemies!
        if (grid.hasAdjacentHeatedSteel(cx, cy)) {
          if (mods.hasThermoschock && e.chillTimer > 0) {
            e.chillTimer = 0;
            this.triggerThermoShock(e.x, e.y, grid, mods, pendingSpawns, 0);
            if (e.dead || e.dying) continue;
          }
          e.burnTimer = Math.max(e.burnTimer, fireDef.burnDuration * fireDurMult);
          this.applyDamageToEnemy(
            e,
            (steelDef.heatedDps || 3.6) * mods.elementDamageMult * dt,
            true,
            grid,
            mods,
            pendingSpawns,
            0,
            'fire'
          );
          if (e.dead || e.dying) continue;
          if (e.sparkCooldown <= 0) {
            this.spawnImpactParticles(e.x, e.y, '#ff7b1c', 2, 0.75);
            e.sparkCooldown = 0.2;
          }
        }

        // Ongoing Burn DoT (permanent if ignited by Inferno!)
        if (e.burnTimer > 0 || e.burnPermanent) {
          if (!e.burnPermanent) {
            e.burnTimer = Math.max(0, e.burnTimer - dt);
          }
          const dps =
            fireDef.burnDps *
            mods.elementDamageMult *
            (e.isOiled ? fireDef.oiledBurnMult : 1);
          this.applyDamageToEnemy(e, dps * dt, true, grid, mods, pendingSpawns, 0, 'fire');
          if (e.dead) continue;

          if (e.sparkCooldown <= 0) {
            this.spawnImpactParticles(e.x, e.y, '#ff9c24', 1, 0.5);
            e.sparkCooldown = 0.26;
          }
        }

        // Ongoing Poison DoT (stacks up to 3x with Doppel-Destillat!) + purple mist contagion
        if (e.poisonTimer > 0) {
          e.poisonTimer = Math.max(0, e.poisonTimer - dt);
          e.poisonSpreadCooldown -= dt;
          if (e.poisonSpreadCooldown <= 0) {
            e.poisonSpreadCooldown = poisonDef.spreadInterval;
            this.spreadPoisonFrom(e, mods.hasSetAlchemy ? 1.25 : 1);
          }
          const pStacks = Math.max(1, e.poisonStacks || 1);
          const pStackMult = 1 + (pStacks - 1) * 0.55;
          this.applyDamageToEnemy(
            e,
            poisonDef.poisonDps * pStackMult * mods.elementDamageMult * dt,
            true,
            grid,
            mods,
            pendingSpawns,
            0,
            'poison'
          );
          if (e.dead) continue;

          if (e.sparkCooldown <= 0) {
            this.spawnImpactParticles(e.x, e.y, '#b961f0', 1, 0.4);
            e.sparkCooldown = 0.24;
          }
        }
      }

      // Phasen-Springer 0.8s charge-up in front of a thin wall (interrupted by Frost!)
      if (e.phaserCharging) {
        if (e.chillTimer > 0) {
          e.phaserCharging = false;
          e.phaserChargeTimer = 0;
          this.spawnImpactParticles(e.x, e.y, '#9be7ff', 5, 1.0);
        } else {
          e.phaserChargeTimer -= dt;
          if (e.phaserChargeTimer <= 0) {
            e.phaserCharging = false;
            e.hasPhasedJump = true;
            this.trySpringerJump(
              e,
              e.phaserDirX,
              e.phaserDirY,
              grid,
              heartRadius,
              e.phaserMaxJumpPx
            );
          }
          continue;
        }
      }

      // Sturm-Läufer (charger): builds momentum on open ground + emits small pixel dust puffs!
      if (e.isCharger) {
        if (e.chillTimer > 0 || e.chewTimer > 0) {
          e.chargeRatio = 0;
        } else if (!e.inGravityField) {
          e.chargeRatio = Math.min(1, e.chargeRatio + e.chargeRampRate * dt);
        }
        if (e.chargeRatio > 0.35) {
          e.dustTimer -= dt;
          if (e.dustTimer <= 0) {
            e.dustTimer = 0.14;
            this.particles.push({
              x: e.x + (Math.random() - 0.5) * 6,
              y: e.y + 4,
              vx: (Math.random() - 0.5) * 14,
              vy: -10 - Math.random() * 8,
              gravity: 0,
              life: 0.22,
              maxLife: 0.22,
              size: 2,
              color: '#879978',
            });
          }
        }
      }

      // Stunned by Hochspannung Electro-Fence: holds enemy in place briefly
      if (e.stunTimer > 0) {
        continue;
      }

      const fx = flowX[idx];
      const fy = flowY[idx];
      const wantsBreach = flowTargetsWall[idx] === 1;

      const toHeartX = HEART.x - e.x;
      const toHeartY = HEART.y - e.y;
      const toHeartLen = Math.hypot(toHeartX, toHeartY) || 1;
      const hx = toHeartX / toHeartLen;
      const hy = toHeartY / toHeartLen;

      const fw = e.forceFlowTimer > 0 ? 1.0 : e.flowWeight;
      const dw = 1 - fw;
      let steerX = fx * fw + hx * dw;
      let steerY = fy * fw + hy * dw;
      const baseLen = Math.hypot(steerX, steerY) || 1;
      steerX /= baseLen;
      steerY /= baseLen;

      if (e.fanTimer > 0) {
        e.fanTimer = Math.max(0, e.fanTimer - dt);
        const fanRatio = SWARM.spawnFanDuration > 0 ? e.fanTimer / SWARM.spawnFanDuration : 0;
        const w = Math.min(1, fanRatio * 1.45) * SWARM.spawnFanStrength;
        steerX = steerX * (1 - w) + e.fanX * w;
        steerY = steerY * (1 - w) + e.fanY * w;
        const steerLen = Math.hypot(steerX, steerY) || 1;
        steerX /= steerLen;
        steerY /= steerLen;
      }

      e.driftPhase += dt * e.driftFreq;
      let lateralOffset = 0;
      if (e.forceFlowTimer > 0) {
        lateralOffset = 0;
      } else if (e.zigzagAmp > 0) {
        // Schwarm-Mutter visible zigzag weave
        lateralOffset = Math.sin(e.bossPhase * e.zigzagFreq) * e.zigzagAmp;
      } else if (e.erraticMove) {
        // Trickster unpredictable feinting sway
        lateralOffset = e.erraticSway;
      } else {
        const localWiggle = e.gapHunter ? 0.015 : e.isBoss ? 0.04 : wiggleStrength;
        lateralOffset = Math.sin(e.driftPhase) * localWiggle;
      }
      const wigX = -steerY * lateralOffset;
      const wigY = steerX * lateralOffset;

      let sepX = 0;
      let sepY = 0;
      const localSepScale =
        e.gapHunter || e.forceFlowTimer > 0
          ? 0
          : e.isBoss
            ? 0.04
            : wantsBreach
              ? sepStrength * 0.45
              : sepStrength;

      if (localSepScale > 0 && sepRadius > 0) {
        const bx = Math.max(0, Math.min(SEP_COLS - 1, (e.x / SEP_CELL_SIZE) | 0));
        const by = Math.max(0, Math.min(SEP_ROWS - 1, (e.y / SEP_CELL_SIZE) | 0));
        const minBx = bx > 0 ? bx - 1 : 0;
        const maxBx = bx < SEP_COLS - 1 ? bx + 1 : SEP_COLS - 1;
        const minBy = by > 0 ? by - 1 : 0;
        const maxBy = by < SEP_ROWS - 1 ? by + 1 : SEP_ROWS - 1;

        for (let ny = minBy; ny <= maxBy; ny++) {
          const rowOff = ny * SEP_COLS;
          for (let nx = minBx; nx <= maxBx; nx++) {
            let j = sepHeads[rowOff + nx];
            while (j !== -1) {
              if (j !== i) {
                const other = enemies[j];
                if (!other.dead) {
                  const dx = e.x - other.x;
                  const dy = e.y - other.y;
                  const dSq = dx * dx + dy * dy;
                  if (dSq > 0.0001 && dSq < sepRadiusSq) {
                    const d = Math.sqrt(dSq);
                    const push = 1 - d / sepRadius;
                    sepX += (dx / d) * push;
                    sepY += (dy / d) * push;
                  }
                }
              }
              j = sepNext[j];
            }
          }
        }

        const sepMag = Math.hypot(sepX, sepY);
        if (sepMag > 1) {
          sepX /= sepMag;
          sepY /= sepMag;
        }
      }

      let moveX = steerX + wigX + sepX * localSepScale + gravPullX;
      let moveY = steerY + wigY + sepY * localSepScale + gravPullY;
      // Ensure forward progress toward the Heart/flow is never canceled to 0 inside Gravity!
      if (e.inGravityField) {
        const forwardDot = moveX * steerX + moveY * steerY;
        const minForward = 0.32;
        if (forwardDot < minForward) {
          const boost = minForward - forwardDot;
          moveX += steerX * boost;
          moveY += steerY * boost;
        }
      }
      const moveLen = Math.hypot(moveX, moveY) || 1;
      moveX /= moveLen;
      moveY /= moveLen;

      const chewFactor = e.chewTimer > 0 ? 0.2 : 1.0;
      const chargeSpeedMult = e.isCharger ? 1 + e.chargeRatio * (e.chargeMaxMult - 1) : 1.0;
      const chronoBoost = e.speedBoostTimer > 0 ? e.speedBoostMult || 1.45 : 1.0;
      const zeitlupeSlow = e.zeitlupeSlowTimer > 0 ? 0.70 : 1.0;
      const step =
        e.speed * surfaceSpeedMult * chargeSpeedMult * chronoBoost * zeitlupeSlow * chewFactor * dt;
      const nx = Math.max(4, Math.min(WORLD.width - 4, e.x + moveX * step));
      const ny = Math.max(4, Math.min(WORLD.height - 4, e.y + moveY * step));
      const ncx = grid.worldToCellX(nx);
      const ncy = grid.worldToCellY(ny);
      const nIdx = ncy * cols + ncx;

      if (wallHp[nIdx] > 0) {
        if (
          e.canJumpWall &&
          !e.hasJumped &&
          this.trySpringerJump(e, moveX, moveY, grid, heartRadius)
        ) {
          continue;
        }
        if (e.isPhaser && !e.hasPhasedJump && this.tryStartPhaserCharge(e, moveX, moveY, grid)) {
          continue;
        }
        const hitSteel = grid.wallType[nIdx] === WALL_TYPES.steel.id;
        // Assassine (gapHunter) strictly respects flow-field gaps instead of chewing walls!
        const forceBreach = wantsBreach || (e.isBoss && !e.gapHunter);
        if (!hitSteel && forceBreach) {
          this.resolveWallContact(e, i, ncx, ncy, nx, ny, grid, mods, pendingSpawns);
          if (e.dead) continue;
        } else {
          const slideXOpen = wallHp[cy * cols + ncx] <= 0 && ncx !== cx;
          const slideYOpen = wallHp[ncy * cols + cx] <= 0 && ncy !== cy;
          const alignedWithFlow = moveX * fx + moveY * fy > (e.gapHunter ? 0.1 : 0.35);

          if (hitSteel || (e.gapHunter && !wantsBreach)) {
            if (slideXOpen) {
              e.x = nx;
            } else if (slideYOpen) {
              e.y = ny;
            } else {
              const fxStep = Math.max(4, Math.min(WORLD.width - 4, e.x + fx * step));
              const fyStep = Math.max(4, Math.min(WORLD.height - 4, e.y + fy * step));
              if (wallHp[grid.worldToCellY(fyStep) * cols + grid.worldToCellX(fxStep)] <= 0) {
                e.x = fxStep;
                e.y = fyStep;
                e.forceFlowTimer = Math.max(e.forceFlowTimer, 0.9);
              } else if (wallHp[cy * cols + grid.worldToCellX(fxStep)] <= 0) {
                e.x = fxStep;
                e.forceFlowTimer = Math.max(e.forceFlowTimer, 0.9);
              } else if (wallHp[grid.worldToCellY(fyStep) * cols + cx] <= 0) {
                e.y = fyStep;
                e.forceFlowTimer = Math.max(e.forceFlowTimer, 0.9);
              } else if (!hitSteel || e.explosionRadius > 0) {
                this.resolveWallContact(e, i, ncx, ncy, nx, ny, grid, mods, pendingSpawns);
                if (e.dead) continue;
              } else {
                // Steel pocket escape: follow lowest-dist open neighbor or chew nearby normal wall
                this.tryEscapeWallPocket(e, i, cx, cy, step, grid, mods, pendingSpawns);
                if (e.dead) continue;
              }
            }
          } else if (alignedWithFlow && slideXOpen && (nx - e.x) * fx > 0) {
            e.x = nx;
          } else if (alignedWithFlow && slideYOpen && (ny - e.y) * fy > 0) {
            e.y = ny;
          } else {
            this.resolveWallContact(e, i, ncx, ncy, nx, ny, grid, mods, pendingSpawns);
            if (e.dead) continue;
          }
        }
      } else {
        const probeDist = Math.max(2.5, e.size * 0.45);
        const probeX = Math.max(2, Math.min(WORLD.width - 2, nx + moveX * probeDist));
        const probeY = Math.max(2, Math.min(WORLD.height - 2, ny + moveY * probeDist));
        const pcx = grid.worldToCellX(probeX);
        const pcy = grid.worldToCellY(probeY);
        const pIdx = pcy * cols + pcx;
        const bossProbeBreach = e.isBoss && !e.gapHunter;

        if (
          (wantsBreach ||
            bossProbeBreach ||
            e.explosionRadius > 0 ||
            (e.canJumpWall && !e.hasJumped) ||
            (e.isPhaser && !e.hasPhasedJump)) &&
          wallHp[pIdx] > 0
        ) {
          if (
            e.canJumpWall &&
            !e.hasJumped &&
            this.trySpringerJump(e, moveX, moveY, grid, heartRadius)
          ) {
            continue;
          }
          if (e.isPhaser && !e.hasPhasedJump && this.tryStartPhaserCharge(e, moveX, moveY, grid)) {
            continue;
          }
          const probeSteel = grid.wallType[pIdx] === WALL_TYPES.steel.id;
          if (!probeSteel && (wantsBreach || bossProbeBreach || e.explosionRadius > 0)) {
            this.resolveWallContact(e, i, pcx, pcy, probeX, probeY, grid, mods, pendingSpawns);
            if (e.dead) continue;
          } else {
            e.x = nx;
            e.y = ny;
          }
        } else {
          e.x = nx;
          e.y = ny;
        }
      }

      // Anti-stuck progress monitor & softlock failsafe (never blocks tanks actively chewing walls!)
      if (e.chewTimer > 0 || e.gnawingHeart || e.drainingHeart || e.flurryRemaining > 0) {
        e.stuckTimer = 0;
        e.stuckAnchorX = e.x;
        e.stuckAnchorY = e.y;
      } else {
        const movedFromAnchor = Math.hypot(e.x - e.stuckAnchorX, e.y - e.stuckAnchorY);
        if (movedFromAnchor >= 10) {
          e.stuckTimer = 0;
          e.stuckAnchorX = e.x;
          e.stuckAnchorY = e.y;
        } else {
          e.stuckTimer += dt;
          if (e.stuckTimer >= ENEMY_BALANCE.stuckUnstickTime && e.forceFlowTimer <= 0) {
            e.forceFlowTimer = 2.0;
          }
          // Boss unstick breach after 14s so slow/stun locks never silently delete a healthy Boss!
          if (
            e.isBoss &&
            e.stuckTimer >= (ENEMY_BALANCE.stuckBossUnstickTime || 14.0) &&
            e.stuckTimer < ENEMY_BALANCE.stuckBossFailsafeTime
          ) {
            const bcx = grid.worldToCellX(e.x);
            const bcy = grid.worldToCellY(e.y);
            const res = grid.explodeWallRadius(bcx, bcy, 2.4, 999);
            if (res.cellsDestroyed > 0) {
              this.spawnImpactParticles(e.x, e.y, '#ffe852', 8, 1.2);
              e.stuckTimer = 0;
              e.stuckAnchorX = e.x;
              e.stuckAnchorY = e.y;
              e.forceFlowTimer = 2.5;
            }
          }
          const failsafeLimit = e.isBoss
            ? ENEMY_BALANCE.stuckBossFailsafeTime
            : ENEMY_BALANCE.stuckFailsafeTime;
          if (e.stuckTimer >= failsafeLimit) {
            // Truly trapped beyond failsafe limit: cleanly dissolve so wave can never softlock
            this.spawnImpactParticles(e.x, e.y, '#384830', 5, 0.85);
            e.dead = true;
            continue;
          }
        }
      }

      // Check collision with Heart (4 distinct Boss heart patterns: gnaw, flurry, drain, brood_crash!)
      const extraRange = e.isBoss && e.heartPattern === 'drain' ? 18 : 0;
      const hitDist = heartRadius + e.size * 0.45 + extraRange;
      const hdx = e.x - HEART.x;
      const hdy = e.y - HEART.y;
      if (hdx * hdx + hdy * hdy <= hitDist * hitDist) {
        if (e.isBoss && e.heartPattern === 'gnaw') {
          e.gnawingHeart = true;
          e.gnawTimer = 0.05; // Immediate first bite, then every ~0.95s
        } else if (e.isBoss && e.heartPattern === 'flurry') {
          e.flurryRemaining = e.flurryStrikes || 3;
          e.flurryTimer = 0.04;
        } else if (e.isBoss && e.heartPattern === 'drain') {
          e.drainingHeart = true;
          e.drainTimer = 0.12;
        } else if (e.isBoss && e.heartPattern === 'brood_crash') {
          const ratio = Math.max(0.2, e.hp / Math.max(1, e.maxHp));
          const bossDmg = Math.max(3, Math.ceil(ratio * e.heartDamage));
          heartDamageTaken += bossDmg;
          this.spawnImpactParticles(e.x, e.y, '#df2929', 14, 1.45);
          this.spawnExplosionEffect(e.x, e.y, 24, 'fire');
          // Burst into 4–5 mini-minions orbiting slightly outside the Heart!
          const bCount = e.broodCount || 4;
          const bType = e.broodType || 'swarm';
          const bDef = ENEMY_TYPES[bType] || ENEMY_TYPES.swarm;
          for (let k = 0; k < bCount; k++) {
            const ang = -Math.PI * 0.88 + (k / Math.max(1, bCount - 1)) * Math.PI * 0.76;
            const bx = Math.max(10, Math.min(WORLD.width - 10, HEART.x + Math.cos(ang) * (heartRadius + 24)));
            const by = Math.max(10, Math.min(WORLD.height - 10, HEART.y + Math.sin(ang) * (heartRadius + 24)));
            pendingSpawns.push(
              this.createEnemyObject({
                type: bDef.id,
                x: bx,
                y: by,
                speed: this.waveEnemySpeed * bDef.speedMult,
                hp: 1,
                maxHp: 1,
                wallDamage: bDef.wallDamage * this.waveWallDamageScale,
                heartDamage: bDef.heartDamage,
                size: bDef.size,
                flowWeight: 0.85,
                chewCooldown: 0,
                breachSplash: 0,
                explosionRadius: 0,
                hitFlash: 0.5,
                fanX: Math.cos(ang),
                fanY: Math.sin(ang),
                fanTimer: 0.25,
              })
            );
          }
          e.dead = true;
        } else if (e.isBoss) {
          const ratio = Math.max(0.15, e.hp / Math.max(1, e.maxHp));
          const bossDmg = Math.max(2, Math.ceil(ratio * e.heartDamage));
          heartDamageTaken += bossDmg;
          this.spawnImpactParticles(e.x, e.y, '#df2929', 14, 1.4);
          this.spawnExplosionEffect(e.x, e.y, 22, 'fire');
          e.dead = true;
        } else {
          heartDamageTaken += e.heartDamage;
          this.spawnImpactParticles(e.x, e.y, '#df2929', 5, 1);
          if (e.explosionRadius > 0) {
            this.spawnExplosionEffect(e.x, e.y, 12, 'fire');
          }
          e.dead = true;
        }
      }
    }

    // Append newly split Swarm children before compacting dead enemies
    for (let i = 0; i < pendingSpawns.length; i++) {
      enemies.push(pendingSpawns[i]);
    }

    // Compact dead enemies in a single O(N) pass
    let write = 0;
    for (let i = 0; i < enemies.length; i++) {
      if (!enemies[i].dead) {
        enemies[write++] = enemies[i];
      }
    }
    enemies.length = write;

    this.updateParticles(dt);
    this.updateExplosions(dt);
    this.updateLightningBolts(dt);
    this.updateHealRings(dt);
    this.updateEraseCones(dt);
    this.updateFloatingPopups(dt);

    const waveCleared = enemies.length === 0 && this.spawnQueue.length === 0;
    return {
      heartDamageTaken,
      heartShieldStrip,
      waveCleared,
      bossSlainByCombat: this.bossSlainByCombat,
    };
  }

  updateGameOverAmbient(dt) {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      e.driftPhase += dt * 2.2;
      const dx = HEART.x - e.x;
      const dy = HEART.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist > 26) {
        e.x += (dx / dist) * e.speed * 0.45 * dt;
        e.y += (dy / dist) * e.speed * 0.45 * dt;
      } else {
        e.x += Math.cos(e.driftPhase) * 14 * dt;
        e.y += Math.sin(e.driftPhase * 1.1) * 14 * dt;
      }
      e.x = Math.max(6, Math.min(WORLD.width - 6, e.x));
      e.y = Math.max(6, Math.min(WORLD.height - 6, e.y));
    }
    this.updateParticles(dt);
    this.updateExplosions(dt);
    this.updateLightningBolts(dt);
    this.updateHealRings(dt);
    this.updateEraseCones(dt);
    this.updateFloatingPopups(dt);
  }

  updateHealRings(dt) {
    for (let i = this.healRings.length - 1; i >= 0; i--) {
      const r = this.healRings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.healRings.splice(i, 1);
      }
    }
  }

  updateEraseCones(dt) {
    for (let i = this.eraseCones.length - 1; i >= 0; i--) {
      const c = this.eraseCones[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.eraseCones.splice(i, 1);
      }
    }
  }

  updateFloatingPopups(dt) {
    for (let i = this.floatingPopups.length - 1; i >= 0; i--) {
      const p = this.floatingPopups[i];
      p.life -= dt;
      p.y -= 24 * dt;
      if (p.life <= 0) {
        this.floatingPopups.splice(i, 1);
      }
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.gravity) {
        p.vy += p.gravity * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.93;
      if (!p.gravity) {
        p.vy *= 0.92;
      }
    }
  }

  updateExplosions(dt) {
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.life -= dt;
      if (ex.life <= 0) {
        this.explosions.splice(i, 1);
      }
    }
  }

  updateLightningBolts(dt) {
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      const b = this.lightningBolts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.lightningBolts.splice(i, 1);
      }
    }
  }
}
