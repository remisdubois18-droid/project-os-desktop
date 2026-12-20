/**
 * RESTES-D281, point 1 (F3-2, BAO-18-D4) : la phrase « partiel » dit, comme la phrase « créée », que le parent de l'action terminée
 * n'a pas pu être repris (même phrase commune `STATUS_PARENT_DROPPED`, CH-12).
 */
import { describe, expect, it } from 'vitest';
import { STATUS_PARENT_DROPPED, statusPartial } from '../../src/renderer/features/projects/status-repeat/status-repeat-messages';

describe('statusPartial — parent abandonné', () => {
  it('sans parent abandonné : phrase inchangée', () => {
    expect(statusPartial('A-5', 'Refusé.')).toBe('La tâche suivante A-5 est créée, mais pas entièrement (Refusé) : complétez-la dans sa fiche. La tâche terminée reste telle quelle.');
    expect(statusPartial('A-5', 'Refusé.', false)).not.toContain(STATUS_PARENT_DROPPED);
    expect(statusPartial(null, 'Refusé.', false)).toBe('La tâche suivante n’a pas été créée (Refusé). La tâche terminée reste telle quelle.');
  });
  it('avec parent abandonné : la phrase commune est dite, une seule fois', () => {
    const out = statusPartial('A-5', 'Refusé.', true);
    expect(out).toContain(STATUS_PARENT_DROPPED);
    expect(out.split(STATUS_PARENT_DROPPED).length).toBe(2);
    expect(out).toBe(`La tâche suivante A-5 est créée, mais pas entièrement (Refusé) : complétez-la dans sa fiche. ${STATUS_PARENT_DROPPED} La tâche terminée reste telle quelle.`);
  });
  it('sans action suivante créée, aucune phrase de parent (rien n’a été créé)', () => {
    expect(statusPartial(null, 'Refusé.', true)).not.toContain(STATUS_PARENT_DROPPED);
  });
});
