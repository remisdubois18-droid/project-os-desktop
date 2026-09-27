/**
 * Édition des workflows (UC-10) : états et catégories, état initial, mode libre ou transitions
 * déclarées (états de départ, cible, libellé, commentaire obligatoire, conditions, types concernés quand le
 * workflow est partagé : écart EC-11).
 */
import { useState, type FormEvent } from 'react';
import { STATE_CATEGORIES, type MethodDefinition, type StateCategory, type TransitionDef, type WorkflowDef } from '../../../core/contracts/method';
import { declareAllTransitions, makeFree, move, removeState, removeWorkflow, uniqueKey } from '../../../core/studio/editing';
import { BLANK_WORKFLOW_MODEL_ID, WORKFLOW_MODELS, workflowFromModel, workflowModel } from '../../../core/studio/workflow-models';
import { Button } from '../../components/ui';
import { ConditionsEditor } from './ConditionsEditor';
import { CATEGORY_LABELS } from './labels';
import { fid } from './paths';

function TransitionCard({
  t,
  ti,
  wi,
  workflow,
  def,
  onChange,
  onRemove,
  onMove,
  count,
}: {
  t: TransitionDef;
  ti: number;
  wi: number;
  workflow: WorkflowDef;
  def: MethodDefinition;
  onChange: (t: TransitionDef) => void;
  onRemove: () => void;
  onMove: (delta: number) => void;
  count: number;
}) {
  const label = (k: string) => workflow.states.find((s) => s.key === k)?.label ?? k;
  const base = ['workflows', wi, 'transitions', ti] as const;
  const fromText = t.from === '*' ? 'Tout état' : t.from.map(label).join(', ') || '(aucun)';
  // Types qui partagent le workflow ; une transition peut n'en viser que certains (EC-11), ses conditions portent
  // alors sur leurs seuls champs.
  const users = def.objectTypes.filter((ty) => ty.workflow === workflow.key);
  const scope = t.typeKeys ? users.filter((ty) => t.typeKeys!.includes(ty.key)) : users;
  const fields = scope.flatMap((ty) => ty.fields);
  const uniqueFields = fields.filter((f, i) => fields.findIndex((x) => x.key === f.key) === i);
  const from = t.from === '*' ? null : t.from;
  const typeKeys = t.typeKeys;
  return (
    <fieldset className="studio-card" id={fid(...base)}>
      <legend>
        Transition {fromText} → {label(t.to)}
      </legend>
      <div className="studio-card-actions">
        <Button size="sm" variant="ghost" aria-label={`Monter la transition ${fromText} → ${label(t.to)}`} disabled={ti === 0} onClick={() => onMove(-1)}>
          ↑
        </Button>
        <Button size="sm" variant="ghost" aria-label={`Descendre la transition ${fromText} → ${label(t.to)}`} disabled={ti === count - 1} onClick={() => onMove(1)}>
          ↓
        </Button>
        <Button size="sm" variant="danger" aria-label={`Retirer la transition ${fromText} → ${label(t.to)}`} onClick={onRemove}>
          Retirer
        </Button>
      </div>
      <div className="studio-grid">
        <div className="studio-label" role="group" aria-label="États de départ" id={fid(...base, 'from')}>
          <span>États de départ</span>
          <label className="checkbox">
            <input type="checkbox" checked={t.from === '*'} onChange={(e) => onChange({ ...t, from: e.target.checked ? '*' : workflow.states.filter((s) => s.key !== t.to).slice(0, 1).map((s) => s.key) })} />
            Tout état
          </label>
          {from &&
            workflow.states
              .filter((s) => s.key !== t.to)
              .map((s) => (
                <label key={s.key} className="checkbox">
                  <input
                    type="checkbox"
                    checked={from.includes(s.key)}
                    onChange={(e) => onChange({ ...t, from: e.target.checked ? [...from, s.key] : from.filter((k) => k !== s.key) })}
                  />
                  {s.label}
                </label>
              ))}
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...base, 'to')}>
            État cible
          </label>
          <select id={fid(...base, 'to')} value={t.to} onChange={(e) => onChange({ ...t, to: e.target.value, ...(from ? { from: from.filter((k) => k !== e.target.value) } : {}) })}>
            {workflow.states.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...base, 'label')}>
            Libellé de l’action (facultatif)
          </label>
          <input
            id={fid(...base, 'label')}
            value={t.label ?? ''}
            maxLength={120}
            placeholder={label(t.to)}
            onChange={(e) => {
              const { label: _l, ...rest } = t;
              onChange(e.target.value ? { ...rest, label: e.target.value } : rest);
            }}
          />
        </div>
        <label className="checkbox studio-check">
          <input
            type="checkbox"
            id={fid(...base, 'derogable')}
            checked={t.derogable === true}
            onChange={(e) => {
              const { derogable: _d, ...rest } = t;
              onChange(e.target.checked ? { ...rest, derogable: true } : rest);
            }}
          />
          Dérogation possible (justification obligatoire)
        </label>
        <label className="checkbox studio-check">
          <input
            type="checkbox"
            id={fid(...base, 'commentRequired')}
            checked={t.commentRequired === true}
            onChange={(e) => {
              const { commentRequired: _c, ...rest } = t;
              onChange(e.target.checked ? { ...rest, commentRequired: true } : rest);
            }}
          />
          Commentaire obligatoire
        </label>
        {(users.length > 1 || typeKeys) && (
          <div className="studio-label" role="group" aria-label="Types concernés par la transition" id={fid(...base, 'typeKeys')}>
            <span>Types concernés</span>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={!typeKeys}
                onChange={(e) => {
                  const { typeKeys: _k, ...rest } = t;
                  onChange(e.target.checked || users.length === 0 ? rest : { ...rest, typeKeys: [users[0]!.key] });
                }}
              />
              Tous les types du workflow
            </label>
            {typeKeys &&
              users.map((u) => (
                <label key={u.key} className="checkbox">
                  <input
                    type="checkbox"
                    checked={typeKeys.includes(u.key)}
                    // Au moins un type reste coché (sinon « Tous les types du workflow »).
                    disabled={typeKeys.length === 1 && typeKeys[0] === u.key}
                    onChange={(e) => onChange({ ...t, typeKeys: e.target.checked ? [...typeKeys, u.key] : typeKeys.filter((k) => k !== u.key) })}
                  />
                  {u.label}
                </label>
              ))}
          </div>
        )}
      </div>
      <ConditionsEditor
        conditions={t.conditions}
        fields={uniqueFields}
        states={workflow.states}
        idBase={[...base, 'conditions']}
        onChange={(conditions) => {
          const { conditions: _c, ...rest } = t;
          onChange(conditions ? { ...rest, conditions } : rest);
        }}
      />
    </fieldset>
  );
}

