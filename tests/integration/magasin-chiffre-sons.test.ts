/**
 * Son des réunions et fichiers importés, chiffrés (D-500) : rien de lisible dans l'Espace de travail, son en cours coupé, abîmé ou écrit sur un
 * disque plein, fichiers en clair d'une version d'avant, sauvegardes, effacements. Les gestes eux-mêmes sont essayés dans `recordings.test.ts`,
 * `d229-capture-*.test.ts` et `imports.test.ts`.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { STREAM_FORMAT } from '../../src/backend/content-store/sealed-stream';
import { fsError } from '../../src/backend/content-store/store';
import type { Db } from '../../src/backend/db/sqlite';
import { ImportService } from '../../src/backend/modules/imports/service';
import { recordingsMigrations } from '../../src/backend/modules/recordings/migrations';
import { PARTIAL_SUFFIX } from '../../src/backend/util/files';
import { contentsKeyOf } from '../../src/backend/workspace/contents-key';
import { stationContents } from '../../src/backend/workspace/document-contents';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import { SEAL_PACE } from '../../src/backend/workspace/seal-existing';
import { knownContents } from '../../src/backend/workspace/stored-contents';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lire, magasin, octetsDuSon, octetsImportes, sonEnClair, sonSurDisque } from '../helpers/magasin';
import { overwriteFile } from '../helpers/remplacer-fichier';

/** Disque plein : la prochaine écriture en flux s'arrête à mi-morceau, puis est refusée. */
const disque = vi.hoisted(() => ({ plein: false }));
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>();
  const open = async (...args: Parameters<typeof real.open>) => {
    const handle = await real.open(...args);
    const write = handle.write.bind(handle) as (b: Uint8Array, offset: number, length: number, position: number) => Promise<{ bytesWritten: number }>;
    let begun = false;
    (handle as unknown as { write: typeof write }).write = async (b, offset, length, position) => {
      if (!disque.plein) return write(b, offset, length, position);
      if (begun) throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
      begun = true;
      return write(b, offset, Math.ceil(length / 2), position);
    };
    return handle;
  };
  return { ...real, default: { ...real, open }, open };
});

const NOTICE = { purpose: 'Compte rendu', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };
const VOIX = 'voix-confidentielle-du-comite';
const LIGNE = 'Ligne confidentielle Zorglub';
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
/** Morceaux d'un son du micro, reconnaissables. */
const morceaux = (n: number): Buffer<ArrayBuffer>[] => Array.from({ length: n }, (_, i) => Buffer.concat([i === 0 ? Buffer.from([0x1a, 0x45, 0xdf, 0xa3]) : Buffer.alloc(0), Buffer.from(`${VOIX}-${i}-`.repeat(20 + i))]));
const wav = (text: string) => Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.from(text.repeat(200))]);

let env: TestEnv;
let app: BackendApp;
let dir: string;
let now: Date;
const pace = { ...SEAL_PACE };
beforeEach(() => {
  Object.assign(SEAL_PACE, { startMs: 0, betweenMs: 0, busyMs: 1, retryMs: [1, 1] });
  env = testEnv();
  now = new Date('2026-12-23T09:00:00Z');
  app = env.makeApp({ clock: () => now });
  dir = join(env.workspacesDir, 'espace');
});
afterEach(() => {
  disque.plein = false;
  vi.restoreAllMocks();
  Object.assign(SEAL_PACE, pace);
  env.cleanup();
});

const db = () => app.requireSession().db as Db;
const fichiers = (sous = 'files') => (existsSync(join(dir, sous)) ? readdirSync(join(dir, sous), { recursive: true, withFileTypes: true }) : []).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(dir.length + 1).replace(/\\/g, '/'));
const contenusGardes = () => readdirSync(join(dir, 'files', '.contents'));
const source = (name: string, bytes: string | Buffer) => {
  mkdirSync(join(env.root, 'recu'), { recursive: true });
  const path = join(env.root, 'recu', name);
  writeFileSync(path, bytes);
  return path;
};
const rouvrir = async () => {
  await app.call('workspace.close');
  await app.call('workspace.open', { directory: dir });
  await app.filesSealed;
};

