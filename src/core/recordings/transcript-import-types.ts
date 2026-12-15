/**
 * Formats et taille acceptés à l'import d'une transcription fournie par un tiers : constantes seules, lues par le
 * dialogue de l'interface sans embarquer les lecteurs (`transcript-import.ts`, `transcript-docx.ts`).
 */

/** Extensions acceptées et type du fichier gardé avec la ligne de l'enregistrement. */
export const TRANSCRIPT_IMPORT_TYPES: Record<string, string> = {
  '.vtt': 'text/vtt',
  '.srt': 'application/x-subrip',
  '.txt': 'text/plain',
  /** Transcription Teams téléchargée en Word (US-041, D-355) : lue par `transcript-docx.ts`. */
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

/** Taille maximale d'un fichier importé (choix à confirmer). */
export const TRANSCRIPT_IMPORT_MAX_BYTES = 10 * 1024 * 1024;
