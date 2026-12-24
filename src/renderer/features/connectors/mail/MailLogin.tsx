/**
 * Connexion d'une messagerie de projet par un compte Google ou Microsoft (D-588) : champs de la création, puis état et gestes
 * sur la carte du compte. Le mot de passe n'est jamais saisi dans Project OS ; aucun jeton n'arrive à l'écran.
 */
import { useEffect, useId, useState } from 'react';
import { MAIL_LOGIN_LABELS, type MailLoginProvider } from '../../../../core/connectors/mail/login';
import type { MailAccount } from '../../../../core/contracts/api/connectors';
import type { LoginState, PendingLogin } from '../../../../core/contracts/api/connectors-login';
import { call } from '../../../api/client';
import { Badge, Button, ErrorBanner, FormField, formatDateTime } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';

export interface LoginChoice {
  /** `null` : mot de passe. */
  provider: MailLoginProvider | null;
  clientId: string;
  tenant: string;
}
export const NO_LOGIN: LoginChoice = { provider: null, clientId: '', tenant: '' };
export const loginReady = (l: LoginChoice) => l.provider === null || (l.clientId.trim() !== '' && (l.provider === 'google' || l.tenant.trim() !== ''));

export function LoginFields({ value, onChange }: { value: LoginChoice; onChange: (v: LoginChoice) => void }) {
  const uid = useId();
  return (
    <div className="connectors-grid">
      <FormField label="Se connecter avec" htmlFor={`${uid}-w`}>
        <select id={`${uid}-w`} value={value.provider ?? ''} onChange={(e) => onChange({ ...value, provider: (e.target.value || null) as MailLoginProvider | null })}>
          <option value="">Un mot de passe</option>
          <option value="microsoft">Un compte Microsoft</option>
          <option value="google">Un compte Google</option>
        </select>
      </FormField>
      {value.provider && (
        <FormField label="Identifiant d’application" htmlFor={`${uid}-c`} hint={`Donné par votre service informatique, qui déclare Project OS chez ${MAIL_LOGIN_LABELS[value.provider]}.`}>
          <input id={`${uid}-c`} value={value.clientId} onChange={(e) => onChange({ ...value, clientId: e.target.value })} autoComplete="off" />
        </FormField>
      )}
      {value.provider === 'microsoft' && (
        <FormField label="Annuaire Microsoft" htmlFor={`${uid}-t`} hint="Identifiant ou domaine de votre organisation chez Microsoft.">
          <input id={`${uid}-t`} value={value.tenant} onChange={(e) => onChange({ ...value, tenant: e.target.value })} autoComplete="off" />
        </FormField>
      )}
    </div>
  );
}

const STATES: Record<LoginState, { label: string; tone: string }> = {
  disconnected: { label: 'Non connecté', tone: 'warning' },
  pending: { label: 'Connexion en cours', tone: 'info' },
  connected: { label: 'Connecté', tone: 'success' },
  locked: { label: 'Coffre verrouillé', tone: 'warning' },
};

export function LoginBadge({ state }: { state: LoginState }) {
  return <Badge tone={STATES[state].tone}>{STATES[state].label}</Badge>;
}

/** Connexion en cours : l'état est relu jusqu'au retour du navigateur (ou l'échéance). */
export function usePendingRefresh(state: LoginState, onChanged: () => void) {
  useEffect(() => {
    if (state !== 'pending') return undefined;
    const timer = window.setInterval(onChanged, 1500);
    return () => window.clearInterval(timer);
  }, [state, onChanged]);
}

export function PendingLoginNote({ pending, where }: { pending: PendingLogin; where: string }) {
  return (
    <div aria-label="Connexion en cours">
      <p className="small">
        {pending.opened ? `Votre navigateur est ouvert sur ${where}. Terminez-y la connexion.` : 'Copiez cette adresse dans votre navigateur et terminez-y la connexion.'} Valable jusqu’à {formatDateTime(pending.expiresAt)}.
      </p>
      <textarea readOnly rows={3} value={pending.authorizationUrl} aria-label="Adresse de connexion à ouvrir dans le navigateur" onFocus={(e) => e.currentTarget.select()} />
    </div>
  );
}

export function LoginPanel({ account, onChanged }: { account: MailAccount; onChanged: () => void }) {
  const uid = useId();
  const [appSecret, setAppSecret] = useState('');
  const { busy, error, run } = useRunner();
  const login = account.login!;
  const name = MAIL_LOGIN_LABELS[login.provider];
  usePendingRefresh(login.state, onChanged);
  const connect = () =>
    run(async () => {
      await call('connectors.mailConnect', { id: account.id, ...(appSecret.trim() ? { appSecret: appSecret.trim() } : {}) });
      setAppSecret('');
      onChanged();
    });
  const disconnect = () =>
    run(async () => {
      await call('connectors.mailDisconnect', { id: account.id });
      onChanged();
    });
  return (
    <div data-mail-login={login.state}>
      {login.lastError && login.state !== 'connected' && (
        <p role="status" className="small">
          Dernière connexion non aboutie : {login.lastError}
        </p>
      )}
      {login.pending && <PendingLoginNote pending={login.pending} where={`la page de ${name}`} />}
      {login.provider === 'google' && login.state === 'disconnected' && (
        <FormField label="Secret d’application (facultatif)" htmlFor={`${uid}-s`} hint="Seulement si Google en a donné un. Il reste dans le coffre du poste.">
          <input id={`${uid}-s`} type="password" value={appSecret} onChange={(e) => setAppSecret(e.target.value)} autoComplete="off" />
        </FormField>
      )}
      <div className="connectors-actions">
        {login.state !== 'connected' && (
          <Button variant="primary" disabled={busy} onClick={() => void connect()}>
            {login.state === 'pending' ? 'Recommencer la connexion' : `Se connecter avec ${name}`}
          </Button>
        )}
        {(login.state === 'connected' || login.state === 'pending') && (
          <Button disabled={busy} onClick={() => void disconnect()}>
            {login.state === 'pending' ? 'Annuler la connexion' : 'Se déconnecter'}
          </Button>
        )}
      </div>
      <ErrorBanner error={error} />
    </div>
  );
}
