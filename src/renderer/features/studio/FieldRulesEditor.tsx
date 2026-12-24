/**
 * Réglages d'un champ ajoutés par D-595 : présentation d'un nombre ou d'un texte court, affichage et obligation sous condition, liste
 * dont les choix dépendent d'une autre. Rien n'est propre à une organisation : tout est écrit dans la méthode.
 */
import type { Condition, FieldDef, FieldFormat, WorkflowStateDef } from '../../../core/contracts/method';
import { DEFAULT_CURRENCY, FORMAT_LABELS, formatNumber, formatsFor, RATING_LIMIT, RATING_MAX } from '../../../core/domain/number-format';
import { describeCondition, defaultRowFor, fromBuilder } from '../../../core/studio/condition-builder';
import { ConditionsEditor } from './ConditionsEditor';
import { fid } from './paths';

/** Présentations qui ont déjà leur unité : aucune autre n'est proposée. */
const OWN_UNIT: readonly (FieldFormat | undefined)[] = ['percent', 'progress', 'rating'];

/** Une condition du champ, sous la forme de lignes « toutes requises » de l'éditeur, et retour. */
export const conditionList = (c: Condition | undefined): Condition[] | undefined => (c === undefined ? undefined : c.op === 'all' && !c.message ? c.conditions : [c]);
export const conditionOf = (list: Condition[] | undefined): Condition | undefined => (!list || list.length === 0 ? undefined : list.length === 1 ? list[0] : { op: 'all', conditions: list });

/** Pose ou retire un membre du champ : un membre vide n'est jamais écrit dans la méthode. */
function withMember<K extends keyof FieldDef>(field: FieldDef, key: K, value: FieldDef[K] | undefined): FieldDef {
  const { [key]: _old, ...rest } = field;
  return (value === undefined ? rest : { ...rest, [key]: value }) as FieldDef;
}

