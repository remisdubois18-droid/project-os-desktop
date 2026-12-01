/**
 * Section d'espace « Membres et rôles » (UC-36, R-21) : compte courant sur ce poste, passage en espace d'équipe,
 * comptes, rôles personnalisables et préréglages, attributions par espace ou par projet, aperçu des permissions
 * effectives. Un refus ailleurs dans l'application s'affiche par le bandeau d'erreur commun, avec son explication.
 */
import { useId, useState } from 'react';
import type { AccessAccount, AccessRole, AccessStatus } from '../../../core/contracts/api/access';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { CUSTOM_SHARING_ROLE_ID, LEVEL_LABELS, SHARING_ROLE_IDS, isSystemRole, scopeText, subordinatesOf } from '../../../core/access';
import { accountOfStatus, ApiError, call, callFor, toApiError, type AccountPin } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner, Tabs, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { PermissionsTable } from './PermissionsTable';
import { NewRoleDialog, RoleEditor, permissionLabel, type Catalog } from './RoleEditor';
import { CodeRequirementPanel, EnableTeamDialog } from './CodeDefaut';
import { FIRST_CODE_MIN, FORGOTTEN_CODE_TEXT } from './code-defaut';
import { INVITE_ON_CREATE_DEFAULT, canRevokeInvitation, invitationStatusText } from './code-invitation';
import { ClaimAccountDialog, InviteDialog } from './Invitation';
import { RecoverAdministratorDialog, RecoveryKeyRow } from './RecoveryKey';
import { FORGOT_ADMIN_LINK } from './code-cle';
import './access.css';

type TabKey = 'mine' | 'accounts' | 'roles' | 'assignments' | 'preview';

/** Notifications d'un changement du compte de ce poste ou du mode équipe (mêmes actions que le client, plus le refus `account_changed`). */
const ACCOUNT_CHANGE_ACTIONS = new Set(['access.account_selected', 'access.account_left', 'access.team_enabled', 'access.team_disabled', 'access.account_changed']);

/**
 * Course des onglets d'administration (EQUIPE-DROITS étape 3a, inventaire n° 28 ; reste ouvert de D235-COURSE-DROITS) : ces
 * onglets sont montés derrière un droit lu par le parent (`canManage` du statut). Tant que le compte change, ils n'appellent
 * rien : la notification d'un changement de compte ne les relance pas (le parent relit le statut ; l'onglet est alors démonté,
 * ou relu pour le nouveau compte, ses lectures dépendant de `account`), et chaque lecture est épinglée au compte lu par le
 * parent (`callFor`, D-116) : partie pendant la course, elle est refusée par la garde du compte attendu, sans inscription au
 * Journal. Aucun refus inscrit pour un compte qui n'a rien tenté. Les gestes de la personne ne sont pas concernés.
 */
export function adminTabRefresh(notices: ChangeNotice[]): boolean {
  return !notices.some((n) => ACCOUNT_CHANGE_ACTIONS.has(n.action));
}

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

/** Sous-type d'une erreur d'épreuve de code (`details.accountCode` du contrat `access.*`, CH-96). */
type AccountCodeError = 'required' | 'invalid' | 'throttled' | 'setup-required' | 'current-required' | 'unexpected' | 'unreadable' | 'missing-verifier';

function accountCodeError(e: unknown): { kind: AccountCodeError | null; retryAfterMs: number } {
  const ae = e instanceof ApiError ? e : toApiError(e);
  const d = ae.details as { accountCode?: unknown; retryAfterMs?: unknown } | undefined;
  const kind = typeof d?.accountCode === 'string' ? (d.accountCode as AccountCodeError) : null;
  return { kind, retryAfterMs: typeof d?.retryAfterMs === 'number' ? d.retryAfterMs : 0 };
}

