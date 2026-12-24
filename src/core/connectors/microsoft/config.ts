/**
 * Microsoft 365 par Microsoft Graph (chantier CONN-M365 ; UC-39, UC-29, UC-32) : ce que le connecteur demande, et ce que
 * le service informatique de l'organisation doit déclarer. Fonctions pures, sans réseau.
 *
 * - **Aucun identifiant d'application dans le produit** (D-CF-4 = B) : l'organisation inscrit sa propre application
 *   dans Microsoft Entra et saisit son identifiant (`clientId`) et son annuaire (`tenant`).
 * - **Permissions au plus juste** : seules les permissions déléguées des usages cochés sont demandées.
 * - **Adresses** : celles de Microsoft par défaut ; une organisation sur un nuage national saisit les siennes. Une
 *   adresse est en https, sauf sur le poste lui-même (boucle locale, essais).
 */
import { checkEndpoint } from '../../providers/endpoint';

/**
 * Usages d'un compte : lecture de l'agenda (toujours), invitation à une réunion (réunion Teams comprise), envoi d'un
 * courriel ; D-358 (US-039) : documents OneDrive et SharePoint (parcourir, déposer, reprendre un fichier), tâches Planner
 * (lecture, proposées comme actions d'un projet).
 */
export interface M365Uses {
  invitation: boolean;
  mail: boolean;
  files: boolean;
  planner: boolean;
  /** Agenda dans les deux sens (D-586). */
  agenda: boolean;
}

/** Usages lus d'une valeur enregistrée ou reçue : tout usage absent vaut « non ». */
export function m365UsesOf(raw: Partial<Record<keyof M365Uses, unknown>> | null | undefined): M365Uses {
  return { invitation: raw?.invitation === true, mail: raw?.mail === true, files: raw?.files === true, planner: raw?.planner === true, agenda: raw?.agenda === true };
}

export const M365_DEFAULT_AUTHORITY = 'https://login.microsoftonline.com';
export const M365_DEFAULT_GRAPH = 'https://graph.microsoft.com';
/** Version de l'API Graph appelée. */
export const M365_GRAPH_VERSION = 'v1.0';

/**
 * Adresse de retour à déclarer (plateforme « Applications mobiles et de bureau ») : `http://localhost`, sans port —
 * Microsoft ignore le port d'une adresse de retour `localhost` ; le produit écoute sur un port libre choisi à chaque
 * connexion, sur la boucle locale seulement (127.0.0.1).
 */
export const M365_REDIRECT_URI = 'http://localhost';

export interface M365Permission {
  /** Nom de la permission déléguée de Microsoft Graph. */
  scope: string;
  /** À quoi elle sert dans le produit. */
  purpose: string;
}

/** Permissions déléguées demandées, selon les usages (au plus juste). */
export function m365Permissions(given: Partial<M365Uses>): M365Permission[] {
  const uses = m365UsesOf(given);
  return [
    { scope: 'offline_access', purpose: 'rester connecté sans redemander le mot de passe (jeton renouvelé, gardé dans le coffre du poste)' },
    { scope: 'User.Read', purpose: 'lire le nom et l’adresse du compte connecté' },
    uses.agenda
      ? { scope: 'Calendars.ReadWrite', purpose: `lire l’agenda choisi, y créer, modifier ou retirer un événement après analyse montrée et accord${uses.invitation ? ', et créer l’événement d’une invitation' : ''}` }
      : uses.invitation
      ? { scope: 'Calendars.ReadWrite', purpose: 'lire l’agenda d’une période et créer l’événement d’une invitation (jamais de modification ni de suppression par le produit)' }
      : { scope: 'Calendars.Read', purpose: 'lire l’agenda d’une période' },
    ...(uses.mail ? [{ scope: 'Mail.Send', purpose: 'envoyer un courriel depuis le compte, après aperçu et accord' }] : []),
    ...(uses.files
      ? [
          { scope: 'Files.ReadWrite.All', purpose: 'parcourir les dossiers OneDrive et SharePoint auxquels la personne a déjà accès, y déposer un document du projet (après aperçu et accord, sans jamais remplacer un fichier) et reprendre un fichier sur ce poste' },
          { scope: 'Sites.Read.All', purpose: 'trouver un site SharePoint par son nom et lister ses bibliothèques de documents (lecture seule)' },
        ]
      : []),
    ...(uses.planner ? [{ scope: 'Tasks.Read', purpose: 'lire les plans et les tâches Planner de la personne, proposés comme actions d’un projet (lecture seule : rien n’est écrit dans Planner)' }] : []),
  ];
}

