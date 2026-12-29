// ============================================================================
// Modulares Audio-System: Hintergrundmusik (4 Loops), 8-Bit-SFX-Synthesizer,
// Bus-Abmischung (Limiter) & Anti-Brei-Limits
// ============================================================================

// Zentrale Audio-Konfiguration (für schnelles Feintuning der Abmischung)
export const AUDIO_CONFIG = {
  // Bus-Lautstärken (0.0 .. 1.0)
  musicVolume: 0.38,         // ~35–40 %: trägt Stimmung, überlagert keine SFX
  musicDuckedRatio: 0.52,    // Absenkung bei Upgrade-/Fluch-Overlay
  musicPausedRatio: 0.40,    // Absenkung im Pause-Menü
  sfxContinuousVolume: 0.50, // ~45–55 %: Zeichnen, Wand-Nagen, Blitz-Tod
  sfxSignalVolume: 0.80,     // ~75–85 %: UI-Klick, Explosion, Herz-Treffer, Boss, Upgrade

  // Übergänge & Anti-Brei-Limits
  crossfadeMs: 420,
  maxConcurrentSfx: 4,       // Maximal 4 gleichzeitige SFX-Stimmen
  pitchVariance: 0.10,       // ±10 % organische Pitch-Varianz für wiederholte Sounds

  // Limiter (DynamicsCompressorNode) gegen Übersteuern auf Handy-Lautsprechern
  limiter: {
    threshold: -10,
    knee: 12,
    ratio: 8,
    attack: 0.003,
    release: 0.14,
  },
};

const MUSIC_TRACKS = {
  menu: 'assets/audio/menu.mp3',
  build: 'assets/audio/build.mp3',
  wave: 'assets/audio/wave.mp3',
  boss: 'assets/audio/boss.mp3',
};

const AUDIO_VOL_STORAGE_KEY = 'strich_verteidigung_audio_v1';

function clampUnit(val, fallback = 1) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function loadSavedVolumes() {
  try {
    const raw = window.localStorage.getItem(AUDIO_VOL_STORAGE_KEY);
    if (!raw) return { master: 1, music: 1, sfx: 1 };
    const parsed = JSON.parse(raw);
    return {
      master: clampUnit(parsed.master, 1),
      music: clampUnit(parsed.music, 1),
      sfx: clampUnit(parsed.sfx, 1),
    };
  } catch {
    return { master: 1, music: 1, sfx: 1 };
  }
}

const PRIORITY = {
  low: 1,
  high: 2,
};

// Metadaten aller 18 prozeduralen 8-Bit-SFX (Cooldown, Priorität, Pegelgruppe, Pitch-Varianz)
const SFX_META = {
  // A) UI & Steuerung
  click:         { cooldownMs: 35,  priority: PRIORITY.high, group: 'signal',     jitter: false, durMs: 45  },
  undo:          { cooldownMs: 70,  priority: PRIORITY.high, group: 'signal',     jitter: false, durMs: 145 },

  // B) Zeichnen (streng gethrottelt)
  drawWall:      { cooldownMs: 88,  priority: PRIORITY.low,  group: 'continuous', jitter: false, durMs: 115, volumeMult: 1.22 },
  drawSteel:     { cooldownMs: 80,  priority: PRIORITY.low,  group: 'continuous', jitter: true,  durMs: 75  },
  drawFire:      { cooldownMs: 80,  priority: PRIORITY.low,  group: 'continuous', jitter: false, durMs: 195 },
  drawLightning: { cooldownMs: 72,  priority: PRIORITY.low,  group: 'continuous', jitter: false, durMs: 100 },
  drawOil:       { cooldownMs: 85,  priority: PRIORITY.low,  group: 'continuous', jitter: true,  durMs: 85  },
  drawAcid:      { cooldownMs: 80,  priority: PRIORITY.low,  group: 'continuous', jitter: true,  durMs: 85  },
  drawPoison:    { cooldownMs: 85,  priority: PRIORITY.low,  group: 'continuous', jitter: true,  durMs: 100 },
  drawIce:       { cooldownMs: 88,  priority: PRIORITY.low,  group: 'continuous', jitter: false, durMs: 125 },
  drawGravity:   { cooldownMs: 120, priority: PRIORITY.low,  group: 'continuous', jitter: false, durMs: 250 },
  correctionDraw:{ cooldownMs: 88,  priority: PRIORITY.low,  group: 'continuous', jitter: false, durMs: 125, volumeMult: 1.18 },

  // C) Kampf & Treffer
  wallHit:       { cooldownMs: 85,  priority: PRIORITY.low,  group: 'continuous', jitter: true,  durMs: 65  },
  lightningKill: { cooldownMs: 80,  priority: PRIORITY.low,  group: 'continuous', jitter: true,  durMs: 105 },
  healPulse:     { cooldownMs: 450, priority: PRIORITY.low,  group: 'continuous', jitter: true,  durMs: 155 },
  timeWarp:      { cooldownMs: 140, priority: PRIORITY.high, group: 'signal',     jitter: false, durMs: 265 },
  explosion:     { cooldownMs: 110, priority: PRIORITY.high, group: 'signal',     jitter: true,  durMs: 290 },
  heartHit:      { cooldownMs: 110, priority: PRIORITY.high, group: 'signal',     jitter: false, durMs: 225 },

  // D) Progression & Wellen-Events
  upgrade:       { cooldownMs: 90,  priority: PRIORITY.high, group: 'signal',     jitter: false, durMs: 280 },
  curse:         { cooldownMs: 90,  priority: PRIORITY.high, group: 'signal',     jitter: false, durMs: 310 },
  waveClear:     { cooldownMs: 120, priority: PRIORITY.high, group: 'signal',     jitter: false, durMs: 320 },
  bossAlarm:     { cooldownMs: 200, priority: PRIORITY.high, group: 'signal',     jitter: false, durMs: 460 },
  gameOver:      { cooldownMs: 250, priority: PRIORITY.high, group: 'signal',     jitter: false, durMs: 550 },

  // E) Retro-Shop & Rubbellos
  shopBuy:       { cooldownMs: 80,  priority: PRIORITY.high, group: 'signal',     jitter: false, durMs: 220 },
  scratch:       { cooldownMs: 60,  priority: PRIORITY.low,  group: 'continuous', jitter: true,  durMs: 50  },
  reveal:        { cooldownMs: 180, priority: PRIORITY.high, group: 'signal',     jitter: false, durMs: 500 },
};

export const SFX_NAMES = Object.freeze(Object.keys(SFX_META));

