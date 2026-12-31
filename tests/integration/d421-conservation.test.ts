/**
 * D-421 (SEC-N15, choix du propriétaire du 17/12/2026 : « laisser le choix à l'utilisateur ») et D-1251 (son choix du 30/12/2026 :
 * « 6 mois à partir du moment où le compte rendu est fait ») :
 * - mise en route de la conservation : 6 mois après le compte rendu proposés, enregistrés seulement à la validation, jamais par-dessus un choix
 *   déjà fait ; « sans limite » possible ; effacement automatique activé seulement si rien ne dépasse déjà la durée ;
 * - date d'effacement prévue de chaque son et de chaque transcription, puis effacement effectif à l'échéance (ouverture de
 *   l'espace) ;
 * - après un effacement définitif : quelles sauvegardes contiennent encore l'élément (`backup.copiesBefore`), sans en
 *   modifier aucune.
 */
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { scheduledCopies, stampOf } from '../../src/backend/modules/backup/erased-copies';
import type { ScheduleEntry } from '../../src/backend/modules/backup/schedule-store';
import { erasedCopiesSentences } from '../../src/core/backup/erased-copies';
import { RETENTION_DEFAULT_DAYS, RETENTION_DEFAULT_JUSTIFICATION } from '../../src/core/recordings/retention';
import { octetsDuSon } from '../helpers/magasin';

const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };
const VTT = join(__dirname, '..', 'fixtures', 'mandat-r1-sources', 'copil-partenaire.vtt');
const DAY = 86_400_000;

