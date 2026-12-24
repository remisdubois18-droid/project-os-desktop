/**
 * Relecture de la version 2, documents-16 : les phrases qui nomment une personne se lisent bien quel que soit son nom (« Inès », « Alix »,
 * « Marie ») : aucune n'écrit « de » devant lui.
 */
import { describe, expect, it } from 'vitest';
import { reviewerActions, reviewerText, visaFormTitle, type VisaAction } from '../../src/renderer/features/docreviews/visa-model';
import { commentButtonName } from '../../src/renderer/features/projects/card-notes-text';

type Reviewer = Parameters<typeof reviewerText>[0];
const reviewer = (o: Partial<Reviewer>): Reviewer => ({ id: 'r1', accountId: null, name: 'Inès Moreau', verdict: null, reason: null, inscribed: false, source: null, givenAt: null, givenByName: null, changeCause: null, canInscribe: false, canChange: false, ...o }) as Reviewer;

describe('documents-16 — noms de personne', () => {
  it('relecteur qui attend son tour', () => {
    expect(reviewerText(reviewer({ name: 'Sacha', waitsFor: 'Inès Moreau' }), (d) => d)).toBe('Sacha : visa attendu après Inès Moreau');
    expect(reviewerText(reviewer({}), (d) => d)).toBe('Inès Moreau : visa attendu');
  });

  it('boutons et titres du visa reçu', () => {
    expect(reviewerActions(reviewer({ canInscribe: true, canChange: true })).map((a) => a.label)).toEqual(['Inscrire le visa reçu : Inès Moreau', 'Changer le visa reçu : Inès Moreau']);
    expect(visaFormTitle('inscribe', 'Inès Moreau')).toBe('Inscrire le visa reçu : Inès Moreau');
    expect(visaFormTitle('change', 'Inès Moreau')).toBe('Changer le visa reçu : Inès Moreau');
  });

  it('aucun « de » devant le nom, commentaires compris', () => {
    const texts = [
      reviewerText(reviewer({ name: 'Sacha', waitsFor: 'Inès Moreau' }), (d) => d),
      ...reviewerActions(reviewer({ canInscribe: true, canChange: true })).map((a) => a.label),
      ...(['inscribe', 'change', 'give', 'changeOwn'] satisfies VisaAction[]).map((a) => visaFormTitle(a, 'Inès Moreau')),
      commentButtonName('Modifier', 'Inès Moreau'),
      commentButtonName('Supprimer', 'Inès Moreau'),
    ];
    for (const t of texts) expect(t).not.toMatch(/\bde Inès/);
    expect(texts.at(-1)).toBe('Supprimer le commentaire écrit par Inès Moreau');
  });
});
