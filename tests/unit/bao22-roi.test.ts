/**
 * BAO-22, étape 3 — calcul pur du retour sur investissement (`src/core/analyses/roi.ts`) et schéma strict du dossier
 * d'opportunité (`src/core/analyses/opportunity.ts`, via `parseAnalysisData`). **Valeurs attendues écrites à la main.**
 *
 * Définitions (fiche, moment A D-274) : gain net = gains − coûts − investissement ; retour en pour cent = gain net ÷
 * (investissement + coûts), « sans objet » si ce total est nul ; délai de retour = premier mois où le cumul atteint ou dépasse
 * zéro, gains et coûts d'une année répartis par douzièmes ; valeur actuelle nette seulement avec un taux saisi.
 */
import { describe, expect, it } from 'vitest';
import { parseAnalysisData, emptyAnalysisData, ANALYSIS_DATA_MAX_BYTES } from '../../src/core/analyses/model';
import { computeRoi, paybackText, roiPercentText, type RoiInput } from '../../src/core/analyses/roi';
import { OPPORTUNITY_SECTION_MAX, OPPORTUNITY_YEARS_MAX, type OpportunityData } from '../../src/core/analyses/opportunity';

const flat = (n: number, gain: number, cost = 0) => Array.from({ length: n }, () => ({ gain, cost }));
const roi = (investment: number, years: { gain: number; cost: number }[], rate: number | null = null) => computeRoi({ investment, years, rate } satisfies RoiInput);

describe('retour sur investissement : calcul pur', () => {
  it('gain net et pour cent : 10 000 investis, 3 ans à 6 000 de gains et 1 000 de coûts', () => {
    const r = roi(10_000, flat(3, 6_000, 1_000));
    expect(r.totalGains).toBe(18_000);
    expect(r.totalCosts).toBe(3_000);
    // 18 000 − 3 000 − 10 000 = 5 000 ; 5 000 ÷ (10 000 + 3 000) = 38,46… %
    expect(r.netGain).toBe(5_000);
    expect(r.roiPercent).toBeCloseTo(38.4615, 3);
    expect(roiPercentText(r.roiPercent)).toBe('38,5 %');
  });

  it('exemple de l’écran : dépense 12 000, gain 6 000 par an → remboursé au 24ᵉ mois', () => {
    const r = roi(12_000, flat(3, 6_000));
    expect(r.payback).toEqual({ kind: 'month', month: 24 });
    expect(paybackText(r.payback)).toBe('remboursé au 24ᵉ mois');
  });

  it('cumul nul exactement à un mois donné : remboursé ce mois-là (atteint, pas seulement dépassé)', () => {
    // 1 200 investis, 1 200 par an → 100 par mois : cumul 0 au 12ᵉ mois.
    expect(roi(1_200, flat(2, 1_200)).payback).toEqual({ kind: 'month', month: 12 });
    // 1 201 investis : le 12ᵉ mois laisse −1, le 13ᵉ mois +99.
    expect(roi(1_201, flat(2, 1_200)).payback).toEqual({ kind: 'month', month: 13 });
  });

  it('délai au mois près, années différentes : 1 000 investis, an 1 net 600, an 2 net 1 200', () => {
    // An 1 : 50 par mois → −400 à la fin de l'an 1 ; an 2 : 100 par mois → 0 au 4ᵉ mois de l'an 2 (16ᵉ mois).
    const r = roi(1_000, [{ gain: 800, cost: 200 }, { gain: 1_200, cost: 0 }]);
    expect(r.payback).toEqual({ kind: 'month', month: 16 });
    expect(r.years.map((y) => y.cumulative)).toEqual([-400, 800]);
  });

  it('jamais remboursé : « non remboursé sur la durée »', () => {
    const r = roi(10_000, flat(2, 3_000));
    expect(r.netGain).toBe(-4_000);
    expect(r.payback).toEqual({ kind: 'never' });
    expect(paybackText(r.payback)).toBe('non remboursé sur la durée');
  });

  it('investissement et coûts nuls : « sans objet », jamais une division par zéro', () => {
    const r = roi(0, flat(2, 500));
    expect(r.netGain).toBe(1_000);
    expect(r.roiPercent).toBeNull();
    expect(roiPercentText(r.roiPercent)).toBe('sans objet');
    expect(r.payback).toEqual({ kind: 'not_applicable' });
    expect(paybackText(r.payback)).toBe('sans objet');
    expect(Number.isFinite(r.netGain)).toBe(true);
  });

  it('investissement nul mais coûts : pour cent sur les coûts', () => {
    const r = roi(0, flat(1, 1_500, 1_000));
    expect(r.netGain).toBe(500);
    expect(r.roiPercent).toBe(50);
    expect(roiPercentText(r.roiPercent)).toBe('50 %');
  });

  it('taux absent : aucune valeur actuelle nette', () => {
    expect(roi(10_000, flat(2, 6_000)).npv).toBeNull();
  });

  it('taux saisi à 5 % : valeur écrite à la main', () => {
    // −10 000 + 6 000 / 1,05 + 6 000 / 1,05² = −10 000 + 5 714,2857 + 5 442,1769 = 1 156,46
    expect(roi(10_000, flat(2, 6_000), 5).npv).toBe(1_156.46);
  });

  it('taux 0 : valeur actuelle nette égale au gain net', () => {
    const r = roi(10_000, flat(3, 6_000, 1_000), 0);
    expect(r.npv).toBe(5_000);
    expect(r.npv).toBe(r.netGain);
  });

  it('centimes : aucune erreur d’arrondi (0,10 + 0,20 par an)', () => {
    const r = roi(0.3, [{ gain: 0.1, cost: 0 }, { gain: 0.2, cost: 0 }]);
    expect(r.netGain).toBe(0);
    expect(r.payback).toEqual({ kind: 'month', month: 24 });
  });

  it('1ᵉʳ mois écrit au masculin ordinal', () => {
    expect(paybackText({ kind: 'month', month: 1 })).toBe('remboursé au 1ᵉʳ mois');
  });
});

