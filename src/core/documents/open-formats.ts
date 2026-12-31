/**
 * Page écrite dans un format ouvert (D-593) : Markdown, HTML, OpenDocument et texte, depuis les blocs lus par `documents.readNative`.
 * Le fichier se lit sans Project OS. Un passage que Project OS garde sans savoir le lire est remplacé par son texte ; `openFormatLosses`
 * dit chaque perte. Logique pure : aucun fichier, aucun réseau.
 */
import type { NativeAlign, NativeBlock, NativeDocument, NativeFormat, NativeLink, NativePictures, NativeSpan } from '../contracts/api/documents-native';
import { alignCss, blockMark, imageText, linkedSpans, listNumbers, paintCss, paintOf, oneLineText, spanFormats } from './native-spans';
import { uncitedSpans } from './citations';
import { flatLive } from './live-flat';
import { escapeXml, xmlLineText } from './xml';

export const OPEN_FORMATS = ['odt', 'html', 'md', 'txt'] as const;
export type OpenFormat = (typeof OPEN_FORMATS)[number];
export const OPEN_FORMAT_LABELS: Readonly<Record<OpenFormat, string>> = {
  odt: 'OpenDocument (.odt)',
  html: 'Page web (.html)',
  md: 'Markdown (.md)',
  txt: 'Texte simple (.txt)',
};
export const isOpenFormat = (format: string): format is OpenFormat => (OPEN_FORMATS as readonly string[]).includes(format);

type TextBlock = Extract<NativeBlock, { kind: 'text' }>;
type Locked = Extract<NativeBlock, { kind: 'locked' }>;
type Heading = Extract<NativeBlock, { kind: 'title' | 'heading' }>;
const isHeading = (b: NativeBlock): b is Heading => b.kind === 'title' || b.kind === 'heading';

const linksIn = (b: NativeBlock): readonly NativeLink[] => (b.kind === 'table' ? b.rows.flatMap((r) => r.links.flat()) : 'links' in b ? b.links : []);

/** Ce que l'export laisse de côté, en phrases ; vide : rien n'est perdu. */
export function openFormatLosses(doc: Pick<NativeDocument, 'blocks' | 'comments' | 'revisions' | 'header' | 'footer'>, format: OpenFormat): string[] {
  const locked = doc.blocks.filter((b) => b.kind === 'locked').length;
  const plain = format === 'md' || format === 'txt';
  const styled = doc.blocks.some((b) => 'styled' in b && b.styled);
  return [
    ...(locked === 1 ? ['un passage gardé dans le fichier Word est remplacé par son texte'] : locked > 1 ? [`${locked} passages gardés dans le fichier Word sont remplacés par leur texte`] : []),
    ...(styled ? ['les polices, les tailles et les styles choisis dans Word ne sont pas repris'] : []),
    ...(plain && doc.blocks.some((b) => b.kind === 'image') ? ['les images sont remplacées par leur description'] : []),
    ...(plain && doc.blocks.some((b) => ('align' in b && b.align) || (b.kind === 'text' && b.spans.some((s) => s.color || s.fill))) ? ['les couleurs et les alignements ne sont pas repris'] : []),
    ...(doc.blocks.some((b) => b.kind === 'live' && b.data.body.kind === 'chart') ? ['les graphiques du projet sont remplacés par leurs valeurs, en tableau'] : []),
    ...(doc.comments?.length || doc.revisions?.length ? ['les commentaires et les marques de révision ne sont pas repris'] : []),
    ...(doc.header || doc.footer ? ['l’en-tête et le pied de page ne sont pas repris'] : []),
    ...(plain && doc.blocks.some((b) => b.kind === 'divider' && b.page) ? ['les sauts de page deviennent un simple trait'] : []),
    ...(format === 'txt' && doc.blocks.some((b) => (b.kind === 'text' && b.spans.some((s) => spanFormats(s).length > 0)) || linksIn(b).some((l) => l.spans)) ? ['le gras, l’italique et les autres mises en forme ne sont pas repris'] : []),
  ];
}

/** Paragraphe vide, posé après un tableau ou pour aérer : chaque format espace déjà les blocs. */
const isEmpty = (b: NativeBlock) => b.kind === 'text' && !b.role && !b.text.trim();

