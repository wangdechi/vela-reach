// Synthesised sound, no audio files: short WebAudio blips for survey,
// harvest, hits and flares, a quiet thrust hum while the engine burns,
// and a little fanfare for a completed expedition. Silent until the
// player's first gesture (browsers require it), and M toggles mute.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let hum = null;

  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, when, slideTo) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + (when || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain || 0.08, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (muted) this.setThrust(0);
      return muted;
    },
    get muted() { return muted; },
    survey() { tone(880, 0.12, 'sine', 0.09); tone(1318, 0.18, 'sine', 0.09, 0.1); },
    harvest() { tone(1568, 0.05, 'triangle', 0.05); },
    hit() { tone(140, 0.25, 'square', 0.12, 0, 60); },
    flareWarn() { tone(440, 0.15, 'square', 0.06); tone(440, 0.15, 'square', 0.06, 0.2); },
    dock() { tone(523, 0.12, 'sine', 0.08); tone(784, 0.16, 'sine', 0.08, 0.1); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'sine', 0.1, i * 0.14)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'sine', 0.09, i * 0.16)); },
    /** Thrust hum level 0..1; call every frame with the ship's thrust. */
    setThrust(level) {
      const c = ensure();
      if (!c) return;
      if (muted) level = 0;
      if (level <= 0.02) {
        if (hum) { try { hum.gain.gain.setTargetAtTime(0, c.currentTime, 0.05); } catch { /* gone */ } }
        return;
      }
      if (!hum) {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 55;
        g.gain.value = 0;
        const filt = c.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 220;
        osc.connect(filt).connect(g).connect(c.destination);
        osc.start();
        hum = { osc, gain: g };
      }
      hum.gain.gain.setTargetAtTime(0.035 * level, c.currentTime, 0.08);
    },
  };
}
