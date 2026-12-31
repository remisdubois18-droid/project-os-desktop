/**
 * D-1431 (UC-37) — données personnelles d'un projet qui dure : rien sans durée choisie ; invités, réponses, envois et réponses de l'assistant qui la
 * dépassent ; effacement de ce que la personne coche, Journal compris ; ce qui sert encore n'est jamais proposé.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { verifyEventChain } from '../../src/backend/workspace/event-chain';
import type { Item } from '../../src/core/contracts/entities';
import { itemSlots, starterForm } from '../../src/core/forms';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import type { OldDataKind } from '../../src/core/retention/old-data';
import { fromTemplate } from '../../src/core/surveys/templates';
import { testEnv, type TestEnv } from '../helpers/backend';
import { pageResponse } from '../helpers/reponse-recue';

const NAME = 'Quetzal Dupont';
let env: TestEnv;
let app: BackendApp;
let dir: string;
const clock = { t: 0 };
const at = (day: string) => {
  clock.t = Date.parse(`${day}T10:00:00.000Z`);
};
beforeEach(async () => {
  env = testEnv();
  at('2026-01-10');
  app = env.makeApp({ clock: () => new Date(clock.t) });
  dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'WS' });
});
afterEach(() => env.cleanup());

const db = () => app.requireSession().db;
const state = async () => Object.fromEntries((await app.call('retention.oldData')).kinds.map((k) => [k.kind, k.count]));
const list = async (kind: OldDataKind) => (await app.call('retention.oldDataList', { kind })).entries;
const all = async () => {
  for (const kind of ['guests', 'answers', 'sends', 'assistant'] as const) await app.call('retention.setOldData', { kind, months: 6 });
  return state();
};
const make = (projectId: string, typeKey: string, title: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title, fields } as never) as Promise<Item>;
/** Le nom ne se lit plus nulle part : ni table, ni Journal. */
const traces = (word: string) =>
  db()
    .all<{ name: string }>("SELECT name FROM main.sqlite_master WHERE type = 'table' AND sql NOT LIKE 'CREATE VIRTUAL%'")
    .filter(({ name }) => JSON.stringify(db().all(`SELECT * FROM "${name}"`)).includes(word))
    .map((t) => t.name)
    .sort();

async function event() {
  await app.call('methods.importDefinition', { definition: METHOD_LIBRARY.filter((e) => e.definition.key === 'pret.evenement').at(-1)!.definition });
  const projectId = (await app.call('projects.create', { name: 'Fête', methodKey: 'pret.evenement' })).id;
  await make(projectId, 'temps_fort', 'Accueil', { date_temps: '2026-01-31' });
  await make(projectId, 'temps_fort', 'Clôture', { date_temps: '2026-02-01' });
  const guest = await make(projectId, 'invite', 'Invité', { nom: NAME, courriel: 'qd77@exemple.test' });
  await app.call('comment.add', { itemId: guest.id, text: 'Ne mange pas d’arachides.' });
  const other = await make(projectId, 'invite', 'Invité', { nom: 'Alix Roc' });
  return { projectId, guest, other };
}

function send(projectId: string, id: string, day: string, meetingId: string | null = null, m365 = false): void {
  const s = app.requireSession();
  if (m365) s.db.run("INSERT INTO connector_m365_sends (id, account_id, project_id, meeting_id, kind, at, by_name, recipients, subject, body_sha256, size, fingerprint, outcome) VALUES (?, 'm', ?, ?, 'mail', ?, 'Testeur', '[\"qd77@exemple.test\"]', ?, 'x', 1, 'f', 'sent')", id, projectId, meetingId, `${day}T10:00:00.000Z`, `Objet ${id}`);
  else {
    s.db.run("INSERT OR IGNORE INTO connector_mail_accounts (id, project_id, label, imap, smtp, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'Boîte', '{}', '{}', 1, 'x', 'x', 'x', 'x')", `b-${projectId}`, projectId);
    s.db.run("INSERT INTO connector_mail_sends (id, account_id, at, by_name, recipients, subject, body_sha256, size, outcome, meeting_id) VALUES (?, ?, ?, 'Testeur', '[\"qd77@exemple.test\",\"roc@exemple.test\"]', ?, 'x', 1, 'sent', ?)", id, `b-${projectId}`, `${day}T10:00:00.000Z`, `Objet ${id}`, meetingId);
  }
  s.tx(() => s.record({ projectId, entityKind: 'connector', entityId: 'compte', action: 'sent', data: { sendId: id, summary: `Message « Objet ${id} » envoyé à qd77@exemple.test` } }));
}

