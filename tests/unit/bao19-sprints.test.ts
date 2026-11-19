/**
 * BAO-19, étape 2 — totaux de points par sprint, carnet hors sprint et vélocité : calcul pur (sans base ni horloge), à partir
 * de la définition, du bloc lu et des éléments. « Fait », « annulé » : catégorie de l'état, jamais une clé d'état.
 */
import { describe, expect, it } from 'vitest';
import { resolveAgileConfig } from '../../src/core/agile/config';
import { computeSprints } from '../../src/core/agile/sprints';
import { AGILE_BLOCK, agileMethod, item } from '../fixtures/bao19/method';

const def = agileMethod();
const config = resolveAgileConfig(def).config!;
const sprint = (state: string, debut: string, fin: string, title?: string) => item('sprint', state, { debut, fin }, title);
const story = (state: string, points: number | undefined, sprintId?: string) =>
  item('histoire', state, { ...(points === undefined ? {} : { estimation: points }), ...(sprintId ? { sprint: sprintId } : {}) });

describe('totaux par sprint', () => {
  it('engagé, fait, restant ; éléments sans points ; éléments annulés hors totaux', () => {
    const s = sprint('en_cours', '2026-03-02', '2026-03-13');
    const items = [s, story('terminee', 5, s.id), story('en_cours', 3, s.id), story('prete', undefined, s.id), story('abandonnee', 8, s.id)];
    const r = computeSprints(def, config, items);
    expect(r.sprints).toHaveLength(1);
    expect(r.sprints[0]).toMatchObject({ id: s.id, committed: 8, completed: 5, remaining: 3, finished: false, start: '2026-03-02', end: '2026-03-13' });
    expect(r.sprints[0]!.withoutPoints).toHaveLength(1);
    expect(r.sprints[0]!.cancelled).toBe(1);
    expect(r.sprints[0]!.items.map((i) => i.id)).not.toContain(items[4]!.id);
  });

  it('carnet hors sprint : éléments ni faits ni annulés, sans sprint ; référence vers un sprint absent comptée à part', () => {
    const s = sprint('planifie', '2026-03-16', '2026-03-27');
    const items = [s, story('a_affiner', 2), story('prete', 3), story('prete', undefined), story('terminee', 13), story('abandonnee', 21), story('prete', 1, 'sprint-absent')];
    const r = computeSprints(def, config, items);
    expect(r.backlog).toMatchObject({ points: 5, count: 3, withoutPoints: 1 });
    expect(r.unlinked).toEqual({ count: 1, points: 1 });
  });

  it('vélocité : sprints terminés seulement ; moyenne des N derniers par date de fin (N du bloc)', () => {
    const s1 = sprint('termine', '2026-01-05', '2026-01-16');
    const s2 = sprint('termine', '2026-01-19', '2026-01-30');
    const s3 = sprint('termine', '2026-02-02', '2026-02-13');
    const s4 = sprint('en_cours', '2026-02-16', '2026-02-27');
    const s5 = sprint('annule', '2026-02-16', '2026-02-27');
    const items = [s3, s1, s4, s2, s5, story('terminee', 10, s1.id), story('terminee', 4, s2.id), story('en_cours', 6, s2.id), story('terminee', 8, s3.id), story('terminee', 100, s4.id), story('terminee', 50, s5.id)];
    const r = computeSprints(def, config, items);
    // Ordre : date de début, puis date de fin, puis référence.
    expect(r.sprints.map((s) => s.id)).toEqual([s1.id, s2.id, s3.id, s4.id, s5.id]);
    expect(r.velocity.sprints.map((s) => s.id)).toEqual([s1.id, s2.id, s3.id]);
    expect(r.velocity.sprints.map((s) => [s.committed, s.completed])).toEqual([[10, 10], [10, 4], [8, 8]]);
    // N = 2 : moyenne des deux derniers terminés (s2, s3) = (4 + 8) / 2.
    expect(r.velocity.window).toBe(AGILE_BLOCK.velocityWindow);
    expect(r.velocity.counted).toBe(2);
    expect(r.velocity.average).toBe(6);
  });

  it('aucun sprint terminé : moyenne nulle ; aucun sprint : listes vides', () => {
    expect(computeSprints(def, config, [sprint('en_cours', '2026-03-02', '2026-03-13')]).velocity).toMatchObject({ average: null, counted: 0 });
    expect(computeSprints(def, config, []).sprints).toEqual([]);
  });

  it('points non numériques ignorés comme « sans points » ; autres types ignorés', () => {
    const s = sprint('en_cours', '2026-03-02', '2026-03-13');
    const odd = item('histoire', 'prete', { estimation: 'trois', sprint: s.id });
    const task = item('tache', 'a_faire', { charge: 40 });
    const r = computeSprints(def, config, [s, odd, task]);
    expect(r.sprints[0]).toMatchObject({ committed: 0 });
    expect(r.sprints[0]!.withoutPoints.map((i) => i.id)).toEqual([odd.id]);
    expect(r.backlog.count).toBe(0);
  });
});
