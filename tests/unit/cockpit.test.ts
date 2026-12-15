import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { blankMethod, simpleMethod } from '../../src/core/methods/builtin';
import { pilotageSimpleMethod } from '../fixtures/example-methods';

let n = 0;
function item(typeKey: string, state: string | null, fields: Item['fields'] = {}, extra: Partial<Item> = {}): Item {
  n++;
  const prefix = typeKey === 'action' ? 'A' : typeKey === 'decision' ? 'D' : 'R';
  return {
    id: `id-${n}`,
    projectId: 'p',
    typeKey,
    ref: `${prefix}-${n}`,
    title: `${typeKey} ${n}`,
    state,
    fields,
    origin: { kind: 'manual' },
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    rev: 1,
    deletedAt: null,
    phase: null,
    ...extra,
  };
}

const TODAY = '2026-10-10';

describe('cockpit (UC-15)', () => {
  it('calcule avancement, retards, blocages, prochaine action, décisions et réunion depuis les données', () => {
    const items = [
      item('action', 'terminee', { echeance: '2026-10-01' }),
      item('action', 'a_faire', { echeance: '2026-10-05', responsable: 'Alex' }), // en retard
      item('action', 'en_cours', { echeance: '2026-10-12' }), // prochaine action
      item('action', 'bloquee', { echeance: '2026-10-20' }), // bloquée (indicateur de la méthode)
      item('action', 'annulee', { echeance: '2026-09-01' }), // annulée : ni retard ni avancement
      item('action', 'a_faire', {}), // sans échéance
      item('action', 'a_faire', { echeance: '2026-09-30' }, { deletedAt: '2026-10-02' }), // supprimée : ignorée
      item('decision', 'a_instruire', {}),
      item('decision', 'prise', { date_decision: '2026-10-01' }),
      item('reunion', 'planifiee', { date_reunion: '2026-10-09' }), // passée
      item('reunion', 'planifiee', { date_reunion: '2026-10-15' }), // prochaine
      item('reunion', 'annulee', { date_reunion: '2026-10-11' }),
    ];
    const c = computeCockpit(simpleMethod, items, TODAY);
    const actions = c.progress.find((p) => p.typeKey === 'action')!;
    expect(actions).toMatchObject({ total: 6, done: 1, cancelled: 1, open: 4 });
    expect(actions.ratio).toBeCloseTo(1 / 5);
    expect(c.overdue.map((e) => e.ref)).toEqual(['A-2']);
    expect(c.overdue[0]).toMatchObject({ assignee: 'Alex', date: '2026-10-05', stateLabel: 'À faire' });
    expect(c.blocked.map((e) => e.ref)).toEqual(['A-4']);
    expect(c.nextAction?.ref).toBe('A-2');
    expect(c.pendingDecisions.map((e) => e.ref)).toEqual(['D-8']);
    expect(c.nextMeeting?.ref).toBe('R-11');
    expect(c.nextMilestone).toBeNull();
    // Méthode simple 1.8.0 (audit US-037) : le type « Mise en production » est un jalon ; aucune ici.
    expect(c.noMilestoneType).toBe(false);
    expect(c.noMeetingType).toBe(false);
    // Alertes de contrôle (méthode simple 1.2.0) : actions en cours ou bloquées sans responsable.
    expect(c.warnings.map((w) => w.ref)).toEqual(['A-3', 'A-4']);
    expect(c.warnings[0]!.messages).toEqual(['Une action en cours ou bloquée devrait avoir un responsable.']);
  });

  it('désigne le prochain jalon ouvert à venir quand la méthode définit un type jalon', () => {
    const def = structuredClone(blankMethod);
    def.objectTypes.push({
      key: 'jalon',
      label: 'Jalon',
      pluralLabel: 'Jalons',
      refPrefix: 'J',
      traits: ['milestone'],
      workflow: 'action',
      fields: [{ key: 'date_jalon', label: 'Date', type: 'date' }],
      roles: { date: 'date_jalon' },
    });
    const j = (state: string, date: string, ref: string) => ({ ...item('jalon', state, { date_jalon: date }), ref });
    const c = computeCockpit(def, [j('fait', '2026-10-11', 'J-1'), j('a_faire', '2026-10-01', 'J-2'), j('a_faire', '2026-11-02', 'J-3'), j('a_faire', '2026-10-20', 'J-4')], TODAY);
    expect(c.noMilestoneType).toBe(false);
    expect(c.nextMilestone?.ref).toBe('J-4');
  });

  it('reste utilisable avec la méthode vierge et sans données', () => {
    const c = computeCockpit(blankMethod, [], TODAY);
    expect(c).toMatchObject({ progress: [], overdue: [], blocked: [], nextAction: null, pendingDecisions: [], nextMeeting: null, noMeetingType: true });
  });
});

describe('cockpit et modules (E-4)', () => {
  it('l’avancement ne compte ni les risques ni les lignes budgétaires (encarts des modules)', () => {
    const c = computeCockpit(pilotageSimpleMethod(), [item('action', 'terminee'), item('risque', 'identifie'), item('ligne_budgetaire', 'payee')], TODAY);
    expect(c.progress.map((p) => p.typeKey)).toEqual(['action']);
  });
});
