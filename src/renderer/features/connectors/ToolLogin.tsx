/**
 * Connexion d'un outil par sa propre page (D-585, GLPI 11) : état et gestes, sous le secret du client. Le mot de passe se tape
 * chez l'outil, jamais dans Project OS ; aucun jeton n'arrive à l'écran.
 */
import type { ConnectorSummary } from '../../../core/contracts/api/connectors';
import type { ToolLoginSummary } from '../../../core/contracts/api/connectors-login';
import { call } from '../../api/client';
import { Button, ErrorBanner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { LoginBadge, PendingLoginNote, usePendingRefresh } from './mail/MailLogin';

export function ToolLogin({ connection, login, onChanged }: { connection: ConnectorSummary; login: ToolLoginSummary; onChanged: () => void }) {
  const { busy, error, run } = useRunner();
  usePendingRefresh(login.state, onChanged);
  const act = (method: 'connectors.toolConnect' | 'connectors.toolDisconnect') =>
    run(async () => {
      await call(method, { id: connection.id });
      onChanged();
    });
  return (
    <div data-tool-login={login.state}>
      <p>
        <LoginBadge state={login.state} /> {login.state !== 'connected' && <>Adresse de retour à déclarer dans l’outil : <code>{login.redirectUri}</code></>}
      </p>
      {login.lastError && login.state !== 'connected' && (
        <p role="status" className="small">
          Dernière connexion non aboutie : {login.lastError}
        </p>
      )}
      {login.pending && <PendingLoginNote pending={login.pending} where="la page de l’outil" />}
      <div className="connectors-actions">
        {login.state !== 'connected' && (
          <Button size="sm" disabled={busy || !connection.hasSecret} onClick={() => void act('connectors.toolConnect')}>
            {login.state === 'pending' ? 'Recommencer la connexion' : 'Se connecter à l’outil'}
          </Button>
        )}
        {(login.state === 'connected' || login.state === 'pending') && (
          <Button size="sm" disabled={busy} onClick={() => void act('connectors.toolDisconnect')}>
            {login.state === 'pending' ? 'Annuler la connexion' : 'Se déconnecter'}
          </Button>
        )}
        {!connection.hasSecret && <span className="hint">Enregistrez d’abord le secret du client.</span>}
      </div>
      <ErrorBanner error={error} />
    </div>
  );
}
