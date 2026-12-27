/**
 * Composition d'un classeur ou d'une présentation gardée dans le fichier de son modèle (D-623) : écrite avec l'empreinte des autres
 * parties, relue seulement si elles n'ont pas changé, retirée de tout document produit.
 */
import type { TemplateDesign } from '../../../core/contracts/api/documents-template-editor';
import { DESIGN_NS, DESIGN_PART, designParts, designRelsPart, designXml, readDesignXml, withDesignRelation, withoutDesignRelation, type DesignPictures } from '../../../core/documents/template-design';
import { sha256 } from '../../util/hash';
import { encodeLike, packageBytes, partText, type Entry } from './package';

const CONTENT_TYPES = '[Content_Types].xml';
/** Parties que le retrait des métadonnées, ou la composition elle-même, change sans toucher au contenu. */
const outside = (name: string): boolean => name === CONTENT_TYPES || name === DESIGN_PART || name.endsWith('.rels') || name.startsWith('docProps/');

const seal = (entries: readonly Entry[]): string =>
  sha256(
    entries
      .filter((e) => !outside(e.name))
      .map((e) => `${e.name}:${sha256(e.data)}`)
      .sort()
      .join('\n'),
  );

/** Fichier d'une composition, qui la porte avec lui. */
export function designFile(d: TemplateDesign, pictures?: DesignPictures): Buffer {
  const entries: Entry[] = designParts(d, pictures).map((p) => ({ name: p.name, data: 'text' in p ? Buffer.from(p.text, 'utf8') : Buffer.from(p.bytes) }));
  const rels = designRelsPart(d.kind);
  const whole = entries.map((e) => (e.name === rels ? { name: e.name, data: Buffer.from(withDesignRelation(e.data.toString('utf8')), 'utf8') } : e));
  return packageBytes([...whole, { name: DESIGN_PART, data: Buffer.from(designXml(d, seal(entries)), 'utf8') }], [CONTENT_TYPES]);
}

/** Composition d'un fichier ; `null` : il n'en porte pas, ou il a été retouché ailleurs. */
export function designOf(entries: readonly Entry[]): TemplateDesign | null {
  const part = entries.find((e) => e.name === DESIGN_PART);
  const read = part && readDesignXml(partText(part) ?? '');
  return read && read.seal === seal(entries) ? read.design : null;
}

/** Paquet sans la composition : un document produit n'en porte jamais la trace. */
export function withoutDesign(entries: Entry[]): Entry[] {
  if (!entries.some((e) => e.name.startsWith('customXml/'))) return entries;
  return entries.flatMap((e) => {
    if (e.name === DESIGN_PART) return [];
    // Un logiciel qui réenregistre le fichier peut donner un autre nom à cette partie : elle est vidée sur place, ses liens restent valables.
    if (/^customXml\/[^/]+\.xml$/.test(e.name) && partText(e)?.includes(DESIGN_NS)) return [{ name: e.name, data: Buffer.from('<?xml version="1.0" encoding="UTF-8"?><vide/>', 'utf8') }];
    const text = /^(xl|ppt)\/_rels\/[^/]+\.rels$/.test(e.name) ? partText(e) : undefined;
    return [text === undefined ? e : { name: e.name, data: encodeLike(e, withoutDesignRelation(text)) }];
  });
}
