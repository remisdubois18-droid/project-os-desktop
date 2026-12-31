/**
 * HTML imprimable des exports produits par l'application (décision Q-23 du propriétaire, LIV-20261006-1450-L ; FMT-4) :
 * un document **autonome** (aucune ressource extérieure, aucun script, styles en ligne), destiné à l'impression en PDF
 * par `webContents.printToPDF` d'Electron dans le processus principal (port à définir par la coordination, demande
 * L-17). Fonction pure : aucune lecture de fichier, aucun réseau ; le contenu vient des tables déjà calculées par le
 * produit (vue de la méthode, planning lu par la lecture de R).
 *
 * Sûreté : tout texte est échappé (`escapeXml` : `& < > "`, caractères interdits retirés) ; politique de contenu en tête
 * (`PRINT_CSP` : rien de chargé, aucun script) ; bornes de taille (refus expliqué au-delà). Rien ne vient d'un fichier
 * HTML de la personne : seules des cellules de texte entrent ici.
 */
import { PosError } from '../contracts/errors';
import type { MspdiProject } from '../imports/mspdi';
import { escapeXml } from './xml';
import { LABEL_COLORS, type LabelColorKey } from '../domain/labels';
import { TINTS, type LegendLine, type RowTints } from './tints';
import { FIT_STYLE, fitCell, fitTable, fitText, PLAIN_FIT, PRINT_WIDTH, tableTag } from './print-fit';
// SCHEMAS (ajout) : la figure d'un schéma est dessinée ici, par l'écrivain du noyau, depuis un modèle revalidé.
import { checkDiagram, diagramSvg, outlineEntries, type AnyDiagramModel, type DiagramSvg } from '../diagrams';
import { diagramTiles, SHEET_ROOM } from './diagram-sheets';
// BAO-16 (E5, ajout) : la figure d'un graphique est dessinée par l'écrivain du noyau, depuis un modèle revalidé.
import { uncitedSpans } from './citations';
import { liveAsBlocks, livePrintChart } from './live-flat';
import { chartSvg, chartTable, checkChartModel, type ChartModel } from './chart-svg';
// D-288 (Doc-A, ajout) : impression d'une version rédigée depuis ses blocs.
import { NATIVE_DEPTH_MAX, type NativeAlign, type NativeBlock, type NativeLevel, type NativePictures, type NativeSpan } from '../contracts/api/documents-native';
import { alignCss, blockMark, imageText, linkedSpans, listNumbers, paintCss, spanFormats } from './native-spans';
// D-608 (ajout) : image d'une page, écrite en `data:` par la règle unique des exports.
import { pictureUrl } from './open-formats';
// D-288 (Doc-I, ajout) : échappement des chaînes CSS des boîtes de marge, règle unique déjà utilisée par l'impression du planning.
import { cssString } from './timeline-print';
// Relance 2 (R2) : bornes et poids des en-têtes et pieds, une seule constante et une seule règle (lecture et impression).
import { RUNNING_LIMITS, runningTextWeight } from './wordml';

/** Tableau imprimé : en-têtes et lignes de texte. */
export interface PrintTable {
  heading?: string;
  columns: string[];
  rows: string[][];
  /** Rangs des colonnes non imprimées, faute de place et de contenu ; le classeur les garde. */
  skip?: number[];
  /** Couleur de chaque ligne (D-1168) ; absent : document inchangé à l'octet. */
  tints?: readonly (LabelColorKey | undefined)[];
  /** Ligne des totaux, sous le tableau. */
  foot?: string[];
}

/** Document imprimable : titre, sous-titre, tables, mention de production (texte déjà formé par l'appelant). */
export interface PrintDocument {
  title: string;
  /** D-608 (ajout) : alignement du titre d'une page ; absent : à gauche. */
  titleAlign?: NativeAlign;
  /** D-608 (ajout) : images citées par les blocs `image` du corps. */
  pictures?: NativePictures;
  subtitle?: string;
  /** Ce que veut dire chaque couleur des lignes (D-1168), au-dessus des tableaux. */
  legend?: readonly LegendLine[];
  tables: PrintTable[];
  /** Par exemple « Produit par Project OS le 6 octobre 2026 à 14:52 ». */
  footer: string;
  orientation?: 'portrait' | 'landscape';
  /** Feuille (D-1423) ; absent : A4. */
  paper?: 'A3';
  /**
   * SCHEMAS (ajout) : figures placées après les tables. Chaque figure est un **modèle de schéma** (`AnyDiagramModel` : carte
   * d'idées, procédure ou, TABLEAU-BLANC TB-3, tableau blanc), jamais
   * du SVG : `printHtml` revalide le modèle (une marque de type disparaît à l'exécution) et appelle lui-même l'écrivain SVG
   * du noyau ; le plan textuel du schéma suit la figure (impression accessible). Absent ou vide : document inchangé à l'octet.
   */
  figures?: PrintFigure[];
  /**
   * D-288 (Doc-A, ajout) : corps d'un document rédigé (intertitres, paragraphes, champs « libellé : valeur », tableaux), imprimé
   * dans l'ordre après le sous-titre et avant `tables`. Absent ou vide : document inchangé à l'octet.
   */
  body?: PrintBodyBlock[];
  /**
   * D-288 (Doc-I, ajout) : en-tête et pied de page répétés sur **chaque page** (boîtes de marge `@page` de la feuille d'impression),
   * une ligne par entrée ; numéro de page et nombre de pages par les compteurs du moteur d'impression. Absent ou vide : document
   * inchangé à l'octet.
   */
  running?: { header?: PrintRunningLine[]; footer?: PrintRunningLine[] };
}

