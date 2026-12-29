/**
 * Conditions d'un filtre (D-920) : une ligne par condition, « et » ou « ou » entre elles, et des groupes pour mêler les deux. Chaque choix
 * s'applique aussitôt ; une ligne incomplète ne cache rien. Sert à la fenêtre « Filtrer » d'un projet et à « Toutes les tâches ».
 */
import { useEffect, useId, useRef } from 'react';
import { FILTER_GROUPS_MAX, FILTER_RULES_MAX, FILTER_VALUES_MAX, FILTER_VALUE_LENGTH, type FilterRule, type FilterRules, type RuleMatch, type RuleOp } from '../../core/contracts/filter-rules';
import { opAlone, opWords, opsOf, PERIODS, PERIOD_LABELS, ruleNumber, YES_NO, type RuleField } from '../../core/domain/filter-rules';
import './filter-rules.css';
import { PickToAdd } from './PickToAdd';
import { Button } from './ui';

export interface FilterRulesEditorProps {
  fields: readonly RuleField[];
  value: FilterRules | null | undefined;
  /** `null` : plus aucune condition. */
  onChange: (rules: FilterRules | null) => void;
  currentName?: (name: string) => string;
  legend?: string;
}

const MATCH_WORD: Record<RuleMatch, string> = { all: 'et', any: 'ou' };
const blank = (field: RuleField): FilterRule => ({ field: field.key, op: opsOf(field.kind)[0]!, values: field.kind === 'flag' ? ['true'] : field.kind === 'date' ? ['week'] : [] });

export function FilterRulesEditor({ fields, value, onChange, currentName = (n) => n, legend = 'Conditions sur les autres informations' }: FilterRulesEditorProps) {
  const box = useRef<HTMLFieldSetElement>(null);
  /** Où va le focus après le prochain dessin : la ligne ajoutée, ou un bouton quand une ligne est partie. */
  const focus = useRef<string | null>(null);
  useEffect(() => {
    if (!focus.current) return;
    box.current?.querySelector<HTMLElement>(focus.current)?.focus();
    focus.current = null;
  });
  const groups = value?.groups ?? [];
  const match = value?.match ?? 'all';
  const send = (next: FilterRules['groups'], how: RuleMatch = match) => {
    const kept = next.filter((g) => g.rules.length > 0);
    onChange(kept.length > 0 ? { match: how, groups: kept } : null);
  };
  const setGroup = (at: number, group: FilterRules['groups'][number]) => send(groups.map((g, i) => (i === at ? group : g)));
  const first = fields.find((f) => f.key === 'state') ?? fields[0];
  if (!first) return null;
  const addRule = (at: number) => {
    const group = groups[at];
    focus.current = `[data-rule="${at}-${group?.rules.length ?? 0}"] select`;
    if (group) setGroup(at, { ...group, rules: [...group.rules, blank(first)] });
    else send([...groups, { match: 'all', rules: [blank(first)] }]);
  };
  const removeRule = (at: number, rule: number) => {
    const group = groups[at]!;
    focus.current = group.rules.length > 1 ? `[data-add-rule="${at}"]` : '[data-add-first], [data-add-rule="0"]';
    setGroup(at, { ...group, rules: group.rules.filter((_, i) => i !== rule) });
  };
  // Chaque choix s'applique aussitôt : fermer la fenêtre ne perd rien, et ne demande donc rien (`data-typing-ignored`).
  return (
    <fieldset ref={box} className="filter-rules" data-typing-ignored data-testid="filter-rules">
      <legend>{legend}</legend>
      {groups.map((group, at) => (
        <div key={at}>
          {at > 0 && (
            <label className="filter-rules-link">
              <span className="sr-only">Entre les groupes de conditions</span>
              <select value={match} onChange={(e) => send(groups, e.target.value as RuleMatch)}>
                <option value="all">et aussi</option>
                <option value="any">ou bien</option>
              </select>
            </label>
          )}
          <div className={groups.length > 1 ? 'filter-rules-group is-boxed' : 'filter-rules-group'} role="group" aria-label={groups.length > 1 ? `Groupe de conditions ${at + 1}` : 'Conditions'}>
            {group.rules.length > 1 && (
              <label className="filter-rules-match">
                <span>Garder ce qui remplit</span>
                <select value={group.match} onChange={(e) => setGroup(at, { ...group, match: e.target.value as RuleMatch })}>
                  <option value="all">toutes ces conditions</option>
                  <option value="any">au moins une de ces conditions</option>
                </select>
              </label>
            )}
            {group.rules.map((rule, i) => (
              <RuleRow
                key={i}
                place={`${at}-${i}`}
                name={groups.length > 1 ? `Groupe ${at + 1}, condition ${i + 1}` : `Condition ${i + 1}`}
                link={i > 0 ? MATCH_WORD[group.match] : null}
                rule={rule}
                fields={fields}
                currentName={currentName}
                onChange={(next) => setGroup(at, { ...group, rules: group.rules.map((r, j) => (j === i ? next : r)) })}
                onRemove={() => removeRule(at, i)}
              />
            ))}
            {group.rules.length < FILTER_RULES_MAX && (
              <Button size="sm" variant="ghost" data-add-rule={at} aria-label={groups.length > 1 ? `Ajouter une condition au groupe ${at + 1}` : undefined} onClick={() => addRule(at)}>
                Ajouter une condition
              </Button>
            )}
          </div>
        </div>
      ))}
      {groups.length === 0 && (
        <Button size="sm" data-add-first="" onClick={() => addRule(0)}>
          Ajouter une condition
        </Button>
      )}
      {groups.length > 0 && groups.length < FILTER_GROUPS_MAX && (
        <Button size="sm" variant="ghost" onClick={() => addRule(groups.length)}>
          Ajouter un groupe de conditions
        </Button>
      )}
    </fieldset>
  );
}

