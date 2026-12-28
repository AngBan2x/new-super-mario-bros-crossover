#!/usr/bin/env node
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MessageChannel, Worker } from 'node:worker_threads';

const [modulePath, wasmPath, musicBankPath] = process.argv.slice(2);
if (!modulePath || !wasmPath || !musicBankPath) {
  console.error('Usage: node scripts/audio/test-gme-worker.mjs <smbc-gme.js> <smbc-gme.wasm> <music-bank-dir>');
  process.exit(2);
}

const workerModuleUrl = pathToFileURL(resolve('public/audio/gme.worker.js')).href;
const moduleUrl = pathToFileURL(resolve(modulePath)).href;
const wasmBytes = readFileSync(wasmPath);
const server = createServer((request, response) => {
  if (request.url === '/smbc-gme.wasm') {
    response.writeHead(200, { 'content-type': 'application/wasm', 'content-length': wasmBytes.length });
    response.end(wasmBytes);
    return;
  }
  response.writeHead(404);
  response.end();
});
await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
const { port } = server.address();
const wasmUrl = `http://127.0.0.1:${port}/smbc-gme.wasm`;

const wrapper = `
  (async () => {
    const { parentPort, workerData } = require('node:worker_threads');
    const bridge = {
      postMessage: (message, transfer) => parentPort.postMessage(message, transfer),
      close: () => parentPort.close(),
      onmessage: null,
    };
    globalThis.self = bridge;
    parentPort.on('message', (data) => bridge.onmessage?.({ data }));
    await import(workerData.workerModuleUrl);
    parentPort.postMessage({ type: 'wrapper-ready' });
  })().catch((error) => {
    const { parentPort } = require('node:worker_threads');
    parentPort.postMessage({ type: 'error', error: String(error) });
  });
`;
const worker = new Worker(wrapper, {
  eval: true,
  workerData: { workerModuleUrl },
});
const controlMessages = [];
const waiters = [];
worker.on('message', (message) => {
  controlMessages.push(message);
  const index = waiters.findIndex((waiter) => waiter.predicate(message));
  if (index >= 0) waiters.splice(index, 1)[0].resolve(message);
});
worker.on('error', (error) => {
  for (const waiter of waiters.splice(0)) waiter.reject(error);
});

function waitForControl(predicate, timeoutMs = 10000) {
  const existing = controlMessages.find(predicate);
  if (existing) return Promise.resolve(existing);
  return new Promise((resolveWait, rejectWait) => {
    const timer = setTimeout(() => {
      const index = waiters.findIndex((waiter) => waiter.resolve === resolveWait);
      if (index >= 0) waiters.splice(index, 1);
      rejectWait(new Error('Timed out waiting for GME worker message'));
    }, timeoutMs);
    waiters.push({
      predicate,
      resolve: (message) => {
        clearTimeout(timer);
        resolveWait(message);
      },
      reject: rejectWait,
    });
  });
}

await waitForControl((message) => message.type === 'wrapper-ready');
const channel = new MessageChannel();
worker.postMessage({ type: 'connect', port: channel.port2 }, [channel.port2]);
worker.postMessage({ type: 'init', moduleUrl, wasmUrl, sampleRate: 48000 });
await waitForControl((message) => message.type === 'ready');

const blocks = [];
const blockWaiters = [];
channel.port1.on('message', (message) => {
  if (message.type !== 'block') return;
  const waiter = blockWaiters.shift();
  if (waiter) waiter(message);
  else blocks.push(message);
});
function nextBlock(timeoutMs = 5000) {
  const existing = blocks.shift();
  if (existing) return Promise.resolve(existing);
  return new Promise((resolveBlock, rejectBlock) => {
    const timer = setTimeout(() => rejectBlock(new Error('Timed out waiting for PCM block')), timeoutMs);
    blockWaiters.push((message) => {
      clearTimeout(timer);
      resolveBlock(message);
    });
  });
}

