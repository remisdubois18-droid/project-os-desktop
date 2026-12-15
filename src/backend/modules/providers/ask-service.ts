/**
 * Moteur des demandes aux assistants « Projet » et « Administration » (UC-41 ; fiche `assistants-projet-admin` v14.2).
 *
 * - **Projet** (tranche T1b) : `askPreview` montre l'aperçu exact (éléments, requête, mention fixe, coûts), `ask` envoie
 *   par le registre des envois (`RunLedger` : connexion, requête avec la clé liée à l'adresse, envoi, relecture,
 *   épuration, traces), lit la réponse par `readAnswer` et ne trace que des compteurs, `askRuns` liste les traces des
 *   projets que le compte lit en entier. Aucun `assertWritable` : une demande ne modifie pas le projet. Le contexte est
 *   assemblé côté serveur (`contexts/project.ts`) selon les droits du compte appelant.
 * - **Administration** (tranche T2) : même chemin, contexte assemblé par `contexts/admin.ts` (versions publiées des
 *   méthodes, liste blanche de `admin-context.ts`) ; la demande vise l'espace : aucun projet dans l'aperçu, la trace, la
 *   réponse gardée (portée nulle) ni l'historique.
 *
 * Sécurité des envois : accord par assistant contrôlé avant tout réseau puis relu après la réponse ; corps envoyé =
 * aperçu (le jeton du délimiteur de l'aperçu est repris à l'envoi, une seule fois) ; une seule demande en cours par
 * compte et connexion ; connexion, accord, compte et lectures relus après la réponse (sinon trace seule) ; la clé ne
 * sort jamais du registre (`spec` va tel quel à `send`) ; une trace ne garde que le texte fixe `kept`, jamais le message
 * du fournisseur, la question ni la réponse.
 *
 * Données choisies par l'administrateur (tranche T15) : pour l'assistant Projet (et « Tous les projets », D-354, qui n'en
 * reprend que les textes longs et les montants), les classes cochées dans le réglage
 * (`data-classes.ts`) sont lues à chaque aperçu et à chaque envoi ; une classe cochée que l'accord de la connexion ne
 * couvre pas refuse la demande avant toute lecture de donnée et avant tout réseau ; les classes entrent dans l'empreinte
 * (un réglage changé depuis l'aperçu refuse l'envoi) ; le réglage, l'accord général et l'accord par classe sont **relus
 * juste avant l'envoi**, après les lectures asynchrones du contexte et sans attente entre cette relecture et l'appel du
 * registre (un réglage différent de celui du contexte, ou un accord qui ne le couvre plus : refus, rien ne part) ; ils
 * sont relus encore après la réponse (sinon trace seule). La trace d'échec nomme les classes jointes à l'envoi (noms de
 * classe seulement, jamais une valeur). Sans réglage : aucune classe, le minimum seul. La trace d'un envoi réussi garde
 * les clés des classes parties (`AskRun.classes`, AP-FIN-B2) ; `null` pour les autres assistants et les échecs.
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import type { AskInput, AskPreview, AskResult, AskRun, AskSendInput } from '../../../core/contracts/api/providers';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { ASK_ASSISTANTS, askTask, AssistantError, checkConsent, checkPreviewConsent, DATA_KIND_LABELS, type AskAssistantKind } from '../../../core/providers';
import { checksumOf, sha256 } from '../../util/hash';
import type { WorkspaceSession } from '../../workspace/session';
import { keptFailureText, readAnswer } from './answer';
import { contextBuilder, type AskContext, type ContextCall } from './contexts';
import { ADMIN_SYSTEM } from './contexts/admin';
import { MEETING_SUMMARY_SYSTEM } from './contexts/meeting';
import { PORTFOLIO_SYSTEM } from './contexts/portfolio';
import { PROJECT_SYSTEM } from './contexts/project';
import type { FailedRunBase, LedgerConnection, LedgerRequest, RunLedger } from './service-support';
import { AnswerStore, ANSWER_NOT_KEPT, ANSWERS_PICK_ACCOUNT } from './answers';
import { maskIfOutside, type MaskedForSend } from './anonymize';
import { PreviewMemory } from './preview-memory';
import { retentionNotice } from '../../../core/providers/retention';
import { classNouns, DATA_CLASS_KEYS, sameClasses, type DataClassKey } from '../../../core/providers/data-classes';
import { DATA_CLASS_ASSISTANT, DataClassStore, SETTING_CHANGED_DURING_SEND, type AccordTarget } from './data-classes';
import type { Proposal } from '../../../core/contracts/entities';
import { askProposalExcerpt, readAskProposals, type AskProposalDraft } from '../../../core/providers/ask-proposals';
import { plural } from '../../../core/domain/text';
import { toIsoDate } from '../../../core/domain/dates';

export const ASK_PICK_ACCOUNT = ANSWERS_PICK_ACCOUNT;
export const ASK_IN_FLIGHT = 'Une demande est déjà en cours.';
const CHANGED_SINCE_PREVIEW = 'Les données à envoyer ou le réglage ont changé depuis l’aperçu : rien n’a été envoyé. Revoyez l’aperçu puis confirmez.';
const CONNECTION_CHANGED = 'La connexion a été modifiée ou désactivée pendant l’envoi : réponse reçue après l’arrêt de l’envoi, non conservée.';
const CONSENT_LOST = 'L’accord sur les données envoyées a été retiré ou ne couvre plus cette demande pendant l’envoi : réponse reçue après l’arrêt de l’envoi, non conservée.';
const ACCOUNT_CHANGED = 'Le compte de ce poste a changé pendant l’envoi : réponse reçue après l’arrêt de l’envoi, non conservée.';
const READ_LOST = 'Un droit de lecture a été retiré pendant l’envoi : réponse reçue après l’arrêt de l’envoi, non conservée.';
const RECORDING_CONSENT_LOST = 'L’accord d’enregistrement a été retiré, ou la transcription supprimée, pendant l’envoi : réponse reçue après l’arrêt de l’envoi, non conservée.';
const NOT_KEPT = 'aucune réponse gardée';
const RUNS_MAX = 200;

/** Consigne système fixe de chaque assistant. */
const SYSTEMS: Readonly<Record<AskAssistantKind, string>> = { project: PROJECT_SYSTEM, administration: ADMIN_SYSTEM, 'meeting-summary': MEETING_SUMMARY_SYSTEM, portfolio: PORTFOLIO_SYSTEM };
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

