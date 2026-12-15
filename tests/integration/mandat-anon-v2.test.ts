/**
 * Mandat D-288, tranche anon-v2 (CH-362 ; UC-03, UC-32) — par les appels publics (BackendApp réel, horloge fixée, données fictives).
 *
 * Étape 1 (suite P1 d'anon-intervenants) : Claire importe le VTT d'un COPIL (« Paul Durand » parle, il n'est ni un compte ni un
 * participant), génère et publie le compte rendu « texte parlé » ; la règle de conservation efface ensuite la transcription. Les
 * intervenants gardés avec le compte rendu (`speakers` du brouillon et des versions publiées) font que l'export anonymisé ne
 * laisse « Paul Durand » nulle part : brouillon (`sections`, `generated_sections`), versions publiées. Régénération : union.
 *
 * Étape 2 (suite de j4a et j4b) : Marie Martin tient « Responsable du budget » (rôles du projet), une absence datée nomme Luc Petit
 * comme délégataire, et un visa garde « par délégation de Marie Martin » (`given_as`) : aucun de ces noms ne sort en clair ; les
 * libellés des rôles restent.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { visaStandingOf } from '../../src/core/domain/obligations';
import { phasesMethod } from '../../src/core/methods/builtin';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };
const PSEUDO = /^Personne \d+$/;

const VTT_COPIL = `WEBVTT

1
00:00:00.000 --> 00:00:04.500
<v Marie Martin>Bonjour à tous, nous ouvrons le COPIL du partenaire.</v>

2
00:00:05.000 --> 00:00:09.000
<v Paul Durand>Le budget révisé est prêt.</v>

3
00:00:09.500 --> 00:00:13.000
<v Paul Durand>Je l’enverrai avant vendredi.</v>
`;

/** Seconde transcription : une autre intervenante, des libellés (« Speaker 2 », « 1 ») et un passage sans intervenant. */
const VTT_SUITE = `WEBVTT

1
00:00:00.000 --> 00:00:04.000
<v Zoé Roux>Je reprends le point du budget.</v>

2
00:00:05.000 --> 00:00:08.000
<v Speaker 2>Question de la salle.</v>

3
00:00:08.500 --> 00:00:10.000
<v 1>Réponse courte.</v>

4
00:00:10.500 --> 00:00:12.000
Passage sans intervenant.
`;

interface Dump {
  name: string;
  columns: string[];
  rows: Record<string, unknown>[];
}

const clock = { at: 0 };
const jour = (d: number, m = 12, y = 2026, h = 10) => new Date(y, m - 1, d, h, 0, 0).getTime();
let env: TestEnv;
let app: BackendApp;
let n = 0;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (m: string, params?: unknown) => (app.call as unknown as (m: string, p?: unknown) => Promise<any>)(m, params);

beforeEach(async () => {
  env = testEnv();
  clock.at = jour(5);
  app = env.makeApp({ clock: () => new Date(clock.at), defaultUserName: 'Claire' });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Partenariat' });
});
afterEach(() => env.cleanup());

