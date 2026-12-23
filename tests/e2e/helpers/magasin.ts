/** Contenus que l'application garde chiffrés (D-500) : leur nom ne dit pas de quel fichier il s'agit. */
import type { Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { appendToFile, overwriteFile } from '../../helpers/remplacer-fichier';
import { appelPont } from './pont';

/** Chemins des contenus gardés par cet Espace de travail, dans l'ordre des noms. */
export const contenusGardes = (espace: string): string[] => {
  const dossier = join(espace, 'files', '.contents');
  return readdirSync(dossier).sort().map((nom) => join(dossier, nom));
};

/** Le seul contenu gardé : l'essai n'a enregistré qu'un fichier. */
export function seulContenuGarde(espace: string): string {
  const [seul, ...autres] = contenusGardes(espace);
  if (seul === undefined || autres.length > 0) throw new Error(`Un seul contenu attendu, ${autres.length + (seul === undefined ? 0 : 1)} trouvé(s).`);
  return seul;
}

/**
 * Fichier lisible d'une version ou d'un modèle rendu par l'application : sa place si elle est en clair, sinon la copie que l'application
 * en fait pour la lire (hors de l'Espace de travail, retirée à la fermeture).
 */
export async function versionLue(page: Page, version: { absolutePath: string }): Promise<string> {
  if (!/[\\/]\.contents[\\/]/.test(version.absolutePath)) return version.absolutePath;
  const { id, relativePath } = version as { id?: string; relativePath?: string };
  if (id === undefined || relativePath === undefined) throw new Error('Version sans identifiant ou sans place.');
  return (await appelPont<{ path: string }>(page, 'documents.pathToOpen', { documentId: relativePath.split('/')[2], versionId: id })).path;
}

/**
 * Abîme sur le disque le fichier d'une version, là où l'application le garde. Dans le magasin, aucun nom ne dit lequel c'est : chaque
 * contenu est abîmé à son tour, puis remis, jusqu'à celui que l'application dit abîmé.
 */
export async function abimerVersion(page: Page, version: { absolutePath: string }): Promise<void> {
  if (!/[\\/]\.contents[\\/]/.test(version.absolutePath)) return appendToFile(version.absolutePath, 'altération');
  const { id, relativePath } = version as { id?: string; relativePath?: string };
  const { directory } = await appelPont<{ directory: string }>(page, 'workspace.current');
  for (const contenu of contenusGardes(directory)) {
    const avant = readFileSync(contenu);
    appendToFile(contenu, 'altération');
    const { versions } = await appelPont<{ versions: { id: string; intact: boolean }[] }>(page, 'documents.get', { documentId: relativePath!.split('/')[2] });
    if (!versions.find((v) => v.id === id)!.intact) return;
    overwriteFile(contenu, avant);
  }
  throw new Error('Aucun contenu gardé n’est celui de cette version.');
}
