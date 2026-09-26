/**
 * Édition des types d'objets (UC-07) : libellés, préfixe de référence, traits, workflow,
 * rôles de champs et champs.
 */
import { useState, type FormEvent } from 'react';
import { TRAITS, type MethodDefinition, type ObjectTypeDef, type RoleKey, type RolesDef } from '../../../core/contracts/method';
import { newObjectType, newWorkflow, removeObjectType, removeTypeField } from '../../../core/studio/editing';
import { Button } from '../../components/ui';
import { FieldsEditor } from './FieldsEditor';
import { ROLE_FIELD_TYPES, ROLE_LABELS, TRAIT_LABELS } from './labels';
import { fid } from './paths';

const ROLE_KEYS = Object.keys(ROLE_LABELS) as RoleKey[];

function TypeEditor({ def, ti, onChange }: { def: MethodDefinition; ti: number; onChange: (def: MethodDefinition) => void }) {
  const type = def.objectTypes[ti]!;
  const base = ['objectTypes', ti] as const;
  const setType = (next: ObjectTypeDef) => onChange({ ...def, objectTypes: def.objectTypes.map((t, i) => (i === ti ? next : t)) });
  const setOptional = <K extends keyof ObjectTypeDef>(key: K, value: ObjectTypeDef[K] | undefined) => {
    const next = { ...type };
    if (value === undefined || value === '') delete next[key];
    else next[key] = value;
    setType(next);
  };
  const setRole = (role: RoleKey, fieldKey: string) => {
    const roles: RolesDef = { ...(type.roles ?? {}) };
    if (fieldKey) roles[role] = fieldKey;
    else delete roles[role];
    setOptional('roles', Object.keys(roles).length > 0 ? roles : undefined);
  };

  return (
    <section className="studio-panel" aria-label={`Type ${type.label}`}>
      <div className="studio-grid">
        <div className="studio-label">
          <label htmlFor={fid(...base, 'label')}>
            Libellé
          </label>
          <input id={fid(...base, 'label')} value={type.label} maxLength={120} onChange={(e) => setType({ ...type, label: e.target.value })} />
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...base, 'pluralLabel')}>
            Libellé au pluriel
          </label>
          <input id={fid(...base, 'pluralLabel')} value={type.pluralLabel} maxLength={120} onChange={(e) => setType({ ...type, pluralLabel: e.target.value })} />
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...base, 'refPrefix')}>
            Préfixe des références
          </label>
          <input
            id={fid(...base, 'refPrefix')}
            value={type.refPrefix}
            maxLength={6}
            aria-describedby={`${fid(...base, 'refPrefix')}-hint`}
            onChange={(e) => setType({ ...type, refPrefix: e.target.value.toUpperCase() })}
          />
          <span className="hint" id={`${fid(...base, 'refPrefix')}-hint`}>
            Exemple : « {type.refPrefix || 'A'} » donne {type.refPrefix || 'A'}-12.
          </span>
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...base, 'titleLabel')}>
            Libellé du titre (facultatif)
          </label>
          <input id={fid(...base, 'titleLabel')} value={type.titleLabel ?? ''} placeholder="Titre" maxLength={120} onChange={(e) => setOptional('titleLabel', e.target.value || undefined)} />
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...base, 'workflow')}>
            Workflow
          </label>
          <select id={fid(...base, 'workflow')} value={type.workflow ?? ''} onChange={(e) => setOptional('workflow', e.target.value || undefined)}>
            <option value="">Aucun (pas de statut)</option>
            {def.workflows.map((w) => (
              <option key={w.key} value={w.key}>
                {w.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="studio-label">
        <label htmlFor={fid(...base, 'description')}>
          Description (facultatif)
        </label>
        <input id={fid(...base, 'description')} value={type.description ?? ''} maxLength={2000} onChange={(e) => setOptional('description', e.target.value || undefined)} />
      </div>
      <p className="muted small">
        Clé technique : <code>{type.key}</code>
      </p>

      <fieldset className="studio-card" id={fid(...base, 'traits')}>
        <legend>Usages transverses (traits)</legend>
        <div className="checkbox-group">
          {TRAITS.map((trait) => (
            <label key={trait} className="checkbox">
              <input
                type="checkbox"
                checked={type.traits.includes(trait)}
                onChange={(e) => setType({ ...type, traits: e.target.checked ? [...type.traits, trait] : type.traits.filter((x) => x !== trait) })}
              />
              {TRAIT_LABELS[trait]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="studio-card" id={fid(...base, 'roles')}>
        <legend>Rôles des champs (utilisés par les vues)</legend>
        <div className="studio-grid">
          {ROLE_KEYS.map((role) => {
            const compatible = type.fields.filter((f) => ROLE_FIELD_TYPES[role].includes(f.type));
            const current = type.roles?.[role] ?? '';
            return (
              <div key={role} className="studio-label">
                <label htmlFor={fid(...base, 'roles', role)}>
                  {ROLE_LABELS[role]}
                </label>
                <select id={fid(...base, 'roles', role)} value={current} onChange={(e) => setRole(role, e.target.value)}>
                  <option value="">—</option>
                  {current && !compatible.some((f) => f.key === current) && <option value={current}>{current} (incompatible)</option>}
                  {compatible.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </fieldset>

      <h3>Champs</h3>
      <FieldsEditor
        fields={type.fields}
        idBase={[...base, 'fields']}
        types={def.objectTypes}
        scopeLabel={type.label}
        onChange={(fields) => setType({ ...type, fields })}
        onRemove={(key) => onChange(removeTypeField(def, type.key, key))}
      />
    </section>
  );
}

export function TypesEditor({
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
  const [withWorkflow, setWithWorkflow] = useState(true);
  const index = Math.min(selected, def.objectTypes.length - 1);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    const wf = withWorkflow ? newWorkflow(def.workflows, `Suivi — ${label.trim()}`) : null;
    const type = newObjectType(def, label, wf?.key);
    onChange({ ...def, workflows: wf ? [...def.workflows, wf] : def.workflows, objectTypes: [...def.objectTypes, type] });
    onSelect(def.objectTypes.length);
    setLabel('');
  };
  return (
    <div className="studio-split">
      <nav className="studio-side" aria-label="Types d’objets">
        <ul className="studio-side-list">
          {def.objectTypes.map((t, i) => (
            <li key={t.key}>
              <button type="button" id={fid('objectTypes', i)} className={i === index ? 'studio-side-item active' : 'studio-side-item'} aria-current={i === index ? 'true' : undefined} onClick={() => onSelect(i)}>
                {t.label} <span className="muted small">{t.refPrefix}</span>
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={add} className="studio-side-add">
          <div className="studio-label">
            <label htmlFor="studio-new-type">
              Nouveau type d’objet
            </label>
            <input id="studio-new-type" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <label className="checkbox">
            <input type="checkbox" checked={withWorkflow} onChange={(e) => setWithWorkflow(e.target.checked)} />
            Créer un workflow dédié
          </label>
          <Button size="sm" type="submit" disabled={!label.trim()}>
            Ajouter le type
          </Button>
        </form>
        {index >= 0 && (
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              const t = def.objectTypes[index]!;
              if (window.confirm(`Retirer le type « ${t.label} » et ses mentions dans les vues ?`)) {
                onChange(removeObjectType(def, t.key));
                onSelect(Math.max(0, index - 1));
              }
            }}
          >
            Retirer ce type
          </Button>
        )}
      </nav>
      {index >= 0 ? <TypeEditor key={def.objectTypes[index]!.key} def={def} ti={index} onChange={onChange} /> : <p className="muted">Aucun type d’objet : ajoutez-en un.</p>}
    </div>
  );
}
