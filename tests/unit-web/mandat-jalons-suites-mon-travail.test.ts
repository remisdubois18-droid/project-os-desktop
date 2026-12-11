/**
 * Mandat D-288, tranche jalons-suites (EXT-A-6, affichage) : dans « Mon travail → Décisions à prendre », la fin d'étape dont le jalon
 * est à approbation réservée dit « réservée à « Responsable du budget » » ; pendant une absence datée du titulaire, la ligne dit qui
 * peut décider à sa place (« Luc Petit peut décider à sa place »), phrase unique `holderAbsenceText` (j4a). Lu de `phases.overview`
 * (`approval`), sans aucun calcul de plus. Jalon indicatif : ligne d'avant, au caractère près.
 * Montage de `mandat-f-mon-travail.test.ts` ; le parcours réel : `tests/e2e/mandat-jalons-suites.spec.ts`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MilestoneApprovalView, PhaseOverview } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { formatDateFr } from '../../src/core/domain/dates';
import { phasesMethod } from '../../src/core/methods/builtin';

type Handler = (params: unknown) => unknown;
let handlers: Record<string, Handler> = {};
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: async (method: string, params: unknown) => {
    const h = handlers[method];
    if (!h) throw new Error(`appel inattendu : ${method}`);
    return h(params);
  },
}));

const { currentPerson, exitMeta, exitReservation, loadMyWork } = await import('../../src/renderer/features/my-work/data');

const method: MethodDefinition = (() => {
  const d = structuredClone(phasesMethod);
  return {
    ...d,
    key: 'exemple.reserve',
    version: '1.0.0',
    projectRoles: [{ key: 'resp_budget', label: 'Responsable du budget' }, { key: 'suppleant', label: 'Suppléant' }],
    phases: d.phases.map((p, i) => (i === 0 ? { ...p, exit: { ...(p.exit ?? { checks: [] }), deciderRole: 'resp_budget', approval: 'reserved', delegateRoles: ['suppleant'] } } : p)),
  } as MethodDefinition;
})();

const approval = (holderAbsence?: MilestoneApprovalView['holderAbsence']): MilestoneApprovalView => ({
  mode: 'reserved',
  role: { key: 'resp_budget', label: 'Responsable du budget', person: 'Marie Martin' },
  delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }],
  canDecide: true,
  as: 'station',
  reason: null,
  ...(holderAbsence ? { holderAbsence } : {}),
});

const overview = (a?: MilestoneApprovalView): PhaseOverview =>
  ({
    phases: [
      { key: 'cadrage', label: 'Cadrage', status: 'active', enteredAt: null, exitedAt: null, plannedEnd: '2026-12-20' },
      { key: 'realisation', label: 'Réalisation', status: 'pending', enteredAt: null, exitedAt: null, plannedEnd: null },
    ],
    current: 'cadrage',
    milestoneLabel: 'Validation du cadrage',
    checks: [],
    canApprove: true,
    derogable: false,
    decisions: [],
    roles: [
      { key: 'resp_budget', label: 'Responsable du budget', description: null, person: 'Marie Martin', accountId: null, inMethod: true, phases: [{ key: 'cadrage', label: 'Cadrage', as: 'decider', reserved: true }] },
      { key: 'suppleant', label: 'Suppléant', description: null, person: 'Luc Petit', accountId: null, inMethod: true, phases: [] },
    ],
    points: [],
    missingPoints: [],
    ...(a ? { approval: a } : {}),
  }) as PhaseOverview;

function setup(o: PhaseOverview) {
  const granted = ['projects.get', 'items.list', 'meetings.list', 'proposals.list', 'meetings.get', 'phases.overview'];
  handlers = {
    'access.status': () => ({ team: false, currentAccount: null, selectableAccounts: [] }),
    'access.myPermissions': () => ({ account: null, capabilities: granted.map((m) => ({ method: m, decision: 'granted' })) }),
    'profile.get': () => ({ name: 'Claire' }),
    'projects.list': () => [{ id: 'p1', name: 'Travaux', status: 'active' }],
    'projects.get': () => ({ project: { id: 'p1' }, method: { definition: method } }),
    'items.list': () => [],
    'meetings.list': () => [],
    'proposals.list': () => [],
    'meetings.get': () => ({ participants: [] }),
    'phases.overview': () => o,
  };
}
const screen = async () => (await loadMyWork(currentPerson, { stageExits: true })).projects[0]!;

beforeEach(() => {
  handlers = {};
});

describe('jalons-suites — « Mon travail » dit la décision réservée', () => {
  it('fin d’étape réservée : « réservée à « Responsable du budget » » dans la ligne ; sans absence, aucune phrase de plus', async () => {
    setup(overview(approval()));
    const p = await screen();
    const x = p.exits![0]!;
    expect(x.reserved).toEqual({ role: 'Responsable du budget', absence: null });
    expect(exitMeta(p, x)).toBe(`Travaux · fin d’étape à décider · décideur : Marie Martin (Responsable du budget) · réservée à « Responsable du budget » · attendue le ${formatDateFr('2026-12-20')}`);
    expect(exitReservation(x)).toBeNull();
  });

  it('pendant une absence datée : « Luc Petit peut décider à sa place » (phrase unique de j4a)', async () => {
    setup(overview(approval({ id: 'a1', from: '2026-12-10', to: '2026-12-20', holder: 'Marie Martin', delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }] })));
    const x = (await screen()).exits![0]!;
    expect(x.reserved).toEqual({ role: 'Responsable du budget', absence: 'Absence de Marie Martin du 10/12 au 20/12 : Luc Petit peut décider à sa place.' });
    expect(exitReservation(x)).toBe('Absence de Marie Martin du 10/12 au 20/12 : Luc Petit peut décider à sa place.');
  });

  it('absence sans délégataire nommé : la phrase d’avant le dit, jamais un nom inventé', async () => {
    setup(overview(approval({ id: 'a1', from: '2026-12-10', to: '2026-12-20', holder: 'Marie Martin', delegates: [] })));
    const x = (await screen()).exits![0]!;
    expect(exitReservation(x)).toBe('Absence de Marie Martin du 10/12 au 20/12 : la méthode ne prévoit aucun délégataire pour ce jalon.');
  });

  it('jalon indicatif (aucune `approval`) : ligne d’avant, sans membre nouveau', async () => {
    setup(overview());
    const p = await screen();
    const x = p.exits![0]!;
    expect('reserved' in x).toBe(false);
    expect(exitMeta(p, x)).toBe(`Travaux · fin d’étape à décider · décideur : Marie Martin (Responsable du budget) · attendue le ${formatDateFr('2026-12-20')}`);
    expect(exitReservation(x)).toBeNull();
  });
});