async function reunion(): Promise<{ projectId: string; meetingId: string }> {
  await app.call('workspace.create', { directory: dir, name: 'Espace' });
  await app.filesSealed;
  const projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-12-23' })).meeting.id;
  await app.call('recordings.setNotice', { notice: NOTICE });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  return { projectId, meetingId };
}
const importerSon = (meetingId: string, bytes = wav(VOIX)) => app.call('recordings.importAudio', { meetingId, sourcePath: source('comite.wav', bytes) });
async function importerTableau(projectId: string, name = 'actions.csv') {
  const params = { target: { projectId }, sourcePath: source(name, `Titre\n${LIGNE}\n`), typeKey: 'action', settings: { mapping: ['title'] } };
  const { fingerprint } = await app.call('imports.preview', params);
  return app.call('imports.execute', { ...params, fingerprint });
}
async function capturer(meetingId: string, parts: readonly Buffer<ArrayBuffer>[]) {
  const { id } = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
  for (const [seq, chunk] of parts.entries()) await app.call('recordings.appendCapture', { captureId: id, seq, chunk });
  return id;
}
const enCours = (): string => join(dir, ...fichiers('files/recordings').find((f) => f.endsWith(PARTIAL_SUFFIX))!.split('/'));
const effacerSons = async () => {
  await app.call('recordings.setRetention', { kind: 'audio', days: 1, justification: 'Essai' });
  const { fingerprint } = await app.call('recordings.previewRetention', { kind: 'audio' });
  await app.call('recordings.applyRetention', { kind: 'audio', fingerprint });
};

describe('rien de lisible dans l’Espace de travail', () => {
  it('son importé, son du micro pendant et après l’enregistrement, tableau importé : ni contenu, ni empreinte ; tout se relit, table et colonnes d’accord', async () => {
    const { projectId, meetingId } = await reunion();
    const rec = await importerSon(meetingId);
    const batch = await importerTableau(projectId);
    const parts = morceaux(3);
    const captureId = await capturer(meetingId, parts);
    const empreintes = [sha(wav(VOIX)), batch.fileSha256!, sha(Buffer.concat(parts))];
    const muet = (attendus: number) => {
      const all = fichiers();
      expect(all.length).toBe(attendus);
      for (const f of all) {
        const bytes = readFileSync(join(dir, ...f.split('/')));
        for (const secret of [VOIX, LIGNE, ...empreintes]) expect(bytes.includes(secret), f).toBe(false);
        for (const empreinte of empreintes) expect(f).not.toContain(empreinte);
      }
    };
    muet(3); // deux contenus gardés, un son en cours
    expect(readFileSync(enCours()).toString('latin1')).toContain(STREAM_FORMAT);
    const capted = await app.call('recordings.stopCapture', { captureId });
    muet(3);
    expect(fichiers('files/recordings')).toEqual([]);

    expect(octetsDuSon(app, rec.id)).toEqual(wav(VOIX));
    expect(octetsDuSon(app, capted.id)).toEqual(Buffer.concat(parts));
    expect(Buffer.from((await app.call('recordings.audioData', { recordingId: capted.id })).data)).toEqual(Buffer.concat(parts));
    expect(octetsImportes(app, batch.id)!.toString('utf8')).toContain(LIGNE);
    for (const empreinte of empreintes) expect(knownContents(db()).cited.has(empreinte)).toBe(true);
    expect(keptContentsOf(db())!.uncited(knownContents(db()), Number.POSITIVE_INFINITY)).toEqual([]);
    expect(await app.call('backup.filesToCheck')).toEqual([]);
  });

  it('import qui échoue : son fichier ne reste pas', async () => {
    const { projectId } = await reunion();
    vi.spyOn(ImportService.prototype as unknown as { applyBatch: () => void }, 'applyBatch').mockImplementation(() => {
      expect(contenusGardes()).toHaveLength(1);
      throw new PosError('CONFLICT', 'Échec simulé du lot.');
    });
    await expect(importerTableau(projectId)).rejects.toMatchObject({ message: 'Échec simulé du lot.' });
    expect(contenusGardes()).toEqual([]);
  });
});

