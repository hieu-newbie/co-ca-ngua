/**
 * Bộ tổng hợp hiệu ứng âm thanh nhẹ bằng Web Audio API (0 KB file mp3).
 * Tự mở khóa AudioContext sau lần chạm/click đầu tiên (tương thích iOS Safari & Android Chrome).
 */

const KEY_SOUND_ENABLED = 'cocangua_sound_enabled_v1';

class SoundEffectsEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled: boolean;

  constructor() {
    this.enabled = this.loadPreference();
  }

  private loadPreference(): boolean {
    try {
      const stored = window.localStorage.getItem(KEY_SOUND_ENABLED);
      return stored === null ? true : stored === '1';
    } catch {
      return true;
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(value: boolean): void {
    this.enabled = value;
    try {
      window.localStorage.setItem(KEY_SOUND_ENABLED, value ? '1' : '0');
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
    if (value) {
      this.playSoftTick();
    }
  }

  toggle(): boolean {
    const next = !this.enabled;
    this.setEnabled(next);
    return next;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') {
      return null;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.12);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.35));
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  /**
   * Tiếng click gỗ nhẹ khi bật âm thanh hoặc chọn quân.
   */
  playSoftTick(): void {
    const ctx = this.getContext();
    if (!ctx) {
      return;
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.045);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /**
   * Tiếng lắc & nảy xúc xắc rơi trên khay nỉ gỗ (nhịp giảm dần tự nhiên).
   */
  playDiceRoll(): void {
    const ctx = this.getContext();
    if (!ctx) {
      return;
    }
    const now = ctx.currentTime;
    const hitOffsets = [0.02, 0.11, 0.22, 0.44, 0.62, 0.78];
    const noiseBuf = this.getNoiseBuffer(ctx);

    hitOffsets.forEach((offset, idx) => {
      const t = now + offset;
      const intensity = Math.max(0.28, 1 - idx * 0.12);

      // Tiếng lách cách ngắn bằng nhiễu lọc băng tần
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200 + (idx % 3) * 420, t);
      filter.Q.setValueAtTime(2.6, t);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.11 * intensity, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.07);

      // Tiếng chạm gỗ trầm nhẹ
      const wood = ctx.createOscillator();
      const wGain = ctx.createGain();
      wood.type = 'sine';
      wood.frequency.setValueAtTime(290 + (idx % 2) * 85, t);
      wood.frequency.exponentialRampToValueAtTime(140, t + 0.045);
      wGain.gain.setValueAtTime(0.075 * intensity, t);
      wGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

      wood.connect(wGain);
      wGain.connect(ctx.destination);
      wood.start(t);
      wood.stop(t + 0.055);
    });
  }

  /**
   * Tiếng quân ngựa nhảy cốc lên từng ô bàn cờ (cao độ tăng nhẹ theo bước).
   */
  playPieceHop(stepIndex = 0): void {
    const ctx = this.getContext();
    if (!ctx) {
      return;
    }
    const now = ctx.currentTime;
    const baseFreq = 260 + Math.min(stepIndex, 10) * 18;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.38, now + 0.055);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.095);

    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.105);
  }

  /**
   * Tiếng đá quân đối thủ văng về chuồng (va chạm + trượt tần số vui tai).
   */
  playPieceCapture(): void {
    const ctx = this.getContext();
    if (!ctx) {
      return;
    }
    const now = ctx.currentTime;

    // 1. Cú đấm va chạm trầm
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(190, now);
    thump.frequency.exponentialRampToValueAtTime(58, now + 0.16);
    tGain.gain.setValueAtTime(0.24, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thump.connect(tGain);
    tGain.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.19);

    // 2. Tiếng văng vòng cung trượt xuống
    const slide = ctx.createOscillator();
    const sGain = ctx.createGain();
    slide.type = 'sawtooth';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, now);

    slide.frequency.setValueAtTime(580, now + 0.04);
    slide.frequency.exponentialRampToValueAtTime(160, now + 0.36);

    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.09, now + 0.06);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    slide.connect(lp);
    lp.connect(sGain);
    sGain.connect(ctx.destination);
    slide.start(now);
    slide.stop(now + 0.4);
  }

  /**
   * Tiếng chuông ngân trong trẻo khi quân leo lên bậc thang về đích (1..6).
   */
  playHomeClimb(step = 1): void {
    const ctx = this.getContext();
    if (!ctx) {
      return;
    }
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const freq = scale[Math.max(0, Math.min(scale.length - 1, step - 1))];
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(freq * 2, now);

    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.03, now);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(gain);
    harmonic.connect(hGain);
    hGain.connect(ctx.destination);
    gain.connect(ctx.destination);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 0.34);
    harmonic.stop(now + 0.24);
  }

  /**
   * Nhạc kèn vui nhộn khi giành chiến thắng chung cuộc.
   */
  playVictory(): void {
    const ctx = this.getContext();
    if (!ctx) {
      return;
    }
    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, start: 0.0, dur: 0.16 }, // C5
      { freq: 659.25, start: 0.13, dur: 0.16 }, // E5
      { freq: 783.99, start: 0.26, dur: 0.18 }, // G5
      { freq: 1046.5, start: 0.42, dur: 0.55 }, // C6
    ];

    for (const note of notes) {
      const t = now + note.start;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t + note.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + note.dur + 0.03);
    }
  }
}

export const soundEffects = new SoundEffectsEngine();
