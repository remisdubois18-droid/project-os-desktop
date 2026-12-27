/** Bases LibreOffice fictives des essais du lecteur de Project OS (D-751) : fichiers versionnés, au besoin modifiés pièce par pièce. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';

export type BaseOdb = 'lecteur-ferme' | 'lecteur-ouvert' | 'lecteur-repris' | 'lecteur-firebird' | 'lecteur-firebird-vide' | 'external' | 'macro' | 'linked-firebird';
export const cheminOdb = (nom: BaseOdb): string => join('tests/fixtures/imports/odb', `${nom}.odb`);
export const octetsOdb = (nom: BaseOdb): Uint8Array => new Uint8Array(readFileSync(cheminOdb(nom)));

export function piecesOdb(contenu: Uint8Array): Map<string, Uint8Array> {
  const zip = ZipReader.fromBytes(contenu);
  try {
    return new Map(zip.entries.map((e) => [e.name, new Uint8Array(zip.read(e))]));
  } finally {
    zip.close();
  }
}

/** Même base, avec des pièces changées ; `null` retire la pièce, une fonction reçoit le texte actuel. */
export function odbModifiee(nom: BaseOdb, pieces: Record<string, string | Uint8Array | null | ((texte: string) => string)>): Uint8Array {
  const toutes = piecesOdb(octetsOdb(nom));
  for (const [cle, valeur] of Object.entries(pieces)) {
    if (valeur === null) toutes.delete(cle);
    else toutes.set(cle, typeof valeur === 'function' ? Buffer.from(valeur(Buffer.from(toutes.get(cle)!).toString('utf8'))) : typeof valeur === 'string' ? Buffer.from(valeur) : valeur);
  }
  const zip = ZipWriter.inMemory();
  for (const [cle, octets] of toutes) zip.add(cle, Buffer.from(octets));
  zip.finish();
  return new Uint8Array(zip.bytes());
}