export function PresentationEditor({ field, idBase, onChange }: { field: FieldDef; idBase: (string | number)[]; onChange: (f: FieldDef) => void }) {
  const formats = formatsFor(field.type);
  if (formats.length === 0) return null;
  const id = (s: string) => fid(...idBase, s);
  const pick = (format: FieldFormat | undefined) => {
    const next = withMember(field, 'format', format);
    // Une note se compte en étoiles entières depuis 0 ; l'unité d'une présentation ne s'ajoute pas à une autre.
    if (OWN_UNIT.includes(format)) delete next.unit;
    if (format === 'rating') {
      delete next.decimals;
      delete next.min;
      if (next.max !== undefined && !(Number.isInteger(next.max) && next.max >= 1 && next.max <= RATING_LIMIT)) delete next.max;
    }
    onChange(next);
  };
  const sample = field.format === 'rating' ? Math.min(3, field.max ?? RATING_MAX) : field.format === 'percent' || field.format === 'progress' ? 40 : 1250.5;
  return (
    <>
      <div className="studio-label">
        <label htmlFor={id('format')}>Présentation</label>
        <select id={id('format')} value={field.format ?? ''} onChange={(e) => pick((e.target.value || undefined) as FieldFormat | undefined)}>
          <option value="">{field.type === 'number' ? 'Nombre simple' : 'Texte simple'}</option>
          {formats.map((f) => (
            <option key={f} value={f}>
              {FORMAT_LABELS[f]}
            </option>
          ))}
        </select>
      </div>
      {field.type === 'number' && !OWN_UNIT.includes(field.format) && (
        <div className="studio-label">
          <label htmlFor={id('unit')}>Unité (facultatif)</label>
          <input id={id('unit')} value={field.unit ?? ''} maxLength={12} placeholder={field.format === 'amount' ? DEFAULT_CURRENCY : 'jours, pages…'} onChange={(e) => onChange(withMember(field, 'unit', e.target.value.trimStart() || undefined))} />
        </div>
      )}
      {field.type === 'number' && field.format !== 'rating' && (
        <div className="studio-label">
          <label htmlFor={id('decimals')}>Décimales montrées</label>
          <select id={id('decimals')} value={field.decimals ?? ''} onChange={(e) => onChange(withMember(field, 'decimals', e.target.value === '' ? undefined : Number(e.target.value)))}>
            <option value="">Selon le nombre</option>
            {[0, 1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      )}
      {field.type === 'number' && (field.format || field.unit || field.decimals !== undefined) && (
        <p className="muted small" data-format-sample>
          Exemple : {formatNumber(field, sample)}
        </p>
      )}
    </>
  );
}

/** Condition facultative : une case l'ajoute avec une première ligne prête à régler, la décocher la retire. */
function WhenEditor({ label, help, member, field, siblings, states, idBase, onChange }: {
  label: string;
  help: string;
  member: 'visibleWhen' | 'requiredWhen';
  field: FieldDef;
  siblings: FieldDef[];
  states: WorkflowStateDef[];
  idBase: (string | number)[];
  onChange: (f: FieldDef) => void;
}) {
  const others = siblings.filter((f) => f.key !== field.key);
  const condition = field[member];
  const set = (c: Condition | undefined) => {
    const next = withMember(field, member, c);
    // Une valeur par défaut remplirait le champ : il serait toujours montré.
    if (member === 'visibleWhen' && c) delete next.defaultValue;
    onChange(next);
  };
  const first = others[0];
  return (
    <div className="studio-when">
      <label className="checkbox">
        <input
          type="checkbox"
          id={fid(...idBase, `${member}-on`)}
          checked={condition !== undefined}
          onChange={(e) => set(e.target.checked ? conditionOf(fromBuilder({ combinator: 'and', rows: [defaultRowFor(first?.key ?? 'title', first, 'filled')] })) : undefined)}
        />
        {label}
      </label>
      {condition && (
        <>
          <p className="muted small">{help}</p>
          <ConditionsEditor conditions={conditionList(condition)} fields={others} states={states} withState={states.length > 0} withMessage={false} emptyText="" idBase={[...idBase, member]} onChange={(list) => set(conditionOf(list))} />
        </>
      )}
    </div>
  );
}

export function FieldWhenEditors(props: { field: FieldDef; siblings: FieldDef[]; states: WorkflowStateDef[]; idBase: (string | number)[]; onChange: (f: FieldDef) => void }) {
  const { field } = props;
  return (
    <>
      <WhenEditor {...props} member="visibleWhen" label="Afficher seulement dans certains cas" help="Un champ déjà rempli reste affiché : rien n’est effacé." />
      {!field.formula && !field.required && <WhenEditor {...props} member="requiredWhen" label="Obligatoire seulement dans certains cas" help="Le champ est exigé quand la condition est vraie et que le champ est affiché." />}
    </>
  );
}

/** Choix qui dépendent d'une autre liste du même formulaire (« Catégorie », puis « Sous-catégorie »). */
export function DependentListEditor({ field, siblings, idBase, onChange }: { field: FieldDef; siblings: FieldDef[]; idBase: (string | number)[]; onChange: (f: FieldDef) => void }) {
  const lists = siblings.filter((f) => f.type === 'enum' && f.key !== field.key);
  if (lists.length === 0 && !field.optionsFrom) return null;
  const parent = siblings.find((f) => f.key === field.optionsFrom);
  const id = (s: string) => fid(...idBase, s);
  const options = field.options ?? [];
  const pick = (key: string) => {
    const next = withMember(field, 'optionsFrom', key || undefined);
    next.options = options.map(({ parents: _p, ...o }) => o);
    if (key) delete next.defaultValue;
    onChange(next);
  };
  const setParents = (option: string, parents: string[]) =>
    onChange({ ...field, options: options.map((o) => {
      if (o.key !== option) return o;
      const { parents: _p, ...rest } = o;
      return parents.length ? { ...rest, parents } : rest;
    }) });
  return (
    <div className="studio-dependent" role="group" aria-label={`Choix de ${field.label} selon une autre liste`}>
      <div className="studio-label">
        <label htmlFor={id('optionsFrom')}>Choix proposés selon</label>
        <select id={id('optionsFrom')} value={field.optionsFrom ?? ''} onChange={(e) => pick(e.target.value)}>
          <option value="">Toujours les mêmes choix</option>
          {field.optionsFrom && !lists.some((f) => f.key === field.optionsFrom) && <option value={field.optionsFrom}>{field.optionsFrom} (inconnu)</option>}
          {lists.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label}
            </option>
          ))}
        </select>
      </div>
      {parent && (
        <div className="table-wrap">
          <table className="table studio-table studio-parents" aria-label={`Choix de ${field.label} selon ${parent.label}`}>
            <thead>
              <tr>
                <th scope="col">{field.label}</th>
                <th scope="col">Proposé quand « {parent.label} » vaut</th>
              </tr>
            </thead>
            <tbody>
              {options.map((o) => {
                const parents = o.parents ?? [];
                const known = parent.options ?? [];
                const choices = [...known, ...parents.filter((k) => !known.some((x) => x.key === k)).map((key) => ({ key, label: `${key} (retiré)` }))];
                return (
                  <tr key={o.key}>
                    <th scope="row">{o.label}</th>
                    <td>
                      <div className="checkbox-group" role="group" aria-label={`Cas où ${o.label} est proposé`}>
                        {choices.map((c) => (
                          <label key={c.key} className="checkbox">
                            <input type="checkbox" checked={parents.includes(c.key)} onChange={(e) => setParents(o.key, e.target.checked ? [...parents, c.key] : parents.filter((k) => k !== c.key))} />
                            {c.label}
                          </label>
                        ))}
                        {parents.length === 0 && <span className="muted small">Toujours proposé</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Ce que D-595 ajoute à un champ, en quelques mots : ligne repliée de l'éditeur et lecture d'une méthode. */
export function fieldRuleParts(f: FieldDef, siblings: FieldDef[], stateLabels: Record<string, string> = {}): string[] {
  const ctx = { fields: siblings, stateLabels };
  const parent = siblings.find((x) => x.key === f.optionsFrom);
  return [
    ...(f.format ? [`présentation : ${FORMAT_LABELS[f.format].toLocaleLowerCase('fr-FR')}`] : []),
    ...(f.unit ? [`unité : ${f.unit}`] : []),
    ...(f.decimals !== undefined ? [`décimales montrées : ${f.decimals}`] : []),
    ...(f.visibleWhen ? [`affiché si ${describeCondition(f.visibleWhen, ctx)}`] : []),
    ...(f.requiredWhen ? [`obligatoire si ${describeCondition(f.requiredWhen, ctx)}`] : []),
    ...(f.optionsFrom ? [`choix selon « ${parent?.label ?? f.optionsFrom} »`] : []),
  ];
}
