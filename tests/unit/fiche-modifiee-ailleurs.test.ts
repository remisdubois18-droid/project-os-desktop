/** Fiche du Portefeuille changée ailleurs pendant sa saisie (coupures-4, coupuv-6) : seuls les champs touchés partent, un conflit est nommé. */
import { describe, expect, it } from 'vitest';
import { clashesSeen, formEdit } from '../../src/core/portfolio/form-edit';

const opened = { title: 'Archivage', need: '', cost: 8000 as number | null, currency: '€', cited: ['a'] };
const pair = ['cost', 'currency'] as const;

describe('formEdit', () => {
  it('ne renvoie que ce que la personne a touché : ce qui a changé ailleurs reste', () => {
    expect(formEdit(opened, { ...opened, title: 'Archivage v2', cited: ['a'] }, { ...opened, need: 'Moins de papier', cost: 45000 }, pair)).toEqual({ patch: { title: 'Archivage v2' }, clashes: {} });
  });

  it('un champ touché des deux côtés se signale ; la même valeur des deux côtés ne se signale pas', () => {
    const { patch, clashes } = formEdit(opened, { ...opened, title: 'Ici', need: 'Pareil' }, { ...opened, title: 'Ailleurs', need: 'Pareil' });
    expect([patch, clashes]).toEqual([{ title: 'Ici', need: 'Pareil' }, { title: '"Ailleurs"' }]);
  });

  it('un montant et sa devise répondent l’un de l’autre : jamais 25 000 francs pour 25 000 euros', () => {
    expect(formEdit(opened, { ...opened, cost: 25000 }, { ...opened, currency: 'CHF' }, pair)).toEqual({ patch: { cost: 25000, currency: '€' }, clashes: { currency: '"CHF"' } });
  });

  it('la confirmation ne vaut que pour les champs montrés, avec la valeur montrée', () => {
    const first = formEdit(opened, { ...opened, title: 'Ici' }, { ...opened, title: 'Ailleurs', need: 'Autre' }).clashes;
    expect(clashesSeen(first, {})).toBe(false);
    expect(clashesSeen(first, first)).toBe(true);
    // Un second champ touché ensuite, ou une nouvelle valeur ailleurs : à montrer aussi.
    expect(clashesSeen(formEdit(opened, { ...opened, title: 'Ici', need: 'Ici' }, { ...opened, title: 'Ailleurs', need: 'Autre' }).clashes, first)).toBe(false);
    expect(clashesSeen(formEdit(opened, { ...opened, title: 'Ici' }, { ...opened, title: 'Encore ailleurs' }).clashes, first)).toBe(false);
  });
});
