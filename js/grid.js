import {
  WORLD,
  HEART,
  BRUSH,
  SPAWN_NO_DRAW_RADIUS,
  SWARM,
  WALL_TYPES,
  WALL_TYPE_BY_ID,
  SURFACE_IDS,
} from './config.js';

const INF = 0x3fffffff;

// 8-directional neighbor offsets + near-Euclidean integer costs (100 cardinal, 142 diagonal)
const DIRS = [
  { dx: 1, dy: 0, cost: 100, diag: false },
  { dx: -1, dy: 0, cost: 100, diag: false },
  { dx: 0, dy: 1, cost: 100, diag: false },
  { dx: 0, dy: -1, cost: 100, diag: false },
  { dx: 1, dy: 1, cost: 142, diag: true },
  { dx: -1, dy: 1, cost: 142, diag: true },
  { dx: 1, dy: -1, cost: 142, diag: true },
  { dx: -1, dy: -1, cost: 142, diag: true },
];

/**
 * Reusable zero-allocation binary min-heap for Dijkstra flow-field computation.
 */
class MinHeap {
  constructor(initialCapacity) {
    this.cells = new Int32Array(initialCapacity);
    this.dists = new Uint32Array(initialCapacity);
    this.size = 0;
  }

  clear() {
    this.size = 0;
  }

  push(cell, dist) {
    if (this.size >= this.cells.length) {
      const nextCap = this.cells.length * 2;
      const nextCells = new Int32Array(nextCap);
      const nextDists = new Uint32Array(nextCap);
      nextCells.set(this.cells);
      nextDists.set(this.dists);
      this.cells = nextCells;
      this.dists = nextDists;
    }

    let i = this.size++;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.dists[parent] <= dist) break;
      this.cells[i] = this.cells[parent];
      this.dists[i] = this.dists[parent];
      i = parent;
    }
    this.cells[i] = cell;
    this.dists[i] = dist;
  }

  popCell() {
    const topCell = this.cells[0];
    const lastIdx = --this.size;
    if (lastIdx > 0) {
      const cell = this.cells[lastIdx];
      const dist = this.dists[lastIdx];
      let i = 0;
      const half = lastIdx >> 1;
      while (i < half) {
        let left = (i << 1) + 1;
        let right = left + 1;
        if (right < lastIdx && this.dists[right] < this.dists[left]) {
          left = right;
        }
        if (dist <= this.dists[left]) break;
        this.cells[i] = this.cells[left];
        this.dists[i] = this.dists[left];
        i = left;
      }
      this.cells[i] = cell;
      this.dists[i] = dist;
    }
    return topCell;
  }
}

export class Grid {
  constructor() {
    this.cols = WORLD.cols;
    this.rows = WORLD.rows;
    this.cellSize = WORLD.cellSize;
    this.totalCells = this.cols * this.rows;

    // Layer 1: Solid walls (block pathfinding & enemies: 'standard', 'acid')
    this.wallHp = new Float32Array(this.totalCells);
    this.wallMaxHp = new Float32Array(this.totalCells);
    this.wallType = new Uint8Array(this.totalCells);
    this.wallCellCount = 0;

    // Layer 2: Walkable floor surfaces / hazards ('oil', 'fire', 'burning_oil', 'acid_puddle')
    this.surfaceType = new Uint8Array(this.totalCells);
    this.surfaceHp = new Float32Array(this.totalCells);
    this.surfaceMaxHp = new Float32Array(this.totalCells);
    this.surfaceCellCount = 0;

    // Active timed hazards (BURNING_OIL, ACID_PUDDLE) for O(active) per-frame updates
    this.timedCells = [];
    this.timedMask = new Uint8Array(this.totalCells);

    // Animated Oil+Fire chain reaction BFS frontier
    this.ignitionFrontier = [];
    this.ignitionQueued = new Uint8Array(this.totalCells);
    this.ignitionTimer = 0;
    this.flickerTimer = 0;
    this.flickerFrame = 0;

    // No-draw mask (heart + active wave spawns)
    this.noDraw = new Uint8Array(this.totalCells);

    // Unified weighted flow field
    this.dist = new Uint32Array(this.totalCells);
    this.flowX = new Float32Array(this.totalCells);
    this.flowY = new Float32Array(this.totalCells);
    this.flowTargetsWall = new Uint8Array(this.totalCells);

    this.heap = new MinHeap(this.totalCells * 3);
    this.flowDirty = true;
    this.flowSoftDirty = false;
    this.flowCooldown = 0;

    // Offscreen bitmap for solid walls
    this.wallCanvas = document.createElement('canvas');
    this.wallCanvas.width = this.cols;
    this.wallCanvas.height = this.rows;
    this.wallCtx = this.wallCanvas.getContext('2d');
    this.wallImageData = this.wallCtx.createImageData(this.cols, this.rows);
    this.wallVisualDirty = true;

    // Offscreen bitmap for floor surfaces / hazards
    this.surfaceCanvas = document.createElement('canvas');
    this.surfaceCanvas.width = this.cols;
    this.surfaceCanvas.height = this.rows;
    this.surfaceCtx = this.surfaceCanvas.getContext('2d');
    this.surfaceImageData = this.surfaceCtx.createImageData(this.cols, this.rows);
    this.surfaceVisualDirty = true;
  }

