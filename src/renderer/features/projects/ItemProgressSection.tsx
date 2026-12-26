/**
 * Section « Avancement réel » de la fiche d'une tâche (D-337, limite de D-333 levée : la saisie n'était offerte que dans la liste du Gantt). Même
 * formulaire que le Gantt (`GanttProgressForm` : valeurs proposées dès la frappe du pourcentage, règles du noyau au bon champ), même écriture
 * (`items.setProgress`) ; la fiche se relit d'elle-même (l'écriture inscrit un événement sur l'élément).
 *
 * Montrée pour un élément daté (`planningSpan`) ou qui a déjà un avancement ; une tâche qui a des sous-éléments dit que le sien se calcule (comme
 * dans le Gantt) et n'offre pas la saisie ; un élément supprimé : lecture seule.
 */
import { useRef, useState } from 'react';
import { useFocusKept } from '../../components/focus-kept';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { isDone, isEmptyProgress, progressOf, type ActualProgress } from '../../../core/domain/actual-progress';
import { isMilestoneType } from '../../../core/domain/link-timing';
import { planningSpan } from '../../../core/domain/workday-spans';
import { call } from '../../api/client';
import { GanttProgressForm } from './gantt/GanttProgressForm';
import { draftOf } from './gantt/gantt-progress';
import * as M from './gantt/gantt-messages';

export const PROGRESS_SECTION_TITLE = 'Avancement réel';
export const PROGRESS_SECTION_NONE = 'Rien de saisi : 0 %, ni début ni fin réels.';
export const PROGRESS_SECTION_EDIT = 'Saisir l’avancement…';

/** Vrai quand la section a quelque chose à montrer pour cet élément. */
export function showsProgress(def: MethodDefinition, item: Item): boolean {
  return planningSpan(def, item) !== null || !isEmptyProgress(progressOf(item));
}

/**
 * Texte de l'avancement saisi : « 40 %, commencée le 12/01/2026 ». Un élément terminé vaut 100 %, comme dans le Gantt (`shownPercent`) : la phrase dit
 * les dates réelles qui manquent, et l'avancement saisi avant s'il en était resté là.
 */
export function progressSummary(p: ActualProgress, done: boolean): string {
  if (done) {
    const dates = [p.actualStart ? `commencé le ${formatDateFr(p.actualStart)}` : null, p.actualEnd ? `fini le ${formatDateFr(p.actualEnd)}` : null];
    const missing = !p.actualStart ? 'Début et fin réels non saisis.' : !p.actualEnd ? 'Fin réelle non saisie.' : null;
    const typed = p.percentComplete > 0 && p.percentComplete < 100 ? `Dernier avancement saisi : ${p.percentComplete} %.` : null;
    return [`${['Élément terminé : 100 %', ...dates].filter(Boolean).join(', ')}.`, missing, typed].filter(Boolean).join(' ');
  }
  if (isEmptyProgress(p)) return PROGRESS_SECTION_NONE;
  return [`${p.percentComplete} %`, p.actualStart ? `commencée le ${formatDateFr(p.actualStart)}` : null, p.actualEnd ? `finie le ${formatDateFr(p.actualEnd)}` : null].filter(Boolean).join(', ') + '.';
}

export function ItemProgressSection({ item, def, items, readOnly = false }: { item: Item; def: MethodDefinition; items: readonly Item[]; /** Fiche en consultation : la valeur seule. */ readOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const section = useRef<HTMLElement>(null);
  useFocusKept(section, '[data-testid="item-progress-open"]');
  if (!showsProgress(def, item)) return null;
  const hasChildren = items.some((i) => i.parentId === item.id && !i.deletedAt);
  const span = planningSpan(def, item);
  const planned = span ? (isMilestoneType(def, item.typeKey) ? { start: span.end, end: span.end } : span) : null;
  const save = async (value: ActualProgress) => {
    setBusy(true);
    setMessage(null);
    try {
      await call('items.setProgress', { id: item.id, ...value });
      setOpen(false);
      setMessage({ text: M.progressSaved(item.ref, value), error: false });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : String(e), error: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section ref={section} data-testid="item-progress" aria-label={PROGRESS_SECTION_TITLE}>
      <h3>{PROGRESS_SECTION_TITLE}</h3>
      {hasChildren ? (
        <p className="small muted">{M.PROGRESS_PARENT}</p>
      ) : (
        <>
          <p className="small" data-testid="item-progress-value">
            {progressSummary(progressOf(item), isDone(def, item))}
          </p>
          {!item.deletedAt && !readOnly && !open && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(true)} disabled={busy} data-testid="item-progress-open">
              {PROGRESS_SECTION_EDIT}
            </button>
          )}
          {open && !readOnly && (
            <GanttProgressForm
              refText={item.ref}
              initial={draftOf(progressOf(item))}
              planned={planned}
              today={toIsoDate(new Date())}
              busy={busy}
              onSubmit={(value) => void save(value)}
              onClose={() => setOpen(false)}
              testPrefix="item-progress"
            />
          )}
        </>
      )}
      {message && (
        <p className="small" role={message.error ? 'alert' : 'status'} data-testid="item-progress-message">
          {message.text}
        </p>
      )}
    </section>
  );
}
