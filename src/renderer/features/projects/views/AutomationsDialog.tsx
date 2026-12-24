/**
 * Fenêtre « Boutons et cartes qui se répètent » du tableau (T11a, UC-16, UC-37) : les boutons de tableau (et de carte, pour les régler), « Appuyer » avec **aperçu et
 * « Appliquer »**, l'interrupteur « Mettre en pause » du projet, les exécutions récentes avec « Annuler cette exécution », les lignes
 * « Interrompue » (Reprendre / Laisser, seulement pour leur auteur sur ce poste). Projet en lecture seule : la fenêtre se lit, rien ne s'appuie.
 * Affichage seul : l'écran décide (`useAutomations`) et appelle l'API. Les titres de cartes sont rendus par React, sans interprétation.
 * Focus : à l'ouverture dans la fenêtre, à la fermeture sur l'entrée de menu (par `Modal`) ; après un appui ou une annulation, sur le message de résultat.
 */
import { useRef, useState } from 'react';
import type { ButtonRecord, RunRecord } from '../../../../core/contracts/api/automations';
import { BUTTON_MAX_CARDS_TOUCHED } from '../../../../core/domain/automation-limits';
import type { ButtonScope, ButtonSpec, Plan } from '../../../../core/domain/automation-steps';
import { toApiError } from '../../../api/client';
import { Sign } from '../../../components/icons';
import { Button, formatDateTime, Modal } from '../../../components/ui';
import { ButtonEditorDialog } from './ButtonEditorDialog';
import type { AutomationsUi, PreviewState } from './use-automations';
import type { ButtonContext } from './automation-run';
import {
  AUTOMATIONS_CLOSE, AUTOMATIONS_FAILED, AUTOMATIONS_HELP, AUTOMATIONS_LOADING, AUTOMATIONS_READ_ONLY, AUTOMATIONS_TITLE, BUTTON_EDIT, BUTTON_ILLEGIBLE, BUTTON_ILLEGIBLE_HELP, BUTTON_NEW_BOARD,
  BUTTON_NEW_CARD, BUTTON_PAUSE, BUTTON_PRESS, BUTTON_READ_ONLY, BUTTON_RESTORE, BUTTON_RESUME, BUTTON_SET_ASIDE, BUTTONS_ASIDE, BUTTONS_BOARD, BUTTONS_NONE, PREVIEW_APPLY, PREVIEW_ARCHIVE_NOTE,
  PREVIEW_COMMENT_NOTE, PREVIEW_EMPTY, PREVIEW_NOTHING, PROJECT_PAUSE, PROJECT_PAUSED_NOTE, PROJECT_RESUME, RUN_CLOSE, RUN_ELSEWHERE, RUN_INTERRUPTED, RUN_LEAVE, RUN_RESUME, RUN_UNDO,
  RUN_UNDO_NOW, RUNS_NONE, RUNS_TITLE, previewCreates, previewNot, previewOverflow, previewTitle, previewWill, runDone, runLine, runRefused, undoSentence, STEP_NAMES,
} from './automation-messages';
import { DUE_RUN_LABEL } from './automation-due-messages';
import { AutomationRepeatsPanel } from './AutomationRepeatsPanel';
import './automation.css';

/* ------------------------------------------------------------------------------------------------ Message de résultat */

export interface RunNote {
  text: string;
  /** Exécution qu'on peut annuler tout de suite. */
  undo: { run: RunRecord; button: string } | null;
}

