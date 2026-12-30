/**
 * BAO-18, étape A — section « Échéance qui se répète » de la fiche d'une **action à statuts** (UC-16 ; UC-36, UC-42). Réglage comme pour une carte (T11b) :
 * cadence en jours, jours de travail, semaines ou mois, pause, « Changer la façon de compter… », mise de côté (case décochée : jamais supprimée).
 *
 * Le geste : quand la personne passe l'action à un statut terminé **dans cette fiche** (`ItemEditor.tsx` publie sur `status-events.ts`), l'écran de cette
 * personne crée l'action suivante (`status-repeat-screen.ts`) ; un message dit la date suivante et propose « Annuler ». Une action terminée ailleurs (tableau de
 * réunion, autre poste, import) : la section propose « Créer l'action suivante » à l'ouverture. Rien n'est créé sans le geste d'une personne.
 *
 * Absente : type sans statuts (la carte garde la section de T11b), type absent de tout tableau, type sans statut terminé. Lecture seule, avec la phrase : projet clos, archivé, copie (partielle ou rendue), action
 * supprimée. L'appelant pose `key` sur l'action : aucun état de l'ancienne action n'est gardé.
 */
import { useEffect, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { dueKeyOf, repeatModeOf, RULE_EVERY_MESSAGE, type RepeatRule } from '../../../../core/domain/automation-dates';
import { templateAssigneeOf } from '../../../../core/domain/automation-repeat';
import type { DueDaysResult } from '../../../../core/domain/automation-steps';
import { findType } from '../../../../core/domain/method-model';
import { itemWritable } from '../../../../core/domain/project-writable';
import { isDoneStatus, offerNextAction, statusRepeatApplies } from '../../../../core/domain/status-repeat';
import { call, toApiError } from '../../../api/client';
import { MoreHelp } from '../../../components/MoreHelp';
import { SectionFold } from '../../../components/SectionFold';
import { useQuery } from '../../../api/hooks';
import { Button } from '../../../components/ui';
import { isCopy } from '../copy-text';
import { CadenceFields, useCadence } from '../CadenceFields';
import { DueModeChangeDialog, dueToggleState } from '../DueRepeatSection';
import { RunMessage } from '../views/AutomationsDialog';
import { confirmDueModeChange } from '../views/automation-mode-change';
import { DUE_PAUSE, DUE_REPEAT_LABEL, DUE_RESUME, DUE_SAVE, DUE_SECTION, cadenceText } from '../views/automation-due-messages';
import { REPEAT_MODE_BUTTON, REPEAT_MODE_HELP_CALENDAR, REPEAT_MODE_HELP_WORKDAY } from '../views/automation-repeat-messages';
import { loadDueDays, useAutomations, type AutomationsUi } from '../views/use-automations';
import '../views/automation.css';
import { claimRepeat, subscribeStatusReached } from './status-events';
import { RepeatRead } from './RepeatRead';
import { advanceStatus, undoStatus, type StatusNote } from './status-repeat-screen';
import { STATUS_CREATE_NEXT, STATUS_ELSEWHERE, STATUS_HELP, STATUS_HELP_TOGGLE, STATUS_NEEDS_DATE, STATUS_OFFER, STATUS_PAUSED_NOTE, STATUS_PROJECT_PAUSED_NOTE, STATUS_READ_ONLY } from './status-repeat-messages';

export interface StatusRepeatPanelProps {
  item: Item;
  def: MethodDefinition;
  projectId: string;
  ui: Pick<AutomationsUi, 'state' | 'setDueRepeat' | 'today'>;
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
  const cadence = useCadence(repeat, due);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<{ days: DueDaysResult | null } | null>(null);
  const [modeError, setModeError] = useState<string | null>(null);
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (mode && (repeat === null || due === null)) setMode(null);
  }, [mode, repeat, due]);

  const { everyValid, rule: ready } = cadence;
  const toggle = dueToggleState({ busy: busy || p.busy, canSet: writable, hasRepeat: repeat !== null, due, everyValid });
  const offer =
    writable &&
    ui.state !== null &&
    !ui.state.paused &&
    offerNextAction({ def, item, repeat, occurrences: ui.state.dueOccurrences, runs: ui.state.runs });

  const save = async (rule: RepeatRule | null, paused?: boolean) => {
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
      const daysOf = await loadDueDays(ui.today(), p.projectId);
      setModeError(null);
      setMode({ days: daysOf(who) });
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
      <SectionFold filled={repeat !== null || !!offer || p.note !== null || error !== null} heading={<h3 id={`status-repeat-title-${item.id}`}>{DUE_SECTION}</h3>}>
      {writable && (
        <div className="automation-row" data-testid="status-repeat-cadence">
          <CadenceFields cadence={cadence} repeat={repeat} due={due} testPrefix="status-repeat" />
          {repeat !== null && (
            <>
              <Button size="sm" disabled={busy || !ready.ok || !cadence.changed} onClick={() => void (ready.ok && save(ready.value))} data-testid="status-repeat-save">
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
          disabled={toggle.disabled || (repeat === null && !ready.ok)}
          aria-describedby={toggle.why === null ? (writable ? undefined : whyId) : toggle.why === RULE_EVERY_MESSAGE ? everyWhyId : whyId}
          data-testid="status-repeat-toggle"
          onChange={(e) => {
            if (!e.target.checked) void save(null);
            else if (ready.ok) void save(ready.value);
          }}
        />
        <span>{DUE_REPEAT_LABEL}</span>
      </label>
      {!writable && (
        <p id={whyId} className="small muted" data-testid="status-repeat-read-only">
          {STATUS_READ_ONLY}
        </p>
      )}
      {writable && due === null && repeat === null && (
        <p id={whyId} className="small muted">
          {STATUS_NEEDS_DATE}
        </p>
      )}
      {writable && toggle.why === RULE_EVERY_MESSAGE && (
        <p id={everyWhyId} className="small muted">
          {RULE_EVERY_MESSAGE}
        </p>
      )}
      {repeat !== null && (
        <div className="automation-editor" data-testid="status-repeat-editor">
          <p className="small" data-testid="status-repeat-summary">
            {cadenceText(repeat)}
          </p>
          {writable && <p className="small muted">{repeatModeOf(repeat.unit) === 'workday' ? REPEAT_MODE_HELP_WORKDAY : REPEAT_MODE_HELP_CALENDAR}</p>}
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
      </SectionFold>
      {mode && repeat && due !== null && (
        <DueModeChangeDialog
          repeat={repeat}
          dueOn={due}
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

/** La section, branchée : état (`useAutomations`), geste « statut terminé » de la fiche, « Créer l'action suivante », « Annuler ». */
export function StatusRepeatSection({ item, def, projectId, readOnly = false }: { item: Item; def: MethodDefinition; projectId: string; /** Fiche en consultation. */ readOnly?: boolean }) {
  const applies = statusRepeatApplies(def, item.typeKey);
  const project = useQuery(() => (applies.ok ? call('projects.get', { id: projectId }).then((d) => d?.project ?? null) : Promise.resolve(null)), [projectId, applies.ok]);
  const applicable = applies.ok && project.data != null;
  const writable = applicable && !item.deletedAt && itemWritable(project.data!, def, item.typeKey) && !isCopy(project.data!);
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

  const shown = applicable && !ui.hidden && ui.ready && ui.state !== null;
  const shownRef = useRef(shown);
  shownRef.current = shown;
  // Tant que la section n'est pas montrée, `StatusRepeatWatcher` s'en charge : jamais les deux.
  // Le geste de la personne dans cette fiche : un statut terminé atteint sur cette action.
  useEffect(
    () =>
      subscribeStatusReached((ev) => {
        if (shownRef.current && ev.projectId === live.current.projectId && ev.itemId === item.id && isDoneStatus(live.current.def, item.typeKey, ev.state)) void createRef.current();
      }),
    [item.id, item.typeKey],
  );

  useEffect(() => (shown ? claimRepeat(item.id) : undefined), [shown, item.id]);

  if (!shown || ui.state === null) return null;
  if (readOnly) return <RepeatRead itemId={item.id} state={ui.state} notes={{ repeatPaused: STATUS_PAUSED_NOTE, projectPaused: STATUS_PROJECT_PAUSED_NOTE }} />;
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
