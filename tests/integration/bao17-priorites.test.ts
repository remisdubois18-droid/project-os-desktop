/**
 * BAO-17 (D-259), étape 2 — priorités du portefeuille sur le produit assemblé (backend réel, base réelle) :
 * - aucun critère d'office (R-06, Q1) ; critères de l'espace tracés à l'historique (auteur, heure, avant, après) ;
 * - valeurs bornées (note entière 1 à 5, poids 1 à 10, nom d'une ligne, 80 signes, 20 critères actifs au plus) ;
 * - score pondéré et rang proposé ; note manquante : « incomplet », sans score ni rang (jamais 0) ; ex aequo ;
 * - critère mis de côté : hors du score, notes gardées, « Remettre » ; noter sur un critère mis de côté : refus ;
 * - `setScore` : seule `portfolio_scores` change — empreinte des tables `projects` et `items` identique avant et après ;
 *   l'événement à l'historique du projet ne porte ni note ni critère (« Note de priorité modifiée », Q2) ;
 * - projet clôturé : note refusée (`assertWritable`) ;
 * - droits : lecture seule du groupe portefeuille → écritures refusées ; compte qui voit un projet par un type, sans sa
 *   fiche : ni note ni score (« non lues ») ; compte qui ne voit pas un projet : pas de ligne ; aucun refus inscrit par la
 *   lecture.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string, nature: 'read' | 'write' = 'read'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });
const readType = (typeKey: string, projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey, projectId } });

async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple', code: 'ALP' });
  const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const gamma = await app.call('projects.create', { name: 'Gamma', methodKey: 'builtin.simple' });
  await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action d’Alpha', fields: { echeance: '2026-12-01' } });
  return { app, alpha, beta, gamma };
}

const fingerprint = (app: BackendApp) => {
  const db = app.requireSession().db;
  return JSON.stringify([db.all('SELECT * FROM projects ORDER BY id'), db.all('SELECT * FROM items ORDER BY id')]);
};
const denials = (app: BackendApp) => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;

async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

describe('BAO-17 — priorités du portefeuille', () => {
  it('aucun critère d’office ; score pondéré, rang proposé, ex aequo, incomplet ; critère mis de côté puis remis', async () => {
    const w = await world();
    const empty = await w.app.call('portfolio.priorities', {});
    expect(empty.criteria).toEqual([]);
    expect(empty.rows.map((r) => [r.name, r.state, r.score])).toEqual([
      ['Alpha', 'no_criteria', null],
      ['Beta', 'no_criteria', null],
      ['Gamma', 'no_criteria', null],
    ]);
    expect(empty.bounds).toEqual({ score: { min: 1, max: 5 }, weight: { min: 1, max: 10 } });

    const valeur = await w.app.call('portfolio.saveCriterion', { name: '  Valeur  ', weight: 3, direction: 'higher_better', position: 0 });
    const risque = await w.app.call('portfolio.saveCriterion', { name: 'Risque', weight: 1, direction: 'higher_worse', position: 1 });
    expect([valeur.name, valeur.weight, valeur.archivedAt]).toEqual(['Valeur', 3, null]);
    // Alpha : 5 / 1 → 100 ; Beta : 3 / 5 → 37,5 ; Gamma : 3 / 5 → 37,5 (ex aequo) ; puis Gamma incomplète.
    for (const [p, v, r] of [
      [w.alpha.id, 5, 1],
      [w.beta.id, 3, 5],
      [w.gamma.id, 3, 5],
    ] as const) {
      await w.app.call('portfolio.setScore', { projectId: p, criterionId: valeur.id, score: v });
      await w.app.call('portfolio.setScore', { projectId: p, criterionId: risque.id, score: r });
    }
    let pr = await w.app.call('portfolio.priorities', {});
    expect(pr.rows.map((r) => [r.name, r.state, r.score, r.rank, r.tied])).toEqual([
      ['Alpha', 'complete', 100, 1, false],
      ['Beta', 'complete', 37.5, 2, true],
      ['Gamma', 'complete', 37.5, 2, true],
    ]);
    expect(pr.rows[1]!.detail).toEqual([
      { criterionId: valeur.id, score: 3, value: 0.5, contribution: 37.5 },
      { criterionId: risque.id, score: 5, value: 0, contribution: 0 },
    ]);
    await w.app.call('portfolio.setScore', { projectId: w.gamma.id, criterionId: risque.id, score: null });
    pr = await w.app.call('portfolio.priorities', {});
    expect(pr.rows.map((r) => [r.name, r.state, r.score, r.rank, r.rated, r.total])).toEqual([
      ['Alpha', 'complete', 100, 1, 2, 2],
      ['Beta', 'complete', 37.5, 2, 2, 2],
      ['Gamma', 'incomplete', null, null, 1, 2],
    ]);
    expect(w.app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM portfolio_scores WHERE project_id = ?', w.gamma.id)!.n).toBe(1);

    // Mis de côté : hors du score (valeur seule : Alpha 100, Beta 50, Gamma 50), notes gardées ; noter dessus : refus.
    const archived = await w.app.call('portfolio.archiveCriterion', { id: risque.id, archived: true });
    expect(archived.archivedAt).not.toBeNull();
    pr = await w.app.call('portfolio.priorities', {});
    expect(pr.rows.map((r) => [r.name, r.state, r.score, r.rank])).toEqual([
      ['Alpha', 'complete', 100, 1],
      ['Beta', 'complete', 50, 2],
      ['Gamma', 'complete', 50, 2],
    ]);
    expect(pr.rows[0]!.scores).toEqual({ [valeur.id]: 5, [risque.id]: 1 });
    expect(pr.criteria.map((c) => [c.name, c.archivedAt !== null])).toEqual([
      ['Valeur', false],
      ['Risque', true],
    ]);
    await expect(w.app.call('portfolio.setScore', { projectId: w.alpha.id, criterionId: risque.id, score: 2 })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Retirer une note (`null`) sur un critère mis de côté est accepté (rangement) ; la note disparaît, la remise la retrouve absente.
    expect(await w.app.call('portfolio.setScore', { projectId: w.alpha.id, criterionId: risque.id, score: null })).toEqual({ projectId: w.alpha.id, criterionId: risque.id, score: null });
    expect((await w.app.call('portfolio.priorities', {})).rows[0]!.scores).toEqual({ [valeur.id]: 5 });
    await w.app.call('portfolio.archiveCriterion', { id: risque.id, archived: false });
    await w.app.call('portfolio.setScore', { projectId: w.alpha.id, criterionId: risque.id, score: 1 });
    pr = await w.app.call('portfolio.priorities', {});
    expect(pr.rows.map((r) => r.state)).toEqual(['complete', 'complete', 'incomplete']);

    // Historique de l'espace : création, modification (avant, après), mise de côté, remise ; auteur et heure.
    await w.app.call('portfolio.saveCriterion', { id: valeur.id, name: 'Valeur métier', weight: 4, direction: 'higher_better' });
    const events = w.app.requireSession().db.all<{ action: string; changes: string; actor_name: string; at: string; project_id: string | null }>(
      `SELECT action, changes, actor_name, at, project_id FROM events WHERE entity_kind = 'portfolio_criterion' ORDER BY seq`,
    );
    expect(events.map((e) => e.action)).toEqual(['portfolio.criterion_created', 'portfolio.criterion_created', 'portfolio.criterion_archived', 'portfolio.criterion_restored', 'portfolio.criterion_saved']);
    expect(events.every((e) => e.project_id === null && e.actor_name.length > 0 && e.at.length > 0)).toBe(true);
    expect(JSON.parse(events[4]!.changes)).toEqual([
      { field: 'name', before: 'Valeur', after: 'Valeur métier' },
      { field: 'weight', before: 3, after: 4 },
    ]);
    // Même valeur : rien d'écrit.
    const n = w.app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    await w.app.call('portfolio.saveCriterion', { id: valeur.id, name: 'Valeur métier', weight: 4, direction: 'higher_better' });
    await w.app.call('portfolio.setScore', { projectId: w.alpha.id, criterionId: valeur.id, score: 5 });
    expect(w.app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBe(n);
  }, 60_000);

  it('valeurs bornées : note, poids, nom, nombre de critères actifs, doublon', async () => {
    const w = await world();
    const c = await w.app.call('portfolio.saveCriterion', { name: 'Urgence', weight: 2, direction: 'higher_better', position: 0 });
    for (const score of [0, 6, 2.5]) await expect(w.app.call('portfolio.setScore', { projectId: w.alpha.id, criterionId: c.id, score })).rejects.toMatchObject({ code: 'VALIDATION' });
    for (const weight of [0, 11, 1.5]) await expect(w.app.call('portfolio.saveCriterion', { name: 'X', weight, direction: 'higher_better', position: 1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    for (const name of ['', '   ', 'a\nb', 'x'.repeat(81)]) await expect(w.app.call('portfolio.saveCriterion', { name, weight: 1, direction: 'higher_better', position: 1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(w.app.call('portfolio.saveCriterion', { name: 'urgence', weight: 1, direction: 'higher_better', position: 1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(w.app.call('portfolio.saveCriterion', { name: 'Sans rang', weight: 1, direction: 'higher_better' })).rejects.toMatchObject({ code: 'VALIDATION' });
    for (let i = 1; i < 20; i++) await w.app.call('portfolio.saveCriterion', { name: `Critère ${i}`, weight: 1, direction: 'higher_better', position: i });
    await expect(w.app.call('portfolio.saveCriterion', { name: 'Vingt et unième', weight: 1, direction: 'higher_better', position: 20 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await w.app.call('portfolio.archiveCriterion', { id: c.id, archived: true });
    const extra = await w.app.call('portfolio.saveCriterion', { name: 'Vingt et unième', weight: 1, direction: 'higher_better', position: 20 });
    // Remettre un critère quand 20 sont actifs : refus.
    await expect(w.app.call('portfolio.archiveCriterion', { id: c.id, archived: false })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(extra.archivedAt).toBeNull();
    await expect(w.app.call('portfolio.setScore', { projectId: w.alpha.id, criterionId: 'inconnu', score: 3 })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  }, 60_000);

  it('une note ne change rien aux projets : seules les notes changent ; l’événement ne porte ni note ni critère ; projet clôturé refusé', async () => {
    const w = await world();
    const c = await w.app.call('portfolio.saveCriterion', { name: 'Valeur', weight: 3, direction: 'higher_better', position: 0 });
    const before = fingerprint(w.app);
    await w.app.call('portfolio.setScore', { projectId: w.alpha.id, criterionId: c.id, score: 4 });
    await w.app.call('portfolio.setScore', { projectId: w.alpha.id, criterionId: c.id, score: 2 });
    await w.app.call('portfolio.setScore', { projectId: w.alpha.id, criterionId: c.id, score: null });
    expect(fingerprint(w.app)).toBe(before);
    const events = w.app.requireSession().db.all<{ project_id: string; entity_id: string; changes: string; data: string }>(`SELECT project_id, entity_id, changes, data FROM events WHERE action = 'portfolio.score_set' ORDER BY seq`);
    expect(events).toHaveLength(3);
    for (const e of events) {
      expect([e.project_id, e.entity_id, JSON.parse(e.changes), JSON.parse(e.data)]).toEqual([w.alpha.id, w.alpha.id, [], { summary: 'Note de priorité modifiée' }]);
      expect(JSON.stringify(e)).not.toContain(c.id);
    }
    // L'historique du projet (API) ne cite ni la note ni le critère.
    const history = await w.app.call('history.list', { projectId: w.alpha.id, limit: 50 });
    expect(JSON.stringify(history.filter((h) => h.action === 'portfolio.score_set'))).not.toMatch(new RegExp(`${c.id}|Valeur`));
    // Projet clôturé : refus dit, rien d'écrit.
    const rev = (await w.app.call('projects.get', { id: w.beta.id })).project.rev;
    await w.app.call('projects.close', { id: w.beta.id, rev, kind: 'approved', comment: 'Clôture pour l’essai.' });
    await expect(w.app.call('portfolio.setScore', { projectId: w.beta.id, criterionId: c.id, score: 3 })).rejects.toThrow();
    expect(w.app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM portfolio_scores WHERE project_id = ?', w.beta.id)!.n).toBe(0);
    // Projet clôturé hors du filtre par défaut, compté comme écarté ; présent avec la case.
    expect((await w.app.call('portfolio.priorities', {})).excluded.count).toBe(1);
    expect((await w.app.call('portfolio.priorities', { includeClosed: true })).rows.map((r) => r.name)).toEqual(['Alpha', 'Beta', 'Gamma']);
  }, 60_000);

  it('droits : lecture seule → écritures refusées ; projet vu sans fiche → notes non lues ; projet non vu → pas de ligne ; aucun refus inscrit par la lecture', async () => {
    const w = await world();
    const c = await w.app.call('portfolio.saveCriterion', { name: 'Valeur', weight: 3, direction: 'higher_better', position: 0 });
    await w.app.call('portfolio.setScore', { projectId: w.alpha.id, criterionId: c.id, score: 4 });
    await w.app.call('portfolio.setScore', { projectId: w.beta.id, criterionId: c.id, score: 2 });
    const owner = (await w.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Lecteur du portefeuille et de tout l'espace, sans écriture.
    await member(w.app, owner.id, 'Léa', [group('portfolio'), { grant: READ, scope: WS }]);
    const lea = await w.app.call('portfolio.priorities', {});
    // Note 4 → (4 − 1) / 4 = 75 ; note 2 → 25.
    expect(lea.rows.map((r) => [r.name, r.score])).toEqual([
      ['Alpha', 75],
      ['Beta', 25],
      ['Gamma', null],
    ]);
    await expect(w.app.call('portfolio.setScore', { projectId: w.alpha.id, criterionId: c.id, score: 1 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('portfolio.saveCriterion', { name: 'Autre', weight: 1, direction: 'higher_better', position: 1 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('portfolio.archiveCriterion', { id: c.id, archived: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Tia : actions d'Alpha seulement (projet vu sans sa fiche) ; ni Beta ni Gamma.
    await member(w.app, owner.id, 'Tia', [group('portfolio'), readType('action', w.alpha.id)]);
    const refusals = denials(w.app);
    const tia = await w.app.call('portfolio.priorities', { includeClosed: true });
    expect(denials(w.app)).toBe(refusals);
    expect(tia.rows).toEqual([{ projectId: w.alpha.id, code: null, name: 'Alpha', status: 'active', state: 'not_read', scores: {}, score: null, rated: 0, total: 1, rank: null, tied: false, detail: [] }]);
    expect(JSON.stringify(tia)).not.toMatch(/Beta|Gamma|ALP/);
    // Écriture d'une note par qui écrit le portefeuille et le projet.
    await member(w.app, owner.id, 'Max', [group('portfolio'), group('portfolio', 'write'), { grant: READ, scope: WS }, { grant: { kind: 'nature', nature: 'write' }, scope: WS }]);
    await w.app.call('portfolio.setScore', { projectId: w.gamma.id, criterionId: c.id, score: 3 });
    expect((await w.app.call('portfolio.priorities', {})).rows.find((r) => r.name === 'Gamma')!.score).toBe(50);
  }, 60_000);
});
