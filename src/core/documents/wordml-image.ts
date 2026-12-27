/**
 * Image seule dans son paragraphe (D-608) : lue comme un bloc, ajoutée, décrite et redimensionnée. Une image dans une ligne de texte,
 * flottante, rognée, tournée ou liée à un fichier extérieur reste un passage verrouillé, gardé à l'octet. Logique pure : les octets
 * restent chez l'appelant, le corps ne porte que le repère de sa relation.
 */
import { NATIVE_LIMITS, type NativeAlign } from '../contracts/api/documents-native';
import { alignedProps, alignment, jcOfAlign, type RunProp } from './wordml-look';
import type { NativeParts } from './wordml-parts';
import { attr, cloneNode, decodeXml, elements, escapeXml, serializeNode, walk, type XmlElement, type XmlNode } from './xml';

export interface NativeImage {
  kind: 'image';
  picture: string;
  alt: string;
  /** Taille imprimée, en millimètres (un chiffre après la virgule). */
  width: number;
  height: number;
  align?: NativeAlign;
  /** Le fichier lui donne un effet, un cadre ou un lien que Project OS garde sans le montrer. */
  styled?: true;
}

const EMU = 36_000;
const SIDE_MAX = 1000;
const toMm = (emu: number) => Math.round((emu / EMU) * 10) / 10;
const toEmu = (mm: number) => Math.round(mm * EMU);
const local = (e: XmlElement) => e.name.slice(e.name.indexOf(':') + 1);
const child = (e: XmlElement | undefined, name: string) => e && elements(e).find((c) => local(c) === name);
const props = (pPr: XmlElement | undefined): RunProp[] => (pPr ? elements(pPr).map((x) => ({ name: x.name, xml: serializeNode(x) })) : []);
const isZero = (raw: string | undefined) => raw === undefined || Number(raw) === 0;

interface Drawing {
  inline: XmlElement;
  extent: XmlElement;
  docPr: XmlElement;
  blip: XmlElement;
  frame: XmlElement;
  size: XmlElement;
}

/** Les pièces d'une image simple ; `null` : autre chose qu'une image, ou une image que Project OS ne sait pas montrer telle quelle. */
function drawingOf(p: XmlElement): Drawing | null {
  let drawing: XmlElement | undefined;
  for (const c of elements(p)) {
    if (c.name === 'w:pPr') {
      if (elements(c).some((x) => x.name === 'w:numPr' || x.name === 'w:framePr' || x.name === 'w:sectPr')) return null;
    } else if (c.name === 'w:r' && !drawing) {
      const content = elements(c).filter((x) => x.name !== 'w:rPr' && x.name !== 'w:lastRenderedPageBreak');
      if (content.length !== 1 || content[0]!.name !== 'w:drawing') return null;
      drawing = content[0];
    } else if (c.name !== 'w:proofErr') return null;
  }
  const inline = child(drawing, 'inline');
  const picture = child(child(child(inline, 'graphic'), 'graphicData'), 'pic');
  const fill = child(picture, 'blipFill');
  const frame = child(picture, 'spPr');
  const move = child(frame, 'xfrm');
  const [extent, docPr, blip, size, crop] = [child(inline, 'extent'), child(inline, 'docPr'), child(fill, 'blip'), child(move, 'ext'), child(fill, 'srcRect')];
  if (!inline || !frame || !move || !extent || !docPr || !blip || !size) return null;
  if (!isZero(attr(move, 'rot')) || attr(move, 'flipH') || attr(move, 'flipV') || child(fill, 'tile')) return null;
  if (crop?.attrs.some((a) => !isZero(a.raw))) return null;
  return { inline, extent, docPr, blip, frame, size };
}

