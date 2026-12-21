/**
 * CONTRAT DE MODULE « vault » — responsable : coordination (CH-87, SEC-01, décision propriétaire).
 * Les méthodes de ce module sont préfixées par `vault.`.
 *
 * Coffre à mots de passe du poste : **un coffre chiffré sur tout poste** — trousseau du système quand il
 * existe (`safeStorage`), coffre applicatif chiffré par mot de passe (format POSVAULT, `docs/formats/POSVAULT.md`)
 * quand il manque ou par choix. L'utilisateur peut aussi **déclarer ou incorporer un coffre existant**
 * (fichier `.posvault` choisi par lui). Il n'existe **aucun mode sans coffre** (D-325, constat SEC-05 de
 * l'audit du 2026-12-11) : les secrets ne sont jamais gardés en clair et les sauvegardes automatiques ne
 * sont jamais écrites en clair ; le coffre applicatif, disponible sur tout poste, est la seule issue.
 *
 * Principes :
 * - aucune valeur de secret ne traverse jamais l'API : `vault.*` ne rend que l'état du coffre ;
 * - le mot de passe ne transite que du renderer vers le backend, une seule fois par demande, et n'est
 *   gardé qu'en mémoire (jamais dans les réglages, les journaux ni l'espace) ;
 * - un coffre applicatif déclaré mais verrouillé rend sur les opérations de secret l'erreur
 *   `VALIDATION` avec `details.vaultLocked` : l'interface invite à déverrouiller puis réessaie
 *   (déverrouillage paresseux) ; jamais de repli en clair ;
 * - sans coffre utilisable : la sauvegarde automatique avant mise à jour échoue
 *   explicitement (`details.vaultRequired`), l'ouverture guide vers le réglage du coffre ;
 * - méthodes du poste : jamais captées ni rejouées (`STATION_METHOD_PATTERNS`) ; le mot de passe
 *   (`password`) et le chemin déclaré (`path`) sont exclus de la capture par les règles communes ;
 * - temporisation anti-force-brute (CH-95) : chaque échec de `vault.unlock` impose en session une
 *   fenêtre d'attente croissante (0,5 s → 30 s, `docs/formats/POSVAULT.md`) avant la tentative
 *   suivante ; pendant la fenêtre l'appel rend `VALIDATION` avec `details.retryAfterMs` — aucune
 *   dérivation, aucun oracle, remise à zéro au succès seulement (jamais par `lock`/`forget`) ;
 * - migration guidée `secrets.json` → coffre applicatif (CH-101) : `VaultStatusInfo.legacyKeys`
 *   compte les secrets encore gardés dans le fichier historique (repli fichier / `basic_text`),
 *   l'interface propose la bascule dès qu'un coffre applicatif est déverrouillé ; `vault.migrateSecrets`
 *   copie chaque entrée, la relit pour vérification, puis la retire du fichier — copie de sécurité
 *   `secrets.json.migrated-*.bak` avant la première suppression, échec partiel → `INTERNAL` avec
 *   `details.migratedKeys`/`remainingKeys`/`failedKeys` (masquées) et `backupFile`.
 */
import { z } from 'zod';
import { secretPasswordProblem } from '../../domain/workspace-password';
import { noParams, type ModuleApi } from './common';

/** Chemin local d'un fichier coffre, borné comme les autres chemins de l'API (`backup.inspect`). */
const vaultPath = z.string().min(1).max(1024);

/**
 * **Nouveau** mot de passe du coffre (jamais capté — `SECRET_PARAM`) : même règle que l'espace (audit du 21/12/2026,
 * SAP-05) — douze caractères au moins, mots de passe courants refusés (`secretPasswordProblem`, mêmes phrases que
 * l'écran). Un coffre déjà créé avec un mot de passe plus court s'ouvre toujours (`vault.unlock` garde `min(1)`) ;
 * l'écran propose alors d'en changer (`VaultStatusInfo.weakPassword`, `vault.changePassword`).
 */
const vaultPassword = z
  .string()
  .max(1024)
  .superRefine((value, ctx) => {
    const problem = secretPasswordProblem(value, 'coffre');
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
  });