function WorkflowEditor({ def, wi, onChange }: { def: MethodDefinition; wi: number; onChange: (def: MethodDefinition) => void }) {
  const workflow = def.workflows[wi]!;
  const [stateLabel, setStateLabel] = useState('');
  const [stateCategory, setStateCategory] = useState<StateCategory>('active');
  const [tFrom, setTFrom] = useState('*');
  const [tTo, setTTo] = useState('');
  const setWf = (next: WorkflowDef) => onChange({ ...def, workflows: def.workflows.map((w, i) => (i === wi ? next : w)) });
  const transitions = workflow.transitions;
  const users = def.objectTypes.filter((t) => t.workflow === workflow.key);
  const base = ['workflows', wi] as const;

  const addState = (e: FormEvent) => {
    e.preventDefault();
    if (!stateLabel.trim()) return;
    const key = uniqueKey(stateLabel, workflow.states.map((s) => s.key));
    setWf({ ...workflow, states: [...workflow.states, { key, label: stateLabel.trim(), category: stateCategory }] });
    setStateLabel('');
  };
  const addTransition = (e: FormEvent) => {
    e.preventDefault();
    const to = tTo || workflow.states[0]?.key;
    if (!to || !transitions) return;
    const t: TransitionDef = { from: tFrom === '*' ? '*' : [tFrom], to };
    setWf({ ...workflow, transitions: [...transitions, t] });
  };

  return (
    <section className="studio-panel" aria-label={`Workflow ${workflow.label}`}>
      <div className="studio-grid">
        <div className="studio-label">
          <label htmlFor={fid(...base, 'label')}>
            Nom du workflow
          </label>
          <input id={fid(...base, 'label')} value={workflow.label} maxLength={120} onChange={(e) => setWf({ ...workflow, label: e.target.value })} />
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...base, 'initial')}>
            État initial
          </label>
          <select id={fid(...base, 'initial')} value={workflow.initial} onChange={(e) => setWf({ ...workflow, initial: e.target.value })}>
            {!workflow.states.some((s) => s.key === workflow.initial) && <option value={workflow.initial}>{workflow.initial} (inconnu)</option>}
            {workflow.states.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="muted small">
        Utilisé par : {users.length ? users.map((t) => t.label).join(', ') : 'aucun type d’objet'} · clé <code>{workflow.key}</code>
      </p>

      <h3>États</h3>
      <table className="table studio-table" id={fid(...base, 'states')}>
        <thead>
          <tr>
            <th scope="col">Libellé</th>
            <th scope="col">Catégorie</th>
            <th scope="col">Blocage</th>
            <th scope="col">Clé</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {workflow.states.map((s, i) => (
            <tr key={s.key} id={fid(...base, 'states', i)}>
              <td>
                <input
                  id={fid(...base, 'states', i, 'label')}
                  aria-label={`Libellé de l’état ${i + 1}`}
                  value={s.label}
                  maxLength={120}
                  onChange={(e) => setWf({ ...workflow, states: workflow.states.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
                />
              </td>
              <td>
                <select
                  id={fid(...base, 'states', i, 'category')}
                  aria-label={`Catégorie de l’état ${s.label}`}
                  value={s.category}
                  onChange={(e) =>
                    setWf({ ...workflow, states: workflow.states.map((x, j) => (j === i ? { ...x, category: e.target.value as StateCategory } : x)) })
                  }
                >
                  {STATE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    id={fid(...base, 'states', i, 'blocked')}
                    checked={s.blocked === true}
                    disabled={s.category === 'done' || s.category === 'cancelled'}
                    onChange={(e) =>
                      setWf({
                        ...workflow,
                        states: workflow.states.map((x, j) => {
                          if (j !== i) return x;
                          const { blocked: _b, ...rest } = x;
                          return e.target.checked ? { ...rest, blocked: true } : rest;
                        }),
                      })
                    }
                  />
                  <span className="sr-only">L’état {s.label} </span>signale un blocage
                </label>
              </td>
              <td>
                <code className="studio-key">{s.key}</code>
                {s.key === workflow.initial && <span className="muted small"> (initial)</span>}
              </td>
              <td className="nowrap">
                <Button size="sm" variant="ghost" aria-label={`Monter l’état ${s.label}`} disabled={i === 0} onClick={() => setWf({ ...workflow, states: move(workflow.states, i, -1) })}>
                  ↑
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Descendre l’état ${s.label}`}
                  disabled={i === workflow.states.length - 1}
                  onClick={() => setWf({ ...workflow, states: move(workflow.states, i, 1) })}
                >
                  ↓
                </Button>
                <Button size="sm" variant="danger" aria-label={`Retirer l’état ${s.label}`} disabled={workflow.states.length === 1} onClick={() => setWf(removeState(workflow, s.key))}>
                  Retirer
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form className="studio-add" onSubmit={addState} aria-label="Ajouter un état">
        <div className="studio-label">
          <label htmlFor={fid(...base, 'new-state-label')}>
            Libellé du nouvel état
          </label>
          <input id={fid(...base, 'new-state-label')} value={stateLabel} maxLength={120} onChange={(e) => setStateLabel(e.target.value)} />
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...base, 'new-state-category')}>
            Catégorie du nouvel état
          </label>
          <select id={fid(...base, 'new-state-category')} value={stateCategory} onChange={(e) => setStateCategory(e.target.value as StateCategory)}>
            {STATE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" disabled={!stateLabel.trim()}>
          Ajouter l’état
        </Button>
      </form>
      <p className="muted small">
        La catégorie est la seule signification connue du logiciel : « Terminé » et « Annulé » closent l’élément dans les vues et le cockpit.
      </p>

      <h3>Transitions</h3>
      <fieldset className="studio-radios" id={fid(...base, 'transitions')}>
        <legend>Mode des transitions</legend>
        <label className="checkbox">
          <input type="radio" name={`mode-${workflow.key}`} checked={!transitions} onChange={() => setWf(makeFree(workflow))} />
          Libre : tout passage d’un état à un autre est permis
        </label>
        <label className="checkbox">
          <input type="radio" name={`mode-${workflow.key}`} checked={!!transitions} onChange={() => setWf(declareAllTransitions(workflow))} />
          Déclarées : seules les transitions listées sont permises
        </label>
      </fieldset>
      {!transitions && <p className="muted">Passez en mode « Déclarées » pour ajouter des conditions ou exiger un commentaire.</p>}
      {transitions && (
        <>
          {transitions.length === 0 && <p className="muted">Aucune transition : les éléments resteront dans leur état initial.</p>}
          {transitions.map((t, ti) => (
            <TransitionCard
              key={ti}
              t={t}
              ti={ti}
              wi={wi}
              workflow={workflow}
              def={def}
              count={transitions.length}
              onChange={(next) => setWf({ ...workflow, transitions: transitions.map((x, j) => (j === ti ? next : x)) })}
              onRemove={() => setWf({ ...workflow, transitions: transitions.filter((_, j) => j !== ti) })}
              onMove={(delta) => setWf({ ...workflow, transitions: move(transitions, ti, delta) })}
            />
          ))}
          <form className="studio-add" onSubmit={addTransition} aria-label="Ajouter une transition">
            <div className="studio-label">
              <label htmlFor={fid(...base, 'new-from')}>
                Depuis
              </label>
              <select id={fid(...base, 'new-from')} value={tFrom} onChange={(e) => setTFrom(e.target.value)}>
                <option value="*">Tout état</option>
                {workflow.states.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="studio-label">
              <label htmlFor={fid(...base, 'new-to')}>
                Vers
              </label>
              <select id={fid(...base, 'new-to')} value={tTo || workflow.states[0]?.key} onChange={(e) => setTTo(e.target.value)}>
                {workflow.states.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" disabled={tFrom === (tTo || workflow.states[0]?.key)}>
              Ajouter la transition
            </Button>
          </form>
        </>
      )}
    </section>
  );
}

export function WorkflowsEditor({
  def,
  onChange,
  selected,
  onSelect,
}: {
  def: MethodDefinition;
  onChange: (def: MethodDefinition) => void;
  selected: number;
  onSelect: (i: number) => void;
}) {
  const [label, setLabel] = useState('');
  // Modèle de départ (décision R-06, écart EC-37) : copié dans la méthode, puis librement modifiable.
  const [modelId, setModelId] = useState(BLANK_WORKFLOW_MODEL_ID);
  const model = workflowModel(modelId) ?? WORKFLOW_MODELS[0]!;
  const index = Math.min(selected, def.workflows.length - 1);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    onChange({ ...def, workflows: [...def.workflows, workflowFromModel(def.workflows, model, label)] });
    onSelect(def.workflows.length);
    setLabel('');
  };
  return (
    <div className="studio-split">
      <nav className="studio-side" aria-label="Workflows">
        <ul className="studio-side-list">
          {def.workflows.map((w, i) => (
            <li key={w.key}>
              <button type="button" id={fid('workflows', i)} className={i === index ? 'studio-side-item active' : 'studio-side-item'} aria-current={i === index ? 'true' : undefined} onClick={() => onSelect(i)}>
                {w.label}
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={add} className="studio-side-add">
          <div className="studio-label">
            <label htmlFor="studio-new-workflow">
              Nouveau workflow
            </label>
            <input id="studio-new-workflow" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div className="studio-label">
            <label htmlFor="studio-new-workflow-model">Modèle de départ</label>
            <select id="studio-new-workflow-model" value={model.id} onChange={(e) => setModelId(e.target.value)} aria-describedby="studio-new-workflow-model-hint">
              {WORKFLOW_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <p id="studio-new-workflow-model-hint" className="hint">
              {model.description} Copié dans la méthode, puis librement modifiable.
            </p>
          </div>
          <Button size="sm" type="submit" disabled={!label.trim()}>
            Ajouter le workflow
          </Button>
        </form>
        {index >= 0 && (
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              const w = def.workflows[index]!;
              if (window.confirm(`Retirer le workflow « ${w.label} » ? Les types qui l’utilisent n’auront plus de statut.`)) {
                onChange(removeWorkflow(def, w.key));
                onSelect(Math.max(0, index - 1));
              }
            }}
          >
            Retirer ce workflow
          </Button>
        )}
      </nav>
      {index >= 0 ? <WorkflowEditor key={def.workflows[index]!.key} def={def} wi={index} onChange={onChange} /> : <p className="muted">Aucun workflow.</p>}
    </div>
  );
}
