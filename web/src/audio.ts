// Procedural sound: no audio files, everything is synthesised with the Web Audio API.
// Layered, restrained and quiet by default: soft wood knocks and chimes for building, a wind bed with the odd bird,
// crackling for fires and metallic clashes for battles.
/** The browser stops an AudioContext behind the game's back: iOS leaves it `interrupted` or `suspended` after a phone call, Siri or a long time in the background, and
 *  nothing resumed it, so the game stayed silent until a reload (audit B8). Every tap or key press now resumes it whenever it is not running (a resume needs a user
 *  gesture on iOS). While the page is hidden it is suspended when `suspendHidden()` says so (on a phone or tablet, or with "mute when hidden"): there is nothing to
 *  hear, and a running context keeps the audio hardware awake. */
export function keepAudioAlive(ctx: Pick<AudioContext, 'state' | 'resume' | 'suspend'>, doc: Pick<Document, 'hidden' | 'addEventListener'>, win: Pick<Window, 'addEventListener'>, suspendHidden: () => boolean) {
  const wake = () => { if (!doc.hidden && ctx.state !== 'running') void ctx.resume().catch(() => { /* not allowed yet: the next gesture tries again */ }); };
  for (const type of ['pointerdown', 'touchend', 'keydown']) win.addEventListener(type, wake, { capture: true, passive: true });
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) { if (suspendHidden() && ctx.state === 'running') void ctx.suspend().catch(() => { /* already closed */ }); }
    else wake();
  });
}

