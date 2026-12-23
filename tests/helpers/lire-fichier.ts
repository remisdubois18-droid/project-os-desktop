/**
 * Lecture et écriture d'un fichier d'essai en un seul geste, à part de l'examen de son type ou de ses droits.
 *
 * Un essai regarde souvent un fichier (`statSync`, `lstatSync`), puis le lit : dans le produit, ce fichier pourrait changer entre
 * les deux et CodeQL le signale à raison ; dans un essai, rien d'autre ne touche à son dossier temporaire. Le code du produit,
 * lui, ouvre une seule fois et contrôle ce qu'il a ouvert (`src/backend/util/bounded-file.ts`) : ne pas employer ces aides là-bas.
 */
import { createHash } from 'node:crypto';
import { closeSync, openSync, writeFileSync, writeSync } from 'node:fs';
import { readFileSync } from '../../src/backend/util/fs';

/** Octets de `path`, déchiffrés si c'est un contenu gardé par l'application (D-500). */
export function octetsDe(path: string): Buffer {
  return readFileSync(path);
}

/** Texte UTF-8 de `path`. */
export function texteDe(path: string): string {
  return octetsDe(path).toString('utf8');
}

/** Empreinte SHA-256 des octets de `path`, en hexadécimal. */
export function empreinteDe(path: string): string {
  return createHash('sha256').update(octetsDe(path)).digest('hex');
}

/** Remplace le contenu de `path`, comme le ferait une personne ou un autre logiciel. */
export function ecrireFichier(path: string, contenu: string | Uint8Array): void {
  writeFileSync(path, contenu);
}

/** Écrit `octets` à la position `ou` de `path`, sans toucher au reste ni à la taille quand ils y tiennent. */
export function ecrireAuMilieu(path: string, octets: Uint8Array, ou: number): void {
  const fd = openSync(path, 'r+');
  try {
    writeSync(fd, octets, 0, octets.length, ou);
  } finally {
    closeSync(fd);
  }
}
