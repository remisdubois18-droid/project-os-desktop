/**
 * Éditeur d'une règle automatique (T12a, UC-37) : trois listes à choix — « Quand… », « Seulement si… » (facultatif, deux au plus) et « Alors… » (une à trois
 * actions). Aucun texte libre sauf le commentaire fixe et le nom facultatif. Affichage seul : l'enregistrement est celui de `useRulesState`, qui refuse en
 * entier ce qui est hors bornes (et dit pourquoi). Focus : dans la fenêtre à l'ouverture, retour au déclencheur à la fermeture (par `Modal`).
 */
import { useId, useState } from 'react';
import type { RuleRecord } from '../../../../core/contracts/api/rules';
import { ONLY_CHOICES, THEN_CHOICES, WHEN_CHOICES } from '../../../../core/domain/automation-rule-text';
import { RULE_ACTIONS_MAX, RULE_CONDITIONS_MAX, RULE_DUE_DAYS_MAX, RULE_DUE_DAYS_MIN, validateRuleSpec, type RuleSpec } from '../../../../core/domain/automation-rules';
import { isDueKind, needsColumn, needsLabel, toDraft, toSpec, type Draft, type OnlyKind, type ThenKind, type WhenKind } from './rules-draft';
import { Button, Modal } from '../../../components/ui';
import {
  EDITOR_ADD_ONLY, EDITOR_ADD_THEN, EDITOR_CANCEL, EDITOR_COLUMN, EDITOR_COMMENT, EDITOR_EDIT, EDITOR_LABEL, EDITOR_LIMITS, EDITOR_NAME, EDITOR_NEEDS, EDITOR_NEW,
  DUE_EDITOR_NOTE, EDITOR_DAYS, EDITOR_ONLY, EDITOR_PICK, EDITOR_REMOVE, EDITOR_SAVE, EDITOR_THEN, EDITOR_WHEN,
} from './kanban-rules-messages';

interface Props {
  rule: RuleRecord | null;
  columns: { id: string; label: string }[];
  labels: { id: string; name: string }[];
  busy: boolean;
  onSave: (name: string, spec: RuleSpec) => Promise<string | null>;
  onClose: () => void;
}

