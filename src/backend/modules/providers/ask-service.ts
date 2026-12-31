/**
 * Moteur des demandes aux assistants (aperçu, envoi, traces) : le corps envoyé est celui de l'aperçu, une seule fois.
 * Connexion, accords, réglage des données et lectures sont relus après la réponse : si l'un a changé, seule la trace reste.
 * Une trace ne garde jamais la question, la réponse ni le message du fournisseur.
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import type { AiMeasure, AskInput, AskPreview, AskResult, AskRun, AskSendInput } from '../../../core/contracts/api/providers';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { ASK_ASSISTANTS, ASK_PERIMETER_TYPES_MAX, askTask, AssistantError, checkConsent, checkPreviewConsent, DATA_KIND_LABELS, type AskAssistantKind } from '../../../core/providers';
import { checksumOf, sha256 } from '../../util/hash';
import { boardMarks } from '../../workspace/board-marks';
import type { WorkspaceSession } from '../../workspace/session';
import { keptFailureText, mendedReply, readAnswer } from './answer';
import { contextBuilder, type AskContext, type ContextCall } from './contexts';
import { ADMIN_SYSTEM } from './contexts/admin';
import { MEETING_SUMMARY_SYSTEM } from './contexts/meeting';
import { PORTFOLIO_SYSTEM } from './contexts/portfolio';
import { PROJECT_SYSTEM } from './contexts/project';
import type { FailedRunBase, LedgerConnection, LedgerRequest, RunLedger } from './service-support';
import { AnswerStore, ANSWER_NOT_KEPT } from './answers';
import { UNCLEAR_KEPT, unclearNotices } from '../../../core/providers/anonymize-question';
import { maskIfOutside, type MaskedForSend } from './anonymize';
import { CLAIMS_WARNING } from '../../../core/providers/check-claims';
import { gapsOf } from './claims';
import { assertOnlineAllowed, assertRulesUnchanged, forbiddenProjects, previewAlways, rulesInForce } from './project-rules';
import { HISTORY_LEFT_NOTICE } from '../../../core/providers/project-rules';
import type { SaidValue } from '../../../core/providers/anonymize-shapes';
import { withoutCutLabel } from '../../../core/providers/anonymize';
import { REQUEST_STOPPED } from './http';
import { PartialReply, partialAnswer } from '../../../core/providers/stream';
import { estimateOf } from '../../../core/providers/measure';
import { measureAi } from './measure';
import { PreviewMemory } from './preview-memory';
import { retentionNotice } from '../../../core/providers/retention';
import { classNouns, DATA_CLASS_KEYS, sameClasses, type DataClassKey } from '../../../core/providers/data-classes';
import { DATA_CLASS_ASSISTANT, DataClassStore, SETTING_CHANGED_DURING_SEND, type AccordTarget } from './data-classes';
import type { Proposal } from '../../../core/contracts/entities';
import { askProposalExcerpt, readAskProposals, type AskProposalDraft } from '../../../core/providers/ask-proposals';
import { plural } from '../../../core/domain/text';
import { toIsoDate } from '../../../core/domain/dates';

export const ASK_IN_FLIGHT = 'Une demande est déjà en cours.';
/** Question ordinaire, pour connaître la taille d'une demande sur un projet (D-1397) ; elle n'est jamais envoyée. */
const MEASURED_QUESTION = 'Où en est ce projet ?';
export const CHANGED_SINCE_PREVIEW = 'Les données à envoyer ou le réglage ont changé depuis l’aperçu : rien n’a été envoyé. Revoyez l’aperçu puis confirmez.';
const CONNECTION_CHANGED = 'La connexion a été modifiée ou désactivée pendant l’envoi : réponse reçue après l’arrêt de l’envoi, non conservée.';
const CONSENT_LOST = 'L’accord sur les données envoyées a été retiré ou ne couvre plus cette demande pendant l’envoi : réponse reçue après l’arrêt de l’envoi, non conservée.';
const READ_LOST = 'Une donnée de la demande n’a pas pu être relue après l’envoi (projet ou élément retiré) : réponse reçue, non conservée.';
const RECORDING_CONSENT_LOST = 'L’accord d’enregistrement a été retiré, ou la transcription supprimée, pendant l’envoi : réponse reçue après l’arrêt de l’envoi, non conservée.';
const NOT_KEPT = 'aucune réponse gardée';
const RUNS_MAX = 200;
/** Valeurs masquées gardées en mémoire par portée. */
const MASKED_KEPT_MAX = 20_000;
/** Réponses de « Tous les projets » dont les projets sont retenus. */
const ANSWERS_KNOWN_MAX = 1_000;
/** Échange rappelé dont on ne sait plus de quels projets il parle : compté comme un projet interdit dès qu'il y en a un. */
const UNKNOWN_SOURCE = '?';