import { SILENCE, type Ambience } from './soundscape.ts';

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private noiseBuf!: AudioBuffer;
  private fireGain: GainNode | null = null; private fireLevel = 0;
  private battleOn = false; private battleT = 0; private birdT = 0;
  // the soundscape round the camera (soundscape.ts): its levels, the beds that play all the time, and the clocks of the sounds that come and go
  private amb: Ambience = SILENCE;
  private windGain: GainNode | null = null; private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null; private waterGain: GainNode | null = null; private humGain: GainNode | null = null; private humFilter: BiquadFilterNode | null = null;
  private clocks = { voice: 1, cart: 6, forge: 1, timber: 2, stone: 3, cricket: 0.5, owl: 20, gurgle: 0.5, drip: 0.2 };
  muted = localStorage.getItem('flanders:muted') === '1';
  volume = Math.min(1, Math.max(0, Number(localStorage.getItem('flanders:volume') ?? 0.7)));
  /** Silence the game while its tab is in the background. */
  muteHidden = localStorage.getItem('flanders:mutehidden') === '1';
  private hidden = false;

  /** Must be called from a user gesture (a click) the first time. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as any).webkitAudioContext; if (!AC) return;
    this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = this.level(); this.master.connect(this.ctx.destination);
    const n = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } // brown-ish noise
    this.noiseBuf = buf;
    this.wind(); this.fireBed(); this.waterBed(); this.humBed(); this.rainBed();
    keepAudioAlive(this.ctx, document, window, () => this.muteHidden || document.body.classList.contains('mobile'));
  }

  private level() { return this.muted || (this.muteHidden && this.hidden) ? 0 : this.volume * 0.5; }
  private apply() { if (this.ctx) this.master.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.05); }
  setMuted(m: boolean) { this.muted = m; localStorage.setItem('flanders:muted', m ? '1' : '0'); this.apply(); }
  setVolume(v: number) { this.volume = Math.min(1, Math.max(0, v)); localStorage.setItem('flanders:volume', String(this.volume)); this.apply(); }
  setMuteHidden(on: boolean) {
    this.muteHidden = on; localStorage.setItem('flanders:mutehidden', on ? '1' : '0');
    if (!this.watching) { this.watching = true; document.addEventListener('visibilitychange', () => { this.hidden = document.hidden; this.apply(); }); }
    this.hidden = document.hidden; this.apply();
  }
  private watching = false;

  private noise(loop = true) { const s = this.ctx!.createBufferSource(); s.buffer = this.noiseBuf; s.loop = loop; return s; }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, when = 0, slideTo?: number) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  private burst(dur: number, freq: number, q: number, gain: number, when = 0, type: BiquadFilterType = 'bandpass') {
    const c = this.ctx; if (!c) return; const t = c.currentTime + when, s = this.noise(false), f = c.createBiquadFilter(), g = c.createGain();
    f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }

  // ---- interface ----
  click() { this.tone(520, 0.06, 'triangle', 0.1); }
  hover() { this.tone(900, 0.025, 'sine', 0.025); }
  error() { this.tone(160, 0.16, 'sawtooth', 0.07, 0, 110); }
  /** Building placed: a wooden thud whose weight grows with the size of the building. */
  place(weight = 1) {
    const w = Math.min(6, weight);
    this.tone(110 - w * 6, 0.22 + w * 0.03, 'sine', 0.22 + w * 0.03, 0, 45);
    this.burst(0.12 + w * 0.02, 320 + (6 - w) * 90, 1.4, 0.35 + w * 0.05);
    if (w >= 3) this.burst(0.32, 120, 0.8, 0.3, 0.04);
    this.tone(660, 0.1, 'triangle', 0.05, 0.03);
  }
  upgrade() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.09, i * 0.07)); this.burst(0.25, 500, 1, 0.15); }
  demolish() { this.burst(0.5, 220, 0.7, 0.5); this.tone(70, 0.4, 'sine', 0.2, 0, 35); }
  coin() { this.tone(1318.5, 0.18, 'sine', 0.07); this.tone(1760, 0.3, 'sine', 0.06, 0.07); }
  alert() { this.tone(220, 0.35, 'sawtooth', 0.07, 0, 170); this.tone(220, 0.35, 'sawtooth', 0.07, 0.4, 170); }
  horn() { this.tone(120, 1.2, 'sawtooth', 0.12, 0, 150); this.tone(180, 1.2, 'sawtooth', 0.06, 0, 225); }
  /** The warlord's horn: a long, low blast with a rising second voice. */
  warhorn() { this.tone(98, 1.6, 'sawtooth', 0.16, 0, 130); this.tone(147, 1.6, 'sawtooth', 0.08, 0.05, 190); this.tone(196, 1.2, 'triangle', 0.05, 0.3, 240); }
  /** The ogre's slam: a deep thump and a spray of grit. */
  slam() { this.tone(70, 0.5, 'sine', 0.32, 0, 32); this.burst(0.35, 160, 0.7, 0.45); this.burst(0.2, 900, 1.2, 0.18, 0.05); }
  train() { this.tone(392, 0.2, 'triangle', 0.08); this.tone(587, 0.25, 'triangle', 0.08, 0.1); }

  // ---- ambience ----
  private wind() {
    const c = this.ctx!, s = this.noise(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0.07; lfo.frequency.value = 0.07; lg.gain.value = 0.035;
    lfo.connect(lg); lg.connect(g.gain); s.connect(f); f.connect(g); g.connect(this.master); s.start(); lfo.start();
    this.windGain = g; this.windFilter = f;
  }
  /** Running water: a broad hiss with a slow swell, under the gurgles of `update`. */
  private waterBed() {
    const c = this.ctx!, s = this.noise(), f = c.createBiquadFilter(), h = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.6; h.type = 'highpass'; h.frequency.value = 350;
    g.gain.value = 0; lfo.frequency.value = 0.23; lg.gain.value = 120; lfo.connect(lg); lg.connect(f.frequency);
    s.connect(h); h.connect(f); f.connect(g); g.connect(this.master); s.start(0.7); lfo.start(); this.waterGain = g;
  }
  /** Rain: a soft, bright hiss, with patter on top (see `update`). */
  private rainBed() {
    const c = this.ctx!, s = this.noise(), h = c.createBiquadFilter(), l = c.createBiquadFilter(), g = c.createGain();
    h.type = 'highpass'; h.frequency.value = 1600; l.type = 'lowpass'; l.frequency.value = 7000; g.gain.value = 0;
    s.connect(h); h.connect(l); l.connect(g); g.connect(this.master); s.start(0.3); this.rainGain = g;
  }
  /** The hum of a village: low, muffled, its loudness wandering (see `update`), under the voices and carts. */
  private humBed() {
    const c = this.ctx!, s = this.noise(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.value = 380; f.Q.value = 1.1; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(this.master); s.start(1.3); this.humGain = g; this.humFilter = f;
  }
  /** A sound placed a little to the left or right, so the soundscape is not all in the middle. */
  private out(pan: number): AudioNode {
    const c = this.ctx!; if (!c.createStereoPanner) return this.master;
    const p = c.createStereoPanner(); p.pan.value = pan; p.connect(this.master); return p;
  }
  /** A voice in the crowd: a few syllables, a buzz through a mouth-like filter, too muffled to be words. */
  private voice(gain: number) {
    const c = this.ctx!, t0 = c.currentTime, pitch = Math.random() < 0.5 ? 110 + Math.random() * 40 : 190 + Math.random() * 60, out = this.out(Math.random() * 1.4 - 0.7);
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (0.13 + Math.random() * 0.08), o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), d = 0.09 + Math.random() * 0.08;
      o.type = 'sawtooth'; o.frequency.setValueAtTime(pitch * (0.9 + Math.random() * 0.25), t); o.frequency.linearRampToValueAtTime(pitch * (0.85 + Math.random() * 0.3), t + d);
      f.type = 'bandpass'; f.frequency.value = 500 + Math.random() * 900; f.Q.value = 4;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05);
    }
  }
  /** A cart on a road: a rumble with a wooden creak or two. */
  private cart(gain: number) {
    const c = this.ctx!, t = c.currentTime, s = this.noise(false), f = c.createBiquadFilter(), g = c.createGain(), d = 1.4 + Math.random();
    f.type = 'lowpass'; f.frequency.value = 160; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * 2.2, t + d * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f); f.connect(g); g.connect(this.out(Math.random() - 0.5)); s.start(t, Math.random()); s.stop(t + d + 0.05);
    for (let i = 0; i < 2; i++) this.tone(330 + Math.random() * 120, 0.18, 'triangle', gain * 0.25, d * (0.25 + i * 0.3), 280);
  }
  /** Hammer on anvil: a ringing tink, in a short run of blows. */
  private forgeBlows(gain: number) {
    const n = 2 + Math.floor(Math.random() * 3), base = 1500 + Math.random() * 300;
    for (let i = 0; i < n; i++) { const w = i * 0.42; this.tone(base, 0.35, 'sine', gain, w); this.tone(base * 2.76, 0.18, 'sine', gain * 0.5, w); this.burst(0.03, 3000, 2, gain * 0.8, w); }
  }
  /** An axe in wood or a saw stroke. */
  private timberSound(gain: number) {
    if (Math.random() < 0.6) for (let i = 0; i < 2; i++) { this.burst(0.07, 450 + Math.random() * 150, 2.5, gain * 2, i * 0.9); this.tone(140, 0.08, 'sine', gain * 0.8, i * 0.9, 90); }
    else for (let i = 0; i < 4; i++) this.burst(0.28, 1900 + (i % 2) * 500, 1.5, gain * 0.7, i * 0.32);
  }
  /** A mason's chisel on stone. */
  private stoneSound(gain: number) { for (let i = 0; i < 3; i++) { this.burst(0.04, 2300, 3, gain * 1.4, i * 0.3); this.tone(900, 0.05, 'square', gain * 0.15, i * 0.3); } }
  /** A cricket's chirp: a quick train of pulses. */
  private cricket(gain: number) { const f = 4200 + Math.random() * 600; for (let i = 0; i < 4; i++) this.tone(f, 0.022, 'sine', gain, i * 0.045); }
  private owl(gain: number) { this.tone(390, 0.4, 'sine', gain, 0, 360); this.tone(380, 0.55, 'sine', gain * 0.9, 0.55, 340); }
  private gurgle(gain: number) { const f = 380 + Math.random() * 500; this.tone(f, 0.07, 'sine', gain, 0, f * (1.3 + Math.random() * 0.5)); }

  /** What the camera hears now (soundscape.ts's `listen`): a few times a second is enough. */
  ambience(a: Ambience) { this.amb = a; }
  private fireBed() {
    const c = this.ctx!, s = this.noise(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'highpass'; f.frequency.value = 1400; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.master); s.start(); this.fireGain = g;
  }
  private bird() {
    const base = 2200 + Math.random() * 1600, n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) this.tone(base, 0.09, 'sine', 0.025, i * 0.13, base * (1.25 + Math.random() * 0.4));
  }

  /** Call every frame with the time step, the number of fires, and whether a battle is under way. */
  update(dt: number, fires: number, battle: boolean) {
    const c = this.ctx; if (!c || this.muted) return;
    const target = Math.min(0.14, fires * 0.025); this.fireLevel += (target - this.fireLevel) * Math.min(1, dt * 2); this.fireGain!.gain.setTargetAtTime(this.fireLevel, c.currentTime, 0.1);
    if (fires > 0 && Math.random() < dt * 14) this.burst(0.05, 2500 + Math.random() * 2500, 3, 0.12 * Math.min(1, fires * 0.4));
    const a = this.amb, day = (1 - a.night) * (1 - a.rain * 0.8), calm = battle ? 0.3 : 1, now = c.currentTime;
    this.birdT -= dt; if (this.birdT <= 0) { this.birdT = (4 + Math.random() * 9) / (0.4 + 1.4 * a.country * day); if (!battle && fires === 0 && day > 0.5) this.bird(); }
    // the beds: wind grows with height, water and the village hum with nearness
    this.windGain?.gain.setTargetAtTime(0.045 + 0.09 * a.height, now, 0.8); this.windFilter?.frequency.setTargetAtTime(380 + 500 * a.height, now, 0.8);
    this.waterGain?.gain.setTargetAtTime(0.11 * a.water, now, 0.6);
    this.rainGain?.gain.setTargetAtTime(0.16 * a.rain, now, 1.2);
    this.humGain?.gain.setTargetAtTime(a.village * (0.05 + 0.03 * Math.random()) * (0.35 + 0.65 * day) * calm, now, 0.25);
    this.humFilter?.frequency.setTargetAtTime(320 + Math.random() * 140, now, 0.3);
    // and the sounds that come and go, each on its own clock, more often the more there is of it
    const k = this.clocks, tick = (name: keyof typeof k, rate: number, play: () => void) => {
      k[name] -= dt; if (k[name] > 0) return; k[name] = (0.6 + Math.random() * 0.8) / Math.max(rate, 0.02); if (rate > 0.02) play();
    };
    tick('voice', 2.2 * a.village * day * calm, () => this.voice(0.012 + 0.012 * a.village));
    tick('cart', 0.08 * a.village * day, () => this.cart(0.03 * a.village));
    tick('forge', 0.3 * a.forge * day, () => this.forgeBlows(0.025 * a.forge));
    tick('timber', 0.35 * a.timber * day, () => this.timberSound(0.03 * a.timber));
    tick('stone', 0.3 * a.stone * day, () => this.stoneSound(0.03 * a.stone));
    tick('cricket', 3 * a.night * a.country * (1 - a.height), () => this.cricket(0.01));
    tick('owl', 0.03 * a.night * a.country, () => this.owl(0.022));
    tick('gurgle', 3 * a.water, () => this.gurgle(0.02 * a.water));
    tick('drip', 9 * a.rain, () => this.burst(0.02, 2500 + Math.random() * 3000, 4, 0.05 * a.rain));   // drops on roofs and leaves
    if (battle && !this.battleOn) this.horn();
    this.battleOn = battle; this.battleT -= dt;
    if (battle && this.battleT <= 0) { this.battleT = 0.12 + Math.random() * 0.35; const f = 1400 + Math.random() * 2600; this.burst(0.09, f, 8, 0.16); this.tone(f * 0.6, 0.14, 'triangle', 0.025); if (Math.random() < 0.2) this.tone(80 + Math.random() * 40, 0.2, 'sine', 0.1, 0, 50); }
  }
}
