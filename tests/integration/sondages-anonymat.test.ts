/**
 * SONDAGES, tranche 6 — anonymat prouvé (résultats attendus 12 à 15 de la fiche). Espace d'équipe **inscrit** (deux postes et un
 * point réels) : c'est là que le journal de la synchronisation est tenu. Un texte repère unique est saisi dans un bulletin
 * anonyme, puis cherché partout : historique, journal de la synchronisation, dossier de récupération, point, autre poste,
 * fichier du projet, export de l'espace, journal technique, fichiers du poste.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { fromTemplate } from '../../src/core/surveys';
import { fileContains, filesContaining } from '../fixtures/sondages/fichiers';
import { dump, rowsWith, sync, tablesWith, world, type World } from '../fixtures/sondages/monde';
import { relayKit, type RelayKit } from './f3-montage';

let w: World | undefined;
let kit: RelayKit | undefined;
afterEach(async () => {
  await w?.close();
  w = undefined;
  kit?.env.cleanup();
  kit = undefined;
});

const Q = fromTemplate('satisfaction');
const DB_OF_A = (path: string) => /espaces[\\/]A[\\/]workspace\.sqlite(-journal)?$/.test(path);
const eventsOf = (x: BackendApp) => x.requireSession().db.all<{ action: string; data: string | null }>(`SELECT action, data FROM events ORDER BY rowid`);
const opsOf = (x: BackendApp) => x.requireSession().db.all<{ method: string; params: string | null; state: string }>(`SELECT method, params, state FROM sync_ops ORDER BY rowid`);
const defRow = (x: BackendApp, id: string) => JSON.stringify(x.requireSession().db.get(`SELECT * FROM survey_defs WHERE id = ?`, id) ?? null);
const count = (x: BackendApp, table: string) => Number(x.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n);

/** Projet partagé à Nina, sondage anonyme ouvert sur A (poste de l'urne), synchronisé partout. */
async function openedOnA(world: World, threshold?: number) {
  const project = await world.a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
  await world.a.call('access.shareProject', { projectId: project.id, accountId: world.nina.id, level: 'write' });
  const draft = await world.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: Q, ...(threshold ? { threshold } : {}) });
  const open = await world.a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
  await sync(world.a);
  await sync(world.n);
  return { project, open };
}

/** Export des données de l'espace, en clair, avec ou sans le masquage des noms. */
async function exported(x: BackendApp, dir: string, name: string, anonymizeOthers: boolean): Promise<string> {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, name);
  await x.call('backup.exportData', { destination: path, plain: true, ...(anonymizeOthers ? { privacy: { anonymizeOthers: true } } : {}) });
  return path;
}

const BALLOT_TABLES = ['survey_ballot_answers', 'survey_ballot_counts'];

