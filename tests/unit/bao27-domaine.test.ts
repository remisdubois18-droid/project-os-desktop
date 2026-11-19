/**
 * BAO-27 (D-259) — règles pures de la demande d'absence (`core/domain/leave.ts`) : bornes, qui peut décider, états, « inscrite » calculée,
 * paramètres de l'inscription par `workcal.setPerson`. Aucune horloge.
 */
import { describe, expect, it } from 'vitest';
import { leaveRecordHidesNameLine, leaveRecorded, leaveSpanProblem, leaveStage, leaveTransition, LEAVE_STATUSES, mayDecideLeave, recordParamsWithLeave } from '../../src/core/domain/leave';

const span = (from: string, to: string = from, part: 'day' | 'am' | 'pm' = 'day') => ({ from, to, part });

describe('BAO-27 : bornes d’une demande', () => {
  it('dates réelles entre 2000 et 2999, dans l’ordre ; journée, matin ou après-midi', () => {
    expect(leaveSpanProblem(span('2031-03-10', '2031-03-14'))).toBeNull();
    expect(leaveSpanProblem(span('2031-03-10', '2031-03-10', 'pm'))).toBeNull();
    expect(leaveSpanProblem(span('2000-01-01', '2999-12-31'))).toBeNull();
    for (const bad of [span('2031-03-14', '2031-03-10'), span('1999-12-31'), span('3000-01-01'), span('2031-02-30'), span('2031-13-01'), span('10/03/2031'), span('')]) expect(leaveSpanProblem(bad), JSON.stringify(bad)).not.toBeNull();
    expect(leaveSpanProblem({ from: '2031-03-10', to: '2031-03-10', part: 'soir' })).not.toBeNull();
  });
});

describe('BAO-27 : qui peut valider ou refuser', () => {
  const marie = 'marie';
  it('un Administrateur, ou le responsable (N+1) direct ; personne d’autre', () => {
    expect(mayDecideLeave({ actor: 'paul', requester: marie, admin: true, managerOfRequester: null })).toBe(true);
    expect(mayDecideLeave({ actor: 'remi', requester: marie, admin: false, managerOfRequester: 'remi' })).toBe(true);
    expect(mayDecideLeave({ actor: 'zoe', requester: marie, admin: false, managerOfRequester: 'remi' })).toBe(false);
    expect(mayDecideLeave({ actor: 'zoe', requester: marie, admin: false, managerOfRequester: null })).toBe(false);
  });
  it('jamais la personne elle-même, même Administrateur, même inscrite comme son propre responsable', () => {
    expect(mayDecideLeave({ actor: marie, requester: marie, admin: true, managerOfRequester: null })).toBe(false);
    expect(mayDecideLeave({ actor: marie, requester: marie, admin: false, managerOfRequester: marie })).toBe(false);
    expect(mayDecideLeave({ actor: marie, requester: marie, admin: true, managerOfRequester: marie })).toBe(false);
  });
});

describe('BAO-27 : états', () => {
  it('seule une demande en attente se retire ou se décide, une seule fois', () => {
    expect(leaveTransition('pending', 'withdraw')).toEqual({ next: 'withdrawn' });
    expect(leaveTransition('pending', 'approve')).toEqual({ next: 'approved' });
    expect(leaveTransition('pending', 'refuse')).toEqual({ next: 'refused' });
    for (const status of LEAVE_STATUSES.filter((s) => s !== 'pending')) for (const action of ['withdraw', 'approve', 'refuse'] as const) expect(leaveTransition(status, action), `${status} ${action}`).toHaveProperty('problem');
  });
  it('« inscrite » : seulement validée ET relue dans les jours non travaillés, mêmes dates et même partie de journée', () => {
    const off = [span('2031-03-10', '2031-03-14'), span('2031-04-07', '2031-04-07', 'am')];
    expect(leaveRecorded(span('2031-03-10', '2031-03-14'), off)).toBe(true);
    expect(leaveRecorded(span('2031-04-07', '2031-04-07', 'am'), off)).toBe(true);
    expect(leaveRecorded(span('2031-04-07'), off)).toBe(false);
    expect(leaveRecorded(span('2031-03-10', '2031-03-13'), off)).toBe(false);
    expect(leaveRecorded(span('2031-03-10', '2031-03-14'), [])).toBe(false);
    expect(leaveStage('approved', true)).toBe('recorded');
    expect(leaveStage('approved', false)).toBe('to-record');
    for (const s of ['pending', 'refused', 'withdrawn'] as const) expect(leaveStage(s, true)).toBe(s);
  });
});

describe('BAO-27 : inscrire par `workcal.setPerson` (valeurs absolues relues)', () => {
  it('garde tout ce qui est déjà saisi et ajoute l’absence ; jamais deux fois ; jamais un nom', () => {
    const person = { rhythms: [{ from: '2031-01-01', rhythm: null }], off: [span('2031-01-06')], worked: [span('2031-01-11', '2031-01-11', 'am')] };
    const params = recordParamsWithLeave('compte-marie', person, span('2031-03-10', '2031-03-14'));
    expect(params).toEqual({ account: 'compte-marie', name: null, rhythms: person.rhythms, off: [span('2031-01-06'), span('2031-03-10', '2031-03-14')], worked: person.worked });
    expect(recordParamsWithLeave('compte-marie', { ...person, off: params.off }, span('2031-03-10', '2031-03-14')).off).toEqual(params.off);
    expect(recordParamsWithLeave('compte-marie', null, span('2031-03-10'))).toEqual({ account: 'compte-marie', name: null, rhythms: [], off: [span('2031-03-10')], worked: [] });
    // Rien d'autre que les champs de l'écrivain d'aujourd'hui.
    expect(Object.keys(params).sort()).toEqual(['account', 'name', 'off', 'rhythms', 'worked']);
  });
});

describe('BAO-27 : jours saisis par le nom avant le compte (relecture indépendante)', () => {
  it('inscrire créerait la ligne du compte et masquerait la ligne par nom : signalé ; jamais quand la ligne du compte existe déjà', () => {
    const byName = { name: ' Marie ', account: null };
    const byAccount = { name: 'Marie', account: 'compte-marie' };
    expect(leaveRecordHidesNameLine('compte-marie', 'Marie', [byName])).toBe(true);
    expect(leaveRecordHidesNameLine('compte-marie', 'Marie', [byName, byAccount])).toBe(false);
    expect(leaveRecordHidesNameLine('compte-marie', 'Marie', [])).toBe(false);
    expect(leaveRecordHidesNameLine('compte-marie', 'Marie', [{ name: 'Paul', account: null }, { name: 'Marie', account: 'autre-compte' }])).toBe(false);
  });
});
