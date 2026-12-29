/**
 * Impression d'un classeur produit depuis un modèle (D-883) : la ligne de titres d'une liste revient en haut de chaque page, et la feuille tient
 * dans la largeur du papier. Un réglage d'impression déjà fait dans le modèle reste. Logique pure.
 */
import { attr, el, elements, escapeXml, parseXml, rootElement, serializeXml, type XmlElement } from '../documents/xml';

const local = (e: XmlElement) => e.name.replace(/^.*:/, '');
const prefixOf = (e: XmlElement) => (e.name.includes(':') ? e.name.slice(0, e.name.indexOf(':') + 1) : '');
const child = (e: XmlElement, name: string) => elements(e).find((c) => local(c) === name);
const PRINT_TITLES = '_xlnm.Print_Titles';
/** Ce qui suit `pageSetup` dans une feuille, d'après le schéma. */
const AFTER_SETUP = new Set(['headerFooter', 'rowBreaks', 'colBreaks', 'customProperties', 'cellWatches', 'ignoredErrors', 'smartTags', 'drawing', 'legacyDrawing', 'legacyDrawingHF', 'drawingHF', 'picture', 'oleObjects', 'controls', 'webPublishItems', 'tableParts', 'extLst']);

/** Feuille ajustée à une page de large, sur autant de pages de haut qu'il en faut. */
export function fitToWidth(sheetXml: string): string {
  const doc = parseXml(sheetXml);
  const root = rootElement(doc);
  const p = prefixOf(root);
  const setup = child(root, 'pageSetup');
  const props = child(root, 'sheetPr');
  const fit = props && child(props, 'pageSetUpPr');
  // Échelle choisie, ajustement déjà réglé, ou sauts de page posés à la main, qu'Excel ne suit plus une fois la feuille ajustée.
  if (fit && attr(fit, 'fitToPage') !== undefined) return sheetXml;
  if (setup && ['scale', 'fitToWidth', 'fitToHeight'].some((n) => attr(setup, n) !== undefined)) return sheetXml;
  if (child(root, 'rowBreaks') || child(root, 'colBreaks')) return sheetXml;
  const sheetPr = props ?? el(`${p}sheetPr`);
  if (!props) root.children.unshift(sheetPr);
  if (fit) fit.attrs.push({ name: 'fitToPage', raw: '1' });
  else sheetPr.children.push(el(`${p}pageSetUpPr`, { fitToPage: '1' }));
  if (setup) setup.attrs.push({ name: 'fitToHeight', raw: '0' });
  else {
    const at = root.children.findIndex((c) => c.type === 'element' && AFTER_SETUP.has(local(c)));
    root.children.splice(at < 0 ? root.children.length : at, 0, el(`${p}pageSetup`, { fitToHeight: '0' }));
  }
  return serializeXml(doc);
}

/** `titles` : ligne de titres de chaque feuille, par son nom. Une feuille dont le modèle répète déjà des lignes garde les siennes. */
export function withPrintTitles(workbookXml: string, titles: ReadonlyMap<string, number>): string {
  if (titles.size === 0) return workbookXml;
  const doc = parseXml(workbookXml);
  const root = rootElement(doc);
  const sheets = child(root, 'sheets');
  const defined = child(root, 'definedNames');
  if (!sheets || !defined) return workbookXml;
  const has = new Set(elements(defined).filter((d) => attr(d, 'name')?.toLowerCase() === PRINT_TITLES.toLowerCase()).map((d) => attr(d, 'localSheetId')));
  elements(sheets).forEach((s, i) => {
    const name = attr(s, 'name') ?? '';
    const line = titles.get(name);
    if (line === undefined || has.has(String(i))) return;
    const quoted = `'${name.replace(/'/g, "''")}'`;
    defined.children.push(el(`${prefixOf(root)}definedName`, { name: PRINT_TITLES, localSheetId: String(i) }, [{ type: 'text', raw: escapeXml(`${quoted}!$${line}:$${line}`) }]));
  });
  return serializeXml(doc);
}
