/** Totaux d'un type (D-611) : ce que la fiche et les vues comptent ou additionnent sur les éléments liés. Rien n'est écrit dans un projet. */
import { useState, type FormEvent } from 'react';
import { ROLLUP_OPS, ROLLUPS_MAX, type MethodDefinition, type ObjectTypeDef, type RollupDef, type RollupOp } from '../../../core/contracts/method';
import { readsField, ROLLUP_OP_LABELS, rollupFields, rollupProblems, withoutLostColumns } from '../../../core/domain/rollups';
import { defaultRowFor, fromBuilder } from '../../../core/studio/condition-builder';
import { uniqueKey } from '../../../core/studio/editing';
import { Button } from '../../components/ui';
import { ConditionsEditor } from './ConditionsEditor';
import { conditionList, conditionOf } from './FieldRulesEditor';
import { Fold, useFolds } from './Fold';
import { fid } from './paths';
import { isLinkField } from '../../../core/domain/link-fields';

/** Manières de relier les éléments d'un type à ceux-ci ; un champ référence se choisit par son nom. */
function viaChoices(source: ObjectTypeDef | undefined, owner: ObjectTypeDef): { value: string; label: string }[] {
  return [
    { value: 'children', label: 'Ses sous-éléments' },
    { value: 'links', label: 'Un lien entre les deux fiches' },
    ...(source?.fields ?? []).filter((f) => isLinkField(f) && f.refType === owner.key).map((f) => ({ value: `ref:${f.key}`, label: `Leur champ « ${f.label} »` })),
  ];
}
const viaValue = (via: RollupDef['via']): string => (typeof via === 'object' ? `ref:${via.reference}` : via);
const viaOf = (value: string): RollupDef['via'] => (value === 'children' || value === 'links' ? value : { reference: value.slice(4) });

/** Ce qu'un autre type ou un autre calcul ne permet plus est remplacé ou retiré : le total reste calculable. */
function refit(def: MethodDefinition, owner: ObjectTypeDef, r: RollupDef, typeChanged: boolean): RollupDef {
  const { field, where, ...rest } = r;
  const source = def.objectTypes.find((t) => t.key === r.typeKey);
  const fields = rollupFields(source, r.op);
  const kept = fields.some((f) => f.key === field) ? field : fields[0]?.key;
  const ways = viaChoices(source, owner);
  return {
    ...rest,
    // Une référence déclarée entre les deux types est le lien le plus probable.
    via: typeChanged || !ways.some((w) => w.value === viaValue(r.via)) ? viaOf((ways[2] ?? ways[0]!).value) : r.via,
    ...(readsField(r.op) && kept ? { field: kept } : {}),
    ...(where && !typeChanged ? { where } : {}),
  };
}

