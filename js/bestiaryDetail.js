// ============================================================================
// Bestiarium-Detailansicht: 3-Frame-Sprite-Sheet-Slicing, Anti-Jitter,
// Ping-Pong-Idle-Loop, Retro-LCD-Bodenschatten & Graceful Boss-Fallback
// ============================================================================
import { BESTIARY_DETAIL_ASSETS, getBestiaryDetailAsset } from './bestiary.js';
import { renderBestiarySprite } from './sprites.js';

const DETAIL_ASSET_BASE = 'assets/bestiary/';
const PING_PONG_SEQUENCE = [0, 1, 2, 1];
const FRAME_DURATION_MS = 205; // ~190–220 ms RPG-Idle-Tempo
const STAGE_RES = 160; // Exaktes quadratisches Bühnen-Canvas (160x160 px)
const PRELOAD_CONCURRENCY = 3;

// In-Memory-Cache für bereits geladene & vermessene Sprite-Sheets
// Map<url, { status: 'loading' | 'ready' | 'error', data?: AnalyzedSheet, promise?: Promise }>
const sheetCache = new Map();
let preloadStarted = false;

/**
 * Vermisst einmalig die sichtbaren (nicht-transparenten) Pixel aller 3 Frames auf einem
 * kompakten Offscreen-Canvas (384x128 -> < 0.5 ms Analysezeit statt 4 Mio. Pixel auf Mobile!).
 */
function analyzeThreeFrameSheet(img) {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const srcFrameW = srcW / 3;
  const srcFrameH = srcH;

  // Kompakte Analyse-Größe mit ganzzahligem Verhältnis pro Frame
  const sampleFrameW = Math.min(128, Math.max(32, Math.round(srcFrameW)));
  const sampleW = sampleFrameW * 3;
  const sampleH = Math.max(32, Math.round((srcFrameH / srcFrameW) * sampleFrameW));

  const off = document.createElement('canvas');
  off.width = sampleW;
  off.height = sampleH;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, sampleW, sampleH);
  ctx.drawImage(img, 0, 0, sampleW, sampleH);

  let pixels;
  try {
    pixels = ctx.getImageData(0, 0, sampleW, sampleH).data;
  } catch {
    // Fallback bei fehlendem Pixel-Zugriff: volle Frame-Box nutzen
    const fallbackFrames = [0, 1, 2].map(() => ({
      minX: 0,
      maxX: srcFrameW - 1,
      minY: 0,
      maxY: srcFrameH - 1,
      w: srcFrameW,
      h: srcFrameH,
      centerX: srcFrameW * 0.5,
      bottomY: srcFrameH - 1,
    }));
    return {
      img,
      srcFrameW,
      srcFrameH,
      frames: fallbackFrames,
      sharedMinY: 0,
      sharedMaxY: srcFrameH - 1,
      sharedH: srcFrameH,
      maxFrameW: srcFrameW,
      minBottomY: srcFrameH - 1,
      maxBottomY: srcFrameH - 1,
    };
  }

  const scaleX = srcFrameW / sampleFrameW;
  const scaleY = srcFrameH / sampleH;
  const frames = [];

  let sharedMinY = Infinity;
  let sharedMaxY = -1;
  let maxFrameW = 1;
  let minBottomY = Infinity;
  let maxBottomY = -1;

  for (let f = 0; f < 3; f++) {
    const startX = f * sampleFrameW;
    let minX = sampleFrameW;
    let maxX = -1;
    let minY = sampleH;
    let maxY = -1;

    for (let y = 0; y < sampleH; y++) {
      const rowOff = y * sampleW;
      for (let x = 0; x < sampleFrameW; x++) {
        const a = pixels[(rowOff + startX + x) * 4 + 3];
        if (a > 24) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      minX = 0;
      maxX = sampleFrameW - 1;
      minY = 0;
      maxY = sampleH - 1;
    }

    // Leicht nach außen gerundete Quellkoordinaten, damit kein Randpixel abgeschnitten wird
    const sMinX = Math.max(0, Math.floor(minX * scaleX));
    const sMaxX = Math.min(srcFrameW - 1, Math.ceil((maxX + 1) * scaleX) - 1);
    const sMinY = Math.max(0, Math.floor(minY * scaleY));
    const sMaxY = Math.min(srcFrameH - 1, Math.ceil((maxY + 1) * scaleY) - 1);
    const w = Math.max(1, sMaxX - sMinX + 1);
    const h = Math.max(1, sMaxY - sMinY + 1);

    if (sMinY < sharedMinY) sharedMinY = sMinY;
    if (sMaxY > sharedMaxY) sharedMaxY = sMaxY;
    if (w > maxFrameW) maxFrameW = w;
    if (sMaxY < minBottomY) minBottomY = sMaxY;
    if (sMaxY > maxBottomY) maxBottomY = sMaxY;

    frames.push({
      minX: sMinX,
      maxX: sMaxX,
      minY: sMinY,
      maxY: sMaxY,
      w,
      h,
      centerX: (sMinX + sMaxX + 1) * 0.5,
      bottomY: sMaxY,
    });
  }

  return {
    img,
    srcFrameW,
    srcFrameH,
    frames,
    sharedMinY,
    sharedMaxY,
    sharedH: Math.max(1, sharedMaxY - sharedMinY + 1),
    maxFrameW,
    minBottomY,
    maxBottomY,
  };
}

