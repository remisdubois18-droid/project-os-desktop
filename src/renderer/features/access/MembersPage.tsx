/**
 * Section d'espace « Membres et rôles » (UC-36, R-21) : compte courant sur ce poste, passage en espace d'équipe,
 * comptes, rôles personnalisables et préréglages, attributions par espace ou par projet, aperçu des permissions
 * effectives. Un refus ailleurs dans l'application s'affiche par le bandeau d'erreur commun, avec son explication.
 */
import { useId, useState } from 'react';
import type { AccessAccount, AccessRole, AccessStatus } from '../../../core/contracts/api/access';
import { scopeText } from '../../../core/access';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner, Tabs, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { PermissionsTable } from './PermissionsTable';
import { NewRoleDialog, RoleEditor, permissionLabel, type Catalog } from './RoleEditor';
import './access.css';

type TabKey = 'mine' | 'accounts' | 'roles' | 'assignments' | 'preview';

function useAction() {
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { error, busy, run, setError };
}

function EnableTeamDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const id = useId();
  const profile = useQuery(() => call('profile.get'), []);
  const [name, setName] = useState('');
  const action = useAction();
  return (
    <Modal
      title="Passer en espace d’équipe"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button
            variant="primary"
            disabled={action.busy}
            onClick={async () => {
              if (await action.run(() => call('access.enableTeam', { confirm: true, ...(name.trim() ? { accountName: name.trim() } : {}) }))) onDone();
            }}
          >
            Passer en équipe
          </Button>
        </>
      }
    >
      <ErrorBanner error={action.error} />
      <p>Après ce passage :</p>
      <ul>
        <li>chaque personne choisit son compte sur ce poste ; l’historique porte le nom du compte ;</li>
        <li>
          <strong>tout accès non accordé est refusé</strong> : les autres comptes n’ont aucun droit tant qu’un rôle ne leur est pas attribué ;
        </li>
        <li>vous devenez le premier compte administrateur (rôle « Administrateur », modifiable) ;</li>
        <li>le retour au mode individuel reste possible, sans perte de l’historique.</li>
      </ul>
      <FormField label="Nom de votre compte" htmlFor={`${id}-name`} hint={`Par défaut : ${profile.data?.name ?? 'le nom de votre profil'}.`}>
        <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} placeholder={profile.data?.name ?? ''} />
      </FormField>
    </Modal>
  );
}

function DisableTeamDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const id = useId();
  const [reason, setReason] = useState('');
  const action = useAction();
  return (
    <Modal
      title="Revenir au mode individuel"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="danger" disabled={action.busy || !reason.trim()} onClick={async () => (await action.run(() => call('access.disableTeam', { reason: reason.trim() }))) && onDone()}>
            Revenir au mode individuel
          </Button>
        </>
      }
    >
      <ErrorBanner error={action.error} />
      <p>Le contrôle des droits cesse : ce poste a de nouveau toutes les capacités. Comptes, rôles, attributions et historique sont conservés ; l’espace peut repasser en équipe.</p>
      <FormField label="Motif" htmlFor={`${id}-reason`} required>
        <input id={`${id}-reason`} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </Modal>
  );
}

/**
 * `onBeforeChange` : appelé avant tout changement de compte ou de mode, pour fermer les onglets d'administration (leurs
 * requêtes, relancées par la notification du changement, seraient refusées au nouveau compte et tracées pour rien).
 */
