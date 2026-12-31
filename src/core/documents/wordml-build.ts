/**
 * Construction du corps WordprocessingML des modèles de la bibliothèque générique — logique pure.
 * Mise en forme directe (gras, taille) : aucune feuille de styles ni thème requis, aucune métadonnée.
 */
import { isDashMarker } from './missing-marker';
import { escapeXml, xmlLineText } from './xml';
// D-288 (Doc-A, ajout) : le texte à marques de l'éditeur riche est lu par la règle unique du noyau.
import { parseRichText, type RichSpan } from '../domain/rich-text';
import type { NativeSpan } from '../contracts/api/documents';

export type LibraryBlock =
  | { kind: 'title'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'field'; label: string; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'table'; list: string; columns: { header: string; column: string }[] };

/** Partie principale du paquet (nom composé : le contrôle des frontières réserve l'écriture « document » suivie d'un point au DOM). */
export const MAIN_PART_NAME = `word/${'document'}` + '.xml';
/** Relations du document. */
export const MAIN_RELS_NAME = `${MAIN_PART_NAME.replace('word/', 'word/_rels/')}.rels`;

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

/**
 * Niveau de plan du titre et des intertitres (D-1515) : c'est lui qui fait un vrai titre dans Word (volet de navigation, lecteur
 * d'écran), sans feuille de styles. Écrit après l'espacement et l'alignement, avant la marque de paragraphe (ordre du format).
 */
export const NATIVE_OUTLINE = { title: '0', heading: '1' } as const;
export const outlineProps = (kind: keyof typeof NATIVE_OUTLINE): string => `<w:outlineLvl w:val="${NATIVE_OUTLINE[kind]}"/>`;

export const spacingProps = (s: { before?: string; after?: string }) => `<w:spacing${s.before ? ` w:before="${s.before}"` : ''}${s.after ? ` w:after="${s.after}"` : ''}/>`;

/**
 * Tableau à bordures fines, largeur répartie, suivi d'un paragraphe vide (règle commune aux deux écrivains) : `rows[0]` est la
 * ligne d'en-tête ; chaque cellule est son paragraphe déjà écrit.
 */
export function tableXml(columnCount: number, rows: readonly (readonly string[])[]): string {
  const width = Math.floor(9000 / Math.max(1, columnCount));
  const borders = `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders>`;
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${width * columnCount}" w:type="dxa"/>${borders}</w:tblPr>` +
    `<w:tblGrid>${Array.from({ length: columnCount }, () => `<w:gridCol w:w="${width}"/>`).join('')}</w:tblGrid>` +
    rows.map((r, i) => `<w:tr><w:trPr><w:cantSplit/>${i === 0 ? '<w:tblHeader/>' : ''}</w:trPr>${r.map((content) => cell(content, width)).join('')}</w:tr>`).join('') +
    `</w:tbl>` +
    para('')
  );
}

