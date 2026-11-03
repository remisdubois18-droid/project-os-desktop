/**
 * « Échéance qui se répète » dans la fiche d'une carte (T11b, UC-16, UC-37) : régler tous les N jours, semaines ou mois (case « Répéter l'échéance »,
 * à décocher), mettre la répétition en pause, lire les occurrences rangées (« Mois précédents »). Lecture seule sans droit (projet clos, carte supprimée,
 * compte sans le droit de modifier la carte) : la section se lit, rien ne se règle. Le jour d'ancrage d'un mois est le jour de l'échéance de la carte.
 * L'avance elle-même se fait quand on coche « Terminé » depuis le tableau (`use-due-repeat.ts`) ; la section le dit. Aucun état de l'ancienne carte n'est
 * gardé (l'appelant pose `key={item.id}`). La case suit l'écriture au serveur : elle ne change qu'après la réponse (jamais de case « devinée »).
 */
import { useEffect, useRef, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { dayOfMonth, dueKeyOf, REPEAT_EVERY_MAX, type RepeatUnit } from '../../../core/domain/automation-dates';
import { findType } from '../../../core/domain/method-model';
import { toApiError } from '../../api/client';
import { Button } from '../../components/ui';
import { DueOccurrencesDialog } from './views/DueOccurrencesDialog';
import type { AutomationsUi } from './views/use-automations';
import {
  DUE_EVERY, DUE_HELP, DUE_NEEDS_DATE, DUE_ONLY_BOARD, DUE_PAUSE, DUE_PAUSED_NOTE, DUE_PROJECT_PAUSED_NOTE, DUE_REPEAT_LABEL, DUE_RESUME, DUE_SAVE, DUE_SECTION, DUE_UNIT_DAY, DUE_UNIT_MONTH,
  DUE_UNIT_WEEK, dueEveryText, previousLinkCount,
} from './views/automation-due-messages';
import './views/automation.css';

export function DueRepeatSection({ item, def, projectId, ui, writable }: { item: Item; def: MethodDefinition; projectId: string; ui: AutomationsUi; writable: boolean }) {
  const type = findType(def, item.typeKey);
  const dueKey = dueKeyOf(type);
  const due = dueKey && typeof item.fields[dueKey] === 'string' && item.fields[dueKey] !== '' ? (item.fields[dueKey] as string) : null;
  const repeat = ui.state?.dueRepeats.find((r) => r.cardId === item.id && r.archivedAt === null) ?? null;
  const occurrences = repeat ? (ui.state?.dueOccurrences ?? []).filter((o) => o.series === repeat.series && !o.undone) : [];
  const [unit, setUnit] = useState<RepeatUnit>(repeat?.unit ?? 'month');
  const [every, setEvery] = useState(String(repeat?.every ?? 1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previous, setPrevious] = useState(false);
  const previousRow = useRef<HTMLParagraphElement>(null);
  // La cadence affichée suit la répétition réglée (relue du serveur) ; rien ne reste de l'ancienne carte.
  useEffect(() => {
    setUnit(repeat?.unit ?? 'month');
    setEvery(String(repeat?.every ?? 1));
  }, [repeat?.series, repeat?.unit, repeat?.every]);

  const canSet = writable && ui.dueSet && !item.deletedAt;
  const everyNumber = Number(every);
  const everyValid = Number.isInteger(everyNumber) && everyNumber >= 1 && everyNumber <= REPEAT_EVERY_MAX;

  const save = async (rule: { unit: RepeatUnit; every: number; anchorDay: number } | null, paused?: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await ui.setDueRepeat(item.id, rule, paused);
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };
  const anchor = dayOfMonth(due) ?? 1;
  const disabledWhy = due === null ? DUE_NEEDS_DATE : null;
  const why = 'card-due-why';

  return (
    <section className="card-automations due-repeat" data-testid="due-repeat" aria-labelledby="due-repeat-title">
      <h3 id="due-repeat-title">{DUE_SECTION}</h3>
      <label className="automation-pause">
        <input
          type="checkbox"
          checked={repeat !== null}
          disabled={busy || !canSet || (repeat === null && due === null)}
          aria-describedby={disabledWhy ? why : undefined}
          data-testid="due-repeat-toggle"
          onChange={(e) => void (e.target.checked ? save({ unit, every: everyValid ? everyNumber : 1, anchorDay: anchor }) : save(null))}
        />
        <span>{DUE_REPEAT_LABEL}</span>
      </label>
      {disabledWhy && repeat === null && (
        <p id={why} className="small muted">
          {disabledWhy}
        </p>
      )}
      {repeat !== null && (
        <div className="automation-editor" data-testid="due-repeat-editor">
          <p className="small" data-testid="due-repeat-summary">
            {dueEveryText(repeat.unit, repeat.every)}
            {repeat.unit === 'month' ? ` (le ${repeat.anchorDay})` : ''}
          </p>
          {canSet && (
            <div className="automation-row">
              <label>
                <span>{DUE_EVERY}</span>
                <input type="number" min={1} max={REPEAT_EVERY_MAX} value={every} onChange={(e) => setEvery(e.target.value)} aria-invalid={!everyValid} data-testid="due-repeat-every" />
              </label>
              <label>
                <span className="sr-only">Période</span>
                <select value={unit} onChange={(e) => setUnit(e.target.value as RepeatUnit)} data-testid="due-repeat-unit">
                  <option value="day">{DUE_UNIT_DAY}</option>
                  <option value="week">{DUE_UNIT_WEEK}</option>
                  <option value="month">{DUE_UNIT_MONTH}</option>
                </select>
              </label>
              <Button size="sm" disabled={busy || !everyValid || (unit === repeat.unit && everyNumber === repeat.every)} onClick={() => void save({ unit, every: everyNumber, anchorDay: anchor })} data-testid="due-repeat-save">
                {DUE_SAVE}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void save({ unit: repeat.unit, every: repeat.every, anchorDay: repeat.anchorDay }, !repeat.paused)} data-testid="due-repeat-pause">
                {repeat.paused ? DUE_RESUME : DUE_PAUSE}
              </Button>
            </div>
          )}
          {repeat.paused && <p className="small muted">{DUE_PAUSED_NOTE}</p>}
          {ui.state?.paused && <p className="small muted">{DUE_PROJECT_PAUSED_NOTE}</p>}
          <p className="small muted">{DUE_ONLY_BOARD}</p>
        </div>
      )}
      {(repeat !== null || occurrences.length > 0) && (
        <p ref={previousRow}>
          <Button size="sm" variant="ghost" onClick={() => setPrevious(true)} data-testid="due-repeat-previous">
            {previousLinkCount(repeat?.unit ?? unit, occurrences.length)}
          </Button>
        </p>
      )}
      <p className="small muted">{DUE_HELP}</p>
      {error && (
        <p className="small error" role="alert" data-testid="due-repeat-error">
          {error}
        </p>
      )}
      {previous && (
        <DueOccurrencesDialog
          projectId={projectId}
          unit={repeat?.unit ?? unit}
          occurrences={occurrences}
          onClose={() => {
            setPrevious(false);
            window.setTimeout(() => previousRow.current?.querySelector('button')?.focus(), 0);
          }}
        />
      )}
    </section>
  );
}