  get hasAnyDrawing() {
    return this.wallCellCount > 0 || this.surfaceCellCount > 0;
  }

  idx(cx, cy) {
    return cy * this.cols + cx;
  }

  inBounds(cx, cy) {
    return cx >= 0 && cx < this.cols && cy >= 0 && cy < this.rows;
  }

  worldToCellX(x) {
    return Math.max(0, Math.min(this.cols - 1, Math.floor(x / this.cellSize)));
  }

  worldToCellY(y) {
    return Math.max(0, Math.min(this.rows - 1, Math.floor(y / this.cellSize)));
  }

  getWallType(cx, cy) {
    if (!this.inBounds(cx, cy)) return null;
    const typeId = this.wallType[cy * this.cols + cx];
    return typeId ? WALL_TYPE_BY_ID[typeId] || 'standard' : null;
  }

  setWallCell(index, hp, typeId) {
    if (this.wallHp[index] <= 0) {
      this.wallCellCount++;
    }
    this.wallHp[index] = hp;
    this.wallMaxHp[index] = hp;
    this.wallType[index] = typeId;
  }

  setSurfaceCell(index, surfaceId, hp, trackTimed = false) {
    if (this.surfaceType[index] === SURFACE_IDS.NONE) {
      this.surfaceCellCount++;
    }
    this.surfaceType[index] = surfaceId;
    this.surfaceHp[index] = hp;
    this.surfaceMaxHp[index] = hp;
    if (trackTimed && !this.timedMask[index]) {
      this.timedMask[index] = 1;
      this.timedCells.push(index);
    }
    this.surfaceVisualDirty = true;
  }

  clearSurfaceCell(index) {
    if (this.surfaceType[index] === SURFACE_IDS.NONE) return;
    this.surfaceType[index] = SURFACE_IDS.NONE;
    this.surfaceHp[index] = 0;
    this.surfaceMaxHp[index] = 0;
    this.surfaceCellCount = Math.max(0, this.surfaceCellCount - 1);
    this.surfaceVisualDirty = true;
  }

  clearWalls() {
    this.wallHp.fill(0);
    this.wallMaxHp.fill(0);
    this.wallType.fill(0);
    this.wallCellCount = 0;

    this.surfaceType.fill(0);
    this.surfaceHp.fill(0);
    this.surfaceMaxHp.fill(0);
    this.surfaceCellCount = 0;

    this.timedCells.length = 0;
    this.timedMask.fill(0);
    this.ignitionFrontier.length = 0;
    this.ignitionQueued.fill(0);
    this.ignitionTimer = 0;

    this.flowDirty = true;
    this.flowSoftDirty = false;
    this.wallVisualDirty = true;
    this.surfaceVisualDirty = true;
  }

