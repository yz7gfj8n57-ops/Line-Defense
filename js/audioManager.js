// ============================================================================
// Modulares Audio-System: Hintergrundmusik (4 Loops), Crossfade & SFX-Vorbereitung
// ============================================================================
// Nutzt primär die Web Audio API (nahtlose Loops, echte Crossfades auch auf
// iOS Safari, verzögerungsfreie SFX-Vorbereitung) mit stillem Fallback auf
// HTMLAudioElement, falls z. B. über file:// ohne lokalen Server geöffnet wird.

const MUSIC_TRACKS = {
  menu: 'assets/audio/menu.mp3',
  build: 'assets/audio/build.mp3',
  wave: 'assets/audio/wave.mp3',
  boss: 'assets/audio/boss.mp3',
};

const DEFAULT_MUSIC_VOLUME = 0.55;
const DEFAULT_SFX_VOLUME = 0.75;
const DEFAULT_CROSSFADE_MS = 420;
const DUCKED_GAIN_RATIO = 0.55;
const PAUSED_GAIN_RATIO = 0.42;

export class AudioManager {
  constructor({ enabled = true, musicVolume = DEFAULT_MUSIC_VOLUME, sfxVolume = DEFAULT_SFX_VOLUME } = {}) {
    this.enabled = Boolean(enabled);
    this.musicVolume = musicVolume;
    this.sfxVolume = sfxVolume;

    // Web Audio API graph
    this.ctx = null;
    this.masterGain = null;
    this.musicBus = null;
    this.musicDuckGain = null;
    this.sfxBus = null;

    // Decoded AudioBuffer caches (music + future SFX)
    this.musicBuffers = new Map();
    this.musicLoading = new Map();
    this.sfxBuffers = new Map();
    this.sfxLoading = new Map();

    // Active playback state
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

    // Optional HTMLAudioElement fallback pool (for file:// where fetch is blocked)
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

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.enabled ? 1 : 0;
    this.masterGain.connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume;

    this.musicDuckGain = ctx.createGain();
    this.musicDuckGain.gain.value = this._getDuckTarget();

    this.musicBus.connect(this.musicDuckGain);
    this.musicDuckGain.connect(this.masterGain);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.masterGain);

    return ctx;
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
        // Ignore browser autoplay rejection silently
      }
    }

    if (!ctx || ctx.state === 'running' || !this.enabled) {
      this._removeGestureListeners();
    } else {
      // Remove once resume resolves on mobile Safari
      const checkRemove = () => {
        if (this.ctx && this.ctx.state === 'running') {
          this._removeGestureListeners();
        }
      };
      setTimeout(checkRemove, 80);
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
  // Public Music API
  // ==========================================================================

  /**
   * Switches to one of the 4 music loops ('menu' | 'build' | 'wave' | 'boss').
   * If the same track is already playing, continues seamlessly without interruption.
   */
  playMusic(trackKey, { fadeMs = DEFAULT_CROSSFADE_MS, duckMode = 'normal' } = {}) {
    if (!MUSIC_TRACKS[trackKey]) return;

    this.desiredTrack = trackKey;
    this.setDuckMode(duckMode);

    if (!this.unlocked || !this.enabled || this.isTabHidden) {
      // Track is queued and will start immediately upon unlock / unmute / tab return
      return;
    }

    if (this.currentTrack === trackKey && (this.activeSource || this.activeFallbackKey === trackKey)) {
      return;
    }

    this._startOrCrossfade(trackKey, fadeMs);
  }

  /**
   * Smoothly dims or restores music volume (e.g. during Upgrade overlay or Pause).
   */
  setDuckMode(mode = 'normal') {
    if (this.duckMode === mode) return;
    this.duckMode = mode;

    const target = this._getDuckTarget();
    if (this.useHtmlFallback) {
      const active = this.fallbackAudios.get(this.activeFallbackKey);
      if (active && this.enabled) {
        try {
          active.volume = Math.max(0, Math.min(1, this.musicVolume * target));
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
    if (this.duckMode === 'paused') return PAUSED_GAIN_RATIO;
    if (this.duckMode === 'dimmed') return DUCKED_GAIN_RATIO;
    return 1.0;
  }

  /**
   * Connects directly to the Settings Sound ON/OFF toggle.
   */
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
        this.masterGain.gain.linearRampToValueAtTime(1, t + 0.2);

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

  setMusicVolume(volume) {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.musicBus) {
      this.musicBus.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.05);
    }
  }

  setSfxVolume(volume) {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.05);
    }
  }

  // ==========================================================================
  // Future SFX Preparation (ready for next milestone without refactoring)
  // ==========================================================================

  /**
   * Preloads a short sound effect buffer into the SFX cache.
   */
  async loadSfx(id, url) {
    if (this.sfxBuffers.has(id)) return this.sfxBuffers.get(id);
    if (this.sfxLoading.has(id)) return this.sfxLoading.get(id);

    const ctx = this._ensureContext();
    if (!ctx || this.useHtmlFallback) return null;

    const promise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => ctx.decodeAudioData(buf))
      .then((decoded) => {
        this.sfxBuffers.set(id, decoded);
        this.sfxLoading.delete(id);
        return decoded;
      })
      .catch(() => {
        this.sfxLoading.delete(id);
        return null;
      });

    this.sfxLoading.set(id, promise);
    return promise;
  }

  /**
   * Plays a preloaded SFX buffer through the dedicated SFX bus with optional pitch/gain.
   */
  playSfx(id, { volume = 1, playbackRate = 1 } = {}) {
    if (!this.enabled || !this.unlocked || this.isTabHidden || this.useHtmlFallback) return;
    if (!this.ctx || !this.sfxBus) return;

    const buffer = this.sfxBuffers.get(id);
    if (!buffer) return;

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = playbackRate;

      const gain = this.ctx.createGain();
      gain.gain.value = Math.max(0, Math.min(1.5, volume));

      src.connect(gain);
      gain.connect(this.sfxBus);
      src.start(0);
    } catch {
      // Ignore transient playback errors
    }
  }

  // ==========================================================================
  // Internal Loading & Crossfade Engine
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
        // Switch silently to HTMLAudioElement fallback if fetch/decode fails (e.g. file://)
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
    // Stagger background fetches slightly so the initial track decodes with top priority
    keys.forEach((key, idx) => {
      window.setTimeout(() => {
        if (!this.useHtmlFallback && !this.musicBuffers.has(key) && !this.musicLoading.has(key)) {
          this._loadMusicBuffer(key);
        }
      }, 300 + idx * 350);
    });
  }

  async _startOrCrossfade(trackKey, fadeMs = DEFAULT_CROSSFADE_MS) {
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

    // Abort cleanly if track request changed, muted, or tab hidden during async decode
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

    // Smoothly fade out the previous track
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

    // Start the new track seamlessly looped with smooth fade-in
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
  // Silent HTMLAudioElement Fallback (only used if Web Audio fetch is unavailable)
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

  _playFallbackTrack(trackKey, fadeMs = DEFAULT_CROSSFADE_MS) {
    if (!this.enabled || !this.unlocked || this.isTabHidden) return;

    const nextAudio = this._getFallbackAudio(trackKey);
    const prevKey = this.activeFallbackKey;
    const prevAudio = prevKey && prevKey !== trackKey ? this.fallbackAudios.get(prevKey) : null;

    if (prevKey === trackKey && !nextAudio.paused) return;

    this.activeFallbackKey = trackKey;
    this.currentTrack = trackKey;

    const targetVol = Math.max(0, Math.min(1, this.musicVolume * this._getDuckTarget()));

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
        // Ignore read-only volume on mobile Safari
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
