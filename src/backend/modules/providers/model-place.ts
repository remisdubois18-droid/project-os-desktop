/**
 * Où s'exécute un modèle joint à une adresse de ce poste (D-1485) : demandé à Ollama au test et avant chaque envoi. Les autres
 * logiciels ne le disent pas : ils gardent la règle de l'adresse et du nom (`core/providers/endpoint.ts`).
 */
import { AssistantError, endpointOf, isLoopbackHost, isOllama, modelPlace, ollamaModelRequest, ollamaVersionRequest, placeName, type HttpRequestSpec } from '../../../core/providers';
import type { ProviderOptions } from '../../../core/contracts/api/providers';
import type { WorkspaceSession } from '../../workspace/session';
import { parseJson } from '../../util/json';
import { sendHttp } from './http';
import type { ConfigRow } from './service-support';

/** Demande du poste vers le même logiciel que l'envoi, sans texte ni question. */
interface Asking {
  timeoutMs: number;
  /** En-tête d'accès de l'envoi, quand le logiciel en demande un. */
  authorization?: string | undefined;
  signal?: AbortSignal | undefined;
}

const ask = (spec: HttpRequestSpec, a: Asking) => sendHttp(spec, a.timeoutMs, undefined, a.signal);

/** Vrai pour un logiciel qui répond comme Ollama. Une réponse étrange n'en est pas une ; une panne remonte, l'envoi l'aurait eue aussi. */
async function speaksOllama(baseUrl: string, a: Asking): Promise<boolean> {
  try {
    const res = await ask(ollamaVersionRequest(baseUrl, a.authorization), a);
    return isOllama(res.status, res.text);
  } catch (e) {
    if (e instanceof AssistantError && e.kind === 'too_large') return false;
    throw e;
  }
}

/**
 * Lieu nouveau du modèle : l'hôte qui l'exécute, `null` s'il est revenu sur ce poste ; `undefined` quand rien ne change ou que le
 * logiciel ne le dit pas. Ollama qui ne sait pas répondre arrête l'envoi : « ce poste » ne se suppose pas.
 */
export async function newPlaceOf(r: Pick<ConfigRow, 'base_url' | 'model'>, o: ProviderOptions, a: Asking): Promise<string | null | undefined> {
  if (!r.base_url || !r.model || !isLoopbackHost(new URL(r.base_url).hostname)) return undefined;
  if (!(await speaksOllama(r.base_url, a))) return undefined;
  const res = await ask(ollamaModelRequest(r.base_url, r.model, a.authorization), a);
  if (res.status === 404) throw new AssistantError('bad_request', `Ollama ne connaît pas le modèle « ${r.model} » : vérifiez son nom, ou téléchargez-le. Rien n’a été envoyé.`);
  const place = modelPlace(res.status, res.text);
  if (!place) throw new AssistantError('invalid_response', `Ollama ne dit pas où s’exécute le modèle « ${r.model} » : rien n’a été envoyé. Mettez Ollama à jour, puis recommencez.`);
  return place.host === (endpointOf(r, o).relayed ?? null) ? undefined : place.host;
}

/** Garde le lieu lu. Un modèle qui n'est plus sur ce poste perd l'accord donné pour lui : la connexion est désactivée. */
export function keepPlace(s: WorkspaceSession, id: string, host: string | null, record: (summary: string) => void): void {
  s.tx(() => {
    const r = s.db.get<ConfigRow>('SELECT * FROM provider_configs WHERE id = ?', id)!;
    const { runsAt: _before, ...options } = parseJson<ProviderOptions>(r.options, {});
    const left = host !== null;
    s.db.run(
      'UPDATE provider_configs SET options = ?, enabled = ?, consent = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?',
      JSON.stringify(left ? { ...options, runsAt: host } : options),
      left ? 0 : r.enabled,
      left ? null : r.consent,
      s.now(),
      s.actor.name,
      id,
    );
    record(left ? `Connexion « ${r.label} » : le modèle s’exécute hors de ce poste (${placeName(host)})${r.enabled === 1 ? ', connexion désactivée (nouvel accord nécessaire)' : ''}` : `Connexion « ${r.label} » : le modèle s’exécute sur ce poste`);
  });
}

export const placeStep = (model: string, host: string | null): string =>
  host === null ? `« ${model} » s’exécute sur ce poste.` : `« ${model} » s’exécute hors de ce poste (${placeName(host)}) : il est traité comme un service en ligne.`;

/** Avant un envoi : un modèle qui n'est plus sur ce poste ne reçoit rien, car ce qui était préparé pour lui n'est pas masqué. */
export async function assertOnStation(s: WorkspaceSession, r: ConfigRow, o: ProviderOptions, a: Asking, record: (summary: string) => void): Promise<void> {
  const host = await newPlaceOf(r, o, a);
  if (!host) return;
  keepPlace(s, r.id, host, record);
  throw new AssistantError('bad_request', `Le modèle « ${r.model} » s’exécute hors de ce poste (${placeName(host)}) : rien n’a été envoyé. La connexion est désactivée. Testez-la puis redonnez votre accord, ou choisissez un modèle téléchargé.`);
}
