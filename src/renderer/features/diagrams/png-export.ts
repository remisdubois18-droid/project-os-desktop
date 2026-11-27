/**
 * Dessin du PNG d'un schéma dans la fenêtre (chantier SCHEMAS, T4) : SVG **du noyau** (`diagramSvg`, depuis le modèle validé) →
 * image en `data:` → `canvas` → PNG en base64. Aucune fenêtre cachée, aucune requête : la politique de contenu de la fenêtre
 * (`img-src 'self' data:`) le permet telle qu'elle est. Le SVG du noyau n'a ni script, ni lien, ni ressource : le canevas n'est
 * jamais « souillé ». Le service contrôle ensuite l'image (PNG et rien d'autre, dimensions du dessin) avant de l'écrire.
 */
import { DIAGRAM_PNG_LIMITS, diagramSvg, PNG_MAX_PIXELS, pngScaleFor, pngSize, type AnyDiagramModel } from '../../../core/diagrams';

export interface DrawnPng {
  base64: string;
  width: number;
  height: number;
  /** Facteur appliqué au dessin : inférieur à 1, l'image a été réduite pour tenir dans les bornes (grand schéma). */
  scale: number;
}

const SIDE = DIAGRAM_PNG_LIMITS.maxSide.toLocaleString('fr-FR');
/** Phrase dite quand un grand schéma est réduit pour tenir dans l'image. */
export const PNG_REDUCED = `Schéma trop grand pour une image à sa taille : il a été réduit pour tenir dans ${SIDE} points de côté et ${PNG_MAX_PIXELS.toLocaleString('fr-FR')} points de surface. Le SVG et le PDF gardent tout le détail.`;
/** Phrase dite quand l'image ne peut pas être faite. */
export const PNG_TOO_LARGE = 'Ce schéma est trop grand pour une image PNG sur ce poste. Exportez-le en SVG ou en PDF : ces formats gardent tout le dessin.';

/**
 * Phrase d'un refus de l'export PNG : le renvoi au SVG ou au PDF n'est ajouté qu'à un refus **de taille ou de dimensions** du
 * service (`details.reason = 'png_too_large'`) ; un PNG altéré, un désaccord avec le dessin ou un droit gardent le seul message.
 */
export function pngRefusalSentence(error: { message: string; details?: unknown }): string {
  const reason = typeof error.details === 'object' && error.details !== null ? (error.details as { reason?: unknown }).reason : undefined;
  return reason === 'png_too_large' && error.message !== PNG_TOO_LARGE ? `${error.message} ${PNG_TOO_LARGE}` : error.message;
}

export async function drawDiagramPng(model: AnyDiagramModel, title: string): Promise<DrawnPng> {
  const drawing = diagramSvg(model, { title });
  const scale = pngScaleFor(drawing);
  if (scale === null) throw new Error(PNG_TOO_LARGE);
  const size = pngSize(drawing, scale);
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Le dessin du schéma n’a pas pu être préparé pour l’image.'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawing.svg)}`;
  });
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('L’image du schéma n’a pas pu être dessinée sur ce poste.');
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/png');
  // Un canevas que le poste n'a pas pu tenir rend « data:, » : rien n'est envoyé.
  if (!url.startsWith('data:image/png')) throw new Error(PNG_TOO_LARGE);
  return { base64: url.slice(url.indexOf(',') + 1), width: canvas.width, height: canvas.height, scale };
}
