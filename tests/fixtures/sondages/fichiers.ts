/**
 * Recherche d'un texte repère dans des fichiers (essais d'anonymat des sondages) : octets bruts (UTF-8 et UTF-16), et contenu
 * décompressé des archives ZIP (fichier du projet, sauvegarde, classeur). Fichier sans essai.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ZipReader } from '../../../src/backend/util/zip';

function bytesContain(bytes: Buffer, needle: string): boolean {
  return bytes.includes(Buffer.from(needle, 'utf8')) || bytes.includes(Buffer.from(needle, 'utf16le'));
}

/** Le fichier contient-il `needle`, en clair ou dans une entrée d'archive ZIP (archives imbriquées comprises, deux niveaux) ? */
export function fileContains(path: string, needle: string): boolean {
  return bufferContains(readFileSync(path), needle, 0);
}

function bufferContains(bytes: Buffer, needle: string, depth: number): boolean {
  if (bytesContain(bytes, needle)) return true;
  if (depth > 2 || bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return false;
  let zip: ZipReader | null = null;
  try {
    zip = ZipReader.fromBytes(bytes);
    for (const entry of zip.entries) {
      try {
        if (bufferContains(zip.read(entry), needle, depth + 1)) return true;
      } catch {
        /* entrée illisible : rien à y lire */
      }
    }
  } catch {
    /* pas une archive lisible */
  } finally {
    zip?.close();
  }
  return false;
}

/** Fichiers sous `dir` (récursif) qui contiennent `needle`, hors ceux dont le chemin satisfait `skip`. */
export function filesContaining(dir: string, needle: string, skip: (path: string) => boolean = () => false): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const path = join(d, name);
      const st = statSync(path);
      if (st.isDirectory()) walk(path);
      else if (st.isFile() && !skip(path) && fileContains(path, needle)) out.push(path);
    }
  };
  walk(dir);
  return out.sort();
}
