/**
 * CAL-c (D-136 Q2 et Q6, D-150) — écran « Mes jours de travail » : libellés, droits visibles (la personne seule, l'Administrateur choisit), phrase
 * de l'exception de copie, aucun motif, jours retirés rétablissables, brouillon ↔ valeurs absolues. Markup statique, dates écrites en dur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { WorkcalPerson, WorkcalState } from '../../src/core/contracts/api/workcal';
import type { WorkcalView } from '../../src/renderer/api/workcal';
import { MyWorkDaysView, type MyWorkDaysViewProps } from '../../src/renderer/features/workdays/MyWorkDaysPage';
import {
  COPY_NOTE,
  MY_DAYS_TITLE,
  ONLY_RECORDED_NOTE,
  draftOf,
  draftProblem,
  emptyDraft,
  emptyRhythm,
  frDate,
  paramsOfDraft,
  spanText,
} from '../../src/renderer/features/workdays/people-workdays-messages';
import { personOf, targetOptions } from '../../src/renderer/features/workdays/people-targets';
import guide04File from '../../docs/guide/04-projets-vues.md?raw';
import guide13File from '../../docs/guide/13-comptes-equipe.md?raw';

const guide04 = guide04File.replace(/\r\n/g, '\n');
const guide13 = guide13File.replace(/\r\n/g, '\n').replace(/\n {2}/g, ' ');

describe('CAL-h, à l’intégration : qui voit les jours d’une personne au planning (guides 13 et 04)', () => {
  it('guide 13, « Qui lit » et « Exception accordée » : tout élément dont elle est nommée responsable ; un compte qui écrit un élément peut y nommer une personne', () => {
    expect(guide13).not.toContain('et rien d’une personne dont il ne lit aucun élément.');
    expect(guide13).toContain('sont montrés sur la barre de **tout élément dont elle est nommée responsable**');
    expect(guide13).toContain('**un compte qui écrit un élément peut y nommer n’importe quelle personne**');
    expect(guide13).not.toContain('les comptes qui lisent le projet (pendant la période d’un élément dont elle est responsable)');
    expect(guide13).toContain('Un compte qui écrit un élément peut y nommer une personne et en choisir les dates');
  });
  it('guide 04 : un compte limité à un type ou par une règle n’a pas de Planning ; seules les capacités nommées donnent des barres sans hachure', () => {
    expect(guide04).not.toContain('un compte dont le droit dépend de l\'élément (un type, une règle) ou qui n\'a que des capacités nommées voit les barres **sans hachure**');
    expect(guide04).toContain('un compte qui n\'a que des capacités nommées voit les barres **sans hachure**');
    expect(guide04).toContain('n\'a **pas de Planning** pour ce projet');
  });
});

const day = (d: string, part: 'day' | 'am' | 'pm' = 'day') => ({ from: d, to: d, part });
const mon3 = { weeks: [[1, 2, 3].map((d) => ({ day: d, part: 'day' as const }))], anchor: null };
const paul: WorkcalPerson = { name: 'Paul', account: 'acc-paul', rhythm: mon3, rhythms: [{ from: '2031-09-01', rhythm: mon3 }], off: [{ from: '2031-03-10', to: '2031-03-14', part: 'day' }], worked: [day('2031-03-15', 'am')] };
const durand: WorkcalPerson = { name: 'Prestataire Durand', account: null, rhythm: null, rhythms: [], off: [day('2031-06-02')], worked: [] };

function state(over: Partial<WorkcalState> & { self: WorkcalState['self'] }): WorkcalState {
  return { team: { source: 'default', rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null }, people: [], project: null, withdrawn: [], holidaysConfirmed: true, ...over };
}
function view(s: WorkcalState): WorkcalView {
  const d = { permission: 'yes' as const, account: s.self.accountId };
  return { state: s, canEditTeam: s.self.admin, decision: d, personDecision: d, calendarOf: () => { throw new Error('non lu'); } };
}
const props = (v: WorkcalView, over: Partial<MyWorkDaysViewProps> = {}): MyWorkDaysViewProps => ({
  view: v, accounts: [], picked: targetOptions(v.state.self, v.state.people, [])[0]?.value ?? '', otherName: '', draft: emptyDraft(), busy: false, error: null, problem: null, saved: false,
  onPick: () => undefined, onOtherName: () => undefined, onDraft: () => undefined, onSave: () => undefined, onRestore: () => undefined, ...over,
});
const html = (p: MyWorkDaysViewProps) => renderToStaticMarkup(createElement(MyWorkDaysView, p));

describe('CAL-c : écran « Mes jours de travail »', () => {
  it('espace individuel : la seule personne choisit pour elle et pour toute autre ; pas de phrase de copie à l’équipe ; aucun motif ; rien de « (s) »', () => {
    const v = view(state({ self: { accountId: null, name: 'Rémi', team: false, admin: true }, people: [durand] }));
    const out = html(props(v));
    expect(out).toContain(MY_DAYS_TITLE);
    expect(out).toContain(ONLY_RECORDED_NOTE);
    expect(out).not.toContain(COPY_NOTE);
    expect(out).toContain('Rémi (moi)');
    expect(out).toContain('Prestataire Durand');
    expect(out).toContain('Une autre personne sans compte…');
    expect(out).not.toMatch(/[Mm]otif\s*:|<label[^>]*>[^<]*[Mm]otif/);
    expect(out).not.toMatch(/\(s\)/);
  });
  it('équipe, compte ordinaire : pas de sélecteur, la phrase de copie à toute l’équipe est dite', () => {
    const v = view(state({ self: { accountId: 'acc-paul', name: 'Paul', team: true, admin: false }, people: [paul] }));
    const out = html(props(v, { draft: draftOf(paul) }));
    expect(out).toContain(COPY_NOTE);
    expect(out).not.toContain('data-testid="workdays-pick"');
    // CAL-h, limite (h) écrite sans changer le code : tout élément dont la personne est nommée responsable, et un compte qui écrit peut l'y nommer.
    expect(COPY_NOTE).toContain('copiées sur les ordinateurs de toute l’équipe');
    expect(COPY_NOTE).toContain('sur la barre de tout élément dont elle est nommée responsable');
    expect(COPY_NOTE).toContain('Un compte qui écrit un élément peut y nommer une personne, avec les dates de son choix.');
    expect(out).toContain('Jours non travaillés');
    expect(out).toContain('Rythme de la semaine');
    expect(out).toContain('value="2031-03-10"');
  });
  it('équipe, Administrateur : les comptes et les personnes sans compte, « Une autre personne sans compte… », phrase de la personne sans compte', () => {
    const v = view(state({ self: { accountId: 'acc-marc', name: 'Marc', team: true, admin: true }, people: [paul, durand] }));
    const accounts = [{ id: 'acc-marc', name: 'Marc' }, { id: 'acc-paul', name: 'Paul' }, { id: 'acc-off', name: 'Inactive', active: false }];
    const options = targetOptions(v.state.self, v.state.people, accounts);
    expect(options.map((o) => o.label)).toEqual(['Marc (moi)', 'Paul', 'Prestataire Durand (sans compte)']);
    expect(options.map((o) => o.target)).toEqual([{ account: 'acc-marc', name: null }, { account: 'acc-paul', name: null }, { account: null, name: 'Prestataire Durand' }]);
    const out = html(props(v, { accounts, picked: options[2]!.value }));
    expect(out).toContain('data-testid="workdays-pick"');
    expect(out).toContain('Cette personne n’a pas de compte : seul l’Administrateur écrit ses jours.');
    const other = html(props(v, { accounts, picked: 'other', otherName: 'Nouvelle' }));
    expect(other).toContain('Nom de la personne sans compte');
  });
  it('un compte limité (équipe) ne choisit qu’elle-même ; la personne est retrouvée par son compte ou par son nom', () => {
    const self = { accountId: 'acc-sophie', name: 'Sophie', team: true, admin: false };
    expect(targetOptions(self, [paul, durand], [{ id: 'acc-paul', name: 'Paul' }]).map((o) => o.label)).toEqual(['Sophie (moi)']);
    expect(personOf([paul, durand], { account: 'acc-paul', name: null })).toBe(paul);
    expect(personOf([paul, durand], { account: null, name: ' Prestataire Durand ' })).toBe(durand);
    expect(personOf([paul, durand], { account: null, name: 'Paul' })).toBeNull();
  });
  it('jours retirés : dits « retirés », rétablissables d’un geste (jamais supprimés, D-64)', () => {
    const v = view(state({ self: { accountId: null, name: 'Rémi', team: false, admin: true }, people: [durand], withdrawn: [{ scope: 'person', person: 'Rémi', kind: 'off', from: '2031-03-10', to: '2031-03-12', part: 'am', key: '', removedAt: '2031-01-01T00:00:00Z', removedBy: 'Rémi', account: null }, { scope: 'person', person: 'Autre', kind: 'off', from: '2031-04-01', to: '2031-04-01', part: 'day', key: '', removedAt: 'x', removedBy: 'x', account: null }] }));
    const out = html(props(v));
    expect(out).toContain('Jour non travaillé du 10 mars 2031 au 12 mars 2031 (matin) — retiré');
    expect(out).toContain('Rétablir');
    expect(out).not.toContain('1er avril 2031');
    expect(html(props(view(state({ self: { accountId: null, name: 'Rémi', team: false, admin: true } }))))).toContain('Aucun jour retiré.');
  });
  it('une phrase de refus et un enregistrement réussi se disent', () => {
    const v = view(state({ self: { accountId: null, name: 'Rémi', team: false, admin: true } }));
    expect(html(props(v, { problem: 'Un jour non travaillés n’a pas de date de début.' }))).toContain('role="alert"');
    expect(html(props(v, { saved: true }))).toContain('Jours enregistrés.');
  });
});

describe('CAL-c : brouillon et valeurs absolues', () => {
  it('le brouillon d’une personne revient tel quel en valeurs absolues (rythme daté compris)', () => {
    expect(paramsOfDraft(draftOf(paul))).toEqual({ rhythms: [{ from: '2031-09-01', rhythm: { weeks: [[{ day: 1, part: 'day' }, { day: 2, part: 'day' }, { day: 3, part: 'day' }]], anchor: null } }], off: paul.off, worked: paul.worked });
    expect(paramsOfDraft(emptyDraft())).toEqual({ rhythms: [], off: [], worked: [] });
  });
  it('rythme de deux semaines, demi-journées, « comme l’équipe »', () => {
    const r = { ...emptyRhythm('2031-01-06'), two: true, anchor: '2031-01-06' };
    r.weeks = [['day', 'off', 'am', 'off', 'off', 'off', 'off'], ['off', 'pm', 'off', 'off', 'off', 'off', 'off']];
    const same = { ...emptyRhythm('2032-01-05'), sameAsTeam: true };
    const p = paramsOfDraft({ ...emptyDraft(), rhythms: [r, same] });
    expect(p.rhythms[0]).toEqual({ from: '2031-01-06', rhythm: { weeks: [[{ day: 1, part: 'day' }, { day: 3, part: 'am' }], [{ day: 2, part: 'pm' }]], anchor: '2031-01-06' } });
    expect(p.rhythms[1]).toEqual({ from: '2032-01-05', rhythm: null });
    expect(draftProblem({ ...emptyDraft(), rhythms: [r, same] })).toBeNull();
    expect(draftOf({ ...paul, rhythms: p.rhythms }).rhythms.map((x) => [x.from, x.two, x.sameAsTeam])).toEqual([['2031-01-06', true, false], ['2032-01-05', false, true]]);
  });
  it('phrases de refus avant tout appel', () => {
    const span = (from: string, to: string) => ({ from, to, part: 'day' as const });
    expect(draftProblem({ ...emptyDraft(), off: [span('', '2031-03-01')] })).toMatch(/début/);
    expect(draftProblem({ ...emptyDraft(), off: [span('2031-03-05', '2031-03-01')] })).toMatch(/finit avant de commencer/);
    expect(draftProblem({ ...emptyDraft(), rhythms: [emptyRhythm('2031-01-01'), emptyRhythm('2031-01-01')] })).toMatch(/même jour/);
    const empty = emptyRhythm('2031-01-01');
    empty.weeks[0] = ['off', 'off', 'off', 'off', 'off', 'off', 'off'];
    expect(draftProblem({ ...emptyDraft(), rhythms: [empty] })).toMatch(/aucun jour de travail/);
    expect(draftProblem({ ...emptyDraft(), rhythms: [{ ...emptyRhythm('2031-01-01'), two: true, anchor: '2031-01-02' }] })).toMatch(/commence un lundi/);
    expect(draftProblem(emptyDraft())).toBeNull();
  });
  it('dates en toutes lettres', () => {
    expect(frDate('2031-03-10')).toBe('10 mars 2031');
    expect(frDate('2031-06-01')).toBe('1er juin 2031');
    expect(spanText({ from: '2031-03-10', to: '2031-03-10', part: 'pm' })).toBe('le 10 mars 2031 (après-midi)');
  });
});
