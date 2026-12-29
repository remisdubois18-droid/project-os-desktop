/** D-866 à D-869 — avenant et marché pas encore signés, facture à moitié payée, financement pas encore demandé, enveloppe, sprints qui se croisent, dates, compte rendu. */
import { describe, expect, it } from 'vitest';
import { computeSprints, sprintConflicts, sprintConflictsOf } from '../../src/core/agile/sprints';
import { withRecommendedCompliance } from '../../src/core/compliance';
import type { FieldValues, Item, Proposal } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { evaluateRules } from '../../src/core/domain/rules';
import { createWorkCalendar, workdayFrom } from '../../src/core/domain/workdays';
import { procurementList } from '../../src/core/documents/project-lists-print';
import { resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { incomeFigures, incomeOverview, resolveIncomeConfig, withRecommendedIncome } from '../../src/core/income';
import { DEFAULT_MEETING_TYPE } from '../../src/core/meetings/config';
import { buildMinutes } from '../../src/core/meetings/minutes';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { requestProjectFields } from '../../src/core/portfolio/request-to-project';
import { computeProcurement, resolveProcurementConfig, withRecommendedProcurement } from '../../src/core/procurement';
import { withRolloutGrid } from '../../src/core/rollout/recommended';
import { withRecommendedTraining } from '../../src/core/training';
import { AGILE_BLOCK, agileMethod, item as agileItem } from '../fixtures/bao19/method';

const base = { ...simpleMethod, key: 'test.d866', version: '1.0.0' };
let n = 0;
const make = (typeKey: string, state: string | null, fields: FieldValues = {}): Item => {
  n++;
  return { id: `i${n}`, projectId: 'p', typeKey, ref: `X-${n}`, title: `Titre ${n}`, state, fields, phase: null, rev: 1, deletedAt: null } as unknown as Item;
};

describe('marchés (D-866)', () => {
  const def = withRecommendedProcurement(withRecommendedFinance(base));
  const run = (items: Item[]) => computeProcurement(def, resolveProcurementConfig(def), items, '2026-12-29');
  const market = (state: string) => make('marche', state, { montant_initial: 10_000 });

  it('avenant « En préparation » : hors du montant actuel, montré à part, en plus comme en moins', () => {
    const m = market('en_cours');
    const s = run([m, make('avenant', 'en_cours', { marche: m.id, montant: 1000 }), make('avenant', 'en_preparation', { marche: m.id, montant: 5000 }), make('avenant', 'en_preparation', { marche: m.id, montant: -200 }), make('avenant', 'annulee', { marche: m.id, montant: 9 })]);
    expect(s.contracts[0]).toMatchObject({ amendmentsTotal: 1000, amendmentsCount: 1, amendmentsPending: 4800, amendmentsPendingCount: 2, current: 11_000, amendmentShare: 10, remaining: 11_000 });
    expect(s.contracts[0]!.explanations.find((e) => e.key === 'amendments')!.text.replace(/\s/g, ' ')).toBe('Total « Montant » sur 1 avenant ; 2 avenants pas encore signés, non comptés (4 800,00 €) ; 1 avenant annulé, non compté = 1 000,00 €.');
    const lines = JSON.stringify(procurementList(s));
    expect(lines.match(/pas encore signé, non compté/g)).toHaveLength(2);
  });
  it('un type d’avenant sans statuts compte tout de suite', () => {
    const flat = structuredClone(def) as MethodDefinition;
    delete flat.objectTypes.find((t) => t.key === 'avenant')!.workflow;
    const m = market('en_cours');
    expect(computeProcurement(flat, resolveProcurementConfig(flat), [m, make('avenant', null, { marche: m.id, montant: 500 })], '2026-12-29').contracts[0]).toMatchObject({ current: 10_500, amendmentsPendingCount: 0 });
  });
  it('commande passée ou facture sur un marché pas encore signé : signalé ; signé, ou rien de passé : non', () => {
    const alertsOf = (state: string, pieces: (id: string) => Item[]) => {
      const m = market(state);
      return run([m, ...pieces(m.id)]).alerts.filter((a) => a.kind === 'contract_not_signed').map((a) => a.message.replace(/^.*» : /, ''));
    };
    const both = (id: string) => [make('commande', 'en_cours', { marche: id, montant: 100 }), make('facture', 'a_verifier', { marche: id, montant: 50 }), make('facture', 'a_verifier', { marche: id, montant: 50 })];
    expect(alertsOf('en_preparation', both)).toEqual(['1 commande passée et 2 factures reçues alors que le marché n’est pas encore signé (statut « En préparation »).']);
    expect(alertsOf('notifie', both)).toEqual([]);
    expect(alertsOf('en_preparation', (id) => [make('devis', 'en_cours', { marche: id, montant: 100 })])).toEqual([]);
  });
  it('date de paiement écrite sans le statut : dit, et le statut à prendre est nommé', () => {
    const kinds = (state: string) => run([make('facture', state, { montant: 50, date_paiement: '2026-12-01' })]).alerts.filter((a) => a.kind.startsWith('paid_')).map((a) => a.kind);
    const states = def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === 'facture')!.workflow)!.states;
    const done = states.find((s) => s.category === 'done')!;
    const ready = def.modules!.procurement as { pieces: { kind: string; approvedStates?: string[] }[] };
    const approved = ready.pieces.find((p) => p.kind === 'invoice')!.approvedStates!.find((k) => k !== done.key)!;
    expect(kinds(approved)).toEqual(['paid_not_closed']);
    expect(kinds(done.key)).toEqual([]);
    expect(kinds(states[0]!.key)).toEqual(['paid_without_approval']);
    expect(run([make('facture', approved, { montant: 50, date_paiement: '2026-12-01' })]).alerts.find((a) => a.kind === 'paid_not_closed')!.message).toContain(`Passez-la à « ${done.label} ».`);
  });
});

