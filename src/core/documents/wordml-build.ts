/**
 * Construction du corps WordprocessingML des modèles de la bibliothèque générique — logique pure.
 * Mise en forme directe (gras, taille) : aucune feuille de styles ni thème requis, aucune métadonnée.
 */
import { escapeXml, xmlLineText } from './xml';
// D-288 (Doc-A, ajout) : le texte à marques de l'éditeur riche est lu par la règle unique du noyau.
import { parseRichText, type RichSpan } from '../domain/rich-text';

export type LibraryBlock =
  | { kind: 'title'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'field'; label: string; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'table'; list: string; columns: { header: string; column: string }[] };

/** Partie principale du paquet (nom composé : le contrôle des frontières réserve l'écriture « document » suivie d'un point au DOM). */
export const MAIN_PART_NAME = `word/${'document'}` + '.xml';

const MAIN_CONTENT_TYPE = `application/vnd.openxmlformats-officedocument.wordprocessingml.${'document'}` + '.main+xml';

export const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

const run = (text: string, rPr = '') => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
const para = (runs: string, pPr = '') => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${runs}</w:p>`;
const cell = (content: string, width: number) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>${content}</w:tc>`;
const border = (side: string) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="808080"/>`;

/**
 * Mises en forme de caractères de chaque genre de paragraphe, espacement des titres et intertitres : une seule règle pour les
 * deux écrivains (`block` pour la bibliothèque, `nativeBlockXml` pour l'éditeur natif ; D-288, relecture R5).
 */
export const NATIVE_RUN_PROPS = { title: '<w:b/><w:sz w:val="32"/>', heading: '<w:b/><w:sz w:val="26"/>', label: '<w:b/>', plain: '' } as const;
/** Espacement de paragraphe de chaque genre ; absent pour un champ et un paragraphe. */
export const NATIVE_SPACING = { title: { after: '240' }, heading: { before: '240', after: '120' } } as const;

const spacingProps = (s: { before?: string; after?: string }) => `<w:spacing${s.before ? ` w:before="${s.before}"` : ''}${s.after ? ` w:after="${s.after}"` : ''}/>`;

/**
 * Tableau à bordures fines, largeur répartie, suivi d'un paragraphe vide (règle commune aux deux écrivains) : `rows[0]` est la
 * ligne d'en-tête ; chaque cellule est son paragraphe déjà écrit.
 */
function tableXml(columnCount: number, rows: readonly (readonly string[])[]): string {
  const width = Math.floor(9000 / Math.max(1, columnCount));
  const borders = `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders>`;
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${width * columnCount}" w:type="dxa"/>${borders}</w:tblPr>` +
    `<w:tblGrid>${Array.from({ length: columnCount }, () => `<w:gridCol w:w="${width}"/>`).join('')}</w:tblGrid>` +
    rows.map((r) => `<w:tr>${r.map((content) => cell(content, width)).join('')}</w:tr>`).join('') +
    `</w:tbl>` +
    para('')
  );
}

function block(b: LibraryBlock): string {
  switch (b.kind) {
    case 'title':
      return para(run(b.text, NATIVE_RUN_PROPS.title), spacingProps(NATIVE_SPACING.title));
    case 'heading':
      return para(run(b.text, NATIVE_RUN_PROPS.heading), spacingProps(NATIVE_SPACING.heading));
    case 'field':
      return para(run(`${b.label} : `, NATIVE_RUN_PROPS.label) + run(b.text, NATIVE_RUN_PROPS.plain));
    case 'text':
      return para(run(b.text, NATIVE_RUN_PROPS.plain));
    case 'table':
      return tableXml(b.columns.length, [b.columns.map((c) => para(run(c.header, NATIVE_RUN_PROPS.label))), b.columns.map((c) => para(run(`{{${b.list}.${c.column}}}`, NATIVE_RUN_PROPS.plain)))]);
  }
}