async function exported(anonymize: boolean): Promise<{ raw: string; table: (name: string) => Dump; summaries: string[] }> {
  const dest = join(env.root, `export-${anonymize ? 'anonyme' : 'clair'}-${++n}.json`);
  await app.call('backup.exportData', { destination: dest, plain: true, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
  const raw = readFileSync(dest, 'utf8');
  const doc = JSON.parse(raw) as { tables: Dump[]; events: { data?: { summary?: string } | null }[] };
  return {
    raw,
    summaries: doc.events.map((e) => e.data?.summary ?? ''),
    table: (name) => {
      const t = doc.tables.find((x) => x.name === name);
      if (!t) throw new Error(`table absente de l’export : ${name}`);
      return t;
    },
  };
}

const vttFile = (name: string, text: string): string => {
  const path = join(env.root, name);
  writeFileSync(path, text, 'utf8');
  return path;
};
/** Intervenants gardés avec le compte rendu (colonne `speakers`), ligne par ligne. */
const kept = (t: Dump): unknown[] => t.rows.map((r) => (r.speakers == null ? null : JSON.parse(r.speakers as string)));
const faits = (r: Record<string, unknown>, column = 'sections'): string =>
  ((JSON.parse(r[column] as string) as { key: string; body: string }[]).find((s) => s.key === 'faits')?.body ?? '');

/** Réunion avec deux points et Marie Martin participante ; rend l'identifiant de la réunion et des points. */
async function reunion(): Promise<{ meetingId: string; a: string; b: string }> {
  const projectId = (await app.call('projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' })).id;
  const meetingId = (await app.call('meetings.schedule', { projectId, title: 'COPIL du partenaire', date: '2026-12-05' })).meeting.id;
  await app.call('meetings.addParticipant', { meetingId, name: 'Marie Martin', attendance: 'present' });
  await app.call('recordings.setNotice', { notice: NOTICE });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const a = (await app.call('meetings.addAgendaPoint', { meetingId, title: 'Accueil' })).id;
  const b = (await app.call('meetings.addAgendaPoint', { meetingId, title: 'Budget' })).id;
  return { meetingId, a, b };
}

/** Importe un VTT et le retient pour le texte parlé, avec les repères des deux points. */
async function importer(m: { meetingId: string; a: string; b: string }, file: string): Promise<string> {
  const rec = await call('recordings.importTranscript', { meetingId: m.meetingId, sourcePath: file, platform: 'Teams', authorizedBy: 'Direction de projet', authorizedOn: '2026-12-05' });
  await app.call('meetings.setMinutesMode', { meetingId: m.meetingId, mode: 'transcription', recordingId: rec.id });
  await app.call('meetings.setSpokenMark', { meetingId: m.meetingId, agendaId: m.a, recordingId: rec.id, startMs: 0 });
  await app.call('meetings.setSpokenMark', { meetingId: m.meetingId, agendaId: m.b, recordingId: rec.id, startMs: 5000 });
  return rec.id;
}

/** La conservation des transcriptions (règle d'un jour, appliquée trois jours plus tard) efface les passages. */
async function conservation(): Promise<void> {
  await app.call('recordings.setRetention', { kind: 'transcript', days: 1, justification: 'Transcription utile jusqu’au compte rendu' });
  clock.at += 3 * 86_400_000;
  const preview = await app.call('recordings.previewRetention', { kind: 'transcript' });
  expect(preview.candidates.length).toBeGreaterThan(0);
  await app.call('recordings.applyRetention', { kind: 'transcript', fingerprint: preview.fingerprint });
}

describe('anon-v2, étape 1 — intervenants gardés avec le compte rendu', () => {
  it('transcription conservée puis export : « Paul Durand » absent du brouillon, de sa base et des versions publiées', async () => {
    const m = await reunion();
    await importer(m, vttFile('copil.vtt', VTT_COPIL));
    const draft = await app.call('meetings.generateMinutes', { meetingId: m.meetingId });
    expect(draft.sections.find((s) => s.key === 'faits')!.body).toContain('Paul Durand : Le budget révisé est prêt.');
    await app.call('meetings.publishMinutes', { meetingId: m.meetingId });
    await app.call('meetings.generateMinutes', { meetingId: m.meetingId });
    await conservation();

    // Témoin : la transcription est vide, le nom reste écrit dans les trois positions du compte rendu.
    const clear = await exported(false);
    for (const r of clear.table('recording_transcripts').rows) expect(r.segments).toBe('[]');
    const d = clear.table('meeting_minutes_drafts').rows[0]!;
    expect(faits(d)).toContain('Paul Durand : ');
    expect(faits(d, 'generated_sections')).toContain('Paul Durand : ');
    expect(faits(clear.table('meeting_minutes').rows[0]!)).toContain('Paul Durand : ');
    // Forme gardée : la liste des intervenants distincts, dans l'ordre des passages, avec le brouillon et la version publiée.
    const SPEAKERS = [{ speaker: 'Marie Martin' }, { speaker: 'Paul Durand' }];
    expect(kept(clear.table('meeting_minutes_drafts'))).toEqual([SPEAKERS]);
    expect(kept(clear.table('meeting_minutes'))).toEqual([SPEAKERS]);

    const anon = await exported(true);
    for (const mot of ['Paul Durand', 'Paul', 'Durand', 'Marie Martin']) expect(anon.raw).not.toContain(mot);
    // Même correspondance partout : le pseudonyme de la colonne est celui du texte.
    const [marie, paul] = (kept(anon.table('meeting_minutes_drafts'))[0] as { speaker: string }[]).map((x) => x.speaker);
    expect(marie).toMatch(PSEUDO);
    expect(paul).toMatch(PSEUDO);
    expect(paul).not.toBe(marie);
    expect(marie).toBe(anon.table('meeting_participants').rows[0]!.name);
    const ad = anon.table('meeting_minutes_drafts').rows[0]!;
    expect(faits(ad)).toContain(`${paul} : Le budget révisé est prêt.`);
    expect(faits(ad, 'generated_sections')).toContain(`${paul} : Le budget révisé est prêt.`);
    expect(faits(anon.table('meeting_minutes').rows[0]!)).toContain(`${paul} : Le budget révisé est prêt.`);
    expect(kept(anon.table('meeting_minutes'))).toEqual([[{ speaker: marie }, { speaker: paul }]]);
  });

  it('régénération après une seconde importation : union des intervenants ; une correction qui garde « Paul Durand » reste couverte', async () => {
    const m = await reunion();
    await importer(m, vttFile('copil.vtt', VTT_COPIL));
    const first = await app.call('meetings.generateMinutes', { meetingId: m.meetingId });
    // Claire recopie à la main une phrase de Paul dans les notes (section corrigée, gardée par la régénération).
    const notes = first.sections.find((s) => s.key !== 'faits' && !s.key.startsWith('_'))!;
    await app.call('meetings.saveMinutesDraft', { meetingId: m.meetingId, rev: first.rev, sections: [{ key: notes.key, body: `${notes.body}\nPaul Durand enverra le budget révisé.`.trim() }] });
    await importer(m, vttFile('suite.vtt', VTT_SUITE));
    const second = await app.call('meetings.generateMinutes', { meetingId: m.meetingId });
    expect(second.sections.find((s) => s.key === 'faits')!.body).not.toContain('Paul Durand');
    expect(second.sections.find((s) => s.key === notes.key)!.body).toContain('Paul Durand enverra');
    await conservation();

    const clear = await exported(false);
    // Union, dans l'ordre d'apparition : les intervenants de la première génération, puis les nouveaux ; ni vide ni doublon.
    // Les libellés (« Speaker 2 », « 1 ») sont gardés dans la liste, mais l'export ne les relève pas (garde `speakerLabel`).
    expect(kept(clear.table('meeting_minutes_drafts'))).toEqual([[{ speaker: 'Marie Martin' }, { speaker: 'Paul Durand' }, { speaker: 'Zoé Roux' }, { speaker: 'Speaker 2' }, { speaker: '1' }]]);

    const anon = await exported(true);
    for (const mot of ['Paul Durand', 'Durand', 'Zoé Roux', 'Roux']) expect(anon.raw).not.toContain(mot);
    const ad = anon.table('meeting_minutes_drafts').rows[0]!;
    // Libellés gardés tels quels, dans la colonne et dans le texte.
    expect(faits(ad)).toContain('Speaker 2 : Question de la salle.');
    expect(faits(ad)).toContain('1 : Réponse courte.');
    const list = (kept(anon.table('meeting_minutes_drafts'))[0] as { speaker: string }[]).map((x) => x.speaker);
    expect(list.slice(3)).toEqual(['Speaker 2', '1']);
    for (const s of list.slice(0, 3)) expect(s).toMatch(PSEUDO);
  });

  it('brouillon parlé puis régénéré en mode « notes » : la liste est vidée, et aucun nom tiré de la voix ne voyage dans le fichier du projet', async () => {
    const m = await reunion();
    await importer(m, vttFile('copil.vtt', VTT_COPIL));
    await app.call('meetings.generateMinutes', { meetingId: m.meetingId });
    const db = app.requireSession().db;
    expect(db.get<{ s: string | null }>('SELECT speakers AS s FROM meeting_minutes_drafts')!.s).toContain('Paul Durand');
    await app.call('meetings.setMinutesMode', { meetingId: m.meetingId, mode: 'notes' });
    const draft = await app.call('meetings.generateMinutes', { meetingId: m.meetingId });
    expect(JSON.stringify(draft.sections)).not.toContain('Paul Durand');
    // Le brouillon n'est plus protégé comme texte parlé (règle Q-1) : il voyage, donc il ne garde plus la liste.
    expect(db.get<{ d: number }>('SELECT drafted_spoken AS d FROM meeting_minutes_choice')!.d).toBe(0);
    expect(db.get<{ s: string | null }>('SELECT speakers AS s FROM meeting_minutes_drafts')!.s).toBeNull();
    await app.call('meetings.publishMinutes', { meetingId: m.meetingId });
    expect(db.get<{ s: string | null }>('SELECT speakers AS s FROM meeting_minutes')!.s).toBeNull();
    const file = join(env.root, 'partenariat.posprojet');
    const projectId = db.get<{ id: string }>("SELECT id FROM projects WHERE name = 'Partenariat'")!.id;
    await call('projectfile.build', { projectId, filePath: file, plain: true });
    const carried = readFileSync(file).toString('utf8');
    expect(carried).toContain('COPIL du partenaire'); // témoin : fichier en clair, lisible
    expect(carried).not.toContain('Paul Durand');
  });

  it('relance 1, R1 : le dossier du projet (lu par des tiers) ne reprend pas la liste des intervenants ; le compte des liens d’accès reste celui des liens', async () => {
    const m = await reunion();
    await importer(m, vttFile('copil.vtt', VTT_COPIL));
    await app.call('meetings.generateMinutes', { meetingId: m.meetingId });
    await app.call('meetings.publishMinutes', { meetingId: m.meetingId });
    await call('meetings.setAccess', { meetingId: m.meetingId, modality: 'remote', accessLink: 'https://visio.exemple/salle?code=4242' });
    const db = app.requireSession().db;
    expect(db.get<{ s: string | null }>('SELECT speakers AS s FROM meeting_minutes')!.s).toContain('Paul Durand');
    const projectId = db.get<{ id: string }>("SELECT id FROM projects WHERE name = 'Partenariat'")!.id;
    const zip = (await call('backup.exportProjectDossier', { projectId, destination: join(env.root, 'dossier.zip'), plain: true })).path as string;
    // Lecteur indépendant (Python `zipfile`) : entrées décompressées qui portent la liste, et `dossier.json`.
    const script = [
      'import json, sys, zipfile',
      'z = zipfile.ZipFile(sys.argv[1])',
      'hits = [i.filename for i in z.infolist() if b\'"speaker"\' in z.read(i.filename) or b\'speakers\' in z.read(i.filename)]',
      'print(json.dumps({"names": z.namelist(), "hits": hits, "data": json.loads(z.read("dossier.json"))}))',
    ].join('\n');
    const z = JSON.parse(execFileSync('python3', ['-I', '-c', script, zip], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })) as { names: string[]; hits: string[]; data: Json };
    expect(z.names).toEqual(expect.arrayContaining(['dossier.json', 'index.html']));
    expect(z.hits).toEqual([]);
    const minutes = (z.data.tables as Json[]).find((t) => t.name === 'meeting_minutes')!;
    expect(minutes.rows.length).toBe(1);
    expect(minutes.columns).not.toContain('speakers');
    expect(z.data.notCarried).toMatchObject({ meeting_access_links: 1 });
  });

  it('compte rendu sans texte parlé (mode « notes ») : aucune liste d’intervenants (colonne vide)', async () => {
    const m = await reunion();
    await app.call('meetings.generateMinutes', { meetingId: m.meetingId });
    await app.call('meetings.publishMinutes', { meetingId: m.meetingId });
    const clear = await exported(false);
    expect(kept(clear.table('meeting_minutes_drafts'))).toEqual([null]);
    expect(kept(clear.table('meeting_minutes'))).toEqual([null]);
  });
});

