/**
 * D-288 (Doc-F) — relevé de préservation d'un paquet Office (DOCX, XLSX, PPTX), règle pure : à partir des empreintes des parties
 * de deux versions (nom, taille, empreinte des octets décompressés, relevées par le module Documents), dit partie par partie ce qui
 * est « identique », « modifiée », « ajoutée » ou « retirée », rangé par famille (texte, styles, en-têtes et pieds, commentaires,
 * médias, propriétés, structure). Aucun contenu n'est lu ici ni rendu : seulement des noms de parties et des états.
 * Une seule implémentation de la règle (CH-12) : l'écran et le service s'en servent tous deux.
 */
import { PACKAGE_CATEGORIES, PACKAGE_DIFF_LIMITS, type PackageCategory, type PackageCategoryChange, type PackagePartStatus } from '../contracts/api/documents';

/** Formats couverts par le relevé. */
export type PackageFormat = 'docx' | 'xlsx' | 'pptx';

/** Empreinte d'une partie, relevée sur ses octets décompressés (sans les repères que Word tire au hasard à chaque enregistrement). */
export interface PartDigest {
  name: string;
  size: number;
  digest: string;
}

/** Format couvert par le relevé, d'après l'extension du fichier de la version ; `null` sinon. */
export function packageFormatOf(fileName: string): PackageFormat | null {
  const m = /\.(docx|xlsx|pptx)$/i.exec(fileName);
  return m ? (m[1]!.toLowerCase() as PackageFormat) : null;
}

/** Libellés français des familles (écran, guide). */
export const PACKAGE_CATEGORY_LABELS: Readonly<Record<PackageCategory, string>> = {
  text: 'Texte',
  styles: 'Styles et thème',
  headersFooters: 'En-têtes et pieds de page',
  comments: 'Commentaires',
  media: 'Médias (images, graphiques, objets)',
  properties: 'Propriétés du document',
  structure: 'Structure et réglages du paquet',
};

/** Libellés français des états (accord au féminin : « la partie »). */
export const PACKAGE_STATUS_LABELS: Readonly<Record<PackagePartStatus | 'absent', string>> = {
  identical: 'identique',
  modified: 'modifiée',
  added: 'ajoutée',
  removed: 'retirée',
  absent: 'absente des deux versions',
};

/** Minuscules ASCII (l'OPC compare les noms de parties sans tenir compte de la casse ASCII). */
const asciiLower = (s: string) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

/**
 * Famille d'une partie, d'après son nom (règle des noms qu'écrivent Word, Excel et PowerPoint). Une relation (`_rels/`) et
 * `[Content_Types].xml` relèvent de la structure ; une partie inconnue aussi (rien n'est caché : elle est comptée).
 */
