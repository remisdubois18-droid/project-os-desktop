/**
 * Suppression définitive et fichiers du projet : ce que l'emprunteur a supprimé pour de bon disparaît aussi chez le prêteur, qui le lit avant ;
 * un projet supprimé pour de bon ici est dit tel, sans accuser son fichier.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit, type Station } from './f3-montage';
import { newId } from '../../src/core/domain/ids';
import { fromTemplate } from '../../src/core/surveys';
import { sha } from './f1a-montage';
import { forgedCopy, inspectAt, pathIn, projected, setDay, sql, tableOf, takeAt, without } from './f3-retour-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const P = (): string => kit.seed.projectId;

/** Mis à la corbeille, puis supprimé pour de bon. */
async function erase(s: Station, id: string): Promise<void> {
  await call(s.app, 'items.delete', { id, rev: (await call(s.app, 'items.get', { id })).rev });
  await call(s.app, 'trash.purge', { projectId: P(), targets: [{ kind: 'item', id }] });
}
async function lend(from: Station, to: Station, day: string): Promise<void> {
  const gift = await call(from.app, 'projectfile.give', { projectId: P(), plain: true, to: to.name, until: '2026-11-14' });
  setDay(kit, day);
  await takeAt(pathIn(kit, gift), to);
}
const intact = (s: Station) => expect(sql(s, 'PRAGMA foreign_key_check')).toEqual([]);
/** Toute cellule qui cite encore l'un de ces objets ou de ces textes, hors l'objet d'un événement effacé. */
function residue(s: Station, patterns: readonly string[]): string[] {
  return sql<{ t: string; c: string }>(s, "SELECT m.name AS t, c.name AS c FROM sqlite_master m JOIN pragma_table_info(m.name) c WHERE m.type = 'table' AND m.name NOT LIKE 'sqlite_%'")
    .filter(({ t, c }) => !(t === 'events' && c === 'entity_id'))
    .flatMap(({ t, c }) => patterns.filter((p) => sql(s, `SELECT 1 FROM "${t}" WHERE instr(CAST("${c}" AS TEXT), ?) > 0 LIMIT 1`, p).length > 0).map((p) => `${t}.${c} : ${p}`));
}
/** Ce que seul le poste du prêteur garde d'une tâche et d'une réunion ; rend le chemin du son. */
async function stationData({ app, directory }: Station, task: string, meeting: string): Promise<string> {
  const { db } = app.requireSession();
  const at = '2026-10-20T10:00:00.000Z';
  await call(app, 'people.add', { name: 'Marie' });
  const person = (await call(app, 'people.list', {})).people[0].id;
  await call(app, 'resources.assign', { projectId: P(), itemId: task, parts: [{ personId: person, percent: 40 }] });
  db.run("INSERT INTO timesheets_entries (project_id, item_id, person_id, day, quantity, unit, updated_at, updated_by) VALUES (?, ?, ?, '2026-10-20', 2, 'h', ?, 'Paul')", P(), task, person, at);
  db.run("INSERT INTO timesheets_remaining (item_id, project_id, remaining, unit, updated_at, updated_by) VALUES (?, ?, 3, 'h', ?, 'Paul')", task, P(), at);
  await call(app, 'meetings.savePrivateNotes', { meetingId: meeting, agendaId: null, text: 'Note que Paul garde pour lui' });
  const [consent, recording] = [newId(), newId()];
  const sound = `files/recordings/${meeting}/${recording}.webm`;
  mkdirSync(join(directory, 'files', 'recordings', meeting), { recursive: true });
  writeFileSync(join(directory, sound), 'voix');
  db.run("INSERT INTO recording_consents (id, meeting_id, project_id, kind, decision, participants_informed, data_sent, at, by_name) VALUES (?, ?, ?, 'recording', 'granted', 1, '[]', ?, 'Paul')", consent, meeting, P(), at);
  db.run("INSERT INTO recordings (id, meeting_id, project_id, consent_id, file_path, file_name, mime_type, size, sha256, created_at, created_by) VALUES (?, ?, ?, ?, ?, 'son.webm', 'audio/webm', 4, ?, ?, 'Paul')", recording, meeting, P(), consent, sound, sha('voix'), at);
  db.run("INSERT INTO recording_transcripts (id, recording_id, meeting_id, project_id, version, text, segments, provider_label, model, destination, send_consent_id, text_sha256, characters, created_at, created_by) VALUES (?, ?, ?, ?, 1, 'Paroles de la réunion', '[]', 'P', 'm', 'local', ?, ?, 21, ?, 'Paul')", newId(), recording, meeting, P(), consent, sha('Paroles de la réunion'), at);
  return join(directory, sound);
}
const handBack = async (s: Station): Promise<string> => pathIn(kit, await call(s.app, 'projectfile.handBack', { projectId: P(), plain: true }));

