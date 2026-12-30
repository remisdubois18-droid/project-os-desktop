/**
 * Fenêtre d'un automatisme (D-603) : « Quand », « Seulement si », « Alors », « Sinon », en listes à choix. La phrase entière se lit en bas pendant la
 * saisie. Seuls les choix permis par le type d'élément sont proposés ; le service contrôle tout de nouveau.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { FLOW_ACTIONS_MAX, FLOW_CONDITIONS_MAX, FLOW_DAYS_MAX, FLOW_NAME_MAX, FLOW_TEXT_MAX, FLOW_TITLE_MAX, type FlowAction, type FlowCondition, type FlowSpec, type FlowTrial } from '../../../core/contracts/api/flows';
import type { FieldValue } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { dueField } from '../../../core/domain/work-due';
import { actsOnce, creatableTypes, dateFields, decidedByPeople, hasDue, personFields, triggerFields, valueFields, watchableFields } from '../../../core/domain/flows';
import { flowText } from '../../../core/domain/method-flows';
import { findType } from '../../../core/domain/method-model';
import { toApiError } from '../../api/client';
import { FieldInput } from '../../components/FieldInput';
import { Sign } from '../../components/icons';
import { usePeople } from '../../components/people-context';
import { PersonInput } from '../../components/PersonInput';
import { Button, ConfirmClose, FormField, Modal } from '../../components/ui';
import { actionChoices, checkSpec, conditionChoices, newAction, newCondition, newTrigger, refitter, startValue, statesOf, triggerChoices, type Choice } from './flow-draft';
import { FlowMessage } from './FlowMessage';
import { FlowTrialView } from './FlowTrial';
import { FlowSchedule } from './FlowSchedule';
import { ProposalNotes } from '../../components/ai-propose/ProposalNotes';
import { Pick } from './Pick';

const MARKS = (type: ObjectTypeDef | null, of: string) => (type ? `${hasDue(type) ? '{titre}, {référence} et {échéance}' : '{titre} et {référence}'} sont remplacés par ceux de ${of}, {date} par le jour même.` : '{date} est remplacé par le jour même.');
const STARTS = [{ key: 'item', label: 'un élément' }, { key: 'schedule', label: 'une heure fixe arrive' }];

const asOptions = <K extends string>(choices: readonly Choice<K>[]) => choices.map((c) => ({ key: c.kind, label: c.label }));
const WORKDAY_HINT = <span className="small muted">Un jour non travaillé passe au jour de travail suivant.</span>;
const YES_NO = [{ key: 'yes', label: 'est' }, { key: 'no', label: 'n’est pas' }];
const LATE = [{ key: 'yes', label: 'en retard' }, { key: 'no', label: 'pas en retard' }];
const FILLED = [{ key: 'yes', label: 'est rempli' }, { key: 'no', label: 'est vide' }];

/** Nombre de jours ; vide pendant la saisie, il vaut `NaN` et l'enregistrement est refusé. */
function Days({ label, value, min, onChange }: { label: string; value: number; min: number; onChange(n: number): void }) {
  return <input type="number" inputMode="numeric" className="flow-days" aria-label={label} min={min} max={FLOW_DAYS_MAX} step={1} value={Number.isNaN(value) ? '' : value} onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))} />;
}

type DueSide = 'before' | 'on' | 'after';
const DUE_SIDES = [{ key: 'before', label: 'jours avant l’échéance' }, { key: 'on', label: 'le jour de l’échéance' }, { key: 'after', label: 'jours après l’échéance' }];

function DueWhen({ days, onChange }: { days: number; onChange(days: number): void }) {
  const [side, setSide] = useState<DueSide>(days === 0 ? 'on' : days < 0 ? 'before' : 'after');
  const [count, setCount] = useState(Math.abs(days) || 1);
  const set = (s: DueSide, n: number) => {
    setSide(s);
    setCount(n);
    onChange(s === 'on' ? 0 : s === 'before' ? -n : n);
  };
  return (
    <>
      {side !== 'on' && <Days label="Nombre de jours" value={count} min={1} onChange={(n) => set(side, n)} />}
      <Pick label="Avant ou après l’échéance" value={side} options={DUE_SIDES} onChange={(s) => set(s as DueSide, count)} />
    </>
  );
}

