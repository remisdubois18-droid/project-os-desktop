/**
 * Chiffrement des secrets et des clés d'espaces gardés sur ce poste, dans le processus séparé de la partie locale
 * (US-017, D-331).
 *
 * La protection du système (`safeStorage` d'Electron : protection des données de Windows, trousseau macOS, libsecret)
 * n'existe que dans le processus principal, et ses appels sont synchrones ; la partie locale, elle, vit désormais dans
 * un processus séparé. Le principe retenu est celui de Chromium (« os_crypt ») : une **clé du poste** aléatoire de
 * 256 bits, gardée sur le disque scellée par la protection du système (`src/main/station-key.ts`), est ouverte par le
 * processus principal au démarrage puis remise au processus séparé, qui chiffre en AES-256-GCM. La force est la même
 * qu'avant : ouvrir la clé demande la même session du système que la protection directe de chaque valeur.
 *
 * Sans clé (protection du système indisponible, Linux sans trousseau) : `available()` est faux, comme le chiffrement
 * qu'il remplace, et le coffre du système refuse d'écrire (`secrets.ts`).
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { SecretCipher } from './secrets';

/** Taille de la clé du poste (AES-256). */
export const STATION_KEY_BYTES = 32;
const VERSION = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Chiffrement par la clé du poste ; `null` : protection du système indisponible. */
export function stationCipher(key: Uint8Array | null): SecretCipher {
  if (key !== null && key.length !== STATION_KEY_BYTES) throw new Error('Clé du poste de taille invalide.');
  const k = key === null ? null : Buffer.from(key);
  const refuse = (): never => {
    throw new Error('Protection du système indisponible sur ce poste.');
  };
  return {
    available: () => k !== null,
    encrypt: (plain) => {
      if (!k) return refuse();
      const iv = randomBytes(IV_BYTES);
      const c = createCipheriv('aes-256-gcm', k, iv);
      const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
      return Buffer.concat([Buffer.from([VERSION]), iv, c.getAuthTag(), body]);
    },
    decrypt: (encrypted) => {
      if (!k) return refuse();
      const data = Buffer.from(encrypted);
      if (data.length < 1 + IV_BYTES + TAG_BYTES || data[0] !== VERSION) throw new Error('Valeur chiffrée illisible.');
      const d = createDecipheriv('aes-256-gcm', k, data.subarray(1, 1 + IV_BYTES));
      d.setAuthTag(data.subarray(1 + IV_BYTES, 1 + IV_BYTES + TAG_BYTES));
      return Buffer.concat([d.update(data.subarray(1 + IV_BYTES + TAG_BYTES)), d.final()]).toString('utf8');
    },
  };
}
