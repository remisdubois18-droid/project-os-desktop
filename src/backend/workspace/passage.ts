/**
 * Dossier de passage de l'Espace de travail (D-490) : ce qui part vers un dossier partagé, ou en vient, y attend le temps d'un geste. Jamais
 * dans une sauvegarde (elle ne prend que la base et `files/`), vidé à la fin de chaque geste et à l'ouverture : seul le poste qui tient le
 * verrou y écrit.
 */
import { mkdirSync, rmdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { newId } from '../../core/domain/ids';

export const PASSAGE_DIR = '.passage';

/** Un programme abandonné sur un partage muet peut encore tenir le fichier (Windows) : il part alors à une ouverture suivante. */
const discard = (path: string): void => {
  try {
    rmSync(path, { recursive: true, force: true });
  } catch {
    /* tenu */
  }
};

export async function withPassage<T>(workspace: string, use: (path: string) => Promise<T>): Promise<T> {
  const passage = join(workspace, PASSAGE_DIR);
  const own = join(passage, newId());
  mkdirSync(own, { recursive: true, mode: 0o700 });
  try {
    return await use(join(own, 'contenu'));
  } finally {
    discard(own);
    // Un autre geste y attend peut-être encore : le dossier commun reste alors en place.
    try {
      rmdirSync(passage);
    } catch {
      /* pas vide */
    }
  }
}

/** Restes d'un arrêt pendant un geste. À appeler verrou tenu, avant tout geste. */
export const emptyPassage = (workspace: string): void => discard(join(workspace, PASSAGE_DIR));
