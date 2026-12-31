/**
 * Points d'accès des fournisseurs : contrôle d'une adresse saisie, destination lisible (poste ou hors du poste).
 * Fonctions pures (aucun réseau).
 */

export interface EndpointCheck {
  ok: boolean;
  /** Adresse normalisée (sans barre finale), `null` si invalide. */
  url: string | null;
  host: string | null;
  /** Vrai si l'adresse désigne le poste lui-même (boucle locale) et que le modèle y répond : aucune donnée ne quitte le poste. */
  loopback: boolean;
  /** Adresse de ce poste, mais modèle exécuté ailleurs (D-1397, D-1485) : l'hôte qui l'exécute. Traité comme un service en ligne. */
  relayed?: string | undefined;
  /** Vrai si la liaison n'est pas chiffrée (http). */
  insecure: boolean;
  problems: string[];
}

/** Modèle qu'Ollama exécute sur ses serveurs et non sur le poste : son nom finit par « cloud » (`gemma4:cloud`, `gpt-oss:120b-cloud`). */
export const OLLAMA_HOST = 'ollama.com';
export const runsElsewhere = (model: string | null | undefined): boolean => /[:-]cloud$/i.test(model?.trim() ?? '');

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/**
 * « Ce poste » seulement pour les littéraux `localhost`, `127.x.x.x` et `[::1]` (règle commune, M2R1-K-2). Un nom
 * `*.localhost` est traité comme hors du poste : le résolveur du réseau peut le faire pointer ailleurs.
 */
export function isLoopbackHost(host: string): boolean {
  const h = host.toLowerCase();
  return LOOPBACK_HOSTS.has(h) || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h);
}

/**
 * Contrôle d'une adresse de base : http ou https seulement, sans identifiant dans l'adresse (il irait en clair dans
 * l'historique), sans paramètre ni fragment. Une liaison http hors du poste exige l'accord explicite `allowInsecure`
 * (réseau local d'une équipe, par exemple), car une clé y circulerait en clair. `model` : modèle de la connexion, quand il compte
 * pour dire où part le texte ; `runsAt` : hôte où ce modèle s'exécute, dit par le logiciel du poste (`model-place.ts`).
 */
export function checkEndpoint(raw: string, allowInsecure = false, model?: string | null, runsAt?: string | null): EndpointCheck {
  const problems: string[] = [];
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { ok: false, url: null, host: null, loopback: false, insecure: false, problems: ['Adresse invalide : saisissez une adresse complète, par exemple https://serveur.exemple/v1.'] };
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') problems.push('Seules les adresses http et https sont acceptées.');
  if (u.username || u.password) problems.push('L’adresse ne doit pas contenir d’identifiant ni de mot de passe : saisissez la clé dans le champ prévu (coffre du poste).');
  if (u.search || u.hash) problems.push('L’adresse de base ne contient ni paramètre (?…) ni fragment (#…).');
  const loopback = isLoopbackHost(u.hostname);
  const insecure = u.protocol === 'http:';
  if (insecure && !loopback && !allowInsecure) {
    problems.push('Liaison non chiffrée (http) vers un autre poste : les données et la clé y circuleraient en clair. Utilisez https, ou cochez explicitement « liaison non chiffrée acceptée ».');
  }
  const url = `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '')}`;
  const relayed = loopback ? runsAt || (runsElsewhere(model) ? OLLAMA_HOST : null) : null;
  return { ok: problems.length === 0, url, host: u.host, loopback: loopback && !relayed, ...(relayed ? { relayed } : {}), insecure, problems };
}

/** Destination d'une connexion enregistrée : son adresse, son modèle et le lieu que le logiciel du poste en a dit. */
export const endpointOf = (r: { base_url: string | null; model: string | null }, o: { allowInsecure?: boolean | undefined; runsAt?: string | undefined }): EndpointCheck => checkEndpoint(r.base_url ?? '', o.allowInsecure ?? false, r.model, o.runsAt);

/** Lieu d'exécution d'un modèle relayé, tel qu'il se lit. */
export const placeName = (runsAt: string): string => (runsAt === OLLAMA_HOST ? 'serveurs d’Ollama' : runsAt);

/** Destination lisible d'un envoi. */
export function destinationLabel(check: EndpointCheck): string {
  if (!check.host) return 'adresse invalide';
  if (check.relayed) return `hors du poste : ${placeName(check.relayed)}, par ${check.host}`;
  return check.loopback ? `ce poste (${check.host})` : `hors du poste : ${check.host}${check.insecure ? ' (liaison non chiffrée)' : ''}`;
}

/** Origine d'une adresse (protocole, hôte, port), `null` si absente ou illisible. Aide unique de M (R1-M-11). */
export function originOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url.trim()).origin;
  } catch {
    return null;
  }
}

/** Hôte d'une adresse (avec le port), ou l'adresse telle quelle si elle est illisible. */
export function hostOf(url: string): string {
  try {
    return new URL(url.trim()).host;
  } catch {
    return url;
  }
}