/** D-288 (Doc-I, ajout) : morceau d'une ligne d'en-tête ou de pied imprimée. */
export type PrintRunningPiece = { kind: 'text'; text: string } | { kind: 'page' } | { kind: 'pages' };
export type PrintRunningLine = PrintRunningPiece[];

/**
 * D-288 (Doc-I, ajout) : bornes d'un en-tête ou d'un pied imprimé (choix réversibles), égales à celles de la lecture (`RUNNING_LIMITS`
 * de `wordml.ts`) ; au-delà, refus expliqué. Relance 1 (R2) : 200 caractères par ligne, borne de `cssString` (qui couperait sinon en
 * silence) ; 5 lignes, qui tiennent dans la marge (mesuré au PDF réel).
 */
export const PRINT_RUNNING_LIMITS = RUNNING_LIMITS;

const runningRefusal = (why: string) => new PosError('VALIDATION', `Impression impossible : en-tête ou pied de page ${why}. Rien n’a été imprimé.`);

/**
 * Valeur `content` d'une boîte de marge : lignes séparées par un saut de ligne CSS, compteurs de page, et nombre de lignes à l'impression
 * (une ligne repliée compte pour plusieurs : environ 100 caractères par ligne en 8 points, mesuré au PDF réel). Forme vérifiée ici.
 */
function runningContent(lines: unknown): { content: string; rows: number } | null {
  if (lines === undefined) return null;
  if (!Array.isArray(lines)) throw runningRefusal('mal formé');
  if (lines.length > PRINT_RUNNING_LIMITS.lines) throw runningRefusal(`de plus de ${PRINT_RUNNING_LIMITS.lines} lignes`);
  const out: string[] = [];
  let rows = 0;
  for (const line of lines) {
    if (!Array.isArray(line)) throw runningRefusal('mal formé');
    const parts: string[] = [];
    let chars = 0;
    for (const piece of line as unknown[]) {
      const kind = typeof piece === 'object' && piece !== null ? (piece as { kind?: unknown }).kind : undefined;
      if (kind === 'page') parts.push('counter(page)');
      else if (kind === 'pages') parts.push('counter(pages)');
      else if (kind === 'text' && typeof (piece as { text?: unknown }).text === 'string') {
        const text = (piece as { text: string }).text;
        // Relance 2 (R2, A1) : compté après l'expansion des tabulations (règle unique `runningTextWeight`), comme `cssString` coupe.
        const points = runningTextWeight(text);
        if (points > PRINT_RUNNING_LIMITS.chars) throw runningRefusal(`dont un morceau dépasse ${PRINT_RUNNING_LIMITS.chars} caractères`);
        chars += points;
        if (chars > PRINT_RUNNING_LIMITS.chars) throw runningRefusal(`dont une ligne dépasse ${PRINT_RUNNING_LIMITS.chars} caractères`);
        // Règle unique d'échappement des chaînes CSS (`cssString` de `timeline-print.ts`) ; tabulation en quatre espaces.
        parts.push(`"${cssString(text.replace(/\t/g, '    '))}"`);
      } else throw runningRefusal('mal formé (morceau inconnu)');
    }
    if (parts.length > 0) {
      out.push(parts.join(' '));
      rows += Math.max(1, Math.ceil(chars / 100));
    }
  }
  return out.length > 0 ? { content: out.join(' "\\A " '), rows } : null;
}

/** Règle `@page` des en-têtes et pieds répétés (marges agrandies pour leur faire place), ou vide si le document n'en a pas. */
function runningStyle(running: PrintDocument['running']): string {
  if (running === undefined) return '';
  if (typeof running !== 'object' || running === null) throw runningRefusal('mal formé');
  const header = runningContent(running.header);
  const footer = runningContent(running.footer);
  if (header === null && footer === null) return '';
  // Marge : de quoi loger toutes les lignes (3,6 mm par ligne de 8 points, plus 8 mm d'air), jamais moins qu'avant.
  const margin = (r: { rows: number } | null, base: number) => `${r === null ? 14 : Math.max(base, Math.ceil(8 + 3.6 * r.rows))}mm`;
  const box = (where: string, content: string) => ` @${where} { content: ${content}; white-space: pre-wrap; font-family: "Segoe UI", "Liberation Sans", Arial, sans-serif; font-size: 8pt; color: #333; }`;
  return `@page { margin-top: ${margin(header, 22)}; margin-bottom: ${margin(footer, 20)};${header !== null ? box('top-center', header.content) : ''}${footer !== null ? box('bottom-center', footer.content) : ''} }\n`;
}

/** Passage d'un paragraphe imprimé : texte, mis en forme ou non. */
export type PrintSpan = NativeSpan;

const PRINT_TAG = { strong: 'strong', em: 'em', u: 'u', s: 's' } as const;
const PRINT_BOX: Record<'quote' | 'callout' | 'code', string> = {
  quote: 'border-left: 2pt solid #a6a6a6; padding-left: 3mm; color: #444;',
  callout: 'border: 0.5pt solid #c7d2fe; background: #eef2ff; padding: 2mm 3mm;',
  code: 'font-family: Consolas, "Liberation Mono", monospace; font-size: 8.5pt; background: #f3f4f6; padding: 2mm 3mm;',
};

