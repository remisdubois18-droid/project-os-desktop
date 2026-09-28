/**
 * Paquets documentaires à base d'archive ZIP et de XML (OOXML, ODF) : lecture contrôlée, écriture atomique, analyse
 * des parties. Commun à tous les adaptateurs du module Documents (lot FMT-1 : généralisé depuis l'adaptateur DOCX, sans
 * second moteur ZIP — CH-07). Chaque adaptateur fournit son libellé d'erreur et ses parties obligatoires.
 */
import { copyFileSync, existsSync, renameSync, statSync, unlinkSync } from 'node:fs';
import type { TemplateRemark } from '../../../core/contracts/api/documents';
import { PosError } from '../../../core/contracts/errors';
import { anonymizePart, findIdentifyingMetadata } from '../../../core/documents/library';
import { parseXml, XmlError, type XmlDocument } from '../../../core/documents/xml';
import { ZipReader, ZipWriter } from '../../util/zip';

/** Taille maximale d'un modèle ou d'un document traité. */
export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;

export interface Entry {
  name: string;
  data: Buffer;
}

/** Erreur « fichier inexploitable » propre à un format (ex. « un document Word (.docx) »). */
export type InvalidPackage = (detail: string) => PosError;

export function invalidPackage(what: string): InvalidPackage {
  return (detail) => new PosError('VALIDATION', `Ce fichier n’est pas ${what} exploitable.`, { detail });
}

