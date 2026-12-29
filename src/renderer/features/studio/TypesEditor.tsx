/**
 * Édition des types d'objets (UC-07) : libellés, préfixe de référence, traits, workflow,
 * rôles de champs et champs.
 * ERG-01 : la fiche d'un type est découpée en quatre volets (Champs, Identité et usages, Formulaire, Contrôles de cohérence), un seul affiché ;
 * elle s'ouvre sur « Champs », le réglage le plus demandé.
 */
import { useState, type FormEvent } from 'react';
import type { Issue } from '../../../core/contracts/errors';
import {
  TRAITS,
  type Condition,
  type MethodDefinition,
  type ObjectTypeDef,
  type RoleKey,
  type RolesDef,
  type RuleDef,
  type WorkflowStateDef,
} from '../../../core/contracts/method';
import { TRAIT_LABELS } from '../../../core/domain/method-model';
import { duplicateType, newObjectType, newWorkflow, removeObjectType, removeTypeField, uniqueKey, viewsOfNewType, withoutUnavailableCards } from '../../../core/studio/editing';
import { duplicateField } from '../../../core/studio/form-layout';
import { ConditionsEditor } from './ConditionsEditor';
import { Button, Tabs } from '../../components/ui';
import { FieldsEditor } from './FieldsEditor';
import { RollupsEditor } from './RollupsEditor';
import { FormLayoutEditor } from './FormLayoutEditor';
import { ROLE_FIELD_TYPES, ROLE_LABELS } from './labels';
import { Fold, useFolds } from './Fold';
import { plural } from '../../components/text';
import { fid, type TypeSection } from './paths';
import { SideList } from './SideList';
import { MOTS } from './mots-methodes';
import { askConfirm } from '../../components/confirm-dialog';

const ROLE_KEYS = Object.keys(ROLE_LABELS) as RoleKey[];

const TYPE_SECTION_TABS: { key: TypeSection; label: string }[] = [
  { key: 'fields', label: 'Champs' },
  { key: 'identity', label: 'Identité et usages' },
  { key: 'form', label: 'Formulaire' },
  { key: 'rules', label: 'Contrôles de cohérence' },
  { key: 'rollups', label: 'Totaux' },
];

/** Contrôles de cohérence du type (UC-11) : condition à respecter, gravité, message. */
function RulesEditor({ type, ti, states, onChange }: { type: ObjectTypeDef; ti: number; states: WorkflowStateDef[]; onChange: (rules: RuleDef[] | undefined) => void }) {
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<RuleDef['severity']>('error');
  const rules = type.rules ?? [];
  const folds = useFolds(rules);
  const set = (next: RuleDef[]) => onChange(next.length > 0 ? next : undefined);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    const first = type.fields[0];
    const rule: RuleDef = {
      key: uniqueKey(message, rules.map((r) => r.key)),
      severity,
      message: message.trim(),
      condition: { op: 'filled', field: first?.key ?? 'title' },
    };
    set([...rules, rule]);
    folds.toggle(rules.length, true);
    setMessage('');
  };
  const base = ['objectTypes', ti, 'rules'] as const;
  return (
    <div id={fid(...base)}>
      <p className="muted small">
        Un contrôle décrit ce qui doit être vrai pour qu’un élément soit conforme. Bloquant : l’enregistrement est refusé ; alerte : un avertissement est affiché.
      </p>
      {rules.map((r, j) => {
        const conds = r.condition.op === 'all' && !r.condition.message ? r.condition.conditions : [r.condition];
        return (
          <Fold key={r.key} title={r.message || r.key} detail={r.severity === 'error' ? 'bloquant' : 'alerte'} open={folds.isOpen(j)} onToggle={(open) => folds.toggle(j, open)}>
          <fieldset className="studio-card" id={fid(...base, j)}>
            <legend className="sr-only">Contrôle {r.message || r.key}</legend>
            <div className="studio-card-actions">
              <code className="studio-key">{r.key}</code>
              <Button size="sm" variant="danger" aria-label={`Retirer le contrôle ${r.message}`} onClick={() => set(rules.filter((_, k) => k !== j))}>
                Retirer
              </Button>
            </div>
            <div className="studio-grid">
              <div className="studio-label">
                <label htmlFor={fid(...base, j, 'message')}>Message affiché</label>
                <input id={fid(...base, j, 'message')} value={r.message} maxLength={500} onChange={(e) => set(rules.map((x, k) => (k === j ? { ...x, message: e.target.value } : x)))} />
              </div>
              <div className="studio-label">
                <label htmlFor={fid(...base, j, 'severity')}>Gravité</label>
                <select
                  id={fid(...base, j, 'severity')}
                  value={r.severity}
                  onChange={(e) => set(rules.map((x, k) => (k === j ? { ...x, severity: e.target.value as RuleDef['severity'] } : x)))}
                >
                  <option value="error">Bloquant</option>
                  <option value="warning">Alerte</option>
                </select>
              </div>
            </div>
            <ConditionsEditor
              conditions={conds}
              fields={type.fields}
              states={states}
              idBase={[...base, j, 'condition']}
              onChange={(next) => {
                const list = next ?? [];
                const condition: Condition = list.length === 1 ? list[0]! : { op: 'all', conditions: list };
                set(rules.map((x, k) => (k === j ? { ...x, condition } : x)));
              }}
            />
          </fieldset>
          </Fold>
        );
      })}
      <form className="studio-add" onSubmit={add} aria-label="Ajouter un contrôle">
        <div className="studio-label">
          <label htmlFor={fid(...base, 'new-message')}>Message du nouveau contrôle</label>
          <input id={fid(...base, 'new-message')} value={message} maxLength={500} onChange={(e) => setMessage(e.target.value)} />
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...base, 'new-severity')}>Gravité du nouveau contrôle</label>
          <select id={fid(...base, 'new-severity')} value={severity} onChange={(e) => setSeverity(e.target.value as RuleDef['severity'])}>
            <option value="error">Bloquant</option>
            <option value="warning">Alerte</option>
          </select>
        </div>
        <Button type="submit" disabled={!message.trim()}>
          Ajouter le contrôle
        </Button>
      </form>
    </div>
  );
}

