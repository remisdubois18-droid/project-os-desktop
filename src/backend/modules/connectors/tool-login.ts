/**
 * Connexion d'un outil par sa propre page, dans le navigateur (D-585 ; CF-FINALISATION E7-2 ; GLPI 11), sur le circuit commun
 * de `login-keeper.ts`. Les chemins, les droits demandés et l'adresse de retour sont dans le bloc `oauth` du descripteur.
 *
 * - Identifiant du client : non secret, rangé avec la connexion (`remote.username`). Secret du client : au coffre, sous la clé
 *   de la connexion, lié à l'adresse et à l'identifiant comme tout secret. Il part dans le corps de la demande de jetons.
 * - Jetons : au coffre, liés à l'adresse complète de l'outil et au client. Changer l'une ou l'autre demande de se reconnecter.
 * - Déconnecter efface les jetons de ce poste ; GLPI n'offre pas d'adresse pour les annuler chez lui.
 */
import type { RemoteConfig } from '../../../core/contracts/api/connectors';
import type { ToolLoginSummary } from '../../../core/contracts/api/connectors-login';
import { PosError } from '../../../core/contracts/errors';
import { accessUrl, type RestSourceDescriptor } from '../../../core/connectors/descriptor';
import { originOf } from '../../../core/providers/endpoint';
import { LoginKeeper } from './login-keeper';
import type { OAuthProvider, OAuthTokens } from './oauth';

export interface ToolTarget {
  id: string;
  remote: RemoteConfig;
  oauth: NonNullable<RestSourceDescriptor['oauth']>;
  /** Secret du client lu au coffre ; `null` : à saisir. */
  clientSecret: string | null;
}

export class ToolLogins extends LoginKeeper<ToolTarget> {
  protected readonly notConnected = 'Cette connexion n’est pas reliée à l’outil : « Se connecter à l’outil » dans « Accès à l’outil ». Rien n’est lu ni écrit.';
  protected tokenKey = (id: string) => `connectors/tool-${id}`;
  protected accountName = () => '';

  protected provider(t: ToolTarget): OAuthProvider {
    if (!t.clientSecret) throw new PosError('VALIDATION', 'Enregistrez d’abord le secret du client donné par l’administrateur de l’outil. Rien n’est ouvert.');
    return {
      id: 'outil',
      authorizationEndpoint: accessUrl(t.remote.url, t.oauth.authorizePath),
      tokenEndpoint: accessUrl(t.remote.url, t.oauth.tokenPath),
      clientId: t.remote.username ?? '',
      scopes: t.oauth.scopes,
      redirect: { host: '127.0.0.1', path: t.oauth.redirectPath },
      responseMode: null,
      extraTokenParams: { client_secret: t.clientSecret },
      refreshSendsScope: false,
    };
  }

  protected binding(t: ToolTarget) {
    return { apiOrigin: t.remote.url.trim().replace(/\/+$/, ''), tokenOrigin: originOf(t.remote.url) ?? '', clientId: t.remote.username ?? '' };
  }

  protected missingRight(t: ToolTarget, tokens: OAuthTokens): string | null {
    return tokens.scopesReturned && t.oauth.scopes.some((x) => !tokens.scopes.includes(x)) ? 'L’outil n’a pas accordé le droit de lire par son API : demandez à son administrateur de l’ajouter au client.' : null;
  }

  summary(t: ToolTarget): ToolLoginSummary {
    return { state: this.stateOf(t), pending: this.pendingOf(t.id), lastError: this.lastError.get(t.id) ?? null, redirectUri: `http://127.0.0.1${t.oauth.redirectPath}` };
  }
}