describe('son en cours d’enregistrement', () => {
  const store = () => {
    mkdirSync(join(env.root, 'magasin'));
    return magasin(join(env.root, 'magasin'));
  };
  async function flux(s: ReturnType<typeof store>, name: string, parts: readonly Buffer[]): Promise<string> {
    const writer = await s.captureWriter(join(env.root, 'flux', name), { failure: 'échec', maxBytes: 1e9 });
    for (const part of parts) await writer.append(part);
    await writer.finish();
    return writer.partialPath;
  }

  it('coupé à n’importe quel octet : les morceaux entiers se relisent, jamais un morceau faux', async () => {
    const s = store(), parts = morceaux(4);
    const path = await flux(s, 'a.webm', parts);
    const whole = readFileSync(path);
    const header = whole.indexOf(10) + 1;
    const ends = parts.reduce<number[]>((all, p) => [...all, all.at(-1)! + 8 + p.length + 16], [header]);
    expect(ends.at(-1)).toBe(whole.length);
    const cuts = new Set([...ends.flatMap((e) => [e - 1, e, e + 1, e + 8, e + 9]), 0, 1, header >> 1].filter((n) => n >= 0 && n <= whole.length && n !== header - 1)); // sans sa fin de ligne, l'en-tête se lit : aucun son
    for (const cut of cuts) {
      writeFileSync(path, whole.subarray(0, cut));
      const full = Math.max(0, ends.filter((e) => e <= cut).length - 1);
      const expected = Buffer.concat(parts.slice(0, full));
      expect(s.captureSize(path), `coupé à ${cut}`).toBe(expected.length);
      if (cut < header) {
        await expect(s.takeCapture(path, () => false), `coupé à ${cut}`).rejects.toMatchObject({ details: { reason: 'altered' } });
        continue;
      }
      if (full === 0 && cut > header) {
        await expect(s.takeCapture(path, () => false), `coupé à ${cut}`).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/début de ce son est abîmé/) });
        continue;
      }
      const got = await s.takeCapture(path, () => false);
      expect(got, `coupé à ${cut}`).toMatchObject({ sha256: sha(expected), size: expected.length, settled: true });
      expect(lire(s, got)).toBe(expected.toString('utf8'));
    }
  });

  it('un octet changé : seul ce morceau est perdu, longueur et numéro compris ; début ou en-tête abîmé, autre Espace de travail : refusé', async () => {
    const s = store(), parts = morceaux(4);
    const path = await flux(s, 'a.webm', parts);
    const whole = readFileSync(path);
    const header = whole.indexOf(10) + 1;
    const change = (at: number) => {
      const bad = Buffer.from(whole);
      bad[at]! ^= 1;
      writeFileSync(path, bad);
      return s.takeCapture(path, () => false);
    };
    const second = header + 8 + parts[0]!.length + 16;
    const others = sha(Buffer.concat([parts[0]!, parts[2]!, parts[3]!]));
    for (const at of [second, second + 3, second + 4, second + 7, second + 30]) expect(await change(at), `octet ${at}`).toMatchObject({ sha256: others });
    for (const at of [header, header + 3, header + 7, header + 30]) await expect(change(at), `octet ${at}`).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/début de ce son est abîmé/) });
    for (const at of [0, 5, header - 20]) await expect(change(at), `octet ${at}`).rejects.toMatchObject({ details: { reason: 'altered' } });

    const { projectId } = await reunion();
    expect(projectId).toBeTruthy();
    writeFileSync(path, whole);
    await expect(keptContentsOf(db())!.takeCapture(path, () => false)).rejects.toMatchObject({ details: { reason: 'otherKey' } });
  });

  it('Espace de travail fermé pendant le rangement : rien n’est posé, le son en cours reste', async () => {
    const s = store();
    const path = await flux(s, 'a.webm', morceaux(2));
    await expect(s.takeCapture(path, () => true)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readdirSync(join(env.root, 'magasin'), { recursive: true }).filter((f) => String(f).endsWith('.project-os'))).toEqual([]);
    expect(existsSync(path)).toBe(true);
  });

  it('disque plein pendant un morceau : refusé, puis repris au même endroit une fois la place revenue ; aucun son perdu', async () => {
    const { meetingId } = await reunion();
    const parts = morceaux(3);
    const captureId = await capturer(meetingId, parts.slice(0, 1));
    const before = readFileSync(enCours());
    // L'écrivain est déjà ouvert : c'est sa prochaine écriture qui manque de place.
    disque.plein = true;
    await expect(app.call('recordings.appendCapture', { captureId, seq: 1, chunk: parts[1]! })).rejects.toBeInstanceOf(PosError);
    expect(readFileSync(enCours())).toEqual(before);
    expect((await app.call('recordings.captures', { meetingId }))[0]).toMatchObject({ bytes: parts[0]!.length, chunks: 1 });
    disque.plein = false;
    await app.call('recordings.appendCapture', { captureId, seq: 1, chunk: parts[1]! });
    await app.call('recordings.appendCapture', { captureId, seq: 2, chunk: parts[2]! });
    const rec = await app.call('recordings.stopCapture', { captureId });
    expect(octetsDuSon(app, rec.id)).toEqual(Buffer.concat(parts));
  });

  it('disque plein à l’arrêt : dit clairement, le son reste à conserver, puis se garde en entier', async () => {
    const { meetingId } = await reunion();
    const parts = morceaux(3);
    const captureId = await capturer(meetingId, parts);
    const full = fsError(Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }), 'Lecture du son');
    vi.spyOn(keptContentsOf(db())!, 'takeCapture').mockRejectedValueOnce(full);
    await expect(app.call('recordings.stopCapture', { captureId })).rejects.toMatchObject({ code: 'STORAGE', message: expect.stringMatching(/disque de l’Espace de travail est plein.*n’est pas perdu/) });
    const kept = await app.call('recordings.recoverCapture', { captureId, keep: true });
    expect(octetsDuSon(app, kept.recordingId!)).toEqual(Buffer.concat(parts));
    expect(kept.note).toBeNull();
  });

  it('fin abîmée sur le disque : l’arrêt ne donne pas un enregistrement amputé en silence ; la reprise garde la partie lisible et le dit', async () => {
    const { meetingId } = await reunion();
    const parts = morceaux(3);
    const captureId = await capturer(meetingId, parts);
    const path = enCours(), bytes = readFileSync(path);
    bytes[bytes.length - 1]! ^= 1;
    writeFileSync(path, bytes);
    await expect(app.call('recordings.stopCapture', { captureId })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/ne se relit pas en entier/) });
    expect(contenusGardes()).toEqual([]);
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ status: 'interrupted', keepable: true });
    const kept = await app.call('recordings.recoverCapture', { captureId, keep: true });
    expect(kept).toMatchObject({ status: 'recovered', note: expect.stringMatching(/une partie du son ne se lit plus/) });
    expect((await app.call('history.list', {})).some((e) => /une partie du son ne se lit plus/.test(String((e.data as { summary?: string }).summary)))).toBe(true);
    expect(octetsDuSon(app, kept.recordingId!)).toEqual(Buffer.concat(parts.slice(0, 2)));
    expect(fichiers('files/recordings')).toEqual([]);
  });

  it('morceau du milieu abîmé : la reprise garde tout le reste ; premier morceau abîmé : refusée, et rien n’est effacé', async () => {
    const { meetingId } = await reunion();
    const parts = morceaux(5);
    const captureId = await capturer(meetingId, parts);
    await app.call('workspace.close');
    const path = enCours(), whole = readFileSync(path), first = whole.indexOf(10) + 1;
    const spoil = (at: number) => writeFileSync(path, Buffer.concat([whole.subarray(0, at), Buffer.from([whole[at]! ^ 1]), whole.subarray(at + 1)]));
    spoil(first + 20);
    await app.call('workspace.open', { directory: dir });
    await expect(app.call('recordings.recoverCapture', { captureId, keep: true })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Rien n’est effacé/) });
    expect(existsSync(path)).toBe(true);
    expect(contenusGardes()).toEqual([]);
    spoil(first + 8 + parts[0]!.length + 16 + 20);
    const kept = await app.call('recordings.recoverCapture', { captureId, keep: true });
    expect(octetsDuSon(app, kept.recordingId!)).toEqual(Buffer.concat([parts[0]!, ...parts.slice(2)]));
    expect(kept.note).toMatch(/une partie du son ne se lit plus/);
  });

  it('en-tête abîmé : la reprise dit que le son ne se lit plus, et n’efface rien d’elle-même', async () => {
    const { meetingId } = await reunion();
    const captureId = await capturer(meetingId, morceaux(2));
    await app.call('workspace.close');
    const path = enCours();
    writeFileSync(path, Buffer.concat([Buffer.from('????'), readFileSync(path).subarray(4)]));
    await app.call('workspace.open', { directory: dir });
    await expect(app.call('recordings.recoverCapture', { captureId, keep: true })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/ne se lit plus sur le disque/) });
    expect(existsSync(path)).toBe(true);
    expect((await app.call('recordings.recoverCapture', { captureId, keep: false })).status).toBe('discarded');
    expect(existsSync(path)).toBe(false);
  });
});

