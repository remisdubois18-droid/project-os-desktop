/**
 * RES-PERS (UC-18, UC-16) — noyau pur de la liste des personnes : résolution d'un nom vers sa personne par alias (égalité exacte après
 * retrait des espaces de bord, `sameName`), propositions de fusion (jamais une fusion), règles d'un nom et d'une fusion. Aucune horloge,
 * aucune base.
 */
import { describe, expect, it } from 'vitest';
import { closeNames, EMPTY_PEOPLE, mergeProposals, personResolver, planMerge, validatePersonName, type PeopleDirectory } from '../../src/core/people';

const dir: PeopleDirectory = {
  people: [
    { id: 'p1', name: 'Jean Martin', aliases: ['J. Martin', 'jean martin'] },
    { id: 'p2', name: 'Claire Dubois', aliases: [] },
  ],
};

describe('personResolver : un alias désigne sa personne, à l’écriture exacte', () => {
  it('rend le nom de la personne pour son nom et pour chacun de ses alias ; les espaces de bord ne comptent pas', () => {
    const r = personResolver(dir);
    expect(r.canonical('Jean Martin')).toBe('Jean Martin');
    expect(r.canonical('J. Martin')).toBe('Jean Martin');
    expect(r.canonical('  jean martin ')).toBe('Jean Martin');
    expect(r.canonical('Claire Dubois')).toBe('Claire Dubois');
  });
  it('ne rapproche jamais de lui-même : une écriture voisine qui n’est pas un alias reste telle quelle', () => {
    const r = personResolver(dir);
    expect(r.canonical('J Martin')).toBe('J Martin');
    expect(r.canonical('JEAN MARTIN')).toBe('JEAN MARTIN');
    expect(r.canonical('claire dubois')).toBe('claire dubois');
  });
  it('sans liste (absente, vide) : chaque nom se désigne lui-même', () => {
    for (const d of [undefined, null, EMPTY_PEOPLE]) {
      const r = personResolver(d);
      expect(r.canonical(' J. Martin ')).toBe('J. Martin');
      expect(r.namesOf('J. Martin')).toEqual(['J. Martin']);
    }
  });
  it('namesOf : le nom de la personne puis ses alias, dans l’ordre de la liste', () => {
    const r = personResolver(dir);
    expect(r.namesOf('J. Martin')).toEqual(['Jean Martin', 'J. Martin', 'jean martin']);
    expect(r.namesOf('Inconnu')).toEqual(['Inconnu']);
  });
});

describe('closeNames : écritures voisines, pour proposer seulement', () => {
  it('casse, accents, ponctuation, espaces : « writing »', () => {
    expect(closeNames('Hélène  Martin', 'helene martin')).toBe('writing');
    expect(closeNames('Jean-Pierre Roy', 'jean pierre roy')).toBe('writing');
  });
  it('initiale à la place d’un prénom : « initial », dans les deux ordres', () => {
    expect(closeNames('J. Martin', 'Jean Martin')).toBe('initial');
    expect(closeNames('Jean Martin', 'J Martin')).toBe('initial');
    expect(closeNames('Martin J.', 'Martin Jean')).toBe('initial');
  });
  it('rien de voisin : même nom exact, prénoms différents, initiale d’une autre lettre, nombre de mots différent, initiales seules', () => {
    expect(closeNames('Jean Martin', 'Jean Martin')).toBeNull();
    expect(closeNames('Jean Martin', ' Jean Martin ')).toBeNull();
    expect(closeNames('Jean Martin', 'Jacques Martin')).toBeNull();
    expect(closeNames('P. Martin', 'Jean Martin')).toBeNull();
    expect(closeNames('J. Martin', 'Jean Pierre Martin')).toBeNull();
    expect(closeNames('J. M.', 'Jean Martin')).toBeNull();
    expect(closeNames('', 'Jean Martin')).toBeNull();
  });
});

describe('mergeProposals : des paires à confirmer, jamais un regroupement', () => {
  it('propose chaque paire voisine une fois, dans l’ordre des noms ; un nom déjà fusionné ne se propose plus avec sa personne', () => {
    expect(mergeProposals(['Jean Martin', 'J. Martin', 'Paul Roux', 'paul roux'], EMPTY_PEOPLE)).toEqual([
      { names: ['J. Martin', 'Jean Martin'], reason: 'initial' },
      { names: ['paul roux', 'Paul Roux'], reason: 'writing' },
    ]);
    // « J. Martin » est déjà un alias de « Jean Martin » : plus rien à proposer entre eux.
    expect(mergeProposals(['Jean Martin', 'J. Martin'], dir)).toEqual([]);
  });
  it('une initiale ambiguë propose chaque paire, sans choisir : « Jean Martin » et « Jacques Martin » ne sont jamais proposés ensemble', () => {
    const out = mergeProposals(['J. Martin', 'Jean Martin', 'Jacques Martin'], EMPTY_PEOPLE);
    expect(out).toEqual([
      { names: ['J. Martin', 'Jacques Martin'], reason: 'initial' },
      { names: ['J. Martin', 'Jean Martin'], reason: 'initial' },
    ]);
  });
  it('ignore les vides et les doublons exacts', () => {
    expect(mergeProposals(['', '  ', 'Ana', 'Ana', ' Ana '], EMPTY_PEOPLE)).toEqual([]);
  });
});

