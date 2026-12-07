#!/usr/bin/env node
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

const [modulePath, wasmPath, assetsPath] = process.argv.slice(2);
if (!modulePath || !wasmPath || !assetsPath) {
  console.error('Usage: node scripts/audio/evaluate-libgme-wasm.mjs <smbc-gme.js> <smbc-gme.wasm> <music-bank-dir>');
  process.exit(2);
}

const createModule = (await import(pathToFileURL(resolve(modulePath)).href)).default;
const wasmBytes = readFileSync(wasmPath);
const Module = await createModule({
  instantiateWasm(imports, receiveInstance) {
    WebAssembly.instantiate(wasmBytes, imports).then(({ instance }) => receiveInstance(instance));
    return {};
  },
});

const files = readdirSync(assetsPath)
  .filter((name) => /\.(spc|nsf|nsfe|gbs|sap|kss)$/i.test(name))
  .sort();
const output = Module._malloc(2048);
let successful = 0;
let totalTracks = 0;
const failures = [];

function errorText(pointer) {
  return pointer ? Module.UTF8ToString(pointer) : '';
}

function loadAsset(file, sampleRate = 48000) {
  const bytes = readFileSync(join(assetsPath, file));
  const input = Module._malloc(bytes.length);
  Module.HEAPU8.set(bytes, input);
  const handle = Module._smbc_gme_create(input, bytes.length, sampleRate);
  Module._free(input);
  if (!handle) throw new Error(errorText(Module._smbc_gme_last_error()) || 'GME load failed');
  return handle;
}

for (const file of files) {
  let handle = 0;
  try {
    handle = loadAsset(file);
    const count = Module._smbc_gme_track_count(handle);
    if (count < 1) throw new Error('No tracks reported');
    totalTracks += count;
    let error = file.toLowerCase().endsWith('.spc')
      ? 0
      : Module._smbc_gme_start_track(handle, count - 1);
    if (!error) error = Module._smbc_gme_seek(handle, 250);
    Module._smbc_gme_set_fade(handle, 1500);
    if (!error) error = Module._smbc_gme_render(handle, 512, output);
    if (error) throw new Error(errorText(error));
    const ended = Module._smbc_gme_track_ended(handle);
    const positionMs = Module._smbc_gme_tell(handle);
    if (![0, 1].includes(ended) || !Number.isInteger(positionMs) || positionMs < 0) {
      throw new Error(`Invalid track state: ended=${ended}, position=${positionMs}`);
    }
    successful += 1;
  } catch (error) {
    failures.push({ file, error: String(error) });
  } finally {
    if (handle) Module._smbc_gme_destroy(handle);
  }
}

console.log(JSON.stringify({
  assets: files.length,
  successful,
  failed: failures.length,
  totalTracks,
  failures: failures.slice(0, 20),
}, null, 2));

if (failures.length) process.exitCode = 1;

// A separate two-emulator benchmark estimates the work required per audio block.
// These are Node/WASM measurements, not browser AudioWorklet measurements.
const byExtension = new Map();
for (const file of files) {
  const extension = file.split('.').pop().toLowerCase();
  if (!byExtension.has(extension)) byExtension.set(extension, file);
}
const selected = ['spc', 'nsf'].map((extension) => byExtension.get(extension)).filter(Boolean);
const active = selected.map((file) => ({ file, handle: loadAsset(file) }));

for (const frames of [128, 512, 1024, 2048]) {
  const buffers = active.map(() => Module._malloc(frames * 2 * Int16Array.BYTES_PER_ELEMENT));
  for (const item of active) Module._smbc_gme_start_track(item.handle, 0);
  const blocks = frames === 128 ? 10000 : frames === 512 ? 1000 : frames === 1024 ? 500 : 250;
  const durations = [];
  for (let block = 0; block < blocks; block += 1) {
    const start = performance.now();
    active.forEach((item, index) => {
      const error = Module._smbc_gme_render(item.handle, frames, buffers[index]);
      if (error) throw new Error(errorText(error));
    });
    durations.push(performance.now() - start);
  }
  durations.sort((a, b) => a - b);
  const sum = durations.reduce((total, value) => total + value, 0);
  console.log(JSON.stringify({
    simultaneousEmulators: active.length,
    frames,
    blocks,
    averageMs: Number((sum / durations.length).toFixed(4)),
    p95Ms: Number(durations[Math.floor(durations.length * 0.95)].toFixed(4)),
    maxMs: Number(durations.at(-1).toFixed(4)),
    audioBudgetAt48kHzMs: Number((frames / 48000 * 1000).toFixed(3)),
  }));
  buffers.forEach((pointer) => Module._free(pointer));
}

active.forEach(({ handle }) => Module._smbc_gme_destroy(handle));
Module._free(output);
console.log('Evaluation completed for', basename(resolve(assetsPath)));