/**
 * Lädt ein 3-Frame-Detail-PNG mit In-Memory-Cache und sauberem onload/onerror-Handling.
 */
function loadDetailSheet(fileName) {
  if (!fileName) return Promise.resolve(null);
  const url = `${DETAIL_ASSET_BASE}${fileName}`;
  const cached = sheetCache.get(url);
  if (cached) {
    if (cached.status === 'ready') return Promise.resolve(cached.data);
    if (cached.status === 'error') return Promise.resolve(null);
    return cached.promise;
  }

  const record = { status: 'loading', data: null, promise: null };
  record.promise = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth < 3 || img.naturalHeight < 1) {
        record.status = 'error';
        resolve(null);
        return;
      }
      record.data = analyzeThreeFrameSheet(img);
      record.status = 'ready';
      resolve(record.data);
    };
    img.onerror = () => {
      record.status = 'error';
      resolve(null);
    };
    img.src = url;
  });

  sheetCache.set(url, record);
  return record.promise;
}

/**
 * Lädt alle 20 Bestiarium-Detail-PNGs (11 Gegner + 9 Bosse) non-blocking im Hintergrund vor
 * und berechnet die Bounding-Box-/Anti-Jitter-Daten direkt beim Laden für verzögerungsfreies Öffnen.
 */
export function preloadAllBestiaryDetailSheets() {
  if (preloadStarted) return;
  preloadStarted = true;

  const files = [];
  const seen = new Set();
  for (const cfg of Object.values(BESTIARY_DETAIL_ASSETS)) {
    if (cfg && cfg.file && !seen.has(cfg.file)) {
      seen.add(cfg.file);
      files.push(cfg.file);
    }
  }
  if (files.length === 0) return;

  let cursor = 0;
  const runWorker = () => {
    if (cursor >= files.length) return;
    const fileName = files[cursor++];
    loadDetailSheet(fileName).finally(() => {
      if (cursor < files.length) {
        window.setTimeout(runWorker, 16);
      }
    });
  };

  const workerCount = Math.min(PRELOAD_CONCURRENCY, files.length);
  for (let i = 0; i < workerCount; i++) {
    window.setTimeout(runWorker, i * 25);
  }
}

/**
 * Zeichnet einen scharfen, ovalen, geditherten Retro-LCD-Pixel-Bodenschatten (kein CSS-Blur!).
 */