function ValueOf({ type, field, value, emptyHint, onChange }: { type: ObjectTypeDef; field: string; value: FieldValue; emptyHint?: string; onChange(v: FieldValue): void }) {
  const id = useId();
  const found = type.fields.find((f) => f.key === field);
  if (!found) return null;
  const def: FieldDef = { ...found, required: false };
  return (
    <FormField label={`Valeur de « ${def.label} »`} htmlFor={id} hint={emptyHint}>
      <FieldInput def={def} id={id} value={value} onChange={onChange} />
    </FormField>
  );
}

function PersonName({ value, onChange }: { value: string; onChange(v: string): void }) {
  const id = useId();
  return (
    <FormField label="Personne" htmlFor={id}>
      <PersonInput id={id} value={value} onChange={onChange} choices={usePeople()} />
    </FormField>
  );
}

function Line({ children, onRemove, removeLabel }: { children: ReactNode; onRemove?: (() => void) | undefined; removeLabel: string }) {
  return (
    <li className="flow-line">
      <div className="flow-line-fields">{children}</div>
      {onRemove && (
        <Button size="sm" variant="ghost" aria-label={removeLabel} title={removeLabel} onClick={onRemove}>
          <Sign kind="no" />
        </Button>
      )}
    </li>
  );
}

function ConditionFields({ c, def, type, onChange }: { c: FlowCondition; def: MethodDefinition; type: ObjectTypeDef; onChange(c: FlowCondition): void }) {
  const is = <Pick label="Est ou n’est pas" value={c.is ? 'yes' : 'no'} options={c.kind === 'filled' ? FILLED : c.kind === 'late' ? LATE : YES_NO} onChange={(k) => onChange({ ...c, is: k === 'yes' })} />;
  switch (c.kind) {
    case 'late':
      return is;
    case 'state':
      return <>{is}<Pick label="Statut" value={c.state} options={statesOf(def, type.key)} onChange={(state) => onChange({ ...c, state })} /></>;
    case 'filled':
      return <><Pick label="Champ" value={c.field} options={watchableFields(type)} onChange={(field) => onChange({ ...c, field })} />{is}</>;
    case 'person':
      return <><Pick label="Champ" value={c.field} options={personFields(type)} onChange={(field) => onChange({ ...c, field })} />{is}<PersonName value={c.name} onChange={(name) => onChange({ ...c, name })} /></>;
    case 'value':
      return <><Pick label="Champ" value={c.field} options={valueFields(type)} onChange={(field) => onChange({ ...c, field, value: startValue(type.fields.find((f) => f.key === field)) })} />{is}<ValueOf type={type} field={c.field} value={c.value} onChange={(value) => onChange({ ...c, value })} /></>;
  }
}

