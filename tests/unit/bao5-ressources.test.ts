/**
 * BAO-5 (UC-18) — règles pures du module « resources » : taux appliqué ou non (unité, devise, fusion), parts d'une affectation,
 * suivi d'une personne fusionnée ou retirée. Domaine pur, valeurs écrites en dur.
 */
import { describe, expect, it } from 'vitest';
import type { PeopleDirectory } from '../../src/core/people';
import { chooseRate, personIdResolver, rateNotAppliedText, rateText, resolveParts, validateParts, type StoredRate } from '../../src/core/resources';

const DAY = '2026-12-30';
const ctx = { unit: 'j', currency: '€' };
const rate = (personId: string, amount: number, unit = 'j', currency = '€'): StoredRate => ({ personId, amount, currency, unit });
/** Empreinte d'essai (le serveur prend un condensat ; la règle ne dépend que de l'égalité). */
const keyOf = (name: string) => `k:${name}`;

describe('BAO-5 — taux : appliqué seulement dans l’unité de charge et la devise du projet', () => {
  it('même unité et même devise : appliqué', () => {
    expect(chooseRate([rate('m', 450)], ctx, DAY)).toMatchObject({ applied: { amount: 450 }, reason: null });
  });
  it('« j » contre « h » : non appliqué, raison « unit » ; jamais converti', () => {
    const c = chooseRate([rate('m', 60, 'h')], ctx, DAY);
    expect(c).toMatchObject({ applied: null, reason: 'unit' });
    expect(rateNotAppliedText('Marie', c, ctx)).toBe('Taux de « Marie » : 60 € par h. Le projet compte la charge en j : ce taux n’est ni appliqué ni converti.');
  });
  it('devise différente : non appliqué, raison « currency »', () => {
    const c = chooseRate([rate('m', 500, 'j', '$')], ctx, DAY);
    expect(c).toMatchObject({ applied: null, reason: 'currency' });
    expect(rateNotAppliedText('Marie', c, ctx)).toBe('Taux de « Marie » : 500 $ par j. Le budget du projet est en € : ce taux n’est ni appliqué ni converti.');
  });
  it('unité et devise différentes : les deux sont dites', () => {
    expect(rateNotAppliedText('Marie', chooseRate([rate('m', 80, 'h', '$')], ctx, DAY), ctx)).toBe(
      'Taux de « Marie » : 80 $ par h. Le projet compte la charge en j et son budget est en € : ce taux n’est ni appliqué ni converti.',
    );
  });
  it('deux taux (fusion) : aucun appliqué, même si l’un des deux seul le serait', () => {
    expect(chooseRate([rate('m', 450), rate('x', 60, 'h')], ctx, DAY)).toMatchObject({ applied: null, reason: 'several' });
    expect(chooseRate([rate('m', 450), rate('x', 300)], ctx, DAY).applied).toBeNull();
  });
  it('aucun taux : rien d’appliqué, rien à dire', () => {
    const c = chooseRate([], ctx, DAY);
    expect(c).toMatchObject({ applied: null, reason: null });
    expect(rateNotAppliedText('Marie', c, ctx)).toBeNull();
  });
  it('« 450 € par j » ; décimales à la française', () => {
    expect(rateText({ amount: 450, currency: '€', unit: 'j' })).toBe('450 € par j');
    expect(rateText({ amount: 1250.5, currency: '€', unit: 'j' })).toBe('1\u00a0250,5 € par j');
  });
});

describe('BAO-5 — affectations : parts en %, total au plus 100 %', () => {
  const listed = (id: string) => ['m', 'p', 'z'].includes(id);
  it('60 % et 40 % : acceptées', () => {
    expect(validateParts([{ personId: 'm', percent: 60 }, { personId: 'p', percent: 40 }], listed)).toEqual({ ok: true, parts: [{ personId: 'm', percent: 60 }, { personId: 'p', percent: 40 }] });
  });
  it('total 110 % : refusé', () => {
    const r = validateParts([{ personId: 'm', percent: 60 }, { personId: 'p', percent: 50 }], listed);
    expect(r).toEqual({ ok: false, message: 'Le total des parts fait 110 % : il ne dépasse pas 100 %. Rien n’est enregistré.' });
  });
  it('personne absente de la liste : refusée', () => {
    expect(validateParts([{ personId: 'inconnue', percent: 10 }], listed)).toMatchObject({ ok: false, message: 'Une personne affectée n’est pas dans la liste des personnes : inscrivez-la d’abord. Rien n’est enregistré.' });
  });
  it('part nulle, négative, au-delà de 100 ou à plus de deux décimales : refusée ; personne citée deux fois : refusée', () => {
    for (const percent of [0, -5, 101, 33.333, Number.NaN]) expect(validateParts([{ personId: 'm', percent }], listed).ok, String(percent)).toBe(false);
    expect(validateParts([{ personId: 'm', percent: 10 }, { personId: 'm', percent: 10 }], listed)).toMatchObject({ ok: false });
  });
  it('aucune part : acceptée (retire les affectations de l’élément)', () => {
    expect(validateParts([], listed)).toEqual({ ok: true, parts: [] });
  });
  it('33,33 % × 3 = 99,99 % : accepté (pas d’écart de virgule flottante)', () => {
    expect(validateParts([{ personId: 'm', percent: 33.33 }, { personId: 'p', percent: 33.33 }, { personId: 'z', percent: 33.33 }], listed).ok).toBe(true);
  });
});

describe('BAO-5 — personne fusionnée ou retirée : l’identifiant suit la personne gardée, jamais un nom', () => {
  const dir: PeopleDirectory = { people: [{ id: 'jean', name: 'Jean Martin', aliases: ['J. Martin'] }, { id: 'paul', name: 'Paul Petit', aliases: [] }] };
  const known = [
    { personId: 'jean', nameKey: keyOf('Jean Martin') },
    { personId: 'absorbee', nameKey: keyOf('J. Martin') },
    { personId: 'partie', nameKey: keyOf('Zoé Partie') },
  ];
  const resolve = personIdResolver(dir, known, keyOf);
  it('personne de la liste : elle-même', () => {
    expect(resolve('jean')).toBe('jean');
    expect(resolve('paul')).toBe('paul');
  });
  it('personne absorbée par une fusion (son nom est devenu une autre écriture) : la personne gardée', () => {
    expect(resolve('absorbee')).toBe('jean');
  });
  it('personne retirée de la liste, ou inconnue : aucune', () => {
    expect(resolve('partie')).toBeNull();
    expect(resolve('jamais-vue')).toBeNull();
  });
  it('une personne réinscrite sous le même nom est une autre personne : l’ancienne reste « retirée »', () => {
    const again = personIdResolver({ people: [{ id: 'neuve', name: 'Zoé Partie', aliases: [] }] }, known, keyOf);
    expect(again('partie')).toBeNull();
  });
  it('parts après fusion : celles de la personne absorbée s’ajoutent à celles de la personne gardée ; une personne retirée garde sa part, sans personne', () => {
    expect(resolveParts([{ personId: 'jean', percent: 40 }, { personId: 'absorbee', percent: 30 }, { personId: 'partie', percent: 20 }], resolve)).toEqual([
      { personId: 'jean', percent: 70 },
      { personId: null, percent: 20 },
    ]);
  });
});
