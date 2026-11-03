/**
 * Câblage des événements de la personne pour les règles automatiques (T12a). Le concentrateur de T11 (`automation-events.ts`) porte les genres
 * d'événement et la règle d'or (une origine autre que `person` ne déclenche rien) ; il ne dit pas **quelle étiquette** vient d'être posée. Ce petit
 * fichier ajoute cette seule information, sans toucher au socle : l'étiquette est notée juste avant la publication et reprise, une seule fois, par
 * l'abonné (les abonnés sont appelés de façon synchrone dans `publishCardEvent`). Rien n'est publié pour ce qu'un poste reçoit d'un autre, ni pour
 * un geste groupé, une copie, un collage, une restauration, un tri, un bouton ou une règle.
 */
import { publishCardEvent } from './automation-events';

const posed = new Map<string, string>();

/** Reprend (une seule fois) l'étiquette que l'on vient de poser sur cette carte. */
export function takeLabelPosed(itemId: string): string | undefined {
  const id = posed.get(itemId);
  posed.delete(itemId);
  return id;
}

/** Une carte vient d'être **créée** par la personne (ajout rapide), déjà rangée. */
export function publishCardCreated(projectId: string, itemId: string): void {
  publishCardEvent({ kind: 'card.created', origin: 'person', projectId, itemId });
}

/** Une carte vient d'être **rangée** par la personne (glisser-déposer, Alt+flèches, menu). */
export function publishCardMoved(projectId: string, itemId: string): void {
  publishCardEvent({ kind: 'card.moved', origin: 'person', projectId, itemId });
}

/** Une étiquette vient d'être **posée** par la personne sur une carte (fiche ou fenêtre des étiquettes). */
export function publishLabelPosed(projectId: string, itemId: string, labelId: string): void {
  posed.set(itemId, labelId);
  try {
    publishCardEvent({ kind: 'card.labelAdded', origin: 'person', projectId, itemId });
  } finally {
    posed.delete(itemId);
  }
}
