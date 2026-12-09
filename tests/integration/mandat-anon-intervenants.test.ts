/**
 * Mandat D-288, tranche anon-intervenants (CH-360) — par les appels publics (BackendApp réel, données fictives) :
 * Claire importe le VTT d'un COPIL d'un partenaire (« Paul Durand » parle, il n'est ni un compte ni un participant), génère
 * un brouillon « texte parlé », publie le compte rendu, puis exporte les données **anonymisées** : « Paul Durand »
 * n'apparaît nulle part (transcription, brouillon, version publiée) ; il prend un seul pseudonyme, le même partout.
 * Une participante déjà relevée (« Marie Martin », qui parle aussi) garde le sien. Un intervenant vide ou absent ne crée rien.
 */
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';

const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };
const FIX = join(__dirname, '..', 'fixtures', 'mandat-r1-sources');
const PSEUDO = /^Personne \d+$/;

interface Dump {
  name: string;
  columns: string[];
  rows: Record<string, unknown>[];
}

let root: string;
let app: BackendApp;
let wsDir: string;
let meetingId: string;
let vtt: string;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (m: string, p?: unknown) => (app.call as unknown as (m: string, p?: unknown) => Promise<any>)(m, p);

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-anon-intervenants-'));
  app = new BackendApp({
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'ws'),
    defaultUserName: 'Claire',
    clock: () => new Date('2026-12-08T10:00:00Z'),
    secrets: new MemorySecretStore(),
    codeRequirement: 'off',
  });
  wsDir = join(root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  const projectId = (await app.call('projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'COPIL du partenaire', date: '2026-12-08' })).meeting.id;
  mkdirSync(join(root, 'sources'));
  vtt = join(root, 'sources', 'copil-partenaire.vtt');
  copyFileSync(join(FIX, 'copil-partenaire.vtt'), vtt);
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

/** Le geste de Claire : VTT importé, brouillon « texte parlé » aux deux points repérés, compte rendu publié. */
async function copil(): Promise<void> {
  await app.call('meetings.addParticipant', { meetingId, name: 'Marie Martin', attendance: 'present' });
  await app.call('recordings.setNotice', { notice: NOTICE });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const a = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Accueil' });
  const b = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Budget' });
  const rec = await call('recordings.importTranscript', { meetingId, sourcePath: vtt, platform: 'Teams', authorizedBy: 'Marie Martin (hôte)', authorizedOn: '2026-12-08' });
  await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription', recordingId: rec.id });
  await app.call('meetings.setSpokenMark', { meetingId, agendaId: a.id, recordingId: rec.id, startMs: 0 });
  await app.call('meetings.setSpokenMark', { meetingId, agendaId: b.id, recordingId: rec.id, startMs: 5000 });
  const draft = await app.call('meetings.generateMinutes', { meetingId });
  expect(draft.sections.find((s) => s.key === 'faits')!.body).toContain('Paul Durand : Le budget révisé est prêt.');
  await app.call('meetings.publishMinutes', { meetingId });
  // Un nouveau brouillon (après publication) garde lui aussi le texte parlé.
  await app.call('meetings.generateMinutes', { meetingId });
}

async function exported(anonymize: boolean, n = 1): Promise<{ raw: string; table: (name: string) => Dump }> {
  const dest = join(root, `export-${anonymize ? 'anonyme' : 'clair'}-${n}.json`);
  await app.call('backup.exportData', { destination: dest, plain: true, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
  const raw = readFileSync(dest, 'utf8');
  const doc = JSON.parse(raw) as { tables: Dump[] };
  return {
    raw,
    table: (name) => {
      const t = doc.tables.find((x) => x.name === name);
      if (!t) throw new Error(`table absente de l’export : ${name}`);
      return t;
    },
  };
}

const speakers = (t: Dump): string[] =>
  t.rows.flatMap((r) => (JSON.parse(r.segments as string) as { speaker?: string }[]).map((s) => s.speaker).filter((s): s is string => typeof s === 'string'));
/** Noms écrits devant « : » dans le texte parlé d'une section « Faits ». */
const spokenNames = (t: Dump): string[] =>
  t.rows.flatMap((r) => {
    const sections = (typeof r.sections === 'string' ? JSON.parse(r.sections) : r.sections) as { key: string; body: string }[];
    const faits = sections.find((s) => s.key === 'faits')?.body ?? '';
    return [...faits.matchAll(/^ {6}([^:\n]+) : /gm)].map((m) => m[1]!);
  });

describe('Export anonymisé — intervenants d’une transcription importée', () => {
  it('« Paul Durand » (ni compte ni participant) n’apparaît nulle part : même pseudonyme dans la transcription, le brouillon et la version publiée', async () => {
    await copil();
    // Témoin : l'export en clair porte bien le nom dans les trois positions.
    const clear = await exported(false);
    expect(speakers(clear.table('recording_transcripts'))).toContain('Paul Durand');
    expect(spokenNames(clear.table('meeting_minutes_drafts'))).toContain('Paul Durand');
    expect(spokenNames(clear.table('meeting_minutes'))).toContain('Paul Durand');

    const anon = await exported(true);
    expect(anon.raw).not.toContain('Paul Durand');
    expect(anon.raw).not.toContain('Paul');
    expect(anon.raw).not.toContain('Durand');
    const inTranscript = speakers(anon.table('recording_transcripts'));
    const inDraft = spokenNames(anon.table('meeting_minutes_drafts'));
    const inPublished = spokenNames(anon.table('meeting_minutes'));
    for (const list of [inTranscript, inDraft, inPublished]) for (const s of list) expect(s).toMatch(PSEUDO);
    // Ordre du VTT : Marie Martin, Paul Durand, Paul Durand.
    const paul = inTranscript[1]!;
    expect(inTranscript[2]).toBe(paul);
    expect(inDraft).toContain(paul);
    expect(inPublished).toContain(paul);
    // Marie Martin (participante, donc déjà relevée) : un autre pseudonyme, le même que dans la liste des participants.
    const marie = anon.table('meeting_participants').rows[0]!.name as string;
    expect(marie).toMatch(PSEUDO);
    expect(marie).not.toBe(paul);
    expect(inTranscript[0]).toBe(marie);
    expect(inDraft).toContain(marie);
    expect(inPublished).toContain(marie);
    expect(anon.raw).not.toContain('Marie Martin');
  });

  it('un intervenant vide ou absent ne crée rien ; un nom déjà relevé garde son remplacement', async () => {
    await copil();
    const before = await exported(true, 1);
    const count = (raw: string) => new Set(raw.match(/Personne \d+/g) ?? []).size;
    const marie = before.table('meeting_participants').rows[0]!.name as string;
    const paul = speakers(before.table('recording_transcripts'))[1]!;
    // Passages ajoutés sans intervenant, avec un intervenant vide ou fait de blancs : aucun pseudonyme nouveau.
    const db = app.requireSession().db;
    const row = db.get<{ id: string; segments: string }>('SELECT id, segments FROM recording_transcripts')!;
    const segs = JSON.parse(row.segments) as Record<string, unknown>[];
    segs.push({ ...segs[0], speaker: '' }, { ...segs[0], speaker: '   ' }, { ...segs[0], speaker: null }, { ...segs[0], speaker: undefined });
    db.run('UPDATE recording_transcripts SET segments = ? WHERE id = ?', JSON.stringify(segs), row.id);
    const after = await exported(true, 2);
    expect(count(after.raw)).toBe(count(before.raw));
    expect(after.table('meeting_participants').rows[0]!.name).toBe(marie);
    expect(speakers(after.table('recording_transcripts')).slice(0, 3)).toEqual([marie, paul, paul]);
    expect(after.raw).not.toContain('Paul Durand');
  });

  it('JSON de passages illisible : l’export anonymisé ne tombe pas', async () => {
    await copil();
    const db = app.requireSession().db;
    db.run("UPDATE recording_transcripts SET segments = '{pas du JSON'");
    const anon = await exported(true);
    expect(anon.table('recording_transcripts').rows.length).toBeGreaterThan(0);
  });
});
