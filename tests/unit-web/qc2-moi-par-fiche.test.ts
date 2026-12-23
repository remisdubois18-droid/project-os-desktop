/**
 * Qualité du code 2 (audit du 21/12/2026) : « moi » est la fiche de la liste des personnes dans les champs « personne » et dans « Mes jours de
 * travail ». Les jours déjà notés sous le nom du profil restent à leur place, et l'écran dit où ils sont.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PeopleState } from '../../src/core/contracts/api/people';
import type { WorkcalPerson, WorkcalSelf, WorkcalState } from '../../src/core/contracts/api/workcal';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { isWorkday } from '../../src/core/domain/workdays';
import { selfEntryOf } from '../../src/core/people';
import { peopleFrom, withPeopleList } from '../../src/renderer/components/people-context';
import { MyWorkDaysView } from '../../src/renderer/features/workdays/MyWorkDaysPage';
import { daysUnderOtherNames, targetOptions } from '../../src/renderer/features/workdays/people-targets';
import { emptyDraft } from '../../src/renderer/features/workdays/people-workdays-messages';

type Entry = { name: string; me?: boolean; aliases?: string[] };
const listOf = (...people: Entry[]): PeopleState =>
  ({ people: people.map((p, i) => ({ id: `p${i}`, name: p.name, me: p.me ?? false, aliases: (p.aliases ?? []).map((name) => ({ name, confirmedAt: 'x', confirmedBy: 'x' })) })), distinct: [] }) as unknown as PeopleState;

describe('selfEntryOf : la fiche marquée, sinon le nom exact du profil', () => {
  it('la fiche marquée l’emporte sur celle du nom du profil ; sans marque, le nom ; sinon aucune', () => {
    const [a, b] = [{ name: 'rémis' }, { name: 'Rémis Test', me: true }];
    expect(selfEntryOf([a, b], 'rémis')).toBe(b);
    expect(selfEntryOf([a], ' rémis ')).toBe(a);
    expect(selfEntryOf([a], 'Rémis')).toBeNull();
    expect(selfEntryOf([a], '')).toBeNull();
  });
});

describe('champ « personne » : « Moi » est la fiche', () => {
  const profile = peopleFrom({ name: 'camille' });
  it('fiche marquée d’un autre nom : elle vient en tête, le nom du profil n’est plus proposé à côté', () => {
    const out = withPeopleList(profile, listOf({ name: 'Anne Roux' }, { name: 'Camille Test', me: true, aliases: ['C. Test'] }))!;
    expect(out).toEqual([{ name: 'Camille Test', aliases: ['C. Test'], self: true }, { name: 'Anne Roux', aliases: [] }]);
  });
  it('le nom du profil est une autre fiche de la liste : proposée, mais pas comme « moi »', () => {
    const out = withPeopleList(profile, listOf({ name: 'camille' }, { name: 'Zoé Test', me: true }))!;
    expect(out.map((c) => [c.name, c.self ?? false])).toEqual([['Zoé Test', true], ['camille', false]]);
  });
  it('aucune fiche à moi : le nom du profil reste proposé, comme avant', () => {
    expect(withPeopleList(profile, listOf({ name: 'Anne Roux' }))!.map((c) => [c.name, c.self ?? false])).toEqual([['camille', true], ['Anne Roux', false]]);
  });
});

describe('« Mes jours de travail » : des jours notés sous le nom du profil', () => {
  const self: WorkcalSelf = { name: 'Camille Test', otherNames: ['camille'] };
  const line = (name: string): WorkcalPerson => ({ name, account: null, rhythm: null, rhythms: [], off: [{ from: '2031-03-11', to: '2031-03-11', part: 'day' }], worked: [] });
  const page = (people: WorkcalPerson[], picked: string) => {
    const state = { team: { source: 'default', rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null }, people, self, project: null, withdrawn: [], holidaysConfirmed: true } as WorkcalState;
    const view = { state, calendarOf: () => { throw new Error('non lu'); } };
    const none = () => undefined;
    return renderToStaticMarkup(createElement(MyWorkDaysView, { view, picked, otherName: '', draft: emptyDraft(), busy: false, error: null, problem: null, saved: false, onPick: none, onOtherName: none, onDraft: none, onSave: none, onRestore: none }));
  };
  it('la fiche est « moi », l’ancienne ligne reste dans la liste', () => {
    expect(targetOptions(self, [line('camille')]).map((o) => [o.label, o.target.name])).toEqual([['Camille Test (moi)', 'Camille Test'], ['camille', 'camille']]);
  });
  it('l’écran dit où sont les jours, même une fois la fiche remplie ; rien pour une ligne vidée ou l’autre ligne choisie', () => {
    const mine = { account: null, name: 'Camille Test' };
    expect(daysUnderOtherNames(self, [line('camille'), line('Anne Roux')], mine)).toEqual(['camille']);
    expect(daysUnderOtherNames(self, [line('camille'), line('Camille Test')], mine)).toEqual(['camille']);
    expect(daysUnderOtherNames(self, [{ ...line('camille'), off: [] }], mine)).toEqual([]);
    expect(page([line('camille')], 'n:Camille Test')).toContain('Des jours sont notés sous « camille » et y restent.');
    expect(page([line('camille')], 'n:camille')).not.toContain('workdays-other-names');
  });
  it('la phrase dit vrai : les jours de l’autre nom ne comptent pour la fiche qu’une fois notés aussi sur elle', () => {
    const worked = (people: WorkcalPerson[]) => isWorkday(calendarFor('Camille Test', { team: null, people, project: null }).calendar, '2031-03-11');
    expect(worked([line('camille')])).toBe(true);
    expect(worked([line('camille'), line('Camille Test')])).toBe(false);
  });
});
