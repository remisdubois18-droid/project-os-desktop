/**
 * CONTRAT DE MODULE « hosting » — responsable : Chantier O — Hébergement du point (vague 7, UC-42, lot C6 de
 * `docs/conception/COLLABORATION.md` ; décisions R-03, R-22, R-39).
 * Les méthodes de ce module sont préfixées par `hosting.`. Seul le responsable du module modifie ce fichier.
 * Point de synchronisation lancé sur ce poste ou installé chez un exploitant choisi par l'équipe : état, démarrage,
 * arrêt, sauvegarde du dossier du point. Aucun hébergement n'est obligatoire ; aucun fournisseur ni abonnement imposé.
 * Le protocole, la réplication et le serveur du point restent au chantier K (`sync.*`, `src/core/sync/**`,
 * `src/backend/sync-server/**`) : ce module ne les réécrit pas, il les lance et les administre.
 * Chemins locaux (`directory`, `destination`, `path`, `certificatePath`, `keyPath`) : jamais captés par la réplication.
 *
 * Contrat seul (revue du moment A de la vague 7, NOUVEAU-V7-03) :
 * - **point du poste** : un seul par espace ouvert et par poste (table propre au poste, jamais synchronisée) ; le point
 *   est le processus séparé du chantier K (`src/backend/sync-server/main.ts`), lancé depuis l'entrée empaquetée
 *   construite par `scripts/build-point.mjs` ;
 * - **jeton d'amorçage** (jeton du premier administrateur du point, `POS_SYNC_TOKEN`) : produit par ce module, gardé
 *   dans le coffre du poste (clé `hosting/…`) pour relancer le point (coffre sans chiffrement : en mémoire seulement,
 *   jamais écrit en clair), **rendu une seule fois** par
 *   `hosting.createLocal` ou `hosting.renewBootstrapToken`, et affiché une seule fois par l'écran « Point de
 *   synchronisation sur ce poste » (module d'interface `hosting`). Il sert à `sync.issueAccountToken` (K). Jamais dans
 *   l'espace, la sauvegarde, l'export, le journal ni l'état ;
 * - **mise en place de l'équipe** (chantier P) : l'assistant renvoie vers l'écran de ce module pour démarrer un point
 *   sur ce poste ; il n'a pas de second bouton « Démarrer » ni ne reçoit le jeton d'amorçage par une autre voie ;
 * - **sauvegarde et restauration du dossier du point** : point arrêté, dossier copié tel quel (ZIP par le moteur commun
 *   `stream-zip.ts`, aucun troisième moteur) ; réutilisées par le changement de point de K (C7 (d)).
 */
import { z } from 'zod';
import type { ProviderStatus } from '../../providers/status';
import { noParams, type ModuleApi } from './common';

const filePath = z.string().min(1).max(1024);

/** Adresse d'écoute : boucle locale par défaut ; toute autre adresse exige un certificat et sa clé (HTTPS, K). */
const hostSchema = z.string().trim().min(1).max(253);

export const hostingParams = {
  /** État du point de ce poste (lecture seule ; jamais le jeton d'amorçage). */
  'hosting.localStatus': noParams,
  /**
   * Crée le point de ce poste et le démarre. `directory` : dossier du point, hors de tout espace, **vide ou absent**
   * (état initial : sauvegarde de l'espace d'équipe ouvert, produite par `backup.create`) ou **dossier d'un point
   * existant** (par exemple restauré par `hosting.restorePoint` : repris tel quel). Port : 0 choisit un port libre,
   * retenu ensuite (l'adresse du point doit rester stable). Rend le jeton d'amorçage **une seule fois**.
   */
  'hosting.createLocal': z.strictObject({
    directory: filePath,
    host: hostSchema.optional(),
    port: z.number().int().min(0).max(65535).optional(),
    certificatePath: filePath.optional(),
    keyPath: filePath.optional(),
  }),
  /** Démarre le point déjà créé sur ce poste (jeton d'amorçage lu dans le coffre du poste). */
  'hosting.startLocal': noParams,
  /** Arrête le point de ce poste (arrêt propre, puis forcé après un délai). */
  'hosting.stopLocal': noParams,
  /**
   * Remplace le jeton d'amorçage du point de ce poste (jeton perdu ou divulgué), point arrêté ; l'ancien ne vaut plus au
   * prochain démarrage. Les jetons des comptes déjà émis restent valables. Rend le nouveau jeton **une seule fois**.
   */
  'hosting.renewBootstrapToken': z.strictObject({ confirm: z.literal(true) }),
  /**
   * Oublie le point de ce poste, point arrêté : configuration et jeton d'amorçage du coffre retirés ; le dossier du point
   * n'est **jamais** supprimé.
   */
  'hosting.forgetLocal': z.strictObject({ confirm: z.literal(true) }),
  /**
   * Sauvegarde le dossier du point de ce poste dans une archive ZIP (`destination`, hors du dossier du point), point
   * arrêté. Le dossier est copié tel quel (espace du point, jetons des comptes par empreinte, nœuds attribués).
   */
  'hosting.backupPoint': z.strictObject({ destination: filePath, overwrite: z.boolean().optional() }),
  /**
   * Restaure l'archive d'un dossier de point (`path`) dans `directory`, vide ou absent, tel quel ; ne démarre rien.
   * Le dossier restauré se reprend par `hosting.createLocal` (même numérotation des opérations).
   */
  'hosting.restorePoint': z.strictObject({ path: filePath, directory: filePath }),
} as const;

