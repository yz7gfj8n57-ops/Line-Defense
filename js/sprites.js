// ============================================================================
// Zentrale Game-Boy / Retro-LCD Pixel-Art-Sprite-Engine (Offscreen-Cached)
// - Strikte Ganzzahl-Pixel (Zero Mixels), 4 LCD-Grüntöne + max. 1–2 Option-B-Akzente
// - 11 animierte Gegnertypen (9x9 bis 16x16) & 9 massive Bosse (26x26 bis 34x34)
// - Hit-Flash, Phase-2-Schadensrisse (<50% HP), Telegraph-Glühen & Schildbruch
// ============================================================================

const LCD = {
  lightest: '#a8b896',
  highlight: '#bfcfad',
  flashBright: '#e4f2d0',
  flashMid: '#c4d9ac',
  light: '#879978',
  dark: '#384830',
  darkest: '#162014',
};

// Offscreen sprite frame cache for rock-solid 60 FPS on mobile
const frameCache = new Map();

function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function getCachedCanvas(key, w, h, drawFn) {
  const existing = frameCache.get(key);
  if (existing) return existing;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, w, h);
  frameCache.set(key, canvas);
  return canvas;
}

function drawMatrix(ctx, rows, palette, ox = 0, oy = 0, scale = 1) {
  for (let r = 0; r < rows.length; r++) {
    const line = rows[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === ' ' || ch === '.') continue;
      const col = palette[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(ox + c * scale, oy + r * scale, scale, scale);
    }
  }
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/**
 * Transforms any normal palette into a crisp Game-Boy lightest-LCD hit-flash palette.
 */
function makeFlashPalette(palette) {
  const out = {};
  for (const [k, v] of Object.entries(palette)) {
    if (k === '1') {
      out[k] = LCD.dark;
    } else if (k === '4' || k === '5' || k === '6') {
      out[k] = '#ffffff';
    } else {
      out[k] = LCD.flashBright;
    }
  }
  return out;
}

// ============================================================================
// 11 ANIMIERTE GEGNER-SPRITES (9x9 bis 16x16 logische Pixel, 2–3 Frames)
// ============================================================================
const ENEMY_SPRITES = {
  // 1. Schwarm (10x10, 2 frames: waddling little pixel critter with glowing eye)
  swarm: {
    w: 10,
    h: 10,
    fps: 7,
    palette: {
      '1': LCD.darkest,
      '2': '#24331f',
      '3': LCD.dark,
      '4': '#d93829',
    },
    frames: [
      [
        '..111111..',
        '.13322221.',
        '1322222221',
        '1224114221',
        '1222222221',
        '1222112221',
        '.12222221.',
        '..11..11..',
        '.11....11.',
        '..........',
      ],
      [
        '..........',
        '..111111..',
        '.13322221.',
        '1322222221',
        '1224114221',
        '1222222221',
        '1222112221',
        '.111..111.',
        '..11..11..',
        '..........',
      ],
    ],
  },

  // 2. Geist (12x12, 2 frames: billowing floating pixel phantom)
  ghost: {
    w: 12,
    h: 12,
    fps: 5.5,
    palette: {
      '1': '#193547',
      '2': '#8adcf5',
      '3': '#d4f6ff',
      '4': LCD.darkest,
    },
    phasedPalette: {
      '1': '#4c8fa8',
      '2': '#c2f0ff',
      '3': '#ffffff',
      '4': '#2c5b70',
    },
    frames: [
      [
        '...111111...',
        '..13322221..',
        '.1332222221.',
        '.1324122421.',
        '.1224122421.',
        '.1222222221.',
        '.1222112221.',
        '.1222222221.',
        '.1222222221.',
        '.1212212211.',
        '.1.1..1..1..',
        '............',
      ],
      [
        '............',
        '...111111...',
        '..13322221..',
        '.1332222221.',
        '.1324122421.',
        '.1224122421.',
        '.1222222221.',
        '.1222112221.',
        '.1222222221.',
        '.1122122121.',
        '..1..1..1.1.',
        '............',
      ],
    ],
  },

  // 3. Sprenger (13x13, 3 frames: round pixel bomb with animated sparkling fuse)
  sprenger: {
    w: 13,
    h: 13,
    fps: 9,
    palette: {
      '1': LCD.darkest,
      '2': '#382a24',
      '3': '#695248',
      '4': '#ff5a14',
      '5': '#fff066',
    },
    frames: [
      [
        '......54.....',
        '.....41......',
        '.....111.....',
        '...1111111...',
        '..133222221..',
        '.13322222221.',
        '.13224442221.',
        '.12245542221.',
        '.12224442221.',
        '.12222222221.',
        '..122222221..',
        '...1111111...',
        '.............',
      ],
      [
        '.....454.....',
        '......15.....',
        '.....111.....',
        '...1111111...',
        '..133222221..',
        '.13322422221.',
        '.13224542221.',
        '.12245554221.',
        '.12224542221.',
        '.12222422221.',
        '..122222221..',
        '...1111111...',
        '.............',
      ],
      [
        '.......5.....',
        '.....514.....',
        '.....111.....',
        '...1111111...',
        '..133222221..',
        '.13322222221.',
        '.13222422221.',
        '.12224442221.',
        '.12222422221.',
        '.12222222221.',
        '..122222221..',
        '...1111111...',
        '.............',
      ],
    ],
  },

  // 4. Springer (13x13, 2 frames: agile teal spring-legged leaper)
  springer: {
    w: 13,
    h: 13,
    fps: 7,
    palette: {
      '1': LCD.darkest,
      '2': '#228c6e',
      '3': '#6ce0b8',
      '4': '#e6fff5',
    },
    frames: [
      [
        '....11111....',
        '...1333331...',
        '..132222221..',
        '..124121421..',
        '..122222221..',
        '...1233321...',
        '....11111....',
        '...131.131...',
        '..131...131..',
        '...11...11...',
        '..11.....11..',
        '.............',
        '.............',
      ],
      [
        '.............',
        '....11111....',
        '...1333331...',
        '..132222221..',
        '..124121421..',
        '..122222221..',
        '...1233321...',
        '..111111111..',
        '.131.....131.',
        '..11.....11..',
        '.............',
        '.............',
        '.............',
      ],
    ],
  },

  // 5. Splitter (14x14, 3 frames: cracked pulsing twin-core amber organism)
  splitter: {
    w: 14,
    h: 14,
    fps: 6.5,
    palette: {
      '1': LCD.darkest,
      '2': '#b88318',
      '3': '#f0c441',
      '4': '#fff8b8',
    },
    frames: [
      [
        '...11111111...',
        '..1332112331..',
        '.133221122231.',
        '.132441144221.',
        '.122431134221.',
        '.122221122221.',
        '.111111111111.',
        '.122221122221.',
        '.122431134221.',
        '.122441144221.',
        '.122221122221.',
        '..1222112221..',
        '...11111111...',
        '..............',
      ],
      [
        '....11..11....',
        '..1132112311..',
        '.133221122331.',
        '.134441144431.',
        '.124431134421.',
        '.122221122221.',
        '..1111111111..',
        '.122221122221.',
        '.124431134421.',
        '.124441144421.',
        '.122221122221.',
        '..1122112211..',
        '....11..11....',
        '..............',
      ],
      [
        '...11111111...',
        '..1222112221..',
        '.132221122231.',
        '.122341143221.',
        '.122331133221.',
        '.122221122221.',
        '.111111111111.',
        '.122221122221.',
        '.122331133221.',
        '.122341143221.',
        '.122221122221.',
        '..1222112221..',
        '...11111111...',
        '..............',
      ],
    ],
  },

  // 6. Sturm-Läufer / Charger (14x14, 2 frames: hunched horned rammer)
  charger: {
    w: 14,
    h: 14,
    fps: 8.5,
    palette: {
      '1': LCD.darkest,
      '2': '#8f2d14',
      '3': '#de6228',
      '4': '#ffe852',
      '5': '#d9e3cc',
    },
    frames: [
      [
        '.11........11.',
        '1551..11..1551',
        '.151113311151.',
        '..1333223331..',
        '.132222222231.',
        '.122412214221.',
        '.122222222221.',
        '..1322112231..',
        '..1222222221..',
        '...12211221...',
        '..111....111..',
        '.11........11.',
        '..............',
        '..............',
      ],
      [
        '..............',
        '.11........11.',
        '1551..11..1551',
        '.151113311151.',
        '..1333223331..',
        '.132222222231.',
        '.122412214221.',
        '.122222222221.',
        '..1322112231..',
        '..1222222221..',
        '...111..111...',
        '....11..11....',
        '..............',
        '..............',
      ],
    ],
  },

  // 7. Heiler (14x14, 3 frames: hovering medic drone with pulsing cross)
  healer: {
    w: 14,
    h: 14,
    fps: 6,
    palette: {
      '1': LCD.darkest,
      '2': '#2b6e49',
      '3': '#5ad18a',
      '4': '#ffffff',
      '5': '#b5f7cd',
    },
    frames: [
      [
        '....111111....',
        '..1133333311..',
        '.133222222331.',
        '.132224422231.',
        '.122224422221.',
        '.122444444221.',
        '.122444444221.',
        '.122224422221.',
        '.122224422221.',
        '..1222222221..',
        '...11111111...',
        '....15..51....',
        '..............',
        '..............',
      ],
      [
        '..............',
        '....111111....',
        '..1133333311..',
        '.133225522331.',
        '.132224422231.',
        '.122544445221.',
        '.122544445221.',
        '.122224422221.',
        '.122225522221.',
        '..1222222221..',
        '...11111111...',
        '...155..551...',
        '....1....1....',
        '..............',
      ],
      [
        '....111111....',
        '..1133333311..',
        '.133222222331.',
        '.132225522231.',
        '.122225522221.',
        '.122554455221.',
        '.122554455221.',
        '.122225522221.',
        '.122225522221.',
        '..1222222221..',
        '...11111111...',
        '.....1551.....',
        '..............',
        '..............',
      ],
    ],
  },

  // 8. Phasen-Springer (14x14, 3 frames: slim dithered glitch silhouette with glowing eyes)
  phaser: {
    w: 14,
    h: 14,
    fps: 8,
    palette: {
      '1': LCD.darkest,
      '2': '#5a2b87',
      '3': '#b86ef5',
      '4': '#ffffff',
    },
    frames: [
      [
        '.....1111.....',
        '....133331....',
        '...13222231...',
        '...12411421...',
        '...12222221...',
        '..1322332231..',
        '...12222221...',
        '....123321....',
        '...1.1221.1...',
        '....12..21....',
        '...13....31...',
        '....1....1....',
        '..............',
        '..............',
      ],
      [
        '......1111....',
        '....133331....',
        '....1322231...',
        '...12411421...',
        '....1222221...',
        '...132332231..',
        '..1.1222221...',
        '....123321....',
        '....12..21.1..',
        '...12....21...',
        '....1....1....',
        '..............',
        '..............',
        '..............',
      ],
      [
        '....1111......',
        '....133331....',
        '...1322231....',
        '...12411421...',
        '...1222221....',
        '..132233231...',
        '...1222221.1..',
        '....123321....',
        '..1.12..21....',
        '...12....21...',
        '....1....1....',
        '..............',
        '..............',
        '..............',
      ],
    ],
  },

  // 9. Blitzableiter / Absorber (15x15, 3 frames: armored unit with copper coil antenna)
  absorber: {
    w: 15,
    h: 15,
    fps: 7.5,
    palette: {
      '1': LCD.darkest,
      '2': '#265c6e',
      '3': '#69b8cc',
      '4': '#d9843b', // copper coil
      '5': '#ffe852', // crackling arc tip
    },
    frames: [
      [
        '......555......',
        '.......1.......',
        '.....14441.....',
        '......141......',
        '....1144411....',
        '...133333331...',
        '..13222222231..',
        '..12251215221..',
        '..12222222221..',
        '..13223332231..',
        '..12222222221..',
        '...112222211...',
        '...111...111...',
        '...............',
        '...............',
      ],
      [
        '.....5.5.5.....',
        '......515......',
        '.....14441.....',
        '......141......',
        '....1144411....',
        '...133333331...',
        '..13222222231..',
        '..12251215221..',
        '..12222222221..',
        '..13223332231..',
        '..12222222221..',
        '...112222211...',
        '....111.111....',
        '...............',
        '...............',
      ],
      [
        '.......5.......',
        '.....5.1.5.....',
        '.....14441.....',
        '......141......',
        '....1144411....',
        '...133333331...',
        '..13222222231..',
        '..12251215221..',
        '..12222222221..',
        '..13223332231..',
        '..12222222221..',
        '...112222211...',
        '...111...111...',
        '...............',
        '...............',
      ],
    ],
  },

  // 10. Schild-Träger (15x15, 2 frames + shieldBroken variant where front tower shield vanishes!)
  schild: {
    w: 15,
    h: 15,
    fps: 5.5,
    palette: {
      '1': LCD.darkest,
      '2': LCD.dark,
      '3': '#4d78ad',
      '4': '#a6ccf2',
      '5': '#ffffff',
    },
    frames: [
      [
        '....1111111....',
        '...122222221...',
        '...125121521...',
        '..11111111111..',
        '.1444444444441.',
        '.1433335333341.',
        '.1433355533341.',
        '.1433335333341.',
        '.1433335333341.',
        '.1433333333341.',
        '..14333333341..',
        '...143333341...',
        '....1144411....',
        '.....11111.....',
        '...............',
      ],
      [
        '...............',
        '....1111111....',
        '...122222221...',
        '...125121521...',
        '..11111111111..',
        '.1444444444441.',
        '.1433335333341.',
        '.1433355533341.',
        '.1433335333341.',
        '.1433335333341.',
        '.1433333333341.',
        '..14333333341..',
        '...143333341...',
        '....1144411....',
        '.....11111.....',
      ],
    ],
    brokenFrames: [
      [
        '....1111111....',
        '...122222221...',
        '...125121521...',
        '...122222221...',
        '..12222222221..',
        '..12221112221..',
        '..12222222221..',
        '...122222221...',
        '...122111221...',
        '...122...221...',
        '...111...111...',
        '...............',
        '...............',
        '...............',
        '...............',
      ],
      [
        '...............',
        '....1111111....',
        '...122222221...',
        '...125121521...',
        '...122222221...',
        '..12222222221..',
        '..12221112221..',
        '..12222222221..',
        '...122222221...',
        '....122.221....',
        '....111.111....',
        '...............',
        '...............',
        '...............',
        '...............',
      ],
    ],
  },

  // 11. Brecher (16x16, 2 frames: massive hunched heavy tank juggernaut)
  brecher: {
    w: 16,
    h: 16,
    fps: 4.5,
    palette: {
      '1': LCD.darkest,
      '2': '#591a52',
      '3': '#9c3688',
      '4': '#ffe04d',
      '5': LCD.dark,
    },
    frames: [
      [
        '...1111111111...',
        '..133333333331..',
        '.13322222222331.',
        '.13222222222231.',
        '1322441221442231',
        '1222222222222221',
        '1225522112255221',
        '1222222222222221',
        '1322233333322231',
        '.12222222222221.',
        '.12221111112221.',
        '.1221......1221.',
        '.1111......1111.',
        '..11........11..',
        '................',
        '................',
      ],
      [
        '................',
        '...1111111111...',
        '..133333333331..',
        '.13322222222331.',
        '.13222222222231.',
        '1322441221442231',
        '1222222222222221',
        '1225522112255221',
        '1222222222222221',
        '1322233333322231',
        '.12222222222221.',
        '..12211..11221..',
        '..1111....1111..',
        '................',
        '................',
        '................',
      ],
    ],
  },
};

// ============================================================================
// 9 MASSIVE BOSS-SPRITES (26x26 bis 34x34 logische Pixel, 4 Frames + Phase 2 + Telegraph)
// ============================================================================
const BOSS_META = {
  koloss:          { w: 34, h: 34, fps: 4.5, barColor: '#c92a42' },
  schwarm_mutter:  { w: 32, h: 32, fps: 6.5, barColor: '#a844cc' },
  phasen_wanderer: { w: 30, h: 30, fps: 5.5, barColor: '#38bdf8' },
  trickster:       { w: 30, h: 30, fps: 6.5, barColor: '#f59e0b' },
  assassine:       { w: 26, h: 26, fps: 7.5, barColor: '#dc2626' },
  magier:          { w: 30, h: 30, fps: 5.5, barColor: '#6366f1' },
  schatten:        { w: 30, h: 30, fps: 5.5, barColor: '#9b59b6' },
  eraser:          { w: 32, h: 32, fps: 5.5, barColor: '#e0607e' },
  chrono:          { w: 32, h: 32, fps: 6.0, barColor: '#d9a426' },
};

export function getBossBarColor(bossId) {
  return BOSS_META[bossId]?.barColor || '#c92a2a';
}

function drawBossCracks(ctx, w, h, accent = '#ff4a4a') {
  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  // Crisp Phase-2 (<50% HP) armor cracks + intense glowing core fissures
  px(ctx, cx - 6, cy - 5, 2, 1, LCD.darkest);
  px(ctx, cx - 5, cy - 4, 2, 1, accent);
  px(ctx, cx - 4, cy - 3, 2, 2, LCD.darkest);
  px(ctx, cx + 4, cy - 6, 2, 1, LCD.darkest);
  px(ctx, cx + 3, cy - 5, 2, 1, accent);
  px(ctx, cx + 2, cy - 4, 1, 2, LCD.darkest);
  px(ctx, cx - 1, cy + 2, 2, 1, accent);
  px(ctx, cx, cy + 3, 2, 2, LCD.darkest);
}

/**
 * Procedural crisp integer-pixel renderer for all 9 massive Boss sprites (26x26–34x34).
 * Cached into offscreen canvases per (bossId, frameIdx, stateFlags) -> 0 per-frame overhead!
 */
function renderBossFrame(ctx, bossId, w, h, frame, { damaged, telegraph, flash, fastHands }) {
  const c1 = flash ? LCD.dark : LCD.darkest;
  const hi = flash ? '#ffffff' : LCD.highlight;
  const eyeGlow = flash ? '#ffffff' : telegraph ? '#ffffff' : damaged ? '#ff3b3b' : '#ffe852';

  switch (bossId) {
    case 'koloss': {
      // 34x34 Titanic horned fortress golem with stomping legs & furnace core
      const bob = frame === 1 || frame === 3 ? 1 : 0;
      const leftLegY = frame === 0 ? 25 : frame === 2 ? 27 : 26;
      const rightLegY = frame === 2 ? 25 : frame === 0 ? 27 : 26;
      const body = flash ? LCD.flashBright : '#7a1c30';
      const armor = flash ? '#ffffff' : '#b8354e';
      const trim = flash ? LCD.flashMid : LCD.dark;

      // Horns
      px(ctx, 4, 2 + bob, 4, 5, c1);
      px(ctx, 5, 3 + bob, 2, 3, hi);
      px(ctx, 26, 2 + bob, 4, 5, c1);
      px(ctx, 27, 3 + bob, 2, 3, hi);

      // Massive hunched shoulder battlements
      px(ctx, 5, 6 + bob, 24, 19, c1);
      px(ctx, 7, 7 + bob, 20, 17, body);
      px(ctx, 7, 7 + bob, 20, 3, armor);
      // Shoulder spikes
      px(ctx, 2, 9 + bob, 4, 10, c1);
      px(ctx, 3, 10 + bob, 2, 8, armor);
      px(ctx, 28, 9 + bob, 4, 10, c1);
      px(ctx, 29, 10 + bob, 2, 8, armor);

      // Visor & glowing eyes
      px(ctx, 9, 11 + bob, 16, 4, c1);
      px(ctx, 11, 12 + bob, 4, 2, eyeGlow);
      px(ctx, 19, 12 + bob, 4, 2, eyeGlow);

      // Furnace core in chest (pulses on frames 1 & 3 or telegraph)
      const coreCol = telegraph || (frame & 1) ? '#fff275' : '#ff6a14';
      px(ctx, 13, 17 + bob, 8, 5, c1);
      px(ctx, 14, 18 + bob, 6, 3, coreCol);
      px(ctx, 16, 19 + bob, 2, 1, '#ffffff');

      // Armored grate mouth & riveted trim
      px(ctx, 9, 17 + bob, 2, 5, trim);
      px(ctx, 23, 17 + bob, 2, 5, trim);

      // Heavy stomping pillar legs
      px(ctx, 7, leftLegY, 8, 6, c1);
      px(ctx, 8, leftLegY + 1, 6, 4, armor);
      px(ctx, 19, rightLegY, 8, 6, c1);
      px(ctx, 20, rightLegY + 1, 6, 4, armor);
      break;
    }

    case 'schwarm_mutter': {
      // 32x32 Winged pixel brood queen with flapping wings & pulsing hive abdomen
      const wingUp = frame === 0 || frame === 3;
      const body = flash ? LCD.flashBright : '#65217a';
      const bright = flash ? '#ffffff' : '#b256cf';
      const wingCol = flash ? LCD.flashMid : '#9b6ab0';

      // Flapping pixel wings
      const wy = wingUp ? 5 : 10;
      px(ctx, 1, wy, 9, 8, c1);
      px(ctx, 2, wy + 1, 7, 6, wingCol);
      px(ctx, 3, wy + 2, 4, 2, hi);
      px(ctx, 22, wy, 9, 8, c1);
      px(ctx, 23, wy + 1, 7, 6, wingCol);
      px(ctx, 25, wy + 2, 4, 2, hi);

      // Crowned thorax & brood abdomen
      px(ctx, 10, 4, 12, 10, c1);
      px(ctx, 11, 5, 10, 8, body);
      px(ctx, 12, 3, 2, 3, c1);
      px(ctx, 18, 3, 2, 3, c1);
      px(ctx, 11, 5, 10, 2, bright);

      // 3 glowing queen eyes
      px(ctx, 12, 8, 2, 2, eyeGlow);
      px(ctx, 15, 7, 2, 2, eyeGlow);
      px(ctx, 18, 8, 2, 2, eyeGlow);

      // Pulsing egg-sac hive abdomen
      const sacExpand = frame === 1 || frame === 2 ? 1 : 0;
      px(ctx, 9 - sacExpand, 14, 14 + sacExpand * 2, 13, c1);
      px(ctx, 10 - sacExpand, 15, 12 + sacExpand * 2, 11, body);
      // Glowing brood cells inside abdomen
      const cellGlow = telegraph ? '#ffffff' : (frame & 1) ? '#ffe852' : '#d48cff';
      px(ctx, 12, 17, 3, 3, cellGlow);
      px(ctx, 17, 17, 3, 3, cellGlow);
      px(ctx, 14, 21, 4, 3, cellGlow);
      // Legs
      px(ctx, 8, 26, 3, 4, c1);
      px(ctx, 21, 26, 3, 4, c1);
      break;
    }

    case 'phasen_wanderer': {
      // 30x30 Spectral crystal wraith with floating shards & shifting robes
      const bob = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      const body = flash ? LCD.flashBright : '#2587b8';
      const light = flash ? '#ffffff' : '#8ce4ff';

      // Orbiting crystal shards (rotate across 4 frames)
      const orbOff = [
        [2, 8, 24, 18],
        [4, 4, 22, 22],
        [24, 8, 2, 18],
        [22, 4, 4, 22],
      ][frame];
      px(ctx, orbOff[0], orbOff[1], 4, 4, c1);
      px(ctx, orbOff[0] + 1, orbOff[1] + 1, 2, 2, light);
      px(ctx, orbOff[2], orbOff[3], 4, 4, c1);
      px(ctx, orbOff[2] + 1, orbOff[3] + 1, 2, 2, light);

      // Tall angular spectral hood & mantle
      px(ctx, 9, 3 + bob, 12, 22, c1);
      px(ctx, 7, 8 + bob, 16, 15, c1);
      px(ctx, 10, 4 + bob, 10, 20, body);
      px(ctx, 8, 9 + bob, 14, 13, body);
      px(ctx, 11, 5 + bob, 8, 3, light);

      // Void face & piercing eyes
      px(ctx, 10, 9 + bob, 10, 6, c1);
      px(ctx, 11, 11 + bob, 3, 2, eyeGlow);
      px(ctx, 16, 11 + bob, 3, 2, eyeGlow);

      // Floating diamond core
      px(ctx, 13, 17 + bob, 4, 4, telegraph ? '#ffffff' : light);
      // Tattered spectral tails
      const shift = frame & 1;
      px(ctx, 8 + shift, 24 + bob, 3, 4, c1);
      px(ctx, 13, 25 + bob, 4, 4, c1);
      px(ctx, 19 - shift, 24 + bob, 3, 4, c1);
      break;
    }

    case 'trickster': {
      // 30x30 Mischievous golden jester-mask boss with bobbing bells & winking eyes
      const sway = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      const body = flash ? LCD.flashBright : '#c97810';
      const gold = flash ? '#ffffff' : '#ffd24c';
      const darkTrim = flash ? LCD.flashMid : '#4a2305';

      // Twin jester horns with bobbing bells
      px(ctx, 2 + sway, 4, 8, 5, c1);
      px(ctx, 3 + sway, 5, 6, 3, gold);
      px(ctx, 1 + sway, 8, 4, 4, c1);
      px(ctx, 2 + sway, 9, 2, 2, '#fff5a6');

      px(ctx, 20 + sway, 4, 8, 5, c1);
      px(ctx, 21 + sway, 5, 6, 3, gold);
      px(ctx, 25 + sway, 8, 4, 4, c1);
      px(ctx, 26 + sway, 9, 2, 2, '#fff5a6');

      // Mask face
      px(ctx, 7, 7, 16, 18, c1);
      px(ctx, 8, 8, 14, 16, body);
      px(ctx, 8, 8, 7, 16, gold); // classic split harlequin mask!
      px(ctx, 15, 8, 7, 16, body);

      // Winking / menacing eyes
      px(ctx, 10, 12, 3, 3, c1);
      px(ctx, 11, 13, 2, 2, eyeGlow);
      px(ctx, 17, 12, 3, frame === 2 ? 1 : 3, c1);
      if (frame !== 2) px(ctx, 17, 13, 2, 2, eyeGlow);

      // Wide jagged grin
      px(ctx, 10, 18, 10, 4, c1);
      px(ctx, 11, 19, 2, 2, '#ffffff');
      px(ctx, 14, 19, 2, 2, '#ffffff');
      px(ctx, 17, 19, 2, 2, '#ffffff');

      // Collar ruffle
      px(ctx, 6, 24, 18, 4, darkTrim);
      px(ctx, 8, 25, 3, 2, gold);
      px(ctx, 13, 25, 4, 2, '#ffffff');
      px(ctx, 19, 25, 3, 2, gold);
      break;
    }

    case 'assassine': {
      // 26x26 Sleek razor-sharp twin-blade crimson hunter
      const slash = frame === 1 || frame === 3 ? 2 : 0;
      const body = flash ? LCD.flashBright : '#8f1924';
      const bright = flash ? '#ffffff' : '#e03e3e';
      const steel = flash ? '#ffffff' : '#dce6f0';

      // Twin crossed steel blades extending outward
      px(ctx, 1, 7 - slash, 6, 3, c1);
      px(ctx, 2, 8 - slash, 4, 1, steel);
      px(ctx, 19, 7 + slash, 6, 3, c1);
      px(ctx, 20, 8 + slash, 4, 1, steel);

      // Sleek hooded cowl & angular cloak
      px(ctx, 8, 2, 10, 8, c1);
      px(ctx, 9, 3, 8, 6, body);
      px(ctx, 10, 3, 6, 2, bright);
      px(ctx, 6, 10, 14, 11, c1);
      px(ctx, 7, 11, 12, 9, body);
      px(ctx, 11, 11, 4, 9, bright);

      // Razor visor eyes
      px(ctx, 9, 6, 8, 3, c1);
      px(ctx, 10, 7, 2, 1, eyeGlow);
      px(ctx, 14, 7, 2, 1, eyeGlow);

      // Agile stride legs
      const step = frame & 1 ? 2 : 0;
      px(ctx, 7, 20 + step, 4, 4, c1);
      px(ctx, 15, 22 - step, 4, 4, c1);
      break;
    }

    case 'magier': {
      // 30x30 Hooded arcane pixel sorcerer with pulsing elemental staff
      const bob = frame === 1 || frame === 3 ? 1 : 0;
      const robe = flash ? LCD.flashBright : '#3b3299';
      const trim = flash ? '#ffffff' : '#858cf5';
      const orbCols = ['#ff6a14', '#38d9ff', '#66eb4e', '#ffe852'];
      const orbCol = telegraph ? '#ffffff' : orbCols[frame % 4];

      // Pointed wizard hat
      px(ctx, 12, 1 + bob, 6, 3, c1);
      px(ctx, 10, 4 + bob, 10, 4, c1);
      px(ctx, 7, 8 + bob, 16, 3, c1);
      px(ctx, 13, 2 + bob, 4, 2, robe);
      px(ctx, 11, 5 + bob, 8, 3, robe);
      px(ctx, 8, 9 + bob, 14, 1, trim);

      // Hooded face & arcane glowing eyes
      px(ctx, 9, 11 + bob, 12, 6, c1);
      px(ctx, 11, 13 + bob, 2, 2, eyeGlow);
      px(ctx, 17, 13 + bob, 2, 2, eyeGlow);

      // Flowing arcane robes
      px(ctx, 7, 17 + bob, 16, 11, c1);
      px(ctx, 8, 18 + bob, 14, 9, robe);
      px(ctx, 13, 18 + bob, 4, 9, trim);

      // Elemental staff on right side
      px(ctx, 24, 8, 3, 20, c1);
      px(ctx, 25, 9, 1, 18, '#a67b4b');
      px(ctx, 22, 4, 7, 6, c1);
      px(ctx, 23, 5, 5, 4, orbCol);
      px(ctx, 24, 6, 2, 2, '#ffffff');
      break;
    }

    case 'schatten': {
      // 30x30 Abyssal void phantom with undulating tendrils & blazing magenta eyes
      const wave = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      const voidCore = flash ? LCD.flashBright : '#181124';
      const rim = flash ? '#ffffff' : '#6e4099';
      const eye = flash ? '#ffffff' : telegraph ? '#ffffff' : '#f075ff';

      // Outer shadow aura mantle
      px(ctx, 6, 4, 18, 18, c1);
      px(ctx, 7, 5, 16, 16, rim);
      px(ctx, 8, 6, 14, 14, voidCore);

      // Blazing staring eyes
      px(ctx, 10, 10, 4, 3, eye);
      px(ctx, 16, 10, 4, 3, eye);
      px(ctx, 11, 11, 2, 1, '#ffffff');
      px(ctx, 17, 11, 2, 1, '#ffffff');

      // Undulating shadow tendrils below & sides
      px(ctx, 3, 11 + wave, 4, 6, c1);
      px(ctx, 23, 11 - wave, 4, 6, c1);
      px(ctx, 6 + wave, 22, 4, 6, c1);
      px(ctx, 13 - wave, 22, 4, 7, c1);
      px(ctx, 20 + wave, 22, 4, 6, c1);
      px(ctx, 7 + wave, 23, 2, 4, rim);
      px(ctx, 21 + wave, 23, 2, 4, rim);
      break;
    }

    case 'eraser': {
      // 32x32 Chunky grim Retro Eraser-Golem (classic pink/blue two-tone block with jagged teeth & crumbs!)
      const stomp = frame === 1 ? 1 : frame === 3 ? -1 : 0;
      const pink = flash ? LCD.flashBright : '#d96c88';
      const pinkHi = flash ? '#ffffff' : '#f5a6ba';
      const blue = flash ? LCD.flashMid : '#3e6d9e';
      const blueHi = flash ? '#ffffff' : '#7cb0e0';
      const paper = flash ? '#ffffff' : '#e6edd8';

      // Main chunky angled rubber-block chassis
      px(ctx, 5, 4 + Math.abs(stomp), 22, 21, c1);
      // Top pink rubber half
      px(ctx, 6, 5 + Math.abs(stomp), 20, 11, pink);
      px(ctx, 6, 5 + Math.abs(stomp), 20, 2, pinkHi);
      // Paper sleeve stripe across middle
      px(ctx, 6, 15 + Math.abs(stomp), 20, 3, paper);
      px(ctx, 6, 15 + Math.abs(stomp), 20, 1, c1);
      // Bottom blue abrasive rubber half (the erasing edge!)
      px(ctx, 6, 18 + Math.abs(stomp), 20, 6, blue);
      px(ctx, 6, 18 + Math.abs(stomp), 20, 1, blueHi);

      // Grim angry glowing eyes in pink half
      px(ctx, 8, 8 + Math.abs(stomp), 6, 4, c1);
      px(ctx, 18, 8 + Math.abs(stomp), 6, 4, c1);
      px(ctx, 10, 9 + Math.abs(stomp), 3, 2, eyeGlow);
      px(ctx, 19, 9 + Math.abs(stomp), 3, 2, eyeGlow);

      // Jagged chewing/erasing teeth along bottom edge
      for (let tx = 7; tx <= 22; tx += 4) {
        const toothDrop = ((tx / 4 + frame) & 1) ? 2 : 1;
        px(ctx, tx, 24 + Math.abs(stomp), 3, toothDrop + 1, c1);
        px(ctx, tx + 1, 24 + Math.abs(stomp), 1, toothDrop, telegraph ? '#ffffff' : paper);
      }

      // Chunky fists / crumbs
      px(ctx, 2, 12 + stomp, 4, 8, c1);
      px(ctx, 3, 13 + stomp, 2, 6, pink);
      px(ctx, 26, 12 - stomp, 4, 8, c1);
      px(ctx, 27, 13 - stomp, 2, 6, pink);

      // Telegraph glowing frame around the eraser
      if (telegraph) {
        px(ctx, 4, 3, 24, 1, '#ffffff');
        px(ctx, 4, 27, 24, 1, '#ffffff');
        px(ctx, 4, 3, 1, 24, '#ffffff');
        px(ctx, 27, 3, 1, 24, '#ffffff');
      }
      break;
    }

    case 'chrono': {
      // 32x32 Game-Boy Clockwork Boss with round pixel dial, rotating hands & twitching side gears!
      const brass = flash ? LCD.flashBright : '#b88a24';
      const brassHi = flash ? '#ffffff' : '#f2d06b';
      const face = flash ? '#ffffff' : '#dce6c8';
      const gearShift = frame & 1;

      // Twitching side gears (left & right)
      px(ctx, 1, 11 + gearShift, 5, 10, c1);
      px(ctx, 2, 12 + gearShift, 3, 8, brass);
      px(ctx, 0, 13 + gearShift, 2, 2, brassHi);
      px(ctx, 0, 17 + gearShift, 2, 2, brassHi);

      px(ctx, 26, 11 - gearShift, 5, 10, c1);
      px(ctx, 27, 12 - gearShift, 3, 8, brass);
      px(ctx, 30, 13 - gearShift, 2, 2, brassHi);
      px(ctx, 30, 17 - gearShift, 2, 2, brassHi);

      // Top alarm bells / crown stem
      px(ctx, 13, 1, 6, 4, c1);
      px(ctx, 14, 2, 4, 2, brassHi);
      px(ctx, 7, 3, 4, 3, c1);
      px(ctx, 21, 3, 4, 3, c1);

      // Octagonal round brass clock case
      px(ctx, 9, 4, 14, 24, c1);
      px(ctx, 6, 7, 20, 18, c1);
      px(ctx, 10, 5, 12, 22, brass);
      px(ctx, 7, 8, 18, 16, brass);
      px(ctx, 10, 5, 12, 2, brassHi);

      // Crisp bright LCD clock face dial
      px(ctx, 11, 7, 10, 18, face);
      px(ctx, 9, 9, 14, 14, face);
      // 12 / 3 / 6 / 9 hour ticks
      px(ctx, 15, 8, 2, 2, c1);
      px(ctx, 15, 22, 2, 2, c1);
      px(ctx, 10, 15, 2, 2, c1);
      px(ctx, 20, 15, 2, 2, c1);

      // Rotating pixel clock hands (spin visibly across 4 frames; cyan-gold during speed boost!)
      const handCol = telegraph || fastHands ? '#e03c8a' : c1;
      const handDirs = [
        [0, -1, 1, 0],
        [1, -1, 0, 1],
        [1, 0, -1, 1],
        [0, 1, -1, -1],
      ][frame % 4];
      // Minute hand (length 5)
      for (let s = 1; s <= 5; s++) {
        px(ctx, 15 + handDirs[0] * s, 15 + handDirs[1] * s, 2, 2, handCol);
      }
      // Hour hand (length 3)
      for (let s = 1; s <= 3; s++) {
        px(ctx, 15 + handDirs[2] * s, 15 + handDirs[3] * s, 2, 2, '#c92a2a');
      }
      // Glowing center axle
      px(ctx, 15, 15, 2, 2, eyeGlow);

      // Clockwork feet
      px(ctx, 9, 27, 4, 4, c1);
      px(ctx, 19, 27, 4, 4, c1);
      break;
    }

    default: {
      px(ctx, 4, 4, w - 8, h - 8, c1);
      px(ctx, 6, 6, w - 12, h - 12, LCD.dark);
      break;
    }
  }

  if (damaged && !flash) {
    drawBossCracks(ctx, w, h, bossId === 'chrono' ? '#38bdf8' : '#ff4747');
  }
}

// ============================================================================
// PUBLIC RENDERING API (Zero Mixels, Cached Offscreen Bitmaps)
// ============================================================================

/**
 * Draws an animated regular enemy pixel-art sprite centered at (e.x, e.y - jumpHeight).
 */
export function drawEnemySprite(ctx, e, time) {
  const def = ENEMY_SPRITES[e.type];
  if (!def) return false;

  const frames = e.type === 'schild' && e.shieldBroken && def.brokenFrames
    ? def.brokenFrames
    : def.frames;
  const frameIdx = Math.floor(time * def.fps + (e.driftPhase || 0)) % frames.length;
  const isFlash = e.hitFlash > 0.25 || e.materializeFlash > 0.3;
  const isPhased = Boolean(e.type === 'ghost' && e.isPhased);
  const brokenTag = e.type === 'schild' && e.shieldBroken ? 'brk' : 'ok';

  const cacheKey = `e:${e.type}:${brokenTag}:${frameIdx}:${isFlash ? 'f' : isPhased ? 'p' : 'n'}`;
  const spriteCanvas = getCachedCanvas(cacheKey, def.w, def.h, (sctx) => {
    let pal = isPhased && def.phasedPalette ? def.phasedPalette : def.palette;
    if (isFlash) pal = makeFlashPalette(pal);
    drawMatrix(sctx, frames[frameIdx], pal, 0, 0, 1);
  });

  const pxX = Math.round(e.x - def.w * 0.5);
  const pxY = Math.round(e.y - (e.jumpHeight || 0) - def.h * 0.5);

  ctx.save();
  if (isPhased) {
    ctx.globalAlpha = 0.42;
  }
  if (e.materializeFlash > 0) {
    ctx.fillStyle = `rgba(212, 246, 255, ${(e.materializeFlash * 0.55).toFixed(2)})`;
    ctx.fillRect(pxX - 2, pxY - 2, def.w + 4, def.h + 4);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(spriteCanvas, pxX, pxY);
  ctx.restore();
  return true;
}

/**
 * Draws a massive animated Boss pixel-art sprite (26x26–34x34) with hit-flash,
 * telegraph pulse, Phase-2 (<50% HP) cracks, and rewind-glitch scanline flicker!
 */
export function drawBossSpriteCached(ctx, e, time) {
  const bossId = e.bossId || 'koloss';
  const meta = BOSS_META[bossId] || BOSS_META.koloss;
  const speedMult = e.speedBoostTimer > 0 ? 3.2 : 1.0;
  const frameIdx = Math.floor(time * meta.fps * speedMult + (e.bossPhase || 0)) % 4;

  const isFlash = e.hitFlash > 0.22 || e.materializeFlash > 0.3;
  const isDamaged = e.hp < e.maxHp * 0.5;
  const isTelegraph = e.telegraphTimer > 0 && (Math.floor(time * 16) & 1) === 0;
  const isFastHands = bossId === 'chrono' && e.speedBoostTimer > 0;

  const cacheKey = `b:${bossId}:${frameIdx}:${isDamaged ? 'd' : 'h'}:${isTelegraph ? 't' : '0'}:${isFlash ? 'f' : '0'}:${isFastHands ? 's' : '0'}`;
  const spriteCanvas = getCachedCanvas(cacheKey, meta.w, meta.h, (sctx) => {
    renderBossFrame(sctx, bossId, meta.w, meta.h, frameIdx, {
      damaged: isDamaged,
      telegraph: isTelegraph,
      flash: isFlash,
      fastHands: isFastHands,
    });
  });

  // Subtle vibration during telegraph or epic dying explosion sequence
  let jitterX = 0;
  let jitterY = 0;
  if (e.dying) {
    jitterX = Math.round((Math.random() * 2 - 1) * 3);
    jitterY = Math.round((Math.random() * 2 - 1) * 3);
  } else if (e.telegraphTimer > 0) {
    jitterX = Math.round(Math.sin(time * 55) * 1.4);
  } else if (e.rewindGlitchTimer > 0) {
    jitterX = Math.round((Math.random() * 2 - 1) * 4);
  }

  const startX = Math.round(e.x - meta.w * 0.5) + jitterX;
  const startY = Math.round(e.y - meta.h * 0.5) + jitterY;

  ctx.save();
  if (e.isPhased) {
    ctx.globalAlpha = 0.36;
  } else if (e.rewindGlitchTimer > 0 && (Math.floor(time * 28) & 1) === 0) {
    ctx.globalAlpha = 0.55;
  } else if (e.dying && (Math.floor(time * 24) & 1) === 0) {
    ctx.globalAlpha = 0.72;
  }

  // Soft pixel shadow under massive boss
  ctx.fillStyle = 'rgba(22, 32, 20, 0.24)';
  ctx.fillRect(startX + 4, startY + meta.h - 2, meta.w - 8, 3);

  // Telegraph aura frame
  if (e.telegraphTimer > 0 && !e.dying) {
    const pulse = Math.floor(time * 16) & 1;
    ctx.fillStyle = pulse ? 'rgba(255, 255, 255, 0.38)' : 'rgba(255, 232, 82, 0.26)';
    ctx.fillRect(startX - 2, startY - 2, meta.w + 4, meta.h + 4);
  }

  // Rewind-glitch cyan/magenta offset ghost image for Chrono-Uhrwerk
  if (e.rewindGlitchTimer > 0) {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.fillRect(startX - 4, startY, meta.w, meta.h);
    ctx.fillStyle = 'rgba(224, 60, 138, 0.35)';
    ctx.fillRect(startX + 4, startY, meta.w, meta.h);
  }

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(spriteCanvas, startX, startY);
  ctx.restore();

  return { startY, w: meta.w, barColor: meta.barColor };
}

const QUESTION_MARK_7X9 = [
  '.11111.',
  '1122211',
  '121.121',
  '11..121',
  '...121.',
  '..121..',
  '..111..',
  '..121..',
  '..111..',
];

function drawQuestionOverlay(ctx, outSize, isBoss = false) {
  const scale = outSize >= 28 ? 2 : 1;
  const qw = 7 * scale;
  const qh = 9 * scale;
  const ox = Math.floor((outSize - qw) * 0.5);
  const oy = Math.floor((outSize - qh) * 0.5);
  drawMatrix(
    ctx,
    QUESTION_MARK_7X9,
    {
      '1': '#0b140a',
      '2': isBoss ? '#ffe852' : '#d8e8c5',
    },
    ox,
    oy,
    scale
  );
}

function getSilhouetteCanvas(cacheKey, srcCanvas) {
  return getCachedCanvas(`sil:${cacheKey}`, srcCanvas.width, srcCanvas.height, (sctx) => {
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(srcCanvas, 0, 0);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = '#1d2b18';
    sctx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);
    sctx.globalCompositeOperation = 'source-over';
  });
}

/**
 * Renders a crisp pixel-art mini preview of any enemy or boss directly from the
 * new sprite engine onto a Wave Preview badge <canvas> (16x16 logical px).
 * When `unknown` is true, renders a mysterious dark LCD silhouette with a crisp pixel "?".
 */
export function renderSpritePreviewIcon(canvas, typeKey, bossId = null, unknown = false) {
  if (!canvas) return;
  const outSize = 16;
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, outSize, outSize);

  if (typeKey === 'boss') {
    const bid = bossId || 'koloss';
    const meta = BOSS_META[bid] || BOSS_META.koloss;
    const key = `b:${bid}:0:h:0:0:0`;
    const src = getCachedCanvas(key, meta.w, meta.h, (sctx) => {
      renderBossFrame(sctx, bid, meta.w, meta.h, 0, {
        damaged: false,
        telegraph: false,
        flash: false,
        fastHands: false,
      });
    });
    const img = unknown ? getSilhouetteCanvas(key, src) : src;
    ctx.drawImage(img, 0, 0, meta.w, meta.h, 0, 0, outSize, outSize);
    if (unknown) drawQuestionOverlay(ctx, outSize, true);
    return;
  }

  const def = ENEMY_SPRITES[typeKey];
  if (!def) return;
  const key = `e:${typeKey}:ok:0:n`;
  const src = getCachedCanvas(key, def.w, def.h, (sctx) => {
    drawMatrix(sctx, def.frames[0], def.palette, 0, 0, 1);
  });
  const img = unknown ? getSilhouetteCanvas(key, src) : src;
  const ox = Math.floor((outSize - def.w) * 0.5);
  const oy = Math.floor((outSize - def.h) * 0.5);
  ctx.drawImage(img, ox, oy);
  if (unknown) drawQuestionOverlay(ctx, outSize, false);
}