interface Actor {
  /** Compte choisi (mode équipe) ; `null` hors équipe. */
  accountId: string | null;
}

interface Prepared {
  preview: AskPreview;
  conn: LedgerConnection;
  built: LedgerRequest;
  context: AskContext;
  /** Masquage de cette demande (IA-ANON) : en mémoire le temps de l'appel, jamais gardé ; `null` sans masquage. */
  masked: MaskedForSend | null;
  token: string;
}

export class AskService {
  /** Demandes en cours, par compte et connexion (une seule à la fois). */
  readonly #inFlight = new Set<string>();
  /** Jetons de délimiteur des aperçus faits, par empreinte (usage unique) : le corps envoyé est celui de l'aperçu. */
  /** Réponses gardées (T6) : seule l'écriture sert ici, la relecture des droits est celle de `providers.answers` (index.ts). */
  readonly answers: AnswerStore;
  /** Réglage des données envoyées à l'IA et accords par classe (T15) : lus ici, jamais écrits. */
  readonly dataClasses: DataClassStore;
  /** Jetons de délimiteur des aperçus faits, par empreinte et par compte (usage unique, D-344). */
  readonly #previews = new PreviewMemory<string>();

  constructor(
    readonly session: WorkspaceSession,
    /** Registre des envois de `ProviderService` (seul accès aux connexions, aux clés et aux traces). */
    readonly ledger: RunLedger,
    /** Appel d'API par le dispatcher (contrôles et filtres du compte appelant compris). */
    readonly call: <M extends ApiMethod>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>,
  ) {
    this.answers = new AnswerStore(session, call as never, () => Promise.reject(new PosError('INTERNAL', 'Contrôle d’accès indisponible.')));
    this.dataClasses = new DataClassStore(session);
  }