describe('validatePersonName', () => {
  it('refuse un nom vide, trop long, déjà porté par une personne ou déjà alias d’une autre', () => {
    expect(validatePersonName('  ', dir)).toMatchObject({ ok: false });
    expect(validatePersonName('x'.repeat(201), dir)).toMatchObject({ ok: false });
    expect(validatePersonName('Jean Martin', dir)).toEqual({ ok: false, message: 'Une personne de la liste s’appelle déjà « Jean Martin ».' });
    expect(validatePersonName('J. Martin', dir)).toEqual({ ok: false, message: '« J. Martin » est déjà une autre écriture de « Jean Martin ».' });
  });
  it('refuse un nom qui porte un signe illisible (demi-surrogate seul) (C-02)', () => {
    expect(validatePersonName('\ud800', dir)).toMatchObject({ ok: false });
    expect(validatePersonName('Léa\ud834', dir)).toMatchObject({ ok: false });
    // Un vrai caractère hors du plan de base (paire valide) reste accepté.
    expect(validatePersonName('Léa \u{1d11e}', dir)).toMatchObject({ ok: true });
  });
  it('refuse un nom qui mêle des alphabets sosies (A cyrillique dans un nom latin) (EQ-12)', () => {
    expect(validatePersonName('\u0410na', dir)).toMatchObject({ ok: false }); // « Аna » : А cyrillique + na latin
    // Un nom écrit dans un seul alphabet passe, latin accentué comme cyrillique pur.
    expect(validatePersonName('Ana', dir)).toMatchObject({ ok: true });
    expect(validatePersonName('Café Léa', dir)).toMatchObject({ ok: true });
    expect(validatePersonName('\u0410\u043d\u0430', dir)).toMatchObject({ ok: true }); // « Ана » tout cyrillique
  });
  it('accepte un nom libre (espaces de bord retirés) et le nom actuel de la personne qu’on modifie', () => {
    expect(validatePersonName('  Paul Roux ', dir)).toEqual({ ok: true, name: 'Paul Roux' });
    expect(validatePersonName('Jean Martin', dir, 'p1')).toEqual({ ok: true, name: 'Jean Martin' });
    // Reprendre un de ses propres alias comme nom est permis.
    expect(validatePersonName('J. Martin', dir, 'p1')).toEqual({ ok: true, name: 'J. Martin' });
  });
});

describe('planMerge : ce qu’une fusion confirmée écrirait', () => {
  it('nom libre absorbé par une personne : un alias de plus', () => {
    expect(planMerge(dir, 'Jean Martin', 'Martin Jean')).toEqual({ ok: true, keep: { id: 'p1', name: 'Jean Martin' }, create: false, alias: 'Martin Jean', follow: [], removePersonId: null });
  });
  it('deux noms libres : la personne gardée est créée, l’autre devient son alias', () => {
    expect(planMerge(EMPTY_PEOPLE, ' Paul Roux ', 'P. Roux')).toEqual({ ok: true, keep: { id: null, name: 'Paul Roux' }, create: true, alias: 'P. Roux', follow: [], removePersonId: null });
  });
  it('personne inscrite sans autre écriture ni compte : absorbée seule, elle quitte la liste', () => {
    const two: PeopleDirectory = { people: [...dir.people, { id: 'p3', name: 'Martin Jean', aliases: [] }] };
    expect(planMerge(two, 'Jean Martin', 'Martin Jean')).toEqual({ ok: true, keep: { id: 'p1', name: 'Jean Martin' }, create: false, alias: 'Martin Jean', follow: [], removePersonId: 'p3' });
  });
  it('refuse un alias gardé ou absorbé : il désigne une autre personne que celle que la fenêtre cite', () => {
    const two: PeopleDirectory = { people: [...dir.people, { id: 'p3', name: 'Martin Jean', aliases: ['M. Jean'] }] };
    expect(planMerge(two, 'J. Martin', 'Paul Roux')).toEqual({ ok: false, message: '« J. Martin » est une autre écriture de « Jean Martin » : pour fusionner avec cette personne, gardez le nom « Jean Martin ».' });
    expect(planMerge(two, 'Paul Roux', 'M. Jean')).toEqual({ ok: false, message: '« M. Jean » est déjà une autre écriture de « Martin Jean » : défaites d’abord cette fusion dans la liste des personnes.' });
    expect(planMerge(two, 'J. Martin', 'M. Jean')).toMatchObject({ ok: false });
    // Déjà fusionnées, dans les deux sens.
    expect(planMerge(dir, 'Jean Martin', 'J. Martin')).toEqual({ ok: false, message: '« J. Martin » est déjà une autre écriture de « Jean Martin ».' });
    expect(planMerge(dir, 'J. Martin', 'Jean Martin')).toEqual({ ok: false, message: '« J. Martin » est déjà une autre écriture de « Jean Martin ».' });
  });
  it('personne qui a ses propres alias (un renommage en laisse toujours un) : ils la suivent, et sont rendus pour être cités', () => {
    const two: PeopleDirectory = { people: [...dir.people, { id: 'p3', name: 'Martin Jean', aliases: ['M. Jean', 'Jean M.'] }] };
    expect(planMerge(two, 'Jean Martin', 'Martin Jean')).toEqual({ ok: true, keep: { id: 'p1', name: 'Jean Martin' }, create: false, alias: 'Martin Jean', follow: ['M. Jean', 'Jean M.'], removePersonId: 'p3' });
  });
  it('refuse : même écriture, nom vide', () => {
    expect(planMerge(dir, 'Jean Martin', ' Jean Martin ')).toMatchObject({ ok: false });
    expect(planMerge(dir, 'Jean Martin', ' ')).toMatchObject({ ok: false });
  });
});
