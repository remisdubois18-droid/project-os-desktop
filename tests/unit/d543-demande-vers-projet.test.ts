/** D-543 — Projet créé depuis une demande dans une équipe : sa fiche garde le besoin et ne dit rien de la demande. */
import { describe, expect, it } from 'vitest';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { selectionPrintDocument } from '../../src/core/documents/selection-print';
import { solveSelection, uncountedProjects } from '../../src/core/portfolio/selection';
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
  it('ni référence, ni mention de la demande, ni budget, ni urgence ; le besoin est repris', () => {
    const fiche = requestProjectFields(demande, phasesMethod.projectFields, { withOrigin: false });
    expect(fiche).toEqual({
      besoin: 'Remplacer le standard.',
      contraintes: 'Avant juin.',
      parties_prenantes: 'Demandeur : Nadia Benali (Services techniques)',
      date_fin: '2027-06-30',
    });
    expect(JSON.stringify(fiche)).not.toMatch(/demande |DEM-|12.?500|40/);
  });

  it('sans l’option, ou avec l’origine demandée : comme avant', () => {
    const avant = requestProjectFields(demande, phasesMethod.projectFields);
    expect(avant.contexte).toBe('Projet issu de la demande DEM-001.\nUrgence indiquée : haute.');
    expect(requestProjectFields(demande, phasesMethod.projectFields, { withOrigin: true })).toEqual(avant);
  });
});

describe('essai de choix portant sur un projet absent de cet ordinateur', () => {
  it('le fichier exporté dit combien de projets ne comptent pas', () => {
    const entries = ['ici', 'ailleurs'].map((id) => ({ kind: 'project' as const, id, mode: 'in' as const, cost: 10, loadDays: null }));
    const candidates = [{ kind: 'project' as const, id: 'ici', ref: 'P1', name: 'Site', score: 50, cost: 10, currency: '€', loadDays: null, program: null, direction: null, scores: {} }];
    const uncounted = uncountedProjects(entries, candidates);
    expect(uncounted).toBe(1);
    const selection = { id: 'e', name: 'Essai', budget: 100, currency: '€', loadDays: null, note: '', entries, archivedAt: null, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1 };
    const doc = selectionPrintDocument({ selection, outcome: solveSelection(selection, candidates), today: '2026-11-02', footer: '', uncounted });
    expect(doc.tables[0]!.rows.at(-1)).toEqual(['Projets non comptés', '1', '—', '1 projet de cet essai ne compte pas : il est clos, ou absent de cet ordinateur.']);
  });
});
