/**
 * Mandat D-288, tranche suites-v2 (EXT-C-a suite, EXT-F-3 suite) — règles pures du noyau.
 *
 * - EXT-C-a : la charge du projet (`finance.workload`) marque chaque élément **en retard** de la liste « non planifiée »
 *   (`WorkloadContribution.late`, ajout seul), et seulement là : jamais dans les contributions d'une période. La somme des éléments
 *   marqués, par ressource, redonne `WorkloadResource.late`. La charge partagée (`computeSharedWorkload`, consommée par l4-3) rend
 *   exactement ce qu'elle rendait.
 * - EXT-F-3 : l'échéance en toutes lettres (« dans N jours de travail ») a une seule écriture, dans le noyau
 *   (`src/core/reminders/due-label.ts`) ; le centre de rappels la réexporte, « Mon travail » la reprend.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import type { SharedCapacity } from '../../src/core/contracts/api/portfolio';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeWorkload, resolveFinanceConfig, roundAmount, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { computeSharedWorkload } from '../../src/core/portfolio';
import type { ReminderWork } from '../../src/core/reminders/work';
import { fileURLToPath } from 'node:url';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.suites-v2', version: '1.0.0' });
const state = resolveFinanceConfig(def);
let seq = 0;
function action(fields: FieldValues, over: Partial<Item> = {}): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'pa', typeKey: 'action', ref: `A-${seq}`, title: `Élément ${seq}`, state: 'a_faire', fields, provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null, ...over } as unknown as Item;
}
const alpha = { id: 'pa', name: 'Alpha' } as unknown as Project;
/** Mercredi 9 décembre 2026. */
const TODAY = '2026-12-09';
const asOf = { asOf: TODAY, byItem: new Map<string, number>() };

const prevu = action({ responsable: 'Claire', charge: 3, echeance: TODAY }, { title: 'Câblage' });
const retard = action({ responsable: 'Claire', charge: 2, echeance: '2026-11-27' }, { title: 'Ancien' });
const sansDate = action({ responsable: 'Claire', charge: 1.5 }, { title: 'Sans date' });
const retardPaul = action({ responsable: 'Paul', charge: 3, debut: '2026-10-05', echeance: '2026-10-16' }, { title: 'Recette' });

describe('suites-v2 — marque « en retard » par élément dans la charge du projet (EXT-C-a)', () => {
  it('seulement dans la liste « non planifiée » : l’élément en retard porte `late: true`, la charge sans date rien, une période jamais', () => {
    const w = computeWorkload(def, state, [prevu, retard, sansDate], {}, undefined, null, null, asOf);
    expect(w.unscheduled).toEqual([
      { itemId: retard.id, ref: retard.ref, title: 'Ancien', load: 2, late: true },
      { itemId: sansDate.id, ref: sansDate.ref, title: 'Sans date', load: 1.5 },
    ]);
    // Aucun `late: false` écrit : la forme d'une charge sans date ne change pas.
    expect(Object.keys(w.unscheduled[1]!).sort()).toEqual(['itemId', 'load', 'ref', 'title']);
    // Les contributions d'une période ne sont jamais marquées (la charge y est planifiée).
    const contributions = w.resources.flatMap((r) => r.cells.flatMap((c) => c.contributions));
    expect(contributions.map((c) => c.itemId)).toEqual([prevu.id]);
    expect(contributions.every((c) => !('late' in c))).toBe(true);
  });

  it('somme par ressource des éléments marqués = `WorkloadResource.late` (parts d’affectation comprises)', () => {
    const parts = new Map([[retard.id, [{ resource: 'Paul', percent: 50 }]]]);
    const w = computeWorkload(def, state, [prevu, retard, sansDate, retardPaul], {}, undefined, null, parts, asOf);
    // Les parts ne portent pas la ressource dans la contribution : la somme se fait sur le total du projet et par la ressource du calcul.
    const marked = roundAmount(w.unscheduled.filter((u) => u.late === true).reduce((acc, u) => acc + u.load, 0));
    const declared = roundAmount(w.resources.reduce((acc, r) => acc + (r.late ?? 0), 0));
    expect(marked).toBe(declared);
    expect(declared).toBe(5);
    expect(w.resources.map((r) => [r.resource, r.late ?? 0])).toEqual([
      ['Claire', 1],
      ['Paul', 4],
    ]);
    // Chaque part en retard est marquée ; la charge sans date ne l'est jamais.
    expect(w.unscheduled.map((u) => [u.title, u.load, u.late ?? false])).toEqual([
      ['Ancien', 1, true],
      ['Ancien', 1, true],
      ['Sans date', 1.5, false],
      ['Recette', 3, true],
    ]);
  });

  it('sans le jour du serveur (aucun reste appliqué) : aucune marque, résultat d’avant', () => {
    const w = computeWorkload(def, state, [prevu, retard, sansDate], {}, undefined, null, null, null);
    expect(w.unscheduled.map((u) => [u.title, 'late' in u])).toEqual([['Sans date', false]]);
  });

  it('`computeSharedWorkload` inchangé : chaque élément de la liste partagée garde sa forme exacte (marque une seule fois, projet et nom)', () => {
    const cap: SharedCapacity[] = [{ resource: 'Claire', unit: 'j', period: 'week', capacity: 4, updatedAt: '', updatedBy: '' }];
    const s = computeSharedWorkload([{ project: alpha, def, items: [prevu, retard, sansDate] }], 'week', cap, false, undefined, null, TODAY);
    expect(s.groups[0]!.unscheduled).toEqual([
      { projectId: 'pa', projectName: 'Alpha', itemId: retard.id, ref: retard.ref, title: 'Ancien', load: 2, late: true },
      { projectId: 'pa', projectName: 'Alpha', itemId: sansDate.id, ref: sansDate.ref, title: 'Sans date', load: 1.5 },
    ]);
    const claire = s.groups[0]!.resources.find((r) => r.resource === 'Claire')!;
    expect(claire.late).toBe(2);
    expect(claire.unscheduled).toBe(3.5);
    expect(claire.current).toMatchObject({ load: 3, capacity: 4, available: 1 });
  });
});

