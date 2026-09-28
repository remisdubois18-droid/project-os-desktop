/**
 * Origines accordées d'un accord `network.hosts` (M2-N-1) : chaque origine enregistre si l'accès au réseau local a été
 * accordé (`local`). Au courtier, le réseau local n'est joignable que si l'origine est DÉCLARÉE « hôte local » par la
 * version exécutée ET ACCORDÉE « local ». Les accords enregistrés avant cette règle (liste de chaînes) valent « non
 * local » : ils ne s'élargissent jamais d'eux-mêmes.
 */
import type { ExtensionGrantHost, ExtensionManifest } from '../../../core/contracts/api/extensions';
import { parseJson } from '../../util/json';

/** Lit la colonne `hosts` d'un accord ; `null` pour les autres permissions ; illisible → aucune origine. */
export function parseGrantHosts(text: string | null): ExtensionGrantHost[] | null {
  if (text === null) return null;
  const raw = parseJson<unknown>(text, []);
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((h): ExtensionGrantHost[] => {
    if (typeof h === 'string') return [{ origin: h, local: false }];
    if (h && typeof h === 'object' && typeof (h as { origin?: unknown }).origin === 'string') {
      return [{ origin: (h as { origin: string }).origin, local: (h as { local?: unknown }).local === true }];
    }
    return [];
  });
}

/** Forme enregistrée (triée par origine, pour comparer deux accords). */
export function serializeGrantHosts(hosts: ExtensionGrantHost[]): string {
  return JSON.stringify([...hosts].sort((a, b) => a.origin.localeCompare(b.origin)).map((h) => ({ origin: h.origin, local: h.local })));
}

/**
 * Origines accordées que le paquet `next` déclare « hôte local » alors que la version EN SERVICE (`inService`) ne les
 * déclare pas « local » (déclarées non locales, ou non déclarées) : élargissement qui exige un nouvel accord explicite
 * de `network.hosts`, même si un accord « local » ancien existe (décision M2R1-N-1, cas A7). Déclaration inchangée :
 * rien (cas A8). Version en service illisible ou absente : aucune déclaration n'est présumée « local ».
 */
export function widenedOrigins(inService: ExtensionManifest | null, next: ExtensionManifest, hosts: ExtensionGrantHost[] | null): string[] {
  const before = new Map((inService?.network?.hosts ?? []).map((h) => [h.origin, h.local]));
  const after = new Map((next.network?.hosts ?? []).map((h) => [h.origin, h.local]));
  return (hosts ?? []).filter((h) => after.get(h.origin) === true && before.get(h.origin) !== true).map((h) => h.origin);
}