  /** Compte qui interroge : aucun en V1 (sans comptes, D-312). */
  async #actor(): Promise<Actor> {
    return { accountId: null };
  }

  async #prepare(p: AskInput, moment: 'preview' | 'run', token?: string): Promise<Prepared> {
    const conn = this.ledger.connection(p.configId);
    // Accord par assistant et par genre : avant toute lecture de donnée et avant la clé (T3).
    if (moment === 'run') checkConsent(conn.consent, { assistant: p.assistant, task: p.task });
    else checkPreviewConsent(conn.consent, { assistant: p.assistant, task: p.task });
    // Classes cochées par l'administrateur (T15), pour le seul assistant Projet : l'accord de la connexion doit les
    // couvrir toutes, avant toute lecture de donnée ; sinon refus (jamais un envoi réduit en silence).
    const classes = classesFor(p.assistant, this.dataClasses.setting().classes);
    this.dataClasses.check(accordTarget(conn), classes);
    const context = await contextBuilder(p.assistant).build(p, this.call as unknown as ContextCall, { ...(token ? { token } : {}), classes, today: toIsoDate(new Date(this.session.clockNow())) });
    // Masquage avant l'envoi (chantier IA-ANON, étape 1) : pour une connexion hors du poste, le texte entier (données et
    // question) part sous étiquettes ; les références citées et les balises restent. La table n'est jamais gardée : elle
    // est recalculée à l'envoi (étiquettes déterministes). L'Administration envoie des clés et des libellés de méthode
    // **et la question libre de la personne** : seule la question est masquée (relance 2 ; le paquet de méthode est de la
    // structure, comme pour la formule et le remplissage), sans projet (noms de la liste des personnes et des comptes,
    // courriels, téléphones, adresses, IBAN, montants avec devise).
    const masked = await maskIfOutside(this.session, this.call as unknown as ContextCall, { sendsOutside: conn.sendsOutside, projectId: context.projectIds ?? projectIdOf(p) }, context.text, context.entries.map((e) => `[${e.ref}]`), { questionOnly: p.assistant === 'administration' });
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
      sent: context.sent,
      notSent: context.notSent,
      // Mentions d'IA-ANON : étiquettes posées (étape 1), puis ce que le corps porte sur la conservation (« store: false », effet non vérifié ; étape 2).
      notices: [...context.notices, ...(masked ? masked.notices : []), ...(retention ? [retention] : [])],
      request: built.shown,
      size: built.shown.body.length,
      costs: conn.costs,
      fingerprint,
    };
    return { preview, conn, built, context, masked, token: context.text.match(/<donnees-([0-9A-Za-z]+)>/)?.[1] ?? '' };
  }

  async askPreview(p: AskInput): Promise<AskPreview> {
    const actor = await this.#actor();
    const prepared = await this.#prepare(p, 'preview');
    this.#previews.remember(prepared.preview.fingerprint, prepared.token, this.session.actor.id);
    return prepared.preview;
  }

  async ask(p: AskSendInput): Promise<AskResult> {
    const actor = await this.#actor();
    const key = `${actor.accountId ?? 'poste'}|${p.configId}`;
    // Contrôle et prise sans attente entre les deux : deux envois simultanés ne passent jamais tous les deux (A12).
    if (this.#inFlight.has(key)) throw new PosError('CONFLICT', ASK_IN_FLIGHT);
    this.#inFlight.add(key);
    try {
      return await this.#send(p, actor);
    } finally {
      this.#inFlight.delete(key);
    }
  }

  async #send(p: AskSendInput, actor: Actor): Promise<AskResult> {
    const token = this.#previews.peek(p.fingerprint, this.session.actor.id);
    // Les refus d'accord et de droits passent avant le constat d'un aperçu inconnu : leur message dit quoi faire ; ils ne
    // consomment pas l'aperçu (D-344).
    const prepared = await this.#prepare(p, 'run', token ?? undefined);
    if (!token || prepared.preview.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', CHANGED_SINCE_PREVIEW);
    if (this.#previews.take(p.fingerprint, this.session.actor.id) !== token) throw new PosError('CONFLICT', CHANGED_SINCE_PREVIEW);
    const { preview, conn, built, context, masked } = prepared;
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
      account_id: this.session.actor.id,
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
    // attendu des lectures. Connexion, accord général, réglage et accord par classe sont relus ici, sans aucune attente
    // jusqu'à l'appel du registre : un réglage qui n'est plus celui du contexte (classe décochée, ou cochée en plus), ou
    // un accord qui ne le couvre plus, et rien ne part.
    if (usesClasses(p.assistant)) {
      const fresh = this.ledger.connection(conn.configId);
      checkConsent(fresh.consent, { assistant: p.assistant, task: p.task });
      const sentClasses = context.classes ?? [];
      if (!this.ledger.unchanged(conn) || !sameClasses(classesFor(p.assistant, this.dataClasses.setting().classes), sentClasses)) throw new PosError('CONFLICT', CHANGED_SINCE_PREVIEW);
      this.dataClasses.check(accordTarget(fresh), sentClasses);
    }

    let reply: Awaited<ReturnType<RunLedger['send']>>;
    try {
      reply = await this.ledger.send(conn, built.spec);
    } catch (e) {
      // Une erreur que le registre ne classe pas : seul un texte fixe est gardé (jamais son message).
      return fail(e instanceof AssistantError ? e : new AssistantError('network', errorMessages(e).join(' '), null, keptFailureText(e)));
    }
    const usage = JSON.stringify(reply.usage);

    // Relectures après la réponse : connexion, accord, compte, lectures notées. Sinon : trace seule.
    if (!this.ledger.unchanged(conn)) return fail(new AssistantError('bad_request', CONNECTION_CHANGED), usage);
    try {
      checkConsent(this.ledger.connection(conn.configId).consent, { assistant: p.assistant, task: p.task });
    } catch {
      return fail(new AssistantError('bad_request', CONSENT_LOST), usage);
    }
    // Réglage des données et accord par classe relus (T15) : une classe appliquée à cet envoi qui n'est plus cochée, ou
    // que l'accord de la connexion ne couvre plus, et la réponse n'est ni rendue ni gardée.
    const applied = context.classes ?? [];
    if (applied.length) {
      try {
        const now = this.dataClasses.setting().classes;
        if (!applied.every((k) => now.includes(k)) || this.dataClasses.missing(accordTarget(this.ledger.connection(conn.configId)), applied).length) {
          return fail(new AssistantError('bad_request', SETTING_CHANGED_DURING_SEND), usage);
        }
      } catch {
        return fail(new AssistantError('bad_request', SETTING_CHANGED_DURING_SEND), usage);
      }
    }
    try {
      if ((await this.#actor()).accountId !== actor.accountId) return fail(new AssistantError('bad_request', ACCOUNT_CHANGED), usage);
    } catch {
      return fail(new AssistantError('bad_request', ACCOUNT_CHANGED), usage);
    }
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

    const summary = p.assistant === 'meeting-summary';
    // Réponse retraduite sur le poste avant toute lecture (IA-ANON) : la réponse rendue et la réponse gardée portent les vraies valeurs.
    const restored = masked ? masked.restore(reply.text) : reply.text;
    const read = readAnswer(restored, { entries: context.entries, partialNotice: context.partialNotice, assistant: p.assistant, ...(summary ? { plain: true } : {}) });
    if (!read.ok) return fail(read.error, usage);
    const { answer } = read;
    // Changements proposés (D-324) : lus dans la même réponse retraduite, seulement quand les consignes sont parties.
    const changes = context.proposable && context.projectId
      ? readAskProposals(restored, { method: context.proposable.method, entries: context.entries, people: context.proposable.people })
      : { drafts: [], warnings: [], dropped: 0 };
    // Réponse gardée pour son seul auteur, après l'envoi réussi : si l'écriture échoue, la réponse est rendue avec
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
          accountId: actor.accountId,
          byName: this.session.actor.name,
          assistant: p.assistant,
          task: p.task,
          question: 'question' in p ? p.question : '',
          answer: { text: answer.text, sources: answer.sources, notices: answer.notices },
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
    const keptWarnings = [...warnings];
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
      answer: { text: answer.text, sources: answer.sources, notices: answer.notices },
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

  /** Traces des demandes, sans contenu : projets que le compte lit en entier (relu à chaque appel) et Administration. */
  async askRuns(p: AskRunFilter): Promise<AskRun[]> {
    await this.#actor();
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
      `SELECT r.id, r.config_id, c.label AS config_label, r.project_id, r.assistant, r.task, r.at, r.outcome, r.error_kind, r.sent_chars, r.warnings, r.classes, r.proposal_ids
       FROM provider_runs r LEFT JOIN provider_configs c ON c.id = r.config_id
       WHERE ${where.join(' AND ')} ORDER BY r.at DESC, r.rowid DESC`,
      ...args,
    );
    // Lecture du projet entier exigée (une fois par projet) ; un projet disparu ou illisible n'est pas listé.
    const readable = new Map<string, boolean>();
    const mayRead = async (projectId: string): Promise<boolean> => {
      if (!readable.has(projectId)) {
        let ok = false;
        try {
          ok = !(await this.call('projects.get', { id: projectId })).project.copy;
        } catch {
          ok = false;
        }
        readable.set(projectId, ok);
      }
      return readable.get(projectId)!;
    };
    if (p.projectId && !(await mayRead(p.projectId))) throw new PosError('FORBIDDEN', 'Vous ne pouvez pas lire ce projet en entier : ses demandes à l’assistant ne sont pas affichées.');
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
      `SELECT r.id, r.config_id, c.label AS config_label, r.project_id, r.assistant, r.task, r.at, r.outcome, r.error_kind, r.sent_chars, r.warnings, r.classes, r.proposal_ids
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
      outcome: row.outcome,
      errorKind: row.error_kind as AskRun['errorKind'],
      counts: { sentChars: row.sent_chars, warnings, proposals: countIds(row.proposal_ids) },
      classes: runClasses(row.classes),
    };
  }
}
