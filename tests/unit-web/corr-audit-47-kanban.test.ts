/**
 * CORR-AUDIT-47 (point 7) — le filtre du Kanban est recalé sur les étiquettes qui existent : fonctions pures. Les gestes
 * (étiquette retirée depuis un autre poste, bandeau, annonce) sont prouvés à l'e2e (`tests/e2e/corr-audit-47-kanban.spec.ts`).
 */
import { describe, expect, it } from 'vitest';
import { EMPTY_FILTER, isFilterActive, pruneLabelIds } from '../../src/renderer/features/projects/views/kanban-filter';
import { labelFilterRemoved } from '../../src/renderer/features/projects/views/kanban-filter-messages';

describe('pruneLabelIds', () => {
  const f = { ...EMPTY_FILTER, labelIds: ['a', 'b'] };
  it('ne touche à rien quand toutes les étiquettes existent, ou quand elles ne sont pas lues', () => {
    expect(pruneLabelIds(f, ['a', 'b', 'c'])).toEqual({ filter: f, removed: [] });
    expect(pruneLabelIds(f, null)).toEqual({ filter: f, removed: [] });
  });
  it('retire les étiquettes qui n’existent plus et les rend', () => {
    const r = pruneLabelIds(f, ['b']);
    expect(r.removed).toEqual(['a']);
    expect(r.filter.labelIds).toEqual(['b']);
  });
  it('le filtre devient vide (donc sans bandeau) quand la seule étiquette cochée est retirée ; un autre critère le garde actif', () => {
    expect(isFilterActive(pruneLabelIds({ ...EMPTY_FILTER, labelIds: ['a'] }, []).filter)).toBe(false);
    expect(isFilterActive(pruneLabelIds({ ...EMPTY_FILTER, labelIds: ['a'], overdue: true }, []).filter)).toBe(true);
  });
});

describe('phrase de l’étiquette retirée', () => {
  it('dit le nom, au singulier et au pluriel, sans mot interne', () => {
    expect(labelFilterRemoved(['Urgent'])).toBe('Le filtre par l’étiquette « Urgent » a été retiré : elle n’existe plus.');
    expect(labelFilterRemoved(['Urgent', 'Client'])).toBe('Le filtre par les étiquettes « Urgent », « Client » a été retiré : elles n’existent plus.');
    expect(labelFilterRemoved([])).toBe('Le filtre par une étiquette a été retiré : elle n’existe plus.');
  });
});
