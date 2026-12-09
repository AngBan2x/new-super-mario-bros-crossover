#!/usr/bin/env node
/**
 * Render SMBC v3.1.21 NSF SFX tracks into 44.1 kHz 16-bit mono PCM WAV files
 * using libgme (matching GameMusicEmu.recordTrack semantics in AS3).
 *
 * Usage:
 *   node scripts/render_nsf_sfx.mjs <jobs.json> <outDir>
 */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SAMPLE_RATE = 44100;
const CHUNK_FRAMES = 4096;
const DEFAULT_MAX_MS = 6000;

function encodeWavMono16(samples, sampleRate) {
  const dataSize = samples.length * 2;
  const buf = Buffer.allocUnsafe(44 + dataSize);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i++) {
    buf.writeInt16LE(samples[i], 44 + i * 2);
  }
  return buf;
}

function loadLibGme(repoRoot) {
  const libgmePath = path.join(repoRoot, 'node_modules', 'nsf-player', 'libgme', 'libgme.js');
  if (!fs.existsSync(libgmePath)) {
    throw new Error(`Missing libgme runtime at ${libgmePath}`);
  }
  const code = fs
    .readFileSync(libgmePath, 'utf8')
    .replace('export function run(', 'function run(');

  const require = createRequire(import.meta.url);
  globalThis.Module = { print: () => {}, printErr: () => {} };
  const modObj = { exports: {} };
  const initFn = new Function(
    'require',
    'process',
    'module',
    'exports',
    '__dirname',
    '__filename',
    `${code}\nreturn Module;`
  );
  const M = initFn(
    require,
    process,
    modObj,
    modObj.exports,
    path.dirname(libgmePath),
    libgmePath
  );
  M.print = () => {};
  M.printErr = () => {};
  return M;
}

function main() {
  const [jobsPath, outDir] = process.argv.slice(2);
  if (!jobsPath || !outDir) {
    console.error('Usage: node scripts/render_nsf_sfx.mjs <jobs.json> <outDir>');
    process.exit(1);
  }

  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(scriptDir, '..');
  const jobs = JSON.parse(fs.readFileSync(jobsPath, 'utf8'));
  fs.mkdirSync(outDir, { recursive: true });

  const M = loadLibGme(repoRoot);
  const fileCache = new Map();
  const refPtr = M._malloc(4);
  const pcmPtr = M._malloc(CHUNK_FRAMES * 2 * 2);
  const results = {};

  try {
    for (const job of jobs) {
      const { name, nsfPath, track, durationMs = 0 } = job;
      let nsfBytes = fileCache.get(nsfPath);
      if (!nsfBytes) {
        nsfBytes = fs.readFileSync(nsfPath);
        fileCache.set(nsfPath, nsfBytes);
      }

      const dataPtr = M._malloc(nsfBytes.length);
      M.HEAPU8.set(nsfBytes, dataPtr);
      const errOpen = M.ccall(
        'gme_open_data',
        'number',
        ['number', 'number', 'number', 'number'],
        [dataPtr, nsfBytes.length, refPtr, SAMPLE_RATE]
      );
      M._free(dataPtr);
      if (errOpen !== 0) {
        throw new Error(`gme_open_data failed for ${name} (${nsfPath}): code ${errOpen}`);
      }

      const emuPtr = M.getValue(refPtr, 'i32');
      try {
        const trackIdx = Math.max(0, (track | 0) - 1);
        const errStart = M.ccall('gme_start_track', 'number', ['number', 'number'], [emuPtr, trackIdx]);
        if (errStart !== 0) {
          throw new Error(`gme_start_track failed for ${name} track ${track}: code ${errStart}`);
        }

        // Capture enough frames to trim initial 1-frame NSF latency while honoring explicit durationMs
        const leadInReserveMs = durationMs > 0 ? 40 : 0;
        const captureMs = durationMs > 0 ? durationMs + leadInReserveMs : DEFAULT_MAX_MS;
        const maxFrames = Math.ceil((captureMs / 1000) * SAMPLE_RATE);

        const raw = [];
        let framesRead = 0;
        while (framesRead < maxFrames) {
          if (M.ccall('gme_track_ended', 'number', ['number'], [emuPtr]) === 1) {
            break;
          }
          const errPlay = M.ccall(
            'gme_play',
            'number',
            ['number', 'number', 'number'],
            [emuPtr, CHUNK_FRAMES * 2, pcmPtr]
          );
          if (errPlay !== 0) {
            throw new Error(`gme_play failed for ${name}: code ${errPlay}`);
          }
          const heapBase = pcmPtr >> 1;
          const take = Math.min(CHUNK_FRAMES, maxFrames - framesRead);
          for (let i = 0; i < take; i++) {
            raw.push(M.HEAP16[heapBase + i * 2]);
          }
          framesRead += take;
        }

        let startIdx = 0;
        while (startIdx < raw.length && raw[startIdx] === 0) {
          startIdx++;
        }
        let endIdx = raw.length;
        if (durationMs > 0) {
          const targetSamples = Math.round((durationMs / 1000) * SAMPLE_RATE);
          endIdx = Math.min(raw.length, startIdx + targetSamples);
        } else {
          while (endIdx > startIdx && raw[endIdx - 1] === 0) {
            endIdx--;
          }
        }

        const trimmed = raw.slice(startIdx, endIdx);
        let peak = 0;
        for (let i = 0; i < trimmed.length; i++) {
          const a = Math.abs(trimmed[i]);
          if (a > peak) peak = a;
        }
        if (trimmed.length === 0 || peak === 0) {
          throw new Error(`Recorded silent output for ${name} (track ${track})`);
        }

        const outFile = `${name}.wav`;
        const wavBytes = encodeWavMono16(trimmed, SAMPLE_RATE);
        fs.writeFileSync(path.join(outDir, outFile), wavBytes);

        results[name] = {
          file: outFile,
          sampleRate: SAMPLE_RATE,
          samples: trimmed.length,
          peak,
          source: 'nsf-libgme',
          track,
        };
      } finally {
        M.ccall('gme_delete', 'number', ['number'], [emuPtr]);
      }
    }
  } finally {
    M._free(pcmPtr);
    M._free(refPtr);
  }

  process.stdout.write(JSON.stringify(results));
}

main();
