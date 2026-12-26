/**
 * Other Heroes (그 외의 영웅들) — 16-Bit Retro Fantasy Web Audio Synthesizer (`src/audio.js`)
 * Pure procedural synthesis via Web Audio API (square, triangle, sawtooth + noise buffer).
 * Zero external sound asset dependencies; 100% compatible with local file:// and Node.js UMD.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OtherHeroesAudio = api;
  }
  if (typeof window !== 'undefined') {
    window.OtherHeroesAudio = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  var ctx = null;
  var masterGain = null;
  var bgmGain = null;
  var noiseBuffer = null;
  var muted = false;
  var bgmEnabled = false;
  var bgmTimer = null;
  var bgmStep = 0;
  var bgmMood = 'EXPLORE';
  var bgmTransitionTimer = null;
  var gestureBound = false;

  // 4-Mood Dynamic 16-Bit Retro Fantasy BGM Themes (4 channels: melody, harmony, bass, noise percussion)
  var BGM_THEMES = {
    EXPLORE: {
      intervalMs: 225,
      melodyType: 'triangle',
      melodyGain: 0.048,
      harmonyType: 'square',
      harmonyGain: 0.014,
      harmonyFilter: 1150,
      bassType: 'square',
      bassGain: 0.024,
      bassFilter: 720,
      percGain: 0.016,
      // D Dorian heroic overworld
      melody: [
        293.66, 0, 349.23, 440.00, 392.00, 0, 349.23, 329.63,
        293.66, 329.63, 349.23, 440.00, 523.25, 0, 440.00, 0,
        392.00, 0, 440.00, 523.25, 587.33, 0, 523.25, 440.00,
        392.00, 349.23, 329.63, 293.66, 329.63, 0, 293.66, 0
      ],
      harmony: [
        220.00, 0, 0, 261.63, 293.66, 0, 0, 246.94,
        220.00, 0, 0, 261.63, 329.63, 0, 0, 0,
        246.94, 0, 0, 329.63, 349.23, 0, 0, 261.63,
        246.94, 0, 220.00, 0, 246.94, 0, 220.00, 0
      ],
      bass: [
        146.83, 146.83, 220.00, 220.00, 174.61, 174.61, 196.00, 196.00,
        146.83, 146.83, 174.61, 174.61, 130.81, 130.81, 220.00, 220.00,
        196.00, 196.00, 220.00, 220.00, 146.83, 146.83, 174.61, 174.61,
        196.00, 174.61, 164.81, 146.83, 164.81, 164.81, 146.83, 146.83
      ],
      perc: [
        1, 0, 2, 0, 1, 0, 2, 0,
        1, 0, 2, 0, 1, 2, 2, 0,
        1, 0, 2, 0, 1, 0, 2, 0,
        1, 0, 2, 2, 1, 0, 2, 0
      ]
    },
    TENSION: {
      intervalMs: 185,
      melodyType: 'square',
      melodyGain: 0.032,
      harmonyType: 'triangle',
      harmonyGain: 0.024,
      harmonyFilter: 1000,
      bassType: 'sawtooth',
      bassGain: 0.026,
      bassFilter: 620,
      percGain: 0.026,
      // D minor urgent late-game war drums
      melody: [
        293.66, 0, 311.13, 293.66, 0, 349.23, 329.63, 0,
        440.00, 0, 415.30, 392.00, 349.23, 0, 329.63, 0,
        293.66, 0, 349.23, 440.00, 466.16, 0, 440.00, 392.00,
        349.23, 329.63, 311.13, 293.66, 277.18, 0, 293.66, 0
      ],
      harmony: [
        220.00, 0, 233.08, 0, 220.00, 0, 246.94, 0,
        261.63, 0, 246.94, 0, 233.08, 0, 220.00, 0,
        220.00, 0, 261.63, 0, 293.66, 0, 261.63, 0,
        233.08, 0, 220.00, 0, 207.65, 0, 220.00, 0
      ],
      bass: [
        146.83, 0, 146.83, 146.83, 155.56, 0, 146.83, 0,
        130.81, 0, 130.81, 130.81, 116.54, 0, 110.00, 0,
        146.83, 0, 146.83, 174.61, 155.56, 0, 146.83, 0,
        116.54, 110.00, 116.54, 130.81, 110.00, 0, 146.83, 0
      ],
      perc: [
        1, 2, 1, 2, 1, 0, 1, 2,
        1, 2, 1, 2, 1, 2, 1, 0,
        1, 2, 1, 2, 1, 2, 1, 2,
        1, 1, 2, 1, 2, 2, 1, 0
      ]
    },
    BAHAMUT: {
      intervalMs: 155,
      melodyType: 'sawtooth',
      melodyGain: 0.030,
      melodyFilter: 1550,
      harmonyType: 'square',
      harmonyGain: 0.018,
      harmonyFilter: 980,
      bassType: 'sawtooth',
      bassGain: 0.034,
      bassFilter: 480,
      percGain: 0.036,
      // C Phrygian / Volcanic Apocalypse Boss Theme
      melody: [
        261.63, 277.18, 261.63, 0, 392.00, 0, 349.23, 311.13,
        261.63, 277.18, 311.13, 0, 415.30, 392.00, 0, 0,
        523.25, 0, 466.16, 415.30, 392.00, 0, 349.23, 0,
        311.13, 277.18, 261.63, 0, 196.00, 261.63, 0, 0
      ],
      harmony: [
        196.00, 0, 207.65, 0, 233.08, 0, 207.65, 0,
        196.00, 0, 185.00, 0, 196.00, 0, 207.65, 0,
        261.63, 0, 233.08, 0, 207.65, 0, 196.00, 0,
        185.00, 0, 174.61, 0, 130.81, 0, 196.00, 0
      ],
      bass: [
        65.41, 65.41, 65.41, 0, 77.78, 77.78, 65.41, 0,
        65.41, 65.41, 82.41, 0, 98.00, 82.41, 77.78, 0,
        65.41, 65.41, 65.41, 98.00, 82.41, 82.41, 77.78, 0,
        98.00, 77.78, 65.41, 0, 49.00, 65.41, 65.41, 0
      ],
      perc: [
        1, 2, 1, 2, 1, 1, 2, 2,
        1, 2, 1, 2, 1, 2, 1, 2,
        1, 2, 1, 2, 1, 1, 2, 2,
        1, 2, 1, 1, 1, 2, 1, 2
      ]
    },
    NOSFERATU: {
      intervalMs: 195,
      melodyType: 'sawtooth',
      melodyGain: 0.028,
      melodyFilter: 1180,
      harmonyType: 'triangle',
      harmonyGain: 0.028,
      harmonyFilter: 900,
      bassType: 'sawtooth',
      bassGain: 0.028,
      bassFilter: 460,
      percGain: 0.022,
      // D Harmonic Minor Gothic Pipe Organ Blood Moon Theme
      melody: [
        293.66, 0, 440.00, 0, 349.23, 0, 415.30, 0,
        392.00, 349.23, 329.63, 277.18, 293.66, 0, 0, 0,
        587.33, 0, 523.25, 466.16, 440.00, 0, 415.30, 0,
        349.23, 329.63, 277.18, 220.00, 293.66, 0, 0, 0
      ],
      harmony: [
        146.83, 0, 220.00, 0, 174.61, 0, 207.65, 0,
        196.00, 0, 164.81, 0, 146.83, 0, 220.00, 0,
        293.66, 0, 261.63, 0, 220.00, 0, 207.65, 0,
        174.61, 0, 138.59, 0, 146.83, 0, 110.00, 0
      ],
      bass: [
        73.42, 0, 0, 73.42, 87.31, 0, 0, 103.83,
        98.00, 0, 82.41, 0, 73.42, 0, 69.30, 0,
        73.42, 0, 0, 110.00, 116.54, 0, 103.83, 0,
        87.31, 0, 69.30, 0, 73.42, 0, 0, 0
      ],
      perc: [
        1, 0, 0, 2, 1, 0, 2, 0,
        1, 0, 2, 0, 1, 0, 2, 2,
        1, 0, 0, 2, 1, 0, 2, 0,
        1, 2, 1, 0, 1, 0, 0, 0
      ]
    }
  };

  function isBrowserAudioSupported() {
    return typeof window !== 'undefined' && Boolean(window.AudioContext || window.webkitAudioContext);
  }

  function ensureContext() {
    if (!isBrowserAudioSupported()) return null;
    if (!ctx) {
      try {
        var AudioCtx = window.AudioContext || window.webkitAudioContext;
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        masterGain.gain.value = muted ? 0 : 0.42;
        masterGain.connect(ctx.destination);
        bgmGain = ctx.createGain();
        bgmGain.gain.value = 1.0;
        bgmGain.connect(masterGain);
        noiseBuffer = createWhiteNoiseBuffer(ctx);
      } catch (err) {
        ctx = null;
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      try {
        var resumePromise = ctx.resume();
        if (resumePromise && typeof resumePromise.catch === 'function') {
          resumePromise.catch(function () {});
        }
      } catch (e) {
        // Ignore until next user gesture
      }
    }
    return ctx;
  }

  function createWhiteNoiseBuffer(audioCtx) {
    var sampleRate = audioCtx.sampleRate || 44100;
    var length = Math.floor(sampleRate * 0.6);
    var buffer = audioCtx.createBuffer(1, length, sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function bindAutoUnlock() {
    if (gestureBound || typeof window === 'undefined' || typeof document === 'undefined') return;
    gestureBound = true;
    var unlockHandler = function () {
      unlock();
    };
    window.addEventListener('pointerdown', unlockHandler, { passive: true });
    window.addEventListener('keydown', unlockHandler, { passive: true });
  }

  function unlock() {
    var audioCtx = ensureContext();
    if (audioCtx && audioCtx.state === 'suspended') {
      try {
        var p = audioCtx.resume();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {});
        }
      } catch (e) {
        // Safe no-op
      }
    }
    return Boolean(audioCtx);
  }

  function playTone(opts) {
    if (muted) return;
    var audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;

    var now = audioCtx.currentTime + (opts.delay || 0);
    var duration = Math.max(0.015, opts.duration || 0.08);
    var type = opts.type || 'square';
    var freqStart = Math.max(24, Number(opts.freq) || 440);
    var freqEnd = opts.freqEnd ? Math.max(24, Number(opts.freqEnd)) : freqStart;
    var peakGain = Math.max(0.001, Math.min(1.0, Number(opts.gain) || 0.16));
    var attack = Math.min(duration * 0.35, opts.attack || 0.006);

    var osc = audioCtx.createOscillator();
    var gainNode = audioCtx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      if (opts.linearSweep) {
        osc.frequency.linearRampToValueAtTime(freqEnd, now + duration);
      } else {
        osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
      }
    }

    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.linearRampToValueAtTime(peakGain, now + attack);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    if (opts.filterFreq && audioCtx.createBiquadFilter) {
      var filter = audioCtx.createBiquadFilter();
      filter.type = opts.filterType || 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, now);
      osc.connect(filter);
      filter.connect(gainNode);
    } else {
      osc.connect(gainNode);
    }

    var targetBus = (opts.bus === 'bgm' && bgmGain) ? bgmGain : masterGain;
    gainNode.connect(targetBus);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  function playNoise(opts) {
    if (muted) return;
    var audioCtx = ensureContext();
    if (!audioCtx || !masterGain || !noiseBuffer) return;

    var now = audioCtx.currentTime + (opts.delay || 0);
    var duration = Math.max(0.015, opts.duration || 0.07);
    var peakGain = Math.max(0.001, Math.min(1.0, Number(opts.gain) || 0.18));

    var src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;

    var filter = audioCtx.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.filterFreq || 900, now);
    filter.Q.setValueAtTime(opts.q || 1.2, now);

    var gainNode = audioCtx.createGain();
    gainNode.gain.setValueAtTime(peakGain, now);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gainNode);
    var targetBus = (opts.bus === 'bgm' && bgmGain) ? bgmGain : masterGain;
    gainNode.connect(targetBus);

    src.start(now);
    src.stop(now + duration + 0.01);
  }

  // ============================================================================
  // 16+ PROCEDURAL 16-BIT FANTASY SFX CATALOG
  // ============================================================================

  /** 1. Single tile step */
  function playStep() {
    playTone({ type: 'triangle', freq: 145, freqEnd: 88, duration: 0.045, gain: 0.16 });
    playNoise({ duration: 0.025, gain: 0.05, filterFreq: 650, filterType: 'lowpass' });
  }

  /** 2. Auto-explore brisk tick */
  function playAutoTick() {
    playTone({ type: 'square', freq: 520, freqEnd: 585, duration: 0.026, gain: 0.065 });
  }

  /** 3. 1:1 Bump combat physical clash */
  function playBumpHit() {
    playNoise({ duration: 0.085, gain: 0.28, filterFreq: 1100, filterType: 'bandpass', q: 0.9 });
    playTone({ type: 'sawtooth', freq: 265, freqEnd: 72, duration: 0.115, gain: 0.24, filterFreq: 1600 });
    playTone({ type: 'square', freq: 130, freqEnd: 55, duration: 0.095, delay: 0.015, gain: 0.16 });
  }

  /** 4. Critical / Affinity advantage heavy strike */
  function playCriticalHit() {
    playBumpHit();
    playTone({ type: 'square', freq: 660, freqEnd: 990, duration: 0.09, delay: 0.03, gain: 0.16 });
    playTone({ type: 'sawtooth', freq: 880, freqEnd: 440, duration: 0.13, delay: 0.08, gain: 0.15 });
  }

  /** 5. Divine Shield block metallic resonance */
  function playShieldBlock() {
    playTone({ type: 'triangle', freq: 880, freqEnd: 910, duration: 0.15, gain: 0.22 });
    playTone({ type: 'triangle', freq: 1318.5, freqEnd: 1360, duration: 0.16, delay: 0.015, gain: 0.18 });
    playTone({ type: 'square', freq: 1760, freqEnd: 1720, duration: 0.12, delay: 0.03, gain: 0.09 });
  }

  /** 6. Hero Power activation — class-distinct 16-bit SFX (backward-compatible with no args) */
  function playHeroPower(heroId) {
    var key = heroId ? String(heroId).toLowerCase() : '';
    if (key.indexOf('paladin') !== -1) {
      // Divine Aegis golden radiant triad chime
      var pNotes = [523.25, 659.25, 783.99, 1046.50];
      for (var p = 0; p < pNotes.length; p++) {
        playTone({ type: 'triangle', freq: pNotes[p], duration: p === 3 ? 0.28 : 0.12, delay: p * 0.04, gain: 0.18 });
        playTone({ type: 'square', freq: pNotes[p] * 2, duration: 0.09, delay: p * 0.04 + 0.01, gain: 0.05, filterFreq: 3200 });
      }
      return;
    }
    if (key.indexOf('berserker') !== -1) {
      // Blood Rage savage roar + heavy drum
      playTone({ type: 'sawtooth', freq: 185, freqEnd: 82, duration: 0.22, gain: 0.22, filterFreq: 980 });
      playNoise({ duration: 0.16, delay: 0.02, gain: 0.20, filterType: 'lowpass', filterFreq: 760 });
      playTone({ type: 'square', freq: 110, freqEnd: 165, duration: 0.16, delay: 0.08, gain: 0.14, filterFreq: 1200 });
      return;
    }
    if (key.indexOf('rogue') !== -1) {
      // Shadow Ambush crisp blade swoosh + high glint
      playNoise({ duration: 0.09, gain: 0.18, filterType: 'highpass', filterFreq: 1800 });
      playTone({ type: 'square', freq: 1174.66, freqEnd: 1760.00, duration: 0.07, delay: 0.03, gain: 0.13, filterFreq: 3400 });
      playTone({ type: 'triangle', freq: 880, freqEnd: 440, duration: 0.08, delay: 0.07, gain: 0.10 });
      return;
    }
    if (key.indexOf('archmage') !== -1) {
      // Arcane Bolt crystalline zap sweep
      playTone({ type: 'sawtooth', freq: 1320, freqEnd: 330, duration: 0.16, gain: 0.16, filterFreq: 2800 });
      playTone({ type: 'triangle', freq: 880, freqEnd: 1760, duration: 0.14, delay: 0.02, gain: 0.14 });
      playNoise({ duration: 0.08, delay: 0.05, gain: 0.12, filterType: 'bandpass', filterFreq: 2200 });
      return;
    }
    if (key.indexOf('ranger') !== -1) {
      // Hawk Eye wind whistle + bowstring ping
      playTone({ type: 'triangle', freq: 659.25, freqEnd: 1318.51, duration: 0.13, gain: 0.15 });
      playNoise({ duration: 0.12, delay: 0.02, gain: 0.09, filterType: 'bandpass', filterFreq: 1500, q: 2.0 });
      playTone({ type: 'square', freq: 1046.50, freqEnd: 783.99, duration: 0.08, delay: 0.11, gain: 0.10, filterFreq: 2400 });
      return;
    }
    if (key.indexOf('diplomat') !== -1) {
      // Royal Decree court trumpet call
      var dSeq = [
        { f: 392.00, d: 0.08, t: 0.00 },
        { f: 523.25, d: 0.08, t: 0.08 },
        { f: 659.25, d: 0.12, t: 0.16 },
        { f: 783.99, d: 0.22, t: 0.27 }
      ];
      for (var d = 0; d < dSeq.length; d++) {
        playTone({ type: 'sawtooth', freq: dSeq[d].f, duration: dSeq[d].d, delay: dSeq[d].t, gain: 0.11, filterFreq: 2000 });
        playTone({ type: 'triangle', freq: dSeq[d].f * 0.5, duration: dSeq[d].d + 0.02, delay: dSeq[d].t, gain: 0.11 });
      }
      return;
    }
    if (key.indexOf('dark_knight') !== -1) {
      // Soul Reap dark descending drain chord
      playTone({ type: 'sawtooth', freq: 293.66, freqEnd: 146.83, duration: 0.24, gain: 0.16, filterFreq: 950 });
      playTone({ type: 'square', freq: 207.65, freqEnd: 103.83, duration: 0.26, delay: 0.04, gain: 0.11, filterFreq: 850 });
      playTone({ type: 'triangle', freq: 440, freqEnd: 220, duration: 0.18, delay: 0.08, gain: 0.12 });
      return;
    }
    if (key.indexOf('alchemist') !== -1) {
      // Golden Elixir bubbling shimmer
      var aNotes = [392.00, 493.88, 659.25, 587.33, 880.00];
      for (var a = 0; a < aNotes.length; a++) {
        playTone({ type: 'triangle', freq: aNotes[a], freqEnd: aNotes[a] * 1.12, duration: 0.075, delay: a * 0.042, gain: 0.14 });
      }
      return;
    }

    // Default Hero Power ascending 4-note arpeggio
    var notes = [523.25, 659.25, 783.99, 1046.50]; // C5 - E5 - G5 - C6
    for (var i = 0; i < notes.length; i++) {
      playTone({
        type: 'square',
        freq: notes[i],
        duration: i === 3 ? 0.14 : 0.065,
        delay: i * 0.048,
        gain: 0.15,
        filterFreq: 2600
      });
      playTone({
        type: 'triangle',
        freq: notes[i] * 0.5,
        duration: 0.08,
        delay: i * 0.048,
        gain: 0.11
      });
    }
  }

  /** 7. Healing Spring / Potion / Rest warm triad */
  function playHeal() {
    var notes = [349.23, 440.00, 523.25, 698.46]; // F4 - A4 - C5 - F5
    for (var i = 0; i < notes.length; i++) {
      playTone({
        type: 'triangle',
        freq: notes[i],
        duration: 0.13,
        delay: i * 0.055,
        gain: 0.18
      });
    }
  }

  /** 8. Hero Level-Up 16-bit RPG fanfare */
  function playLevelUp() {
    var seq = [
      { f: 523.25, d: 0.07, t: 0.00 },
      { f: 587.33, d: 0.07, t: 0.07 },
      { f: 659.25, d: 0.07, t: 0.14 },
      { f: 783.99, d: 0.09, t: 0.21 },
      { f: 1046.50, d: 0.22, t: 0.30 }
    ];
    for (var i = 0; i < seq.length; i++) {
      playTone({ type: 'square', freq: seq[i].f, duration: seq[i].d, delay: seq[i].t, gain: 0.15, filterFreq: 3000 });
      playTone({ type: 'triangle', freq: seq[i].f * 0.5, duration: seq[i].d + 0.03, delay: seq[i].t, gain: 0.12 });
    }
  }

  /** 9. Spirit Relic / Treasure Shrine discovery 4-note fanfare */
  function playRelicFound() {
    var notes = [392.00, 493.88, 587.33, 783.99]; // G4 - B4 - D5 - G5
    for (var i = 0; i < notes.length; i++) {
      var dur = i === 3 ? 0.26 : 0.085;
      playTone({
        type: 'square',
        freq: notes[i],
        duration: dur,
        delay: i * 0.075,
        gain: 0.17,
        filterFreq: 2800
      });
      playTone({
        type: 'triangle',
        freq: notes[i] * 1.5,
        duration: dur * 0.85,
        delay: i * 0.075 + 0.01,
        gain: 0.09
      });
    }
  }

  /** 10. Real-time World Broadcast herald signal */
  function playWorldBroadcast() {
    playTone({ type: 'sawtooth', freq: 587.33, duration: 0.085, delay: 0, gain: 0.14, filterFreq: 2200 });
    playTone({ type: 'sawtooth', freq: 880.00, duration: 0.14, delay: 0.085, gain: 0.16, filterFreq: 2400 });
    playTone({ type: 'triangle', freq: 440.00, duration: 0.14, delay: 0.085, gain: 0.10 });
  }

  /** 11. Direct AI Rival Encounter tense minor alert */
  function playEncounterAlert() {
    playTone({ type: 'square', freq: 659.25, duration: 0.09, delay: 0, gain: 0.17, filterFreq: 2200 });
    playTone({ type: 'square', freq: 466.16, duration: 0.14, delay: 0.09, gain: 0.18, filterFreq: 2000 });
    playTone({ type: 'sawtooth', freq: 233.08, duration: 0.18, delay: 0.09, gain: 0.12, filterFreq: 1200 });
  }

  /** 12. City-State Suzerain / Alliance majestic major chord */
  function playCityAlly() {
    var chord = [261.63, 329.63, 392.00, 523.25]; // C4 - E4 - G4 - C5
    for (var i = 0; i < chord.length; i++) {
      playTone({
        type: i < 2 ? 'triangle' : 'square',
        freq: chord[i],
        duration: 0.36,
        delay: i * 0.035,
        gain: i < 2 ? 0.16 : 0.11,
        filterFreq: 2200
      });
    }
  }

  /** 13. City-State Plunder & Bounty war-horn + tritone alarm */
  function playCityPlunder() {
    playTone({ type: 'sawtooth', freq: 110.00, freqEnd: 98.00, duration: 0.36, gain: 0.24, filterFreq: 900 });
    playTone({ type: 'sawtooth', freq: 155.56, freqEnd: 146.83, duration: 0.32, delay: 0.04, gain: 0.18, filterFreq: 1100 });
    playNoise({ duration: 0.18, delay: 0.02, gain: 0.14, filterFreq: 700, filterType: 'lowpass' });
  }

  /** 14. Hero Permadeath funeral bell & minor descent */
  function playHeroDeath() {
    var dirge = [220.00, 174.61, 146.83]; // A3 - F3 - D3
    for (var i = 0; i < dirge.length; i++) {
      playTone({
        type: 'triangle',
        freq: dirge[i],
        freqEnd: dirge[i] * 0.98,
        duration: i === 2 ? 0.42 : 0.22,
        delay: i * 0.19,
        gain: 0.24
      });
      playTone({
        type: 'square',
        freq: dirge[i] * 2,
        duration: 0.16,
        delay: i * 0.19,
        gain: 0.07,
        filterFreq: 1100
      });
    }
  }

  /** 15. Post-Mortem Chronicle timeline parchment/harp tick */
  function playChronicleTurn() {
    playTone({ type: 'triangle', freq: 659.25, freqEnd: 523.25, duration: 0.065, gain: 0.12 });
  }

  /** 16. Sovereign Continent Victory 6-note fanfare (supports cosmetic variants) */
  function playVictoryFanfare(variant) {
    var mode = variant || 'default';
    if (!variant && typeof window !== 'undefined' && window.OtherHeroesAchievements) {
      var eq = window.OtherHeroesAchievements.getEquippedCosmetics('');
      if (eq && eq.fanfare && eq.fanfare.id) mode = eq.fanfare.id;
    }
    var fanfare;
    var leadType = 'square';
    if (mode === 'royal_organ') {
      leadType = 'sawtooth';
      fanfare = [
        { f: 440.00, d: 0.14, t: 0.00 },
        { f: 554.37, d: 0.14, t: 0.15 },
        { f: 659.25, d: 0.16, t: 0.30 },
        { f: 880.00, d: 0.42, t: 0.48 }
      ];
    } else if (mode === 'classic_chronicle') {
      leadType = 'triangle';
      fanfare = [
        { f: 392.00, d: 0.13, t: 0.00 },
        { f: 493.88, d: 0.13, t: 0.14 },
        { f: 587.33, d: 0.15, t: 0.28 },
        { f: 783.99, d: 0.18, t: 0.44 },
        { f: 987.77, d: 0.36, t: 0.63 }
      ];
    } else {
      fanfare = [
        { f: 523.25, d: 0.11, t: 0.00 }, // C5
        { f: 392.00, d: 0.10, t: 0.12 }, // G4
        { f: 523.25, d: 0.11, t: 0.23 }, // C5
        { f: 659.25, d: 0.14, t: 0.35 }, // E5
        { f: 783.99, d: 0.16, t: 0.50 }, // G5
        { f: 1046.50, d: 0.38, t: 0.67 } // C6
      ];
    }
    for (var i = 0; i < fanfare.length; i++) {
      var n = fanfare[i];
      playTone({ type: leadType, freq: n.f, duration: n.d, delay: n.t, gain: 0.16, filterFreq: 3200 });
      playTone({ type: 'triangle', freq: n.f * 0.5, duration: n.d + 0.04, delay: n.t, gain: 0.15 });
    }
  }

  /** 16b. Achievement Unlock 16-bit sparkle arpeggio */
  function playAchievementUnlock() {
    var notes = [
      { f: 659.25, d: 0.08, t: 0.00 },
      { f: 783.99, d: 0.08, t: 0.08 },
      { f: 1046.50, d: 0.10, t: 0.16 },
      { f: 1318.51, d: 0.24, t: 0.26 }
    ];
    for (var i = 0; i < notes.length; i++) {
      playTone({ type: 'triangle', freq: notes[i].f, duration: notes[i].d, delay: notes[i].t, gain: 0.16, filterFreq: 3800 });
      playTone({ type: 'square', freq: notes[i].f * 0.5, duration: notes[i].d, delay: notes[i].t, gain: 0.07, filterFreq: 2400 });
    }
  }

  /** 17. Subtle UI click */
  function playUiClick() {
    playTone({ type: 'triangle', freq: 740, freqEnd: 880, duration: 0.03, gain: 0.09 });
  }

  /** 18. Invalid / Blocked action low buzz */
  function playError() {
    playTone({ type: 'sawtooth', freq: 150, freqEnd: 110, duration: 0.09, gain: 0.13, filterFreq: 800 });
  }

  /** 19. Central Raid Dragon Breath fire roar */
  function playDragonBreath() {
    playNoise({ duration: 0.42, gain: 0.24, filterFreq: 1600, filterType: 'bandpass' });
    playTone({ type: 'sawtooth', freq: 130, freqEnd: 68, duration: 0.45, gain: 0.22, filterFreq: 900 });
    playTone({ type: 'square', freq: 220, freqEnd: 110, duration: 0.35, delay: 0.06, gain: 0.12, filterFreq: 1400 });
  }

  /** 20. Central Raid Dragon Charge & Knockback impact */
  function playDragonCharge() {
    playTone({ type: 'sawtooth', freq: 95, freqEnd: 42, duration: 0.30, gain: 0.28, filterFreq: 750 });
    playNoise({ duration: 0.22, delay: 0.04, gain: 0.22, filterFreq: 650, filterType: 'lowpass' });
    playTone({ type: 'square', freq: 185, freqEnd: 82, duration: 0.18, delay: 0.08, gain: 0.15, filterFreq: 1100 });
  }

  /** 21. Coalition Diplomatic Offer horn */
  function playCoalitionHorn() {
    playTone({ type: 'triangle', freq: 392.00, duration: 0.13, delay: 0, gain: 0.17 });
    playTone({ type: 'square', freq: 523.25, duration: 0.15, delay: 0.11, gain: 0.13, filterFreq: 2100 });
    playTone({ type: 'triangle', freq: 659.25, duration: 0.24, delay: 0.22, gain: 0.16 });
  }

  /** 22. Pentagon Forge / Dragon Soul awakening shimmer */
  function playPentagonForge() {
    var notes = [523.25, 659.25, 783.99, 1046.50, 1318.51];
    for (var i = 0; i < notes.length; i++) {
      playTone({ type: 'square', freq: notes[i], duration: 0.22, delay: i * 0.055, gain: 0.13, filterFreq: 3400 });
      playTone({ type: 'triangle', freq: notes[i] * 0.5, duration: 0.26, delay: i * 0.055, gain: 0.12 });
    }
  }

  /** 23. Bahamut slow collapse roar + triple shockwave + Dragon Soul ascension chord */
  function playBahamutCollapse() {
    // Deep dragon roar descending
    playTone({ type: 'sawtooth', freq: 140, freqEnd: 36, duration: 0.85, delay: 0, gain: 0.24, filterFreq: 480 });
    playTone({ type: 'triangle', freq: 92, freqEnd: 28, duration: 0.90, delay: 0.04, gain: 0.20 });
    // Triple explosion noise bursts
    var burstDelays = [0, 0.28, 0.58];
    for (var b = 0; b < burstDelays.length; b++) {
      playNoise({ duration: 0.22, delay: burstDelays[b], gain: 0.24 - b * 0.03, filterType: 'lowpass', filterFreq: 680 - b * 120, q: 1.0 });
    }
    // Majestic 4-note rising golden Dragon Soul awakening arpeggio
    var soulNotes = [523.25, 659.25, 783.99, 1046.50];
    for (var n = 0; n < soulNotes.length; n++) {
      var d = 0.85 + n * 0.09;
      playTone({ type: 'triangle', freq: soulNotes[n], duration: 0.34, delay: d, gain: 0.16 });
      playTone({ type: 'square', freq: soulNotes[n] * 1.5, duration: 0.24, delay: d + 0.02, gain: 0.09, filterFreq: 3200 });
    }
  }

  /** 24. Hidden Boss Crimson Vampire Nosferatu pipe-organ minor chord (D3-F3-Ab3-D4) */
  function playVampireAwaken() {
    var chord = [146.83, 174.61, 207.65, 293.66];
    for (var i = 0; i < chord.length; i++) {
      playTone({ type: 'sawtooth', freq: chord[i], duration: 0.62, delay: i * 0.07, gain: 0.14, filterFreq: 1100, attack: 0.04 });
      playTone({ type: 'triangle', freq: chord[i] * 0.5, duration: 0.68, delay: i * 0.07, gain: 0.14, attack: 0.04 });
    }
    playNoise({ duration: 0.26, delay: 0.18, gain: 0.14, filterType: 'bandpass', filterFreq: 540, q: 1.4 });
  }

  /** 25. Bahamut seismic awakening dragon roar */
  function playBahamutRoar() {
    playTone({ type: 'sawtooth', freq: 120, freqEnd: 46, duration: 0.68, gain: 0.24, filterFreq: 620, attack: 0.03 });
    playTone({ type: 'square', freq: 92, freqEnd: 38, duration: 0.62, delay: 0.05, gain: 0.16, filterFreq: 480 });
    playNoise({ duration: 0.54, delay: 0.02, gain: 0.22, filterType: 'bandpass', filterFreq: 780, q: 0.9 });
  }

  /** 26. Blood Moon ominous bell & crimson choir drone */
  function playBloodMoon() {
    // Low church bell + dissonant minor second overtone
    playTone({ type: 'triangle', freq: 146.83, freqEnd: 142.0, duration: 0.85, gain: 0.20, attack: 0.01 });
    playTone({ type: 'square', freq: 293.66, freqEnd: 288.0, duration: 0.55, delay: 0.01, gain: 0.06, filterFreq: 1100 });
    playTone({ type: 'sawtooth', freq: 155.56, duration: 0.78, delay: 0.12, gain: 0.10, filterFreq: 720, attack: 0.06 });
    playNoise({ duration: 0.32, delay: 0.10, gain: 0.10, filterType: 'bandpass', filterFreq: 420, q: 1.8 });
  }

  /** 27. Sacred Relic crystalline chime shimmer */
  function playRelicChime() {
    var chime = [783.99, 1046.50, 1318.51, 1567.98, 2093.00];
    for (var i = 0; i < chime.length; i++) {
      playTone({ type: 'triangle', freq: chime[i], duration: i === 4 ? 0.38 : 0.16, delay: i * 0.045, gain: 0.13 });
      playTone({ type: 'square', freq: chime[i] * 0.5, duration: 0.12, delay: i * 0.045 + 0.01, gain: 0.05, filterFreq: 3200 });
    }
  }

  /** Generic named SFX dispatcher for convenience */
  function playSfx(name, arg) {
    var map = {
      step: playStep,
      autoTick: playAutoTick,
      bumpHit: playBumpHit,
      criticalHit: playCriticalHit,
      shieldBlock: playShieldBlock,
      heroPower: playHeroPower,
      heal: playHeal,
      levelUp: playLevelUp,
      relicFound: playRelicFound,
      relicChime: playRelicChime,
      worldBroadcast: playWorldBroadcast,
      encounterAlert: playEncounterAlert,
      cityAlly: playCityAlly,
      cityPlunder: playCityPlunder,
      heroDeath: playHeroDeath,
      chronicleTurn: playChronicleTurn,
      victoryFanfare: playVictoryFanfare,
      uiClick: playUiClick,
      error: playError,
      dragonBreath: playDragonBreath,
      dragonCharge: playDragonCharge,
      coalitionHorn: playCoalitionHorn,
      pentagonForge: playPentagonForge,
      bahamutCollapse: playBahamutCollapse,
      bahamutRoar: playBahamutRoar,
      vampireAwaken: playVampireAwaken,
      bloodMoon: playBloodMoon
    };
    var fn = map[name];
    if (typeof fn === 'function') fn(arg);
  }

  // ============================================================================
  // 16-BIT DYNAMIC 4-CHANNEL BGM ENGINE (EXPLORE / TENSION / BAHAMUT / NOSFERATU)
  // ============================================================================

  function normalizeMood(mood) {
    var m = String(mood || 'EXPLORE').toUpperCase();
    if (BGM_THEMES[m]) return m;
    return 'EXPLORE';
  }

  function stepBgm() {
    if (!bgmEnabled || muted) return;
    var audioCtx = ensureContext();
    if (!audioCtx || audioCtx.state !== 'running') return;

    var theme = BGM_THEMES[bgmMood] || BGM_THEMES.EXPLORE;
    var idx = bgmStep % theme.melody.length;
    var stepDur = theme.intervalMs / 1000;

    // Channel 1: Melody
    var mel = theme.melody[idx];
    if (mel > 0) {
      playTone({
        bus: 'bgm',
        type: theme.melodyType,
        freq: mel,
        duration: stepDur * 0.88,
        gain: theme.melodyGain,
        attack: 0.012,
        filterFreq: theme.melodyFilter || 2200
      });
    }

    // Channel 2: Harmony / Arpeggio pad
    var harm = theme.harmony[idx];
    if (harm > 0) {
      playTone({
        bus: 'bgm',
        type: theme.harmonyType,
        freq: harm,
        duration: stepDur * 1.15,
        gain: theme.harmonyGain,
        attack: 0.015,
        filterFreq: theme.harmonyFilter || 1100
      });
    }

    // Channel 3: Bass
    var bass = theme.bass[idx];
    if (bass > 0) {
      playTone({
        bus: 'bgm',
        type: theme.bassType,
        freq: bass,
        duration: stepDur * 1.2,
        gain: theme.bassGain,
        attack: 0.008,
        filterFreq: theme.bassFilter || 700
      });
    }

    // Channel 4: Noise Percussion (1 = retro kick/tom, 2 = crisp hi-hat/snare)
    var perc = theme.perc[idx];
    if (perc === 1) {
      playTone({
        bus: 'bgm',
        type: 'triangle',
        freq: 118,
        freqEnd: 46,
        duration: 0.065,
        gain: theme.percGain * 1.4
      });
    } else if (perc === 2) {
      playNoise({
        bus: 'bgm',
        duration: 0.04,
        gain: theme.percGain,
        filterType: 'bandpass',
        filterFreq: 2400,
        q: 1.5
      });
    }

    bgmStep = (bgmStep + 1) % theme.melody.length;
  }

  function restartBgmInterval() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
    if (bgmEnabled && typeof setInterval === 'function' && isBrowserAudioSupported()) {
      var theme = BGM_THEMES[bgmMood] || BGM_THEMES.EXPLORE;
      bgmTimer = setInterval(stepBgm, theme.intervalMs);
    }
  }

  function setBgmMood(nextMood) {
    var normalized = normalizeMood(nextMood);
    if (normalized === bgmMood) return bgmMood;

    var prevMood = bgmMood;
    bgmMood = normalized;

    if (bgmTransitionTimer) {
      clearTimeout(bgmTransitionTimer);
      bgmTransitionTimer = null;
    }

    // Smooth crossfade-like volume dip & ramp on the dedicated BGM bus
    if (ctx && bgmGain && bgmEnabled && !muted) {
      var now = ctx.currentTime;
      try {
        bgmGain.gain.cancelScheduledValues(now);
        bgmGain.gain.setValueAtTime(bgmGain.gain.value, now);
        bgmGain.gain.linearRampToValueAtTime(0.08, now + 0.16);
      } catch (e) {
        // Safe no-op on older implementations
      }
      bgmTransitionTimer = setTimeout(function () {
        bgmTransitionTimer = null;
        bgmStep = 0;
        restartBgmInterval();
        if (ctx && bgmGain) {
          var t = ctx.currentTime;
          try {
            bgmGain.gain.cancelScheduledValues(t);
            bgmGain.gain.setValueAtTime(0.08, t);
            bgmGain.gain.linearRampToValueAtTime(1.0, t + 0.28);
          } catch (err) {
            bgmGain.gain.value = 1.0;
          }
        }
      }, 170);
    } else if (prevMood !== normalized) {
      bgmStep = 0;
      restartBgmInterval();
    }

    return bgmMood;
  }

  function getBgmMood() {
    return bgmMood;
  }

  function startBgm(optionalMood) {
    if (optionalMood) bgmMood = normalizeMood(optionalMood);
    bgmEnabled = true;
    ensureContext();
    if (ctx && bgmGain) {
      try {
        bgmGain.gain.setValueAtTime(1.0, ctx.currentTime);
      } catch (e) {}
    }
    restartBgmInterval();
    return bgmEnabled;
  }

  function stopBgm() {
    bgmEnabled = false;
    if (bgmTransitionTimer) {
      clearTimeout(bgmTransitionTimer);
      bgmTransitionTimer = null;
    }
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
    return bgmEnabled;
  }

  function toggleBgm() {
    if (bgmEnabled) {
      stopBgm();
    } else {
      startBgm();
    }
    return bgmEnabled;
  }

  function isBgmPlaying() {
    return Boolean(bgmEnabled && !muted);
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (ctx && masterGain) {
      masterGain.gain.setValueAtTime(muted ? 0 : 0.42, ctx.currentTime);
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  bindAutoUnlock();

  return Object.freeze({
    unlock: unlock,
    playStep: playStep,
    playAutoTick: playAutoTick,
    playBumpHit: playBumpHit,
    playCriticalHit: playCriticalHit,
    playShieldBlock: playShieldBlock,
    playHeroPower: playHeroPower,
    playHeal: playHeal,
    playLevelUp: playLevelUp,
    playRelicFound: playRelicFound,
    playWorldBroadcast: playWorldBroadcast,
    playEncounterAlert: playEncounterAlert,
    playCityAlly: playCityAlly,
    playCityPlunder: playCityPlunder,
    playHeroDeath: playHeroDeath,
    playChronicleTurn: playChronicleTurn,
    playVictoryFanfare: playVictoryFanfare,
    playAchievementUnlock: playAchievementUnlock,
    playUiClick: playUiClick,
    playError: playError,
    playDragonBreath: playDragonBreath,
    playDragonCharge: playDragonCharge,
    playCoalitionHorn: playCoalitionHorn,
    playPentagonForge: playPentagonForge,
    playBahamutCollapse: playBahamutCollapse,
    playBahamutRoar: playBahamutRoar,
    playVampireAwaken: playVampireAwaken,
    playBloodMoon: playBloodMoon,
    playRelicChime: playRelicChime,
    playSfx: playSfx,
    setBgmMood: setBgmMood,
    getBgmMood: getBgmMood,
    startBgm: startBgm,
    stopBgm: stopBgm,
    toggleBgm: toggleBgm,
    isBgmPlaying: isBgmPlaying,
    setMuted: setMuted,
    toggleMute: toggleMute,
    isMuted: isMuted
  });
});
