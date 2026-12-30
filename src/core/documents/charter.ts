/**
 * Charte de l'Espace de travail (D-690 à D-692) : ce qu'elle change dans une page Word, une présentation, un classeur et un document
 * imprimé. Logique pure ; la charte et son logo viennent de l'appelant.
 */
import type { Binding } from '../contracts/api/documents-sources';
import { CHARTER_CODE, CHARTER_DATE, CHARTER_PROJECT, type Charter, type CharterZone } from '../contracts/api/documents-charter';
import { RUNNING_PAGE, RUNNING_PAGES, type RunningZone, type TemplateDesign, type TemplateRunningEdit } from '../contracts/api/documents-template-editor';
import type { DeckLook, DeckPicture } from '../presentations/deck-build';
import { CHARTER_STYLES } from './charter-styles';
import { inkOn } from './ink';
import { PRINT_CSP, PRINT_CSP_IMAGES } from './print-html';
import { insertScalar, type DataChoice } from './template-slots';
import { cssString } from './timeline-print';
import { attr, el, elements, escapeXml, firstElement, parseXml, rootElement, serializeXml, type XmlElement } from './xml';

export const DEFAULT_CHARTER: Charter = {
  accent: '2B5797',
  second: '404B5A',
  titleFont: 'Calibri',
  textFont: 'Calibri',
  header: { left: '', center: '', right: CHARTER_PROJECT },
  footer: { left: '', center: '', right: `Page ${RUNNING_PAGE} sur ${RUNNING_PAGES}` },
  logoIn: 'header',
  logoAlt: '',
  skipFirst: false,
};

/** Trois points de départ, pour qui n'a pas encore de charte. */
export const CHARTER_STARTERS: readonly { key: string; label: string; charter: Charter }[] = [
  { key: 'sobre', label: 'Sobre', charter: DEFAULT_CHARTER },
  { key: 'classique', label: 'Classique', charter: { ...DEFAULT_CHARTER, accent: '1F3A5F', second: '7A4B12', titleFont: 'Georgia', textFont: 'Cambria' } },
  { key: 'affirme', label: 'Affirmé', charter: { ...DEFAULT_CHARTER, accent: '0F6A73', second: 'A33B12', titleFont: 'Trebuchet MS', textFont: 'Segoe UI' } },
];

