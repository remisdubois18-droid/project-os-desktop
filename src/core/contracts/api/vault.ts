/**
 * CONTRAT DE MODULE « vault » — responsable : coordination (CH-87, SEC-01, décision propriétaire).
 * Les méthodes de ce module sont préfixées par `vault.`.
 *
 * Coffre des secrets du poste : **un coffre chiffré sur tout poste** — trousseau du système quand il
 * existe (`safeStorage`), coffre applicatif chiffré par mot de passe (format POSVAULT, `docs/formats/POSVAULT.md`)
 * quand il manque ou par choix. L'utilisateur peut aussi **déclarer ou incorporer un coffre existant**
 * (fichier `.posvault` choisi par lui). Quand aucune solution n'est retenue, l'utilisateur peut
 * **accepter explicitement le risque** de fonctionner sans coffre chiffré : secrets gardés non chiffrés
 * au repos et sauvegardes automatiques en clair — cette acceptation est tracée dans le journal
 * (`security.vault.risk_accepted` / `security.vault.risk_revoked`) et dans les réglages du poste.
 *
 * Principes :
 * - aucune valeur de secret ne traverse jamais l'API : `vault.*` ne rend que l'état du coffre ;
 * - le mot de passe ne transite que du renderer vers le backend, une seule fois par demande, et n'est
 *   gardé qu'en mémoire (jamais dans les réglages, les journaux ni l'espace) ;
 * - un coffre applicatif déclaré mais verrouillé rend sur les opérations de secret l'erreur
 *   `VALIDATION` avec `details.vaultLocked` : l'interface invite à déverrouiller puis réessaie
 *   (déverrouillage paresseux) ; jamais de repli en clair silencieux ;
 * - sans coffre utilisable et sans acceptation : la sauvegarde automatique avant mise à jour échoue
 *   explicitement (`details.vaultRequired`), l'ouverture guide vers le réglage du coffre ;
 * - méthodes du poste : jamais captées ni rejouées (`STATION_METHOD_PATTERNS`) ; le mot de passe
 *   (`password`) et le chemin déclaré (`path`) sont exclus de la capture par les règles communes ;
 * - temporisation anti-force-brute (CH-95) : chaque échec de `vault.unlock` impose en session une
 *   fenêtre d'attente croissante (0,5 s → 30 s, `docs/formats/POSVAULT.md`) avant la tentative
 *   suivante ; pendant la fenêtre l'appel rend `VALIDATION` avec `details.retryAfterMs` — aucune
 *   dérivation, aucun oracle, remise à zéro au succès seulement (jamais par `lock`/`forget`).
 */
import { z } from 'zod';
import { noParams, type ModuleApi } from './common';

/** Chemin local d'un fichier coffre, borné comme les autres chemins de l'API (`backup.inspect`). */
const vaultPath = z.string().min(1).max(1024);

/** Mot de passe du coffre : borne de transport (le paramètre `password` n'est jamais capté — `SECRET_PARAM`). */
const vaultPassword = z
  .string()
  .min(8, 'Le mot de passe fait au moins 8 caractères : il est la seule protection du coffre, aucune récupération possible.')
  .max(1024);

export const vaultParams = {
  'vault.status': noParams,
  'vault.create': z.strictObject({
    /**
     * Emplacement du fichier coffre à créer (défaut : `secrets.posvault` dans les réglages du poste).
     * Un fichier existant n'est jamais écrasé (`CONFLICT`).
     */
    path: vaultPath.optional(),
    password: vaultPassword,
    /** Migrer les secrets gardés en clair (poste sous acceptation de risque) vers le nouveau coffre. */
    migratePlaintext: z.boolean().optional(),
  }),
  /** Incorporer un fichier coffre existant choisi par l'utilisateur (déverrouillage à part, `vault.unlock`). */
  'vault.declare': z.strictObject({ path: vaultPath }),
  'vault.unlock': z.strictObject({ password: z.string().min(1).max(1024) }),
  'vault.lock': noParams,
  /** Retirer la déclaration du coffre applicatif (le fichier n'est pas touché). */
  'vault.forget': noParams,
  /**
   * Accepter explicitement le risque « sans coffre chiffré » : secrets gardés non chiffrés au repos et
   * sauvegardes automatiques en clair. Tracée (journal `security.vault.risk_accepted` si un espace est
   * ouvert, et réglages du poste). Refusée quand un coffre chiffré est disponible ou déclaré.
   */
  'vault.acceptRisk': noParams,
  /**
   * Retirer l'acceptation du risque (tracée, `security.vault.risk_revoked`) et couper le stockage en
   * clair : les secrets gardés en clair sont migrés vers le coffre (`migrate`, refuse sans coffre
   * déverrouillé) ou supprimés (`delete`).
   */
  'vault.revokeRisk': z.strictObject({ plaintext: z.enum(['migrate', 'delete']) }),
};

/* ------------------------------------------------------------------ résultats */

/** État du coffre actif : trousseau OS, coffre applicatif (verrouillé ou non), aucun, ou risque accepté. */
export type VaultStatus = 'os-keyring' | 'app-vault-locked' | 'app-vault-unlocked' | 'none' | 'risk-accepted';

export interface VaultStatusInfo {
  /** Coffre en charge des secrets du poste en ce moment. */
  status: VaultStatus;
  /** Trousseau du système utilisable sur ce poste (chiffrement réel, jamais le repli « texte simple »). */
  osKeyring: boolean;
  /** Chemin déclaré du coffre applicatif, `null` s'il n'y en a pas. */
  vaultPath: string | null;
  /** Le fichier du coffre déclaré existe-t-il encore (faux : déclaration vers un fichier disparu). */
  vaultExists: boolean;
  /** Horodatage de l'acceptation du risque enregistrée, `null` s'il n'y en a pas ; une acceptation
   *  enregistrée est **inactive** tant qu'un coffre chiffré est utilisable ou déclaré. */
  riskAcceptedAt: string | null;
  /** Nombre de secrets gardés en clair sur le poste (migration ou suppression proposables) ; -1 : fichier illisible. */
  plaintextKeys: number;
  /** Secrets migrés vers le coffre par l'appel (`vault.create` avec `migratePlaintext`, `vault.revokeRisk` migrate). */
  migratedKeys?: number;
}

export type VaultApi = ModuleApi<
  typeof vaultParams,
  {
    'vault.status': VaultStatusInfo;
    'vault.create': VaultStatusInfo;
    'vault.declare': VaultStatusInfo;
    'vault.unlock': VaultStatusInfo;
    'vault.lock': VaultStatusInfo;
    'vault.forget': VaultStatusInfo;
    'vault.acceptRisk': VaultStatusInfo;
    'vault.revokeRisk': VaultStatusInfo;
  }
>;