export function RollupsEditor({ def, ti, onChange }: { def: MethodDefinition; ti: number; onChange: (def: MethodDefinition) => void }) {
  const type = def.objectTypes[ti]!;
  const rollups = type.rollups ?? [];
  const folds = useFolds(rollups);
  const [label, setLabel] = useState('');
  const base = ['objectTypes', ti, 'rollups'] as const;
  const set = (next: RollupDef[]) => {
    const { rollups: _old, ...rest } = type;
    const after = { ...def, objectTypes: def.objectTypes.map((t, i) => (i === ti ? (next.length > 0 ? { ...rest, rollups: next } : rest) : t)) };
    onChange(next.length < rollups.length ? withoutLostColumns(after) : after);
  };
  const setAt = (i: number, r: RollupDef) => set(rollups.map((x, k) => (k === i ? r : x)));
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    // Une clé neuve dans toute la méthode : deux types ne partagent une colonne que si leur auteur l'a voulu.
    const key = uniqueKey(label, def.objectTypes.flatMap((t) => (t.rollups ?? []).map((r) => r.key)));
    // Le type qui désigne déjà celui-ci par un champ référence est le plus probable.
    const source = def.objectTypes.find((t) => t.fields.some((f) => isLinkField(f) && f.refType === type.key)) ?? type;
    set([...rollups, refit(def, type, { key, label: label.trim(), typeKey: source.key, via: 'children', op: 'count' }, true)]);
    folds.toggle(rollups.length, true);
    setLabel('');
  };
  return (
    <div id={fid(...base)}>
      <p className="muted small">Un total compte ou additionne les éléments reliés à chaque {type.label.toLocaleLowerCase('fr-FR')}. Il se met à jour tout seul, dans la fiche et dans les colonnes des vues. Les éléments annulés ne comptent pas.</p>
      {rollups.map((r, i) => {
        const id = (s: string) => fid(...base, i, s);
        const source = def.objectTypes.find((t) => t.key === r.typeKey);
        const fields = rollupFields(source, r.op);
        const ways = viaChoices(source, type);
        const states = def.workflows.find((w) => w.key === source?.workflow)?.states ?? [];
        const problems = rollupProblems(def, r, type);
        const first = source?.fields[0];
        const { where: _w, ...bare } = r;
        return (
          <Fold key={r.key} title={r.label || r.key} detail={`${ROLLUP_OP_LABELS[r.op].toLocaleLowerCase('fr-FR')}, ${source?.pluralLabel.toLocaleLowerCase('fr-FR') ?? r.typeKey}`} alerts={problems.length} open={folds.isOpen(i)} onToggle={(open) => folds.toggle(i, open)}>
            <fieldset className="studio-card" id={fid(...base, i)}>
              <legend className="sr-only">Total {r.label || r.key}</legend>
              <div className="studio-card-actions">
                <code className="studio-key">{r.key}</code>
                <Button size="sm" variant="danger" aria-label={`Retirer le total ${r.label}`} onClick={() => set(rollups.filter((_, k) => k !== i))}>
                  Retirer
                </Button>
              </div>
              <div className="studio-grid">
                <div className="studio-label">
                  <label htmlFor={id('label')}>Nom affiché</label>
                  <input id={id('label')} value={r.label} maxLength={120} onChange={(e) => setAt(i, { ...r, label: e.target.value })} />
                </div>
                <div className="studio-label">
                  <label htmlFor={id('op')}>Calcul</label>
                  <select id={id('op')} value={r.op} onChange={(e) => setAt(i, refit(def, type, { ...r, op: e.target.value as RollupOp }, false))}>
                    {ROLLUP_OPS.map((o) => (
                      <option key={o} value={o}>
                        {ROLLUP_OP_LABELS[o]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="studio-label">
                  <label htmlFor={id('typeKey')}>Éléments comptés</label>
                  <select id={id('typeKey')} value={r.typeKey} onChange={(e) => setAt(i, refit(def, type, { ...r, typeKey: e.target.value }, true))}>
                    {!source && <option value={r.typeKey}>{r.typeKey} (inconnu)</option>}
                    {def.objectTypes.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.pluralLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="studio-label">
                  <label htmlFor={id('via')}>Reliés par</label>
                  <select id={id('via')} value={viaValue(r.via)} onChange={(e) => setAt(i, { ...r, via: viaOf(e.target.value) })}>
                    {!ways.some((w) => w.value === viaValue(r.via)) && <option value={viaValue(r.via)}>Lien inconnu</option>}
                    {ways.map((w) => (
                      <option key={w.value} value={w.value}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>
                {readsField(r.op) && (
                  <div className="studio-label">
                    <label htmlFor={id('field')}>Champ à lire</label>
                    <select id={id('field')} value={r.field ?? ''} disabled={fields.length === 0 && !r.field} onChange={(e) => setAt(i, { ...r, field: e.target.value })}>
                      {!fields.some((f) => f.key === r.field) && <option value={r.field ?? ''}>{r.field ? `${r.field} (impossible)` : 'Aucun champ possible'}</option>}
                      {fields.map((f) => (
                        <option key={f.key} value={f.key}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="studio-when">
                <label className="checkbox">
                  <input
                    type="checkbox"
                    id={id('where-on')}
                    checked={r.where !== undefined}
                    onChange={(e) => {
                      const where = conditionOf(fromBuilder({ combinator: 'and', rows: [defaultRowFor(first?.key ?? 'title', first, 'filled')] }));
                      setAt(i, e.target.checked && where ? { ...r, where } : bare);
                    }}
                  />
                  Compter seulement certains éléments
                </label>
                {r.where && (
                  <ConditionsEditor
                    conditions={conditionList(r.where)}
                    fields={source?.fields ?? []}
                    states={states}
                    withState={states.length > 0}
                    withMessage={false}
                    emptyText=""
                    idBase={[...base, i, 'where']}
                    onChange={(list) => {
                      const where = conditionOf(list);
                      setAt(i, where ? { ...r, where } : bare);
                    }}
                  />
                )}
              </div>
              {problems.map((p) => (
                <p key={p} className="field-error">
                  {p}
                </p>
              ))}
            </fieldset>
          </Fold>
        );
      })}
      {rollups.length < ROLLUPS_MAX && (
        <form className="studio-add" onSubmit={add} aria-label="Ajouter un total">
          <div className="studio-label">
            <label htmlFor={fid(...base, 'new')}>Nom du nouveau total</label>
            <input id={fid(...base, 'new')} value={label} maxLength={120} placeholder="Budget des actions" onChange={(e) => setLabel(e.target.value)} />
          </div>
          <Button type="submit" disabled={!label.trim()}>
            Ajouter le total
          </Button>
        </form>
      )}
    </div>
  );
}