type PlainBlock = Exclude<NativeBlock, { kind: 'live' }>;
/** Titre de la page et le reste : le premier bloc, s'il est un titre, sinon le titre du document. */
function split(title: string, page: readonly NativeBlock[]): { title: string; rest: readonly PlainBlock[] } {
  const blocks = flatLive(page);
  const first = blocks[0];
  const own = first?.kind === 'title' && first.text.trim() !== '';
  return { title: own ? first.text : title, rest: blocks.slice(own ? 1 : 0).filter((b): b is PlainBlock => b.kind !== 'live' && !isEmpty(b)) };
}
/** Une fiche citée n'a pas d'adresse hors de Project OS : elle s'écrit en texte. */
const spansOf = (b: TextBlock): readonly NativeSpan[] => (b.spans.length ? (linkedSpans(b.text, b.links) ?? uncitedSpans(b.spans)) : b.text ? [{ kind: 'text', text: b.text }] : []);
/** Texte d'un champ ou d'une case : ses passages si une valeur reliée est mise en forme (D-1493), sinon le texte seul. */
const dressed = (text: string, links: readonly NativeLink[] | undefined, plain: (text: string) => string, spans: (spans: readonly NativeSpan[]) => string): string => {
  const found = linkedSpans(text, links ?? []);
  return found ? spans(found) : plain(text);
};
type ItemBlock = TextBlock & { role: 'bullet' | 'number' | 'todo' | 'done' };
const isItem = (b: NativeBlock | undefined): b is ItemBlock => b?.kind === 'text' && (b.role === 'bullet' || b.role === 'number' || b.role === 'todo' || b.role === 'done');
const lockedText = (b: Locked) => `[${b.reason}] ${b.preview}`.trim();

/** Retrait réel de chaque élément de liste : jamais plus d'un cran au-dessous du précédent. */
function depths(blocks: readonly NativeBlock[]): number[] {
  let last = -1;
  return blocks.map((b) => (last = isItem(b) ? Math.min(b.depth ?? 0, last + 1) : -1));
}

/* ---------------------------------------------------------------- Texte */

const plainSpans = (spans: readonly NativeSpan[]) => spans.map((s) => (s.kind === 'link' && s.href !== undefined && s.href !== s.text ? `${s.text} (${s.href.replace(/^mailto:/, '')})` : s.text)).join('');

export function pageText(documentTitle: string, blocks: readonly NativeBlock[]): string {
  const { title, rest } = split(documentTitle, blocks);
  const numbers = listNumbers(rest);
  let out = `${title}\n${'='.repeat(Math.min(Math.max(title.length, 3), 80))}\n`;
  rest.forEach((b, i) => {
    out += isItem(b) && isItem(rest[i - 1]) ? '' : '\n';
    if (isHeading(b)) out += `${b.text}\n${(b.level ?? 1) === 1 ? `${'-'.repeat(Math.min(Math.max(b.text.length, 3), 80))}\n` : ''}`;
    else if (b.kind === 'field') out += `${b.label} : ${b.text}\n`;
    else if (b.kind === 'table') out += [b.columns, ...b.rows.map((r) => r.cells)].map((r) => `${r.map((c) => oneLineText(c.replaceAll('\t', ' '))).join('\t')}\n`).join('');
    else if (b.kind === 'divider') out += `${'-'.repeat(20)}\n`;
    else if (b.kind === 'locked') out += `${lockedText(b)}\n`;
    else if (b.kind === 'image') out += `${imageText(b.alt)}\n`;
    else {
      const mark = blockMark(b, numbers[i]!);
      const lead = mark === null ? (b.role === 'quote' ? '> ' : b.role === 'callout' ? '| ' : '') : `${'    '.repeat(b.depth ?? 0)}${mark} `;
      const after = mark === null ? lead : ' '.repeat(lead.length);
      out += `${lead}${plainSpans(spansOf(b)).replaceAll('\n', `\n${after}`)}\n`;
    }
  });
  return out.replaceAll('\n', '\r\n');
}

/* ------------------------------------------------------------- Markdown */

