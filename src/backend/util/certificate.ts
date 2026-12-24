/**
 * Certificat du serveur refusé (D-617) : non reconnu, expiré ou au nom d'un autre serveur. Node contrôle le certificat avant d'envoyer
 * le premier octet de la demande : rien n'est parti, l'issue n'est jamais inconnue. Une seule règle pour les connecteurs et le serveur d'équipe.
 */

/**
 * Codes que Node rend quand il refuse le certificat (contrôle X.509 et nom du serveur). `UNSPECIFIED` est aussi un refus de ce contrôle : Node
 * ne sait pas en nommer la raison (autorité limitée à certains noms, extension inconnue). `ERR_SSL_KEY_USAGE_BIT_INCORRECT` vient du moteur TLS
 * d'Electron, pas de celui de Node : un certificat dont la clé n'est pas faite pour cet usage y est refusé pendant la mise en liaison.
 */
const FAMILIES = /^(CERT_|CRL_|ERROR_IN_CERT_|ERROR_IN_CRL_|SELF_SIGNED_CERT|UNABLE_TO_|ERR_TLS_CERT_)/;
const OTHERS = new Set([
  'DEPTH_ZERO_SELF_SIGNED_CERT', 'INVALID_CA', 'INVALID_PURPOSE', 'PATH_LENGTH_EXCEEDED', 'HOSTNAME_MISMATCH', 'UNSPECIFIED',
  'ERR_SSL_KEY_USAGE_BIT_INCORRECT',
]);

export const isCertificateRefusal = (code: string | null): boolean => code !== null && (FAMILIES.test(code) || OTHERS.has(code));

/** Même texte que la messagerie (`connectors/mail-wire.ts`). */
export const certificateCause = (code: string | null): string => `certificat du serveur non reconnu${code === null ? '' : ` (${code})`}`;
