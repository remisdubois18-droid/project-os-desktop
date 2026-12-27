/**
 * Diapositive libre d'un modèle (D-693) : texte, image, tableau, graphique du projet et frise, posés où la personne les a mis. Formes
 * natives de PowerPoint, sauf l'image ; la frise se répète à la génération (`timeline.ts`), le graphique aussi (`deck-chart.ts`).
 */
import { FREE_GRID, type FreeBlock, type SlideDesign, type TextShape } from '../contracts/api/documents-template-editor';
import { INK_DARK, inkOn } from '../documents/ink';
import { escapeXml } from '../documents/xml';
import { clip, fillOf, inkOnAccent, para, picture, table, textBox, W, type Box, type DeckLook, type DeckPicture, type Ink, type PlacedImage } from './deck-shapes';
import { timelineShapes } from './timeline';

type ImageBlock = Extract<FreeBlock, { kind: 'image' }>;
/** Bloc prêt à écrire : une image y porte ses octets ; sans octets, elle reste à choisir. */
export type FreeDeckBlock = Exclude<FreeBlock, ImageBlock> | (Omit<ImageBlock, 'picture'> & Partial<DeckPicture>);

/** Une unité de la grille, en unités du fichier. */
const UNIT = W / FREE_GRID.width;
const boxOf = (b: Box): Box => ({ x: b.x * UNIT, y: b.y * UNIT, w: b.w * UNIT, h: b.h * UNIT });

type Tint = 'accent' | (string & {});
const tintOf = (t: Tint): Ink => (t === 'accent' ? 'accent1' : t);
/** Encre lisible sur ce fond ; absente : le noir ordinaire. */
const inkOver = (fill: Tint | undefined, look: DeckLook | undefined): Ink | undefined => (!fill || fill === 'light' ? undefined : fill === 'accent' ? look && inkOnAccent(look) : inkOn(fill) === INK_DARK ? 'dk2' : 'lt1');
const PRESET: Readonly<Record<TextShape, string>> = { round: 'roundRect', ellipse: 'ellipse', arrow: 'rightArrow' };
const ANCHOR = { middle: 'ctr', bottom: 'b' } as const;

function textShape(id: number, b: Extract<FreeBlock, { kind: 'text' }>, look: DeckLook | undefined, back: SlideBack): string {
  const at = boxOf(b);
  // Sur la couleur principale, un texte de cette couleur ne se lirait pas.
  const ground = b.fill ?? back;
  const ink = b.color && !(b.color === 'accent' && ground === 'accent') ? tintOf(b.color) : inkOver(ground, look);
  const lines = b.text.split('\n').map((t) => para(t, b.size * 100, { bold: !!b.bold, italic: !!b.italic, bullet: !!b.bullets && t.trim() !== '', align: b.align, ink }));
  let box = textBox(id, b.shape ? 'Forme' : 'Texte', at.x, at.y, at.w, at.h, lines.join(''));
  if (b.fill) box = box.replace('<a:noFill/></p:spPr>', `${fillOf(b.fill === 'light' ? 'lt2' : tintOf(b.fill))}</p:spPr>`);
  if (b.shape) box = box.replace('<p:cNvSpPr txBox="1"/>', '<p:cNvSpPr/>').replace('prst="rect"', `prst="${PRESET[b.shape]}"`);
  return b.valign ? box.replace('rtlCol="0">', `rtlCol="0" anchor="${ANCHOR[b.valign]}">`) : box;
}

function lineShape(id: number, b: Extract<FreeBlock, { kind: 'line' }>, back: SlideBack, look: DeckLook | undefined): string {
  const at = boxOf(b);
  const across = b.w >= b.h;
  const [x, y] = across ? [at.x, at.y + Math.round(at.h / 2)] : [at.x + Math.round(at.w / 2), at.y];
  const ink = b.color && !(b.color === 'accent' && back === 'accent') ? tintOf(b.color) : (inkOver(back, look) ?? 'dk2');
  return (
    `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id}" name="Trait"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${across ? at.w : 0}" cy="${across ? 0 : at.h}"/></a:xfrm>` +
    `<a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="${b.width * 12700}">${fillOf(ink)}${b.arrow ? '<a:tailEnd type="triangle"/>' : ''}</a:ln></p:spPr></p:cxnSp>`
  );
}

/** Fond d'une diapositive ; le numéro, le graphique et la frise y restent lisibles. */
export type SlideBack = Extract<SlideDesign, { kind: 'free' }>['back'];
export const backXml = (back: SlideBack): string => (back ? `<p:bg><p:bgPr>${fillOf(back === 'accent' ? 'accent1' : 'lt2')}<a:effectLst/></p:bgPr></p:bg>` : '');
/** Feuille blanche sous un graphique ou une frise posés sur la couleur principale : leurs textes sont noirs. */
const paper = (id: number, at: Box) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Fond"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${at.x}" y="${at.y}"/><a:ext cx="${at.w}" cy="${at.h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fillOf('lt1')}<a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;

const chartFrame = (id: number, rel: string, at: Box, title: string) =>
  `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Graphique"${title.trim() ? ` descr="${escapeXml(clip(title))}"` : ''}/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>` +
  `<p:xfrm><a:off x="${at.x}" y="${at.y}"/><a:ext cx="${at.w}" cy="${at.h}"/></p:xfrm>` +
  `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="${rel}"/></a:graphicData></a:graphic></p:graphicFrame>`;

/** Formes des blocs, du fond vers le dessus. Les identifiants partent de 20 : ceux d'avant sont au titre, au numéro et au logo. */
export function freeShapes(blocks: readonly FreeDeckBlock[], placed: { images: readonly PlacedImage[]; charts: readonly string[] }, look: DeckLook | undefined, back?: SlideBack): string {
  let image = 0;
  let chart = 0;
  return blocks
    .map((b, i) => {
      const id = 20 + i * 10;
      if (b.kind === 'text') return textShape(id, b, look, back);
      if (b.kind === 'line') return lineShape(id, b, back, look);
      if (b.kind === 'table') return table(id, b.columns, b.rows, boxOf(b), look, 'Tableau', { size: b.size, widths: b.widths, ground: back !== undefined });
      const under = back === 'accent' && b.kind !== 'image' ? paper(id + 9, boxOf(b)) : '';
      if (b.kind === 'timeline') return under + timelineShapes(id, b, boxOf(b));
      if (b.kind === 'chart') return under + chartFrame(id, placed.charts[chart++]!, boxOf(b), b.title);
      if (!b.image) return '';
      const img = placed.images[image++]!;
      return picture(id, img.relId, img, b.alt ?? '', boxOf(b));
    })
    .join('');
}