/** Lit toutes les entrées d'un paquet (tailles bornées, CRC contrôlés) ; `required` : parties obligatoires. */
export function readEntries(file: string, invalid: InvalidPackage, required: string[]): Entry[] {
  let size: number;
  try {
    const st = statSync(file);
    if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier.', { path: file });
    size = st.size;
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: file });
  }
  if (size > MAX_DOCUMENT_BYTES) throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${MAX_DOCUMENT_BYTES / 1024 / 1024} Mo.`);
  let zip: ZipReader;
  try {
    zip = ZipReader.open(file);
  } catch (e) {
    if (PosError.is(e) && e.code === 'NOT_FOUND') throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: file });
    throw invalid(e instanceof Error ? e.message : String(e));
  }
  try {
    let total = 0;
    const entries: Entry[] = [];
    for (const entry of zip.entries) {
      total += entry.size;
      if (total > 4 * MAX_DOCUMENT_BYTES) throw invalid('contenu décompressé trop volumineux');
      entries.push({ name: entry.name, data: zip.read(entry) });
    }
    const missing = required.filter((r) => !entries.some((e) => e.name === r));
    if (missing.length) throw invalid(`parties ${missing.join(' ou ')} absentes`);
    return entries;
  } catch (e) {
    if (PosError.is(e) && e.code === 'VALIDATION') throw e;
    throw invalid(e instanceof Error ? e.message : String(e));
  } finally {
    zip.close();
  }
}

export function parsePart(e: Entry, invalid: InvalidPackage): XmlDocument {
  try {
    return parseXml(e.data.toString('utf8'));
  } catch (err) {
    throw invalid(`${e.name} : ${err instanceof XmlError ? err.message : String(err)}`);
  }
}

/**
 * Écrit un paquet par fichier temporaire puis renommage ; `first` : parties placées en tête, dans cet ordre
 * (`[Content_Types].xml` pour l'OOXML, `mimetype` pour l'ODF), les autres dans leur ordre d'origine ; `stored` :
 * parties stockées sans compression (`mimetype` de l'ODF, option `store` de l'utilitaire ZIP, réponse L-2).
 */
export function writeEntries(out: string, entries: Entry[], first: string[] = [], stored: string[] = []): void {
  const temp = `${out}.part`;
  if (existsSync(temp)) unlinkSync(temp);
  const w = new ZipWriter(temp);
  try {
    const head = first.flatMap((n) => entries.filter((e) => e.name === n));
    for (const e of [...head, ...entries.filter((e) => !first.includes(e.name))]) w.add(e.name, e.data, undefined, { store: stored.includes(e.name) });
    w.finish();
    renameSync(temp, out);
  } catch (e) {
    w.close();
    if (existsSync(temp)) unlinkSync(temp);
    throw e;
  }
}

/** Parties XML illisibles (déclaration de type refusée, XML mal formé) : leurs métadonnées ne peuvent être ni lues ni retirées. */
export function unreadableParts(entries: Entry[]): { name: string; reason: string }[] {
  const out: { name: string; reason: string }[] = [];
  for (const e of entries) {
    if (!/\.xml$/i.test(e.name)) continue;
    try {
      parseXml(e.data.toString('utf8'));
    } catch (err) {
      out.push({ name: e.name, reason: err instanceof XmlError ? err.message : String(err) });
    }
  }
  return out;
}

/**
 * Métadonnées identifiantes des parties XML d'un paquet (« Auteur : … »), sans doublon ; une partie illisible est
 * signalée (« Partie illisible : meta.xml ») au lieu d'être ignorée en silence (relance 1 de L).
 */
export function identifyingOf(entries: Entry[]): string[] {
  const found = entries.filter((e) => /\.xml$/.test(e.name)).flatMap((e) => findIdentifyingMetadata(e.name, e.data.toString('utf8')));
  return [...new Set([...found.map((f) => `${f.label} : ${f.value}`), ...unreadableParts(entries).map((u) => `Partie illisible : ${u.name}`)])];
}

/**
 * Copie d'un paquet sans ses métadonnées identifiantes : seules les parties qui en contiennent sont réécrites ; rien à
 * retirer : copie à l'identique (mêmes octets, mêmes dates des parties), jamais une archive réécrite. Une partie XML
 * illisible rend le retrait impossible à garantir : refus explicite, aucune copie (relance 1 de L).
 */
export function anonymizedCopy(source: string, out: string, entries: Entry[], write: (out: string, entries: Entry[]) => void): string[] {
  const unreadable = unreadableParts(entries);
  if (unreadable.length) {
    throw new PosError(
      'VALIDATION',
      `Retrait des métadonnées identifiantes impossible : ${unreadable.map((u) => `la partie ${u.name} est illisible (${u.reason})`).join(' ; ')}. Aucune copie n’a été faite : corrigez le fichier, ou conservez explicitement ses métadonnées.`,
      { unreadable },
    );
  }
  const removed: string[] = [];
  const cleaned = entries.map((e) => {
    if (!/\.xml$/.test(e.name)) return e;
    const text = e.data.toString('utf8');
    const found = findIdentifyingMetadata(e.name, text);
    if (found.length === 0) return e;
    const part = anonymizePart(e.name, text);
    if (part === null) return e;
    removed.push(...found.map((f) => `${f.label} : ${f.value}`));
    return { name: e.name, data: Buffer.from(part, 'utf8') };
  });
  if (removed.length === 0) copyFileSync(source, out);
  else write(out, cleaned);
  return [...new Set(removed)];
}

/**
 * Remarques non bloquantes d'une inspection, communes à tous les formats (CH-37) : contenu actif (EC-31), métadonnées
 * identifiantes (contrôle R-16 : leur retrait ne modifie pas le contenu visible), images (logo possible).
 */
export function packageRemarks(activeContent: string[], identifying: string[], images: number): TemplateRemark[] {
  const remarks: TemplateRemark[] = activeContent.map((a) => ({ code: 'active_content', message: `Contenu actif : ${a}` }));
  if (identifying.length) {
    remarks.push({
      code: 'identifying_metadata',
      message: `Métadonnées identifiantes présentes (${identifying.join(' ; ')}) : faites une copie qui les retire si le modèle doit rester sans appartenance ; ce retrait ne modifie pas le contenu visible (texte, noms, logos, images), qui reste à relire.`,
    });
  }
  if (images) remarks.push({ code: 'images', message: `${images} image(s) dans le modèle : vérifiez qu’il ne s’agit pas d’un logo ou d’une donnée réelle.` });
  return remarks;
}