/** Délai de grâce restant après un refus `throttled`/`invalid` (bouton bloqué pendant `retryAfterMs`). */
function useWait(): { waitUntil: number; arm: (ms: number) => void } {
  const [waitUntil, setWaitUntil] = useState(0);
  const arm = (ms: number) => {
    if (ms <= 0) return;
    setWaitUntil(Date.now() + ms);
    setTimeout(() => setWaitUntil(0), ms + 50);
  };
  return { waitUntil, arm };
}

/**
 * Dialogue de l'épreuve de sélection : le code du compte est attendu. Un compte sans code ne se prend plus ici (fin du
 * « premier arrivé », C5) : il se prend avec une invitation (`ClaimAccountDialog`).
 */
function SelectCodeDialog({ account, onClose, onDone }: { account: { id: string; name: string }; onClose: () => void; onDone: () => void }) {
  const id = useId();
  const action = useAction();
  const { waitUntil, arm } = useWait();
  const [submitting, setSubmitting] = useState(false);
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const submit = async () => {
    setFieldError(null);
    setSubmitting(true);
    try {
      await call('access.selectAccount', { accountId: account.id, secret: code });
      onDone();
    } catch (e) {
      const { kind, retryAfterMs } = accountCodeError(e);
      arm(retryAfterMs);
      if (kind === 'invalid' || kind === 'throttled') setFieldError(toApiError(e).message);
      else action.setError(toApiError(e));
    } finally {
      setSubmitting(false);
    }
  };
  const busy = submitting || Date.now() < waitUntil;
  return (
    <Modal
      title={`Code du compte « ${account.name} »`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !code} onClick={submit}>
            Choisir ce compte
          </Button>
        </>
      }
    >
      <ErrorBanner error={action.error} />
      <p>Ce compte est protégé par un code sur ce poste.</p>
      <FormField label="Code" htmlFor={`${id}-code`} required error={fieldError ?? undefined}>
        <input id={`${id}-code`} type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} data-autofocus />
      </FormField>
      <p className="small muted">{FORGOTTEN_CODE_TEXT}</p>
    </Modal>
  );
}

