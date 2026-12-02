// Sound, all of it synthesised in the browser with WebAudio: no audio files,
// nothing to load. An engine hum that follows the speed, a skid hiss, the
// countdown beeps and a little finish arpeggio. Everything is guarded, so a
// browser with no audio (or a headless screenshot run) simply stays silent.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;

  function ensure() {
    if (context) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      context = new AC();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineGain);
      engineOsc2.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      engineOsc2.start();
      // Looped noise for the skid hiss, through a band-pass.
      const len = context.sampleRate;
      const buffer = context.createBuffer(1, len, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(context.destination);
      skidSource.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  /** Call from the first user gesture; browsers need one before audio runs. */
  function unlock() {
    if (!ensure()) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  /** Engine pitch and volume follow the car's speed, 0..1. */
  function engine(speedRatio, on) {
    if (!context || !engineOsc) return;
    const t = context.currentTime;
    engineOsc.frequency.setTargetAtTime(58 + speedRatio * 190, t, 0.06);
    engineOsc2.frequency.setTargetAtTime(29 + speedRatio * 95, t, 0.06);
    engineGain.gain.setTargetAtTime(on ? 0.045 + speedRatio * 0.05 : 0, t, 0.08);
  }

  /** Skid hiss while drifting or sliding; silent otherwise. */
  function skid(on) {
    if (!context || !skidGain) return;
    skidGain.gain.setTargetAtTime(on ? 0.06 : 0, context.currentTime, 0.05);
  }

  function beep(freq, when, length) {
    if (!ensure()) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.12, context.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + length);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(context.currentTime + when);
      osc.stop(context.currentTime + when + length + 0.02);
    } catch {
      // Silent is fine.
    }
  }

  function countdown() {
    beep(440, 0, 0.14);
    beep(440, 1, 0.14);
    beep(440, 2, 0.14);
    beep(880, 3, 0.4);
  }

  function finish() {
    [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.13, 0.3));
  }

  return { unlock, engine, skid, countdown, finish };
}