interface RuleRowProps {
  place: string;
  name: string;
  link: string | null;
  rule: FilterRule;
  fields: readonly RuleField[];
  currentName: (name: string) => string;
  onChange: (rule: FilterRule) => void;
  onRemove: () => void;
}

function RuleRow({ place, name, link, rule, fields, currentName, onChange, onRemove }: RuleRowProps) {
  const field = fields.find((f) => f.key === rule.field);
  const setOp = (op: RuleOp) => {
    // Une date n'est pas une période : la valeur d'avant ne se lirait plus.
    const lost = opAlone(op) || (field?.kind === 'date' && (op === 'period') !== (rule.op === 'period'));
    onChange(lost ? { field: rule.field, op, values: op === 'period' ? ['week'] : [] } : { ...rule, op });
  };
  return (
    <div className="filter-rule" data-rule={place} role="group" aria-label={name}>
      <span className="filter-rule-link">{link}</span>
      <select
        aria-label={`${name} : information`}
        value={field ? rule.field : ''}
        onChange={(e) => {
          const next = fields.find((f) => f.key === e.target.value);
          if (next) onChange(blank(next));
        }}
      >
        {!field && <option value="">Absente de cette vue</option>}
        {fields.map((f) => (
          <option key={f.key} value={f.key}>
            {f.label}
          </option>
        ))}
      </select>
      {field && (
        <select aria-label={`${name} : comparaison`} value={rule.op} onChange={(e) => setOp(e.target.value as RuleOp)}>
          {opsOf(field.kind).map((op) => (
            <option key={op} value={op}>
              {opWords(field.kind, op)}
            </option>
          ))}
        </select>
      )}
      <Button size="sm" variant="ghost" className="filter-rule-remove" aria-label={`Retirer : ${name}`} onClick={onRemove}>
        Retirer
      </Button>
      {field && !opAlone(rule.op) && (
        <div className="filter-rule-value">
          <RuleValueInput name={name} rule={rule} field={field} currentName={currentName} onChange={onChange} />
        </div>
      )}
    </div>
  );
}

function RuleValueInput({ name, rule, field, currentName, onChange }: Pick<RuleRowProps, 'name' | 'rule' | 'currentName' | 'onChange'> & { field: RuleField }) {
  const hint = useId();
  const label = `${name} : valeur`;
  const first = rule.values[0] ?? '';
  const one = (v: string) => onChange({ ...rule, values: v === '' ? [] : [v] });
  const person = field.kind === 'person';
  const chosen = person ? [...new Set((rule.people ?? []).map(currentName))] : rule.values;
  const setChosen = (list: string[]) => onChange(person ? { ...rule, values: [], people: list } : { ...rule, values: list });
  const options = field.options ?? [];
  if (field.kind === 'flag' || (field.kind === 'date' && rule.op === 'period')) {
    const list = field.kind === 'flag' ? YES_NO : PERIODS.map((p) => ({ value: p, label: PERIOD_LABELS[p] }));
    return (
      <select aria-label={label} value={first} onChange={(e) => one(e.target.value)}>
        {list.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }
  if (person || (field.kind === 'choice' && field.long)) {
    const names = new Map(options.map((o) => [o.value, o.label]));
    return (
      <div className="people-input">
        {chosen.length > 0 && (
          <ul className="people-list">
            {chosen.map((v) => {
              const shown = names.get(v) ?? (person ? v : 'Élément introuvable');
              return (
                <li key={v} className="linked-item">
                  <span>{shown}</span>
                  <button
                    type="button"
                    className="link-button"
                    aria-label={`Retirer ${shown}`}
                    onClick={(e) => {
                      // Le bouton part avec la ligne : le curseur va au choix suivant.
                      e.currentTarget.closest('.people-input')?.querySelector<HTMLElement>('select')?.focus();
                      setChosen(chosen.filter((x) => x !== v));
                    }}
                  >
                    Retirer
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {chosen.length < FILTER_VALUES_MAX && <PickToAdd label={label} empty={chosen.length > 0 ? 'Ou bien…' : 'Choisir…'} choices={options.filter((o) => !chosen.includes(o.value)).map((o) => ({ id: o.value, label: o.label }))} onAdd={(v) => setChosen([...chosen, v])} />}
      </div>
    );
  }
  if (field.kind === 'choice') {
    return (
      <div className="checkbox-group" role="group" aria-label={label}>
        {options.map((o) => (
          <label key={o.value} className="checkbox">
            <input type="checkbox" checked={chosen.includes(o.value)} onChange={(e) => setChosen(e.target.checked ? [...chosen, o.value] : chosen.filter((v) => v !== o.value))} />
            {o.label}
          </label>
        ))}
      </div>
    );
  }
  if (field.kind === 'date') return <input type="date" aria-label={label} value={first} onChange={(e) => one(e.target.value)} />;
  const wrong = field.kind === 'number' && first.trim() !== '' && ruleNumber(first) === null;
  return (
    <span className="filter-rule-text">
      <input type="text" aria-label={label} inputMode={field.kind === 'number' ? 'decimal' : undefined} maxLength={FILTER_VALUE_LENGTH} autoComplete="off" value={first} aria-invalid={wrong || undefined} aria-describedby={wrong ? hint : undefined} onChange={(e) => one(e.target.value)} />
      {field.unit && <span className="muted">{field.unit}</span>}
      {wrong && (
        <span id={hint} className="small error" role="alert">
          Écrivez un nombre, comme 1500 ou 12,5.
        </span>
      )}
    </span>
  );
}
