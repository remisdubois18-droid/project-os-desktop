/**
 * SAV-1 (REV-DE-2) : le contrat de `backup.exportData` exige, à lui seul, exactement l'un de `password` ou
 * `plain: true` — barrière indépendante du contrôle redoublé dans le gestionnaire.
 */
import { describe, expect, it } from 'vitest';
import { backupParams } from '../../src/core/contracts/api/backup';

const schema = backupParams['backup.exportData'];
const destination = '/tmp/sorties/export.json';
const PW = 'mot-de-passe-de-test';

describe('contrat backup.exportData (SAV-1)', () => {
  it.each([
    ['ni l’un ni l’autre', { destination }],
    ['les deux', { destination, password: PW, plain: true }],
    ['plain faux', { destination, plain: false }],
    ['plain en texte', { destination, plain: 'true' }],
    ['plain nul', { destination, plain: null }],
    ['mot de passe vide', { destination, password: '' }],
    ['mot de passe trop court', { destination, password: 'court' }],
    ['mot de passe nul avec plain', { destination, password: null, plain: true }],
    ['champ inconnu', { destination, plain: true, clair: true }],
  ])('refuse : %s', (_label, params) => {
    expect(schema.safeParse(params).success).toBe(false);
  });

  it.each([
    ['chiffré', { destination, password: PW }],
    ['en clair', { destination, plain: true }],
    ['en clair anonymisé, remplacement confirmé', { destination, plain: true, overwrite: true, privacy: { anonymizeOthers: true } }],
  ])('accepte : %s', (_label, params) => {
    expect(schema.safeParse(params).success).toBe(true);
  });
});
