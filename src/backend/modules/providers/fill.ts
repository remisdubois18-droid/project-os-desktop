/**
 * Remplissage annulable d'un champ par l'assistant (chantier IA-ANON, étape 3 ; UC-41 ; D-255, D-256).
 *
 * - L'aperçu et l'envoi passent par le registre des envois (`RunLedger` : connexion, clé liée à l'adresse, origine
 *   contrôlée) et par le masquage d'IA-ANON pour une connexion hors du poste ; le corps envoyé est celui de l'aperçu
 *   (jeton du délimiteur repris une seule fois, empreinte).
 * - Accord exigé : celui de l'assistant « Projet » de la connexion (la demande n'envoie qu'un sous-ensemble de ses
 *   données : un élément, par ses référence, type, titre, état, et le champ visé). Une case d'accord propre est une
 *   question ouverte de la fiche.
 * - **Écriture du champ : `items.update` par le dispatcher** (`call`), jamais un service du noyau : mêmes contrôles,
 *   même validation de la méthode, même événement d'historique qu'une saisie de la personne (décidé par
 *   l'essai `ia-anon-etape3`). L'annulation est elle aussi un `items.update` ordinaire.
 * - **Marque** (`provider_fills`) : élément, champ, événement de l'écriture, connexion, tailles — **aucune valeur**. La
 *   valeur d'avant est relue dans l'historique de l'élément au moment d'annuler. **Aucune réponse n'est gardée** : ni
 *   `provider_answers`, ni la table des marques.
 * - Champs permis (décision du propriétaire, 2026-11-18 : « Tous les champs », champ « personne » compris) : tout
 *   champ **non calculé**. La réponse est convertie selon le type du champ (`fill-value.ts`) et une réponse qui ne se
 *   convertit pas n'est jamais écrite.
 * - **Champ « référence »** (chantier IA-REF ; réponse du propriétaire du 2026-11-19, question 23 : « Non, l'ouvrir ») :
 *   la demande joint la liste des éléments que le champ peut désigner — référence et titre, rien d'autre. La liste est
 *   lue par le **seul `items.list` du dispatcher** (jamais une table d'un autre module),
 *   filtrée par le type visé (`refType`), sans l'élément lui-même ni élément supprimé, bornée à 200 (les plus récemment
 *   modifiés d'abord ; le reste est dit à l'aperçu). Vers une connexion hors du poste elle est masquée avec le reste de
 *   la demande, d'un seul appel à `maskIfOutside` (même table) ; les `[références]` sont des zones protégées. Les titres
 *   sont masqués entiers, **puis** chaque ligne est coupée. La réponse doit être une référence de **la liste envoyée**
 *   (gardée en mémoire le temps de la demande), d'un élément du type visé. La valeur actuelle part par sa
 *   référence, jamais par son identifiant. La liste est dans le corps, donc dans l'empreinte : changée depuis l'aperçu,
 *   rien n'est envoyé. Le libellé du champ et la consigne de son type sont de
 *   la structure : ils ne passent pas par le masquage. Les **options d'une liste** sont masquées comme le reste, dans
 *   la même table (décision de l'orchestrateur, relance 2) ; la réponse doit désigner exactement une option.
 * - **Champ « personne »** (relance 2) : la valeur doit désigner **une** personne de la liste, ou le profil de ce
 *   poste (`personResolver`) ; un nom inconnu, deux noms sur une ligne ou un nom seul sont **refusés** — choix
 *   prudent : pas de saisie libre par l'assistant, la personne peut toujours saisir le champ à la main.
 * - **Étiquette inconnue** (relance 1, M6) et **forme voisine d'une étiquette** (relance 2 : « personne 1 »,
 *   « Personne n°1 », « Montant a ») : la réponse est refusée et l'écriture est dite à l'écran ; elle n'est jamais
 *   écrite dans le champ.
 */
