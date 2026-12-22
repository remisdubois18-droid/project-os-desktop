/**
 * SM-35 (ADR-0030) — l'exception nominative d'isolement des secrets : le module du Studio atteint la clé de signature du poste
 * (celle du fichier de projet) et rien d'autre ; les autres modules restent enfermés.
 */
import { describe, expect, it } from 'vitest';
import { SHARED_SECRET_KEYS } from '../../src/backend/app/backend-app';
import { MemorySecretStore, scopedSecrets } from '../../src/backend/app/secrets';
import { SIGNING_KEY } from '../../src/backend/modules/projectfile/signature';

describe('SM-35 — exception nominative de la clé de signature', () => {
  it('la clé ouverte est exactement celle du fichier de projet, et seulement pour le Studio et la copie d’un projet dans son dossier (D-485)', () => {
    expect(SHARED_SECRET_KEYS).toEqual({ studio: [SIGNING_KEY], projectcopy: [SIGNING_KEY] });
  });
  it('le Studio lit et écrit cette clé, rien d’autre hors de ses clés', () => {
    const store = new MemorySecretStore();
    store.set('projectfile/other', 'x');
    store.set('providers/token', 'y');
    const view = scopedSecrets(store, 'studio', SHARED_SECRET_KEYS.studio);
    view.set(SIGNING_KEY, 'cle');
    expect(view.get(SIGNING_KEY)).toBe('cle');
    expect(store.get(SIGNING_KEY)).toBe('cle');
    view.set('studio/a', '1');
    for (const key of ['projectfile/other', 'providers/token', `${SIGNING_KEY}2`, 'projectfile/signing-ke']) {
      expect(() => view.get(key)).toThrow(/n’a accès qu’à ses propres secrets/);
      expect(() => view.set(key, 'z')).toThrow();
      expect(() => view.delete(key)).toThrow();
    }
    expect(view.keys()).toEqual(['studio/a']);
  });
  it('un autre module n’a aucune exception', () => {
    const store = new MemorySecretStore();
    store.set(SIGNING_KEY, 'cle');
    const view = scopedSecrets(store, 'documents', SHARED_SECRET_KEYS.documents ?? []);
    expect(() => view.get(SIGNING_KEY)).toThrow(/n’a accès qu’à ses propres secrets/);
    const sans = scopedSecrets(store, 'studio');
    expect(() => sans.get(SIGNING_KEY)).toThrow();
  });
});
