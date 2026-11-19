/**
 * Dessin du PNG d'un schéma dans la fenêtre (chantier SCHEMAS, T4) : SVG **du noyau** (`diagramSvg`, depuis le modèle validé) →
 * image en `data:` → `canvas` → PNG en base64. Aucune fenêtre cachée, aucune requête : la politique de contenu de la fenêtre
 * (`img-src 'self' data:`) le permet telle qu'elle est. Le SVG du noyau n'a ni script, ni lien, ni ressource : le canevas n'est
 * jamais « souillé ». Le service contrôle ensuite l'image (PNG et rien d'autre, dimensions du dessin) avant de l'écrire.
 */
import { diagramSvg, pngScaleFor, type DiagramModel } from '../../../core/diagrams';

export interface DrawnPng {
  base64: string;
  width: number;
  height: number;
}

export async function drawDiagramPng(model: DiagramModel, title: string): Promise<DrawnPng> {
  const drawing = diagramSvg(model, { title });
  const scale = pngScaleFor(drawing);
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Le dessin du schéma n’a pas pu être préparé pour l’image.'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawing.svg)}`;
  });
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = drawing.width * scale;
  canvas.height = drawing.height * scale;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('L’image du schéma n’a pas pu être dessinée sur ce poste.');
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/png');
  return { base64: url.slice(url.indexOf(',') + 1), width: canvas.width, height: canvas.height };
}