export class AudioManager {
  constructor({ enabled = true } = {}) {
    this.enabled = Boolean(enabled);
    const saved = loadSavedVolumes();
    this.masterScale = saved.master;
    this.musicScale = saved.music;
    this.sfxScale = saved.sfx;
    this.musicVolume = AUDIO_CONFIG.musicVolume;
    this.lastSfxPreviewAt = 0;

    // Web Audio API graph:
    //   musicBus -> musicDuckGain --\
    //                                +--> compressor (soft limiter) -> masterGain -> destination
    //   sfxBus ----------------------/
    this.ctx = null;
    this.compressor = null;
    this.masterGain = null;
    this.musicBus = null;
    this.musicDuckGain = null;
    this.sfxBus = null;

    // Cached buffers
    this.musicBuffers = new Map();
    this.musicLoading = new Map();
    this.noiseBuffer = null;
    this.brownNoiseBuffer = null;

    // Active music state
    this.unlocked = false;
    this.useHtmlFallback = false;
    this.desiredTrack = null;
    this.currentTrack = null;
    this.activeSource = null;
    this.activeGain = null;
    this.fadingNodes = new Set();
    this.duckMode = 'normal'; // 'normal' | 'dimmed' | 'paused'
    this.preloadedAll = false;
    this.isTabHidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;

    // Anti-mud SFX tracking (cooldown timestamps & active voices with priority)
    this.lastSfxTime = new Map();
    this.activeSfxVoices = [];
    this._voiceSeq = 0;

    // Silent HTMLAudioElement fallback pool for music (e.g. file:// without local server)
    this.fallbackAudios = new Map();
    this.fallbackFadeRaf = null;
    this.activeFallbackKey = null;

    this._onFirstGesture = this._handleFirstGesture.bind(this);
    this._onVisibilityChange = this._handleVisibilityChange.bind(this);

    this._bindLifecycleEvents();
  }

  // ==========================================================================
  // Lifecycle: Mobile Autoplay Unlock & Tab Visibility Pause/Resume
  // ==========================================================================

  _bindLifecycleEvents() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const gestureEvents = ['pointerdown', 'touchstart', 'click', 'keydown'];
    for (const evt of gestureEvents) {
      window.addEventListener(evt, this._onFirstGesture, { capture: true, passive: true });
    }

    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  _removeGestureListeners() {
    if (typeof window === 'undefined') return;
    const gestureEvents = ['pointerdown', 'touchstart', 'click', 'keydown'];
    for (const evt of gestureEvents) {
      window.removeEventListener(evt, this._onFirstGesture, { capture: true });
    }
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      this.useHtmlFallback = true;
      return null;
    }

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Master output -> soft mobile-safe limiter -> destination
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.enabled ? this.masterScale : 0;
    this.masterGain.connect(ctx.destination);

