/**
 * IA-ANON, relance 2 (UC-41) — valeur d'un champ lue dans la réponse : option d'une liste partie masquée, montant
 * retraduit dans un champ de nombre. Fonctions pures. (Écrits après le code : le rouge d'abord de ces deux points est
 * porté par `tests/integration/ia-anon-relance2.test.ts`.)
 */
import { describe, expect, it } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';
import { convertFillReply, optionReply } from '../../src/backend/modules/providers/fill-value';

const NUMBER: FieldDef = { key: 'budget', label: 'Budget', type: 'number' };
const restore = (t: string) => t.replace(/Personne 1/g, 'Jean Martin');

describe('option d’une liste partie masquée', () => {
  const options = ['Basse', 'MARTIN Jean', 'Jean Martin et associés'];
  const sent = ['Basse', 'Personne 1', 'Personne 1 et associés'];

  it('une ligne qui recopie une option telle qu’elle est partie désigne cette option, quelle que soit l’écriture du nom', () => {
    expect(optionReply('Personne 1', sent, options, restore)).toBe('MARTIN Jean');
    expect(optionReply('- Personne 1 et associés\n- Basse', sent, options, restore)).toBe('Jean Martin et associés\nBasse');
  });

  it('toute autre ligne est retraduite, pour être jugée à la conversion (option exacte ou refus)', () => {
    expect(optionReply('Mme Personne 1', sent, options, restore)).toBe('Mme Jean Martin');
    expect(optionReply('Personne 1.', sent, options, restore)).toBe('Jean Martin.');
  });

  it('deux options parties sous la même écriture : refus (relance 3), jamais la première option', () => {
    // La relance 2 figeait ici « Jean Martin » (la première option) ; l'ambiguïté est désormais refusée.
    expect(optionReply('Personne 1', ['Personne 1', 'Personne 1'], ['Jean Martin', 'MARTIN Jean'], restore)).toBeNull();
  });
});

describe('montant retraduit dans un champ de nombre', () => {
  it.each([
    ['12 500 euros', 12500],
    ['12 k€', 12000],
    ['1,2 million d’euros', 1200000],
    ['500 dollars', 500],
    ['2,5', 2.5],
  ])('« %s » est écrit %d', (reply, value) => {
    expect(convertFillReply(NUMBER, reply)).toEqual({ ok: true, value });
  });

  it.each([['12.500 €'], ['environ 12 €'], ['12 jours'], ['12 € et 13 €']])('« %s » reste refusé', (reply) => {
    expect(convertFillReply(NUMBER, reply).ok).toBe(false);
  });
});
