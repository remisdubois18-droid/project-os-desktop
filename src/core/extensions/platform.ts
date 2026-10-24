/**
 * Règle UNIQUE des extensions qui exécutent du code selon la plateforme du poste (REV-IA-5 a, décision du propriétaire ;
 * SEC-6 pour un paquet mixte), appliquée à tous les points d'entrée : inspection et installation, réactivation, accord de
 * permission, exécution manuelle, planifiée ou depuis un panneau, liste des panneaux, écran.
 *
 * Elle ÉCHOUE FERMÉE (reprise SEC-2d, C-1) : le code n'est admis que sur une plateforme vérifiée (`linux`), annoncée par
 * un hôte isolé branché dont le statut se lit. Sans hôte, statut illisible, plateforme inattendue ou inconnue : refus.
 * Windows et macOS reçoivent un texte nommé. La règle reste DISTINCTE d'une isolation momentanément indisponible sur une
 * plateforme vérifiée (option `--no-sandbox`, administrateur), qui ne bloque que l'exécution.
 *
 * Seule dérogation (C-2) : un hôte qui se DÉCLARE « hôte de qualification » et qui se dit disponible sous Windows lève
 * la règle : c'est la recette de qualification Windows (lot X4), qui n'est jamais le produit. La déclaration se fait par la
 * fonction de déclaration de `src/backend/modules/extensions/code-rule.ts`, appelée seulement par l'hôte de la recette
 * lui-même (`tests/fixtures/extensions/windows-qualification/qualification-host.ts`, construit hors du paquet du
 * produit) ; jamais par un paquet, un paramètre d'appel, le client, un réglage ou une variable d'environnement (essais de
 * garde, dont le paquet construit du processus principal). Les extensions de contenu seul (méthodes, modèles, packs) ne
 * sont pas soumises.
 *
 * L'hôte du processus principal (`src/main/extension-host/probe.ts`, `PLATFORM_ACTIVATION`, `platformStatus`) lit ces
 * listes et ce texte (D-SEC-6, tranche SEC-2g) : ce module est la seule source ; l'hôte ajoute seulement, après ce
 * texte, sa mention « aucun repli » (et, sur une plateforme de qualification, que seule la recette y mesure l'isolation),
 * et ne peut que refuser davantage (plateforme admise sans sonde de l'hôte : fermée).
 */
import type { IsolationStatus } from '../contracts/api/extensions';

/** Plateformes Node (`process.platform`) où le code peut être admis (liste d'autorisation). */
export const CODE_EXTENSIONS_SUPPORTED_PLATFORMS: readonly string[] = Object.freeze(['linux']);

/** Plateformes refusées avec un nom montré à la personne (toute autre plateforme non vérifiée est aussi refusée). */
export const CODE_EXTENSIONS_DISABLED_PLATFORMS: Readonly<Record<string, string>> = Object.freeze({ win32: 'Windows', darwin: 'macOS' });

/** Plateformes où un hôte de qualification déclaré peut lever la règle (recette X4 : Windows seulement). */
export const CODE_QUALIFICATION_PLATFORMS: readonly string[] = Object.freeze(['win32']);

const CONTENT_STILL_USABLE = 'Les extensions de contenu (méthodes, modèles) restent utilisables.';

/** Refus quand aucun hôte isolé n'est branché (backend seul, serveur, essai sans hôte). */
export const CODE_REFUSAL_NO_HOST = `Aucun environnement isolé n’est branché dans ce contexte : les extensions qui exécutent du code y sont refusées (installation, permission, exécution), sans aucun repli. ${CONTENT_STILL_USABLE}`;

/** Refus quand l'hôte est branché mais que son statut ne se lit pas (erreur, réponse absente ou mal formée). */
export const CODE_REFUSAL_UNREADABLE_STATUS = `L’état de l’environnement isolé de ce poste ne peut pas être lu : les extensions qui exécutent du code y sont refusées, sans aucun repli. ${CONTENT_STILL_USABLE}`;

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/**
 * Texte du refus pour cette plateforme, ou `null` seulement si le code peut y être admis (`linux`). Windows et macOS :
 * texte du propriétaire ; toute autre valeur (inconnue, inattendue) : refus général.
 */
export function codeExtensionsDisabledMessage(platform: string): string | null {
  if (typeof platform === 'string' && CODE_EXTENSIONS_SUPPORTED_PLATFORMS.includes(platform)) return null;
  const label = typeof platform === 'string' && own(CODE_EXTENSIONS_DISABLED_PLATFORMS, platform) ? CODE_EXTENSIONS_DISABLED_PLATFORMS[platform] : undefined;
  return label
    ? `Les extensions qui exécutent du code sont désactivées sous ${label}. ${CONTENT_STILL_USABLE}`
    : `Les extensions qui exécutent du code ne sont pas prises en charge sur ce système : aucun environnement isolé n’y est vérifié. ${CONTENT_STILL_USABLE}`;
}

/** Forme minimale d'un statut lisible ; sinon `null` (la règle refuse alors). */
export function readableIsolationStatus(value: unknown): IsolationStatus | null {
  if (!value || typeof value !== 'object') return null;
  const s = value as Partial<IsolationStatus>;
  if (typeof s.available !== 'boolean' || typeof s.platform !== 'string' || typeof s.reason !== 'string') return null;
  if (s.mechanism !== null && typeof s.mechanism !== 'string') return null;
  return { available: s.available, platform: s.platform, mechanism: s.mechanism, reason: s.reason };
}

/**
 * Refus de la règle pour un hôte branché dont le statut se lit, ou `null` si le code est admis. `qualificationHost` :
 * l'hôte s'est déclaré hôte de qualification (jamais déduit d'un paquet ni d'un paramètre) ; la dérogation ne vaut que
 * s'il se dit disponible sur une plateforme de qualification.
 */
export function codePlatformRefusal(status: IsolationStatus, opts: { qualificationHost?: boolean } = {}): string | null {
  if (opts.qualificationHost === true && status.available === true && CODE_QUALIFICATION_PLATFORMS.includes(status.platform)) return null;
  return codeExtensionsDisabledMessage(status.platform);
}

/** Statut avec la règle appliquée : refusé, il est indisponible et porte le texte du refus. */
export function withCodePlatformRule(status: IsolationStatus, refusal: string | null = codeExtensionsDisabledMessage(status.platform)): IsolationStatus {
  return refusal ? { ...status, available: false, mechanism: null, reason: refusal } : status;
}

/**
 * Lecture par l'écran (aucune dérogation : l'écran ne connaît pas l'hôte) : refus à afficher pour le statut rendu par
 * `extensions.isolation`, ou `null`. Statut absent (pas encore répondu, erreur) : traité à part par l'écran, fermé.
 */
export function codeRefusalForScreen(status: IsolationStatus): string | null {
  if (!codeExtensionsDisabledMessage(status.platform)) return null;
  // Le backend a déjà remplacé le motif par le texte du refus (statut indisponible) ; sinon, texte de la plateforme.
  return status.available ? codeExtensionsDisabledMessage(status.platform) : status.reason;
}
