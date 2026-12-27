/**
 * Pièces communes des diapositives écrites par Project OS (`deck-build.ts`, `free-slide.ts`) : textes, zones, tableaux et images en
 * DrawingML. Logique pure ; tout texte passe par `clip` et `escapeXml`.
 */
import { INK_DARK, inkOn } from '../documents/ink';
import { stripMarkers } from '../documents/pptx-divergence';
import { escapeXml } from '../documents/xml';

/** Longueur maximale d'un texte de diapositive (coupé au-delà, avec « … »). */
export const DECK_TEXT_MAX = 1000;
/** Image posée sur une diapositive ou logo : octets PNG ou JPEG ré-encodés, texte de remplacement. */
export interface DeckPicture {
  image: Uint8Array;
  alt: string;
}

/** Aspect d'un modèle composé dans Project OS (D-623) : titres, trait et en-têtes de tableau prennent la couleur principale du thème. */
export interface DeckLook {
  /** Six chiffres hexadécimaux. */
  accent: string;
  /** Logo (D-676) : en grand sur les pages de titre, en bas à gauche des autres, par le masque : PowerPoint l'y change une seule fois. */
  logo?: DeckPicture | undefined;
  /** D-692, charte de l'espace. Seconde couleur du thème, celle des traits. */
  second?: string | undefined;
  /** Polices du thème : titres, puis texte. */
  fonts?: { title: string; text: string } | undefined;
  /** Texte au bas de chaque diapositive, sauf les pages de titre ; dans le masque. */
  footer?: string | undefined;
}
/** Couleur du thème, ou couleur choisie : six chiffres hexadécimaux. */
export type Ink = 'accent1' | 'accent2' | 'lt1' | 'lt2' | 'dk2' | (string & {});
/** Encre d'un texte posé sur la couleur principale. */
export const inkOnAccent = (look: DeckLook): Ink => (inkOn(look.accent) === INK_DARK ? 'dk2' : 'lt1');

export const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
export const FONT = 'Arial';
/** Diapositive 16:9 (EMU). */
export const W = 12192000;
export const H = 6858000;
export const MARGIN = 457200;

/** Repères FMT-PPTX (entiers ou abîmés) retirés par la règle unique (`stripMarkers`) : jamais écrits par l'écrivain du produit. */
export const clip = (t: string) => {
  const one = stripMarkers(t).replace(/\s+/g, ' ').trim();
  return one.length > DECK_TEXT_MAX ? `${one.slice(0, DECK_TEXT_MAX - 1)}…` : one;
};
export const fillOf = (ink: Ink) => `<a:solidFill>${/^[0-9A-F]{6}$/.test(ink) ? `<a:srgbClr val="${ink}"/>` : `<a:schemeClr val="${ink}"/>`}</a:solidFill>`;
export const rPr = (size: number, bold = false, ink?: Ink, italic = false) => `<a:rPr lang="fr-FR" sz="${size}"${bold ? ' b="1"' : ''}${italic ? ' i="1"' : ''} dirty="0">${ink ? fillOf(ink) : ''}<a:latin typeface="${FONT}"/><a:cs typeface="${FONT}"/></a:rPr>`;
export const run = (text: string, size: number, bold = false, ink?: Ink, italic = false) => `<a:r>${rPr(size, bold, ink, italic)}<a:t>${escapeXml(clip(text))}</a:t></a:r>`;
export interface ParagraphLook {
  bold?: boolean;
  italic?: boolean;
  bullet?: boolean;
  align?: 'center' | 'right' | undefined;
  ink?: Ink | undefined;
}
export const para = (text: string, size: number, opts: ParagraphLook = {}) => {
  const algn = opts.align ? ` algn="${opts.align === 'center' ? 'ctr' : 'r'}"` : '';
  const pPr = opts.bullet ? `<a:pPr marL="342900" indent="-342900"${algn}><a:buFont typeface="${FONT}"/><a:buChar char="•"/></a:pPr>` : algn ? `<a:pPr${algn}/>` : '';
  return `<a:p>${pPr}${run(text, size, opts.bold, opts.ink, opts.italic)}</a:p>`;
};

export function textBox(id: number, name: string, x: number, y: number, cx: number, cy: number, paragraphs: string): string {
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>` +
    `<p:txBody><a:bodyPr wrap="square" rtlCol="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paragraphs}</p:txBody></p:sp>`
  );
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Image d'une diapositive, contrôlée : relation et dimensions. */
export interface PlacedImage {
  relId: string;
  width: number;
  height: number;
}

const line = (side: string) => `<a:${side} w="6350"><a:solidFill><a:srgbClr val="808080"/></a:solidFill></a:${side}>`;
const BORDERS = ['lnL', 'lnR', 'lnT', 'lnB'].map(line).join('');

/** Hauteur d'une ligne de tableau. */
export const TABLE_ROW_H = 370840;

export function table(id: number, columns: readonly string[], rows: readonly (readonly string[])[], place: { x: number; y: number; w: number }, look?: DeckLook, name = 'Tableau', { size = 14, widths, ground = false }: { size?: number | undefined; /** Part de chaque colonne, en pour cent. */ widths?: readonly number[] | undefined; /** Cases sur fond blanc : la diapositive a sa couleur. */ ground?: boolean } = {}): string {
  const n = Math.max(1, columns.length);
  const width = place.w;
  const cols = Array.from({ length: n }, (_, i) => Math.floor((width * (widths?.[i] ?? 100 / n)) / 100));
  const rowH = TABLE_ROW_H;
  const cell = (t: string, bold: boolean) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para(t, size * 100, { bold, ink: look && bold ? inkOnAccent(look) : undefined })}</a:txBody><a:tcPr>${BORDERS}${look && bold ? fillOf('accent1') : ground ? fillOf('lt1') : ''}</a:tcPr></a:tc>`;
  const tr = (cells: readonly string[], bold: boolean) => `<a:tr h="${rowH}">${Array.from({ length: n }, (_, i) => cell(cells[i] ?? '', bold)).join('')}</a:tr>`;
  return (
    `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="${name}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>` +
    `<p:xfrm><a:off x="${place.x}" y="${place.y}"/><a:ext cx="${cols.reduce((x, y) => x + y, 0)}" cy="${rowH * (rows.length + 1)}"/></p:xfrm>` +
    `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/>` +
    `<a:tblGrid>${cols.map((w) => `<a:gridCol w="${w}"/>`).join('')}</a:tblGrid>` +
    tr(columns, true) +
    rows.map((r) => tr(r, false)).join('') +
    `</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`
  );
}

/** Image placée dans une zone, proportions gardées, centrée ; `left` : contre le bord gauche. */
export function picture(id: number, relId: string, img: { width: number; height: number }, alt: string, box: Box, name = 'Image', left = false): string {
  const scale = Math.min(box.w / img.width, box.h / img.height);
  const cx = Math.max(1, Math.floor(img.width * scale));
  const cy = Math.max(1, Math.floor(img.height * scale));
  const x = box.x + (left ? 0 : Math.floor((box.w - cx) / 2));
  const y = box.y + Math.floor((box.h - cy) / 2);
  return (
    `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${name}" descr="${escapeXml(clip(alt))}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
    `<p:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
    `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`
  );
}
