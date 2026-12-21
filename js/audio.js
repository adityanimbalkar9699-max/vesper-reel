/* Vesper Reel — Web Audio Music-Box Synth, Custom Track Player & Mic Blow Detector */
(function (global) {
  "use strict";

  // Warm Happy Birthday melody in F major (freq Hz, beats)
  const MELODY = [
    [261.63, 0.75], [261.63, 0.25], [293.66, 1], [261.63, 1], [349.23, 1], [329.63, 2],
    [261.63, 0.75], [261.63, 0.25], [293.66, 1], [261.63, 1], [392.00, 1], [349.23, 2],
    [261.63, 0.75], [261.63, 0.25], [523.25, 1], [440.00, 1], [349.23, 1], [329.63, 1], [293.66, 1.8],
    [466.16, 0.75], [466.16, 0.25], [440.00, 1], [349.23, 1], [392.00, 1], [349.23, 2.2],
  ];

  class VesperAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.volume = 0.45;
      this.mode = "synth";
      this.playing = false;
      this.timer = null;
      this.noteIdx = 0;
      this.audioEl = null;
      this.customUrl = null;
      this.micStream = null;
      this.micRaf = null;
    }

    ensureContext() {
      if (!this.ctx) {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume * 0.4;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, Number(val) || 0));
      if (this.master) {
        this.master.gain.setTargetAtTime(this.volume * 0.4, this.ctx.currentTime, 0.05);
      }
      if (this.audioEl) {
        this.audioEl.volume = this.volume;
      }
    }

    setMode(mode) {
      const wasPlaying = this.playing;
      this.stop();
      this.mode = mode;
      if (wasPlaying && mode !== "off") {
        this.play();
      }
    }

    setCustomBlob(blob) {
      if (this.customUrl) {
        URL.revokeObjectURL(this.customUrl);
      }
      if (!blob) {
        this.customUrl = null;
        if (this.audioEl) {
          this.audioEl.pause();
          this.audioEl = null;
        }
        return;
      }
      this.customUrl = URL.createObjectURL(blob);
      this.audioEl = new Audio(this.customUrl);
      this.audioEl.loop = true;
      this.audioEl.volume = this.volume;
    }

    play() {
      if (this.mode === "off") return;
      this.playing = true;
      if (this.mode === "custom" && this.audioEl) {
        this.audioEl.volume = this.volume;
        this.audioEl.play().catch(() => {});
        return;
      }
      const ctx = this.ensureContext();
      if (!ctx) return;
      this._scheduleNext();
    }

    _scheduleNext() {
      if (!this.playing || this.mode !== "synth" || !this.ctx || !this.master) return;
      const [freq, beats] = MELODY[this.noteIdx % MELODY.length];
      this.noteIdx = (this.noteIdx + 1) % MELODY.length;
      const durSec = beats * 0.56;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const harmonic = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      harmonic.type = "sine";
      harmonic.frequency.setValueAtTime(freq * 2, now);

      const hGain = this.ctx.createGain();
      hGain.gain.value = 0.14;

      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.45, now + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, now + durSec * 1.15);

      osc.connect(env);
      harmonic.connect(hGain).connect(env);
      env.connect(this.master);

      osc.start(now);
      harmonic.start(now);
      osc.stop(now + durSec * 1.2);
      harmonic.stop(now + durSec * 1.2);

      this.timer = global.setTimeout(() => this._scheduleNext(), durSec * 1000);
    }

    stop() {
      this.playing = false;
      if (this.timer) {
        global.clearTimeout(this.timer);
        this.timer = null;
      }
      if (this.audioEl) {
        this.audioEl.pause();
      }
    }

    playChime() {
      const ctx = this.ensureContext();
      if (!ctx || !this.master) return;
      const chord = [349.23, 440.0, 523.25, 698.46];
      const now = ctx.currentTime;
      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        env.gain.setValueAtTime(0.0001, now + idx * 0.08);
        env.gain.exponentialRampToValueAtTime(0.28, now + idx * 0.08 + 0.04);
        env.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 1.6);
        osc.connect(env).connect(this.master);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 1.65);
      });
    }

    async startMicBlowDetection(onBlow, onStatus) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        onStatus("Microphone not available in this browser — tap the candles instead.");
        return false;
      }
      try {
        this.stopMic();
        this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const ctx = this.ensureContext();
        const src = ctx.createMediaStreamSource(this.micStream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        let hits = 0;
        onStatus("Listening... blow gently toward your microphone.");
        const tick = () => {
          if (!this.micStream) return;
          analyser.getByteFrequencyData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i += 1) sum += buf[i];
          const avg = sum / buf.length;
          if (avg > 62) {
            hits += 1;
            if (hits >= 5) {
              this.stopMic();
              onStatus("Wish heard! Candles blown out.");
              onBlow();
              return;
            }
          } else {
            hits = Math.max(0, hits - 1);
          }
          this.micRaf = global.requestAnimationFrame(tick);
        };
        this.micRaf = global.requestAnimationFrame(tick);
        return true;
      } catch {
        onStatus("Microphone permission skipped — tap the candles or button instead.");
        return false;
      }
    }

    stopMic() {
      if (this.micRaf) {
        global.cancelAnimationFrame(this.micRaf);
        this.micRaf = null;
      }
      if (this.micStream) {
        this.micStream.getTracks().forEach((t) => t.stop());
        this.micStream = null;
      }
    }
  }

  global.VesperAudio = new VesperAudio();
})(window);
