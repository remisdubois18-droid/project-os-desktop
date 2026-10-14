import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stripTypeScriptTypes } from 'node:module';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// Execute the unchanged, import-free production encoder. The native type stripper
// does NOT type-check. No copied implementation, mock encoder or VM module is used.
const source = readFileSync(new URL('../../src/core/recordings/wav.ts', import.meta.url), 'utf8');
const js = stripTypeScriptTypes(source, { mode: 'strip' });
const { encodeWavPcm16Mono } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const oracle = fileURLToPath(new URL('./wav-oracle.py', import.meta.url));
const cases = [
  { name: 'empty', rate: 16000, samples: new Float32Array(), exact: [] },
  { name: 'silence-one-second', rate: 16000, samples: new Float32Array(16000) },
  { name: 'signed-endpoints', rate: 16000, samples: new Float32Array([-1, -.5, 0, .5, 1]), exact: [-32768, -16384, 0, 16383, 32767] },
  { name: 'clipping-existing-behaviour', rate: 16000, samples: new Float32Array([-2, -1, 0, 1, 2]), exact: [-32768, -32768, 0, 32767, 32767] },
  { name: 'subarray-offset', rate: 16000, samples: new Float32Array([.9, -1, 0, 1, .9]).subarray(1, 4), exact: [-32768, 0, 32767] },
  ...[8000, 16000, 44100, 48000].map(rate => ({ name: 'tone-440-' + rate, rate,
    samples: Float32Array.from({ length: rate }, (_, i) => .75 * Math.sin(2 * Math.PI * 440 * i / rate)) })),
];

for (const item of cases) test('real production WAV and independent reader: ' + item.name, t => {
  const root = mkdtempSync(join(tmpdir(), 'pos-wav-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const wav = join(root, 'synthetic.wav'), expected = join(root, 'expected.json');
  const inputCopy = new Float32Array(item.samples);
  const bytes = encodeWavPcm16Mono(item.samples, item.rate);
  assert.deepEqual(item.samples, inputCopy);
  assert.deepEqual(bytes, encodeWavPcm16Mono(item.samples, item.rate));
  assert.equal(bytes.length, 44 + item.samples.length * 2);
  writeFileSync(wav, bytes, { flag: 'wx' });
  writeFileSync(expected, JSON.stringify({ rate: item.rate, samples: [...item.samples], ...(item.exact ? { exact: item.exact } : {}) }), { flag: 'wx' });
  const observed = spawnSync('python3', ['-I', '-B', oracle, wav, expected], { encoding: 'utf8', timeout: 10000, maxBuffer: 16384 });
  assert.equal(observed.error, undefined);
  assert.equal(observed.status, 0, observed.stderr);
  const receipt = JSON.parse(observed.stdout);
  assert.equal(receipt.microphoneTested, false);
  assert.equal(receipt.samples, item.samples.length);
  assert.deepEqual(readFileSync(wav), Buffer.from(bytes));
  t.diagnostic(JSON.stringify({ case: item.name, ...receipt }));
});

test('independent reader rejects a truncated file, not a false positive witness', t => {
  const root = mkdtempSync(join(tmpdir(), 'pos-wav-negative-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const wav = join(root, 'synthetic.wav'), expected = join(root, 'expected.json');
  const full = encodeWavPcm16Mono(new Float32Array([-1, 0, 1]), 16000);
  writeFileSync(wav, full.subarray(0, full.length - 2));
  writeFileSync(expected, JSON.stringify({ rate: 16000, samples: [-1, 0, 1] }));
  const observed = spawnSync('python3', ['-I', '-B', oracle, wav, expected], { encoding: 'utf8', timeout: 10000 });
  assert.equal(observed.status, 1); assert.equal(observed.stdout, '');
  assert.equal(observed.stderr.trim(), 'SYNTHETIC_WAV_OBSERVATION_FAILED');
});
