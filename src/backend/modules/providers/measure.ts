/**
 * Mesure d'une IA de ce poste (D-1397) : deux demandes inventées, chronométrées sur l'arrivée du texte, puis le contexte lu dans
 * le logiciel. Rien de l'espace n'est envoyé, rien n'est gardé.
 */
import { randomBytes } from 'node:crypto';
import { AssistantError, ReplyClock, type AssistantRequest } from '../../../core/providers';
import { loadedContext, probeRequest, requestChars, speedOf, wakeRequest, type AiSpeed } from '../../../core/providers/measure';
import { PosError } from '../../../core/contracts/errors';
import { sendHttp } from './http';
import type { LedgerConnection, RunLedger } from './service-support';

/** Listes des modèles chargés : Ollama, puis LM Studio. */
const LOADED_LISTS = ['/api/ps', '/api/v1/models'];
const LIST_TIMEOUT_MS = 5000;

export const MEASURE_LOCAL_ONLY = 'La mesure vaut pour une IA installée sur ce poste.';
const MEASURE_UNREADABLE = 'Cette IA n’a pas répondu au fur et à mesure : le temps ne peut pas être mesuré. Mettez à jour Ollama ou LM Studio, puis recommencez.';

export interface Measured {
  /** Chargement du modèle, s'il ne l'était pas. */
  startSeconds: number;
  speed: AiSpeed;
  context: number | null;
}

async function clocked(ledger: RunLedger, conn: LedgerConnection, request: AssistantRequest, signal: AbortSignal): Promise<{ clock: ReplyClock; from: number }> {
  const { spec } = ledger.chatRequest(conn, request);
  const clock = new ReplyClock();
  const from = performance.now();
  try {
    await ledger.send(conn, spec, signal, undefined, (chunk) => clock.push(chunk, performance.now()));
  } catch (e) {
    // Réponse coupée à la longueur demandée, ou seulement réfléchie : le texte est arrivé, le temps est bon.
    const cut = e instanceof AssistantError && clock.first !== null && (e.kind === 'too_large' || e.kind === 'invalid_response');
    if (!cut) throw e instanceof AssistantError ? new PosError(e.kind === 'cancelled' ? 'CANCELLED' : 'VALIDATION', e.message) : e;
  }
  return { clock, from };
}

/** Contexte du modèle chargé, lu à l'adresse de la connexion ; `null` si le logiciel ne le dit pas. */
async function contextOf(conn: LedgerConnection, signal: AbortSignal): Promise<number | null> {
  for (const path of LOADED_LISTS) {
    try {
      const res = await sendHttp({ method: 'GET', url: new URL(path, conn.baseUrl).href, headers: { accept: 'application/json' }, body: null }, LIST_TIMEOUT_MS, undefined, signal);
      const found = res.status === 200 ? loadedContext(JSON.parse(res.text), conn.model) : null;
      if (found !== null) return found;
    } catch {
      // Un logiciel qui ne connaît pas cette adresse : le contexte reste inconnu.
    }
  }
  return null;
}

export async function measureAi(ledger: RunLedger, conn: LedgerConnection, signal: AbortSignal): Promise<Measured> {
  if (conn.sendsOutside) throw new PosError('VALIDATION', MEASURE_LOCAL_ONLY);
  const wake = await clocked(ledger, conn, wakeRequest(randomBytes(4).toString('hex')), signal);
  const request = probeRequest(randomBytes(4).toString('hex'));
  const { clock, from } = await clocked(ledger, conn, request, signal);
  if (clock.first === null || clock.steps === 0) throw new PosError('VALIDATION', MEASURE_UNREADABLE);
  const speed = speedOf({
    chars: requestChars(request),
    firstMs: clock.first - from,
    writeMs: clock.last - clock.first,
    written: clock.outputTokens && clock.outputTokens > 1 ? clock.outputTokens - 1 : clock.steps,
    inputTokens: clock.inputTokens,
    thinks: clock.thinks,
  });
  return { startSeconds: ((wake.clock.first ?? performance.now()) - wake.from) / 1000, speed, context: await contextOf(conn, signal) };
}
