/**
 * Édition des workflows (UC-10) : états et catégories, état initial, mode libre ou transitions
 * déclarées (états de départ, cible, libellé, commentaire obligatoire, conditions, types concernés quand le
 * workflow est partagé : écart EC-11).
 */
import { useState, type FormEvent } from 'react';
import { STATE_CATEGORIES, type LinkedCondition, type MethodDefinition, type StateCategory, type TransitionDef, type WorkflowDef, type WorkflowStateDef } from '../../../core/contracts/method';
import { declareAllTransitions, makeFree, move, removeState, removeWorkflow, uniqueKey } from '../../../core/studio/editing';
import { BLANK_WORKFLOW_MODEL_ID, LINKED_REQUIRE_LABELS, WORKFLOW_MODELS, joinLinked, newLinkedCondition, splitLinked, withLinkedRequire, workflowFromModel, workflowModel } from '../../../core/studio/workflow-models';
import { addPassage, chainPassages, duplicatePassage, duplicateWorkflow, passageText, placeStates, unplaceStates } from '../../../core/studio/workflow-graph';
import { reservationWords } from '../../../core/domain/passage-who';
import { linkChoices } from '../../../core/studio/link-choices';
import { openPassage, reserveGaps } from '../../../core/domain/workflow';
import { useRowSort } from '../../components/sort/use-sort-drag';
import { Button } from '../../components/ui';
import { plural } from '../../components/text';
import { ConditionsEditor } from './ConditionsEditor';
import { TransitionFieldsEditor } from './TransitionFieldsEditor';
import { Fold, useFolds } from './Fold';
import { focusFirst } from './focus';
import { StateAdviceEditor } from './StateAdviceEditor';
import { WorkflowSchema } from './WorkflowSchema';
import { CATEGORY_LABELS } from './labels';
import { SideList } from './SideList';
import { fid } from './paths';
import { askConfirm } from '../../components/confirm-dialog';
import { isLinkField } from '../../../core/domain/link-fields';

