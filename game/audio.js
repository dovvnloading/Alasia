/** Small original procedural soundscape; all sound starts after a user gesture. */
export class ShoreAudio {
  constructor(enabled = true) { this.enabled = enabled; this.context = null; this.master = null; this.lastStep = 0; }
  async start() {
    try {
      if (!this.context) {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return;
        this.context = new Context();
        const c = this.context;
        this.master = c.createGain(); this.master.gain.value = this.enabled ? .42 : 0; this.master.connect(c.destination);
        const buffer = c.createBuffer(1, c.sampleRate * 6, c.sampleRate), samples = buffer.getChannelData(0);
        let last = 0;
        for (let i = 0; i < samples.length; i++) { last = (last + (Math.random() * 2 - 1) * .023) / 1.022; samples[i] = last * 3; }
        const noise = c.createBufferSource(); noise.buffer = buffer; noise.loop = true;
        const filter = c.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
        const bed = c.createGain(); bed.gain.value = .28;
        noise.connect(filter); filter.connect(bed); bed.connect(this.master); noise.start();
        const swell = c.createOscillator(); swell.frequency.value = .095;
        const swellGain = c.createGain(); swellGain.gain.value = .1;
        swell.connect(swellGain); swellGain.connect(bed.gain); swell.start();
        this.noiseBuffer = buffer;
      }
      if (this.context.state === 'suspended') await this.context.resume();
    } catch { /* Audio is optional; a restricted webview must still play. */ }
  }
  setEnabled(enabled) {
    this.enabled = enabled;
    if (this.master) this.master.gain.setTargetAtTime(enabled ? .42 : 0, this.context.currentTime, .15);
  }
  tone(freq, duration, gain = .1, type = 'sine', endFreq = freq) {
    if (!this.context || !this.enabled) return;
    const c = this.context, now = c.currentTime, osc = c.createOscillator(), amp = c.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, now); osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    amp.gain.setValueAtTime(.0001, now); amp.gain.exponentialRampToValueAtTime(Math.max(.0002, gain), now + .008); amp.gain.exponentialRampToValueAtTime(.0001, now + duration);
    osc.connect(amp); amp.connect(this.master); osc.start(now); osc.stop(now + duration + .02);
  }
  noise(duration, volume, cutoff = 1000) {
    if (!this.context || !this.enabled) return;
    const c = this.context, now = c.currentTime, noise = c.createBufferSource(), filter = c.createBiquadFilter(), amp = c.createGain();
    noise.buffer = this.noiseBuffer; filter.type = 'bandpass'; filter.frequency.value = cutoff; filter.Q.value = .6;
    amp.gain.setValueAtTime(volume, now); amp.gain.exponentialRampToValueAtTime(.0001, now + duration);
    noise.connect(filter); filter.connect(amp); amp.connect(this.master); noise.start(now, Math.random() * 3); noise.stop(now + duration);
  }
  play(name) {
    if (!this.enabled || !this.context) return;
    if (name === 'step') { this.noise(.075, .34, 620 + Math.random() * 250); }
    if (name === 'swing') { this.noise(.18, .5, 1450); this.tone(150, .15, .055, 'triangle', 60); }
    if (name === 'hit') { this.noise(.16, .9, 1650); this.tone(105, .17, .15, 'triangle', 35); }
    if (name === 'hurt') { this.tone(67, .24, .18, 'triangle', 33); this.noise(.22, .55, 500); }
    if (name === 'brace') { this.tone(275, .26, .10, 'triangle', 100); this.tone(423, .2, .07); this.noise(.1, .6, 2300); }
    if (name === 'dodge') { this.noise(.24, .35, 950); }
    if (name === 'release') { this.tone(86, .6, .27, 'triangle', 25); this.noise(.5, 1.1, 750); this.tone(240, .4, .1, 'sine', 70); }
    if (name === 'heal') { this.tone(293.66, .9, .08); setTimeout(() => this.tone(440, .8, .045), 150); }
    if (name === 'collect') { this.tone(392, .55, .07); setTimeout(() => this.tone(523.25, .6, .05), 110); }
    if (name === 'bell') { for (const [f,g] of [[146.83,.12],[294.3,.08],[440.6,.035],[616.9,.02]]) this.tone(f, 3.4, g); }
    if (name === 'ui') this.tone(210, .07, .04, 'triangle');
  }
}
