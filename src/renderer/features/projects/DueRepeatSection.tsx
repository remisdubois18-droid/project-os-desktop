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
import { dayOfMonth, dueKeyOf, repeatModeOf, REPEAT_EVERY_MAX, REPEAT_UNITS, RULE_EVERY_MESSAGE, type RepeatUnit } from '../../../core/domain/automation-dates';
import { templateAssigneeOf } from '../../../core/domain/automation-repeat';
import type { DueDaysResult } from '../../../core/domain/automation-steps';
import type { DueRepeatRecord } from '../../../core/contracts/api/automations';
import { findType } from '../../../core/domain/method-model';
import { toApiError } from '../../api/client';
import { Button, Modal } from '../../components/ui';
import { DueOccurrencesDialog } from './views/DueOccurrencesDialog';
import { loadDueDays, type AutomationsUi } from './views/use-automations';
import { confirmDueModeChange, otherModeUnits, previewDueModeChange, type DueModePreview } from './views/automation-mode-change';
import { REPEAT_MODE_BUTTON, REPEAT_MODE_CONFIRM, REPEAT_MODE_HELP_CALENDAR, REPEAT_MODE_HELP_WORKDAY, REPEAT_MODE_TITLE, REPEAT_CANCEL } from './views/automation-repeat-messages';
import {
  DUE_EVERY, DUE_HELP, DUE_NEEDS_DATE, DUE_ONLY_BOARD, DUE_PAUSE, DUE_PAUSED_NOTE, DUE_PROJECT_PAUSED_NOTE, DUE_REPEAT_LABEL, DUE_RESUME, DUE_SAVE, DUE_SECTION, DUE_UNIT_DAY, DUE_UNIT_MONTH,
  DUE_UNIT_WEEK, DUE_UNIT_WORKDAY, dueEveryText, previousLinkCount,
} from './views/automation-due-messages';

const DUE_UNIT_LABEL: Record<RepeatUnit, string> = { day: DUE_UNIT_DAY, workday: DUE_UNIT_WORKDAY, week: DUE_UNIT_WEEK, month: DUE_UNIT_MONTH };