/* ------------------------------------------------------------------ Étape 2 : rôles du projet et rôle au moment du visa */

const KEY = 'user.anon_v2_roles';
const POINT = 'pt_arbitrage';

function methode(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  Object.assign(d, { key: KEY, version: '1.0.0', name: 'Aménagement (rôles)', formatVersion: 2 });
  d.projectRoles = [
    { key: 'resp_budget', label: 'Responsable du budget' },
    { key: 'suppleant', label: 'Suppléant' },
  ];
  d.workflows.push({ key: 'delib', label: 'Cycle des délibérations', initial: 'brouillon', states: [{ key: 'brouillon', label: 'Brouillon', category: 'todo' }, { key: 'adoptee', label: 'Adoptée', category: 'done' }] });
  d.objectTypes.push({ key: 'delib', label: 'Délibération', pluralLabel: 'Délibérations', refPrefix: 'DEL', traits: ['document'], workflow: 'delib', fields: [] });
  const point = { id: POINT, label: 'Arbitrage budgétaire', level: 'required', deciderRole: 'resp_budget', approval: 'reserved', delegateRoles: ['suppleant'], checks: [] };
  d.phases = d.phases.map((ph: Souple, i: number) => (i === 0 ? { ...ph, points: [point] } : ph));
  d.deliverables = [{ id: 'doc_delib', label: 'Délibération budgétaire', phase: d.phases[0].key, point: POINT, typeKey: 'delib', obligation: 'required', evidence: { level: 'visa', visaRoles: ['resp_budget'] } }];
  return d as MethodDefinition;
}

