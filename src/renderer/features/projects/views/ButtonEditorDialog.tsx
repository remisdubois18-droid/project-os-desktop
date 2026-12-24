/**
 * Fenêtre « Nouveau bouton » / « Modifier le bouton » (T11a, UC-16) : un nom, ce que vise le bouton (pour un bouton de tableau), puis des gestes
 * **choisis dans un menu**, jamais un texte qui s'exécute. La validation est celle du noyau (`validateSpec`) : un nom ou un commentaire trop long
 * est refusé avec sa phrase, jamais coupé. Affichage seul : l'écran décide et enregistre.
 */
import { useId, useState } from 'react';
import { validateButtonName, validateSpec, type ButtonScope, type ButtonSpec, type Step, type StepKind, STEP_KINDS } from '../../../../core/domain/automation-steps';
import { BUTTON_MAX_STEPS } from '../../../../core/domain/automation-limits';
import { useLockGuard } from '../../../components/leave-guard';
import { Button, Modal } from '../../../components/ui';
import { PersonInput } from '../../../components/PersonInput';
import { usePeople } from '../../../components/people-context';
import {
  EDITOR_ADD_STEP, EDITOR_AIM, EDITOR_AIM_COLUMN, EDITOR_AIM_DONE, EDITOR_AIM_NEW, EDITOR_CANCEL, EDITOR_COLUMN, EDITOR_HELP, EDITOR_NAME, EDITOR_NO_STEP, EDITOR_REMOVE_STEP,
  EDITOR_SAVE, EDITOR_STEPS, EDITOR_TEMPLATE, EDITOR_TITLE_EDIT, EDITOR_TITLE_NEW, STEP_COMMENT_TEXT, STEP_DAYS, STEP_DONE_OFF, STEP_DONE_ON, STEP_DUE_CLEAR, STEP_LABEL_ADD,
  STEP_LABEL_NAME, STEP_LABEL_REMOVE, STEP_NAMES, STEP_PERSON_NAME, STEP_WHO, STEP_WHO_ME, STEP_WHO_NONE, STEP_WHO_PERSON,
} from './automation-messages';

export interface EditorColumn {
  id: string;
  label: string;
  archived: boolean;
}
export interface EditorTemplate {
  id: string;
  title: string;
  usable: boolean;
  archivedAt: string | null;
}
export interface ButtonEditorProps {
  scope: ButtonScope;
  initial?: { id: string; title: string; spec: ButtonSpec | null } | undefined;
  columns: readonly EditorColumn[];
  templates: readonly EditorTemplate[];
  labelNames: readonly string[];
  /** Enregistre ; rend la phrase d'échec, ou `null` si c'est fait (la fenêtre se ferme alors). */
  onSave: (title: string, spec: ButtonSpec) => Promise<string | null>;
  onClose: () => void;
}

/** Brouillon d'un geste : champs de formulaire en texte, convertis en geste du noyau au moment d'enregistrer. */
interface Draft {
  kind: StepKind;
  column: string;
  done: 'on' | 'off';
  mode: 'add' | 'remove';
  label: string;
  days: string;
  clear: boolean;
  who: 'me' | 'none' | 'person';
  person: string;
  text: string;
}

const blank = (kind: StepKind, firstColumn: string, firstLabel: string): Draft => ({ kind, column: firstColumn, done: 'on', mode: 'add', label: firstLabel, days: '7', clear: false, who: 'me', person: '', text: '' });

function toDraft(s: Step, firstColumn: string, firstLabel: string): Draft {
  const d = blank(s.kind, firstColumn, firstLabel);
  if (s.kind === 'move') d.column = s.column;
  else if (s.kind === 'done') d.done = s.done ? 'on' : 'off';
  else if (s.kind === 'label') {
    d.mode = s.mode;
    d.label = s.name;
  } else if (s.kind === 'due') {
    d.clear = s.days === null;
    d.days = s.days === null ? '7' : String(s.days);
  } else if (s.kind === 'assignee') {
    d.who = s.who;
    d.person = s.name ?? '';
  } else if (s.kind === 'comment') d.text = s.text;
  return d;
}

function toStep(d: Draft): Record<string, unknown> {
  switch (d.kind) {
    case 'move': return { kind: 'move', column: d.column };
    case 'done': return { kind: 'done', done: d.done === 'on' };
    case 'label': return { kind: 'label', mode: d.mode, name: d.label };
    case 'due': return { kind: 'due', days: d.clear ? null : /^\d+$/.test(d.days.trim()) ? Number(d.days.trim()) : d.days };
    case 'assignee': return d.who === 'person' ? { kind: 'assignee', who: 'person', name: d.person } : { kind: 'assignee', who: d.who };
    case 'archive': return { kind: 'archive' };
    case 'comment': return { kind: 'comment', text: d.text };
  }
}