/** `type` `null` : pour tout le projet, sans élément. */
function ActionFields({ a, def, type, onChange }: { a: FlowAction; def: MethodDefinition; type: ObjectTypeDef | null; onChange(a: FlowAction): void }) {
  const id = useId();
  if (a.kind === 'message') return <FlowMessage a={a} marks={MARKS(type, 'l’élément')} onChange={onChange} />;
  if (a.kind === 'comment' || a.kind === 'remind') {
    return (
      <FormField label={a.kind === 'comment' ? 'Commentaire' : 'Texte du rappel'} htmlFor={id} hint={MARKS(type, 'l’élément')}>
        <input id={id} type="text" value={a.text} maxLength={a.kind === 'comment' ? FLOW_TEXT_MAX : 200} onChange={(e) => onChange({ ...a, text: e.target.value })} />
      </FormField>
    );
  }
  if (a.kind === 'create') {
    const made = findType(def, a.typeKey);
    return (
      <>
        <Pick label="Type de l’élément à créer" value={a.typeKey} options={creatableTypes(def)} onChange={(typeKey) => onChange({ ...a, typeKey, days: null })} />
        <FormField label="Titre du nouvel élément" htmlFor={id} hint={MARKS(type, 'l’élément de départ')}>
          <input id={id} type="text" value={a.title} maxLength={FLOW_TITLE_MAX} onChange={(e) => onChange({ ...a, title: e.target.value })} />
        </FormField>
        {type && (
          <>
            <label className="checkbox"><input type="checkbox" checked={a.samePerson} onChange={(e) => onChange({ ...a, samePerson: e.target.checked })} />Même responsable</label>
            <label className="checkbox"><input type="checkbox" checked={a.child} onChange={(e) => onChange({ ...a, child: e.target.checked })} />Le ranger sous l’élément de départ</label>
          </>
        )}
        {made && dueField(def, made.key) && (
          <span className="flow-inline">
            <label className="checkbox"><input type="checkbox" checked={a.days !== null} onChange={(e) => onChange({ ...a, days: e.target.checked ? 7 : null })} />Lui donner une échéance</label>
            {a.days !== null && <><span>dans</span><Days label="Échéance dans, en jours" value={a.days} min={0} onChange={(days) => onChange({ ...a, days })} /><span>jours</span>{a.days > 0 && WORKDAY_HINT}</>}
          </span>
        )}
        {type && <span className="small muted">Cet automatisme n’agira pas sur les éléments qu’il a créés.</span>}
      </>
    );
  }
  if (!type) return null; // les autres gestes demandent un élément
  switch (a.kind) {
    case 'state':
      return <Pick label="Nouveau statut" value={a.to} options={statesOf(def, type.key)} onChange={(to) => onChange({ ...a, to })} />;
    case 'value':
      return <><Pick label="Champ à remplir" value={a.field} options={valueFields(type)} onChange={(field) => onChange({ ...a, field, value: startValue(type.fields.find((f) => f.key === field)) })} /><ValueOf type={type} field={a.field} value={a.value} emptyHint="Sans valeur, le champ sera vidé." onChange={(value) => onChange({ ...a, value })} /></>;
    case 'person':
      return <><Pick label="Champ à remplir" value={a.field} options={personFields(type)} onChange={(field) => onChange({ ...a, field })} /><PersonName value={a.name} onChange={(name) => onChange({ ...a, name })} /></>;
    case 'date':
      return <><Pick label="Date à fixer" value={a.field} options={dateFields(type)} onChange={(field) => onChange({ ...a, field })} /><span>dans</span><Days label="Nombre de jours" value={a.days} min={0} onChange={(days) => onChange({ ...a, days })} /><span>jours</span>{a.days > 0 && a.field === dueField(def, type.key)?.key && WORKDAY_HINT}</>;
  }
}

type Part = 'only' | 'then' | 'otherwise';

