// Intégration g42 (revue sécurité de SM-35) : (1) la clé du poste partagée avec le Studio se lit et se crée une fois, jamais elle ne
// s'écrase ni ne s'efface depuis le Studio ; (2) la signature d'un fichier de méthode porte son propre domaine : la signature d'un
// en-tête de projet ne vaut jamais pour un fichier de méthode, ni l'inverse, même à contenu égal.
import { describe, expect, it } from 'vitest';
import { generateKeyPairSync, sign, verify } from 'node:crypto';
import { scopedSecrets, type SecretStore } from '../../src/backend/app/secrets';
import { METHOD_PACK_SIGNATURE_DOMAIN, PROJECT_SIGNATURE_DOMAIN } from '../../src/core/contracts/project-signature';
import { signedMessage } from '../../src/core/domain/project-signature';

const memoire = (): SecretStore => {
  const m = new Map<string, string>();
  return { available: () => true, get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); }, delete: (k) => m.delete(k), keys: (p = '') => [...m.keys()].filter((k) => k.startsWith(p)) };
};

describe('g42 — clé du poste partagée avec le Studio', () => {
  const CLE = 'projectfile/signing-key';
  it('le Studio la crée si elle manque, puis la lit', () => {
    const store = memoire();
    const studio = scopedSecrets(store, 'studio', [CLE]);
    studio.set(CLE, 'cle-1');
    expect(studio.get(CLE)).toBe('cle-1');
  });
  it('le Studio ne peut ni l’écraser ni l’effacer ; le module propriétaire le peut toujours', () => {
    const store = memoire();
    scopedSecrets(store, 'projectfile').set(CLE, 'cle-1');
    const studio = scopedSecrets(store, 'studio', [CLE]);
    expect(() => studio.set(CLE, 'autre')).toThrow(/FORBIDDEN|n’a accès/);
    expect(() => studio.delete(CLE)).toThrow(/FORBIDDEN|n’a accès/);
    expect(store.get(CLE)).toBe('cle-1');
    scopedSecrets(store, 'projectfile').delete(CLE);
    expect(store.get(CLE)).toBeNull();
  });
});

describe('g42 — domaine propre au fichier de méthode', () => {
  it('deux domaines distincts ; le domaine du projet est inchangé', () => {
    expect(PROJECT_SIGNATURE_DOMAIN).toBe('project-os/project-file-signature/v1\n');
    expect(METHOD_PACK_SIGNATURE_DOMAIN).toBe('project-os/method-pack-signature/v1\n');
  });
  it('à contenu égal, une signature faite pour un domaine ne vérifie pas dans l’autre', () => {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const contenu = { format: 'x', a: 1 };
    const sig = sign(null, Buffer.from(signedMessage(contenu, METHOD_PACK_SIGNATURE_DOMAIN)), privateKey);
    const pub = publicKey;
    expect(verify(null, Buffer.from(signedMessage(contenu, METHOD_PACK_SIGNATURE_DOMAIN)), pub, sig)).toBe(true);
    expect(verify(null, Buffer.from(signedMessage(contenu)), pub, sig)).toBe(false);
  });
});