/** Gestion du code local d'un compte : poser, changer, retirer (preuve du code, ou compte administrateur). */
function AccountCodeDialog({
  account,
  hasCode,
  canManage,
  self,
  onClose,
  onDone,
  onInvite,
}: {
  account: { id: string; name: string };
  hasCode: boolean;
  canManage: boolean;
  self: boolean;
  onClose: () => void;
  onDone: () => void;
  /** Invitation du compte (D-A) : remplace la pose du code d'un autre compte par un administrateur. */
  onInvite?: () => void;
}) {
  const id = useId();
  const action = useAction();
  const { waitUntil, arm } = useWait();
  const [current, setCurrent] = useState('');
  const [code, setCode] = useState('');
  const [code2, setCode2] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const busy = action.busy || Date.now() < waitUntil;
  // Première pose : 6 caractères au moins (D-D) ; le changement d'un code déjà posé garde son minimum de 4.
  const newCodeOk = code.length >= (hasCode ? 4 : FIRST_CODE_MIN) && code === code2;
  const saveCode = async (withCurrent: boolean) =>
    action.run(async () => {
      try {
        await call('access.setAccountCode', { accountId: account.id, secret: code, ...(withCurrent && current ? { currentSecret: current } : {}) });
        onDone();
      } catch (e) {
        const { retryAfterMs } = accountCodeError(e);
        arm(retryAfterMs);
        throw e;
      }
    });
  const clearCode = async (withCurrent: boolean) =>
    action.run(async () => {
      try {
        await call('access.clearAccountCode', { accountId: account.id, ...(withCurrent && current ? { secret: current } : {}) });
        onDone();
      } catch (e) {
        const { retryAfterMs } = accountCodeError(e);
        arm(retryAfterMs);
        throw e;
      }
    });
  return (
    <Modal
      title={`Code local de « ${account.name} » sur ce poste`}
      onClose={onClose}
      footer={<Button onClick={onClose}>Fermer</Button>}
    >
      <ErrorBanner error={action.error} />
      {!hasCode && !self && (
        <>
          <p>
            Ce compte n’a pas de code sur ce poste. Sa première pose ne se fait plus à sa place : la personne prend son compte avec un code d’invitation à usage unique remis par un
            administrateur, puis choisit elle-même son code.
          </p>
          {canManage && onInvite && (
            <Button variant="primary" onClick={onInvite}>
              Inviter…
            </Button>
          )}
        </>
      )}
      {!hasCode && self && (
        <>
          <p>Ce compte n’a pas de code sur ce poste : quiconque l’utilise peut le choisir sans preuve.</p>
          <FormField label={`Nouveau code (${FIRST_CODE_MIN} caractères au moins)`} htmlFor={`${id}-new`} required>
            <input id={`${id}-new`} type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} data-autofocus />
          </FormField>
          <FormField label="Confirmer" htmlFor={`${id}-new2`} required error={code && code2 && code !== code2 ? 'Les deux saisies ne correspondent pas.' : undefined}>
            <input id={`${id}-new2`} type="password" autoComplete="off" value={code2} onChange={(e) => setCode2(e.target.value)} />
          </FormField>
          <Button variant="primary" disabled={busy || !newCodeOk} onClick={() => saveCode(false)}>
            Définir le code
          </Button>
        </>
      )}
      {hasCode && (
        <>
          {self && <p>Votre code protège le choix de votre compte sur ce poste. Empreinte dans le coffre du poste, jamais dans l’espace.</p>}
          <FormField label="Code actuel" htmlFor={`${id}-cur`}>
            <input id={`${id}-cur`} type="password" autoComplete="off" value={current} onChange={(e) => setCurrent(e.target.value)} data-autofocus />
          </FormField>
          <FormField label="Nouveau code (4 caractères au moins)" htmlFor={`${id}-new`}>
            <input id={`${id}-new`} type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
          </FormField>
          <FormField label="Confirmer" htmlFor={`${id}-new2`} error={code && code2 && code !== code2 ? 'Les deux saisies ne correspondent pas.' : undefined}>
            <input id={`${id}-new2`} type="password" autoComplete="off" value={code2} onChange={(e) => setCode2(e.target.value)} />
          </FormField>
          <div className="access-row">
            <Button variant="primary" disabled={busy || !current || !newCodeOk} onClick={() => saveCode(true)}>
              Changer le code
            </Button>
            <Button variant="secondary" disabled={busy || !current} onClick={() => clearCode(true)}>
              Retirer le code
            </Button>
          </div>
          {canManage && (
            <p className="small">
              {!confirmClear ? (
                <Button variant="danger" size="sm" disabled={busy} onClick={() => setConfirmClear(true)}>
                  Retirer sans connaître le code…
                </Button>
              ) : (
                <>
                  <Button variant="danger" size="sm" disabled={busy} onClick={() => clearCode(false)}>
                    Confirmer le retrait (tracé)
                  </Button>{' '}
                  — chemin prévu pour un code oublié ; l’action est inscrite dans l’historique du poste. Vous ne choisissez jamais le code d’une autre personne : invitez-la ensuite
                  (« Inviter… »), la personne choisira elle-même un nouveau code. Aucun autre moyen de retirer un code.
                </>
              )}
            </p>
          )}
        </>
      )}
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
  const [selectCode, setSelectCode] = useState<{ id: string; name: string } | null>(null);
  const [claiming, setClaiming] = useState<{ id: string; name: string } | null>(null);
  const [myCode, setMyCode] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const action = useAction();
  const currentHasCode = status.selectableAccounts.find((a) => a.id === status.currentAccount?.id)?.hasCode === true;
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
                    {a.hasCode === true ? ' — code' : a.hasCode === null ? ' — code ?' : ''}
                  </option>
                ))}
              </select>
            </FormField>
            <Button
              variant="primary"
              disabled={!choice || action.busy || choice === status.currentAccount?.id}
              onClick={async () => {
                onBeforeChange();
                action.setError(null);
                const account = status.selectableAccounts.find((a) => a.id === choice);
                try {
                  await call('access.selectAccount', { accountId: choice });
                  toast.success(`Compte courant : ${account?.name ?? ''}`);
                  onChanged();
                } catch (e) {
                  const { kind } = accountCodeError(e);
                  // Code attendu : épreuve du code. Compte sans code sous l'exigence : il se prend avec une invitation (C5).
                  if (kind === 'required') setSelectCode(account ?? { id: choice, name: choice });
                  else if (kind === 'setup-required') setClaiming(account ?? { id: choice, name: choice });
                  else action.setError(toApiError(e));
                }
              }}
            >
              Utiliser ce compte
            </Button>
            {status.codeRequirement.effective && choice !== status.currentAccount?.id && status.selectableAccounts.find((a) => a.id === choice)?.hasCode === false && (
              <Button
                variant="secondary"
                disabled={action.busy}
                onClick={() => setClaiming(status.selectableAccounts.find((a) => a.id === choice) ?? { id: choice, name: choice })}
              >
                J’ai une invitation
              </Button>
            )}
            {status.currentAccount && (
              <Button disabled={action.busy} onClick={async () => (onBeforeChange(), await action.run(() => call('access.leaveAccount'))) && onChanged()}>
                Quitter ce compte
              </Button>
            )}
            {status.currentAccount && (
              <Button variant="secondary" disabled={action.busy} onClick={() => setMyCode(true)}>
                Mon code…
              </Button>
            )}
            {status.canManage && (
              <Button variant="danger" onClick={() => (onBeforeChange(), setDialog('disable'))}>
                Revenir au mode individuel…
              </Button>
            )}
          </div>
          {status.needsOwnCode && (
            <p className="small muted" role="note">
              Votre compte n’a pas encore de code : si vous le quittez, vous ne pourrez le reprendre que par une invitation d’un autre administrateur. Définissez d’abord votre code (« Mon code… »).
            </p>
          )}
          <RecoveryKeyRow status={status} onChanged={onChanged} />
          <p>
            <Button size="sm" variant="ghost" onClick={() => (onBeforeChange(), setRecovering(true))}>
              {FORGOT_ADMIN_LINK}
            </Button>
          </p>
          <CodeRequirementPanel status={status} onChanged={onChanged} onBeforeChange={onBeforeChange} />
        </>
      )}
      <p className="banner banner-info small" role="note">
        {status.limitNotice}
      </p>
      {dialog === 'enable' && <EnableTeamDialog onClose={() => setDialog(null)} onDone={() => (setDialog(null), onChanged())} />}
      {dialog === 'disable' && <DisableTeamDialog onClose={() => setDialog(null)} onDone={() => (setDialog(null), onChanged())} />}
      {selectCode && (
        <SelectCodeDialog
          account={selectCode}
          onClose={() => setSelectCode(null)}
          onDone={() => {
            toast.success(`Compte courant : ${selectCode.name}`);
            setSelectCode(null);
            onChanged();
          }}
        />
      )}
      {claiming && (
        <ClaimAccountDialog
          account={claiming}
          onClose={() => setClaiming(null)}
          onDone={() => {
            toast.success(`Compte courant : ${claiming.name}`);
            setClaiming(null);
            onChanged();
          }}
        />
      )}
      {recovering && (
        <RecoverAdministratorDialog
          accounts={status.selectableAccounts}
          hasKey={status.recoveryKey.present && status.recoveryKey.confirmed}
          initialAccountId={status.currentAccount?.id ?? null}
          onClose={() => setRecovering(false)}
          onDone={() => (setRecovering(false), onChanged())}
        />
      )}
      {myCode && status.currentAccount && (
        <AccountCodeDialog
          account={status.currentAccount}
          hasCode={currentHasCode}
          canManage={status.canManage}
          self
          onClose={() => setMyCode(false)}
          onDone={() => (setMyCode(false), onChanged())}
        />
      )}
    </section>
  );
}

