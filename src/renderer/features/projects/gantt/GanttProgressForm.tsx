/**
 * Saisie de l'avancement réel d'une tâche dans la liste du Gantt (D-333, comme le formulaire « Mettre à jour les tâches » de Microsoft Project) :
 * pourcentage achevé, début réel, fin réelle. Les dates que la règle exige sont **proposées** dès que le pourcentage est tapé (`completeDraft`),
 * jamais imposées (une date tapée n'est jamais remplacée) ; « Enregistrer » contrôle par le noyau (`readDraft`) et dit le refus au bon champ. L'écriture est faite par la vue.
 */
import { useEffect, useRef, useState } from 'react';
import { askLeaveForm, useDirtyGuard } from '../../../components/leave-guard';
import * as M from './gantt-messages';
import { completeDraft, readDraft, type ProgressDraft } from './gantt-progress';
import type { ActualProgress } from '../../../../core/domain/actual-progress';

export function GanttProgressForm(props: {
  refText: string;
  initial: ProgressDraft;
  planned: { start: string; end: string } | null;
  today: string;
  busy: boolean;
  onSubmit: (value: ActualProgress) => void;
  onClose: () => void;
  /** D-337 : préfixe des repères d'essai (la fiche de la tâche emploie le même formulaire) ; absent : `gantt-progress`. */
  testPrefix?: string;
}) {
  const tp = props.testPrefix ?? 'gantt-progress';
  const [start] = useState<ProgressDraft>(props.initial);
  const [draft, setDraft] = useState<ProgressDraft>(start);
  /** Dates remplies par la proposition (jamais tapées) : refaites à chaque changement du pourcentage, retirées si elles ne sont plus exigées. */
  const [auto, setAuto] = useState<ReadonlySet<'actualStart' | 'actualEnd'>>(new Set());
  const [error, setError] = useState<{ field: keyof ProgressDraft; message: string } | null>(null);
  // La fiche s'enregistre seule, pas ce formulaire : une valeur tapée et pas envoyée est demandée avant de partir, Échap et « Fermer » compris.
  const typed = (Object.keys(draft) as (keyof ProgressDraft)[]).some((k) => draft[k] !== start[k]);
  useDirtyGuard(typed);
  const leave = async () => {
    if (!typed || (await askLeaveForm())) props.onClose();
  };
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);
  const change = (key: keyof ProgressDraft, value: string) => {
    if (error?.field === key) setError(null);
    if (key !== 'percent') {
      setAuto((a) => new Set([...a].filter((k) => k !== key)));
      return setDraft((d) => ({ ...d, [key]: value }));
    }
    // Pourcentage tapé : les dates proposées avant sont refaites ; une date tapée par la personne n'est jamais touchée (proposition au fil de la
    // frappe, jamais en quittant un champ : un champ où l'on tape ne change pas sous les doigts).
    const base: ProgressDraft = { ...draft, percent: value, ...(auto.has('actualStart') ? { actualStart: '' } : {}), ...(auto.has('actualEnd') ? { actualEnd: '' } : {}) };
    const next = completeDraft(base, props.planned, props.today);
    const filled = new Set<'actualStart' | 'actualEnd'>();
    if (base.actualStart === '' && next.actualStart !== '') filled.add('actualStart');
    if (base.actualEnd === '' && next.actualEnd !== '') filled.add('actualEnd');
    setAuto(filled);
    // Le pourcentage reste tel que tapé (la proposition ne le réécrit pas pendant la frappe).
    setDraft({ ...next, percent: value });
  };
  const field = (key: keyof ProgressDraft, label: string, testId: string, extra: { inputMode?: 'numeric'; size: number; placeholder?: string }) => (
    <label>
      {label}{' '}
      <input
        ref={key === 'percent' ? first : undefined}
        type="text"
        value={draft[key]}
        onChange={(e) => change(key, e.target.value)}
        aria-invalid={error?.field === key ? true : undefined}
        aria-describedby={error?.field === key ? `${tp}-error-${testId}` : undefined}
        data-testid={testId}
        {...extra}
      />
    </label>
  );
  return (
    <form
      className="gantt-progress-form"
      aria-label={M.progressTitle(props.refText)}
      data-testid={`${tp}-form`}
      onSubmit={(e) => {
        e.preventDefault();
        if (props.busy) return;
        const full = completeDraft(draft, props.planned, props.today);
        setDraft(full);
        const r = readDraft(full, props.today);
        if (!r.ok) return setError({ field: r.field, message: r.message });
        props.onSubmit(r.value);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          void leave();
        }
      }}
    >
      {field('percent', M.PROGRESS_PERCENT, `${tp}-percent`, { inputMode: 'numeric', size: 4 })}{' '}
      {field('actualStart', M.PROGRESS_START, `${tp}-start`, { size: 11, placeholder: 'AAAA-MM-JJ' })}{' '}
      {field('actualEnd', M.PROGRESS_END, `${tp}-end`, { size: 11, placeholder: 'AAAA-MM-JJ' })}{' '}
      <button type="submit" className="btn btn-secondary btn-sm" aria-disabled={props.busy || undefined} data-testid={`${tp}-submit`}>
        {M.PROGRESS_SUBMIT}
      </button>{' '}
      <button type="button" className="btn btn-link btn-sm" onClick={() => void leave()}>
        {M.PROGRESS_CLOSE}
      </button>
      {error && (
        <p role="alert" className="small" id={`${tp}-error-${tp}-${error.field === 'percent' ? 'percent' : error.field === 'actualStart' ? 'start' : 'end'}`} data-testid={`${tp}-error`}>
          {error.message}
        </p>
      )}
      <p className="muted small">{M.PROGRESS_HINT}</p>
    </form>
  );
}