/** Consigne système fixe de chaque assistant. */
const SYSTEMS: Readonly<Record<AskAssistantKind, string>> = { project: PROJECT_SYSTEM, administration: ADMIN_SYSTEM, 'meeting-summary': MEETING_SUMMARY_SYSTEM, portfolio: PORTFOLIO_SYSTEM };
const maskScope = (p: AskInput): string => projectIdOf(p) ?? 'espace';
/** Projet de la demande ; `null` pour l'Administration et « Tous les projets » (l'espace). */
const projectIdOf = (p: AskInput): string | null => ('projectId' in p ? p.projectId : null);
/**
 * Assistants dont le contexte suit le réglage des données (T15) : le Projet, et « Tous les projets » (D-354 : extraits de
 * textes longs et montants seulement si leurs classes sont cochées et couvertes par l'accord de la connexion).
 */
const usesClasses = (assistant: string): boolean => assistant === DATA_CLASS_ASSISTANT || assistant === 'portfolio';
/** Classes du réglage qui concernent cet assistant : toutes pour le Projet ; textes longs et montants pour « Tous les projets » (aucun champ personne n'y part). */
const PORTFOLIO_CLASSES: readonly DataClassKey[] = ['project.long-text', 'project.amounts'];
const classesFor = (assistant: string, setting: readonly DataClassKey[]): DataClassKey[] =>
  !usesClasses(assistant) ? [] : assistant === 'portfolio' ? setting.filter((k) => PORTFOLIO_CLASSES.includes(k)) : [...setting];
type AskRunFilter = { projectId?: string | undefined; configId?: string | undefined; assistant?: string | undefined };

/** Ligne de `provider_runs` d'une demande, avec le libellé de sa connexion. */
interface AskRunRow {
  id: string;
  config_id: string;
  config_label: string | null;
  project_id: string | null;
  assistant: string;
  task: string;
  at: string;
  by_name: string;
  destination: string;
  model: string;
  outcome: 'answered' | 'failed';
  error_kind: string | null;
  sent_chars: number;
  warnings: string;
  /** Classes parties (`providers.0008_runs_classes`) : JSON de clés ; `NULL` sans objet ou pour une trace d'avant. */
  classes: string | null;
  /** Propositions créées par l'envoi (D-324) : JSON d'identifiants. */
  proposal_ids: string;
}

/**
 * Classes lues de la trace (AP-FIN-B2). Une valeur que Project OS n'a pas pu écrire (texte illisible, forme inattendue,
 * clé inconnue de cette version) donne `null` (« on ne sait pas ») : jamais une liste réduite qui dirait moins que ce
 * qui est parti, jamais la valeur elle-même. Ordre fixe, sans doublon.
 */
function runClasses(stored: string | null): DataClassKey[] | null {
  if (stored === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(stored);
  } catch {
    return null;
  }
  if (!Array.isArray(value) || !value.every((k) => typeof k === 'string' && (DATA_CLASS_KEYS as readonly string[]).includes(k))) return null;
  return DATA_CLASS_KEYS.filter((k) => (value as string[]).includes(k));
}

/** Fin du résumé d'historique d'un envoi de l'assistant Projet : classes du réglage jointes (noms seulement, aucune valeur). */
const classesSentLabel = (classes: readonly DataClassKey[]): string =>
  classes.length ? `données du réglage jointes à l’envoi : ${classNouns(classes)}` : 'aucune donnée du réglage jointe à l’envoi';

/** Nombre d'identifiants d'une liste JSON gardée dans la trace ; 0 si elle est illisible. */
function countIds(stored: string | null): number {
  try {
    const v: unknown = JSON.parse(stored ?? '[]');
    return Array.isArray(v) ? v.length : 0;
  } catch {
    return 0;
  }
}

/** Désignation d'un changement dans un avertissement rendu à l'appelant. */
const draftLabel = (d: AskProposalDraft): string => (d.kind === 'create' ? `« ${d.title} »` : `[${d.ref}]`);

/** Connexion vue par l'accord par classe : destination et date de son accord général. */
const accordTarget = (conn: LedgerConnection): AccordTarget => ({ configId: conn.configId, destination: conn.destination, consentAt: conn.consent?.at ?? null });

interface Prepared {
  preview: AskPreview;
  conn: LedgerConnection;
  built: LedgerRequest;
  context: AskContext;
  /** Masquage de cette demande (IA-ANON) : en mémoire le temps de l'appel, jamais gardé ; `null` sans masquage. */
  masked: MaskedForSend | null;
  token: string;
  /** Projets dont des données partent. */
  projectIds: readonly string[];
  /** Règles de l'IA lues pour cette demande (D-1010, D-1012). */
  rules: string;
}

/** Réponse qui arrive : de quoi la montrer pendant l'attente (D-1395). En mémoire seulement, oubliée avec la demande. */
interface Arriving {
  prepared: Prepared;
  asked: AskSendInput;
  reply: PartialReply;
}