/**
 * Renders a live-animated (or dark "?" silhouette) Bestiary entry onto a square pixel canvas.
 */
export function renderBestiarySprite(
  canvas,
  typeKey,
  bossId = null,
  time = 0,
  { silhouette = false, size = 34 } = {}
) {
  if (!canvas) return;
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, size, size);

  if (typeKey === 'boss') {
    const bid = bossId || 'koloss';
    const meta = BOSS_META[bid] || BOSS_META.koloss;
    const frameIdx = silhouette ? 0 : Math.floor(time * meta.fps) % 4;
    const key = `b:${bid}:${frameIdx}:h:0:0:0`;
    const src = getCachedCanvas(key, meta.w, meta.h, (sctx) => {
      renderBossFrame(sctx, bid, meta.w, meta.h, frameIdx, {
        damaged: false,
        telegraph: false,
        flash: false,
        fastHands: false,
      });
    });
    const img = silhouette ? getSilhouetteCanvas(key, src) : src;
    const drawW = Math.min(size, meta.w);
    const drawH = Math.min(size, meta.h);
    const ox = Math.floor((size - drawW) * 0.5);
    const oy = Math.floor((size - drawH) * 0.5);
    ctx.drawImage(img, 0, 0, meta.w, meta.h, ox, oy, drawW, drawH);
    if (silhouette) drawQuestionOverlay(ctx, size, true);
    return;
  }

  const def = ENEMY_SPRITES[typeKey];
  if (!def) return;
  const frameIdx = silhouette ? 0 : Math.floor(time * def.fps) % def.frames.length;
  const key = `e:${typeKey}:ok:${frameIdx}:n`;
  const src = getCachedCanvas(key, def.w, def.h, (sctx) => {
    drawMatrix(sctx, def.frames[frameIdx], def.palette, 0, 0, 1);
  });
  const img = silhouette ? getSilhouetteCanvas(key, src) : src;
  const scale = size >= 32 && def.w <= 16 ? 2 : 1;
  const drawW = def.w * scale;
  const drawH = def.h * scale;
  const ox = Math.floor((size - drawW) * 0.5);
  const oy = Math.floor((size - drawH) * 0.5);
  ctx.drawImage(img, 0, 0, def.w, def.h, ox, oy, drawW, drawH);
  if (silhouette) drawQuestionOverlay(ctx, size, false);
}

/**
 * Renders a tiny crisp 12x12 retro Game-Boy Crown/Skull icon for the Boss HP HUD.
 */
export function renderBossHudIcon(canvas) {
  if (!canvas) return;
  canvas.width = 12;
  canvas.height = 12;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 12, 12);

  const crown = [
    '............',
    '.1...11...1.',
    '.12..12..21.',
    '.1221221221.',
    '.1222222221.',
    '.1232222321.',
    '.1222222221.',
    '.1111111111.',
    '..14444441..',
    '..14144141..',
    '...111111...',
    '............',
  ];
  drawMatrix(
    ctx,
    crown,
    {
      '1': LCD.darkest,
      '2': '#f2d06b',
      '3': '#df2929',
      '4': '#a8b896',
    },
    0,
    0,
    1
  );
}