/** Passages échappés, mise en forme en liste blanche ; un lien s'imprime suivi de son adresse si son texte ne la dit pas. */
function printSpans(spans: readonly PrintSpan[], cell: (text: string) => string): string {
  return uncitedSpans(spans)
    .map((s) => {
      const text = String(s.text);
      const shown = s.kind === 'link' && s.href !== undefined && s.href !== text ? `${text} (${s.href.replace(/^mailto:/, '')})` : text;
      const marked = spanFormats(s).reduceRight((inner, f) => `<${PRINT_TAG[f]}>${inner}</${PRINT_TAG[f]}>`, cell(shown));
      const paint = paintCss(s);
      return paint ? `<span style="${paint}">${marked}</span>` : marked;
    })
    .join('');
}

/** Image prise dans `PrintDocument.pictures` ; tailles en millimètres. */
export interface PrintPicture {
  picture: string;
  alt: string;
  width: number;
  height: number;
}
export type PrintPhoto = PrintPicture & { caption?: string };

/** Bloc du corps d'un document rédigé (D-288, Doc-A). */
export type PrintBodyBlock =
  | { kind: 'heading'; text: string; level?: NativeLevel; align?: NativeAlign }
  | { kind: 'paragraph'; spans: PrintSpan[]; label?: string; align?: NativeAlign }
  /** D-590 : paragraphe de liste (`mark` : puce, numéro ou case), citation, encadré ou code. */
  | { kind: 'item'; spans: PrintSpan[]; mark: string; depth: number; align?: NativeAlign }
  | { kind: 'box'; spans: PrintSpan[]; role: 'quote' | 'callout' | 'code'; align?: NativeAlign }
  /** D-608 : image de la page, prise dans `PrintDocument.pictures` ; tailles en millimètres. */
  | ({ kind: 'image'; align?: NativeAlign } & PrintPicture)
  /** D-1408 : photos côte à côte, sur une même ligne, chacune avec sa légende. */
  | { kind: 'photos'; photos: PrintPhoto[] }
  /** D-1408 : blocs gardés sur la même page (un titre et ses photos) ; `beside` : une photo à leur droite. */
  | { kind: 'keep'; blocks: PrintBodyBlock[]; beside?: PrintPhoto }
  | { kind: 'divider'; page: boolean }
  /** D-718 : graphique du projet, dessiné par le noyau. */
  | { kind: 'chart'; chart: ChartModel }
  /** `spans` : passages d'une case mise en forme, au même rang que dans `rows` (D-1493). */
  | { kind: 'table'; columns: string[]; rows: string[][]; spans?: (readonly PrintSpan[] | null)[][] };

/**
 * Figure imprimée : un schéma validé du produit (`model`) ou, BAO-16 (E5, ajout), un **graphique** (`kind: 'chart'`,
 * `chart` : modèle de graphique du noyau, `core/documents/chart-svg.ts`), avec son titre facultatif. Aucun autre champ
 * n'est admis ; jamais du SVG ni une image fournie.
 */
export type PrintFigure = PrintDiagramFigure | PrintChartFigure;
export interface PrintDiagramFigure {
  kind?: undefined;
  heading?: string;
  model: AnyDiagramModel;
  /** `false` : le dessin seul, sans le plan écrit qui le suit. */
  plan?: boolean;
  /** Le dessin en grand sur plusieurs pages, après une vue d'ensemble (D-1423). */
  several?: boolean;
}
export interface PrintChartFigure {
  kind: 'chart';
  heading?: string;
  chart: ChartModel;
}

/** Nombre maximal de figures par impression (choix réversible). */
export const PRINT_MAX_FIGURES = 20;

/**
 * Bornes du document (choix réversibles, R-42) : `maxRows` 20 000 lignes par impression (MC87-B-3 : au-delà, le moteur
 * d'impression de Chromium peut échouer ; 50 000 lignes échouent après 70 s), refus avant tout appel au port ;
 * `maxBytes` : 20 Mio (MC86-L-9, borne d'entrée du port).
 */
export const PRINT_HTML_LIMITS = { maxRows: 20_000, maxCells: 200_000, maxCellChars: 32_767, maxBytes: 20 * 1024 * 1024 };

/** Politique de contenu du document : rien n'est chargé, aucun script ; seuls les styles en ligne s'appliquent. */
export const PRINT_CSP = "default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src 'none'; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'";
/**
 * TABLEAU-BLANC TB-7 (ajout, passage CH-141) : politique du **seul** document dont une figure porte une image (tableau blanc
 * à images PNG ou JPEG). Copie de `PRINT_CSP` où seul `img-src 'none'` devient `img-src data:` : les images sont celles que
 * l'écrivain du noyau écrit en `data:` depuis un modèle revalidé ; rien d'autre n'est chargé, aucun script. Tout autre
 * document sort avec `PRINT_CSP`, à l'octet près comme avant.
 */
export const PRINT_CSP_IMAGES = "default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src data:; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'";