export class AskService {
  /** Demandes en cours, par connexion (une seule à la fois), avec de quoi les arrêter (D-582). */
  readonly #inFlight = new Map<string, AbortController>();
  /** Réponses en train d'arriver, par connexion. */
  readonly #arriving = new Map<string, Arriving>();
  /** Réponses gardées (T6) : seule l'écriture sert ici ; la lecture est celle de `providers.answers` (index.ts). */
  readonly answers: AnswerStore;
  /** Réglage des données envoyées à l'IA et accords par classe (T15) : lus ici, jamais écrits. */
  readonly dataClasses: DataClassStore;
  /**
   * Ce qui a été masqué pour chaque portée (un projet, ou l'Espace de travail), en mémoire seulement : les échanges rappelés dans une demande
   * suivante portent les vraies valeurs, sans les mots qui les annonçaient (D-845). Oublié à la fermeture de l'espace.
   */
  readonly #masked = new Map<string, Map<string, SaidValue>>();
  /**
   * Réponses de « Tous les projets » → projets dont des données étaient jointes, eux et les échanges rappelés compris (D-1010), en mémoire. Une
   * réponse inconnue peut parler de n'importe quel projet.
   */
  readonly #drawnFrom = new Map<string, readonly string[]>();
  /** Jetons de délimiteur des aperçus faits, par empreinte (usage unique, D-344). */
  readonly #previews = new PreviewMemory<string>();

  constructor(
    readonly session: WorkspaceSession,
    /** Registre des envois de `ProviderService` (seul accès aux connexions, aux clés et aux traces). */
    readonly ledger: RunLedger,
    /** Appel d'API par le dispatcher. */
    readonly call: <M extends ApiMethod>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>,
  ) {
    this.answers = new AnswerStore(session, call as never);
    this.dataClasses = new DataClassStore(session);
  }

  /** Échanges rappelés sans ceux qui peuvent parler d'un projet interdit aux IA en ligne. Un échange entier part ou reste. */
  #withoutForbidden(p: AskInput, forbidden: ReadonlySet<string>): { input: AskInput; left: number } {
    if (p.assistant !== 'portfolio' || !p.history?.length || forbidden.size === 0) return { input: p, left: 0 };
    const history = p.history.filter((h) => this.#drawnFrom.get(sha256(h.answer))?.every((id) => id !== UNKNOWN_SOURCE && !forbidden.has(id)) === true);
    return { input: { ...p, history }, left: p.history.length - history.length };
  }