const VALID: OpportunityData = {
  context: 'Le service attend un portail.',
  options: 'A : développement ; B : achat.',
  risks: 'Retard du prestataire.',
  recommendation: 'Option B.',
  matrixId: null,
  currency: '€',
  investment: 12_000,
  years: flat(3, 6_000),
  rate: null,
};
const msg = (data: unknown) => {
  const v = parseAnalysisData('opportunity', data);
  return v.ok ? null : v.message;
};

describe('dossier d’opportunité : schéma strict et bornes (refus en français)', () => {
  it('contenu valide accepté, textes rognés ; contenu vide de création valide', () => {
    const v = parseAnalysisData('opportunity', { ...VALID, context: '  Contexte  ', currency: ' € ' });
    expect(v.ok && v.data).toMatchObject({ context: 'Contexte', currency: '€' });
    const empty = emptyAnalysisData('opportunity');
    expect(parseAnalysisData('opportunity', empty).ok).toBe(true);
    expect(empty).toMatchObject({ rate: null, matrixId: null, investment: 0, years: [{ gain: 0, cost: 0 }] });
  });

  it('section de 4 000 signes au plus', () => {
    expect(OPPORTUNITY_SECTION_MAX).toBe(4_000);
    expect(msg({ ...VALID, risks: 'x'.repeat(4_000) })).toBeNull();
    expect(msg({ ...VALID, risks: 'x'.repeat(4_001) })).toBe('Dossier d’opportunité, risques principaux : 4 000 signes au plus.');
  });

  it('durée de 1 à 30 ans', () => {
    expect(OPPORTUNITY_YEARS_MAX).toBe(30);
    expect(msg({ ...VALID, years: flat(30, 1) })).toBeNull();
    expect(msg({ ...VALID, years: [] })).toBe('Dossier d’opportunité : la durée compte de 1 à 30 ans.');
    expect(msg({ ...VALID, years: flat(31, 1) })).toBe('Dossier d’opportunité : la durée compte de 1 à 30 ans.');
  });

  it('taux de 0 à 100 % ; 0 admis ; absent = null', () => {
    for (const rate of [0, 4.5, 100, null]) expect(msg({ ...VALID, rate })).toBeNull();
    for (const rate of [-1, 100.5]) expect(msg({ ...VALID, rate })).toBe('Dossier d’opportunité : le taux d’actualisation va de 0 à 100 % ; laissez-le vide pour ne pas calculer de valeur actuelle nette.');
  });

  it('montants positifs, au centime, bornés ; devise obligatoire', () => {
    expect(msg({ ...VALID, investment: -1 })).toBe('Dossier d’opportunité : un montant est un nombre de 0 à 1 000 000 000, au centime près.');
    expect(msg({ ...VALID, investment: 1.005 })).toBe('Dossier d’opportunité : un montant est un nombre de 0 à 1 000 000 000, au centime près.');
    expect(msg({ ...VALID, years: [{ gain: 1_000_000_001, cost: 0 }] })).toBe('Dossier d’opportunité : un montant est un nombre de 0 à 1 000 000 000, au centime près.');
    expect(msg({ ...VALID, investment: 1234.56 })).toBeNull();
    expect(msg({ ...VALID, currency: '  ' })).toBe('Dossier d’opportunité : écrivez la devise des montants (par exemple €).');
  });

  it('clé inconnue refusée (aucune reprise du budget, aucun besoin détaillé)', () => {
    expect(msg({ ...VALID, budgetPlanned: 1 })).toBe('Dossier d’opportunité : rubrique inconnue (budgetPlanned).');
    expect(msg({ ...VALID, besoin: 'x' })).toBe('Dossier d’opportunité : rubrique inconnue (besoin).');
  });

  it('contenu au-delà de 64 Kio refusé', () => {
    const big = { ...VALID, context: 'é'.repeat(4_000), options: 'é'.repeat(4_000), risks: 'é'.repeat(4_000), recommendation: 'é'.repeat(4_000) };
    expect(msg(big)).toBeNull();
    expect(JSON.stringify(big).length).toBeLessThan(ANALYSIS_DATA_MAX_BYTES);
    expect(msg({ ...big, extra: 'x'.repeat(ANALYSIS_DATA_MAX_BYTES) })).toBe('Contenu trop volumineux : 64 Kio au plus par analyse.');
  });
});
