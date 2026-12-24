/**
 * BAO-3, relance 1 — `rev` frais gardé après une écriture (I1 : deux Alt + → rapides).
 * La dépose à la souris est éprouvée dans `relecture-planning-deplacements`.
 */
import { describe, expect, it } from 'vitest';
import { undoChange, writeDates, type GanttCall } from '../../src/renderer/features/projects/gantt/gantt-write';

describe('écriture : l’élément rendu par items.update est transmis (rev neuf)', () => {
  it('writeDates puis undoChange appellent onSaved avec l’élément rendu', async () => {
    let rev = 4;
    const call = (async (method: string, params: { id: string; fields?: Record<string, unknown> }) => {
      if (method === 'items.get') return { id: params.id, rev, fields: { echeance: '2031-10-20' }, deletedAt: null };
      rev += 1;
      return { id: params.id, rev, fields: params.fields };
    }) as unknown as GanttCall;
    const seen: number[] = [];
    const w = await writeDates(call, { id: 'a', rev: 4 }, { echeance: '2031-10-20' }, { echeance: '2031-10-17' }, (it) => seen.push(it.rev));
    expect(w.ok).toBe(true);
    expect(seen).toEqual([5]);
    if (w.ok) await undoChange(call, w.value, (it) => seen.push(it.rev));
    expect(seen).toEqual([5, 6]);
  });
});