describe('SONDAGES — schéma des bulletins (résultat attendu 13)', () => {
  it('colonnes : identifiant, sondage, question, valeur — rien d’autre ; identifiants aléatoires, sans rapport avec l’ordre d’arrivée', async () => {
    w = await world();
    const db = w.a.requireSession().db;
    const columns = db.all<{ name: string; type: string; pk: number }>(`PRAGMA table_info(survey_ballot_answers)`);
    expect(columns.map((c) => c.name)).toEqual(['id', 'survey_id', 'question', 'value']);
    // L'identifiant EST le numéro de ligne de SQLite (INTEGER PRIMARY KEY) : aucun numéro caché ne garde l'ordre d'arrivée.
    expect(columns[0]).toMatchObject({ name: 'id', type: 'INTEGER', pk: 1 });
    expect(db.all<{ name: string }>(`PRAGMA table_info(survey_ballot_counts)`).map((c) => c.name)).toEqual(['survey_id', 'count']);
    // Aucune clé étrangère, aucun déclencheur, aucune séquence automatique.
    expect(db.all(`PRAGMA foreign_key_list(survey_ballot_answers)`)).toEqual([]);
    expect(db.all(`SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name LIKE 'survey_ballot_%'`)).toEqual([]);
    expect(db.get<{ sql: string }>(`SELECT sql FROM sqlite_master WHERE name = 'survey_ballot_answers'`)!.sql).not.toMatch(/AUTOINCREMENT/i);

    const project = await w.a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: fromTemplate('satisfaction') });
    const open = await w.a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
    // Douze bulletins dont le commentaire dit le rang d'arrivée (pour l'essai seulement).
    for (let i = 0; i < 12; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 3, duree: true, commentaire: `rang-${String(i).padStart(2, '0')}` } });
    const rows = db.all<{ id: number; rid: number; question: string; value: string }>(`SELECT id, rowid AS rid, question, value FROM survey_ballot_answers ORDER BY rowid`);
    expect(rows).toHaveLength(36);
    for (const r of rows) {
      expect(r.id).toBe(r.rid);
      expect(Number.isSafeInteger(r.id) && r.id > 0).toBe(true);
    }
    // Lus « par numéro de ligne », les commentaires ne sortent pas dans l'ordre d'arrivée (12 ! ordres possibles).
    const byRowid = rows.filter((r) => r.question === 'commentaire').map((r) => JSON.parse(r.value) as string);
    expect(byRowid).not.toEqual([...byRowid].sort());
    // Les trois lignes d'un même bulletin ne sont pas voisines : aucun bulletin ne se reconstitue par proximité.
    const ids = rows.map((r) => r.id);
    expect(new Set(ids).size).toBe(36);
    expect(Math.max(...ids) - Math.min(...ids)).toBeGreaterThan(1_000_000);
    // Les valeurs ne portent que la réponse : ni nom, ni heure.
    expect(JSON.stringify(rows)).not.toMatch(/Camille|20\d\d-\d\d-\d\d/);
  });
});

describe('SONDAGES — anonymat, espace d’équipe inscrit', () => {
  it('dix bulletins : rien ne change hors des deux tables de bulletins du poste', async () => {
    w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const draft = await w.a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: fromTemplate('satisfaction') });
    expect(draft.station).toEqual(expect.any(String));
    const open = await w.a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
    await sync(w.a);
    const before = dump(w.a, BALLOT_TABLES);
    for (let i = 0; i < 10; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 1 + (i % 5), duree: i % 2 === 0, commentaire: `Repère ${i}` } });
    const after = dump(w.a, BALLOT_TABLES);
    for (const t of Object.keys(after)) expect(after[t], t).toEqual(before[t]);
    expect((await w.a.call('survey.get', { id: open.id })).responses).toBe(10);
  });
});

