/**
 * Empreinte SHA-256 du certificat du point (épinglage O-3, UC42.epinglage-point ; revue MC35-K-E5) : forme saisie
 * normalisée **une seule fois**, ici, pour les écrans de K (configuration, déménagement), l'assistant « Rejoindre une
 * équipe » (P) et le module `sync`. Formes admises : 64 caractères hexadécimaux, majuscules ou minuscules, avec ou sans
 * deux-points ni espaces (fins de ligne comprises), et la sortie d'OpenSSL (`sha256 Fingerprint=AB:CD:…`,
 * `SHA256 Fingerprint=…`). Forme gardée : 64 caractères hexadécimaux minuscules (celle du script de certificat du point
 * et de `point-admin empreinte`).
 */

/** Forme gardée et comparée : 64 caractères hexadécimaux minuscules. */
export const CERTIFICATE_SHA256_PATTERN = /^[0-9a-f]{64}$/;

/** Message d'une empreinte illisible (jamais « Paramètres invalides »). */
export const CERTIFICATE_SHA256_INVALID_MESSAGE =
  'Empreinte du certificat du point illisible : 64 caractères hexadécimaux attendus (empreinte SHA-256 du certificat), avec ou sans deux-points ni espaces — par exemple la sortie de « openssl x509 -noout -fingerprint -sha256 » ou celle du script de certificat du point.';

/** Empreinte normalisée (64 hexadécimaux minuscules), ou `null` si la saisie n'en est pas une. */
export function normalizeCertificateSha256(input: string): string | null {
  if (input.length > 300) return null;
  const v = input
    .trim()
    .replace(/^sha-?256\s+fingerprint\s*=\s*/i, '')
    .replace(/^sha-?256\s*[=:]\s*/i, '')
    .replace(/[\s:]/g, '')
    .toLowerCase();
  return CERTIFICATE_SHA256_PATTERN.test(v) ? v : null;
}
