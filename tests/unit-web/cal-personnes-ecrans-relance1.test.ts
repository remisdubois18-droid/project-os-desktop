/**
 * CAL-c, relance 1 (D-156) — écran « Mes jours de travail », points 3, 6, 7, 8, 9, 10 : personnes proposées par leur identité (compte ou nom),
 * jours retirés reconnus par l'identité de la ligne, brouillon gardé tant qu'il n'est pas enregistré, rythme sans date refusé en phrase,
 * liste des comptes lue par `callIfAllowed`. Essais écrits ROUGES avant le correctif. Dates écrites en dur.
 */
import pageSource from '../../src/renderer/features/workdays/MyWorkDaysPage.tsx?raw';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkcalPerson, WorkcalState, WorkcalWithdrawn } from '../../src/core/contracts/api/workcal';
import type { WorkcalView } from '../../src/renderer/api/workcal';
import { MyWorkDaysView, type MyWorkDaysViewProps } from '../../src/renderer/features/workdays/MyWorkDaysPage';
import { draftDirty, draftOf, draftProblem, emptyDraft, emptyRhythm } from '../../src/renderer/features/workdays/people-workdays-messages';
import { OTHER_VALUE, targetKey, targetOptions, withdrawnOf } from '../../src/renderer/features/workdays/people-targets';

const calls: string[] = [];
const allowed = vi.fn(async (method: string) => (calls.push(`allowed:${method}`), [{ id: 'acc-paul', name: 'Paul', active: true }]));
vi.mock('../../src/renderer/components/permissions', () => ({ callIfAllowed: (m: string) => allowed(m), decisionFor: vi.fn(), permissionFor: vi.fn() }));
vi.mock('../../src/renderer/api/client', () => ({ call: vi.fn(async (m: string) => (calls.push(`call:${m}`), [])), callFor: vi.fn(), toApiError: (e: unknown) => e }));

const day = (d: string) => ({ from: d, to: d, part: 'day' as const });
const claraAccount: WorkcalPerson = { name: 'Clara', account: 'acc-clara', rhythm: null, rhythms: [], off: [day('2031-03-10')], worked: [] };
const claraName: WorkcalPerson = { name: 'Clara', account: null, rhythm: null, rhythms: [], off: [day('2031-03-11')], worked: [] };
const marc: WorkcalPerson = { name: 'Marc', account: 'acc-marc', rhythm: null, rhythms: [], off: [day('2031-05-02')], worked: [] };
const wd = (person: string, account: string | null, from: string): WorkcalWithdrawn => ({ scope: 'person', person, account, kind: 'off', from, to: from, part: 'day', key: '', removedAt: 'x', removedBy: 'x' });
const state = (over: Partial<WorkcalState> & { self: WorkcalState['self'] }): WorkcalState => ({ team: { source: 'default', rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null }, people: [], project: null, withdrawn: [], holidaysConfirmed: true, ...over });
const view = (s: WorkcalState): WorkcalView => {
  const d = { permission: 'yes' as const, account: s.self.accountId };
  return { state: s, canEditTeam: s.self.admin, decision: d, personDecision: d, calendarOf: () => { throw new Error('non lu'); } };
};
const props = (v: WorkcalView, over: Partial<MyWorkDaysViewProps> = {}): MyWorkDaysViewProps => ({ view: v, accounts: [], picked: targetOptions(v.state.self, v.state.people, [])[0]?.value ?? '', otherName: '', draft: emptyDraft(), busy: false, error: null, problem: null, saved: false, onPick: () => undefined, onOtherName: () => undefined, onDraft: () => undefined, onSave: () => undefined, onRestore: () => undefined, ...over });

describe('point 3 : mode individuel, jours rattachés à un compte', () => {
  const self = { accountId: null, name: 'Marc', team: false, admin: true };
  it('la personne rattachée à un compte est proposée par son compte, jamais par un nom (pas de seconde ligne)', () => {
    const options = targetOptions(self, [marc, claraAccount], []);
    expect(options.map((o) => [o.label, o.target])).toEqual([['Marc (moi)', { account: 'acc-marc', name: null }], ['Clara', { account: 'acc-clara', name: null }]]);
  });
  it('sans ligne à compte, la seule personne s’écrit par son nom (comme avant)', () => {
    expect(targetOptions(self, [], []).map((o) => o.target)).toEqual([{ account: null, name: 'Marc' }]);
  });
});