const ABS = { from: '2026-12-10', to: '2026-12-20' };

/** Projet : Marie Martin tient « Responsable du budget », Luc Petit « Suppléant » ; absence de Marie du 10/12 au 20/12. */
async function roles(): Promise<string> {
  await app.call('methods.createDraft', { key: KEY, version: '1.0.0', name: 'Aménagement (rôles)', definition: methode() });
  await app.call('methods.publish', { key: KEY, version: '1.0.0' });
  const id = (await app.call('projects.create', { name: 'Square des Tilleuls', methodKey: KEY })).id;
  await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin' });
  await app.call('phases.assignRole', { projectId: id, roleKey: 'suppleant', person: 'Luc Petit' });
  const absence = { ...ABS, holder: { person: 'Marie Martin', accountId: null }, delegates: [{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null }] };
  await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Marie Martin', absence } as never);
  return id;
}

/** Pseudonyme du titulaire d'un rôle, lu dans le résumé de son attribution (l'historique cite les noms des rôles du projet). */
const holderIn = (summaries: string[], role: string): string => {
  const m = summaries.map((x) => new RegExp(`^Rôle « ${role} » attribué à (.+?)(?: \\(au lieu de .+\\))?$`).exec(x)).find(Boolean);
  if (!m) throw new Error(`attribution absente : ${role}`);
  return m[1]!;
};

