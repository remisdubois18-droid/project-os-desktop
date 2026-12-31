/** Panneau « Recalculer le planning » (D-323, D-337) : ce que la vue propose, avant « Appliquer ». Aucun calcul ni écriture ici. */
import type { RefObject } from 'react';
import * as M from './gantt-messages';
import type { RescheduleMode, RescheduleProposal } from './gantt-reschedule';

export interface GanttRecalc {
  mode: RescheduleMode;
  late: boolean;
  proposal: RescheduleProposal;
  /** Le planning a changé depuis l'ouverture : la proposition vient d'être refaite. */
  changed?: boolean;
}

export interface GanttRecalcPanelProps {
  viewKey: string;
  recalc: GanttRecalc;
  title: RefObject<HTMLHeadingElement | null>;
  /** Raison pour laquelle « Appliquer » est grisé ; `null` : il ne l'est pas. */
  note: string | null;
  /** Boutons pendant une écriture : `aria-disabled`, jamais `disabled`. */
  paused: { 'aria-disabled': true | undefined };
  whenFree: (go: () => void) => () => void;
  onPropose: (mode: RescheduleMode, late?: boolean) => void;
  onApply: () => void;
  onClose: () => void;
}

export function GanttRecalcPanel({ viewKey, recalc, title, note, paused, whenFree, onPropose, onApply, onClose }: GanttRecalcPanelProps) {
  return (
    <div className="gantt-recalc" data-testid="gantt-recalc">
      <section aria-labelledby={`gantt-recalc-title-${viewKey}`} className="gantt-recalc-panel" data-testid="gantt-recalc-panel">
        <h3 className="small" id={`gantt-recalc-title-${viewKey}`} ref={title} tabIndex={-1}>
          {M.RESCHEDULE_TITLE}
        </h3>
        <p className="muted small">{M.RESCHEDULE_INTRO}</p>
        <fieldset>
          <legend className="small">{M.RESCHEDULE_MODE_LEGEND}</legend>
          {(['push', 'asap'] as const).map((mode) => (
            <label key={mode} className="small gantt-recalc-mode">
              <input type="radio" name={`gantt-recalc-mode-${viewKey}`} value={mode} checked={recalc.mode === mode} {...paused} onChange={whenFree(() => onPropose(mode))} data-testid={`gantt-recalc-${mode}`} />{' '}
              {mode === 'push' ? M.RESCHEDULE_MODE_PUSH : M.RESCHEDULE_MODE_ASAP}
            </label>
          ))}
        </fieldset>
        <p className="small">
          <label>
            <input type="checkbox" checked={recalc.late} {...paused} onChange={whenFree(() => onPropose(recalc.mode, !recalc.late))} aria-describedby={`gantt-recalc-late-hint-${viewKey}`} data-testid="gantt-recalc-late" />{' '}
            {M.RESCHEDULE_LATE}
          </label>{' '}
          <span className="muted" id={`gantt-recalc-late-hint-${viewKey}`}>
            {M.RESCHEDULE_LATE_HINT}
          </span>
        </p>
        <p className="muted small">{M.RESCHEDULE_FIXED_RULE}</p>
        {recalc.changed && (
          <p role="alert" data-testid="gantt-recalc-changed">
            {M.RESCHEDULE_CHANGED}
          </p>
        )}
        {!recalc.proposal.ok ? (
          <p role="alert" data-testid="gantt-recalc-refused">
            {recalc.proposal.why}
          </p>
        ) : (
          <div data-testid="gantt-recalc-result">
            <p data-testid="gantt-recalc-sentence">
              {recalc.proposal.lines.length === 0 ? M.RESCHEDULE_NOTHING : M.rescheduleCount(recalc.proposal.lines.length)} {M.rescheduleFinish(recalc.proposal.finishBefore, recalc.proposal.finishAfter)}
            </p>
            {recalc.proposal.lines.length > 0 && (
              <table className="table gantt-table" data-testid="gantt-recalc-table">
                <caption className="small">{M.RESCHEDULE_TITLE}</caption>
                <thead>
                  <tr>
                    <th scope="col">{M.RESCHEDULE_COL_TASK}</th>
                    <th scope="col">{M.RESCHEDULE_COL_BEFORE}</th>
                    <th scope="col">{M.RESCHEDULE_COL_AFTER}</th>
                    <th scope="col">{M.RESCHEDULE_COL_SHIFT}</th>
                  </tr>
                </thead>
                <tbody>
                  {recalc.proposal.lines.map((l) => (
                    <tr key={l.id}>
                      <th scope="row">{l.ref}</th>
                      <td>{M.rescheduleSpan(l.before, l.halves?.before)}</td>
                      <td>{M.rescheduleSpan(l.after, l.halves?.after)}</td>
                      <td>
                        {M.rescheduleShift(l.days)}
                        {l.actual && !l.late && <span className="muted"> ({M.ACTUAL_MOVE})</span>}
                        {l.late && <span className="muted"> ({M.LATE_MOVE})</span>}
                        {l.constrained && <span className="muted"> ({M.CONSTRAINED_MOVE})</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {recalc.proposal.kept.length > 0 && (
              <ul className="small" data-testid="gantt-recalc-kept">
                {recalc.proposal.kept.map((k) => (
                  <li key={k.ref}>{M.rescheduleKept(k)}</li>
                ))}
              </ul>
            )}
            {(recalc.proposal.ignoredLinks > 0 || recalc.proposal.note) && (
              <p className="muted small">{[M.rescheduleIgnored(recalc.proposal.ignoredLinks), recalc.proposal.note ?? ''].filter((x) => x !== '').join(' ')}</p>
            )}
          </div>
        )}
        <div className="gantt-recalc-actions">
          {recalc.proposal.ok && recalc.proposal.lines.length > 0 && (
            <button type="button" className="btn btn-primary btn-sm" onClick={whenFree(onApply)} title={note ?? undefined} disabled={note !== null} {...paused} data-testid="gantt-recalc-apply">
              {M.RESCHEDULE_APPLY}
            </button>
          )}{' '}
          <button type="button" className="btn btn-link btn-sm" onClick={onClose} data-testid="gantt-recalc-close">
            {M.RESCHEDULE_CLOSE}
          </button>
        </div>
      </section>
    </div>
  );
}
