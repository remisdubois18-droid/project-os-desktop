/**
 * SONDAGES, tranche 6 — anonymat prouvé (résultats attendus 12 à 15 de la fiche) : schéma des bulletins, fichier du projet
 * (un texte repère unique saisi dans un bulletin anonyme n'en sort pas). Les essais en espace d'équipe ont été retirés avec
 * le mode équipe (D-313).
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fromTemplate } from '../../src/core/surveys';
import { fileContains, filesContaining } from '../fixtures/sondages/fichiers';
import { testEnv, type TestEnv } from '../helpers/backend';
import { relayKit, type RelayKit } from './f3-montage';

let env: TestEnv | undefined;
let kit: RelayKit | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
  kit?.env.cleanup();
  kit = undefined;
});

const Q = fromTemplate('satisfaction');

describe('SONDAGES — schéma des bulletins (résultat attendu 13)', () => {
  it('colonnes : identifiant, sondage, question, valeur — rien d’autre ; identifiants aléatoires, sans rapport avec l’ordre d’arrivée', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'A'), name: 'A' });
    const db = a.requireSession().db;
    const columns = db.all<{ name: string; type: string; pk: number }>(`PRAGMA table_info(survey_ballot_answers)`);
    expect(columns.map((c) => c.name)).toEqual(['id', 'survey_id', 'question', 'value']);
    // L'identifiant EST le numéro de ligne de SQLite (INTEGER PRIMARY KEY) : aucun numéro caché ne garde l'ordre d'arrivée.
    expect(columns[0]).toMatchObject({ name: 'id', type: 'INTEGER', pk: 1 });
    expect(db.all<{ name: string }>(`PRAGMA table_info(survey_ballot_counts)`).map((c) => c.name)).toEqual(['survey_id', 'count']);
    // Aucune clé étrangère, aucun déclencheur, aucune séquence automatique.
    expect(db.all(`PRAGMA foreign_key_list(survey_ballot_answers)`)).toEqual([]);
    expect(db.all(`SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name LIKE 'survey_ballot_%'`)).toEqual([]);
    expect(db.get<{ sql: string }>(`SELECT sql FROM sqlite_master WHERE name = 'survey_ballot_answers'`)!.sql).not.toMatch(/AUTOINCREMENT/i);

    const project = await a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const draft = await a.call('survey.create', { projectId: project.id, mode: 'anonymous', questionnaire: fromTemplate('satisfaction') });
    const open = await a.call('survey.open', { id: draft.id, rev: draft.rev, station: draft.station });
    // Douze bulletins dont le commentaire dit le rang d'arrivée (pour l'essai seulement).
    for (let i = 0; i < 12; i++) await a.call('survey.castBallot', { id: open.id, answers: { note: 3, duree: true, commentaire: `rang-${String(i).padStart(2, '0')}` } });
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

describe('SONDAGES — fichier du projet (espace individuel)', () => {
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