describe('anon-v2, étape 2 — noms écrits seulement dans les rôles du projet', () => {
  it('titulaire et délégataire d’une absence absents de l’export anonymisé ; libellés des rôles gardés', async () => {
    await roles();
    // Témoin : chacun de ces noms n'est écrit que dans les rôles du projet et dans l'historique qui les cite.
    const clear = await exported(false);
    for (const mot of ['Marie Martin', 'Luc Petit']) expect(clear.raw).toContain(mot);
    expect(clear.summaries).toContain('Rôle « Responsable du budget » : absence de Marie Martin du 10/12 au 20/12');
    const anon = await exported(true);
    for (const mot of ['Marie Martin', 'Luc Petit', 'Martin', 'Petit']) expect(anon.raw).not.toContain(mot);
    // Libellés des rôles gardés ; même correspondance partout : le titulaire de l'absence est le titulaire du rôle.
    const marie = holderIn(anon.summaries, 'Responsable du budget');
    const luc = holderIn(anon.summaries, 'Suppléant');
    expect(marie).toMatch(PSEUDO);
    expect(luc).toMatch(PSEUDO);
    expect(luc).not.toBe(marie);
    expect(anon.summaries).toContain(`Rôle « Responsable du budget » : absence de ${marie} du 10/12 au 20/12`);
    expect(anon.raw).toContain(`délégataire prévu : ${luc} (« Suppléant »)`);
  });

  it('titulaire et délégataire relevés dans l’absence seulement : les rôles passent à Inès Moreau et Hugo Bernard, Marie et Luc restent absents', async () => {
    const id = await roles();
    await app.call('phases.assignRole', { projectId: id, roleKey: 'suppleant', person: 'Hugo Bernard' });
    await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'Inès Moreau' });
    // Les rôles du projet n'écrivent plus Marie Martin et Luc Petit que dans l'absence gardée (titulaire et délégataire relevés).
    const stored = JSON.parse(app.requireSession().db.get<{ r: string }>('SELECT role_assignments AS r FROM projects WHERE id = ?', id)!.r) as Json;
    expect([stored.resp_budget.person, stored.suppleant.person]).toEqual(['Inès Moreau', 'Hugo Bernard']);
    expect(stored.resp_budget.absences[0].holder.person).toBe('Marie Martin');
    expect(stored.resp_budget.absences[0].delegates[0].person).toBe('Luc Petit');
    const anon = await exported(true);
    for (const mot of ['Marie Martin', 'Luc Petit', 'Hugo Bernard', 'Inès Moreau', 'Martin', 'Petit', 'Bernard', 'Moreau']) expect(anon.raw).not.toContain(mot);
    expect(holderIn(anon.summaries, 'Suppléant')).toMatch(PSEUDO);
  });

  it('relance 1 : un titulaire écrit comme un mot courant (« DSI ») est remplacé partout où ce mot est écrit ; « Le », devenu une fiche (D-328), est remplacé lui aussi', async () => {
    const id = await roles();
    await app.call('phases.assignRole', { projectId: id, roleKey: 'resp_budget', person: 'DSI' });
    await app.call('phases.assignRole', { projectId: id, roleKey: 'suppleant', person: 'Le' });
    await app.call('projects.create', { name: 'Validation DSI', methodKey: 'builtin.simple' });
    const anon = await exported(true);
    expect(anon.raw).not.toContain('Validation DSI');
    expect(anon.raw).toMatch(/"Validation Personne \d+"/);
    expect(anon.raw).not.toMatch(/\bDSI\b/);
    expect(anon.summaries.some((x) => /^Rôle « Responsable du budget » attribué à Personne \d+ \(au lieu de Personne \d+\)$/.test(x))).toBe(true);
    // D-328 : le titulaire d'un rôle est une fiche de la liste des personnes ; une fiche est toujours remplacée, même nommée d'un mot gardé (« Le »).
    expect(anon.summaries.some((x) => /^Rôle « Suppléant » attribué à Personne \d+ \(au lieu de Personne \d+\)$/.test(x))).toBe(true);
  });

  it('forme inattendue des rôles (JSON illisible, valeurs qui ne sont pas des textes) : l’export anonymisé ne tombe pas', async () => {
    const id = await roles();
    const db = app.requireSession().db;
    for (const v of ['{illisible', '[1,2]', JSON.stringify({ x: 'texte', y: { person: 5, absences: 'non', label: 'Pilote' }, z: { person: 'Nadia Lefort', absences: [{ holder: null, delegates: [null, { person: 7 }] }] } })]) {
      db.run('UPDATE projects SET role_assignments = ? WHERE id = ?', v, id);
      const anon = await exported(true);
      expect(anon.raw).toContain('"format": "project-os/export"');
    }
  });

  it('visa par délégation : « par délégation de Marie Martin » (`given_as`) ne sort pas en clair', async () => {
    const id = await roles();
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Modele.docx'), p('Délibération'), 'DEL'), name: 'Délibération', methodKey: KEY, typeKey: 'delib' });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const doc = (await app.call('items.create', { projectId: id, typeKey: 'delib', title: 'Délibération budgétaire', methodElement: 'doc_delib' } as never)) as Json;
    await app.call('documents.generate', { projectId: id, templateId: t.id, documentId: doc.id });
    const v1 = (await app.call('documents.get', { documentId: doc.id })).versions[0]!;
    const list = await app.call('docReview.open', { documentId: doc.id, versionId: v1.id, version: v1.version, reviewers: [{ accountId: null, name: 'Luc Petit' }] });
    const reviewerId = list.circuits.find((x) => x.state === 'open')!.reviewers[0]!.id;
    clock.at = jour(21);
    const held = ((await app.call('phases.overview', { projectId: id })) as Json).roles;
    const givenAs = visaStandingOf({ accountId: null, name: 'Luc Petit' }, held, '2026-12-19');
    expect(givenAs!.delegations[0]!.holder).toBe('Marie Martin');
    await app.call('docReview.inscribeVisa', { reviewerId, verdict: 'favorable', source: 'courriel du 19/12', receivedOn: '2026-12-19', givenAs });

    const clear = await exported(false);
    expect(String(clear.table('doc_review_reviewers').rows[0]!.given_as)).toContain('Marie Martin');
    const anon = await exported(true);
    expect(anon.raw).not.toContain('Marie Martin');
    const g = JSON.parse(String(anon.table('doc_review_reviewers').rows[0]!.given_as)) as Json;
    expect(g.delegations[0].holder).toMatch(PSEUDO);
    expect(g.delegations[0].holder).toBe(holderIn(anon.summaries, 'Responsable du budget'));
    expect(g.delegations[0].label).toBe('Responsable du budget');
    expect(g.delegations[0].asLabel).toBe('Suppléant');
    expect(g.roles).toEqual([{ key: 'suppleant', label: 'Suppléant' }]);
  });

  it('`given_as` seul : un titulaire qui n’est écrit nulle part ailleurs (relevé d’un autre poste) est relevé lui aussi', async () => {
    const id = await roles();
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Modele.docx'), p('Délibération'), 'DEL'), name: 'Délibération', methodKey: KEY, typeKey: 'delib' });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const doc = (await app.call('items.create', { projectId: id, typeKey: 'delib', title: 'Délibération budgétaire', methodElement: 'doc_delib' } as never)) as Json;
    await app.call('documents.generate', { projectId: id, templateId: t.id, documentId: doc.id });
    const v1 = (await app.call('documents.get', { documentId: doc.id })).versions[0]!;
    await app.call('docReview.open', { documentId: doc.id, versionId: v1.id, version: v1.version, reviewers: [{ accountId: null, name: 'Luc Petit' }] });
    // Relevé reçu tel quel d'un autre poste (données fictives posées en base) : seul endroit où « Agathe Leroy » est écrite.
    const relevé = { roles: [{ key: 'suppleant', label: 'Suppléant' }], delegations: [{ roleKey: 'resp_budget', label: 'Responsable du budget', holder: 'Agathe Leroy', from: '2026-11-02', to: '2026-11-06', asKey: 'suppleant', asLabel: 'Suppléant' }] };
    app.requireSession().db.run("UPDATE doc_review_reviewers SET verdict = 'favorable', given_as = ?", JSON.stringify(relevé));
    const clear = await exported(false);
    expect(clear.raw.split('Agathe Leroy').length - 1).toBe(1);
    const anon = await exported(true);
    for (const mot of ['Agathe Leroy', 'Agathe', 'Leroy']) expect(anon.raw).not.toContain(mot);
    const g = JSON.parse(String(anon.table('doc_review_reviewers').rows[0]!.given_as)) as Json;
    expect(g.delegations[0].holder).toMatch(PSEUDO);
    expect(g.delegations[0].label).toBe('Responsable du budget');
  });
});
