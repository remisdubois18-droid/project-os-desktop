/**
 * Aides d'essai portables pour les échanges de fichiers et de chemins (troisième recette Windows, D-238).
 *
 * - `replaceFile` : remplace `target` par `source` (un autre nœud au même chemin). Sous Windows, un fichier ouvert ou en lecture
 *   seule ne se remplace pas par un renommage (EPERM) ; l'ancien est alors retiré d'abord (Node retire aussi un fichier en lecture
 *   seule). Si Windows refuse encore (fichier ouvert sans retrait possible), l'aide rend la raison au lieu de lever : l'essai la
 *   relève et se saute avec elle (`ctx.skip`), jamais réussi à vide.
 * - `onFakeDisk` : chemin réel simulé sous un volume accentué (`/Volumes/…`), pour les essais qui imitent macOS. Le chemin de
 *   l'hôte est joint au volume sans sa lettre de lecteur : sous Linux, le résultat est celui de `disk + path` ; sous Windows, un
 *   chemin cohérent (même séparateur) au lieu de « /Volumes/…C:\… ».
 */
import { appendFileSync, chmodSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Rend `null` quand `target` désigne maintenant `source`, ou la raison du refus de Windows. */
export function replaceFile(source: string, target: string): string | null {
  try {
    renameSync(source, target);
    return null;
  } catch (e) {
    if (process.platform !== 'win32' || (e as NodeJS.ErrnoException).code !== 'EPERM') throw e;
  }
  try {
    unlinkSync(target);
    renameSync(source, target);
    return null;
  } catch (e) {
    return `Windows refuse de remplacer ce fichier (${(e as NodeJS.ErrnoException).code ?? 'erreur'}) : l’échange ne peut pas être joué ici`;
  }
}

/** Chemin réel simulé de `path` sous le volume `disk`. */
export function onFakeDisk(disk: string, path: string): string {
  return join(disk, path.replace(/^[A-Za-z]:/, ''));
}

/**
 * Réécrit `path` sur place (panne « fichier altéré hors de Project OS »), même s'il est rangé en lecture seule (versions, pièces
 * du partage en 0o400) : sous Windows, l'attribut lecture seule refuse l'ouverture en écriture au propriétaire (EPERM), alors que
 * sous Linux les essais tournent souvent en root, qui passe outre. Le mode d'origine est remis après l'écriture (recette Windows
 * de décembre 2026).
 */
export function overwriteFile(path: string, data: string | Uint8Array): void {
  const mode = statSync(path).mode & 0o777;
  if ((mode & 0o200) === 0) chmodSync(path, mode | 0o200);
  try {
    writeFileSync(path, data);
  } finally {
    if ((mode & 0o200) === 0) chmodSync(path, mode);
  }
}

/** Ajoute `data` à la fin de `path`, même rangé en lecture seule (voir `overwriteFile`) ; le mode d'origine est remis. */
export function appendToFile(path: string, data: string | Uint8Array): void {
  const mode = statSync(path).mode & 0o777;
  if ((mode & 0o200) === 0) chmodSync(path, mode | 0o200);
  try {
    appendFileSync(path, data);
  } finally {
    if ((mode & 0o200) === 0) chmodSync(path, mode);
  }
}
