/**
 * Remplissage annulable d'un champ par l'assistant (chantier IA-ANON, étape 3 ; UC-41 ; D-255, D-256).
 *
 * - L'aperçu et l'envoi passent par le registre des envois (`RunLedger` : connexion, clé liée à l'adresse, origine
 *   contrôlée) et par le masquage d'IA-ANON pour une connexion hors du poste ; le corps envoyé est celui de l'aperçu
 *   (jeton du délimiteur repris une seule fois, empreinte).
 * - Accord exigé : celui de l'assistant « Projet » de la connexion (la demande n'envoie qu'un sous-ensemble de ses
 *   données : un élément, par ses référence, type, titre, état, et le champ visé). Une case d'accord propre est une
 *   question ouverte de la fiche.
 * - **Écriture du champ : `items.update` par le dispatcher** (`call`), jamais un service du noyau : mêmes contrôles
 *   d'accès, même validation de la méthode, même événement d'historique qu'une saisie de la personne (décidé par
 *   l'essai `ia-anon-etape3`). L'annulation est elle aussi un `items.update` ordinaire.
 * - **Marque** (`provider_fills`) : élément, champ, événement de l'écriture, connexion, tailles — **aucune valeur**. La
 *   valeur d'avant est relue dans l'historique de l'élément au moment d'annuler. **Aucune réponse n'est gardée** : ni
 *   `provider_answers`, ni la table des marques.
 * - Champs permis (décision du propriétaire, 2026-11-18 : « Tous les champs », champ « personne » compris) : tout
 *   champ **non calculé**, sauf la référence à un autre élément (elle demanderait d'envoyer la liste des autres
 *   éléments : hors de cette demande, dit au refus). La réponse est convertie selon le type du champ (`fill-value.ts`)
 *   et une réponse qui ne se convertit pas n'est jamais écrite. Le libellé du champ et la consigne de son type sont de
 *   la structure : ils ne passent pas par le masquage. Les **options d'une liste** sont masquées comme le reste, dans
 *   la même table (décision de l'orchestrateur, relance 2) ; la réponse doit désigner exactement une option.
 * - **Champ « personne »** (relance 2) : la valeur doit désigner **une** personne de la liste des personnes ou un
 *   compte (`personResolver`) ; un nom inconnu, deux noms sur une ligne ou un nom seul sont **refusés** — choix
 *   prudent : pas de saisie libre par l'assistant, la personne peut toujours saisir le champ à la main.
 * - **Étiquette inconnue** (relance 1, M6) et **forme voisine d'une étiquette** (relance 2 : « personne 1 »,
 *   « Personne n°1 », « Montant a ») : la réponse est refusée et l'écriture est dite à l'écran ; elle n'est jamais
 *   écrite dans le champ.
 * - Espace individuel seulement (en équipe : refus avant toute lecture ; le comportement d'une écriture imbriquée depuis
 *   une méthode non captée n'a pas été éprouvé, voir la fiche).
 */
import type { FillMark, FillPreview, FillResult } from '../../../core/contracts/api/assistantFill';
import type { FieldValue, HistoryEvent, Item, ProjectDetail } from '../../../core/contracts/entities';
import type { FieldDef } from '../../../core/contracts/method';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { AssistantError, checkConsent, checkPreviewConsent } from '../../../core/providers';
import { retentionNotice } from '../../../core/providers/retention';
import { checksumOf, sha256 } from '../../util/hash';
import type { WorkspaceSession } from '../../workspace/session';
import { checkedWithoutMask, knownData, maskIfOutside, type AnonymizeCall, type MaskedForSend } from './anonymize';
import { buildFillContext, FILLABLE_TYPES, FILL_OPTIONS_HEADING, FILL_SYSTEM, fillText, sentOptions } from './contexts/fill';
import { convertFillReply, currentAsText, optionReply } from './fill-value';
import type { LedgerConnection, LedgerRequest, RunLedger } from './service';

export const FILL_TEAM_REFUSAL = 'Espace d’équipe : le remplissage d’un champ par l’assistant n’est proposé qu’en espace individuel dans cette version : rien n’a été lu ni envoyé.';
export const FILL_COMPUTED_REFUSAL = 'Ce champ est calculé par la méthode : l’assistant ne le remplit pas, personne ne le saisit.';
export const FILL_REFERENCE_REFUSAL = 'Ce champ désigne un autre élément du projet : l’assistant ne le remplit pas (il faudrait lui envoyer la liste des autres éléments). Choisissez-le à la main.';
export const FILL_UNKNOWN_LABEL = (labels: readonly string[]): string =>
  `La réponse de l’assistant cite ${labels.length > 1 ? 'des étiquettes' : 'une étiquette'} que ce poste n’a pas posée${labels.length > 1 ? 's' : ''}, ou une écriture qui y ressemble (${labels.map((l) => `« ${l} »`).join(', ')}) : rien n’a été écrit dans le champ.`;
