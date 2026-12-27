/**
 * Liaison refusée avant le premier octet de la demande : certificat du serveur (D-617) ou proxy (D-652). Rien n'est parti, l'issue n'est jamais
 * inconnue. Une seule règle pour tous les échanges des connecteurs et de l'IA en ligne.
 */
import { certificateCause, isCertificateRefusal } from './certificate';
import { isProxyFailure, proxyCause } from './proxy';

export const isLinkRefusal = (code: string | null): code is string => isCertificateRefusal(code) || isProxyFailure(code);

export const linkCause = (code: string | null): string => (code !== null && isProxyFailure(code) ? proxyCause(code) : certificateCause(code));
