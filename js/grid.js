import {
  WORLD,
  HEART,
  BRUSH,
  SPAWN_NO_DRAW_RADIUS,
  SWARM,
  WALL_TYPES,
  WALL_TYPE_BY_ID,
  SURFACE_IDS,
  STEEL_CORRIDOR,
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

    // Layer 1: Solid walls ('standard', 'steel')
    this.wallHp = new Float32Array(this.totalCells);
    this.wallMaxHp = new Float32Array(this.totalCells);
    this.wallType = new Uint8Array(this.totalCells);
    this.wallCellCount = 0;

    // Static Electro-Fence charge on Steel wall cells (seconds remaining)
    this.steelCharged = new Float32Array(this.totalCells);
    this.chargedSteelCells = [];

    // Synergy Glüh-Barriere (Stahl + Feuer): red-hot glowing Steel wall cells (seconds remaining)
    this.steelHeated = new Float32Array(this.totalCells);
    this.heatedSteelCells = [];

    // Layer 2: Walkable floor surfaces / hazards ('oil', 'fire', 'burning_oil', 'acid_puddle', 'lightning', 'ice', 'gravity')
    this.surfaceType = new Uint8Array(this.totalCells);
    this.surfaceHp = new Float32Array(this.totalCells);
    this.surfaceMaxHp = new Float32Array(this.totalCells);
    this.surfaceCellCount = 0;

    // Cached Gravity field cells for fast O(active) lateral attraction & Hochspannungs-Pol queries
    this.gravityCells = [];
    this.gravityDirty = true;
    this.gravityCellCount = 0;

    // Per-wave destroyed solid wall counter (used by Schrott-Verwerter card)
    this.destroyedWallCount = 0;

    // Active timed hazards (BURNING_OIL, ACID_PUDDLE) for O(active) per-frame updates
    this.timedCells = [];
    this.timedMask = new Uint8Array(this.totalCells);

    // Animated Oil+Fire chain reaction BFS frontier (enemy-triggered Inferno)
    this.ignitionFrontier = [];
    this.ignitionQueued = new Uint8Array(this.totalCells);
    this.ignitionTimer = 0;
    this.burningOilDuration = WALL_TYPES.oil.burnDuration;
    this.flickerTimer = 0;
    this.flickerFrame = 0;
    this.dropoutSolidCells = 0;
    this.dropoutGapCells = 0;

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

  hasSolidWalls() {
    return this.wallCellCount > 0;
  }

  /**
   * Returns true if at least one destructible (non-steel) solid wall cell exists
   * for the "Mauer-Erbe" wave event (indestructible Steel walls are never inherited!).
   */
  hasInheritableWalls() {
    if (this.wallCellCount <= 0) return false;
    const steelId = WALL_TYPES.steel.id;
    for (let i = 0; i < this.totalCells; i++) {
      if (this.wallHp[i] > 0 && this.wallType[i] !== steelId) return true;
    }
    return false;
  }

  clearSurfacesOnly() {
    this.surfaceType.fill(0);
    this.surfaceHp.fill(0);
    this.surfaceMaxHp.fill(0);
    this.surfaceCellCount = 0;
    this.gravityCells.length = 0;
    this.gravityCellCount = 0;
    this.gravityDirty = true;

    this.timedCells.length = 0;
    this.timedMask.fill(0);
    this.ignitionFrontier.length = 0;
    this.ignitionQueued.fill(0);
    this.ignitionTimer = 0;
    this.burningOilDuration = WALL_TYPES.oil.burnDuration;

    this.steelCharged.fill(0);
    this.chargedSteelCells.length = 0;
    this.steelHeated.fill(0);
    this.heatedSteelCells.length = 0;

    this.flowDirty = true;
    this.wallVisualDirty = true;
    this.surfaceVisualDirty = true;
  }

  /**
   * Captures only destructible solid walls for "Mauer-Erbe" (indestructible Steel walls
   * are intentionally stripped so 2x Steel can never seal the arena left-to-right!).
   */
  captureWallSnapshot() {
    const wallHp = new Float32Array(this.totalCells);
    const wallMaxHp = new Float32Array(this.totalCells);
    const wallType = new Uint8Array(this.totalCells);
    const steelId = WALL_TYPES.steel.id;
    let wallCellCount = 0;

    for (let i = 0; i < this.totalCells; i++) {
      if (this.wallHp[i] > 0 && this.wallType[i] !== steelId) {
        wallHp[i] = this.wallHp[i];
        wallMaxHp[i] = this.wallMaxHp[i];
        wallType[i] = this.wallType[i];
        wallCellCount++;
      }
    }

    if (wallCellCount === 0) return null;
    return { wallHp, wallMaxHp, wallType, wallCellCount };
  }

  restoreWallSnapshot(snap) {
    if (!snap || !snap.wallCellCount) {
      this.clearWalls();
      return;
    }
    this.wallHp.set(snap.wallHp);
    this.wallMaxHp.set(snap.wallMaxHp);
    this.wallType.set(snap.wallType);
    this.wallCellCount = snap.wallCellCount;
    this.clearSurfacesOnly();
  }

  /**
   * Compact sparse serializer for Run Auto-Save in localStorage (Mauer-Erbe snapshot).
   */
  serializeWallSnapshot(snap) {
    if (!snap || !snap.wallCellCount) return null;
    const entries = [];
    for (let i = 0; i < snap.wallHp.length; i++) {
      if (snap.wallHp[i] > 0) {
        entries.push([i, Math.round(snap.wallHp[i] * 10) / 10, Math.round(snap.wallMaxHp[i] * 10) / 10, snap.wallType[i]]);
      }
    }
    return entries.length > 0 ? entries : null;
  }

  deserializeWallSnapshot(entries) {
    if (!Array.isArray(entries) || entries.length === 0) return null;
    const wallHp = new Float32Array(this.totalCells);
    const wallMaxHp = new Float32Array(this.totalCells);
    const wallType = new Uint8Array(this.totalCells);
    let wallCellCount = 0;
    for (let k = 0; k < entries.length; k++) {
      const [idx, hp, maxHp, type] = entries[k];
      if (idx >= 0 && idx < this.totalCells && hp > 0 && type !== WALL_TYPES.steel.id) {
        wallHp[idx] = hp;
        wallMaxHp[idx] = maxHp || hp;
        wallType[idx] = type || WALL_TYPES.standard.id;
        wallCellCount++;
      }
    }
    return wallCellCount > 0 ? { wallHp, wallMaxHp, wallType, wallCellCount } : null;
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
    const prev = this.surfaceType[index];
    if (prev === SURFACE_IDS.NONE) {
      this.surfaceCellCount++;
    }
    if (prev === SURFACE_IDS.GRAVITY && surfaceId !== SURFACE_IDS.GRAVITY) {
      this.gravityCellCount = Math.max(0, this.gravityCellCount - 1);
      this.gravityDirty = true;
    } else if (prev !== SURFACE_IDS.GRAVITY && surfaceId === SURFACE_IDS.GRAVITY) {
      this.gravityCellCount++;
      this.gravityDirty = true;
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
    const prev = this.surfaceType[index];
    if (prev === SURFACE_IDS.NONE) return;
    if (prev === SURFACE_IDS.GRAVITY) {
      this.gravityCellCount = Math.max(0, this.gravityCellCount - 1);
      this.gravityDirty = true;
    }
    this.surfaceType[index] = SURFACE_IDS.NONE;
    this.surfaceHp[index] = 0;
    this.surfaceMaxHp[index] = 0;
    this.surfaceCellCount = Math.max(0, this.surfaceCellCount - 1);
    this.surfaceVisualDirty = true;
  }

  resetWaveStats() {
    this.destroyedWallCount = 0;
  }

  syncGravityCells() {
    if (!this.gravityDirty) return;
    this.gravityCells.length = 0;
    if (this.gravityCellCount > 0) {
      const cols = this.cols;
      const cs = this.cellSize;
      const surf = this.surfaceType;
      for (let i = 0; i < this.totalCells; i++) {
        if (surf[i] === SURFACE_IDS.GRAVITY) {
          const cx = i % cols;
          const cy = (i - cx) / cols;
          this.gravityCells.push({
            idx: i,
            cx,
            cy,
            x: (cx + 0.5) * cs,
            y: (cy + 0.5) * cs,
          });
        }
      }
      this.gravityCellCount = this.gravityCells.length;
    }
    this.gravityDirty = false;
  }

  /**
   * Finds the closest Gravity line cell within `maxRadius` px of (wx, wy).
   * Returns { dx, dy, dist, cx, cy, idx } or null.
   */
  findGravityPull(wx, wy, maxRadius) {
    if (this.gravityCellCount <= 0) return null;
    this.syncGravityCells();
    const list = this.gravityCells;
    const n = list.length;
    if (n === 0) return null;

    const maxSq = maxRadius * maxRadius;
    const stride = n > 120 ? 2 : 1;
    let bestSq = maxSq + 1;
    let best = null;

    for (let i = 0; i < n; i += stride) {
      const g = list[i];
      const dx = g.x - wx;
      const dy = g.y - wy;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = g;
      }
    }

    if (!best) return null;
    const dist = Math.sqrt(bestSq);
    return {
      dx: best.x - wx,
      dy: best.y - wy,
      dist,
      cx: best.cx,
      cy: best.cy,
      idx: best.idx,
    };
  }

  hasGravityNear(wx, wy, radiusPx) {
    return this.findGravityPull(wx, wy, radiusPx) !== null;
  }

  clearWalls() {
    this.wallHp.fill(0);
    this.wallMaxHp.fill(0);
    this.wallType.fill(0);
    this.wallCellCount = 0;

    this.steelCharged.fill(0);
    this.chargedSteelCells.length = 0;
    this.steelHeated.fill(0);
    this.heatedSteelCells.length = 0;

    this.surfaceType.fill(0);
    this.surfaceHp.fill(0);
    this.surfaceMaxHp.fill(0);
    this.surfaceCellCount = 0;
    this.gravityCells.length = 0;
    this.gravityCellCount = 0;
    this.gravityDirty = true;
    this.destroyedWallCount = 0;

    this.timedCells.length = 0;
    this.timedMask.fill(0);
    this.ignitionFrontier.length = 0;
    this.ignitionQueued.fill(0);
    this.ignitionTimer = 0;
    this.burningOilDuration = WALL_TYPES.oil.burnDuration;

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
   * Resets per-stroke dropout rhythm at the beginning of each stroke (Tinten-Aussetzer curse).
   * Guarantees regular 3–6 grid-cell-wide visible gaps (~2–4 per normal line).
   */
  resetDropoutState() {
    this.dropoutGapCells = 0;
    this.dropoutSolidCells = 4.5 + Math.random() * 5.0;
  }

  /**
   * Paints a continuous stroke segment for either a solid wall ('standard', 'steel')
   * or a walkable floor surface ('oil', 'fire', 'acid', 'poison', 'lightning').
   * Optional `strokeLog` Map captures pre-stroke cell snapshots for exact Undo.
   */
  paintStroke(
    x0,
    y0,
    x1,
    y1,
    baseWallHp,
    availableInk,
    diameterCells = BRUSH.diameterCells,
    wallTypeKey = 'standard',
    inkDropouts = false,
    strokeLog = null,
    inkCostMult = 1
  ) {
    if (availableInk <= 0) {
      return { inkSpent: 0, cellsPainted: 0, hitNoDraw: false };
    }

    const typeDef = WALL_TYPES[wallTypeKey] || WALL_TYPES.standard;
    const isSolid = Boolean(typeDef.solid);
    const isSteel = Boolean(typeDef.indestructible);
    // Strichdicke-Upgrades (z. B. Dickere Mauern / Koloss-Bollwerk) dürfen KEINE Extra-Tinte kosten:
    // Da ein dickerer Pinsel proportional zu (diameterCells / baseDiameter) mehr Zellen je Streckeneinheit malt,
    // normalisieren wir die Tintenkosten pro Zelle exakt auf die Basis-Strichdicke des jeweiligen Strich-Typs.
    const baseDiameter = typeDef.diameterCells || BRUSH.diameterCells;
    const thicknessWidthRatio = Math.max(1, diameterCells / baseDiameter);
    const inkPerCell =
      ((typeDef.inkCostPerCell || BRUSH.inkCostPerCell) * Math.max(0.2, inkCostMult)) /
      thicknessWidthRatio;
    const solidHp = isSteel
      ? 99999
      : Math.max(2, Math.round(baseWallHp * (typeDef.hpMultiplier || 1)));

    const steelMinCy = Math.floor(this.rows * STEEL_CORRIDOR.minYRatio);
    const steelMaxCy = Math.ceil(this.rows * STEEL_CORRIDOR.maxYRatio) - 1;

    const recordBefore = (idx) => {
      if (!strokeLog || strokeLog.has(idx)) return;
      strokeLog.set(idx, {
        index: idx,
        wallHp: this.wallHp[idx],
        wallMaxHp: this.wallMaxHp[idx],
        wallType: this.wallType[idx],
        surfType: this.surfaceType[idx],
        surfHp: this.surfaceHp[idx],
        surfMaxHp: this.surfaceMaxHp[idx],
      });
    };

    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const stepSize = this.cellSize * 0.35;
    const steps = Math.max(1, Math.ceil(dist / stepSize));
    const stepCells = dist / this.cellSize / steps;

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

      // Greed Curse: Tinten-Aussetzer creates nasty 3–6 grid-cell-wide open gaps regularly
      if (inkDropouts) {
        if (this.dropoutGapCells > 0) {
          this.dropoutGapCells -= stepCells;
          continue;
        }
        this.dropoutSolidCells -= stepCells;
        if (this.dropoutSolidCells <= 0) {
          // Add brush diameter so the open empty gap between painted edges is truly 3.5–6 cells wide
          const visibleGap = 3.5 + Math.random() * 2.5;
          this.dropoutGapCells = visibleGap + diameterCells;
          this.dropoutSolidCells = 6.0 + Math.random() * 6.0;
          continue;
        }
      }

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

          if (isSteel && (cy < steelMinCy || cy > steelMaxCy)) {
            hitNoDraw = true;
            continue;
          }

          const index = cy * this.cols + cx;
          if (this.noDraw[index]) {
            hitNoDraw = true;
            continue;
          }

          if (isSolid) {
            // Solid walls cannot overwrite existing solid walls, fire, or lightning (may overwrite liquids)
            if (this.wallHp[index] > 0) continue;
            if (
              this.surfaceType[index] === SURFACE_IDS.FIRE ||
              this.surfaceType[index] === SURFACE_IDS.LIGHTNING
            ) {
              continue;
            }
            if (inkRemaining <= 0) break;

            recordBefore(index);
            if (this.surfaceType[index] !== SURFACE_IDS.NONE) {
              this.clearSurfaceCell(index);
            }
            this.setWallCell(index, solidHp, typeDef.id);
            cellsPainted++;

            const cost = Math.min(inkRemaining, inkPerCell);
            inkRemaining -= cost;
            inkSpent += cost;

            // Touch-friendly snap at bottom border for normal solid walls
            if (!isSteel && cy === this.rows - 2) {
              const bottomIdx = (this.rows - 1) * this.cols + cx;
              if (
                !this.noDraw[bottomIdx] &&
                this.wallHp[bottomIdx] <= 0 &&
                this.surfaceType[bottomIdx] !== SURFACE_IDS.FIRE &&
                this.surfaceType[bottomIdx] !== SURFACE_IDS.LIGHTNING
              ) {
                recordBefore(bottomIdx);
                if (this.surfaceType[bottomIdx] !== SURFACE_IDS.NONE) {
                  this.clearSurfaceCell(bottomIdx);
                }
                this.setWallCell(bottomIdx, solidHp, typeDef.id);
                cellsPainted++;
              }
            }
          } else {
            // Walkable floor elements (oil, fire, acid, poison, lightning) paint onto empty cells
            if (this.wallHp[index] > 0 || this.surfaceType[index] !== SURFACE_IDS.NONE) continue;
            if (inkRemaining <= 0) break;

            recordBefore(index);
            const surfaceHp = typeDef.baseCharges || 1;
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
        this.flowDirty = true;
        this.surfaceVisualDirty = true;
      }
    }

    return { inkSpent, cellsPainted, hitNoDraw };
  }

  /**
   * Reverts a recorded stroke (Undo stack) to its exact pre-stroke grid state.
   */
  revertStroke(changes) {
    if (!changes || changes.length === 0) return;

    for (let i = 0; i < changes.length; i++) {
      const c = changes[i];
      const idx = c.index;

      const hadWall = this.wallHp[idx] > 0;
      const willHaveWall = c.wallHp > 0;
      if (hadWall && !willHaveWall) {
        this.wallCellCount = Math.max(0, this.wallCellCount - 1);
      } else if (!hadWall && willHaveWall) {
        this.wallCellCount++;
      }

      this.wallHp[idx] = c.wallHp;
      this.wallMaxHp[idx] = c.wallMaxHp;
      this.wallType[idx] = c.wallType;

      const hadSurf = this.surfaceType[idx] !== SURFACE_IDS.NONE;
      const willHaveSurf = c.surfType !== SURFACE_IDS.NONE;
      if (hadSurf && !willHaveSurf) {
        this.surfaceCellCount = Math.max(0, this.surfaceCellCount - 1);
      } else if (!hadSurf && willHaveSurf) {
        this.surfaceCellCount++;
      }

      this.surfaceType[idx] = c.surfType;
      this.surfaceHp[idx] = c.surfHp;
      this.surfaceMaxHp[idx] = c.surfMaxHp;
    }

    let gCount = 0;
    for (let i = 0; i < this.totalCells; i++) {
      if (this.surfaceType[i] === SURFACE_IDS.GRAVITY) gCount++;
    }
    this.gravityCellCount = gCount;
    this.gravityDirty = true;

    this.flowDirty = true;
    this.wallVisualDirty = true;
    this.surfaceVisualDirty = true;
  }

  /**
   * Damages a specific solid wall cell. Indestructible Steel walls take 0 damage.
   */
  damageWallCell(cx, cy, damage) {
    if (!this.inBounds(cx, cy)) {
      return { hit: false, destroyed: false, damageDealt: 0, type: null, indestructible: false };
    }
    const index = cy * this.cols + cx;
    const prevHp = this.wallHp[index];
    if (prevHp <= 0) {
      return { hit: false, destroyed: false, damageDealt: 0, type: null, indestructible: false };
    }

    const typeKey = WALL_TYPE_BY_ID[this.wallType[index]] || 'standard';
    if (typeKey === 'steel') {
      return { hit: true, destroyed: false, damageDealt: 0, type: 'steel', indestructible: true };
    }

    const damageDealt = Math.min(prevHp, damage);
    this.wallHp[index] = prevHp - damage;
    this.wallVisualDirty = true;

    if (this.wallHp[index] <= 0) {
      this.wallHp[index] = 0;
      this.wallMaxHp[index] = 0;
      this.wallType[index] = 0;
      this.wallCellCount = Math.max(0, this.wallCellCount - 1);
      this.destroyedWallCount++;
      this.flowDirty = true;

      return { hit: true, destroyed: true, damageDealt, type: typeKey, indestructible: false };
    }

    this.flowSoftDirty = true;
    return { hit: true, destroyed: false, damageDealt, type: typeKey, indestructible: false };
  }

  /**
   * Spawns a timed ~3s Acid Puddle around a corroded enemy's death position.
   * Honors Boss Card Zeitlupe via `durationMult` (+25 % duration).
   */
  spawnAcidPuddle(worldX, worldY, radiusCells = WALL_TYPES.acid.puddleRadiusCells, durationMult = 1) {
    const cx0 = this.worldToCellX(worldX);
    const cy0 = this.worldToCellY(worldY);
    const dur = WALL_TYPES.acid.puddleDuration * Math.max(1, durationMult);
    const r = Math.max(0, Math.ceil(radiusCells));
    const rSq = radiusCells * radiusCells + 0.35;

    for (let dy = -r; dy <= r; dy++) {
      const ny = cy0 + dy;
      if (ny < 0 || ny >= this.rows) continue;
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > rSq) continue;
        const nx = cx0 + dx;
        if (nx < 0 || nx >= this.cols) continue;
        const idx = ny * this.cols + nx;
        if (this.wallHp[idx] > 0) continue;
        if (
          this.surfaceType[idx] === SURFACE_IDS.NONE ||
          this.surfaceType[idx] === SURFACE_IDS.ACID_PUDDLE
        ) {
          this.setSurfaceCell(idx, SURFACE_IDS.ACID_PUDDLE, dur, true);
        }
      }
    }
  }

  /**
   * Consumes an Acid Puddle cluster around (cx, cy) when Säure-Verpuffung explodes it.
   */
  consumeAcidPuddleCluster(cx, cy, maxRadiusCells = 4) {
    if (!this.inBounds(cx, cy)) return 0;
    let cleared = 0;
    const rSq = maxRadiusCells * maxRadiusCells;

    for (let dy = -maxRadiusCells; dy <= maxRadiusCells; dy++) {
      const ny = cy + dy;
      if (ny < 0 || ny >= this.rows) continue;
      for (let dx = -maxRadiusCells; dx <= maxRadiusCells; dx++) {
        if (dx * dx + dy * dy > rSq) continue;
        const nx = cx + dx;
        if (nx < 0 || nx >= this.cols) continue;
        const idx = ny * this.cols + nx;
        if (this.surfaceType[idx] === SURFACE_IDS.ACID_PUDDLE) {
          this.timedMask[idx] = 0;
          this.clearSurfaceCell(idx);
          cleared++;
        }
      }
    }
    return cleared;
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
   * Boss "Der Radierer" (eraser): erases destructible solid walls & all walkable element lines
   * inside a forward cone, while sparing indestructible Steel walls!
   * Returns an array of erased world positions (capped for crisp white eraser-crumb particles).
   */
  eraseCone(originX, originY, dirX, dirY, rangePx = 54, halfAngleRad = 0.68) {
    const dirLen = Math.hypot(dirX, dirY) || 1;
    const ndx = dirX / dirLen;
    const ndy = dirY / dirLen;
    const cosLimit = Math.cos(halfAngleRad);
    const rangeSq = rangePx * rangePx;

    const minCx = Math.max(0, Math.floor((originX - rangePx) / this.cellSize));
    const maxCx = Math.min(this.cols - 1, Math.ceil((originX + rangePx) / this.cellSize));
    const minCy = Math.max(0, Math.floor((originY - rangePx) / this.cellSize));
    const maxCy = Math.min(this.rows - 1, Math.ceil((originY + rangePx) / this.cellSize));

    const steelId = WALL_TYPES.steel.id;
    const erasedPoints = [];
    let erasedWalls = 0;
    let erasedSurfaces = 0;

    for (let cy = minCy; cy <= maxCy; cy++) {
      const wy = (cy + 0.5) * this.cellSize;
      const dy = wy - originY;
      for (let cx = minCx; cx <= maxCx; cx++) {
        const wx = (cx + 0.5) * this.cellSize;
        const dx = wx - originX;
        const dSq = dx * dx + dy * dy;
        if (dSq > rangeSq || dSq < 4) continue;

        const d = Math.sqrt(dSq);
        const dot = (dx * ndx + dy * ndy) / d;
        if (dot < cosLimit) continue;

        const idx = cy * this.cols + cx;
        let didErase = false;

        // Erase destructible solid walls (spare indestructible Steel walls!)
        if (this.wallHp[idx] > 0 && this.wallType[idx] !== steelId) {
          const res = this.damageWallCell(cx, cy, 99999);
          if (res.destroyed) {
            erasedWalls++;
            didErase = true;
          }
        }

        // Erase any walkable element stroke / surface in the cone
        if (this.surfaceType[idx] !== SURFACE_IDS.NONE) {
          this.timedMask[idx] = 0;
          this.clearSurfaceCell(idx);
          erasedSurfaces++;
          didErase = true;
        }

        if (didErase && erasedPoints.length < 28 && Math.random() < 0.45) {
          erasedPoints.push({ x: wx, y: wy });
        }
      }
    }

    if (erasedWalls > 0) {
      this.flowDirty = true;
      this.wallVisualDirty = true;
    }
    if (erasedSurfaces > 0) {
      this.surfaceVisualDirty = true;
    }

    return { erasedWalls, erasedSurfaces, erasedPoints };
  }

  /**
   * Wears down a walkable floor surface cell (Oil, Fire, or Lightning) on enemy contact.
   */
  wearSurfaceCell(cx, cy, expectedSurfaceId, amount = 1) {
    if (!this.inBounds(cx, cy)) return;
    const index = cy * this.cols + cx;
    if (this.surfaceType[index] !== expectedSurfaceId) return;

    this.surfaceHp[index] -= amount;
    if (this.surfaceHp[index] <= 0) {
      this.clearSurfaceCell(index);
    } else {
      this.surfaceVisualDirty = true;
    }
  }

  wearFireCell(cx, cy, amount = 1) {
    this.wearSurfaceCell(cx, cy, SURFACE_IDS.FIRE, amount);
  }

  /**
   * Triggers a visible propagating Inferno chain reaction starting at an Oil cell
   * (exclusively triggered by a burning enemy stepping onto Oil during the wave!).
   */
  igniteOilAt(cx, cy, durationMult = 1) {
    if (!this.inBounds(cx, cy)) return false;
    const index = cy * this.cols + cx;
    if (this.surfaceType[index] !== SURFACE_IDS.OIL) return false;
    if (this.ignitionQueued[index]) return false;

    this.burningOilDuration = WALL_TYPES.oil.burnDuration * Math.max(1, durationMult);
    this.ignitionQueued[index] = 1;
    this.ignitionFrontier.push(index);
    return true;
  }

  /**
   * Ignites any Oil cells within world radius of an enemy-triggered flame burst (Feuerstoß / Napalm).
   */
  igniteOilInRadius(worldX, worldY, radiusPx, durationMult = 1) {
    const cx0 = this.worldToCellX(worldX);
    const cy0 = this.worldToCellY(worldY);
    const rCells = Math.ceil(radiusPx / this.cellSize);
    const rSq = rCells * rCells;
    let ignited = false;

    for (let dy = -rCells; dy <= rCells; dy++) {
      const ny = cy0 + dy;
      if (ny < 0 || ny >= this.rows) continue;
      for (let dx = -rCells; dx <= rCells; dx++) {
        if (dx * dx + dy * dy > rSq) continue;
        const nx = cx0 + dx;
        if (nx < 0 || nx >= this.cols) continue;
        if (this.surfaceType[ny * this.cols + nx] === SURFACE_IDS.OIL) {
          if (this.igniteOilAt(nx, ny, durationMult)) {
            ignited = true;
          }
        }
      }
    }
    return ignited;
  }

  /**
   * Called at Wave Start: static Blitz + Stahlmauer connections charge the connected
   * Steel wall as an Electro-Fence for a limited duration, consuming the touching Blitz cells.
   */
  triggerElectroFenceConnections() {
    if (this.surfaceCellCount === 0 || this.wallCellCount === 0) return 0;

    const cols = this.cols;
    const rows = this.rows;
    const surf = this.surfaceType;
    const wallType = this.wallType;
    const steelId = WALL_TYPES.steel.id;
    const electroDur = WALL_TYPES.steel.electroDuration;

    const seedSteel = [];
    const consumedBlitz = [];

    for (let cy = 0; cy < rows; cy++) {
      const rowOff = cy * cols;
      for (let cx = 0; cx < cols; cx++) {
        const idx = rowOff + cx;
        if (surf[idx] !== SURFACE_IDS.LIGHTNING) continue;

        let touchesSteel = false;
        for (let d = 0; d < 8; d++) {
          const nx = cx + DIRS[d].dx;
          const ny = cy + DIRS[d].dy;
          if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
          const nIdx = ny * cols + nx;
          if (wallType[nIdx] === steelId && this.wallHp[nIdx] > 0) {
            touchesSteel = true;
            if (this.steelCharged[nIdx] <= 0) {
              this.steelCharged[nIdx] = electroDur;
              seedSteel.push(nIdx);
            }
          }
        }

        if (touchesSteel) {
          consumedBlitz.push(idx);
        }
      }
    }

    for (let i = 0; i < consumedBlitz.length; i++) {
      this.clearSurfaceCell(consumedBlitz[i]);
    }

    if (seedSteel.length === 0) return 0;

    // Flood-fill charge across all 8-connected steel wall cells
    let head = 0;
    while (head < seedSteel.length) {
      const cur = seedSteel[head++];
      this.chargedSteelCells.push(cur);

      const cx = cur % cols;
      const cy = (cur - cx) / cols;
      for (let d = 0; d < 8; d++) {
        const nx = cx + DIRS[d].dx;
        const ny = cy + DIRS[d].dy;
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        const nIdx = ny * cols + nx;
        if (wallType[nIdx] === steelId && this.wallHp[nIdx] > 0 && this.steelCharged[nIdx] <= 0) {
          this.steelCharged[nIdx] = electroDur;
          seedSteel.push(nIdx);
        }
      }
    }

    this.wallVisualDirty = true;
    return seedSteel.length;
  }

  /**
   * Returns true if any cell within a 1-cell radius of (cx, cy) is a charged Steel Electro-Fence.
   */
  hasAdjacentChargedSteel(cx, cy) {
    if (this.chargedSteelCells.length === 0) return false;
    const minX = Math.max(0, cx - 1);
    const maxX = Math.min(this.cols - 1, cx + 1);
    const minY = Math.max(0, cy - 1);
    const maxY = Math.min(this.rows - 1, cy + 1);

    for (let ny = minY; ny <= maxY; ny++) {
      const rowOff = ny * this.cols;
      for (let nx = minX; nx <= maxX; nx++) {
        if (this.steelCharged[rowOff + nx] > 0) return true;
      }
    }
    return false;
  }

  /**
   * Synergy Glüh-Barriere (Stahl + Feuer): Fire touching a Steel wall heats the connected
   * Steel wall red-hot for 10s, consuming the touching Fire cells.
   */
  triggerHeatedSteelConnections() {
    if (this.surfaceCellCount === 0 || this.wallCellCount === 0) return 0;

    const cols = this.cols;
    const rows = this.rows;
    const surf = this.surfaceType;
    const wallType = this.wallType;
    const steelId = WALL_TYPES.steel.id;
    const heatedDur = WALL_TYPES.steel.heatedDuration || 10.0;

    const seedSteel = [];
    const consumedFire = [];

    for (let cy = 0; cy < rows; cy++) {
      const rowOff = cy * cols;
      for (let cx = 0; cx < cols; cx++) {
        const idx = rowOff + cx;
        if (surf[idx] !== SURFACE_IDS.FIRE && surf[idx] !== SURFACE_IDS.BURNING_OIL) continue;

        let touchesSteel = false;
        for (let d = 0; d < 8; d++) {
          const nx = cx + DIRS[d].dx;
          const ny = cy + DIRS[d].dy;
          if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
          const nIdx = ny * cols + nx;
          if (wallType[nIdx] === steelId && this.wallHp[nIdx] > 0) {
            touchesSteel = true;
            if (this.steelHeated[nIdx] <= 0) {
              this.steelHeated[nIdx] = heatedDur;
              seedSteel.push(nIdx);
            }
          }
        }

        if (touchesSteel && surf[idx] === SURFACE_IDS.FIRE) {
          consumedFire.push(idx);
        }
      }
    }

    for (let i = 0; i < consumedFire.length; i++) {
      this.clearSurfaceCell(consumedFire[i]);
    }

    if (seedSteel.length === 0) return 0;

    let head = 0;
    while (head < seedSteel.length) {
      const cur = seedSteel[head++];
      this.heatedSteelCells.push(cur);

      const cx = cur % cols;
      const cy = (cur - cx) / cols;
      for (let d = 0; d < 8; d++) {
        const nx = cx + DIRS[d].dx;
        const ny = cy + DIRS[d].dy;
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        const nIdx = ny * cols + nx;
        if (wallType[nIdx] === steelId && this.wallHp[nIdx] > 0 && this.steelHeated[nIdx] <= 0) {
          this.steelHeated[nIdx] = heatedDur;
          seedSteel.push(nIdx);
        }
      }
    }

    this.wallVisualDirty = true;
    return seedSteel.length;
  }

  /**
   * Returns true if any cell within a 1-cell radius of (cx, cy) is a red-hot Heated Steel wall.
   */
  hasAdjacentHeatedSteel(cx, cy) {
    if (this.heatedSteelCells.length === 0) return false;
    const minX = Math.max(0, cx - 1);
    const maxX = Math.min(this.cols - 1, cx + 1);
    const minY = Math.max(0, cy - 1);
    const maxY = Math.min(this.rows - 1, cy + 1);

    for (let ny = minY; ny <= maxY; ny++) {
      const rowOff = ny * this.cols;
      for (let nx = minX; nx <= maxX; nx++) {
        if (this.steelHeated[rowOff + nx] > 0) return true;
      }
    }
    return false;
  }

  /**
   * Advances burning oil chain reactions, timed hazards (burning oil, acid puddles,
   * charged steel electro-fence), and retro pixel flicker animation.
   */
  updateHazards(dt) {
    const freshlyIgnited = [];
    const cols = this.cols;
    const rows = this.rows;

    // 1. Propagate animated oil-fire Inferno wave
    if (this.ignitionFrontier.length > 0) {
      this.ignitionTimer -= dt;
      if (this.ignitionTimer <= 0) {
        this.ignitionTimer = WALL_TYPES.oil.chainSpreadDelay;
        const currentRing = this.ignitionFrontier;
        this.ignitionFrontier = [];
        const burnDur = this.burningOilDuration || WALL_TYPES.oil.burnDuration;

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

    // 3. Tick down charged Steel Electro-Fence timer
    if (this.chargedSteelCells.length > 0) {
      let write = 0;
      for (let i = 0; i < this.chargedSteelCells.length; i++) {
        const idx = this.chargedSteelCells[i];
        this.steelCharged[idx] -= dt;
        if (this.steelCharged[idx] <= 0) {
          this.steelCharged[idx] = 0;
          this.wallVisualDirty = true;
        } else {
          this.chargedSteelCells[write++] = idx;
        }
      }
      this.chargedSteelCells.length = write;
    }

    // 3b. Tick down heated Steel Glüh-Barriere timer
    if (this.heatedSteelCells.length > 0) {
      let write = 0;
      for (let i = 0; i < this.heatedSteelCells.length; i++) {
        const idx = this.heatedSteelCells[i];
        this.steelHeated[idx] -= dt;
        if (this.steelHeated[idx] <= 0) {
          this.steelHeated[idx] = 0;
          this.wallVisualDirty = true;
        } else {
          this.heatedSteelCells[write++] = idx;
        }
      }
      this.heatedSteelCells.length = write;
    }

    // 4. Crisp retro pixel flicker (~10 Hz) whenever animated surfaces or charged/heated steel walls exist
    const hasAnimWalls = this.chargedSteelCells.length > 0 || this.heatedSteelCells.length > 0;
    if (this.surfaceCellCount > 0 || hasAnimWalls) {
      this.flickerTimer += dt;
      if (this.flickerTimer >= 0.095) {
        this.flickerTimer = 0;
        this.flickerFrame = (this.flickerFrame + 1) & 7;
        if (this.surfaceCellCount > 0) this.surfaceVisualDirty = true;
        if (hasAnimWalls) this.wallVisualDirty = true;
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
    const wallType = this.wallType;
    const surfaceType = this.surfaceType;
    const steelId = WALL_TYPES.steel.id;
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

        // Indestructible Steel walls are impassable: enemies funnel around them!
        if (nHp > 0 && wallType[nIdx] === steelId) continue;

        if (dir.diag && nHp <= 0) {
          if (wallHp[cy * cols + nx] > 0 || wallHp[ny * cols + cx] > 0) continue;
        }

        let stepCost = dir.cost;
        if (nHp > 0) {
          stepCost += wallBaseCost + Math.round(nHp * wallHpFactor);
        } else if (surfaceType[nIdx] !== SURFACE_IDS.NONE) {
          // Very low cost on floor/effect strokes (Oil, Fire, Blitz) so enemies walk across them!
          stepCost += 12;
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
   * Syncs solid walls bitmap ('standard' grey, 'acid' green, 'poison' purple, 'steel' silver/electric).
   */
  syncWallCanvas() {
    if (!this.wallVisualDirty) return;

    const data = this.wallImageData.data;
    const wallHp = this.wallHp;
    const wallMaxHp = this.wallMaxHp;
    const wallType = this.wallType;
    const steelCharged = this.steelCharged;
    const steelHeated = this.steelHeated;
    const steelId = WALL_TYPES.steel.id;
    const frame = this.flickerFrame;

    for (let i = 0; i < this.totalCells; i++) {
      const p = i * 4;
      const hp = wallHp[i];
      if (hp <= 0) {
        data[p + 3] = 0;
      } else {
        const wType = wallType[i];
        const ratio = wallMaxHp[i] > 0 ? Math.max(0.2, Math.min(1, hp / wallMaxHp[i])) : 1;
        const hash = ((i * 2654435761) >>> 24) + frame * 37;

        if (wType === steelId) {
          // Gleaming silver steel wall; crackles cyan/yellow when charged, glows molten orange when heated!
          const charged = steelCharged[i] > 0;
          const heated = steelHeated[i] > 0;
          if (charged && (hash & 3) === 0) {
            const brightYellow = (hash & 4) === 0;
            data[p] = brightYellow ? 255 : 95;
            data[p + 1] = brightYellow ? 242 : 235;
            data[p + 2] = brightYellow ? 110 : 255;
            data[p + 3] = 255;
          } else if (heated && (hash & 3) <= 1) {
            const hotGold = (hash & 4) === 0;
            data[p] = hotGold ? 255 : 238;
            data[p + 1] = hotGold ? 210 : 98;
            data[p + 2] = hotGold ? 72 : 24;
            data[p + 3] = 255;
          } else {
            const grain = (((i * 1103515245) >>> 25) % 5) - 2; // -2..+2 subtle metallic variance
            const boost = grain === 2 ? 22 : grain * 8;
            data[p] = Math.min(250, Math.max(120, (heated ? 220 : charged ? 168 : 186) + boost));
            data[p + 1] = Math.min(250, Math.max(90, (heated ? 132 : charged ? 216 : 198) + boost));
            data[p + 2] = Math.min(255, Math.max(60, (heated ? 88 : charged ? 236 : 208) + boost));
            data[p + 3] = 255;
          }
        } else {
          // Standard LCD dark-green wall (#384830) with subtle stone masonry pixel variance
          const grain = ((((i * 2654435761) >>> 26) % 3) - 1) * 7; // -7, 0, +7
          data[p] = Math.max(24, Math.min(135, Math.round(56 + (1 - ratio) * 44) + grain));
          data[p + 1] = Math.max(34, Math.min(155, Math.round(72 + (1 - ratio) * 48) + grain));
          data[p + 2] = Math.max(22, Math.min(125, Math.round(48 + (1 - ratio) * 38) + grain));
          data[p + 3] = Math.round(155 + ratio * 100);
        }
      }
    }

    this.wallCtx.putImageData(this.wallImageData, 0, 0);
    this.wallVisualDirty = false;
  }

  /**
   * Syncs calm, cohesive floor surface bases (animated flames, arcs, bubbles & oil sheen
   * are layered smoothly in Renderer.drawAnimatedElements — no checkerboard flicker!).
   */
  syncSurfaceCanvas() {
    if (!this.surfaceVisualDirty) return;

    const data = this.surfaceImageData.data;
    const surf = this.surfaceType;
    const sHp = this.surfaceHp;
    const sMax = this.surfaceMaxHp;

    for (let i = 0; i < this.totalCells; i++) {
      const p = i * 4;
      const st = surf[i];
      if (st === SURFACE_IDS.NONE) {
        data[p + 3] = 0;
        continue;
      }

      const grain = ((((i * 2654435761) >>> 27) % 3) - 1) * 6;

      if (st === SURFACE_IDS.OIL) {
        // Calm, glossy dark brown-black oil slick base
        const wearRatio = sMax[i] > 0 ? Math.max(0.35, Math.min(1, sHp[i] / sMax[i])) : 1;
        data[p] = Math.max(20, 40 + grain);
        data[p + 1] = Math.max(14, 29 + grain);
        data[p + 2] = Math.max(10, 20 + grain);
        data[p + 3] = Math.round(130 + wearRatio * 105);
      } else if (st === SURFACE_IDS.FIRE) {
        // Rich dark glowing ember base right on the line (animated flame tongues draw above)
        data[p] = Math.min(220, 154 + grain * 2);
        data[p + 1] = Math.max(24, 42 + grain);
        data[p + 2] = 14;
        data[p + 3] = 240;
      } else if (st === SURFACE_IDS.BURNING_OIL) {
        // Deep hot ember bed for blazing oil chain reaction (flames roar above)
        const ratio = sMax[i] > 0 ? Math.max(0.18, Math.min(1, sHp[i] / sMax[i])) : 1;
        data[p] = Math.min(245, Math.round(180 + ratio * 45) + grain);
        data[p + 1] = Math.max(24, Math.round(45 + ratio * 38) + grain);
        data[p + 2] = 14;
        data[p + 3] = Math.round(135 + ratio * 115);
      } else if (st === SURFACE_IDS.ACID) {
        // Calm contiguous toxic-green acid stream
        const wearRatio = sMax[i] > 0 ? Math.max(0.35, Math.min(1, sHp[i] / sMax[i])) : 1;
        data[p] = Math.max(28, 56 + grain);
        data[p + 1] = Math.min(225, 184 + grain);
        data[p + 2] = Math.max(20, 42 + grain);
        data[p + 3] = Math.round(135 + wearRatio * 105);
      } else if (st === SURFACE_IDS.ACID_PUDDLE) {
        // Calm toxic-green puddle fading smoothly over ~3s
        const ratio = sMax[i] > 0 ? Math.max(0.18, Math.min(1, sHp[i] / sMax[i])) : 1;
        data[p] = Math.max(40, 72 + grain);
        data[p + 1] = Math.min(238, 206 + grain);
        data[p + 2] = Math.max(26, 48 + grain);
        data[p + 3] = Math.round(95 + ratio * 140);
      } else if (st === SURFACE_IDS.POISON) {
        // Calm contiguous toxic-purple poison stream
        const wearRatio = sMax[i] > 0 ? Math.max(0.35, Math.min(1, sHp[i] / sMax[i])) : 1;
        data[p] = Math.min(190, 134 + grain);
        data[p + 1] = Math.max(24, 44 + grain);
        data[p + 2] = Math.min(225, 188 + grain);
        data[p + 3] = Math.round(135 + wearRatio * 105);
      } else if (st === SURFACE_IDS.ICE) {
        // Smooth, clean cool crystal-ice fill (crisp borders & diagonal glints layer in Renderer)
        const wearRatio = sMax[i] > 0 ? Math.max(0.45, Math.min(1, sHp[i] / sMax[i])) : 1;
        data[p] = 104;
        data[p + 1] = 204;
        data[p + 2] = 236;
        data[p + 3] = Math.round(165 + wearRatio * 85);
      } else if (st === SURFACE_IDS.GRAVITY) {
        // Deep Singularity Black core (#0d0a14); Neon-Rosé Event Horizon rim & suction streaks layer in Renderer
        const wearRatio = sMax[i] > 0 ? Math.max(0.48, Math.min(1, sHp[i] / sMax[i])) : 1;
        data[p] = 13;
        data[p + 1] = 10;
        data[p + 2] = 20;
        data[p + 3] = Math.round(180 + wearRatio * 70);
      } else if (st === SURFACE_IDS.LIGHTNING) {
        // Completely transparent base: free jagged pixel electricity renders cleanly in Renderer
        data[p + 3] = 0;
      }
    }

    this.surfaceCtx.putImageData(this.surfaceImageData, 0, 0);
    this.surfaceVisualDirty = false;
  }
}