describe('argent et enveloppe (D-867)', () => {
  const def = withRecommendedIncome(base);
  const config = resolveIncomeConfig(def).config!;
  const read = (items: Item[], d = def) => incomeOverview(d, config, items, '2026-12-29');
  it('« À demander » n’est pas « demandé » : chacun son chiffre', () => {
    const o = read([make('financement', 'a_demander', { montant: 300 }), make('financement', 'demande', { montant: 500 }), make('financement', 'accorde', { montant: 1000 })]);
    expect(o.totals).toMatchObject({ granted: 1000, wanted: 500, toAsk: 300 });
    expect(incomeFigures(o).map((f) => f.label)).toEqual(['Accordé', 'Demandé, pas encore accordé', 'Pas encore demandé', 'Reçu', 'Reste à recevoir', 'En retard']);
  });
  it('un seul statut avant l’accord : il reste « pas encore accordé »', () => {
    const one = structuredClone(def) as MethodDefinition;
    const flow = one.workflows.find((w) => w.states.some((s) => s.key === 'a_demander'))!;
    flow.states = flow.states.filter((s) => s.key !== 'demande');
    expect(read([make('financement', 'a_demander', { montant: 300 })], one).totals).toMatchObject({ wanted: 300, toAsk: 0 });
  });

  const request = { ref: 'DEM-1', requester: '', direction: '', sponsor: '', need: '', expectedResult: '', constraints: '', desiredDate: null, urgency: 'normal' as const, estimate: '', cost: 12_500, currency: '€', loadDays: null };
  const field = resolveFinanceConfig(phasesMethod).config!.budget!.envelopeField!;
  const fields = (o: Parameters<typeof requestProjectFields>[2]) => requestProjectFields(request, phasesMethod.projectFields, o);
  it('le coût prévu d’une demande remplit l’enveloppe, et n’est pas répété', () => {
    const out = fields({ envelope: { field, currency: '€' } });
    expect(out[field]).toBe(12_500);
    expect(out).not.toHaveProperty('moyens');
  });
  it('autre monnaie, méthode sans enveloppe : il reste dans les moyens ; en équipe : nulle part', () => {
    for (const envelope of [{ field, currency: 'CHF' }, null]) {
      const out = fields({ envelope });
      expect(out).not.toHaveProperty(field);
      expect(out.moyens).toContain('Coût prévu à la demande');
    }
    expect(JSON.stringify(fields({ withOrigin: false, envelope: { field, currency: '€' } }))).not.toMatch(/12.?500/);
  });
});

