/**
 * Plan de projet, schéma ou méthode proposés par l'IA (D-719 à D-721 ; UC-41), côté service. Même chemin que la formule (`formula.ts`) :
 * accord de l'assistant « Administration », aperçu exact du texte, envoi unique de ce même corps par le registre des envois, trace sans contenu.
 *
 * Seuls partent la description écrite par la personne (masquée hors du poste), les consignes fixes et, pour un plan, les types et les étapes de
 * la méthode choisie. La réponse est lue dans des bornes (`core/providers/propose`) ; **rien n'est écrit** : l'écran la montre et la personne crée.
 */
import { randomBytes } from 'node:crypto';
import type { ProposeInput, Proposed, ProposePreview, ProposeResult, ProposeRun } from '../../../core/contracts/api/assistantPropose';
import type { MethodVersionRecord } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { newId } from '../../../core/domain/ids';
import { AssistantError, checkConsent, checkPreviewConsent } from '../../../core/providers';
import { buildDiagramRequest, buildMethodRequest, buildPlanRequest, PLAN_NO_TYPE, planTypes, PROPOSE_REPLY_MAX, PROPOSE_UNREADABLE, readDiagramReply, readMethodReply, readPlanReply } from '../../../core/providers/propose';
import { retentionNotice } from '../../../core/providers/retention';
import { checksumOf, sha256 } from '../../util/hash';
import type { WorkspaceSession } from '../../workspace/session';
import { REPLY_CUT } from './answer';
import { assertNoListedWord, assertRulesUnchanged, rulesInForce } from './project-rules';
import { checkedWithoutMask, maskIfOutside, type AnonymizeCall, type MaskedForSend } from './anonymize';
import { PreviewMemory } from './preview-memory';
import type { LedgerConnection, LedgerRequest, RunLedger } from './service-support';

export const PROPOSE_SENT = {
  plan: 'Partent votre description, le nom de la méthode choisie, ses types et ses étapes. Aucune donnée de vos projets.',
  diagram: 'Seule votre description part. Aucun document, aucune tâche.',
  method: 'Seule votre description part. Aucune méthode, aucun projet.',
} as const;
/** Seule la description est masquée : le reste de la demande porte les mots de la méthode. */
export const PROPOSE_METHOD_AS_IS = 'Les mots de la méthode partent tels quels : vérifiez qu’ils ne nomment personne.';
export const PROPOSE_LOCAL_NOTICE = 'La réponse est relue sur ce poste et vous est montrée. Rien n’est créé sans vous.';
export const PROPOSE_CHANGED = 'La connexion, la méthode ou la demande a changé depuis l’aperçu : rien n’a été repris. Revoyez l’aperçu puis confirmez.';
export const PROPOSE_IN_FLIGHT = 'Une demande est déjà en cours sur cette connexion. Attendez sa réponse, ou arrêtez-la.';
export const PROPOSE_FAILED = 'L’envoi à l’assistant a échoué : rien n’est proposé. Vérifiez la connexion dans « Services d’IA », puis recommencez.';
export const PROPOSE_STOPPED = 'Demande arrêtée : rien n’est proposé.';
const unknownLabels = (labels: readonly string[]): string =>
  `La réponse cite ${labels.slice(0, 3).map((l) => `« ${l} »`).join(', ')}, que votre description ne contient pas. Rien n’est repris : recommencez.`;
const CONSENT = { assistant: 'administration', task: 'admin.question' } as const;
const RUNS_MAX = 50;

interface Prepared {
  preview: ProposePreview;
  conn: LedgerConnection;
  built: LedgerRequest;
  masked: MaskedForSend | null;
  method: MethodDefinition | null;
}

interface RunRow {
  id: string;
  kind: ProposeRun['kind'];
  config_label: string;
  destination: string;
  model: string;
  sent_chars: number;
  outcome: ProposeRun['outcome'];
  error_kind: string | null;
  at: string;
  by_name: string;
}

export class ProposeService {
  readonly #previews = new PreviewMemory<string>();
  readonly #inFlight = new Map<string, AbortController>();
  /** Espace fermé : sa base n'est plus là pour garder une trace. */
  #isClosed = false;

