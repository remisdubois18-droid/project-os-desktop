/**
 * Section « Cartes qui se répètent » de la fenêtre « Automatisations » (T11c, UC-16) : choisir un modèle de carte de T5b, la colonne (par défaut celle des
 * cartes nouvelles), la cadence (tous les N jours, semaines ou mois), la première date et l'échéance de la carte créée (aucune, le jour même, ou N jours
 * après) ; mettre en pause ; mettre de côté (jamais supprimer). Lecture seule sans droit (projet clos, compte sans le droit de régler le tableau) : la
 * section se lit, rien ne se règle. La création elle-même se fait à l'ouverture du tableau (`use-open-repeats.ts`), pas ici. Affichage seul : l'écran
 * décide (`useAutomations`) et appelle l'API ; la validation est celle du noyau (`validateRepeat`), la phrase de refus est montrée telle quelle.
 */
import { useId, useRef, useState } from 'react';
import type { CardRepeatRecord } from '../../../../core/contracts/api/automations';
import { REPEAT_EVERY_MAX, type RepeatUnit } from '../../../../core/domain/automation-dates';
import { DUE_OFFSET_MAX, validateRepeat } from '../../../../core/domain/automation-repeat';
import { toApiError } from '../../../api/client';
import { Button, Modal } from '../../../components/ui';
import type { ButtonContext } from './automation-run';
import {
  REPEAT_ASIDE, REPEAT_CANCEL, REPEAT_COLUMN, REPEAT_COLUMN_INTAKE, REPEAT_DUE, REPEAT_DUE_AFTER, REPEAT_DUE_NONE, REPEAT_DUE_SAME, REPEAT_EDIT, REPEAT_EDITOR_EDIT, REPEAT_EDITOR_NEW, REPEAT_EVERY,
  REPEAT_FIRST, REPEAT_ILLEGIBLE, REPEAT_ILLEGIBLE_HELP, REPEAT_MODEL, REPEAT_MODEL_NONE, REPEAT_NEW, REPEAT_PAUSE, REPEAT_RESTORE, REPEAT_RESUME, REPEAT_SAVE, REPEATS_ASIDE, REPEATS_HELP,
  REPEATS_NONE, REPEATS_TITLE, repeatLine,
} from './automation-repeat-messages';
import type { AutomationsUi } from './use-automations';
import './automation.css';

type DueChoice = 'none' | 'same' | 'after';

interface EditorProps {
  initial?: CardRepeatRecord | undefined;
  board: ButtonContext;
  onSave: (r: { templateId: string; column: string; unit: RepeatUnit; every: number; firstOn: string; dueOffset: number | null }) => Promise<string | null>;
  onClose: () => void;
}