/** Polices proposées : présentes sur un poste Windows avec Office. Une autre s'écrit à la main. */
export const CHARTER_FONTS = ['Aptos', 'Arial', 'Calibri', 'Cambria', 'Garamond', 'Georgia', 'Segoe UI', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana'] as const;

const PLACES = ['left', 'center', 'right'] as const;
const written = (z: CharterZone) => PLACES.some((p) => z[p].trim() !== '');

/** Données d'un document que l'en-tête ou le pied peut citer. */
export interface CharterValues {
  project: string;
  code: string;
  date: string;
}
/** Texte de la charte pour ce document. Sans code, « ABC – Nom » ne garde pas un tiret seul au bord. */
export const charterText = (text: string, v: CharterValues): string =>
  text
    .replaceAll(CHARTER_PROJECT, () => v.project)
    .replaceAll(CHARTER_CODE, () => v.code)
    .replaceAll(CHARTER_DATE, () => v.date)
    .replace(/\s{2,}/g, ' ')
    .replace(/^\s*[-–—·|,]\s+|\s+[-–—·|,]\s*$/g, '')
    .trim();

/* ------------------------------------------------------------------ Modèles */

const DATA: Readonly<Record<string, DataChoice>> = {
  [CHARTER_PROJECT]: { source: 'project.name', label: 'Projet — Nom' },
  [CHARTER_CODE]: { source: 'project.code', label: 'Projet — Code' },
  [CHARTER_DATE]: { source: 'generation.date', label: 'Date de génération' },
};

/** Écrit les textes de la charte dans un modèle : chaque donnée y devient un emplacement relié. */
class SlotWriter {
  constructor(public bindings: Binding[], private readonly used: ReadonlySet<string>) {}
  text(t: string): string {
    return t.replace(new RegExp(Object.keys(DATA).join('|'), 'g'), (token) => {
      const made = insertScalar(this.bindings, this.used, DATA[token]!);
      this.bindings = made.bindings;
      return made.text;
    });
  }
}

/** En-tête et pied d'un modèle Word, avec leurs liaisons. `logo` : empreinte du logo ; `used` : emplacements déjà écrits dans la page. */
export function charterRunning(c: Charter, logo: string | null, bindings: readonly Binding[], used: ReadonlySet<string>): { running: TemplateRunningEdit; bindings: Binding[] } {
  const w = new SlotWriter([...bindings], used);
  const zone = (kind: 'header' | 'footer'): RunningZone | null => {
    const shown = logo !== null && c.logoIn === kind;
    if (!shown && !written(c[kind])) return null;
    return { left: w.text(c[kind].left), center: w.text(c[kind].center), right: w.text(c[kind].right), ...(shown ? { logo } : {}) };
  };
  const running = { header: zone('header'), footer: zone('footer'), skipFirst: c.skipFirst };
  return { running, bindings: w.bindings };
}

/** Pied d'une diapositive : les places du pied de page sur une ligne, sans le numéro, que chaque diapositive porte déjà. */
export function charterFooterLine(c: Charter): string {
  const numbered = new RegExp(`(?:[Pp]age\\s+)?${RUNNING_PAGE}(?:\\s*(?:sur|/)\\s*${RUNNING_PAGES})?|${RUNNING_PAGES}`, 'g');
  return PLACES.map((p) => c.footer[p].replace(numbered, '').trim()).filter(Boolean).join(' · ');
}

/** Composition d'un classeur ou d'une présentation, à la charte. Un classeur n'en prend que les couleurs et la police. */
export function charterDesign(d: TemplateDesign, c: Charter, logo: string | null, bindings: readonly Binding[], used: ReadonlySet<string>): { design: TemplateDesign; bindings: Binding[] } {
  const fonts = { title: c.titleFont, text: c.textFont };
  if (d.kind === 'xlsx') return { design: { ...d, accent: c.accent, fonts }, bindings: [...bindings] };
  const w = new SlotWriter([...bindings], used);
  const footer = w.text(charterFooterLine(c));
  const { logo: _logo, footer: _footer, ...rest } = d;
  return { design: { ...rest, accent: c.accent, second: c.second, fonts, ...(footer ? { footer } : {}), ...(logo === null ? {} : { logo: { id: logo, alt: c.logoAlt } }) }, bindings: w.bindings };
}

/** Aspect d'un diaporama écrit par l'application. */
export function charterLook(c: Charter, logo: Uint8Array | null, v: CharterValues): DeckLook {
  const footer = charterText(charterFooterLine(c), v);
  const picture: DeckPicture | undefined = logo ? { image: logo, alt: c.logoAlt || 'Logo' } : undefined;
  return { accent: c.accent, second: c.second, fonts: { title: c.titleFont, text: c.textFont }, ...(footer ? { footer } : {}), ...(picture ? { logo: picture } : {}) };
}

/** Styles que seul Project OS a écrits : Word ajoute les siens (`w:latentStyles`, « heading 1 »…) dès qu'il enregistre le fichier. */
export function stylesWrittenHere(styles: string): boolean {
  const root = rootElement(parseXml(styles));
  const names = new Set<string>(CHARTER_STYLES.map((x) => x.name.toLowerCase()));
  return !firstElement(root, 'w:latentStyles') && !elements(root, 'w:style').some((s) => names.has((attr(firstElement(s, 'w:name') ?? s, 'w:val') ?? '').toLowerCase()) && !CHARTER_STYLES.some((x) => x.id === attr(s, 'w:styleId')));
}

/**
 * Styles d'une page Word de Project OS, à la charte : police du texte dans les réglages du document, titres dans des styles que Word reconnaît.
 * Une couleur `null` ne s'écrit pas : le titre reprend celle du texte (D-1278).
 */
export function charterStylesXml(styles: string, c: Pick<Charter, 'titleFont' | 'textFont'> & Record<'accent' | 'second', string | null>): string {
  const doc = parseXml(styles);
  const root = rootElement(doc);
  root.children = root.children.filter((s) => s.type !== 'element' || s.name !== 'w:style' || !CHARTER_STYLES.some((x) => x.id === attr(s, 'w:styleId')));
  const fontOf = (name: string) => el('w:rFonts', Object.fromEntries(['ascii', 'hAnsi', 'eastAsia', 'cs'].map((k) => [`w:${k}`, name])));
  let at = firstElement(root, 'w:docDefaults');
  if (!at) root.children.unshift((at = el('w:docDefaults')));
  for (const name of ['w:rPrDefault', 'w:rPr']) {
    let next = firstElement(at, name);
    if (!next) at.children.unshift((next = el(name)));
    at = next;
  }
  at.children = [fontOf(c.textFont), ...at.children.filter((x) => x.type !== 'element' || x.name !== 'w:rFonts')];
  const usual = elements(root, 'w:style').find((s) => attr(s, 'w:type') === 'paragraph' && ['1', 'true', 'on'].includes(attr(s, 'w:default') ?? ''));
  const basedOn = usual && attr(usual, 'w:styleId');
  for (const s of CHARTER_STYLES) {
    const color = c[s.color];
    root.children.push(el('w:style', { 'w:type': 'paragraph', 'w:styleId': s.id }, [
      el('w:name', { 'w:val': s.name }),
      ...(basedOn ? [el('w:basedOn', { 'w:val': basedOn })] : []),
      el('w:qFormat'),
      el('w:rPr', {}, [fontOf(c.titleFont), ...(color ? [el('w:color', { 'w:val': color })] : [])]),
    ]));
  }
  return serializeXml(doc);
}

/** Couleurs et polices de la charte, ou celles de départ. */
export const charterAspect = (c: Charter | null | undefined): Pick<Charter, 'accent' | 'second' | 'titleFont' | 'textFont'> => {
  const { accent, second, titleFont, textFont } = c ?? DEFAULT_CHARTER;
  return { accent, second, titleFont, textFont };
};

/** Polices et couleurs qu'une page Word tient de ses réglages et des styles de la charte (D-755). */
export function stylesAspect(styles: string): { titleFont: string; textFont: string; accent: string | null; second: string | null } {
  const root = rootElement(parseXml(styles));
  const rPrIn = (e: XmlElement | undefined) => e && firstElement(e, 'w:rPr');
  const fontIn = (rPr: XmlElement | undefined) => (rPr && attr(firstElement(rPr, 'w:rFonts') ?? rPr, 'w:ascii')) || undefined;
  const usual = firstElement(root, 'w:docDefaults');
  const textFont = fontIn(rPrIn(usual && firstElement(usual, 'w:rPrDefault'))) ?? DEFAULT_CHARTER.textFont;
  const own = (color: 'accent' | 'second') => rPrIn(elements(root, 'w:style').find((s) => attr(s, 'w:styleId') === CHARTER_STYLES.find((x) => x.color === color)!.id));
  const colorIn = (rPr: XmlElement | undefined) => {
    const found = rPr && attr(firstElement(rPr, 'w:color') ?? rPr, 'w:val');
    return found && /^[\dA-F]{6}$/i.test(found) ? found.toUpperCase() : null;
  };
  return { textFont, titleFont: fontIn(own('accent')) ?? textFont, accent: colorIn(own('accent')), second: colorIn(own('second')) };
}

/* ------------------------------------------------------------------ Documents imprimés */

/** Polices pas plus larges que celle qui a servi à mesurer les tableaux (`print-fit.ts`) ; avec une autre, un tableau garde la police d'origine. */
const FITS_TABLES: ReadonlySet<string> = new Set(['Aptos', 'Arial', 'Calibri', 'Cambria', 'Garamond', 'Segoe UI', 'Tahoma', 'Times New Roman', 'Trebuchet MS']);
const FALLBACK = '"Segoe UI", "Liberation Sans", Arial, sans-serif';
/** Marges des pages qui portent un en-tête ou un pied, en millimètres. */
/** Marges d'une page à la charte, en millimètres. */
export const MARGIN = { side: 12, plain: 14, text: 20, logo: 27 } as const;

/** Vrai si la charte écrit quelque chose en haut ou en bas de chaque page imprimée. */
export const charterRuns = (c: Charter, logo: unknown): boolean => logo !== null || written(c.header) || written(c.footer);

/** Texte d'une boîte de marge : numéros de page compris. */
function boxContent(text: string, v: CharterValues): string {
  const parts = charterText(text, v).split(new RegExp(`(${RUNNING_PAGE}|${RUNNING_PAGES})`)).filter(Boolean);
  return parts.map((p) => (p === RUNNING_PAGE ? 'counter(page)' : p === RUNNING_PAGES ? 'counter(pages)' : `"${cssString(p)}"`)).join(' ') || '""';
}

function pageCss(c: Charter, logo: string | null, v: CharterValues): string {
  let css = '';
  let first = '';
  for (const [kind, side] of [['header', 'top'], ['footer', 'bottom']] as const) {
    const withLogo = logo !== null && c.logoIn === kind;
    if (!withLogo && !written(c[kind])) continue;
    css += ` margin-${side}: ${withLogo ? MARGIN.logo : MARGIN.text}mm;`;
    const type = `font: 8pt "${c.textFont}", ${FALLBACK}; color: #595959; white-space: pre-wrap;`;
    for (const p of PLACES) {
      const content = boxContent(c[kind][p], v);
      const image = p === 'left' && withLogo ? ` ${logoBox(logo)}${content === '""' ? '' : ' padding-left: 46mm;'}` : '';
      css += ` @${side}-${p} { content: ${content}; ${type}${image} }`;
      first += ` @${side}-${p} { content: none; }`;
    }
  }
  if (!css) return '';
  return `@page {${css} }\n${c.skipFirst ? `@page :first {${first} }\n` : ''}`;
}

export interface CharterPrintOptions {
  /** Faux : le document a déjà son en-tête et son pied (page Word). */
  running?: boolean;
}

/** Document de `printHtml` aux couleurs de la charte. `logo` : adresse `data:` d'une image déjà contrôlée. */
export function charteredHtml(html: string, c: Charter, logo: string | null, v: CharterValues, opts: CharterPrintOptions = {}): string {
  const heads = `font-family: "${c.titleFont}", ${FALLBACK};`;
  const running = opts.running !== false;
  // Dans une page Word imprimée, `h2` est un titre de niveau 1 : mêmes couleurs que `CHARTER_STYLES`.
  const [even, odd] = running ? [c.second, c.accent] : [c.accent, c.second];
  const css =
    `<style>body { font-family: "${c.textFont}", ${FALLBACK}; }\n${FITS_TABLES.has(c.textFont) ? '' : `table { font-family: ${FALLBACK}; }\n`}` +
    `h1 { ${heads} color: #${c.accent}; }\nh2, h4 { ${heads} color: #${even}; }\nh3 { ${heads} color: #${odd}; }\n` +
    (running ? `th { background: #${c.accent}; color: #${inkOn(c.accent)}; }\n${pageCss(c, logo, v)}` : '') +
    '</style>';
  // Remplacement par fonction : un nom contenant `$&` n'est pas lu comme un motif.
  const dressed = html.replace('</head>', () => `${css}</head>`);
  return running && logo !== null ? withImages(dressed) : dressed;
}
/** Le document porte une image écrite ici : sa politique, et elle seule, l'admet. */
const withImages = (html: string): string => html.replace(`content="${escapeXml(PRINT_CSP)}"`, () => `content="${escapeXml(PRINT_CSP_IMAGES)}"`);
const logoBox = (url: string): string => `background: url(${url}) no-repeat left center / auto 12mm; min-width: 45mm; height: 14mm; margin-top: 5mm;`;

/** Logo de l'en-tête ou du pied d'une page Word, à imprimer avec elle. */
export interface PageLogo {
  place: 'header' | 'footer';
  /** Adresse `data:`. */
  url: string;
  skipFirst: boolean;
}
/** Le logo d'une page Word, sur chaque page de son impression. */
export function withPageLogo(html: string, { place, url, skipFirst }: PageLogo): string {
  const side = place === 'header' ? 'top' : 'bottom';
  const css = `<style>@page { margin-${side}: ${MARGIN.logo}mm; @${side}-left { content: ""; ${logoBox(url)} } }\n${skipFirst ? `@page :first { @${side}-left { content: none; } }\n` : ''}</style>`;
  return withImages(html.replace('</head>', () => `${css}</head>`));
}

/** La charte en une phrase, pour le Journal et la page « À vérifier ». */
export function charterSummary(c: Charter): string {
  const zone = (name: string, z: CharterZone) => (written(z) ? [`${name} : ${PLACES.map((p) => z[p].trim()).filter(Boolean).join(' | ')}`] : []);
  return [`couleurs #${c.accent} et #${c.second}`, `titres en ${c.titleFont}, texte en ${c.textFont}`, ...zone('en-tête', c.header), ...zone('pied de page', c.footer), ...(c.skipFirst ? ['rien sur la première page'] : [])].join(' ; ');
}