  /**
   * Rebuilds the no-draw mask for the heart and the upcoming wave's spawn points.
   */
  rebuildNoDrawZones(spawns) {
    this.noDraw.fill(0);

    const markCircle = (wx, wy, radius) => {
      const rSq = radius * radius;
      const minX = Math.max(0, Math.floor((wx - radius) / this.cellSize));
      const maxX = Math.min(this.cols - 1, Math.ceil((wx + radius) / this.cellSize));
      const minY = Math.max(0, Math.floor((wy - radius) / this.cellSize));
      const maxY = Math.min(this.rows - 1, Math.ceil((wy + radius) / this.cellSize));

      for (let cy = minY; cy <= maxY; cy++) {
        const py = (cy + 0.5) * this.cellSize;
        const dy = py - wy;
        for (let cx = minX; cx <= maxX; cx++) {
          const px = (cx + 0.5) * this.cellSize;
          const dx = px - wx;
          if (dx * dx + dy * dy <= rSq) {
            this.noDraw[cy * this.cols + cx] = 1;
          }
        }
      }
    };

    markCircle(HEART.x, HEART.y, HEART.noDrawRadius);
    for (const sp of spawns) {
      markCircle(sp.x, sp.y, SPAWN_NO_DRAW_RADIUS);
    }
  }

  /**
   * Paints a continuous stroke segment for either a solid wall ('standard', 'acid')
   * or a floor surface ('oil', 'fire').
   * Overpainting rules:
   * - Solid walls ('standard', 'acid') may overwrite 'oil', but never other solid walls or 'fire'.
   * - 'oil' and 'fire' only paint onto completely empty cells (they border each other cleanly).
   */
  paintStroke(
    x0,
    y0,
    x1,
    y1,
    baseWallHp,
    availableInk,
    diameterCells = BRUSH.diameterCells,
    wallTypeKey = 'standard'
  ) {
    if (availableInk <= 0) {
      return { inkSpent: 0, cellsPainted: 0, hitNoDraw: false };
    }

    const typeDef = WALL_TYPES[wallTypeKey] || WALL_TYPES.standard;
    const isSolid = Boolean(typeDef.solid);
    const inkPerCell = typeDef.inkCostPerCell || BRUSH.inkCostPerCell;
    const solidHp = Math.max(2, Math.round(baseWallHp * (typeDef.hpMultiplier || 1)));

    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const stepSize = this.cellSize * 0.35;
    const steps = Math.max(1, Math.ceil(dist / stepSize));

    const radius = Math.max(0.5, diameterCells * 0.5);
    const rSq = radius * radius;
    const evenWidth = Math.round(diameterCells) % 2 === 0;
    const span = Math.ceil(radius);

    let inkRemaining = availableInk;
    let inkSpent = 0;
    let cellsPainted = 0;
    let hitNoDraw = false;

    for (let s = 0; s <= steps; s++) {
      if (inkRemaining < inkPerCell * 0.25) break;

      const t = steps === 0 ? 0 : s / steps;
      const fx = (x0 + dx * t) / this.cellSize;
      const fy = (y0 + dy * t) / this.cellSize;

      const anchorX = evenWidth ? Math.round(fx) : Math.floor(fx) + 0.5;
      const anchorY = evenWidth ? Math.round(fy) : Math.floor(fy) + 0.5;

      const minCx = Math.max(0, Math.floor(anchorX - span));
      const maxCx = Math.min(this.cols - 1, Math.ceil(anchorX + span) - 1);
      const minCy = Math.max(0, Math.floor(anchorY - span));
      const maxCy = Math.min(this.rows - 1, Math.ceil(anchorY + span) - 1);

      for (let cy = minCy; cy <= maxCy; cy++) {
        const ody = cy + 0.5 - anchorY;
        for (let cx = minCx; cx <= maxCx; cx++) {
          const odx = cx + 0.5 - anchorX;
          if (odx * odx + ody * ody > rSq) continue;

          const index = cy * this.cols + cx;
          if (this.noDraw[index]) {
            hitNoDraw = true;
            continue;
          }

          if (isSolid) {
            // Solid walls cannot overwrite existing solid walls or fire, but may overwrite oil
            if (this.wallHp[index] > 0) continue;
            if (this.surfaceType[index] === SURFACE_IDS.FIRE) continue;
            if (inkRemaining <= 0) break;

            if (this.surfaceType[index] === SURFACE_IDS.OIL) {
              this.clearSurfaceCell(index);
            }
            this.setWallCell(index, solidHp, typeDef.id);
            cellsPainted++;

            const cost = Math.min(inkRemaining, inkPerCell);
            inkRemaining -= cost;
            inkSpent += cost;

            // Touch-friendly snap at bottom border for solid walls
            if (cy === this.rows - 2) {
              const bottomIdx = (this.rows - 1) * this.cols + cx;
              if (
                !this.noDraw[bottomIdx] &&
                this.wallHp[bottomIdx] <= 0 &&
                this.surfaceType[bottomIdx] !== SURFACE_IDS.FIRE
              ) {
                if (this.surfaceType[bottomIdx] === SURFACE_IDS.OIL) {
                  this.clearSurfaceCell(bottomIdx);
                }
                this.setWallCell(bottomIdx, solidHp, typeDef.id);
                cellsPainted++;
              }
            }
          } else {
            // Floor strokes (oil, fire) only paint onto empty cells (never overwrite walls or each other)
            if (this.wallHp[index] > 0 || this.surfaceType[index] !== SURFACE_IDS.NONE) continue;
            if (inkRemaining <= 0) break;

            const surfaceHp =
              typeDef.surfaceId === SURFACE_IDS.FIRE ? typeDef.baseCharges : 1;
            this.setSurfaceCell(index, typeDef.surfaceId, surfaceHp, false);
            cellsPainted++;

            const cost = Math.min(inkRemaining, inkPerCell);
            inkRemaining -= cost;
            inkSpent += cost;
          }
        }
      }
    }

    if (cellsPainted > 0) {
      if (isSolid) {
        this.flowDirty = true;
        this.wallVisualDirty = true;
      } else {
        this.surfaceVisualDirty = true;
      }
    }

    return { inkSpent, cellsPainted, hitNoDraw };
  }

