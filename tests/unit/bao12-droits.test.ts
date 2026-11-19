/**
 * BAO-12, relance 1 — boutons de création (registre, plan, reprise) : offerts selon le droit `items.create` du compte, lu sans
 * trace. Refusé : pas de bouton, et la raison ; « selon l'élément » (droits par type) : bouton offert, avec l'avertissement.
 */
import { describe, expect, it } from 'vitest';
import { creationOffer } from '../../src/core/stakeholders';

describe('offre de création', () => {
  it('droit acquis : bouton offert, rien à dire', () => {
    expect(creationOffer(true, 'yes')).toEqual({ offered: true, notice: null });
  });

  it('droit refusé : aucun bouton, et la raison est dite', () => {
    expect(creationOffer(true, 'no')).toEqual({ offered: false, notice: 'no-right' });
  });

  it('droit « selon l’élément » : bouton offert, avertissement', () => {
    expect(creationOffer(true, 'partial')).toEqual({ offered: true, notice: 'by-type' });
  });

  it('droit pas encore lu, ou projet en lecture seule : aucun bouton', () => {
    expect(creationOffer(true, undefined)).toEqual({ offered: false, notice: null });
    expect(creationOffer(false, 'yes')).toEqual({ offered: false, notice: 'read-only' });
    expect(creationOffer(false, 'no')).toEqual({ offered: false, notice: 'read-only' });
  });
});
