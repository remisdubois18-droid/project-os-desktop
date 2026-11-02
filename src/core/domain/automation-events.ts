/**
 * Socle d'événements du Kanban (T11a, UC-16, UC-37) : la liste fermée des événements et la marque d'origine. Règle d'or, essayée :
 * **un événement dont l'origine n'est pas `person` ne déclenche jamais une automatisation** (aucune boucle ; T12 en dépendra).
 * Noyau pur : aucune importation. Seul `card.done` est publié et lu en T11 ; les autres sont déclarés, non câblés (T12).
 */

export const CARD_EVENTS = ['card.created', 'card.moved', 'card.done', 'card.undone', 'card.archived', 'card.dueChanged', 'card.labelAdded'] as const;
export type CardEventKind = (typeof CARD_EVENTS)[number];

/** Qui a fait le geste : la personne, ou une automatisation (jamais rejouée comme une action de la personne). */
export const EVENT_ORIGINS = ['person', 'button', 'due-repeat', 'card-repeat'] as const;
export type EventOrigin = (typeof EVENT_ORIGINS)[number];

export interface CardEvent {
  kind: CardEventKind;
  origin: EventOrigin;
  projectId: string;
  itemId: string;
}

/** Vrai seulement pour un geste de la personne. */
export function triggersAutomation(event: Pick<CardEvent, 'origin'>): boolean {
  return event.origin === 'person';
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Forme d'un événement reçu : une valeur hostile (clé en trop, genre ou origine inconnus, identifiant mal formé) est refusée. */
export function parseCardEvent(value: unknown): CardEvent | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const o = value as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.length !== 4 || !['kind', 'origin', 'projectId', 'itemId'].every((k) => keys.includes(k))) return null;
  if (!(CARD_EVENTS as readonly unknown[]).includes(o.kind) || !(EVENT_ORIGINS as readonly unknown[]).includes(o.origin)) return null;
  if (typeof o.projectId !== 'string' || !ID.test(o.projectId) || typeof o.itemId !== 'string' || !ID.test(o.itemId)) return null;
  return { kind: o.kind as CardEventKind, origin: o.origin as EventOrigin, projectId: o.projectId, itemId: o.itemId };
}
