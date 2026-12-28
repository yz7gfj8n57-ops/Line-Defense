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
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.spawnInterval = 0.2;
    this.totalWaveEnemies = 0;
    this.maxActiveEnemies = ENEMY_BALANCE.maxActiveEnemies;
    this.waveEnemySpeed = 72;
    this.waveWallDamageScale = 1;
    this.pendingShake = 0;
    this.sepGrid = new SeparationGrid();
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

  reset() {
    this.enemies.length = 0;
    this.particles.length = 0;
    this.explosions.length = 0;
    this.lightningBolts.length = 0;
    this.spawnQueue.length = 0;
    this.spawnTimer = 0;
    this.totalWaveEnemies = 0;
    this.pendingShake = 0;
  }

  startWave(waveConfig) {
    this.enemies.length = 0;
    this.particles.length = 0;
    this.explosions.length = 0;
    this.lightningBolts.length = 0;
    this.spawnQueue.length = 0;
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
      if (e.isBoss && !e.dead) return e;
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
    // Crisp, subtle screen-shake on Sprenger / Acid / Boss explosions
    this.addShake(Math.min(5.0, 2.0 + radiusPx * 0.085));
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
      bossId: base.bossId || null,
      bossLabel: base.bossLabel || '',
      heartPattern: base.heartPattern || 'proportional',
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
      gnawingHeart: false,
      gnawTimer: 0,
      materializeFlash: 0,
      hitFlash: base.hitFlash || 0,
      // Element Matrix statuses
      isOiled: false,
      burnTimer: 0,
      burnPermanent: false,
      corroded: false,
      poisonTimer: 0,
      hasBeenPoisoned: false,
      poisonSpreadCooldown: 0.2,
      stunTimer: 0,
      stunImmuneTimer: 0,
      acidFlash: 0,
      oilWearCooldown: 0,
      fireWearCooldown: 0,
      acidWearCooldown: 0,
      poisonWearCooldown: 0,
      shockCooldown: 0,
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
          if (!target.dead && !target.isPhased && target.jumpTimer <= 0) {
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
   * Koloss boss mechanic: sheds small Swarm pixels as it takes damage.
   */
  checkBossDamageTriggers(e, grid, pendingSpawns) {
    if (!e.isBoss || e.spawnSwarmThreshold <= 0 || e.dead) return;
    const ratio = e.hp / Math.max(1, e.maxHp);
    let safety = 0;
    while (ratio <= e.nextSwarmThreshold && e.nextSwarmThreshold > 0.02 && safety < 3) {
      e.nextSwarmThreshold -= e.spawnSwarmThreshold;
      safety++;
      this.spawnBossMinion(e, 'swarm', e.spawnSwarmCount || 2, grid, pendingSpawns);
    }
  }

  /**
   * Spawns minion enemies (Swarm for Koloss; Ghosts & Splitters for Schwarm-Mutter) near a boss.
   */
  spawnBossMinion(boss, typeKey, count, grid, pendingSpawns) {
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
      let sx = Math.max(8, Math.min(WORLD.width - 8, boss.x + dirX * 12));
      let sy = Math.max(8, Math.min(WORLD.height - 8, boss.y + dirY * 12));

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
        })
      );
    }

    this.spawnImpactParticles(boss.x, boss.y, def.color, 5, 1.0);
  }

  /**
   * Applies damage to an enemy, honoring Acid Rüstungsbruch (+50 %) & Magier element resistance (-50 %).
   */
  applyDamageToEnemy(e, rawDamage, isElemental, grid, mods, pendingSpawns, chainDepth = 0) {
    if (e.dead || rawDamage <= 0) return false;
    if (isElemental && e.elementImmune) return false;

    const resistMult = isElemental ? e.elementResistMult || 1 : 1;
    const armorMult = e.corroded ? WALL_TYPES.acid.corrodedDamageMult : 1;
    e.hp -= rawDamage * resistMult * armorMult;
    e.hitFlash = Math.max(e.hitFlash, 0.75);

    this.checkBossDamageTriggers(e, grid, pendingSpawns);

    if (e.hp <= 0) {
      e.dead = true;
      this.onEnemyKilled(e, grid, mods, pendingSpawns, chainDepth);
      return true;
    }
    return false;
  }

  /**
   * Synergy: Öl + Feuer (Feuerstoß) — oiled enemy hits Fire -> small flame burst igniting neighbors.
   */
  triggerFireburst(x, y, grid, mods, pendingSpawns, chainDepth = 0) {
    const oilDef = WALL_TYPES.oil;
    const fireDef = WALL_TYPES.fire;
    const radius = oilDef.fireburstRadius;
    const dmg = oilDef.fireburstDamage * mods.elementDamageMult;

    this.spawnExplosionEffect(x, y, radius, 'fire');
    this.spawnImpactParticles(x, y, '#ff7b1c', 7, 1.3);
    this.spawnImpactParticles(x, y, '#ffe44d', 4, 1.0);
    grid.igniteOilInRadius(x, y, radius, mods.hasNapalm ? 2 : 1);

    this.forEachNearbyEnemy(x, y, radius, (target) => {
      if (target.elementImmune) return;
      target.burnTimer = Math.max(target.burnTimer, fireDef.burnDuration);
      this.applyDamageToEnemy(target, dmg, true, grid, mods, pendingSpawns, chainDepth + 1);
    });
  }

  /**
   * Synergy: Feuer + Säure (Säure-Verpuffung) — burning enemy hits Acid Puddle or dies
   * while burning & corroded -> instant high-damage AoE blast (boosted by Ätz-Explosion duo).
   */
  triggerAcidBlast(x, y, grid, mods, pendingSpawns, chainDepth = 0) {
    const acidDef = WALL_TYPES.acid;
    const radius = acidDef.blastRadius * (mods.hasAcidBlast ? 1.45 : 1);
    const dmg = acidDef.blastDamage * mods.elementDamageMult * (mods.hasAcidBlast ? 1.5 : 1);

    this.spawnExplosionEffect(x, y, radius, 'acid');
    this.spawnImpactParticles(x, y, '#72ff4d', 9, 1.45);
    this.spawnImpactParticles(x, y, '#ff8c1a', 6, 1.25);

    this.forEachNearbyEnemy(x, y, radius, (target) => {
      if (target.elementImmune) return;
      target.corroded = true;
      target.acidFlash = 0.85;
      this.applyDamageToEnemy(target, dmg, true, grid, mods, pendingSpawns, chainDepth + 1);
    });
  }

  /**
   * Duo-Upgrade: Napalm — dying burning enemy explodes, damaging & igniting nearby enemies.
   */
  triggerNapalmExplosion(x, y, grid, mods, pendingSpawns, chainDepth = 0) {
    const fireDef = WALL_TYPES.fire;
    const radius = fireDef.napalmDeathRadius;
    const dmg = fireDef.napalmDeathDamage * mods.elementDamageMult;

    this.spawnExplosionEffect(x, y, radius, 'fire');
    this.spawnImpactParticles(x, y, '#ff5a14', 8, 1.35);
    this.spawnImpactParticles(x, y, '#fff066', 4, 1.1);

    this.forEachNearbyEnemy(x, y, radius, (target) => {
      if (target.elementImmune) return;
      target.burnTimer = Math.max(target.burnTimer, fireDef.burnDuration);
      this.applyDamageToEnemy(target, dmg, true, grid, mods, pendingSpawns, chainDepth + 1);
    });
  }

  /**
   * Element: Blitz + Synergy Säure+Blitz (Korrosion: 2x HP/armor shred on corroded enemies).
   * Shocks primary target and chains to up to 3 nearby neighbors with crisp pixel bolts.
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
        isCorroded ? '#7dff7a' : '#59e5ff',
        isCorroded ? 6 : 4,
        1.15
      );
      this.applyDamageToEnemy(target, totalDmg, true, grid, mods, pendingSpawns, 0);
    };

    shockTarget(primary, baseDmg);

    let currentX = primary.x;
    let currentY = primary.y;
    let hopDmg = baseDmg;

    for (let hop = 0; hop < boltDef.chainTargets; hop++) {
      hopDmg *= boltDef.chainFalloff;
      let bestTarget = null;
      let bestIdx = -1;
      let bestDistSq = Infinity;

      this.forEachNearbyEnemy(currentX, currentY, boltDef.chainRadius, (cand, idx, dSq) => {
        if (visited.has(idx) || cand.elementImmune) return;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestTarget = cand;
          bestIdx = idx;
        }
      });

      if (!bestTarget) break;
      visited.add(bestIdx);
      boltPoints.push({ x: bestTarget.x, y: bestTarget.y });
      currentX = bestTarget.x;
      currentY = bestTarget.y;
      shockTarget(bestTarget, hopDmg);
    }

    if (boltPoints.length >= 2) {
      this.spawnLightningBolt(boltPoints, '#66ebff');
    }
  }

  /**
   * Element: Gift contagion — poisoned enemy spreads poison to nearby uninfected enemies
   * (max 1 infection per enemy per wave).
   */
  spreadPoisonFrom(e) {
    const poisonDef = WALL_TYPES.poison;
    this.forEachNearbyEnemy(e.x, e.y, poisonDef.spreadRadius, (other) => {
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

    const isBurning = e.burnTimer > 0 || e.burnPermanent;

    // 1. Feuer + Säure (Säure-Verpuffung) when dying while both burning & corroded
    if (isBurning && e.corroded && chainDepth < 2) {
      this.triggerAcidBlast(e.x, e.y, grid, mods, pendingSpawns, chainDepth + 1);
    } else if (e.corroded) {
      // Säure: corroded enemy leaves behind a ~3s Acid Puddle on death
      grid.spawnAcidPuddle(e.x, e.y, WALL_TYPES.acid.puddleRadiusCells);
      this.spawnImpactParticles(e.x, e.y, '#62eb46', 5, 0.9);
    }

    // 2. Duo Napalm: dying burning enemies explode
    if (mods.hasNapalm && isBurning && !(isBurning && e.corroded) && chainDepth < 2) {
      this.triggerNapalmExplosion(e.x, e.y, grid, mods, pendingSpawns, chainDepth + 1);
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
   * Springer mechanic: leaps directly over the first wall line encountered (including Steel!).
   */
  trySpringerJump(e, dirX, dirY, grid, heartRadius) {
    if (!e.canJumpWall || e.hasJumped || e.jumpTimer > 0) return false;

    const len = Math.hypot(dirX, dirY);
    const dx = len > 0.01 ? dirX / len : 0;
    const dy = len > 0.01 ? dirY / len : 1;

    const cols = grid.cols;
    const wallHp = grid.wallHp;
    const maxDist = ENEMY_BALANCE.springerMaxJumpPx;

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

    this.spawnImpactParticles(e.x, e.y, '#7efce2', 5, 1.0);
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
        0
      );
      if (killed) {
        this.spawnImpactParticles(target.x, target.y, '#c8d0c4', 4);
      }
    });
  }

  /**
   * Applies elemental wall contact debuffs (Acid Rüstungsbruch & Poison infection).
   * Magier takes 50 % less elemental shred.
   */
  applyWallElementEffect(e, wallTypeKey, mods) {
    if (e.elementImmune) return 0;

    if (wallTypeKey === 'acid') {
      const acidDef = WALL_TYPES.acid;
      e.corroded = true;
      e.acidFlash = 0.7;
      const resistMult = e.elementResistMult || 1;
      // Permanent armor/HP shred (devastating vs Brecher & Bosses!)
      return (
        Math.max(acidDef.armorShredMin, e.maxHp * acidDef.armorShredFraction) *
        mods.elementDamageMult *
        resistMult
      );
    }

    if (wallTypeKey === 'poison') {
      const poisonDef = WALL_TYPES.poison;
      if (!e.hasBeenPoisoned) {
        e.hasBeenPoisoned = true;
        e.poisonTimer = poisonDef.poisonDuration;
        e.poisonSpreadCooldown = poisonDef.spreadInterval * 0.6;
        this.spawnImpactParticles(e.x, e.y, '#c46bff', 4, 0.85);
      }
    }

    return 0;
  }

  /**
   * Resolves solid wall contact for all enemy types (Standard, Acid, Poison, Steel).
   */
  resolveWallContact(e, enemyIndex, wcx, wcy, impactX, impactY, grid, mods, pendingSpawns) {
    const touchedType = grid.getWallType(wcx, wcy);

    // 0. Indestructible Steel wall: deals 0 contact damage & never breaks!
    // (Sprenger still detonates if it impacts Steel, damaging only non-steel neighbors.)
    if (touchedType === 'steel') {
      if (e.explosionRadius > 0) {
        grid.explodeWallRadius(wcx, wcy, e.explosionRadius, e.wallDamage);
        this.spawnExplosionEffect(impactX, impactY, e.explosionRadius * grid.cellSize, 'fire');
        this.spawnImpactParticles(impactX, impactY, '#ff6a00', 8, 1.45);
        this.spawnImpactParticles(impactX, impactY, '#d5e0eb', 5, 1.1);
        e.dead = true;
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

    // 2. Multi-HP enemies (Brecher, Splitter, Springer, Schild-Träger, Boss)
    if (e.maxHp > 1) {
      if (e.chewTimer > 0) return;

      const primary = grid.damageWallCell(wcx, wcy, e.wallDamage);
      let totalWallDmg = primary.damageDealt;

      if (primary.destroyed && primary.type === 'standard' && mods.thornLevel > 0) {
        this.triggerThornBurst(impactX, impactY, mods, -1, grid, pendingSpawns);
      }

      if (e.breachSplash > 0) {
        const splashRadius = e.breachSplash;
        const splashDmg = e.isBoss ? e.wallDamage : Math.max(2, Math.ceil(e.wallDamage * 0.6));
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
        const extraElementShred = this.applyWallElementEffect(e, primary.type, mods);
        const baseHpCost = e.isBoss
          ? Math.max(1, totalWallDmg * 0.6)
          : Math.max(1, primary.damageDealt + (totalWallDmg - primary.damageDealt) * 0.25);
        // Der Magier takes 2x damage from hard mechanical Standard walls!
        const mechMult = primary.type === 'standard' ? e.mechanicalWeakMult || 1 : 1;
        const hpCost = baseHpCost * mods.wallDamageMult * mechMult + extraElementShred;

        const armorMult = e.corroded ? WALL_TYPES.acid.corrodedDamageMult : 1;
        e.hp -= hpCost * armorMult;
        e.chewTimer = e.chewCooldown;
        e.hitFlash = 1;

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
          e.dead = true;
          if (e.isBoss) {
            this.spawnExplosionEffect(e.x, e.y, 24, 'fire');
            this.spawnImpactParticles(e.x, e.y, '#ff385c', 16, 1.5);
            this.spawnImpactParticles(e.x, e.y, '#3b0d38', 10, 1.2);
          } else {
            this.spawnImpactParticles(e.x, e.y, impactColor, 8, 1.15);
          }
          this.onEnemyKilled(e, grid, mods, pendingSpawns, 0);
        }
      }
      return;
    }

    // 3. Standard 1-HP enemy (Swarm, materialized Ghost)
    const res = grid.damageWallCell(wcx, wcy, e.wallDamage);
    if (res.hit && !res.indestructible) {
      this.applyWallElementEffect(e, res.type, mods);
    }
    this.spawnImpactParticles(
      impactX,
      impactY,
      res.type === 'acid'
        ? '#5be33d'
        : res.type === 'poison'
          ? '#b454eb'
          : '#5f666c',
      4
    );
    if (res.destroyed && res.type === 'standard' && mods.thornLevel > 0) {
      this.triggerThornBurst(impactX, impactY, mods, enemyIndex, grid, pendingSpawns);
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
    };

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
    const materializeY = WORLD.height * ENEMY_BALANCE.ghostMaterializeYRatio;

    // 5. Steer, apply floor hazards, synergies & status DoTs, resolve wall/heart collisions
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
      if (e.materializeFlash > 0) e.materializeFlash = Math.max(0, e.materializeFlash - dt * 3.2);
      if (e.acidFlash > 0) e.acidFlash = Math.max(0, e.acidFlash - dt * 3);
      if (e.chewTimer > 0) e.chewTimer = Math.max(0, e.chewTimer - dt);
      if (e.oilWearCooldown > 0) e.oilWearCooldown = Math.max(0, e.oilWearCooldown - dt);
      if (e.fireWearCooldown > 0) e.fireWearCooldown = Math.max(0, e.fireWearCooldown - dt);
      if (e.acidWearCooldown > 0) e.acidWearCooldown = Math.max(0, e.acidWearCooldown - dt);
      if (e.poisonWearCooldown > 0) e.poisonWearCooldown = Math.max(0, e.poisonWearCooldown - dt);
      if (e.shockCooldown > 0) e.shockCooldown = Math.max(0, e.shockCooldown - dt);
      if (e.fireburstCooldown > 0) e.fireburstCooldown = Math.max(0, e.fireburstCooldown - dt);
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
      if (e.stunImmuneTimer > 0) e.stunImmuneTimer = Math.max(0, e.stunImmuneTimer - dt);
      if (e.sparkCooldown > 0) e.sparkCooldown -= dt;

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

      // --- Boss-specific periodic timers (Phasen-Wanderer, Schwarm-Mutter, Trickster, Koloss Gnaw) ---
      if (e.isBoss) {
        e.bossPhase += dt;

        // Koloss gnawing at the Heart: bites every ~0.95s & takes Heart recoil damage until dead!
        if (e.gnawingHeart) {
          e.gnawTimer -= dt;
          if (e.gnawTimer <= 0) {
            e.gnawTimer = 0.95;
            heartDamageTaken += e.heartDamage;
            const recoil = Math.max(10, e.maxHp * 0.16);
            e.hp -= recoil;
            e.hitFlash = 1;
            this.spawnImpactParticles(e.x, e.y, '#df2929', 9, 1.3);
            this.checkBossDamageTriggers(e, grid, pendingSpawns);
            if (e.hp <= 0) {
              e.dead = true;
              this.spawnExplosionEffect(e.x, e.y, 26, 'fire');
              this.spawnImpactParticles(e.x, e.y, '#ff385c', 16, 1.5);
              this.onEnemyKilled(e, grid, mods, pendingSpawns, 0);
            }
          }
          continue;
        }

        // Phasen-Wanderer: toggles Ghost <-> Solid every 2.5 seconds!
        if (e.phaseToggleInterval > 0) {
          e.phaseToggleTimer -= dt;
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
                if (e.dead) continue;
              }
            }
          }
        }

        // Schwarm-Mutter: continuously spawns Ghosts & Splitters!
        if (e.minionInterval > 0) {
          e.minionTimer -= dt;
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

        // Check Heart collision even if phased (Phasen-Wanderer reaching Heart!)
        if (e.isBoss) {
          const hitDist = heartRadius + e.size * 0.45;
          const hdx = e.x - HEART.x;
          const hdy = e.y - HEART.y;
          if (hdx * hdx + hdy * hdy <= hitDist * hitDist) {
            const ratio = Math.max(0.15, e.hp / Math.max(1, e.maxHp));
            heartDamageTaken += Math.max(2, Math.ceil(ratio * e.heartDamage));
            this.spawnImpactParticles(e.x, e.y, '#df2929', 14, 1.4);
            this.spawnExplosionEffect(e.x, e.y, 22, 'fire');
            e.dead = true;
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

      // --- Floor Surfaces, Element Statuses & 4 Synergy Chain Reactions ---
      // (Schild-Träger is completely immune to all elemental effects!)
      let surfaceSpeedMult = 1.0;
      if (!e.elementImmune) {
        const surf = surfaceType[idx];
        const isBurning = e.burnTimer > 0 || e.burnPermanent;

        if (surf === SURFACE_IDS.OIL) {
          // Öl: slows strongly, marks enemy permanently as oiled, wears slowly
          e.isOiled = true;
          surfaceSpeedMult = oilDef.slowFactor;
          if (e.oilWearCooldown <= 0) {
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.OIL, 1);
            e.oilWearCooldown = 0.24;
          }
          // Synergy Öl + Feuer (Inferno): burning enemy on Oil ignites whole Oil trail!
          if (isBurning) {
            grid.igniteOilAt(cx, cy, mods.hasNapalm ? 2 : 1);
          }
        } else if (surf === SURFACE_IDS.FIRE) {
          // Feuer: fragile line, ignites enemy for limited duration
          e.burnTimer = Math.max(e.burnTimer, fireDef.burnDuration);
          if (e.fireWearCooldown <= 0) {
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.FIRE, 1);
            e.fireWearCooldown = 0.16;
          }
          // Synergy Öl + Feuer (Feuerstoß): oiled enemy in Fire triggers small flame burst!
          if (e.isOiled && e.fireburstCooldown <= 0) {
            e.fireburstCooldown = 0.6;
            this.triggerFireburst(e.x, e.y, grid, mods, pendingSpawns, 0);
            if (e.dead) continue;
          }
          if (e.sparkCooldown <= 0) {
            this.spawnImpactParticles(e.x, e.y, '#ff7b1c', 2, 0.7);
            e.sparkCooldown = 0.18;
          }
        } else if (surf === SURFACE_IDS.BURNING_OIL) {
          // Inferno: enemies ignited by burning oil burn permanently until death!
          e.burnPermanent = true;
          e.burnTimer = Math.max(e.burnTimer, fireDef.burnDuration);
          e.isOiled = true;
          surfaceSpeedMult = 0.72;
          this.applyDamageToEnemy(
            e,
            oilDef.burnDps * mods.elementDamageMult * dt,
            true,
            grid,
            mods,
            pendingSpawns
          );
          if (e.dead) continue;
        } else if (surf === SURFACE_IDS.ACID) {
          // Walkable Säure line: deals NO direct damage — strictly corrodes/weakens enemies
          // (+50 % damage taken from walls/fire/poison/lightning; leaves Acid Puddle on death)
          e.corroded = true;
          e.acidFlash = 0.7;
          if (e.acidWearCooldown <= 0) {
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.ACID, 1);
            e.acidWearCooldown = 0.22;
          }
          // Synergy Feuer + Säure (Säure-Verpuffung): burning enemy crossing Acid detonates it!
          if (e.burnTimer > 0 || e.burnPermanent) {
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.ACID, 99);
            this.triggerAcidBlast(e.x, e.y, grid, mods, pendingSpawns, 0);
            if (e.dead) continue;
          } else if (e.sparkCooldown <= 0) {
            this.spawnImpactParticles(e.x, e.y, '#62eb46', 2, 0.55);
            e.sparkCooldown = 0.22;
          }
        } else if (surf === SURFACE_IDS.POISON) {
          // Walkable Gift line: poisons enemy (contagious DoT) without blocking; wears down on passage
          e.poisonTimer = Math.max(e.poisonTimer, poisonDef.poisonDuration);
          e.hasBeenPoisoned = true;
          if (e.poisonWearCooldown <= 0) {
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.POISON, 1);
            e.poisonWearCooldown = 0.22;
          }
          if (e.sparkCooldown <= 0) {
            this.spawnImpactParticles(e.x, e.y, '#c46bff', 2, 0.55);
            e.sparkCooldown = 0.22;
          }
        } else if (surf === SURFACE_IDS.ACID_PUDDLE) {
          // Säure-Pfütze: corrodes further enemies + light acid DoT
          e.corroded = true;
          e.acidFlash = 0.5;
          // Synergy Feuer + Säure (Säure-Verpuffung): burning enemy in Acid Puddle explodes it!
          if (e.burnTimer > 0 || e.burnPermanent) {
            grid.consumeAcidPuddleCluster(cx, cy, 4);
            this.triggerAcidBlast(e.x, e.y, grid, mods, pendingSpawns, 0);
            if (e.dead) continue;
          } else {
            this.applyDamageToEnemy(
              e,
              acidDef.puddleDps * mods.elementDamageMult * dt,
              true,
              grid,
              mods,
              pendingSpawns
            );
            if (e.dead) continue;
            if (e.sparkCooldown <= 0) {
              this.spawnImpactParticles(e.x, e.y, '#62eb46', 2, 0.55);
              e.sparkCooldown = 0.22;
            }
          }
        } else if (surf === SURFACE_IDS.LIGHTNING) {
          // Blitz: shocks enemy, wears down per discharge, triggers Chain Lightning (up to 3 neighbors)
          if (e.shockCooldown <= 0) {
            e.shockCooldown = 0.28;
            grid.wearSurfaceCell(cx, cy, SURFACE_IDS.LIGHTNING, 1);
            this.triggerChainLightning(e, i, grid, mods, pendingSpawns);
            if (e.dead) continue;
          }
        }

        // Synergy Stahlmauer + Blitz (Elektrozaun): enemies walking along charged steel take lightning damage!
        if (grid.hasAdjacentChargedSteel(cx, cy)) {
          const fenceMult = e.corroded ? boltDef.corrosionMult : 1;
          this.applyDamageToEnemy(
            e,
            steelDef.electroDps * mods.elementDamageMult * fenceMult * dt,
            true,
            grid,
            mods,
            pendingSpawns
          );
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

        // Ongoing Burn DoT (permanent if ignited by Inferno!)
        if (e.burnTimer > 0 || e.burnPermanent) {
          if (!e.burnPermanent) {
            e.burnTimer = Math.max(0, e.burnTimer - dt);
          }
          const dps =
            fireDef.burnDps *
            mods.elementDamageMult *
            (e.isOiled ? fireDef.oiledBurnMult : 1);
          this.applyDamageToEnemy(e, dps * dt, true, grid, mods, pendingSpawns);
          if (e.dead) continue;

          if (e.sparkCooldown <= 0) {
            this.spawnImpactParticles(e.x, e.y, '#ff9c24', 1, 0.5);
            e.sparkCooldown = 0.26;
          }
        }

        // Ongoing Poison DoT + purple mist contagion to nearby uninfected neighbors
        if (e.poisonTimer > 0) {
          e.poisonTimer = Math.max(0, e.poisonTimer - dt);
          e.poisonSpreadCooldown -= dt;
          if (e.poisonSpreadCooldown <= 0) {
            e.poisonSpreadCooldown = poisonDef.spreadInterval;
            this.spreadPoisonFrom(e);
          }
          this.applyDamageToEnemy(
            e,
            poisonDef.poisonDps * mods.elementDamageMult * dt,
            true,
            grid,
            mods,
            pendingSpawns
          );
          if (e.dead) continue;

          if (e.sparkCooldown <= 0) {
            this.spawnImpactParticles(e.x, e.y, '#b961f0', 1, 0.4);
            e.sparkCooldown = 0.24;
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

      const fw = e.flowWeight;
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
      if (e.zigzagAmp > 0) {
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
      const localSepScale = e.gapHunter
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

      let moveX = steerX + wigX + sepX * localSepScale;
      let moveY = steerY + wigY + sepY * localSepScale;
      const moveLen = Math.hypot(moveX, moveY) || 1;
      moveX /= moveLen;
      moveY /= moveLen;

      const chewFactor = e.chewTimer > 0 ? 0.2 : 1.0;
      const step = e.speed * surfaceSpeedMult * chewFactor * dt;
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
              } else if (!hitSteel || e.explosionRadius > 0) {
                this.resolveWallContact(e, i, ncx, ncy, nx, ny, grid, mods, pendingSpawns);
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
          (wantsBreach || bossProbeBreach || e.explosionRadius > 0 || (e.canJumpWall && !e.hasJumped)) &&
          wallHp[pIdx] > 0
        ) {
          if (
            e.canJumpWall &&
            !e.hasJumped &&
            this.trySpringerJump(e, moveX, moveY, grid, heartRadius)
          ) {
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

      // Check collision with Heart (No Boss Instant-Kill: Gnaw for Koloss, HP-proportional for others!)
      const hitDist = heartRadius + e.size * 0.45;
      const hdx = e.x - HEART.x;
      const hdy = e.y - HEART.y;
      if (hdx * hdx + hdy * hdy <= hitDist * hitDist) {
        if (e.isBoss && e.heartPattern === 'gnaw') {
          e.gnawingHeart = true;
          e.gnawTimer = 0.05; // Immediate first bite, then every ~0.95s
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

    const waveCleared = enemies.length === 0 && this.spawnQueue.length === 0;
    return { heartDamageTaken, waveCleared };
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