describe('SONDAGES — essai du repère (résultat attendu 12)', () => {
  const REPERE = 'REPERE-ANONYME-7f3a9c41';

  it('avant la clôture : le repère n’est que dans la table des bulletins du poste de l’urne', async () => {
    w = await world();
    const { open } = await openedOnA(w);
    for (let i = 0; i < 5; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 4, duree: true, commentaire: i === 2 ? REPERE : `Avis ${i}` } });
    await sync(w.a);
    await sync(w.n);
    await sync(w.a);
    // Poste de l'urne : la seule table qui porte le repère est celle des bulletins.
    expect(tablesWith(w.a, REPERE)).toEqual(['survey_ballot_answers']);
    // Historique, journal de la synchronisation, dossier de récupération : rien, nommément.
    for (const table of ['events', 'sync_ops', 'sync_recovery_items', 'survey_defs']) expect(rowsWith(w.a, table, REPERE), table).toEqual([]);
    expect(JSON.stringify(opsOf(w.a))).not.toContain('castBallot');
    // Ce que reçoivent le point et l'autre poste : rien.
    expect(tablesWith(w.p, REPERE)).toEqual([]);
    expect(tablesWith(w.n, REPERE)).toEqual([]);
    expect([count(w.p, 'survey_ballot_answers'), count(w.n, 'survey_ballot_answers'), count(w.p, 'survey_ballot_counts'), count(w.n, 'survey_ballot_counts')]).toEqual([0, 0, 0, 0]);
    const out = join(w.env.root, 'sorties');
    // Tous les fichiers du montage (réglages et journal technique des trois applications, point, poste B, archives) : rien,
    // hors du fichier de la base du poste de l'urne.
    expect(filesContaining(w.env.root, REPERE, DB_OF_A)).toEqual([]);
    // Demande SONDAGES-D2 servie à l'intégration (D-260) : les tables des bulletins sont propres au poste
    // (`STATION_ONLY_TABLES`), donc l'export de l'espace, avec ou sans le masquage des noms, ne les contient pas, même
    // sondage ouvert. La sauvegarde complète, elle, les garde (réponse du propriétaire : « Garder et prévenir »).
    for (const anonymize of [false, true]) {
      const path = await exported(w.a, out, `export-${anonymize}.json`, anonymize);
      const text = readFileSync(path, 'utf8');
      expect(text.includes(REPERE), `export, masquage ${anonymize}`).toBe(false);
      expect(text.includes('survey_ballot'), `export, masquage ${anonymize}`).toBe(false);
    }
  });

  it('après la clôture au-dessus du seuil : le repère n’est que dans le résultat figé du sondage et dans l’opération de clôture', async () => {
    w = await world();
    const { open } = await openedOnA(w);
    const texts = Array.from({ length: 12 }, (_, i) => (i === 5 ? REPERE : `rang-${String(i).padStart(2, '0')}`));
    for (const t of texts) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 4, duree: true, commentaire: t } });
    const eventsBefore = eventsOf(w.a).length;
    const opsBefore = opsOf(w.a).length;
    await w.a.call('survey.close', { id: open.id, rev: open.rev });
    // Une seule écriture répliquée, sous le nom de l'opération de rejeu ; un seul événement, sans contenu.
    const newOps = opsOf(w.a).slice(opsBefore);
    expect(newOps.map((o) => o.method)).toEqual(['survey.recordClosing']);
    expect(newOps[0]!.params).toContain(REPERE);
    const newEvents = eventsOf(w.a).slice(eventsBefore);
    expect(newEvents.map((e) => e.action)).toEqual(['survey.closed']);
    expect(newEvents[0]!.data).toContain('12 réponses');
    expect(JSON.stringify(newEvents)).not.toContain(REPERE);
    // Poste de l'urne : résultat du sondage et journal de la synchronisation, rien d'autre ; bulletins supprimés.
    expect(tablesWith(w.a, REPERE).sort()).toEqual(['survey_defs', 'sync_ops']);
    expect([count(w.a, 'survey_ballot_answers'), count(w.a, 'survey_ballot_counts')]).toEqual([0, 0]);
    // Liste mélangée avant d'être figée, sans heure ni rang.
    const results = JSON.parse(w.a.requireSession().db.get<{ results: string }>('SELECT results FROM survey_defs WHERE id = ?', open.id)!.results) as { questions: { key: string; texts?: string[] }[] };
    const frozen = results.questions.find((q) => q.key === 'commentaire')!.texts!;
    expect([...frozen].sort()).toEqual([...texts].sort());
    expect(frozen).not.toEqual(texts);
    expect(JSON.stringify(results)).not.toMatch(/20\d\d-\d\d-\d\d|"rank"|"order"|"at"/);
    // Le point et l'autre poste : le repère seulement sur le sondage et dans les lignes qui portent l'opération de clôture.
    await sync(w.a);
    await sync(w.n);
    for (const x of [w.p, w.n]) {
      const tables = tablesWith(x, REPERE);
      expect(tables).toContain('survey_defs');
      for (const t of tables.filter((name) => name !== 'survey_defs')) for (const row of rowsWith(x, t, REPERE)) expect(row, t).toContain('survey.recordClosing');
      expect(tables).not.toContain('events');
      expect(JSON.parse(defRow(x, open.id))).toEqual(JSON.parse(defRow(w.a, open.id)));
    }
    // Relance 1 (limite dite au guide) : retirer le sondage ensuite ne retire pas les commentaires figés de l'historique de rejeu.
    const closedRow = await w.a.call('survey.get', { id: open.id });
    await w.a.call('survey.remove', { id: open.id, rev: closedRow.rev });
    await sync(w.a);
    await sync(w.n);
    // Ils restent sur le poste de l'urne (journal de la synchronisation) et au point (journal du point) ; plus rien sur l'autre poste.
    expect([w.a, w.p, w.n].map((x) => tablesWith(x, REPERE))).toEqual([['sync_ops'], ['sync_authority_log'], []]);
    for (const [x, t] of [[w.a, 'sync_ops'], [w.p, 'sync_authority_log']] as const) for (const row of rowsWith(x, t, REPERE)) expect(row, t).toContain('survey.recordClosing');
  });

  it('la clôture mélange elle-même les commentaires : même lus dans l’ordre d’arrivée, ils ne sont pas figés dans cet ordre', async () => {
    w = await world();
    const { open } = await openedOnA(w);
    // Lignes posées à la main sous des identifiants croissants (ordre d'arrivée), comme le ferait une base sans identifiants
    // aléatoires : la seule protection restante est le mélange fait à la clôture.
    const db = w.a.requireSession().db;
    const texts = Array.from({ length: 12 }, (_, i) => `arrivee-${String(i).padStart(2, '0')}`);
    texts.forEach((t, i) => db.run('INSERT INTO survey_ballot_answers (id, survey_id, question, value) VALUES (?, ?, ?, ?)', i + 1, open.id, 'commentaire', JSON.stringify(t)));
    db.run('UPDATE survey_ballot_counts SET count = 12 WHERE survey_id = ?', open.id);
    await w.a.call('survey.close', { id: open.id, rev: open.rev });
    const frozen = (await w.a.call('survey.results', { id: open.id })).questions.find((q) => q.key === 'commentaire');
    if (frozen?.kind !== 'texts') throw new Error('commentaires attendus');
    expect([...frozen.texts].sort()).toEqual(texts);
    expect(frozen.texts).not.toEqual(texts);
  });

  it('après la clôture sous le seuil du sondage : le repère est introuvable partout, fichier de la base compris', async () => {
    w = await world();
    const { open } = await openedOnA(w);
    for (let i = 0; i < 4; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 4, commentaire: i === 1 ? REPERE : `Avis ${i}` } });
    const db = join(w.env.root, 'espaces', 'A', 'workspace.sqlite');
    expect(fileContains(db, REPERE)).toBe(true);
    await w.a.call('survey.close', { id: open.id, rev: open.rev });
    await sync(w.a);
    await sync(w.n);
    for (const x of [w.a, w.p, w.n]) expect(tablesWith(x, REPERE)).toEqual([]);
    expect((await w.n.call('survey.results', { id: open.id })).status).toBe('insufficient');
    // Effacement sécurisé : les pages libérées par la suppression des bulletins sont écrasées dans le fichier de la base.
    expect(w.a.requireSession().db.get<{ secure_delete: number }>('PRAGMA secure_delete')!.secure_delete).toBe(1);
    expect(filesContaining(w.env.root, REPERE)).toEqual([]);
    const out = join(w.env.root, 'sorties');
    for (const anonymize of [false, true]) expect(readFileSync(await exported(w.a, out, `export-${anonymize}.json`, anonymize), 'utf8')).not.toContain(REPERE);
  });

  it('question sous le seuil : son commentaire ne sort nulle part, même si le sondage a assez de bulletins', async () => {
    w = await world();
    const { open } = await openedOnA(w);
    // Six bulletins, un seul commentaire (le repère) : la question « commentaire » reste sous le seuil.
    for (let i = 0; i < 6; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 3, ...(i === 0 ? { commentaire: REPERE } : {}) } });
    const closed = await w.a.call('survey.close', { id: open.id, rev: open.rev });
    expect(closed.responses).toBe(6);
    await sync(w.a);
    await sync(w.n);
    for (const x of [w.a, w.p, w.n]) expect(tablesWith(x, REPERE)).toEqual([]);
    expect(filesContaining(w.env.root, REPERE)).toEqual([]);
    const summary = await w.n.call('survey.results', { id: open.id });
    expect(summary.questions.find((q) => q.key === 'commentaire')).toMatchObject({ kind: 'withheld' });
    expect(summary.questions.find((q) => q.key === 'note')).toMatchObject({ kind: 'number', answered: 6 });
  });
});

