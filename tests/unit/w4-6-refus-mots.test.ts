/**
 * W4-6 (D-222), observations 1 et 3 de W3-6 : les refus de fichier illisible disent en mots simples ce qui ne va pas et quoi faire ;
 * le détail technique reste dans `details`. Garde : aucun jargon (octets nuls, UTF-16, ZIP) dans le message vu par la personne.
 */
import { describe, expect, it } from 'vitest';
import { readExchangeBytes } from '../../src/backend/modules/connectors/files';
import { PosError } from '../../src/core/contracts/errors';
import { CONNECTEUR_FICHIER_AUTRE_TEXTE, CONNECTEUR_FICHIER_ILLISIBLE } from '../helpers/w4-6-textes';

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

  it('fichier UTF-16 reconnu (marque, texte sans octet nul au début) : texte exact, sans jargon', () => {
    // Texte chinois d'une seule ligne : en UTF-16 LE avec marque, aucun octet nul dans l'échantillon lu (4 096 octets),
    // donc l'encodage est reconnu et le refus porte sur la façon d'écrire le texte, non sur des octets nuls.
    const texte = '标题；负责人；张三；李四；任务'.repeat(200);
    const bytes = new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(texte, 'utf16le')]));
    let erreur: unknown;
    try {
      readExchangeBytes(bytes, 'csv', false);
    } catch (e) {
      erreur = e;
    }
    expect(erreur).toBeInstanceOf(PosError);
    const err = erreur as PosError;
    expect(err.message).toBe(CONNECTEUR_FICHIER_AUTRE_TEXTE);
    expect(err.message).not.toMatch(JARGON);
    expect(JSON.stringify(err.details)).toMatch(/UTF-16/i);
  });
});