/** Image seule dans son paragraphe, ou `null`. */
export function readImageParagraph(p: XmlElement, parts: NativeParts): NativeImage | null {
  const d = drawingOf(p);
  if (!d) return null;
  const relation = d.blip.attrs.find((a) => a.name.endsWith(':embed'))?.raw;
  if (!relation || d.blip.attrs.some((a) => a.name.endsWith(':link'))) return null;
  const [width, height] = [toMm(Number(attr(d.extent, 'cx'))), toMm(Number(attr(d.extent, 'cy')))];
  if (!(width >= 1 && width <= SIDE_MAX && height >= 1 && height <= SIDE_MAX)) return null;
  const alt = decodeXml(attr(d.docPr, 'descr') ?? '');
  // Une description plus longue que ce que l'éditeur accepte ne pourrait plus être enregistrée.
  if (alt.length > 1000) return null;
  const found = parts.picture(relation);
  if (!found) return null;
  walk(d.blip, (e) => {
    for (const a of e === d.blip ? [] : e.attrs) if (a.name.endsWith(':embed')) parts.twin(a.raw);
  });
  const pPr = elements(p).find((c) => c.name === 'w:pPr');
  const { now } = alignment(props(pPr), parts);
  const line = child(d.frame, 'ln');
  const dressed = elements(d.blip).some((e) => local(e) !== 'extLst') || elements(d.frame).some((e) => local(e) === 'effectLst') || (line && !child(line, 'noFill')) || (child(d.frame, 'prstGeom') && attr(child(d.frame, 'prstGeom')!, 'prst') !== 'rect') || elements(d.docPr).some((e) => local(e) === 'hlinkClick');
  return { kind: 'image', picture: found.id, alt, width, height, ...(now ? { align: now } : {}), ...(dressed ? { styled: true } : {}) };
}

type Wanted = Pick<NativeImage, 'picture' | 'alt' | 'width' | 'height'> & { align?: NativeAlign | undefined };

const setAttr = (e: XmlElement, name: string, raw: string) => {
  const found = e.attrs.find((a) => a.name === name);
  if (found) found.raw = raw;
  else e.attrs.push({ name, raw });
};

/** Même image, avec la description, la taille et l'alignement voulus ; tout le reste de son paragraphe est gardé. */
export function changedImageParagraph(p: XmlElement, before: NativeImage, want: Wanted, parts: NativeParts): XmlElement {
  const out = cloneNode(p);
  const d = drawingOf(out)!;
  if (want.alt !== before.alt) setAttr(d.docPr, 'descr', escapeXml(want.alt));
  if (want.width !== before.width || want.height !== before.height) {
    for (const e of [d.extent, d.size]) {
      setAttr(e, 'cx', String(toEmu(want.width)));
      setAttr(e, 'cy', String(toEmu(want.height)));
    }
  }
  const pPr = elements(out).find((c) => c.name === 'w:pPr');
  const written = alignedProps(props(pPr), want.align, parts);
  const children = written.map((x): XmlNode => ({ type: 'raw', raw: x.xml }));
  if (pPr) pPr.children = children;
  else if (children.length) out.children.unshift({ type: 'element', name: 'w:pPr', attrs: [], children });
  return out;
}

/** Plus grand numéro de dessin accepté par Word. */
const DRAWING_ID_MAX = 2_147_483_647;
/** Numéros de dessin libres, l'un après l'autre : deux images de même numéro font dire à Word que le fichier est endommagé. */
export function drawingIds(nodes: readonly XmlNode[]): () => number {
  const used = new Set<number>();
  for (const n of nodes) if (n.type === 'element') walk({ type: 'element', name: '', attrs: [], children: [n] }, (e) => void (local(e) === 'docPr' && used.add(Number(attr(e, 'id')) || 0)));
  let next = [...used].reduce((a, b) => Math.max(a, b), 0) + 1;
  if (next + NATIVE_LIMITS.blocks > DRAWING_ID_MAX) next = 1;
  return () => {
    while (used.has(next)) next++;
    return next++;
  };
}

const DRAWING_NS = 'http://schemas.openxmlformats.org/drawingml/2006';
/** Dessin au fil du texte. `relation` : relation de ses octets ; `id` : numéro libre. Taille en millimètres. */
export function drawingXml(want: { width: number; height: number; alt: string }, relation: string, id: number): string {
  const main = DRAWING_NS;
  const size = `cx="${toEmu(want.width)}" cy="${toEmu(want.height)}"`;
  const names = `id="${id}" name="Image ${id}" descr="${escapeXml(want.alt)}"`;
  return `<w:drawing><wp:inline xmlns:wp="${main}/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent ${size}/><wp:docPr ${names}/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${main}/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${main}/main"><a:graphicData uri="${main}/picture"><pic:pic xmlns:pic="${main}/picture"><pic:nvPicPr><pic:cNvPr ${names}/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${relation}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
}

/** Paragraphe d'une image nouvelle. `relation` : relation de ses octets ; `id` : numéro libre. */
export function imageParagraphXml(want: Wanted, relation: string, id: number, parts: NativeParts): string {
  const jc = want.align !== alignment([], parts).now ? `<w:pPr><w:jc w:val="${jcOfAlign(want.align)}"/></w:pPr>` : '';
  return `<w:p>${jc}<w:r>${drawingXml(want, relation, id)}</w:r></w:p>`;
}
