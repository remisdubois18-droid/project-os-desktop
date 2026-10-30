/**
 * TL3, étape 3 (UC-16 ; D-66, D-84) — le filtre commun dans la Liste, le Calendrier et le Planning : ce que chaque vue lit pour
 * filtrer (`viewFilterReads`, pur) (le balayage des sources est dans `tests/integration/tl3-sans-effet.test.ts`).
 */
import { describe, expect, it } from 'vitest';
import { boardMethod_1_2_0 } from '../../src/core/methods/builtin';
import { viewFilterReads } from '../../src/renderer/features/projects/views/use-shared-filter';

const def = boardMethod_1_2_0;
const kanbanTypes = def.views.find((v) => v.kind === 'kanban')!.typeKeys;

describe('lectures du filtre dans une vue', () => {
  it('projet normal : étiquettes lues ; marque lue seulement si un type de la vue porte la case', () => {
    expect(viewFilterReads({ def, typeKeys: kanbanTypes, copy: false })).toEqual({ labels: true, done: true });
    expect(viewFilterReads({ def, typeKeys: ['inconnu'], copy: false })).toEqual({ labels: true, done: false });
    expect(viewFilterReads({ def, typeKeys: [], copy: false })).toEqual({ labels: true, done: false });
  });
  it('copie partielle : aucune lecture d’étiquette ni de marque', () => {
    expect(viewFilterReads({ def, typeKeys: kanbanTypes, copy: true })).toEqual({ labels: false, done: false });
  });
});