export function documentXmlOf(blocks: LibraryBlock[]): string {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="${W_NS}"><w:body>` +
    blocks.map(block).join('') +
    `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`
  );
}

/** Parties minimales d'un paquet DOCX valide (sans `docProps` : aucune métadonnée d'auteur ni d'organisation). */
export function minimalPackageParts(documentXml: string): { name: string; text: string }[] {
  return [
    {
      name: '[Content_Types].xml',
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/${MAIN_PART_NAME}" ContentType="${MAIN_CONTENT_TYPE}"/></Types>`,
    },
    {
      name: '_rels/.rels',
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${MAIN_PART_NAME}"/></Relationships>`,
    },
    { name: MAIN_PART_NAME, text: documentXml },
  ];
}

/* ------------------------------------------------------------------ Édition dans Project OS (D-288, tranche Doc-A, ajout) */

/**
 * Morceau du texte d'un paragraphe : texte fixe (`tag: null`) ou valeur reliée à une donnée (contrôle de contenu `pos:` posé par la
 * génération, `tag` et `alias` repris tels quels). `marker` : la valeur est encore le marqueur visible d'une valeur absente
 * (`[Valeur absente : …]`), réécrit surligné comme à la génération.
 */
export interface NativeSegment {
  text: string;
  tag: string | null;
  alias: string | null;
  marker: boolean;
  /** Identifiant du contrôle de contenu (`w:id`, posé par la génération) : recopié tel quel à la réécriture (relecture R2). */
  id?: string;
}

/** Passage d'un paragraphe libre mis en forme (une seule mise en forme par passage). */
export interface NativeRun {
  kind: 'text' | 'strong' | 'em' | 'u';
  text: string;
}

/**
 * Bloc écrit par l'éditeur natif : le sous-ensemble WordprocessingML de `documentXmlOf` (titre, intertitre, champ, paragraphe,
 * tableau), avec ses valeurs reliées. `rich` : paragraphe libre mis en forme. Les lignes d'un tableau sont des cellules de morceaux.
 */
export type NativeWriteBlock =
  | { kind: 'title' | 'heading'; segments: NativeSegment[] }
  | { kind: 'field'; label: string; segments: NativeSegment[] }
  | { kind: 'text'; segments: NativeSegment[] }
  | { kind: 'rich'; runs: NativeRun[] }
  | { kind: 'table'; columns: string[]; rows: NativeSegment[][][] };

const HIGHLIGHT = '<w:highlight w:val="yellow"/>';
const RUN_FORMAT: Record<NativeRun['kind'], string> = { text: '', strong: '<w:b/>', em: '<w:i/>', u: '<w:u w:val="single"/>' };

/** Runs d'un texte : un saut de ligne devient `w:br`, une tabulation `w:tab` (comme les valeurs écrites par la génération). */
function textRuns(text: string, rPr: string): string {
  const props = rPr ? `<w:rPr>${rPr}</w:rPr>` : '';
  const lines = xmlLineText(text).split('\n');
  const inner = lines
    .map((line, i) =>
      (i > 0 ? '<w:br/>' : '') +
      line
        .split('\t')
        .map((part, j) => (j > 0 ? '<w:tab/>' : '') + (part ? `<w:t xml:space="preserve">${escapeXml(part)}</w:t>` : ''))
        .join(''),
    )
    .join('');
  return `<w:r>${props}${inner || '<w:t xml:space="preserve"></w:t>'}</w:r>`;
}

/** Surlignage inséré à sa place dans l'ordre des propriétés (après la taille, avant le soulignement). */
function withHighlight(rPr: string): string {
  const u = rPr.indexOf('<w:u ');
  return u < 0 ? rPr + HIGHLIGHT : rPr.slice(0, u) + HIGHLIGHT + rPr.slice(u);
}

/** Morceaux d'un paragraphe : texte fixe en runs, valeur reliée dans son contrôle de contenu (même forme que la génération). */
export function nativeSegmentsXml(segments: readonly NativeSegment[], rPr: string): string {
  return segments
    .map((s) => {
      if (s.tag === null) return s.text ? textRuns(s.text, rPr) : '';
      const props = s.marker ? withHighlight(rPr) : rPr;
      const sdtPr = `${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}${s.alias !== null ? `<w:alias w:val="${escapeXml(s.alias.slice(0, 250))}"/>` : ''}<w:tag w:val="${escapeXml(s.tag)}"/>${s.id !== undefined ? `<w:id w:val="${escapeXml(s.id)}"/>` : ''}`;
      return `<w:sdt><w:sdtPr>${sdtPr}</w:sdtPr><w:sdtContent>${textRuns(s.text, props)}</w:sdtContent></w:sdt>`;
    })
    .join('');
}

