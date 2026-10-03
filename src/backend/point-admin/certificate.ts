/**
 * Certificat du point (chantier O, UC-42, lot C6) : empreinte SHA-256 épinglée par les postes (épinglage livré par
 * le chantier K) et contrôle de la clé. Aucun achat (R-24) : certificat autosigné ou d'une autorité interne.
 */
import { createPrivateKey, X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PosError } from '../../core/contracts/errors';

/** Empreinte SHA-256 du certificat (DER), hexadécimal minuscule sans séparateur (64 caractères). */
export function certificateSha256(pem: string | Buffer): string {
  let cert: X509Certificate;
  try {
    cert = new X509Certificate(pem);
  } catch {
    throw new PosError('VALIDATION', 'Certificat illisible : un fichier PEM est attendu.');
  }
  return cert.fingerprint256.replace(/:/g, '').toLowerCase();
}

/** Lit le certificat et sa clé, vérifie qu'ils vont ensemble ; rend l'empreinte. */
export function checkCertificatePair(certificatePath: string, keyPath: string): string {
  let certPem: Buffer;
  let keyPem: Buffer;
  try {
    certPem = readFileSync(certificatePath);
    keyPem = readFileSync(keyPath);
  } catch {
    throw new PosError('NOT_FOUND', 'Certificat ou clé du point introuvable ou illisible.');
  }
  const sha = certificateSha256(certPem);
  let ok = false;
  try {
    ok = new X509Certificate(certPem).checkPrivateKey(createPrivateKey(keyPem));
  } catch {
    throw new PosError('VALIDATION', 'Clé du certificat illisible : un fichier PEM non chiffré est attendu.');
  }
  if (!ok) throw new PosError('VALIDATION', 'La clé ne correspond pas au certificat.');
  return sha;
}