function ActionList({ list, part, def, type, choices, onMoved, onChange }: { list: readonly FlowAction[]; part: 'then' | 'otherwise'; def: MethodDefinition; type: ObjectTypeDef | null; choices: readonly Choice<FlowAction['kind']>[]; onMoved(to: { part: Part; line: number }): void; onChange(list: FlowAction[]): void }) {
  const other = part === 'otherwise';
  // La dernière action de « Alors » reste ; celle de « Sinon » emporte sa partie.
  const min = other ? 0 : 1;
  return (
    <>
      {list.length > 0 && (
        <ul className="flow-lines">
          {list.map((a, i) => {
            const put = (next: FlowAction) => onChange(list.map((x, j) => (j === i ? next : x)));
            const drop = () => {
              onChange(list.filter((_, j) => j !== i));
              onMoved({ part, line: Math.max(0, i - 1) });
            };
            return (
              <Line key={i} onRemove={list.length > min ? drop : undefined} removeLabel={other ? `Retirer l’action ${i + 1} du « sinon »` : `Retirer l’action ${i + 1}`}>
                <Pick label={other ? `Sinon, action ${i + 1}` : `Action ${i + 1}`} value={a.kind} options={asOptions(choices)} onChange={(k) => put(newAction(k as FlowAction['kind'], def, type))} />
                <ActionFields a={a} def={def} type={type} onChange={put} />
              </Line>
            );
          })}
        </ul>
      )}
      {list.length < FLOW_ACTIONS_MAX && (
        <Button size="sm" variant="ghost" data-add="" onClick={() => { onChange([...list, newAction('remind', def, type)]); onMoved({ part, line: list.length }); }}>
          {other ? 'Ajouter une action au « sinon »' : 'Ajouter une action'}
        </Button>
      )}
    </>
  );
}

export interface FlowDraft {
  name: string;
  spec: FlowSpec;
  /** `false` : enregistré sans agir (D-981). Absent : actif, ou comme il était. */
  enabled?: boolean;
}

