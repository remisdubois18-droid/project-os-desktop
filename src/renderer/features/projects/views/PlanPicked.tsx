/** Barre des tâches choisies dans le planning (D-942) : leur nombre, « Décaler de n jours », « Tout décocher ». Aucune écriture ici. */
import { useState } from 'react';
import { Sign } from '../../../components/icons';
import type { RowMove } from './plan-rows';
import * as M from '../gantt/gantt-messages';
import './plan-picked.css';

export interface PlanPickedProps {
  count: number;
  busy: boolean;
  /** `null` : le nombre saisi n'en est pas un. */
  onShift: (days: number | null) => void;
  /** Ranger les lignes choisies (D-945). */
  onRow: (how: RowMove) => void;
  onClear: () => void;
}

/** Nombre de jours saisi : entier non nul de −365 à 365. */
export function parseShift(text: string): number | null {
  const t = text.trim().replace(/^−/, '-');
  const n = Number(t);
  return /^[+-]?\d+$/.test(t) && n !== 0 && Math.abs(n) <= 365 ? n : null;
}

export function PlanPicked({ count, busy, onShift, onRow, onClear }: PlanPickedProps) {
  const [text, setText] = useState('1');
  return (
    <form
      className="plan-picked"
      role="group"
      aria-label={M.GROUP_REGION}
      onSubmit={(e) => {
        e.preventDefault();
        onShift(parseShift(text));
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onClear();
      }}
      data-testid="plan-picked"
    >
      <strong aria-live="polite">{M.groupCount(count)}</strong>
      <label title={M.GROUP_SHIFT_UNIT}>
        {M.GROUP_SHIFT_BY} <input type="text" inputMode="numeric" size={4} maxLength={5} value={text} onChange={(e) => setText(e.target.value)} aria-label={`${M.GROUP_SHIFT_BY}, ${M.GROUP_SHIFT_UNIT}`} data-testid="plan-picked-days" /> j
      </label>
      <button type="submit" className="btn btn-secondary btn-sm" aria-disabled={busy || undefined} data-testid="plan-picked-shift">
        {M.GROUP_SHIFT}
      </button>
      <span className="plan-picked-rows" role="group" aria-label={M.ROWS_REGION}>
        {M.ROW_BUTTONS.map(([how, sign, label]) => (
          <button key={how} type="button" className="btn btn-secondary btn-sm" aria-label={label} title={label} aria-disabled={busy || undefined} onClick={() => onRow(how)} data-testid={`plan-row-${how}`}>
            <Sign kind={sign} />
          </button>
        ))}
      </span>
      <button type="button" className="btn btn-link btn-sm" onClick={onClear} data-testid="plan-picked-clear">
        {M.GROUP_CLEAR}
      </button>
    </form>
  );
}
