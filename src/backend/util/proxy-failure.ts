/** Échecs du passage par le proxy (D-652, D-749) : rien n'est parti vers le serveur. */
export type ProxyCode =
  | 'POS_PROXY_AUTH'
  | 'POS_PROXY_AUTH_KIND'
  | 'POS_PROXY_LOGIN'
  | 'POS_PROXY_VAULT'
  | 'POS_PROXY_WINDOWS'
  | 'POS_PROXY_UNCONFIRMED'
  | 'POS_PROXY_UNREACHABLE'
  | 'POS_PROXY_KIND'
  | 'POS_PROXY_SLOW'
  | `POS_PROXY_REFUSED_${number}`;

export class ProxyFailure extends Error {
  constructor(readonly code: ProxyCode) {
    super(proxyCause(code));
    this.name = 'ProxyFailure';
  }
}

export const isProxyFailure = (code: string | null): boolean => code !== null && code.startsWith('POS_PROXY_');

/** La personne peut agir elle-même, sans son service informatique. */
export const isProxyLoginMatter = (code: string | null): boolean => code === 'POS_PROXY_AUTH' || code === 'POS_PROXY_LOGIN' || code === 'POS_PROXY_VAULT';

const WHERE = 'dans Paramètres, « Protection et mots de passe »';

/** Cause dite à la personne, sans le nom du proxy. */
export function proxyCause(code: string): string {
  if (code === 'POS_PROXY_AUTH') return `le proxy de votre réseau demande une identification, à donner ${WHERE}`;
  if (code === 'POS_PROXY_AUTH_KIND') return 'le proxy de votre réseau demande une identification d’un genre que Project OS ne sait pas donner';
  if (code === 'POS_PROXY_LOGIN') return `le proxy de votre réseau a refusé votre identification, à corriger ${WHERE}`;
  if (code === 'POS_PROXY_WINDOWS') return 'Windows n’a pas pu préparer votre identification auprès du proxy, par exemple loin du réseau de l’organisation';
  if (code === 'POS_PROXY_UNCONFIRMED') return 'le proxy de votre réseau refuse cette adresse (réponse 407)';
  if (code === 'POS_PROXY_VAULT') return `votre identification auprès du proxy n’a pas pu être lue : ouvrez le coffre ${WHERE}`;
  if (code === 'POS_PROXY_UNREACHABLE') return 'le proxy réglé dans Windows ne répond pas';
  if (code === 'POS_PROXY_KIND') return 'le proxy réglé dans Windows est d’un genre que Project OS ne gère pas (SOCKS)';
  if (code === 'POS_PROXY_SLOW') return 'le passage par le proxy n’a pas été trouvé à temps';
  const status = code.replace('POS_PROXY_REFUSED_', '');
  return /^50[234]$/.test(status) ? `le proxy de votre réseau n’a pas pu joindre ce serveur (réponse ${status})` : `le proxy de votre réseau refuse cette adresse (réponse ${status})`;
}