describe('Espace de travail d’une version d’avant, sauvegardes', () => {
  /** Remet le fichier d'un import en clair, à sa place d'avant. */
  function importEnClair(batchId: string): void {
    const row = db().get<{ rel: string; sha: string }>('SELECT stored_path AS rel, file_sha256 AS sha FROM import_batches WHERE id = ?', batchId)!;
    const bytes = octetsImportes(app, batchId)!;
    keptContentsOf(db())!.remove(row.sha);
    mkdirSync(dirname(join(dir, row.rel)), { recursive: true });
    writeFileSync(join(dir, row.rel), bytes, { mode: 0o444 });
  }

  it('sons et tableaux en clair : chiffrés après l’ouverture ; un son en cours en clair se garde ou part ; sauvegarde sous les mêmes noms, restaurée puis chiffrée', { timeout: 60_000 }, async () => {
    const { projectId, meetingId } = await reunion();
    const rec = await importerSon(meetingId);
    const batch = await importerTableau(projectId);
    sonEnClair(app, rec.id);
    importEnClair(batch.id);
    const avant = stationContents(db());
    expect(avant.map((c) => c.rel).sort()).toEqual(fichiers().sort());
    const parts = morceaux(2);
    const captureId = await capturer(meetingId, parts);
    await app.call('workspace.close');
    writeFileSync(enCours(), Buffer.concat(parts));

    await app.call('workspace.open', { directory: dir });
    await app.filesSealed;
    expect(fichiers().filter((f) => !f.startsWith('files/.contents/'))).toEqual([expect.stringMatching(/\.project-os-partial$/)]);
    expect(octetsDuSon(app, rec.id)).toEqual(wav(VOIX));
    expect(octetsImportes(app, batch.id)!.toString('utf8')).toContain(LIGNE);
    const kept = await app.call('recordings.recoverCapture', { captureId, keep: true });
    expect(octetsDuSon(app, kept.recordingId!)).toEqual(Buffer.concat(parts));
    expect(fichiers().filter((f) => !f.startsWith('files/.contents/'))).toEqual([]);

    const cites = stationContents(db());
    expect(cites).toEqual(expect.arrayContaining(avant));
    const copie = join(env.root, 'copie.posbackup'), password = randomUUID();
    await app.call('backup.create', { destination: copie, password });
    await app.call('workspace.close');
    const origine = dir;
    dir = join(env.workspacesDir, 'restaure');
    await app.call('backup.restore', { path: copie, directory: dir, password });
    // Une sauvegarde garde la même forme : chaque fichier sous le nom que la base lui donne, une seule fois.
    expect(fichiers().sort()).toEqual(cites.map((c) => c.rel).sort());
    await app.call('workspace.open', { directory: dir });
    await app.filesSealed;
    expect(fichiers().filter((f) => !f.startsWith('files/.contents/'))).toEqual([]);
    for (const id of [rec.id, kept.recordingId!]) expect(sha(octetsDuSon(app, id)!)).toBe(db().get<{ h: string }>('SELECT sha256 AS h FROM recordings WHERE id = ?', id)!.h);
    expect(octetsImportes(app, batch.id)!.toString('utf8')).toContain(LIGNE);
    dir = origine;
  });

  it('capture gardée dans une version d’avant : la note de son interruption ne passe pas pour une perte', async () => {
    const { meetingId } = await reunion();
    const captureId = await capturer(meetingId, morceaux(2));
    await rouvrir();
    await app.call('recordings.recoverCapture', { captureId, keep: true });
    const note = async () => (await app.call('recordings.meeting', { meetingId })).captures.find((c) => c.id === captureId)!.note;
    expect(await note()).toBeNull();
    app.requireSession().tx(() => {
      db().run('UPDATE recording_captures SET note = ? WHERE id = ?', 'capture interrompue (fermeture ou arrêt brutal) ; partie synchronisée conservée sur le disque', captureId);
      for (const when of ['added', 'changed', 'removed']) db().exec(`DROP TRIGGER recordings_content_${when}`);
      recordingsMigrations.find((m) => m.id === 'recordings.0015_contents')!.up(db());
    });
    expect(await note()).toBeNull();
  });

  it('son abîmé : lecture refusée, montré dans les fichiers à vérifier, remplacé par une copie identique', async () => {
    const { meetingId } = await reunion();
    const rec = await importerSon(meetingId);
    const path = sonSurDisque(app, rec.id), bytes = readFileSync(path);
    bytes[bytes.length - 1]! ^= 1;
    overwriteFile(path, bytes);
    await expect(app.call('recordings.audioData', { recordingId: rec.id })).rejects.toBeInstanceOf(PosError);
    await rouvrir();
    await app.call('backup.verifyFiles');
    const [problem] = await app.call('backup.filesToCheck');
    expect(problem).toMatchObject({ path: expect.stringContaining(rec.id) });
    await app.call('backup.replaceDamagedFile', { path: problem!.path, from: 'file', source: source('copie.wav', wav(VOIX)) });
    expect(octetsDuSon(app, rec.id)).toEqual(wav(VOIX));
    expect(fichiers('files/recordings')).toEqual([]);
    expect(await app.call('backup.filesToCheck')).toEqual([]);
  });
});

