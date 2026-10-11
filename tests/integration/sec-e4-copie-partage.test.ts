/**
 * CH-80 / SEC-01, constat E-4 : la copie audio d'un partage (`recordingShares.copyFile`) est écrite
 * par l'aide durcie (`writeFileAtomic` confiné sous `files/`) — ancêtre ou dossier de destination
 * remplacé par une jonction : refus avant tout effet, et le nettoyage des reliquats ne supprime
 * jamais de fichiers hors de l'espace.
 *
 * Limite documentée : sous Windows la création d'un lien peut exiger un privilège administrateur
 * (jonction : non, lien symbolique : souvent) — l'essai se saute proprement dans ce cas.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { encodeRecordingShareAudioEnvelope, RECORDING_SHARE_ENVELOPE_FORMAT } from '../../src/core/contracts/api/recordingShares';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let tmp = '';
beforeEach(() => {
  env = testEnv();
});
afterEach(() => {
  env.cleanup();
  if (tmp) rmSync(tmp, { recursive: true, force: true });
  tmp = '';
});

const AUDIO = Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(512, 7)]);
const SHARE = 'partage-temuin-1';

async function held(): Promise<{ a: BackendApp; dir: string; owner: { id: string; name: string } }> {
  const a = env.makeApp();
  const dir = join(env.workspacesDir, 'A');
  await a.call('workspace.create', { directory: dir, name: 'Espace' });
  const owner = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const envelope = encodeRecordingShareAudioEnvelope(
    {
      format: RECORDING_SHARE_ENVELOPE_FORMAT,
      version: 2,
      kind: 'audio',
      meetingTitle: 'Réunion',
      meetingDate: '2026-01-01',
      mime: 'audio/wav',
      fileName: 'prise.wav',
      bytes: AUDIO.length,
    },
    AUDIO,
  );
  a.requireSession().db.run(
    `INSERT INTO recording_share_contents (share_id, direction, account_id, project_id, kind, sha256, size, content, state, received_at)
     VALUES (?, 'received', ?, ?, 'audio', ?, ?, ?, 'held', ?)`,
    SHARE,
    owner.id,
    projectId,
    '0'.repeat(64),
    envelope.length,
    envelope,
    new Date().toISOString(),
  );
  return { a, dir, owner };
}

describe('copie audio d’un partage confinée sous files/ (E-4)', () => {
  it('cas nominal : le fichier est écrit sous files/recordings/share-copies/', async () => {
    const { a } = await held();
    const r = await a.call('recordingShares.copyFile', { shareId: SHARE });
    expect(r.absolutePath).toContain('share-copies');
    expect(readFileSync(r.absolutePath)).toEqual(AUDIO);
  });

  it('dossier de destination remplacé par une jonction : refus avant tout effet, rien au-dehors', async (ctx) => {
    const { a, dir } = await held();
    tmp = mkdtempSync(join(tmpdir(), 'pos-e4-'));
    const outside = join(tmp, 'dehors');
    mkdirSync(join(outside, 'share-copies'), { recursive: true });
    const secret = join(outside, 'share-copies', 'fichier-etranger.txt');
    writeFileSync(secret, 'contenu extérieur');
    const recordingsDir = join(dir, 'files', 'recordings');
    mkdirSync(recordingsDir, { recursive: true });
    try {
      symlinkSync(join(outside, 'share-copies'), join(recordingsDir, 'share-copies'), process.platform === 'win32' ? 'junction' : 'dir');
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === 'EPERM' || code === 'EACCES' || code === 'ENOTSUP' || code === 'EOPNOTSUPP') {
        ctx.skip(`Création de lien impossible sur ce poste (${code}) : contrôle non exercé.`);
      }
      throw e;
    }
    let caught: unknown = null;
    try {
      await a.call('recordingShares.copyFile', { shareId: SHARE });
    } catch (e) {
      caught = e;
    }
    expect(PosError.is(caught), `attendu PosError, obtenu : ${String(caught)}`).toBe(true);
    // Le reliquat étranger n'a été ni lu en écriture ni supprimé : rien n'a quitté l'espace.
    expect(existsSync(secret)).toBe(true);
    expect(readFileSync(secret, 'utf8')).toBe('contenu extérieur');
    expect(existsSync(join(outside, 'share-copies', `${SHARE}-prise.wav`))).toBe(false);
  });
});
