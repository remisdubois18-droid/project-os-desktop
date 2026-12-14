/**
 * Fiches de personnes uniques (DATA-02, D-319) — règles pures des champs « personne » (`core/people/fields.ts`).
 */
import { describe, expect, it } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';
import type { PeopleDirectory } from '../../src/core/people';
import { personFieldKeys, replacePersonValues, settlePersonValues, usesPerson } from '../../src/core/people/fields';

const DEFS: FieldDef[] = [
  { key: 'responsable', label: 'Responsable', type: 'person' },
  { key: 'suppleant', label: 'Suppléant', type: 'person' },
  { key: 'note', label: 'Note', type: 'text' },
];
const DIR: PeopleDirectory = {
  people: [
    { id: 'p1', name: 'Camille Auditrice', accountId: null, aliases: ['C. Auditrice'] },
    { id: 'p2', name: 'Paul', accountId: null, aliases: [] },
  ],
};

describe('settlePersonValues', () => {
  it('nom de la liste gardé ; autre écriture remplacée par le nom de la personne ; nom inconnu à inscrire, une seule fois', () => {
    const plan = settlePersonValues(DEFS, {}, { responsable: 'Paul', suppleant: 'C. Auditrice', note: 'Paul' }, DIR);
    expect(plan).toEqual({ ok: true, values: { responsable: 'Paul', suppleant: 'Camille Auditrice', note: 'Paul' }, register: [] });
    const fresh = settlePersonValues(DEFS, {}, { responsable: 'Zoé', suppleant: 'Zoé' }, DIR);
    expect(fresh).toEqual({ ok: true, values: { responsable: 'Zoé', suppleant: 'Zoé' }, register: ['Zoé'] });
  });

  it('nom voisin (casse, accents, espaces) refusé avec la personne de la liste ; accepté au rejeu (fiche inscrite)', () => {
    const plan = settlePersonValues(DEFS, {}, { responsable: 'camille auditrice' }, DIR);
    expect(plan).toEqual({ ok: false, issues: [{ path: 'fields.responsable', message: expect.stringContaining('« camille auditrice » ressemble à « Camille Auditrice »') }] });
    expect(settlePersonValues(DEFS, {}, { responsable: 'camille auditrice' }, DIR, { lenient: true })).toMatchObject({ ok: true, register: ['camille auditrice'] });
  });

  it('une valeur non changée n’est jamais réglée (donnée ancienne hors liste) ; vide : rien', () => {
    expect(settlePersonValues(DEFS, { responsable: 'paul' }, { responsable: 'paul', suppleant: null }, DIR)).toEqual({ ok: true, values: { responsable: 'paul', suppleant: null }, register: [] });
  });
});

describe('replacePersonValues et usesPerson', () => {
  it('remplace seulement les champs « personne » qui portent le nom', () => {
    expect(replacePersonValues(DEFS, { responsable: 'Paul', suppleant: 'Zoé', note: 'Paul' }, 'Paul', 'Paul Durand')).toEqual({ responsable: 'Paul Durand', suppleant: 'Zoé', note: 'Paul' });
    expect(replacePersonValues(DEFS, { responsable: 'Zoé' }, 'Paul', 'Paul Durand')).toBeNull();
    expect(usesPerson(DEFS, { note: 'Paul' }, 'Paul')).toBe(false);
    expect(usesPerson(DEFS, { suppleant: 'Paul' }, 'Paul')).toBe(true);
    expect(personFieldKeys(DEFS)).toEqual(['responsable', 'suppleant']);
  });
});
