/**
 * Section « Google Agenda et Drive » de la page « Connecteurs » (D-587) : comptes de ce poste, ce que l'administrateur Google
 * doit déclarer, connexion, relevé d'un agenda proposé à un projet, documents Drive. Aucun jeton ne passe par cet écran.
 */
import { useEffect, useId, useState } from 'react';
import { GOOGLE_SCOPE_CLASS_LABELS, googleRequirements, type GoogleAgendaUse, type GoogleDriveUse, type GoogleUses } from '../../../../core/connectors/google/config';
import type { ConnectorRemoteTest } from '../../../../core/contracts/api/connectors';
import type { GoogleAccount, GoogleCalendar } from '../../../../core/contracts/api/connectors-google';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { exceptProjectContent } from '../../../api/refresh';
import { Badge, Button, ErrorBanner, FormField, formatDateTime } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { AccountRemoval } from '../AccountRemoval';
import { AccountHead, TestResult } from '../AccountSection';
import { AgendaReading } from '../AgendaReading';
import { M365_STATE_LABELS, M365_STATE_TONES } from '../microsoft/shared';
import { StorageDocuments } from '../storage/StorageDocuments';

const AGENDA_CHOICES: readonly { value: GoogleAgendaUse; label: string }[] = [
  { value: 'none', label: 'Ne pas utiliser l’agenda' },
  { value: 'read', label: 'Lire mon agenda' },
  { value: 'write', label: 'Lire mon agenda et y écrire' },
];
const DRIVE_CHOICES: readonly { value: GoogleDriveUse; label: string }[] = [
  { value: 'none', label: 'Ne pas utiliser Drive' },
  { value: 'own', label: 'Seulement les fichiers que Project OS y dépose' },
  { value: 'all', label: 'Tout mon Drive et mes Drive partagés' },
];

