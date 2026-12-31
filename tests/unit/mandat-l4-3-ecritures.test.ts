/**
 * Mandat D-288, tranche l4-3 (L4.9-g, EXT-C-c, S08) — écritures d'un scénario (`WorkloadScenarioOption.writes`), calculées par le moteur de la
 * simulation **par différence** entre la copie simulée et les éléments lus : une écriture par élément changé, dans l'ordre de sa première
 * modification, aucune pour un changement refusé ; les éléments donnés ne sont jamais modifiés (lecture pure).
 *
 * Situation 08 (données fictives) : Claire, 4 j de capacité, 3 j sur « École Jaurès » et 3 j sur « École Ferry » la semaine du 7 décembre 2026.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import type { SharedCapacity, WorkloadScenarioRequest } from '../../src/core/contracts/api/portfolio';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { simulateWorkloadScenario, type WorkloadScenarioBase } from '../../src/core/portfolio/workload-scenario';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.l4-3.ecritures', version: '1.0.0' });
let seq = 0;
function item(projectId: string, title: string, fields: FieldValues, over: Partial<Item> = {}): Item {
  seq++;
  return { id: `id-${seq}`, projectId, typeKey: 'action', ref: `A-${seq}`, title, state: 'a_faire', fields, provenance: { kind: 'manual' }, rev: 3, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null, ...over } as unknown as Item;
}
const jaures = { id: 'pj', name: 'École Jaurès' } as unknown as Project;
const ferry = { id: 'pf', name: 'École Ferry' } as unknown as Project;
const TODAY = '2026-12-09';
const W1 = '2026-12-07';
const caps = (entries: [string, number][]): SharedCapacity[] => entries.map(([resource, capacity]) => ({ resource, unit: 'j', period: 'week', capacity, updatedAt: '', updatedBy: '' }));

function situation08() {
  const cablage = item('pj', 'Câblage', { responsable: 'Claire', charge: 3, debut: W1, echeance: '2026-12-11' });
  const ancien = item('pj', 'Ancien relevé', { responsable: 'Claire', charge: 2, echeance: '2026-11-27' });
  const baies = item('pf', 'Baies', { responsable: 'Claire', charge: 3, debut: W1, echeance: '2026-12-11' }, { rev: 7 });
  const recette = item('pf', 'Recette des baies', { responsable: 'Claire', charge: 1, debut: '2026-12-14', echeance: '2026-12-15' });
  const point = item('pf', 'Point d’étape des baies', { date_reunion: '2026-12-11' }, { typeKey: 'reunion', state: 'planifiee' });
  const serveurs = item('pf', 'Serveurs', { responsable: 'Hugo', charge: 2, debut: W1, echeance: '2026-12-08' });
  const base: WorkloadScenarioBase = {
    projects: [
      { project: jaures, def, items: [cablage, ancien] },
      // « Serveurs » est à Hugo ; Claire en porte 60 % par une part d'affectation (BAO-5).
      { project: ferry, def, items: [baies, recette, point, serveurs], assignments: new Map([[serveurs.id, [{ resource: 'Claire', percent: 60 }]]]) },
    ],
    period: 'week',
    capacities: caps([
      ['Claire', 4],
      ['Paul', 4],
    ]),
    includeClosed: false,
    asOf: TODAY,
    // « Recette des baies » et le jalon « Point d'étape des baies » dépendent de « Baies » (fin → début), dans le même projet.
    links: [
      { pred: baies.id, succ: recette.id },
      { pred: baies.id, succ: point.id },
    ],
  };
  return { base, cablage, ancien, baies, recette, point, serveurs };
}
const ask = (...options: WorkloadScenarioRequest['options'][number]['changes'][]): WorkloadScenarioRequest => ({ resource: 'Claire', unit: 'j', options: options.map((changes) => ({ changes })) });

describe('mandat-l4-3 — écritures exactes d’un scénario, par différence avec les éléments lus', () => {
  it('report de « Baies » : l’élément, puis sa suivante et le jalon repoussés, une écriture chacun, avec leur révision et leurs valeurs lues', () => {
    const { base, baies, recette, point } = situation08();
    const r = simulateWorkloadScenario(base, ask([{ kind: 'postpone', itemId: baies.id, workdays: 5 }]));
    const opt = r.options[0]!;
    expect(opt.refused).toEqual([]);
    expect(opt.writes.map((w) => w.itemId)).toEqual([baies.id, ...opt.projects[0]!.moves.slice(1).map((m) => m.itemId)]);
    expect(opt.writes[0]).toEqual({
      projectId: 'pf',
      projectName: 'École Ferry',
      itemId: baies.id,
      ref: baies.ref,
      title: 'Baies',
      rev: 7,
      fields: { debut: '2026-12-14', echeance: '2026-12-18' },
      before: { debut: W1, echeance: '2026-12-11' },
    });
    const byId = new Map(opt.writes.map((w) => [w.itemId, w]));
    expect(byId.get(recette.id)).toMatchObject({ fields: { debut: '2026-12-21', echeance: '2026-12-22' }, before: { debut: '2026-12-14', echeance: '2026-12-15' }, rev: 3 });
    // Le jalon : sa seule date, repoussée comme le dit la simulation (même valeur que le déplacement montré).
    const move = opt.projects[0]!.moves.find((m) => m.itemId === point.id)!;
    expect(move.role).toBe('milestone');
    expect(byId.get(point.id)).toMatchObject({ fields: { date_reunion: move.after.end }, before: { date_reunion: '2026-12-11' } });
    expect(move.after.end! > '2026-12-11').toBe(true);
    // Aucune part ne change : aucune écriture de parts.
    expect(opt.writes.every((w) => w.parts === undefined)).toBe(true);
  });

  it('reprise du retard (EXT-C-c) : début posé au jour du serveur (vide avant), fin ramenée en fin de semaine', () => {
    const { base, ancien } = situation08();
    const opt = simulateWorkloadScenario(base, ask([{ kind: 'catchUp', itemId: ancien.id, periods: 1 }])).options[0]!;
    expect(opt.writes).toEqual([
      { projectId: 'pj', projectName: 'École Jaurès', itemId: ancien.id, ref: ancien.ref, title: 'Ancien relevé', rev: 3, fields: { debut: TODAY, echeance: '2026-12-11' }, before: { debut: null, echeance: '2026-11-27' } },
    ]);
  });

  it('réaffectation entière : seul le champ personne change ; une part portée par Claire passe à Paul (parts avant et après)', () => {
    const { base, baies, serveurs } = situation08();
    const whole = simulateWorkloadScenario(base, ask([{ kind: 'reassign', itemId: baies.id, to: 'Paul' }])).options[0]!;
    expect(whole.writes).toEqual([{ projectId: 'pf', projectName: 'École Ferry', itemId: baies.id, ref: baies.ref, title: 'Baies', rev: 7, fields: { responsable: 'Paul' }, before: { responsable: 'Claire' } }]);
    const part = simulateWorkloadScenario(base, ask([{ kind: 'reassign', itemId: serveurs.id, to: 'Paul' }])).options[0]!;
    expect(part.writes).toEqual([
      { projectId: 'pf', projectName: 'École Ferry', itemId: serveurs.id, ref: serveurs.ref, title: 'Serveurs', rev: 3, fields: {}, before: {}, parts: { before: [{ resource: 'Claire', percent: 60 }], after: [{ resource: 'Paul', percent: 60 }] } },
    ]);
  });

  it('renfort de Paul à 50 % : aucune date ni personne, seulement les parts (aucune avant, Paul 50 % après)', () => {
    const { base, baies } = situation08();
    const opt = simulateWorkloadScenario(base, ask([{ kind: 'reassign', itemId: baies.id, to: 'Paul', percent: 50 }])).options[0]!;
    expect(opt.writes).toEqual([
      { projectId: 'pf', projectName: 'École Ferry', itemId: baies.id, ref: baies.ref, title: 'Baies', rev: 7, fields: {}, before: {}, parts: { before: [], after: [{ resource: 'Paul', percent: 50 }] } },
    ]);
  });

  it('demi-journées (D-1368) : une suivante repoussée écrit aussi la sienne, même quand ses dates ne changent pas', () => {
    const { base, baies, recette } = situation08();
    // « Recette » commence le lundi matin ; « Baies », reportée d'un jour, finit alors ce lundi à midi.
    const halved: WorkloadScenarioBase = { ...base, projects: base.projects.map((p) => ({ ...p, items: p.items.map((i) => (i.id === baies.id ? { ...i, endHalf: true as const } : i.id === recette.id ? { ...i, endHalf: true as const } : i)) })) };
    const opt = simulateWorkloadScenario(halved, ask([{ kind: 'postpone', itemId: baies.id, workdays: 1 }])).options[0]!;
    const follower = opt.writes.find((x) => x.itemId === recette.id)!;
    // Un jour et demi depuis le lundi après-midi : le mardi soir.
    expect(follower).toMatchObject({ fields: {}, before: {}, halves: { before: { start: false, end: true }, after: { start: true, end: false } } });
    expect(opt.writes.find((x) => x.itemId === baies.id)).not.toHaveProperty('halves');
  });

  it('deux changements sur le même élément : une seule écriture, dans l’ordre de sa première modification', () => {
    const { base, baies, recette, cablage } = situation08();
    const opt = simulateWorkloadScenario(
      base,
      ask([
        { kind: 'postpone', itemId: cablage.id, workdays: 1 },
        { kind: 'postpone', itemId: baies.id, workdays: 5 },
        { kind: 'reassign', itemId: baies.id, to: 'Paul' },
      ]),
    ).options[0]!;
    const ids = opt.writes.map((w) => w.itemId);
    expect(ids[0]).toBe(cablage.id);
    expect(ids[1]).toBe(baies.id);
    expect(ids.filter((x) => x === baies.id)).toHaveLength(1);
    expect(ids).toContain(recette.id);
    expect(opt.writes[1]).toMatchObject({ fields: { debut: '2026-12-14', echeance: '2026-12-18', responsable: 'Paul' }, before: { debut: W1, echeance: '2026-12-11', responsable: 'Claire' } });
  });

  it('changement refusé : aucune écriture pour lui ; les autres changements du scénario gardent la leur', () => {
    const { base, cablage, baies } = situation08();
    const opt = simulateWorkloadScenario(
      base,
      ask([
        { kind: 'catchUp', itemId: cablage.id, periods: 1 },
        { kind: 'reassign', itemId: baies.id, to: 'Claire' },
        { kind: 'postpone', itemId: 'absent', workdays: 1 },
      ]),
    ).options[0]!;
    expect(opt.refused.map((x) => x.index)).toEqual([0, 1, 2]);
    expect(opt.writes).toEqual([]);
    const mixed = simulateWorkloadScenario(base, ask([{ kind: 'catchUp', itemId: cablage.id, periods: 1 }, { kind: 'reassign', itemId: baies.id, to: 'Paul' }])).options[0]!;
    expect(mixed.refused).toHaveLength(1);
    expect(mixed.writes.map((w) => w.itemId)).toEqual([baies.id]);
  });

  it('deux scénarios : chacun ses écritures ; aucun changement : aucune écriture', () => {
    const { base, baies } = situation08();
    const r = simulateWorkloadScenario(base, ask([{ kind: 'postpone', itemId: baies.id, workdays: 5 }], [{ kind: 'reassign', itemId: baies.id, to: 'Paul' }]));
    expect(r.options[0]!.writes.length).toBeGreaterThan(1);
    expect(r.options[1]!.writes.map((w) => Object.keys(w.fields))).toEqual([['responsable']]);
    expect(simulateWorkloadScenario(base, ask([])).options[0]!.writes).toEqual([]);
  });

  it('lecture pure : les éléments et les parts donnés restent identiques, octet pour octet', () => {
    const { base, baies, ancien, serveurs } = situation08();
    const print = JSON.stringify(base.projects.map((p) => [p.items, [...(p.assignments ?? new Map())]]));
    simulateWorkloadScenario(
      base,
      ask(
        [
          { kind: 'postpone', itemId: baies.id, workdays: 5 },
          { kind: 'catchUp', itemId: ancien.id, periods: 2 },
          { kind: 'reassign', itemId: serveurs.id, to: 'Paul', percent: 30 },
        ],
        [{ kind: 'reassign', itemId: baies.id, to: 'Paul', percent: 50 }],
      ),
    );
    expect(JSON.stringify(base.projects.map((p) => [p.items, [...(p.assignments ?? new Map())]]))).toBe(print);
  });
});