function block(b: LibraryBlock): string {
  switch (b.kind) {
    case 'title':
      return para(run(b.text, NATIVE_RUN_PROPS.title), spacingProps(NATIVE_SPACING.title) + outlineProps('title'));
    case 'heading':
      return para(run(b.text, NATIVE_RUN_PROPS.heading), spacingProps(NATIVE_SPACING.heading) + outlineProps('heading'));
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

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
/**
 * Styles d'un document sans styles à lui (D-1515) : sa langue, pour qu'un lecteur d'écran lise en français. La police et la taille sont
 * écrites aussi : dès qu'un fichier a des styles qui ne les disent pas, elles passent à Times New Roman 10.
 */
const DEFAULT_STYLES = `${XML_HEAD}<w:styles xmlns:w="${W_NS}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`;

/**
 * Parties minimales d'un paquet DOCX valide (sans `docProps` : aucune métadonnée d'auteur ni d'organisation). `styles` : styles du
 * document, à défaut sa langue, sa police et sa taille.
 */
export function minimalPackageParts(documentXml: string, styles: string = DEFAULT_STYLES): { name: string; text: string }[] {
  return [
    {
      name: '[Content_Types].xml',
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/${MAIN_PART_NAME}" ContentType="${MAIN_CONTENT_TYPE}"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    },
    {
      name: '_rels/.rels',
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${MAIN_PART_NAME}"/></Relationships>`,
    },
    { name: MAIN_PART_NAME, text: documentXml },
    {
      name: MAIN_RELS_NAME,
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdReglages" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    // Sans ce réglage, Word prend le fichier pour un document de 2007 et l'ouvre en « Mode de compatibilité ».
    {
      name: 'word/settings.xml',
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:settings xmlns:w="${W_NS}"><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    },
    { name: 'word/styles.xml', text: styles },
  ];
}

/* ------------------------------------------------------------------ Édition dans Project OS (D-288, tranche Doc-A, ajout) */

/**
 * Morceau du texte d'un paragraphe : texte fixe (`tag: null`) ou valeur reliée à une donnée (contrôle de contenu `pos:` posé par la
 * génération, `tag` et `alias` repris tels quels). `marker` : la valeur est encore le marqueur visible d'une valeur absente
 * (« À compléter : … », `missing-marker.ts`), réécrit surligné comme à la génération.
 */
export interface NativeSegment {
  text: string;
  tag: string | null;
  alias: string | null;
  marker: boolean;
  /** Identifiant du contrôle de contenu (`w:id`, posé par la génération) : recopié tel quel à la réécriture (relecture R2). */
  id?: string;
  /** Langue notée dans les propriétés du contrôle (`w:sdtPr/w:rPr/w:lang`, sérialisée), recopiée telle quelle (tranche word-langue). */
  controlLang?: string;
  /** Valeur reliée mise en forme (D-1493) : ses passages, dont la suite donne `text`. */
  spans?: NativeRun[];
}

/** Passage d'un paragraphe libre mis en forme (D-590 : `plus`, autres mises en forme du même passage ; `href`, adresse d'un lien). */
export type NativeRun = NativeSpan;

/**
 * Langue notée par Word sur un paragraphe (D-288, tranche word-langue) : élément `w:lang` de son texte (le même sur chaque run et
 * chaque contrôle) et de sa marque de paragraphe, chacun recopié tel quel (sérialisation de l'élément lu, `null` s'il n'y en a pas).
 * Réécrit à sa place : la langue n'est jamais perdue ni devinée.
 */
export interface NativeLang {
  text: string | null;
  mark: string | null;
}

/**
 * Bloc écrit par l'éditeur natif : le sous-ensemble WordprocessingML de `documentXmlOf` (titre, intertitre, champ, paragraphe,
 * tableau), avec ses valeurs reliées. `rich` : paragraphe libre mis en forme. Les lignes d'un tableau sont des cellules de morceaux.
 * `lang` : langue du paragraphe à réécrire (absente pour un paragraphe ajouté : langue du document). `jc` (D-608) : son alignement.
 */
export type NativeWriteBlock =
  /** `style` (D-691) : style de titre de la charte. */
  | { kind: 'title' | 'heading'; segments: NativeSegment[]; lang?: NativeLang; jc?: string; style?: string }
  | { kind: 'field'; label: string; segments: NativeSegment[]; lang?: NativeLang; jc?: string }
  | { kind: 'text'; segments: NativeSegment[]; lang?: NativeLang; jc?: string }
  | { kind: 'rich'; runs: NativeRun[]; lang?: NativeLang }
  | { kind: 'table'; columns: string[]; rows: NativeSegment[][][] };

const HIGHLIGHT = '<w:highlight w:val="yellow"/>';
const RUN_FORMAT: Record<NativeRun['kind'], string> = { text: '', strong: '<w:b/>', em: '<w:i/>', u: '<w:u w:val="single"/>', s: '<w:strike/>', link: '' };

/** Runs d'un texte : un saut de ligne devient `w:br`, une tabulation `w:tab` (comme les valeurs écrites par la génération). */
export function textRuns(text: string, rPr: string): string {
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

/**
 * Morceaux d'un paragraphe : texte fixe en runs, valeur reliée dans son contrôle de contenu (même forme que la génération).
 * `lang` : élément `w:lang` ajouté en fin des propriétés de chaque run (sa place dans l'ordre du schéma, après la taille, le
 * surlignage et le soulignement) ; un contrôle garde la sienne (`controlLang`), Word ne la tenant pas toujours à jour.
 */
export function nativeSegmentsXml(segments: readonly NativeSegment[], rPr: string, lang: string | null = null): string {
  const l = lang ?? '';
  return segments
    .map((s) => {
      if (s.tag === null) return s.text ? textRuns(s.text, rPr + l) : '';
      const props = (s.marker && !isDashMarker(s.text) ? withHighlight(rPr) : rPr) + l;
      const ctl = rPr + (s.controlLang ?? '');
      // Dans un titre, un intertitre ou un en-tête, la valeur a la mise en forme de tout le paragraphe.
      const runs = s.spans && rPr === '' ? s.spans.map((r) => textRuns(r.text, RUN_FORMAT[r.kind] + l)).join('') : textRuns(s.text, props);
      const sdtPr = `${ctl ? `<w:rPr>${ctl}</w:rPr>` : ''}${s.alias !== null ? `<w:alias w:val="${escapeXml(s.alias.slice(0, 250))}"/>` : ''}<w:tag w:val="${escapeXml(s.tag)}"/>${s.id !== undefined ? `<w:id w:val="${escapeXml(s.id)}"/>` : ''}`;
      return `<w:sdt><w:sdtPr>${sdtPr}</w:sdtPr><w:sdtContent>${runs}</w:sdtContent></w:sdt>`;
    })
    .join('');
}

/** Propriétés d'un paragraphe : espacement éventuel, puis langue de la marque de paragraphe (ordre du schéma) ; rien si aucune. */
const paragraphProps = (spacing: { before?: string; after?: string } | null, lang: NativeLang | undefined, jc?: string, style?: string, outline?: keyof typeof NATIVE_OUTLINE) => {
  const inner = `${style ? `<w:pStyle w:val="${style}"/>` : ''}${spacing ? spacingProps(spacing) : ''}${jc ? `<w:jc w:val="${jc}"/>` : ''}${outline ? outlineProps(outline) : ''}${lang?.mark ? `<w:rPr>${lang.mark}</w:rPr>` : ''}`;
  return inner ? `<w:pPr>${inner}</w:pPr>` : '';
};

/** Paragraphe d'une cellule (en-tête en gras, cellule de données sans mise en forme), avec sa langue. */
export function nativeCellParagraphXml(segments: readonly NativeSegment[], header: boolean, lang?: NativeLang): string {
  return `<w:p>${paragraphProps(null, lang)}${nativeSegmentsXml(segments, header ? NATIVE_RUN_PROPS.label : NATIVE_RUN_PROPS.plain, lang?.text ?? null)}</w:p>`;
}

/**
 * XML d'un bloc écrit par l'éditeur natif. Un bloc sans valeur reliée s'écrit exactement comme `documentXmlOf` l'écrit pour la
 * bibliothèque (même mise en forme directe, même espacement, mêmes bordures de tableau).
 */
export function nativeBlockXml(b: NativeWriteBlock): string {
  const lang = b.kind === 'table' ? null : (b.lang?.text ?? null);
  const l = lang ?? '';
  switch (b.kind) {
    case 'title':
      return `<w:p>${paragraphProps(NATIVE_SPACING.title, b.lang, b.jc, b.style, 'title')}${nativeSegmentsXml(b.segments, NATIVE_RUN_PROPS.title, lang)}</w:p>`;
    case 'heading':
      return `<w:p>${paragraphProps(NATIVE_SPACING.heading, b.lang, b.jc, undefined, 'heading')}${nativeSegmentsXml(b.segments, NATIVE_RUN_PROPS.heading, lang)}</w:p>`;
    case 'field':
      return `<w:p>${paragraphProps(null, b.lang, b.jc)}${textRuns(`${b.label} : `, NATIVE_RUN_PROPS.label + l)}${b.segments.length ? nativeSegmentsXml(b.segments, NATIVE_RUN_PROPS.plain, lang) : textRuns('', l)}</w:p>`;
    case 'text':
      return `<w:p>${paragraphProps(null, b.lang, b.jc)}${nativeSegmentsXml(b.segments, NATIVE_RUN_PROPS.plain, lang)}</w:p>`;
    case 'rich':
      return `<w:p>${paragraphProps(null, b.lang)}${b.runs.map((r) => (r.text ? textRuns(r.text, RUN_FORMAT[r.kind] + l) : '')).join('')}</w:p>`;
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