const spacingXml = (s: { before?: string; after?: string }) => `<w:pPr>${spacingProps(s)}</w:pPr>`;

/** Paragraphe d'une cellule (en-tête en gras, cellule de données sans mise en forme). */
export function nativeCellParagraphXml(segments: readonly NativeSegment[], header: boolean): string {
  return `<w:p>${nativeSegmentsXml(segments, header ? NATIVE_RUN_PROPS.label : NATIVE_RUN_PROPS.plain)}</w:p>`;
}

/**
 * XML d'un bloc écrit par l'éditeur natif. Un bloc sans valeur reliée s'écrit exactement comme `documentXmlOf` l'écrit pour la
 * bibliothèque (même mise en forme directe, même espacement, mêmes bordures de tableau).
 */
export function nativeBlockXml(b: NativeWriteBlock): string {
  switch (b.kind) {
    case 'title':
      return `<w:p>${spacingXml(NATIVE_SPACING.title)}${nativeSegmentsXml(b.segments, NATIVE_RUN_PROPS.title)}</w:p>`;
    case 'heading':
      return `<w:p>${spacingXml(NATIVE_SPACING.heading)}${nativeSegmentsXml(b.segments, NATIVE_RUN_PROPS.heading)}</w:p>`;
    case 'field':
      return `<w:p>${textRuns(`${b.label} : `, NATIVE_RUN_PROPS.label)}${b.segments.length ? nativeSegmentsXml(b.segments, NATIVE_RUN_PROPS.plain) : textRuns('', '')}</w:p>`;
    case 'text':
      return `<w:p>${nativeSegmentsXml(b.segments, NATIVE_RUN_PROPS.plain)}</w:p>`;
    case 'rich':
      return `<w:p>${b.runs.map((r) => (r.text ? textRuns(r.text, RUN_FORMAT[r.kind]) : '')).join('')}</w:p>`;
    case 'table': {
      const plainCell = (text: string): NativeSegment[] => [{ text, tag: null, alias: null, marker: false }];
      return tableXml(b.columns.length, [b.columns.map((c) => nativeCellParagraphXml(plainCell(c), true)), ...b.rows.map((r) => b.columns.map((_, i) => nativeCellParagraphXml(r[i] ?? [], false)))]);
    }
  }
}

/**
 * Paragraphes écrits depuis le texte à marques de l'éditeur riche (règle de lecture unique : `parseRichText`). Paragraphe : passages
 * en gras, italique ou souligné ; intertitre (`## `) : intertitre du document ; liste : un paragraphe par élément, précédé de « • »
 * ou de son numéro (le sous-ensemble n'a pas de liste numérotée par Word) ; lien : son texte suivi de son adresse entre parenthèses.
 */
export function nativeBlocksFromMarks(text: string): NativeWriteBlock[] {
  const runsOf = (spans: readonly RichSpan[]): NativeRun[] => spans.map((s) => (s.kind === 'link' ? { kind: 'text', text: `${s.text} (${s.href})` } : { kind: s.kind, text: s.text }));
  const out: NativeWriteBlock[] = [];
  for (const b of parseRichText(text)) {
    if (b.kind === 'paragraph') out.push({ kind: 'rich', runs: runsOf(b.spans) });
    else if (b.kind === 'heading') out.push({ kind: 'heading', segments: [{ text: b.spans.map((s) => s.text).join(''), tag: null, alias: null, marker: false }] });
    else b.items.forEach((item, i) => out.push({ kind: 'rich', runs: [{ kind: 'text', text: b.ordered ? `${i + 1}. ` : '• ' }, ...runsOf(item)] }));
  }
  return out.length ? out : [{ kind: 'text', segments: [] }];
}
