/** D-1375 : la même personne dans deux sessions en même temps. Aujourd'hui : 30/12/2026. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { readHours } from '../../src/core/domain/hours-text';
import { together } from '../../src/core/domain/same-time';
import { simpleMethod } from '../../src/core/methods/builtin';
import { busyElsewhere, resolveTrainingConfig, sessionClashes, sessionClashText, trainingOverview, withRecommendedTraining } from '../../src/core/training';

const TODAY = '2026-12-30';
const def: MethodDefinition = withRecommendedTraining({ ...simpleMethod, key: 'test.formations', version: '1.0.0' });
const config = resolveTrainingConfig(def).config!;
const { sessions: sc } = config;
const item = (typeKey: string, ref: string, fields: FieldValues, state: string | null): Item => ({ id: ref, projectId: 'p1', typeKey, ref, title: `Titre ${ref}`, state, fields, phase: null, rev: 1, deletedAt: null }) as unknown as Item;
const courses = [item('formation', 'F1', {}, null), item('formation', 'F2', {}, null)];
const session = (ref: string, date: string | null, heures: string | null, qui: string | null, more: FieldValues = {}, state = 'prevue') =>
  item('session_formation', ref, { formation: 'F1', [sc.dateField]: date, [sc.hoursField!]: heures, [sc.trainerField!]: qui, ...more }, state);
let n = 0;
const reg = (personne: string, s: string, state = 'inscrite') => item('inscription', `I${++n}`, { formation: 'F1', personne, session: s }, state);
const read = (...items: Item[]) => trainingOverview(def, config, [...courses, ...items], TODAY);
const said = (...items: Item[]) => Object.fromEntries([...sessionClashes(read(...items))].map(([id, list]) => [id, list.map(sessionClashText)]));

describe('même moment', () => {
  const at = (date: string, hours: string | null, end: string | null = null) => ({ date, end, span: readHours(hours) });
  it('heures qui se croisent, qui se suivent, qui manquent', () => {
    expect(together(at('2027-01-05', '9 h – 12 h'), at('2027-01-05', '11 h – 13 h'))).toBe('time');
    expect(together(at('2027-01-05', '9 h – 12 h'), at('2027-01-05', '12 h – 13 h'))).toBeNull();
    expect(together(at('2027-01-05', '9 h – 12 h'), at('2027-01-05', null))).toBe('day');
    expect(together(at('2027-01-05', '9 h – 12 h'), at('2027-01-05', 'le matin'))).toBe('day');
    expect(together(at('2027-01-05', '9 h – 12 h'), at('2027-01-06', '9 h – 12 h'))).toBeNull();
  });
  it('sans heure de fin, ce qui commence avant est à vérifier, ce qui commence après ne gêne pas', () => {
    expect(together(at('2027-01-05', '9 h'), at('2027-01-05', '14 h – 17 h'))).toBe('day');
    expect(together(at('2027-01-05', '14 h – 17 h'), at('2027-01-05', '9 h'))).toBe('day');
    expect(together(at('2027-01-05', '9 h – 12 h'), at('2027-01-05', '14 h'))).toBeNull();
    expect(together(at('2027-01-05', '9 h'), at('2027-01-05', '9 h'))).toBe('time');
  });
  it('sur plusieurs jours, et de part et d’autre de minuit', () => {
    expect(together(at('2027-01-04', '9 h – 12 h', '2027-01-08'), at('2027-01-06', '10 h – 11 h'))).toBe('time');
    expect(together(at('2027-01-04', '9 h – 12 h', '2027-01-08'), at('2027-01-06', '14 h – 16 h', '2027-01-12'))).toBeNull();
    expect(together(at('2027-01-04', '22 h – 2 h'), at('2027-01-05', '1 h – 3 h'))).toBe('time');
    expect(together(at('2027-01-05', '1 h – 3 h'), at('2027-01-04', '22 h – 2 h'))).toBe('time');
    expect(together(at('2027-01-04', '22 h – 2 h'), at('2027-01-06', '1 h – 3 h'))).toBeNull();
  });
});

describe('sessions', () => {
  it('le même formateur dans deux sessions, de deux formations', () => {
    const items = [session('S1', '2027-01-05', '9 h – 12 h', 'Alix Noir'), session('S2', '2027-01-05', '10 h – 11 h', 'Alix Noir', { formation: 'F2' })];
    expect(said(...items)).toEqual({ S1: ['En même temps que S2 : Alix Noir (qui forme)'], S2: ['En même temps que S1 : Alix Noir (qui forme)'] });
  });
  it('un participant inscrit aux deux, et celui qui forme d’un côté et suit de l’autre', () => {
    const items = [session('S1', '2027-01-05', '9 h – 12 h', 'Alix Noir'), session('S2', '2027-01-05', '10 h – 11 h', 'Dany Roux', { formation: 'F2' }), reg('Bo Petit', 'S1'), reg('Bo Petit', 'S2'), reg('Alix Noir', 'S2'), reg('Cam Lys', 'S1')];
    expect(said(...items)).toEqual({ S1: ['En même temps que S2 : Alix Noir, Bo Petit'], S2: ['En même temps que S1 : Alix Noir, Bo Petit'] });
  });
  it('le même jour sans heure : dit à vérifier, jamais affirmé', () => {
    expect(said(session('S1', '2027-01-05', null, 'Alix Noir'), session('S2', '2027-01-05', '10 h – 11 h', 'Alix Noir')).S1).toEqual(['Le même jour que S2, heures à vérifier : Alix Noir (qui forme)']);
  });
  it('rien pour une session annulée, passée, sans date, une absence ou deux personnes différentes', () => {
    const one = session('S1', '2027-01-05', '9 h – 12 h', 'Alix Noir');
    expect(said(one, session('S2', '2027-01-05', '9 h – 12 h', 'Alix Noir', {}, 'annulee'))).toEqual({});
    expect(said(session('S1', '2026-12-01', '9 h – 12 h', 'Alix Noir'), session('S2', '2026-12-01', '9 h – 12 h', 'Alix Noir'))).toEqual({});
    expect(said(one, session('S2', null, '9 h – 12 h', 'Alix Noir'))).toEqual({});
    expect(said(one, session('S2', '2027-01-05', '9 h – 12 h', 'Alex Noir'))).toEqual({});
    expect(said(one, session('S2', '2027-01-05', '9 h – 12 h', null), reg('Bo Petit', 'S1'), reg('Bo Petit', 'S2', 'absence'))).toEqual({});
  });
  it('beaucoup de noms : les premiers, puis le nombre', () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const text = said(session('S1', '2027-01-05', '9 h – 12 h', null), session('S2', '2027-01-05', '9 h – 12 h', null), ...names.flatMap((p) => [reg(p, 'S1'), reg(p, 'S2')])).S1;
    expect(text).toEqual(['En même temps que S2 : A, B, C, D et 3 autres']);
  });
});

it('à l’inscription : qui est déjà pris, et qui forme dans cette session', () => {
  const o = read(session('S1', '2027-01-05', '9 h – 12 h', 'Alix Noir'), session('S2', '2027-01-05', '10 h – 11 h', 'Dany Roux', { formation: 'F2' }), session('S3', '2027-01-05', null, 'Eli Sol'), reg('Bo Petit', 'S2'));
  expect(busyElsewhere(o, 'S1', ['Bo Petit', 'Alix Noir', 'Dany Roux', 'Eli Sol', 'Cam Lys'])).toEqual([
    { person: 'Bo Petit', ref: 'S2', sure: true, leads: false },
    { person: 'Alix Noir', ref: 'S1', sure: true, leads: true },
    { person: 'Dany Roux', ref: 'S2', sure: true, leads: false },
    { person: 'Eli Sol', ref: 'S3', sure: false, leads: false },
  ]);
  expect(busyElsewhere(o, 'inconnue', ['Bo Petit'])).toEqual([]);
});
