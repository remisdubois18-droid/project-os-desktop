/** V2-6 (D-11 d’AUD-8) : « Personnaliser cette page » garde à l’enregistrement les encarts que l’application ne connaît pas (`layout.ts`). */
import { describe, expect, it } from 'vitest';
import type { HomeLayout } from '../../src/core/ui/layout';
import { encartsToSave, moveBeside } from '../../src/renderer/features/my-work/MyWorkPage';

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

describe('UXE-26 (D-1505) — seules les listes d’à côté se rangent', () => {
  const keys = (l: readonly { key: string }[]) => l.map((e) => e.key).join(' ');
  const list = ['day-plan', 'overdue', 'meetings-week', 'decisions', 'this-week', 'proposals', 'my-projects'].map((key) => ({ key }));
  it('une liste passe devant sa voisine d’à côté, par-dessus la colonne principale', () => {
    expect(keys(moveBeside(list, 'proposals', -1))).toBe('day-plan overdue meetings-week proposals this-week decisions my-projects');
    expect(keys(moveBeside(list, 'meetings-week', 1))).toBe('day-plan overdue decisions meetings-week this-week proposals my-projects');
  });
  it('au bord, ou pour une liste de la colonne principale, rien ne bouge', () => {
    expect(keys(moveBeside(list, 'meetings-week', -1))).toBe(keys(list));
    expect(keys(moveBeside(list, 'my-projects', 1))).toBe(keys(list));
    expect(keys(moveBeside(list, 'this-week', 1))).toBe(keys(list));
  });
});