const MD_MARK: Record<NativeFormat, string> = { strong: '**', em: '*', u: '', s: '~~' };
const HTML_TAG: Record<NativeFormat, string> = { strong: 'strong', em: 'em', u: 'u', s: 's' };
/** Signes que Markdown lirait comme de la mise en forme ; en début de ligne, ceux d'un titre, d'une liste ou d'une citation. */
const mdEscape = (text: string) => text.replace(/[\\`*_[\]<>~|&]/g, '\\$&');
const mdLineStart = (line: string) => line.replace(/^([ \t]*)(#{1,6}(?=\s|$)|[-+](?=\s|$)|=+\s*$|-{2,}\s*$)/, '$1\\$2').replace(/^([ \t]*\d{1,9})([.)])(?=\s|$)/, '$1\\$2');
/** Lignes d'un paragraphe : un saut gardé (`\` en fin de ligne), jamais d'espaces en tête, qui feraient un bloc de code. */
const mdLines = (text: string, lead = '') => text.split('\n').map((l) => mdLineStart(l.replace(/^[ \t]+/, ''))).map((l) => l || '&nbsp;').join(`\\\n${lead}`);
const WORD = /[\p{L}\p{N}]/u;

function mdSpans(spans: readonly NativeSpan[]): string {
  let out = '';
  spans.forEach((s, i) => {
    const formats = spanFormats(s);
    const core = s.text.trim();
    if (!core) return void (out += s.text);
    const before = s.text.slice(0, s.text.length - s.text.trimStart().length);
    const after = s.text.slice(s.text.trimEnd().length);
    const inner = s.kind === 'link' && s.href !== undefined ? `[${mdEscape(core)}](${/[()\s]/.test(s.href) ? `<${s.href}>` : s.href})` : mdEscape(core);
    // Une marque `**` collée à un mot et suivie d'un signe, ou à une autre marque, ne se lirait pas : la balise dit la même chose.
    const next = after ? ' ' : (spans[i + 1]?.text[0] ?? ' ');
    const last = before ? ' ' : (out.at(-1) ?? ' ');
    // Ce qui touche la marque : la balise ou le lien, sinon le texte lui-même.
    const boxed = s.kind === 'link' || formats.includes('u');
    const glued = (WORD.test(last) && (boxed || !WORD.test(core[0]!))) || (WORD.test(next) && (boxed || !WORD.test(core.at(-1)!))) || /[*~>]/.test(last) || (!after && spans[i + 1] !== undefined && spanFormats(spans[i + 1]!).length > 0);
    const wrap = (text: string, f: NativeFormat) => (f === 'u' || glued || core.includes('\n') ? `<${HTML_TAG[f]}>${text}</${HTML_TAG[f]}>` : `${MD_MARK[f]}${text}${MD_MARK[f]}`);
    const shown = formats.reduceRight(wrap, inner);
    // `!` collé à un lien en ferait une image.
    if (!before && shown.startsWith('[') && out.endsWith('!')) out = `${out.slice(0, -1)}\\!`;
    out += `${before}${shown}${after}`;
  });
  return out;
}

export function pageMarkdown(documentTitle: string, blocks: readonly NativeBlock[]): string {
  const { title, rest } = split(documentTitle, blocks);
  const numbers = listNumbers(rest);
  const depth = depths(rest);
  const oneLine = (text: string) => mdEscape(oneLineText(text));
  /** Un titre qui finit par `#` : sans `\\`, Markdown lirait la fin du titre. */
  const headingText = (text: string) => oneLine(text).replace(/#$/, '\\#');
  /** Listes ouvertes : place du texte de chaque niveau, et dernier numéro donné. */
  let places: { at: number; number: number | null }[] = [];
  let out = `# ${headingText(title)}\n`;
  rest.forEach((b, i) => {
    const before = rest[i - 1];
    out += isItem(b) && isItem(before) ? '' : '\n';
    if (!isItem(b)) places = [];
    if (isHeading(b)) out += `${'#'.repeat((b.level ?? 1) + 1)} ${headingText(b.text)}\n`;
    else if (b.kind === 'field') out += `**${oneLine(b.label)} :** ${mdLines(dressed(b.text, b.links, mdEscape, mdSpans))}\n`;
    else if (b.kind === 'divider') out += '---\n';
    else if (b.kind === 'locked') out += `> ${mdLines(mdEscape(lockedText(b)), '> ')}\n`;
    else if (b.kind === 'image') out += `${mdEscape(imageText(b.alt))}\n`;
    else if (b.kind === 'table') {
      const row = (cells: readonly string[], links?: readonly NativeLink[][]) => `| ${b.columns.map((_, c) => dressed(cells[c] ?? '', links?.[c], mdEscape, mdSpans).replaceAll('\n', '<br>')).join(' | ')} |\n`;
      out += `${row(b.columns)}|${b.columns.map(() => ' --- |').join('')}\n${b.rows.map((r) => row(r.cells, r.links)).join('')}`;
    } else if (b.role === 'code') {
      const text = plainSpans(spansOf(b));
      const fence = '`'.repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1)));
      out += `${fence}\n${text}\n${fence}\n`;
    } else {
      const text = mdSpans(spansOf(b));
      if (isItem(b)) {
        const mark = b.role === 'number' ? `${numbers[i] ?? 1}. ` : b.role === 'bullet' ? '- ' : b.role === 'todo' ? '- [ ] ' : '- [x] ';
        const d = depth[i]!;
        const lead = ' '.repeat(places[d - 1]?.at ?? 0);
        const number = b.role === 'number' ? (numbers[i] ?? 1) : null;
        const last = places[d]?.number ?? null;
        // Deux listes numérotées qui se suivent : un commentaire vide les sépare, sinon la seconde continuerait la première.
        if (number !== null && last !== null && number !== last + 1) out += `\n${lead}<!-- -->\n\n`;
        places = [...places.slice(0, d), { at: lead.length + (b.role === 'number' ? Math.max(4, mark.length) : 4), number }];
        out += `${lead}${mark}${mdLines(text, ' '.repeat(places[d]!.at))}\n`;
      } else if (b.role === 'quote') out += `> ${mdLines(text, '> ')}\n`;
      else if (b.role === 'callout') out += `> [!NOTE]\n> ${mdLines(text, '> ')}\n`;
      else out += `${mdLines(text)}\n`;
    }
  });
  return out;
}

