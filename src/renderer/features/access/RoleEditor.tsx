/**
 * Création et modification d'un rôle personnalisable (R-21) : aucun rôle imposé ; un préréglage n'est qu'un point de
 * départ copié ; chaque permission = capacité (ou groupe, nature, toutes) × portée × règle facultative.
 */
import { useId, useMemo, useState } from 'react';
import type {
  AccessNature,
  AccessPermission,
  AccessPreset,
  AccessRole,
  AccessScope,
  CapabilityEntry,
  CapabilitySelector,
  AccessGroup,
} from '../../../core/contracts/api/access';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { ConditionSchema } from '../../../core/contracts/method';
import { NATURE_LABELS, scopeText, selectorText } from '../../../core/access';
import { ApiError, call, toApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';

export interface Catalog {
  capabilities: CapabilityEntry[];
  groups: AccessGroup[];
}

export function permissionLabel(p: AccessPermission, catalog: Catalog, projects: ProjectSummary[]): string {
  const labelOf = (m: string) => catalog.capabilities.find((c) => c.method === m)?.label ?? m;
  const projectName = (id: string) => projects.find((x) => x.id === id)?.name ?? id;
  return `${selectorText(p.grant, labelOf)} — ${scopeText(p.scope, projectName)}${p.rule ? ` — si ${JSON.stringify(p.rule)}` : ''}`;
}

export function NewRoleDialog({ presets, roles, onClose, onCreated }: { presets: AccessPreset[]; roles: AccessRole[]; onClose: () => void; onCreated: (role: AccessRole) => void }) {
  const id = useId();
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const params = from.startsWith('preset:') ? { name: name.trim(), fromPreset: from.slice(7) } : from.startsWith('role:') ? { name: name.trim(), fromRole: from.slice(5) } : { name: name.trim() };
      onCreated(await call('access.createRole', params));
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Nouveau rôle"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !name.trim()} onClick={submit}>
            Créer le rôle
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <FormField label="Nom du rôle" htmlFor={`${id}-name`} required>
        <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <FormField label="Partir de" htmlFor={`${id}-from`} hint="Un préréglage n’est qu’une aide : il est copié, puis le rôle se modifie ou se supprime librement.">
        <select id={`${id}-from`} value={from} onChange={(e) => setFrom(e.target.value)}>
          <option value="">Rôle vide (aucune permission)</option>
          <optgroup label="Préréglages (copie modifiable)">
            {presets.map((p) => (
              <option key={p.key} value={`preset:${p.key}`}>
                {p.name} — {p.description}
              </option>
            ))}
          </optgroup>
          {roles.length > 0 && (
            <optgroup label="Copie d’un rôle existant">
              {roles.map((r) => (
                <option key={r.id} value={`role:${r.id}`}>
                  {r.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </FormField>
    </Modal>
  );
}

type GrantKind = CapabilitySelector['kind'];
type ScopeKind = AccessScope['kind'];

function AddPermission({ catalog, projects, onAdd }: { catalog: Catalog; projects: ProjectSummary[]; onAdd: (p: AccessPermission) => void }) {
  const id = useId();
  const [grantKind, setGrantKind] = useState<GrantKind>('capability');
  const [method, setMethod] = useState('');
  const [group, setGroup] = useState(catalog.groups[0]?.key ?? '');
  const [nature, setNature] = useState<AccessNature | ''>('');
  const [scopeKind, setScopeKind] = useState<ScopeKind>('workspace');
  const [projectId, setProjectId] = useState('');
  const [typeKey, setTypeKey] = useState('');
  const [objectId, setObjectId] = useState('');
  const [rule, setRule] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const byGroup = useMemo(() => catalog.groups.map((g) => ({ g, caps: catalog.capabilities.filter((c) => c.group === g.key && c.status !== 'always') })).filter((x) => x.caps.length), [catalog]);

  const build = (): AccessPermission | string => {
    let grant: CapabilitySelector;
    if (grantKind === 'capability') {
      if (!method) return 'Choisissez une capacité.';
      grant = { kind: 'capability', method };
    } else if (grantKind === 'group') grant = nature ? { kind: 'group', group, nature } : { kind: 'group', group };
    else if (grantKind === 'nature') {
      if (!nature) return 'Choisissez une nature.';
      grant = { kind: 'nature', nature };
    } else grant = { kind: 'all' };
    let scope: AccessScope;
    if (scopeKind === 'workspace') scope = { kind: 'workspace' };
    else if (scopeKind === 'project') {
      if (!projectId) return 'Choisissez un projet.';
      scope = { kind: 'project', projectId };
    } else if (scopeKind === 'type') {
      if (!typeKey.trim()) return 'Indiquez la clé du type d’objet.';
      scope = projectId ? { kind: 'type', typeKey: typeKey.trim(), projectId } : { kind: 'type', typeKey: typeKey.trim() };
    } else {
      if (!objectId.trim()) return 'Indiquez l’identifiant de l’objet.';
      scope = { kind: 'object', objectId: objectId.trim() };
    }
    if (!rule.trim()) return { grant, scope };
    let parsed: unknown;
    try {
      parsed = JSON.parse(rule);
    } catch {
      return 'La règle n’est pas un JSON valide.';
    }
    const res = ConditionSchema.safeParse(parsed);
    if (!res.success) return 'La règle ne respecte pas le langage des conditions des méthodes.';
    return { grant, scope, rule: res.data };
  };

  return (
    <fieldset className="access-add-permission">
      <legend>Ajouter une permission</legend>
      <div className="form-grid">
        <FormField label="Ce qui est accordé" htmlFor={`${id}-kind`}>
          <select id={`${id}-kind`} value={grantKind} onChange={(e) => setGrantKind(e.target.value as GrantKind)}>
            <option value="capability">Une capacité</option>
            <option value="group">Un groupe de capacités</option>
            <option value="nature">Toutes les capacités d’une nature</option>
            <option value="all">Toutes les capacités (y compris futures)</option>
          </select>
        </FormField>
        {grantKind === 'capability' && (
          <FormField label="Capacité" htmlFor={`${id}-method`}>
            <select id={`${id}-method`} value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="">— choisir —</option>
              {byGroup.map(({ g, caps }) => (
                <optgroup key={g.key} label={g.label}>
                  {caps.map((c) => (
                    <option key={c.method} value={c.method}>
                      {c.label} ({c.method})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </FormField>
        )}
        {grantKind === 'group' && (
          <FormField label="Groupe" htmlFor={`${id}-group`}>
            <select id={`${id}-group`} value={group} onChange={(e) => setGroup(e.target.value)}>
              {catalog.groups.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {(grantKind === 'group' || grantKind === 'nature') && (
          <FormField label="Nature" htmlFor={`${id}-nature`}>
            <select id={`${id}-nature`} value={nature} onChange={(e) => setNature(e.target.value as AccessNature | '')}>
              {grantKind === 'group' && <option value="">toutes</option>}
              {grantKind === 'nature' && <option value="">— choisir —</option>}
              {(['read', 'write', 'admin'] as const).map((n) => (
                <option key={n} value={n}>
                  {NATURE_LABELS[n]}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <FormField label="Portée" htmlFor={`${id}-scope`}>
          <select id={`${id}-scope`} value={scopeKind} onChange={(e) => setScopeKind(e.target.value as ScopeKind)}>
            <option value="workspace">Tout l’espace (ou le projet de l’attribution)</option>
            <option value="project">Un projet</option>
            <option value="type">Un type d’objet</option>
            <option value="object">Un objet</option>
          </select>
        </FormField>
        {(scopeKind === 'project' || scopeKind === 'type') && (
          <FormField label={scopeKind === 'type' ? 'Projet (facultatif)' : 'Projet'} htmlFor={`${id}-project`}>
            <select id={`${id}-project`} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">{scopeKind === 'type' ? 'tous les projets' : '— choisir —'}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {scopeKind === 'type' && (
          <FormField label="Clé du type d’objet" htmlFor={`${id}-type`} hint="Clé du type dans la méthode du projet (ex. action).">
            <input id={`${id}-type`} value={typeKey} onChange={(e) => setTypeKey(e.target.value)} />
          </FormField>
        )}
        {scopeKind === 'object' && (
          <FormField label="Identifiant de l’objet" htmlFor={`${id}-object`}>
            <input id={`${id}-object`} value={objectId} onChange={(e) => setObjectId(e.target.value)} />
          </FormField>
        )}
      </div>
      <FormField
        label="Règle (facultative)"
        htmlFor={`${id}-rule`}
        hint='Condition sur l’objet visé, dans le langage des conditions des méthodes. « @moi » désigne le nom du compte. Ex. {"op":"eq","field":"responsable","value":"@moi"}'
      >
        <textarea id={`${id}-rule`} rows={2} value={rule} onChange={(e) => setRule(e.target.value)} />
      </FormField>
      {problem && (
        <div className="field-error" role="alert">
          {problem}
        </div>
      )}
      <Button
        onClick={() => {
          const p = build();
          if (typeof p === 'string') setProblem(p);
          else {
            setProblem(null);
            onAdd(p);
          }
        }}
      >
        Ajouter la permission
      </Button>
    </fieldset>
  );
}

export function RoleEditor({ role, catalog, projects, onClose, onSaved }: { role: AccessRole; catalog: Catalog; projects: ProjectSummary[]; onClose: () => void; onSaved: () => void }) {
  const id = useId();
  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description);
  const [permissions, setPermissions] = useState<AccessPermission[]>(role.permissions);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('access.updateRole', { id: role.id, rev: role.rev, name: name.trim(), description, permissions });
      onSaved();
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Rôle « ${role.name} »`}
      wide
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !name.trim()} onClick={save}>
            Enregistrer le rôle
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <div className="form-grid">
        <FormField label="Nom" htmlFor={`${id}-name`} required>
          <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label="Description" htmlFor={`${id}-desc`}>
          <input id={`${id}-desc`} value={description} onChange={(e) => setDescription(e.target.value)} />
        </FormField>
      </div>
      <h3>Permissions ({permissions.length})</h3>
      {permissions.length === 0 ? (
        <p className="muted">Aucune permission : ce rôle n’accorde rien (refus par défaut).</p>
      ) : (
        <ul className="access-permission-list">
          {permissions.map((p, i) => (
            <li key={i}>
              <span>{permissionLabel(p, catalog, projects)}</span>
              <Button size="sm" variant="danger" onClick={() => setPermissions(permissions.filter((_, j) => j !== i))} aria-label={`Retirer la permission ${i + 1}`}>
                Retirer
              </Button>
            </li>
          ))}
        </ul>
      )}
      <AddPermission catalog={catalog} projects={projects} onAdd={(p) => setPermissions([...permissions, p])} />
    </Modal>
  );
}
