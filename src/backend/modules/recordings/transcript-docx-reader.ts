/**
 * Ouverture de l'archive d'une transcription Teams en Word (`.docx`, US-041, D-355) pour le lecteur pur du noyau
 * (`core/recordings/transcript-import.ts`) : lecture en mémoire par l'utilitaire ZIP commun (tailles et CRC contrôlés),
 * partie décompressée bornée. Aucun fichier écrit, aucun réseau.
 */
import type { DocxBodyReader } from '../../../core/recordings/transcript-import';
import { ZipReader } from '../../util/zip';

/** Taille décompressée maximale de la partie lue (un corps de transcription de 500 000 caractères en est très loin). */
export const DOCX_PART_MAX_BYTES = 20 * 1024 * 1024;

/** Partie de l'archive Word qui porte le corps du document. */
export const DOCX_MAIN_PART = 'word/document.xml';

export const readDocxBody: DocxBodyReader = (bytes) => {
  const zip = ZipReader.fromBytes(bytes);
  try {
    const entry = zip.find(DOCX_MAIN_PART);
    if (!entry) return null;
    if (entry.size > DOCX_PART_MAX_BYTES) throw new Error('partie trop volumineuse');
    const data = zip.read(entry);
    if (data.length >= 2 && data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le', { fatal: true }).decode(data.subarray(2));
    if (data.length >= 2 && data[0] === 0xfe && data[1] === 0xff) {
      const swapped = Buffer.from(data.subarray(2));
      swapped.swap16();
      return new TextDecoder('utf-16le', { fatal: true }).decode(swapped);
    }
    // UTF-8 strict, comme pour un `.txt` : un octet invalide rend l'archive illisible (refus clair de l'appelant).
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } finally {
    zip.close();
  }
};
