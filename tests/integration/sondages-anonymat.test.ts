import { afterEach, describe, expect, it } from 'vitest';
import { fromTemplate } from '../../src/core/surveys';
import { dump, sync, world, type World } from '../fixtures/sondages/monde';

let w: World | undefined;
afterEach(async () => {
  await w?.close();
  w = undefined;
});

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
