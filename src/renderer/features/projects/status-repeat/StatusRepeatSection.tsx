/**
 * BAO-18, étape A — section « Échéance qui se répète » de la fiche d'une **action à statuts** (UC-16 ; UC-36, UC-42). Réglage comme pour une carte (T11b) :
 * cadence en jours, jours de travail, semaines ou mois, pause, « Changer la façon de compter… », mise de côté (case décochée : jamais supprimée).
 *
 * Le geste : quand la personne passe l'action à un statut terminé **dans cette fiche** (`ItemEditor.tsx` publie sur `status-events.ts`), l'écran de cette
 * personne crée l'action suivante (`status-repeat-screen.ts`) ; un message dit la date suivante et propose « Annuler ». Une action terminée ailleurs (tableau de
 * réunion, autre poste, import) : la section propose « Créer l'action suivante » à l'ouverture. Rien n'est créé sans le geste d'une personne.
 *
 * Absente : type sans statuts (la carte garde la section de T11b), type absent de tout tableau, type sans statut terminé, compte qui ne lit pas les
 * répétitions (une seule lecture de droits, aucun refus inscrit). Lecture seule, avec la phrase : projet clos, archivé, copie (partielle ou rendue), action
 * supprimée, compte sans le droit de régler. L'appelant pose `key` sur l'action : aucun état de l'ancienne action n'est gardé.
 */