/* ----------------------------------------------------------------- HTML */

const HTML_STYLE = `body { font: 11pt/1.5 Calibri, "Segoe UI", "Liberation Sans", Arial, sans-serif; color: #1a1a1a; max-width: 46rem; margin: 2rem auto; padding: 0 1rem; }
h1 { font-size: 1.7em; } h2 { font-size: 1.35em; } h3 { font-size: 1.15em; } h4 { font-size: 1em; }
p, li, blockquote, aside { white-space: pre-wrap; } blockquote { border-left: 3px solid #a6a6a6; margin-left: 0; padding-left: 1em; color: #444; }
aside { border: 1px solid #c7d2fe; background: #eef2ff; padding: 0.6em 1em; margin: 1em 0; } pre { background: #f3f4f6; padding: 0.8em; white-space: pre-wrap; }
table { border-collapse: collapse; margin: 1em 0; } th, td { border: 1px solid #999; padding: 0.3em 0.6em; text-align: left; vertical-align: top; white-space: pre-wrap; } th { background: #f3f4f6; }
img { max-width: 100%; height: auto; } li.case { list-style: none; } hr { border: 0; border-top: 1px solid #999; }`;

/** Texte d'une page web : chaque saut de ligne a sa balise, lue par tout logiciel. */
const htmlText = (text: string) => escapeXml(text).replaceAll('\n', '<br>');

const htmlSpans = (spans: readonly NativeSpan[]) =>
  spans.map((s) => {
    const marked = spanFormats(s).reduceRight((inner, f) => `<${HTML_TAG[f]}>${inner}</${HTML_TAG[f]}>`, htmlText(s.text));
    const paint = paintCss(s);
    const text = paint ? `<span style="${paint}">${marked}</span>` : marked;
    return s.kind === 'link' && s.href !== undefined ? `<a href="${escapeXml(s.href)}">${text}</a>` : text;
  }).join('');

/** Adresse `data:` d'une image de la page ; `null` : image absente. Son type vient de la liste du contrat, son contenu est du base64. */
export function pictureUrl(pictures: NativePictures | undefined, id: string): string | null {
  const p = pictures && Object.hasOwn(pictures, id) ? pictures[id] : undefined;
  return p && /^image\/(?:png|jpeg|gif|webp)$/.test(p.mime) && !/[^A-Za-z\d+/=]/.test(p.data) ? `data:${p.mime};base64,${p.data}` : null;
}
const placed = (align: NativeAlign | undefined) => (align ? ` style="${alignCss(align)}"` : '');