import type { FillMark, FillPreview, FillResult } from '../../../core/contracts/api/assistantFill';
import type { FieldValue, HistoryEvent, Item, ProjectDetail } from '../../../core/contracts/entities';
import { namesIn } from '../../../core/domain/fields';
import type { FieldDef } from '../../../core/contracts/method';
import { PosError } from '../../../core/contracts/errors';
import { toIsoDate } from '../../../core/domain/dates';
import { newId } from '../../../core/domain/ids';
import { offeredOptions } from '../../../core/domain/field-rules';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { AssistantError, checkConsent, checkPreviewConsent } from '../../../core/providers';
import { withoutCutLabel } from '../../../core/providers/anonymize';
import { retentionNotice } from '../../../core/providers/retention';
import { checksumOf, sha256 } from '../../util/hash';
import type { WorkspaceSession } from '../../workspace/session';
import { assertNoListedWord, assertOnlineAllowed, assertRulesUnchanged, rulesInForce } from './project-rules';
import { checkedWithoutMask, knownData, maskIfOutside, type AnonymizeCall, type MaskedForSend } from './anonymize';
import { PreviewMemory } from './preview-memory';
import { buildFillContext, cutListLines, FILLABLE_TYPES, FILL_LIST_HEADING, FILL_LIST_MAX, FILL_OPTIONS_HEADING, FILL_SYSTEM, fillText, sentListLines, sentOptions } from './contexts/fill';
import { convertFillReply, currentAsText, currentReference, FILL_CURRENT_OUTSIDE, optionReply, referenceReply, type SentCandidate } from './fill-value';
import type { LedgerConnection, LedgerRequest, RunLedger } from './service-support';

export const FILL_COMPUTED_REFUSAL = 'Ce champ est calculé par la méthode : l’assistant ne le remplit pas, personne ne le saisit.';
export const FILL_TYPE_REFUSAL = 'Ce type de champ n’est pas rempli par l’assistant : saisissez-le à la main.';
/** Champ « référence » (IA-REF) : aucun élément à proposer — refus avant tout envoi. */
export const FILL_LIST_EMPTY = 'Aucun élément du type que ce champ peut désigner n’existe encore dans ce projet : rien n’a été envoyé. Créez l’élément, ou choisissez-le à la main.';
/** Garde de cohérence avant envoi : une ligne de la liste ne porte plus sa « [référence] » (référence vide une fois neutralisée, ou altérée). */
export const FILL_LIST_ALTERED = 'La liste des éléments que ce champ peut désigner n’a pas pu être écrite telle quelle (un élément a une référence vide ou illisible) : rien n’a été envoyé. Choisissez l’élément à la main.';
/** Mention fixe de l'aperçu d'un champ « référence », connexion hors du poste (la même phrase est au guide). */
export const FILL_LIST_NOTICE = (count: number): string =>
  count === 1
    ? 'Le titre de 1 élément part ; seuls les noms, montants et coordonnées connus de ce poste sont masqués : relisez la liste.'
    : `Les titres de ${count} éléments partent ; seuls les noms, montants et coordonnées connus de ce poste sont masqués : relisez la liste.`;
/** Même mention pour une connexion de ce poste : rien n'est masqué, rien ne quitte le poste. */
export const FILL_LIST_LOCAL_NOTICE = (count: number): string =>
  `${count === 1 ? 'Le titre de 1 élément est envoyé' : `Les titres de ${count} éléments sont envoyés`} à l’IA de ce poste, sans étiquettes : ces données ne quittent pas ce poste.`;
export const FILL_LIST_LEFT_NOTICE = (left: number): string =>
  `${left === 1 ? '1 élément de ce type n’est pas envoyé' : `${left} éléments de ce type ne sont pas envoyés`} : seuls les ${FILL_LIST_MAX} plus récemment modifiés partent.`;
export const FILL_UNKNOWN_LABEL = (labels: readonly string[]): string =>
  `La réponse de l’assistant cite ${labels.length > 1 ? 'des étiquettes' : 'une étiquette'} que ce poste n’a pas posée${labels.length > 1 ? 's' : ''}, ou une écriture qui y ressemble (${labels.map((l) => `« ${l} »`).join(', ')}) : rien n’a été écrit dans le champ.`;