const STYLE = (orientation: 'portrait' | 'landscape', paper: 'A4' | 'A3') => `
@page { size: ${paper} ${orientation}; margin: 14mm 12mm; }
* { box-sizing: border-box; }
body { font-family: "Segoe UI", "Liberation Sans", Arial, sans-serif; font-size: 9.5pt; color: #111; margin: 0; overflow-wrap: break-word; }
h1 { font-size: 15pt; margin: 0 0 2mm; }
h2 { font-size: 11.5pt; margin: 6mm 0 2mm; break-after: avoid; }
p.sub { margin: 0 0 4mm; color: #444; }
table { width: 100%; border-collapse: collapse; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th, td { border: 0.5pt solid #999; padding: 1.2mm 1.6mm; text-align: left; vertical-align: top; white-space: pre-wrap; }
th { background: #e6e9ef; font-weight: 600; }
${FIT_STYLE}p.empty { color: #444; font-style: italic; }
footer { margin-top: 6mm; color: #555; font-size: 8pt; }
`;

/** Règles des lignes colorées et des totaux : écrites seulement pour un document qui en a. */
function lookStyle(doc: PrintDocument): string {
  const used = new Set([...(doc.legend ?? []).map((l) => l.color), ...doc.tables.flatMap((t) => t.tints ?? [])]);
  const tints = LABEL_COLORS.filter((c) => used.has(c.key)).map(({ key }) => `tr.tint-${key} td, li.tint-${key} { background: #${TINTS[key].fill}; }\ntr.tint-${key} td:first-child, li.tint-${key} { border-left: 2.5pt solid #${TINTS[key].line}; }\n`);
  const list = tints.length > 0 ? 'ul.tints { margin: 0 0 4mm; padding: 0; list-style: none; }\nul.tints li { margin: 0 0 1mm; padding: 0.6mm 2mm; }\n' : '';
  return `${list}${tints.join('')}${doc.tables.some((t) => t.foot) ? 'tr.totals td { border-top: 1.2pt solid #333; font-weight: 600; }\n' : ''}`;
}

/**
 * Grand schéma sur plusieurs pages A4 (D-1423) : la vue d'ensemble, où chaque page est numérotée, puis un morceau par page, à une taille qui
 * se lit. Les noms des acteurs sont rappelés à gauche.
 */
function severalPages(model: AnyDiagramModel, drawn: DiagramSvg, id: string): { whole: string; pages: string[] } | null {
  const { tiles, mm, over } = diagramTiles(model, drawn);
  if (tiles.length < 2) return null;
  const n = (v: number) => String(Math.round(v * 100) / 100);
  // Le dessin n'est écrit qu'une fois : chaque morceau montre le même, à un autre endroit.
  const inside = drawn.svg.slice(drawn.svg.indexOf('>') + 1, drawn.svg.lastIndexOf('</svg>'));
  // Numéro lisible sur la vue réduite.
  const size = Math.max(16, drawn.width / 45);
  const cuts = tiles
    .map((t, k) => {
      const x = t.x + (t.x > 0 ? over.w / 2 : 0);
      const y = t.y + (t.y > 0 ? over.h / 2 : 0);
      return `<rect x="${n(x)}" y="${n(y)}" width="${n(t.x + t.w - x)}" height="${n(t.y + t.h - y)}" fill="none" stroke="#8a5a00" stroke-width="${n(size / 10)}" stroke-dasharray="${n(size / 2)} ${n(size / 3)}"/><text x="${n(t.x + t.w - size)}" y="${n(t.y + t.h - size / 2)}" text-anchor="end" font-size="${n(size)}" font-weight="700" fill="#8a5a00" font-family="sans-serif">${k + 1}</text>`;
    })
    .join('');
  const piece = (x: number, y: number, w: number, h: number) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}" style="width: ${n(w * mm)}mm; height: ${n(h * mm)}mm; display: block;"><use href="#${id}"/></svg>`;
  return {
    whole: `${drawn.svg.slice(0, drawn.svg.indexOf('>') + 1)}<g id="${id}">${inside}</g>${cuts}</svg>`,
    pages: tiles.map(
      (t, k) =>
        `<div style="break-before: page; break-inside: avoid;"><p style="margin: 0 0 1mm; font-size: 8pt; color: #444;">Partie ${k + 1} sur ${tiles.length}</p><div style="display: flex;">${t.header > 0 ? piece(0, t.y, t.header, t.h) : ''}${piece(t.x, t.y, t.w, t.h)}</div></div>`,
    ),
  };
}

