/** W4-1 : la table des genres de l’écran du Journal (`KIND_LABELS`) dit la même chose que celle du CSV et du filtre (`ENTITY_KIND_LABELS`). */
import { describe, expect, it } from 'vitest';
import { ENTITY_KIND_LABELS } from '../../src/core/domain/journal-kinds';
import { KIND_LABELS } from '../../src/renderer/features/history/JournalPage';

describe('W4-1 — genres du Journal : écran et export disent la même chose', () => {
  it('mêmes genres, mêmes libellés', () => {
    expect(KIND_LABELS).toEqual(ENTITY_KIND_LABELS);
  });
});
