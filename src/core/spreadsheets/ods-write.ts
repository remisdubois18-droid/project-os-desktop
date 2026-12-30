/**
 * Écriture d'un classeur ODF d'une feuille (`.ods`) à partir d'une table de textes — export des vues de la méthode
 * (mission 3 de L, point 4 ; FMT-2). Chaque cellule est écrite comme du **texte** (`office:value-type="string"`), jamais
 * comme une formule ni un nombre : une valeur qui commence par `=` reste un texte pour le tableur. Textes écrits par
 * le même encodage que les valeurs générées des modèles ODF (`odfTextNodes` : espaces répétés, tabulations, sauts de
 * ligne). Aucune métadonnée identifiante (ni auteur ni date). Fonctions pures : parties du paquet, en texte.
 */
import { odfTextNodes } from '../documents/odf';
import { TINTS } from '../documents/tints';
import type { RowDress } from './dress-rows';
import { el, serializeXml, type XmlElement } from '../documents/xml';

const DECL = '<?xml version="1.0" encoding="UTF-8"?>\n';
const NS = {
  'xmlns:office': 'urn:oasis:names:tc:opendocument:xmlns:office:1.0',
  'xmlns:style': 'urn:oasis:names:tc:opendocument:xmlns:style:1.0',
  'xmlns:text': 'urn:oasis:names:tc:opendocument:xmlns:text:1.0',
  'xmlns:table': 'urn:oasis:names:tc:opendocument:xmlns:table:1.0',
  'xmlns:fo': 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0',
  'xmlns:meta': 'urn:oasis:names:tc:opendocument:xmlns:meta:1.0',
};
export const ODS_MIMETYPE = 'application/vnd.oasis.opendocument.spreadsheet';
/** Style de la ligne d'en-tête (gras). */
const HEADER_STYLE = 'pos-entete';
/** Début du nom des styles de couleur (D-1168), suivi de la clé de la couleur. */
const TINT_STYLE = 'pos-teinte-';

const xml = (root: XmlElement) => DECL + serializeXml({ nodes: [root] });

/** Cellule de texte ; vide : cellule sans contenu. */
function cell(text: string, style?: string): XmlElement {
  if (text === '') return el('table:table-cell', style?.startsWith(TINT_STYLE) ? { 'table:style-name': style } : {});
  return el('table:table-cell', { 'office:value-type': 'string', ...(style ? { 'table:style-name': style } : {}) }, [el('text:p', {}, odfTextNodes(text))]);
}

/**
 * Parties d'un classeur ODF d'une feuille : `header` en première ligne (gras), puis `rows`. `mimetype` en tête (à
 * stocker sans compression, comme l'exige ODF). `dress` : lignes colorées ou en gras, comptées depuis 1, en-tête compris (D-1168).
 */
export function odsTablePackage(sheetName: string, header: string[], rows: string[][], dress: ReadonlyMap<number, RowDress> = new Map()): { name: string; text: string }[] {
  const width = Math.max(1, header.length, ...rows.map((r) => r.length));
  const table = el('table:table', { 'table:name': sheetName }, [
    el('table:table-column', { 'table:number-columns-repeated': String(width) }),
    el('table:table-row', {}, header.map((h) => cell(h, HEADER_STYLE))),
    ...rows.map((r, i) => {
      const { tint, bold } = dress.get(i + 2) ?? {};
      const style = tint ? `${TINT_STYLE}${tint}` : bold ? HEADER_STYLE : undefined;
      return el('table:table-row', {}, (tint ? Array.from({ length: width }, (_, k) => r[k] ?? '') : r.length > 0 ? r : ['']).map((c) => cell(c, style)));
    }),
  ]);
  const content = el('office:document-content', { ...NS, 'office:version': '1.3' }, [
    el('office:automatic-styles', {}, [el('style:style', { 'style:name': HEADER_STYLE, 'style:family': 'table-cell' }, [el('style:text-properties', { 'fo:font-weight': 'bold' })]),
      ...[...new Set([...dress.values()].flatMap((d) => d.tint ?? []))].map((t) => el('style:style', { 'style:name': `${TINT_STYLE}${t}`, 'style:family': 'table-cell' }, [el('style:table-cell-properties', { 'fo:background-color': `#${TINTS[t].fill}` })])),
    ]),
    el('office:body', {}, [el('office:spreadsheet', {}, [table])]),
  ]);
  const styles = el('office:document-styles', { ...NS, 'office:version': '1.3' }, [el('office:styles')]);
  const meta = el('office:document-meta', { ...NS, 'office:version': '1.3' }, [el('office:meta', {}, [el('meta:generator', {}, [{ type: 'text', raw: 'Project OS' }])])]);
  const manifest = el('manifest:manifest', { 'xmlns:manifest': 'urn:oasis:names:tc:opendocument:xmlns:manifest:1.0', 'manifest:version': '1.3' }, [
    el('manifest:file-entry', { 'manifest:full-path': '/', 'manifest:version': '1.3', 'manifest:media-type': ODS_MIMETYPE }),
    ...['content.xml', 'styles.xml', 'meta.xml'].map((p) => el('manifest:file-entry', { 'manifest:full-path': p, 'manifest:media-type': 'text/xml' })),
  ]);
  return [
    { name: 'mimetype', text: ODS_MIMETYPE },
    { name: 'content.xml', text: xml(content) },
    { name: 'styles.xml', text: xml(styles) },
    { name: 'meta.xml', text: xml(meta) },
    { name: 'META-INF/manifest.xml', text: xml(manifest) },
  ];
}
