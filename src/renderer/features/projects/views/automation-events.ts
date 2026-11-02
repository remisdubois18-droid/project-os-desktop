/**
 * Concentrateur d'événements du Kanban, côté écran, sans React (T11a, socle). À ne pas confondre avec `core/domain/automation-events.ts`
 * (le noyau : liste fermée et marque d'origine). `publish` valide la forme (une forme hostile est refusée) ; `subscribe` ne remet à un abonné
 * que les événements d'origine `person` : **un événement fait par un bouton ou une répétition ne déclenche jamais rien** (aucune boucle).
 * Seul `card.done` est publié en T11 (après un « Terminé » coché par la personne, `use-done-state.ts`) ; aucun abonné n'existe en T11a (T11b lira
 * `card.done`, T12 les autres). Un événement n'est jamais publié pour ce qu'un poste reçoit d'un autre : ce concentrateur ne vit que dans l'écran qui a vu le geste.
 */
import { parseCardEvent, triggersAutomation, type CardEvent } from '../../../../core/domain/automation-events';

export type CardEventListener = (event: CardEvent) => void;

const listeners = new Set<CardEventListener>();

/** Publie un événement ; rend `false` si sa forme est refusée (rien n'est remis). Un abonné qui lève n'empêche pas les autres. */
export function publishCardEvent(raw: unknown): boolean {
  const event = parseCardEvent(raw);
  if (event === null) return false;
  if (!triggersAutomation(event)) return true; // valide, mais n'est remis à personne
  for (const l of [...listeners]) {
    try {
      l(event);
    } catch {
      /* un abonné défaillant ne bloque ni la case « Terminé » ni les autres abonnés */
    }
  }
  return true;
}

/** Abonne `listener` aux événements de la personne ; rend la fonction qui désabonne. */
export function subscribeCardEvents(listener: CardEventListener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Nombre d'abonnés (essais). */
export const cardEventSubscribers = (): number => listeners.size;