  async #prepare(asked: AskInput, moment: 'preview' | 'run', token?: string): Promise<Prepared> {
    const conn = this.ledger.connection(asked.configId);
    const rules = rulesInForce(this.session);
    const forbidden = conn.sendsOutside ? forbiddenProjects(this.session) : new Set<string>();
    const { input: p, left } = this.#withoutForbidden(asked, forbidden);
    // Accord par assistant et par genre : avant toute lecture de donnée et avant la clé (T3).
    if (moment === 'run') checkConsent(conn.consent, { assistant: p.assistant, task: p.task });
    else checkPreviewConsent(conn.consent, { assistant: p.assistant, task: p.task });
    // Classes cochées par l'administrateur (T15), pour le seul assistant Projet : l'accord de la connexion doit les
    // couvrir toutes, avant toute lecture de donnée ; sinon refus (jamais un envoi réduit en silence).
    const classes = classesFor(p.assistant, this.dataClasses.setting().classes);
    this.dataClasses.check(accordTarget(conn), classes);
    assertOnlineAllowed(this.session, { sendsOutside: conn.sendsOutside, projectId: projectIdOf(p) });
    const context = await contextBuilder(p.assistant).build(p, this.call as unknown as ContextCall, { ...(token ? { token } : {}), classes, today: toIsoDate(new Date(this.session.clockNow())), without: forbidden, marksIn: (id) => boardMarks(this.session, this.session.projects.get(id)) });
    const projectIds = context.projectIds ?? [projectIdOf(p)].filter((id): id is string => id !== null);
    // Masquage avant l'envoi (chantier IA-ANON, étape 1) : pour une connexion hors du poste, le texte entier (données et
    // question) part sous étiquettes ; les références citées et les balises restent. La table n'est jamais gardée : elle
    // est recalculée à l'envoi (étiquettes déterministes). L'Administration envoie des clés et des libellés de méthode
    // **et la question libre de la personne** : seule la question est masquée (relance 2 ; le paquet de méthode est de la
    // structure, comme pour la formule et le remplissage), sans projet (noms de la liste des personnes et des comptes,
    // courriels, téléphones, adresses, IBAN, montants avec devise).
    const masked = await maskIfOutside(this.session, this.call as unknown as ContextCall, { sendsOutside: conn.sendsOutside, projectId: context.projectIds ?? projectIdOf(p) }, context.text, [...context.entries.map((e) => `[${e.ref}]`), ...(context.protect ?? [])], { questionOnly: p.assistant === 'administration' }, 'history' in p && p.history?.length ? [...(this.#masked.get(maskScope(p))?.values() ?? [])] : []);
    const built = this.ledger.chatRequest(conn, { system: SYSTEMS[p.assistant], messages: [{ role: 'user', content: masked ? masked.text : context.text }], maxTokens: conn.maxTokens });
    const retention = retentionNotice(built.shown.body, conn.sendsOutside);
    const definition = ASK_ASSISTANTS.find((a) => a.kind === p.assistant)!;
    const taskKinds = askTask(p.task)!.kinds;
    const fingerprint = checksumOf({ config: [conn.configId, conn.rev], url: built.shown.url, body: built.shown.body, projectId: projectIdOf(p), task: p.task, ...(usesClasses(p.assistant) ? { classes } : {}) });
    const preview: AskPreview = {
      config: { id: conn.configId, label: conn.label, providerLabel: conn.providerLabel, model: conn.model, destination: conn.destination, sendsOutside: conn.sendsOutside },
      assistant: { kind: p.assistant, label: definition.label },
      task: { key: p.task, label: askTask(p.task)!.label },
      projectId: projectIdOf(p),
      dataKinds: taskKinds.map((key) => ({ key, label: DATA_KIND_LABELS[key] })),
      classes: DATA_CLASS_KEYS.filter((k) => context.classes?.includes(k)),
      sent: context.sent,
      notSent: context.notSent,
      // Mentions d'IA-ANON : étiquettes posées (étape 1), puis ce que le corps porte sur la conservation (« store: false », effet non vérifié ; étape 2).
      notices: [...(left ? [HISTORY_LEFT_NOTICE(left)] : []), ...context.notices, ...(masked ? [...unclearNotices(masked.unclear), ...masked.notices] : []), ...(retention ? [retention] : [])],
      masked: masked ? masked.counts : null,
      mustShow: conn.sendsOutside && previewAlways(this.session, projectIds),
      request: built.shown,
      size: built.shown.body.length,
      costs: conn.costs,
      fingerprint,
    };
    return { preview, conn, built, context, masked, projectIds, rules, token: context.text.match(/<donnees-([0-9A-Za-z]+)>/)?.[1] ?? '' };
  }

  async askPreview(p: AskInput): Promise<AskPreview> {
    const prepared = await this.#prepare(p, 'preview');
    this.#previews.remember(prepared.preview.fingerprint, prepared.token);
    return prepared.preview;
  }

  async ask(p: AskSendInput): Promise<AskResult> {
    return this.#alone(p.configId, (signal) => this.#send(p, signal));
  }

  async #alone<T>(configId: string, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
    // Contrôle et prise sans attente entre les deux : deux envois simultanés ne passent jamais tous les deux (A12).
    if (this.#inFlight.has(configId)) throw new PosError('CONFLICT', ASK_IN_FLIGHT);
    const stop = new AbortController();
    this.#inFlight.set(configId, stop);
    try {
      return await work(stop.signal);
    } finally {
      this.#inFlight.delete(configId);
      this.#arriving.delete(configId);
    }
  }

  /** Mesure d'une IA de ce poste (D-1397) : une demande à la fois, comme pour une question. */
  async measure(p: { configId: string; projectId?: string | undefined }): Promise<AiMeasure> {
    return this.#alone(p.configId, async (signal) => {
      const conn = this.ledger.connection(p.configId);
      const m = await measureAi(this.ledger, conn, signal);
      const chars = p.projectId ? await this.#questionChars(p.configId, p.projectId) : null;
      return { model: conn.model, ...m, project: chars === null ? null : estimateOf(m.speed, chars, m.context) };
    });
  }

