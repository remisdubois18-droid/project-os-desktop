/**
 * Écriture d'un classeur ODF d'une feuille (`.ods`) à partir d'une table de textes — export des vues de la méthode
 * (mission 3 de L, point 4 ; FMT-2). Une cellule est écrite comme du **texte** (`office:value-type="string"`), jamais
 * comme une formule : une valeur qui commence par `=` reste un texte pour le tableur. Seule une valeur donnée comme nombre ou
 * comme date par l'appelant est écrite ainsi (D-1402). Textes écrits par
 * le même encodage que les valeurs générées des modèles ODF (`odfTextNodes` : espaces répétés, tabulations, sauts de
 * ligne). Aucune métadonnée identifiante (ni auteur ni date). Fonctions pures : parties du paquet, en texte.
 */
import { odfTextNodes } from '../documents/odf';
import { TINTS } from '../documents/tints';
import type { ViewCellValue } from '../domain/view-table';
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
  'xmlns:number': 'urn:oasis:names:tc:opendocument:xmlns:datastyle:1.0',
};
export const ODS_MIMETYPE = 'application/vnd.oasis.opendocument.spreadsheet';
/** Style de la ligne d'en-tête (gras). */
const HEADER_STYLE = 'pos-entete';
/** Début du nom des styles de couleur (D-1168), suivi de la clé de la couleur. */
const TINT_STYLE = 'pos-teinte-';
/** Style d'une date ; à la suite du nom d'une couleur, celui d'une date colorée. */
const DATE_STYLE = 'pos-date';
const DATE_FORMAT = 'pos-jour';

const xml = (root: XmlElement) => DECL + serializeXml({ nodes: [root] });

/** Cellule de texte ; vide : cellule sans contenu. */
function cell(text: string, style?: string, value?: ViewCellValue | null): XmlElement {
  if (value) {
    const typed: Record<string, string> = value.kind === 'number' ? { 'office:value-type': 'float', 'office:value': String(value.value) } : { 'office:value-type': 'date', 'office:date-value': value.value };
    const name = value.kind === 'date' ? `${style ?? ''}${DATE_STYLE}` : style;
    return el('table:table-cell', { ...typed, ...(name ? { 'table:style-name': name } : {}) }, [el('text:p', {}, odfTextNodes(text))]);
  }
  if (text === '') return el('table:table-cell', style?.startsWith(TINT_STYLE) ? { 'table:style-name': style } : {});
  return el('table:table-cell', { 'office:value-type': 'string', ...(style ? { 'table:style-name': style } : {}) }, [el('text:p', {}, odfTextNodes(text))]);
}

/**
 * Parties d'un classeur ODF d'une feuille : `header` en première ligne (gras), puis `rows`. `mimetype` en tête (à
 * stocker sans compression, comme l'exige ODF). `dress` : lignes colorées ou en gras, comptées depuis 1, en-tête compris (D-1168).
 * `values` : à la même place que `rows`, les cases qui sont un nombre ou une date (D-1402) ; une ligne qui en a n'est jamais en gras.
 */
export function odsTablePackage(sheetName: string, header: string[], rows: string[][], dress: ReadonlyMap<number, RowDress> = new Map(), values: readonly (readonly (ViewCellValue | null)[] | undefined)[] = []): { name: string; text: string }[] {
  const width = Math.max(1, header.length, ...rows.map((r) => r.length));
  const table = el('table:table', { 'table:name': sheetName }, [
    el('table:table-column', { 'table:number-columns-repeated': String(width) }),
    el('table:table-row', {}, header.map((h) => cell(h, HEADER_STYLE))),
    ...rows.map((r, i) => {
      const { tint, bold } = dress.get(i + 2) ?? {};
      const style = tint ? `${TINT_STYLE}${tint}` : bold ? HEADER_STYLE : undefined;
      return el('table:table-row', {}, (tint ? Array.from({ length: width }, (_, k) => r[k] ?? '') : r.length > 0 ? r : ['']).map((c, k) => cell(c, style, values[i]?.[k])));
    }),
  ]);
  const part = (name: string, digits?: 'long') => el(`number:${name}`, { ...(digits ? { 'number:style': digits } : {}) });
  const slash = () => el('number:text', {}, [{ type: 'text', raw: '/' }]);
  const dated = values.some((r) => r?.some((v) => v?.kind === 'date'));
  const dates = (name: string, inside: XmlElement[] = []) => (dated ? [el('style:style', { 'style:name': name, 'style:family': 'table-cell', 'style:data-style-name': DATE_FORMAT }, inside)] : []);
  const content = el('office:document-content', { ...NS, 'office:version': '1.3' }, [
    el('office:automatic-styles', {}, [el('style:style', { 'style:name': HEADER_STYLE, 'style:family': 'table-cell' }, [el('style:text-properties', { 'fo:font-weight': 'bold' })]),
      ...(dated ? [el('number:date-style', { 'style:name': DATE_FORMAT }, [part('day', 'long'), slash(), part('month', 'long'), slash(), part('year', 'long')])] : []),
      ...dates(DATE_STYLE),
      ...[...new Set([...dress.values()].flatMap((d) => d.tint ?? []))].flatMap((t) => {
        const fill = () => el('style:table-cell-properties', { 'fo:background-color': `#${TINTS[t].fill}` });
        return [el('style:style', { 'style:name': `${TINT_STYLE}${t}`, 'style:family': 'table-cell' }, [fill()]), ...dates(`${TINT_STYLE}${t}${DATE_STYLE}`, [fill()])];
      }),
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
