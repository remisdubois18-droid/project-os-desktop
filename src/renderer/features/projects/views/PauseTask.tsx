/**
 * « Interrompre la tâche… » (FN-11, D-1555) : le jour de l'arrêt, le jour de la reprise, et la fin qui en découle, dite avant d'enregistrer. Le même
 * formulaire sous « Avancement » du planning et dans la fiche ; l'écriture est faite par l'écran qui le montre.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { formatDateFr } from '../../../../core/domain/dates';
import { schedulingOf } from '../../../../core/domain/task-constraint';
import { pausesCode, pausesIn, pauseText, resumeDay, type TaskPause } from '../../../../core/domain/task-pauses';
import { planningSpan } from '../../../../core/domain/workday-spans';
import type { WorkCalendar } from '../../../../core/domain/workdays';
import { askLeaveForm, useDirtyGuard } from '../../../components/leave-guard';
import type { DatePlan } from '../gantt/gantt-model';
import { limitWarnings } from '../scheduling-text';
import { canPause, PAUSE_NO_EFFECT, PAUSE_OPEN, PAUSE_OPEN_AGAIN, planPauses, planTyped } from './pause-plan';

export type PausePlanned = Extract<DatePlan, { ok: true }>;

export interface PauseTaskProps {
  def: MethodDefinition;
  item: Item | undefined;
  /** Jours de travail de la tâche ; `null` : pas lus. */
  calendar: WorkCalendar | null;
  busy: boolean;
  /** Lit les jours de travail avant d'ouvrir (la fiche ne les a pas). */
  onOpen?: () => void;
  /** Le formulaire reste ouvert, saisie gardée, tant que rien n'est écrit ; il se vide dès que les interruptions de la tâche changent. */
  onPlan: (plan: PausePlanned) => void;
}

export function PauseTask({ def, item, calendar, busy, onOpen, onPlan }: PauseTaskProps) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!canPause(def, item)) return null;
  if (!open)
    return (
      <button type="button" className="btn btn-link btn-sm" disabled={busy} onClick={() => (onOpen?.(), setOpen(true))} data-testid="pause-open">
        {item.pauses ? PAUSE_OPEN_AGAIN : PAUSE_OPEN}
      </button>
    );
  return <PauseForm {...{ def, item, calendar, busy, onPlan }} onClose={close} />;
}

function PauseForm({ def, item, calendar, busy, onPlan, onClose }: Omit<PauseTaskProps, 'item' | 'onOpen'> & { item: Item; onClose: () => void }) {
  const [stop, setStop] = useState('');
  const [resume, setResume] = useState('');
  const [edited, setEdited] = useState<TaskPause | null>(null);
  const [error, setError] = useState('');
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), [edited]);
  const written = pausesCode(item.pauses ?? []);
  const shown = useRef(written);
  useEffect(() => {
    if (shown.current !== written) onClose();
  }, [written, onClose]);
  const [from, to] = edited ? [edited.from, resumeDay(edited)] : ['', ''];
  const typed = stop !== from || resume !== to;
  useDirtyGuard(typed);
  const leave = async () => {
    if (!typed || (await askLeaveForm())) onClose();
  };
  const span = planningSpan(def, item)!;
  const plan = stop && resume ? planTyped(def, item, calendar, stop, resume, edited) : null;
  const send = (p: DatePlan) => (p.ok ? onPlan(p) : setError(p.why));
  const say = (p: PausePlanned): string => [`La tâche finira le ${formatDateFr(p.end)}, au lieu du ${formatDateFr(span.end)}.`, ...limitWarnings(item.ref, schedulingOf(item), p, calendar)].join(' ');
  return (
    <form
      className="gantt-progress-form"
      aria-label={`Interruption de ${item.ref}`}
      data-testid="pause-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) send(planTyped(def, item, calendar, stop, resume, edited));
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        void leave();
      }}
    >
      {item.pauses && (
        <ul className="small">
          {item.pauses.map((p) => (
            <li key={p.from} data-testid="pause-line">
              {pauseText(p)}
              {pausesIn(span, [p]).length === 0 && <span className="muted"> ({PAUSE_NO_EFFECT})</span>}{' '}
              <button type="button" className="btn btn-link btn-sm" aria-label={`Changer : ${pauseText(p)}`} onClick={() => (setEdited(p), setStop(p.from), setResume(resumeDay(p)), setError(''))}>
                Changer
              </button>{' '}
              <button type="button" className="btn btn-link btn-sm" aria-label={`Retirer : ${pauseText(p)}`} aria-disabled={busy || undefined} onClick={() => !busy && send(planPauses(def, item, calendar, item.pauses!.filter((x) => x !== p)))} data-testid="pause-remove">
                Retirer
              </button>
            </li>
          ))}
        </ul>
      )}
      <label>
        Arrêt le <input ref={first} type="date" min="2000-01-01" max="2999-12-31" value={stop} onChange={(e) => (setStop(e.target.value), setError(''))} data-testid="pause-stop" />
      </label>{' '}
      <label>
        Reprise le <input type="date" min="2000-01-01" max="2999-12-31" value={resume} onChange={(e) => (setResume(e.target.value), setError(''))} data-testid="pause-resume" />
      </label>{' '}
      <button type="submit" className="btn btn-secondary btn-sm" aria-disabled={busy || undefined} data-testid="pause-submit">
        {edited ? 'Changer l’interruption' : 'Interrompre'}
      </button>{' '}
      <button type="button" className="btn btn-link btn-sm" onClick={() => void leave()}>
        Fermer
      </button>
      <p className="small" role="status" data-testid="pause-preview">
        {error ? '' : plan?.ok ? say(plan) : ''}
      </p>
      {error && (
        <p className="small" role="alert" data-testid="pause-error">
          {error}
        </p>
      )}
      <p className="muted small">Le jour de l’arrêt n’est plus travaillé, celui de la reprise l’est de nouveau. La quantité de travail reste la même. Si vous déplacez la tâche, l’interruption garde ses dates.</p>
    </form>
  );
}