describe('SONDAGES — rien par bulletin, tout à la clôture (résultats attendus 14 et 15)', () => {
  it('`events`, `sync_ops` et la ligne du sondage sont identiques avant et après dix bulletins ; la vérification de l’urne n’écrit rien', async () => {
    w = await world();
    const { open } = await openedOnA(w);
    const before = { events: JSON.stringify(eventsOf(w.a)), ops: JSON.stringify(opsOf(w.a)), def: defRow(w.a, open.id), all: dump(w.a, BALLOT_TABLES) };
    expect(await w.a.call('survey.checkUrn', { id: open.id })).toEqual({ ok: true });
    for (let i = 0; i < 10; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 1 + (i % 5) } });
    expect(JSON.stringify(eventsOf(w.a))).toBe(before.events);
    expect(JSON.stringify(opsOf(w.a))).toBe(before.ops);
    expect(defRow(w.a, open.id)).toBe(before.def);
    expect(dump(w.a, BALLOT_TABLES)).toEqual(before.all);
    // Rien à envoyer : la synchronisation n'emporte aucune opération née des bulletins.
    await sync(w.a);
    expect(JSON.stringify(dump(w.p))).not.toContain('castBallot');
    expect(count(w.a, 'survey_ballot_counts')).toBe(1);
    expect(w.a.requireSession().db.get<{ count: number }>('SELECT count FROM survey_ballot_counts')!.count).toBe(10);
  });

  it('retirer un sondage ouvert supprime ses bulletins ; le rejeu d’une clôture supprime les bulletins locaux', async () => {
    w = await world();
    const { open } = await openedOnA(w);
    for (let i = 0; i < 6; i++) await w.a.call('survey.castBallot', { id: open.id, answers: { note: 4 } });
    // Bulletins égarés sur l'autre poste (copie d'un fichier de base, par exemple) : le rejeu de la clôture les supprime.
    const dbN = w.n.requireSession().db;
    dbN.run('INSERT INTO survey_ballot_answers (id, survey_id, question, value) VALUES (?, ?, ?, ?)', 123456789, open.id, 'note', '5');
    dbN.run('INSERT INTO survey_ballot_counts (survey_id, count) VALUES (?, 1)', open.id);
    await w.a.call('survey.close', { id: open.id, rev: open.rev });
    await sync(w.a);
    await sync(w.n);
    // Relance 1 : les bulletins bruts partent, leur nombre reste sur ce poste et l'écran le dit (jamais supprimés en silence).
    expect([count(w.n, 'survey_ballot_answers'), count(w.n, 'survey_ballot_counts')]).toEqual([0, 1]);
    expect(await w.n.call('survey.get', { id: open.id })).toMatchObject({ state: 'closed', uncounted: 1 });
    expect(await w.a.call('survey.get', { id: open.id })).toMatchObject({ state: 'closed', uncounted: null });
    // Le résultat reçu n'est pas recalculé : six réponses, comme sur le poste de l'urne.
    expect((await w.n.call('survey.results', { id: open.id })).responses).toBe(6);

    // Second sondage, retiré ouvert.
    const d = await w.a.call('survey.create', { projectId: open.projectId, mode: 'anonymous', questionnaire: Q });
    const o = await w.a.call('survey.open', { id: d.id, rev: d.rev, station: d.station });
    await w.a.call('survey.castBallot', { id: o.id, answers: { note: 2, commentaire: 'À retirer' } });
    await w.a.call('survey.remove', { id: o.id, rev: o.rev });
    expect([count(w.a, 'survey_ballot_answers'), count(w.a, 'survey_ballot_counts')]).toEqual([0, 0]);
    expect(tablesWith(w.a, 'À retirer')).toEqual([]);
  });
});