describe('prêt', () => {
  it('l’emprunteur supprime pour de bon : dit avant de reprendre, puis retiré chez le prêteur, fichiers compris', async () => {
    kit = await relayKit();
    const { paul, marie, seed } = kit;
    // Chez le prêteur seulement : un rappel sur l'élément, et un lien venu d'un autre projet.
    await call(paul.app, 'reminder.create', { itemId: seed.items.a2, note: '', when: { kind: 'at', at: '2099-01-01T08:00:00.000Z' } });
    await call(paul.app, 'links.create', { projectId: seed.otherId, fromId: seed.items.other, toId: seed.items.withFile, kind: 'depends_on' });
    const files = sql<{ path: string }>(paul, 'SELECT relative_path AS path FROM card_files WHERE item_id = ?', seed.items.withFile).map((r) => join(paul.directory, ...r.path.split('/')));
    expect(files.filter((f) => existsSync(f))).toHaveLength(1);
    await lend(paul, marie, '2026-11-02');
    for (const id of [seed.items.a2, seed.items.withFile, seed.items.document]) await erase(marie, id);
    const back = await handBack(marie);
    setDay(kit, '2026-11-03');

    const seen = await inspectAt(back, paul);
    expect(seen).toMatchObject({ canApply: true, blockers: [] });
    expect(seen.warnings).toContain('Supprimé pour de bon dans cette copie : « Emballer la cuisine », « Préparer les cartons », « Plan du camion ». Ils disparaîtront aussi d’ici.');
    expect((await takeAt(back, paul)).mode).toBe('updated');
    expect(without(projected(paul, P()), 'events')).toEqual(without(projected(marie, P()), 'events'));
    for (const { data } of sql<{ data: string }>(paul, 'SELECT data FROM events WHERE entity_id = ?', seed.items.a2)) expect(data).toContain('purged');
    expect(files.filter((f) => existsSync(f))).toEqual([]);
    expect(sql(paul, 'SELECT 1 FROM trash_pending_files')).toEqual([]);
    expect(sql(paul, 'SELECT 1 FROM personal_reminders')).toEqual([]);
    expect(sql(paul, 'SELECT 1 FROM links WHERE to_id = ?', seed.items.withFile)).toEqual([]);
    intact(paul);

    // Le prêteur supprime à son tour, puis prête de nouveau : la copie de l'emprunteur suit.
    await erase(paul, seed.items.a1);
    await lend(paul, marie, '2026-11-05');
    expect(sql(marie, 'SELECT 1 FROM items WHERE id = ?', seed.items.a1)).toEqual([]);
    intact(marie);
  });

  it('ce que seul le poste du prêteur garde de ces éléments part aussi, voix comprise, et c’est dit avant', async () => {
    kit = await relayKit();
    const { paul, marie, seed } = kit;
    const { a1, meeting } = seed.items;
    const sound = await stationData(paul, a1, meeting);
    const survey = await call(paul.app, 'survey.create', { projectId: P(), mode: 'anonymous', questionnaire: { ...fromTemplate('satisfaction'), title: 'Avis' } });
    const { db } = paul.app.requireSession();
    db.run("INSERT INTO survey_ballot_answers (survey_id, question, value) VALUES (?, 'note', '4')", survey.id);
    db.run('INSERT INTO survey_ballot_counts (survey_id, count) VALUES (?, 1)', survey.id);
    // D-1524 : son brouillon, propre à cet ordinateur, part aussi.
    await call(paul.app, 'ui.keepDraft', { kind: 'survey', subjectId: survey.id, baseVersion: 1, content: '{}', open: true });
    await lend(paul, marie, '2026-11-02');
    for (const id of [a1, meeting]) await erase(marie, id);
    await call(marie.app, 'survey.remove', { id: survey.id, rev: sql(marie, 'SELECT rev FROM survey_defs WHERE id = ?', survey.id)[0].rev });
    await call(marie.app, 'trash.purge', { projectId: P(), targets: [{ kind: 'survey', id: survey.id }] });
    const back = await handBack(marie);
    setDay(kit, '2026-11-03');

    const { warnings } = await inspectAt(back, paul);
    expect(warnings).toContain('Reprendre efface aussi de ce poste : 1 temps passé, 1 reste à faire en heures, 1 affectation de personne.');
    expect(warnings).toContain('Reprendre efface aussi de ce poste : 1 note privée, 1 enregistrement sonore, 1 transcription.');
    await takeAt(back, paul);
    expect(residue(paul, [a1, meeting, survey.id, 'Réserver le camion', 'Note que Paul', 'Paroles de la réunion'])).toEqual([]);
    expect(existsSync(sound)).toBe(false);
    expect(sql(paul, 'SELECT 1 FROM trash_pending_files')).toEqual([]);
    intact(paul);

    // Le Journal des deux postes est resté le même : le projet se prête encore, dans les deux sens.
    await call(paul.app, 'items.create', { projectId: P(), typeKey: 'action', title: 'La suite' });
    await lend(paul, marie, '2026-11-05');
    await call(marie.app, 'items.create', { projectId: P(), typeKey: 'action', title: 'La fin' });
    expect((await takeAt(await handBack(marie), paul)).mode).toBe('updated');
  });

  it('proposition acceptée puis son élément supprimé pour de bon, chez l’emprunteur : le retour se reprend', async () => {
    kit = await relayKit();
    const { paul, marie } = kit;
    await lend(paul, marie, '2026-11-02');
    const [proposal] = sql<{ id: string }>(marie, "SELECT id FROM proposals WHERE status = 'pending'");
    const { item } = await call(marie.app, 'proposals.accept', { id: proposal!.id });
    await erase(marie, item.id);
    expect((await takeAt(await handBack(marie), paul)).mode).toBe('updated');
    expect(sql(paul, 'SELECT 1 FROM proposals WHERE id = ?', proposal!.id)).toEqual([]);
  });

  it('une vraie suppression n’en couvre pas une autre : référence du planning ou proposition sans rapport', async () => {
    kit = await relayKit();
    const { paul, marie, seed } = kit;
    const [proposal] = sql<{ id: string }>(paul, 'SELECT id FROM proposals');
    await call(paul.app, 'proposals.reject', { id: proposal!.id });
    const baseline = newId();
    paul.app.requireSession().db.run("INSERT INTO project_baselines (id, project_id, number, label, change_id, captured_at, captured_by, snapshot) VALUES (?, ?, 1, 'Référence signée', ?, '2026-10-22T10:00:00.000Z', 'essai', ?)", baseline, P(), seed.items.a2, JSON.stringify({ items: [{ id: seed.items.a2, title: 'Emballer la cuisine' }, { id: seed.items.a1, title: 'Réserver le camion' }] }));
    await lend(paul, marie, '2026-11-02');
    await erase(marie, seed.items.a2);
    const back = await handBack(marie);
    const drop = (body: any, name: string, id: string) => {
      const t = tableOf(body, name);
      expect(t.rows.some((r) => r[t.columns.indexOf('id')] === id)).toBe(true);
      t.rows = t.rows.filter((r) => r[t.columns.indexOf('id')] !== id);
    };
    const noBaseline = forgedCopy(kit, back, (body) => drop(body, 'project_baselines', baseline));
    const noProposal = forgedCopy(kit, back, (body) => {
      drop(body, 'proposals', proposal!.id);
      const t = tableOf(body, 'events');
      const [entity, changes, data] = ['entity_id', 'changes', 'data'].map((c) => t.columns.indexOf(c)) as [number, number, number];
      const token = t.rows.find((r) => r[entity] === seed.items.a2)![data];
      for (const r of t.rows) if (r[entity] === proposal!.id) [r[changes], r[data]] = ['[]', token];
    });
    const before = kit.state(paul);
    for (const file of [noBaseline, noProposal]) await expect(inspectAt(file, paul)).rejects.toMatchObject({ details: { reason: 'hostile' } });
    expect(kit.state(paul)).toBe(before);
    await takeAt(back, paul);
    // La référence reste, sans la demande supprimée ni sa trace.
    expect(sql(paul, 'SELECT change_id AS change, snapshot FROM project_baselines')).toEqual([{ change: null, snapshot: JSON.stringify({ items: [{ id: seed.items.a1, title: 'Réserver le camion' }] }) }]);
    expect(sql(paul, 'SELECT status FROM proposals')).toEqual([{ status: 'rejected' }]);
  });

  it('un contenu effacé que le Journal du fichier n’explique pas est refusé', async () => {
    kit = await relayKit();
    const { paul, marie, seed } = kit;
    await lend(paul, marie, '2026-11-02');
    await erase(marie, seed.items.a2);
    const back = await handBack(marie);
    const events = (body: any) => tableOf(body, 'events');
    const untold = forgedCopy(kit, back, (body) => {
      const t = events(body);
      t.rows = t.rows.filter((r) => r[t.columns.indexOf('action')] !== 'purged');
    });
    /** Le passé d'un élément qui reste, effacé avec un jeton inventé, puis avec celui d'une vraie suppression. */
    const rewritten = (token: (t: ReturnType<typeof events>) => string) =>
      forgedCopy(kit, back, (body) => {
        const t = events(body);
        const [entity, changes, data] = ['entity_id', 'changes', 'data'].map((c) => t.columns.indexOf(c)) as [number, number, number];
        const row = t.rows.find((r) => r[entity] === seed.items.decision)!;
        [row[changes], row[data]] = ['[]', token(t)];
      });
    const invented = rewritten(() => '{"purged":"un jeton que rien n’explique"}');
    const reused = rewritten((t) => t.rows.find((r) => r[t.columns.indexOf('entity_id')] === seed.items.a2)![t.columns.indexOf('data')]);
    const before = kit.state(paul);
    for (const file of [untold, invented, reused]) await expect(inspectAt(file, paul)).rejects.toMatchObject({ details: { reason: 'hostile' } });
    expect(kit.state(paul)).toBe(before);
    expect((await inspectAt(back, paul)).canApply).toBe(true);
  });
});

describe('projet supprimé pour de bon ici', () => {
  it('son fichier est refusé avec la vraie raison ; il s’ouvre ailleurs', async () => {
    kit = await relayKit();
    const { paul, marie } = kit;
    const file = pathIn(kit, await call(paul.app, 'projectfile.deposit', { projectId: P(), plain: true }));
    const { project } = await call(paul.app, 'projects.get', { id: P() });
    await call(paul.app, 'projects.delete', { id: P(), rev: project.rev });
    await call(paul.app, 'trash.purgeProject', { projectId: P(), confirmName: 'Déménagement' });
    const before = kit.state(paul);
    const seen = await inspectAt(file, paul);
    expect(seen).toMatchObject({ canApply: false, blockers: [{ reason: 'erased_here' }] });
    expect(seen.blockers[0].message).toMatch(/^Ce projet a été supprimé pour de bon de cet Espace de travail .* Ouvrez-le depuis un autre Espace de travail\./);
    await expect(takeAt(file, paul, 'je le reprends')).rejects.toMatchObject({ code: 'CONFLICT', details: { reason: 'erased_here' } });
    expect(kit.state(paul)).toBe(before);
    expect((await inspectAt(file, marie)).canApply).toBe(true);
  });
});