describe('effacement', () => {
  it('le même son dans deux réunions : effacé de l’une, il sert encore à l’autre et le Journal le dit ; effacé des deux, il part', async () => {
    const { projectId, meetingId } = await reunion();
    const first = await importerSon(meetingId);
    now = new Date('2026-12-24T09:00:00Z');
    const other = (await app.call('meetings.schedule', { projectId, title: 'Autre comité', date: '2026-12-24' })).meeting.id;
    await app.call('recordings.recordConsent', { meetingId: other, decision: 'granted', participantsInformed: true });
    const second = await importerSon(other);
    expect(contenusGardes()).toHaveLength(1);
    const purges = async () => (await app.call('history.list', { limit: 200 })).filter((e) => e.action === 'purged').map((e) => (e.data as { summary: string }).summary);

    now = new Date('2026-12-24T12:00:00Z');
    await effacerSons();
    const [a, b] = await Promise.all([first, second].map(async (r) => (await app.call('recordings.list', {})).find((x) => x.id === r.id)!));
    expect([a!.audioDeletedAt === null, b!.audioDeletedAt === null]).toEqual([false, true]);
    expect(octetsDuSon(app, second.id)).toEqual(wav(VOIX));
    expect(await purges()).toEqual([expect.stringMatching(/sert encore ailleurs dans l’Espace de travail et y reste/)]);

    now = new Date('2026-12-26T12:00:00Z');
    await effacerSons();
    expect(contenusGardes()).toEqual([]);
    expect(await purges()).toContainEqual(expect.stringMatching(/Fichier audio supprimé du poste/));
  });

  it('projet effacé pour de bon : ses sons et ses fichiers importés partent, un son en cours aussi ; ceux d’un autre projet restent', async () => {
    const { projectId, meetingId } = await reunion();
    await importerSon(meetingId);
    await importerTableau(projectId);
    await capturer(meetingId, morceaux(2));
    await rouvrir();
    const other = (await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' })).id;
    const batch = await importerTableau(other);
    expect(contenusGardes()).toHaveLength(2); // le même tableau dans les deux projets
    const { project } = await app.call('projects.get', { id: projectId });
    await app.call('projects.delete', { id: projectId, rev: project.rev });
    await app.call('trash.purgeProject', { projectId, confirmName: 'Projet' });
    expect(contenusGardes()).toHaveLength(1);
    expect(octetsImportes(app, batch.id)!.toString('utf8')).toContain(LIGNE);
    expect(fichiers('files/recordings')).toEqual([]);
  });
});

it('la clé des sons en cours est celle du magasin, qui ne change pas avec le mot de passe', async () => {
  const { meetingId } = await reunion();
  const parts = morceaux(2);
  const captureId = await capturer(meetingId, parts);
  await app.call('workspace.close');
  await app.call('workspace.open', { directory: dir });
  const before = contentsKeyOf(db())!.keyId;
  const password = randomBytes(12).toString('hex');
  await app.call('workspace.setPassword', { password });
  await app.call('workspace.close');
  await app.call('workspace.open', { directory: dir, password });
  expect(contentsKeyOf(db())!.keyId).toBe(before);
  const kept = await app.call('recordings.recoverCapture', { captureId, keep: true });
  expect(octetsDuSon(app, kept.recordingId!)).toEqual(Buffer.concat(parts));
});
