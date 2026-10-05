/**
 * Revue MC35-K-E5 : normalisation partagée de l'empreinte du certificat du point (`src/core/sync/fingerprint.ts`),
 * employée par le module `sync`, les écrans de K et l'assistant « Rejoindre une équipe » (P).
 */
import { describe, expect, it } from 'vitest';
import { CERTIFICATE_SHA256_INVALID_MESSAGE, normalizeCertificateSha256 } from '../../src/core/sync';

const HEX = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const COLONS = HEX.toUpperCase().match(/.{2}/g)!.join(':');

describe('MC35-K-E5 : empreinte du certificat, formes admises', () => {
  it('hexadécimal, majuscules, deux-points, espaces, fins de ligne, sortie d’OpenSSL : même empreinte', () => {
    for (const input of [HEX, HEX.toUpperCase(), COLONS, ` ${COLONS}\n`, COLONS.split(':').join(' '), `sha256 Fingerprint=${COLONS}`, `SHA256 Fingerprint=${COLONS}\n`, `SHA-256: ${HEX}`, `${HEX.slice(0, 32)}\n${HEX.slice(32)}`]) {
      expect(normalizeCertificateSha256(input), JSON.stringify(input)).toBe(HEX);
    }
  });

  it('refus : longueur, caractère non hexadécimal, vide, autre algorithme, saisie démesurée', () => {
    for (const input of ['', '   ', HEX.slice(0, 63), `${HEX}0`, `${HEX.slice(0, 63)}g`, `sha1 Fingerprint=${COLONS}`, `${HEX}${' '.repeat(300)}`]) {
      expect(normalizeCertificateSha256(input), JSON.stringify(input)).toBeNull();
    }
    expect(CERTIFICATE_SHA256_INVALID_MESSAGE).toMatch(/64 caractères hexadécimaux/);
    expect(CERTIFICATE_SHA256_INVALID_MESSAGE).not.toMatch(/Paramètres invalides/);
  });
});