export function ButtonEditorDialog({ scope, initial, columns, templates, labelNames, onSave, onClose }: ButtonEditorProps) {
  const id = useId();
  // D-319 : la personne d'une étape « attribuer à » se choisit dans la liste des personnes (aucune saisie libre).
  const people = usePeople();
  const visible = columns.filter((c) => !c.archived);
  const firstColumn = visible[0]?.id ?? '';
  const firstLabel = labelNames[0] ?? '';
  const usableTemplates = templates.filter((t) => t.usable && t.archivedAt === null);
  const start = initial?.spec ?? null;
  const [title, setTitle] = useState(initial?.title ?? '');
  const [aim, setAim] = useState<'column' | 'done' | 'new'>(start && start.target.kind === 'column' ? (start.target.doneOnly ? 'done' : 'column') : start?.target.kind === 'new' ? 'new' : 'column');
  const [column, setColumn] = useState(start && start.target.kind !== 'card' ? start.target.column : firstColumn);
  const [template, setTemplate] = useState(start?.target.kind === 'new' ? start.target.template : (usableTemplates[0]?.id ?? ''));
  const [steps, setSteps] = useState<Draft[]>(start ? start.steps.map((s) => toDraft(s, firstColumn, firstLabel)) : []);
  const [startSteps] = useState(steps);
  // Verrouillage de l'espace (FDP-04) : étapes ajoutées, retirées ou déplacées par des boutons, qu'une copie ne rendrait pas.
  const built = steps !== startSteps;
  useLockGuard(built, 'refuse');
  const [adding, setAdding] = useState<StepKind>('done');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const setStep = (i: number, patch: Partial<Draft>) => setSteps((all) => all.map((d, k) => (k === i ? { ...d, ...patch } : d)));

  const submit = async () => {
    const name = validateButtonName(title);
    if (!name.ok) return setError(name.message);
    const target = scope === 'card' ? { kind: 'card' } : aim === 'new' ? { kind: 'new', template, column } : { kind: 'column', column, doneOnly: aim === 'done' };
    const checked = validateSpec({ target, steps: steps.map(toStep) }, scope);
    if (!checked.ok) return setError(checked.message);
    setBusy(true);
    setError('');
    const refused = await onSave(name.value, checked.value);
    setBusy(false);
    if (refused !== null) setError(refused);
  };

  const select = (key: string, value: string, set: (v: string) => void, options: readonly { value: string; label: string }[]) => (
    <select id={`${id}-${key}`} data-testid={`automation-editor-${key}`} value={value} onChange={(e) => set(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
  const columnOptions = visible.map((c) => ({ value: c.id, label: c.label }));
  const kinds = STEP_KINDS.filter((k) => scope === 'card' || aim !== 'new' || ['done', 'label', 'due', 'assignee', 'comment'].includes(k));

  return (
    <Modal
      title={initial ? EDITOR_TITLE_EDIT : EDITOR_TITLE_NEW}
      onClose={onClose}
      unsaved={built && !busy}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} data-testid="automation-editor-cancel">
            {EDITOR_CANCEL}
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void submit()} data-testid="automation-editor-save">
            {EDITOR_SAVE}
          </Button>
        </>
      }
    >
      <div className="automation-editor" data-testid="automation-editor">
        <p className="small muted">{EDITOR_HELP}</p>
        <label htmlFor={`${id}-name`}>
          {EDITOR_NAME}
          <input id={`${id}-name`} data-autofocus type="text" value={title} onChange={(e) => setTitle(e.target.value)} data-testid="automation-editor-name" />
        </label>
        {scope === 'board' && (
          <>
            <label htmlFor={`${id}-aim`}>
              {EDITOR_AIM}
              {select('aim', aim, (v) => setAim(v as typeof aim), [
                { value: 'column', label: EDITOR_AIM_COLUMN },
                { value: 'done', label: EDITOR_AIM_DONE },
                ...(usableTemplates.length > 0 ? [{ value: 'new', label: EDITOR_AIM_NEW }] : []),
              ])}
            </label>
            <label htmlFor={`${id}-column`}>
              {EDITOR_COLUMN}
              {select('column', column, setColumn, columnOptions)}
            </label>
            {aim === 'new' && (
              <label htmlFor={`${id}-template`}>
                {EDITOR_TEMPLATE}
                {select('template', template, setTemplate, usableTemplates.map((t) => ({ value: t.id, label: t.title })))}
              </label>
            )}
          </>
        )}
        <fieldset>
          <legend>{EDITOR_STEPS}</legend>
          {steps.length === 0 && <p className="small muted">{EDITOR_NO_STEP}</p>}
          {steps.map((d, i) => (
            <div className="automation-step" key={i} data-testid="automation-step">
              <strong>{STEP_NAMES[d.kind]}</strong>
              {d.kind === 'move' && (
                <label htmlFor={`${id}-s${i}-c`}>
                  {EDITOR_COLUMN}
                  <select id={`${id}-s${i}-c`} value={d.column} onChange={(e) => setStep(i, { column: e.target.value })}>
                    {columnOptions.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {d.kind === 'done' && (
                <select aria-label={STEP_NAMES.done} value={d.done} onChange={(e) => setStep(i, { done: e.target.value as 'on' | 'off' })}>
                  <option value="on">{STEP_DONE_ON}</option>
                  <option value="off">{STEP_DONE_OFF}</option>
                </select>
              )}
              {d.kind === 'label' && (
                <>
                  <select aria-label={STEP_NAMES.label} value={d.mode} onChange={(e) => setStep(i, { mode: e.target.value as 'add' | 'remove' })}>
                    <option value="add">{STEP_LABEL_ADD}</option>
                    <option value="remove">{STEP_LABEL_REMOVE}</option>
                  </select>
                  {labelNames.length > 0 ? (
                    <select aria-label={STEP_LABEL_NAME} value={d.label} onChange={(e) => setStep(i, { label: e.target.value })}>
                      {labelNames.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input aria-label={STEP_LABEL_NAME} type="text" value={d.label} onChange={(e) => setStep(i, { label: e.target.value })} />
                  )}
                </>
              )}
              {d.kind === 'due' && (
                <>
                  <label>
                    <span>
                      <input type="checkbox" checked={d.clear} onChange={(e) => setStep(i, { clear: e.target.checked })} /> {STEP_DUE_CLEAR}
                    </span>
                  </label>
                  {!d.clear && (
                    <label htmlFor={`${id}-s${i}-d`}>
                      {STEP_DAYS}
                      <input id={`${id}-s${i}-d`} type="text" inputMode="numeric" value={d.days} onChange={(e) => setStep(i, { days: e.target.value })} />
                    </label>
                  )}
                </>
              )}
              {d.kind === 'assignee' && (
                <>
                  <select aria-label={STEP_WHO} value={d.who} onChange={(e) => setStep(i, { who: e.target.value as Draft['who'] })}>
                    <option value="me">{STEP_WHO_ME}</option>
                    <option value="none">{STEP_WHO_NONE}</option>
                    <option value="person">{STEP_WHO_PERSON}</option>
                  </select>
                  {d.who === 'person' && <PersonInput id={`${id}-s${i}-person`} aria-label={STEP_PERSON_NAME} value={d.person} choices={people} onChange={(v) => setStep(i, { person: v })} />}
                </>
              )}
              {d.kind === 'comment' && (
                <label htmlFor={`${id}-s${i}-t`}>
                  {STEP_COMMENT_TEXT}
                  <textarea id={`${id}-s${i}-t`} rows={3} value={d.text} onChange={(e) => setStep(i, { text: e.target.value })} />
                </label>
              )}
              <Button size="sm" variant="ghost" onClick={() => setSteps((all) => all.filter((_, k) => k !== i))} aria-label={`${EDITOR_REMOVE_STEP} : ${STEP_NAMES[d.kind]}`}>
                {EDITOR_REMOVE_STEP}
              </Button>
            </div>
          ))}
          {steps.length < BUTTON_MAX_STEPS && (
            <div className="automation-row-actions">
              <select aria-label={EDITOR_ADD_STEP} value={adding} onChange={(e) => setAdding(e.target.value as StepKind)} data-testid="automation-add-kind">
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {STEP_NAMES[k]}
                  </option>
                ))}
              </select>
              <Button size="sm" onClick={() => setSteps((all) => [...all, blank(kinds.includes(adding) ? adding : (kinds[0] ?? 'done'), firstColumn, firstLabel)])} data-testid="automation-add-step">
                {EDITOR_ADD_STEP}
              </Button>
            </div>
          )}
        </fieldset>
        {error !== '' && (
          <p role="alert" className="error" data-testid="automation-editor-error">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
