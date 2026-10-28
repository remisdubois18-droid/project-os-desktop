/**
 * Fabricant de présentation pour les essais de la visionneuse (B1-VISIONNEUSE-DOCUMENTS) : un `.pptx` d'au moins six
 * diapositives, un grand numéro et un titre par diapositive, notes de l'orateur sur la première. Réutilise
 * `writePptx` de `tests/fixtures/formats/pptx-builder.ts` et son `writeZip` (sans les modifier).
 */
import { run, para, writePptx } from '../formats/pptx-builder';

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';

/** Cadre de texte positionné (pas d'emplacement hérité du masque) : le numéro en 120 points, le titre en 32. */
const box = (id: number, y: number, h: number, sz: number, text: string) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Texte ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="900000" y="${y}"/><a:ext cx="10000000" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>${para(run(text, ` sz="${sz}" b="1"`))}</p:txBody></p:sp>`;

const slide = (n: number, total: number) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sld ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${box(2, 600000, 900000, 3200, `Diapositive ${n} sur ${total}`)}${box(3, 1800000, 3600000, 12000, String(n))}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;

/** Écrit un `.pptx` de `slides` diapositives (six par défaut) ; notes de l'orateur sur la première. */
export function writeDeck(path: string, slides = 6): string {
  return writePptx(path, { slides: Array.from({ length: slides }, (_, i) => slide(i + 1, slides)) });
}