function RepeatEditor({ initial, board, onSave, onClose }: EditorProps) {
  const id = useId();
  const templates = board.templates.filter((t) => t.usable && t.archivedAt === null);
  const [templateId, setTemplateId] = useState(initial?.templateId ?? templates[0]?.id ?? '');
  const [column, setColumn] = useState(initial?.column ?? '');
  const [unit, setUnit] = useState<RepeatUnit>(initial?.unit ?? 'week');
  const [every, setEvery] = useState(String(initial?.every ?? 1));
  const [firstOn, setFirstOn] = useState(initial?.firstOn ?? '');
  const [due, setDue] = useState<DueChoice>(initial ? (initial.dueOffset === null ? 'none' : initial.dueOffset === 0 ? 'same' : 'after') : 'none');
  const [days, setDays] = useState(String(initial?.dueOffset && initial.dueOffset > 0 ? initial.dueOffset : 7));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dueOffset = due === 'none' ? null : due === 'same' ? 0 : Number(days);
  const check = validateRepeat({ unit, every: Number(every), firstOn, dueOffset });
  const save = async () => {
    if (!check.ok) return void setError(check.message);
    if (templateId === '') return void setError(REPEAT_MODEL_NONE);
    setBusy(true);
    const refused = await onSave({ templateId, column, unit, every: check.value.every, firstOn: check.value.firstOn, dueOffset: check.value.dueOffset });
    setBusy(false);
    if (refused !== null) setError(refused);
  };
  return (
    <Modal title={initial ? REPEAT_EDITOR_EDIT : REPEAT_EDITOR_NEW} onClose={onClose}>
      <div className="automation-editor" data-testid="repeat-editor">
        {templates.length === 0 && initial === undefined && <p className="small muted">{REPEAT_MODEL_NONE}</p>}
        <label>
          <span>{REPEAT_MODEL}</span>
          <select value={templateId} onChange={(e) => setTemplateId(e.target.value)} data-testid="repeat-editor-template">
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{REPEAT_COLUMN}</span>
          <select value={column} onChange={(e) => setColumn(e.target.value)} data-testid="repeat-editor-column">
            <option value="">{REPEAT_COLUMN_INTAKE}</option>
            {board.columns.filter((c) => !c.archived).map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <div className="automation-row">
          <label>
            <span>{REPEAT_EVERY}</span>
            <input type="number" min={1} max={REPEAT_EVERY_MAX} value={every} onChange={(e) => setEvery(e.target.value)} data-testid="repeat-editor-every" />
          </label>
          <label>
            <span className="sr-only">Période</span>
            <select value={unit} onChange={(e) => setUnit(e.target.value as RepeatUnit)} data-testid="repeat-editor-unit">
              <option value="day">jours</option>
              <option value="week">semaines</option>
              <option value="month">mois</option>
            </select>
          </label>
        </div>
        <label>
          <span>{REPEAT_FIRST}</span>
          <input type="date" value={firstOn} onChange={(e) => setFirstOn(e.target.value)} data-testid="repeat-editor-first" />
        </label>
        <div className="automation-row">
          <label>
            <span>{REPEAT_DUE}</span>
            <select value={due} onChange={(e) => setDue(e.target.value as DueChoice)} data-testid="repeat-editor-due">
              <option value="none">{REPEAT_DUE_NONE}</option>
              <option value="same">{REPEAT_DUE_SAME}</option>
              <option value="after">{REPEAT_DUE_AFTER}</option>
            </select>
          </label>
          {due === 'after' && (
            <label>
              <span className="sr-only">{REPEAT_DUE_AFTER}</span>
              <input type="number" min={1} max={DUE_OFFSET_MAX} value={days} onChange={(e) => setDays(e.target.value)} aria-describedby={`${id}-days`} data-testid="repeat-editor-days" />
              <span id={`${id}-days`} className="small muted">
                {REPEAT_DUE_AFTER}
              </span>
            </label>
          )}
        </div>
        {error && (
          <p className="small error" role="alert" data-testid="repeat-editor-error">
            {error}
          </p>
        )}
        <div className="automation-row">
          <Button variant="primary" disabled={busy || templates.length === 0 && initial === undefined} onClick={() => void save()} data-testid="repeat-editor-save">
            {REPEAT_SAVE}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {REPEAT_CANCEL}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function AutomationRepeatsPanel({ ui, editorBoard }: { ui: AutomationsUi; editorBoard: () => Promise<ButtonContext> }) {
  const [editor, setEditor] = useState<{ board: ButtonContext; initial?: CardRepeatRecord } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const st = ui.state;
  if (!st) return null;
  const all = st.cardRepeats;
  const active = all.filter((r) => r.archivedAt === null);
  const aside = all.filter((r) => r.archivedAt !== null);
  const canEdit = ui.writable && ui.manage;
  const nameOf = (r: CardRepeatRecord): string => ui.templateTitle(r.templateId);
  const columnLabel = (r: CardRepeatRecord): string => (r.column === '' ? REPEAT_COLUMN_INTAKE : (ui.columnLabel(r.column) ?? '—'));
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };
  const open = async (initial?: CardRepeatRecord) => {
    opener.current = document.activeElement as HTMLElement | null;
    await run(async () => setEditor({ board: await editorBoard(), ...(initial ? { initial } : {}) }));
  };
  const close = () => {
    setEditor(null);
    window.setTimeout(() => opener.current?.focus(), 0);
  };
  const rowOf = (r: CardRepeatRecord, isAside: boolean) => (
    <li key={r.id} className="automation-row" data-testid="repeat-row" data-paused={r.paused ? 'true' : 'false'}>
      <span className="automation-row-title">{r.readable ? nameOf(r) : REPEAT_ILLEGIBLE}</span>
      <span className="small muted automation-steps-line">{r.readable ? `${repeatLine(r.unit, r.every, r.firstOn, r.dueOffset)} — ${columnLabel(r)}` : REPEAT_ILLEGIBLE_HELP}</span>
      {canEdit && (
        <span className="automation-row-actions">
          {!isAside && r.readable && (
            <>
              <Button size="sm" disabled={busy} onClick={() => void open(r)} aria-label={`${REPEAT_EDIT} : ${nameOf(r)}`} data-testid="repeat-edit">
                {REPEAT_EDIT}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => ui.saveRepeat({ id: r.id, templateId: r.templateId, column: r.column, unit: r.unit, every: r.every, firstOn: r.firstOn, dueOffset: r.dueOffset, paused: !r.paused }))} data-testid="repeat-pause">
                {r.paused ? REPEAT_RESUME : REPEAT_PAUSE}
              </Button>
            </>
          )}
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => ui.setRepeatAside(r.id, !isAside))} data-testid={isAside ? 'repeat-restore' : 'repeat-aside'}>
            {isAside ? REPEAT_RESTORE : REPEAT_ASIDE}
          </Button>
        </span>
      )}
    </li>
  );
  return (
    <section data-testid="repeats-panel" aria-labelledby="repeats-title">
      <h3 id="repeats-title">{REPEATS_TITLE}</h3>
      <p className="small muted">{REPEATS_HELP}</p>
      {active.length === 0 ? <p className="muted">{REPEATS_NONE}</p> : null}
      <ul className="automation-list">{active.map((r) => rowOf(r, false))}</ul>
      {canEdit && (
        <Button size="sm" disabled={busy} onClick={() => void open()} data-testid="repeat-new">
          {REPEAT_NEW}
        </Button>
      )}
      {aside.length > 0 && (
        <>
          <h4>{REPEATS_ASIDE}</h4>
          <ul className="automation-list">{aside.map((r) => rowOf(r, true))}</ul>
        </>
      )}
      {error && (
        <p className="small error" role="alert" data-testid="repeats-error">
          {error}
        </p>
      )}
      {editor && (
        <RepeatEditor
          initial={editor.initial}
          board={editor.board}
          onClose={close}
          onSave={async (r) => {
            try {
              await ui.saveRepeat({ ...(editor.initial ? { id: editor.initial.id, paused: editor.initial.paused } : {}), ...r });
              close();
              return null;
            } catch (e) {
              return toApiError(e).message;
            }
          }}
        />
      )}
    </section>
  );
}