export const vaultParams = {
  'vault.status': noParams,
  'vault.create': z.strictObject({
    /**
     * Emplacement du fichier coffre à créer (défaut : `secrets.posvault` dans les réglages du poste).
     * Un fichier existant n'est jamais écrasé (`CONFLICT`).
     */
    path: vaultPath.optional(),
    password: vaultPassword,
  }),
  /** Incorporer un fichier coffre existant choisi par l'utilisateur (déverrouillage à part, `vault.unlock`). */
  'vault.declare': z.strictObject({ path: vaultPath }),
  'vault.unlock': z.strictObject({ password: z.string().min(1).max(1024) }),
  /**
   * Change le mot de passe du coffre applicatif déclaré (SAP-05) : `password`, le mot de passe actuel (même attente
   * qu'un déverrouillage après des essais manqués), `newPassword` suit la règle d'un nouveau coffre. Le coffre est
   * réécrit d'un bloc (jamais à moitié) et reste déverrouillé. Les secrets ne changent pas.
   */
  'vault.changePassword': z.strictObject({ password: z.string().min(1).max(1024), newPassword: vaultPassword }),
  'vault.lock': noParams,
  /** Retirer la déclaration du coffre applicatif (le fichier n'est pas touché). */
  'vault.forget': noParams,
  /**
   * Migration guidée des secrets du fichier historique `secrets.json` vers le coffre applicatif
   * déverrouillé (CH-101) — consentie depuis le panneau du coffre quand `legacyKeys > 0`, jamais
   * automatique. Coffre non déclaré → `VALIDATION` ; verrouillé → `details.vaultLocked` ; fichier
   * du coffre disparu → `NOT_FOUND` ; échec partiel → `INTERNAL` avec `details.migratedKeys`,
   * `remainingKeys`, `failedKeys` (masquées) et `backupFile`.
   */
  'vault.migrateSecrets': noParams,
};

/* ------------------------------------------------------------------ résultats */

/** État du coffre actif : trousseau OS, coffre applicatif (verrouillé ou non), ou aucun (écritures de secret refusées). */
export type VaultStatus = 'os-keyring' | 'app-vault-locked' | 'app-vault-unlocked' | 'none';

export interface VaultStatusInfo {
  /** Coffre en charge des secrets du poste en ce moment. */
  status: VaultStatus;
  /** Trousseau du système utilisable sur ce poste (chiffrement réel, jamais le repli « texte simple »). */
  osKeyring: boolean;
  /** Chemin déclaré du coffre applicatif, `null` s'il n'y en a pas. */
  vaultPath: string | null;
  /** Le fichier du coffre déclaré existe-t-il encore (faux : déclaration vers un fichier disparu). */
  vaultExists: boolean;
  /**
   * Nombre de secrets encore gardés dans le fichier historique `secrets.json` (migration guidée
   * `vault.migrateSecrets` proposable vers le coffre applicatif déverrouillé — l'invitation du
   * panneau du coffre s'affiche quand > 0) ; -1 : fichier illisible.
   */
  legacyKeys: number;
  /** Secrets migrés vers le coffre par l'appel (`vault.migrateSecrets`). */
  migratedKeys?: number;
  /** Entrées de `secrets.json` restées en place après `vault.migrateSecrets` (0 : fichier vidé). */
  remainingKeys?: number;
  /** Copie de sécurité du fichier historique produite par `vault.migrateSecrets` (`secrets.json.migrated-*.bak`). */
  migrationBackup?: string;
  /**
   * Anomalies des réglages de sécurité du poste relevées au lancement — messages lisibles : durcissement des
   * droits NTFS du dossier des réglages refusé (CH-102, revue du 2026-10-14 zone 1 M-3), déclaration du coffre
   * `vault.json` illisible (m-7, copie gardée à côté). Absent quand rien n'est à signaler. L'interface les
   * affiche en bannière : jamais réduits à la console.
   */
  storageWarnings?: string[];
  /**
   * Coffre applicatif déverrouillé par un mot de passe que la règle d'un nouveau coffre refuserait (moins de douze
   * caractères ou mot de passe courant, SAP-05) : l'écran propose d'en changer. Absent sinon.
   */
  weakPassword?: true;
}

export type VaultApi = ModuleApi<
  typeof vaultParams,
  {
    'vault.status': VaultStatusInfo;
    'vault.create': VaultStatusInfo;
    'vault.declare': VaultStatusInfo;
    'vault.unlock': VaultStatusInfo;
    'vault.changePassword': VaultStatusInfo;
    'vault.lock': VaultStatusInfo;
    'vault.forget': VaultStatusInfo;
    'vault.migrateSecrets': VaultStatusInfo;
  }
>;
