/**
 * BAO-17 (D-259), étape 1 — calcul pur de la feuille de route (`src/core/portfolio/roadmap.ts`) :
 * - période d'un projet = plus petit début et plus grande fin des périodes `planningSpan` de ses éléments (règle de la
 *   frise), éléments supprimés jamais comptés ; projet sans élément daté : `span` nul (« Aucune date »), jamais une barre ;
 * - jalons datés seulement (élément de trait `milestone` avec une date), par date puis référence ;
 * - étapes et fins prévues seulement si la vue des étapes est donnée (fiche lue) ; sinon « Étapes non lues » ;
 * - jalon de l'étape en cours « dépassé » : même règle que le tableau de bord (date passée et projet actif) ;
 * - échelle commune : de la plus petite à la plus grande date dessinée, aujourd'hui compris.
 * Valeurs attendues écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { Item, ProjectStatus } from '../../src/core/contracts/entities';
import { computeRoadmapRow, roadmapRange, ROADMAP_PHASES_NOT_READ, type RoadmapProjectInput } from '../../src/core/portfolio/roadmap';
import { roadmapMethod } from '../fixtures/bao17/methods';

const def = roadmapMethod();
let seq = 0;
const item = (typeKey: string, fields: Record<string, unknown>, over: Partial<Item> = {}): Item => {
  seq += 1;
  return {
    id: `i-${seq}`,
    projectId: 'p-1',
    typeKey,
    ref: `${typeKey === 'jalon' ? 'J' : 'A'}-${seq}`,
    title: `Élément ${seq}`,
    state: null,
    fields: fields as Item['fields'],
    phase: null,
    origin: { kind: 'manual' },
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 'Lou',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 'Lou',
    rev: 1,
    deletedAt: null,
    ...over,
  };
};
const phasesView = (current: string | null, ends: Record<string, string | null> = {}) => ({
  phases: def.phases.map((p) => ({ key: p.key, label: p.label, plannedEnd: ends[p.key] ?? null })),
  current,
  milestoneLabel: null,
});
const input = (over: Partial<RoadmapProjectInput>): RoadmapProjectInput => ({
  project: { id: 'p-1', code: 'P1', name: 'Projet 1', status: 'active' as ProjectStatus },
  def,
  items: [],
  phases: null,
  dependencyConflicts: 0,
  ...over,
});
const TODAY = '2026-06-15';

describe('BAO-17 — période d’un projet', () => {
  it('plus petit début, plus grande fin ; dates inversées d’un élément remises dans l’ordre (règle de la frise)', () => {
    const row = computeRoadmapRow(
      input({
        items: [
          item('action', { debut: '2026-03-10', echeance: '2026-04-01' }),
          item('action', { debut: '2026-05-20', echeance: '2026-02-01' }), // inversées : 02-01 → 05-20
          item('action', { echeance: '2026-07-31' }), // échéance seule : un jour
          item('action', {}), // sans date : hors de la période
        ],
      }),
      TODAY,
    );
    expect(row.span).toEqual({ start: '2026-02-01', end: '2026-07-31' });
    expect(row.datedItems).toBe(3);
  });

  it('élément supprimé : jamais compté', () => {
    const row = computeRoadmapRow(
      input({ items: [item('action', { debut: '2026-03-10', echeance: '2026-04-01' }), item('action', { debut: '2025-01-01', echeance: '2027-12-31' }, { deletedAt: '2026-05-01T00:00:00Z' })] }),
      TODAY,
    );
    expect(row.span).toEqual({ start: '2026-03-10', end: '2026-04-01' });
    expect(row.datedItems).toBe(1);
  });

  it('élément annulé : ni dans la période, ni parmi les jalons, comme au tableau de bord', () => {
    const cancelled = def.workflows.find((w) => w.key === 'action')!.states.find((x) => x.category === 'cancelled')!.key;
    const row = computeRoadmapRow(
      input({ items: [item('action', { debut: '2026-03-10', echeance: '2026-04-01' }), item('action', { debut: '2025-01-01', echeance: '2027-12-31' }, { state: cancelled }), item('jalon', { date_jalon: '2027-06-01' }, { state: cancelled })] }),
      TODAY,
    );
    expect([row.span, row.datedItems, row.milestones]).toEqual([{ start: '2026-03-10', end: '2026-04-01' }, 1, []]);
  });

  it('aucun élément daté : « Aucune date » (span nul), aucun jalon', () => {
    const row = computeRoadmapRow(input({ items: [item('action', {}), item('jalon', {})] }), TODAY);
    expect(row.span).toBeNull();
    expect(row.datedItems).toBe(0);
    expect(row.milestones).toEqual([]);
  });
});

describe('BAO-17 — jalons datés', () => {
  it('seulement les éléments de trait jalon qui ont une date, par date puis référence', () => {
    const j1 = item('jalon', { date_jalon: '2026-09-01' });
    const j2 = item('jalon', { date_jalon: '2026-04-01' });
    const sans = item('jalon', {});
    const supprime = item('jalon', { date_jalon: '2026-05-01' }, { deletedAt: '2026-05-02T00:00:00Z' });
    const action = item('action', { echeance: '2026-04-01' });
    const row = computeRoadmapRow(input({ items: [j1, sans, action, j2, supprime] }), TODAY);
    expect(row.milestones).toEqual([
      { itemId: j2.id, ref: j2.ref, title: j2.title, date: '2026-04-01' },
      { itemId: j1.id, ref: j1.ref, title: j1.title, date: '2026-09-01' },
    ]);
    expect(row.span).toEqual({ start: '2026-04-01', end: '2026-09-01' });
  });
});

describe('BAO-17 — étapes et fins prévues', () => {
  it('fiche lue : étapes, état (passée, en cours, à venir), fin prévue, jalon de sortie, dépassement de l’étape en cours', () => {
    const row = computeRoadmapRow(input({ phases: phasesView('realisation', { cadrage: '2026-02-28', realisation: '2026-06-01', cloture: '2026-12-31' }) }), TODAY);
    expect(row.phases).toEqual({
      applicable: true,
      value: [
        { key: 'cadrage', label: 'Cadrage', plannedEnd: '2026-02-28', state: 'passed', milestoneLabel: 'Validation du cadrage', late: false },
        { key: 'realisation', label: 'Réalisation', plannedEnd: '2026-06-01', state: 'current', milestoneLabel: def.phases[1]!.exit!.label, late: true },
        { key: 'cloture', label: 'Clôture', plannedEnd: '2026-12-31', state: 'upcoming', milestoneLabel: def.phases[2]!.exit!.label, late: false },
      ],
    });
  });

  it('projet clôturé : jamais « dépassé » ; toutes les étapes passées : aucune en cours', () => {
    const closed = computeRoadmapRow(input({ project: { id: 'p-1', code: null, name: 'P', status: 'closed' }, phases: phasesView('realisation', { realisation: '2026-01-01' }) }), TODAY);
    expect(closed.phases.applicable && closed.phases.value.map((p) => p.late)).toEqual([false, false, false]);
    const after = computeRoadmapRow(input({ phases: phasesView(null, { cloture: '2026-01-01' }) }), TODAY);
    expect(after.phases.applicable && after.phases.value.map((p) => [p.state, p.late])).toEqual([
      ['passed', false],
      ['passed', false],
      ['passed', false],
    ]);
  });

  it('vue des étapes absente : « Étapes non lues » ; code gardé (marque `card` retirée, D-428 lot 3)', () => {
    const row = computeRoadmapRow(input({ phases: null }), TODAY);
    expect(row.phases).toEqual({ applicable: false, reason: ROADMAP_PHASES_NOT_READ });
    expect(row.code).toBe('P1');
  });

  it('méthode sans étapes : sans objet', () => {
    const row = computeRoadmapRow(input({ def: { ...def, phases: [] } }), TODAY);
    expect(row.phases.applicable).toBe(false);
    expect(!row.phases.applicable && row.phases.reason).toMatch(/pas d’étapes/);
  });
});

describe('BAO-17 — échelle commune', () => {
  it('de la plus petite à la plus grande date dessinée, aujourd’hui et fins prévues comprises', () => {
    const a = computeRoadmapRow(input({ items: [item('action', { debut: '2026-03-10', echeance: '2026-04-01' })], phases: phasesView('cadrage', { cloture: '2027-01-15' }) }), TODAY);
    const b = computeRoadmapRow(input({ items: [] }), TODAY);
    expect(roadmapRange([a, b], TODAY)).toEqual({ start: '2026-03-10', end: '2027-01-15' });
    expect(roadmapRange([b], TODAY)).toEqual({ start: TODAY, end: TODAY });
  });
});
