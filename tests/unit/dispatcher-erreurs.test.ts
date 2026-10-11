/**
 * CH-80 / SEC-01, constat C-5 : une erreur interne (fichier, base, réseau…) n'expose jamais
 * `Error.message` à l'appelant — message générique, et seul le code système (`errno`) est livré
 * dans `details.systemCode` quand il existe. Les chemins IMMUTABLE/UNIQUE et les PosError sont
 * inchangés.
 */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { ApiDispatcher, toErrorData } from '../../src/backend/api/dispatcher';

const fsError = () =>
  Object.assign(new Error("ENOENT: no such file or directory, open 'C:\\Users\\alice\\Secrets\\plan.txt'"), {
    code: 'ENOENT',
    path: 'C:\\Users\\alice\\Secrets\\plan.txt',
  });

describe('erreurs internes expurgées (C-5)', () => {
  it('erreur native avec code système : code exposé, message jamais', () => {
    const d = toErrorData(fsError());
    expect(d.code).toBe('INTERNAL');
    expect(d.message).not.toContain('ENOENT');
    expect(d.message).not.toContain('Secrets');
    expect(d.details).toEqual({ systemCode: 'ENOENT' });
    expect(JSON.stringify(d.details)).not.toContain('Secrets');
  });

  it('erreur native sans code : aucun détail', () => {
    const d = toErrorData(new Error('détail interne imprévu C:\\chemin'));
    expect(d.code).toBe('INTERNAL');
    expect(d.details).toBeUndefined();
  });

  it('erreur non Error : aucun détail', () => {
    const d = toErrorData('chaîne brute C:\\chemin');
    expect(d.code).toBe('INTERNAL');
    expect(d.details).toBeUndefined();
  });

  it('PosError : rendue telle quelle', () => {
    const e = new PosError('VALIDATION', 'Message expliqué.', { champ: 1 });
    expect(toErrorData(e)).toEqual(e.toData());
  });

  it('contraintes SQLite : comportement inchangé', () => {
    expect(toErrorData(new Error('UNIQUE constraint failed: items.id')).code).toBe('CONFLICT');
    expect(toErrorData(new Error('IMMUTABLE donnée figée')).code).toBe('IMMUTABLE');
  });

  it('dispatch : le message natif ne passe pas la frontière de l’API', async () => {
    const d = new ApiDispatcher();
    d.register({ 'backup.progress': () => Promise.reject(fsError()) });
    const r = await d.invoke('backup.progress', {});
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe('INTERNAL');
      expect(JSON.stringify(r.error)).not.toContain('Secrets');
      expect((r.error.details as { systemCode?: string })?.systemCode).toBe('ENOENT');
    }
  });

  it('contrôle d’accès en panne : message natif jamais exposé', async () => {
    const d = new ApiDispatcher();
    d.setGuards([() => Promise.reject(fsError())]);
    d.register({ 'backup.progress': () => Promise.resolve(null) });
    const r = await d.invoke('backup.progress', {});
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe('INTERNAL');
      expect(JSON.stringify(r.error)).not.toContain('Secrets');
    }
  });
});
