/** Fichier de plus de 4 Go vers un support au format FAT32 (FSE-12, audit du 21/12/2026). */
export const FILE_TOO_BIG_FOR_SUPPORT =
  'Fichier trop gros pour ce support : une clé USB au format FAT32 n’accepte pas de fichier de 4 Go ou plus. Choisissez un dossier du PC, ou un support au format exFAT ou NTFS.';

/**
 * Messages français pour les erreurs du système de fichiers rencontrées pendant une sauvegarde, une
 * vérification, une restauration ou un export (chantier A). Logique pure : on ne dépend que du code
 * d'erreur (`ENOSPC`, `EACCES`…), identique sous Windows, Linux et macOS via Node.
 */
const MESSAGES: Record<string, string> = {
  ENOSPC: 'Espace disque insuffisant à l’emplacement choisi. Libérez de la place ou choisissez un autre support.',
  EFBIG: FILE_TOO_BIG_FOR_SUPPORT,
  EDQUOT: 'Quota de disque dépassé à l’emplacement choisi. Libérez de la place ou choisissez un autre support.',
  EACCES: 'Accès refusé : droits insuffisants sur le dossier ou le fichier, ou fichier ouvert par un autre programme (antivirus, synchronisation).',
  EPERM: 'Opération refusée par le système : fichier en lecture seule, verrouillé par un autre programme (antivirus, synchronisation) ou droits insuffisants.',
  EBUSY: 'Fichier ou dossier utilisé par un autre programme (antivirus, synchronisation, explorateur). Réessayez dans quelques instants.',
  EROFS: 'Le support choisi est en lecture seule.',
  ENOENT: 'Dossier ou fichier introuvable : le support a peut-être été retiré ou le lecteur réseau déconnecté.',
  ENOTDIR: 'Le chemin indiqué contient un fichier là où un dossier est attendu.',
  EISDIR: 'Le chemin indiqué désigne un dossier là où un fichier est attendu.',
  ENAMETOOLONG: 'Chemin trop long pour le système. Choisissez un emplacement plus proche de la racine du disque ou un nom plus court.',
  EMFILE: 'Trop de fichiers ouverts simultanément par le système. Fermez des applications puis réessayez.',
  EIO: 'Erreur de lecture ou d’écriture sur le support (disque défaillant, clé USB retirée ou lecteur réseau interrompu).',
  ETIMEDOUT: 'Le support ne répond plus (lecteur réseau interrompu ?).',
  ECONNRESET: 'La connexion au lecteur réseau a été interrompue.',
  ENETUNREACH: 'Le lecteur réseau est inaccessible.',
  EHOSTDOWN: 'Le serveur du lecteur réseau est inaccessible.',
  UNKNOWN: 'Erreur inconnue du système de fichiers (lecteur réseau ou support amovible interrompu ?).',
};

/** Message lisible pour un code d'erreur système, ou `null` si le code n'est pas connu. */
export function fsErrorMessage(code: unknown): string | null {
  return typeof code === 'string' ? (MESSAGES[code] ?? null) : null;
}

/** Codes pour lesquels un nouvel essai différé a des chances d'aboutir (verrou temporaire sous Windows). */
export function isTransientFsError(code: unknown): boolean {
  return code === 'EPERM' || code === 'EBUSY' || code === 'EACCES';
}

export function formatBytesFr(n: number): string {
  if (n < 1024) return `${n} o`;
  const units = ['Ko', 'Mo', 'Go', 'To'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${(Math.round(v * 10) / 10).toString().replace('.', ',')} ${units[i]}`;
}
