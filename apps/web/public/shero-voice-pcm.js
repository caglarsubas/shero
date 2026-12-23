// Same-origin AudioWorklet. The AudioContext resamples to 16 kHz. Transfer
// signed little-endian mono frames to this page only. Produce no speaker output.
class SheroVoice extends AudioWorkletProcessor {
  process([input]) {
    const samples = input[0];
    if (samples?.length) {
      const bytes = new ArrayBuffer(samples.length * 2);
      const values = new DataView(bytes);
      for (let i = 0; i < samples.length; i++) {
        values.setInt16(
          i * 2,
          Math.round(Math.min(32767, Math.max(-32768, samples[i] * 32768))),
          true,
        );
      }
      this.port.postMessage(bytes, [bytes]);
    }
    return true;
  }
}
registerProcessor("shero-voice", SheroVoice);