describe('point 6 : jours retirés reconnus par l’identité de la ligne', () => {
  it('deux lignes de même nom (à compte, sans compte) ne se mélangent pas', () => {
    const all = [wd('Clara', 'acc-clara', '2031-01-01'), wd('Clara', null, '2031-02-02'), wd('Autre', null, '2031-03-03')];
    expect(withdrawnOf(all, { account: 'acc-clara', name: null }).map((w) => w.from)).toEqual(['2031-01-01']);
    expect(withdrawnOf(all, { account: null, name: 'Clara' }).map((w) => w.from)).toEqual(['2031-02-02']);
    expect(withdrawnOf(all, { account: null, name: ' Clara ' }).map((w) => w.from)).toEqual(['2031-02-02']);
  });
  it('équipe, Administrateur : la ligne par nom dont le nom est celui d’un compte le dit (jours d’avant le compte, non comptés)', () => {
    const v = view(state({ self: { accountId: 'acc-marc', name: 'Marc', team: true, admin: true }, people: [marc, claraAccount, claraName] }));
    const accounts = [{ id: 'acc-marc', name: 'Marc' }, { id: 'acc-clara', name: 'Clara' }];
    const options = targetOptions(v.state.self, v.state.people, accounts);
    expect(options.map((o) => o.target)).toEqual([{ account: 'acc-marc', name: null }, { account: 'acc-clara', name: null }, { account: null, name: 'Clara' }]);
    const named = html(props(v, { accounts, picked: options[2]!.value }));
    expect(named).toContain('jours d’avant le compte, non comptés');
    expect(html(props(v, { accounts, picked: options[1]!.value }))).not.toContain('jours d’avant le compte, non comptés');
  });
  it('un compte inactif qui a des jours reste proposé par son compte', () => {
    const options = targetOptions({ accountId: 'acc-marc', name: 'Marc', team: true, admin: true }, [claraAccount], [{ id: 'acc-marc', name: 'Marc' }, { id: 'acc-clara', name: 'Clara', active: false }]);
    expect(options.map((o) => o.target)).toEqual([{ account: 'acc-marc', name: null }, { account: 'acc-clara', name: null }]);
  });
});
const html = (p: MyWorkDaysViewProps) => renderToStaticMarkup(createElement(MyWorkDaysView, p));

describe('point 7 : écrire pour autrui sans tout lire', () => {
  it('un compte qui n’est pas `admin` (écrit pour tous sans tout lire) ne choisit que lui-même', () => {
    const self = { accountId: 'acc-paul', name: 'Paul', team: true, admin: false };
    expect(targetOptions(self, [], [{ id: 'acc-sophie', name: 'Sophie' }]).map((o) => o.label)).toEqual(['Paul (moi)']);
  });
});

describe('point 8 : rythme sans date « À partir du »', () => {
  it('refusé par une phrase, jamais jeté en silence ; vider la date d’un rythme existant est refusé aussi', () => {
    const draft = { ...emptyDraft(), rhythms: [emptyRhythm('')] };
    expect(draftProblem(draft)).toMatch(/« À partir du »/);
    const existing = draftOf({ ...claraAccount, rhythms: [{ from: '2031-01-01', rhythm: null }] });
    expect(draftProblem(existing)).toBeNull();
    existing.rhythms[0]!.from = '';
    expect(draftProblem(existing)).toMatch(/« À partir du »/);
  });
});

describe('point 9 : liste des comptes lue par `callIfAllowed`', () => {
  beforeEach(() => (calls.length = 0));
  it('`access.accounts` est lue par `callIfAllowed`, jamais par un appel direct (aucun refus inscrit)', async () => {
    const { loadAccountChoices } = await import('../../src/renderer/features/workdays/people-targets-load');
    const list = await loadAccountChoices();
    expect(list).toEqual([{ id: 'acc-paul', name: 'Paul', active: true }]);
    expect(calls).toEqual(['allowed:access.accounts']);
  });
});

describe('point 10 : saisie gardée', () => {
  it('le brouillon n’est « modifié » que s’il diffère de l’état lu', () => {
    expect(draftDirty(draftOf(claraAccount), claraAccount)).toBe(false);
    expect(draftDirty({ ...draftOf(claraAccount), off: [] }, claraAccount)).toBe(true);
    expect(draftDirty(emptyDraft(), null)).toBe(false);
    expect(draftDirty({ ...emptyDraft(), off: [{ from: '2031-01-01', to: '', part: 'day' }] }, null)).toBe(true);
  });
  it('« une autre personne » : taper le nom ne change pas la clé du brouillon (aucun effacement)', () => {
    expect(targetKey(OTHER_VALUE, { account: null, name: 'Cla' })).toBe(targetKey(OTHER_VALUE, { account: null, name: 'Clara' }));
    expect(targetKey('n:Clara', { account: null, name: 'Clara' })).not.toBe(targetKey(OTHER_VALUE, null));
  });
  it('l’écran déclare la garde de sortie (UI-02) et demande confirmation avant de changer de personne', () => {
    const src = pageSource;
    expect(src).toMatch(/useDirtyGuard\(/);
    expect(src).toMatch(/afterLeaveGuards\(/); // W5-1 : la confirmation passe par la fenêtre de l’application (asynchrone)
  });
});