    let mixTarget = this.masterGain;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = AUDIO_CONFIG.limiter.threshold;
      comp.knee.value = AUDIO_CONFIG.limiter.knee;
      comp.ratio.value = AUDIO_CONFIG.limiter.ratio;
      comp.attack.value = AUDIO_CONFIG.limiter.attack;
      comp.release.value = AUDIO_CONFIG.limiter.release;
      comp.connect(this.masterGain);
      this.compressor = comp;
      mixTarget = comp;
    }

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume * this.musicScale;

    this.musicDuckGain = ctx.createGain();
    this.musicDuckGain.gain.value = this._getDuckTarget();

    this.musicBus.connect(this.musicDuckGain);
    this.musicDuckGain.connect(mixTarget);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxScale;
    this.sfxBus.connect(mixTarget);

    return ctx;
  }

  _getNoiseBuffer(ctx) {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  _getBrownNoiseBuffer(ctx) {
    if (this.brownNoiseBuffer && this.brownNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.brownNoiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buffer.getChannelData(0);
    let last = 0;
    let peak = 0.001;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      ch[i] = last;
      const abs = Math.abs(last);
      if (abs > peak) peak = abs;
    }
    const norm = 0.92 / peak;
    for (let i = 0; i < len; i++) {
      ch[i] *= norm;
    }
    this.brownNoiseBuffer = buffer;
    return buffer;
  }

  /**
   * Unlocks Web Audio synchronously inside the very first user tap/click/key press
   * (required by iOS Safari & Chrome Mobile) and starts the queued track cleanly.
   */
  _handleFirstGesture() {
    const ctx = this._ensureContext();
    this.unlocked = true;

    if (ctx && ctx.state === 'suspended' && this.enabled && !this.isTabHidden) {
      try {
        const res = ctx.resume();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Ignore autoplay rejection silently
      }
    }

    if (!ctx || ctx.state === 'running' || !this.enabled) {
      this._removeGestureListeners();
    } else {
      window.setTimeout(() => {
        if (this.ctx && this.ctx.state === 'running') {
          this._removeGestureListeners();
        }
      }, 80);
    }

    if (this.enabled && !this.isTabHidden && this.desiredTrack) {
      this._startOrCrossfade(this.desiredTrack, 220);
    }

    this._preloadRemainingTracks();
  }

  _handleVisibilityChange() {
    this.isTabHidden = Boolean(document.hidden);

    if (this.isTabHidden) {
      this._suspendForBackground();
    } else if (this.enabled && this.unlocked) {
      this._resumeFromBackground();
    }
  }

  _suspendForBackground() {
    if (this.useHtmlFallback) {
      for (const audio of this.fallbackAudios.values()) {
        try {
          audio.pause();
        } catch {
          // Ignore
        }
      }
      return;
    }

    if (this.ctx && this.ctx.state === 'running') {
      try {
        this.ctx.suspend().catch(() => {});
      } catch {
        // Ignore
      }
    }
  }

  _resumeFromBackground() {
    if (this.useHtmlFallback) {
      if (this.desiredTrack) {
        this._playFallbackTrack(this.desiredTrack, 250);
      }
      return;
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        this.ctx.resume().catch(() => {});
      } catch {
        // Ignore
      }
    }

    if (this.desiredTrack && this.currentTrack !== this.desiredTrack) {
      this._startOrCrossfade(this.desiredTrack, 280);
    }
  }

  // ==========================================================================
  // Public Music & Master Controls
  // ==========================================================================

  playMusic(trackKey, { fadeMs = AUDIO_CONFIG.crossfadeMs, duckMode = 'normal' } = {}) {
    if (!MUSIC_TRACKS[trackKey]) return;

    this.desiredTrack = trackKey;
    this.setDuckMode(duckMode);

    if (!this.unlocked || !this.enabled || this.isTabHidden) {
      return;
    }

    if (this.currentTrack === trackKey && (this.activeSource || this.activeFallbackKey === trackKey)) {
      return;
    }

    this._startOrCrossfade(trackKey, fadeMs);
  }

  setDuckMode(mode = 'normal') {
    if (this.duckMode === mode) return;
    this.duckMode = mode;

    const target = this._getDuckTarget();
    if (this.useHtmlFallback) {
      const active = this.fallbackAudios.get(this.activeFallbackKey);
      if (active && this.enabled) {
        try {
          active.volume = Math.max(
            0,
            Math.min(1, this.musicVolume * this.musicScale * this.masterScale * target)
          );
        } catch {
          // Read-only on iOS Safari
        }
      }
      return;
    }

    if (this.ctx && this.musicDuckGain) {
      const now = this.ctx.currentTime;
      this.musicDuckGain.gain.cancelScheduledValues(now);
      this.musicDuckGain.gain.setValueAtTime(this.musicDuckGain.gain.value, now);
      this.musicDuckGain.gain.linearRampToValueAtTime(target, now + 0.26);
    }
  }

  _getDuckTarget() {
    if (this.duckMode === 'paused') return AUDIO_CONFIG.musicPausedRatio;
    if (this.duckMode === 'dimmed') return AUDIO_CONFIG.musicDuckedRatio;
    return 1.0;
  }

  setEnabled(enabled) {
    const next = Boolean(enabled);
    if (this.enabled === next) return;
    this.enabled = next;

    if (this.useHtmlFallback) {
      if (!next) {
        this._suspendForBackground();
      } else if (this.unlocked && !this.isTabHidden && this.desiredTrack) {
        this._playFallbackTrack(this.desiredTrack, 220);
      }
      return;
    }

    if (!this.ctx || !this.masterGain) {
      if (next && this.unlocked && !this.isTabHidden && this.desiredTrack) {
        this._ensureContext();
        this._startOrCrossfade(this.desiredTrack, 260);
      }
      return;
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);

    if (!next) {
      this.masterGain.gain.linearRampToValueAtTime(0, now + 0.16);
      window.setTimeout(() => {
        if (!this.enabled && this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      }, 190);
    } else if (!this.isTabHidden) {
      const resumeAndPlay = () => {
        if (!this.enabled || this.isTabHidden || !this.ctx) return;
        const t = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(t);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, t);
        this.masterGain.gain.linearRampToValueAtTime(this.masterScale, t + 0.2);

        if (this.desiredTrack && (this.currentTrack !== this.desiredTrack || !this.activeSource)) {
          this._startOrCrossfade(this.desiredTrack, 280);
        }
      };

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(resumeAndPlay).catch(() => {});
      } else {
        resumeAndPlay();
      }
    }
  }

  isEnabled() {
    return this.enabled;
  }

  getVolumes() {
    return {
      master: this.masterScale,
      music: this.musicScale,
      sfx: this.sfxScale,
    };
  }

  _saveVolumes() {
    try {
      window.localStorage.setItem(
        AUDIO_VOL_STORAGE_KEY,
        JSON.stringify({
          master: Math.round(this.masterScale * 100) / 100,
          music: Math.round(this.musicScale * 100) / 100,
          sfx: Math.round(this.sfxScale * 100) / 100,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  _syncFallbackVolume() {
    if (!this.useHtmlFallback) return;
    const active = this.fallbackAudios.get(this.activeFallbackKey);
    if (!active || !this.enabled) return;
    try {
      active.volume = Math.max(
        0,
        Math.min(1, this.musicVolume * this.musicScale * this.masterScale * this._getDuckTarget())
      );
    } catch {
      // Read-only on iOS Safari
    }
  }

  /**
   * Sets Master volume multiplier (0.0 .. 1.0) preserving base mix ratios.
   */
  setMasterVolume(scale) {
    this.masterScale = clampUnit(scale, 1);
    this._saveVolumes();
    this._syncFallbackVolume();

    if (this.ctx && this.masterGain && this.enabled) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(this.masterScale, now + 0.04);
    }
  }

  /**
   * Sets Music volume multiplier (0.0 .. 1.0) on top of AUDIO_CONFIG.musicVolume.
   */
  setMusicVolume(scale) {
    this.musicScale = clampUnit(scale, 1);
    this._saveVolumes();
    this._syncFallbackVolume();

    if (this.ctx && this.musicBus) {
      const now = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, now);
      this.musicBus.gain.linearRampToValueAtTime(this.musicVolume * this.musicScale, now + 0.04);
    }
  }

  /**
   * Sets SFX volume multiplier (0.0 .. 1.0) on top of continuous/signal base volumes.
   * Optionally plays a throttled click preview so the player hears the exact SFX level live.
   */
  setSfxVolume(scale, { preview = false } = {}) {
    this.sfxScale = clampUnit(scale, 1);
    this._saveVolumes();

    if (this.ctx && this.sfxBus) {
      const now = this.ctx.currentTime;
      this.sfxBus.gain.cancelScheduledValues(now);
      this.sfxBus.gain.setValueAtTime(this.sfxBus.gain.value, now);
      this.sfxBus.gain.linearRampToValueAtTime(this.sfxScale, now + 0.03);
    }

    if (preview && this.enabled && this.sfxScale > 0 && this.masterScale > 0) {
      const nowMs = performance.now();
      if (nowMs - this.lastSfxPreviewAt >= 110) {
        this.lastSfxPreviewAt = nowMs;
        this.playSfx('click', { ignoreCooldown: true });
      }
    }
  }

  // ==========================================================================
  // Procedural 8-Bit SFX Synthesizer (Anti-Brei: Cooldown, Max-4, Priority, Pitch)
  // ==========================================================================

  /**
   * Plays one of the 18 procedural 8-bit SFX with strict anti-mud protection.
   * Returns true if triggered, false if throttled, muted, or capped.
   */
  playSfx(name, { ignoreCooldown = false } = {}) {
    const meta = SFX_META[name];
    if (!meta) return false;
    if (!this.enabled || !this.unlocked || this.isTabHidden) return false;

    const ctx = this._ensureContext();
    if (!ctx || !this.sfxBus) return false;

    if (ctx.state === 'suspended') {
      try {
        ctx.resume().catch(() => {});
      } catch {
        return false;
      }
    }

    const nowMs = performance.now();
    if (!ignoreCooldown) {
      const last = this.lastSfxTime.get(name) || 0;
      if (nowMs - last < meta.cooldownMs) {
        return false;
      }
    }

    // Enforce max concurrent voices (default: 4) with strict priority arbitration
    this._pruneExpiredVoices(nowMs);
    if (this.activeSfxVoices.length >= AUDIO_CONFIG.maxConcurrentSfx) {
      if (meta.priority === PRIORITY.low) {
        return false;
      }
      // High priority steals oldest low-priority voice first, else oldest voice
      let victimIdx = this.activeSfxVoices.findIndex((v) => v.priority === PRIORITY.low);
      if (victimIdx === -1) {
        victimIdx = 0;
      }
      const victim = this.activeSfxVoices.splice(victimIdx, 1)[0];
      if (victim && victim.stop) {
        victim.stop();
      }
    }

    this.lastSfxTime.set(name, nowMs);

    const baseVol =
      meta.group === 'signal'
        ? AUDIO_CONFIG.sfxSignalVolume
        : AUDIO_CONFIG.sfxContinuousVolume;
    const groupVol = baseVol * (meta.volumeMult || 1);

    const pitchMult = meta.jitter
      ? 1 + (Math.random() * 2 - 1) * AUDIO_CONFIG.pitchVariance
      : 1;

    return this._synthesizeVoice(ctx, name, meta, groupVol, pitchMult, nowMs);
  }

  /**
   * Console debug helper exposed as window.testSFX(name) for quick auditioning.
   */
  testSfx(name) {
    if (!name || !SFX_META[name]) {
      console.info('Verfügbare SFX:', SFX_NAMES.join(', '));
      return false;
    }
    this.unlocked = true;
    const ctx = this._ensureContext();
    if (!ctx) return false;
    if (!this.enabled) {
      console.info('Hinweis: Sound ist aktuell auf AUS gestellt.');
      return false;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().then(() => this.playSfx(name, { ignoreCooldown: true })).catch(() => {});
      return true;
    }
    return this.playSfx(name, { ignoreCooldown: true });
  }

  _pruneExpiredVoices(nowMs) {
    for (let i = this.activeSfxVoices.length - 1; i >= 0; i--) {
      if (this.activeSfxVoices[i].expiresAt <= nowMs) {
        this.activeSfxVoices.splice(i, 1);
      }
    }
  }

  _synthesizeVoice(ctx, name, meta, gainScale, pitchMult, nowMs) {
    const t0 = ctx.currentTime + 0.002;
    const voiceId = ++this._voiceSeq;
    const nodes = [];
    const sources = [];
    let cleaned = false;

    // Dedicated per-voice output gain so priority stealing can fade out cleanly in 5 ms
    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(gainScale, t0);
    voiceGain.connect(this.sfxBus);
    nodes.push(voiceGain);

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      for (let i = 0; i < sources.length; i++) {
        try {
          sources[i].stop();
        } catch {
          // Already ended
        }
      }
      for (let i = 0; i < nodes.length; i++) {
        try {
          nodes[i].disconnect();
        } catch {
          // Already disconnected
        }
      }
      const idx = this.activeSfxVoices.findIndex((v) => v.id === voiceId);
      if (idx !== -1) this.activeSfxVoices.splice(idx, 1);
    };

    const softStop = () => {
      if (cleaned) return;
      try {
        const now = ctx.currentTime;
        voiceGain.gain.cancelScheduledValues(now);
        voiceGain.gain.setValueAtTime(Math.max(0.0001, voiceGain.gain.value), now);
        voiceGain.gain.linearRampToValueAtTime(0.0001, now + 0.006);
      } catch {
        // Ignore
      }
      window.setTimeout(cleanup, 12);
    };

    // Helper: clean anti-click tone oscillator with optional filter & pitch sweep
    const tone = ({
      type = 'square',
      freqStart,
      freqEnd = freqStart,
      start = 0,
      dur = 0.06,
      vol = 0.35,
      attack = 0.003,
      exponentialDecay = false,
      filterType = 'lowpass',
      filterFreq = 2600,
      filterQ = 0.8,
    }) => {
      const st = t0 + start;
      const en = st + dur;
      const atk = Math.min(attack, dur * 0.35);
      const rel = Math.max(0.005, Math.min(0.025, dur * 0.35));

      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(28, freqStart * pitchMult), st);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(28, freqEnd * pitchMult), en);
      }

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, st);
      env.gain.linearRampToValueAtTime(vol, st + atk);
      if (exponentialDecay) {
        env.gain.exponentialRampToValueAtTime(0.0001, en);
      } else {
        if (en - rel > st + atk) {
          env.gain.setValueAtTime(vol, en - rel);
        }
        env.gain.linearRampToValueAtTime(0.0001, en);
      }

      let out = osc;
      if (filterType) {
        const flt = ctx.createBiquadFilter();
        flt.type = filterType;
        flt.frequency.setValueAtTime(filterFreq, st);
        flt.Q.setValueAtTime(filterQ, st);
        osc.connect(flt);
        nodes.push(flt);
        out = flt;
      }

      out.connect(env);
      env.connect(voiceGain);
      nodes.push(osc, env);
      sources.push(osc);

      osc.start(st);
      osc.stop(en + 0.008);
      return osc;
    };

    // Helper: filtered white/brown noise burst with clean envelope & optional steep lowpass
    const noise = ({
      start = 0,
      dur = 0.06,
      vol = 0.35,
      attack = 0.003,
      bufferType = 'white',
      filterType = 'bandpass',
      freqStart = 1200,
      freqEnd = freqStart,
      filterQ = 1.2,
      steepLowpass = false,
      applyPitchMult = true,
    }) => {
      const st = t0 + start;
      const en = st + dur;
      const atk = Math.min(attack, dur * 0.45);
      const pm = applyPitchMult ? pitchMult : 1;

      const src = ctx.createBufferSource();
      src.buffer =
        bufferType === 'brown' ? this._getBrownNoiseBuffer(ctx) : this._getNoiseBuffer(ctx);
      src.loop = true;

      const flt = ctx.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(Math.max(60, freqStart * pm), st);
      if (freqEnd !== freqStart) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd * pm), en);
      }
      flt.Q.setValueAtTime(filterQ, st);

      let out = flt;
      src.connect(flt);
      nodes.push(src, flt);

      // Optional 2nd cascaded lowpass (24 dB/oct) to cut high hiss completely for heavy stone/fire
      if (steepLowpass) {
        const flt2 = ctx.createBiquadFilter();
        flt2.type = 'lowpass';
        flt2.frequency.setValueAtTime(Math.max(80, freqStart * pm * 1.15), st);
        flt2.Q.setValueAtTime(0.7, st);
        flt.connect(flt2);
        nodes.push(flt2);
        out = flt2;
      }

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, st);
      env.gain.linearRampToValueAtTime(vol, st + atk);
      env.gain.exponentialRampToValueAtTime(0.0001, en);

      out.connect(env);
      env.connect(voiceGain);
      nodes.push(env);
      sources.push(src);

      // Random offset into 1s noise buffer so repeated hits never sound identical
      src.start(st, Math.random() * 0.65);
      src.stop(en + 0.008);
      return src;
    };

    // ------------------------------------------------------------------------
    // 18 Authentic Game Boy / Retro-LCD Procedural SFX Recipes
    // ------------------------------------------------------------------------
    switch (name) {
      // A) UI & Steuerung
      case 'click': {
        // Kompakter, satter 8-Bit-Game-Boy-Retro-Klick/Biep (~40 ms, kein trockenes Noise-Klopfen)
        const st = t0;
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(560, st);
        osc.frequency.setValueAtTime(700, st + 0.024);

        const flt = ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(2450, st);
        flt.Q.setValueAtTime(0.85, st);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, st);
        env.gain.linearRampToValueAtTime(0.24, st + 0.002);
        env.gain.setValueAtTime(0.24, st + 0.028);
        env.gain.linearRampToValueAtTime(0.0001, st + 0.040);

        osc.connect(flt);
        flt.connect(env);
        env.connect(voiceGain);
        nodes.push(osc, flt, env);
        sources.push(osc);
        osc.start(st);
        osc.stop(st + 0.048);

        // Dezenter tiefer Triangle-Körper für runde, satte 8-Bit-Fülle
        tone({
          type: 'triangle',
          freqStart: 280,
          freqEnd: 350,
          start: 0,
          dur: 0.038,
          vol: 0.22,
          attack: 0.002,
          filterType: 'lowpass',
          filterFreq: 1600,
          filterQ: 0.7,
        });
        break;
      }

      case 'undo': {
        // Crisp descending 2-tone "zip-back" (~130 ms)
        tone({ type: 'square', freqStart: 600, freqEnd: 510, start: 0, dur: 0.056, vol: 0.22, filterFreq: 2300 });
        tone({ type: 'triangle', freqStart: 420, freqEnd: 310, start: 0.052, dur: 0.078, vol: 0.34, filterFreq: 1800 });
        tone({ type: 'square', freqStart: 420, freqEnd: 310, start: 0.052, dur: 0.074, vol: 0.16, filterFreq: 2000 });
        break;
      }

      // B) Zeichnen
      case 'drawWall': {
        // Heavy, dull stone masonry blocks + coarse tumbling stone chips (±13% variance)
        const vThud = 1 + (Math.random() * 2 - 1) * 0.13;
        const vCut = 1 + (Math.random() * 2 - 1) * 0.13;

        // Layer 1: Heavy stone thud (fast pitch drop ~130 Hz -> ~45 Hz in 54 ms, audible on mobile)
        tone({
          type: 'triangle',
          freqStart: 130 * vThud,
          freqEnd: 45 * vThud,
          start: 0,
          dur: 0.054,
          vol: 0.44,
          attack: 0.002,
          exponentialDecay: true,
          filterType: 'lowpass',
          filterFreq: 350,
          filterQ: 0.7,
        });

        // Layer 2: Dull massive rock crunch (Brown Noise + steep 24dB/oct lowpass, +125 Hz presence)
        noise({
          start: 0,
          dur: 0.074,
          vol: 0.42,
          attack: 0.004,
          bufferType: 'brown',
          filterType: 'lowpass',
          freqStart: 555 * vCut,
          freqEnd: 415 * vCut,
          filterQ: 0.75,
          steepLowpass: true,
          applyPitchMult: false,
        });

        // Layer 3: 1–2 tiny delayed coarse pebble chips breaking loose
        const chipCount = Math.random() < 0.55 ? 2 : 1;
        for (let i = 0; i < chipCount; i++) {
          const delay = 0.016 + i * 0.012 + Math.random() * 0.010;
          const chipDur = 0.009 + Math.random() * 0.005;
          noise({
            start: delay,
            dur: chipDur,
            vol: 0.15 + Math.random() * 0.05,
            attack: 0.001,
            bufferType: 'white',
            filterType: 'bandpass',
            freqStart: 700 + Math.random() * 280,
            filterQ: 1.15,
            applyPitchMult: false,
          });
        }
        break;
      }

      case 'drawSteel': {
        // Lower-pitched, solid metallic snap/clink (no shrill high piercing ping)
        tone({ type: 'square', freqStart: 560, freqEnd: 410, dur: 0.048, vol: 0.17, filterFreq: 1550, filterQ: 0.8 });
        tone({ type: 'triangle', freqStart: 280, freqEnd: 205, dur: 0.052, vol: 0.25, filterFreq: 1050, filterQ: 0.7 });
        noise({ dur: 0.034, vol: 0.14, filterType: 'bandpass', freqStart: 1250, freqEnd: 820, filterQ: 1.8 });
        break;
      }

      case 'drawFire': {
        // 100% Noise-only organic roaring flame + irregular ember crackles (zero oscillators!)
        const roarDur = 0.155 + Math.random() * 0.035; // 155–190 ms soft overlapping swell
        const roarCut = 390 + Math.random() * 220;     // 390–610 Hz warm lowpass, Q <= 0.85

        // Layer 1: Warm roaring "fwoosh" (Brown Noise, gentle swell & fade so ticks blend smoothly)
        noise({
          start: 0,
          dur: roarDur,
          vol: 0.44,
          attack: 0.038,
          bufferType: 'brown',
          filterType: 'lowpass',
          freqStart: roarCut,
          freqEnd: Math.max(240, roarCut * 0.74),
          filterQ: 0.78,
          applyPitchMult: false,
        });

        // Layer 2: 1–3 ultra-short irregular highpass ember crackles (4–10 ms, low Q)
        const crackleCount = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < crackleCount; i++) {
          const delay = 0.008 + Math.random() * 0.085;
          const cDur = 0.004 + Math.random() * 0.006;
          noise({
            start: delay,
            dur: cDur,
            vol: 0.07 + Math.random() * 0.06,
            attack: 0.001,
            bufferType: 'white',
            filterType: 'highpass',
            freqStart: 2600 + Math.random() * 1500,
            filterQ: 0.7,
            applyPitchMult: false,
          });
        }
        break;
      }

      case 'drawLightning': {
        // Authentic crackling high-voltage arc (sharp random noise crackles + low transformer buzz)
        // Layer 1: 2–4 ultra-short irregular crisp electric crackle/zap bursts (4–12 ms, Q < 1.5)
        const zapCount = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < zapCount; i++) {
          const delay = Math.random() * 0.058;
          const zDur = 0.004 + Math.random() * 0.008;
          const useHighpass = Math.random() < 0.45;
          noise({
            start: delay,
            dur: zDur,
            vol: 0.15 + Math.random() * 0.13,
            attack: 0.001,
            bufferType: 'white',
            filterType: useHighpass ? 'highpass' : 'bandpass',
            freqStart: 2300 + Math.random() * 2900,
            filterQ: useHighpass ? 0.75 : 0.95 + Math.random() * 0.4,
            applyPitchMult: false,
          });
        }

        // Layer 2: Energetic high-voltage transformer arc buzz (135–187 Hz sawtooth, LP 820–1080 Hz)
        const buzzFreq = 135 + Math.random() * 52;
        const buzzDur = 0.064 + Math.random() * 0.026;
        tone({
          type: 'sawtooth',
          freqStart: buzzFreq,
          freqEnd: buzzFreq * (0.94 + Math.random() * 0.10),
          start: Math.random() * 0.008,
          dur: buzzDur,
          vol: 0.14 + Math.random() * 0.05,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 820 + Math.random() * 260,
          filterQ: 0.85,
        });
        break;
      }

      case 'drawOil': {
        // Short deep viscous "gluck/plop" (low triangle upward sweep)
        tone({ type: 'triangle', freqStart: 112, freqEnd: 248, dur: 0.072, vol: 0.36, filterFreq: 760 });
        break;
      }

      case 'drawAcid': {
        // Fizzy highpass sizzle + tiny upward mini-bubble
        noise({ dur: 0.065, vol: 0.20, filterType: 'highpass', freqStart: 2500, freqEnd: 3300, filterQ: 1.0 });
        tone({ type: 'triangle', freqStart: 420, freqEnd: 740, start: 0.012, dur: 0.048, vol: 0.22, filterFreq: 1900 });
        break;
      }

      case 'drawPoison': {
        // Soft hollow double-bloop (two quick rising triangle sweeps)
        tone({ type: 'triangle', freqStart: 215, freqEnd: 350, start: 0, dur: 0.040, vol: 0.28, filterFreq: 1200 });
        tone({ type: 'triangle', freqStart: 280, freqEnd: 435, start: 0.038, dur: 0.048, vol: 0.26, filterFreq: 1350 });
        break;
      }

      case 'drawIce': {
        // Glassy crystalline ice chimes + delicate freezing frost crackle (zero mechanical clicking!)
        const jitterStart = Math.random() * 0.012;

        // Layer 1: 2–3 ultra-delicate high sine crystal overtones (2800–5600 Hz, soft 4–6 ms attack)
        const chimeCount = Math.random() < 0.55 ? 3 : 2;
        for (let i = 0; i < chimeCount; i++) {
          const delay = jitterStart + i * (0.006 + Math.random() * 0.009) + Math.random() * 0.005;
          const hz = 2800 + Math.random() * 2800; // inharmonic glassy crystal overtones
          const dur = 0.048 + Math.random() * 0.036; // 48–84 ms delicate shimmer decay
          tone({
            type: 'sine',
            freqStart: hz,
            freqEnd: hz * (0.985 + Math.random() * 0.03),
            start: delay,
            dur,
            vol: 0.062 + Math.random() * 0.032,
            attack: 0.004 + Math.random() * 0.002,
            exponentialDecay: true,
            filterType: 'highpass',
            filterFreq: 2200,
            filterQ: 0.7,
          });
        }

        // Layer 2: 1–2 tiny airy frost-crackle micro-bursts (4800+ Hz highpass noise, low Q, soft attack)
        const frostBursts = Math.random() < 0.6 ? 2 : 1;
        for (let i = 0; i < frostBursts; i++) {
          const delay = jitterStart + i * (0.012 + Math.random() * 0.014);
          const nDur = 0.016 + Math.random() * 0.014; // 16–30 ms airy frost crackle
          noise({
            start: delay,
            dur: nDur,
            vol: 0.11 + Math.random() * 0.05,
            attack: 0.004 + Math.random() * 0.002,
            bufferType: 'white',
            filterType: 'highpass',
            freqStart: 4800 + Math.random() * 1400,
            filterQ: 0.7,
            applyPitchMult: false,
          });
        }
        break;
      }

      case 'drawGravity': {
        // Deep cosmic Black-Hole spacetime warp (detuned sub-wobble + inward vacuum whoosh)
        const warpDur = 0.195 + Math.random() * 0.042; // 195–237 ms
        const startHz = 92 + Math.random() * 8;        // ~92–100 Hz pulling down to ~42 Hz
        const endHz = 40 + Math.random() * 5;
        const detuneHz = 4.8 + Math.random() * 1.8;    // slight beating wobble

        // Layer 1A: Deep clean sine sub pull
        tone({
          type: 'sine',
          freqStart: startHz,
          freqEnd: endHz,
          start: 0,
          dur: warpDur,
          vol: 0.34,
          attack: 0.018,
          exponentialDecay: false,
          filterType: null,
        });

        // Layer 1B: Detuned lowpass triangle sub-wobble (~220 Hz LP -> cosmic beating drone)
        tone({
          type: 'triangle',
          freqStart: startHz + detuneHz,
          freqEnd: endHz + detuneHz * 0.72,
          start: 0.004,
          dur: warpDur * 0.96,
          vol: 0.24,
          attack: 0.022,
          exponentialDecay: false,
          filterType: 'lowpass',
          filterFreq: 220,
          filterQ: 0.85,
        });

        // Layer 2: Inward suction whoosh (resonant bandpass sweep ~600 Hz -> ~140 Hz, Q ~2.2)
        noise({
          start: 0,
          dur: warpDur * 0.94,
          vol: 0.32,
          attack: 0.026,
          bufferType: 'white',
          filterType: 'bandpass',
          freqStart: 580 + Math.random() * 60,
          freqEnd: 135 + Math.random() * 20,
          filterQ: 2.2,
          applyPitchMult: false,
        });
        break;
      }

      // C) Kampf & Treffer
      case 'wallHit': {
        // Ultra-short dull crunch/impact (strictly throttled against swarm mud)
        noise({ dur: 0.046, vol: 0.25, filterType: 'lowpass', freqStart: 840, freqEnd: 250, filterQ: 1.0 });
        tone({ type: 'triangle', freqStart: 168, freqEnd: 74, dur: 0.048, vol: 0.32, filterFreq: 640 });
        break;
      }

      case 'lightningKill': {
        // Bright electric zap/pop (~95 ms)
        const st = t0;
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(1680 * pitchMult, st);
        osc.frequency.exponentialRampToValueAtTime(560 * pitchMult, st + 0.038);
        osc.frequency.setValueAtTime(1260 * pitchMult, st + 0.044);
        osc.frequency.exponentialRampToValueAtTime(340 * pitchMult, st + 0.092);

        const flt = ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(3200, st);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, st);
        env.gain.linearRampToValueAtTime(0.24, st + 0.003);
        env.gain.linearRampToValueAtTime(0.0001, st + 0.095);

        osc.connect(flt);
        flt.connect(env);
        env.connect(voiceGain);
        nodes.push(osc, flt, env);
        sources.push(osc);
        osc.start(st);
        osc.stop(st + 0.105);

        noise({ dur: 0.042, vol: 0.16, filterType: 'bandpass', freqStart: 2800, freqEnd: 1100, filterQ: 1.8 });
        break;
      }

      case 'explosion': {
        // Meaty retro boom (sweeping lowpass noise + descending triangle sub-punch + square grit)
        noise({ dur: 0.27, vol: 0.44, filterType: 'lowpass', freqStart: 1850, freqEnd: 130, filterQ: 1.1 });
        tone({ type: 'triangle', freqStart: 140, freqEnd: 38, dur: 0.22, vol: 0.50, filterFreq: 420 });
        tone({ type: 'square', freqStart: 92, freqEnd: 40, dur: 0.10, vol: 0.20, filterFreq: 460 });
        break;
      }

      case 'heartHit': {
        // Urgent heavy low dual-tone damage warning (high priority)
        tone({ type: 'square', freqStart: 238, freqEnd: 168, start: 0, dur: 0.088, vol: 0.30, filterFreq: 1350 });
        tone({ type: 'triangle', freqStart: 145, freqEnd: 92, start: 0, dur: 0.095, vol: 0.44, filterFreq: 550 });
        tone({ type: 'square', freqStart: 162, freqEnd: 102, start: 0.088, dur: 0.125, vol: 0.28, filterFreq: 1200 });
        tone({ type: 'triangle', freqStart: 110, freqEnd: 68, start: 0.088, dur: 0.125, vol: 0.38, filterFreq: 480 });
        break;
      }

      // D) Progression & Wellen-Events
      case 'upgrade': {
        // Friendly snappy 3-note rising 8-bit arpeggio (C5 -> E5 -> G5)
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((hz, idx) => {
          const st = idx * 0.072;
          const dur = idx === 2 ? 0.12 : 0.072;
          tone({ type: 'square', freqStart: hz, start: st, dur, vol: 0.22, filterFreq: 2600 });
          tone({ type: 'triangle', freqStart: hz * 0.5, start: st, dur, vol: 0.22, filterFreq: 1600 });
        });
        break;
      }

      case 'curse': {
        // Darker ominous 3-note descending motif (E4 -> Eb4 -> Bb3)
        const notes = [329.63, 311.13, 233.08];
        notes.forEach((hz, idx) => {
          const st = idx * 0.085;
          const dur = idx === 2 ? 0.13 : 0.082;
          tone({ type: 'square', freqStart: hz, freqEnd: idx === 2 ? hz * 0.94 : hz, start: st, dur, vol: 0.24, filterFreq: 1300 });
          tone({ type: 'triangle', freqStart: hz * 0.5, start: st, dur, vol: 0.28, filterFreq: 700 });
        });
        break;
      }

      case 'waveClear': {
        // Classic rewarding 8-bit coin / wave-clear chime (B5 -> E6)
        tone({ type: 'square', freqStart: 987.77, start: 0, dur: 0.072, vol: 0.22, filterFreq: 2900 });
        tone({ type: 'triangle', freqStart: 493.88, start: 0, dur: 0.072, vol: 0.22, filterFreq: 1800 });
        tone({ type: 'square', freqStart: 1318.51, start: 0.072, dur: 0.22, vol: 0.24, filterFreq: 3100 });
        tone({ type: 'triangle', freqStart: 659.25, start: 0.072, dur: 0.22, vol: 0.24, filterFreq: 2000 });
        break;
      }

      case 'bossAlarm': {
        // Deep two-pulse 8-bit boss klaxon warning (high priority)
        for (let p = 0; p < 2; p++) {
          const st = p * 0.225;
          tone({ type: 'square', freqStart: 170, freqEnd: 126, start: st, dur: 0.165, vol: 0.30, filterFreq: 1050 });
          tone({ type: 'triangle', freqStart: 112, freqEnd: 82, start: st, dur: 0.175, vol: 0.42, filterFreq: 520 });
        }
        break;
      }

      case 'gameOver': {
        // Classic descending 4-step retro Game Over signal (G4 -> F#4 -> F4 -> E4->C4)
        const steps = [
          { hz: 392.0, endHz: 392.0, st: 0.0, dur: 0.105 },
          { hz: 369.99, endHz: 369.99, st: 0.11, dur: 0.105 },
          { hz: 349.23, endHz: 349.23, st: 0.22, dur: 0.105 },
          { hz: 329.63, endHz: 261.63, st: 0.33, dur: 0.195 },
        ];
        for (const s of steps) {
          tone({ type: 'square', freqStart: s.hz, freqEnd: s.endHz, start: s.st, dur: s.dur, vol: 0.24, filterFreq: 1700 });
          tone({ type: 'triangle', freqStart: s.hz * 0.5, freqEnd: s.endHz * 0.5, start: s.st, dur: s.dur, vol: 0.26, filterFreq: 900 });
        }
        break;
      }

      // E) Retro-Shop & Rubbellos
      case 'shopBuy': {
        // Knackiges 8-Bit-Münz-/Kassen-Klingeln (E5 -> B5 -> E6)
        tone({ type: 'square', freqStart: 659.25, start: 0, dur: 0.048, vol: 0.20, filterFreq: 2700 });
        tone({ type: 'square', freqStart: 987.77, start: 0.046, dur: 0.052, vol: 0.22, filterFreq: 2900 });
        tone({ type: 'square', freqStart: 1318.51, start: 0.095, dur: 0.115, vol: 0.22, filterFreq: 3100 });
        tone({ type: 'triangle', freqStart: 659.25, start: 0.095, dur: 0.115, vol: 0.24, filterFreq: 1800 });
        break;
      }

      case 'scratch': {
        // Trockenes, kurzes Rubbel-Rauschen (kein Piepen, streng auf 60 ms gethrottelt)
        noise({
          start: 0,
          dur: 0.042,
          vol: 0.26,
          attack: 0.002,
          bufferType: 'white',
          filterType: 'bandpass',
          freqStart: 1850 + Math.random() * 550,
          freqEnd: 1350 + Math.random() * 300,
          filterQ: 1.35,
          applyPitchMult: true,
        });
        break;
      }

      case 'reveal': {
        // Glitzernde 8-Bit-Enthüllungs-Fanfare (C5 -> E5 -> G5 -> B5 -> C6)
        const arp = [
          { hz: 523.25, st: 0.0, dur: 0.072 },
          { hz: 659.25, st: 0.07, dur: 0.072 },
          { hz: 783.99, st: 0.14, dur: 0.072 },
          { hz: 987.77, st: 0.21, dur: 0.078 },
          { hz: 1046.5, st: 0.285, dur: 0.20 },
        ];
        for (const n of arp) {
          tone({ type: 'square', freqStart: n.hz, start: n.st, dur: n.dur, vol: 0.22, filterFreq: 3000 });
          tone({ type: 'triangle', freqStart: n.hz * 0.5, start: n.st, dur: n.dur, vol: 0.24, filterFreq: 1800 });
        }
        // Zarter Glitzer-Sparkle am Höhepunkt
        tone({ type: 'triangle', freqStart: 1567.98, start: 0.30, dur: 0.16, vol: 0.14, filterFreq: 3400 });
        break;
      }

      case 'correctionDraw': {
        // Weighty masonry click + warm golden shimmer ping for live Korrektur-Tinte walls
        const vThud = 1 + (Math.random() * 2 - 1) * 0.1;
        tone({
          type: 'triangle',
          freqStart: 140 * vThud,
          freqEnd: 52 * vThud,
          start: 0,
          dur: 0.05,
          vol: 0.38,
          attack: 0.002,
          exponentialDecay: true,
          filterType: 'lowpass',
          filterFreq: 400,
          filterQ: 0.7,
        });
        tone({
          type: 'triangle',
          freqStart: 880 * vThud,
          freqEnd: 1175 * vThud,
          start: 0.012,
          dur: 0.095,
          vol: 0.18,
          attack: 0.004,
          exponentialDecay: true,
          filterType: 'lowpass',
          filterFreq: 2600,
          filterQ: 0.7,
        });
        break;
      }

      case 'healPulse': {
        // Gentle, warm 2-note ascending retro chime (strictly throttled 450 ms)
        tone({
          type: 'triangle',
          freqStart: 523.25,
          freqEnd: 523.25,
          start: 0,
          dur: 0.065,
          vol: 0.20,
          attack: 0.005,
          filterType: 'lowpass',
          filterFreq: 1900,
          filterQ: 0.7,
        });
        tone({
          type: 'triangle',
          freqStart: 659.25,
          freqEnd: 783.99,
          start: 0.055,
          dur: 0.09,
          vol: 0.22,
          attack: 0.005,
          exponentialDecay: true,
          filterType: 'lowpass',
          filterFreq: 2100,
          filterQ: 0.7,
        });
        break;
      }

      case 'timeWarp': {
        // Retro clockwork tick-tock + descending-ascending time-warp sweep for Chrono-Uhrwerk
        tone({
          type: 'square',
          freqStart: 920,
          freqEnd: 680,
          start: 0,
          dur: 0.032,
          vol: 0.18,
          attack: 0.002,
          filterType: 'lowpass',
          filterFreq: 2200,
          filterQ: 0.8,
        });
        tone({
          type: 'triangle',
          freqStart: 540,
          freqEnd: 195,
          start: 0.035,
          dur: 0.10,
          vol: 0.34,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 1600,
          filterQ: 0.8,
        });
        tone({
          type: 'square',
          freqStart: 220,
          freqEnd: 760,
          start: 0.125,
          dur: 0.125,
          vol: 0.22,
          attack: 0.004,
          exponentialDecay: true,
          filterType: 'lowpass',
          filterFreq: 2100,
          filterQ: 0.85,
        });
        break;
      }

      default:
        cleanup();
        return false;
    }

    const totalMs = meta.durMs + 30;
    this.activeSfxVoices.push({
      id: voiceId,
      name,
      priority: meta.priority,
      expiresAt: nowMs + totalMs,
      stop: softStop,
    });

    // Cleanly disconnect all short-lived nodes once the voice completes
    window.setTimeout(cleanup, totalMs + 15);
    return true;
  }

  // ==========================================================================
  // Internal Music Loading & Crossfade Engine
  // ==========================================================================

  async _loadMusicBuffer(trackKey) {
    if (this.musicBuffers.has(trackKey)) {
      return this.musicBuffers.get(trackKey);
    }
    if (this.musicLoading.has(trackKey)) {
      return this.musicLoading.get(trackKey);
    }

    const ctx = this._ensureContext();
    if (!ctx || this.useHtmlFallback) return null;

    const url = MUSIC_TRACKS[trackKey];
    const promise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((arrayBuffer) => ctx.decodeAudioData(arrayBuffer))
      .then((audioBuffer) => {
        this.musicBuffers.set(trackKey, audioBuffer);
        this.musicLoading.delete(trackKey);
        return audioBuffer;
      })
      .catch(() => {
        this.musicLoading.delete(trackKey);
        this.useHtmlFallback = true;
        return null;
      });

    this.musicLoading.set(trackKey, promise);
    return promise;
  }

  _preloadRemainingTracks() {
    if (this.preloadedAll || this.useHtmlFallback) return;
    this.preloadedAll = true;

    const keys = Object.keys(MUSIC_TRACKS);
    keys.forEach((key, idx) => {
      window.setTimeout(() => {
        if (!this.useHtmlFallback && !this.musicBuffers.has(key) && !this.musicLoading.has(key)) {
          this._loadMusicBuffer(key);
        }
      }, 300 + idx * 350);
    });
  }

  async _startOrCrossfade(trackKey, fadeMs = AUDIO_CONFIG.crossfadeMs) {
    if (this.useHtmlFallback) {
      this._playFallbackTrack(trackKey, fadeMs);
      return;
    }

    const ctx = this._ensureContext();
    if (!ctx) {
      this._playFallbackTrack(trackKey, fadeMs);
      return;
    }

    const buffer = await this._loadMusicBuffer(trackKey);

    if (this.desiredTrack !== trackKey || !this.enabled || this.isTabHidden) {
      return;
    }

    if (!buffer) {
      if (this.useHtmlFallback) {
        this._playFallbackTrack(trackKey, fadeMs);
      }
      return;
    }

    if (this.currentTrack === trackKey && this.activeSource) {
      return;
    }

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return;
      }
      if (this.desiredTrack !== trackKey || !this.enabled || this.isTabHidden) {
        return;
      }
    }

    const fadeSec = Math.max(0.05, fadeMs / 1000);
    const now = ctx.currentTime;

    if (this.activeSource && this.activeGain) {
      const oldSource = this.activeSource;
      const oldGain = this.activeGain;
      this.activeSource = null;
      this.activeGain = null;

      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setValueAtTime(oldGain.gain.value, now);
      oldGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);

      const entry = { oldSource, oldGain };
      this.fadingNodes.add(entry);
      window.setTimeout(() => {
        try {
          oldSource.stop();
          oldSource.disconnect();
          oldGain.disconnect();
        } catch {
          // Already stopped
        }
        this.fadingNodes.delete(entry);
      }, fadeMs + 80);
    }

    const newSource = ctx.createBufferSource();
    newSource.buffer = buffer;
    newSource.loop = true;

    const newGain = ctx.createGain();
    newGain.gain.setValueAtTime(0.0001, now);
    newGain.gain.linearRampToValueAtTime(1.0, now + fadeSec);

    newSource.connect(newGain);
    newGain.connect(this.musicBus);
    newSource.start(now);

    this.activeSource = newSource;
    this.activeGain = newGain;
    this.currentTrack = trackKey;
  }

  // ==========================================================================
  // Silent HTMLAudioElement Fallback (only if Web Audio fetch is unavailable)
  // ==========================================================================

  _getFallbackAudio(trackKey) {
    if (this.fallbackAudios.has(trackKey)) {
      return this.fallbackAudios.get(trackKey);
    }
    const audio = new Audio(MUSIC_TRACKS[trackKey]);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
    this.fallbackAudios.set(trackKey, audio);
    return audio;
  }

  _playFallbackTrack(trackKey, fadeMs = AUDIO_CONFIG.crossfadeMs) {
    if (!this.enabled || !this.unlocked || this.isTabHidden) return;

    const nextAudio = this._getFallbackAudio(trackKey);
    const prevKey = this.activeFallbackKey;
    const prevAudio = prevKey && prevKey !== trackKey ? this.fallbackAudios.get(prevKey) : null;

    if (prevKey === trackKey && !nextAudio.paused) return;

    this.activeFallbackKey = trackKey;
    this.currentTrack = trackKey;

    const targetVol = Math.max(
      0,
      Math.min(1, this.musicVolume * this.musicScale * this.masterScale * this._getDuckTarget())
    );

    try {
      const p = nextAudio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      return;
    }

    if (this.fallbackFadeRaf) {
      cancelAnimationFrame(this.fallbackFadeRaf);
      this.fallbackFadeRaf = null;
    }

    const startTime = performance.now();
    const prevStartVol = prevAudio ? prevAudio.volume : 0;

    const step = (now) => {
      const t = Math.min(1, Math.max(0, (now - startTime) / Math.max(60, fadeMs)));
      try {
        nextAudio.volume = Math.max(0, Math.min(1, targetVol * t));
        if (prevAudio) {
          prevAudio.volume = Math.max(0, Math.min(1, prevStartVol * (1 - t)));
        }
      } catch {
        // Read-only on mobile Safari
      }

      if (t < 1) {
        this.fallbackFadeRaf = requestAnimationFrame(step);
      } else {
        if (prevAudio) {
          try {
            prevAudio.pause();
            prevAudio.currentTime = 0;
          } catch {
            // Ignore
          }
        }
        this.fallbackFadeRaf = null;
      }
    };

    this.fallbackFadeRaf = requestAnimationFrame(step);
  }
}