/** Ce que l'administrateur Google déclare pour les usages choisis. */
function Requirements({ uses }: { uses: GoogleUses }) {
  const r = googleRequirements(uses);
  return (
    <details data-google-requirements>
      <summary>À demander à l’administrateur Google de votre organisation</summary>
      <ul className="connectors-messages small">
        {r.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
        <li>
          Autorisations demandées :
          <ul>
            {r.permissions.map((p) => (
              <li key={p.scope}>
                <code>{p.scope}</code> : {p.purpose} ({GOOGLE_SCOPE_CLASS_LABELS[p.level]})
              </li>
            ))}
          </ul>
        </li>
      </ul>
    </details>
  );
}

function Choices<T extends string>({ legend, choices, value, onChange }: { legend: string; choices: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const uid = useId();
  return (
    <fieldset className="connectors-fieldset">
      <legend>{legend}</legend>
      <div className="connectors-radios">
        {choices.map((c) => (
          <label key={c.value}>
            <input type="radio" name={uid} checked={value === c.value} onChange={() => onChange(c.value)} /> {c.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function NewAccount({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const uid = useId();
  const [label, setLabel] = useState('');
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [agenda, setAgenda] = useState<GoogleAgendaUse>('read');
  const [drive, setDrive] = useState<GoogleDriveUse>('own');
  const { busy, error, run } = useRunner();
  const uses = { agenda, drive };
  const submit = () =>
    run(async () => {
      await call('connectors.googleCreate', { label: label.trim(), clientId: clientId.trim(), uses, ...(clientSecret.trim() ? { clientSecret: clientSecret.trim() } : {}) });
      onDone();
    });
  return (
    <section className="connectors-card" aria-labelledby={`${uid}-t`}>
      <h3 id={`${uid}-t`}>Nouveau compte Google</h3>
      <FormField label="Nom du compte" htmlFor={`${uid}-label`} required>
        <input id={`${uid}-label`} value={label} onChange={(e) => setLabel(e.target.value)} />
      </FormField>
      <FormField label="Identifiant d’application" htmlFor={`${uid}-client`} required hint="Donné par l’administrateur Google de votre organisation. Project OS n’en fournit aucun.">
        <input id={`${uid}-client`} value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="….apps.googleusercontent.com" />
      </FormField>
      <FormField label="Code secret de l’application" htmlFor={`${uid}-secret`} hint="Remis avec l’identifiant. Il reste dans le coffre de ce poste.">
        <input id={`${uid}-secret`} type="password" value={clientSecret} autoComplete="off" onChange={(e) => setClientSecret(e.target.value)} />
      </FormField>
      <Choices legend="Google Agenda" choices={AGENDA_CHOICES} value={agenda} onChange={setAgenda} />
      {agenda === 'write' && <p className="hint">L’écriture sert seulement à l’agenda dans les deux sens, après votre accord.</p>}
      <Choices legend="Google Drive" choices={DRIVE_CHOICES} value={drive} onChange={setDrive} />
      {drive === 'all' && <p className="hint">Google classe cet accès comme restreint : votre administrateur devra sans doute l’approuver.</p>}
      <Requirements uses={uses} />
      <ErrorBanner error={error} />
      <div className="connectors-actions">
        <Button variant="primary" disabled={busy || !label.trim() || !clientId.trim() || (agenda === 'none' && drive === 'none')} onClick={() => void submit()}>
          Créer le compte
        </Button>
        <Button disabled={busy} onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </section>
  );
}

function Agenda({ account }: { account: GoogleAccount }) {
  const uid = useId();
  const [calendars, setCalendars] = useState<GoogleCalendar[] | null>(null);
  const [chosen, setChosen] = useState('');
  const { busy, error, run } = useRunner();
  const calendarId = chosen || calendars?.[0]?.id || '';
  return (
    <div className="connectors-part">
      <h4>Google Agenda</h4>
      <div className="connectors-actions">
        <Button size="sm" disabled={busy} onClick={() => void run(async () => setCalendars(await call('connectors.googleCalendars', { id: account.id })))}>
          Voir mes agendas
        </Button>
      </div>
      <ErrorBanner error={error} />
      {calendars?.length === 0 && <p className="small">Google n’a rendu aucun agenda pour ce compte.</p>}
      {calendars && calendarId && (
        <>
          <FormField label="Agenda" htmlFor={`${uid}-calendar`}>
            <select id={`${uid}-calendar`} value={calendarId} onChange={(e) => setChosen(e.target.value)}>
              {calendars.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </FormField>
          <AgendaReading key={calendarId} service="Google Agenda" mark="google" accountId={account.id} read={(p) => call('connectors.googleAgenda', { id: account.id, calendarId, ...p })} />
        </>
      )}
    </div>
  );
}

function ClientSecret({ account, onChange }: { account: GoogleAccount; onChange: () => void }) {
  const uid = useId();
  const [value, setValue] = useState('');
  const { busy, error, run } = useRunner();
  return (
    <details>
      <summary>{account.hasClientSecret ? 'Remplacer le code secret de l’application' : 'Ajouter le code secret de l’application'}</summary>
      <div className="connectors-entry">
        <FormField label="Code secret de l’application" htmlFor={`${uid}-secret`}>
          <input id={`${uid}-secret`} type="password" value={value} autoComplete="off" onChange={(e) => setValue(e.target.value)} />
        </FormField>
        <Button disabled={busy || !value.trim()} onClick={() => void run(async () => { await call('connectors.googleSetSecret', { id: account.id, clientSecret: value.trim() }); setValue(''); onChange(); })}>
          Enregistrer le code
        </Button>
      </div>
      <ErrorBanner error={error} />
    </details>
  );
}

function AccountCard({ account, onChange, onNotice }: { account: GoogleAccount; onChange: () => void; onNotice: (text: string | null) => void }) {
  const [test, setTest] = useState<ConnectorRemoteTest | null>(null);
  const [removing, setRemoving] = useState(false);
  const { busy, error, run } = useRunner();
  const { pending } = account;
  const connected = account.mine && account.state === 'connected';
  // Connexion en cours : l'état est relu jusqu'au retour du navigateur (ou l'échéance).
  useEffect(() => {
    if (account.state !== 'pending') return undefined;
    const timer = window.setInterval(onChange, 1500);
    return () => window.clearInterval(timer);
  }, [account.state, onChange]);
  const disconnect = () =>
    run(async () => {
      const done = await call('connectors.googleDisconnect', { id: account.id });
      setTest(null);
      onNotice(done.revoked === false ? 'Compte déconnecté de ce poste. Google n’a pas confirmé l’annulation : retirez aussi Project OS dans vos réglages Google.' : done.revoked ? 'Compte déconnecté, et accès annulé chez Google.' : null);
      onChange();
    });
  const rare = [
    ...(account.state !== 'disconnected' && account.state !== 'pending' ? [{ label: 'Déconnecter', onSelect: () => void disconnect() }] : []),
    { label: 'Retirer le compte…', onSelect: () => setRemoving(true) },
  ];
  return (
    <li className="connectors-account" data-google-account={account.label}>
      <AccountHead name={account.label} state={<Badge tone={M365_STATE_TONES[account.state]}>{M365_STATE_LABELS[account.state]}</Badge>} busy={busy} rare={rare}>
        {account.mine && (account.state !== 'connected' || account.missing.length > 0) && (
          <Button size="sm" disabled={busy} onClick={() => void run(async () => { onNotice(null); await call('connectors.googleConnect', { id: account.id }); onChange(); })}>
            {account.state === 'pending' ? 'Recommencer la connexion' : 'Se connecter'}
          </Button>
        )}
        {account.state === 'pending' && (
          <Button size="sm" disabled={busy} onClick={() => void disconnect()}>
            Annuler la connexion
          </Button>
        )}
        {connected && (
          <Button size="sm" disabled={busy} onClick={() => void run(async () => setTest(await call('connectors.googleTest', { id: account.id })))}>
            Tester
          </Button>
        )}
      </AccountHead>
      <p className="small">{account.username ?? 'Aucun compte connecté pour l’instant.'}</p>
      {account.state === 'locked' && <p role="status">Déverrouillez le coffre de ce poste pour utiliser ce compte.</p>}
      {account.state === 'reconnect' && <p role="status">La connexion n’est plus valable : reconnectez le compte. Rien n’est lu ni envoyé d’ici là.</p>}
      {account.missing.length > 0 && <p role="status">Vous n’avez pas accordé à Google : {account.missing.join(' ; ')}. Reconnectez le compte et cochez ces cases.</p>}
      {account.lastError && (
        <p role="alert" className="small">
          Dernière connexion non aboutie : {account.lastError}
        </p>
      )}
      {pending && (
        <div aria-label="Connexion en cours" className="connectors-pending" data-google-pending>
          <p className="small">
            {pending.opened ? 'Votre navigateur est ouvert sur la page de Google. Terminez-y la connexion.' : 'Copiez l’adresse ci-dessous dans votre navigateur, puis terminez-y la connexion.'} Valable jusqu’à {formatDateTime(pending.expiresAt)}.
          </p>
          <textarea readOnly rows={4} value={pending.authorizationUrl} aria-label="Adresse de connexion à ouvrir dans le navigateur" onFocus={(e) => e.currentTarget.select()} />
          <p className="small muted">Votre mot de passe Google n’est jamais saisi dans Project OS.</p>
        </div>
      )}
      {!account.mine && <p role="status">Ce compte a été relié sous un autre profil ({account.createdBy}). Retirez-le, puis reliez-le à nouveau.</p>}
      {removing && (
        <AccountRemoval
          account={account}
          also={[...(account.uses.agenda === 'none' ? [] : ['le relevé de vos agendas']), ...(account.uses.drive === 'none' ? [] : ['les documents Google Drive'])]}
          remove={() => call('connectors.googleArchive', { id: account.id, rev: account.rev })}
          onClose={() => setRemoving(false)}
          onDone={() => {
            setRemoving(false);
            onChange();
          }}
        />
      )}
      {account.mine && <ClientSecret account={account} onChange={onChange} />}
      {test && <TestResult test={test} />}
      <ErrorBanner error={error} />
      {connected && account.uses.agenda !== 'none' && <Agenda account={account} />}
      {connected && account.uses.drive !== 'none' && (
        <StorageDocuments
          source={{ kind: 'google', id: account.id }}
          title="Documents Google Drive"
          hint={account.uses.drive === 'own' ? 'Project OS voit seulement les fichiers qu’il a déposés. Un dépôt va dans « Mon Drive » et ne remplace jamais un fichier.' : 'Un dépôt ne remplace jamais un fichier existant.'}
        />
      )}
    </li>
  );
}

export function GooglePanel({ creating, onCreatingChange }: { creating: boolean; onCreatingChange: (creating: boolean) => void }) {
  const accounts = useQuery(() => call('connectors.googleAccounts'), [], exceptProjectContent);
  const [notice, setNotice] = useState<string | null>(null);
  if (!creating && !accounts.error && (accounts.data ?? []).length === 0) return null;
  return (
    <section className="connectors-region" aria-label="Google Agenda et Drive" data-google-panel>
      <h2>Google Agenda et Drive</h2>
      <p className="hint">Proposez des réunions à un projet, déposez un document ou reprenez un fichier. Rien ne part sans votre accord.</p>
      <ErrorBanner error={accounts.error} />
      {notice && (
        <p role="status" className="small">
          {notice}
        </p>
      )}
      {creating && <NewAccount onDone={() => { onCreatingChange(false); accounts.reload(); }} onCancel={() => onCreatingChange(false)} />}
      <ul className="connectors-accounts">
        {(accounts.data ?? []).map((a) => (
          <AccountCard key={a.id} account={a} onChange={accounts.reload} onNotice={setNotice} />
        ))}
      </ul>
    </section>
  );
}
