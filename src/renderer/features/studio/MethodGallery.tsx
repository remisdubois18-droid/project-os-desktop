/** Galerie des méthodes (SM-12) — SQUELETTE de l'étape 1 : rien n'est construit, le composant ne rend rien. */
import type { ReactNode } from 'react';
import type { CardAction, GalleryCard, GalleryModel, PathId } from '../../../core/studio/gallery';

export function MethodGallery(_props: { gallery: GalleryModel; onPath: (id: PathId) => void; onAction: (card: GalleryCard, action: CardAction) => void; onLibrary: () => void; children?: ReactNode }) {
  return null;
}