function TypeEditor({
  def,
  issues,
  ti,
  onChange,
  section,
  onSection,
  reveal,
  onNavigate,
}: {
  /** Mène à un réglage de la méthode par son chemin. */
  onNavigate?: ((path: string) => void) | undefined;
  def: MethodDefinition;
  issues?: readonly Issue[] | undefined;
  ti: number;
  onChange: (def: MethodDefinition) => void;
  section: TypeSection;
  onSection: (section: TypeSection) => void;
  reveal?: { index: number; n: number } | null | undefined;
}) {
  const type = def.objectTypes[ti]!;
  const base = ['objectTypes', ti] as const;
  const rolesSet = Object.keys(type.roles ?? {}).length;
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
      <Tabs
        label={`Parties du type ${type.label}`}
        tabs={TYPE_SECTION_TABS.map((t) => (t.key === 'fields' ? { ...t, label: `Champs (${type.fields.length})` } : t.key === 'rules' && type.rules?.length ? { ...t, label: `${t.label} (${type.rules.length})` } : t.key === 'rollups' && type.rollups?.length ? { ...t, label: `${t.label} (${type.rollups.length})` } : t))}
        active={section}
        onChange={onSection}
      />
      {section === 'identity' && (
        <>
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
            Statuts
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
        Nom court : <code>{type.key}</code>
      </p>

      <Fold title="Usages transverses" detail={type.traits.length > 0 ? type.traits.map((t) => TRAIT_LABELS[t]).join(', ') : 'aucun'}>
      <fieldset className="studio-card" id={fid(...base, 'traits')}>
        <legend className="sr-only">Usages transverses</legend>
        <div className="checkbox-group">
          {TRAITS.map((trait) => (
            <label key={trait} className="checkbox">
              <input
                type="checkbox"
                checked={type.traits.includes(trait)}
                onChange={(e) => {
                  const next = { ...type, traits: e.target.checked ? [...type.traits, trait] : type.traits.filter((x) => x !== trait) };
                  // Usage retiré : l'encart de module du tableau de bord qui n'a plus de type concerné part avec lui (NOUVEAU-D-13).
                  onChange(withoutUnavailableCards({ ...def, objectTypes: def.objectTypes.map((t, i) => (i === ti ? next : t)) }));
                }}
              />
              {TRAIT_LABELS[trait]}
            </label>
          ))}
        </div>
      </fieldset>
      </Fold>

      <Fold title="Rôles des champs (utilisés par les vues)" detail={rolesSet > 0 ? plural(rolesSet, 'rôle choisi', 'rôles choisis') : 'aucun rôle choisi'}>
      <fieldset className="studio-card" id={fid(...base, 'roles')}>
        <legend className="sr-only">Rôles des champs (utilisés par les vues)</legend>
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
      </Fold>
        </>
      )}
      {section === 'fields' && (
        <>
          <h3>Champs</h3>
          <FieldsEditor
            fields={type.fields}
            idBase={[...base, 'fields']}
            types={def.objectTypes}
            states={def.workflows.find((w) => w.key === type.workflow)?.states ?? []}
            scopeLabel={type.label}
            onChange={(fields) => setType({ ...type, fields })}
            onRemove={(key) => onChange(removeTypeField(def, type.key, key))}
            onDuplicate={(key) => {
              const copy = duplicateField(type, key);
              if (copy) setType(copy.type);
              return copy?.fieldKey;
            }}
            reveal={reveal}
          />
        </>
      )}
      {section === 'form' && (
        <>
          <h3>Formulaire</h3>
          <FormLayoutEditor
            type={type}
            ti={ti}
            issues={issues}
            onChange={setType}
            onRemoveField={(key) => onChange(removeTypeField(def, type.key, key))}
            onOpenField={onNavigate && ((key) => onNavigate(`objectTypes[${ti}].fields[${type.fields.findIndex((f) => f.key === key)}].label`))}
          />
        </>
      )}
      {section === 'rules' && (
        <>
          <h3>Contrôles de cohérence</h3>
          <RulesEditor type={type} ti={ti} states={def.workflows.find((w) => w.key === type.workflow)?.states ?? []} onChange={(rules) => setOptional('rules', rules)} />
        </>
      )}
      {section === 'rollups' && (
        <>
          <h3>Totaux sur les éléments liés</h3>
          <RollupsEditor def={def} ti={ti} onChange={onChange} />
        </>
      )}
    </section>
  );
}

