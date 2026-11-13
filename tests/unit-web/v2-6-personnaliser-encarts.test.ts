/** V2-6 (D-11 d’AUD-8) : « Personnaliser cette page » garde à l’enregistrement les encarts que l’application ne connaît pas (`layout.ts`). */
import { describe, expect, it } from 'vitest';
import type { HomeLayout } from '../../src/core/ui/layout';
import { encartsToSave } from '../../src/renderer/features/my-work/MyWorkPage';

const home = (encarts: HomeLayout['encarts']): HomeLayout => ({ format: 'project-os/ui-home', version: 1, base: 'essentiel', encarts });

describe('V2-6 — Personnaliser « Mon travail » : encarts inconnus', () => {
  it('un encart inconnu (et ses options) est gardé, après les encarts choisis', () => {
    const h = home([{ key: 'overdue' }, { key: 'extension:risques', options: { n: 3 } }, { key: 'decisions', hidden: true }]);
    const out = encartsToSave(h, [{ key: 'decisions', hidden: false }, { key: 'overdue', hidden: true }]);
    expect(out).toEqual([{ key: 'decisions' }, { key: 'overdue', hidden: true }, { key: 'extension:risques', options: { n: 3 } }]);
  });
  it('les options d’un encart connu sont gardées', () => {
    const h = home([{ key: 'overdue', options: { jours: 7 } }]);
    expect(encartsToSave(h, [{ key: 'overdue', hidden: false }])).toEqual([{ key: 'overdue', options: { jours: 7 } }]);
  });
  it('sans encart inconnu, rien d’ajouté', () => {
    expect(encartsToSave(home([]), [{ key: 'overdue', hidden: true }])).toEqual([{ key: 'overdue', hidden: true }]);
  });
});