/** État du processus du point de ce poste. */
export const HOSTING_LOCAL_STATES = ['absent', 'stopped', 'starting', 'running', 'failed'] as const;
export type HostingLocalState = (typeof HOSTING_LOCAL_STATES)[number];

export interface HostingLocalPoint {
  /** Identifiant du point de ce poste (aléatoire ; propre au poste). */
  pointId: string;
  /** Dossier du point (chemin local de ce poste). */
  directory: string;
  host: string;
  /** Port retenu (connu après le premier démarrage si 0 a été demandé ; `null` avant). */
  port: number | null;
  /** Adresse à configurer dans `sync.configure` sur ce poste et les autres (`null` tant que le port est inconnu). */
  url: string | null;
  tls: boolean;
  /** Empreinte SHA-256 du certificat (hexadécimal, 64 caractères), épinglée par les postes (`certificateSha256` de `sync.configure`, K ; saisie dans l'application à venir) ; `null` sans TLS. */
  certificateSha256: string | null;
  createdAt: string;
  createdBy: string;
}

export interface HostingLocalStatus {
  /** Faux si ce poste ne peut pas lancer de point (entrée du point absente de l'installation). */
  available: boolean;
  reason: string | null;
  state: HostingLocalState;
  stateLabel: string;
  point: HostingLocalPoint | null;
  /**
   * Jeton d'amorçage (jamais sa valeur) : dans le coffre de ce poste, absent, illisible, ou gardé **en mémoire
   * seulement** (coffre sans chiffrement réel : jamais écrit en clair ; à renouveler après la fermeture de l'application).
   */
  bootstrapToken: 'present' | 'memory' | 'absent' | 'unreadable';
  startedAt: string | null;
  /** Dernier refus ou arrêt inattendu du point (message lisible, sans chemin ni jeton). */
  lastError: string | null;
  /** État de la fonction (R-26) : « testé » seulement là où un test l'exerce ; jamais « vérifié » par un chantier. */
  status: ProviderStatus;
  statusLabel: string;
}

/** Résultat d'une création ou d'un renouvellement : seul endroit où le jeton d'amorçage est rendu. */
export interface HostingBootstrapResult {
  status: HostingLocalStatus;
  /** Jeton d'amorçage, rendu **une seule fois** : à afficher, jamais à conserver par l'interface. */
  bootstrapToken: string;
}

export interface HostingPointArchive {
  /** Nombre de fichiers copiés et taille totale non compressée. */
  files: number;
  bytes: number;
  /** Empreinte SHA-256 de l'archive produite (ou lue). */
  sha256: string;
}

export interface HostingResults {
  'hosting.localStatus': HostingLocalStatus;
  'hosting.createLocal': HostingBootstrapResult;
  'hosting.startLocal': HostingLocalStatus;
  'hosting.stopLocal': HostingLocalStatus;
  'hosting.renewBootstrapToken': HostingBootstrapResult;
  'hosting.forgetLocal': HostingLocalStatus;
  'hosting.backupPoint': HostingPointArchive;
  'hosting.restorePoint': HostingPointArchive;
}

export type HostingApi = ModuleApi<typeof hostingParams, HostingResults>;
