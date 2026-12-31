import { extname } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { openCfb } from '../../core/documents/cfb';
import { readFileSync, statSync } from './fs';
import { ZipReader } from './zip';

/** Au-delà, un fichier n'est pas ouvert seulement pour dire pourquoi il ne se lit pas. */
const MAX_BYTES = 50 * 1024 * 1024;
const PROGRAMS: readonly [RegExp, string][] = [
  [/^\.(doc|dot)[xm]$/, 'Word'],
  [/^\.(xls[xmb]|xlt[xm])$/, 'Excel'],
  [/^\.(ppt|pot|pps)[xm]$/, 'PowerPoint'],
  [/^\.f?od[tsp]$|^\.ot[tsp]$/, 'LibreOffice'],
];

/** Refus d'un fichier fermé par un mot de passe : il dit quoi faire, jamais que le fichier est abîmé. */
export function passwordRefusal(file: string): PosError {
  const program = PROGRAMS.find(([ext]) => ext.test(extname(file).toLowerCase()))?.[1] ?? 'le logiciel qui l’a créé';
  return new PosError('VALIDATION', `Ce fichier est protégé par un mot de passe. Retirez ce mot de passe dans ${program}, puis recommencez.`, { protected: true });
}

export const isPasswordRefusal = (e: PosError): boolean => (e.details as { protected?: unknown } | null | undefined)?.protected === true;

/** Document Office fermé par un mot de passe : son contenu chiffré est rangé dans un fichier composé, à la place de l'archive attendue. */
export function officePassword(file: string): boolean {
  try {
    return statSync(file).size <= MAX_BYTES && openCfb(readFileSync(file)).children.some((c) => c.name === 'EncryptedPackage');
  } catch {
    return false;
  }
}

/** Document LibreOffice fermé par un mot de passe : une seule partie chiffrée, ou des parties que le manifeste dit chiffrées. */
export function openDocumentPassword(zip: Pick<ZipReader, 'find' | 'read'>): boolean {
  if (zip.find('encrypted-package') !== undefined) return true;
  const manifest = zip.find('mimetype') && zip.find('META-INF/manifest.xml');
  return !!manifest && manifest.size <= MAX_BYTES && zip.read(manifest).includes(':encryption-data');
}

/** Vrai pour un document Office ou LibreOffice fermé par un mot de passe ; un fichier qui ne se lit pas n'en est pas un. */
export function hasPassword(file: string): boolean {
  if (officePassword(file)) return true;
  let zip: ZipReader | null = null;
  try {
    zip = ZipReader.open(file);
    return openDocumentPassword(zip);
  } catch {
    return false;
  } finally {
    zip?.close();
  }
}
