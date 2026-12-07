// Tiny synthetic sound with WebAudio: a referee's whistle, a boot thump and a crowd that
// swells when a goal goes in. No audio files, nothing loaded; the context is created lazily
// on the first user gesture (browsers refuse one sooner) and every call is guarded, so the
// screenshot scenes and muted tabs simply stay silent.

export function createAudio() {
  let context = null;
  let master = null;

  function ensure() {
    if (context !== null) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      context = new AC();
      master = context.createGain();
      master.gain.value = 0.16;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function noiseBuffer(seconds) {
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** A pea whistle: a shrill tone warbled for `seconds`. */
  function whistle(seconds = 0.45) {
    if (!ensure()) return;
    try {
      const t = context.currentTime;
      const osc = context.createOscillator();
      const warble = context.createOscillator();
      const warbleGain = context.createGain();
      const gain = context.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      warble.frequency.value = 34;
      warbleGain.gain.value = 160;
      warble.connect(warbleGain);
      warbleGain.connect(osc.frequency);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.24, t + 0.03);
      gain.gain.setValueAtTime(0.24, t + Math.max(0.03, seconds - 0.07));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      warble.start(t);
      osc.stop(t + seconds + 0.02);
      warble.stop(t + seconds + 0.02);
    } catch {
      // Sound is decoration; a failure here must never break the match.
    }
  }

  /** A boot meeting the ball: a short low thump, harder with `power` 0..1. */
  function kick(power = 0.5) {
    if (!ensure()) return;
    try {
      const t = context.currentTime;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.exponentialRampToValueAtTime(46, t + 0.11);
      gain.gain.setValueAtTime(0.35 + power * 0.4, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + 0.15);
    } catch {
      // As above.
    }
  }

  /** Filtered crowd noise that swells and settles over `seconds`. */
  function crowd(seconds = 2.2, peak = 0.5) {
    if (!ensure()) return;
    try {
      const t = context.currentTime;
      const source = context.createBufferSource();
      source.buffer = noiseBuffer(seconds);
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 820;
      filter.Q.value = 0.55;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + 0.28);
      gain.gain.setValueAtTime(peak, t + seconds * 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(t);
      source.stop(t + seconds + 0.02);
    } catch {
      // As above.
    }
  }

  return {
    unlock: ensure,
    whistle,
    kick,
    goal() {
      crowd(2.6, 0.62);
      whistle(0.28);
    },
    groan() {
      crowd(1.4, 0.3);
    },
    fullTime() {
      whistle(0.5);
      window.setTimeout(() => whistle(0.5), 240);
      window.setTimeout(() => whistle(0.85), 480);
    },
  };
}
