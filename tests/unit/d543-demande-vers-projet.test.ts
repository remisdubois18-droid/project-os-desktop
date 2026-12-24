/** D-543 — Projet créé depuis une demande dans une équipe : sa fiche garde le besoin et ne dit rien de la demande. */
import { describe, expect, it } from 'vitest';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { requestProjectFields } from '../../src/core/portfolio/request-to-project';

const demande = {
  ref: 'DEM-001',
  requester: 'Nadia Benali',
  direction: 'Services techniques',
  sponsor: '',
  need: 'Remplacer le standard.',
  expectedResult: '',
  constraints: 'Avant juin.',
  desiredDate: '2027-06-30',
  urgency: 'high' as const,
  estimate: '40 jours',
  cost: 12500,
  currency: '€',
  loadDays: 40.5,
};

describe('fiche préremplie sans l’origine', () => {
  it('ni référence, ni mention de la demande ; tout le reste est repris', () => {
    const fiche = requestProjectFields(demande, phasesMethod.projectFields, { withOrigin: false });
    expect(fiche).toEqual({
      besoin: 'Remplacer le standard.',
      contraintes: 'Avant juin.',
      parties_prenantes: 'Demandeur : Nadia Benali (Services techniques)',
      contexte: 'Urgence indiquée : forte.',
      moyens: 'Première estimation : 40 jours\nCoût prévu : 12\u00a0500,00 €\nCharge prévue : 40,5 j',
      date_fin: '2027-06-30',
    });
    expect(JSON.stringify(fiche)).not.toMatch(/demande |DEM-/);
  });

  it('sans l’option, ou avec l’origine demandée : comme avant', () => {
    const avant = requestProjectFields(demande, phasesMethod.projectFields);
    expect(avant.contexte).toBe('Projet issu de la demande DEM-001.\nUrgence indiquée : forte.');
    expect(requestProjectFields(demande, phasesMethod.projectFields, { withOrigin: true })).toEqual(avant);
  });
});
