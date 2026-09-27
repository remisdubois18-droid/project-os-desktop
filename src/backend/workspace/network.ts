/**
 * Espace rangé sur un dossier réseau (écart EC-24, réponse A-6) : signalé sans jamais être refusé. Un tel espace
 * s'utilise par une seule personne à la fois ; le travail à plusieurs n'est pas pris en charge (décision R-03).
 * Détection : chemin UNC (`\\serveur\partage`), lecteur réseau Windows résolu en chemin UNC par le chemin réel natif,
 * systèmes de fichiers réseau connus sous Linux. Un partage non reconnu n'est pas signalé (limite documentée).
 */
import { realpathSync, statfsSync } from 'node:fs';

/** Types de systèmes de fichiers réseau (Linux, `statfs`) : NFS, SMB, CIFS, SMB2, AFS, Coda, NCP. */
const NETWORK_FS_TYPES = new Set([0x6969, 0x517b, 0xff534d42, 0xfe534d42, 0x5346414f, 0x73757245, 0x564c]);

/** Vrai pour un chemin UNC : `\\serveur\partage\…` ou `//serveur/partage/…`. */
export function isUncPath(path: string): boolean {
  return /^(?:\\\\|\/\/)(?![?.][\\/])[^\\/]+[\\/][^\\/]+/.test(path);
}

/** Vrai si le dossier est sur un partage réseau reconnu ; jamais d'exception (dossier absent : faux). */
export function isNetworkDirectory(directory: string, platform: NodeJS.Platform = process.platform): boolean {
  if (isUncPath(directory)) return true;
  try {
    if (platform === 'win32') return isUncPath(realpathSync.native(directory).replace(/^\\\\\?\\UNC\\/i, '\\\\'));
    if (platform === 'linux') return NETWORK_FS_TYPES.has(Number(statfsSync(directory).type));
  } catch {
    return false;
  }
  return false;
}
