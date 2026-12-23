/** Contenus que l'application garde chiffrés (D-500) : leur nom ne dit pas de quel fichier il s'agit. */
import type { Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../../src/core/contracts/bridge';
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

/** Son d'un enregistrement, tel que l'application le lit. */
export const sonLu = async (page: Page, recordingId: string): Promise<Buffer> =>
  Buffer.from(
    await page.evaluate(async (id) => {
      const { projectOs } = globalThis as unknown as { projectOs: ProjectOsBridge };
      const r = await projectOs.invoke('recordings.audioData', { recordingId: id });
      if (!r.ok) throw new Error(r.error.message);
      let text = '';
      for (const byte of (r.data as { data: Uint8Array }).data) text += String.fromCharCode(byte);
      return btoa(text);
    }, recordingId),
    'base64',
  );

/** Fichiers de son hors du magasin, en cours d'enregistrement compris : aucun, une fois l'enregistrement fini. */
export const sonsHorsMagasin = (espace: string): string[] => {
  const dossier = join(espace, 'files', 'recordings');
  return existsSync(dossier) ? readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name) : [];
};