let root: string;
let app: BackendApp;
let now: Date;
let wsDir: string;
let meetingId: string;
let audio: string;

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-d421-'));
  now = new Date('2026-12-17T09:00:00Z');
  app = new BackendApp({
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'ws'),
    defaultUserName: 'Testeur',
    clock: () => now,
    secrets: new MemorySecretStore(),
  });
  wsDir = join(root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2026-12-17' })).meeting.id;
  mkdirSync(join(root, 'sources'));
  audio = join(root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  await app.call('recordings.setNotice', { notice: NOTICE });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

const importBoth = async () => {
  const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
  const txt = await app.call('recordings.importTranscript', { meetingId, sourcePath: VTT, platform: 'Teams', authorizedBy: 'Marie Martin (hôte)', authorizedOn: '2026-12-17' });
  return { rec, txt };
};
const reopen = async () => {
  await app.call('workspace.close');
  await app.call('workspace.open', { directory: wsDir });
};

/** Première ouverture après l'échéance : l'effacement est annoncé à l'écran, puis fait une semaine plus tard (D-1441). */
const reopenAnnounced = async () => {
  await reopen();
  expect(await app.call('recordings.retentionNoticeShown')).not.toBeNull();
  now = new Date(now.getTime() + 6 * DAY);
  await reopen();
  now = new Date(now.getTime() + DAY);
  await reopen();
};

describe('mise en route : 6 mois après le compte rendu proposés, choix de la personne gardé', () => {
  it('sans choix : rien de réglé ; la validation règle les deux genres et active l’effacement automatique', async () => {
    let s = await app.call('recordings.settings');
    expect(s.retention.audio).toMatchObject({ days: null, setAt: null, auto: null });
    expect(s.retention.transcript).toMatchObject({ days: null, setAt: null, auto: null });
    expect(s.notes.join(' ')).toMatch(/durée de conservation de 6 mois après le compte rendu est proposée/);
    // Rien n'est effacé tant que la personne n'a pas validé : la liste ne porte aucune échéance.
    const { rec } = await importBoth();
    expect(rec.audioRetention ?? null).toBeNull();

    const r = await app.call('recordings.setupRetention', { days: RETENTION_DEFAULT_DAYS, justification: RETENTION_DEFAULT_JUSTIFICATION, auto: true });
    expect(r.autoEnabled).toEqual(['audio', 'transcript']);
    expect(r.overdue).toEqual([]);
    s = r.settings;
    for (const k of ['audio', 'transcript'] as const) {
      expect(s.retention[k]).toMatchObject({ days: 180, from: 'minutes', justification: RETENTION_DEFAULT_JUSTIFICATION, setBy: 'Testeur', auto: { enabledBy: 'Testeur' } });
    }
    const events = await app.call('history.list', { limit: 20 });
    expect(events.filter((e) => e.entityKind === 'recording_retention' && e.action === 'rule_set').map((e) => (e.data as { summary: string }).summary)).toEqual(
      expect.arrayContaining([expect.stringMatching(/Audio des enregistrements : 180 jours après le compte rendu .*mise en route des enregistrements \(durée proposée, acceptée\)/)]),
    );
    // Un second passage ne remplace jamais le choix fait.
    await expect(app.call('recordings.setupRetention', { days: 30, justification: 'Autre choix', auto: false })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('recordings.settings')).retention.audio.days).toBe(180);
  });

  it('un espace où la personne a déjà choisi (même « aucune règle ») n’est pas modifié', async () => {
    await app.call('recordings.setRetention', { kind: 'transcript', days: null });
    await expect(app.call('recordings.setupRetention', { days: 365, justification: RETENTION_DEFAULT_JUSTIFICATION, auto: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    const s = await app.call('recordings.settings');
    expect(s.retention.audio).toMatchObject({ days: null, setAt: null });
    expect(s.retention.transcript).toMatchObject({ days: null, auto: null });
    expect(s.retention.transcript.setAt).not.toBeNull();
  });

  it('« sans limite » : choix enregistré, rien n’est effacé ; justification exigée avec une durée ; pas d’effacement automatique sans durée', async () => {
    await expect(app.call('recordings.setupRetention', { days: 90, auto: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('recordings.setupRetention', { days: null, auto: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('recordings.settings')).retention.audio.setAt).toBeNull();
    const r = await app.call('recordings.setupRetention', { days: null, auto: false });
    expect(r.settings.retention.audio).toMatchObject({ days: null, justification: null, auto: null });
    expect(r.settings.retention.audio.setAt).not.toBeNull();
    const { rec } = await importBoth();
    expect(rec.audioRetention).toBeNull();
    now = new Date(now.getTime() + 3000 * DAY);
    await reopen();
    expect((await app.call('recordings.list', {}))[0]!.audioDeletedAt).toBeNull();
  });

  it('des éléments dépassent déjà la durée : rien n’est effacé, l’effacement automatique attend l’aperçu', async () => {
    await importBoth();
    now = new Date(now.getTime() + 400 * DAY);
    const r = await app.call('recordings.setupRetention', { days: 365, justification: RETENTION_DEFAULT_JUSTIFICATION, auto: true });
    expect(r.autoEnabled).toEqual([]);
    expect(r.overdue).toEqual([
      { kind: 'audio', count: 1 },
      { kind: 'transcript', count: 1 },
    ]);
    expect(r.settings.retention.audio.auto).toBeNull();
    await reopen();
    const [rec] = await app.call('recordings.list', {});
    expect(rec!.audioDeletedAt).toBeNull();
  });
});

describe('date d’effacement prévue, puis effacement à l’échéance', () => {
  it('chaque son et chaque transcription disent leur échéance ; annoncés à la première ouverture après elle, effacés une semaine plus tard', async () => {
    await app.call('recordings.setupRetention', { days: 365, justification: RETENTION_DEFAULT_JUSTIFICATION, auto: true });
    const { rec, txt } = await importBoth();
    const due = new Date(Date.parse(rec.createdAt) + 365 * DAY).toISOString();
    expect(rec.audioRetention).toEqual({ dueAt: due, days: 365, since: 'no_minutes', automatic: true });
    // Transcription importée : pas de son, une échéance pour le texte.
    expect(txt.audioRetention).toBeNull();
    expect(txt.transcripts[0]!.retention).toEqual({ dueAt: new Date(Date.parse(txt.transcripts[0]!.createdAt) + 365 * DAY).toISOString(), days: 365, since: 'no_minutes', automatic: true });
    expect((await app.call('recordings.transcript', { id: txt.transcripts[0]!.id })).retention).toMatchObject({ days: 365, automatic: true });
    expect(octetsDuSon(app, rec.id)).not.toBeNull();

    // La veille de l'échéance : rien n'est effacé.
    now = new Date(Date.parse(due) - DAY);
    await reopen();
    expect(octetsDuSon(app, rec.id)).not.toBeNull();
    // Le lendemain : annoncés ; une semaine plus tard, son et texte effacés à l'ouverture, l'échéance disparaît.
    now = new Date(Date.parse(due) + DAY);
    await reopenAnnounced();
    const after = await app.call('recordings.meeting', { meetingId });
    const a = after.recordings.find((x) => x.id === rec.id)!;
    expect(a.audioDeletedAt).not.toBeNull();
    expect(a.audioDeletedBy).toBe('retention');
    expect(a.audioRetention).toBeNull();
    expect(octetsDuSon(app, rec.id)).toBeNull();
    const t = await app.call('recordings.transcript', { id: txt.transcripts[0]!.id });
    expect(t.deletedAt).not.toBeNull();
    expect(t.text).toBe('');
    expect(t.retention).toBeNull();
  });

  it('règle sans effacement automatique : échéance dite « à appliquer »', async () => {
    await app.call('recordings.setupRetention', { days: 30, justification: 'Le temps du compte rendu', auto: false });
    const { rec } = await importBoth();
    expect(rec.audioRetention).toMatchObject({ days: 30, automatic: false });
  });
});

describe('durée comptée à partir du compte rendu (D-1251)', () => {
  const publish = async (reason?: string) => {
    const draft = await app.call('meetings.generateMinutes', { meetingId });
    if (reason) await app.call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: draft.sections.map((x) => ({ key: x.key, body: reason })) });
    return app.call('meetings.publishMinutes', { meetingId, ...(reason ? { reason } : {}) });
  };
  const at = (iso: string, days: number) => new Date(Date.parse(iso) + days * DAY).toISOString();
  const sound = async (id: string) => (await app.call('recordings.list', {})).find((r) => r.id === id)!;

  it('publier le compte rendu repousse la date ; une correction ne la repousse pas ; son et texte partent ensemble à l’échéance', async () => {
    await app.call('recordings.setupRetention', { days: RETENTION_DEFAULT_DAYS, justification: RETENTION_DEFAULT_JUSTIFICATION, auto: true });
    const { rec, txt } = await importBoth();
    expect(rec.audioRetention).toMatchObject({ dueAt: at(rec.createdAt, 180), since: 'no_minutes' });

    now = new Date(now.getTime() + 100 * DAY);
    const v1 = await publish();
    const due = at(v1.publishedAt, 180);
    expect((await sound(rec.id)).audioRetention).toEqual({ dueAt: due, days: 180, since: 'minutes', automatic: true });
    expect((await sound(txt.id)).transcripts[0]!.retention).toEqual({ dueAt: due, days: 180, since: 'minutes', automatic: true });

    now = new Date(now.getTime() + 50 * DAY);
    expect((await publish('Précision demandée')).version).toBe(2);
    expect((await sound(rec.id)).audioRetention!.dueAt).toBe(due);

    // 181 jours après l'ajout : l'échéance d'un enregistrement sans compte rendu serait dépassée, celle-ci ne l'est pas.
    now = new Date(Date.parse(rec.createdAt) + 181 * DAY);
    await reopen();
    expect((await sound(rec.id)).audioDeletedAt).toBeNull();
    now = new Date(Date.parse(due) + DAY);
    await reopenAnnounced();
    expect((await sound(rec.id)).audioDeletedBy).toBe('retention');
    expect(octetsDuSon(app, rec.id)).toBeNull();
    expect((await sound(txt.id)).transcripts[0]!.deletedBy).toBe('retention');
    // Le compte rendu, lui, reste.
    expect((await app.call('meetings.get', { meetingId })).minutesVersions).toHaveLength(2);
  });

  it('sans compte rendu : effacé à la durée comptée depuis l’ajout, jamais gardé sans fin ; un brouillon ne compte pas', async () => {
    await app.call('recordings.setupRetention', { days: RETENTION_DEFAULT_DAYS, justification: RETENTION_DEFAULT_JUSTIFICATION, auto: true });
    const { rec } = await importBoth();
    await app.call('meetings.generateMinutes', { meetingId });
    expect((await sound(rec.id)).audioRetention).toMatchObject({ dueAt: at(rec.createdAt, 180), since: 'no_minutes' });
    now = new Date(Date.parse(rec.createdAt) + 179 * DAY);
    await reopen();
    expect((await sound(rec.id)).audioDeletedAt).toBeNull();
    now = new Date(Date.parse(rec.createdAt) + 181 * DAY);
    await reopenAnnounced();
    expect((await sound(rec.id)).audioDeletedBy).toBe('retention');
  });

  it('effacement non activé : rien ne part, même longtemps après le compte rendu', async () => {
    await app.call('recordings.setupRetention', { days: RETENTION_DEFAULT_DAYS, justification: RETENTION_DEFAULT_JUSTIFICATION, auto: false });
    const { rec } = await importBoth();
    await publish();
    now = new Date(now.getTime() + 2000 * DAY);
    await reopen();
    expect((await sound(rec.id)).audioDeletedAt).toBeNull();
    expect((await app.call('recordings.previewRetention', { kind: 'audio' })).candidates.map((c) => c.id)).toEqual([rec.id]);
  });

  it('texte transcrit une fois la durée passée : gardé une durée entière, pas effacé à l’ouverture suivante', async () => {
    const { txt } = await importBoth();
    await publish();
    // Le texte est refait longtemps après (comme une transcription lancée plus tard) ; rien n'est encore réglé.
    now = new Date(now.getTime() + 200 * DAY);
    const { db } = app.requireSession();
    db.run('UPDATE recording_transcripts SET created_at = ? WHERE recording_id = ?', now.toISOString(), txt.id);
    const r = await app.call('recordings.setupRetention', { days: RETENTION_DEFAULT_DAYS, justification: RETENTION_DEFAULT_JUSTIFICATION, auto: true });
    // Le son est en retard : son effacement attend l'aperçu. Le texte ne l'est pas.
    expect(r.overdue).toEqual([{ kind: 'audio', count: 1 }]);
    expect(r.autoEnabled).toEqual(['transcript']);
    const due = at(now.toISOString(), 180);
    expect((await sound(txt.id)).transcripts[0]!.retention).toMatchObject({ dueAt: due, since: 'created' });
    now = new Date(now.getTime() + DAY);
    await reopen();
    // Une correction ne repousse pas la date, et sa version part avec la première.
    const fixed = await app.call('recordings.transcript', { id: txt.transcripts[0]!.id });
    await app.call('recordings.correctTranscript', { transcriptId: fixed.id, segments: fixed.segments.map((s, index) => ({ index, text: `${s.text} (relu)` })) });
    expect((await sound(txt.id)).transcripts.map((t) => [t.deletedAt, t.retention?.dueAt])).toEqual([[null, due], [null, due]]);
    now = new Date(Date.parse(due) + DAY);
    await reopenAnnounced();
    expect((await sound(txt.id)).transcripts.map((t) => t.deletedBy)).toEqual(['retention', 'retention']);
  });

  it('le Journal dit le départ de la règle, pour le son comme pour le texte', async () => {
    await app.call('recordings.setupRetention', { days: RETENTION_DEFAULT_DAYS, justification: RETENTION_DEFAULT_JUSTIFICATION, auto: true });
    await importBoth();
    now = new Date(now.getTime() + 181 * DAY);
    await reopenAnnounced();
    const said = (await app.call('history.list', { limit: 50 })).filter((e) => e.action === 'applied_auto').map((e) => (e.data as { summary: string }).summary);
    expect(said).toHaveLength(2);
    for (const s of said) expect(s).toContain('(règle de 180 jours après le compte rendu)');
  });

  it('règle qui part de l’enregistrement : au choix dans les réglages ; une règle d’avant garde son départ', async () => {
    const s = await app.call('recordings.setRetention', { kind: 'audio', days: 30, justification: 'Politique interne', from: 'created' });
    expect(s.retention.audio.from).toBe('created');
    const { rec } = await importBoth();
    now = new Date(now.getTime() + 20 * DAY);
    await publish();
    expect((await sound(rec.id)).audioRetention).toMatchObject({ dueAt: at(rec.createdAt, 30), since: 'created' });
    // Règle enregistrée par une version précédente : aucun départ dans la base.
    const { db } = app.requireSession();
    db.run(`UPDATE recording_settings SET value = json_remove(value, '$.from') WHERE key = 'retention.audio'`);
    expect((await app.call('recordings.settings')).retention.audio).toMatchObject({ days: 30, from: 'created' });
    expect((await sound(rec.id)).audioRetention).toMatchObject({ dueAt: at(rec.createdAt, 30) });
    // Changer la durée sans dire le départ ne le change pas.
    expect((await app.call('recordings.setRetention', { kind: 'audio', days: 60, justification: 'Politique interne' })).retention.audio.from).toBe('created');
  });
});

describe('sauvegardes qui gardent un élément effacé (lecture seule)', () => {
  it('sans programmation : sauvegardes de sécurité d’avant mise à jour et dernière copie à la main ; aucun fichier modifié', async () => {
    // Une sauvegarde faite à la main, puis une sauvegarde de sécurité d'avant mise à jour (fichier daté par son nom).
    const manual = join(root, 'copie-main.posbackup');
    await app.call('backup.create', { destination: manual, password: 'mot-de-passe-de-test' });
    const autoDir = join(wsDir, 'files', 'backup', 'auto');
    mkdirSync(autoDir, { recursive: true });
    const old = join(autoDir, 'avant-migration-2026-11-02T08-00-00-000Z.posbackup');
    copyFileSync(manual, old);
    writeFileSync(join(autoDir, 'avant-migration-2027-01-02T08-00-00-000Z.posbackup'), 'après');
    const before = readFileSync(old);

    now = new Date('2026-12-18T10:00:00Z');
    const v = await app.call('backup.copiesBefore', { at: now.toISOString() });
    expect(v.scheduled).toBeNull();
    expect(v.beforeUpdate).toEqual({ count: 1, oldest: '2026-11-02T08:00:00.000Z', newest: '2026-11-02T08:00:00.000Z' });
    expect(v.lastManual).toBe('2026-12-17T09:00:00.000Z');
    const lines = erasedCopiesSentences(v);
    expect(lines[0]).toMatch(/^Les sauvegardes faites avant le 18\/12\/2026 à \d\d:\d\d contiennent encore ce qui a été effacé/);
    expect(lines.join(' ')).toMatch(/Aucune sauvegarde programmée n’est réglée/);
    expect(lines.join(' ')).toMatch(/1 sauvegarde de sécurité faite avant une mise à jour de l’Espace de travail en garde une copie \(du 02\/11\/2026\)/);
    expect(lines.at(-1)).toBe('Les copies faites à la main restent telles quelles (la dernière notée au Journal date du 17/12/2026).');
    // Rien n'a été touché.
    expect(readFileSync(old)).toEqual(before);
    expect(existsSync(manual)).toBe(true);
    // Sans instant donné : maintenant.
    expect((await app.call('backup.copiesBefore', {})).at).toBe(now.toISOString());
  });

  it('rotation « garder les N dernières » : date selon le rythme ; ancien dossier et liste figée jamais promis ; tout garder, arrêtée', () => {
    // Vrais fichiers : la rotation et ce calcul relisent le dossier réel de la destination.
    const dest = join(root, 'sauvegardes');
    const old = join(root, 'ancien-dossier');
    mkdirSync(dest);
    mkdirSync(old);
    const file = (directory: string, createdAt: string, write = true) => {
      const name = `copie-${createdAt.replace(/[:.]/g, '-')}.posbackup`;
      if (write) writeFileSync(join(directory, name), 'x');
      // Chemin réel comme le produit l’écrit (`realPathOf` : forme longue sous Windows, jamais `RUNNER~1`).
      return { directory: realpathSync.native(directory), name, size: 1, createdAt, salt: `sel-${createdAt}`, noncePrefix: 'n' };
    };
    const base = {
      destination: dest,
      rhythm: { kind: 'daily', time: '12:00' },
      keep: 3,
      files: [file(dest, '2026-12-14T11:00:00.000Z', false), file(dest, '2026-12-15T11:00:00.000Z'), file(dest, '2026-12-16T11:00:00.000Z'), file(dest, '2026-12-17T11:00:00.000Z')],
    } as unknown as ScheduleEntry;
    const at = '2026-12-17T09:00:00.000Z';
    const clock = new Date('2026-12-17T15:00:00');
    const none = { count: 0, oldest: null, newest: null };
    // Deux d'avant encore présentes (la 14 n'est plus sur le disque), une d'après : il en faut deux de plus, le 18 et le 19.
    const s = scheduledCopies(base, at, clock, true, wsDir);
    expect(s).toMatchObject({ keep: 3, rhythm: 'daily', running: true, before: 2, oldest: '2026-12-15T11:00:00.000Z', newest: '2026-12-16T11:00:00.000Z', outside: 0, unreachable: 0, listFull: false });
    expect(s.replacedBy).toBe(new Date('2026-12-19T12:00:00').toISOString());
    const lines = erasedCopiesSentences({ at, scheduled: s, beforeUpdate: none, lastManual: null });
    expect(lines[1]).toBe('2 sauvegardes programmées en gardent une copie (du 15/12/2026 au 16/12/2026) : les sauvegardes automatiques seront remplacées d’ici le 19/12/2026 (garder les 3 dernières), si chaque sauvegarde programmée réussit d’ici là.');
    expect(lines.at(-1)).toBe('Les copies faites à la main restent telles quelles.');

    // Dossier changé (revue) : les sauvegardes de l'ancien dossier ne sont jamais effacées par la rotation ; aucune date promise pour elles.
    const moved = { ...base, files: [file(old, '2026-12-10T11:00:00.000Z'), ...base.files] } as unknown as ScheduleEntry;
    const m = scheduledCopies(moved, at, clock, true, wsDir);
    expect(m).toMatchObject({ before: 3, outside: 1 });
    expect(erasedCopiesSentences({ at, scheduled: m, beforeUpdate: none, lastManual: null })[1]).toMatch(/remplacées d’ici le 19\/12\/2026 .* ; une d’elles ne sera pas effacée par la rotation \(ancien dossier, mise à l’écart ou lecture seule\) : effacez-la à la main si besoin\.$/);
    const onlyOld = scheduledCopies({ ...base, files: [file(old, '2026-12-10T11:00:00.000Z')] } as unknown as ScheduleEntry, at, clock, true, wsDir);
    expect(onlyOld).toMatchObject({ before: 1, outside: 1, replacedBy: null });
    expect(erasedCopiesSentences({ at, scheduled: onlyOld, beforeUpdate: none, lastManual: null })[1]).toMatch(/la rotation ne les effacera pas/);
    // Dates incohérentes (une entrée plus récente avant une plus ancienne) : les entrées d'avant l'incohérence sont figées.
    const frozen = { ...base, files: [file(dest, '2026-12-16T12:00:00.000Z'), file(dest, '2026-12-15T12:00:00.000Z'), file(dest, '2026-12-17T12:00:00.000Z')] } as unknown as ScheduleEntry;
    expect(scheduledCopies(frozen, at, clock, true, wsDir)).toMatchObject({ before: 2, outside: 1 });

    // Tout garder : jamais remplacées.
    const keepAll = scheduledCopies({ ...base, keep: null } as unknown as ScheduleEntry, at, clock, true, wsDir);
    expect(keepAll.replacedBy).toBeNull();
    expect(erasedCopiesSentences({ at, scheduled: keepAll, beforeUpdate: none, lastManual: null })[1]).toMatch(/garde toutes ses sauvegardes, elles ne seront pas remplacées/);
    // Programmation arrêtée sur ce poste : pas de date.
    const stopped = scheduledCopies(base, at, clock, false, wsDir);
    expect(stopped.replacedBy).toBeNull();
    expect(erasedCopiesSentences({ at, scheduled: stopped, beforeUpdate: none, lastManual: null })[1]).toMatch(/arrêtée sur ce poste/);
    // Déjà sorties de la fenêtre (garder 1) mais encore là (plafond, budget, erreur passagère) : au prochain passage.
    const late = scheduledCopies({ ...base, keep: 1 } as unknown as ScheduleEntry, at, clock, true, wsDir);
    expect(late).toMatchObject({ outside: 0, replacedBy: new Date('2026-12-18T12:00:00').toISOString() });
    // Hebdomadaire, garder 2, rien d'après : la 2e sauvegarde d'après est dans une semaine.
    const weekly = scheduledCopies({ ...base, keep: 2, rhythm: { kind: 'weekly', day: 1, time: '08:00' }, files: base.files.slice(0, 3) } as unknown as ScheduleEntry, at, clock, true, wsDir);
    expect(weekly.replacedBy).toBe(new Date('2026-12-28T08:00:00').toISOString());
    // Liste suivie pleine : dit, sans date de plus.
    const full = scheduledCopies(base, at, clock, true, wsDir);
    expect(erasedCopiesSentences({ at, scheduled: { ...full, listFull: true }, beforeUpdate: none, lastManual: null }).join(' ')).toMatch(/liste des sauvegardes programmées suivies est pleine/);

    // Relecture 2 : mêmes tests de présence que la rotation. Lecture seule ou taille changée : jamais effacée par elle.
    const ro = file(dest, '2026-12-16T13:00:00.000Z');
    chmodSync(join(ro.directory, ro.name), 0o444);
    const resized = { ...file(dest, '2026-12-16T14:00:00.000Z'), size: 2 };
    const mixed = scheduledCopies({ ...base, files: [...base.files.slice(0, 3), ro, resized, base.files[3]] } as unknown as ScheduleEntry, at, clock, true, wsDir);
    expect(mixed).toMatchObject({ before: 4, outside: 2, unreachable: 0, replacedBy: new Date('2026-12-19T12:00:00').toISOString() });
    chmodSync(join(ro.directory, ro.name), 0o644);
    // Dossier injoignable (clé débranchée) : peut-être encore là, comptées à part, sans date ; jamais oubliées.
    const unplugged = scheduledCopies({ ...base, destination: join(root, 'cle-debranchee'), files: [{ ...base.files[1]!, directory: join(root, 'cle-debranchee') }] } as unknown as ScheduleEntry, at, clock, true, wsDir);
    expect(unplugged).toMatchObject({ before: 1, outside: 0, unreachable: 1, replacedBy: null });
    expect(erasedCopiesSentences({ at, scheduled: unplugged, beforeUpdate: none, lastManual: null })[1]).toMatch(/^1 sauvegarde programmée en garde peut-être une copie .* : leur dossier est injoignable maintenant/);
    // Plafond de 20 effacements par passage : 25 sauvegardes d'avant, garder 3, aucune d'après → 3 passages + 1.
    const many = Array.from({ length: 25 }, (_, i) => file(dest, new Date(Date.UTC(2026, 10, 1 + i, 11)).toISOString()));
    const capped = scheduledCopies({ ...base, files: many } as unknown as ScheduleEntry, at, clock, true, wsDir);
    expect(capped).toMatchObject({ before: 25, outside: 0, replacedBy: new Date('2026-12-21T12:00:00').toISOString() });
  });

  it('nom des sauvegardes de sécurité : date relue du nom', () => {
    expect(stampOf('avant-migration-2026-11-02T08-00-00-000Z.posbackup')).toBe('2026-11-02T08:00:00.000Z');
    expect(stampOf('autre.posbackup')).toBeNull();
  });
});
