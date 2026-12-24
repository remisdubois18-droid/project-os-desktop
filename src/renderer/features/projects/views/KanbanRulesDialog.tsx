/**
 * Fenêtre « Règles automatiques » du tableau (T12a, UC-37) : les règles en phrases (« Quand… alors… »), leur état (Active, Désactivée, À corriger, Mise de
 * côté), l'interrupteur « Mettre en pause les automatisations » d'un clic (la pause de T11), « Ajouter une règle », les dernières exécutions. Projet qui ne se
 * modifie pas : la fenêtre se lit, rien ne s'écrit. Tableau dont toutes les cartes ont un statut : aucune règle n'y agit, la fenêtre le dit et mène aux automatismes. Affichage seul : l'écran décide (`useRulesState`) et appelle l'API. Focus : à l'ouverture dans la fenêtre, à la fermeture
 * sur l'entrée de menu (par `Modal`) ; après qu'une règle disparaît de la liste (mise de côté), sur la liste.
 */
import { useId, useRef, useState } from 'react';
import type { RuleRecord } from '../../../../core/contracts/api/rules';
import { ruleSentence } from '../../../../core/domain/automation-rule-text';
import { RULE_CAP_DEFAULT, validateCap, type RulesReach } from '../../../../core/domain/automation-rules';
import { Button, formatDateTime, Modal } from '../../../components/ui';
import { KanbanRuleEditor } from './KanbanRuleEditor';
import {
  PAUSE_NOTE, PAUSE_OFF, PAUSE_ON, PAUSED_NOW, RESUMED_NOW, RULE_ADD, RULE_DISABLE, RULE_EDIT, RULE_ENABLE, RULE_FIX_HELP, RULE_RESTORE, RULE_SET_ASIDE, RULE_STATE,
  RULE_UNNAMED, RULES_ASIDE_TITLE, RULES_CLOSE, RULES_FAILED, RULES_HELP, RULES_LOADING, RULES_NONE, RULES_NOT_HERE, RULES_OPEN_FLOWS, RULES_READ_ONLY, RULES_SOME_CARDS, RULES_TITLE, RUNS_NONE, RUNS_TITLE, capHelp, runLine,
  CAP_FAILED, CAP_LABEL, CAP_REACHED, CAP_SAVE, CAP_SAVED, CAP_TITLE, SKIPPED_NONE, SKIPPED_TITLE, capHint, capInvalid, skippedLine, usedLine,
} from './kanban-rules-messages';
import type { RulesUi } from './use-rules-state';
import './kanban-rules.css';

const stateOf = (r: RuleRecord, reach: RulesReach): keyof typeof RULE_STATE => (r.archivedAt !== null ? 'aside' : reach === 'none' ? 'idle' : r.problem !== null ? 'fix' : r.enabled ? 'active' : 'disabled');

export interface KanbanRulesDialogProps {
  ui: RulesUi;
  /** Cartes de ce tableau que ses règles peuvent toucher (`rulesReach`). */
  reach: RulesReach;
  /** Pourquoi mettre de côté ou remettre est grisé (D-535). */
  asideNote?: string | null;
  /** Ouvre la rubrique « Automatismes » du projet. */
  onFlows: () => void;
  onClose: () => void;
}