export function pageHtml(documentTitle: string, blocks: readonly NativeBlock[], pictures?: NativePictures): string {
  const { title, rest } = split(documentTitle, blocks);
  const top = blocks[0]?.kind === 'title' ? blocks[0].align : undefined;
  const numbers = listNumbers(rest);
  const depth = depths(rest);
  const out = [
    '<!DOCTYPE html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'${rest.some((b) => b.kind === 'image') ? '; img-src data:' : ''}">\n<meta name="viewport" content="width=device-width">\n`,
    `<title>${escapeXml(title)}</title>\n<style>\n${HTML_STYLE}\n</style>\n</head>\n<body>\n<h1${placed(top)}>${escapeXml(title)}</h1>\n`,
  ];
  /** Listes ouvertes, de la première à la plus profonde ; l'élément de chacune reste ouvert pour la liste qu'il contient. */
  const open: ('ol' | 'ul')[] = [];
  const closeTo = (n: number) => { while (open.length > n) out.push(`</li></${open.pop()}>\n`); };
  rest.forEach((b, i) => {
    if (isItem(b)) {
      const d = depth[i]!;
      const tag = b.role === 'number' ? 'ol' : 'ul';
      closeTo(d + 1);
      if (open.length === d + 1 && open[d] !== tag) closeTo(d);
      if (open.length === d + 1) out.push('</li>\n');
      else {
        open.push(tag);
        out.push(`<${tag}>\n`);
      }
      const box = b.role === 'todo' || b.role === 'done' ? `<input type="checkbox" disabled${b.role === 'done' ? ' checked' : ''}> ` : '';
      out.push(`<li${b.role === 'number' ? ` value="${numbers[i] ?? 1}"` : box ? ' class="case"' : ''}${placed(b.align)}>${box}${htmlSpans(spansOf(b))}`);
      return;
    }
    closeTo(0);
    if (isHeading(b)) out.push(`<h${(b.level ?? 1) + 1}${placed(b.align)}>${escapeXml(b.text)}</h${(b.level ?? 1) + 1}>\n`);
    else if (b.kind === 'field') out.push(`<p><strong>${escapeXml(b.label)} :</strong> ${dressed(b.text, b.links, htmlText, htmlSpans)}</p>\n`);
    else if (b.kind === 'divider') out.push(b.page ? '<hr style="break-after: page">\n' : '<hr>\n');
    else if (b.kind === 'locked') out.push(`<blockquote>${htmlText(lockedText(b))}</blockquote>\n`);
    else if (b.kind === 'image') {
      const url = pictureUrl(pictures, b.picture);
      out.push(`<p${placed(b.align)}>${url ? `<img src="${url}" alt="${escapeXml(oneLineText(b.alt))}" style="width: ${b.width}mm">` : escapeXml(imageText(b.alt))}</p>\n`);
    }
    else if (b.kind === 'table') {
      const row = (cells: readonly string[], tag: 'th' | 'td', links?: readonly NativeLink[][]) => `<tr>${b.columns.map((_, c) => `<${tag}>${dressed(cells[c] ?? '', links?.[c], htmlText, htmlSpans)}</${tag}>`).join('')}</tr>\n`;
      out.push(`<table>\n<thead>\n${row(b.columns, 'th')}</thead>\n<tbody>\n${b.rows.map((r) => row(r.cells, 'td', r.links)).join('')}</tbody>\n</table>\n`);
    } else {
      const tag = b.role === 'quote' ? 'blockquote' : b.role === 'callout' ? 'aside' : b.role === 'code' ? 'pre' : 'p';
      out.push(`<${tag}${placed(b.align)}>${htmlSpans(spansOf(b))}</${tag}>\n`);
    }
  });
  closeTo(0);
  out.push('</body>\n</html>\n');
  return out.join('');
}

/* --------------------------------------------------------- OpenDocument */

const ODF_NS = ['office', 'style', 'text', 'table'].map((n) => `xmlns:${n}="urn:oasis:names:tc:opendocument:xmlns:${n}:1.0"`).join(' ') + ' xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"' + ' xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink"';
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';
const ODT_MIME = 'application/vnd.oasis.opendocument.text';

/** Texte d'un paragraphe : espaces répétés, tabulations et sauts de ligne ont leur élément. */
const odfText = (text: string) =>
  xmlLineText(text).split(/(\n|\t| {2,}|^ | $)/).map((p) => (p === '\n' ? '<text:line-break/>' : p === '\t' ? '<text:tab/>' : /^ +$/.test(p) && (p.length > 1 || text !== p) ? `<text:s text:c="${p.length}"/>` : escapeXml(p))).join('');