  /**
   * Damages a specific solid wall cell.
   * If an 'acid' wall cell is destroyed, it leaves behind a timed Acid Puddle!
   */
  damageWallCell(cx, cy, damage) {
    if (!this.inBounds(cx, cy)) {
      return { hit: false, destroyed: false, damageDealt: 0, type: null };
    }
    const index = cy * this.cols + cx;
    const prevHp = this.wallHp[index];
    if (prevHp <= 0) {
      return { hit: false, destroyed: false, damageDealt: 0, type: null };
    }

    const typeKey = WALL_TYPE_BY_ID[this.wallType[index]] || 'standard';
    const damageDealt = Math.min(prevHp, damage);
    this.wallHp[index] = prevHp - damage;
    this.wallVisualDirty = true;

    if (this.wallHp[index] <= 0) {
      this.wallHp[index] = 0;
      this.wallMaxHp[index] = 0;
      this.wallType[index] = 0;
      this.wallCellCount = Math.max(0, this.wallCellCount - 1);
      this.flowDirty = true;

      // Acid wall spawns a ~3s acid puddle on destruction
      if (typeKey === 'acid') {
        const dur = WALL_TYPES.acid.puddleDuration;
        this.setSurfaceCell(index, SURFACE_IDS.ACID_PUDDLE, dur, true);
      }

      return { hit: true, destroyed: true, damageDealt, type: typeKey };
    }

    this.flowSoftDirty = true;
    return { hit: true, destroyed: false, damageDealt, type: typeKey };
  }

