/**
 * Dessin lisible sans Project OS d'un fichier de schéma ou de tableau blanc (D-658) : même écrivain que l'export SVG. Rend `null` si le
 * fichier n'est pas un schéma valide : celui qui dépose le dessin garde alors le schéma seul et le dit.
 */
import { DIAGRAM_LIMITS, parseDiagramBytes } from './model';
import { diagramSvg } from './svg-writer';

export const DIAGRAM_DRAWING_EXTENSION = '.svg';

export function readableDrawing(bytes: Uint8Array, title: string): Uint8Array | null {
  if (bytes.byteLength > DIAGRAM_LIMITS.maxBytes) return null;
  try {
    return new TextEncoder().encode(diagramSvg(parseDiagramBytes(bytes), { title }).svg);
  } catch {
    return null;
  }
}