const ODF_FORMATS: readonly NativeFormat[] = ['strong', 'em', 'u', 's'];
const ODF_PROPS: Record<NativeFormat, string> = {
  strong: 'fo:font-weight="bold"',
  em: 'fo:font-style="italic"',
  u: 'style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"',
  s: 'style:text-line-through-style="solid"',
};
const spanStyle = (formats: readonly NativeFormat[]) => `T_${ODF_FORMATS.filter((f) => formats.includes(f)).join('_')}`;
/** Un style par réunion de mises en forme (gras et italique…). */
const SPAN_STYLES = Array.from({ length: 15 }, (_, n) => ODF_FORMATS.filter((_f, i) => ((n + 1) >> i) & 1))
  .map((f) => `<style:style style:name="${spanStyle(f)}" style:family="text"><style:text-properties ${f.map((x) => ODF_PROPS[x]).join(' ')}/></style:style>`).join('');

/** Styles propres à une page (couleurs, alignements) : nom, puis écriture. */
type OwnStyles = Map<string, string>;
const odfSpans = (spans: readonly NativeSpan[], own: OwnStyles) =>
  spans.map((s) => {
    const formats = spanFormats(s);
    const marked = formats.length ? `<text:span text:style-name="${spanStyle(formats)}">${odfText(s.text)}</text:span>` : odfText(s.text);
    const { color, fill } = paintOf(s);
    const name = `C_${color ?? ''}_${fill ?? ''}`;
    if (color || fill) own.set(name, `<style:style style:name="${name}" style:family="text"><style:text-properties${color ? ` fo:color="#${color.toLowerCase()}"` : ''}${fill ? ` fo:background-color="#${fill.toLowerCase()}"` : ''}/></style:style>`);
    const text = color || fill ? `<text:span text:style-name="${name}">${marked}</text:span>` : marked;
    return s.kind === 'link' && s.href !== undefined ? `<text:a xlink:type="simple" xlink:href="${escapeXml(s.href)}">${text}</text:a>` : text;
  }).join('');

const paragraphStyle = (name: string, label: string, paragraph: string, text = '') => `<style:style style:name="${name}" style:display-name="${label}" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties ${paragraph}/>${text ? `<style:text-properties ${text}/>` : ''}</style:style>`;
const headingStyle = (level: number, size: number) => `<style:style style:name="Heading_20_${level}" style:display-name="Heading ${level}" style:family="paragraph" style:parent-style-name="Standard" style:next-style-name="Standard" style:default-outline-level="${level}" style:class="text"><style:paragraph-properties fo:margin-top="0.42cm" fo:margin-bottom="0.2cm" fo:keep-with-next="always"/><style:text-properties fo:font-size="${size}pt" fo:font-weight="bold"/></style:style>`;
const LIST_LEVELS = Array.from({ length: 9 }, (_, d) => d);
const levelPlace = (d: number) => `<style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" fo:text-indent="-0.6cm" fo:margin-left="${(0.6 * (d + 1) + 0.03 * d).toFixed(2)}cm"/></style:list-level-properties>`;
const ODT_STYLES = `${XML_HEAD}<office:document-styles ${ODF_NS} office:version="1.3"><office:styles><style:default-style style:family="paragraph"><style:text-properties style:font-name="Calibri" fo:font-family="Calibri, Carlito, sans-serif" fo:font-size="11pt" fo:language="fr" fo:country="FR"/></style:default-style>`
  + '<style:style style:name="Standard" style:family="paragraph" style:class="text"><style:paragraph-properties fo:margin-bottom="0.21cm" fo:line-height="115%"/></style:style>'
  + '<style:style style:name="Title" style:family="paragraph" style:parent-style-name="Standard" style:next-style-name="Standard" style:class="chapter"><style:paragraph-properties fo:margin-bottom="0.42cm"/><style:text-properties fo:font-size="18pt" fo:font-weight="bold"/></style:style>'
  + headingStyle(1, 14) + headingStyle(2, 12) + headingStyle(3, 11)
  + paragraphStyle('Quotations', 'Quotations', 'fo:margin-left="0.5cm" fo:padding-left="0.3cm" fo:border-left="1.5pt solid #a6a6a6"', 'fo:color="#444444"')
  + paragraphStyle('Encadre', 'Encadré', 'fo:padding="0.2cm" fo:border="0.5pt solid #c7d2fe" fo:background-color="#eef2ff"')
  + paragraphStyle('Preformatted_20_Text', 'Preformatted Text', 'fo:padding="0.2cm" fo:background-color="#f3f4f6"', 'fo:font-family="Consolas, \'Liberation Mono\', monospace" fo:font-size="9pt"')
  + paragraphStyle('Horizontal_20_Line', 'Horizontal Line', 'fo:margin-bottom="0.42cm" fo:border-bottom="0.5pt solid #999999"', 'fo:font-size="4pt"')
  + paragraphStyle('Table_20_Heading', 'Table Heading', 'fo:margin-bottom="0cm"', 'fo:font-weight="bold"')
  + paragraphStyle('Table_20_Contents', 'Table Contents', 'fo:margin-bottom="0cm"')
  + '</office:styles><office:automatic-styles><style:page-layout style:name="pm1"><style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" style:print-orientation="portrait" fo:margin="2.5cm"/></style:page-layout></office:automatic-styles>'
  + '<office:master-styles><style:master-page style:name="Standard" style:page-layout-name="pm1"/></office:master-styles></office:document-styles>';
