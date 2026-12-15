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
  var noiseBuffer = null;
  var muted = false;
  var bgmEnabled = false;
  var bgmTimer = null;
  var bgmStep = 0;
  var gestureBound = false;

  // D Dorian / Heroic Fantasy 16-bit Overworld BGM sequence (frequencies in Hz)
  var BGM_MELODY = [
    293.66, 0, 349.23, 440.00, 392.00, 0, 349.23, 329.63,
    293.66, 329.63, 349.23, 440.00, 523.25, 0, 440.00, 0,
    392.00, 0, 440.00, 523.25, 587.33, 0, 523.25, 440.00,
    392.00, 349.23, 329.63, 293.66, 329.63, 0, 293.66, 0
  ];

  var BGM_BASS = [
    146.83, 146.83, 220.00, 220.00, 174.61, 174.61, 196.00, 196.00,
    146.83, 146.83, 174.61, 174.61, 130.81, 130.81, 220.00, 220.00,
    196.00, 196.00, 220.00, 220.00, 146.83, 146.83, 174.61, 174.61,
    196.00, 174.61, 164.81, 146.83, 164.81, 164.81, 146.83, 146.83
  ];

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

    gainNode.connect(masterGain);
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
    gainNode.connect(masterGain);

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

  /** 6. Hero Power activation ascending 4-note arpeggio */
  function playHeroPower() {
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

  /** 16. Sovereign Continent Victory 6-note fanfare */
  function playVictoryFanfare() {
    var fanfare = [
      { f: 523.25, d: 0.11, t: 0.00 }, // C5
      { f: 392.00, d: 0.10, t: 0.12 }, // G4
      { f: 523.25, d: 0.11, t: 0.23 }, // C5
      { f: 659.25, d: 0.14, t: 0.35 }, // E5
      { f: 783.99, d: 0.16, t: 0.50 }, // G5
      { f: 1046.50, d: 0.38, t: 0.67 } // C6
    ];
    for (var i = 0; i < fanfare.length; i++) {
      var n = fanfare[i];
      playTone({ type: 'square', freq: n.f, duration: n.d, delay: n.t, gain: 0.17, filterFreq: 3200 });
      playTone({ type: 'triangle', freq: n.f * 0.5, duration: n.d + 0.04, delay: n.t, gain: 0.15 });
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

  // ============================================================================
  // 16-BIT CONTINENT ADVENTURE LOOP BGM
  // ============================================================================

  function stepBgm() {
    if (!bgmEnabled || muted) return;
    var audioCtx = ensureContext();
    if (!audioCtx || audioCtx.state !== 'running') return;

    var idx = bgmStep % BGM_MELODY.length;
    var mel = BGM_MELODY[idx];
    var bass = BGM_BASS[idx];

    if (mel > 0) {
      playTone({
        type: 'triangle',
        freq: mel,
        duration: 0.19,
        gain: 0.045,
        attack: 0.015
      });
    }
    if (bass > 0 && idx % 2 === 0) {
      playTone({
        type: 'square',
        freq: bass,
        duration: 0.28,
        gain: 0.022,
        filterFreq: 750
      });
    }
    bgmStep = (bgmStep + 1) % BGM_MELODY.length;
  }

  function startBgm() {
    bgmEnabled = true;
    ensureContext();
    if (bgmTimer) clearInterval(bgmTimer);
    if (typeof setInterval === 'function' && isBrowserAudioSupported()) {
      bgmTimer = setInterval(stepBgm, 230);
    }
    return bgmEnabled;
  }

  function stopBgm() {
    bgmEnabled = false;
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
    playUiClick: playUiClick,
    playError: playError,
    playDragonBreath: playDragonBreath,
    playDragonCharge: playDragonCharge,
    playCoalitionHorn: playCoalitionHorn,
    playPentagonForge: playPentagonForge,
    playBahamutCollapse: playBahamutCollapse,
    playVampireAwaken: playVampireAwaken,
    startBgm: startBgm,
    stopBgm: stopBgm,
    toggleBgm: toggleBgm,
    isBgmPlaying: isBgmPlaying,
    setMuted: setMuted,
    toggleMute: toggleMute,
    isMuted: isMuted
  });
});
