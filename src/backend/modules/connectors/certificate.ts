/**
 * Certificat du serveur refusé (D-617) : non reconnu, expiré ou au nom d'un autre serveur. Node contrôle le certificat avant d'envoyer
 * le premier octet de la demande : rien n'est parti, l'issue n'est jamais inconnue.
 */

/** Codes que Node rend quand il refuse le certificat (contrôle X.509 et nom du serveur). */
const REFUSED = /^(CERT_|CRL_|SELF_SIGNED_CERT|DEPTH_ZERO_SELF_SIGNED_CERT$|UNABLE_TO_|ERR_TLS_CERT_|INVALID_CA$|INVALID_PURPOSE$|PATH_LENGTH_EXCEEDED$|HOSTNAME_MISMATCH$)/;

export const isCertificateRefusal = (code: string | null): code is string => code !== null && REFUSED.test(code);

/** Même texte que la messagerie (`mail-wire.ts`). */
export const certificateCause = (code: string | null): string => `certificat du serveur non reconnu${code === null ? '' : ` (${code})`}`;
