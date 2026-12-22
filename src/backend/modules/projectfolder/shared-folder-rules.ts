/**
 * Hypothèses sur les dossiers partagés (serveur de fichiers, disque amovible, dossier synchronisé), réunies ici et nulle part ailleurs.
 *
 * AUCUNE n'a été vérifiée sur un vrai partage Windows : le chantier `essai-dossier-partage` les confirmera ou les corrigera.
 * 1. Un serveur coupé peut tenir un appel au disque plusieurs dizaines de secondes. L'appel ne s'interrompt pas : on cesse
 *    seulement de l'attendre, et rien d'autre n'est demandé à cet emplacement tant qu'il n'est pas revenu.
 * 2. Node exécute ces appels sur quatre fils communs à toute la partie locale : on n'en laisse jamais plus de deux à des
 *    emplacements muets, hors l'emplacement de l'Espace de travail et le dossier que la personne est en train de montrer.
 * 3. Un renommage dans un même dossier partagé est entier (l'ancien nom ou le nouveau, jamais un mélange). Un antivirus ou
 *    l'indexation peut le refuser un instant : quelques nouveaux essais suffisent.
 * 4. Un lien physique peut ne pas exister (FAT, certains serveurs) : la création sans remplacement passe alors par une copie
 *    exclusive, qui échoue si le nom est pris.
 * 5. Un lecteur ou un serveur absent ne répond pas à sa racine (`Z:\`, `\\serveur\partage`) : c'est ce qui distingue
 *    « injoignable » de « introuvable ». Sous Linux et macOS, un point de montage vide est tenu pour un disque absent.
 */
export const SHARED_FOLDER_RULES = {
  /** Délai d'un contrôle d'état. */
  probeMs: 5_000,
  /** Délai du contrôle d'un dossier que la personne vient de montrer, et d'une écriture de la fiche. */
  gestureMs: 15_000,
  /** Délai pour connaître le chemin réel d'un autre dossier réglé ; au-delà, son texte sert seul. */
  realPathMs: 2_000,
  /** Emplacements muets tolérés en même temps. */
  maxStuckLocations: 2,
  /** Nouveaux essais d'un renommage refusé un instant : pause de 50 ms de plus à chaque fois. */
  renameAttempts: 8,
};
