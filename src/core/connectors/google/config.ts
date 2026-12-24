/**
 * Google Agenda et Google Drive (D-587, UC-39) : ce que le connecteur demande, et ce que l'administrateur Google de
 * l'organisation doit déclarer. Fonctions pures, sans réseau.
 *
 * - **Aucun identifiant d'application dans le produit** : l'organisation crée son propre client OAuth, de type
 *   « application de bureau », et saisit son identifiant. Google remet souvent un code secret avec lui ; pour une
 *   application de bureau il n'est pas tenu pour confidentiel, mais il est gardé au coffre du poste comme un secret.
 * - **Portées au plus juste** : seules celles des usages cochés sont demandées.
 *
 * Documentation lue le 2026-12-24 :
 * - https://developers.google.com/identity/protocols/oauth2/native-app (points, retour sur `http://127.0.0.1:port`, PKCE,
 *   `client_secret` facultatif, jeton de renouvellement toujours rendu à une application de bureau, pas de demande
 *   progressive des portées, portées accordées à relire dans la réponse) ;
 * - https://developers.google.com/identity/protocols/oauth2/web-server (`access_type`, `prompt`, `admin_policy_enforced`) ;
 * - https://developers.google.com/workspace/calendar/api/auth et https://developers.google.com/workspace/drive/api/guides/api-specific-auth.
 */

export type GoogleAgendaUse = 'none' | 'read' | 'write';
/** `own` : fichiers déposés par Project OS seulement (`drive.file`) ; `all` : tout le Drive de la personne (`drive`). */
export type GoogleDriveUse = 'none' | 'own' | 'all';

export interface GoogleUses {
  agenda: GoogleAgendaUse;
  drive: GoogleDriveUse;
}

const AGENDA: readonly GoogleAgendaUse[] = ['none', 'read', 'write'];
const DRIVE: readonly GoogleDriveUse[] = ['none', 'own', 'all'];

/** Usages lus d'une valeur enregistrée ou reçue : une valeur inconnue vaut « non ». */
export function googleUsesOf(raw: { agenda?: unknown; drive?: unknown } | null | undefined): GoogleUses {
  return { agenda: AGENDA.find((v) => v === raw?.agenda) ?? 'none', drive: DRIVE.find((v) => v === raw?.drive) ?? 'none' };
}

const SCOPE = 'https://www.googleapis.com/auth/';
export const GOOGLE_SCOPES = {
  calendarList: `${SCOPE}calendar.calendarlist.readonly`,
  eventsRead: `${SCOPE}calendar.events.readonly`,
  eventsWrite: `${SCOPE}calendar.events`,
  driveFile: `${SCOPE}drive.file`,
  drive: `${SCOPE}drive`,
} as const;

/**
 * Classement de Google. `sensitive` : la lecture d'événements est citée en exemple par la page « Sensitive scope
 * verification » ; `restricted` et `ordinary` : page des portées de Drive. `check` : classement non trouvé dans la
 * documentation lue, à lire dans la console Google Cloud (« Accès aux données »).
 */
export type GoogleScopeClass = 'ordinary' | 'sensitive' | 'restricted' | 'check';

export interface GooglePermission {
  scope: string;
  purpose: string;
  level: GoogleScopeClass;
}

export const GOOGLE_SCOPE_CLASS_LABELS: Record<GoogleScopeClass, string> = {
  ordinary: 'ordinaire',
  sensitive: 'sensible',
  restricted: 'restreinte',
  check: 'classement à lire dans la console Google',
};

export function googlePermissions(uses: GoogleUses): GooglePermission[] {
  return [
    { scope: 'openid', purpose: 'reconnaître le compte connecté', level: 'ordinary' },
    { scope: 'email', purpose: 'montrer l’adresse du compte connecté', level: 'ordinary' },
    ...(uses.agenda === 'none' ? [] : ([{ scope: GOOGLE_SCOPES.calendarList, purpose: 'lister vos agendas', level: 'check' }] as const)),
    ...(uses.agenda === 'read' ? ([{ scope: GOOGLE_SCOPES.eventsRead, purpose: 'lire les événements de vos agendas', level: 'sensitive' }] as const) : []),
    ...(uses.agenda === 'write' ? ([{ scope: GOOGLE_SCOPES.eventsWrite, purpose: 'lire et écrire des événements dans vos agendas', level: 'sensitive' }] as const) : []),
    ...(uses.drive === 'own' ? ([{ scope: GOOGLE_SCOPES.driveFile, purpose: 'déposer des fichiers dans Drive et reprendre ceux que Project OS y a déposés', level: 'ordinary' }] as const) : []),
    ...(uses.drive === 'all' ? ([{ scope: GOOGLE_SCOPES.drive, purpose: 'parcourir tout votre Drive et vos Drive partagés, y déposer et y reprendre des fichiers', level: 'restricted' }] as const) : []),
  ];
}

export const googleScopes = (uses: GoogleUses): string[] => googlePermissions(uses).map((p) => p.scope);

/** Ce que la personne n'a pas accordé : Google laisse décocher chaque portée sur sa page. */
export function googleMissing(uses: GoogleUses, granted: readonly string[]): GooglePermission[] {
  // `openid` et `email` reviennent sous un autre nom : seules les portées d'API se comparent.
  return googlePermissions(uses).filter((p) => p.scope.startsWith(SCOPE) && !granted.includes(p.scope));
}

export interface GoogleEndpoints {
  authorization: string;
  token: string;
  revocation: string;
  /** Origine des API Agenda et Drive (chemins `/calendar/v3/`, `/drive/v3/`, `/upload/drive/v3/`). */
  api: string;
}

export const GOOGLE_ENDPOINTS: GoogleEndpoints = {
  authorization: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  revocation: 'https://oauth2.googleapis.com/revoke',
  api: 'https://www.googleapis.com',
};

const CLIENT_ID = /^[A-Za-z0-9_-]{6,150}\.apps\.googleusercontent\.com$/;

export function googleConfigProblems(c: { clientId: string; uses: GoogleUses }): string[] {
  const problems: string[] = [];
  if (!CLIENT_ID.test(c.clientId)) problems.push('Identifiant d’application invalide : il finit par « .apps.googleusercontent.com ».');
  if (c.uses.agenda === 'none' && c.uses.drive === 'none') problems.push('Choisissez au moins un usage : l’agenda ou Drive.');
  return problems;
}

/** Ce que l'administrateur doit faire, pour les usages choisis. */
export function googleRequirements(uses: GoogleUses): { permissions: GooglePermission[]; steps: string[] } {
  const permissions = googlePermissions(uses);
  const levels = new Set(permissions.map((p) => p.level));
  return {
    permissions,
    steps: [
      `Activer ${[uses.agenda !== 'none' && 'l’API Google Calendar', uses.drive !== 'none' && 'l’API Google Drive'].filter(Boolean).join(' et ') || 'les API utiles'} dans un projet Google Cloud.`,
      'Créer un client OAuth de type « Application de bureau », puis vous donner son identifiant et son code secret.',
      'Avec Google Workspace : choisir le type d’utilisateurs « Interne ». Google ne demande alors pas de validation.',
      ...(levels.has('restricted') ? ['Portée restreinte : marquer l’application comme approuvée dans la console d’administration, si Drive y est limité.'] : []),
      ...(levels.has('restricted') || levels.has('sensitive') ? ['Hors « Interne » : Google exige une validation. En mode « Test », la connexion est à refaire tous les 7 jours.'] : []),
    ],
  };
}