function drawDitheredGroundShadow(ctx, cx, cy, rx, ry, lightFactor = 0) {
  const step = 2; // 2x2 px scharfe Retro-LCD-Blöcke
  const startX = Math.floor((cx - rx) / step) * step;
  const endX = Math.ceil((cx + rx) / step) * step;
  const startY = Math.floor((cy - ry) / step) * step;
  const endY = Math.ceil((cy + ry) / step) * step;

  for (let y = startY; y <= endY; y += step) {
    const dy = (y + step * 0.5 - cy) / Math.max(1, ry);
    const dySq = dy * dy;
    if (dySq > 1.0) continue;

    for (let x = startX; x <= endX; x += step) {
      const dx = (x + step * 0.5 - cx) / Math.max(1, rx);
      const distSq = dx * dx + dySq;
      if (distSq > 1.0) continue;

      const checker = (((x / step) + (y / step)) & 1) === 0;
      const innerCore = distSq <= 0.44 - lightFactor * 0.16;

      if (innerCore) {
        // Satter dunkler Kern (leicht gelockert bei maximaler Schwebehöhe)
        ctx.fillStyle = lightFactor > 0.55 && !checker ? '#384830' : '#162014';
        ctx.globalAlpha = lightFactor > 0.55 ? 0.52 : 0.68;
        ctx.fillRect(x, y, step, step);
      } else if (checker) {
        // Geditherter Pixel-Rand
        ctx.fillStyle = '#384830';
        ctx.globalAlpha = lightFactor > 0.55 ? 0.36 : 0.50;
        ctx.fillRect(x, y, step, step);
      }
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Eigenständiger Controller für die Bestiarium-Detail-Bühne.
 * Verwaltet genau einen sauberen rAF-Loop (mit zuverlässigem cancelAnimationFrame beim Schließen).
 */
export class BestiaryDetailRenderer {
  constructor() {
    this.rafId = null;
    this.sessionToken = 0;
    this.activeCanvas = null;
    this.fallbackCanvas = document.createElement('canvas');
  }

  stop() {
    this.sessionToken += 1;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.activeCanvas = null;
  }

  /**
   * Startet die Detail-Animation für einen Bestiarium-Eintrag auf dem gegebenen 160x160-Canvas.
   */
  mount(canvas, entry, discovered) {
    this.stop();
    if (!canvas || !entry) return;

    canvas.width = STAGE_RES;
    canvas.height = STAGE_RES;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const token = this.sessionToken;
    this.activeCanvas = canvas;

    const typeKey = entry.isBoss ? 'boss' : entry.id;
    const bossId = entry.isBoss ? entry.id : null;
    const assetCfg = getBestiaryDetailAsset(entry.key);

    // Unentdeckter Eintrag: statische dunkle Silhouette mit "?" + dezenter Bodenschatten
    if (!discovered) {
      this._renderFallbackFrame(ctx, typeKey, bossId, 0, true, assetCfg);
      return;
    }

    const isBoss = Boolean(entry.isBoss);

    // Kein Detail-Asset konfiguriert -> direkt Pixel-Sprite-Fallback starten
    if (!assetCfg.file) {
      this._renderFallbackFrame(ctx, typeKey, bossId, 0, false, assetCfg);
      this._startFallbackLoop(ctx, typeKey, bossId, assetCfg, token);
      return;
    }

    const url = `${DETAIL_ASSET_BASE}${assetCfg.file}`;
    const cached = sheetCache.get(url);

    // Bereits vorgeladen -> sofort ohne 1 Frame Verzögerung und ohne Fallback-Blitzen rendern!
    if (cached && cached.status === 'ready' && cached.data) {
      this._renderSheetFrame(ctx, cached.data, 0, assetCfg, isBoss);
      this._startSheetLoop(ctx, cached.data, assetCfg, isBoss, token);
      return;
    }

    // Datei wirklich nicht vorhanden / Ladefehler -> Fallback anzeigen
    if (cached && cached.status === 'error') {
      this._renderFallbackFrame(ctx, typeKey, bossId, 0, false, assetCfg);
      this._startFallbackLoop(ctx, typeKey, bossId, assetCfg, token);
      return;
    }

    // Noch am Laden: Bühne sauber leer halten (KEIN kurzes Aufblitzen des alten Mini-Sprites!)
    ctx.clearRect(0, 0, STAGE_RES, STAGE_RES);

    loadDetailSheet(assetCfg.file).then((sheet) => {
      if (token !== this.sessionToken) return; // Modal geschlossen oder gewechselt
      if (!sheet) {
        this._renderFallbackFrame(ctx, typeKey, bossId, 0, false, assetCfg);
        this._startFallbackLoop(ctx, typeKey, bossId, assetCfg, token);
        return;
      }
      this._renderSheetFrame(ctx, sheet, 0, assetCfg, isBoss);
      this._startSheetLoop(ctx, sheet, assetCfg, isBoss, token);
    });
  }

  _startSheetLoop(ctx, sheet, assetCfg, isBoss, token) {
    const startTime = performance.now();
    let lastSeqIdx = 0;

    const tick = (now) => {
      if (token !== this.sessionToken) return;
      const stepIdx = Math.floor((now - startTime) / FRAME_DURATION_MS) % PING_PONG_SEQUENCE.length;
      if (stepIdx !== lastSeqIdx) {
        lastSeqIdx = stepIdx;
        const frameIdx = PING_PONG_SEQUENCE[stepIdx];
        this._renderSheetFrame(ctx, sheet, frameIdx, assetCfg, isBoss);
      }
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  _renderSheetFrame(ctx, sheet, frameIdx, assetCfg, isBoss = false) {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, STAGE_RES, STAGE_RES);

    const f = sheet.frames[frameIdx] || sheet.frames[0];
    const floating = Boolean(assetCfg.floating);

    // Einheitliche Contain-Skalierung:
    // - Normale Gegner: ~13 % Seiten-/Ober-Padding
    // - Bosse: knapperes ~6–8 % Padding für spürbar wuchtigere Präsenz ohne Abschneiden
    const padX = Math.round(STAGE_RES * (isBoss ? 0.065 : 0.13));
    const padTop = Math.round(STAGE_RES * (isBoss ? 0.06 : 0.12));
    const padBottom = Math.round(
      STAGE_RES * (isBoss ? (floating ? 0.145 : 0.09) : (floating ? 0.21 : 0.15))
    );
    const availW = STAGE_RES - padX * 2;
    const availH = STAGE_RES - padTop - padBottom;

    const scale = Math.min(availW / sheet.maxFrameW, availH / sheet.sharedH);
    const scaledSharedH = sheet.sharedH * scale;
    const topBase = padTop + (availH - scaledSharedH) * 0.5;

    // Horizontales Anti-Jitter: jeder Frame exakt um seine eigene Pixel-Mitte zentriert
    const destW = Math.max(1, Math.round(f.w * scale));
    const destH = Math.max(1, Math.round(f.h * scale));
    const destX = Math.round(STAGE_RES * 0.5 - (f.centerX - f.minX) * scale);
    // Vertikale Relativposition über alle 3 Frames exakt erhalten (Atmen / Schweben / Federn!)
    const destY = Math.round(topBase + (f.minY - sheet.sharedMinY) * scale);

    // Dynamischer Retro-LCD-Bodenschatten (per Code)
    if (!assetCfg.hasBakedShadow) {
      const groundBaseY = Math.round(
        topBase + scaledSharedH + (floating ? (isBoss ? 9 : 12) : -2)
      );
      const maxShadowRx = isBoss ? 62 : 54;
      const baseRx = Math.max(
        16,
        Math.min(maxShadowRx, Math.round(sheet.maxFrameW * scale * (floating ? 0.31 : 0.38)))
      );
      const baseRy = Math.max(5, Math.min(isBoss ? 12 : 11, Math.round(baseRx * 0.24)));

      let liftNorm = 0;
      if (floating) {
        const span = Math.max(1, sheet.maxBottomY - sheet.minBottomY);
        liftNorm = Math.max(0, Math.min(1, (sheet.maxBottomY - f.bottomY) / span));
      }

      const rx = Math.max(12, Math.round(baseRx * (1 - liftNorm * 0.20)));
      const ry = Math.max(4, Math.round(baseRy * (1 - liftNorm * 0.16)));
      const shadowY = Math.min(STAGE_RES - ry - 4, groundBaseY);

      drawDitheredGroundShadow(ctx, STAGE_RES * 0.5, shadowY, rx, ry, liftNorm);
    }

    // Scharfes Pixel-Slicing direkt aus dem 3-Frame-Sheet
    const srcX = frameIdx * sheet.srcFrameW + f.minX;
    ctx.drawImage(
      sheet.img,
      srcX,
      f.minY,
      f.w,
      f.h,
      destX,
      destY,
      destW,
      destH
    );
  }

  _startFallbackLoop(ctx, typeKey, bossId, assetCfg, token) {
    let lastDraw = 0;
    const tick = (now) => {
      if (token !== this.sessionToken) return;
      if (now - lastDraw >= 120) {
        lastDraw = now;
        this._renderFallbackFrame(ctx, typeKey, bossId, now * 0.001, false, assetCfg);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _renderFallbackFrame(ctx, typeKey, bossId, timeSec, silhouette, assetCfg) {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, STAGE_RES, STAGE_RES);

    const spriteRes = 36;
    renderBestiarySprite(this.fallbackCanvas, typeKey, bossId, timeSec, {
      silhouette,
      size: spriteRes,
    });

    // Ganzzahlig 3x hochskaliert (108x108 px -> ~16 % Padding im 160x160-Rahmen!)
    const drawSize = spriteRes * 3;
    const floating = Boolean(assetCfg?.floating);
    const bobOffset = !silhouette && floating ? Math.round(Math.sin(timeSec * 4.5) * 3) : 0;
    const dx = Math.round((STAGE_RES - drawSize) * 0.5);
    const dy = Math.round((STAGE_RES - drawSize) * 0.5) - (floating ? 6 : 4) + bobOffset;

    if (!assetCfg?.hasBakedShadow) {
      const liftNorm = floating ? (3 - bobOffset) / 6 : 0;
      const rx = Math.round((silhouette ? 30 : 38) * (1 - liftNorm * 0.16));
      const ry = Math.round(8 * (1 - liftNorm * 0.12));
      const shadowY = floating ? 136 : 130;
      drawDitheredGroundShadow(ctx, STAGE_RES * 0.5, shadowY, rx, ry, liftNorm);
    }

    ctx.drawImage(this.fallbackCanvas, 0, 0, spriteRes, spriteRes, dx, dy, drawSize, drawSize);
  }
}
