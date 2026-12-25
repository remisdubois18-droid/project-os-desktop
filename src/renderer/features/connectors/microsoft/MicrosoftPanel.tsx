/**
 * Section « Outlook et Microsoft 365 » de la page « Connecteurs » (chantier CONN-M365 ; UC-39) : comptes de ce poste,
 * liste de ce que le service informatique doit déclarer, connexion (adresse d'autorisation **montrée avant** d'être
 * ouverte, à copier si le navigateur n'a pas pu être ouvert), test, déconnexion, et relevé de l'agenda d'une période
 * proposé comme réunions d'un projet — rien n'entre dans le projet sans l'accord de la personne. Relevé : événements
 * privés, personnels ou confidentiels écartés par défaut (et dits) ; date et heure montrées ; **aucune ligne retenue
 * d'office**, la personne coche celles qui concernent le projet, puis accepte (relance 1, constat I1).
 *
 * Aucun jeton ne passe par cet écran : l'API n'en rend jamais.
 */
import { MoreHelp } from '../../../components/MoreHelp';
import { useEffect, useId, useState } from 'react';
import type { ConnectorRemoteTest, M365Account } from '../../../../core/contracts/api/connectors';
import { m365Requirements } from '../../../../core/connectors/microsoft/config';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { exceptProjectContent } from '../../../api/refresh';
import { Badge, Button, ErrorBanner, FormField, formatDateTime } from '../../../components/ui';
import { AccountRemoval } from '../AccountRemoval';
import { AccountHead, TestResult } from '../AccountSection';
import { AgendaReading } from '../AgendaReading';
import { MicrosoftDocuments } from './MicrosoftDocuments';
import { MicrosoftPlanner } from './MicrosoftPlanner';
import { M365_STATE_LABELS, M365_STATE_TONES } from './shared';
import { useRunner } from '../../../components/use-runner';

/** Ce que le service informatique déclare dans Microsoft Entra pour les usages cochés. */
export function Requirements({ uses }: { uses: { invitation: boolean; mail: boolean; files?: boolean; planner?: boolean; agenda?: boolean } }) {
  const r = m365Requirements(uses);
  return (
    <div className="small" aria-label="À déclarer par le service informatique" data-m365-requirements>
      <p>
        <strong>À faire déclarer par le service informatique de l’organisation</strong> (Microsoft Entra, inscription d’une application) :
      </p>
      <ul className="connectors-messages">
        <li>Plateforme : {r.platform}</li>
        <li>
          Adresse de retour (URI de redirection) : <code>{r.redirectUri}</code>
        </li>
        <li>Comptes pris en charge : {r.accountTypes}</li>
        <li>
          Permissions déléguées de Microsoft Graph :
          <ul>
            {r.permissions.map((p) => (
              <li key={p.scope}>
                <code>{p.scope}</code> — {p.purpose}
              </li>
            ))}
          </ul>
        </li>
        <li>À communiquer en retour : {r.toProvide.join(' ; ')}</li>
      </ul>
      {r.notes.map((n) => (
        <p key={n} className="muted">
          {n}
        </p>
      ))}
    </div>
  );
}

