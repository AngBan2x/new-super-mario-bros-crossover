const BLOCK_FRAMES = 512;
const CHANNELS = 2;
const MAX_QUEUED_BLOCKS = 3;

class SmbcGmeOutputProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.queue = [];
    this.current = null;
    this.offset = 0;
    this.waiting = false;
    this.audioPort = null;
    this.port.onmessage = ({ data }) => {
      if (data?.type !== 'connect' || !data.port) return;
      this.audioPort = data.port;
      this.audioPort.onmessage = ({ data: audioData }) => {
        if (audioData?.type === 'block' && audioData.buffer instanceof ArrayBuffer) {
          this.waiting = false;
          this.queue.push(audioData.buffer);
          this.requestBlock();
        }
      };
      this.audioPort.start();
      this.requestBlock();
    };
  }

  requestBlock() {
    if (this.audioPort && !this.waiting && this.queue.length < MAX_QUEUED_BLOCKS) {
      this.waiting = true;
      this.audioPort.postMessage({ type: 'need-block' });
    }
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const left = output[0];
    const right = output[1] || output[0];
    let written = 0;

    while (written < left.length) {
      if (!this.current) {
        const next = this.queue.shift();
        if (!next) break;
        this.current = new Int16Array(next);
        this.offset = 0;
      }

      const available = Math.min(left.length - written, BLOCK_FRAMES - this.offset);
      for (let frame = 0; frame < available; frame += 1) {
        const sample = (this.offset + frame) * CHANNELS;
        left[written + frame] = this.current[sample] / 32768;
        if (right !== left) right[written + frame] = this.current[sample + 1] / 32768;
      }
      written += available;
      this.offset += available;

      if (this.offset === BLOCK_FRAMES) {
        const buffer = this.current.buffer;
        this.current = null;
        this.offset = 0;
        this.audioPort.postMessage({ type: 'recycle', buffer }, [buffer]);
      }
    }

    if (written < left.length && this.audioPort) {
      this.audioPort.postMessage({ type: 'underrun', frames: left.length - written });
    }

    for (let channel = 0; channel < output.length; channel += 1) {
      if (channel > 1) output[channel].fill(0);
      else if (written < output[channel].length) output[channel].fill(0, written);
    }
    this.requestBlock();
    return true;
  }
}

registerProcessor('smbc-gme-output', SmbcGmeOutputProcessor);