/** `onSave` rend la raison d'un refus, ou `null`. */
export function FlowEditor({ def, start, isNew, forMethod = false, proposed, onTry, onSave, onClose }: { def: MethodDefinition; start: FlowDraft; isNew: boolean; /** Proposé par une méthode (D-634) : aucune personne nommée. */ forMethod?: boolean; /** Proposé par une IA (D-1014) : ce qui n'a pas été repris. Quitter se confirme, et il s'enregistre sans agir tant que la personne ne le dit pas. */ proposed?: readonly string[] | undefined; /** Essai sans rien changer (D-980) ; absent, il n'est pas proposé. */ onTry?: ((spec: FlowSpec) => Promise<FlowTrial>) | undefined; onSave(d: FlowDraft): Promise<string | null>; onClose(): void }) {
  const id = useId();
  const [name, setName] = useState(start.name);
  const [spec, setSpec] = useState(start.spec);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(!proposed);
  const [trial, setTrial] = useState<FlowTrial | null>(null);
  const [trying, setTrying] = useState(false);
  const latest = useRef(spec);
  latest.current = spec;
  const trialBox = useRef<HTMLElement>(null);
  const [leaving, setLeaving] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const type = findType(def, spec.typeKey);
  const changed = proposed !== undefined || name !== start.name || JSON.stringify(spec) !== JSON.stringify(start.spec);
  const close = () => (changed ? setLeaving(true) : onClose());
  // Une ligne ajoutée reçoit le focus ; une ligne retirée le rend à la précédente, sinon au bouton d'ajout de sa partie.
  const [moved, setMoved] = useState<{ part: Part; line: number } | null>(null);
  useEffect(() => {
    if (!moved) return;
    const part = body.current?.querySelector(`[data-part="${moved.part}"]`);
    const line = part?.querySelectorAll('.flow-line')[moved.line]?.querySelector<HTMLElement>('select');
    (line ?? part?.querySelector<HTMLElement>('[data-add]'))?.focus();
    setMoved(null);
  }, [moved]);
  const patch = (p: Partial<FlowSpec>) => {
    setError('');
    setTrial(null); // il valait pour le réglage d'avant
    setSpec((s) => ({ ...s, ...p }));
  };
  const submit = async () => {
    if (busy) return;
    const checked = checkSpec(spec, def);
    if (!checked.ok) return setError(checked.message);
    setBusy(true);
    const refused = await onSave({ name: name.trim(), spec: checked.spec, ...(isNew && !active ? { enabled: false } : {}) });
    setBusy(false);
    if (refused) setError(refused);
    else onClose();
  };
  const tryIt = async () => {
    if (trying || !onTry) return;
    const checked = checkSpec(spec, def);
    if (!checked.ok) return setError(checked.message);
    setError('');
    setTrying(true);
    try {
      const found = await onTry(checked.spec);
      // Réglage changé pendant l'essai : ce résultat ne le décrit plus.
      if (latest.current === spec) setTrial(found);
    } catch (e) {
      if (latest.current === spec) setError(toApiError(e).message);
    } finally {
      setTrying(false);
    }
  };
  // Le résultat s'affiche sous la phrase, parfois hors de vue : la fenêtre y descend, et un lecteur d'écran le lit.
  useEffect(() => {
    if (trial) trialBox.current?.focus();
  }, [trial]);
  const conditions = (t: ObjectTypeDef) => conditionChoices(def, t).filter((c) => !forMethod || c.kind !== 'person');
  const ready = checkSpec(spec, def).ok;
  const { when } = spec;
  const once = actsOnce(spec);
  /** Élément sur lequel il agit. */
  const on = once ? null : (type ?? null);
  const lists = { def, type: on, choices: actionChoices(def, on).filter((c) => !forMethod || c.kind !== 'person'), onMoved: setMoved };
  // Le départ quitté revient tel qu'il était réglé.
  const [refitted] = useState(() => refitter(def));
  const lastWhen = useRef<Partial<Record<'item' | 'schedule', FlowSpec['when']>>>({});
  const switchStart = (to: string) => {
    lastWhen.current[when.kind === 'schedule' ? 'schedule' : 'item'] = when;
    if (to === 'item') return restart({ when: lastWhen.current.item ?? newTrigger('created') });
    // Des conditions sont déjà écrites : elles ne valent que pour un élément.
    const fixed = newTrigger('schedule');
    return restart({ when: lastWhen.current.schedule ?? (fixed.kind === 'schedule' ? { ...fixed, each: spec.only.length > 0 } : fixed) });
  };
  /** Un départ ou un type différent : ce qui n'est plus permis part. */
  const restart = (p: Partial<FlowSpec>) => {
    setError('');
    setTrial(null);
    setSpec(refitted(spec, p));
  };
  const typePick = <Pick label="Type d’élément" value={spec.typeKey} options={def.objectTypes} onChange={(typeKey) => restart({ typeKey })} />;
  return (
    <Modal
      title={isNew ? 'Nouvel automatisme' : 'Modifier l’automatisme'}
      wide
      onClose={close}
      ownQuestion
      footer={
        <>
          <Button onClick={close}>Annuler</Button>
          {onTry && (
            <Button aria-disabled={trying} onClick={() => void tryIt()}>
              {trying ? 'Essai en cours…' : 'Essayer sans rien changer'}
            </Button>
          )}
          <Button data-shortcut="save" variant="primary" disabled={busy} onClick={() => void submit()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="flow-editor" ref={body}>
        <ProposalNotes notes={proposed} />
        <section className="flow-step" aria-labelledby={`${id}-when`}>
          <h3 id={`${id}-when`}>Quand</h3>
          <div className="flow-line-fields">
            <Pick label="Ce qui le lance" value={when.kind === 'schedule' ? 'schedule' : 'item'} options={STARTS} onChange={switchStart} />
            {when.kind === 'schedule' ? (
              <>
                <FlowSchedule when={when} onChange={(next) => (next.each === when.each ? patch({ when: next }) : restart({ when: next }))} />
                {when.each && typePick}
                <span className="small muted">L’application doit être ouverte. Sinon, il agit à la prochaine ouverture, une seule fois.</span>
              </>
            ) : (
              typePick
            )}
            {type && when.kind !== 'schedule' && (
              <>
                <span>:</span>
                <Pick label="Ce qui arrive" value={when.kind} options={asOptions(triggerChoices(def, type))} onChange={(k) => patch({ when: newTrigger(k as typeof when.kind) })} />
                {when.kind === 'state' && (
                  <Pick
                    label="Statut atteint"
                    value={when.to ?? 'any:'}
                    options={[{ key: 'any:', label: 'vers n’importe quel statut' }, ...statesOf(def, type.key).map((s) => ({ key: s.key, label: `vers « ${s.label} »` }))]}
                    onChange={(k) => patch({ when: { kind: 'state', to: k === 'any:' ? null : k } })}
                  />
                )}
                {when.kind === 'field' && <Pick label="Champ suivi" value={when.field} options={triggerFields(type)} onChange={(field) => patch({ when: { kind: 'field', field } })} />}
                {when.kind === 'due' && <DueWhen days={when.days} onChange={(days) => patch({ when: { kind: 'due', days } })} />}
              </>
            )}
          </div>
        </section>
        {(type || once) && (
          <>
            {type && !once && <section className="flow-step" aria-labelledby={`${id}-only`} data-part="only">
              <h3 id={`${id}-only`}>Seulement si</h3>
              {spec.only.length > 0 && (
                <ul className="flow-lines">
                  {spec.only.map((c, i) => {
                    const put = (next: FlowCondition | null) => patch({ only: next ? spec.only.map((x, j) => (j === i ? next : x)) : spec.only.filter((_, j) => j !== i) });
                    return (
                      <Line key={i} onRemove={() => { put(null); setMoved({ part: 'only', line: Math.max(0, i - 1) }); }} removeLabel={`Retirer la condition ${i + 1}`}>
                        <Pick label={`Condition ${i + 1}`} value={c.kind} options={asOptions(conditions(type))} onChange={(k) => put(newCondition(k as FlowCondition['kind'], type))} />
                        <ConditionFields c={c} def={def} type={type} onChange={put} />
                      </Line>
                    );
                  })}
                </ul>
              )}
              {spec.only.length < FLOW_CONDITIONS_MAX && conditions(type).length > 0 && (
                <Button size="sm" variant="ghost" data-add="" onClick={() => { patch({ only: [...spec.only, newCondition(conditions(type)[0]!.kind, type)] }); setMoved({ part: 'only', line: spec.only.length }); }}>
                  Ajouter une condition
                </Button>
              )}
            </section>}
            <section className="flow-step" aria-labelledby={`${id}-then`} data-part="then">
              <h3 id={`${id}-then`}>Alors</h3>
              {on && decidedByPeople(on) && <p className="small muted">Le statut et les champs de ce type d’élément se changent à la main.</p>}
              <ActionList list={spec.then} part="then" {...lists} onChange={(then) => patch({ then })} />
            </section>
            {!once && (spec.only.length > 0 || spec.otherwise) && (
              <section className="flow-step" aria-labelledby={`${id}-otherwise`} data-part="otherwise">
                <h3 id={`${id}-otherwise`}>Sinon</h3>
                {!spec.otherwise && <p className="small muted">Facultatif : ce qui se fait quand une condition n’est pas remplie.</p>}
                <ActionList list={spec.otherwise ?? []} part="otherwise" {...lists} onChange={(otherwise) => patch({ otherwise: otherwise.length > 0 ? otherwise : undefined })} />
              </section>
            )}
          </>
        )}
        {ready && (
          <p className="flow-preview" data-testid="flow-preview">
            {flowText(spec, def)}
          </p>
        )}
        {trial && (
          <section ref={trialBox} tabIndex={-1} className="flow-trial-box" aria-label="Résultat de l’essai">
            <FlowTrialView trial={trial} spec={spec} />
          </section>
        )}
        <FormField label={forMethod ? 'Nom' : 'Nom (facultatif)'} required={forMethod} htmlFor={`${id}-name`}>
          <input id={`${id}-name`} type="text" value={name} maxLength={FLOW_NAME_MAX} onChange={(e) => setName(e.target.value)} />
        </FormField>
        {isNew && !forMethod && (
          <label className="checkbox"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />Actif dès l’enregistrement</label>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {leaving && <ConfirmClose onContinue={() => setLeaving(false)} onDiscard={onClose} />}
    </Modal>
  );
}
