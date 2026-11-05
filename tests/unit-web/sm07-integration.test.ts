/**
 * Intégration de SM-07 (D-160) : « Utilisée par » ne compte plus la corbeille ; l'écran de migration doit pourtant tenir pour « en service »
 * une copie qu'un projet à la corbeille utilise (sa disposition du tableau de bord ne doit pas être remplacée par celle d'un autre projet).
 */
import { describe, expect, it } from 'vitest';
import { targetInUseOf } from '../../src/renderer/features/projects/MigrationPanel';

describe('intégration de SM-07 : copie cible en service, corbeille comprise', () => {
  it('une copie utilisée seulement par un projet à la corbeille est en service', () => {
    expect(targetInUseOf([{ key: 'user.copie', projectCount: 0 }], [{ methodKey: 'user.copie' }], 'user.copie')).toBe(true);
  });
  it('une copie qu’aucun projet n’utilise, même à la corbeille, ne l’est pas ; un projet vivant suffit', () => {
    expect(targetInUseOf([{ key: 'user.copie', projectCount: 0 }], [{ methodKey: 'autre' }], 'user.copie')).toBe(false);
    expect(targetInUseOf([{ key: 'user.copie', projectCount: 2 }], [], 'user.copie')).toBe(true);
  });
});