type Former = 'read' | 'write' | 'none';
const FORMER_LABELS: Record<Former, string> = { read: LEVEL_LABELS.read, write: LEVEL_LABELS.write, none: 'Aucun accès' };
const OWNERLESS_REASONS = { inactive: 'propriétaire désactivé', missing: 'propriétaire introuvable', none: 'aucun propriétaire' } as const;

/**
 * Projets sans propriétaire actif (P1b) : compte propriétaire désactivé ou disparu. Seul l'administrateur voit cette liste
 * (Comptes) ; l'action est le transfert existant (`access.transferProjectOwner`, motif obligatoire, historique au Journal).
 */
export function OwnerlessProjects({ account, accounts, onDone }: { account: AccountPin; accounts: AccessAccount[]; onDone: () => void }) {
  const id = useId();
  const list = useQuery(
    () => callFor(account, 'access.ownerlessProjects'),
    [account],
    (n) => adminTabRefresh(n) && n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'project'),
  );
  const action = useAction();
  const [picked, setPicked] = useState<Record<string, { owner: string; former: Former; motif: string }>>({});
  const active = accounts.filter((a) => a.active).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const rows = list.data ?? [];
  if (rows.length === 0) return <ErrorBanner error={list.error} />;
  const of = (projectId: string) => picked[projectId] ?? { owner: '', former: 'none' as Former, motif: '' };
  const set = (projectId: string, patch: Partial<{ owner: string; former: Former; motif: string }>) => setPicked((p) => ({ ...p, [projectId]: { ...of(projectId), ...patch } }));
  return (
    <section className="access-ownerless" data-ownerless="liste" aria-label="Projets sans propriétaire actif">
      <h2>Projets sans propriétaire actif</h2>
      <p className="small muted">
        Le propriétaire de ces projets est désactivé ou absent : personne ne peut plus y gérer la liste des accès. Choisissez un nouveau propriétaire ; le motif est conservé au
        Journal.
      </p>
      <ErrorBanner error={list.error ?? action.error} />
      <div className="table-wrap">
        <table className="table" aria-label="Projets sans propriétaire actif">
          <thead>
            <tr>
              <th>Projet</th>
              <th>Situation</th>
              <th>Nouveau propriétaire</th>
              <th>L’ancien garde</th>
              <th>Motif</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const v = of(r.projectId);
              return (
                <tr key={r.projectId} data-project={r.projectName}>
                  <td>
                    <strong>{r.projectName}</strong>
                  </td>
                  <td className="small">
                    {OWNERLESS_REASONS[r.reason]}
                    {r.ownerName ? ` : ${r.ownerName}` : ''}
                  </td>
                  <td>
                    <select aria-label={`Nouveau propriétaire de ${r.projectName}`} value={v.owner} onChange={(e) => set(r.projectId, { owner: e.target.value })}>
                      <option value="">— choisir —</option>
                      {active.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select aria-label={`Accès conservé par l’ancien propriétaire de ${r.projectName}`} value={v.former} onChange={(e) => set(r.projectId, { former: e.target.value as Former })}>
                      {(['none', 'read', 'write'] as const).map((f) => (
                        <option key={f} value={f}>
                          {FORMER_LABELS[f]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input id={`${id}-${r.projectId}`} aria-label={`Motif du transfert de ${r.projectName}`} value={v.motif} onChange={(e) => set(r.projectId, { motif: e.target.value })} />
                  </td>
                  <td>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={action.busy || !v.owner || !v.motif.trim()}
                      onClick={async () => {
                        const ok = await action.run(() => call('access.transferProjectOwner', { projectId: r.projectId, newOwnerId: v.owner, formerAccess: v.former, motif: v.motif.trim() }));
                        if (ok) (list.reload(), onDone());
                      }}
                    >
                      Transférer
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function AccountsTab({ account }: { account: AccountPin }) {
  const id = useId();
  const accounts = useQuery(() => callFor(account, 'access.accounts'), [account], adminTabRefresh);
  // État du code local par compte (CH-96) : `access.status` (toujours permise) le donne pour les comptes actifs.
  const status = useQuery(() => call('access.status'), []);
  const assignments = useQuery(() => callFor(account, 'access.assignments'), [account], adminTabRefresh);
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<AccessAccount | null>(null);
  const [newName, setNewName] = useState('');
  const [codeAccount, setCodeAccount] = useState<{ account: AccessAccount; hasCode: boolean } | null>(null);
  const [inviting, setInviting] = useState<{ id: string; name: string } | null>(null);
  const [inviteOnCreate, setInviteOnCreate] = useState(INVITE_ON_CREATE_DEFAULT);
  const action = useAction();
  // Preuve du code de l'administrateur qui invite : seulement s'il en a un (sinon l'invitation n'en demande pas).
  const currentId = status.data?.currentAccount?.id;
  const needsProof = status.data?.selectableAccounts.find((a) => a.id === currentId)?.hasCode === true;
  const canInvite = !!status.data?.canManage && status.data.team;
  const hasCodeOf = (accountId: string) => status.data?.selectableAccounts.find((a) => a.id === accountId)?.hasCode ?? null;
  // « Lit tout l'espace » (PMO/DSI, RC-4) : rôle système de lecture attribué sur tout l'espace, sans choisir de rôle.
  const readsAll = (accountId: string) => assignments.data?.find((x) => x.accountId === accountId && x.roleId === SHARING_ROLE_IDS.read && x.scope.kind === 'workspace');
  // Responsable (N+1, lecture seule) : jamais soi-même ni un subordonné (le serveur refuse aussi tout cycle) ; le responsable actuel reste proposé même désactivé.
  const managerChoices = (a: AccessAccount) => {
    const below = subordinatesOf(accounts.data ?? [], a.id);
    return (accounts.data ?? []).filter((m) => m.id !== a.id && !below.has(m.id) && (m.active || m.id === a.managerId));
  };
  const toggleReadsAll = (accountId: string, on: boolean) =>
    action.run(async () => {
      const held = readsAll(accountId);
      if (on && !held) await call('access.assign', { accountId, roleId: SHARING_ROLE_IDS.read, scope: { kind: 'workspace' } });
      if (!on && held) await call('access.unassign', { id: held.id });
    });
  return (
    <div>
      <ErrorBanner error={accounts.error ?? assignments.error ?? action.error} />
      {accounts.data && <OwnerlessProjects account={account} accounts={accounts.data} onDone={assignments.reload} />}
      <div className="access-row">
        <FormField label="Nouveau compte" htmlFor={`${id}-name`} hint="Aucun mot de passe n’est demandé ni stocké dans l’espace ; la personne prend son compte avec un code d’invitation à usage unique, puis choisit son code (coffre du poste).">
          <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} />
        </FormField>
        {canInvite && (
          <label className="access-check">
            <input type="checkbox" checked={inviteOnCreate} onChange={(e) => setInviteOnCreate(e.target.checked)} />
            <span>Remettre une invitation pour ce poste</span>
          </label>
        )}
        <Button
          variant="primary"
          disabled={!name.trim() || action.busy}
          onClick={async () => {
            const wanted = name.trim();
            let created: AccessAccount | null = null;
            const ok = await action.run(async () => {
              created = await call('access.createAccount', { name: wanted });
            });
            if (!ok) return;
            setName('');
            if (canInvite && inviteOnCreate && created) setInviting({ id: (created as AccessAccount).id, name: wanted });
          }}
        >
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
                <th>Lit tout l’espace</th>
                <th>Responsable (N+1)</th>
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
                  <td>
                    {a.active ? <Badge tone="success">actif</Badge> : <Badge tone="muted">désactivé</Badge>}{' '}
                    {hasCodeOf(a.id) === true ? <Badge tone="muted">code</Badge> : null}
                    {a.active && status.data?.team && (
                      <div className="small" data-testid={`invitation-state-${a.name}`}>
                        {invitationStatusText(status.data.invitation[a.id], hasCodeOf(a.id)).text}
                      </div>
                    )}
                  </td>
                  <td className="small">
                    {formatDateTime(a.createdAt)} par {a.createdBy}
                  </td>
                  <td>
                    <label className="access-check">
                      <input
                        type="checkbox"
                        checked={!!readsAll(a.id)}
                        disabled={action.busy || !assignments.data}
                        onChange={(e) => toggleReadsAll(a.id, e.target.checked)}
                        aria-label={`${a.name} lit tout l’espace`}
                      />
                      <span className="small muted">lecture seule</span>
                    </label>
                  </td>
                  <td>
                    <select
                      aria-label={`Responsable (N+1) de ${a.name}`}
                      value={a.managerId ?? ''}
                      disabled={action.busy}
                      onChange={(e) => action.run(() => call('access.updateAccount', { id: a.id, rev: a.rev, managerId: e.target.value || null }))}
                    >
                      <option value="">— aucun —</option>
                      {managerChoices(a).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="access-actions">
                    <Button size="sm" onClick={() => (setRenaming(a), setNewName(a.name))}>
                      Renommer
                    </Button>
                    {a.active && (
                      <Button size="sm" variant="secondary" onClick={() => setCodeAccount({ account: a, hasCode: hasCodeOf(a.id) === true })} aria-label={`Gérer le code local de ${a.name}`}>
                        Code…
                      </Button>
                    )}
                    {a.active && canInvite && hasCodeOf(a.id) === false && (
                      <Button size="sm" variant="secondary" onClick={() => setInviting({ id: a.id, name: a.name })} aria-label={`Inviter ${a.name}`}>
                        {status.data?.invitation[a.id] && status.data.invitation[a.id]!.state !== 'consumed' && status.data.invitation[a.id]!.state !== 'revoked' ? 'Réinviter…' : 'Inviter…'}
                      </Button>
                    )}
                    {a.active && canInvite && canRevokeInvitation(status.data?.invitation[a.id]) && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={async () => (await action.run(() => call('access.revokeInvitation', { accountId: a.id }))) && status.reload()}
                        aria-label={`Annuler l’invitation de ${a.name}`}
                      >
                        Annuler l’invitation
                      </Button>
                    )}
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
      <p className="small muted">
        Le responsable (N+1) lit, en <strong>lecture seule</strong>, les projets de son équipe : ceux où l’un de ses subordonnés (directs ou non) est propriétaire ou a un accès. Il ne
        modifie rien ; le relais en modification se donne projet par projet par le propriétaire, dans l’onglet Partage.
      </p>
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
      {codeAccount && (
        <AccountCodeDialog
          account={codeAccount.account}
          hasCode={codeAccount.hasCode}
          canManage={status.data?.canManage ?? false}
          self={false}
          onClose={() => setCodeAccount(null)}
          onDone={() => (setCodeAccount(null), status.reload())}
          onInvite={() => {
            setInviting({ id: codeAccount.account.id, name: codeAccount.account.name });
            setCodeAccount(null);
          }}
        />
      )}
      {inviting && <InviteDialog account={inviting} needsProof={needsProof} onClose={() => setInviting(null)} onChanged={status.reload} />}
    </div>
  );
}

export function RolesTab({ catalog, account }: { catalog: Catalog; account: AccountPin }) {
  const roles = useQuery(() => callFor(account, 'access.roles'), [account], adminTabRefresh);
  const presets = useQuery(() => callFor(account, 'access.presets'), [account], adminTabRefresh);
  const projects = useQuery(() => callFor(account, 'projects.list'), [account], adminTabRefresh);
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
                    {isSystemRole(r.id) ? (
                      <Badge tone="muted">rôle système du partage</Badge>
                    ) : (
                      <>
                        <Button size="sm" onClick={() => setEditing(r)} aria-label={`Modifier le rôle ${r.name}`}>
                          Modifier
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => action.run(() => call('access.deleteRole', { id: r.id, rev: r.rev }))} aria-label={`Supprimer le rôle ${r.name}`}>
                          Supprimer
                        </Button>
                      </>
                    )}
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

export function AssignmentsTab({ account }: { account: AccountPin }) {
  const id = useId();
  const assignments = useQuery(() => callFor(account, 'access.assignments'), [account], adminTabRefresh);
  const accounts = useQuery(() => callFor(account, 'access.accounts'), [account], adminTabRefresh);
  const roles = useQuery(() => callFor(account, 'access.roles'), [account], adminTabRefresh);
  const projects = useQuery(() => callFor(account, 'projects.list'), [account], adminTabRefresh);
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
            {roles.data?.filter((r) => r.id !== SHARING_ROLE_IDS.owner && r.id !== CUSTOM_SHARING_ROLE_ID).map((r) => (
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

export function PreviewTab({ account }: { account: AccountPin }) {
  const id = useId();
  const accounts = useQuery(() => callFor(account, 'access.accounts'), [account], adminTabRefresh);
  const projects = useQuery(() => callFor(account, 'projects.list'), [account], adminTabRefresh);
  const [accountId, setAccountId] = useState('');
  const [projectId, setProjectId] = useState('');
  const preview = useQuery(
    () => (accountId ? callFor(account, 'access.effective', { accountId, ...(projectId ? { projectId } : {}) }) : Promise.resolve(null)),
    [account, accountId, projectId],
    adminTabRefresh,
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

/**
 * Clé de relecture du catalogue : l'équipe, le droit de gérer et le compte du statut. Le compte en fait partie : un catalogue
 * refusé parce que le compte a changé entre les deux lectures (`account_changed`) est relu, épinglé au nouveau compte, dès
 * que le statut l'a rendu ; sinon l'onglet « Rôles » restait vide (suite de D235-COURSE-DROITS).
 */
export function catalogQueryKey(statut: { team?: boolean; canManage?: boolean; currentAccount?: { id?: unknown } | null } | undefined): unknown[] {
  return [statut?.team, statut?.canManage, statut === undefined ? undefined : accountOfStatus(statut)];
}

export function MembersPage() {
  const status = useQuery(() => call('access.status'), []);
  // Catalogue fixe pendant la session : jamais rechargé par une notification (sinon relu, et refusé, juste après un changement de
  // compte) ; relu seulement quand la clé change, c'est-à-dire après une relecture du statut.
  const catalog = useQuery(
    () => (status.data?.team && status.data.canManage ? callFor(accountOfStatus(status.data), 'access.catalog') : Promise.resolve(null)),
    catalogQueryKey(status.data),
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
  // Compte lu par le parent : les onglets d'administration y épinglent leurs lectures (course des onglets, voir `adminTabRefresh`).
  const account = status.data ? accountOfStatus(status.data) : undefined;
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
            {active === 'accounts' && <AccountsTab account={account} />}
            {active === 'roles' && <ErrorBanner error={catalog.error} />}
            {active === 'roles' && catalog.data && <RolesTab catalog={catalog.data} account={account} />}
            {active === 'assignments' && <AssignmentsTab account={account} />}
            {active === 'preview' && <PreviewTab account={account} />}
          </div>
        </>
      )}
    </div>
  );
}
