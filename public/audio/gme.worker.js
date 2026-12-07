const BLOCK_FRAMES = 512;
const CHANNELS = 2;
const SAMPLES_PER_BLOCK = BLOCK_FRAMES * CHANNELS;
const slots = new Map();
const freeBlocks = [];
let moduleInstance = null;
let audioPort = null;
let masterGain = 1;
let outputSampleRate = 48000;
let stopped = false;

function messageError(error) {
  return error ? moduleInstance.UTF8ToString(error) : '';
}

function sendControl(type, payload = {}) {
  self.postMessage({ type, ...payload });
}

async function initialize({ moduleUrl, wasmUrl, sampleRate }) {
  outputSampleRate = sampleRate || 48000;
  const imported = await import(moduleUrl);
  const createModule = imported.default;
  moduleInstance = await createModule({
    instantiateWasm(imports, receiveInstance) {
      fetch(wasmUrl)
        .then((response) => {
          if (!response.ok) throw new Error(`WASM request failed: ${response.status}`);
          return response.arrayBuffer();
        })
        .then((bytes) => WebAssembly.instantiate(bytes, imports))
        .then(({ instance }) => receiveInstance(instance))
        .catch((error) => sendControl('error', { error: String(error) }));
      return {};
    },
  });
  sendControl('ready');
}

function loadSlot({ slot, bytes, requestId }) {
  if (!moduleInstance) throw new Error('GME module is not initialized');
  stopSlot(slot);
  const input = moduleInstance._malloc(bytes.byteLength);
  moduleInstance.HEAPU8.set(new Uint8Array(bytes), input);
  const handle = moduleInstance._smbc_gme_create(input, bytes.byteLength, outputSampleRate);
  moduleInstance._free(input);
  if (!handle) throw new Error(messageError(moduleInstance._smbc_gme_last_error()) || 'Unsupported music data');
  const signature = new TextDecoder().decode(new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength)));
  const format = signature === 'SNES' ? 'SPC' : 'GME';
  const tracks = moduleInstance._smbc_gme_track_count(handle);
  if (tracks < 1) {
    moduleInstance._smbc_gme_destroy(handle);
    throw new Error('Music resource contains no tracks');
  }
  slots.set(slot, {
    handle,
    tracks,
    format,
    gain: 1,
    paused: true,
    trackEnded: false,
    pcm: moduleInstance._malloc(SAMPLES_PER_BLOCK * Int16Array.BYTES_PER_ELEMENT),
  });
  sendControl('loaded', { slot, tracks, requestId });
}

function stopSlot(slot) {
  const current = slots.get(slot);
  if (!current) return;
  moduleInstance._smbc_gme_destroy(current.handle);
  moduleInstance._free(current.pcm);
  slots.delete(slot);
}

function runAudioCommand(message) {
  const current = slots.get(message.slot);
  if (!current) throw new Error(`No music loaded in slot ${message.slot}`);
  let error = 0;
  switch (message.type) {
    case 'start':
      // The original SoundManager does not call gme_start_track for SPC files.
      if (current.format !== 'SPC') {
        error = moduleInstance._smbc_gme_start_track(current.handle, message.track ?? 0);
      }
      current.trackEnded = false;
      break;
    case 'pause':
      current.paused = true;
      break;
    case 'resume':
      current.paused = false;
      break;
    case 'seek':
      error = moduleInstance._smbc_gme_seek(current.handle, message.milliseconds);
      break;
    case 'fade-start':
      moduleInstance._smbc_gme_set_fade(current.handle, message.startMilliseconds);
      break;
    case 'gain':
      current.gain = Math.max(0, Math.min(1, message.gain));
      break;
    default:
      return;
  }
  if (error) throw new Error(messageError(error));
}

function renderBlock(recycledBuffer) {
  if (stopped || !moduleInstance || !audioPort) return;
  const buffer = recycledBuffer?.byteLength === SAMPLES_PER_BLOCK * 2
    ? recycledBuffer
    : freeBlocks.pop() || new ArrayBuffer(SAMPLES_PER_BLOCK * Int16Array.BYTES_PER_ELEMENT);
  const mixed = new Int16Array(buffer);
  mixed.fill(0);

  for (const [slot, current] of slots) {
    if (current.paused) continue;
    const error = moduleInstance._smbc_gme_render(current.handle, BLOCK_FRAMES, current.pcm);
    if (error) {
      sendControl('error', { error: messageError(error) });
      continue;
    }
    if (!current.trackEnded && moduleInstance._smbc_gme_track_ended(current.handle)) {
      current.trackEnded = true;
      sendControl('track-ended', {
        slot,
        positionMs: moduleInstance._smbc_gme_tell(current.handle),
      });
    }
    const pcm = moduleInstance.HEAP16.subarray(
      current.pcm / Int16Array.BYTES_PER_ELEMENT,
      current.pcm / Int16Array.BYTES_PER_ELEMENT + SAMPLES_PER_BLOCK,
    );
    for (let sample = 0; sample < SAMPLES_PER_BLOCK; sample += 1) {
      mixed[sample] = Math.max(-32768, Math.min(32767,
        mixed[sample] + pcm[sample] * current.gain * masterGain));
    }
  }
  audioPort.postMessage({ type: 'block', buffer }, [buffer]);
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      await initialize(data);
    } else if (data.type === 'connect') {
      audioPort = data.port;
      audioPort.onmessage = ({ data: audioMessage }) => {
        try {
          if (audioMessage.type === 'need-block') renderBlock();
          if (audioMessage.type === 'underrun') sendControl('underrun', { frames: audioMessage.frames });
          if (audioMessage.type === 'recycle' && audioMessage.buffer instanceof ArrayBuffer) {
            freeBlocks.push(audioMessage.buffer);
          }
        } catch (error) {
          sendControl('error', { error: String(error) });
        }
      };
      audioPort.start();
    } else if (data.type === 'load') {
      loadSlot(data);
    } else if (data.type === 'tell') {
      const current = slots.get(data.slot);
      if (!current) throw new Error(`No music loaded in slot ${data.slot}`);
      sendControl('position', {
        slot: data.slot,
        requestId: data.requestId,
        positionMs: moduleInstance._smbc_gme_tell(current.handle),
      });
    } else if (data.type === 'stop') {
      stopSlot(data.slot);
    } else if (data.type === 'dispose') {
      stopped = true;
      for (const slot of slots.keys()) stopSlot(slot);
      freeBlocks.length = 0;
      audioPort?.close();
      self.close();
    } else if (data.type === 'master-gain') {
      masterGain = Math.max(0, Math.min(1, data.gain));
    } else {
      runAudioCommand(data);
      sendControl('command-complete', {
        command: data.type,
        slot: data.slot,
        requestId: data.requestId,
      });
    }
  } catch (error) {
    sendControl('error', { error: String(error), requestId: data.requestId });
  }
};