export function KanbanRulesDialog({ ui, reach, asideNote = null, onFlows, onClose }: KanbanRulesDialogProps) {
  const [editing, setEditing] = useState<RuleRecord | 'new' | null>(null);
  const [note, setNote] = useState('');
  const listRef = useRef<HTMLUListElement>(null);
  const state = ui.state;
  const rules = state?.rules ?? [];
  const live = rules.filter((r) => r.archivedAt === null);
  const aside = rules.filter((r) => r.archivedAt !== null);
  const toListAfter = () => requestAnimationFrame(() => listRef.current?.focus());
  const act = async (fn: () => Promise<string | null>, done?: string, focusList = false) => {
    const failure = await fn();
    setNote(failure ?? done ?? '');
    if (focusList) toListAfter();
  };
  return (
    <>
      <Modal title={RULES_TITLE} onClose={onClose} wide footer={<Button onClick={onClose} data-testid="rules-close">{RULES_CLOSE}</Button>}>
        {!ui.ready && <p data-testid="rules-loading">{RULES_LOADING}</p>}
        {ui.ready && ui.error !== null && <p role="alert" className="error" data-testid="rules-error">{RULES_FAILED}</p>}
        {ui.ready && ui.error === null && state && (
          <div data-testid="rules-dialog">
            {reach !== 'all' && (
              <p data-testid="rules-reach">
                {reach === 'none' ? RULES_NOT_HERE : RULES_SOME_CARDS}{' '}
                <Button variant={reach === 'none' ? 'primary' : 'secondary'} size="sm" onClick={onFlows} data-testid="rules-flows">{RULES_OPEN_FLOWS}</Button>
              </p>
            )}
            {reach !== 'none' && (
              <ul className="rules-help small muted">
                {RULES_HELP.map((h) => (
                  <li key={h}>{h}</li>
                ))}
                <li data-testid="rules-cap-help">{capHelp(state.capPerHour ?? RULE_CAP_DEFAULT)}</li>
              </ul>
            )}
            {!ui.writable && <p className="small" data-testid="rules-read-only">{RULES_READ_ONLY}</p>}
            {/* Sans effet ici, le bouton part une fois la pause levée : le focus va à la liste. */}
            {(reach !== 'none' || state.paused) && (
              <div className="rules-pause">
                <Button disabled={!ui.writable || ui.busy} onClick={() => void act(async () => (await ui.setPaused(!state.paused)) ?? null, state.paused ? RESUMED_NOW : PAUSED_NOW, reach === 'none')} data-testid="rules-pause">
                  {state.paused ? PAUSE_OFF : PAUSE_ON}
                </Button>
                <span className="small muted">{PAUSE_NOTE}</span>
              </div>
            )}
            <div className="rules-message" role="status" aria-live="polite" data-testid="rules-message">
              {note !== '' ? note : state.paused ? PAUSED_NOW : ''}
            </div>
            {live.length === 0 && reach !== 'none' && <p data-testid="rules-none">{RULES_NONE}</p>}
            <ul className="rules-list" ref={listRef} tabIndex={-1} aria-label={RULES_TITLE} data-testid="rules-list">
              {live.map((r) => (
                <RuleRow key={r.id} rule={r} ui={ui} reach={reach} asideNote={asideNote} onEdit={() => setEditing(r)} onAct={act} />
              ))}
            </ul>
            {ui.writable && reach !== 'none' && (
              <p>
                <Button variant="primary" onClick={() => setEditing('new')} data-testid="rules-add">{RULE_ADD}</Button>
              </p>
            )}
            {aside.length > 0 && (
              <>
                <h3>{RULES_ASIDE_TITLE}</h3>
                <ul className="rules-list" data-testid="rules-aside">
                  {aside.map((r) => (
                    <RuleRow key={r.id} rule={r} ui={ui} reach={reach} asideNote={asideNote} onEdit={() => setEditing(r)} onAct={act} />
                  ))}
                </ul>
              </>
            )}
            {reach !== 'none' && (
              <>
                <CapBlock key={state.capPerHour} ui={ui} onNote={setNote} />
                <h3>{SKIPPED_TITLE}</h3>
                {state.runs.filter((r) => r.status === 'skipped').length === 0 ? (
                  <p className="muted" data-testid="rules-skipped-none">{SKIPPED_NONE}</p>
                ) : (
                  <ul className="rules-runs" data-testid="rules-skipped">
                    {state.runs.filter((r) => r.status === 'skipped').slice(0, 10).map((r) => (
                      <li key={r.id} className="small">
                        {runLine(r)} <span className="muted">· {formatDateTime(r.startedAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <h3>{RUNS_TITLE}</h3>
                {state.runs.length === 0 ? (
                  <p className="muted" data-testid="rules-runs-none">{RUNS_NONE}</p>
                ) : (
                  <ul className="rules-runs" data-testid="rules-runs">
                    {state.runs.slice(0, 10).map((r) => (
                      <li key={r.id} className="small">
                        {runLine(r)} <span className="muted">· {formatDateTime(r.startedAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        )}
      </Modal>
      {editing !== null && (
        <KanbanRuleEditor
          rule={editing === 'new' ? null : editing}
          columns={ui.columns}
          labels={ui.labels}
          busy={ui.busy}
          onSave={(name, spec) => ui.save({ ...(editing !== 'new' ? { id: editing.id } : {}), name, spec })}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function RuleRow({ rule, ui, reach, asideNote, onEdit, onAct }: { rule: RuleRecord; ui: RulesUi; reach: RulesReach; asideNote: string | null; onEdit: () => void; onAct: (fn: () => Promise<string | null>, done?: string, focusList?: boolean) => Promise<void> }) {
  const st = stateOf(rule, reach);
  const usable = st !== 'aside' && st !== 'idle';
  const sentence = rule.spec ? ruleSentence(rule.spec, ui.names) : RULE_UNNAMED;
  return (
    <li className="rules-row" data-testid="rules-row" data-state={st}>
      <span className="rules-sentence">
        {rule.name !== '' && <strong>{rule.name} : </strong>}
        {sentence}
        {st === 'fix' && <span className="small muted" id={`rule-fix-${rule.id}`}> — {RULE_FIX_HELP}</span>}
      </span>
      <span className="rules-state" data-testid="rules-state">{RULE_STATE[st]}</span>
      {ui.writable && (
        <span className="rules-actions">
          {usable && <Button size="sm" onClick={onEdit} aria-describedby={st === 'fix' ? `rule-fix-${rule.id}` : undefined} data-testid="rules-edit">{RULE_EDIT}</Button>}
          {usable && (
            <Button size="sm" disabled={ui.busy || st === 'fix'} onClick={() => void onAct(() => ui.setEnabled(rule.id, !rule.enabled))} data-testid="rules-toggle">
              {rule.enabled ? RULE_DISABLE : RULE_ENABLE}
            </Button>
          )}
          {st !== 'aside' ? (
            <Button size="sm" title={asideNote ?? undefined} disabled={ui.busy || !!asideNote} onClick={() => void onAct(() => ui.setAside(rule.id, true), undefined, true)} data-testid="rules-aside-btn">{RULE_SET_ASIDE}</Button>
          ) : (
            <Button size="sm" title={asideNote ?? undefined} disabled={ui.busy || !!asideNote} onClick={() => void onAct(() => ui.setAside(rule.id, false), undefined, true)} data-testid="rules-restore">{RULE_RESTORE}</Button>
          )}
        </span>
      )}
    </li>
  );
}

/** Plafond par heure (T12b) : nombre de l'écran (information, écrit nulle part), phrase quand il est atteint, réglage de 10 à 500. */
function CapBlock({ ui, onNote }: { ui: RulesUi; onNote: (text: string) => void }) {
  const state = ui.state!;
  const [value, setValue] = useState(String(state.capPerHour));
  const [error, setError] = useState('');
  const id = useId();
  const reached = state.usedInHour >= state.capPerHour;
  const submit = async () => {
    setError('');
    const n = Number(value);
    const checked = validateCap(n);
    if (!checked.ok || value.trim() === '') return setError(capInvalid());
    const failure = await ui.setCap(checked.value);
    if (failure) setError(failure || CAP_FAILED);
    else onNote(CAP_SAVED);
  };
  return (
    <section aria-labelledby={`${id}-t`} data-testid="rules-cap">
      <h3 id={`${id}-t`}>{CAP_TITLE}</h3>
      <p className="small" data-testid="rules-used">{usedLine(state.usedInHour, state.capPerHour)} {skippedLine(state.skippedInHour)}</p>
      {reached && <p role="status" data-testid="rules-cap-reached">{CAP_REACHED}</p>}
      {ui.writable && (
        <div className="rules-cap">
          <label htmlFor={`${id}-n`}>
            {CAP_LABEL}
            <input id={`${id}-n`} type="number" inputMode="numeric" value={value} min={10} max={500} onChange={(e) => setValue(e.target.value)} aria-describedby={`${id}-h ${id}-e`} data-testid="rules-cap-input" />
          </label>
          <Button disabled={ui.busy} onClick={() => void submit()} data-testid="rules-cap-save">{CAP_SAVE}</Button>
        </div>
      )}
      <p className="small muted" id={`${id}-h`}>{capHint()}</p>
      <p role="alert" className="error" id={`${id}-e`} data-testid="rules-cap-error">{error}</p>
    </section>
  );
}
