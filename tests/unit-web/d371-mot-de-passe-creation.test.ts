/**
 * D-371 : le mot de passe d'un espace en cours de création n'est tenu en mémoire que pour la proposition « Où garder une
 * copie ? » de cet espace : jamais pour un autre espace, retiré à la demande.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { bindCreationPassword, creationPasswordFor, dropCreationPassword, holdCreationPassword } from '../../src/renderer/features/backup/creation-password';

afterEach(() => dropCreationPassword());

describe('mot de passe tenu depuis la création (D-371)', () => {
  it('rien de tenu : aucun mot de passe, quel que soit l’espace', () => {
    expect(creationPasswordFor('ws-1')).toBeNull();
    expect(creationPasswordFor(null)).toBeNull();
  });

  it('tenu avant la réponse de la création : vaut pour l’espace qui s’ouvre, puis lié à son identifiant', () => {
    holdCreationPassword('mot-de-passe-1');
    expect(creationPasswordFor('ws-1')).toBe('mot-de-passe-1');
    bindCreationPassword('ws-1');
    expect(creationPasswordFor('ws-1')).toBe('mot-de-passe-1');
  });

  it('un autre espace ouvert ensuite : rien, et le mot de passe est retiré', () => {
    holdCreationPassword('mot-de-passe-1');
    bindCreationPassword('ws-1');
    expect(creationPasswordFor('ws-2')).toBeNull();
    expect(creationPasswordFor('ws-1')).toBeNull();
  });

  it('retiré : plus rien, même pour l’espace créé', () => {
    holdCreationPassword('mot-de-passe-1');
    bindCreationPassword('ws-1');
    dropCreationPassword();
    expect(creationPasswordFor('ws-1')).toBeNull();
    bindCreationPassword('ws-1');
    expect(creationPasswordFor('ws-1')).toBeNull();
  });
});
