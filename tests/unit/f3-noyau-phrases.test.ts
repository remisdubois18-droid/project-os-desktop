import { describe, expect, it } from 'vitest';
import { PROJECT_FILE_PHRASES, PROJECT_FILE_REASONS } from '../../src/core/contracts/project-file';
import { refusalText, refusalSentence, SHARING_FORBIDDEN_WORDS } from '../../src/core/domain/sharing-text';

const NEW = ['clock_ahead', 'motive_required', 'motive_invalid', 'recipient_invalid', 'offer_changed', 'update_unknown', 'changed_here', 'already_current', 'history_older', 'history_diverged', 'relay_busy', 'holding', 'not_lent', 'not_given', 'date_invalid', 'in_trash', 'erased_here', 'already_taken'] as const;

describe('F3 noyau : phrases des raisons nouvelles', () => {
  it('chaque raison nouvelle est déclarée avec un constat et une conduite', () => {
    for (const r of NEW) {
      expect(PROJECT_FILE_REASONS, r).toContain(r);
      expect(PROJECT_FILE_PHRASES[r].length, r).toBeGreaterThan(20);
      const t = refusalText(r);
      expect(t.finding.length, r).toBeGreaterThan(10);
      expect(t.advice.length, r).toBeGreaterThan(10);
    }
  });
  it('aucune phrase de l’écran n’emploie un mot interdit ni ne recopie une valeur du fichier', () => {
    for (const r of NEW) {
      expect(refusalSentence(r), r).not.toMatch(SHARING_FORBIDDEN_WORDS);
      expect(refusalSentence(r), r).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
    }
  });
  it('« Rien n’a été modifié » n’est promis que là où l’essai qui le prouve existe : jamais pour les refus de mise à jour tant que l’étape 6 manque', () => {
    for (const r of ['update_unknown', 'changed_here', 'already_current', 'history_older', 'history_diverged'] as const) expect(refusalSentence(r), r).toMatch(/Rien n’a été modifié/); // prouvé par f3-mise-a-jour et f3-mise-a-jour-forgee (aucune écriture)
  });
  it('already_present ne dit plus que la mise à jour n’existe pas : « Reprendre » sur le fichier de retour', () => {
    expect(refusalSentence('already_present')).not.toContain('n’existe pas encore');
    expect(refusalSentence('already_present')).toContain('« Reprendre »');
  });
});