const ODT_AUTOMATIC = `<office:automatic-styles>${SPAN_STYLES}`
  + LIST_LEVELS.map((d) => `<style:style style:name="Case${d}" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:margin-left="${(0.6 * (d + 1)).toFixed(1)}cm" fo:text-indent="-0.6cm"/></style:style>`).join('')
  + '<style:style style:name="Saut" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:break-after="page"/></style:style>'
  + '<style:style style:name="Cellule" style:family="table-cell"><style:table-cell-properties fo:padding="0.1cm" fo:border="0.5pt solid #808080"/></style:style>'
  + `<text:list-style style:name="Puces">${LIST_LEVELS.map((d) => `<text:list-level-style-bullet text:level="${d + 1}" text:bullet-char="${['•', '–', '▪'][d % 3]}">${levelPlace(d)}</text:list-level-style-bullet>`).join('')}</text:list-style>`
  + `<text:list-style style:name="Numeros">${LIST_LEVELS.map((d) => `<text:list-level-style-number text:level="${d + 1}" style:num-suffix="." style:num-format="${['1', 'a', 'i'][d % 3]}">${levelPlace(d)}</text:list-level-style-number>`).join('')}</text:list-style></office:automatic-styles>`;

/** Alignement en OpenDocument : `start` et `end` suivent le sens d'écriture. */
const ODF_ALIGN: Record<NativeAlign, string> = { center: 'center', right: 'end', justify: 'justify' };
const PICTURE_EXTENSION: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' };