export function KanbanRuleEditor({ rule, columns, labels, busy, onSave, onClose }: Props) {
  const id = useId();
  const [draft, setDraft] = useState<Draft>(() => toDraft(rule));
  const [start] = useState(draft);
  const [error, setError] = useState('');
  const complete = (): boolean =>
    (draft.when.kind === 'dueIn' ? draft.when.ref !== '' : !needsColumn(draft.when.kind) && !needsLabel(draft.when.kind) ? true : draft.when.ref !== '') &&
    draft.only.every((c) => (needsColumn(c.kind) || needsLabel(c.kind) ? c.ref !== '' : true)) &&
    draft.then.every((a) => (needsColumn(a.kind) || needsLabel(a.kind) ? a.ref !== '' : a.kind === 'comment' ? a.text.trim() !== '' : true));
  const submit = async () => {
    setError('');
    if (!complete()) return setError(EDITOR_NEEDS);
    const checked = validateRuleSpec(toSpec(draft));
    if (!checked.ok) return setError(checked.message);
    const failure = await onSave(draft.name, checked.value);
    if (failure) setError(failure);
    else onClose();
  };
  const pick = (kind: string, value: string, set: (v: string) => void, describedBy?: string) =>
    needsColumn(kind) ? (
      <select aria-label={EDITOR_COLUMN} value={value} onChange={(e) => set(e.target.value)} aria-describedby={describedBy}>
        <option value="">{EDITOR_PICK}</option>
        {columns.map((c) => (
          <option key={c.id} value={c.id}>{c.label}</option>
        ))}
      </select>
    ) : needsLabel(kind) ? (
      <select aria-label={EDITOR_LABEL} value={value} onChange={(e) => set(e.target.value)} aria-describedby={describedBy}>
        <option value="">{EDITOR_PICK}</option>
        {labels.map((l) => (
          <option key={l.id} value={l.id}>{l.name}</option>
        ))}
      </select>
    ) : null;
  return (
    <Modal
      title={rule ? EDITOR_EDIT : EDITOR_NEW}
      onClose={onClose}
      // Conditions et actions choisies dans des listes : la règle à moitié composée ne part pas sans question.
      unsaved={draft !== start && !busy}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} data-testid="rule-editor-cancel">{EDITOR_CANCEL}</Button>
          <Button variant="primary" disabled={busy} onClick={() => void submit()} data-testid="rule-editor-save">{EDITOR_SAVE}</Button>
        </>
      }
    >
      <div className="rules-editor" data-testid="rule-editor">
        <p className="small muted">{EDITOR_LIMITS}</p>
        <label htmlFor={`${id}-name`}>
          {EDITOR_NAME}
          <input id={`${id}-name`} value={draft.name} maxLength={400} onChange={(e) => setDraft({ ...draft, name: e.target.value })} data-testid="rule-editor-name" />
        </label>
        <fieldset className="rules-choice">
          <legend>{EDITOR_WHEN}</legend>
          <select aria-label={EDITOR_WHEN} value={draft.when.kind} onChange={(e) => setDraft({ ...draft, when: { kind: e.target.value as WhenKind, ref: '' } })} data-testid="rule-editor-when">
            {WHEN_CHOICES.map((c) => (
              <option key={c.kind} value={c.kind}>{c.label}</option>
            ))}
          </select>
          {pick(draft.when.kind, draft.when.ref, (v) => setDraft({ ...draft, when: { ...draft.when, ref: v } }))}
          {draft.when.kind === 'dueIn' && (
            <input
              type="number"
              inputMode="numeric"
              min={RULE_DUE_DAYS_MIN}
              max={RULE_DUE_DAYS_MAX}
              step={1}
              aria-label={EDITOR_DAYS}
              value={draft.when.ref}
              onChange={(e) => setDraft({ ...draft, when: { ...draft.when, ref: e.target.value } })}
              data-testid="rule-editor-days"
            />
          )}
          {isDueKind(draft.when.kind) && <p className="small muted" data-testid="rule-editor-due-note">{DUE_EDITOR_NOTE}</p>}
        </fieldset>
        <fieldset className="rules-choice">
          <legend>{EDITOR_ONLY}</legend>
          {draft.only.map((c, i) => (
            <div key={i} className="rules-choice" data-testid="rule-editor-only">
              <select aria-label={`${EDITOR_ONLY} ${i + 1}`} value={c.kind} onChange={(e) => setDraft({ ...draft, only: draft.only.map((x, j) => (j === i ? { kind: e.target.value as OnlyKind, ref: '' } : x)) })}>
                {ONLY_CHOICES.map((o) => (
                  <option key={o.kind} value={o.kind}>{o.label}</option>
                ))}
              </select>
              {pick(c.kind, c.ref, (v) => setDraft({ ...draft, only: draft.only.map((x, j) => (j === i ? { ...x, ref: v } : x)) }))}
              <Button size="sm" variant="ghost" onClick={() => setDraft({ ...draft, only: draft.only.filter((_, j) => j !== i) })}>{EDITOR_REMOVE}</Button>
            </div>
          ))}
          {draft.only.length < RULE_CONDITIONS_MAX && (
            <Button size="sm" onClick={() => setDraft({ ...draft, only: [...draft.only, { kind: 'notDone', ref: '' }] })} data-testid="rule-editor-add-only">{EDITOR_ADD_ONLY}</Button>
          )}
        </fieldset>
        <fieldset className="rules-choice">
          <legend>{EDITOR_THEN}</legend>
          {draft.then.map((a, i) => (
            <div key={i} className="rules-choice" data-testid="rule-editor-then">
              <select aria-label={`${EDITOR_THEN} ${i + 1}`} value={a.kind} onChange={(e) => setDraft({ ...draft, then: draft.then.map((x, j) => (j === i ? { kind: e.target.value as ThenKind, ref: '', text: '' } : x)) })}>
                {THEN_CHOICES.map((o) => (
                  <option key={o.kind} value={o.kind}>{o.label}</option>
                ))}
              </select>
              {pick(a.kind, a.ref, (v) => setDraft({ ...draft, then: draft.then.map((x, j) => (j === i ? { ...x, ref: v } : x)) }))}
              {a.kind === 'comment' && (
                <textarea aria-label={EDITOR_COMMENT} value={a.text} rows={2} onChange={(e) => setDraft({ ...draft, then: draft.then.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} />
              )}
              {draft.then.length > 1 && <Button size="sm" variant="ghost" onClick={() => setDraft({ ...draft, then: draft.then.filter((_, j) => j !== i) })}>{EDITOR_REMOVE}</Button>}
            </div>
          ))}
          {draft.then.length < RULE_ACTIONS_MAX && (
            <Button size="sm" onClick={() => setDraft({ ...draft, then: [...draft.then, { kind: 'done-on', ref: '', text: '' }] })} data-testid="rule-editor-add-then">{EDITOR_ADD_THEN}</Button>
          )}
        </fieldset>
        <p role="alert" className="error" data-testid="rule-editor-error">{error}</p>
      </div>
    </Modal>
  );
}
