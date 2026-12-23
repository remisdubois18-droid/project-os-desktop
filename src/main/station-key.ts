/**
 * Clé du poste (US-017, D-331) : 256 bits aléatoires, scellés sur le disque par la protection du système
 * (`safeStorage`), ouverts au démarrage par le processus principal et remis au processus séparé de la partie locale, qui
 * en chiffre les secrets du poste et les clés des espaces gardées ici (`src/backend/app/station-cipher.ts`).
 *
 * Protection du système indisponible : aucune clé (`null`), rien n'est écrit ; le coffre du système le dit comme avant.
 * Ouverture refusée par la protection du système (trousseau pas encore déverrouillé, invite refusée, autre session) :
 * aucune clé pour cette fois et un avertissement, **rien n'est remplacé** (l'échec peut n'être que passager).
 * Fichier ouvert mais de contenu inattendu (abîmé) : il est mis de côté, jamais effacé, et une nouvelle clé est créée ;
 * les valeurs scellées par l'ancienne restent illisibles, ce que le coffre dit à leur lecture.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import type { SecretCipher } from '../backend/app/secrets';
import { STATION_KEY_BYTES } from '../backend/app/station-cipher';
import { writePrivateFileDurable } from '../backend/util/files';

export const STATION_KEY_FILE = 'station.key';

export interface StationKeyResult {
  key: Uint8Array | null;
  /** Avertissement à montrer (clé illisible mise de côté) ; `null` sinon. */
  warning: string | null;
}

export function loadStationKey(dir: string, system: SecretCipher, now: () => Date = () => new Date()): StationKeyResult {
  if (!system.available()) return { key: null, warning: null };
  const file = join(dir, STATION_KEY_FILE);
  let warning: string | null = null;
  if (existsSync(file)) {
    let opened: string;
    try {
      opened = system.decrypt(readFileSync(file));
    } catch (e) {
      return {
        key: null,
        warning: `Clé du poste non ouverte par la protection du système (${e instanceof Error ? e.message : String(e)}) : les secrets du poste et les Espaces de travail mémorisés sur ce poste ne sont pas lisibles pendant cette session. Rien n'a été remplacé ; relancez Project OS une fois la session du système déverrouillée.`,
      };
    }
    const key = Buffer.from(opened, 'base64');
    if (key.length === STATION_KEY_BYTES) return { key, warning: null };
    const aside = `${file}.illisible-${now().toISOString().replace(/[:.]/g, '-')}`;
    renameSync(file, aside);
    warning = `Clé du poste abîmée (taille inattendue) : mise de côté dans ${aside}, nouvelle clé créée. Les secrets enregistrés avant ne peuvent plus être lus sur ce poste.`;
  }
  const key = randomBytes(STATION_KEY_BYTES);
  writePrivateFileDurable(file, system.encrypt(key.toString('base64')));
  return { key, warning };
}
