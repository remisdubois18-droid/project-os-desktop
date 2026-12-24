/**
 * BAO-4, demande D4 (D-274) — fenêtre de confirmation d'une fusion : la phrase **fixe** sur les temps passés, seulement quand la personne
 * absorbée est inscrite dans la liste (elle seule peut avoir des temps). Elle ne dépend d'aucune donnée : elle ne dit pas si des temps existent.
 */
import { describe, expect, it } from 'vitest';
import { mergeConfirmText, mergedToast } from '../../src/renderer/features/people/people-messages';

const TIMES =
  'Les temps passés saisis pour « Claire » suivront « Paul », sauf dans les projets clôturés ou archivés : ils y resteront comptés sans nom, comme ceux d’une personne retirée de la liste. Défaire la fusion ne les rend pas.';

describe('BAO-4 D4 : phrase de la fenêtre de fusion', () => {
  it('personne absorbée inscrite : la phrase est dite, en fin de texte, après les phrases d’avant', () => {
    for (const keepListed of [true, false]) {
      const text = mergeConfirmText('Paul', 'Claire', { keepListed, absorbListed: true });
      expect(text.endsWith(` ${TIMES}`)).toBe(true);
      expect(text).toContain('Seule l’écriture « Claire » est déplacée : elle deviendra une autre écriture de « Paul ».');
      expect(text).toContain('« Claire » quittera la liste des personnes.');
      expect(text).toContain('Vous pourrez défaire cette fusion dans la liste des personnes : « Claire » redeviendra un nom à part, hors liste : défaire la fusion ne la réinscrit pas.');
    }
  });

  it('écriture absorbée hors liste : aucune phrase sur les temps (rien ne peut suivre) ; les phrases d’avant restent', () => {
    for (const text of [mergeConfirmText('Paul', 'Claire', { keepListed: true, absorbListed: false }), mergeConfirmText('Paul', 'Claire', { keepListed: false, absorbListed: false }), mergeConfirmText('Paul', 'Claire')]) {
      expect(text).not.toContain('temps passés');
      expect(text).toContain('Seule l’écriture « Claire » est déplacée');
      expect(text.endsWith('« Claire » redeviendra un nom à part.')).toBe(true);
    }
  });

  it('personne absorbée renommée ou déjà réunie à d’autres : la fenêtre cite les écritures qui la suivent', () => {
    const text = mergeConfirmText('Paul', 'Claire', { keepListed: true, absorbListed: true, follow: ['Claire D.', 'C. Duval'] });
    expect(text).toContain('« Claire » deviendra une autre écriture de « Paul ». Ses autres écritures la suivront : « Claire D. », « C. Duval ».');
    expect(text).not.toContain('Seule l’écriture');
    expect(text).toContain('« Claire » redeviendra un nom à part, et reviendra dans la liste avec les écritures qui l’ont suivie et leurs jours de travail.');
    expect(text.endsWith(` ${TIMES}`)).toBe(true);
  });

  it('le message de réussite ne dit rien des temps', () => {
    expect(mergedToast('Paul', 'Claire')).toBe('« Claire » est maintenant comptée avec « Paul »');
  });
});
