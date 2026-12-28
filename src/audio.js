// Procedural Web Audio API sound engine for DRIX PVP

class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterVol = 0.85;
    this.sfxVol = 0.9;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setVolumes(master, sfx) {
    this.masterVol = master;
    this.sfxVol = sfx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _vol(v) {
    return this.muted ? 0 : v * this.masterVol * this.sfxVol;
  }

  _noiseBuffer(duration) {
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  playShot(kind = 'rifle') {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const presets = {
      rifle: { dur: 0.14, freq: 1500, end: 380, vol: 0.3, oscF: 165, oscE: 45 },
      suppressed: { dur: 0.08, freq: 900, end: 260, vol: 0.16, oscF: 210, oscE: 90 },
      smg: { dur: 0.075, freq: 1900, end: 520, vol: 0.2, oscF: 220, oscE: 80 },
      sniper: { dur: 0.28, freq: 1200, end: 180, vol: 0.42, oscF: 110, oscE: 28 },
      shotgun: { dur: 0.22, freq: 850, end: 160, vol: 0.38, oscF: 130, oscE: 35 },
      pistol: { dur: 0.1, freq: 1300, end: 420, vol: 0.24, oscF: 240, oscE: 75 },
    };

    if (kind === 'knife') {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this._noiseBuffer(0.11);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(600, now);
      filter.frequency.exponentialRampToValueAtTime(2200, now + 0.1);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(this._vol(0.18), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      noise.connect(filter).connect(gain).connect(this.ctx.destination);
      noise.start(now);
      return;
    }

    const p = presets[kind] || presets.rifle;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer(p.dur);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(p.freq, now);
    filter.frequency.exponentialRampToValueAtTime(p.end, now + p.dur * 0.9);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this._vol(p.vol), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + p.dur);
    noise.connect(filter).connect(gain).connect(this.ctx.destination);
    noise.start(now);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(p.oscF, now);
    osc.frequency.exponentialRampToValueAtTime(p.oscE, now + Math.min(0.12, p.dur));
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(this._vol(p.vol * 0.9), now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + Math.min(0.13, p.dur));
    osc.connect(oGain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + Math.min(0.14, p.dur));
  }

  playHit(isHeadshot = false) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = isHeadshot ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isHeadshot ? 1480 : 540, now);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 920 : 280, now + (isHeadshot ? 0.14 : 0.05));
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this._vol(isHeadshot ? 0.28 : 0.14), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isHeadshot ? 0.15 : 0.06));
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + (isHeadshot ? 0.15 : 0.06));
  }

  playKill() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(this._vol(0.16), now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.24);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.25);
    });
  }

  playReload() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.22].forEach((offset, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i === 0 ? 420 : 620, now + offset);
      osc.frequency.exponentialRampToValueAtTime(200, now + offset + 0.04);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(this._vol(0.08), now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.05);
    });
  }

  playDash() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer(0.16);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(300, now);
    filter.frequency.exponentialRampToValueAtTime(1800, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this._vol(0.22), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    noise.connect(filter).connect(gain).connect(this.ctx.destination);
    noise.start(now);
  }

  playSmoke() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer(0.32);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.32);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this._vol(0.18), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    noise.connect(filter).connect(gain).connect(this.ctx.destination);
    noise.start(now);
  }

  playUI() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this._vol(0.05), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playRoundWin() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [392, 523.25, 659.25, 1046.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1200;
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(this._vol(0.1), now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.42);
      osc.connect(filter).connect(gain).connect(this.ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.44);
    });
  }
}

export const sfx = new SoundFX();
