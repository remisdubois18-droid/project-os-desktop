/**
 * Où s'exécute un modèle joint à une adresse de ce poste (D-1485). Ollama le dit lui-même : la fiche d'un modèle en ligne porte
 * l'hôte qui l'exécute, quel que soit le nom du modèle. Fonctions pures (aucun réseau).
 */
import type { HttpRequestSpec } from './protocols';
import { OLLAMA_HOST } from './endpoint';

/** Racine du logiciel : l'adresse de base sans la partie « compatible OpenAI ». */
const rootOf = (baseUrl: string): string => baseUrl.replace(/\/+$/, '').replace(/\/v1$/, '');

const headersOf = (authorization: string | undefined): Record<string, string> => ({ accept: 'application/json', ...(authorization ? { authorization } : {}) });

/** Version du logiciel : seul Ollama répond à cette adresse. */
export const ollamaVersionRequest = (baseUrl: string, authorization?: string): HttpRequestSpec => ({ method: 'GET', url: `${rootOf(baseUrl)}/api/version`, headers: headersOf(authorization), body: null });

/** Fiche d'un modèle d'Ollama. */
export const ollamaModelRequest = (baseUrl: string, model: string, authorization?: string): HttpRequestSpec => ({
  method: 'POST',
  url: `${rootOf(baseUrl)}/api/show`,
  headers: { ...headersOf(authorization), 'content-type': 'application/json' },
  body: JSON.stringify({ model }),
});

function objectOf(status: number, text: string): Record<string, unknown> | null {
  if (status !== 200) return null;
  try {
    const v: unknown = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const isOllama = (status: number, text: string): boolean => typeof objectOf(status, text)?.['version'] === 'string';

/** « model 'x' not found » : Ollama connaît la demande, pas le modèle. */
export function lacksModel(text: string): boolean {
  const said = objectOf(200, text)?.['error'];
  return typeof said === 'string' && /model\b.*not found/is.test(said);
}

/** Hôte lisible, borné : il se montre à l'écran et se garde avec la connexion. */
function hostName(raw: string): string {
  try {
    const host = new URL(raw.includes('://') ? raw : `https://${raw}`).host.toLowerCase();
    if (/(?:^|\.)ollama\.com(?::\d+)?$/.test(host)) return OLLAMA_HOST;
    if (host && host.length <= 200) return host;
  } catch {
    /* adresse illisible : dite inconnue */
  }
  return 'adresse inconnue';
}

/**
 * Lieu lu dans la fiche : `host` quand le modèle s'exécute ailleurs, `null` quand il est sur ce poste ; `undefined` si la réponse
 * n'est pas une fiche, donc ne prouve rien.
 */
export function modelPlace(status: number, text: string): { host: string | null } | undefined {
  const sheet = objectOf(status, text);
  if (!sheet || 'error' in sheet) return undefined;
  const host = sheet['remote_host'];
  if (typeof host === 'string' && host.trim()) return { host: hostName(host.trim()) };
  return { host: sheet['remote_model'] ? OLLAMA_HOST : null };
}