export function TypesEditor({
  def,
  issues,
  onChange,
  selected,
  onSelect,
  section,
  onSection,
  reveal,
  onNavigate,
}: {
  onNavigate?: ((path: string) => void) | undefined;
  def: MethodDefinition;
  /** Problèmes de la méthode, comptés sur les lignes repliées du volet « Formulaire ». */
  issues?: readonly Issue[] | undefined;
  onChange: (def: MethodDefinition) => void;
  selected: number;
  onSelect: (i: number) => void;
  /** Volet affiché de la fiche du type ; sans lui (rendu isolé), la liste le garde elle-même. */
  section?: TypeSection;
  onSection?: (section: TypeSection) => void;
  /** Champ à déplier dans le volet « Champs » du type affiché. */
  reveal?: { index: number; n: number } | null | undefined;
}) {
  const [ownSection, setOwnSection] = useState<TypeSection>(section ?? 'fields');
  const [label, setLabel] = useState('');
  const [withWorkflow, setWithWorkflow] = useState(true);
  const index = Math.min(selected, def.objectTypes.length - 1);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    const wf = withWorkflow ? newWorkflow(def.workflows, `Suivi — ${label.trim()}`) : null;
    const type = newObjectType(def, label, wf?.key);
    onChange({ ...def, workflows: wf ? [...def.workflows, wf] : def.workflows, objectTypes: [...def.objectTypes, type], views: [...def.views, ...viewsOfNewType(def, type)] });
    onSelect(def.objectTypes.length);
    // Un type neuf s'ouvre sur son identité : le pluriel proposé et le préfixe des références se relisent d'abord.
    (onSection ?? setOwnSection)('identity');
    setLabel('');
  };
  return (
    <div className="studio-split">
      <nav className="studio-side" aria-label={MOTS.elementTypes}>
        <SideList
          items={def.objectTypes}
          selected={index}
          onSelect={onSelect}
          onOrder={(objectTypes) => {
            onSelect(objectTypes.indexOf(def.objectTypes[index]!));
            onChange({ ...def, objectTypes });
          }}
          onRename={(i, name) => onChange({ ...def, objectTypes: def.objectTypes.map((t, j) => (j === i ? { ...t, label: name } : t)) })}
          what="du type"
          idOf={(i) => fid('objectTypes', i)}
          after={(t) => <span className="muted small"> {t.refPrefix}</span>}
        />
        <form onSubmit={add} className="studio-side-add">
          <div className="studio-label">
            <label htmlFor="studio-new-type">
              Nouveau type d’élément
            </label>
            <input id="studio-new-type" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <label className="checkbox">
            <input type="checkbox" checked={withWorkflow} onChange={(e) => setWithWorkflow(e.target.checked)} />
            Créer des statuts dédiés
          </label>
          <Button size="sm" type="submit" disabled={!label.trim()}>
            Ajouter le type
          </Button>
        </form>
        {index >= 0 && (
          <Button
            size="sm"
            onClick={() => {
              const copy = duplicateType(def, def.objectTypes[index]!.key);
              if (!copy) return;
              onChange(copy.def);
              onSelect(copy.index);
              (onSection ?? setOwnSection)('identity');
            }}
          >
            Dupliquer ce type
          </Button>
        )}
        {index >= 0 && (
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              const t = def.objectTypes[index]!;
              void askConfirm({ title: 'Retirer ce type ?', message: `Retirer le type « ${t.label} » et ses mentions dans les vues ?`, confirmLabel: 'Retirer ce type', cancelLabel: 'Garder ce type' }).then((yes) => {
                if (!yes) return;
                onChange(removeObjectType(def, t.key));
                onSelect(Math.max(0, index - 1));
              });
            }}
          >
            Retirer ce type
          </Button>
        )}
      </nav>
      {index >= 0 ? (
        <TypeEditor key={def.objectTypes[index]!.key} def={def} issues={issues} ti={index} onChange={onChange} section={onSection ? (section ?? 'fields') : ownSection} onSection={onSection ?? setOwnSection} reveal={reveal} onNavigate={onNavigate} />
      ) : (
        <p className="muted">Aucun type d’élément : ajoutez-en un.</p>
      )}
    </div>
  );
}