function toArrayBuffer(bytes) {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

async function load(slot, filename, requestId) {
  const bytes = toArrayBuffer(readFileSync(resolve(musicBankPath, filename)));
  const loaded = waitForControl((message) => message.type === 'loaded' && message.requestId === requestId);
  worker.postMessage({ type: 'load', slot, bytes, requestId }, [bytes]);
  return loaded;
}

let commandNumber = 0;
async function command(type, slot, extra = {}) {
  const requestId = String(++commandNumber);
  const completed = waitForControl((message) => (
    message.type === 'command-complete' && message.requestId === requestId
  ));
  worker.postMessage({ type, slot, ...extra, requestId });
  return completed;
}
async function getPosition(slot) {
  const requestId = String(++commandNumber);
  const position = waitForControl((message) => (
    message.type === 'position' && message.requestId === requestId
  ));
  worker.postMessage({ type: 'tell', slot, requestId });
  return (await position).positionMs;
}

try {
  const names = [
    '446-com.explodingRabbit.cross.games.GameSuperMarioBrosSnes_TimeUpWarningData.spc',
    '733-com.explodingRabbit.cross.games.GameSuperMarioBros_NSF.nsf',
  ];
  const files = names.map((name) => resolve(musicBankPath, name));
  if (files.some((file) => {
    try { readFileSync(file); return false; } catch { return true; }
  })) throw new Error('Required SPC/NSF smoke-test banks are missing from the extracted bank');

  await load('primary', names[0], 'primary-load');
  await load('secondary', names[1], 'secondary-load');

  channel.port1.postMessage({ type: 'need-block' });
  const beforeStart = await nextBlock();
  const beforeStartEnergy = new Int16Array(beforeStart.buffer).reduce((sum, sample) => sum + Math.abs(sample), 0);
  if (beforeStartEnergy !== 0) throw new Error('A newly loaded song rendered before explicit playback start');
  channel.port1.postMessage({ type: 'recycle', buffer: beforeStart.buffer }, [beforeStart.buffer]);

  await command('start', 'primary', { track: 0 });
  await command('start', 'secondary', { track: 0 });
  await command('seek', 'primary', { milliseconds: 50 });
  await command('fade-start', 'primary', { startMilliseconds: 1500 });
  await command('seek', 'secondary', { milliseconds: 250 });
  await command('resume', 'primary');
  await command('resume', 'secondary');

  channel.port1.postMessage({ type: 'need-block' });
  const first = await nextBlock();
  const firstPcm = new Int16Array(first.buffer);
  const firstEnergy = firstPcm.reduce((sum, sample) => sum + Math.abs(sample), 0);
  if (!firstEnergy) throw new Error('Two-slot PCM render produced silence');
  channel.port1.postMessage({ type: 'recycle', buffer: first.buffer }, [first.buffer]);
  const positionBeforePause = await getPosition('secondary');
  const spcPositionBeforePause = await getPosition('primary');
  if (positionBeforePause < 250) throw new Error('GME tell did not report the sought playback position');
  if (spcPositionBeforePause < 50) throw new Error('SPC tell did not report the sought playback position');

  await command('pause', 'primary');
  await command('pause', 'secondary');
  const pausedPosition = await getPosition('secondary');
  const spcPausedPosition = await getPosition('primary');
  channel.port1.postMessage({ type: 'need-block' });
  const paused = await nextBlock();
  const pausedEnergy = new Int16Array(paused.buffer).reduce((sum, sample) => sum + Math.abs(sample), 0);
  if (pausedEnergy !== 0) throw new Error('Paused emulators continued advancing/rendering audio');
  channel.port1.postMessage({ type: 'recycle', buffer: paused.buffer }, [paused.buffer]);
  const positionWhilePaused = await getPosition('secondary');
  const spcPositionWhilePaused = await getPosition('primary');
  if (Math.abs(spcPositionWhilePaused - spcPausedPosition) > 5) throw new Error('Paused SPC emulator playback position advanced');


  if (Math.abs(positionWhilePaused - pausedPosition) > 5) {
    throw new Error('Paused NSF emulator playback position advanced');
  }

  await command('resume', 'primary');
  channel.port1.postMessage({ type: 'need-block' });
  const resumed = await nextBlock();
  const resumedEnergy = new Int16Array(resumed.buffer).reduce((sum, sample) => sum + Math.abs(sample), 0);
  if (!resumedEnergy) throw new Error('Resumed SPC emulator failed to produce audio');
  channel.port1.postMessage({ type: 'recycle', buffer: resumed.buffer }, [resumed.buffer]);
  const spcPositionAfterResume = await getPosition('primary');
  if (spcPositionAfterResume <= spcPositionWhilePaused + 5) {
    throw new Error('Resumed SPC emulator did not advance from its paused playback position');
  }

  console.log(JSON.stringify({
    worker: 'ready',
    loadedSlots: 2,
    preStartPcmEnergy: beforeStartEnergy,
    simultaneousPcmEnergy: firstEnergy,
    pausedPcmEnergy: pausedEnergy,
    resumedPcmEnergy: resumedEnergy,
    positionBeforePause,
    positionWhilePaused,
    spcPositionBeforePause,
    spcPositionWhilePaused,
    spcPositionAfterResume,
    transferableBufferRecycled: true,
    controls: ['start', 'pause', 'resume', 'seek', 'fade-start'],
  }, null, 2));
} finally {
  worker.postMessage({ type: 'dispose' });
  channel.port1.close();
  await new Promise((resolveClose) => server.close(resolveClose));
  await worker.terminate();
}
