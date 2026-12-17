/** D-396 (constat SEC-N08) : règle du mot de passe de l'espace, indicateur de robustesse, délai croissant des essais manqués. */
import { describe, expect, it } from 'vitest';
import { isCommonPassword, passwordStrength, WORKSPACE_PASSWORD_MIN, workspacePasswordProblem } from '../../src/core/domain/workspace-password';
import { attemptDelayMs, FREE_FAILURES, PasswordAttempts } from '../../src/backend/workspace/password-attempts';

describe('règle du nouveau mot de passe de l’espace', () => {
  it('douze caractères au moins, avec une explication', () => {
    expect(WORKSPACE_PASSWORD_MIN).toBe(12);
    for (const pw of ['azerty12', 'motdepasse', '12345678', 'onze-signes']) expect(workspacePasswordProblem(pw), pw).toMatch(/au moins 12 caractères/);
  });

  it('refuse les mots de passe courants, suites du clavier, motifs répétés et variantes chiffrées', () => {
    for (const pw of [
      'azertyuiop12',
      'Motdepasse2024!',
      'P@ssw0rd1234',
      '123456789012',
      'azertyazerty',
      'aaaaaaaaaaaa',
      'motdepassemotdepasse',
      'bonjour12345',
      'abcdefghijkl',
      'qwertyuiop123',
      '2026-soleil-2026',
      'Administrateur01',
    ]) {
      expect(isCommonPassword(pw), pw).toBe(true);
      expect(workspacePasswordProblem(pw), pw).toMatch(/trop courant/);
      expect(passwordStrength(pw), pw).toBe('refuse');
    }
  });

  it('accepte une phrase de passe ou un mot de passe varié ; l’indicateur passe au vert pour quatre mots', () => {
    for (const pw of ['girafe cartable orage velours', 'essai-chiffrement', 'Claire-dossier-2026', 'Kx9!mPq2vL#w']) expect(workspacePasswordProblem(pw), pw).toBeNull();
    expect(passwordStrength('girafe cartable orage velours')).toBe('bon');
    expect(passwordStrength('girafe-cartable-orage-velours')).toBe('bon');
    expect(passwordStrength('Kx9!mPq2vL#w')).toBe('moyen');
    expect(passwordStrength('zebrecassoulet')).toBe('moyen');
    expect(passwordStrength('zebrecassoul')).toBe('faible');
  });
});

describe('délai croissant après des essais manqués', () => {
  it('trois échecs sans attente, puis 1 s, 2 s, 4 s… plafonné à 30 s', () => {
    expect(FREE_FAILURES).toBe(3);
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(attemptDelayMs)).toEqual([0, 0, 0, 1000, 2000, 4000, 8000, 16000, 30000, 30000]);
  });

  it('compte par dossier, l’attente part de l’échec, un succès remet à zéro', () => {
    let now = 0;
    const a = new PasswordAttempts(() => now, 'linux');
    for (let i = 0; i < 4; i++) a.failed('/espaces/a');
    expect(a.waitFor('/espaces/a')).toBe(1000);
    expect(a.waitFor('/espaces/b')).toBe(0);
    now = 600;
    expect(a.waitFor('/espaces/a/')).toBe(400);
    now = 1000;
    expect(a.waitFor('/espaces/a')).toBe(0);
    a.failed('/espaces/a');
    expect(a.waitFor('/espaces/a')).toBe(2000);
    a.succeeded('/espaces/a');
    expect(a.waitFor('/espaces/a')).toBe(0);
  });

  it('sous Windows, la casse du dossier ne change pas le compteur', () => {
    const a = new PasswordAttempts(() => 0, 'win32');
    for (let i = 0; i < 4; i++) a.failed('C:\\Espaces\\A');
    expect(a.waitFor('c:\\espaces\\a')).toBe(1000);
  });
});
