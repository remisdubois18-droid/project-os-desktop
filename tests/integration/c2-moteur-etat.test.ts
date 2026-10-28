/**
 * C2 (UC-31) — état du moteur de transcription du poste (`providers.localEngine`), par l'API réelle avec le faux moteur
 * (`POS_STT_ENGINE_DIR`, `POS_STT_WORKER`). Lecture seule : aucune écriture, aucune ligne d'historique.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { DEFAULT_NOTICE } from '../../src/core/recordings/notice-default';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { testEnv } from '../helpers/backend';

let root: string;
let app: BackendApp;
let engineDir: string;
const STUB = resolve('tests/helpers/stt-worker-stub.cjs');
const saved: Record<string, string | undefined> = {};
function setEnv(k: string, v: string | undefined) {
  if (!(k in saved)) saved[k] = process.env[k];
  if (v === undefined) delete process.env[k];
  else process.env[k] = v;
}
function fakeEngine(omit?: string) {
  mkdirSync(join(engineDir, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engineDir, 'vad'), { recursive: true });
  for (const f of ['small-encoder.int8.onnx', 'small-decoder.int8.onnx', 'small-tokens.txt']) if (f !== omit) writeFileSync(join(engineDir, 'models', 'whisper-small', f), 'modèle factice');
  if (omit !== 'silero_vad.onnx') writeFileSync(join(engineDir, 'vad', 'silero_vad.onnx'), 'vad factice');
}

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-c2-etat-'));
  engineDir = join(root, 'engine');
  app = new BackendApp({ settingsDir: join(root, 'settings'), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(root, 'ws'), defaultUserName: 'Testeur', secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(root, 'ws', 'espace'), name: 'WS' });
  setEnv('POS_STT_ENGINE_DIR', engineDir);
  setEnv('POS_STT_WORKER', STUB);
  setEnv('POS_STUB_FAIL', undefined);
  setEnv('POS_STUB_CRASH', undefined);
  setEnv('POS_STUB_DELAY_MS', undefined);
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
  for (const k of Object.keys(saved)) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
    delete saved[k];
  }
});

const historyCount = async () => (await app.call('history.list', { limit: 500 })).length;

describe('C2 — providers.localEngine', () => {
  it('not_installed : dossier absent, puis dossier incomplet (le détail nomme le fichier manquant)', async () => {
    expect(await app.call('providers.localEngine')).toMatchObject({ state: 'not_installed', configId: null });
    fakeEngine('silero_vad.onnx');
    const s = await app.call('providers.localEngine');
    expect(s.state).toBe('not_installed');
    expect(s.detail).toContain('silero_vad.onnx');
  });

  it('to_prepare : dossier complet sans connexion, puis connexion désactivée, puis connexion retirée', async () => {
    fakeEngine();
    expect(await app.call('providers.localEngine')).toMatchObject({ state: 'to_prepare', configId: null });
    const c = await app.call('providers.create', { providerId: 'transcription-local' });
    expect(await app.call('providers.localEngine')).toMatchObject({ state: 'to_prepare', configId: c.id });
    const t = await app.call('providers.test', { id: c.id });
    expect(t.ok).toBe(true);
    expect(await app.call('providers.localEngine')).toMatchObject({ state: 'to_prepare', configId: c.id }); // contrôlée mais pas activée
    await app.call('providers.archive', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev });
    expect(await app.call('providers.localEngine')).toMatchObject({ state: 'to_prepare', configId: null });
  });

  it('ready : connexion activée et contrôle réussi sur le réglage courant', async () => {
    fakeEngine();
    const c = await app.call('providers.create', { providerId: 'transcription-local' });
    await app.call('providers.test', { id: c.id });
    const fresh = await app.call('providers.get', { id: c.id });
    await app.call('providers.enable', { id: c.id, rev: fresh.rev, consent: true });
    expect(await app.call('providers.localEngine')).toMatchObject({ state: 'ready', configId: c.id });
  });

  it('to_prepare : contrôle périmé (réglage modifié depuis) ; failing : dernier contrôle en échec, cause rendue', async () => {
    fakeEngine();
    const c = await app.call('providers.create', { providerId: 'transcription-local' });
    await app.call('providers.test', { id: c.id });
    const fresh = await app.call('providers.get', { id: c.id });
    await app.call('providers.enable', { id: c.id, rev: fresh.rev, consent: true });
    setEnv('POS_STUB_FAIL', 'inference_failed|cause-de-test-0042');
    const t = await app.call('providers.test', { id: c.id });
    expect(t.ok).toBe(false);
    const s = await app.call('providers.localEngine');
    expect(s.state).toBe('failing');
    expect(s.detail).toContain('cause-de-test-0042');
    expect(s.configId).toBe(c.id);
  });

  it('lecture seule : aucune ligne d’historique, aucune révision modifiée', async () => {
    fakeEngine();
    const c = await app.call('providers.create', { providerId: 'transcription-local' });
    const before = { n: await historyCount(), rev: (await app.call('providers.get', { id: c.id })).rev };
    for (let i = 0; i < 3; i++) await app.call('providers.localEngine');
    expect(await historyCount()).toBe(before.n);
    expect((await app.call('providers.get', { id: c.id })).rev).toBe(before.rev);
  });

  it('un compte sans droit de lecture des fournisseurs reçoit un refus propre (FORBIDDEN)', async () => {
    fakeEngine();
    const env = testEnv();
    const team = env.makeApp();
    try {
      await team.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
      const owner = (await team.call('access.enableTeam', { confirm: true })).currentAccount!;
      const lou = await team.call('access.createAccount', { name: 'Lou' });
      await team.call('access.selectAccount', { accountId: lou.id });
      await expect(team.call('providers.localEngine')).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await team.call('access.selectAccount', { accountId: owner.id });
      await expect(team.call('providers.localEngine')).resolves.toMatchObject({ state: 'to_prepare' });
    } finally {
      env.cleanup();
    }
  });
});

describe('C2 — notice proposée refusée tant qu’un passage reste à compléter', () => {
  it('recordings.setNotice refuse le brouillon (phrase claire, rien d’enregistré), accepte la notice complétée', async () => {
    const before = await app.call('recordings.settings');
    expect(before.notice).toBeNull();
    await expect(app.call('recordings.setNotice', { notice: DEFAULT_NOTICE })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/passage « \[à compléter : … \] » dans : Finalité, Responsable, À qui s’adresser/),
    });
    expect((await app.call('recordings.settings')).notice).toBeNull();
    // Un seul passage restant suffit à refuser.
    await expect(app.call('recordings.setNotice', { notice: { ...DEFAULT_NOTICE, purpose: 'Compte rendu', controller: 'Direction' } })).rejects.toMatchObject({ message: expect.stringMatching(/dans : À qui s’adresser/) });
    const done = { ...DEFAULT_NOTICE, purpose: 'Rédiger le compte rendu', controller: 'Direction', contact: 'projet@exemple.invalid' };
    const saved = await app.call('recordings.setNotice', { notice: done });
    expect(saved.notice).toMatchObject({ purpose: 'Rédiger le compte rendu', contact: 'projet@exemple.invalid' });
  });
});