function CurrentAccount({ status, onChanged, onBeforeChange }: { status: AccessStatus; onChanged: () => void; onBeforeChange: () => void }) {
  const id = useId();
  const toast = useToast();
  const [choice, setChoice] = useState(status.currentAccount?.id ?? '');
  const [dialog, setDialog] = useState<'enable' | 'disable' | null>(null);
  const action = useAction();
  return (
    <section className="card access-current" aria-label="Compte courant">
      <ErrorBanner error={action.error} />
      {!status.team ? (
        <>
          <h2>Mode individuel</h2>
          <p>
            Cet espace n’a ni compte ni annuaire : vous avez toutes les capacités. Passez en espace d’équipe pour créer des comptes, des rôles et appliquer le refus par
            défaut.
          </p>
          <Button variant="primary" onClick={() => setDialog('enable')}>
            Passer en espace d’équipe…
          </Button>
        </>
      ) : (
        <>
          <h2>Espace d’équipe</h2>
          <p>
            Compte courant sur ce poste :{' '}
            {status.currentAccount ? <strong data-testid="access-current-account">{status.currentAccount.name}</strong> : <Badge tone="warning">aucun compte choisi</Badge>}
            {status.enabledAt && <span className="small muted"> — équipe depuis le {formatDateTime(status.enabledAt)}</span>}
          </p>
          <div className="access-row">
            <FormField label="Choisir mon compte" htmlFor={`${id}-account`}>
              <select id={`${id}-account`} value={choice} onChange={(e) => setChoice(e.target.value)}>
                <option value="">— choisir —</option>
                {status.selectableAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </FormField>
            <Button
              variant="primary"
              disabled={!choice || action.busy || choice === status.currentAccount?.id}
              onClick={async () => {
                onBeforeChange();
                if (await action.run(() => call('access.selectAccount', { accountId: choice }))) {
                  toast.success(`Compte courant : ${status.selectableAccounts.find((a) => a.id === choice)?.name ?? ''}`);
                  onChanged();
                }
              }}
            >
              Utiliser ce compte
            </Button>
            {status.currentAccount && (
              <Button disabled={action.busy} onClick={async () => (onBeforeChange(), await action.run(() => call('access.leaveAccount'))) && onChanged()}>
                Quitter ce compte
              </Button>
            )}
            {status.canManage && (
              <Button variant="danger" onClick={() => (onBeforeChange(), setDialog('disable'))}>
                Revenir au mode individuel…
              </Button>
            )}
          </div>
        </>
      )}
      <p className="banner banner-info small" role="note">
        {status.limitNotice}
      </p>
      {dialog === 'enable' && <EnableTeamDialog onClose={() => setDialog(null)} onDone={() => (setDialog(null), onChanged())} />}
      {dialog === 'disable' && <DisableTeamDialog onClose={() => setDialog(null)} onDone={() => (setDialog(null), onChanged())} />}
    </section>
  );
}

function AccountsTab() {
  const id = useId();
  const accounts = useQuery(() => call('access.accounts'), []);
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<AccessAccount | null>(null);
  const [newName, setNewName] = useState('');
  const action = useAction();
  return (
    <div>
      <ErrorBanner error={accounts.error ?? action.error} />
      <div className="access-row">
        <FormField label="Nouveau compte" htmlFor={`${id}-name`} hint="Aucun mot de passe n’est demandé ni stocké (voir la limite du contrôle local).">
          <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <Button variant="primary" disabled={!name.trim() || action.busy} onClick={async () => (await action.run(() => call('access.createAccount', { name: name.trim() }))) && setName('')}>
          Créer le compte
        </Button>
      </div>
      {accounts.data && (
        <div className="table-wrap">
          <table className="table" aria-label="Comptes">
            <thead>
              <tr>
                <th>Compte</th>
                <th>État</th>
                <th>Créé</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {accounts.data.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.name}</strong>
                    {a.note && <div className="small muted">{a.note}</div>}
                  </td>
                  <td>{a.active ? <Badge tone="success">actif</Badge> : <Badge tone="muted">désactivé</Badge>}</td>
                  <td className="small">
                    {formatDateTime(a.createdAt)} par {a.createdBy}
                  </td>
                  <td className="access-actions">
                    <Button size="sm" onClick={() => (setRenaming(a), setNewName(a.name))}>
                      Renommer
                    </Button>
                    <Button size="sm" variant={a.active ? 'danger' : 'secondary'} onClick={() => action.run(() => call('access.updateAccount', { id: a.id, rev: a.rev, active: !a.active }))}>
                      {a.active ? 'Désactiver' : 'Réactiver'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {renaming && (
        <Modal
          title={`Renommer « ${renaming.name} »`}
          onClose={() => setRenaming(null)}
          footer={
            <>
              <Button onClick={() => setRenaming(null)}>Annuler</Button>
              <Button variant="primary" disabled={!newName.trim()} onClick={async () => (await action.run(() => call('access.updateAccount', { id: renaming.id, rev: renaming.rev, name: newName.trim() }))) && setRenaming(null)}>
                Renommer
              </Button>
            </>
          }
        >
          <ErrorBanner error={action.error} />
          <FormField label="Nom" htmlFor={`${id}-rename`}>
            <input id={`${id}-rename`} value={newName} onChange={(e) => setNewName(e.target.value)} />
          </FormField>
        </Modal>
      )}
    </div>
  );
}

function RolesTab({ catalog }: { catalog: Catalog }) {
  const roles = useQuery(() => call('access.roles'), []);
  const presets = useQuery(() => call('access.presets'), []);
  const projects = useQuery(() => call('projects.list'), []);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AccessRole | null>(null);
  const action = useAction();
  return (
    <div>
      <ErrorBanner error={roles.error ?? action.error} />
      <p className="muted">
        Aucun rôle n’est imposé. Les préréglages (administrateur, responsable de projet, contributeur, valideur, observateur) ne sont qu’une aide : ils sont copiés,
        puis modifiables ou supprimables.
      </p>
      <Button variant="primary" onClick={() => setCreating(true)}>
        Nouveau rôle…
      </Button>
      {roles.data && roles.data.length === 0 && <EmptyState title="Aucun rôle">Créez un rôle vide ou à partir d’un préréglage.</EmptyState>}
      {roles.data && roles.data.length > 0 && (
        <div className="table-wrap access-spaced">
          <table className="table" aria-label="Rôles">
            <thead>
              <tr>
                <th>Rôle</th>
                <th>Permissions</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {roles.data.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.name}</strong>
                    {r.description && <div className="small muted">{r.description}</div>}
                    {r.fromPreset && <div className="small muted">copie du préréglage « {presets.data?.find((p) => p.key === r.fromPreset)?.name ?? r.fromPreset} »</div>}
                  </td>
                  <td className="small">
                    {r.permissions.length === 0 ? (
                      <span className="muted">aucune</span>
                    ) : (
                      <ul className="access-compact">
                        {r.permissions.map((p, i) => (
                          <li key={i}>{permissionLabel(p, catalog, projects.data ?? [])}</li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="access-actions">
                    <Button size="sm" onClick={() => setEditing(r)} aria-label={`Modifier le rôle ${r.name}`}>
                      Modifier
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => action.run(() => call('access.deleteRole', { id: r.id, rev: r.rev }))} aria-label={`Supprimer le rôle ${r.name}`}>
                      Supprimer
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && presets.data && roles.data && (
        <NewRoleDialog
          presets={presets.data}
          roles={roles.data}
          onClose={() => setCreating(false)}
          onCreated={(role) => {
            setCreating(false);
            setEditing(role);
          }}
        />
      )}
      {editing && <RoleEditor role={editing} catalog={catalog} projects={projects.data ?? []} onClose={() => setEditing(null)} onSaved={() => setEditing(null)} />}
    </div>
  );
}

function AssignmentsTab() {
  const id = useId();
  const assignments = useQuery(() => call('access.assignments'), []);
  const accounts = useQuery(() => call('access.accounts'), []);
  const roles = useQuery(() => call('access.roles'), []);
  const projects = useQuery(() => call('projects.list'), []);
  const [accountId, setAccountId] = useState('');
  const [roleId, setRoleId] = useState('');
  const [scope, setScope] = useState('');
  const action = useAction();
  const projectName = (pid: string) => projects.data?.find((p) => p.id === pid)?.name ?? pid;
  return (
    <div>
      <ErrorBanner error={assignments.error ?? action.error} />
      <div className="access-row">
        <FormField label="Compte" htmlFor={`${id}-account`}>
          <select id={`${id}-account`} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">— choisir —</option>
            {accounts.data?.filter((a) => a.active).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Rôle" htmlFor={`${id}-role`}>
          <select id={`${id}-role`} value={roleId} onChange={(e) => setRoleId(e.target.value)}>
            <option value="">— choisir —</option>
            {roles.data?.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Portée" htmlFor={`${id}-scope`}>
          <select id={`${id}-scope`} value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="">Tout l’espace</option>
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>
                Projet « {p.name} »
              </option>
            ))}
          </select>
        </FormField>
        <Button
          variant="primary"
          disabled={!accountId || !roleId || action.busy}
          onClick={() => action.run(() => call('access.assign', { accountId, roleId, scope: scope ? { kind: 'project', projectId: scope } : { kind: 'workspace' } }))}
        >
          Attribuer
        </Button>
      </div>
      {assignments.data && assignments.data.length === 0 && <EmptyState title="Aucune attribution" />}
      {assignments.data && assignments.data.length > 0 && (
        <div className="table-wrap">
          <table className="table" aria-label="Attributions">
            <thead>
              <tr>
                <th>Compte</th>
                <th>Rôle</th>
                <th>Portée</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {assignments.data.map((a) => {
                const acc = accounts.data?.find((x) => x.id === a.accountId);
                const role = roles.data?.find((x) => x.id === a.roleId);
                return (
                  <tr key={a.id}>
                    <td>{acc?.name ?? a.accountId}</td>
                    <td>{role?.name ?? a.roleId}</td>
                    <td>{scopeText(a.scope, projectName)}</td>
                    <td>
                      <Button size="sm" variant="danger" onClick={() => action.run(() => call('access.unassign', { id: a.id }))}>
                        Retirer
                      </Button>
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

function PreviewTab() {
  const id = useId();
  const accounts = useQuery(() => call('access.accounts'), []);
  const projects = useQuery(() => call('projects.list'), []);
  const [accountId, setAccountId] = useState('');
  const [projectId, setProjectId] = useState('');
  const preview = useQuery(
    () => (accountId ? call('access.effective', { accountId, ...(projectId ? { projectId } : {}) }) : Promise.resolve(null)),
    [accountId, projectId],
  );
  return (
    <div>
      <div className="access-row">
        <FormField label="Compte" htmlFor={`${id}-account`}>
          <select id={`${id}-account`} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">— choisir —</option>
            {accounts.data?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Pour" htmlFor={`${id}-project`}>
          <select id={`${id}-project`} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Tout l’espace</option>
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>
                Projet « {p.name} »
              </option>
            ))}
          </select>
        </FormField>
      </div>
      <ErrorBanner error={preview.error} />
      {preview.data && <PermissionsTable data={preview.data} idPrefix={`${id}-table`} />}
    </div>
  );
}

function MineTab() {
  const id = useId();
  const [projectId, setProjectId] = useState('');
  const projects = useQuery(() => call('projects.list').catch(() => []), []);
  const mine = useQuery(() => call('access.myPermissions', projectId ? { projectId } : {}), [projectId]);
  // Invitations du compte courant (R-48, lot L3.4) : copies de réunion remises à ce poste (`meetings.listInvited`,
  // toujours permise). Listées avec la réception par projet — la donnée n'existe que pour le compte courant.
  const invited = useQuery(() => call('meetings.listInvited', {}), []);
  return (
    <div>
      {projects.data && projects.data.length > 0 && (
        <FormField label="Pour" htmlFor={`${id}-project`}>
          <select id={`${id}-project`} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Tout l’espace</option>
            {projects.data.map((p) => (
              <option key={p.id} value={p.id}>
                Projet « {p.name} »
              </option>
            ))}
          </select>
        </FormField>
      )}
      <ErrorBanner error={mine.error ?? invited.error} />
      {mine.data && <PermissionsTable data={mine.data} idPrefix={`${id}-table`} invited={invited.data} />}
    </div>
  );
}

export function MembersPage() {
  const status = useQuery(() => call('access.status'), []);
  // Catalogue fixe pendant la session : jamais rechargé par une notification (sinon relu, et refusé, juste après un changement de compte).
  const catalog = useQuery(
    () => (status.data?.team && status.data.canManage ? call('access.catalog') : Promise.resolve(null)),
    [status.data?.team, status.data?.canManage],
    () => false,
  );
  const [tab, setTab] = useState<TabKey>('mine');
  const s = status.data;
  const tabs: { key: TabKey; label: string }[] = [
    { key: 'mine', label: 'Mes permissions' },
    ...(s?.team && s.canManage
      ? [
          { key: 'accounts' as const, label: 'Comptes' },
          { key: 'roles' as const, label: 'Rôles' },
          { key: 'assignments' as const, label: 'Attributions' },
          { key: 'preview' as const, label: 'Aperçu des permissions' },
        ]
      : []),
  ];
  const active = tabs.some((t) => t.key === tab) ? tab : 'mine';
  return (
    <div className="page access">
      <header className="page-header">
        <div>
          <h1>Membres et rôles</h1>
          <p className="muted">Comptes, rôles personnalisables et permissions de l’espace. Un espace individuel n’exige aucun compte.</p>
        </div>
      </header>
      <ErrorBanner error={status.error} />
      {status.loading && !s && <Spinner />}
      {s && <CurrentAccount key={`${s.team}-${s.currentAccount?.id ?? ''}`} status={s} onChanged={status.reload} onBeforeChange={() => setTab('mine')} />}
      {s?.team && (
        <>
          <Tabs tabs={tabs} active={active} onChange={setTab} label="Membres et rôles" />
          <div className="access-tab">
            {active === 'mine' && <MineTab />}
            {active === 'accounts' && <AccountsTab />}
            {active === 'roles' && catalog.data && <RolesTab catalog={catalog.data} />}
            {active === 'assignments' && <AssignmentsTab />}
            {active === 'preview' && <PreviewTab />}
          </div>
        </>
      )}
    </div>
  );
}
