/**
 * Hypothèses sur les dossiers partagés (serveur de fichiers, disque amovible, dossier synchronisé), réunies ici et nulle part ailleurs.
 *
 * Mesurées le 22/12/2026 par le chantier `essai-dossier-partage` sur un partage Samba, entre deux postes Linux : 1, 2 et 3 (hors
 * antivirus). Même chantier, vrai partage SMB sur une machine Windows Server 2025 (passage 51140576009) :
 * remplacer un fichier tenu par un autre poste est refusé (`EPERM`) sans abîmer l'ancien ; un serveur coupé rend `UNKNOWN`, seul `ENOENT`
 * dit « absent ». Reste à essayer : deux ordinateurs distincts et un vrai serveur d'entreprise.
 * 1. Un serveur coupé tient un appel au disque de 10 s à plus de 4 minutes. L'appel ne s'interrompt pas : on cesse seulement de
 *    l'attendre, et rien d'autre n'est demandé à cet emplacement tant qu'il n'est pas revenu. Un appel synchrone fige alors toute la
 *    partie locale : ceux qui restent (relire la fiche, ouvrir ou écrire un document) ne partent qu'après un contrôle réussi depuis
 *    moins de `reachableForMs` ; une coupure dans cet intervalle peut encore figer l'application le temps de l'appel.
 * 2. Node exécute ces appels sur quatre fils communs à toute la partie locale : on n'en laisse jamais plus de deux à des
 *    emplacements muets, hors l'emplacement de l'Espace de travail et le dossier que la personne est en train de montrer.
 * 3. Un renommage dans un même dossier partagé est entier (l'ancien nom ou le nouveau, jamais un mélange). Un antivirus ou
 *    l'indexation peut le refuser un instant : quelques nouveaux essais suffisent.
 * 4. Un lien physique peut ne pas exister (FAT, certains serveurs) : la création sans remplacement passe alors par une copie
 *    exclusive, qui échoue si le nom est pris.
 * 5. Un lecteur ou un serveur absent ne répond pas à sa racine (`Z:\`, `\\serveur\partage`) : c'est ce qui distingue
 *    « injoignable » de « introuvable ». Sous Linux et macOS, un point de montage vide est tenu pour un disque absent.
 * 6. Word et Excel tiennent un document ouvert (`EBUSY`) et posent « ~$nom » à côté ; LibreOffice pose « .~lock.nom# ».
 */
export const SHARED_FOLDER_RULES = {
  /** Délai d'un contrôle d'état. */
  probeMs: 5_000,
  /** Délai du contrôle d'un dossier que la personne vient de montrer, et d'une écriture de la fiche. */
  gestureMs: 15_000,
  /** Délai pour connaître le chemin réel d'un autre dossier réglé ; au-delà, son texte sert seul. */
  realPathMs: 2_000,
  /** Durée pendant laquelle un contrôle réussi, ou manqué, sert sans être refait. */
  reachableForMs: 2_000,
  unreachableForMs: 5_000,
  /** Marge laissée à l'appel qui suit un contrôle réussi pour toucher encore au dossier. */
  callMs: 1_000,
  /** Attente d'une page qu'on relit alors que le dossier ne répondait déjà pas : le contrôle continue sans elle. */
  glanceMs: 300,
  /** Silence toléré pendant la copie d'un fichier, à chaque morceau lu ou écrit. */
  chunkMs: 30_000,
  /**
   * Longueur du chemin d'un dossier de projet sous Windows : Word et l'Explorateur refusent un fichier au-delà de 259 signes. Il en faut
   * garder pour le sous-dossier et le nom du fichier.
   */
  maxFolderLength: 150,
  /** Emplacements muets tolérés en même temps. */
  maxStuckLocations: 2,
  /** Nouveaux essais d'un renommage refusé un instant : pause de 50 ms de plus à chaque fois. */
  renameAttempts: 8,
};
