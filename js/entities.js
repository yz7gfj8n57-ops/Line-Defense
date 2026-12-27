import {
  WORLD,
  HEART,
  SWARM,
  ENEMY_TYPES,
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
 * Zero-allocation Spatial Hash Grid for O(N) Boids-light enemy separation & thorn queries.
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
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.spawnInterval = 0.2;
    this.totalWaveEnemies = 0;
    this.sepGrid = new SeparationGrid();
  }

  reset() {
    this.enemies.length = 0;
    this.particles.length = 0;
    this.explosions.length = 0;
    this.spawnQueue.length = 0;
    this.spawnTimer = 0;
    this.totalWaveEnemies = 0;
  }

  startWave(waveConfig) {
    this.enemies.length = 0;
    this.particles.length = 0;
    this.explosions.length = 0;
    this.spawnQueue.length = 0;
    this.spawnInterval = waveConfig.spawnInterval;
    this.spawnTimer = 0.22;
    this.totalWaveEnemies = waveConfig.enemyCount;

    const spawns = waveConfig.spawns;
    const speedVar = SWARM.speedVariance;
    const hpScale = waveConfig.hpScale || 1;
    const composition = waveConfig.composition || { swarm: waveConfig.enemyCount };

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

      return {
        type: def.id,
        spawn: spawnPoint,
        speed: waveConfig.enemySpeed * def.speedMult * speedFactor,
        hp: maxHp,
        maxHp,
        wallDamage: def.wallDamage,
        heartDamage: def.heartDamage,
        size: def.size,
        flowWeight: fwMin + Math.random() * Math.max(0, fwMax - fwMin),
        chewCooldown: def.chewCooldown,
        breachSplash: def.breachSplash,
        explosionRadius: def.explosionRadius,
        isBoss: Boolean(def.isBoss),
        isGhost: Boolean(def.isGhost),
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

  spawnImpactParticles(x, y, color, count = 4, speedBoost = 1) {
    if (this.particles.length > 180) return;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (22 + Math.random() * 52) * speedBoost;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.22 + Math.random() * 0.2,
        maxLife: 0.42,
        size: 2 + Math.random() * 2,
        color,
      });
    }
  }

  spawnExplosionEffect(x, y, radiusPx) {
    this.explosions.push({
      x,
      y,
      maxRadius: radiusPx,
      life: 0.28,
      maxLife: 0.28,
    });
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

    this.enemies.push({
      type: spec.type,
      x,
      y,
      speed: spec.speed,
      hp: spec.hp,
      maxHp: spec.maxHp,
      wallDamage: spec.wallDamage,
      heartDamage: spec.heartDamage,
      size: spec.size,
      flowWeight: spec.flowWeight,
      chewCooldown: spec.chewCooldown,
      chewTimer: 0,
      breachSplash: spec.breachSplash,
      explosionRadius: spec.explosionRadius,
      isBoss: spec.isBoss,
      isGhost: spec.isGhost,
      isPhased: Boolean(spec.isGhost && y < materializeY),
      materializeFlash: 0,
      hitFlash: 0,
      oiledTimer: 0,
      burnTimer: 0,
      acidFlash: 0,
      fireWearCooldown: 0,
      sparkCooldown: Math.random() * 0.2,
      driftPhase: Math.random() * Math.PI * 2,
      driftFreq: 2.6 + Math.random() * 2.4,
      fanX: Math.cos(fanAngle),
      fanY: Math.sin(fanAngle),
      fanTimer: spec.isBoss ? 0.4 : SWARM.spawnFanDuration,
      dead: false,
    });
  }

  /**
   * Thorn-Wall upgrade: destroyed standard wall pixels burst splinters onto nearby enemies.
   */
  triggerThornBurst(x, y, thornLevel, ignoreIndex) {
    if (thornLevel <= 0) return;

    const radius = 18 + (thornLevel - 1) * 7;
    const radiusSq = radius * radius;
    const dmg = thornLevel;
    const enemies = this.enemies;
    const sepHeads = this.sepGrid.heads;
    const sepNext = this.sepGrid.next;

    const bx = Math.max(0, Math.min(SEP_COLS - 1, (x / SEP_CELL_SIZE) | 0));
    const by = Math.max(0, Math.min(SEP_ROWS - 1, (y / SEP_CELL_SIZE) | 0));
    const minBx = Math.max(0, bx - 1);
    const maxBx = Math.min(SEP_COLS - 1, bx + 1);
    const minBy = Math.max(0, by - 1);
    const maxBy = Math.min(SEP_ROWS - 1, by + 1);

    this.spawnImpactParticles(x, y, '#eef2eb', 4, 1.25);

    for (let ny = minBy; ny <= maxBy; ny++) {
      const rowOff = ny * SEP_COLS;
      for (let nx = minBx; nx <= maxBx; nx++) {
        let j = sepHeads[rowOff + nx];
        while (j !== -1) {
          if (j !== ignoreIndex) {
            const target = enemies[j];
            if (!target.dead && !target.isPhased) {
              const dx = target.x - x;
              const dy = target.y - y;
              if (dx * dx + dy * dy <= radiusSq) {
                target.hp -= dmg;
                target.hitFlash = 1;
                if (target.hp <= 0) {
                  target.dead = true;
                  this.spawnImpactParticles(target.x, target.y, '#c8d0c4', 4);
                }
              }
            }
          }
          j = sepNext[j];
        }
      }
    }
  }

  /**
   * Resolves solid wall contact for all enemy types + Thorn Wall bursts.
   */
  resolveWallContact(e, enemyIndex, wcx, wcy, impactX, impactY, grid, thornLevel) {
    // 1. Sprenger explodes on contact -> circular crater
    if (e.explosionRadius > 0) {
      grid.explodeWallRadius(wcx, wcy, e.explosionRadius, e.wallDamage);
      this.spawnExplosionEffect(impactX, impactY, e.explosionRadius * grid.cellSize);
      this.spawnImpactParticles(impactX, impactY, '#ff6a00', 8, 1.45);
      this.spawnImpactParticles(impactX, impactY, '#ffe44d', 5, 1.1);
      this.spawnImpactParticles(impactX, impactY, '#6d747a', 5, 1.25);
      e.dead = true;
      return;
    }

    // 2. Multi-HP enemies (Brecher & Boss) chew through walls cell by cell and lose HP
    if (e.maxHp > 1) {
      if (e.chewTimer > 0) return;

      const primary = grid.damageWallCell(wcx, wcy, e.wallDamage);
      let totalWallDmg = primary.damageDealt;

      if (primary.destroyed && primary.type === 'standard' && thornLevel > 0) {
        this.triggerThornBurst(impactX, impactY, thornLevel, -1);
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
        const hpCost = e.isBoss
          ? Math.max(1, totalWallDmg * 0.6)
          : Math.max(1, primary.damageDealt + (totalWallDmg - primary.damageDealt) * 0.25);

        e.hp -= hpCost;
        e.chewTimer = e.chewCooldown;
        e.hitFlash = 1;

        this.spawnImpactParticles(
          impactX,
          impactY,
          primary.type === 'acid'
            ? '#5be33d'
            : e.isBoss
              ? '#b8173b'
              : '#7b286b',
          e.isBoss ? 6 : 4,
          1.1
        );
        this.spawnImpactParticles(impactX, impactY, '#6d747a', 3, 0.9);

        if (e.hp <= 0) {
          e.dead = true;
          if (e.isBoss) {
            this.spawnExplosionEffect(e.x, e.y, 24);
            this.spawnImpactParticles(e.x, e.y, '#ff385c', 16, 1.5);
            this.spawnImpactParticles(e.x, e.y, '#3b0d38', 10, 1.2);
          } else {
            this.spawnImpactParticles(e.x, e.y, '#8c2d73', 8, 1.15);
          }
        }
      }
      return;
    }

    // 3. Standard 1-HP enemy (Swarm)
    const res = grid.damageWallCell(wcx, wcy, e.wallDamage);
    this.spawnImpactParticles(
      impactX,
      impactY,
      res.type === 'acid' ? '#5be33d' : '#5f666c',
      4
    );
    if (res.destroyed && res.type === 'standard' && thornLevel > 0) {
      this.triggerThornBurst(impactX, impactY, thornLevel, enemyIndex);
    }
    e.dead = true;
  }

  /**
   * Updates swarm enemies, floor hazards, chain reactions, and status DoTs.
   * Returns { heartDamageTaken, waveCleared }.
   */
  updateWave(dt, grid, heartRadius, thornLevel = 0) {
    // 1. Spawn queued enemies with organic timing jitter
    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      while (this.spawnTimer <= 0 && this.spawnQueue.length > 0) {
        const spec = this.spawnQueue.pop();
        this.spawnEnemyFromSpec(spec);
        const jitter = 1 + (Math.random() * 2 - 1) * SWARM.spawnTimingJitter;
        this.spawnTimer += Math.max(0.015, this.spawnInterval * jitter);
      }
    }

    // 2. Advance oil-fire chain reactions & timed hazards (burning oil, acid puddles)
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

    // 4. Build O(N) spatial hash for separation & thorn queries
    const enemies = this.enemies;
    this.sepGrid.rebuild(enemies);
    const sepHeads = this.sepGrid.heads;
    const sepNext = this.sepGrid.next;

    const sepRadius = SWARM.separationRadius;
    const sepRadiusSq = sepRadius * sepRadius;
    const sepStrength = SWARM.separationStrength;
    const wiggleStrength = SWARM.wiggleStrength;

    let heartDamageTaken = 0;
    const cols = grid.cols;
    const wallHp = grid.wallHp;
    const surfaceType = grid.surfaceType;
    const flowX = grid.flowX;
    const flowY = grid.flowY;
    const flowTargetsWall = grid.flowTargetsWall;

    const oilDef = WALL_TYPES.oil;
    const fireDef = WALL_TYPES.fire;
    const acidDef = WALL_TYPES.acid;
    const materializeY = WORLD.height * ENEMY_BALANCE.ghostMaterializeYRatio;

    // 5. Steer, apply floor hazards & status DoTs, resolve wall/heart collisions
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
      if (e.materializeFlash > 0) e.materializeFlash = Math.max(0, e.materializeFlash - dt * 3.2);
      if (e.acidFlash > 0) e.acidFlash = Math.max(0, e.acidFlash - dt * 3);
      if (e.chewTimer > 0) e.chewTimer = Math.max(0, e.chewTimer - dt);
      if (e.fireWearCooldown > 0) e.fireWearCooldown = Math.max(0, e.fireWearCooldown - dt);
      if (e.oiledTimer > 0) e.oiledTimer = Math.max(0, e.oiledTimer - dt);
      if (e.sparkCooldown > 0) e.sparkCooldown -= dt;

      // --- Ghost Phase 1 (y < 50%): ethereal, ignores walls & all floor hazards ---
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
        const wiggle = Math.sin(e.driftPhase) * (wiggleStrength * 0.9);
        let moveX = steerX - steerY * wiggle;
        let moveY = steerY + steerX * wiggle;
        const mLen = Math.hypot(moveX, moveY) || 1;
        moveX /= mLen;
        moveY /= mLen;

        const step = e.speed * dt;
        e.x = Math.max(4, Math.min(WORLD.width - 4, e.x + moveX * step));
        e.y = Math.max(4, Math.min(WORLD.height - 4, e.y + moveY * step));

        // Phase 2 Materialization when crossing midline (y >= 50%)
        if (e.y >= materializeY) {
          e.isPhased = false;
          e.materializeFlash = 1.0;
          this.spawnImpactParticles(e.x, e.y, '#c9f3ff', 6, 1.05);

          // Special case: if materialized inside a solid wall, trigger immediate wall impact
          const mcx = grid.worldToCellX(e.x);
          const mcy = grid.worldToCellY(e.y);
          if (wallHp[mcy * cols + mcx] > 0) {
            this.resolveWallContact(e, i, mcx, mcy, e.x, e.y, grid, thornLevel);
          }
        }
        continue;
      }

      const cx = grid.worldToCellX(e.x);
      const cy = grid.worldToCellY(e.y);
      const idx = cy * cols + cx;

      // Immediate wall impact if standing inside a solid wall cell
      if (wallHp[idx] > 0) {
        this.resolveWallContact(e, i, cx, cy, e.x, e.y, grid, thornLevel);
        continue;
      }

      // Floor Surface / Elemental Hazard Effects
      let surfaceSpeedMult = 1.0;
      const surf = surfaceType[idx];

      if (surf === SURFACE_IDS.OIL) {
        e.oiledTimer = oilDef.oilDuration;
        surfaceSpeedMult = oilDef.slowFactor;
        // Burning enemy entering Oil triggers visible Oil+Fire chain reaction!
        if (e.burnTimer > 0) {
          grid.igniteOilAt(cx, cy);
        }
      } else if (surf === SURFACE_IDS.FIRE) {
        // Walkable fragile fire line: ignites enemy & wears down per contact
        e.burnTimer = fireDef.burnDuration;
        if (e.fireWearCooldown <= 0) {
          grid.wearFireCell(cx, cy, 1);
          e.fireWearCooldown = 0.16;
        }
        if (e.sparkCooldown <= 0) {
          this.spawnImpactParticles(e.x, e.y, '#ff7b1c', 2, 0.7);
          e.sparkCooldown = 0.18;
        }
      } else if (surf === SURFACE_IDS.BURNING_OIL) {
        e.burnTimer = fireDef.burnDuration;
        e.oiledTimer = Math.max(e.oiledTimer, 1.0);
        surfaceSpeedMult = 0.72;
        e.hp -= oilDef.burnDps * dt;
        e.hitFlash = Math.max(e.hitFlash, 0.35);
      } else if (surf === SURFACE_IDS.ACID_PUDDLE) {
        e.hp -= acidDef.puddleDps * dt;
        e.acidFlash = 0.45;
        if (e.sparkCooldown <= 0) {
          this.spawnImpactParticles(e.x, e.y, '#62eb46', 2, 0.55);
          e.sparkCooldown = 0.22;
        }
      }

      // Ongoing Burn DoT (stronger if enemy is oiled!)
      if (e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        const dps = fireDef.burnDps * (e.oiledTimer > 0 ? fireDef.oiledBurnMult : 1);
        e.hp -= dps * dt;
        if (e.sparkCooldown <= 0) {
          this.spawnImpactParticles(e.x, e.y, '#ff9c24', 1, 0.5);
          e.sparkCooldown = 0.26;
        }
      }

      // Check DoT death (Fire / Burning Oil / Acid Puddle)
      if (e.hp <= 0) {
        e.dead = true;
        const deathColor = e.acidFlash > 0 ? '#5ce840' : '#ff6a14';
        this.spawnImpactParticles(e.x, e.y, deathColor, e.isBoss ? 18 : 5, e.isBoss ? 1.5 : 1);
        if (e.isBoss) {
          this.spawnExplosionEffect(e.x, e.y, 24);
        }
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
      const localWiggle = e.isBoss ? 0.04 : wiggleStrength;
      const wiggle = Math.sin(e.driftPhase) * localWiggle;
      const wigX = -steerY * wiggle;
      const wigY = steerX * wiggle;

      let sepX = 0;
      let sepY = 0;
      const localSepScale = e.isBoss
        ? 0.06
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
        if (wantsBreach || e.isBoss) {
          this.resolveWallContact(e, i, ncx, ncy, nx, ny, grid, thornLevel);
          if (e.dead) continue;
        } else {
          const slideXOpen = wallHp[cy * cols + ncx] <= 0 && ncx !== cx;
          const slideYOpen = wallHp[ncy * cols + cx] <= 0 && ncy !== cy;
          const alignedWithFlow = moveX * fx + moveY * fy > 0.45;

          if (alignedWithFlow && slideXOpen && (nx - e.x) * fx > 0) {
            e.x = nx;
          } else if (alignedWithFlow && slideYOpen && (ny - e.y) * fy > 0) {
            e.y = ny;
          } else {
            this.resolveWallContact(e, i, ncx, ncy, nx, ny, grid, thornLevel);
            if (e.dead) continue;
          }
        }
      } else {
        const probeDist = Math.max(2.5, e.size * 0.45);
        const probeX = Math.max(2, Math.min(WORLD.width - 2, nx + moveX * probeDist));
        const probeY = Math.max(2, Math.min(WORLD.height - 2, ny + moveY * probeDist));
        const pcx = grid.worldToCellX(probeX);
        const pcy = grid.worldToCellY(probeY);

        if ((wantsBreach || e.isBoss || e.explosionRadius > 0) && wallHp[pcy * cols + pcx] > 0) {
          this.resolveWallContact(e, i, pcx, pcy, probeX, probeY, grid, thornLevel);
          if (e.dead) continue;
        } else {
          e.x = nx;
          e.y = ny;
        }
      }

      // Check collision with Heart
      const hitDist = heartRadius + e.size * 0.45;
      const hdx = e.x - HEART.x;
      const hdy = e.y - HEART.y;
      if (hdx * hdx + hdy * hdy <= hitDist * hitDist) {
        heartDamageTaken += e.heartDamage;
        this.spawnImpactParticles(e.x, e.y, '#df2929', e.isBoss ? 14 : 5, e.isBoss ? 1.4 : 1);
        if (e.isBoss || e.explosionRadius > 0) {
          this.spawnExplosionEffect(e.x, e.y, e.isBoss ? 22 : 12);
        }
        e.dead = true;
      }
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
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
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
}