function NewAccount({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const uid = useId();
  const [label, setLabel] = useState('');
  const [clientId, setClientId] = useState('');
  const [tenant, setTenant] = useState('');
  const [invitation, setInvitation] = useState(true);
  const [mail, setMail] = useState(true);
  const [files, setFiles] = useState(false);
  const [planner, setPlanner] = useState(false);
  const [agenda, setAgenda] = useState(false);
  const [authority, setAuthority] = useState('');
  const [graph, setGraph] = useState('');
  const { busy, error, run } = useRunner();
  const submit = () =>
    run(async () => {
      await call('connectors.m365Create', {
        label: label.trim(),
        clientId: clientId.trim(),
        tenant: tenant.trim(),
        uses: { invitation, mail, files, planner, agenda },
        ...(authority.trim() ? { authority: authority.trim() } : {}),
        ...(graph.trim() ? { graph: graph.trim() } : {}),
      });
      onDone();
    });
  return (
    <section className="connectors-card" aria-labelledby={`${uid}-t`}>
      <h3 id={`${uid}-t`}>Nouveau compte Microsoft 365</h3>
      <FormField label="Nom du compte" htmlFor={`${uid}-label`} required>
        <input id={`${uid}-label`} value={label} onChange={(e) => setLabel(e.target.value)} />
      </FormField>
      <FormField label="Identifiant d’application (client)" htmlFor={`${uid}-client`} required hint="Communiqué par le service informatique. Project OS n’en fournit aucun.">
        <input id={`${uid}-client`} value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="00000000-0000-0000-0000-000000000000" />
      </FormField>
      <FormField label="Annuaire (locataire)" htmlFor={`${uid}-tenant`} required hint="Identifiant ou nom de domaine de l’annuaire de l’organisation.">
        <input id={`${uid}-tenant`} value={tenant} onChange={(e) => setTenant(e.target.value)} />
      </FormField>
      <p className="hint">La lecture de l’agenda est toujours demandée. Cochez seulement ce dont vous avez besoin : chaque usage ajoute une permission.</p>
      <label className="connectors-check">
        <input type="checkbox" checked={invitation} onChange={(e) => setInvitation(e.target.checked)} /> Inviter à une réunion par Outlook
      </label>
      <label className="connectors-check">
        <input type="checkbox" checked={mail} onChange={(e) => setMail(e.target.checked)} /> Envoyer un courriel depuis mon compte
      </label>
      <label className="connectors-check">
        <input type="checkbox" checked={files} onChange={(e) => setFiles(e.target.checked)} /> Documents OneDrive et SharePoint (déposer un document du projet, reprendre un fichier)
      </label>
      <label className="connectors-check">
        <input type="checkbox" checked={planner} onChange={(e) => setPlanner(e.target.checked)} /> Tâches Planner (les proposer comme actions d’un projet)
      </label>
      <label className="connectors-check">
        <input type="checkbox" checked={agenda} onChange={(e) => setAgenda(e.target.checked)} /> Agenda dans les deux sens (échanger les dates d’un projet avec un agenda)
      </label>
      <details>
        <summary>Adresses (nuage national ou souverain)</summary>
        <FormField label="Adresse de connexion" htmlFor={`${uid}-authority`} hint="Vide : https://login.microsoftonline.com">
          <input id={`${uid}-authority`} value={authority} onChange={(e) => setAuthority(e.target.value)} />
        </FormField>
        <FormField label="Adresse de Microsoft Graph" htmlFor={`${uid}-graph`} hint="Vide : https://graph.microsoft.com">
          <input id={`${uid}-graph`} value={graph} onChange={(e) => setGraph(e.target.value)} />
        </FormField>
      </details>
      <Requirements uses={{ invitation, mail, files, planner, agenda }} />
      <ErrorBanner error={error} />
      <div className="connectors-actions">
        <Button variant="primary" disabled={busy || !label.trim() || !clientId.trim() || !tenant.trim()} onClick={() => void submit()}>
          Créer le compte
        </Button>
        <Button disabled={busy} onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </section>
  );
}

/** Usages d'un compte, tels que nommés quand on le retire. */
const USES = [
  ['invitation', 'les invitations par Outlook'],
  ['mail', 'les courriels envoyés depuis votre compte'],
  ['files', 'les documents OneDrive et SharePoint'],
  ['planner', 'les tâches Planner'],
] as const;

function AccountCard({ account, onChange }: { account: M365Account; onChange: () => void }) {
  const [test, setTest] = useState<ConnectorRemoteTest | null>(null);
  const [removing, setRemoving] = useState(false);
  const { busy, error, run } = useRunner();
  const pending = account.pending;
  // Connexion en cours : l'état est relu jusqu'au retour du navigateur (ou l'échéance).
  useEffect(() => {
    if (account.state !== 'pending') return undefined;
    const timer = window.setInterval(onChange, 1500);
    return () => window.clearInterval(timer);
  }, [account.state, onChange]);
  const disconnect = () => void run(async () => { await call('connectors.m365Disconnect', { id: account.id }); setTest(null); onChange(); });
  const rare = [
    ...(account.state !== 'disconnected' && account.state !== 'pending' ? [{ label: 'Déconnecter', onSelect: disconnect }] : []),
    { label: 'Retirer le compte…', onSelect: () => setRemoving(true) },
  ];
  return (
    <li className="connectors-account" data-m365-account={account.label}>
      <AccountHead name={account.label} state={<Badge tone={M365_STATE_TONES[account.state]}>{M365_STATE_LABELS[account.state]}</Badge>} busy={busy} rare={rare}>
        {account.mine && account.state !== 'connected' && (
          <Button size="sm" disabled={busy} onClick={() => void run(async () => { await call('connectors.m365Connect', { id: account.id }); onChange(); })}>
            {account.state === 'pending' ? 'Recommencer la connexion' : 'Se connecter'}
          </Button>
        )}
        {account.state === 'pending' && (
          <Button size="sm" disabled={busy} onClick={disconnect}>
            Annuler la connexion
          </Button>
        )}
        {account.mine && account.state === 'connected' && (
          <Button size="sm" disabled={busy} onClick={() => void run(async () => setTest(await call('connectors.m365Test', { id: account.id })))}>
            Tester
          </Button>
        )}
      </AccountHead>
      <MoreHelp lead={account.username ? `${account.displayName ? `${account.displayName} — ` : ''}${account.username}` : 'Aucun compte connecté pour l’instant.'}>
        <p>
          Application {account.clientId}, annuaire {account.tenant}. Créé le {formatDateTime(account.createdAt)} par {account.createdBy}.
        </p>
        <p>Permissions demandées : {account.scopes.join(', ')}.</p>
        <p>Déconnecter efface les jetons de ce poste. Pour retirer aussi l’autorisation donnée à l’application, adressez-vous au service informatique ou à la page de votre compte Microsoft.</p>
      </MoreHelp>
      {account.state === 'locked' && <p role="status">Le coffre des secrets de ce poste est verrouillé : déverrouillez-le pour utiliser ce compte.</p>}
      {account.state === 'reconnect' && <p role="status">La connexion n’est plus valable sur ce poste : reconnectez le compte. Rien n’est lu ni envoyé d’ici là.</p>}
      {account.lastError && (
        <p role="alert" className="small">
          Dernière connexion non aboutie : {account.lastError}
        </p>
      )}
      {pending && (
        <div aria-label="Connexion en cours" className="connectors-pending" data-m365-pending>
          <p className="small">
            {pending.opened
              ? 'Votre navigateur a été ouvert sur la page de connexion de Microsoft. Terminez-y la connexion : cette page se met à jour toute seule.'
              : 'Ouvrez l’adresse ci-dessous dans votre navigateur (copiez-la), terminez-y la connexion, puis revenez ici.'}{' '}
            Vérifiez qu’elle commence bien par <code>{account.authority}</code>. Valable jusqu’à {formatDateTime(pending.expiresAt)}.
          </p>
          <textarea readOnly rows={4} value={pending.authorizationUrl} aria-label="Adresse de connexion à ouvrir dans le navigateur" onFocus={(e) => e.currentTarget.select()} />
          <p className="small muted">Le retour se fait sur ce poste seulement ({pending.redirectUri}). Votre mot de passe n’est jamais saisi dans Project OS.</p>
        </div>
      )}
      {!account.mine && <p role="status">Ce compte a été relié sous un autre profil ({account.createdBy}). Pour vous en servir, retirez-le, puis reliez-le à nouveau.</p>}
      {removing && (
        <AccountRemoval
          account={account}
          also={['le relevé de votre agenda', ...USES.filter(([key]) => account.uses[key]).map(([, label]) => label)]}
          remove={() => call('connectors.m365Archive', { id: account.id, rev: account.rev })}
          onClose={() => setRemoving(false)}
          onDone={() => {
            setRemoving(false);
            onChange();
          }}
        />
      )}
      {test && <TestResult test={test} mark="m365" />}
      <ErrorBanner error={error} />
      {account.mine && account.state === 'connected' && <AgendaReading service="Outlook" mark="m365" accountId={account.id} read={(p) => call('connectors.m365Agenda', { id: account.id, ...p })} />}
      {account.mine && account.state === 'connected' && account.uses.files && <MicrosoftDocuments account={account} />}
      {account.mine && account.state === 'connected' && account.uses.planner && <MicrosoftPlanner account={account} />}
    </li>
  );
}

/**
 * Audit de simplicité (S4, D-450) : le compte se crée depuis « Nouvelle connexion », en tête de la page (genre
 * « Compte Microsoft 365 ») ; la région ne s'affiche que s'il existe un compte ou pendant la création.
 */
export function MicrosoftPanel({ creating, onCreatingChange }: { creating: boolean; onCreatingChange: (creating: boolean) => void }) {
  const accounts = useQuery(() => call('connectors.m365Accounts'), [], exceptProjectContent);
  if (!creating && !accounts.error && (accounts.data ?? []).length === 0) return null;
  return (
    <section className="connectors-region" aria-label="Outlook et Microsoft 365" data-m365-panel>
      <h2>Outlook et Microsoft 365</h2>
      <MoreHelp lead="Agenda, Teams, courriel, OneDrive et Planner, toujours après un aperçu et votre accord.">
        <p>
          Lire votre agenda Outlook pour proposer des réunions à un projet, inviter à une réunion (Teams compris) et envoyer un courriel depuis votre compte, déposer un document dans OneDrive ou SharePoint, reprendre des tâches Planner — toujours après un aperçu exact et votre accord. Les jetons de connexion restent dans le coffre de ce poste ; ce compte n’est pas partagé avec l’équipe.
        </p>
      </MoreHelp>
      {creating && <p className="hint">Il faut un identifiant d’application déclaré par le service informatique de votre organisation.</p>}
      <ErrorBanner error={accounts.error} />
      {creating && <NewAccount onDone={() => { onCreatingChange(false); accounts.reload(); }} onCancel={() => onCreatingChange(false)} />}
      <ul className="connectors-accounts">
        {(accounts.data ?? []).map((a) => (
          <AccountCard key={a.id} account={a} onChange={accounts.reload} />
        ))}
      </ul>
    </section>
  );
}