/** Fenêtre du geste « Changer la façon de compter… » d'une échéance qui se répète (CAL-l, D-184 QL-3) : rien n'est calculé, l'échéance de la carte ne bouge pas. */
export function DueModeChangeDialog({
  repeat,
  dueOn,
  who,
  days,
  initial,
  error,
  busy,
  onConfirm,
  onClose,
}: {
  repeat: DueRepeatRecord;
  dueOn: string;
  who: string | null;
  days: DueDaysResult | null;
  initial?: { unit: RepeatUnit; every: number } | undefined;
  error?: string | null | undefined;
  busy?: boolean | undefined;
  onConfirm: (preview: DueModePreview) => void;
  onClose: () => void;
}) {
  const units = otherModeUnits(repeat.unit);
  const [unit, setUnit] = useState<RepeatUnit>(initial?.unit ?? units[0]!);
  const [every, setEvery] = useState(String(initial?.every ?? repeat.every));
  const preview = previewDueModeChange({ repeat, dueOn, newUnit: unit, newEvery: Number(every), who, days });
  return (
    <Modal title={REPEAT_MODE_TITLE} onClose={onClose}>
      <div className="automation-editor" data-testid="due-mode-dialog">
        <div className="automation-row">
          <label>
            <span>{DUE_EVERY}</span>
            <input type="number" min={1} max={REPEAT_EVERY_MAX} value={every} onChange={(e) => setEvery(e.target.value)} data-testid="due-mode-every" />
          </label>
          <label>
            <span className="sr-only">Période</span>
            <select value={unit} onChange={(e) => setUnit(e.target.value as RepeatUnit)} data-testid="due-mode-unit">
              {units.map((u) => (
                <option key={u} value={u}>
                  {DUE_UNIT_LABEL[u]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {preview.ok ? preview.sentences.map((t) => <p key={t} className="small">{t}</p>) : <p className="small" data-testid="due-mode-sentence">{preview.sentence}</p>}
        {error && (
          <p className="small error" role="alert" data-testid="due-mode-error">
            {error}
          </p>
        )}
        <div className="automation-row">
          {preview.ok && (
            <Button variant="primary" disabled={busy === true} onClick={() => onConfirm(preview)} data-testid="due-mode-confirm">
              {REPEAT_MODE_CONFIRM}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            {REPEAT_CANCEL}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
import './views/automation.css';

/**
 * État de la case « Répéter l’échéance » (relance 1 de CAL-l, R3) : à la création, la case est grisée sans échéance et tant que le nombre saisi est invalide
 * (la phrase des nombres est dite, jamais « 1 » envoyé à la place) ; décocher une série en service reste possible quel que soit le nombre.
 */
export function dueToggleState(a: { busy: boolean; canSet: boolean; hasRepeat: boolean; due: string | null; everyValid: boolean }): { disabled: boolean; why: string | null } {
  const why = a.hasRepeat ? null : a.due === null ? DUE_NEEDS_DATE : !a.everyValid ? RULE_EVERY_MESSAGE : null;
  return { disabled: a.busy || !a.canSet || why !== null, why };
}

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
  const [mode, setMode] = useState<{ who: string | null; days: DueDaysResult | null } | null>(null);
  const [modeError, setModeError] = useState<string | null>(null);
  const section = useRef<HTMLElement>(null);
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
  // Sans répétition, tout se choisit avant de cocher ; avec une répétition réglée, seules les unités du même mode sont proposées (le geste change la façon de compter).
  const units = repeat ? REPEAT_UNITS.filter((u) => repeatModeOf(u) === repeatModeOf(repeat.unit)) : [...REPEAT_UNITS];
  const openMode = async () => {
    if (!repeat || due === null) return;
    setBusy(true);
    setError(null);
    try {
      // La personne de la carte créée (valeur de la carte, sinon valeur par défaut du champ) et ses jours, lus pour ce projet.
      const who = templateAssigneeOf(def, item.typeKey, item.fields);
      const daysOf = await loadDueDays(ui.me, ui.today(), projectId);
      setModeError(null);
      setMode({ who, days: daysOf(who) });
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };
  const closeMode = () => {
    setMode(null);
    setModeError(null);
    window.setTimeout(() => section.current?.querySelector<HTMLElement>('[data-testid="due-mode-change"]')?.focus(), 0);
  };
  const toggle = dueToggleState({ busy, canSet, hasRepeat: repeat !== null, due, everyValid });
  // Sans échéance, la fenêtre du geste ne peut pas s'afficher : elle ne reste jamais « en attente » (relance 1, R2).
  useEffect(() => {
    if (mode && (repeat === null || due === null)) setMode(null);
  }, [mode, repeat, due]);
  const disabledWhy = due === null ? DUE_NEEDS_DATE : null;
  const why = 'card-due-why';
  const everyWhy = 'card-due-every-why';

  return (
    <section ref={section} className="card-automations due-repeat" data-testid="due-repeat" aria-labelledby="due-repeat-title">
      <h3 id="due-repeat-title">{DUE_SECTION}</h3>
      {canSet && (
        <div className="automation-row" data-testid="due-repeat-cadence">
          <label>
            <span>{DUE_EVERY}</span>
            <input type="number" min={1} max={REPEAT_EVERY_MAX} value={every} onChange={(e) => setEvery(e.target.value)} aria-invalid={!everyValid} data-testid="due-repeat-every" />
          </label>
          <label>
            <span className="sr-only">Période</span>
            <select value={unit} onChange={(e) => setUnit(e.target.value as RepeatUnit)} data-testid="due-repeat-unit">
              {units.map((u) => (
                <option key={u} value={u}>
                  {DUE_UNIT_LABEL[u]}
                </option>
              ))}
            </select>
          </label>
          {repeat !== null && (
            <>
              <Button size="sm" disabled={busy || !everyValid || (unit === repeat.unit && everyNumber === repeat.every)} onClick={() => void save({ unit, every: everyNumber, anchorDay: anchor })} data-testid="due-repeat-save">
                {DUE_SAVE}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void save({ unit: repeat.unit, every: repeat.every, anchorDay: repeat.anchorDay }, !repeat.paused)} data-testid="due-repeat-pause">
                {repeat.paused ? DUE_RESUME : DUE_PAUSE}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy || due === null} aria-describedby={due === null ? why : undefined} onClick={() => void openMode()} data-testid="due-mode-change">
                {REPEAT_MODE_BUTTON}
              </Button>
            </>
          )}
        </div>
      )}
      <label className="automation-pause">
        <input
          type="checkbox"
          checked={repeat !== null}
          disabled={toggle.disabled}
          aria-describedby={toggle.why === null ? undefined : toggle.why === DUE_NEEDS_DATE ? why : everyWhy}
          data-testid="due-repeat-toggle"
          onChange={(e) => {
            if (!e.target.checked) void save(null);
            else if (everyValid) void save({ unit, every: everyNumber, anchorDay: anchor });
          }}
        />
        <span>{DUE_REPEAT_LABEL}</span>
      </label>
      {disabledWhy && (repeat === null || canSet) && (
        <p id={why} className="small muted">
          {disabledWhy}
        </p>
      )}
      {toggle.why === RULE_EVERY_MESSAGE && canSet && (
        <p id={everyWhy} className="small muted" data-testid="due-repeat-every-why">
          {toggle.why}
        </p>
      )}
      {repeat !== null && canSet && (
        <p className="small muted" data-testid="due-repeat-mode">
          {repeatModeOf(repeat.unit) === 'workday' ? REPEAT_MODE_HELP_WORKDAY : REPEAT_MODE_HELP_CALENDAR}
        </p>
      )}
      {repeat !== null && (
        <div className="automation-editor" data-testid="due-repeat-editor">
          <p className="small" data-testid="due-repeat-summary">
            {dueEveryText(repeat.unit, repeat.every)}
            {repeat.unit === 'month' ? ` (le ${repeat.anchorDay})` : ''}
          </p>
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
      {mode && repeat && due !== null && (
        <DueModeChangeDialog
          repeat={repeat}
          dueOn={due}
          who={mode.who}
          days={mode.days}
          error={modeError}
          busy={busy}
          onClose={closeMode}
          onConfirm={(preview) => {
            void (async () => {
              setBusy(true);
              const res = await confirmDueModeChange(ui, item.id, preview);
              setBusy(false);
              if (res.ok) closeMode();
              else setModeError(res.sentence);
            })();
          }}
        />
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
