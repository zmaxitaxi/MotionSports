export function createBoxingSound() {
  let audio: AudioContext | undefined;
  let impact: AudioBuffer | undefined;

  return {
    unlock() {
      if (!window.AudioContext) return;
      try {
        audio ??= new AudioContext();
        if (audio.state !== 'running') void audio.resume().catch(() => {});
      } catch {
        // The game can run silently when audio is unavailable.
      }
    },
    bell() {
      if (!audio || audio.state !== 'running') return;
      const at = audio.currentTime;
      for (const [frequency, level, decay] of [[735, 0.16, 0.58], [1020, 0.11, 0.43], [1780, 0.065, 0.28], [2470, 0.042, 0.19]]) {
        const oscillator = audio.createOscillator();
        const volume = audio.createGain();
        oscillator.frequency.value = frequency;
        volume.gain.setValueAtTime(0.001, at);
        volume.gain.exponentialRampToValueAtTime(level, at + 0.004);
        volume.gain.exponentialRampToValueAtTime(0.001, at + decay);
        oscillator.connect(volume).connect(audio.destination);
        oscillator.start(at);
        oscillator.stop(at + decay + 0.01);
      }
    },
    punch() {
      if (!audio || audio.state !== 'running') return;
      if (!impact) {
        const sampleRate = audio.sampleRate;
        impact = audio.createBuffer(1, Math.ceil(sampleRate * 0.18), sampleRate);
        const samples = impact.getChannelData(0);
        for (let i = 0; i < samples.length; i++) {
          const t = i / sampleRate;
          const thud = Math.sin(2 * Math.PI * (135 * t - 180 * t * t)) * Math.exp(-t * 38);
          const smack = (Math.random() * 2 - 1) * Math.exp(-t * 105);
          samples[i] = (thud * 0.34 + smack * 0.19) * Math.min(t / 0.002, 1);
        }
      }
      const source = audio.createBufferSource();
      source.buffer = impact;
      source.connect(audio.destination);
      source.start();
    },
  };
}