/** Document HTML autonome ; refus expliqué au-delà des bornes (cellules, taille d'une cellule, taille totale). */
export function printHtml(doc: PrintDocument): string {
  // D-288 (Doc-A) : les tableaux du corps comptent dans les mêmes bornes que les tables.
  const bodyTables = (doc.body ?? []).flatMap((b) => (b.kind === 'table' ? [b] : []));
  const rows = doc.tables.reduce((n, t) => n + t.rows.length, 0) + bodyTables.reduce((n, t) => n + t.rows.length, 0);
  if (rows > PRINT_HTML_LIMITS.maxRows) {
    throw new PosError(
      'VALIDATION',
      `Impression impossible : ${rows.toLocaleString('fr-FR')} lignes, au-delà de ${PRINT_HTML_LIMITS.maxRows.toLocaleString('fr-FR')} lignes par impression. Réduisez le contenu (recherche, filtre), puis recommencez.`,
      { rows, maxRows: PRINT_HTML_LIMITS.maxRows },
    );
  }
  const cells = [...doc.tables, ...bodyTables].reduce((n, t) => n + (t.rows.length + 1) * Math.max(t.columns.length, 1), 0);
  if (cells > PRINT_HTML_LIMITS.maxCells) {
    throw new PosError('VALIDATION', `Impression impossible : ${cells.toLocaleString('fr-FR')} cellules, au-delà de ${PRINT_HTML_LIMITS.maxCells.toLocaleString('fr-FR')}. Réduisez le contenu, puis recommencez.`, { cells, maxCells: PRINT_HTML_LIMITS.maxCells });
  }
  const checked = (text: string) => {
    if (text.length > PRINT_HTML_LIMITS.maxCellChars) {
      throw new PosError('VALIDATION', `Impression impossible : une cellule dépasse ${PRINT_HTML_LIMITS.maxCellChars.toLocaleString('fr-FR')} caractères.`, { maxCellChars: PRINT_HTML_LIMITS.maxCellChars });
    }
    return text;
  };
  const cell = (text: string) => escapeXml(checked(text));
  // Document construit par morceaux avec un compteur d'octets cumulé (MC86-L-2) : refus nommé dès que la borne est
  // dépassée, avant toute chaîne géante (jamais une `RangeError` du moteur JavaScript).
  const parts: string[] = [];
  const encoder = new TextEncoder();
  let bytes = 0;
  const push = (part: string) => {
    bytes += encoder.encode(part).length;
    if (bytes > PRINT_HTML_LIMITS.maxBytes) {
      throw new PosError('VALIDATION', `Impression impossible : le document dépasse ${Math.round(PRINT_HTML_LIMITS.maxBytes / 1024 / 1024)} Mio. Réduisez le contenu, puis recommencez.`, { maxBytes: PRINT_HTML_LIMITS.maxBytes });
    }
    parts.push(part);
  };
  // Orientation en liste blanche à l'exécution (MC86-L-4) : une valeur hors type n'entre jamais dans la feuille de style.
  const orientation = doc.orientation === 'portrait' ? 'portrait' : 'landscape';
  /* Écrit cellule par cellule (MC88-L-1) : une table large dépasse la borne au fil des cellules, jamais par une ligne entière. */
  const pushTable = (columns: readonly string[], rows: readonly (readonly string[])[], style = '', look: Pick<PrintTable, 'tints' | 'foot'> & { spans?: readonly (readonly (readonly PrintSpan[] | null)[])[] | undefined } = {}) => {
    // Un tableau trop gros est refusé plus bas : inutile de le mesurer avant.
    const chars = rows.reduce((n, r) => r.reduce((m, c) => m + c.length, n), 0);
    const fit = chars > PRINT_HTML_LIMITS.maxBytes ? PLAIN_FIT : fitTable(columns, look.foot ? [...rows, look.foot] : rows, PRINT_WIDTH[orientation]);
    push(`${tableTag(fit, style)}<thead><tr>`);
    for (const c of columns) push(fitCell('th', checked(c), fit));
    push('</tr></thead><tbody>');
    const line = (r: readonly string[], open: string, spans?: readonly (readonly PrintSpan[] | null)[]) => {
      push(open);
      for (let i = 0; i < columns.length; i++) push(spans?.[i] ? `<td>${printSpans(spans[i]!, (t) => fitText(checked(t), fit))}</td>` : fitCell('td', checked(r[i] ?? ''), fit));
      push('</tr>');
    };
    rows.forEach((r, i) => line(r, look.tints?.[i] ? `<tr class="tint-${look.tints[i]}">` : '<tr>', look.spans?.[i]));
    // Dans le corps, pas dans un pied de tableau : le navigateur répéterait ce pied à chaque page.
    if (look.foot) line(look.foot, '<tr class="totals">');
    push('</tbody></table>');
  };
  push(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">`);
  // TB-7 : rang du morceau de la politique, remplacé avant le pied si une figure porte une image.
  const cspPart = parts.length;
  let figureWithImage = false;
  push(`<meta http-equiv="Content-Security-Policy" content="${escapeXml(PRINT_CSP)}">`);
  // D-288 (Doc-I, ajout) : en-tête et pied répétés par page, après la règle `@page` de base (même spécificité : elle la complète).
  push(`<title>${cell(doc.title)}</title><style>${STYLE(orientation, doc.paper === 'A3' ? 'A3' : 'A4')}${lookStyle(doc)}${runningStyle(doc.running)}</style></head>`);
  push(`<body><h1${doc.titleAlign ? ` style="${alignCss(doc.titleAlign)}"` : ''}>${cell(doc.title)}</h1>${doc.subtitle ? `<p class="sub">${cell(doc.subtitle)}</p>` : ''}`);
  if (doc.legend?.length) push(`<ul class="tints">${doc.legend.map((l) => `<li class="tint-${l.color}">${cell(l.text)}</li>`).join('')}</ul>`);
  // D-288 (Doc-A, ajout) : corps rédigé, dans l'ordre ; tout texte échappé, mise en forme en liste blanche.
  if (doc.body !== undefined && !Array.isArray(doc.body)) throw new PosError('VALIDATION', 'Impression impossible : le corps du document est une liste de blocs. Rien n’a été imprimé.');
  const placed = (b: { align?: NativeAlign }) => (b.align ? ` ${alignCss(b.align)};` : '');
  const pictureTag = (b: PrintPicture): string => {
    const url = pictureUrl(doc.pictures, b.picture);
    const [width, height] = [Number(b.width), Number(b.height)];
    if (url) figureWithImage = true;
    return url ? `<img src="${url}" alt="${cell(String(b.alt))}" style="width: ${width}mm; aspect-ratio: ${width} / ${height}; max-width: 100%;">` : cell(imageText(String(b.alt)));
  };
  const photoTag = (b: PrintPhoto): string => `<figure style="flex: none; width: ${Number(b.width)}mm; margin: 0;">${pictureTag(b)}${b.caption ? `<figcaption style="font-size: 8pt;">${cell(String(b.caption))}</figcaption>` : ''}</figure>`;
  const pushBlock = (b: PrintBodyBlock): void => {
    if (b.kind === 'heading') push(b.level === undefined || b.level === 1 ? `<h2${b.align ? ` style="${alignCss(b.align)}"` : ''}>${cell(String(b.text))}</h2>` : `<h${b.level + 1} style="font-size: ${b.level === 2 ? '10.5' : '9.5'}pt; margin: 4mm 0 1.5mm; break-after: avoid;${placed(b)}">${cell(String(b.text))}</h${b.level + 1}>`);
    else if (b.kind === 'paragraph') push(`<p style="margin: 0 0 2mm; white-space: pre-wrap;${placed(b)}">${b.label !== undefined ? `<strong>${cell(String(b.label))} :</strong> ` : ''}${printSpans(b.spans, cell)}</p>`);
    else if (b.kind === 'item') push(`<p style="margin: 0 0 1mm ${Math.min(b.depth, NATIVE_DEPTH_MAX) * 6 + 6}mm; text-indent: -5mm; white-space: pre-wrap;${placed(b)}"><span style="display: inline-block; min-width: 5mm; text-indent: 0;">${cell(String(b.mark))}</span>${printSpans(b.spans, cell)}</p>`);
    else if (b.kind === 'box') push(`<p style="margin: 0 0 2mm; white-space: pre-wrap; ${PRINT_BOX[b.role]}${placed(b)}">${printSpans(b.spans, cell)}</p>`);
    else if (b.kind === 'image') {
      push(`<p style="margin: 0 0 2mm; break-inside: avoid;${placed(b)}">${pictureTag(b)}</p>`);
    } else if (b.kind === 'photos') {
      push(`<div style="display: flex; gap: 3mm; margin: 0 0 3mm; break-inside: avoid;">${b.photos.map(photoTag).join('')}</div>`);
    } else if (b.kind === 'keep') {
      push(`<div style="break-inside: avoid;${b.beside ? ' display: flex; gap: 4mm; margin: 0 0 3mm;' : ''}">${b.beside ? '<div style="flex: 1; min-width: 0;">' : ''}`);
      b.blocks.forEach(pushBlock);
      push(b.beside ? `</div>${photoTag(b.beside)}</div>` : '</div>');
    } else if (b.kind === 'chart') {
      push(`<div style="break-inside: avoid; margin: 0 0 2mm;">${chartSvg(b.chart).svg.replace('<svg ', '<svg style="max-width: 100%; height: auto;" ')}</div>`);
    } else if (b.kind === 'divider') {
      push(b.page ? '<div style="break-after: page;"></div>' : '<hr style="border: 0; border-top: 0.5pt solid #999; margin: 3mm 0;">');
    } else if (b.kind === 'table') {
      pushTable(b.columns.map(String), b.rows.map((r) => r.map((c) => String(c ?? ''))), 'margin: 0 0 3mm;', { spans: b.spans });
    } else throw new PosError('VALIDATION', 'Impression impossible : bloc de corps inconnu. Rien n’a été imprimé.');
  };
  (doc.body ?? []).forEach(pushBlock);
  for (const t of doc.tables) {
    if (t.heading) push(`<h2>${cell(t.heading)}</h2>`);
    if (t.rows.length === 0) {
      push('<p class="empty">Aucune ligne.</p>');
      continue;
    }
    const kept = t.columns.flatMap((_, i) => (t.skip?.includes(i) ? [] : [i]));
    pushTable(kept.map((i) => t.columns[i]!), t.skip ? t.rows.map((r) => kept.map((i) => r[i] ?? '')) : t.rows, '', { ...(t.tints ? { tints: t.tints } : {}), ...(t.foot ? { foot: kept.map((i) => t.foot![i] ?? '') } : {}) });
  }
  // SCHEMAS (ajout) : figures après les tables. Rien n'est écrit pour un document sans figure.
  // Un `figures` qui n'est pas un tableau est refusé, jamais ignoré (l'appelant croirait sa figure imprimée).
  if (doc.figures !== undefined && !Array.isArray(doc.figures)) {
    throw new PosError('VALIDATION', 'Impression impossible : les figures sont une liste de modèles de schéma. Rien n’a été imprimé.');
  }
  if (doc.figures !== undefined && doc.figures.length > 0) {
    if (doc.figures.length > PRINT_MAX_FIGURES) {
      throw new PosError('VALIDATION', `Impression impossible : plus de ${PRINT_MAX_FIGURES} figures. Réduisez le contenu, puis recommencez.`, { maxFigures: PRINT_MAX_FIGURES });
    }
    // Hauteur au plus : le dessin tient sur la première page, sous le titre (SD-16).
    const figureHeight = doc.orientation === 'portrait' ? 215 : SHEET_ROOM[doc.paper === 'A3' ? 'a3' : 'a4'].h;
    for (const [rank, figure] of doc.figures.entries()) {
      // BAO-16 (E5, ajout) : figure « graphique » — modèle revalidé ici, SVG du noyau en ligne, puis tableau équivalent.
      if (typeof figure === 'object' && figure !== null && figure.kind === 'chart') {
        const extra = Object.keys(figure).filter((k) => k !== 'kind' && k !== 'heading' && k !== 'chart');
        if (extra.length > 0) throw new PosError('VALIDATION', `Figure : champ inconnu « ${extra.join(' », « ')} » (un graphique est un modèle de graphique, jamais une image fournie).`);
        const chart = checkChartModel(figure.chart);
        if (figure.heading !== undefined) push(`<h2>${cell(String(figure.heading))}</h2>`);
        const drawn = chartSvg(chart, { title: figure.heading !== undefined ? String(figure.heading) : chart.title });
        push(`<div style="break-inside: avoid; margin: 2mm 0 4mm; text-align: center;">${drawn.svg.replace('<svg ', '<svg style="max-width: 100%; height: auto;" ')}</div>`);
        const equivalent = chartTable(chart);
        pushTable(equivalent.columns, equivalent.rows);
        continue;
      }
      const unknown = typeof figure === 'object' && figure !== null ? Object.keys(figure).filter((k) => k !== 'heading' && k !== 'model' && k !== 'plan' && k !== 'several') : [''];
      if (unknown.length > 0) throw new PosError('VALIDATION', `Figure : champ inconnu « ${unknown.join(' », « ')} » (une figure est un modèle de schéma, jamais une image fournie).`);
      // Le modèle est revalidé ici, quel que soit l'appelant ; le SVG vient du noyau et de lui seul.
      const model = checkDiagram(figure.model);
      if (model.kind === 'whiteboard' && (model.images?.length ?? 0) > 0) figureWithImage = true;
      if (figure.heading !== undefined) push(`<h2>${cell(String(figure.heading))}</h2>`);
      const drawn = diagramSvg(model, figure.heading !== undefined ? { title: String(figure.heading) } : {});
      const pages = figure.several === true ? severalPages(model, drawn, `dessin-${rank}`) : null;
      push(`<div style="break-inside: avoid; margin: 2mm 0 4mm; text-align: center;">${(pages?.whole ?? drawn.svg).replace('<svg ', `<svg style="max-width: 100%; max-height: ${figureHeight}mm; height: auto;" `)}</div>`);
      for (const page of pages?.pages ?? []) push(page);
      if (figure.plan === false) continue;
      for (const entry of outlineEntries(model)) {
        push(`<p style="margin: 0 0 1mm ${Math.min(entry.depth, 40) * 5}mm;">${cell(entry.text)}</p>`);
      }
    }
  }
  // TB-7 : le document porte une image (écrite par le noyau, en `data:`) ; sa politique, et elle seule, l'admet.
  if (figureWithImage) parts[cspPart] = `<meta http-equiv="Content-Security-Policy" content="${escapeXml(PRINT_CSP_IMAGES)}">`;
  push(`<footer>${cell(doc.footer)}</footer></body></html>`);
  return parts.join('');
}

/** Vue de la méthode : tableau tel qu'exporté (en-têtes et cellules de `viewTable`, la règle unique du noyau). */
export function viewPrintDocument(projectName: string, viewLabel: string, columns: string[], rows: string[][], footer: string, look: { tints?: RowTints | null; foot?: string[] | null } = {}): PrintDocument {
  return { title: viewLabel, subtitle: projectName, ...(look.tints ? { legend: look.tints.legend } : {}), tables: [{ columns, rows, ...(look.tints ? { tints: look.tints.tints } : {}), ...(look.foot ? { foot: look.foot } : {}) }], footer, orientation: 'landscape' };
}

const hours = (h: number | null) => (h === null ? '' : `${Number.isInteger(h) ? h : h.toFixed(1).replace('.', ',')} h`);

/**
 * Planning lu par la lecture unique de R (`parseMspdi`, ou `planningFromMpx` pour un MPX) : tâches (retrait selon le
 * niveau du plan, dates, durée, avancement, ressources, prédécesseurs par leur numéro) et ressources.
 */
export function planningPrintDocument(p: Pick<MspdiProject, 'name' | 'title' | 'tasks' | 'resources'>, footer: string): PrintDocument {
  const idOf = new Map(p.tasks.map((t) => [t.uid, t.id || t.uid]));
  const tasks = p.tasks.map((t) => [
    t.id || t.uid,
    `${'  '.repeat(Math.max(0, (t.outlineLevel ?? 1) - 1))}${t.name}${t.milestone ? ' (jalon)' : ''}`,
    t.start ?? '',
    t.finish ?? '',
    hours(t.durationHours),
    t.percentComplete === null ? '' : `${t.percentComplete} %`,
    t.resourceNames.join(', '),
    t.predecessors.map((x) => `${idOf.get(x.uid) ?? x.uid}${x.type === 'FS' ? '' : ` ${x.type}`}`).join(', '),
  ]);
  const resources = p.resources.map((r) => [r.name, r.group, r.email]);
  return {
    title: p.title || p.name || 'Planning',
    tables: [
      { heading: 'Tâches', columns: ['N°', 'Tâche', 'Début', 'Fin', 'Durée', 'Avancement', 'Ressources', 'Prédécesseurs'], rows: tasks },
      { heading: 'Ressources', columns: ['Nom', 'Groupe', 'Courriel'], rows: resources },
    ],
    footer,
    orientation: 'landscape',
  };
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Mention de production : « Produit par Project OS le 6 octobre 2026 à 17:10 » (heure locale du poste). */
export function printedBy(at: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `Produit par Project OS le ${at.getDate()} ${MONTHS[at.getMonth()]} ${at.getFullYear()} à ${two(at.getHours())}:${two(at.getMinutes())}`;
}

/**
 * D-288 (Doc-A, ajout) : document imprimable d'une version rédigée, depuis ses blocs (`documents.readNative`). Le premier bloc,
 * s'il est un titre, devient le titre imprimé ; sinon le titre du document. Un bloc verrouillé n'est jamais imprimé ici (l'appelant
 * refuse l'impression avant). Portrait, comme le document Word.
 */
export function nativePrintDocument(documentTitle: string, blocks: readonly NativeBlock[], footer: string, running?: PrintDocument['running'], pictures?: NativePictures): PrintDocument {
  const first = blocks[0];
  const title = first?.kind === 'title' && first.text.trim() ? first.text : documentTitle;
  const rest: NativeBlock[] = [];
  /** Graphique à dessiner devant le tableau de ses valeurs. */
  const drawn = new Map<NativeBlock, ChartModel>();
  for (const b of first?.kind === 'title' ? blocks.slice(1) : blocks) {
    if (b.kind !== 'live') {
      rest.push(b);
      continue;
    }
    const plain = liveAsBlocks(b.data);
    const chart = b.data.body.kind === 'chart' ? livePrintChart(b.data.title, b.data.body.chart) : null;
    const values = plain.find((x) => x.kind === 'table');
    if (chart && values) drawn.set(values, chart);
    rest.push(...plain);
  }
  const body: PrintBodyBlock[] = [];
  const numbers = listNumbers(rest);
  for (const [i, b] of rest.entries()) {
    const spans = b.kind !== 'text' ? [] : b.spans.length ? (linkedSpans(b.text, b.links) ?? b.spans) : [{ kind: 'text' as const, text: b.text }];
    const mark = blockMark(b, numbers[i]!);
    const align = 'align' in b && b.align ? { align: b.align } : {};
    if (b.kind === 'title' || b.kind === 'heading') body.push({ kind: 'heading', text: b.text, ...(b.kind === 'heading' && b.level ? { level: b.level } : {}), ...align });
    else if (b.kind === 'image') body.push({ kind: 'image', picture: b.picture, alt: b.alt, width: b.width, height: b.height, ...align });
    else if (b.kind === 'field') body.push({ kind: 'paragraph', label: b.label, spans: linkedSpans(b.text, b.links) ?? [{ kind: 'text', text: b.text }] });
    else if (b.kind === 'divider') body.push({ kind: 'divider', page: !!b.page });
    else if (b.kind === 'text' && mark !== null) body.push({ kind: 'item', spans, mark, depth: b.depth ?? 0, ...align });
    else if (b.kind === 'text' && (b.role === 'quote' || b.role === 'callout' || b.role === 'code')) body.push({ kind: 'box', spans, role: b.role, ...align });
    else if (b.kind === 'text') body.push({ kind: 'paragraph', spans, ...align });
    else if (b.kind === 'table') body.push(...(drawn.has(b) ? [{ kind: 'chart' as const, chart: drawn.get(b)! }] : []), { kind: 'table', columns: b.columns, rows: b.rows.map((r) => r.cells), ...(b.rows.some((r) => r.links.flat().some((l) => l.spans)) ? { spans: b.rows.map((r) => r.cells.map((c, n) => linkedSpans(c, r.links[n] ?? []))) } : {}) });
    else throw new PosError('UNSUPPORTED', 'Impression impossible : un passage verrouillé ne s’imprime pas sans convertisseur.');
  }
  // D-288 (Doc-I, ajout) : en-tête et pied du document Word, répétés sur chaque page ; absents : document inchangé.
  const repeated = running && ((running.header?.length ?? 0) > 0 || (running.footer?.length ?? 0) > 0) ? { running } : {};
  return { title, ...(first?.kind === 'title' && first.align ? { titleAlign: first.align } : {}), ...(pictures ? { pictures } : {}), tables: [], body, footer, orientation: 'portrait', ...repeated };
}

/**
 * D-288 (Doc-I, relance 2, R3) — règle unique de refus du PDF natif d'une version Word, employée par le service (`nativeExport`) et par
 * l'écran (refus dit d'avance) : un passage verrouillé (il ne serait pas imprimé fidèlement), puis une révision non acceptée dans
 * l'en-tête ou le pied de page (l'état accepté serait imprimé). `why` complète « la version N … » ; `null` : rien n'empêche l'impression.
 */
const STYLED_REASON = 'mise en forme de Word';
export type NativePdfObstacle = { kind: 'locked'; reason: string; why: string } | { kind: 'running-revision'; why: string };
export function nativePdfObstacle(blocks: readonly NativeBlock[], runningRevised: boolean): NativePdfObstacle | null {
  const locked = blocks.find((b): b is Extract<NativeBlock, { kind: 'locked' }> => b.kind === 'locked');
  if (locked) return { kind: 'locked', reason: locked.reason, why: `contient un passage que Project OS n’imprime pas fidèlement (${locked.reason})` };
  // D-590 : mise en forme de Word gardée dans le fichier, que l'impression de Project OS ne sait pas rendre.
  if (blocks.some((b) => 'styled' in b && b.styled)) return { kind: 'locked', reason: STYLED_REASON, why: `contient un passage que Project OS n’imprime pas fidèlement (${STYLED_REASON})` };
  if (runningRevised) return { kind: 'running-revision', why: 'porte une révision non acceptée dans son en-tête ou son pied de page, que Project OS n’imprime pas fidèlement' };
  return null;
}