  constructor(
    readonly session: WorkspaceSession,
    readonly ledger: RunLedger,
    readonly call: AnonymizeCall,
  ) {}

  async #method(p: ProposeInput): Promise<MethodDefinition | null> {
    if (p.kind !== 'plan') return null;
    const record = (await this.call('methods.get', { key: p.methodKey, version: p.methodVersion })) as MethodVersionRecord;
    // L'accord ne couvre que les méthodes publiées : un brouillon ne part pas.
    if (record.status !== 'published') throw new PosError('VALIDATION', 'Choisissez une méthode publiée.');
    if (planTypes(record.definition).length === 0) throw new PosError('VALIDATION', PLAN_NO_TYPE);
    return record.definition;
  }

  async #prepare(p: ProposeInput, moment: 'preview' | 'run', token: string): Promise<Prepared> {
    const conn = this.ledger.connection(p.configId);
    if (moment === 'run') checkConsent(conn.consent, CONSENT);
    else checkPreviewConsent(conn.consent, CONSENT);
    const method = await this.#method(p);
    const projectId = p.kind === 'diagram' ? (p.projectId ?? null) : null;
    // Seule la description est masquée : une clé de la méthode ne doit jamais être altérée.
    const masked = await maskIfOutside(this.session, this.call, { sendsOutside: conn.sendsOutside, projectId }, p.need);
    if (method) assertNoListedWord(this.session, conn.sendsOutside, [method.name, ...[...planTypes(method), ...method.phases].flatMap((x) => [x.key, x.label])]);
    const common = { need: masked ? masked.text : p.need, token, maxTokens: conn.maxTokens };
    const { system, text } = p.kind === 'plan' ? buildPlanRequest({ ...common, method: method! }) : p.kind === 'diagram' ? buildDiagramRequest({ ...common, kind: p.diagram }) : buildMethodRequest(common);
    const built = this.ledger.chatRequest(conn, { system, messages: [{ role: 'user', content: text }], maxTokens: conn.maxTokens });
    const retention = retentionNotice(built.shown.body, conn.sendsOutside);
    const preview: ProposePreview = {
      config: { id: conn.configId, label: conn.label, providerLabel: conn.providerLabel, model: conn.model, destination: conn.destination, sendsOutside: conn.sendsOutside },
      request: built.shown,
      notices: [PROPOSE_SENT[p.kind], ...(masked && p.kind === 'plan' ? [PROPOSE_METHOD_AS_IS] : []), PROPOSE_LOCAL_NOTICE, ...(masked ? masked.notices : []), ...(retention ? [retention] : [])],
      size: built.shown.body.length,
      fingerprint: checksumOf({ config: [conn.configId, conn.rev], url: built.shown.url, body: built.shown.body }),
    };
    return { preview, conn, built, masked, method };
  }

  async preview(p: ProposeInput): Promise<ProposePreview> {
    const token = randomBytes(16).toString('hex');
    const { preview } = await this.#prepare(p, 'preview', token);
    this.#previews.remember(preview.fingerprint, token);
    return preview;
  }

  async propose(p: ProposeInput & { fingerprint: string }): Promise<ProposeResult> {
    if (this.#inFlight.has(p.configId)) throw new PosError('CONFLICT', PROPOSE_IN_FLIGHT);
    const stop = new AbortController();
    this.#inFlight.set(p.configId, stop);
    try {
      return await this.#send(p, stop.signal);
    } finally {
      this.#inFlight.delete(p.configId);
    }
  }

  cancel(p: { configId: string }): { cancelled: boolean } {
    const stop = this.#inFlight.get(p.configId);
    stop?.abort();
    return { cancelled: stop !== undefined };
  }

  /** Fermeture de l'espace : aucune demande ne lui survit. */
  dispose(): void {
    this.#isClosed = true;
    for (const stop of this.#inFlight.values()) stop.abort();
  }

  async #send(p: ProposeInput & { fingerprint: string }, signal: AbortSignal): Promise<ProposeResult> {
    const token = this.#previews.peek(p.fingerprint);
    if (token === null) throw new PosError('CONFLICT', PROPOSE_CHANGED);
    const rules = rulesInForce(this.session);
    const { preview, conn, built, masked, method } = await this.#prepare(p, 'run', token);
    if (preview.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', PROPOSE_CHANGED);
    if (signal.aborted) return { proposed: null, error: PROPOSE_STOPPED };
    if (this.#previews.take(p.fingerprint) !== token) throw new PosError('CONFLICT', PROPOSE_CHANGED);
    const body = built.shown.body;
    const done = (outcome: ProposeRun['outcome'], errorKind: string | null, result: ProposeResult): ProposeResult => {
      if (this.#isClosed) return { proposed: null, error: PROPOSE_STOPPED };
      this.session.db.run(
        `INSERT INTO provider_formula_runs (id, kind, config_id, config_label, destination, model, sent_chars, sent_sha256, outcome, error_kind, at, by_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        newId(), p.kind, conn.configId, conn.label, conn.destination, conn.model, body.length, sha256(body), outcome, errorKind, this.session.now(), this.session.actor.name,
      );
      return result;
    };
    let text: string;
    try {
      const reply = await this.ledger.send(conn, built.spec, signal, conn.sendsOutside ? () => assertRulesUnchanged(this.session, rules) : undefined);
      if (reply.truncated && !signal.aborted) return done('unreadable', 'too_large', { proposed: null, error: REPLY_CUT });
      text = reply.text;
    } catch (e) {
      const kind = e instanceof AssistantError ? e.kind : 'network';
      return done('failed', kind, { proposed: null, error: kind === 'cancelled' ? PROPOSE_STOPPED : PROPOSE_FAILED });
    }
    if (signal.aborted) return done('failed', 'cancelled', { proposed: null, error: PROPOSE_STOPPED });
    try {
      if (!this.ledger.unchanged(conn)) throw new PosError('CONFLICT', PROPOSE_CHANGED);
      checkConsent(this.ledger.connection(conn.configId).consent, CONSENT);
    } catch {
      return done('failed', 'bad_request', { proposed: null, error: PROPOSE_CHANGED });
    }
    let proposed: Proposed | null = null;
    try {
      if (text.length <= PROPOSE_REPLY_MAX) {
        // Une étiquette que ce poste n'a pas posée n'entre jamais dans une donnée.
        const reply = masked ? masked.restoreReplyChecked(text) : checkedWithoutMask(p.need, text);
        if (reply.unknown.length > 0) return done('unreadable', 'invalid_response', { proposed: null, error: unknownLabels(reply.unknown) });
        proposed = read(p, reply.text, method);
      }
    } catch {
      // Réponse que la lecture ne supporte pas (listes imbriquées sans fin…) : la demande est partie, sa trace reste due.
      proposed = null;
    }
    return proposed ? done('proposed', null, { proposed, error: null }) : done('unreadable', 'invalid_response', { proposed: null, error: PROPOSE_UNREADABLE });
  }

  /** Envois faits depuis ce poste, du plus récent au plus ancien, sans contenu. */
  runs(): ProposeRun[] {
    return this.session.db
      .all<RunRow>(`SELECT id, kind, config_label, destination, model, sent_chars, outcome, error_kind, at, by_name FROM provider_formula_runs WHERE kind <> 'formula' ORDER BY at DESC, rowid DESC LIMIT ${RUNS_MAX}`)
      .map((r) => ({ id: r.id, kind: r.kind, configLabel: r.config_label, model: r.model, destination: r.destination, at: r.at, byName: r.by_name, sentChars: r.sent_chars, outcome: r.outcome, errorKind: r.error_kind }));
  }
}

function read(p: ProposeInput, reply: string, method: MethodDefinition | null): Proposed | null {
  if (p.kind === 'plan') {
    const plan = readPlanReply(reply, method!);
    return plan && { kind: 'plan', ...plan };
  }
  if (p.kind === 'diagram') {
    const diagram = readDiagramReply(reply, p.diagram);
    return diagram && { kind: 'diagram', ...diagram };
  }
  const proposed = readMethodReply(reply);
  return proposed && { kind: 'method', ...proposed };
}
