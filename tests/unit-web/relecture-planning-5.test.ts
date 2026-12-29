/**
 * Relecture du planning, défaut 5 (D-555) — ce que l'écran dit des contraintes de date et des dates limites : avant de dupliquer un projet, au bilan, et
 * quand la copie d'un élément n'a pas pu les reprendre.
 */
import { describe, expect, it } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import * as M from '../../src/renderer/features/projects/project-copy/project-copy-messages';
import type { ProjectCopyResult } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { copyOutcome } from '../../src/renderer/features/projects/views/kanban-card-copy-messages';

const skipped = { notChosen: 0, archived: 0, labelsUnused: 0, parentsAtRoot: 0, refsCleared: 0, requiredDatesKept: 0, linksOutside: 0, linksOtherKind: 0, projectRefsCleared: 0, factsCleared: 0, factsKept: 0, runsheetsLeft: 0 };
const result = (schedulingDone: number): ProjectCopyResult => ({
  project: { id: 'n1', name: 'Copie' } as Project, stopped: false, failure: null, phasesDone: 0, phasesTotal: 0, labelsDone: 0, labelsTotal: 0,
  itemsDone: 3, itemsTotal: 3, schedulingDone, peopleLeftOut: [], refsDone: 0, refsTotal: 0, linksDone: 2, linksTotal: 2, runsheetsDone: 0, runsheetsTotal: 0, runsheetsRefused: 0, skipped, complete: true,
});

describe('dupliquer un projet', () => {
  it('avant le clic : la liste de ce qui est dupliqué et l’aide des dates les citent', () => {
    expect(M.PROJECT_COPY_COPIED).toContain('Les contraintes de date et les dates limites des éléments. « Le plus tard possible » est gardé, même si vous videz les dates.');
    expect(M.PROJECT_COPY_DATES_HELP).toContain('à leurs contraintes de date et dates limites');
  });
  it('bilan : combien d’éléments en ont une ; rien de plus quand aucun n’en a', () => {
    expect(M.projectCopyOutcome(result(2), 'X')).toBe('Le projet « Copie » est créé : 3 éléments (dont 2 avec une contrainte de date ou une date limite), 2 dépendances, 0 fin d’étape prévue.');
    expect(M.projectCopyOutcome(result(0), 'X')).toBe('Le projet « Copie » est créé : 3 éléments, 2 dépendances, 0 fin d’étape prévue.');
  });
});

it('copier un élément : dates imposées refusées, la phrase le dit', () => {
  const r = { item: { ref: 'A-2' } as Item, placed: true, labelsTotal: 0, labelsDone: 0, entriesTotal: 0, entriesDone: 0, failures: [{ stage: 'scheduling' as const, message: 'Projet clos.', code: null, reason: null }] };
  expect(copyOutcome(r, { placementWanted: true, hidden: false })).toEqual({ ok: false, text: 'Élément copié : A-2 Ses dates imposées n’ont pas pu être reprises (Projet clos).' });
});