export const FILL_PERSON_UNKNOWN = 'la réponse ne désigne pas une seule personne connue de ce poste';
export const FILL_PEOPLE_UNKNOWN = 'une ligne de la réponse ne désigne pas une personne connue de ce poste';
export const FILL_OPTION_AMBIGUOUS = 'deux options de la liste sont parties sous la même étiquette, la réponse ne dit pas laquelle';
export const FILL_INVALID = (fieldLabel: string, reason: string): string => `La réponse de l’assistant ne convient pas au champ « ${fieldLabel} » (${reason}) : rien n’a été écrit dans le champ.`;
export const FILL_CHANGED = 'L’élément, la connexion ou les données à envoyer ont changé depuis l’aperçu : rien n’a été envoyé ni écrit. Revoyez l’aperçu puis confirmez.';
export const FILL_UNDO_CHANGED = 'Ce champ a été modifié depuis le remplissage par l’assistant : rien n’a été écrasé. Modifiez-le à la main si besoin.';
export const FILL_UNDO_DONE = 'Ce remplissage a déjà été annulé.';
export const FILL_EMPTY = 'La réponse de l’assistant est vide : rien n’a été écrit dans le champ.';
/**
 * SEC-N14, D-378 : l'élément vient de l'extérieur (fichier importé, outil relié, proposition tirée d'un document ou
 * d'une réunion) — son titre et ses valeurs, envoyés avec la demande, peuvent porter des consignes écrites pour orienter
 * l'assistant. Dit à l'aperçu, avant la confirmation.
 */
export const FILL_RECEIVED_NOTICE = (source: string): string =>
  `Cet élément vient de l’extérieur (${source}) : son titre et ses valeurs partent avec la demande et peuvent contenir des consignes écrites pour orienter l’assistant. Relisez la valeur écrite après le remplissage ; « Annuler » rend la valeur d’avant.`;

/** Origine extérieure d'un élément, en mots, ou `null` pour un élément saisi à la main. */
export function receivedSource(origin: Item['origin']): string | null {
  if (origin.kind === 'import') return `fichier importé « ${origin.sourceLabel} »`;
  if (origin.kind === 'connector') return `outil relié${origin.tool ? ` « ${origin.tool} »` : ''}, « ${origin.sourceLabel} »`;
  if (origin.kind === 'proposal' && origin.sourceKind !== 'manual') return 'proposition tirée d’une source reçue (document, réunion, assistant ou outil), validée ensuite';
  return null;
}

export const FILL_WRITTEN_NOTICE = 'Après votre confirmation, le champ est rempli tout de suite, marqué « rempli par l’assistant » ; « Annuler » rend la valeur d’avant. La réponse de l’assistant n’est gardée nulle part ailleurs que dans le champ.';
export const FILL_CUT = 'Réponse coupée, à compléter : la limite de longueur a été atteinte. Complétez le champ, ou recommencez en demandant un texte plus court.';
export const FILL_CUT_REFUSED = 'La réponse a été coupée par la limite de longueur : rien n’a été écrit dans le champ. Recommencez, ou augmentez le nombre maximal de jetons de la connexion.';
const FILL_FAILED = 'L’envoi à l’assistant a échoué : rien n’a été écrit dans le champ.';
const FILL_NOT_WRITTEN = 'La réponse a été reçue mais le champ n’a pas pu être écrit (élément modifié pendant l’envoi, ou valeur refusée par la méthode) : rien n’a été écrit.';
/** Accord demandé : celui de l'assistant « Projet » (tâche de question), dont cette demande n'envoie qu'un sous-ensemble. */
const CONSENT = { assistant: 'project', task: 'project.question' } as const;

interface FillInput {
  configId: string;
  itemId: string;
  fieldKey: string;
  instruction?: string | undefined;
}

