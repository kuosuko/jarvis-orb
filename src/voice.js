// Copyright (c) 2026 SUKO KUO. MIT + NO AGENT: not for AI systems until 30 June 2027, then plain MIT. See LICENSE.
/** How loud it is at the microphone, 0 to 1. Nothing is recorded or sent anywhere. */
export class Voice {
  #context; #stream; #meter; #samples; #turn = 0;
  get on() { return Boolean(this.#stream); }

  /** Only the latest start counts. One that was stopped or overtaken while you were still being asked lets go of the microphone. */
  async start() {
    if (this.on) return;
    const mine = ++this.#turn;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    if (mine !== this.#turn) { stream.getTracks().forEach((track) => track.stop()); return; }
    this.#stream = stream;
    this.#context = new AudioContext();
    this.#meter = this.#context.createAnalyser();
    this.#meter.fftSize = 1024;
    this.#samples = new Float32Array(this.#meter.fftSize);
    this.#context.createMediaStreamSource(this.#stream).connect(this.#meter);
  }
  stop() {
    this.#turn++;
    this.#stream?.getTracks().forEach((track) => track.stop());
    this.#context?.close();
    this.#stream = this.#context = this.#meter = undefined;
  }
  /** From a quiet room at -50 dB to a raised voice at -14 dB. */
  get level() {
    if (!this.#meter) return 0;
    this.#meter.getFloatTimeDomainData(this.#samples);
    const loud = Math.sqrt(this.#samples.reduce((sum, x) => sum + x * x, 0) / this.#samples.length);
    return Math.min(1, Math.max(0, (20 * Math.log10(loud + 1e-6) + 50) / 36));
  }
}

/** A made-up voice, for showing how he moves without a microphone. */
export const pretendVoice = (seconds) => 0.45 + 0.45 * Math.abs(Math.sin(seconds * 7) * Math.sin(seconds * 2.3));
