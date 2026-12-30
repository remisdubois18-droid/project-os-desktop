/** D-1102, D-1104 — projet d'exemple créé puis effacé sans reste ; dictée : micro rendu, fichier de travail effacé, aucune trace. */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import { DICTATION_MAX_MS, LOCAL_STT_SAMPLE_RATE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
vi.mock('../../src/renderer/api/client', () => ({ call: (method: never, params: never) => app.call(method, params) }));
const { eraseExample, openExample } = await import('../../src/renderer/features/projects/example-project');

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => {
  vi.unstubAllEnvs();
  env.cleanup();
});

describe('projet d’exemple', () => {
  it('posé avec ses éléments et sa réunion, il s’efface sans rester à la corbeille', async () => {
    let told = '';
    const id = await openExample(app.requireSession().today(), 'Camille Martin', async (p) => void (told = p));
    expect(told).toBe(id);
    const items = await app.call('items.list', { projectId: id });
    expect(items.map((i) => i.typeKey).sort()).toEqual([...Array<string>(6).fill('action'), 'decision', 'reunion', 'risque']);
    expect(items.filter((i) => ['terminee', 'en_cours'].includes(i.state!))).toHaveLength(2);
    await eraseExample((await app.call('projects.get', { id })).project);
    await expect(app.call('projects.get', { id })).rejects.toThrow();
    expect(app.requireSession().db.all('SELECT id FROM projects')).toEqual([]);
  });
});

describe('dictée', () => {
  const allowed = () => app.microphone.allows('media', ['audio']);
  const wav = (seconds = 1) => encodeWavPcm16Mono(new Float32Array(seconds * LOCAL_STT_SAMPLE_RATE), LOCAL_STT_SAMPLE_RATE);
  const engine = () => {
    const dir = join(env.workspacesDir, 'moteur');
    mkdirSync(join(dir, 'models', 'whisper-small'), { recursive: true });
    mkdirSync(join(dir, 'vad'), { recursive: true });
    for (const f of ['small-encoder.int8.onnx', 'small-decoder.int8.onnx', 'small-tokens.txt']) writeFileSync(join(dir, 'models', 'whisper-small', f), 'factice');
    writeFileSync(join(dir, 'vad', 'silero_vad.onnx'), 'factice');
    vi.stubEnv('POS_STT_ENGINE_DIR', dir);
    vi.stubEnv('POS_STT_WORKER', resolve('tests/helpers/stt-worker-stub.cjs'));
  };
  const left = () => readdirSync(keptContentsOf(app.requireSession().db)!.privateDir()).filter((f) => f.includes('.wav'));
  const events = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;

  it('le micro s’ouvre une minute au plus, une dictée à la fois, et se rend à l’arrêt', async () => {
    const before = events();
    const { dictationId, until } = await app.call('recordings.dictation', { action: 'start' });
    expect(allowed()).toBe(true);
    expect(app.microphone.allows('media', ['audio', 'video'])).toBe(false);
    expect(Date.parse(until) - Date.now()).toBeLessThanOrEqual(DICTATION_MAX_MS);
    await expect(app.call('recordings.dictation', { action: 'start' })).rejects.toThrow(/dictée est déjà en cours/);
    await app.call('recordings.dictation', { action: 'stop', dictationId });
    expect(allowed()).toBe(false);
    expect(events()).toBe(before);
  });
  it('le texte lu revient, le fichier de travail est effacé, même quand le moteur échoue', async () => {
    engine();
    vi.stubEnv('POS_STUB_PASSAGE', '1');
    const before = events();
    expect((await app.call('providers.dictate', { wav: wav() })).text).not.toBe('');
    expect(left()).toEqual([]);
    vi.stubEnv('POS_STUB_FAIL', '1');
    await expect(app.call('providers.dictate', { wav: wav() })).rejects.toThrow(/dictée/);
    expect(left()).toEqual([]);
    expect(events()).toBe(before);
  });
  it('trop longue, illisible, ou sans modèle : refusée avant le moteur', async () => {
    await expect(app.call('providers.dictate', { wav: wav(63) })).rejects.toThrow(/trop longue/);
    await expect(app.call('providers.dictate', { wav: new Uint8Array(100) })).rejects.toThrow(/refusé/);
  });
});
