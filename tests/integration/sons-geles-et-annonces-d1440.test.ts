/**
 * D-1440 : un projet gelé, clôturé ou en cours, garde ses sons, ses transcriptions et sa corbeille. D-1441 : l'effacement automatique d'un son est
 * annoncé à l'écran une semaine avant, et une date d'ordinateur fausse n'efface rien. Sur l'API réelle, horloge avancée.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { testEnv, type TestEnv } from '../helpers/backend';
import { octetsDuSon } from '../helpers/magasin';

const DAY = 86_400_000;
const PASSWORD = 'essai-chiffrement';
const VTT = join(__dirname, '..', 'fixtures', 'mandat-r1-sources', 'copil-partenaire.vtt');

let env: TestEnv;
let app: BackendApp;
let dir: string;
let now: number;
let projectId: string;
let meetingId: string;
let soundId: string;
let textId: string;

const later = (days: number) => {
  now += days * DAY;
};
const reopen = async (directory = dir) => {
  await app.call('workspace.close');
  await app.call('workspace.open', { directory, password: PASSWORD });
};
const left = async () => {
  const all = await app.call('recordings.list', {});
  const text = all.find((r) => r.id === textId)!.transcripts[0]!;
  return { sound: octetsDuSon(app, soundId) !== null, text: text.deletedAt === null && (await app.call('recordings.transcript', { id: text.id })).text !== '' };
};
const shown = () => app.call('recordings.retentionNoticeShown');
const both = { sound: true, text: true };
const none = { sound: false, text: false };

beforeEach(async () => {
  env = testEnv();
  now = Date.parse('2026-12-17T09:00:00Z');
  app = env.makeApp({ clock: () => new Date(now), secrets: new MemorySecretStore() });
  dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'WS', password: PASSWORD, rememberOnStation: true });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2026-12-17' })).meeting.id;
  await app.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  await app.call('recordings.setupRetention', { days: 30, justification: 'Le temps du compte rendu', auto: true });
  ({ soundId, textId } = await addBoth());
});
afterEach(() => env.cleanup());

async function addBoth() {
  mkdirSync(join(env.workspacesDir, 'sources'), { recursive: true });
  const audio = join(env.workspacesDir, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  const sound = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
  const text = await app.call('recordings.importTranscript', { meetingId, sourcePath: VTT, platform: 'Teams', authorizedBy: 'Marie Martin (hôte)', authorizedOn: '2026-12-17' });
  return { soundId: sound.id, textId: text.id };
}

describe('projet gelé (D-1440)', () => {
  it('un projet en cours se gèle : ses sons et ses textes restent, seuls ou à la main ; dégelé, l’annonce recommence', async () => {
    const state = await app.call('retention.hold', { projectId, reason: 'Contentieux en cours' });
    expect(state.projects).toEqual([expect.objectContaining({ id: projectId, status: 'active', closedOn: null, block: 'held' })]);
    // Le projet reste utilisable.
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Suite' });

    later(200);
    await reopen();
    expect(await app.call('recordings.retentionNotice')).toBeNull();
    expect(await shown()).toBeNull();
    later(200);
    await reopen();
    expect(await left()).toEqual(both);
    const [listed] = (await app.call('recordings.list', {})).filter((r) => r.id === soundId);
    expect(listed!.audioRetention).toMatchObject({ held: true });
    for (const kind of ['audio', 'transcript'] as const) {
      const preview = await app.call('recordings.previewRetention', { kind });
      expect(preview).toMatchObject({ candidates: [], held: 1 });
      expect((await app.call('recordings.applyRetention', { kind, fingerprint: preview.fingerprint })).deleted).toBe(0);
    }
    expect(await left()).toEqual(both);

    await app.call('retention.release', { projectId });
    await reopen();
    expect(await left()).toEqual(both);
    expect(await shown()).toMatchObject({ sounds: 1, transcripts: 1, meetings: 1 });
    later(7);
    await reopen();
    expect(await left()).toEqual(none);
  });

  it('projet clôturé puis gelé après l’annonce : rien ne part', async () => {
    later(31);
    expect(await shown()).not.toBeNull();
    const cur = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.close', { id: projectId, rev: cur.rev, kind: 'approved', comment: 'Terminé' });
    await app.call('retention.hold', { projectId, reason: 'Contentieux' });
    later(30);
    await reopen();
    expect(await left()).toEqual(both);
  });

  it('la corbeille d’un projet gelé ne se vide pas', async () => {
    const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Retirée' });
    await app.call('items.delete', { id: item.id, rev: item.rev });
    await app.call('retention.hold', { projectId, reason: 'Contentieux' });
    await expect(app.call('trash.empty', { projectId })).rejects.toThrow(/gelé \(motif : Contentieux\).*Rien n’a été effacé/);
    await expect(app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: item.id }] })).rejects.toThrow(/gelé/);
    await app.call('retention.release', { projectId });
    expect((await app.call('trash.empty', { projectId })).purged.length).toBe(1);
  });
});

describe('annonce avant l’effacement (D-1441)', () => {
  const file = () => join(app.opts.settingsDir, 'recordings', 'annonces.json');

  it('sans annonce montrée, rien ne part, même longtemps après', async () => {
    for (const days of [31, 40, 400]) {
      later(days);
      await reopen();
      expect(await left()).toEqual(both);
    }
    expect(await app.call('recordings.retentionNotice')).toMatchObject({ sounds: 1, transcripts: 1 });
    // Lire l'annonce ne la note pas.
    expect(existsSync(file())).toBe(false);
  });

  it('annoncée une semaine avant l’échéance, une seule fois, tracée ; effacée à l’échéance', async () => {
    later(20);
    expect(await app.call('recordings.retentionNotice')).toBeNull();
    later(3);
    expect(await shown()).toEqual({ sounds: 1, transcripts: 1, meetings: 1, eraseOn: '2027-01-16' });
    expect(await app.call('recordings.retentionNotice')).toBeNull();
    const said = (await app.call('history.list', { limit: 5 })).find((e) => e.action === 'auto_announced')!;
    expect((said.data as { summary: string }).summary).toBe('Effacement automatique annoncé à l’écran : 1 son et 1 transcription, à partir du 16/01/2027');
    // Le dossier de l'espace n'est pas écrit en clair dans les réglages.
    expect(readFileSync(file(), 'utf8')).not.toContain(dir);
    later(6);
    await reopen();
    expect(await left()).toEqual(both);
    later(2);
    await reopen();
    expect(await left()).toEqual(none);
    expect(readFileSync(file(), 'utf8')).not.toContain(soundId);
  });

  it('date avancée d’un an par erreur : rien ne part, et l’annonce faite sous cette date ne compte plus une fois corrigée', async () => {
    later(365);
    await reopen();
    expect(await left()).toEqual(both);
    expect(await shown()).not.toBeNull();
    later(-365);
    await reopen();
    expect(await left()).toEqual(both);
    // La vraie échéance : annoncée de nouveau, avec son délai entier.
    later(31);
    await reopen();
    expect(await left()).toEqual(both);
    expect(await shown()).toMatchObject({ sounds: 1, transcripts: 1 });
    later(6);
    await reopen();
    expect(await left()).toEqual(both);
    later(1);
    await reopen();
    expect(await left()).toEqual(none);
  });

  it('enregistré pendant que la date retardait de dix ans : la durée part de la réunion, pas de cette date', async () => {
    later(-3650);
    const { soundId: late, textId: lateText } = await addBothAgain();
    later(3650);
    const all = await app.call('recordings.list', {});
    const due = new Date(Date.parse('2026-12-17T09:00:00Z') + 30 * DAY).toISOString();
    expect(all.find((r) => r.id === late)!.audioRetention!.dueAt).toBe(due);
    expect(all.find((r) => r.id === lateText)!.transcripts[0]!.retention!.dueAt).toBe(due);
    expect((await app.call('recordings.previewRetention', { kind: 'audio' })).candidates).toEqual([]);
  });

  it('copie de l’espace apportée ailleurs : tout y est annoncé de nouveau', async () => {
    later(31);
    expect(await shown()).not.toBeNull();
    await app.call('workspace.close');
    const copy = join(env.workspacesDir, 'copie');
    cpSync(dir, copy, { recursive: true });
    later(30);
    await app.call('workspace.open', { directory: copy, password: PASSWORD });
    expect(await left()).toEqual(both);
    expect(await app.call('recordings.retentionNotice')).toMatchObject({ sounds: 1, transcripts: 1 });
    await reopen();
    expect(await left()).toEqual(none);
  });

  it('fichier des annonces illisible : annoncé de nouveau, jamais effacé', async () => {
    later(31);
    expect(await shown()).not.toBeNull();
    writeFileSync(file(), '{"version":1,"workspaces":{"x":{"y":"hier"}}}');
    later(30);
    await reopen();
    expect(await left()).toEqual(both);
    expect(await app.call('recordings.retentionNotice')).not.toBeNull();
  });
});

async function addBothAgain() {
  const audio = join(env.workspacesDir, 'sources', 'autre.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 9)]));
  const text = join(env.workspacesDir, 'sources', 'autre.vtt');
  writeFileSync(text, readFileSync(VTT, 'utf8').replace(/Bonjour/g, 'Bonsoir') + '\n\n00:50:00.000 --> 00:50:02.000\nUne phrase de plus.\n');
  const sound = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
  const t = await app.call('recordings.importTranscript', { meetingId, sourcePath: text, platform: 'Teams', authorizedBy: 'Marie Martin (hôte)', authorizedOn: '2016-12-17' });
  return { soundId: sound.id, textId: t.id };
}