export function partCategory(name: string): PackageCategory {
  const n = asciiLower(name.replace(/^\/+/, ''));
  if (/(^|\/)_rels\//.test(n) || n === '[content_types].xml') return 'structure';
  if (/^docprops\//.test(n) || /^customxml\//.test(n)) return 'properties';
  if (/^word\/(header|footer)\d*\.xml$/.test(n)) return 'headersFooters';
  if (/^xl\/drawings\/vmldrawing\d*\.vml$/.test(n)) return 'comments'; // formes des commentaires Excel
  if (/^word\/(comments[a-z]*|people)\.xml$/.test(n) || /^xl\/(comments\d*\.xml|threadedcomments\/|persons\/)/.test(n) || /^ppt\/(comments\/|commentauthors\.xml|authors\.xml)/.test(n)) return 'comments';
  if (/^(word|xl|ppt)\/(media|embeddings|charts|drawings|diagrams|activex)\//.test(n)) return 'media';
  if (/^word\/(styles|styleswitheffects|numbering|fonttable)\.xml$/.test(n) || /^(word|xl|ppt)\/theme\//.test(n) || /^word\/fonts\//.test(n) || n === 'xl/styles.xml') return 'styles';
  if (/^ppt\/(slidemasters|slidelayouts|notesmasters|handoutmasters)\//.test(n)) return 'styles';
  if (/^word\/(document|footnotes|endnotes|glossary\/document)\.xml$/.test(n)) return 'text';
  if (/^xl\/(worksheets\/|sharedstrings\.xml$|workbook\.xml$|tables\/)/.test(n)) return 'text';
  if (/^ppt\/(slides\/|notesslides\/|presentation\.xml$)/.test(n)) return 'text';
  return 'structure';
}

/**
 * Relevé de préservation de `current` par rapport à `previous`. Les noms sont comparés en casse ASCII (OPC) ; deux parties
 * de même nom dans un paquet sont refusées en amont (lecture du paquet). Une famille est « identique » si toutes ses parties
 * le sont, « ajoutée » ou « retirée » si toutes le sont, « modifiée » sinon ; « absente » si aucune version n'en a.
 */
export function packageDiff(previous: readonly PartDigest[], current: readonly PartDigest[]): PackageCategoryChange[] {
  const key = (name: string) => asciiLower(name.replace(/^\/+/, ''));
  const before = new Map(previous.map((p) => [key(p.name), p]));
  const after = new Map(current.map((p) => [key(p.name), p]));
  const rows: Array<{ name: string; status: PackagePartStatus }> = [];
  for (const [k, part] of after) {
    const old = before.get(k);
    rows.push({ name: part.name, status: !old ? 'added' : old.size === part.size && old.digest === part.digest ? 'identical' : 'modified' });
  }
  for (const [k, part] of before) if (!after.has(k)) rows.push({ name: part.name, status: 'removed' });
  rows.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return PACKAGE_CATEGORIES.map((category): PackageCategoryChange => {
    const mine = rows.filter((r) => partCategory(r.name) === category);
    const counts: Record<PackagePartStatus, number> = { identical: 0, modified: 0, added: 0, removed: 0 };
    for (const r of mine) counts[r.status]++;
    const changed = mine.filter((r): r is { name: string; status: Exclude<PackagePartStatus, 'identical'> } => r.status !== 'identical');
    const shown = changed.slice(0, PACKAGE_DIFF_LIMITS.names).map((r) => ({ name: shortName(r.name), status: r.status }));
    let status: PackageCategoryChange['status'];
    if (mine.length === 0) status = 'absent';
    else if (counts.identical === mine.length) status = 'identical';
    else if (counts.added === mine.length) status = 'added';
    else if (counts.removed === mine.length) status = 'removed';
    else status = 'modified';
    return { category, status, counts, parts: shown, omitted: changed.length - shown.length };
  });
}

/** Nom de partie montré, borné (`PACKAGE_DIFF_LIMITS.name`) ; caractères de contrôle remplacés. */
function shortName(name: string): string {
  const clean = name.replace(/[\u0000-\u001f\u007f]/g, '?');
  return clean.length > PACKAGE_DIFF_LIMITS.name ? `${clean.slice(0, PACKAGE_DIFF_LIMITS.name - 1)}…` : clean;
}

/** Phrase de synthèse d'une famille, pour l'écran et le guide (« modifiée — 1 partie modifiée, 2 identiques »). */
export function categorySummary(change: PackageCategoryChange): string {
  const label = PACKAGE_STATUS_LABELS[change.status];
  if (change.status === 'absent' || change.status === 'identical') return label;
  const bits: string[] = [];
  const n = (count: number, one: string, many: string) => (count > 0 ? bits.push(`${count} ${count > 1 ? many : one}`) : 0);
  n(change.counts.modified, 'partie modifiée', 'parties modifiées');
  n(change.counts.added, 'partie ajoutée', 'parties ajoutées');
  n(change.counts.removed, 'partie retirée', 'parties retirées');
  n(change.counts.identical, 'identique', 'identiques');
  return `${label} — ${bits.join(', ')}`;
}