describe('suites-v2 — échéance en toutes lettres, une seule écriture dans le noyau (EXT-F-3)', () => {
  const work = (over: Partial<ReminderWork>): ReminderWork => ({ late: false, count: 0, after: 0, off: false, next: false, tomorrow: false, ...over });

  it('table des libellés : jours du calendrier sans compte, jours de travail avec', async () => {
    const { dueLabel, lineDueLabel } = await import('../../src/core/reminders/due-label');
    const table: [Parameters<typeof lineDueLabel>[0], string][] = [
      [{ days: null }, 'sans date'],
      [{ days: -3 }, 'en retard de 3 jours'],
      [{ days: -1 }, 'en retard de 1 jour'],
      [{ days: 0 }, 'aujourd’hui'],
      [{ days: 1 }, 'demain'],
      [{ days: 5 }, 'dans 5 jours'],
      [{ days: null, work: work({ count: 3 }) }, 'sans date'],
      [{ days: -4, work: work({ late: true, count: 2 }) }, 'en retard de 2 jours de travail'],
      [{ days: -2, work: work({ late: true, count: 1 }) }, 'en retard de 1 jour de travail'],
      [{ days: -1, work: work({ late: true, count: 0 }) }, 'en retard'],
      [{ days: 0, work: work({ count: 1 }) }, 'aujourd’hui'],
      [{ days: 2, work: work({ off: true }) }, 'tombe un jour non travaillé'],
      [{ days: 1, work: work({ next: true, tomorrow: true, count: 2, after: 1 }) }, 'demain'],
      [{ days: 3, work: work({ next: true, count: 2, after: 1 }) }, 'au prochain jour de travail'],
      [{ days: 5, work: work({ count: 3, after: 2 }) }, 'dans 3 jours de travail'],
      [{ days: 9, work: work({ count: 1, after: 0 }) }, 'dans 1 jour de travail'],
    ];
    for (const [line, label] of table) expect(lineDueLabel(line), JSON.stringify(line)).toBe(label);
    expect([null, -2, 0, 1, 7].map((d) => dueLabel(d))).toEqual(['sans date', 'en retard de 2 jours', 'aujourd’hui', 'demain', 'dans 7 jours']);
  });

  it('garde de source : aucun corps `function lineDueLabel` ni `function dueLabel` hors du noyau ; le centre de rappels réexporte', () => {
    const root = fileURLToPath(new URL('../../src/', import.meta.url));
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(name)) files.push(p);
      }
    };
    walk(root);
    const bodies = files.filter((f) => /function\s+(lineDueLabel|dueLabel)\s*\(/.test(readFileSync(f, 'utf8'))).map((f) => f.slice(root.length).replace(/\\/g, '/'));
    expect(bodies).toEqual(['core/reminders/due-label.ts']);
    const model = readFileSync(join(root, 'renderer/features/reminders/reminders-model.ts'), 'utf8');
    expect(model).toMatch(/export \{[^}]*\bdueLabel\b[^}]*\blineDueLabel\b[^}]*\} from '..\/..\/..\/core\/reminders\/due-label'/);
  });
});