/** Parties du paquet OpenDocument ; `mimetype` doit être la première, sans compression. Aucun nom de personne n'y est écrit. `base64` : octets d'une image. */
export function pageOdtParts(documentTitle: string, blocks: readonly NativeBlock[], pictures?: NativePictures): { name: string; text: string; base64?: string }[] {
  const { title, rest } = split(documentTitle, blocks);
  const numbers = listNumbers(rest);
  const depth = depths(rest);
  const own: OwnStyles = new Map();
  const media = new Map<string, { path: string; mime: string; data: string }>();
  /** Style de paragraphe aligné : il part du style nommé ; le retrait d'une case, écrit dans son style à elle, est repris. */
  const aligned = (style: string, align: NativeAlign | undefined): string => {
    if (!align) return style;
    const name = `${style}_${align}`;
    const box = /^Case(\d)$/.exec(style);
    own.set(name, `<style:style style:name="${name}" style:family="paragraph" style:parent-style-name="${box ? 'Standard' : style}"><style:paragraph-properties${box ? ` fo:margin-left="${(0.6 * (Number(box[1]) + 1)).toFixed(1)}cm" fo:text-indent="-0.6cm"` : ''} fo:text-align="${ODF_ALIGN[align]}"/></style:style>`);
    return name;
  };
  const p = (style: string, inner: string, align?: NativeAlign) => `<text:p text:style-name="${aligned(style, align)}">${inner}</text:p>`;
  const frame = (b: Extract<NativeBlock, { kind: 'image' }>, n: number): string => {
    if (pictureUrl(pictures, b.picture) === null) return odfText(imageText(b.alt));
    const { mime, data } = pictures![b.picture]!;
    const path = `Pictures/${b.picture.replace(/[^\w-]/g, '')}.${PICTURE_EXTENSION[mime]}`;
    media.set(b.picture, { path, mime, data });
    return `<draw:frame draw:name="Image${n}" text:anchor-type="as-char" svg:width="${b.width}mm" svg:height="${b.height}mm"><draw:image xlink:href="${path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/>${b.alt ? `<svg:desc>${escapeXml(b.alt)}</svg:desc>` : ''}</draw:frame>`;
  };
  let tables = 0;
  const body = rest.map((b, i): string => {
    if (isHeading(b)) return `<text:h text:style-name="${aligned(`Heading_20_${b.level ?? 1}`, b.align)}" text:outline-level="${b.level ?? 1}">${odfText(b.text)}</text:h>`;
    if (b.kind === 'field') return p('Standard', `<text:span text:style-name="T_strong">${odfText(`${b.label} :`)}</text:span> ${dressed(b.text, b.links, odfText, (x) => odfSpans(x, own))}`);
    if (b.kind === 'divider') return p(b.page ? 'Saut' : 'Horizontal_20_Line', '');
    if (b.kind === 'locked') return p('Quotations', odfText(lockedText(b)));
    if (b.kind === 'image') return p('Standard', frame(b, i + 1), b.align);
    if (b.kind === 'table') {
      const row = (cells: readonly string[], style: string, links?: readonly NativeLink[][]) => `<table:table-row>${b.columns.map((_, c) => `<table:table-cell table:style-name="Cellule" office:value-type="string">${p(style, dressed(cells[c] ?? '', links?.[c], odfText, (x) => odfSpans(x, own)))}</table:table-cell>`).join('')}</table:table-row>`;
      return `<table:table table:name="Tableau${++tables}"><table:table-column table:number-columns-repeated="${b.columns.length}"/><table:table-header-rows>${row(b.columns, 'Table_20_Heading')}</table:table-header-rows>${b.rows.map((r) => row(r.cells, 'Table_20_Contents', r.links)).join('')}</table:table>${p('Standard', '')}`;
    }
    const inner = odfSpans(spansOf(b), own);
    const d = depth[i]!;
    if (b.role === 'todo' || b.role === 'done') return p(`Case${d}`, `${b.role === 'done' ? '☒' : '☐'}<text:tab/>${inner}`, b.align);
    if (isItem(b)) {
      // Chaque élément est sa propre liste, avec son numéro : une liste interrompue garde ainsi ses numéros.
      const item = `<text:list-item${b.role === 'number' ? ` text:start-value="${numbers[i] ?? 1}"` : ''}>${p('Standard', inner, b.align)}</text:list-item>`;
      let list = item;
      for (let n = d; n > 0; n--) list = `<text:list-item><text:list>${list}</text:list></text:list-item>`;
      return `<text:list text:style-name="${b.role === 'number' ? 'Numeros' : 'Puces'}">${list}</text:list>`;
    }
    return p(b.role === 'quote' ? 'Quotations' : b.role === 'callout' ? 'Encadre' : b.role === 'code' ? 'Preformatted_20_Text' : 'Standard', inner, b.align);
  });
  const automatic = () => ODT_AUTOMATIC.replace('</office:automatic-styles>', `${[...own.values()].join('')}</office:automatic-styles>`);
  const head = p('Title', odfText(title), blocks[0]?.kind === 'title' ? blocks[0].align : undefined);
  const entry = (path: string, type: string) => `<manifest:file-entry manifest:full-path="${path}" manifest:media-type="${type}"/>`;
  return [
    { name: 'mimetype', text: ODT_MIME },
    { name: 'content.xml', text: `${XML_HEAD}<office:document-content ${ODF_NS} office:version="1.3">${automatic()}<office:body><office:text>${head}${body.join('')}</office:text></office:body></office:document-content>` },
    { name: 'styles.xml', text: ODT_STYLES },
    { name: 'META-INF/manifest.xml', text: `${XML_HEAD}<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">${entry('/', ODT_MIME)}${entry('content.xml', 'text/xml')}${entry('styles.xml', 'text/xml')}${[...media.values()].map((m) => entry(m.path, m.mime)).join('')}</manifest:manifest>` },
    ...[...media.values()].map((m) => ({ name: m.path, text: '', base64: m.data })),
  ];
}