export const m365Scopes = (uses: Partial<M365Uses>): string[] => m365Permissions(uses).map((p) => p.scope);

/** Liste exacte de ce que le service informatique déclare dans Microsoft Entra, pour les usages choisis. */
export interface M365Requirements {
  platform: string;
  redirectUri: string;
  accountTypes: string;
  permissions: M365Permission[];
  /** Ce que le service informatique communique en retour. */
  toProvide: string[];
  notes: string[];
}

export function m365Requirements(given: Partial<M365Uses>): M365Requirements {
  const uses = m365UsesOf(given);
  return {
    platform: 'Applications mobiles et de bureau (client public, sans secret d’application)',
    redirectUri: M365_REDIRECT_URI,
    accountTypes: 'Comptes de cet annuaire d’organisation uniquement (locataire unique), sauf choix contraire du service informatique',
    permissions: m365Permissions(uses),
    toProvide: ['Identifiant d’application (client)', 'Identifiant de l’annuaire (locataire)'],
    notes: [
      'Permissions déléguées seulement : le produit agit au nom de la personne connectée, avec ses seuls droits ; aucune permission d’application.',
      'Aucun secret d’application n’est demandé ni conservé : la connexion utilise le code d’autorisation avec PKCE (S256).',
      'Selon les réglages de l’organisation, un administrateur peut devoir accorder le consentement pour ces permissions.',
      ...(uses.invitation ? ['Réunion Teams : l’organisation doit autoriser Teams comme fournisseur de réunion en ligne des agendas (réglage par défaut de Microsoft 365) ; aucune permission de plus n’est demandée.'] : []),
      ...(uses.files ? ['Documents : seuls les dossiers déjà ouverts à la personne sont visibles ; « Files.ReadWrite.All » et « Sites.Read.All » déléguées ne donnent aucun droit de plus que les siens.'] : []),
    ],
  };
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const SHARED_TENANTS = new Set(['organizations', 'common', 'consumers']);

export interface M365Config {
  clientId: string;
  tenant: string;
  authority: string;
  graph: string;
}

/** Problèmes lisibles d'une configuration saisie (aucun réseau). */
export function m365ConfigProblems(c: M365Config): string[] {
  const problems: string[] = [];
  if (!GUID.test(c.clientId)) problems.push('Identifiant d’application invalide : c’est l’identifiant (GUID) communiqué par le service informatique, par exemple 00000000-0000-0000-0000-000000000000.');
  if (!GUID.test(c.tenant) && !DOMAIN.test(c.tenant) && !SHARED_TENANTS.has(c.tenant)) {
    problems.push('Annuaire invalide : saisissez l’identifiant (GUID) ou le nom de domaine de l’annuaire de l’organisation.');
  }
  for (const [what, url] of [['Adresse de connexion', c.authority], ['Adresse de Microsoft Graph', c.graph]] as const) {
    const check = checkEndpoint(url, false);
    for (const p of check.problems) problems.push(`${what} : ${p}`);
    if (check.ok && new URL(url).pathname.replace(/\/+$/, '') !== '') problems.push(`${what} : saisissez l’origine seule (par exemple ${what === 'Adresse de connexion' ? M365_DEFAULT_AUTHORITY : M365_DEFAULT_GRAPH}), sans chemin.`);
  }
  return problems;
}

export interface M365Endpoints {
  authorization: string;
  token: string;
  /** Base des appels Graph, terminée par « / ». */
  api: string;
}

export function m365Endpoints(c: Pick<M365Config, 'tenant' | 'authority' | 'graph'>): M365Endpoints {
  const authority = c.authority.replace(/\/+$/, '');
  const tenant = encodeURIComponent(c.tenant);
  return {
    authorization: `${authority}/${tenant}/oauth2/v2.0/authorize`,
    token: `${authority}/${tenant}/oauth2/v2.0/token`,
    api: `${c.graph.replace(/\/+$/, '')}/${M365_GRAPH_VERSION}/`,
  };
}