describe('sprints et dates (D-868)', () => {
  const def = agileMethod();
  const sprint = (title: string, state: string, debut?: string, fin?: string) => agileItem('sprint', state, { ...(debut ? { debut } : {}), ...(fin ? { fin } : {}) }, title);
  const totals = (items: Item[]) => computeSprints(def, AGILE_BLOCK, items).sprints;
  it('deux sprints en cours, dates croisées : dits ; le jour commun d’un enchaînement ne compte pas', () => {
    const [a, b, c, d] = [sprint('A', 'en_cours', '2026-12-01', '2026-12-14'), sprint('B', 'en_cours', '2026-12-10', '2026-12-20'), sprint('C', 'planifie', '2026-12-18', '2026-12-30'), sprint('D', 'planifie', '2026-12-30', '2027-01-10')];
    const all = totals([a, b, c, d]);
    expect(sprintConflicts(all)).toEqual([`2 sprints sont en cours en même temps : ${a.ref}, ${b.ref}.`, `Des sprints ont des dates qui se croisent : ${b.ref} et ${c.ref}.`]);
    expect(sprintConflictsOf(all.find((s) => s.id === c.id)!, all)).toEqual([`Ses dates croisent celles de ${b.ref}.`]);
    expect(sprintConflictsOf(all.find((s) => s.id === a.id)!, all)).toEqual([`${b.ref} est aussi en cours.`]);
    expect(sprintConflictsOf(all.find((s) => s.id === d.id)!, all)).toEqual([]);
    expect(sprintConflicts(totals([c, d]))).toEqual([]);
  });
  it('terminé, annulé ou sans dates : rien', () => {
    expect(sprintConflicts(totals([sprint('A', 'termine', '2026-12-01', '2026-12-14'), sprint('B', 'annule', '2026-12-01', '2026-12-14'), sprint('C', 'en_cours', '2026-12-05', '2026-12-14'), sprint('D', 'planifie')]))).toEqual([]);
  });
  it('premier jour de travail à partir d’une date, elle comprise', () => {
    const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
    expect(['2026-12-28', '2027-01-02', '2027-01-03'].map((d) => workdayFrom(week, d))).toEqual(['2026-12-28', '2027-01-04', '2027-01-04']);
  });

  const grid = { label: 'Poste', pluralLabel: 'Postes', kinds: [], steps: ['Installé'] };
  it.each([
    ['vague_deploiement', withRolloutGrid(base, grid), 'debut', 'fin', 'La fin de la vague ne peut pas précéder son début.'],
    ['session_formation', withRecommendedTraining(base), 'date_session', 'dernier_jour', 'Le dernier jour de la session ne peut pas précéder sa date.'],
    ['preuve', withRecommendedCompliance(base), 'valable_du', 'valable_au', 'La fin de validité ne peut pas précéder son début.'],
  ])('%s : la fin ne précède pas le début', (typeKey, def, start, end, message) => {
    expect(validateMethodDefinition(def).issues).toEqual([]);
    const type = def.objectTypes.find((t) => t.key === typeKey)!;
    const said = (fields: FieldValues) => evaluateRules(type, { title: 'T', state: null, fields }).errors.map((r) => r.message);
    expect(said({ [start]: '2026-12-10', [end]: '2026-12-09' })).toEqual([message]);
    for (const ok of [{ [start]: '2026-12-10', [end]: '2026-12-10' }, { [end]: '2026-12-09' }, { [start]: '2026-12-10' }, {}]) expect(said(ok)).toEqual([]);
  });
});

describe('compte rendu (D-869)', () => {
  const type = simpleMethod.objectTypes.find((t) => t.traits.includes('decision'))!;
  const states = simpleMethod.workflows.find((w) => w.key === type.workflow)!.states;
  const line = (typeKey: string, state: string) => {
    const item = make(typeKey, state);
    const proposal = { id: 'p1', status: 'accepted', targetTypeKey: typeKey, resultItemId: item.id, decidedBy: 'Zed', payload: { title: 'T', fields: {} } } as unknown as Proposal;
    const meetingType = { ...DEFAULT_MEETING_TYPE, sections: [{ key: 'v', kind: 'validated' as const, title: 'Décisions et actions validées' }] };
    return buildMinutes({ method: simpleMethod, meeting: make('reunion', null), meetingType, agenda: [], participants: [], generalNotes: '', proposals: [proposal], resultItems: new Map([[item.id, item]]) })[0]!.body;
  };
  it('une décision que le registre ne dit pas prise porte son statut ; prise, ou une action : rien', () => {
    const open = states.find((s) => s.category !== 'done' && s.category !== 'cancelled')!;
    expect(line(type.key, open.key)).toContain(` — statut au registre : ${open.label}`);
    expect(line(type.key, states.find((s) => s.category === 'done')!.key)).not.toContain('statut au registre');
    expect(line('action', 'a_faire')).not.toContain('statut au registre');
  });
});
