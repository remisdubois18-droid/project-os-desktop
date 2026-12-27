/**
 * Diapositive libre d'un modèle (D-693) : texte, image, tableau, graphique du projet et frise, posés où la personne les a mis. Formes
 * natives de PowerPoint, sauf l'image ; la frise se répète à la génération (`timeline.ts`), le graphique aussi (`deck-chart.ts`).
 */
import { FREE_GRID, type FreeBlock } from '../contracts/api/documents-template-editor';
import { escapeXml } from '../documents/xml';
import { clip, fillOf, inkOnAccent, para, picture, table, textBox, W, type Box, type DeckLook, type DeckPicture, type Ink, type PlacedImage } from './deck-shapes';
import { timelineShapes } from './timeline';

type ImageBlock = Extract<FreeBlock, { kind: 'image' }>;
/** Bloc prêt à écrire : une image y porte ses octets ; sans octets, elle reste à choisir. */
export type FreeDeckBlock = Exclude<FreeBlock, ImageBlock> | (Omit<ImageBlock, 'picture'> & Partial<DeckPicture>);

/** Une unité de la grille, en unités du fichier. */
const UNIT = W / FREE_GRID.width;
const boxOf = (b: Box): Box => ({ x: b.x * UNIT, y: b.y * UNIT, w: b.w * UNIT, h: b.h * UNIT });

function textShape(id: number, b: Extract<FreeBlock, { kind: 'text' }>, look: DeckLook | undefined): string {
  const at = boxOf(b);
  const ink: Ink | undefined = b.fill === 'accent' && look ? inkOnAccent(look) : b.color === 'accent' ? 'accent1' : undefined;
  const lines = b.text.split('\n').map((t) => para(t, b.size * 100, { bold: !!b.bold, bullet: !!b.bullets && t.trim() !== '', align: b.align, ink }));
  const box = textBox(id, 'Texte', at.x, at.y, at.w, at.h, lines.join(''));
  return b.fill ? box.replace('<a:noFill/></p:spPr>', `${fillOf(b.fill === 'accent' ? 'accent1' : 'lt2')}</p:spPr>`) : box;
}

const chartFrame = (id: number, rel: string, at: Box, title: string) =>
  `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Graphique"${title.trim() ? ` descr="${escapeXml(clip(title))}"` : ''}/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>` +
  `<p:xfrm><a:off x="${at.x}" y="${at.y}"/><a:ext cx="${at.w}" cy="${at.h}"/></p:xfrm>` +
  `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="${rel}"/></a:graphicData></a:graphic></p:graphicFrame>`;

/** Formes des blocs, du fond vers le dessus. Les identifiants partent de 20 : ceux d'avant sont au titre, au numéro et au logo. */
export function freeShapes(blocks: readonly FreeDeckBlock[], placed: { images: readonly PlacedImage[]; charts: readonly string[] }, look: DeckLook | undefined): string {
  let image = 0;
  let chart = 0;
  return blocks
    .map((b, i) => {
      const id = 20 + i * 10;
      if (b.kind === 'text') return textShape(id, b, look);
      if (b.kind === 'table') return table(id, b.columns, b.rows, boxOf(b), look);
      if (b.kind === 'timeline') return timelineShapes(id, b, boxOf(b));
      if (b.kind === 'chart') return chartFrame(id, placed.charts[chart++]!, boxOf(b), b.title);
      if (!b.image) return '';
      const img = placed.images[image++]!;
      return picture(id, img.relId, img, b.alt ?? '', boxOf(b));
    })
    .join('');
}
