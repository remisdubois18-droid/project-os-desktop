/**
 * Fenêtre « +N autres » du Calendrier (T8, UC-16) : tous les éléments d'un jour que le filtre commun retient, chacun un bouton qui
 * ouvre la fiche. `Modal` garde le focus dedans, ferme à Échap et le rend au déclencheur ; quand le déclencheur a disparu (filtre
 * changé, élément déplacé), `Modal` rend le focus à la page : le repli sur un contrôle visible (le bouton du mode courant) est codé ici.
 */
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { dayLongName } from '../../../../core/domain/calendar-weeks';
import { stateCategory } from '../../../../core/domain/method-model';
import type { MeetingHoursById } from '../../../api/meeting-hours';
import { Sign } from '../../../components/icons';
import { MeetingTime } from '../../../components/MeetingTime';
import { Modal } from '../../../components/ui';
import { LATE_WORD, dialogTitle } from './calendar-messages';
import './calendar-week.css';

export interface CalendarDayDialogProps {
  iso: string;
  items: readonly Item[];
  defOf: (item: Item) => MethodDefinition;
  colorOf?: (item: Item) => string;
  /** Marque devant le titre (le projet). */
  before?: (item: Item) => ReactNode;
  late: ReadonlySet<string>;
  /** Éléments bloqués et le mot de leur statut. */
  blocked: ReadonlyMap<string, string>;
  /** Heures des réunions, écrites devant leur titre. */
  hours?: MeetingHoursById | undefined;
  /** Éléments interrompus ce jour-là. */
  paused?: ReadonlySet<string> | undefined;
  onClose: () => void;
  /** Ouvre la fiche : la fenêtre est déjà fermée (pas de pile de fenêtres). */
  onOpenItem: (item: Item) => void;
}

export function CalendarDayDialog({ iso, items, defOf, colorOf, before, late, blocked, hours, paused, onClose, onOpenItem }: CalendarDayDialogProps) {
  // Plus aucun élément à lister (le filtre a changé pendant que la fenêtre était ouverte) : elle se ferme.
  useEffect(() => {
    if (items.length === 0) onClose();
  }, [items.length, onClose]);
  return (
    <Modal title={dialogTitle(dayLongName(iso), items.length)} onClose={onClose}>
      <ul className="calendar-day-list" data-testid="calendar-day-list">
        {items.map((i) => {
          const cat = stateCategory(defOf(i), i.typeKey, i.state);
          const isLate = late.has(i.id);
          return (
            <li key={i.id} data-item-ref={i.ref}>
              <button
                type="button"
                className={cat === 'done' || cat === 'cancelled' ? 'closed' : undefined}
                style={{ borderLeftColor: colorOf?.(i) }}
                onClick={() => onOpenItem(i)}
              >
                {blocked.has(i.id) && <span className="blocked-word" data-blocked="true"><Sign kind="blocked" />{blocked.get(i.id)} </span>}
                {isLate && <span className="overdue-word" data-overdue="true">{LATE_WORD} </span>}
                {before?.(i)}
                <MeetingTime hours={hours?.get(i.id)} date={iso} />
                <span className={before ? 'sr-only' : 'ref'}>{i.ref}</span> {i.title}
                {paused?.has(i.id) && <span className="muted"> (interrompue ce jour)</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

/**
 * Focus après la fermeture de la fenêtre : au bouton « +N autres » du même jour s'il existe encore (`Modal` le fait déjà), sinon au
 * contrôle de repli (bouton du mode courant). Appelé après chaque rendu où `openDay` passe à `null`.
 */
export function useDayDialogFocus(openDay: string | null, fallback: RefObject<HTMLElement | null>, moreSelector: (iso: string) => string): void {
  const last = useRef<string | null>(null);
  useEffect(() => {
    const closed = last.current;
    last.current = openDay;
    if (openDay !== null || closed === null) return;
    const active = document.activeElement;
    const trigger = document.querySelector<HTMLElement>(moreSelector(closed));
    if (trigger) {
      if (active !== trigger) trigger.focus();
      return;
    }
    if (!active || active === document.body || !active.isConnected) fallback.current?.focus();
  }, [openDay, fallback, moreSelector]);
}
