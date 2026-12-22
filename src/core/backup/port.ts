/**
 * Port du module `backup` pour les autres modules (FDP-08, FDP-09, D-469) : copie de sécurité avant un effacement à l'échéance, export
 * chiffré d'un document lisible. Service **interne** de la session (`session.service`) : jamais une méthode d'API, donc hors de portée
 * de l'écran. Les mécanismes sont ceux du module (archive, enveloppe POSENC, suivi d'une opération à la fois).
 */
export const BACKUP_PORT = 'backup.port';

/** Nom d'une copie de sécurité d'avant effacement : `avant-effacement-<date>.posbackup`, dans `files/backup/auto/`. */
export const SAFETY_COPY_PREFIX = 'avant-effacement-';

/** `avant-effacement-2026-12-22T10-20-30-123Z.posbackup` → `2026-12-22T10:20:30.123Z` ; `null` si le nom ne suit pas ce modèle. */
export function safetyCopyDate(fileName: string): string | null {
  const m = /^avant-effacement-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z\.posbackup$/.exec(fileName);
  if (!m) return null;
  const iso = `${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

export interface EncryptedExportInput {
  destination: string;
  overwrite?: boolean | undefined;
  password: string;
  /** Sujet du refus d'une destination (« L'export »). */
  what: string;
  example: string;
  phase: string;
}

export interface BackupPort {
  /**
   * Copie complète et chiffrée de l'espace, écrite dans l'espace (`files/backup/auto/`) avec la clé gardée par le coffre du poste.
   * Refus expliqué (coffre absent ou verrouillé, autre opération en cours, pièce endommagée, disque plein) : l'appelant n'efface rien.
   */
  safetyCopy(): Promise<{ fileName: string }>;
  /** Copies de sécurité présentes, la plus récente d'abord. */
  safetyCopies(): { fileName: string; at: string }[];
  /** Efface les copies de sécurité faites avant `before` (ISO) ; rend le nombre effacé. Une copie en lecture seule reste. */
  pruneSafetyCopies(before: string): number;
  /** Retire une copie de sécurité qui n'a servi à rien (aucun projet effacé après elle). Sans effet sur un autre fichier. */
  discardSafetyCopy(fileName: string): void;
  /** Écrit `content` dans un fichier chiffré par mot de passe (enveloppe POSENC, genre `export`) ; jamais de clair sur le disque. */
  encryptedExport(input: EncryptedExportInput, content: () => string | Promise<string>): Promise<{ path: string; replaced: boolean }>;
  /** Texte d'un export chiffré, ouvert avec son mot de passe ; refus expliqué si ce n'en est pas un. */
  readEncryptedExport(path: string, password: string): Promise<string>;
}
