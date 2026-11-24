/**
 * BAO-8, relance 1 de 4a (D-271, réponses 5 et 9 ; réserve m3) — table commune des mots, vérifiée mot pour mot sur la
 * méthode d'exemple (`src/core/finance/recommended.ts`). Table recopiée de la fiche (point 5) ; les clés des champs ne
 * changent jamais.
 */
import { describe, expect, it } from 'vitest';
import { RECOMMENDED_BUDGET_TYPE, RECOMMENDED_PURCHASE_WORKFLOW, recommendedFinanceBlock } from '../../src/core/finance';

const TABLE: [number, string, string][] = [
  [1, 'Montant engagé', 'Montant commandé'],
  [2, 'Montant réalisé', 'Montant payé'],
  [3, 'engagée puis réalisée', 'commandée puis payée'],
  [4, 'le montant engagé', 'le montant commandé'],
  [5, 'le montant réalisé', 'le montant payé'],
  [6, 'Reste à engager', 'Reste à commander'],
  [7, '− montant engagé', '− montant commandé'],
  [8, 'restent à engager', 'restent à commander'],
];

const field = (key: string) => RECOMMENDED_BUDGET_TYPE.fields.find((f) => f.key === key)!;
const transition = (label: string) => RECOMMENDED_PURCHASE_WORKFLOW.transitions!.find((t) => t.label === label)!;

describe('table commune des mots (méthode d’exemple)', () => {
  it('chaque texte nouveau est à sa place, mot pour mot', () => {
    expect(field('montant_engage').label).toBe('Montant commandé');
    expect(field('montant_realise').label).toBe('Montant payé');
    expect(RECOMMENDED_BUDGET_TYPE.description).toContain('commandée puis payée');
    expect(transition('Commander').conditions![0]!.message).toBe('Renseignez le montant commandé.');
    expect(transition('Payer').conditions![0]!.message).toBe('Renseignez le montant payé.');
    expect(field('reste_a_engager').label).toBe('Reste à commander');
    expect(field('reste_a_engager').description).toContain('− montant commandé');
    expect(field('reste_a_engager').description).toContain('restent à commander');
  });

  it('aucun texte ancien de la table ne reste (sensible à la casse)', () => {
    const all = JSON.stringify({ RECOMMENDED_BUDGET_TYPE, RECOMMENDED_PURCHASE_WORKFLOW });
    for (const [n, old] of TABLE) expect(all.includes(old), `ligne ${n} : « ${old} »`).toBe(false);
  });

  it('les clés des champs ne changent pas ; les anciens champs du dépassement sont retirés de l’exemple', () => {
    const keys = RECOMMENDED_BUDGET_TYPE.fields.map((f) => f.key);
    expect(keys).toEqual(expect.arrayContaining(['montant_engage', 'montant_realise', 'reste_a_engager']));
    expect(keys).not.toContain('cout_depassement');
    expect(keys).not.toContain('cause_depassement');
    const cfg = recommendedFinanceBlock(null).budget!.types[0]!;
    expect([cfg.overrunCauseField, cfg.overrunCostField, cfg.overrunCauseRequired]).toEqual([undefined, undefined, undefined]);
  });
});
