#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

function option(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}
const url = process.env.OBS_WEBSOCKET_URL || 'ws://127.0.0.1:4455';
const password = process.env.OBS_WEBSOCKET_PASSWORD || '';
const source = option('--source', 'Captura de ventana');
const outputDir = resolve(option('--out', 'test-results/obs-captures'));
const width = Number(option('--width', '1280'));
const height = Number(option('--height', '720'));
const count = Number(option('--count', '1'));
const intervalMs = Number(option('--interval', '1000'));
if (!Number.isInteger(width) || width < 1 || !Number.isInteger(height) || height < 1 ||
    !Number.isInteger(count) || count < 1 || !Number.isFinite(intervalMs) || intervalMs < 0) {
  throw new Error('Invalid capture dimensions, count, or interval.');
}
if (typeof WebSocket === 'undefined') throw new Error('Node.js with built-in WebSocket support is required.');

const sha256 = value => createHash('sha256').update(value).digest('base64');
const ws = new WebSocket(url);
const pending = new Map();
let nextRequest = 0;
let captures = 0;
let finished = false;

function closeWithError(error) {
  if (finished) return;
  finished = true;
  console.error(error instanceof Error ? error.message : String(error));
  try { ws.close(); } catch {}
  process.exitCode = 1;
}
function request(requestType, requestData = {}) {
  const requestId = `capture-${++nextRequest}`;
  return new Promise((resolvePromise, rejectPromise) => {
    pending.set(requestId, { resolve: resolvePromise, reject: rejectPromise });
    ws.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }));
  });
}
async function captureNext() {
  const response = await request('GetSourceScreenshot', {
    sourceName: source, imageFormat: 'png', imageWidth: width, imageHeight: height,
  });
  const imageData = response.imageData;
  if (typeof imageData !== 'string' || !imageData.startsWith('data:image/png;base64,')) {
    throw new Error(`OBS returned no PNG for source "${source}". Check the source name and visibility.`);
  }
  const bytes = Buffer.from(imageData.slice(imageData.indexOf(',') + 1), 'base64');
  if (bytes.length < 100) throw new Error(`OBS returned an unexpectedly small PNG (${bytes.length} bytes).`);
  await mkdir(outputDir, { recursive: true });
  const filename = `capture-${String(captures + 1).padStart(3, '0')}.png`;
  const path = resolve(outputDir, filename);
  await writeFile(path, bytes);
  console.log(`${path} | ${bytes.length} bytes | sha256:${createHash('sha256').update(bytes).digest('hex')}`);
  captures += 1;
  if (captures < count) setTimeout(() => captureNext().catch(closeWithError), intervalMs);
  else {
    finished = true;
    ws.close();
  }
}

ws.addEventListener('open', () => {
  const timeout = setTimeout(() => closeWithError(new Error('Timed out waiting for OBS WebSocket.')), 15000);
  ws.addEventListener('close', () => clearTimeout(timeout), { once: true });
});
ws.addEventListener('error', () => closeWithError(new Error(`Could not connect to OBS WebSocket at ${url}.`)));
ws.addEventListener('message', async event => {
  try {
    const message = JSON.parse(event.data);
    if (message.op === 0) {
      const auth = message.d.authentication;
      const identify = { rpcVersion: 1, eventSubscriptions: 0 };
      if (auth) {
        if (!password) throw new Error('OBS requires authentication. Set OBS_WEBSOCKET_PASSWORD in the environment.');
        identify.authentication = sha256(sha256(password + auth.salt) + auth.challenge);
      }
      ws.send(JSON.stringify({ op: 1, d: identify }));
    } else if (message.op === 2) {
      console.log(`Connected to OBS ${message.d.negotiatedRpcVersion ? 'WebSocket RPC ' + message.d.negotiatedRpcVersion : 'WebSocket'}; source="${source}".`);
      await captureNext();
    } else if (message.op === 7) {
      const task = pending.get(message.d.requestId);
      if (!task) return;
      pending.delete(message.d.requestId);
      if (!message.d.requestStatus?.result) {
        task.reject(new Error(message.d.requestStatus?.comment || 'OBS request failed.'));
      } else task.resolve(message.d.responseData || {});
    } else if (message.op === 9 && message.d?.authentication) {
      closeWithError(new Error('OBS authentication failed.'));
    }
  } catch (error) {
    closeWithError(error);
  }
});