/** Zone d'état annoncée (`role="status"`) : le résultat d'un bouton et « Annuler ». Reste affichée jusqu'à sa fermeture. */
export function RunMessage({ note, onUndo, onClose, messageRef, busy }: { note: RunNote | null; onUndo: () => void; onClose: () => void; messageRef: React.RefObject<HTMLDivElement | null>; busy: boolean }) {
  return (
    <div ref={messageRef} className="automation-message" role="status" aria-live="polite" tabIndex={-1} data-testid="automation-message">
      {note && (
        <>
          <span data-testid="automation-message-text">{note.text}</span>
          {note.undo && (
            <Button size="sm" disabled={busy} onClick={onUndo} data-testid="automation-undo">
              {RUN_UNDO_NOW}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={onClose} aria-label={RUN_CLOSE}>
            <Sign kind="no" />
          </Button>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ Aperçu */

export function PlanView({ plan }: { plan: Plan }) {
  return (
    <div className="automation-preview" data-testid="automation-preview-plan">
      {plan.willDo.length === 0 ? (
        <p>{PREVIEW_EMPTY}</p>
      ) : plan.creates > 0 ? (
        <p>{previewCreates(plan.creates)}</p>
      ) : (
        <p>{previewWill(plan.willDo.length)}</p>
      )}
      <ul>
        {plan.willDo.map((w, i) => (
          <li key={w.cardId ?? i} data-testid="automation-preview-row">
            <strong>{w.ref}</strong> {w.title !== '' ? `« ${w.title} » ` : ''}: {w.lines.join(' ; ')}
            {w.skippedSteps.length > 0 && <span className="muted small"> (non appliqué : {w.skippedSteps.join(' ; ')})</span>}
          </li>
        ))}
      </ul>
      {plan.notTouched.length > 0 && (
        <>
          <p>{previewNot(plan.notTouched.length)}</p>
          <ul>
            {plan.notTouched.map((n, i) => (
              <li key={n.cardId || i} className="muted" data-testid="automation-preview-skip">
                {n.ref !== '' && <strong>{n.ref}</strong>} {n.title !== '' ? `« ${n.title} » ` : ''}: {n.why}
              </li>
            ))}
          </ul>
        </>
      )}
      {plan.overflow > 0 && <p>{previewOverflow(plan.overflow, BUTTON_MAX_CARDS_TOUCHED)}</p>}
    </div>
  );
}

export function PreviewDialog({ state, busy, onApply, onClose }: { state: PreviewState; busy: boolean; onApply: () => void; onClose: () => void }) {
  const { plan, spec } = state;
  const hasComment = spec.steps.some((s) => s.kind === 'comment');
  return (
    <Modal
      title={previewTitle(state.button.title)}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} data-testid="automation-preview-cancel">
            {PREVIEW_NOTHING}
          </Button>
          <Button variant="primary" data-autofocus disabled={busy || plan.willDo.length === 0} onClick={onApply} data-testid="automation-preview-apply">
            {PREVIEW_APPLY}
          </Button>
        </>
      }
    >
      <PlanView plan={plan} />
      {plan.archives && <p className="small">{PREVIEW_ARCHIVE_NOTE}</p>}
      {hasComment && <p className="small muted">{PREVIEW_COMMENT_NOTE}</p>}
    </Modal>
  );
}

/* ------------------------------------------------------------------------------------------------ Lignes de boutons */

function stepsLine(spec: ButtonSpec | null): string {
  if (!spec) return BUTTON_ILLEGIBLE_HELP;
  return spec.steps.map((s) => STEP_NAMES[s.kind]).join(' · ');
}

interface PressHooks {
  ui: AutomationsUi;
  onPress: (b: ButtonRecord) => void;
}

function ButtonRow({ b, ui, onPress, onEdit, busy, canManage, asideNote }: PressHooks & { b: ButtonRecord; onEdit: (b: ButtonRecord) => void; busy: boolean; canManage: boolean; asideNote: string | null }) {
  const reason = !b.spec ? BUTTON_ILLEGIBLE_HELP : ui.writable ? null : BUTTON_READ_ONLY;
  const why = `automation-why-${b.id}`;
  const aside = b.archivedAt !== null;
  return (
    <li className="automation-row" data-testid="automation-row" data-button-id={b.id}>
      <span className="automation-row-title">
        {b.title}
        {b.spec === null && <span className="muted small"> ({BUTTON_ILLEGIBLE})</span>}
        {b.paused && <span className="muted small"> · en pause</span>}
      </span>
      <span className="automation-row-actions">
        {!aside && (
          <Button size="sm" variant="primary" disabled={busy || reason !== null || b.paused} aria-describedby={reason !== null || b.paused ? why : undefined} onClick={() => onPress(b)} data-testid="automation-press">
            {BUTTON_PRESS}
          </Button>
        )}
        {canManage && b.spec !== null && !aside && (
          <Button size="sm" onClick={() => onEdit(b)} aria-label={`${BUTTON_EDIT} : ${b.title}`}>
            {BUTTON_EDIT}
          </Button>
        )}
        {canManage && !aside && (
          <Button size="sm" variant="ghost" onClick={() => void ui.setPaused(b.id, !b.paused)} aria-label={`${b.paused ? BUTTON_RESUME : BUTTON_PAUSE} : ${b.title}`}>
            {b.paused ? BUTTON_RESUME : BUTTON_PAUSE}
          </Button>
        )}
        {canManage && (
          <Button size="sm" variant="ghost" title={asideNote ?? undefined} disabled={!!asideNote} onClick={() => void ui.setAside(b.id, !aside)} aria-label={`${aside ? BUTTON_RESTORE : BUTTON_SET_ASIDE} : ${b.title}`}>
            {aside ? BUTTON_RESTORE : BUTTON_SET_ASIDE}
          </Button>
        )}
      </span>
      <span className="small muted automation-steps-line">{stepsLine(b.spec)}</span>
      {(reason !== null || b.paused) && !aside && (
        <span id={why} className="small automation-steps-line">
          {reason ?? 'Ce bouton est en pause.'}
        </span>
      )}
    </li>
  );
}

/* ------------------------------------------------------------------------------------------------ Fenêtre */

export interface AutomationsDialogProps {
  ui: AutomationsUi;
  onClose: () => void;
  /** Colonnes, modèles et étiquettes du tableau, pour l'éditeur. */
  editorBoard: () => Promise<ButtonContext>;
  /** Régler les boutons (rubrique Pilotage dans un projet partagé, D-535) ; appuyer dépend de `ui.writable`. */
  canManage?: boolean;
  /** Pourquoi mettre de côté ou remettre est grisé ; `null` : permis. */
  asideNote?: string | null;
}

export function AutomationsDialog({ ui, onClose, editorBoard, canManage = ui.writable, asideNote = null }: AutomationsDialogProps) {
  const [note, setNote] = useState<RunNote | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [editor, setEditor] = useState<{ scope: ButtonScope; initial?: ButtonRecord; board: ButtonContext } | null>(null);
  const message = useRef<HTMLDivElement>(null);
  const focusMessage = () => window.setTimeout(() => message.current?.focus(), 30);
  const st = ui.state;
  const buttons = (st?.buttons ?? []).filter((b) => b.archivedAt === null);
  const aside = (st?.buttons ?? []).filter((b) => b.archivedAt !== null);
  const titleOf = (id: string): string => st?.buttons.find((b) => b.id === id)?.title ?? '';

  const finish = (button: ButtonRecord, r: Awaited<ReturnType<AutomationsUi['press']>>) => {
    if (!r.started) setNote({ text: runRefused(button.title, r.refusal ?? 'le bouton n’a pas pu démarrer'), undo: null });
    else setNote({ text: runDone(button.title, r), undo: r.run && r.effects.cards.length > 0 ? { run: r.run, button: button.title } : null });
    focusMessage();
  };
  const startPress = async (b: ButtonRecord) => {
    if (!b.spec) return;
    setBusy(true);
    try {
      const p = await ui.preview(b, null);
      if (p) setPreview(p);
    } catch (e) {
      setNote({ text: runRefused(b.title, toApiError(e).message), undo: null });
      focusMessage();
    } finally {
      setBusy(false);
    }
  };
  const apply = async () => {
    if (!preview) return;
    const p = preview;
    setBusy(true);
    try {
      const r = await ui.press(p.button, p.spec, p.pressedId);
      setPreview(null);
      finish(p.button, r);
    } catch (e) {
      setPreview(null);
      setNote({ text: runRefused(p.button.title, toApiError(e).message), undo: null });
      focusMessage();
    } finally {
      setBusy(false);
    }
  };
  const undo = async (run: RunRecord, name: string) => {
    setBusy(true);
    try {
      const out = await ui.undo(run);
      setNote({ text: undoSentence(name, out), undo: null });
    } catch (e) {
      setNote({ text: toApiError(e).message, undo: null });
    } finally {
      setBusy(false);
      focusMessage();
    }
  };
  const openEditor = async (scope: ButtonScope, initial?: ButtonRecord) => {
    const board = await editorBoard();
    setEditor(initial ? { scope, initial, board } : { scope, board });
  };

  return (
    <Modal
      title={AUTOMATIONS_TITLE}
      onClose={onClose}
      wide
      footer={
        <Button variant="primary" onClick={onClose} data-testid="automations-close">
          {AUTOMATIONS_CLOSE}
        </Button>
      }
    >
      <div className="automations" data-testid="automations-dialog">
        <p className="small muted">{AUTOMATIONS_HELP}</p>
        {!ui.writable && <p className="small">{AUTOMATIONS_READ_ONLY}</p>}
        <RunMessage note={note} messageRef={message} busy={busy} onClose={() => setNote(null)} onUndo={() => note?.undo && void undo(note.undo.run, note.undo.button)} />
        {st === null ? (
          <p>{ui.ready ? AUTOMATIONS_FAILED : AUTOMATIONS_LOADING}</p>
        ) : (
          <>
            {canManage && (
              <p className="automation-pause">
                <Button size="sm" onClick={() => void ui.setPaused(null, !st.paused)} aria-pressed={st.paused} data-testid="automation-project-pause">
                  {st.paused ? PROJECT_RESUME : PROJECT_PAUSE}
                </Button>
                {st.paused && <span className="small">{PROJECT_PAUSED_NOTE}</span>}
              </p>
            )}
            <h3>{BUTTONS_BOARD}</h3>
            {buttons.length === 0 ? <p className="muted">{BUTTONS_NONE}</p> : null}
            <ul className="automation-list" data-testid="automation-list">
              {buttons.map((b) => (
                <ButtonRow key={b.id} b={b} ui={ui} busy={busy} canManage={canManage} asideNote={asideNote} onPress={(x) => void startPress(x)} onEdit={(x) => void openEditor(x.scope, x)} />
              ))}
            </ul>
            {canManage && (
              <div className="automation-row-actions">
                <Button size="sm" onClick={() => void openEditor('board')} data-testid="automation-new-board">
                  {BUTTON_NEW_BOARD}
                </Button>
                <Button size="sm" onClick={() => void openEditor('card')} data-testid="automation-new-card">
                  {BUTTON_NEW_CARD}
                </Button>
              </div>
            )}
            {aside.length > 0 && (
              <>
                <h3>{BUTTONS_ASIDE}</h3>
                <ul className="automation-list">
                  {aside.map((b) => (
                    <ButtonRow key={b.id} b={b} ui={ui} busy={busy} canManage={canManage} asideNote={asideNote} onPress={() => undefined} onEdit={() => undefined} />
                  ))}
                </ul>
              </>
            )}
            <AutomationRepeatsPanel ui={ui} canManage={canManage} editorBoard={editorBoard} />
            <h3>{RUNS_TITLE}</h3>
            {st.runs.length === 0 ? <p className="muted">{RUNS_NONE}</p> : null}
            <ul className="automation-list" data-testid="automation-runs">
              {st.runs.map((r) => {
                const name = r.sourceKind === 'due' ? DUE_RUN_LABEL : titleOf(r.sourceId);
                const button = st.buttons.find((b) => b.id === r.sourceId);
                const mine = r.mine && r.startedStation !== '' && r.startedStation === ui.station;
                return (
                  <li key={r.id} className="automation-row" data-testid="automation-run" data-status={r.status}>
                    <span className="automation-row-title">{runLine(name || '—', r.status, r.startedBy, formatDateTime(r.startedAt))}</span>
                    <span className="automation-row-actions">
                      {(r.status === 'done' || r.status === 'partial') && r.effects !== null && ui.writable && (
                        <Button size="sm" disabled={busy} onClick={() => void undo(r, name)} aria-label={`${RUN_UNDO} : ${name}`} data-testid="automation-run-undo">
                          {RUN_UNDO}
                        </Button>
                      )}
                      {r.status === 'started' && mine && button?.spec && ui.writable && (
                        <>
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                              setBusy(true);
                              void ui.resume(button, button.spec!, r).then((out) => finish(button, out)).finally(() => setBusy(false));
                            }}
                            data-testid="automation-run-resume"
                          >
                            {RUN_RESUME}
                          </Button>
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void ui.leave(r)} data-testid="automation-run-leave">
                            {RUN_LEAVE}
                          </Button>
                        </>
                      )}
                    </span>
                    {r.status === 'started' && mine && r.sourceKind === 'due' && ui.writable && (
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void ui.leave(r)} data-testid="automation-run-leave">
                        {RUN_LEAVE}
                      </Button>
                    )}
                    {r.status === 'started' && !mine && <span className="small muted automation-steps-line">{RUN_ELSEWHERE}</span>}
                    {r.status === 'started' && mine && <span className="small automation-steps-line">{RUN_INTERRUPTED}</span>}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
      {preview && <PreviewDialog state={preview} busy={busy} onApply={() => void apply()} onClose={() => setPreview(null)} />}
      {editor && (
        <ButtonEditorDialog
          scope={editor.scope}
          initial={editor.initial ? { id: editor.initial.id, title: editor.initial.title, spec: editor.initial.spec } : undefined}
          columns={editor.board.columns}
          templates={editor.board.templates}
          labelNames={editor.board.labels.map((l) => l.name)}
          onClose={() => setEditor(null)}
          onSave={async (title, spec) => {
            try {
              await ui.save({ ...(editor.initial ? { id: editor.initial.id } : {}), scope: editor.scope, title, spec });
              setEditor(null);
              return null;
            } catch (e) {
              return toApiError(e).message;
            }
          }}
        />
      )}
    </Modal>
  );
}