import { useEffect, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { dayOfMonth, dueKeyOf, repeatModeOf, REPEAT_EVERY_MAX, REPEAT_UNITS, RULE_EVERY_MESSAGE, type RepeatUnit } from '../../../../core/domain/automation-dates';
import { templateAssigneeOf } from '../../../../core/domain/automation-repeat';
import type { DueDaysResult } from '../../../../core/domain/automation-steps';
import { findType } from '../../../../core/domain/method-model';
import { projectWritable } from '../../../../core/domain/project-writable';
import { isDoneStatus, offerNextAction, statusRepeatApplies } from '../../../../core/domain/status-repeat';
import { toApiError } from '../../../api/client';
import { MoreHelp } from '../../../components/MoreHelp';
import { useQuery } from '../../../api/hooks';
import { callIfAllowed } from '../../../components/permissions';
import { Button } from '../../../components/ui';
import { isCopy } from '../copy-text';
import { DueModeChangeDialog, dueToggleState } from '../DueRepeatSection';
import { RunMessage } from '../views/AutomationsDialog';
import { confirmDueModeChange } from '../views/automation-mode-change';
import { DUE_EVERY, DUE_PAUSE, DUE_REPEAT_LABEL, DUE_RESUME, DUE_SAVE, DUE_SECTION, DUE_UNIT_DAY, DUE_UNIT_MONTH, DUE_UNIT_WEEK, DUE_UNIT_WORKDAY, dueEveryText } from '../views/automation-due-messages';
import { REPEAT_MODE_BUTTON, REPEAT_MODE_HELP_CALENDAR, REPEAT_MODE_HELP_WORKDAY } from '../views/automation-repeat-messages';
import { loadDueDays, useAutomations, type AutomationsUi } from '../views/use-automations';
import '../views/automation.css';
import { subscribeStatusReached } from './status-events';
import { advanceStatus, undoStatus, type StatusNote } from './status-repeat-screen';
import { STATUS_CREATE_NEXT, STATUS_ELSEWHERE, STATUS_HELP, STATUS_HELP_TOGGLE, STATUS_NEEDS_DATE, STATUS_NO_RIGHT, STATUS_OFFER, STATUS_PAUSED_NOTE, STATUS_PROJECT_PAUSED_NOTE, STATUS_READ_ONLY } from './status-repeat-messages';

const UNIT_LABEL: Record<RepeatUnit, string> = { day: DUE_UNIT_DAY, workday: DUE_UNIT_WORKDAY, week: DUE_UNIT_WEEK, month: DUE_UNIT_MONTH };

export interface StatusRepeatPanelProps {
  item: Item;
  def: MethodDefinition;
  projectId: string;
  /** `rights.press` et `rights.create` (lus sans trace par `useAutomations`) : sans eux, « Créer l'action suivante » n'est pas proposé. */
  ui: Pick<AutomationsUi, 'state' | 'dueSet' | 'setDueRepeat' | 'me' | 'today' | 'rights'>;
  /** Projet modifiable ici, action non supprimée. */
  writable: boolean;
  note: StatusNote | null;
  busy: boolean;
  onCreate: () => void;
  onUndo: () => void;
  onCloseNote: () => void;
  messageRef: React.RefObject<HTMLDivElement | null>;
}

/** Rendu de la section (sans lecture au serveur : l'état vient de `useAutomations`). */
export function StatusRepeatPanel(p: StatusRepeatPanelProps) {
  const { item, def, ui, writable } = p;
  const dueKey = dueKeyOf(findType(def, item.typeKey));
  const due = dueKey && typeof item.fields[dueKey] === 'string' && item.fields[dueKey] !== '' ? (item.fields[dueKey] as string) : null;
  const repeat = ui.state?.dueRepeats.find((r) => r.cardId === item.id && r.archivedAt === null) ?? null;
  const [unit, setUnit] = useState<RepeatUnit>(repeat?.unit ?? 'month');
  const [every, setEvery] = useState(String(repeat?.every ?? 1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<{ who: string | null; days: DueDaysResult | null } | null>(null);
  const [modeError, setModeError] = useState<string | null>(null);
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    setUnit(repeat?.unit ?? 'month');
    setEvery(String(repeat?.every ?? 1));
  }, [repeat?.series, repeat?.unit, repeat?.every]);
  useEffect(() => {
    if (mode && (repeat === null || due === null)) setMode(null);
  }, [mode, repeat, due]);

  const canSet = writable && ui.dueSet;
  const everyNumber = Number(every);
  const everyValid = Number.isInteger(everyNumber) && everyNumber >= 1 && everyNumber <= REPEAT_EVERY_MAX;
  const anchor = dayOfMonth(due) ?? 1;
  const units = repeat ? REPEAT_UNITS.filter((u) => repeatModeOf(u) === repeatModeOf(repeat.unit)) : [...REPEAT_UNITS];
  const toggle = dueToggleState({ busy: busy || p.busy, canSet, hasRepeat: repeat !== null, due, everyValid });
  const offered =
    writable &&
    ui.state !== null &&
    !ui.state.paused &&
    offerNextAction({ def, item, repeat, occurrences: ui.state.dueOccurrences, runs: ui.state.runs });
  // Le geste réclame l'exécution et crée une action : sans ces deux droits, le bouton n'est pas proposé et la phrase le dit.
  const canCreate = !!ui.rights?.press && !!ui.rights?.create;
  const offer = offered && canCreate;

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
  const openMode = async () => {
    if (!repeat || due === null) return;
    setBusy(true);
    setError(null);
    try {
      const who = templateAssigneeOf(def, item.typeKey, item.fields);
      const daysOf = await loadDueDays(ui.me, ui.today(), p.projectId);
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
    window.setTimeout(() => section.current?.querySelector<HTMLElement>('[data-testid="status-repeat-mode-change"]')?.focus(), 0);
  };
  const whyId = `status-repeat-why-${item.id}`;
  const everyWhyId = `status-repeat-every-why-${item.id}`;

  return (
    <section ref={section} className="card-automations due-repeat" data-testid="status-repeat" aria-labelledby={`status-repeat-title-${item.id}`}>
      <h3 id={`status-repeat-title-${item.id}`}>{DUE_SECTION}</h3>
      {canSet && (
        <div className="automation-row" data-testid="status-repeat-cadence">
          <label>
            <span>{DUE_EVERY}</span>
            <input type="number" min={1} max={REPEAT_EVERY_MAX} value={every} onChange={(e) => setEvery(e.target.value)} aria-invalid={!everyValid} data-testid="status-repeat-every" />
          </label>
          <label>
            <span className="sr-only">Période</span>
            <select value={unit} onChange={(e) => setUnit(e.target.value as RepeatUnit)} data-testid="status-repeat-unit">
              {units.map((u) => (
                <option key={u} value={u}>
                  {UNIT_LABEL[u]}
                </option>
              ))}
            </select>
          </label>
          {repeat !== null && (
            <>
              <Button size="sm" disabled={busy || !everyValid || (unit === repeat.unit && everyNumber === repeat.every)} onClick={() => void save({ unit, every: everyNumber, anchorDay: anchor })} data-testid="status-repeat-save">
                {DUE_SAVE}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void save({ unit: repeat.unit, every: repeat.every, anchorDay: repeat.anchorDay }, !repeat.paused)} data-testid="status-repeat-pause">
                {repeat.paused ? DUE_RESUME : DUE_PAUSE}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy || due === null} onClick={() => void openMode()} data-testid="status-repeat-mode-change">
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
          aria-describedby={toggle.why === null ? (canSet ? undefined : whyId) : toggle.why === RULE_EVERY_MESSAGE ? everyWhyId : whyId}
          data-testid="status-repeat-toggle"
          onChange={(e) => {
            if (!e.target.checked) void save(null);
            else if (everyValid) void save({ unit, every: everyNumber, anchorDay: anchor });
          }}
        />
        <span>{DUE_REPEAT_LABEL}</span>
      </label>
      {!canSet && (
        <p id={whyId} className="small muted" data-testid="status-repeat-read-only">
          {STATUS_READ_ONLY}
        </p>
      )}
      {canSet && due === null && repeat === null && (
        <p id={whyId} className="small muted">
          {STATUS_NEEDS_DATE}
        </p>
      )}
      {canSet && toggle.why === RULE_EVERY_MESSAGE && (
        <p id={everyWhyId} className="small muted">
          {RULE_EVERY_MESSAGE}
        </p>
      )}
      {repeat !== null && (
        <div className="automation-editor" data-testid="status-repeat-editor">
          <p className="small" data-testid="status-repeat-summary">
            {dueEveryText(repeat.unit, repeat.every)}
            {repeat.unit === 'month' ? ` (le ${repeat.anchorDay})` : ''}
          </p>
          {canSet && <p className="small muted">{repeatModeOf(repeat.unit) === 'workday' ? REPEAT_MODE_HELP_WORKDAY : REPEAT_MODE_HELP_CALENDAR}</p>}
          {repeat.paused && <p className="small muted">{STATUS_PAUSED_NOTE}</p>}
          {ui.state?.paused && <p className="small muted">{STATUS_PROJECT_PAUSED_NOTE}</p>}
        </div>
      )}
      {offer && (
        <p className="automation-row" data-testid="status-repeat-offer">
          <span className="small">{STATUS_OFFER}</span>
          <Button size="sm" variant="primary" disabled={p.busy} onClick={p.onCreate} data-testid="status-repeat-create">
            {STATUS_CREATE_NEXT}
          </Button>
        </p>
      )}
      {offered && !canCreate && (
        <p className="small muted" data-testid="status-repeat-no-right">
          {STATUS_OFFER} {STATUS_NO_RIGHT}
        </p>
      )}
      <RunMessage
        note={p.note ? { text: p.note.text, undo: p.note.undo ? { run: p.note.undo.run, button: '' } : null } : null}
        messageRef={p.messageRef}
        busy={p.busy}
        onClose={p.onCloseNote}
        onUndo={p.onUndo}
      />
      {/* Reste de UX-N08 : l'explication est repliée, la case « Répéter » et la cadence restent visibles. */}
      <MoreHelp label={STATUS_HELP_TOGGLE} testId="status-repeat-help">
        <p>{STATUS_HELP}</p>
        <p>{STATUS_ELSEWHERE}</p>
      </MoreHelp>
      {error && (
        <p className="small error" role="alert" data-testid="status-repeat-error">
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
    </section>
  );
}

/** La section, branchée : droits et état (`useAutomations`), geste « statut terminé » de la fiche, « Créer l'action suivante », « Annuler ». */
export function StatusRepeatSection({ item, def, projectId }: { item: Item; def: MethodDefinition; projectId: string }) {
  const applies = statusRepeatApplies(def, item.typeKey);
  const project = useQuery(() => (applies.ok ? callIfAllowed('projects.get', { id: projectId }, projectId).then((d) => d?.project ?? null) : Promise.resolve(null)), [projectId, applies.ok]);
  const applicable = applies.ok && project.data != null;
  const writable = applicable && !item.deletedAt && projectWritable(project.data!) && !isCopy(project.data!);
  const ui = useAutomations({ projectId, viewKey: applies.ok ? applies.viewKey : '', def, skip: !applicable, writable });
  const [note, setNote] = useState<StatusNote | null>(null);
  const [busy, setBusy] = useState(false);
  const message = useRef<HTMLDivElement>(null);
  const live = useRef({ projectId, def, writable, applicable, reload: ui.reload });
  live.current = { projectId, def, writable, applicable, reload: ui.reload };
  const running = useRef(false);

  const create = async (): Promise<void> => {
    const cur = live.current;
    if (!cur.applicable || !cur.writable || running.current) return;
    running.current = true;
    setBusy(true);
    try {
      const shown = await advanceStatus({ projectId: cur.projectId, def: cur.def }, item.id, () => live.current.projectId === cur.projectId);
      if (shown) setNote(shown);
      cur.reload();
    } finally {
      running.current = false;
      setBusy(false);
      window.setTimeout(() => message.current?.focus(), 30);
    }
  };
  const createRef = useRef(create);
  createRef.current = create;

  // Le geste de la personne dans cette fiche : un statut terminé atteint sur cette action.
  useEffect(
    () =>
      subscribeStatusReached((ev) => {
        if (ev.projectId === live.current.projectId && ev.itemId === item.id && isDoneStatus(live.current.def, item.typeKey, ev.state)) void createRef.current();
      }),
    [item.id, item.typeKey],
  );

  if (!applicable || ui.hidden || !ui.ready || ui.state === null) return null;
  const undo = async () => {
    const info = note?.undo;
    if (!info) return;
    setBusy(true);
    try {
      setNote({ text: await undoStatus(projectId, info), undo: null });
      ui.reload();
    } finally {
      setBusy(false);
      window.setTimeout(() => message.current?.focus(), 30);
    }
  };
  return (
    <StatusRepeatPanel
      item={item}
      def={def}
      projectId={projectId}
      ui={ui}
      writable={writable}
      note={note}
      busy={busy}
      onCreate={() => void create()}
      onUndo={() => void undo()}
      onCloseNote={() => setNote(null)}
      messageRef={message}
    />
  );
}