export const FILL_PERSON_UNKNOWN = 'la réponse ne désigne pas une seule personne de la liste des personnes ou un compte';
export const FILL_OPTION_AMBIGUOUS = 'deux options de la liste sont parties sous la même étiquette, la réponse ne dit pas laquelle';
export const FILL_INVALID = (fieldLabel: string, reason: string): string => `La réponse de l’assistant ne convient pas au champ « ${fieldLabel} » (${reason}) : rien n’a été écrit dans le champ.`;
export const FILL_CHANGED = 'L’élément, la connexion ou les données à envoyer ont changé depuis l’aperçu : rien n’a été envoyé ni écrit. Revoyez l’aperçu puis confirmez.';
export const FILL_UNDO_CHANGED = 'Ce champ a été modifié depuis le remplissage par l’assistant : rien n’a été écrasé. Modifiez-le à la main si besoin.';
export const FILL_UNDO_DONE = 'Ce remplissage a déjà été annulé.';
export const FILL_EMPTY = 'La réponse de l’assistant est vide : rien n’a été écrit dans le champ.';
export const FILL_WRITTEN_NOTICE = 'Après votre confirmation, le champ est rempli tout de suite, marqué « rempli par l’assistant » ; « Annuler » rend la valeur d’avant. La réponse de l’assistant n’est gardée nulle part ailleurs que dans le champ.';
const FILL_FAILED = 'L’envoi à l’assistant a échoué : rien n’a été écrit dans le champ.';
const FILL_NOT_WRITTEN = 'La réponse a été reçue mais le champ n’a pas pu être écrit (élément modifié pendant l’envoi, ou valeur refusée par la méthode) : rien n’a été écrit.';
const PREVIEW_TTL_MS = 15 * 60 * 1000;
const PREVIEW_MAX = 50;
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
  masked: MaskedForSend | null;
  token: string;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export class FillService {
  /** Jetons de délimiteur des aperçus faits, par empreinte (usage unique) ; jamais la table des étiquettes. */
  readonly #previews = new Map<string, { token: string; at: number }>();
  readonly #inFlight = new Set<string>();

  constructor(
    readonly session: WorkspaceSession,
    readonly ledger: RunLedger,
    /** Appel d'API par le dispatcher (contrôles et filtres du compte appelant compris). */
    readonly call: AnonymizeCall,
  ) {}

  async #individualOnly(): Promise<void> {
    const status = (await this.call('access.status', undefined)) as { team: boolean };
    if (status.team) throw new PosError('VALIDATION', FILL_TEAM_REFUSAL);
  }

  async #prepare(p: FillInput, moment: 'preview' | 'run', token?: string): Promise<Prepared> {
    await this.#individualOnly();
    const conn = this.ledger.connection(p.configId);
    // Accord avant toute lecture de donnée et avant la clé.
    if (moment === 'run') checkConsent(conn.consent, CONSENT);
    else checkPreviewConsent(conn.consent, CONSENT);
    const item = (await this.call('items.get', { id: p.itemId })) as Item;
    const detail = (await this.call('projects.get', { id: item.projectId })) as ProjectDetail;
    const method = detail.method.definition;
    const type = findType(method, item.typeKey);
    const field = type?.fields.find((f) => f.key === p.fieldKey);
    if (!type || !field) throw new PosError('VALIDATION', `Le champ « ${p.fieldKey} » n’existe pas pour cet élément.`);
    if (field.formula !== undefined) throw new PosError('VALIDATION', FILL_COMPUTED_REFUSAL);
    const fieldType = FILLABLE_TYPES.find((t) => t === field.type);
    if (!fieldType) throw new PosError('VALIDATION', FILL_REFERENCE_REFUSAL);
    const context = buildFillContext({
      ref: item.ref,
      typeLabel: type.label,
      title: item.title,
      stateLabel: findState(findWorkflow(method, type.key), item.state)?.label ?? null,
      fieldLabel: field.label,
      fieldType,
      ...(fieldType === 'enum' || fieldType === 'multienum' ? { options: (field.options ?? []).map((o) => o.label) } : {}),
      min: field.min,
      max: field.max,
      // Valeur actuelle jointe quel que soit son type (personne, nombre, option…), écrite en texte et masquée comme le reste.
      current: currentAsText(field, item.fields[field.key] as FieldValue | undefined),
      instruction: p.instruction?.trim() || null,
      ...(token ? { token } : {}),
    });
    // Le libellé du champ et la consigne du type sont de la structure (non masqués) ; les options d'une liste et les
    // données sont masquées d'un seul tenant, dans la même table (relance 2).
    const masked = await maskIfOutside(this.session, this.call, { sendsOutside: conn.sendsOutside, projectId: item.projectId }, context.data, [`[${context.ref}]`, FILL_OPTIONS_HEADING]);
    const sent = fillText(context.head, masked ? masked.text : context.data);
    const built = this.ledger.chatRequest(conn, { system: FILL_SYSTEM, messages: [{ role: 'user', content: sent }], maxTokens: conn.maxTokens });
    const retention = retentionNotice(built.shown.body, conn.sendsOutside);
    const fingerprint = checksumOf({ config: [conn.configId, conn.rev], url: built.shown.url, body: built.shown.body, item: [item.id, item.rev], field: field.key });
    const preview: FillPreview = {
      config: { id: conn.configId, label: conn.label, providerLabel: conn.providerLabel, model: conn.model, destination: conn.destination, sendsOutside: conn.sendsOutside },
      item: { id: item.id, ref: item.ref, title: item.title },
      field: { key: field.key, label: field.label },
      request: built.shown,
      notices: [FILL_WRITTEN_NOTICE, ...(masked ? masked.notices : []), ...(retention ? [retention] : [])],
      size: built.shown.body.length,
      fingerprint,
    };
    return { preview, conn, built, item, field, sent, options: context.options, masked, token: context.token };
  }

  async preview(p: FillInput): Promise<FillPreview> {
    const prepared = await this.#prepare(p, 'preview');
    const now = Date.now();
    for (const [k, v] of this.#previews) if (now - v.at > PREVIEW_TTL_MS) this.#previews.delete(k);
    while (this.#previews.size >= PREVIEW_MAX) this.#previews.delete(this.#previews.keys().next().value!);
    this.#previews.set(prepared.preview.fingerprint, { token: prepared.token, at: now });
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
    const kept = this.#previews.get(p.fingerprint);
    this.#previews.delete(p.fingerprint);
    const token = kept && Date.now() - kept.at <= PREVIEW_TTL_MS ? kept.token : undefined;
    const prepared = await this.#prepare(p, 'run', token);
    if (!token || prepared.preview.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', FILL_CHANGED);
    const { preview, conn, built, item, masked } = prepared;
    const body = built.shown.body;
    const id = newId();
    const insert = (outcome: 'filled' | 'failed', errorKind: string | null, eventId: string | null) =>
      this.session.db.run(
        `INSERT INTO provider_fills (id, project_id, item_id, field_key, field_label, config_id, config_label, destination, model, sent_chars, sent_sha256, outcome, error_kind, event_id, at, account_id, by_name, undone_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        id, item.projectId, item.id, preview.field.key, preview.field.label, conn.configId, conn.label, conn.destination, conn.model, body.length, sha256(body), outcome, errorKind, eventId, this.session.now(), this.session.actor.id, this.session.actor.name,
      );
    // Échec : trace sans contenu (genre de l'erreur seulement), texte fixe rendu ; rien n'est écrit dans l'élément.
    const fail = (kind: string, shown: string): FillResult => {
      insert('failed', kind, null);
      return { mark: null, item: null, error: shown };
    };

    let reply: Awaited<ReturnType<RunLedger['send']>>;
    try {
      reply = await this.ledger.send(conn, built.spec);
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
    // Réponse retraduite sur le poste. Une étiquette que ce poste n'a pas posée n'est jamais écrite : refus, dit à l'écran.
    const restored = masked ? masked.restoreChecked(reply.text) : checkedWithoutMask(prepared.sent, reply.text);
    if (restored.unknown.length) return fail('unknown_label', FILL_UNKNOWN_LABEL(restored.unknown));
    // Valeur convertie selon le type du champ (nombre, date, option exacte, booléen…) ; sinon rien n'est écrit.
    // Liste envoyée masquée : une ligne qui recopie une option telle qu'elle est partie désigne cette option.
    const list = prepared.field.type === 'enum' || prepared.field.type === 'multienum';
    const answer = masked && list ? optionReply(reply.text, sentOptions(masked.text), prepared.options, (t) => masked.restoreText(t)) : restored.text;
    // Deux options parties sous la même étiquette : la réponse ne les départage pas — refus, jamais la première (relance 3).
    if (answer === null) return fail('invalid_response', FILL_INVALID(preview.field.label, FILL_OPTION_AMBIGUOUS));
    const converted = convertFillReply(prepared.field, answer);
    if (!converted.ok) return fail('invalid_response', converted.empty ? FILL_EMPTY : FILL_INVALID(preview.field.label, converted.reason));
    let value = converted.value;
    // Champ « personne » : une personne de la liste ou un compte, une seule ; sinon rien n'est écrit (pas de saisie libre par l'assistant).
    if (prepared.field.type === 'person') {
      const person = typeof value === 'string' ? (await knownData(this.session, this.call, null)).personOf(value) : null;
      if (person === null) return fail('invalid_response', FILL_INVALID(preview.field.label, FILL_PERSON_UNKNOWN));
      value = person;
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
    return { mark: this.#view(this.#row(id), updated), item: updated, error: null };
  }

  /** Événement d'historique de l'écriture du champ (le plus récent qui a posé cette valeur) ; `null` si l'historique n'est pas lisible. */
  async #fillEvent(itemId: string, fieldKey: string, after: unknown): Promise<HistoryEvent | null> {
    try {
      const events = (await this.call('history.list', { entityId: itemId, limit: 200 })) as HistoryEvent[];
      return [...events].sort((a, b) => b.seq - a.seq).find((e) => e.entityKind === 'item' && e.changes.some((c) => c.field === `fields.${fieldKey}` && same(c.after, after))) ?? null;
    } catch (e) {
      if (PosError.is(e) && e.code === 'FORBIDDEN') return null;
      throw e;
    }
  }

  #row(id: string): FillRow {
    const row = this.session.db.get<FillRow>('SELECT id, project_id, item_id, field_key, field_label, config_label, destination, outcome, event_id, at, by_name, undone_at FROM provider_fills WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Remplissage introuvable.');
    return row;
  }

  /** Valeurs d'avant et d'après de l'écriture marquée, relues dans l'historique de l'élément ; `null` si introuvables. */
  async #change(row: FillRow): Promise<{ before: unknown; after: unknown } | null> {
    if (!row.event_id) return null;
    const events = (await this.call('history.list', { entityId: row.item_id, limit: 1000 })) as HistoryEvent[];
    const change = events.find((e) => e.id === row.event_id)?.changes.find((c) => c.field === `fields.${row.field_key}`);
    return change ? { before: change.before, after: change.after } : null;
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

  /** Marques d'un projet ou d'un élément, la plus récente d'abord ; un élément que le compte ne lit plus n'est pas listé. */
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
        if (PosError.is(e) && (e.code === 'FORBIDDEN' || e.code === 'NOT_FOUND')) continue;
        throw e;
      }
      let change: { after: unknown } | null = null;
      try {
        change = row.undone_at === null ? await this.#change(row) : null;
      } catch (e) {
        if (!(PosError.is(e) && e.code === 'FORBIDDEN')) throw e;
      }
      out.push(this.#view(row, item, change));
    }
    return out;
  }

  async undo(p: { id: string; itemId: string }): Promise<{ mark: FillMark; item: Item }> {
    await this.#individualOnly();
    const row = this.#row(p.id);
    if (row.outcome !== 'filled' || row.item_id !== p.itemId) throw new PosError('NOT_FOUND', 'Remplissage introuvable.');
    if (row.undone_at !== null) throw new PosError('CONFLICT', FILL_UNDO_DONE);
    const change = await this.#change(row);
    const current = (await this.call('items.get', { id: row.item_id })) as Item;
    // Seulement si le champ porte encore la valeur écrite par l'assistant : sinon rien n'est écrasé.
    if (!change || !same(current.fields[row.field_key], change.after)) throw new PosError('CONFLICT', FILL_UNDO_CHANGED);
    // Écriture ordinaire à la révision lue à l'instant : un changement entre les deux la refuse (`CONFLICT` du noyau).
    const item = (await this.call('items.update', { id: current.id, rev: current.rev, fields: { [row.field_key]: change.before ?? null } })) as Item;
    this.session.db.run('UPDATE provider_fills SET undone_at = ? WHERE id = ?', this.session.now(), row.id);
    return { mark: this.#view(this.#row(row.id), item), item };
  }
}