interface FillRow {
  id: string;
  project_id: string;
  item_id: string;
  field_key: string;
  field_label: string;
  config_label: string;
  destination: string;
  outcome: 'filled' | 'failed';
  event_id: string | null;
  at: string;
  by_name: string;
  undone_at: string | null;
}

interface Prepared {
  preview: FillPreview;
  conn: LedgerConnection;
  built: LedgerRequest;
  item: Item;
  field: FieldDef;
  /** Texte exact envoyé (structure et données). */
  sent: string;
  /** Options de la liste telles qu'écrites avant le masquage, dans l'ordre de la demande. */
  options: string[];
  /** Champ « référence » : éléments de la liste envoyée (gardés le temps de la demande) ; seuls eux peuvent être désignés. */
  candidates: SentCandidate[];
  masked: MaskedForSend | null;
  token: string;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export class FillService {
  /** Jetons de délimiteur des aperçus faits, par empreinte (usage unique) ; jamais la table des étiquettes. */
  readonly #previews = new PreviewMemory<string>();
  readonly #inFlight = new Set<string>();

  constructor(
    readonly session: WorkspaceSession,
    readonly ledger: RunLedger,
    /** Appel d'API par le dispatcher. */
    readonly call: AnonymizeCall,
  ) {}

  /**
   * Éléments qu'un champ « référence » peut désigner, lus par le dispatcher : type
   * visé, même projet, non supprimés, sans l'élément lui-même ; les plus récemment modifiés d'abord, puis par référence.
   */
  async #candidates(item: Item, field: FieldDef): Promise<{ list: Item[]; left: number }> {
    if (!field.refType) throw new PosError('VALIDATION', FILL_TYPE_REFUSAL);
    const items = (await this.call('items.list', { projectId: item.projectId, typeKeys: [field.refType] })) as Item[];
    const eligible = items
      .filter((i) => i.id !== item.id && i.projectId === item.projectId && i.typeKey === field.refType && !i.deletedAt)
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : a.ref.localeCompare(b.ref, 'fr', { numeric: true }) || (a.id < b.id ? -1 : 1)));
    if (eligible.length === 0) throw new PosError('VALIDATION', FILL_LIST_EMPTY);
    return { list: eligible.slice(0, FILL_LIST_MAX), left: Math.max(0, eligible.length - FILL_LIST_MAX) };
  }

  async #prepare(p: FillInput, moment: 'preview' | 'run', token?: string): Promise<Prepared> {
    const conn = this.ledger.connection(p.configId);
    // Accord avant toute lecture de donnée et avant la clé.
    if (moment === 'run') checkConsent(conn.consent, CONSENT);
    else checkPreviewConsent(conn.consent, CONSENT);
    const item = (await this.call('items.get', { id: p.itemId })) as Item;
    assertOnlineAllowed(this.session, { sendsOutside: conn.sendsOutside, projectId: item.projectId });
    const detail = (await this.call('projects.get', { id: item.projectId })) as ProjectDetail;
    const method = detail.method.definition;
    const type = findType(method, item.typeKey);
    const field = type?.fields.find((f) => f.key === p.fieldKey);
    if (!type || !field) throw new PosError('VALIDATION', `Le champ « ${p.fieldKey} » n’existe pas pour cet élément.`);
    if (field.formula !== undefined) throw new PosError('VALIDATION', FILL_COMPUTED_REFUSAL);
    const fieldType = FILLABLE_TYPES.find((t) => t === field.type);
    if (!fieldType) throw new PosError('VALIDATION', FILL_TYPE_REFUSAL);
    // Champ « référence » : la liste des éléments désignables, lue avant tout masquage ; aucun élément : refus, rien ne part.
    const listed = fieldType === 'reference' ? await this.#candidates(item, field) : null;
    const known: SentCandidate[] = (listed?.list ?? []).map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey }));
    const designated = listed ? currentReference(item.fields[field.key] as FieldValue | undefined, known) : null;
    const context = buildFillContext({
      ref: item.ref,
      typeLabel: type.label,
      title: item.title,
      stateLabel: findState(findWorkflow(method, type.key), item.state)?.label ?? null,
      fieldLabel: field.label,
      fieldType,
      ...(fieldType === 'enum' || fieldType === 'multienum' ? { options: offeredOptions(field, item.fields).map((o) => o.label) } : {}),
      min: field.min,
      max: field.max,
      // Valeur actuelle jointe quel que soit son type (personne, nombre, option…), écrite en texte et masquée comme le reste.
      // Champ « référence » : la référence de l'élément désigné (entre crochets), jamais son identifiant.
      current: listed ? (designated === 'outside' ? FILL_CURRENT_OUTSIDE : null) : currentAsText(field, item.fields[field.key] as FieldValue | undefined),
      ...(listed ? { candidates: listed.list.map((i) => ({ ref: i.ref, title: i.title })), currentRef: designated && designated !== 'outside' ? designated.ref : null } : {}),
      instruction: p.instruction?.trim() || null,
      today: toIsoDate(new Date(this.session.clockNow())),
      ...(token ? { token } : {}),
    });
    // Le libellé du champ et la consigne du type sont de la structure (non masqués) ; les options d'une liste et les
    // données sont masquées d'un seul tenant, dans la même table (relance 2).
    // Liste d'un champ « référence » : masquée dans le même appel (même table) ; son titre fixe et chaque « [référence] »
    // sont des zones protégées (une référence qui porte un nombre égal à un montant connu reste comparable).
    const protect = [`[${context.ref}]`, FILL_OPTIONS_HEADING, ...(listed ? [FILL_LIST_HEADING, ...context.candidates.map((r) => `[${r}]`)] : [])];
    assertNoListedWord(this.session, conn.sendsOutside, [field.label]);
    const masked = await maskIfOutside(this.session, this.call, { sendsOutside: conn.sendsOutside, projectId: item.projectId }, context.data, protect);
    // Titres masqués entiers, puis lignes de la liste coupées sur le texte masqué (jamais avant : un fragment partirait).
    const data = listed ? cutListLines(masked ? masked.text : context.data) : masked ? masked.text : context.data;
    // Éléments désignables : ceux de la liste telle qu'elle part, sous la référence écrite dans la demande. Une ligne qui
    // ne commence plus par sa « [référence] » (référence vide une fois neutralisée, masquage inattendu) : rien ne part,
    // jamais un envoi approximatif — refus dit à la personne, pas une erreur interne. Références composées en NFC des
    // deux côtés (`buildFillContext` les écrit ainsi ; le masquage compose le texte qui part).
    const candidates = known.map((c, i) => ({ ...c, ref: (context.candidates[i] ?? '').normalize('NFC') }));
    if (listed) {
      const lines = sentListLines(data).map((l) => l.normalize('NFC'));
      if (lines.length !== candidates.length || candidates.some((c, i) => !c.ref || !lines[i]!.startsWith(`- [${c.ref}] `))) throw new PosError('VALIDATION', FILL_LIST_ALTERED);
    }
    const sent = fillText(context.head, data);
    const built = this.ledger.chatRequest(conn, { system: FILL_SYSTEM, messages: [{ role: 'user', content: sent }], maxTokens: conn.maxTokens });
    const retention = retentionNotice(built.shown.body, conn.sendsOutside);
    const fingerprint = checksumOf({ config: [conn.configId, conn.rev], url: built.shown.url, body: built.shown.body, item: [item.id, item.rev], field: field.key });
    const preview: FillPreview = {
      config: { id: conn.configId, label: conn.label, providerLabel: conn.providerLabel, model: conn.model, destination: conn.destination, sendsOutside: conn.sendsOutside },
      item: { id: item.id, ref: item.ref, title: item.title },
      field: { key: field.key, label: field.label },
      request: built.shown,
      notices: [
        FILL_WRITTEN_NOTICE,
        ...(receivedSource(item.origin) ? [FILL_RECEIVED_NOTICE(receivedSource(item.origin)!)] : []),
        ...(listed ? [(conn.sendsOutside ? FILL_LIST_NOTICE : FILL_LIST_LOCAL_NOTICE)(candidates.length), ...(listed.left > 0 ? [FILL_LIST_LEFT_NOTICE(listed.left)] : [])] : []),
        ...(masked ? masked.notices : []),
        ...(retention ? [retention] : []),
      ],
      size: built.shown.body.length,
      fingerprint,
    };
    return { preview, conn, built, item, field, sent, options: context.options, candidates, masked, token: context.token };
  }

  async preview(p: FillInput): Promise<FillPreview> {
    const prepared = await this.#prepare(p, 'preview');
    this.#previews.remember(prepared.preview.fingerprint, prepared.token);
    return prepared.preview;
  }

  async fill(p: FillInput & { fingerprint: string }): Promise<FillResult> {
    const key = `${p.itemId}|${p.fieldKey}`;
    if (this.#inFlight.has(key)) throw new PosError('CONFLICT', 'Un remplissage de ce champ est déjà en cours.');
    this.#inFlight.add(key);
    try {
      return await this.#fill(p);
    } finally {
      this.#inFlight.delete(key);
    }
  }

  async #fill(p: FillInput & { fingerprint: string }): Promise<FillResult> {
    const token = this.#previews.peek(p.fingerprint) ?? undefined;
    const rules = rulesInForce(this.session);
    const prepared = await this.#prepare(p, 'run', token);
    if (!token || prepared.preview.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', FILL_CHANGED);
    if (this.#previews.take(p.fingerprint) !== token) throw new PosError('CONFLICT', FILL_CHANGED);
    const { preview, conn, built, item, masked } = prepared;
    const body = built.shown.body;
    const id = newId();
    const insert = (outcome: 'filled' | 'failed', errorKind: string | null, eventId: string | null) =>
      this.session.db.run(
        `INSERT INTO provider_fills (id, project_id, item_id, field_key, field_label, config_id, config_label, destination, model, sent_chars, sent_sha256, outcome, error_kind, event_id, at, by_name, undone_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        id, item.projectId, item.id, preview.field.key, preview.field.label, conn.configId, conn.label, conn.destination, conn.model, body.length, sha256(body), outcome, errorKind, eventId, this.session.now(), this.session.actor.name,
      );
    // Échec : trace sans contenu (genre de l'erreur seulement), texte fixe rendu ; rien n'est écrit dans l'élément.
    const fail = (kind: string, shown: string): FillResult => {
      insert('failed', kind, null);
      return { mark: null, item: null, error: shown };
    };

    let reply: Awaited<ReturnType<RunLedger['send']>>;
    try {
      reply = await this.ledger.send(conn, built.spec, undefined, conn.sendsOutside ? () => assertRulesUnchanged(this.session, rules) : undefined);
    } catch (e) {
      return fail(e instanceof AssistantError ? e.kind : 'network', FILL_FAILED);
    }
    // Connexion et accord relus après la réponse : sinon rien n'est écrit.
    try {
      if (!this.ledger.unchanged(conn)) return fail('bad_request', FILL_CHANGED);
      checkConsent(this.ledger.connection(conn.configId).consent, CONSENT);
    } catch {
      return fail('bad_request', FILL_CHANGED);
    }
    // Réponse coupée par la limite de longueur (D-848) : un texte est gardé et signalé, une autre valeur coupée serait fausse.
    if (reply.truncated && prepared.field.type !== 'text' && prepared.field.type !== 'longtext') return fail('too_large', FILL_CUT_REFUSED);
    // Réponse retraduite sur le poste. Une étiquette que ce poste n'a pas posée n'est jamais écrite : refus, dit à l'écran.
    const restored = masked ? masked.restoreChecked(reply.truncated ? withoutCutLabel(reply.text) : reply.text) : checkedWithoutMask(prepared.sent, reply.text);
    if (restored.unknown.length) return fail('unknown_label', FILL_UNKNOWN_LABEL(restored.unknown));
    // Valeur convertie selon le type du champ (nombre, date, option exacte, booléen…) ; sinon rien n'est écrit.
    // Liste envoyée masquée : une ligne qui recopie une option telle qu'elle est partie désigne cette option.
    const list = prepared.field.type === 'enum' || prepared.field.type === 'multienum';
    const answer = masked && list ? optionReply(reply.text, sentOptions(masked.text), prepared.options, (t) => masked.restoreText(t)) : restored.text;
    // Deux options parties sous la même étiquette : la réponse ne les départage pas — refus, jamais la première (relance 3).
    if (answer === null) return fail('invalid_response', FILL_INVALID(preview.field.label, FILL_OPTION_AMBIGUOUS));
    // Champ « référence » : une référence de la liste envoyée, d'un élément du type visé ; sinon rien n'est écrit.
    const converted = prepared.field.type === 'reference' ? referenceReply(answer, prepared.candidates, prepared.field.refType ?? '') : convertFillReply(prepared.field, answer);
    if (!converted.ok) return fail('invalid_response', converted.empty ? FILL_EMPTY : FILL_INVALID(preview.field.label, converted.reason));
    let value = converted.value;
    // Champ « personne » : une personne de la liste (ou le profil de ce poste), une seule ; sinon rien n'est écrit (pas de saisie libre par l'assistant).
    if (prepared.field.type === 'person') {
      const person = typeof value === 'string' ? (await knownData(this.session, this.call, null)).personOf(value) : null;
      if (person === null) return fail('invalid_response', FILL_INVALID(preview.field.label, FILL_PERSON_UNKNOWN));
      value = person;
    }
    // Plusieurs personnes (D-613) : chaque ligne suit la même règle ; un seul nom inconnu, et rien n'est écrit.
    if (prepared.field.type === 'people') {
      const known = await knownData(this.session, this.call, null);
      const people = namesIn(value).map((name) => known.personOf(name));
      if (people.some((name) => name === null)) return fail('invalid_response', FILL_INVALID(preview.field.label, FILL_PEOPLE_UNKNOWN));
      value = [...new Set(people as string[])];
    }

    // Écriture ordinaire de l'élément, à la révision de l'aperçu : un élément modifié pendant l'envoi n'est pas écrasé.
    let updated: Item;
    try {
      updated = (await this.call('items.update', { id: item.id, rev: item.rev, fields: { [preview.field.key]: value } })) as Item;
    } catch (e) {
      if (!PosError.is(e)) throw e;
      return fail(`write:${e.code}`, FILL_NOT_WRITTEN);
    }
    const event = await this.#fillEvent(item.id, preview.field.key, value);
    insert('filled', null, event?.id ?? null);
    return { mark: this.#view(this.#row(id), updated), item: updated, error: null, ...(reply.truncated ? { warning: FILL_CUT } : {}) };
  }

  /** Événement d'historique de l'écriture du champ (le plus récent qui a posé cette valeur) ; `null` s'il est introuvable. */
  async #fillEvent(itemId: string, fieldKey: string, after: unknown): Promise<HistoryEvent | null> {
    const events = (await this.call('history.list', { entityId: itemId, limit: 200 })) as HistoryEvent[];
    return [...events].sort((a, b) => b.seq - a.seq).find((e) => e.entityKind === 'item' && e.changes.some((c) => c.field === `fields.${fieldKey}` && same(c.after, after))) ?? null;
  }

  #row(id: string): FillRow {
    const row = this.session.db.get<FillRow>('SELECT id, project_id, item_id, field_key, field_label, config_label, destination, outcome, event_id, at, by_name, undone_at FROM provider_fills WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Remplissage introuvable.');
    return row;
  }

  /** Valeurs d'avant et d'après de l'écriture marquée, relues dans l'historique de l'élément ; `null` si introuvables. */
  async #change(row: FillRow): Promise<{ before: unknown; after: unknown; others: { key: string; before: unknown; after: unknown }[] } | null> {
    if (!row.event_id) return null;
    const events = (await this.call('history.list', { entityId: row.item_id, limit: 1000 })) as HistoryEvent[];
    const changes = events.find((e) => e.id === row.event_id)?.changes ?? [];
    const change = changes.find((c) => c.field === `fields.${row.field_key}`);
    // Autres champs changés par la même écriture (choix d'une liste dépendante vidé, D-595).
    const others = changes.filter((c) => c !== change && c.field.startsWith('fields.')).map((c) => ({ key: c.field.slice('fields.'.length), before: c.before, after: c.after }));
    return change ? { before: change.before, after: change.after, others } : null;
  }

  #view(row: FillRow, item: Item | null, change?: { after: unknown } | null): FillMark {
    return {
      id: row.id,
      projectId: row.project_id,
      itemId: row.item_id,
      fieldKey: row.field_key,
      fieldLabel: row.field_label,
      at: row.at,
      byName: row.by_name,
      configLabel: row.config_label,
      destination: row.destination,
      undoneAt: row.undone_at,
      undoable: row.undone_at === null && item !== null && (change === undefined || (change !== null && same(item.fields[row.field_key], change.after))),
    };
  }

  /** Marques d'un projet ou d'un élément, la plus récente d'abord ; un élément introuvable n'est pas listé. */
  async marks(p: { projectId: string; itemId?: string | undefined }): Promise<FillMark[]> {
    const rows = this.session.db.all<FillRow>(
      `SELECT id, project_id, item_id, field_key, field_label, config_label, destination, outcome, event_id, at, by_name, undone_at FROM provider_fills
       WHERE outcome = 'filled' AND project_id = ? ${p.itemId ? 'AND item_id = ?' : ''} ORDER BY at DESC, rowid DESC LIMIT 200`,
      ...(p.itemId ? [p.projectId, p.itemId] : [p.projectId]),
    );
    const out: FillMark[] = [];
    for (const row of rows) {
      let item: Item;
      try {
        item = (await this.call('items.get', { id: row.item_id })) as Item;
      } catch (e) {
        if (PosError.is(e) && e.code === 'NOT_FOUND') continue;
        throw e;
      }
      const change = row.undone_at === null ? await this.#change(row) : null;
      out.push(this.#view(row, item, change));
    }
    return out;
  }

  async undo(p: { id: string; itemId: string }): Promise<{ mark: FillMark; item: Item }> {
    const row = this.#row(p.id);
    if (row.outcome !== 'filled' || row.item_id !== p.itemId) throw new PosError('NOT_FOUND', 'Remplissage introuvable.');
    if (row.undone_at !== null) throw new PosError('CONFLICT', FILL_UNDO_DONE);
    const change = await this.#change(row);
    const current = (await this.call('items.get', { id: row.item_id })) as Item;
    // Seulement si le champ porte encore la valeur écrite par l'assistant : sinon rien n'est écrasé.
    if (!change || !same(current.fields[row.field_key], change.after)) throw new PosError('CONFLICT', FILL_UNDO_CHANGED);
    // Rendus aussi, sauf s'ils ont changé depuis ou sont calculés.
    const method = ((await this.call('projects.get', { id: current.projectId })) as ProjectDetail).method.definition;
    const others = change.others.filter((c) => same(current.fields[c.key], c.after) && findType(method, current.typeKey)?.fields.some((f) => f.key === c.key && !f.formula)).map((c) => [c.key, c.before ?? null] as const);
    // Écriture ordinaire à la révision lue à l'instant : un changement entre les deux la refuse (`CONFLICT` du noyau).
    const item = (await this.call('items.update', { id: current.id, rev: current.rev, fields: { ...Object.fromEntries(others), [row.field_key]: change.before ?? null }, undo: true })) as Item;
    this.session.db.run('UPDATE provider_fills SET undone_at = ? WHERE id = ?', this.session.now(), row.id);
    return { mark: this.#view(this.#row(row.id), item), item };
  }
}
