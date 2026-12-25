/**
 * « Vos rappels » en tête du panneau « Rappels » (D-602) : ce qui est arrivé à l'heure d'abord, puis ce qui vient. Et leur signal :
 * notification du poste (un nombre seulement), message à l'écran, une fois par instant choisi.
 */
import { useEffect, useRef, useState } from 'react';
import type { PersonalReminder } from '../../../core/contracts/api/reminders';
import { codedRef } from '../../../core/domain/qualified-ref';
import { REMINDER_COUNT_MAX } from '../../../core/contracts/api/shell';
import { call } from '../../api/client';
import type { QueryState } from '../../api/hooks';
import { ReadFailed } from '../../components/query-state';
import { useToast } from '../../components/toast';
import type { Route } from '../../shell/navigation';
import { markNotified, usePersonalReminders } from './personal-data';
import { arrivedText, isDue, momentOf, PERSONAL_TITLE, reminderText } from './personal-model';
import { NewReminder, ReminderActions, useReminderGestures } from './RemindMe';

const TICK_MS = 15_000;
/** Rappels à venir montrés d'emblée. */
const NEXT_SHOWN = 5;

export const routeOfReminder = (r: PersonalReminder): Route | null => (r.projectId && r.itemId ? { kind: 'project', projectId: r.projectId, itemId: r.itemId } : null);

export interface PersonalReminders {
  list: PersonalReminder[];
  due: PersonalReminder[];
  now: string;
  /** Lecture en échec : rien n'est compté tant que rien n'a été lu. */
  read: QueryState<PersonalReminder[]>;
}

/** Rappels et heure courante, relue toutes les 15 secondes ; signale chaque rappel à son heure. Monté une fois, avec le bouton « Rappels ». */
export function useDueReminders(onOpen: (route: Route | null) => void): PersonalReminders {
  const q = usePersonalReminders();
  const toast = useToast();
  const [now, setNow] = useState(() => new Date().toISOString());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date().toISOString()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  // Un rappel posé pour tout de suite n'attend pas le prochain tour.
  useEffect(() => setNow(new Date().toISOString()), [q.data]);
  const list = q.data ?? [];
  const due = list.filter((r) => isDue(r, now));
  const told = useRef(new Set<string>());
  const open = useRef(onOpen);
  open.current = onOpen;
  useEffect(() => {
    const fresh = due.filter((r) => !r.notified && !told.current.has(`${r.id}@${r.at}`));
    if (fresh.length === 0) return;
    for (const r of fresh) told.current.add(`${r.id}@${r.at}`);
    toast.info(arrivedText(fresh), { actions: [{ label: fresh.length === 1 && fresh[0]!.itemId ? 'Ouvrir' : 'Voir', run: () => open.current(fresh.length === 1 ? routeOfReminder(fresh[0]!) : null) }] });
    // Poste sans notification, ou interrupteur coupé : le message à l'écran et le nombre du bouton suffisent.
    call('shell.notifyPersonal', { count: Math.min(REMINDER_COUNT_MAX, fresh.length) }).catch(() => undefined);
    // Marque non écrite : le rappel sera signalé de nouveau au prochain lancement, jamais perdu.
    for (let i = 0; i < fresh.length; i += 100) markNotified(fresh.slice(i, i + 100).map((r) => r.id)).catch(() => undefined);
  });
  // Espace de travail verrouillé, l'écran ne peut plus prévenir : le poste garde l'heure du prochain rappel, rien d'autre.
  const next = list.find((r) => r.at !== null && r.at > now)?.at ?? null;
  const known = q.data !== undefined;
  useEffect(() => {
    if (known) call('shell.expectPersonal', { at: next }).catch(() => undefined);
  }, [known, next]);
  return { list, due, now, read: q };
}

export function PersonalSection({ reminders, onOpen }: { reminders: PersonalReminders; onOpen(route: Route): void }) {
  const gestures = useReminderGestures();
  const [all, setAll] = useState(false);
  const { due, list, read } = reminders;
  const next = list.filter((r) => !due.includes(r));
  const shown = [...due, ...(all ? next : next.slice(0, NEXT_SHOWN))];
  return (
    <section className="reminders-group personal" aria-label={PERSONAL_TITLE} data-testid="personal-reminders">
      <div className="personal-head">
        <h3>
          {PERSONAL_TITLE}
          {read.data ? ` (${list.length})` : ''}
        </h3>
        <NewReminder gestures={gestures} />
      </div>
      {read.failed && <ReadFailed what="vos rappels" error={read.error!} onRetry={read.reload} stale={read.data !== undefined} />}
      {shown.length > 0 && (
        <ul className="reminder-lines">
          {shown.map((r) => {
            const route = routeOfReminder(r);
            const text = (
              <>
                {r.ref && <span className="ref">{codedRef(r, r.ref)}</span>} {r.title ?? r.note}
                <span className="reminders-meta">
                  {due.includes(r) && <strong>Maintenant · </strong>}
                  {[momentOf(r), r.projectName, r.title ? r.note : ''].filter(Boolean).join(' · ')}
                </span>
              </>
            );
            return (
              <li key={r.id} data-reminder-due={due.includes(r)}>
                {route ? (
                  <button type="button" className="reminders-line" title={reminderText(r)} onClick={() => onOpen(route)}>
                    {text}
                  </button>
                ) : (
                  <span className="reminders-line reminder-free">{text}</span>
                )}
                <ReminderActions reminder={r} gestures={gestures} />
              </li>
            );
          })}
        </ul>
      )}
      {!all && next.length > NEXT_SHOWN && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAll(true)}>
          Voir les {next.length - NEXT_SHOWN} autres
        </button>
      )}
    </section>
  );
}