describe('D-1431 : durées dans un projet qui dure', () => {
  it('aucune durée au départ : rien n’est compté ni montré', async () => {
    await event();
    at('2030-01-01');
    expect(await state()).toEqual({ guests: null, answers: null, sends: null, assistant: null });
    expect(await list('guests')).toEqual([]);
    await expect(app.call('retention.setOldData', { kind: 'guests', months: 5 } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('invités : comptés six mois après le dernier jour du programme, effacés un par un, Journal compris', async () => {
    const { projectId, guest, other } = await event();
    at('2026-07-31');
    expect((await all()).guests).toBe(0);
    at('2026-08-01');
    expect((await state()).guests).toBe(2);
    expect(await list('guests')).toEqual([
      { id: other.id, label: 'Alix Roc', detail: other.ref, projectId, projectName: 'Fête', on: '2026-02-01', shared: false },
      { id: guest.id, label: NAME, detail: guest.ref, projectId, projectName: 'Fête', on: '2026-02-01', shared: false },
    ]);
    expect(traces(NAME).length).toBeGreaterThan(0);
    const r = await app.call('retention.eraseOldData', { kind: 'guests', ids: [guest.id, 'inconnu'] });
    expect(r).toMatchObject({ erased: 1, refused: [] });
    expect([traces(NAME), traces('qd77'), traces('arachides')]).toEqual([[], [], []]);
    expect((await list('guests')).map((e) => e.label)).toEqual(['Alix Roc']);
    expect(db().get<{ data: string }>("SELECT data FROM events WHERE action = 'retention.old_data_erased'")!.data).toContain('1 invité');
    expect(verifyEventChain(db())).toMatchObject({ altered: 0 });
    // Durée retirée : plus rien n'est montré, rien ne s'efface.
    await app.call('retention.setOldData', { kind: 'guests', months: null });
    expect((await app.call('retention.eraseOldData', { kind: 'guests', ids: [other.id] })).erased).toBe(0);
    expect((await app.call('items.get', { id: other.id })).deletedAt).toBeNull();
  });

  it('un invité qui porte d’autres fiches n’est pas proposé tant qu’il les porte (D-1443)', async () => {
    const { projectId, guest, other } = await event();
    const child = (await app.call('items.create', { projectId, typeKey: 'invite', title: 'Invité', parentId: guest.id, fields: { nom: 'Conjoint' } } as never)) as Item;
    at('2026-09-01');
    expect((await all()).guests).toBe(2);
    expect((await list('guests')).map((e) => e.id).sort()).toEqual([other.id, child.id].sort());
    expect((await app.call('retention.eraseOldData', { kind: 'guests', ids: [guest.id] })).erased).toBe(0);
    // Le sous-élément parti, l'invité est proposé à son tour.
    await app.call('retention.eraseOldData', { kind: 'guests', ids: [child.id] });
    expect((await list('guests')).map((e) => e.id)).toContain(guest.id);
  });

  it('réponses : la recherche passe par l’index des sous-éléments, jamais par tous les éléments pour chaque fiche', async () => {
    const asked: string[] = [];
    const base = db();
    const read = base.all.bind(base);
    base.all = ((sql: string, ...p: never[]) => (asked.push(sql), read(sql, ...p))) as typeof base.all;
    await app.call('retention.setOldData', { kind: 'answers', months: 6 });
    base.all = read as typeof base.all;
    const sql = asked.filter((x) => x.includes('form_receipts'));
    expect(sql.length).toBeGreaterThan(0);
    for (const x of sql) {
      const plan = base.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${x}`).map((r) => r.detail);
      expect(plan.find((d) => /\bc\b/.test(d))).toMatch(/SEARCH c USING .*INDEX items_parent \(project_id=\? AND parent_id=\?/);
    }
  });

  it('un projet clos, ou un événement sans date, n’est pas proposé', async () => {
    const { projectId } = await event();
    const cur = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.close', { id: projectId, rev: cur.rev, kind: 'derogation', comment: 'Terminé' });
    const undated = (await app.call('projects.create', { name: 'Sans date', methodKey: 'pret.evenement' })).id;
    await make(undated, 'invite', 'Invité', { nom: NAME });
    at('2027-01-01');
    expect((await all()).guests).toBe(0);
  });

  it('un projet prêté n’est pas proposé, ni les envois d’un projet partagé', async () => {
    const { projectId, guest } = await event();
    send(projectId, 'ancien', '2026-01-10');
    at('2027-01-01');
    expect(await all()).toMatchObject({ guests: 2, sends: 1 });
    db().run("INSERT INTO team_scopes (scope, descriptor, of_project, since) VALUES ('p', '{}', ?, '2026-01-01')", projectId);
    expect(await state()).toMatchObject({ guests: 2, sends: 0 });
    db().run("INSERT INTO project_relays (id, project_id, role, kind, state, offer_id, opened_at) VALUES ('relais-1', ?, 'gave', 'lend', 'open', 'offre-1', '2026-02-01T00:00:00.000Z')", projectId);
    expect(await state()).toMatchObject({ guests: 0, sends: 0 });
    expect((await app.call('retention.eraseOldData', { kind: 'guests', ids: [guest.id] })).erased).toBe(0);
  });

  it('réponses : sondage clos, et fiche de formulaire terminée seulement', async () => {
    const projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const survey = async (answered: string) => {
      const d = await app.call('survey.create', { projectId, mode: 'named', questionnaire: fromTemplate('satisfaction') });
      const o = await app.call('survey.open', { id: d.id, rev: d.rev });
      await app.call('survey.answer', { surveyId: d.id, respondentName: answered, answers: { note: 4, commentaire: 'Très clair' } });
      return o;
    };
    const closed = await survey(NAME);
    await survey('Alix Roc');
    await app.call('survey.close', { id: closed.id, rev: (await app.call('survey.get', { id: closed.id })).rev });

    const type = (await app.call('projects.get', { id: projectId })).method.definition.objectTypes.find((t) => t.key === 'action')!;
    const definition = starterForm({ kind: 'item', typeKey: 'action' }, itemSlots(type));
    const form = await app.call('form.save', { projectId, definition });
    const page = (await app.call('form.exportFile', { id: form.id, kind: 'page', targetPath: join(env.root, 'f') })).path;
    mkdirSync(join(env.workspacesDir, 'sources'), { recursive: true });
    const reply = join(env.workspacesDir, 'sources', 'r.posreponse');
    writeFileSync(reply, pageResponse(readFileSync(page, 'utf8'), NAME, { [definition.questionnaire.questions[0]!.field.key]: 'Un siège adapté' }));
    const read = await app.call('form.readResponse', { projectId, filePath: reply });
    const filed = await app.call('form.acceptResponse', { formId: form.id, filePath: reply, digest: read.digest, title: read.title, fields: read.fields });

    at('2026-09-01');
    expect((await all()).answers).toBe(1);
    // Terminée : elle est proposée à son tour.
    const flow = type.workflow!;
    const done = (await app.call('projects.get', { id: projectId })).method.definition.workflows.find((w) => w.key === flow)!.states.find((x) => x.category === 'done')!.key;
    db().run('UPDATE items SET state = ? WHERE id = ?', done, filed.id);
    const found = await list('answers');
    expect(found.map((e) => e.detail).sort()).toEqual([`Fiche ${filed.ref}, créée par un formulaire`, `Sondage « ${closed.title} »`].sort());
    expect(await app.call('retention.eraseOldData', { kind: 'answers', ids: found.map((e) => e.id) })).toMatchObject({ erased: 2, refused: [] });
    expect([traces('siège adapté'), traces(NAME)]).toEqual([[], []]);
    expect(traces('Alix Roc').length).toBeGreaterThan(0);
    expect(verifyEventChain(db())).toMatchObject({ altered: 0 });
  });

  it('un invité inscrit par un formulaire, ou ajouté après le programme, ne part pas trop tôt', async () => {
    const { projectId, guest } = await event();
    // Inscrit par un formulaire, et « Vient » est un état terminé : la règle des réponses ne le prend pas.
    db().run("INSERT INTO form_receipts (id, project_id, form, digest, item, at) VALUES ('recu', ?, 'f', 'd', ?, '2026-01-10T10:00:00.000Z')", projectId, guest.id);
    const cur = (await app.call('projects.get', { id: projectId })).method.definition;
    const coming = cur.workflows.find((w) => w.key === cur.objectTypes.find((t) => t.key === 'invite')!.workflow)!.states.find((x) => x.category === 'done')!.key;
    db().run('UPDATE items SET state = ? WHERE id = ?', coming, guest.id);
    at('2026-07-20');
    expect(await all()).toMatchObject({ guests: 0, answers: 0 });
    // Ajouté après la fin du programme, pour une prochaine fois : sa durée part de son ajout.
    const next = await make(projectId, 'invite', 'Invité', { nom: 'Noé Prune' });
    at('2026-09-01');
    expect((await list('guests')).map((e) => e.id)).not.toContain(next.id);
    expect((await state())).toMatchObject({ guests: 2, answers: 0 });
    at('2027-01-20');
    expect((await list('guests')).find((e) => e.id === next.id)).toMatchObject({ on: '2026-07-20' });
    // Un temps sans date peut être à venir : plus rien n'est proposé. Annulé, il ne compte plus.
    const undated = await make(projectId, 'temps_fort', 'Remise des prix');
    expect((await state()).guests).toBe(0);
    const off = cur.workflows.find((w) => w.key === cur.objectTypes.find((t) => t.key === 'temps_fort')!.workflow)?.states.find((x) => x.category === 'cancelled')?.key;
    if (off) {
      db().run('UPDATE items SET state = ? WHERE id = ?', off, undated.id);
      expect((await state()).guests).toBe(3);
    }
  });

  it('invitation à un événement à venir : sa trace reste jusqu’au dernier jour du programme', async () => {
    const { projectId, guest } = await event();
    await make(projectId, 'temps_fort', 'Remise des prix', { date_temps: '2026-12-01' });
    send(projectId, 'invite', '2026-01-10', guest.id);
    at('2026-09-01');
    expect((await all()).sends).toBe(0);
    at('2026-12-02');
    expect((await state()).sends).toBe(1);
  });

  it('effacement refusé après la mise à la corbeille : la fiche revient', async () => {
    const { projectId, guest } = await event();
    at('2026-09-01');
    await all();
    db().run("CREATE TRIGGER panne BEFORE INSERT ON trash_purges BEGIN SELECT RAISE(ABORT, 'essai de panne'); END");
    const r = await app.call('retention.eraseOldData', { kind: 'guests', ids: [guest.id] });
    expect(r).toMatchObject({ erased: 0, refused: [{ label: NAME }] });
    expect(r.refused[0]!.reason).not.toContain('Éléments supprimés');
    expect((await app.call('items.get', { id: guest.id })).deletedAt).toBeNull();
    db().run('DROP TRIGGER panne');
    // Partagé avec l'équipe : l'écran doit pouvoir dire que l'effacement vaut pour tous.
    db().run("INSERT INTO team_scopes (scope, descriptor, of_project, since) VALUES ('p', '{}', ?, '2026-01-01')", projectId);
    db().run("INSERT INTO team_self (id, status, team_id, name, root, member_id, device_id, device_label, since) VALUES (1, 'active', 't', 'Équipe', 'r', 'm', 'd', 'PC', '2026-01-01')");
    expect((await list('guests')).every((e) => e.shared)).toBe(true);
  });

  it('envois : effacés ici et au Journal, sauf l’invitation à une réunion à venir', async () => {
    const projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const coming = (await app.call('meetings.schedule', { projectId, title: 'Bilan', date: '2026-12-01' })).meeting.id;
    const past = (await app.call('meetings.schedule', { projectId, title: 'Point', date: '2026-02-01' })).meeting.id;
    send(projectId, 'ancien', '2026-01-10');
    send(projectId, 'passee', '2026-01-10', past, true);
    send(projectId, 'avenir', '2026-01-10', coming);
    send(projectId, 'recent', '2026-08-20');
    at('2026-09-01');
    expect((await all()).sends).toBe(2);
    const found = await list('sends');
    expect(found.find((e) => e.id === 'ancien')).toMatchObject({ label: 'Objet ancien', detail: 'À qd77@exemple.test, roc@exemple.test' });
    expect(() => db().run("DELETE FROM connector_mail_sends WHERE id = 'ancien'")).toThrow('IMMUTABLE');
    expect((await app.call('retention.eraseOldData', { kind: 'sends', ids: ['ancien', 'passee', 'recent', 'avenir'] })).erased).toBe(2);
    expect([traces('Objet ancien'), traces('Objet passee')]).toEqual([[], []]);
    expect(traces('Objet recent')).toEqual(['connector_mail_sends', 'events']);
    expect(traces('Objet avenir')).toEqual(['connector_mail_sends', 'events']);
    // Les protections sont remises, et le Journal se vérifie.
    expect(() => db().run("DELETE FROM connector_mail_sends WHERE id = 'recent'")).toThrow('IMMUTABLE');
    expect(verifyEventChain(db())).toMatchObject({ altered: 0, purged: 2 });
    expect(db().get<{ data: string }>("SELECT data FROM events WHERE action = 'purged' AND entity_kind = 'project'")!.data).toContain('Suppression définitive : 2 envois');
  });

  it('assistant : la question et la réponse partent, la trace reste', async () => {
    for (const [id, day] of [['a', '2026-01-10'], ['b', '2026-08-20']] as const)
      db().run("INSERT INTO provider_answers (id, run_id, scope_project_id, by_name, assistant, task, question, answer, sources, warnings, context_reads, at, deleted_at) VALUES (?, ?, NULL, 'Testeur', 'portfolio', 'question', ?, 'Réponse', '{}', '[]', '[]', ?, NULL)", id, `run-${id}`, `Que dit ${NAME} ?`, `${day}T10:00:00.000Z`);
    at('2026-09-01');
    expect((await all()).assistant).toBe(1);
    expect((await app.call('retention.eraseOldData', { kind: 'assistant', ids: ['a', 'b'] })).erased).toBe(1);
    expect(db().all("SELECT id, question, deleted_at IS NULL AS kept FROM provider_answers ORDER BY id")).toEqual([{ id: 'a', question: '', kept: 0 }, { id: 'b', question: `Que dit ${NAME} ?`, kept: 1 }]);
  });

  it('assistant : rien d’un projet clos, gelé, prêté ou supprimé, ni d’une réponse qui cite un projet gelé', async () => {
    const names = ['ouvert', 'clos', 'gele', 'prete', 'supprime'] as const;
    const ids: Record<string, string> = {};
    for (const name of names) ids[name] = (await app.call('projects.create', { name, methodKey: 'builtin.simple' })).id;
    const ask = (id: string, projectId: string | null, cites: string | null = null) =>
      db().run("INSERT INTO provider_answers (id, run_id, scope_project_id, by_name, assistant, task, question, answer, sources, warnings, context_reads, at, deleted_at) VALUES (?, ?, ?, 'Testeur', 'portfolio', 'question', ?, 'Réponse', ?, '[]', '[]', '2026-01-10T10:00:00.000Z', NULL)", id, `run-${id}`, projectId, `Question ${id}`, JSON.stringify({ sources: cites ? [{ projectId: cites }] : [] }));
    for (const name of names) ask(name, ids[name]!);
    ask('tous', null);
    ask('tous-gele', null, ids.gele);
    const rev = async (id: string) => (await app.call('projects.get', { id })).project.rev;
    await app.call('projects.close', { id: ids.clos!, rev: await rev(ids.clos!), kind: 'approved', comment: 'Terminé' });
    db().run("INSERT INTO retention_holds (project_id, reason, held_at, held_by) VALUES (?, 'Contentieux', '2026-02-01', 'Testeur')", ids.gele);
    db().run("INSERT INTO project_relays (id, project_id, role, kind, state, offer_id, opened_at) VALUES ('relais-1', ?, 'gave', 'lend', 'open', 'offre-1', '2026-02-01T00:00:00.000Z')", ids.prete);
    db().run("UPDATE projects SET deleted_at = '2026-02-01T00:00:00.000Z' WHERE id = ?", ids.supprime);
    at('2026-09-01');
    expect((await all()).assistant).toBe(2);
    expect((await list('assistant')).map((e) => e.id).sort()).toEqual(['ouvert', 'tous']);
    expect((await app.call('retention.eraseOldData', { kind: 'assistant', ids: [...names, 'tous', 'tous-gele'] })).erased).toBe(2);
    expect(db().all<{ id: string }>('SELECT id FROM provider_answers WHERE deleted_at IS NULL ORDER BY id').map((r) => r.id)).toEqual(['clos', 'gele', 'prete', 'supprime', 'tous-gele']);
  });
});
