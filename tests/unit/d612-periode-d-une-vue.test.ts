/** D-612 : une vue peut ne montrer qu'une période, comptée depuis le jour où on la regarde. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { ViewSchema, type MethodDefinition, type ViewDef, type ViewPeriod } from '../../src/core/contracts/method';
import { viewCardEntries } from '../../src/core/domain/cockpit';
import { diffMethods } from '../../src/core/domain/method-diff';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { inPeriod, periodWords, scopeWords, startFields, viewShows } from '../../src/core/domain/view-start';
import { removeTypeField } from '../../src/core/studio/editing';
import { viewStartWords } from '../../src/core/studio/method-words';
import { methodeTotaux } from '../fixtures/totaux';

const JOUR = '2027-02-27';
const view = (more: Partial<ViewDef>): ViewDef => ({ key: 'v', label: 'Bientôt', kind: 'list', typeKeys: ['action'], ...more });
const withView = (v: ViewDef): MethodDefinition => ({ ...methodeTotaux(), views: [v] });
const next30: ViewPeriod = { field: 'echeance', when: 'next', days: 30 };
const item = (echeance: string | null, state = 'ouvert'): Item => ({ id: `i-${echeance}`, ref: 'A-1', typeKey: 'action', title: 'x', state, fields: echeance ? { echeance } : {}, deletedAt: null }) as unknown as Item;

describe('période', () => {
  it.each<[string, ViewPeriod, string[], string[]]>([
    ['avant aujourd’hui', { field: 'd', when: 'past' }, ['2027-02-26'], ['2027-02-27', '2027-02-28']],
    ['aujourd’hui', { field: 'd', when: 'today' }, ['2027-02-27'], ['2027-02-26', '2027-02-28']],
    ['prochains jours, fin de mois comprise', { field: 'd', when: 'next', days: 2 }, ['2027-02-27', '2027-03-01'], ['2027-02-26', '2027-03-02']],
    ['retards compris', { field: 'd', when: 'until', days: 2 }, ['2020-01-01', '2027-03-01'], ['2027-03-02']],
    ['derniers jours', { field: 'd', when: 'last', days: 27 }, ['2027-01-31', '2027-02-27'], ['2027-01-30', '2027-02-28']],
  ])('%s', (_nom, period, oui, non) => {
    for (const d of oui) expect([d, inPeriod(period, d, JOUR)]).toEqual([d, true]);
    for (const d of non) expect([d, inPeriod(period, d, JOUR)]).toEqual([d, false]);
    expect(inPeriod(period, undefined, JOUR)).toBe(false);
  });
  it('se dit en mots, avec la condition', () => {
    expect(periodWords({ field: 'd', when: 'next', days: 1 }, 'Échéance')).toBe('Échéance d’ici demain');
    expect(periodWords({ field: 'd', when: 'until', days: 30 }, 'Échéance')).toBe('Échéance déjà passée ou dans les 30 prochains jours');
    const v = view({ showPeriod: next30, showWhen: { op: 'eq', field: 'state', value: 'ouvert' } });
    expect(scopeWords(withView(v), v)).toMatch(/« Ouvert », et Échéance dans les 30 prochains jours$/);
    expect(viewStartWords(withView(v), v)).toEqual([`montre seulement : ${scopeWords(withView(v), v)}`]);
  });
});

describe('vue', () => {
  it('la période et la condition s’appliquent ensemble, et suivent le jour', () => {
    const v = view({ showPeriod: next30, showWhen: { op: 'eq', field: 'state', value: 'ouvert' } });
    const def = withView(v);
    expect(viewShows(def, v, item('2027-03-20'), JOUR)).toBe(true);
    expect(viewShows(def, v, item('2027-03-20', 'clos'), JOUR)).toBe(false);
    expect(viewShows(def, v, item('2027-03-20'), '2027-03-21')).toBe(false);
    expect(viewShows(def, v, item(null), JOUR)).toBe(false);
    expect(viewCardEntries(def, ['action'], [item('2027-03-20'), item('2027-06-01')], { limit: 5, scope: { showPeriod: next30, today: JOUR } }).total).toBe(1);
  });
  it('un élément créé depuis la vue reçoit la date du jour seulement pour « Aujourd’hui »', () => {
    const of = (showPeriod: ViewPeriod) => startFields(withView(view({ showPeriod })), view({ showPeriod }), 'action', JOUR);
    expect(of({ field: 'echeance', when: 'today' })).toEqual({ echeance: JOUR });
    expect(of(next30)).toEqual({});
  });
});

describe('méthode', () => {
  const messages = (v: ViewDef) => {
    const r = validateMethodDefinition(withView(v));
    return r.ok ? [] : r.issues.map((i) => i.message);
  };
  it('refuse un champ qui n’est pas une date, et un nombre de jours absent ou hors bornes', () => {
    expect(messages(view({ showPeriod: next30 }))).toEqual([]);
    expect(messages(view({ showPeriod: { ...next30, field: 'cout' } })).join()).toMatch(/date inconnue/);
    for (const bad of [{ field: 'echeance', when: 'next' }, { field: 'echeance', when: 'today', days: 3 }, { ...next30, days: 0 }]) expect(ViewSchema.safeParse(view({ showPeriod: bad as ViewPeriod })).success).toBe(false);
  });
  it('comparée, et retirée avec son champ', () => {
    expect(JSON.stringify(diffMethods(withView(view({})), withView(view({ showPeriod: next30 }))))).toContain('période de la vue modifiée');
    expect(removeTypeField(withView(view({ showPeriod: next30 })), 'action', 'echeance').views[0]!.showPeriod).toBeUndefined();
  });
});
