/**
 * Audit du 21/12/2026, chantier studio-assistant — assistant « Créer ma méthode » en 7 pages :
 * - STU-02 : « Préciser davantage » ne perd plus rien sans le dire : la phrase de la confirmation nomme ce qui serait perdu ; rien
 *   de saisi au-delà du nom : aucune confirmation (le parcours réel est prouvé par l'e2e `stu-assistant-galerie.spec.ts`) ;
 * - STU-16 : les modèles de règles que l'assistant ne peut jamais offrir (ils lisent une question de la fiche du projet) ne sont plus
 *   montrés grisés : ils sont reconnus par la règle du noyau elle-même.
 */
import { describe, expect, it, vi } from 'vitest';
import { emptyWizardAnswers } from '../../src/core/studio/wizard-model';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
const { detailLoss, rulesOutsideWizard } = await import('../../src/renderer/features/studio/WizardPages');

describe('STU-02 — ce que « Préciser davantage » ferait perdre', () => {
  it('nom et « À quels projets » seulement : rien à perdre', () => {
    expect(detailLoss({ ...emptyWizardAnswers(), name: 'Suivi', appliesTo: 'Tous' })).toBeNull();
  });
  it('étapes, validations, documents, réunions, niveaux et choix de la page 7 : nommés, avec leur nombre', () => {
    const a = {
      ...emptyWizardAnswers(),
      name: 'Suivi',
      stepsText: 'Cadrer\nFaire\n\nClore',
      validations: { 0: 'Go', 2: 'Recette' },
      documents: [{ label: 'Note' }, { label: 'PV' }, { label: 'Bilan' }] as never,
      meetings: [{ label: 'Comité' }] as never,
      levelsText: 'Bas\nHaut',
      rules: [{ template: 'criticite', target: '', effect: 'require' }] as never,
    };
    expect(detailLoss(a)).toBe(
      'Vos réponses (3 étapes, 2 validations, 3 documents, 1 réunion, vos niveaux et vos choix de la page 7) ne peuvent pas encore former un brouillon et seraient perdues : l’autre assistant pose d’autres questions et ne reprend que le nom et « À quels projets s’applique-t-elle ? ». Continuer ?',
    );
  });
});

describe('STU-16 — modèles de règles hors de l’assistant', () => {
  it('les quatre modèles qui lisent une question de la fiche ; criticité et décision d’un point restent offerts', () => {
    expect([...rulesOutsideWizard()].sort()).toEqual(['budget', 'donnees_personnelles', 'fournisseur', 'type']);
  });
});
