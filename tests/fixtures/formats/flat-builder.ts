/**
 * Documents ODF à plat de test (`.fodt`, `.fods`, `.fodp`), mission 3 de L : un seul fichier XML `office:document`
 * assemblé depuis les parties des paquets de test (`odf-builder.ts`), dans l'ordre du schéma et de LibreOffice :
 * métadonnées, scripts, polices, styles, styles automatiques (ceux du contenu et des styles réunis), pages maîtresses,
 * corps. Mêmes emplacements que les paquets : un document à plat et son paquet doivent donner la même inspection.
 */
import { writeFileSync } from 'node:fs';
import { contentXml, NEUTRAL_META, ODT_TYPE, stylesXml } from './odf-builder';

const DECL = '<?xml version="1.0" encoding="UTF-8"?>\n';

/** Premier élément `<tag …>…</tag>` ou `<tag …/>` d'un texte XML (sans imbrication du même nom). */
const part = (xml: string, tag: string): string => new RegExp(`<${tag}(?:\\s[^>]*)?(?:/>|>[\\s\\S]*?</${tag}>)`).exec(xml)?.[0] ?? '';
/** Contenu d'un élément (vide s'il est absent ou vide). */
const inner = (xml: string, tag: string): string => new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml)?.[1] ?? '';

export interface FlatOptions {
  /** Type annoncé par `office:mimetype` (document ou modèle). */
  type?: string;
  /** `content.xml` d'un paquet de test (corps, styles automatiques, scripts). */
  content?: string;
  /** `styles.xml` d'un paquet de test (styles, pages maîtresses). */
  styles?: string;
  /** `meta.xml` d'un paquet de test. */
  meta?: string;
  /** Contenu de `office:scripts` (macros incorporées d'un document à plat). */
  scripts?: string;
}

export function flatOdf(o: FlatOptions = {}): string {
  const content = o.content ?? contentXml();
  const styles = o.styles ?? stylesXml();
  const meta = o.meta ?? NEUTRAL_META;
  const attrs = /<office:document-content\s([^>]*)>/.exec(content)![1]!.replace(/\s*office:version="[^"]*"/, '');
  return (
    `${DECL}<office:document ${attrs} xmlns:ooo="http://openoffice.org/2004/office" office:version="1.3" office:mimetype="${o.type ?? ODT_TYPE}">` +
    part(meta, 'office:meta') +
    (o.scripts !== undefined ? `<office:scripts>${o.scripts}</office:scripts>` : '') +
    part(content, 'office:font-face-decls') +
    part(styles, 'office:styles') +
    `<office:automatic-styles>${inner(content, 'office:automatic-styles')}${inner(styles, 'office:automatic-styles')}</office:automatic-styles>` +
    part(styles, 'office:master-styles') +
    part(content, 'office:body') +
    '</office:document>'
  );
}

export function writeFlat(path: string, o: FlatOptions = {}): string {
  writeFileSync(path, flatOdf(o));
  return path;
}

/** Macros Basic incorporées, comme les écrit LibreOffice dans un document à plat. */
export const FLAT_BASIC =
  '<office:script script:language="ooo:Basic"><ooo:libraries xmlns:ooo="http://openoffice.org/2004/office"><ooo:library-embedded ooo:name="Standard"><ooo:module ooo:name="Module1"><ooo:source-code>Sub Main\nShell("calc")\nEnd Sub</ooo:source-code></ooo:module></ooo:library-embedded></ooo:libraries></office:script>';

/** Image incorporée (base64) dans un cadre nommé. */
export const flatImage = (name: string, base64: string) => `<draw:frame draw:name="${name}" svg:width="1cm" svg:height="1cm"><draw:image><office:binary-data>${base64}</office:binary-data></draw:image></draw:frame>`;
