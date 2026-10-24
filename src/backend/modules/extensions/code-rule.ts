/**
 * Règle de plateforme des extensions à code évaluée pour l'hôte branché sur l'application (REV-IA-5 a ; reprise SEC-2d
 * C-1, C-2). Échec FERMÉ : sans hôte, statut qui lève, statut absent ou mal formé, plateforme inattendue → refus. Le texte
 * et la liste viennent de `src/core/extensions/platform.ts`.
 *
 * Déclaration « hôte de qualification » (recette Windows X4) : faite par l'HÔTE lui-même, dans le processus qui le crée
 * (`tests/fixtures/extensions/windows-qualification/qualification-host.ts`), par `declareQualificationHost(this)`. Elle
 * est rangée hors de l'objet hôte (ensemble faible du module) : ni un paquet, ni un paramètre d'appel, ni le client, ni la
 * valeur rendue par `status()` ne peuvent la poser. Aucun fichier du produit ne l'appelle (essai de garde).
 */
import type { IsolationStatus } from '../../../core/contracts/api/extensions';
import { CODE_REFUSAL_NO_HOST, CODE_REFUSAL_UNREADABLE_STATUS, codePlatformRefusal, readableIsolationStatus, withCodePlatformRule } from '../../../core/extensions';
import { NO_HOST_STATUS, extensionHostFor, type ExtensionHost } from './host-port';

const qualificationHosts = new WeakSet<object>();

/** Réservé à l'hôte de la recette de qualification Windows (lot X4) : jamais appelé par le produit. */
export function declareQualificationHost(host: ExtensionHost): void {
  qualificationHosts.add(host);
}

export function isQualificationHost(host: ExtensionHost | null): boolean {
  return host !== null && qualificationHosts.has(host);
}

export interface CodeRuleState {
  host: ExtensionHost | null;
  /** Statut rendu (règle appliquée : indisponible avec le texte du refus si refusé). */
  status: IsolationStatus;
  /** Texte du refus de la règle, ou `null` si le code est admis sur ce poste. */
  refusal: string | null;
}

/** Évalue la règle pour l'hôte branché sur `app` ; ne lève jamais. */
export function codeRuleFor(app: object): CodeRuleState {
  const host = extensionHostFor(app);
  if (!host) return { host, status: withCodePlatformRule(NO_HOST_STATUS, CODE_REFUSAL_NO_HOST), refusal: CODE_REFUSAL_NO_HOST };
  let raw: unknown;
  try {
    raw = host.status();
  } catch {
    raw = null;
  }
  const status = readableIsolationStatus(raw);
  if (!status) return { host, status: withCodePlatformRule(NO_HOST_STATUS, CODE_REFUSAL_UNREADABLE_STATUS), refusal: CODE_REFUSAL_UNREADABLE_STATUS };
  const refusal = codePlatformRefusal(status, { qualificationHost: isQualificationHost(host) });
  return { host, status: withCodePlatformRule(status, refusal), refusal };
}
