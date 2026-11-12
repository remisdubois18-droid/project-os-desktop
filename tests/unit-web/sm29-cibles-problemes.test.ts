/**
 * SM-29 (Demande DA de SM-24, points 2 à 4) — chaque problème de la méthode mène à l’élément : cible (`targetOfPath`), onglet
 * (`targetOf`) et étape à ouvrir (`stepOfPath`). Fonctions pures.
 */
import { describe, expect, it } from 'vitest';
import { targetOfPath } from '../../src/core/studio/issue-text';
import * as paths from '../../src/renderer/features/studio/paths';

describe('SM-29 / DA (2) — targetOfPath', () => {
  it.each([
    ['deliverables[2]', 'document'],
    ['deliverables.2.label', 'document'],
    ['expectedMeetings[0]', 'document'],
    ['conditionalRules[1]', 'rule'],
    ['conditionalRules.1.when', 'rule'],
    ['phases[1].points[0]', 'point'],
    ['phases.1.points.0.checks.0', 'point'],
    ['phases[1]', 'step'],
    ['documents[0]', 'document'],
    ['views[0]', 'element'],
    [undefined, 'element'],
  ])('%s → %s', (path, cible) => {
    expect(targetOfPath(path)).toBe(cible);
  });
});

describe('SM-29 / DA (3) — onglet d’un chemin', () => {
  it.each([
    ['deliverables[0]', 'phases'],
    ['expectedMeetings[1]', 'phases'],
    ['deliverableCategories', 'phases'],
    ['conditionalRules[0]', 'rules'],
    ['conditionalRules.0.then.0', 'rules'],
    ['projectCriticality', 'projectFields'],
    ['phases[0].points[1]', 'phases'],
    ['projectFields[0]', 'projectFields'],
    ['name', 'general'],
  ])('%s → onglet %s', (path, onglet) => {
    expect(paths.targetOf(path).tab).toBe(onglet);
  });
});

describe('SM-29 / DA (4) — étape à ouvrir pour un chemin', () => {
  const { stepIndexOf } = paths as unknown as { stepIndexOf: (path: string | undefined) => number | null };
  it.each([
    ['phases[0]', 0],
    ['phases.2', 2],
    ['phases[1].points[3]', 1],
    ['phases.1.points.3.checks.0', 1],
    ['phases[4].exit.checks[0]', null],
    ['closure', null],
    ['conditionalRules[0]', null],
    [undefined, null],
  ])('%s → %s', (path, rang) => {
    expect(stepIndexOf(path)).toBe(rang);
  });
});
