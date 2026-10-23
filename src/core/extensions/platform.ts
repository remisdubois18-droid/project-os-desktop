/**
 * Plateformes où les extensions qui exécutent du code sont désactivées (REV-IA-5 a, décision du propriétaire ; SEC-6
 * pour un paquet mixte) : règle UNIQUE, appliquée à tous les points d'entrée (inspection et installation, réactivation,
 * accord de permission, exécution manuelle, planifiée ou depuis un panneau, liste des panneaux, écran). Elle est lue
 * depuis la plateforme du statut de l'hôte isolé (`IsolationStatus.platform`) et reste DISTINCTE d'une isolation
 * momentanément indisponible (option `--no-sandbox`, administrateur, hôte non branché), qui ne bloque que l'exécution.
 * Les extensions de contenu seul (méthodes, modèles, packs) n'y sont pas soumises.
 *
 * L'hôte du processus principal (`src/main/extension-host/probe.ts`, `PLATFORM_ACTIVATION`) devrait lire la même
 * liste (demande D-SEC-6 de la fiche SEC) ; en attendant, ce module fait foi.
 */
import type { IsolationStatus } from '../contracts/api/extensions';

/** Plateforme Node (`process.platform`) → nom montré à la personne. */
export const CODE_EXTENSIONS_DISABLED_PLATFORMS: Readonly<Record<string, string>> = Object.freeze({ win32: 'Windows', darwin: 'macOS' });

/** Texte du refus pour cette plateforme, ou `null` si les extensions à code n'y sont pas désactivées. */
export function codeExtensionsDisabledMessage(platform: string): string | null {
  const label = Object.prototype.hasOwnProperty.call(CODE_EXTENSIONS_DISABLED_PLATFORMS, platform) ? CODE_EXTENSIONS_DISABLED_PLATFORMS[platform] : undefined;
  return label ? `Les extensions qui exécutent du code sont désactivées sous ${label}. Les extensions de contenu (méthodes, modèles) restent utilisables.` : null;
}

/** Statut de l'hôte avec la règle appliquée : sur une plateforme désactivée, indisponible avec le texte du refus. */
export function withCodePlatformRule(status: IsolationStatus): IsolationStatus {
  const refusal = codeExtensionsDisabledMessage(status.platform);
  return refusal ? { ...status, available: false, mechanism: null, reason: refusal } : status;
}