/** Conditions sur les objets liés à l'objet qui change d'état (UC-10, fiche SCR-A1) : une carte par condition. */
export function LinkedConditionsEditor({
  linked,
  def,
  idBase,
  onChange,
}: {
  linked: LinkedCondition[];
  def: MethodDefinition;
  idBase: (string | number)[];
  onChange: (linked: LinkedCondition[]) => void;
}) {
  const setAt = (i: number, c: LinkedCondition) => onChange(linked.map((x, j) => (j === i ? c : x)));
  const firstType = def.objectTypes[0];
  return (
    <div className="studio-conditions" id={fid(...idBase, 'linked')} role="group" aria-label="Conditions sur les éléments liés">
      <div className="studio-subtitle">Éléments liés</div>
      {linked.length === 0 && <p className="muted small">Aucune condition sur les éléments liés (ex. aucune réserve bloquante ouverte avant de clore une réunion).</p>}
      {linked.map((c, i) => {
        const type = def.objectTypes.find((t) => t.key === c.typeKey);
        const workflow = type?.workflow ? def.workflows.find((w) => w.key === type.workflow) : undefined;
        const refFields = (type?.fields ?? []).filter(isLinkField);
        const id = (name: string) => fid(...idBase, 'linked', i, name);
        return (
          <fieldset key={i} className="studio-card" id={id('card')}>
            <legend>Condition sur les éléments liés {i + 1}</legend>
            <div className="studio-grid">
              <div className="studio-label">
                <label htmlFor={id('type')}>Type d’élément lié</label>
                <select id={id('type')} value={c.typeKey} onChange={(e) => setAt(i, newLinkedCondition(e.target.value))}>
                  {def.objectTypes.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <span className="muted small">Changer de type repart d’une condition neuve : statuts, champs et référence d’un autre type ne vaudraient plus.</span>
              </div>
              <div className="studio-label">
                <label htmlFor={id('via')}>Relié par</label>
                <select id={id('via')} value={'link' in c.via ? 'link' : 'reference'} onChange={(e) => setAt(i, { ...c, via: e.target.value === 'link' ? { link: 'produced_by' } : { reference: refFields[0]?.key ?? '' } })}>
                  <option value="link">Un lien entre les deux éléments</option>
                  <option value="reference" disabled={refFields.length === 0}>
                    Un champ « référence » de l’élément lié
                  </option>
                </select>
              </div>
              {'link' in c.via ? (
                <div className="studio-label">
                  <label htmlFor={id('kind')}>Genre de lien</label>
                  <select id={id('kind')} value={c.via.link} onChange={(e) => setAt(i, { ...c, via: { link: e.target.value } })}>
                    {linkChoices(c.via.link).map((k) => (
                      <option key={k.kind} value={k.kind}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="studio-label">
                  <label htmlFor={id('reference')}>Champ référence</label>
                  <select id={id('reference')} value={c.via.reference} onChange={(e) => setAt(i, { ...c, via: { reference: e.target.value } })}>
                    {refFields.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="studio-label">
                <label htmlFor={id('require')}>Règle</label>
                <select id={id('require')} value={c.require} onChange={(e) => setAt(i, withLinkedRequire(c, e.target.value as LinkedCondition['require'], type?.fields[0]?.key ?? 'title'))}>
                  {(Object.keys(LINKED_REQUIRE_LABELS) as LinkedCondition['require'][]).map((k) => (
                    <option key={k} value={k}>
                      {LINKED_REQUIRE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              {c.require === 'min' && (
                <div className="studio-label">
                  <label htmlFor={id('count')}>Nombre minimum</label>
                  <input id={id('count')} type="number" min={1} value={c.count} onChange={(e) => setAt(i, { ...c, count: Math.max(1, Math.floor(Number(e.target.value)) || 1) })} />
                </div>
              )}
              {c.require === 'filled' && (
                <div className="studio-label">
                  <label htmlFor={id('field')}>Champ à renseigner</label>
                  <select id={id('field')} value={c.field} onChange={(e) => setAt(i, { ...c, field: e.target.value })}>
                    <option value="title">Titre</option>
                    {(type?.fields ?? []).map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="studio-label" role="group" aria-label="Statuts des éléments liés" id={id('states')}>
                <span>Statuts des éléments liés (aucun coché : tous)</span>
                {(workflow?.states ?? []).map((st) => (
                  <label key={st.key} className="checkbox">
                    <input
                      type="checkbox"
                      checked={c.states?.includes(st.key) ?? false}
                      onChange={(e) => {
                        const next = e.target.checked ? [...(c.states ?? []), st.key] : (c.states ?? []).filter((k) => k !== st.key);
                        const { states: _s, ...rest } = c;
                        setAt(i, (next.length ? { ...rest, states: next } : rest) as LinkedCondition);
                      }}
                    />
                    {st.label}
                  </label>
                ))}
              </div>
              <div className="studio-label">
                <label htmlFor={id('message')}>Message d’explication (« {'{n}'} » = nombre d’éléments)</label>
                <input
                  id={id('message')}
                  value={c.message ?? ''}
                  onChange={(e) => {
                    const { message: _m, ...rest } = c;
                    setAt(i, (e.target.value ? { ...rest, message: e.target.value } : rest) as LinkedCondition);
                  }}
                />
              </div>
            </div>
            <Button size="sm" variant="danger" aria-label={`Retirer la condition sur les éléments liés ${i + 1}`} onClick={() => onChange(linked.filter((_, j) => j !== i))}>
              Retirer
            </Button>
          </fieldset>
        );
      })}
      {firstType && (
        <Button size="sm" onClick={() => onChange([...linked, newLinkedCondition(firstType.key)])}>
          Ajouter une condition sur les éléments liés
        </Button>
      )}
    </div>
  );
}

function TransitionCard({
  t,
  ti,
  wi,
  workflow,
  def,
  onChange,
  onRemove,
  onMove,
  onDuplicate,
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
  onDuplicate: () => void;
  count: number;
}) {
  const label = (k: string) => workflow.states.find((s) => s.key === k)?.label ?? k;
  const base = ['workflows', wi, 'transitions', ti] as const;
  const fromText = t.from === '*' ? 'Tout statut' : t.from.map(label).join(', ') || '(aucun)';
  // Types qui partagent le workflow ; une transition peut n'en viser que certains (EC-11), ses conditions portent
  // alors sur leurs seuls champs.
  const users = def.objectTypes.filter((ty) => ty.workflow === workflow.key);
  const scope = t.typeKeys ? users.filter((ty) => t.typeKeys!.includes(ty.key)) : users;
  const fields = scope.flatMap((ty) => ty.fields);
  const uniqueFields = fields.filter((f, i) => fields.findIndex((x) => x.key === f.key) === i);
  const from = t.from === '*' ? null : t.from;
  const typeKeys = t.typeKeys;
  const open = openPassage(workflow, t);
  const setConditions = (conditions: TransitionDef['conditions']) => {
    const { conditions: _c, ...rest } = t;
    onChange(conditions ? { ...rest, conditions } : rest);
  };
  return (
    <fieldset className="studio-card" id={fid(...base)}>
      <legend className="sr-only">
        Passage {fromText} → {label(t.to)}
      </legend>
      <div className="studio-card-actions">
        <Button size="sm" variant="ghost" aria-label={`Monter le passage ${fromText} → ${label(t.to)}`} atEdge={ti === 0} onClick={() => onMove(-1)}>
          ↑
        </Button>
        <Button size="sm" variant="ghost" aria-label={`Descendre le passage ${fromText} → ${label(t.to)}`} atEdge={ti === count - 1} onClick={() => onMove(1)}>
          ↓
        </Button>
        <Button size="sm" variant="ghost" aria-label={`Dupliquer le passage ${fromText} → ${label(t.to)}`} onClick={onDuplicate}>
          Dupliquer
        </Button>
        <Button size="sm" variant="danger" aria-label={`Retirer le passage ${fromText} → ${label(t.to)}`} onClick={onRemove}>
          Retirer
        </Button>
      </div>
      <div className="studio-grid">
        <div className="studio-label" role="group" aria-label="Statuts de départ" id={fid(...base, 'from')}>
          <span>Statuts de départ</span>
          <label className="checkbox">
            <input type="checkbox" checked={t.from === '*'} onChange={(e) => onChange({ ...t, from: e.target.checked ? '*' : workflow.states.filter((s) => s.key !== t.to).slice(0, 1).map((s) => s.key) })} />
            Tout statut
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
            Statut cible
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
          Exception justifiée possible (motif obligatoire)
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
          <div className="studio-label" role="group" aria-label="Types concernés par le passage" id={fid(...base, 'typeKeys')}>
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
              Tous les types de ces statuts
            </label>
            {typeKeys &&
              users.map((u) => (
                <label key={u.key} className="checkbox">
                  <input
                    type="checkbox"
                    checked={typeKeys.includes(u.key)}
                    // Au moins un type reste coché (sinon « Tous les types de ces statuts »).
                    disabled={typeKeys.length === 1 && typeKeys[0] === u.key}
                    onChange={(e) => onChange({ ...t, typeKeys: e.target.checked ? [...typeKeys, u.key] : typeKeys.filter((k) => k !== u.key) })}
                  />
                  {u.label}
                </label>
              ))}
          </div>
        )}
      </div>
      <PassageReserve t={t} def={def} workflow={workflow} idBase={[...base]} onChange={onChange} />
      {open && (
        <p className="banner banner-warning" data-open-passage>
          {t.conditions?.length ? 'Ces conditions n’ont pas d’effet' : 'Cette réserve n’a pas d’effet'} : la ligne « {transitionLine(open, workflow, def.projectRoles).title} » laisse déjà passer sans condition. Retirez cette ligne, ou limitez-la aux autres
          statuts.
        </p>
      )}
      <ConditionsEditor
        conditions={splitLinked(t.conditions).others}
        fields={uniqueFields}
        states={workflow.states}
        idBase={[...base, 'conditions']}
        onChange={(conditions) => setConditions(joinLinked(conditions, splitLinked(t.conditions).linked))}
      />
      <LinkedConditionsEditor linked={splitLinked(t.conditions).linked} def={def} idBase={[...base]} onChange={(linked) => setConditions(joinLinked(splitLinked(t.conditions).others, linked))} />
      <TransitionFieldsEditor t={t} fields={uniqueFields} idBase={[...base]} onChange={onChange} />
    </fieldset>
  );
}

/** Un statut qui clôt l'élément n'a plus de durée conseillée (D-632) ni de limite : ce qui est fini ne compte pas. */
function withCategory(s: WorkflowStateDef, category: StateCategory): WorkflowStateDef {
  const { maxDays, limitField, ...rest } = s;
  return category === 'done' || category === 'cancelled' ? { ...rest, category } : { ...rest, category, ...(maxDays ? { maxDays } : {}), ...(limitField ? { limitField } : {}) };
}

/** À qui ce passage est réservé (D-631). */
function PassageReserve({ t, def, workflow, idBase, onChange }: { t: TransitionDef; def: MethodDefinition; workflow: WorkflowDef; idBase: (string | number)[]; onChange: (t: TransitionDef) => void }) {
  const gaps = openPassage(workflow, t) ? [] : reserveGaps(workflow, t);
  const { roles: own = [], ...open } = t;
  const roles = def.projectRoles ?? [];
  // Un rôle retiré de la méthode reste montré : sa case se décoche.
  const shown = [...roles, ...own.filter((k) => !roles.some((r) => r.key === k)).map((k) => ({ key: k, label: `${k} (inconnu)` }))];
  return (
    <div className="studio-conditions" id={fid(...idBase, 'roles')} role="group" aria-label="Personnes qui peuvent faire ce passage">
      <div className="studio-subtitle">Qui peut faire ce passage</div>
      {shown.length === 0 ? (
        <p className="muted small">Pour le réserver à un rôle, ajoutez d’abord un rôle du projet dans l’onglet « Étapes ».</p>
      ) : (
        <div className="studio-checks">
          {shown.map((r) => (
            <label key={r.key} className="checkbox">
              <input
                type="checkbox"
                checked={own.includes(r.key)}
                onChange={(e) => {
                  const next = e.target.checked ? [...own, r.key] : own.filter((k) => k !== r.key);
                  onChange(next.length ? { ...open, roles: next } : open);
                }}
              />
              {r.label}
            </label>
          ))}
        </div>
      )}
      <label className="checkbox">
        <input
          type="checkbox"
          id={fid(...idBase, 'otherPerson')}
          checked={t.otherPerson === true}
          onChange={(e) => {
            const { otherPerson: _o, ...rest } = t;
            onChange(e.target.checked ? { ...rest, otherPerson: true } : rest);
          }}
        />
        Une autre personne que celle du changement de statut précédent
      </label>
      <p className="muted small">
        {own.length === 0 && !t.otherPerson ? 'Rien de coché : tout le monde peut le faire. ' : ''}Dans un projet partagé avec une équipe, le passage est refusé aux autres. Sur un ordinateur seul, il reste permis et le Journal le note.
      </p>
      {gaps.length > 0 && (
        <p className="banner banner-warning" data-reserve-gaps>
          Un autre passage vers ce statut reste ouvert à tous depuis {gaps.map((k) => `« ${workflow.states.find((s) => s.key === k)?.label ?? k} »`).join(', ')}. Retirez-le, ou réservez-le aussi.
        </p>
      )}
    </div>
  );
}

/** Ligne repliée d'une transition (V-18) : le passage, puis ce qu'il exige. */
export function transitionLine(t: TransitionDef, workflow: WorkflowDef, roles: MethodDefinition['projectRoles'] = []): { title: string; detail: string | undefined } {
  const label = (k: string) => workflow.states.find((s) => s.key === k)?.label ?? k;
  const from = t.from === '*' ? 'Tout statut' : t.from.map(label).join(', ') || '(aucun)';
  const conditions = t.conditions?.length ?? 0;
  const parts = [
    ...(t.label && t.label !== label(t.to) ? [`« ${t.label} »`] : []),
    ...(conditions > 0 ? [plural(conditions, 'condition', 'conditions')] : []),
    ...(t.ask ? [plural(t.ask.length, 'champ demandé', 'champs demandés')] : []),
    ...(t.set ? [plural(t.set.length, 'mise à jour', 'mises à jour')] : []),
    ...reservationWords(t, roles),
    ...(t.commentRequired ? ['commentaire obligatoire'] : []),
    ...(t.derogable ? ['exception possible'] : []),
  ];
  if (openPassage(workflow, t)) parts.push(t.conditions?.length ? 'condition sans effet' : 'réserve sans effet');
  return { title: `${from} → ${label(t.to)}`, detail: parts.length > 0 ? parts.join(', ') : undefined };
}

function WorkflowEditor({ def, wi, onChange }: { def: MethodDefinition; wi: number; onChange: (def: MethodDefinition) => void }) {
  const workflow = def.workflows[wi]!;
  const [stateLabel, setStateLabel] = useState('');
  const [stateCategory, setStateCategory] = useState<StateCategory>('active');
  const [tFrom, setTFrom] = useState('*');
  const [tTo, setTTo] = useState('');
  const folds = useFolds(workflow.transitions ?? []);
  const setWf = (next: WorkflowDef) => onChange({ ...def, workflows: def.workflows.map((w, i) => (i === wi ? next : w)) });
  const transitions = workflow.transitions;
  const users = def.objectTypes.filter((t) => t.workflow === workflow.key);
  const base = ['workflows', wi] as const;
  const stateSort = useRowSort({ items: workflow.states, keyOf: (s) => s.key, labelOf: (s) => s.label, onOrder: (states) => setWf({ ...workflow, states }) });
  const passageSort = useRowSort({ items: transitions ?? [], keyOf: (_t, i) => String(i), labelOf: (t) => passageText(workflow, t, def.projectRoles ?? []), onOrder: (next) => setWf({ ...workflow, transitions: next }) });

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
    folds.toggle(transitions.length, true);
  };

  return (
    <section className="studio-panel" aria-label={`Statuts ${workflow.label}`}>
      <div className="studio-grid">
        <div className="studio-label">
          <label htmlFor={fid(...base, 'label')}>
            Nom des statuts
          </label>
          <input id={fid(...base, 'label')} value={workflow.label} maxLength={120} onChange={(e) => setWf({ ...workflow, label: e.target.value })} />
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...base, 'initial')}>
            Statut initial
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
        Utilisé par : {users.length ? users.map((t) => t.label).join(', ') : 'aucun type d’élément'} · nom court <code>{workflow.key}</code>
      </p>

      <h3>Statuts</h3>
      <table aria-label="Statuts" className="table studio-table" id={fid(...base, 'states')}>
        <thead>
          <tr>
            <th scope="col">Libellé</th>
            <th scope="col">Catégorie</th>
            <th scope="col">Blocage</th>
            <th scope="col">Nom court</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody {...stateSort.listProps}>
          {workflow.states.map((s, i) => (
            <tr key={s.key} id={fid(...base, 'states', i)} {...stateSort.rowProps(i)}>
              <td className="studio-table-grip">
                {stateSort.grip(i, `Ranger le statut « ${s.label} »`)}
                <input
                  id={fid(...base, 'states', i, 'label')}
                  aria-label={`Libellé du statut ${i + 1}`}
                  value={s.label}
                  maxLength={120}
                  onChange={(e) => setWf({ ...workflow, states: workflow.states.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
                />
              </td>
              <td>
                <select
                  id={fid(...base, 'states', i, 'category')}
                  aria-label={`Catégorie du statut ${s.label}`}
                  value={s.category}
                  onChange={(e) =>
                    setWf({ ...workflow, states: workflow.states.map((x, j) => (j === i ? withCategory(x, e.target.value as StateCategory) : x)) })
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
                  <span className="sr-only">Le statut {s.label} </span>
                  {/* La colonne s'appelle « Blocage » : la phrase ne se répète à l'œil que sans les titres (fenêtre étroite). */}
                  <span className="studio-table-word">signale un blocage</span>
                </label>
              </td>
              <td>
                <code className="studio-key">{s.key}</code>
                {s.key === workflow.initial && <span className="muted small"> (initial)</span>}
              </td>
              <td className="nowrap studio-table-gestures">
                <Button size="sm" variant="ghost" aria-label={`Monter le statut ${s.label}`} atEdge={i === 0} onClick={() => setWf({ ...workflow, states: move(workflow.states, i, -1) })}>
                  ↑
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Descendre le statut ${s.label}`}
                  atEdge={i === workflow.states.length - 1}
                  onClick={() => setWf({ ...workflow, states: move(workflow.states, i, 1) })}
                >
                  ↓
                </Button>
                <Button size="sm" variant="danger" aria-label={`Retirer le statut ${s.label}`} disabled={workflow.states.length === 1} onClick={() => setWf(removeState(workflow, s.key))}>
                  Retirer
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {stateSort.layer}
      <form className="studio-add" onSubmit={addState} aria-label="Ajouter un statut">
        <div className="studio-label">
          <label htmlFor={fid(...base, 'new-state-label')}>
            Libellé du nouveau statut
          </label>
          <input id={fid(...base, 'new-state-label')} value={stateLabel} maxLength={120} onChange={(e) => setStateLabel(e.target.value)} />
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...base, 'new-state-category')}>
            Catégorie du nouveau statut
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
          Ajouter le statut
        </Button>
      </form>
      <StateAdviceEditor workflow={workflow} projectFields={def.projectFields} idBase={[...base]} onChange={setWf} />
      <p className="muted small">
        La catégorie est la seule signification connue du logiciel : « Terminé » et « Annulé » closent l’élément dans les vues et le tableau de bord.
      </p>

      <WorkflowSchema
        workflow={workflow}
        roles={def.projectRoles ?? []}
        edit={{
          onOpen: (index) => {
            folds.toggle(index, true);
            // Le réglage est plus bas dans la page : il s'ouvre et reçoit le focus.
            setTimeout(() => focusFirst([fid(...base, 'transitions', index, 'label'), fid(...base, 'transitions', index)]), 0);
          },
          onAdd: (from, to) => setWf(addPassage(workflow, from, to)),
          onPlace: (places) => setWf(placeStates(workflow, places)),
          onRename: (key, label) => setWf({ ...workflow, states: workflow.states.map((s) => (s.key === key ? { ...s, label } : s)) }),
          onArrange: () => setWf(unplaceStates(workflow)),
          onDraw: () => setWf(chainPassages(workflow)),
        }}
      />

      <h3>Passages d’un statut à l’autre</h3>
      <fieldset className="studio-radios is-line" id={fid(...base, 'transitions')}>
        <legend>Quels passages sont permis ?</legend>
        <label className="checkbox">
          <input type="radio" name={`mode-${workflow.key}`} checked={!transitions} onChange={() => setWf(makeFree(workflow))} />
          Tous : on passe librement d’un statut à un autre
        </label>
        <label className="checkbox">
          <input type="radio" name={`mode-${workflow.key}`} checked={!!transitions} onChange={() => setWf(declareAllTransitions(workflow))} />
          Seulement ceux de la liste
        </label>
      </fieldset>
      {!transitions && <p className="muted">Choisissez « Seulement ceux de la liste » pour ajouter des conditions ou exiger un commentaire.</p>}
      {transitions && (
        <>
          {transitions.length === 0 && <p className="muted">Aucun passage : les éléments resteront dans leur statut initial.</p>}
          <div {...passageSort.listProps}>
          {transitions.map((t, ti) => (
            <div key={ti} className="studio-sort-row" {...passageSort.rowProps(ti)}>
            {passageSort.grip(ti, `Ranger le passage ${passageText(workflow, t, def.projectRoles ?? [])}`)}
            <Fold {...transitionLine(t, workflow, def.projectRoles)} open={folds.isOpen(ti)} onToggle={(open) => folds.toggle(ti, open)}>
            <TransitionCard
              t={t}
              ti={ti}
              wi={wi}
              workflow={workflow}
              def={def}
              count={transitions.length}
              onChange={(next) => setWf({ ...workflow, transitions: transitions.map((x, j) => (j === ti ? next : x)) })}
              onRemove={() => setWf({ ...workflow, transitions: transitions.filter((_, j) => j !== ti) })}
              onDuplicate={() => {
                setWf(duplicatePassage(workflow, ti));
              }}
              onMove={(delta) => setWf({ ...workflow, transitions: move(transitions, ti, delta) })}
            />
            </Fold>
            </div>
          ))}
          {passageSort.layer}
          </div>
          <form className="studio-add" onSubmit={addTransition} aria-label="Ajouter un passage">
            <div className="studio-label">
              <label htmlFor={fid(...base, 'new-from')}>
                Depuis
              </label>
              <select id={fid(...base, 'new-from')} value={tFrom} onChange={(e) => setTFrom(e.target.value)}>
                <option value="*">Tout statut</option>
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
              Ajouter le passage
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
      <nav className="studio-side" aria-label="Statuts">
        <SideList
          items={def.workflows}
          selected={index}
          onSelect={onSelect}
          onOrder={(workflows) => {
            onSelect(workflows.indexOf(def.workflows[index]!));
            onChange({ ...def, workflows });
          }}
          onRename={(i, name) => onChange({ ...def, workflows: def.workflows.map((w, j) => (j === i ? { ...w, label: name } : w)) })}
          what="des statuts"
          idOf={(i) => fid('workflows', i)}
        />
        <form onSubmit={add} className="studio-side-add">
          <div className="studio-label">
            <label htmlFor="studio-new-workflow">
              Nouveaux statuts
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
            Ajouter ces statuts
          </Button>
        </form>
        {index >= 0 && (
          <Button
            size="sm"
            onClick={() => {
              onChange(duplicateWorkflow(def, index));
              onSelect(def.workflows.length);
            }}
          >
            Dupliquer ces statuts
          </Button>
        )}
        {index >= 0 && (
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              const w = def.workflows[index]!;
              void askConfirm({ title: 'Retirer ces statuts ?', message: `Retirer les statuts « ${w.label} » ? Les types qui les utilisent n’auront plus de statut.`, confirmLabel: 'Retirer ces statuts', cancelLabel: 'Garder ces statuts' }).then((yes) => {
                if (!yes) return;
                onChange(removeWorkflow(def, w.key));
                onSelect(Math.max(0, index - 1));
              });
            }}
          >
            Retirer ces statuts
          </Button>
        )}
      </nav>
      {index >= 0 ? <WorkflowEditor key={def.workflows[index]!.key} def={def} wi={index} onChange={onChange} /> : <p className="muted">Aucun statut.</p>}
    </div>
  );
}