describe('SONDAGES — fichier du projet (espace individuel ; refusé en espace d’équipe)', () => {
  it('fichier du projet : le sondage voyage, jamais les bulletins ; après la clôture, seulement le résultat figé', async () => {
    kit = await relayKit();
    const REPERE = 'REPERE-FICHIER-9d04b7';
    const app = kit.paul.app;
    const projectId = kit.seed.projectId;
    const out = join(kit.env.root, 'sorties');
    mkdirSync(out, { recursive: true });
    const build = async (name: string) => {
      const path = join(out, name);
      await app.call('projectfile.build', { projectId, filePath: path, plain: true });
      return path;
    };
    // Sous le seuil : avant comme après la clôture, le repère n'est dans aucun fichier du projet.
    const d1 = await app.call('survey.create', { projectId, mode: 'anonymous', questionnaire: Q });
    const o1 = await app.call('survey.open', { id: d1.id, rev: d1.rev, station: d1.station });
    for (let i = 0; i < 4; i++) await app.call('survey.castBallot', { id: o1.id, answers: { note: 4, commentaire: i === 0 ? REPERE : `Avis ${i}` } });
    const open1 = await build('ouvert.posprojet');
    expect(fileContains(open1, o1.id)).toBe(true);
    expect(fileContains(open1, REPERE)).toBe(false);
    expect(fileContains(open1, 'survey_ballot')).toBe(false);
    await app.call('survey.close', { id: o1.id, rev: o1.rev });
    expect(fileContains(await build('sous-le-seuil.posprojet'), REPERE)).toBe(false);
    // Au-dessus du seuil : le résultat figé (commentaires compris) voyage avec le sondage ; toujours aucune table de bulletins.
    const d2 = await app.call('survey.create', { projectId, mode: 'anonymous', questionnaire: Q });
    const o2 = await app.call('survey.open', { id: d2.id, rev: d2.rev, station: d2.station });
    for (let i = 0; i < 6; i++) await app.call('survey.castBallot', { id: o2.id, answers: { note: 4, commentaire: i === 0 ? REPERE : `Avis ${i}` } });
    expect(fileContains(await build('ouvert-2.posprojet'), REPERE)).toBe(false);
    await app.call('survey.close', { id: o2.id, rev: o2.rev });
    const closed = await build('clos.posprojet');
    expect(fileContains(closed, REPERE)).toBe(true);
    expect(fileContains(closed, 'survey_ballot')).toBe(false);
  });

  it('projet donné avec un sondage anonyme ouvert : les bulletins restent chez celui qui a donné', async () => {
    kit = await relayKit();
    const REPERE = 'REPERE-DON-51c2e8';
    const app = kit.paul.app;
    const projectId = kit.seed.projectId;
    const d = await app.call('survey.create', { projectId, mode: 'anonymous', questionnaire: Q });
    const open = await app.call('survey.open', { id: d.id, rev: d.rev, station: d.station });
    for (let i = 0; i < 3; i++) await app.call('survey.castBallot', { id: open.id, answers: { note: 4, commentaire: i === 0 ? REPERE : `Avis ${i}` } });
    await app.call('projectfile.give', { projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    expect(kit.files().length).toBeGreaterThan(0);
    // Le dossier partagé (fichier donné) ne porte ni le repère ni une table de bulletins ; le sondage, lui, y est.
    expect(filesContaining(kit.shared, REPERE)).toEqual([]);
    expect(filesContaining(kit.shared, 'survey_ballot')).toEqual([]);
    expect(filesContaining(kit.shared, open.id).length).toBeGreaterThan(0);
    // Chez celui qui a donné, les bulletins sont toujours là.
    expect(Number(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM survey_ballot_answers')!.n)).toBe(6);
  });
});
