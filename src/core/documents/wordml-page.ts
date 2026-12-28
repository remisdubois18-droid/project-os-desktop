/**
 * Page d'un modèle Word (D-754) : format, sens et marges, en millimètres. Un document fait de plusieurs parties garde les siennes, elles se
 * règlent dans Word. Logique pure : l'appelant range la partie principale réécrite.
 */
import { templatePageSchema, type TemplatePage } from '../contracts/api/documents-template-editor';
import { PosError } from '../contracts/errors';
import { attr, el, elements, firstElement, rootElement, walk, type XmlDocument, type XmlElement } from './xml';
import { setWidths } from './wordml-table';

/** Vingtièmes de point dans un millimètre. */
const TWIP = 1440 / 25.4;
const toMm = (raw: string | undefined, usual: number) => {
  const n = Number(raw);
  return Math.round(((raw !== undefined && Number.isFinite(n) ? n : usual) / TWIP) * 10) / 10;
};
const toTwip = (mm: number) => String(Math.round(mm * TWIP));
const SIDES = ['top', 'right', 'bottom', 'left'] as const;
/** Éléments de `w:sectPr` qui précèdent le format de page. */
const BEFORE = new Set(['headerReference', 'footerReference', 'footnotePr', 'endnotePr', 'type'].map((n) => `w:${n}`));

function sections(doc: XmlDocument): XmlElement[] {
  const found: XmlElement[] = [];
  walk(rootElement(doc), (e) => {
    if (e.name === 'w:sectPrChange') return false;
    if (e.name === 'w:sectPr') found.push(e);
    return undefined;
  });
  return found;
}

/** Page du document ; `null` : plusieurs parties, un texte en colonnes, ou des mesures que Project OS ne sait pas régler. */
export function readPage(doc: XmlDocument): TemplatePage | null {
  const all = sections(doc);
  if (all.length > 1) return null;
  const cols = all[0] && firstElement(all[0], 'w:cols');
  if (cols && (Number(attr(cols, 'w:num') ?? 1) > 1 || elements(cols, 'w:col').length > 1)) return null;
  const size = all[0] && firstElement(all[0], 'w:pgSz');
  const edges = all[0] && firstElement(all[0], 'w:pgMar');
  const of = (e: XmlElement | undefined, name: string, usual: number) => toMm(e && attr(e, `w:${name}`), usual);
  const page = { width: of(size, 'w', 11906), height: of(size, 'h', 16838), margins: { top: Math.abs(of(edges, 'top', 1417)), right: of(edges, 'right', 1417), bottom: Math.abs(of(edges, 'bottom', 1417)), left: of(edges, 'left', 1417) } };
  return templatePageSchema.safeParse(page).success ? page : null;
}

const textWidth = (p: TemplatePage) => p.width - p.margins.left - p.margins.right;

/** Écrit la page voulue. Un tableau qui tenait toute la largeur du texte la tient encore. */
export function editPage(doc: XmlDocument, want: TemplatePage): void {
  const was = readPage(doc);
  if (!was) throw new PosError('VALIDATION', 'La page de ce modèle a plusieurs parties, des colonnes ou des mesures peu courantes. Réglez-la dans Word. Rien n’a été enregistré.');
  const body = firstElement(rootElement(doc), 'w:body')!;
  let [sect] = sections(doc);
  if (!sect) {
    sect = el('w:sectPr');
    body.children.push(sect);
  }
  const place = (name: string): XmlElement => {
    const found = firstElement(sect, name);
    if (found) return found;
    const made = el(name);
    const at = sect.children.findIndex((c) => c.type === 'element' && !BEFORE.has(c.name) && !(name === 'w:pgMar' && c.name === 'w:pgSz'));
    sect.children.splice(at < 0 ? sect.children.length : at, 0, made);
    return made;
  };
  const set = (e: XmlElement, name: string, raw: string) => {
    const found = e.attrs.find((a) => a.name === `w:${name}`);
    if (found) found.raw = raw;
    else e.attrs.push({ name: `w:${name}`, raw });
  };
  const size = place('w:pgSz');
  // Une mesure inchangée garde sa valeur exacte : 21,0 mm relus ne valent pas 11 906 vingtièmes de point.
  if (want.width !== was.width || size.attrs.length === 0) set(size, 'w', toTwip(want.width));
  if (want.height !== was.height || !attr(size, 'w:h')) set(size, 'h', toTwip(want.height));
  size.attrs = size.attrs.filter((a) => a.name !== 'w:orient' && a.name !== 'w:code');
  if (want.width > want.height) set(size, 'orient', 'landscape');
  const edges = place('w:pgMar');
  for (const s of SIDES) if (want.margins[s] !== was.margins[s] || !attr(edges, `w:${s}`)) set(edges, s, toTwip(want.margins[s]));
  for (const [name, usual] of [['header', '708'], ['footer', '708'], ['gutter', '0']] as const) if (!attr(edges, `w:${name}`)) set(edges, name, usual);
  const [before, after] = [textWidth(was), textWidth(want)];
  if (before === after) return;
  for (const t of elements(body, 'w:tbl')) {
    const grid = firstElement(t, 'w:tblGrid');
    const props = firstElement(t, 'w:tblPr');
    const width = props && firstElement(props, 'w:tblW');
    const columns = grid ? elements(grid, 'w:gridCol').map((c) => Number(attr(c, 'w:w')) || 0) : [];
    const total = columns.reduce((a, b) => a + b, 0);
    if (!total || Math.abs(total / TWIP - before) > before * 0.04) continue;
    setWidths(t, columns.map((c) => Math.floor((c * after) / before)));
    if (width && attr(width, 'w:type') === 'dxa') set(width, 'w', String(columns.reduce((a, c) => a + Math.floor((c * after) / before), 0)));
  }
}
