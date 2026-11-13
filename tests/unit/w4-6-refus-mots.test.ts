/**
 * W4-6 (D-222), observations 1 et 3 de W3-6 : les refus de fichier illisible disent en mots simples ce qui ne va pas et quoi faire ;
 * le détail technique reste dans `details`. Garde : aucun jargon (octets nuls, UTF-16, ZIP) dans le message vu par la personne.
 */
import { describe, expect, it } from 'vitest';
import { readExchangeBytes } from '../../src/backend/modules/connectors/files';
import { PosError } from '../../src/core/contracts/errors';
import { CONNECTEUR_FICHIER_ILLISIBLE } from '../helpers/w4-6-textes';

const JARGON = /octets? nuls?|UTF-16|ZIP|binaire/i;

describe('W4-6 : refus du connecteur par fichier en mots simples', () => {
  it('fichier à octets nuls : texte exact, sans jargon, détail technique gardé dans « details »', () => {
    let erreur: unknown;
    try {
      readExchangeBytes(new Uint8Array([0x41, 0x3b, 0x42, 0x0d, 0x0a, 0x00, 0x43]), 'csv', false);
    } catch (e) {
      erreur = e;
    }
    expect(erreur).toBeInstanceOf(PosError);
    const err = erreur as PosError;
    expect(err.message).toBe(CONNECTEUR_FICHIER_ILLISIBLE);
    expect(err.message).not.toMatch(JARGON);
    expect(JSON.stringify(err.details)).toMatch(/octets nuls/i);
  });
});
