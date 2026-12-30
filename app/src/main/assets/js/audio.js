/**
 * audio.js — 100% Offline Procedural Web Audio Synthesizer & Zurkhaneh Zarb Soundtrack
 * Synthesizes:
 *  - Flesh punch impact, heavy power punch, blocked leather thud, hit groan,
 *    ring bell, 1-2-3 knockdown gong, crowd roar, dodge whoosh, special Pahlevan strike
 *  - Epic looping Zurkhaneh Tombak/Zarb + Morshed bell percussion rhythm
 */
window.PBAudio = (function () {
  'use strict';

  let ctx = null;
  let noiseBuf = null;
  let muted = false;
  let musicTimer = null;
  let stepIdx = 0;

  try {
    muted = localStorage.getItem('pb_muted') === '1';
  } catch (e) {}

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      // Pre-generate 1.5s white noise buffer (zero runtime allocations)
      const len = Math.floor(ctx.sampleRate * 1.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function playPunch(heavy) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;

    // Low flesh sub-thump
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 155 : 195, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + (heavy ? 0.22 : 0.13));
    g.gain.setValueAtTime(heavy ? 0.85 : 0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.24 : 0.14));
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.26);

    // Leather-on-flesh slap noise
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(heavy ? 750 : 1200, now);
    filt.Q.value = 1.4;
    const ng = c.createGain();
    ng.gain.setValueAtTime(heavy ? 0.65 : 0.40, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.16 : 0.09));
    src.connect(filt).connect(ng).connect(c.destination);
    src.start(now);
    src.stop(now + 0.18);
  }

  function playBlock() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  function playCounterChime() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const freqs = [660, 990, 1320];
    for (let i = 0; i < freqs.length; i++) {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[i], now + i * 0.03);
      g.gain.setValueAtTime(0.22, now + i * 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(g).connect(c.destination);
      osc.start(now + i * 0.03);
      osc.stop(now + 0.38);
    }
  }

  function playGroan(isBoss) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const filt = c.createBiquadFilter();
    const g = c.createGain();
    osc.type = 'sawtooth';
    const f0 = isBoss ? 115 : 150;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.62, now + 0.22);
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(420, now);
    filt.Q.value = 3.2;
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(filt).connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  function playWhoosh() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(380, now);
    filt.frequency.exponentialRampToValueAtTime(1400, now + 0.10);
    filt.Q.value = 2.0;
    const g = c.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    src.connect(filt).connect(g).connect(c.destination);
    src.start(now);
    src.stop(now + 0.15);
  }

  function playBell(strikes) {
    const c = ensureContext();
    if (!c) return;
    const count = strikes || 1;
    for (let s = 0; s < count; s++) {
      const t = c.currentTime + s * 0.26;
      const partials = [820, 1690, 2410];
      for (let i = 0; i < partials.length; i++) {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(partials[i], t);
        g.gain.setValueAtTime(0.22 / (i + 1), t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.95);
        osc.connect(g).connect(c.destination);
        osc.start(t);
        osc.stop(t + 1.0);
      }
    }
  }

  function playCountGong() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(105, now + 0.45);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.58);
  }

  function playCrowdCheer() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(650, now);
    filt.frequency.linearRampToValueAtTime(1150, now + 0.45);
    filt.Q.value = 1.1;
    const g = c.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    src.connect(filt).connect(g).connect(c.destination);
    src.start(now);
    src.stop(now + 1.3);
  }

  function playSpecialBoom() {
    playPunch(true);
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.55);
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.62);
  }

  /**
   * Epic Zurkhaneh Zarb (Tombak) + Morshed Bell 6/8 Rhythm Loop
   */
  function playZarbStep() {
    if (muted || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    // 12-step epic Persian 6/8 Zurkhaneh rhythm: Tom (bass), Bak (snap), Bell (zang)
    const pattern = ['T', '-', 'B', 'T', 'B', '-', 'T', '-', 'B', 'B', 'T', 'Z'];
    const beat = pattern[stepIdx % pattern.length];
    stepIdx++;

    if (beat === 'T') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(108, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.14);
      g.gain.setValueAtTime(0.20, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (beat === 'B') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.055);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    } else if (beat === 'Z') {
      // Morshed Bell accent
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.34);
    }
  }

  function startMusic() {
    ensureContext();
    if (musicTimer) return;
    musicTimer = setInterval(playZarbStep, 175);
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function pauseAll() {
    stopMusic();
    if (ctx && ctx.state === 'running') {
      ctx.suspend().catch(function () {});
    }
  }

  function resumeAll() {
    if (!muted && ctx && ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
  }

  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem('pb_muted', muted ? '1' : '0'); } catch (e) {}
    if (muted) {
      pauseAll();
    } else {
      ensureContext();
      startMusic();
    }
    return muted;
  }

  return {
    isMuted: function () { return muted; },
    toggleMute: toggleMute,
    startMusic: startMusic,
    stopMusic: stopMusic,
    pauseAll: pauseAll,
    resumeAll: resumeAll,
    playPunch: playPunch,
    playBlock: playBlock,
    playCounterChime: playCounterChime,
    playGroan: playGroan,
    playWhoosh: playWhoosh,
    playBell: playBell,
    playCountGong: playCountGong,
    playCrowdCheer: playCrowdCheer,
    playSpecialBoom: playSpecialBoom
  };
})();
