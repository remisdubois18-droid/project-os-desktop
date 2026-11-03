/**
 * F3C (D-129) — message neutre d'un fichier d'une personne non reconnue : logique pure (sans .tsx ni jsdom). Le texte ne dit
 * ni nom de projet, ni nom ou empreinte de personne, ni nombre ; le focus passe au « Fermer » d'un message de prêt s'il en reste.
 * Le message à l'écran, la fermeture d'un clic, le bouton vers Partage et le focus rendu sont prouvés par l'e2e `f3c-message-inconnu`.
 */
import { describe, expect, it } from 'vitest';
import { UNKNOWN_FILE_CLOSE_LABEL, UNKNOWN_FILE_SEE, UNKNOWN_FILE_SEE_LABEL, UNKNOWN_FILE_TEXT, focusAfterUnknownClose } from '../../src/renderer/features/sharing/end-notice-messages';

const notice = (id: string) => ({ id, kind: 'returned' as const, projectId: 'p', projectName: 'Projet', fromName: 'Marie', text: 't' });

describe('F3C — texte neutre', () => {
  it('la phrase de D-129, en mots simples, sans chiffre ni nom', () => {
    expect(UNKNOWN_FILE_TEXT).toBe('Un fichier d’une personne non reconnue est dans le dossier partagé.');
    for (const t of [UNKNOWN_FILE_TEXT, UNKNOWN_FILE_SEE, UNKNOWN_FILE_SEE_LABEL, UNKNOWN_FILE_CLOSE_LABEL]) {
      expect(t).not.toMatch(/\d/);
      expect(t).not.toMatch(/empreinte|signature|clé|sceau/i);
    }
  });
  it('le focus passe au premier message de prêt restant, sinon à la page', () => {
    expect(focusAfterUnknownClose([])).toBeNull();
    expect(focusAfterUnknownClose([notice('a'), notice('b')])).toBe('a');
  });
});