  /** Taille d'une question sur un projet, telle qu'elle partirait ; `null` si elle ne peut pas partir. */
  async #questionChars(configId: string, projectId: string): Promise<number | null> {
    try {
      const { method } = await this.call('projects.get', { id: projectId });
      // Tous les types, comme la conversation à son ouverture.
      const typeKeys = method.definition.objectTypes.map((t) => t.key).slice(0, ASK_PERIMETER_TYPES_MAX);
      const { context } = await this.#prepare({ configId, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys }, question: MEASURED_QUESTION }, 'preview');
      return SYSTEMS.project.length + context.text.length;
    } catch (e) {
      if (e instanceof PosError) return null;
      throw e;
    }
  }

  /** Texte déjà arrivé, avec les vraies valeurs ; rien dès que la connexion ou l'accord a changé, comme pour la réponse entière. */
  askPartial(p: { configId: string; fingerprint: string }): { text: string | null } {
    const now = this.#arriving.get(p.configId);
    if (!now || now.asked.fingerprint !== p.fingerprint || this.#inFlight.get(p.configId)?.signal.aborted) return { text: null };
    const { conn, context, masked } = now.prepared;
    if (this.#lost(conn, now.asked, context.classes ?? [])) return { text: null };
    const text = partialAnswer(now.reply.text);
    return { text: (masked ? masked.restore(withoutCutLabel(text)) : text) || null };
  }

  /** Ce qui, depuis le départ, interdit de rendre la réponse : connexion, accord, réglage des données et accord par classe relus (T15). */
  #lost(conn: LedgerConnection, p: AskInput, applied: readonly DataClassKey[]): string | null {
    if (!this.ledger.unchanged(conn)) return CONNECTION_CHANGED;
    try {
      checkConsent(this.ledger.connection(conn.configId).consent, { assistant: p.assistant, task: p.task });
    } catch {
      return CONSENT_LOST;
    }
    if (!applied.length) return null;
    try {
      const now = this.dataClasses.setting().classes;
      const covered = applied.every((k) => now.includes(k)) && !this.dataClasses.missing(accordTarget(this.ledger.connection(conn.configId)), applied).length;
      return covered ? null : SETTING_CHANGED_DURING_SEND;
    } catch {
      return SETTING_CHANGED_DURING_SEND;
    }
  }

  /** Arrêt de la demande en cours sur une connexion (D-582) ; faux s'il n'y en a pas. Rien n'est effacé ni modifié. */
  cancelAsk(p: { configId: string }): { cancelled: boolean } {
    const stop = this.#inFlight.get(p.configId);
    stop?.abort();
    return { cancelled: stop !== undefined };
  }

  /** Fermeture de l'espace : aucune demande (ni programme Claude Code) ne lui survit. */
  dispose(): void {
    for (const stop of this.#inFlight.values()) stop.abort();
    this.#arriving.clear();
    this.#masked.clear();
    this.#drawnFrom.clear();
  }

  #drawn(answer: string, projectIds: readonly string[]): void {
    const key = sha256(answer);
    // Deux réponses du même texte : ce que l'une ou l'autre a lu.
    this.#drawnFrom.set(key, [...new Set([...(this.#drawnFrom.get(key) ?? []), ...projectIds])]);
    for (const old of this.#drawnFrom.keys()) {
      if (this.#drawnFrom.size <= ANSWERS_KNOWN_MAX) break;
      this.#drawnFrom.delete(old);
    }
  }

  #remember(scope: string, said: readonly SaidValue[]): void {
    const kept = this.#masked.get(scope) ?? new Map<string, SaidValue>();
    for (const v of said) {
      const key = `${v.kind}|${v.text}`;
      // Le plus récent en dernier : au-delà de la borne, les plus anciens sont oubliés.
      kept.delete(key);
      kept.set(key, v);
    }
    for (const key of kept.keys()) {
      if (kept.size <= MASKED_KEPT_MAX) break;
      kept.delete(key);
    }
    this.#masked.set(scope, kept);
  }

  async #send(p: AskSendInput, signal: AbortSignal): Promise<AskResult> {
    const token = this.#previews.peek(p.fingerprint);
    // Les refus d'accord passent avant le constat d'un aperçu inconnu : leur message dit quoi faire ; ils ne
    // consomment pas l'aperçu (D-344).
    const prepared = await this.#prepare(p, 'run', token ?? undefined);
    if (!token || prepared.preview.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', CHANGED_SINCE_PREVIEW);
    if (this.#previews.take(p.fingerprint) !== token) throw new PosError('CONFLICT', CHANGED_SINCE_PREVIEW);
    const { preview, conn, built, context, masked, projectIds } = prepared;
    // Garde d'envoi propre à l'assistant (accord d'enregistrement), avant tout réseau.
    const stopBefore = context.sendGuard ? await context.sendGuard(this.call as unknown as ContextCall) : null;
    if (stopBefore) throw new PosError('CONFLICT', `${stopBefore} Rien n’a été envoyé.`);
    const body = built.shown.body;
    const runId = newId();
    const base: FailedRunBase = {
      id: runId,
      config_id: conn.configId,
      project_id: projectIdOf(p),
      assistant: p.assistant,
      task: p.task,
      by_name: this.session.actor.name,
      destination: conn.destination,
      model: conn.model,
      sent_chars: body.length,
      sent_sha256: sha256(body),
      usage: null,
      // Résumé d'historique d'un échec : les classes du réglage jointes à cet envoi y sont nommées (assistant Projet).
      labels: { assistant: preview.assistant.label, config: conn.label, nothingKept: usesClasses(p.assistant) ? `${NOT_KEPT} ; ${classesSentLabel(context.classes ?? [])}` : NOT_KEPT },
    };
    const fail = (raw: AssistantError, usage: string | null = null): AskResult => {
      const { shown } = this.ledger.recordFailedRun({ ...base, usage }, raw);
      return { run: this.#runById(runId), answer: null, error: shown, warnings: [], proposals: [] };
    };

    // Relecture juste avant l'envoi (T15, relance 1) : le réglage a été lu au début de la préparation, puis le contexte a
    // attendu des lectures. Connexion, accord général, réglage et accord par classe sont relus ici, puis sans aucune attente
    // au départ (le lieu du modèle vient d'être demandé, D-1485) : un réglage qui n'est plus celui du contexte (classe décochée,
    // ou cochée en plus), ou un accord qui ne le couvre plus, et rien ne part.
    const assertAgreed = () => {
      if (!usesClasses(p.assistant)) return;
      const fresh = this.ledger.connection(conn.configId);
      checkConsent(fresh.consent, { assistant: p.assistant, task: p.task });
      const sentClasses = context.classes ?? [];
      if (!this.ledger.unchanged(conn) || !sameClasses(classesFor(p.assistant, this.dataClasses.setting().classes), sentClasses)) throw new PosError('CONFLICT', CHANGED_SINCE_PREVIEW);
      this.dataClasses.check(accordTarget(fresh), sentClasses);
    };
    assertAgreed();

    // Interdiction posée ou mot ajouté pendant la préparation (D-1010, D-1012) : relus sans attente avant l'envoi.
    if (conn.sendsOutside) {
      assertOnlineAllowed(this.session, { sendsOutside: true, projectId: projectIds });
      if (rulesInForce(this.session) !== prepared.rules) throw new PosError('CONFLICT', CHANGED_SINCE_PREVIEW);
    }

    // Arrêt demandé pendant la préparation : rien ne part, aucune trace d'envoi.
    if (signal.aborted) throw new PosError('CANCELLED', 'Demande arrêtée : rien n’a été envoyé.');

    if (masked) this.#remember(maskScope(p), masked.said);
    let reply: Awaited<ReturnType<RunLedger['send']>>;
    // Un résumé de réunion suit l'accord d'enregistrement, relu à la fin seulement : rien ne s'en montre avant.
    const arriving = context.sendGuard ? null : new PartialReply();
    if (arriving) this.#arriving.set(conn.configId, { prepared, asked: p, reply: arriving });
    try {
      reply = await this.ledger.send(conn, built.spec, signal, () => {
        try {
          assertAgreed();
        } catch (e) {
          throw new AssistantError('bad_request', errorMessages(e).join(' '));
        }
        if (conn.sendsOutside) assertRulesUnchanged(this.session, prepared.rules);
      }, arriving ? (chunk) => arriving.push(chunk) : undefined);
    } catch (e) {
      // Une erreur que le registre ne classe pas : seul un texte fixe est gardé (jamais son message).
      return fail(e instanceof AssistantError ? e : new AssistantError('network', errorMessages(e).join(' '), null, keptFailureText(e)));
    }
    const usage = JSON.stringify(reply.usage);

    // Relectures après la réponse : connexion, accord, lectures notées. Sinon : trace seule.
    const applied = context.classes ?? [];
    const lost = this.#lost(conn, p, applied);
    if (lost) return fail(new AssistantError('bad_request', lost), usage);
    try {
      for (const r of context.reads) await (this.call as (m: string, params: unknown) => Promise<unknown>)(r.method, r.params);
    } catch {
      return fail(new AssistantError('bad_request', READ_LOST), usage);
    }

    if (context.sendGuard) {
      let stopAfter: string | null;
      try {
        stopAfter = await context.sendGuard(this.call as unknown as ContextCall);
      } catch {
        stopAfter = RECORDING_CONSENT_LOST;
      }
      if (stopAfter) return fail(new AssistantError('bad_request', RECORDING_CONSENT_LOST), usage);
    }
    // Arrêt demandé pendant les relectures : la réponse reçue n'est ni rendue ni gardée. Aucune attente ensuite.
    if (signal.aborted) return fail(new AssistantError('cancelled', REQUEST_STOPPED), usage);

    const summary = p.assistant === 'meeting-summary';
    // Réponse retraduite sur le poste avant toute lecture (IA-ANON) : la réponse rendue et la réponse gardée portent les vraies valeurs.
    const mended = summary ? null : mendedReply(reply.text);
    const written = mended?.text ?? (masked && reply.truncated ? withoutCutLabel(reply.text) : reply.text);
    const restored = masked ? masked.restore(written) : written;
    const read = readAnswer(restored, { entries: context.entries, partialNotice: context.partialNotice, assistant: p.assistant, mended, ...(summary ? { plain: true } : {}), ...(reply.truncated ? { truncated: true } : {}) });
    if (!read.ok) return fail(read.error, usage);
    const { answer } = read;
    // La réponse est relue contre les éléments qu'elle cite (D-1013) : lectures de ce poste, rien ne part.
    const gaps = summary ? new Map<string, string[]>() : await gapsOf(this.session, this.call as unknown as ContextCall, answer.text, answer.sources, this.session.today());
    const sources = answer.sources.map((s) => (gaps.has(s.ref) ? { ...s, gaps: gaps.get(s.ref)! } : s));
    if (gaps.size) answer.warnings.push(CLAIMS_WARNING([...gaps.values()].flat().length));
    // Redit avec la réponse : l'aperçu ne revient pas à chaque question (D-1487).
    const unclear = unclearNotices(masked?.unclear ?? []);
    answer.warnings.push(...unclear);
    if (signal.aborted) return fail(new AssistantError('cancelled', REQUEST_STOPPED), usage);
    if (p.assistant === 'portfolio') this.#drawn(answer.text, [...projectIds, ...(p.history ?? []).flatMap((h) => this.#drawnFrom.get(sha256(h.answer)) ?? [UNKNOWN_SOURCE])]);
    // Changements proposés (D-324) : lus dans la même réponse retraduite, seulement quand les consignes sont parties.
    const changes = context.proposable && context.projectId
      ? readAskProposals(restored, { method: context.proposable.method, today: this.session.today(), entries: context.entries, people: context.proposable.people })
      : { drafts: [], warnings: [], dropped: 0 };
    // Réponse gardée après l'envoi réussi : si l'écriture échoue, la réponse est rendue avec
    // l'avertissement « non gardée » (jamais perdue en silence) et la trace d'envoi est conservée, sans le message d'erreur.
    const warnings = [...answer.warnings];
    const at = this.session.now();
    let keptId: string | null = null;
    try {
      // Le résumé d'une réunion n'est jamais gardé ici : un texte dérivé de la transcription ne survit que là où la
      // personne l'a repris (le brouillon du compte rendu) et n'échappe pas à la conservation.
      if (!summary) {
        keptId = this.answers.keep({
          runId,
          scopeProjectId: projectIdOf(p),
          byName: this.session.actor.name,
          assistant: p.assistant,
          task: p.task,
          question: 'question' in p ? p.question : '',
          answer: { text: answer.text, sources, notices: answer.notices },
          warnings: answer.warnings,
          reads: context.reads,
          at,
        });
      }
    } catch {
      warnings.push(ANSWER_NOT_KEPT);
    }
    // Avertissements des changements : complets pour l'appelant (ils citent titres et références tirés de la réponse),
    // sous une forme fixe et comptée dans la trace (jamais un contenu de la réponse, AP-FIN-C).
    const callerWarnings = [...warnings, ...changes.warnings];
    const keptWarnings = [...warnings.filter((w) => !unclear.includes(w)), ...(unclear.length ? [UNCLEAR_KEPT] : [])];
    const proposals: Proposal[] = [];
    try {
      // Trace et classes parties en une transaction (AP-FIN-B2) : pour l'assistant Projet, les clés des classes du
      // réglage jointes à cet envoi (`[]` : le minimum seul), jamais une valeur ; `NULL` pour les autres assistants.
      // Les changements proposés deviennent des propositions du noyau dans la même transaction (D-324, D-08).
      const write = () =>
        this.session.tx(() => {
          let refused = 0;
          for (const d of changes.drafts) {
            // Transaction imbriquée (point de sauvegarde) : un refus ne retire que ce changement.
            try {
              proposals.push(this.session.tx(() => this.#propose(context.projectId!, d)));
            } catch (e) {
              // Toute erreur ne retire que ce changement (point de sauvegarde annulé) : la réponse, déjà reçue, est gardée.
              refused++;
              callerWarnings.push(`${draftLabel(d)} : changement non proposé (${PosError.is(e) ? errorMessages(e).join(' ; ') : 'erreur inattendue'}).`);
            }
          }
          const notProposed = refused + changes.dropped;
          if (notProposed) keptWarnings.push(`${plural(notProposed, 'changement proposé par l’assistant écarté', 'changements proposés par l’assistant écartés')}.`);
          this.ledger.insertRun({
            ...base,
            at,
            outcome: 'answered',
            error: null,
            error_kind: null,
            proposal_ids: JSON.stringify(proposals.map((x) => x.id)),
            warnings: JSON.stringify(keptWarnings),
            usage,
          });
          if (usesClasses(p.assistant)) this.session.db.run('UPDATE provider_runs SET classes = ? WHERE id = ?', JSON.stringify(DATA_CLASS_KEYS.filter((k) => applied.includes(k))), runId);
        });
      if (changes.drafts.length) {
        const label = `Assistant IA (${conn.providerLabel}, modèle ${conn.model})`;
        this.session.runServiceOperation({ kind: 'assistant', operationId: runId, accountId: this.session.actor.id, accountName: this.session.actor.name, label }, write);
      } else {
        write();
      }
    } catch (e) {
      proposals.length = 0;
      // Pas de réponse gardée orpheline d'une trace qui n'a pas pu être écrite.
      if (keptId) {
        try {
          this.session.db.run('DELETE FROM provider_answers WHERE id = ?', keptId);
        } catch {
          // Rien de plus à faire : l'erreur d'origine remonte.
        }
      }
      throw e;
    }
    return {
      run: this.#runById(runId),
      answer: { text: answer.text, sources, notices: answer.notices },
      error: null,
      warnings: callerWarnings,
      proposals,
    };
  }

  /** Proposition du noyau pour un changement lu (D-324) : la révision de l'élément visé est lue maintenant. */
  #propose(projectId: string, d: AskProposalDraft): Proposal {
    const base = { projectId, sourceKind: 'ai', sourceId: null, sourceExcerpt: askProposalExcerpt(d.reason) };
    if (d.kind === 'create') return this.session.proposals.create({ ...base, targetTypeKey: d.typeKey, payload: { title: d.title, fields: d.fields } });
    const item = this.session.items.get(d.itemId);
    if (item.projectId !== projectId || item.deletedAt) throw new PosError('VALIDATION', 'L’élément visé n’est plus dans le projet.');
    if (d.kind === 'transition') return this.session.proposals.create({ ...base, kind: 'transition', itemId: item.id, baseRev: item.rev, to: d.to });
    return this.session.proposals.create({ ...base, kind: 'update', itemId: item.id, baseRev: item.rev, payload: { fields: d.fields } });
  }

  /** Traces des demandes, sans contenu ; celles d'un projet absent de ce poste ne sont pas listées. */
  async askRuns(p: AskRunFilter): Promise<AskRun[]> {
    if (p.projectId) await this.call('projects.get', { id: p.projectId });
    const where = ['r.task IS NOT NULL'];
    const args: unknown[] = [];
    if (p.configId) {
      where.push('r.config_id = ?');
      args.push(p.configId);
    }
    if (p.assistant) {
      where.push('r.assistant = ?');
      args.push(p.assistant);
    }
    if (p.projectId) {
      where.push('r.project_id = ?');
      args.push(p.projectId);
    }
    const rows = this.session.db.all<AskRunRow>(
      `SELECT r.id, r.config_id, c.label AS config_label, r.project_id, r.assistant, r.task, r.at, r.by_name, r.destination, r.model, r.outcome, r.error_kind, r.sent_chars, r.warnings, r.classes, r.proposal_ids
       FROM provider_runs r LEFT JOIN provider_configs c ON c.id = r.config_id
       WHERE ${where.join(' AND ')} ORDER BY r.at DESC, r.rowid DESC`,
      ...args,
    );
    // Projet lu une fois ; un projet disparu ou illisible n'est pas listé.
    const readable = new Map<string, boolean>();
    const mayRead = async (projectId: string): Promise<boolean> => {
      if (!readable.has(projectId)) {
        let ok = false;
        try {
          await this.call('projects.get', { id: projectId });
          ok = true;
        } catch {
          ok = false;
        }
        readable.set(projectId, ok);
      }
      return readable.get(projectId)!;
    };
    const out: AskRun[] = [];
    for (const row of rows) {
      if (row.project_id !== null && !(await mayRead(row.project_id))) continue;
      out.push(this.#view(row));
      if (out.length >= RUNS_MAX) break;
    }
    return out;
  }

  #runById(id: string): AskRun {
    const row = this.session.db.get<AskRunRow>(
      `SELECT r.id, r.config_id, c.label AS config_label, r.project_id, r.assistant, r.task, r.at, r.by_name, r.destination, r.model, r.outcome, r.error_kind, r.sent_chars, r.warnings, r.classes, r.proposal_ids
       FROM provider_runs r LEFT JOIN provider_configs c ON c.id = r.config_id WHERE r.id = ?`,
      id,
    );
    if (!row) throw new PosError('NOT_FOUND', 'Trace introuvable.');
    return this.#view(row);
  }

  #view(row: AskRunRow): AskRun {
    let warnings = 0;
    try {
      const parsed: unknown = JSON.parse(row.warnings);
      warnings = Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      warnings = 0;
    }
    return {
      id: row.id,
      configId: row.config_id,
      configLabel: row.config_label ?? '',
      projectId: row.project_id,
      assistant: row.assistant as AskAssistantKind,
      task: row.task as AskRun['task'],
      at: row.at,
      by: row.by_name,
      destination: row.destination,
      model: row.model,
      outcome: row.outcome,
      errorKind: row.error_kind as AskRun['errorKind'],
      counts: { sentChars: row.sent_chars, warnings, proposals: countIds(row.proposal_ids) },
      classes: runClasses(row.classes),
    };
  }
}
