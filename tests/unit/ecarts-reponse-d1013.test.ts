/** D-1013 : ce qu'une réponse affirme d'un élément, comparé à l'élément. Les phrases sans affirmation claire ne sont jamais jugées. */
import { describe, expect, it } from 'vitest';
import { checkClaims, type ClaimFacts } from '../../src/core/providers/check-claims';

const STATES = [
  { label: 'À faire', category: 'todo' },
  { label: 'En cours', category: 'active' },
  { label: 'Bloquée', category: 'active' },
  { label: 'Terminée', category: 'done' },
  { label: 'Abandonnée', category: 'cancelled' },
] as const;
const fact = (over: Partial<ClaimFacts> = {}): ClaimFacts => ({ ref: 'A-1', title: 'Relancer le prestataire', state: STATES[1], states: STATES, done: false, late: false, dates: ['2026-06-01'], amounts: [12_500], texts: ['Relancer le prestataire', 'Vu le 3 mars 2026, option à 800 €.'], ...over });
const gaps = (answer: string, ...facts: ClaimFacts[]) => [...checkClaims(answer, facts.length ? facts : [fact()]).values()].flat();

describe('écarts relevés', () => {
  it.each([
    ['A-1 est terminée.', 'terminée'],
    ['[A-1] est **terminée** depuis lundi.', 'terminée'],
    ['L’action est déjà terminée [A-1].', 'terminée'],
    ['- [A-1] Relancer le prestataire : terminée', 'terminée'],
    ['[A-1] — état : À faire', 'À faire'],
    ['[A-1] est bloquée.', 'bloquée'],
    ['[A-1] est annulée.', 'annulée'],
    ['[A-1] est en retard.', 'en retard'],
    ['| [A-1] | Terminée |', 'Terminée'],
    ['[A-1] (en retard)', 'en retard'],
    ['[A-1] : échéance : 12 mai 2026, en cours', '12 mai 2026'],
    ['[A-1] : montant de 45 000 €', '45 000 €'],
    ['[A-1] coûte 45 000 €.', '45 000 €'],
    ['[A-1] a son échéance le 12/05/2026.', '12/05/2026'],
    ['[A-1] est prévue le 12 mai.', '12 mai'],
  ])('%s', (answer, quoted) => {
    const found = gaps(answer);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(quoted);
  });

  it('une négation contraire est dite', () => {
    const done = fact({ state: STATES[3], done: true });
    expect(gaps('[A-1] n’est pas terminée.', done)).toHaveLength(1);
    expect(gaps('[A-1] n’est pas terminée.')).toEqual([]);
    expect(gaps('[A-1] n’est pas en retard.', fact({ late: true }))).toHaveLength(1);
  });

  it('chaque élément d’une phrase est jugé pour ce qui le concerne', () => {
    const b = fact({ ref: 'A-2', title: 'Signer', state: STATES[3], done: true });
    const r = checkClaims('[A-1] est en cours, [A-2] est en cours.', [fact(), b]);
    expect([...r.keys()]).toEqual(['A-2']);
    expect([...checkClaims('Les actions sont terminées [A-1, A-2].', [fact(), b]).keys()]).toEqual(['A-1']);
  });
});

describe('aucune fausse alerte', () => {
  it.each([
    '[A-1] est en cours.',
    '[A-1] est en cours de validation.',
    '[A-1] est-elle terminée ?',
    'Quand [A-1] sera terminée, passez à la suite.',
    'Une fois [A-1] terminée, signez.',
    'Je propose de passer [A-1] à terminée.',
    'Si [A-1] est terminée, la suite commence.',
    '[A-1] est bloquée par une décision qui est terminée.',
    '[A-1] coûte 12 500 €.',
    '[A-1] coûte 12,5 k€.',
    '[A-1] comporte une option à 800 €.',
    '[A-1] coûte environ 13 000 €.',
    'Le total des actions est de 90 000 € [A-1].',
    '[A-1] a son échéance le 1er juin 2026.',
    '[A-1] a son échéance le 1er juin.',
    '[A-1] a été vue le 3 mars 2026.',
    'Repousser l’échéance de [A-1] au 12 mai 2026.',
    'ISO-27001 est terminée.',
    'Contrairement à [A-2], [A-1] est en cours.',
    'La préparation est terminée, il reste à relancer [A-1].',
    '[A-1] : la première étape est terminée, reste la signature.',
    'Le projet est en retard à cause de [A-1].',
    'Le comité est prévu le 15 mai 2026, et [A-1] est en cours.',
    '[A-1] coûte 12 500 € HT, soit 15 000 € TTC.',
    '[A-1] : 12 500 € prévus, 5 000 € déjà payés.',
    'Avec un budget de 90 000 €, [A-1] est couverte.',
    '[A-1] porte un risque de 40 000 € de pénalités.',
    '[A-1] commence le 2 mars 2026.',
    'À faire : relancer le prestataire [A-1].',
    '[A-1] est à faire.',
    'Le lot 2 est terminé [A-1].',
    'La commande coûte 45 000 € [A-1].',
    '[A-9] est terminée.',
  ])('%s', (answer) => {
    expect(gaps(answer)).toEqual([]);
  });

  it.each([
    'L’action [A-1] est en cours, l’action [A-2] est terminée.',
    'La relance [A-1] est en cours et la signature [A-2] est terminée.',
    'Contrairement à [A-2], [A-1] est en cours.',
    '| [A-1] | En cours | 01/06/2026 |\n| [A-2] | Terminée | 01/06/2026 |',
  ])('deux éléments : %s', (answer) => {
    expect(gaps(answer, fact(), fact({ ref: 'A-2', title: 'Signer', state: STATES[3], done: true }))).toEqual([]);
  });

  it('un titre qui contient un état n’affirme rien', () => {
    expect(gaps('[A-1] Vérifier que le lot 2 est terminé : en cours.', fact({ title: 'Vérifier que le lot 2 est terminé' }))).toEqual([]);
  });

  it('une réponse longue se lit en peu de temps', () => {
    const at = Date.now();
    checkClaims('[A-1] est en cours, prévue le 1er juin 2026, pour 12 500 €. '.repeat(1_500), [fact()]);
    expect(Date.now() - at).toBeLessThan(4_000);
  });
});
