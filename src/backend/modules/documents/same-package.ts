/**
 * Deux fichiers Word, Excel ou PowerPoint de même contenu (D-1085). Leurs octets diffèrent toujours : l'archive porte l'heure de son
 * écriture, un lien interne change de numéro, la composition gardée change l'ordre de ses réglages, un titre d'avant D-1515 n'a pas son
 * niveau de plan. Rien de cela ne se voit.
 */
import { sha256 } from '../../util/hash';
import { attr, elements, parseXml, rootElement } from '../../../core/documents/xml';
import { ZipReader } from '../../util/zip';
import { entryByPartName, partText, type Entry } from './package';
import { designOf, withoutDesign } from './template-design-file';

const WORD_PART = 'word/document.xml';
const WORD_LINKS = 'word/_rels/document.xml.rels';

/** Valeur écrite toujours de la même façon, quel que soit l'ordre des réglages. */
const steady = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(steady).join()}]` : v && typeof v === 'object' ? `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${steady(x)}`).join()}}` : JSON.stringify(v);

/** Texte d'une page Word sans niveau de plan, où chaque lien interne est nommé par ce qu'il désigne, et ses liens rangés. */
function wordLinks(entries: Entry[]): Map<string, string> {
  const links = entryByPartName(entries, WORD_LINKS);
  const page = entryByPartName(entries, WORD_PART);
  const text = page && partText(page);
  const list = links && partText(links);
  if (!list || !text) return new Map();
  const target = new Map(elements(rootElement(parseXml(list))).map((e) => [attr(e, 'Id') ?? '', `${attr(e, 'Type')} ${attr(e, 'TargetMode') ?? ''} ${attr(e, 'Target')}`]));
  return new Map([
    [page.name, text.replace(/<w:outlineLvl w:val="[01]"\/>/g, '').replace(/ r:(id|embed|link)="([^"]*)"/g, (whole, kind: string, id: string) => (target.has(id) ? ` r:${kind}="${target.get(id)}"` : whole))],
    [links.name, [...target.values()].sort().join('\n')],
  ]);
}

const summary = (entries: Entry[]): string => {
  const design = designOf(entries);
  const kept = design ? withoutDesign(entries) : entries;
  const said = wordLinks(kept);
  return [steady(design), ...kept.map((e) => `${e.name} ${sha256(said.get(e.name) ?? e.data)}`).sort()].join('\n');
};

/** `made` : octets que ce programme vient d'écrire ; `kept` : parties du fichier gardé. */
export function samePackage(made: Buffer, kept: Entry[]): boolean {
  const zip = ZipReader.fromBytes(made);
  return summary(zip.entries.map((e) => ({ name: e.name, data: zip.read(e) }))) === summary(kept);
}