  /**
   * Blasts a crisp circular crater into solid walls (used by Sprenger enemies).
   * Returns destroyed standard cells too so Thorn Walls can react.
   */
  explodeWallRadius(cx, cy, radiusCells, damage = 999) {
    const r = Math.ceil(radiusCells);
    const rSq = radiusCells * radiusCells;
    let cellsDestroyed = 0;
    let totalDamageDealt = 0;

    for (let dy = -r; dy <= r; dy++) {
      const ny = cy + dy;
      if (ny < 0 || ny >= this.rows) continue;
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > rSq) continue;
        const nx = cx + dx;
        if (nx < 0 || nx >= this.cols) continue;

        const res = this.damageWallCell(nx, ny, damage);
        if (res.hit) {
          totalDamageDealt += res.damageDealt;
          if (res.destroyed) cellsDestroyed++;
        }
      }
    }

    if (cellsDestroyed > 0) {
      this.flowDirty = true;
      this.wallVisualDirty = true;
    }

    return { cellsDestroyed, totalDamageDealt };
  }

  /**
   * Wears down a walkable Fire line cell when an enemy passes through it.
   */
  wearFireCell(cx, cy, amount = 1) {
    if (!this.inBounds(cx, cy)) return;
    const index = cy * this.cols + cx;
    if (this.surfaceType[index] !== SURFACE_IDS.FIRE) return;

    this.surfaceHp[index] -= amount;
    if (this.surfaceHp[index] <= 0) {
      this.clearSurfaceCell(index);
    } else {
      this.surfaceVisualDirty = true;
    }
  }

  /**
   * Triggers a visible propagating fire chain reaction starting at an Oil cell.
   */
  igniteOilAt(cx, cy) {
    if (!this.inBounds(cx, cy)) return false;
    const index = cy * this.cols + cx;
    if (this.surfaceType[index] !== SURFACE_IDS.OIL) return false;
    if (this.ignitionQueued[index]) return false;

    this.ignitionQueued[index] = 1;
    this.ignitionFrontier.push(index);
    return true;
  }

  /**
   * Called at Wave Start: any Oil cell directly touching a Fire cell begins igniting!
   */
  triggerAdjacentOilIgnitions() {
    if (this.surfaceCellCount === 0) return;

    const cols = this.cols;
    const rows = this.rows;
    const surf = this.surfaceType;

    for (let cy = 0; cy < rows; cy++) {
      const rowOff = cy * cols;
      for (let cx = 0; cx < cols; cx++) {
        if (surf[rowOff + cx] !== SURFACE_IDS.FIRE) continue;
        for (let d = 0; d < 8; d++) {
          const nx = cx + DIRS[d].dx;
          const ny = cy + DIRS[d].dy;
          if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
          if (surf[ny * cols + nx] === SURFACE_IDS.OIL) {
            this.igniteOilAt(nx, ny);
          }
        }
      }
    }
  }

  /**
   * Advances burning oil chain reactions, timed hazards (burning oil & acid puddles),
   * and retro pixel flicker animation. Returns freshly ignited world positions for spark FX.
   */
  updateHazards(dt) {
    const freshlyIgnited = [];
    const cols = this.cols;
    const rows = this.rows;

    // 1. Propagate animated oil-fire chain reaction wave
    if (this.ignitionFrontier.length > 0) {
      this.ignitionTimer -= dt;
      if (this.ignitionTimer <= 0) {
        this.ignitionTimer = WALL_TYPES.oil.chainSpreadDelay;
        const currentRing = this.ignitionFrontier;
        this.ignitionFrontier = [];
        const burnDur = WALL_TYPES.oil.burnDuration;

        for (let i = 0; i < currentRing.length; i++) {
          const idx = currentRing[i];
          this.ignitionQueued[idx] = 0;
          if (this.surfaceType[idx] !== SURFACE_IDS.OIL) continue;

          this.setSurfaceCell(idx, SURFACE_IDS.BURNING_OIL, burnDur, true);

          const cx = idx % cols;
          const cy = (idx - cx) / cols;
          if (freshlyIgnited.length < 10 && Math.random() < 0.35) {
            freshlyIgnited.push({
              x: (cx + 0.5) * this.cellSize,
              y: (cy + 0.5) * this.cellSize,
            });
          }

          // Queue all 8 neighboring oil cells for the next wave step
          for (let d = 0; d < 8; d++) {
            const nx = cx + DIRS[d].dx;
            const ny = cy + DIRS[d].dy;
            if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
            const nIdx = ny * cols + nx;
            if (this.surfaceType[nIdx] === SURFACE_IDS.OIL && !this.ignitionQueued[nIdx]) {
              this.ignitionQueued[nIdx] = 1;
              this.ignitionFrontier.push(nIdx);
            }
          }
        }
      }
    }

    // 2. Tick down active timed hazards (BURNING_OIL and ACID_PUDDLE)
    if (this.timedCells.length > 0) {
      let write = 0;
      for (let i = 0; i < this.timedCells.length; i++) {
        const idx = this.timedCells[i];
        const sType = this.surfaceType[idx];
        if (sType !== SURFACE_IDS.BURNING_OIL && sType !== SURFACE_IDS.ACID_PUDDLE) {
          this.timedMask[idx] = 0;
          continue;
        }

        this.surfaceHp[idx] -= dt;
        if (this.surfaceHp[idx] <= 0) {
          this.timedMask[idx] = 0;
          this.clearSurfaceCell(idx);
        } else {
          this.timedCells[write++] = idx;
        }
      }
      this.timedCells.length = write;
    }

    // 3. Crisp retro pixel flicker (~10 Hz) whenever animated surfaces exist
    if (this.surfaceCellCount > 0) {
      this.flickerTimer += dt;
      if (this.flickerTimer >= 0.095) {
        this.flickerTimer = 0;
        this.flickerFrame = (this.flickerFrame + 1) & 7;
        this.surfaceVisualDirty = true;
      }
    }

    return freshlyIgnited;
  }

  hasWallAtCell(cx, cy) {
    if (!this.inBounds(cx, cy)) return false;
    return this.wallHp[cy * this.cols + cx] > 0;
  }

  /**
   * Single-pass weighted Dijkstra flow field over solid walls ('standard' & 'acid').
   * Floor surfaces ('oil', 'fire', 'burning_oil', 'acid_puddle') remain walkable.
   */
  recomputeFlowField(heartRadius) {
    const cols = this.cols;
    const rows = this.rows;
    const dist = this.dist;
    const wallHp = this.wallHp;
    const heap = this.heap;
    const wallBaseCost = SWARM.wallBaseCost * 10;
    const wallHpFactor = SWARM.wallHpCostFactor * 10;

    dist.fill(INF);
    heap.clear();

    const seedRadius = Math.max(6, heartRadius * 0.72);
    const seedRadiusSq = seedRadius * seedRadius;
    const minX = Math.max(0, Math.floor((HEART.x - seedRadius) / this.cellSize));
    const maxX = Math.min(cols - 1, Math.ceil((HEART.x + seedRadius) / this.cellSize));
    const minY = Math.max(0, Math.floor((HEART.y - seedRadius) / this.cellSize));
    const maxY = Math.min(rows - 1, Math.ceil((HEART.y + seedRadius) / this.cellSize));

    let seeded = false;
    for (let cy = minY; cy <= maxY; cy++) {
      const py = (cy + 0.5) * this.cellSize;
      const dy = py - HEART.y;
      for (let cx = minX; cx <= maxX; cx++) {
        const px = (cx + 0.5) * this.cellSize;
        const dx = px - HEART.x;
        if (dx * dx + dy * dy <= seedRadiusSq) {
          const c = cy * cols + cx;
          dist[c] = 0;
          heap.push(c, 0);
          seeded = true;
        }
      }
    }
    if (!seeded) {
      const c = this.worldToCellY(HEART.y) * cols + this.worldToCellX(HEART.x);
      dist[c] = 0;
      heap.push(c, 0);
    }

    while (heap.size > 0) {
      const curDist = heap.dists[0];
      const cur = heap.popCell();
      if (curDist > dist[cur]) continue;

      const cx = cur % cols;
      const cy = (cur - cx) / cols;

      for (let d = 0; d < 8; d++) {
        const dir = DIRS[d];
        const nx = cx + dir.dx;
        const ny = cy + dir.dy;
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;

        const nIdx = ny * cols + nx;
        const nHp = wallHp[nIdx];

        if (dir.diag && nHp <= 0) {
          if (wallHp[cy * cols + nx] > 0 || wallHp[ny * cols + cx] > 0) continue;
        }

        let stepCost = dir.cost;
        if (nHp > 0) {
          stepCost += wallBaseCost + Math.round(nHp * wallHpFactor);
        }

        const nextDist = curDist + stepCost;
        if (nextDist < dist[nIdx]) {
          dist[nIdx] = nextDist;
          heap.push(nIdx, nextDist);
        }
      }
    }

    const flowX = this.flowX;
    const flowY = this.flowY;
    const flowTargetsWall = this.flowTargetsWall;

    for (let cy = 0; cy < rows; cy++) {
      const rowOff = cy * cols;
      for (let cx = 0; cx < cols; cx++) {
        const idx = rowOff + cx;

        if (dist[idx] === 0) {
          const toHeartX = HEART.x - (cx + 0.5) * this.cellSize;
          const toHeartY = HEART.y - (cy + 0.5) * this.cellSize;
          const len = Math.hypot(toHeartX, toHeartY) || 1;
          flowX[idx] = toHeartX / len;
          flowY[idx] = toHeartY / len;
          flowTargetsWall[idx] = 0;
          continue;
        }

        let allNeighborsEmpty =
          wallHp[idx] <= 0 && cx > 0 && cx < cols - 1 && cy > 0 && cy < rows - 1;
        if (allNeighborsEmpty) {
          for (let d = 0; d < 8; d++) {
            if (wallHp[(cy + DIRS[d].dy) * cols + (cx + DIRS[d].dx)] > 0) {
              allNeighborsEmpty = false;
              break;
            }
          }
        }

        if (allNeighborsEmpty) {
          flowTargetsWall[idx] = 0;
          const gx = dist[idx - 1] - dist[idx + 1];
          const gy = dist[idx - cols] - dist[idx + cols];
          const len = Math.hypot(gx, gy);
          if (len > 0.001) {
            flowX[idx] = gx / len;
            flowY[idx] = gy / len;
            continue;
          }
        }

        let bestDist = dist[idx];
        let bestDx = 0;
        let bestDy = 0;
        let bestIsWall = 0;

        for (let d = 0; d < 8; d++) {
          const dir = DIRS[d];
          const nx = cx + dir.dx;
          const ny = cy + dir.dy;
          if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;

          const nIdx = ny * cols + nx;
          const nIsWall = wallHp[nIdx] > 0;

          if (dir.diag && !nIsWall) {
            if (wallHp[cy * cols + nx] > 0 || wallHp[ny * cols + cx] > 0) continue;
          }

          if (dist[nIdx] < bestDist) {
            bestDist = dist[nIdx];
            bestDx = dir.dx;
            bestDy = dir.dy;
            bestIsWall = nIsWall ? 1 : 0;
          }
        }

        flowTargetsWall[idx] = bestIsWall;

        if (bestDx !== 0 || bestDy !== 0) {
          const len = Math.hypot(bestDx, bestDy);
          flowX[idx] = bestDx / len;
          flowY[idx] = bestDy / len;
        } else {
          const toHeartX = HEART.x - (cx + 0.5) * this.cellSize;
          const toHeartY = HEART.y - (cy + 0.5) * this.cellSize;
          const len = Math.hypot(toHeartX, toHeartY) || 1;
          flowX[idx] = toHeartX / len;
          flowY[idx] = toHeartY / len;
        }
      }
    }

    this.flowDirty = false;
    this.flowSoftDirty = false;
    this.flowCooldown = SWARM.partialDamageFlowInterval;
  }

  /**
   * Syncs solid walls bitmap ('standard' grey & 'acid' toxic green).
   */
  syncWallCanvas() {
    if (!this.wallVisualDirty) return;

    const data = this.wallImageData.data;
    const wallHp = this.wallHp;
    const wallMaxHp = this.wallMaxHp;
    const wallType = this.wallType;
    const acidId = WALL_TYPES.acid.id;

    for (let i = 0; i < this.totalCells; i++) {
      const p = i * 4;
      const hp = wallHp[i];
      if (hp <= 0) {
        data[p + 3] = 0;
      } else {
        const ratio = wallMaxHp[i] > 0 ? Math.max(0.2, Math.min(1, hp / wallMaxHp[i])) : 1;
        if (wallType[i] === acidId) {
          // Toxic green acid wall
          data[p] = Math.round(52 + (1 - ratio) * 55);
          data[p + 1] = Math.round(176 + (1 - ratio) * 35);
          data[p + 2] = Math.round(42 + (1 - ratio) * 25);
          data[p + 3] = Math.round(145 + ratio * 110);
        } else {
          // Standard slate-grey wall
          const shade = Math.round(118 + (1 - ratio) * 48);
          data[p] = shade - 4;
          data[p + 1] = shade;
          data[p + 2] = shade + 6;
          data[p + 3] = Math.round(130 + ratio * 125);
        }
      }
    }

    this.wallCtx.putImageData(this.wallImageData, 0, 0);
    this.wallVisualDirty = false;
  }

  /**
   * Syncs floor surfaces bitmap (oil, flickering fire, burning oil chain, acid puddles).
   */
  syncSurfaceCanvas() {
    if (!this.surfaceVisualDirty) return;

    const data = this.surfaceImageData.data;
    const surf = this.surfaceType;
    const sHp = this.surfaceHp;
    const sMax = this.surfaceMaxHp;
    const frame = this.flickerFrame;

    for (let i = 0; i < this.totalCells; i++) {
      const p = i * 4;
      const st = surf[i];
      if (st === SURFACE_IDS.NONE) {
        data[p + 3] = 0;
        continue;
      }

      const hash = ((i * 2654435761) >>> 24) + frame * 37;

      if (st === SURFACE_IDS.OIL) {
        // Dark glossy brown-black oil slick with subtle sheen pixels
        const sheen = (hash & 15) === 0;
        data[p] = sheen ? 82 : 44;
        data[p + 1] = sheen ? 64 : 32;
        data[p + 2] = sheen ? 48 : 22;
        data[p + 3] = 220;
      } else if (st === SURFACE_IDS.FIRE) {
        // Flickering orange/red/yellow fire line
        const phase = hash & 3;
        if (phase === 0) {
          data[p] = 255;
          data[p + 1] = 224;
          data[p + 2] = 74;
        } else if (phase === 1) {
          data[p] = 255;
          data[p + 1] = 115;
          data[p + 2] = 22;
        } else {
          data[p] = 235;
          data[p + 1] = 52;
          data[p + 2] = 18;
        }
        data[p + 3] = 245;
      } else if (st === SURFACE_IDS.BURNING_OIL) {
        // Roaring blazing fire chain reaction fading near burnout
        const ratio = sMax[i] > 0 ? Math.max(0.15, Math.min(1, sHp[i] / sMax[i])) : 1;
        const phase = hash & 3;
        if (phase === 0 && ratio > 0.35) {
          data[p] = 255;
          data[p + 1] = 235;
          data[p + 2] = 92;
        } else if (phase <= 2) {
          data[p] = 255;
          data[p + 1] = Math.round(100 + ratio * 45);
          data[p + 2] = 20;
        } else {
          data[p] = 215;
          data[p + 1] = 36;
          data[p + 2] = 16;
        }
        data[p + 3] = Math.round(125 + ratio * 130);
      } else if (st === SURFACE_IDS.ACID_PUDDLE) {
        // Bubbling bright toxic-green acid puddle fading over ~3s
        const ratio = sMax[i] > 0 ? Math.max(0.15, Math.min(1, sHp[i] / sMax[i])) : 1;
        const bubble = (hash & 7) === 0;
        data[p] = bubble ? 175 : 88;
        data[p + 1] = bubble ? 255 : 228;
        data[p + 2] = bubble ? 110 : 54;
        data[p + 3] = Math.round(90 + ratio * 150);
      }
    }

    this.surfaceCtx.putImageData(this.surfaceImageData, 0, 0);
    this.surfaceVisualDirty = false;
  }
}
