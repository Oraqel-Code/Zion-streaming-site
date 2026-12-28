/* Turns the shared tab's sound into what the caption service takes: one channel, 16,000 samples a second, 16 bits,
   a quarter of a second at a time. Used by the team page. */
class Captions extends AudioWorkletProcessor {
  constructor() {
    super();
    this.out = new Int16Array(4000);
    this.at = 0;
    this.peak = 0;
    this.sum = 0;
    this.count = 0;
    this.due = sampleRate / 16000;
    this.seen = 0;
  }
  process(inputs) {
    const channels = inputs[0];
    const length = channels.length ? channels[0].length : 128;
    for (let i = 0; i < length; i++) {
      let value = 0;
      for (const channel of channels) value += channel[i];
      if (channels.length) value /= channels.length;
      this.sum += value;
      this.count++;
      if (++this.seen < this.due) continue;
      this.seen -= this.due;
      const sample = Math.round(Math.max(-1, Math.min(1, this.sum / this.count)) * 32767);
      this.sum = this.count = 0;
      this.out[this.at++] = sample;
      this.peak = Math.max(this.peak, Math.abs(sample));
      if (this.at < this.out.length) continue;
      this.port.postMessage({ pcm: this.out.buffer, peak: this.peak }, [this.out.buffer]);
      this.out = new Int16Array(4000);
      this.at = this.peak = 0;
    }
    return true;
  }
}
registerProcessor('captions', Captions);
