/**
 * Service des fournisseurs (UC-40, UC-41) : connexions aux fournisseurs d'assistants, clé dans le coffre du poste,
 * test de connexion, activation explicite, envoi d'un assistant qui ne crée que des propositions (D-08).
 *
 * - Aucune clé dans la base de l'espace : `ctx.secrets` (vue `providers/…` du coffre du poste), clé `providers/<id>`.
 * - Aucun appel réseau hors d'une action explicite (`test`, `run`) ; les transactions SQLite restent synchrones : le
 *   réseau a lieu avant, l'écriture après, en une transaction ; un échec n'écrit que sa trace.
 * - L'envoi n'accepte que les données montrées par `preview` (empreinte : connexion et révision, adresse, corps).
 *
 * US-053 (D-343) : constantes, lignes, types du registre des envois et aides sans état dans `service-support.ts` ; la
 * classe reste d'un seul tenant pour garder ses champs privés du langage (`#secrets`, clés jamais lisibles d'ailleurs).
 */
import type { AssistantPreview, AssistantRun, AssistantRunResult, ProviderCatalogEntry, ProviderConfig, ProviderOptions, ProvidersCatalog, ProviderTestResult, ProviderVerification } from '../../../core/contracts/api/providers';
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import type { AssistantConnection, TranscribeResult } from '../../../core/contracts/api/providers';
import { isServiceAddress, keyService, preferredModel, type KeyServiceId } from '../../../core/providers/key-services';
import { defaultLimits, endpointSettings, TEST_TIMEOUT_SECONDS, testMaxTokens, testTimeoutSeconds } from '../../../core/providers/endpoint-settings';
import type { FieldValues, Proposal } from '../../../core/contracts/entities';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { toIsoDate } from '../../../core/domain/dates';
import { findType } from '../../../core/domain/method-model';
import { meetingDate } from '../../../core/meetings/preparation';
import { ASK_ASSISTANTS, ASSISTANTS, AssistantError, assistantConsentKinds, checkConsent, checkPreviewConsent, CONSENT_ASSISTANTS, DATA_KIND_LABELS, DATA_KINDS, LEGACY_CONSENT_ASSISTANT, MODEL_CAPABILITY_LABELS, PROVIDER_CATALOG, PROVIDER_STATUS_LABELS, buildChatRequest, buildModelsRequest, checkEndpoint, destinationLabel, endpointOf, findProvider, meetingActionsRequest, meetingReference, MEETING_DATE_SENT, consentKinds, assistantHeader, natureTypes, pointOf, codedWarningText, GENERIC_WARNING, keptWarningTexts, mergeActions, padWarningCodes, splitForAssistant, LOCAL_STT_DESTINATION, LOCAL_STT_MAX_WAV_BYTES, LOCAL_STT_MODEL_ID, LOCAL_STT_MODEL_LABEL, LOCAL_STT_PROTOCOL, LOCAL_TESTED_LABEL, buildTranscriptionRequest, refusesTimes, replyAskedOf, uploadLimit, parseTranscriptionResponse, notActivatableReason, parseChatResponse, parseMeetingActions, parseModelsResponse, redactHeaders, scrubSecrets, bindSecret, originOf, rawSecret, readBoundSecret, SECRET_OTHER_ADDRESS, withAssistantNote, type BoundSecret, type CodedWarning, type HttpRequestSpec, type StoredConsent, type AssistantDefinition, type AssistantErrorKind, type AssistantKind, type AssistantUsage, type TranscriptionResult, type ModelInfo, type ProviderDescriptor } from '../../../core/providers';
import { isVaultLockedError, type SecretStore } from '../../app/secrets';
import { checksumOf, sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import { retentionNotice } from '../../../core/providers/retention';
import { ONLINE_FORBIDDEN, READING_FORBIDDEN, sentSoundName } from '../../../core/providers/project-rules';
import { assertRulesUnchanged, isOnlineForbidden, rulesInForce } from './project-rules';
import { PreviewMemory } from './preview-memory';
import { citedOnOriginal, maskIfOutside, withoutUnknownLabels, type AnonymizeCall, type MaskedForSend } from './anonymize';
import type { WorkspaceSession } from '../../workspace/session';
import { requireRev } from '../core/errors';
import { sendHttp } from './http';
import { assertOnStation, assertStillThere, keepPlace, newPlaceOf, placeStep } from './model-place';
import { assertFixedAddress, FIXED_ADDRESS_CHANGED, fixedBaseUrlOf } from './fixed-address';
import { UNSHARED_RECORDING_MENTION } from '../../../core/contracts/api/recordings';
import { closeSync, openSync, readFileSync, readSync, realpathSync, statSync } from '../../util/fs';
import { keptContentsOf } from '../../workspace/kept-contents';
import { soundPath } from '../../workspace/sound-file';
import { relative, isAbsolute } from 'node:path';
import { engineReadiness, LocalSttError, localSelfTest, runLocalTranscription } from './localEngine';
import { modelInstallProgress } from './localModel';
import { localWavHeaderProblem, LOCAL_STT_MAX_SECONDS, LOCAL_STT_MODEL_BYTES } from '../../../core/providers/localStt';
import { startTranscriptionRun } from '../../util/transcription-run';
import { engineTimeoutMs } from '../../../core/recordings/transcription-plan';
import type { LocalEngineState } from '../../../core/contracts/api/providers';
import { plural } from '../../../core/domain/text';
import { verifiedLabel } from '../../../core/providers/status';
import type { AssistantRequest } from '../../../core/providers';
import { lastVerification, runVerification, verifiedProviders } from './verification';
import { CHATGPT_CONNECTION_LABEL, CHATGPT_HOST_SLOT, CHATGPT_NOT_CONNECTED, CHATGPT_PROVIDER_ID, CHATGPT_RECONNECT, ChatGptAccounts, chatGptEndpoints, chatGptSecretsOf, readChatGptRecord } from './chatgpt-account';
import { claudeCodeStatus, runClaudeCode } from './claude-code-runner';
import { CLAUDE_CODE_CONNECTION_LABEL, CLAUDE_CODE_MODELS, CLAUDE_CODE_PROVIDER_ID, CLAUDE_CODE_TIMEOUT_SECONDS, claudeCodeAuthLabel } from '../../../core/providers/claude-code';
import { assertPlaceAgreed, type AssistantInput, CAPABILITY_SOURCE_LABELS, CONSENT_LOST, type ConfigRow, type FailedRunBase, type FailedRunRecord, type LedgerRunRow, PROVIDER_ENTITY, PROVIDER_RUN_ENTITY, type Prepared, RUN_TASKS, type RunLedger, type RunRow, TEST_PROMPT, type TestRow, addUsage, catalogEntry, costsOf, mergeModels, scopeOf } from './service-support';

const secretKey = (id: string) => `providers/${id}`;
/** Envoi sans aperçu fait, ou avec un aperçu déjà utilisé ou expiré (D-344). */
const NOT_PREVIEWED = 'Aucun aperçu en cours pour cet envoi (jamais fait, déjà confirmé ou vieux de plus de 15 minutes) : rien n’a été envoyé. Revoyez l’aperçu puis confirmez.';

export class ProviderService {
  /**
   * Coffre du poste (vue du module). Membre privé ECMAScript (`#`, tranche T3, décision de session [C]) : ni
   * `Object.values`, ni `for…in`, ni un accès par crochets (`svc['secrets']`), ni une conversion de type ne le
   * rendent ; de même pour les membres qui lisent la clé (`#stored`, `#keyOf`, `#secretFor`, `#scrub`) ou
   * rendent des requêtes non masquées (`#prepare`). Essai : `tests/integration/providers-private-members.test.ts`.
   */
  readonly #secrets: SecretStore;
  /** Aperçus faits, à confirmer une fois (D-344, constat SEC-08). */
  readonly #previews = new PreviewMemory<true>();
  /** Comptes ChatGPT (D-430) : connexions en cours, jetons du coffre, renouvellement. */
  readonly #chatgpt: ChatGptAccounts;

  constructor(
    private readonly s: WorkspaceSession,
    secrets: SecretStore,
    /** Appel d'API par le dispatcher (contrôles compris) : remise de l'audio par `recordings` (D2-7). */
    private readonly call: <M extends ApiMethod>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>> = () => {
      throw new PosError('INTERNAL', 'Appel d’API indisponible.');
    },
  ) {
    this.#secrets = secrets;
    this.#chatgpt = new ChatGptAccounts(
      {
        usable: () => secrets.available(),
        read: (id) => secrets.get(secretKey(id)),
        write: (id, value) => secrets.set(secretKey(id), value),
        remove: (id) => secrets.delete(secretKey(id)),
        readHost: () => secrets.get(CHATGPT_HOST_SLOT),
        writeHost: (value) => secrets.set(CHATGPT_HOST_SLOT, value),
        isLocked: (e) => isVaultLockedError(e),
      },
      () => Date.parse(this.s.clockNow()),
      // Navigateur du système ouvert par le processus principal (confirmation « Ouvrir <hôte> ? ») ; hors application de
      // bureau, l'adresse reste montrée, à ouvrir ou à copier.
      { open: async (url) => (await this.call('shell.openExternal', { url })).opened },
      // L'adresse du compte n'est jamais écrite dans l'espace (montrée à l'écran seulement).
      (id) => this.s.tx(() => this.record(id, 'key_set', 'Compte ChatGPT connecté : jetons gardés dans le coffre du poste, jamais dans l’Espace de travail')),
    );
  }

  /* ------------------------------------------------------------------------------- Catalogue */

  catalog(): ProvidersCatalog {
    return {
      providers: this.#withVerifications(PROVIDER_CATALOG.map(catalogEntry)),
      assistants: [...ASSISTANTS],
      askAssistants: ASK_ASSISTANTS.map((a) => ({ ...a, tasks: a.tasks.map((t) => ({ ...t, kinds: [...t.kinds] })) })),
      capabilityLabels: MODEL_CAPABILITY_LABELS,
      capabilitySourceLabels: CAPABILITY_SOURCE_LABELS,
    };
  }

  /** État « vérifié sur un compte réel » tiré des vérifications réussies de l'espace (D-346), jamais du catalogue du dépôt. */
  #withVerifications(entries: ProviderCatalogEntry[]): ProviderCatalogEntry[] {
    const proofs = verifiedProviders(this.s);
    return entries.map((e) => {
      const proof = proofs.get(e.id);
      return proof ? { ...e, status: 'verified', statusLabel: verifiedLabel(proof.date), verification: proof } : e;
    });
  }

  /* ------------------------------------------------------------------------------ Connexions */

  private row(id: string): ConfigRow {
    const r = this.s.db.get<ConfigRow>('SELECT * FROM provider_configs WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', `Connexion à un fournisseur introuvable : ${id}`);
    return r;
  }

  private descriptor(r: ConfigRow): ProviderDescriptor {
    const d = findProvider(r.provider_id);
    if (!d) throw new PosError('NOT_FOUND', `Fournisseur inconnu de cette version : ${r.provider_id}`);
    return d;
  }

  private options(r: ConfigRow): ProviderOptions {
    return parseJson<ProviderOptions>(r.options, {});
  }

  /** Valeur du coffre, `null` si absente ou coffre illisible. */
  #stored(id: string): string | null {
    try {
      return this.#secrets.get(secretKey(id));
    } catch {
      return null;
    }
  }

  /** Clé liée à l'adresse actuelle (R1-M-1) : une clé saisie pour une autre origine n'est jamais envoyée. */
  #keyOf(r: Pick<ConfigRow, 'id' | 'base_url' | 'provider_id'>): BoundSecret {
    // Compte (D-430) : jetons liés à l'origine de l'API ; « présent » seulement s'ils sont lisibles pour cette adresse.
    if (findProvider(r.provider_id)?.auth === 'account') {
      const read = readChatGptRecord(this.#stored(r.id), originOf(r.base_url));
      return read.state === 'ok' ? { state: 'ok', secret: read.record.accessToken } : { state: 'absent', secret: null };
    }
    return readBoundSecret(this.#stored(r.id), originOf(r.base_url));
  }

  private lastTest(r: ConfigRow): ProviderTestResult | null {
    const t = this.s.db.get<TestRow>('SELECT * FROM provider_tests WHERE config_id = ? ORDER BY at DESC, rowid DESC LIMIT 1', r.id);
    return t ? this.toTest(t, r) : null;
  }

  /** `current` : le test porte sur le réglage courant (adresse, modèle, version d'API, liaison). */
  private toTest(t: TestRow, r: ConfigRow): ProviderTestResult {
    return {
      current: t.scope === scopeOf(r, this.options(r)),
      id: t.id,
      configId: t.config_id,
      at: t.at,
      by: t.by_name,
      ok: t.ok === 1,
      rev: Number(t.rev),
      steps: parseJson(t.steps, []),
      error: t.error,
      errorKind: (t.error_kind as AssistantErrorKind | null) ?? null,
      models: parseJson(t.models, []),
      durationMs: Number(t.duration_ms),
    };
  }

  /** Conditions d'activation non remplies, lisibles. */
  private blockers(r: ConfigRow, d: ProviderDescriptor, o: ProviderOptions, lastTest: ProviderTestResult | null, key: BoundSecret = this.#keyOf(r)): string[] {
    const out: string[] = [];
    if (r.archived_at) return ['Cette connexion est retirée.'];
    const reason = notActivatableReason(d.label, d.status);
    if (reason) out.push(reason);
    const local = d.transcriptionProtocol === LOCAL_STT_PROTOCOL;
    if (!local) {
      if (!r.base_url) out.push('Saisissez l’adresse du point d’accès.');
      else out.push(...checkEndpoint(r.base_url, o.allowInsecure ?? false).problems);
      if (!r.model) out.push('Choisissez ou saisissez un modèle.');
      if (d.requires.includes('apiVersion') && !o.apiVersion) out.push('Saisissez la version d’API (aucune valeur n’est supposée).');
      if (key.state === 'other-address') out.push('Clé à ressaisir : celle de ce poste a été saisie pour une autre adresse.');
      else if (d.auth === 'api-key' && key.state !== 'ok') out.push('Enregistrez la clé du fournisseur (coffre du poste).');
      else if (d.auth === 'account' && key.state !== 'ok') out.push('Connectez votre compte (bouton « Continuer avec ChatGPT »).');
    } else if (!engineReadiness().ok) out.push(`Moteur de transcription incomplet : ${engineReadiness().detail} (le contrôle du moteur le redit).`);
    if (!lastTest || !lastTest.ok || !lastTest.current) out.push(local ? 'Lancez le contrôle du moteur (bouton « Vérifier le moteur ») : il n’utilise pas le réseau.' : 'Lancez un test de connexion réussi sur ce réglage (adresse et modèle actuels).');
    return out;
  }

  private toConfig(r: ConfigRow): ProviderConfig {
    const d = this.descriptor(r);
    const o = this.options(r);
    const embedded = d.transcriptionProtocol === LOCAL_STT_PROTOCOL;
    const endpoint = r.base_url ? endpointOf(r, o) : null;
    const lastTest = this.lastTest(r);
    // Une seule lecture déchiffrée du coffre par réglage affiché (R2-M-7).
    const key = this.#keyOf(r);
    // Vérification complète réussie sur le réglage courant (D-346) : la connexion est « vérifiée sur un compte réel ».
    const verification = lastVerification(this.s, r.id, scopeOf(r, o));
    const verified = !!verification?.ok && verification.current;
    return {
      id: r.id,
      providerId: d.id,
      providerLabel: d.label,
      capability: d.capability,
      status: verified ? 'verified' : d.status,
      statusLabel: verified ? verifiedLabel(verification.at, verification.onStation) : embedded ? LOCAL_TESTED_LABEL : PROVIDER_STATUS_LABELS[d.status],
      label: r.label,
      baseUrl: r.base_url,
      model: r.model,
      options: o,
      destination: embedded ? LOCAL_STT_DESTINATION : endpoint ? destinationLabel(endpoint) : 'adresse à saisir',
      sendsOutside: embedded ? false : d.protocol === 'claude-code' ? true : endpoint ? !endpoint.loopback : true,
      embedded,
      hasKey: key.state === 'ok',
      keyToReEnter: key.state === 'other-address',
      vaultAvailable: this.#secrets.available(),
      ...(d.auth === 'account' ? { account: { name: this.#chatgpt.accountOf(r.id, originOf(r.base_url)), pending: this.#chatgpt.pendingOf(r.id), lastError: this.#chatgpt.lastErrorOf(r.id) } } : {}),
      enabled: r.enabled === 1,
      consent: parseJson(r.consent ?? 'null', null),
      lastTest,
      verification,
      activationBlockers: this.blockers(r, d, o, lastTest, key),
      rev: Number(r.rev),
      createdAt: r.created_at,
      createdBy: r.created_by,
      updatedAt: r.updated_at,
      archivedAt: r.archived_at,
    };
  }

  list(p: { includeArchived?: boolean | undefined } = {}): ProviderConfig[] {
    return this.s.db
      .all<ConfigRow>('SELECT * FROM provider_configs WHERE (? = 1 OR archived_at IS NULL) ORDER BY created_at, id', p.includeArchived ? 1 : 0)
      .map((r) => this.toConfig(r));
  }

  get(id: string): ProviderConfig {
    return this.toConfig(this.row(id));
  }

  private checkSettings(d: ProviderDescriptor, baseUrl: string | null, o: ProviderOptions): void {
    const fixed = fixedBaseUrlOf(d);
    if (fixed && baseUrl !== fixed) throw new PosError('VALIDATION', `L’adresse de « ${d.label} » est fixée (${fixed}) : elle ne se change pas.`);
    if (baseUrl) {
      const c = checkEndpoint(baseUrl, o.allowInsecure ?? false);
      // Une adresse illisible est refusée ; une liaison non chiffrée non acceptée reste enregistrée mais bloque l'activation.
      if (!c.url) throw new PosError('VALIDATION', 'Adresse du point d’accès invalide.', c.problems.map((message) => ({ message })));
    }
    if (d.capability !== 'assistant' && !d.transcriptionProtocol) throw new PosError('UNSUPPORTED', `« ${d.label} » est seulement ${PROVIDER_STATUS_LABELS[d.status]} : il ne se configure pas encore.`);
  }

  private record(id: string, action: string, summary: string, data: Record<string, unknown> = {}): void {
    this.s.record({ projectId: null, entityKind: PROVIDER_ENTITY, entityId: id, action, data: { ref: 'Fournisseur', summary, ...data } });
  }

  create(p: { providerId: string; label?: string | undefined; baseUrl?: string | undefined; model?: string | undefined; options?: ProviderOptions | undefined }): ProviderConfig {
    const d = findProvider(p.providerId);
    if (!d) throw new PosError('NOT_FOUND', `Fournisseur inconnu : ${p.providerId}`);
    const reason = notActivatableReason(d.label, d.status);
    if (reason) throw new PosError('VALIDATION', reason);
    const { runsAt: _told, ...options } = p.options ?? {};
    const local = d.transcriptionProtocol === LOCAL_STT_PROTOCOL;
    const baseUrl = local ? null : p.baseUrl?.trim() || fixedBaseUrlOf(d) || d.defaultBaseUrl;
    this.checkSettings(d, baseUrl, options);
    const id = newId();
    const label = p.label?.trim() || d.label;
    this.s.tx(() => {
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO provider_configs (id, provider_id, label, base_url, model, options, enabled, consent, rev, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, 0, NULL, 1, ?, ?, ?, ?)`,
        id,
        d.id,
        label,
        baseUrl,
        local ? LOCAL_STT_MODEL_ID : p.model?.trim() || null,
        JSON.stringify(options),
        now,
        who,
        now,
        who,
      );
      this.record(id, 'created', `Connexion « ${label} » (${d.label}) créée, désactivée`, { providerId: d.id, baseUrl });
    });
    return this.get(id);
  }

  update(p: { id: string; rev: number; label?: string | undefined; baseUrl?: string | undefined; model?: string | undefined; options?: ProviderOptions | undefined }): ProviderConfig {
    let originChanged = false;
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée : elle ne se modifie plus.');
      const d = this.descriptor(r);
      const before = this.options(r);
      const options = { ...(p.options ?? before), runsAt: before.runsAt };
      const local = d.transcriptionProtocol === LOCAL_STT_PROTOCOL;
      const baseUrl = local ? r.base_url : p.baseUrl !== undefined ? p.baseUrl.trim() || null : r.base_url;
      const model = local ? r.model : p.model !== undefined ? p.model.trim() || null : r.model;
      // Une autre adresse ou un autre modèle rend peut-être les heures (D-1255), et s'exécute peut-être ailleurs (D-1485) : redemandé.
      if (baseUrl !== r.base_url || model !== r.model) Object.assign(options, { untimedModel: undefined, runsAt: undefined });
      this.checkSettings(d, baseUrl, options);
      const label = p.label?.trim() ?? r.label;
      const scopeChanged = scopeOf(r, before) !== scopeOf({ base_url: baseUrl, model }, options);
      // La clé ne suit jamais un changement d'hôte sans être ressaisie (revue du moment C, m2).
      originChanged = originOf(r.base_url) !== originOf(baseUrl);
      const disable = scopeChanged && r.enabled === 1;
      this.s.db.run(
        `UPDATE provider_configs SET label = ?, base_url = ?, model = ?, options = ?, enabled = ?, consent = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?`,
        label,
        baseUrl,
        model,
        JSON.stringify(options),
        disable ? 0 : r.enabled,
        scopeChanged ? null : r.consent,
        this.s.now(),
        this.s.actor.name,
        r.id,
      );
      this.record(
        r.id,
        'updated',
        `Connexion « ${label} » modifiée${disable ? ' : adresse ou modèle changés, connexion désactivée (nouvel accord nécessaire)' : ''}${originChanged && this.#stored(r.id) !== null ? ' ; hôte changé : clé effacée du coffre, à ressaisir' : ''}`,
        { baseUrl, model },
      );
    });
    if (originChanged) {
      try {
        this.#secrets.delete(secretKey(p.id));
      } catch {
        /* coffre illisible : la clé reste inutilisable, la connexion est désactivée */
      }
    }
    return this.get(p.id);
  }

  archive(p: { id: string; rev: number }): ProviderConfig {
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) return;
      const now = this.s.now();
      this.s.db.run(
        'UPDATE provider_configs SET enabled = 0, archived_at = ?, archived_by = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?',
        now,
        this.s.actor.name,
        now,
        this.s.actor.name,
        r.id,
      );
      this.record(r.id, 'archived', `Connexion « ${r.label} » retirée (clé effacée du coffre du poste ; historique conservé)`);
    });
    // Après la validation : la clé n'est plus utile. Une clé absente n'est pas une erreur.
    if (this.descriptor(this.row(p.id)).auth === 'account') {
      // Jetons effacés tout de suite ; le retrait chez OpenAI suit, sans retenir l'écran.
      void this.#chatgpt.disconnect(p.id).catch(() => undefined);
      return this.get(p.id);
    }
    try {
      this.#secrets.delete(secretKey(p.id));
    } catch {
      /* coffre illisible : la connexion reste retirée, la clé ne sert plus */
    }
    return this.get(p.id);
  }

  setKey(p: { id: string; key: string }): ProviderConfig {
    const r = this.row(p.id);
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée.');
    if (this.descriptor(r).auth === 'none') throw new PosError('VALIDATION', `« ${r.label} » ne demande aucune clé (moteur embarqué ou sans authentification).`);
    if (this.descriptor(r).auth === 'account') throw new PosError('VALIDATION', `« ${r.label} » se connecte avec votre compte, jamais par une clé saisie.`);
    const key = p.key.trim();
    if (!key) throw new PosError('VALIDATION', 'Clé vide.');
    const origin = originOf(r.base_url);
    if (!origin) throw new PosError('VALIDATION', 'Saisissez d’abord l’adresse du point d’accès : la clé lui est liée.');
    // Refus explicite si le poste ne chiffre pas (`secrets.ts`) : la clé n'est jamais écrite en clair. Elle est liée à
    // l'origine de l'adresse (R1-M-1) : jamais envoyée à une autre.
    this.#secrets.set(secretKey(r.id), bindSecret(key, origin));
    this.s.tx(() => this.record(r.id, 'key_set', `Clé de « ${r.label} » enregistrée dans le coffre du poste (jamais dans l’Espace de travail)`));
    return this.get(r.id);
  }

  async clearKey(p: { id: string }): Promise<ProviderConfig> {
    const r = this.row(p.id);
    // Trace écrite dès l'effacement du poste, sans attendre la réponse du service au retrait.
    const trace = () => this.s.tx(() => this.record(r.id, 'key_cleared', `Clé de « ${r.label} » effacée du coffre du poste`));
    if (this.descriptor(r).auth === 'account') await this.#chatgpt.disconnect(r.id, trace);
    else if (this.#secrets.delete(secretKey(r.id))) trace();
    return this.get(r.id);
  }

  /* ---------------------------------------------------------------------------- Test de connexion */

  /**
   * Message conservé sans la clé ni aucun fragment reconnaissable (revue du moment C, C3). Le nom du modèle choisi et
   * ceux que le service a listés (`listed` : liste tout juste lue) restent lisibles, même longs.
   */
  #scrub(id: string, text: string, listed: readonly ModelInfo[] = []): string {
    const stored = this.#stored(id);
    const r = this.row(id);
    const models = [...(this.options(r).models ?? []), ...listed].map((m) => m.id);
    return scrubSecrets(text, chatGptSecretsOf(stored) ?? [rawSecret(stored)], { keyLike: true, allow: r.model ? [r.model, ...models] : models });
  }

  /** Clé à envoyer : seulement si elle est liée à l'adresse actuelle ; sinon refus lisible, rien n'est envoyé. */
  #secretFor(r: ConfigRow, d: ProviderDescriptor): string | null {
    if (d.auth === 'none') return null;
    if (d.auth === 'account') {
      // Jeton du coffre ; renouvelé au moment de l'envoi s'il échoit (`#send`).
      const read = readChatGptRecord(this.#secrets.get(secretKey(r.id)), originOf(r.base_url));
      if (read.state === 'absent') throw new PosError('VALIDATION', CHATGPT_NOT_CONNECTED);
      if (read.state === 'reconnect') throw new PosError('VALIDATION', CHATGPT_RECONNECT);
      return read.record.accessToken;
    }
    const key = readBoundSecret(this.#secrets.get(secretKey(r.id)), originOf(r.base_url));
    if (key.state === 'other-address') throw new PosError('VALIDATION', SECRET_OTHER_ADDRESS);
    return key.secret;
  }

  /**
   * Seul passage des demandes d'assistant (D-430) : Claude Code du poste pour le protocole `claude-code` ; jeton du
   * compte renouvelé avant l'échéance (et une seule reprise après un refus 401) pour une connexion par compte ; sinon
   * le transport HTTP borné.
   */
  async #send(configId: string, spec: HttpRequestSpec, timeoutMs: number, signal?: AbortSignal, justBefore: () => void = () => {}, onChunk?: (chunk: Uint8Array) => void): Promise<{ status: number; text: string }> {
    const r = this.row(configId);
    const d = this.descriptor(r);
    assertFixedAddress(r, d);
    if (d.protocol === 'claude-code') {
      if (spec.method !== 'POST') throw new AssistantError('bad_request', 'Claude Code ne fournit pas de liste de modèles.');
      justBefore();
      return runClaudeCode(spec.body ?? '', timeoutMs, signal);
    }
    if (d.auth !== 'account') {
      if (spec.method === 'POST') await this.#assertPlace(r, timeoutMs, spec.headers['authorization'], signal);
      justBefore();
      return sendHttp(spec, timeoutMs, undefined, signal, onChunk);
    }
    const origin = originOf(r.base_url);
    if (originOf(spec.url) !== origin) throw new AssistantError('bad_request', 'L’adresse de la requête n’est pas celle de la connexion : rien n’a été envoyé.');
    const withToken = (token: string): HttpRequestSpec => ({ ...spec, headers: { ...spec.headers, authorization: `Bearer ${token}` } });
    /** Jeton en vigueur ; un arrêt demandé pendant son renouvellement est dit tout de suite après, sans envoi. */
    const access = async (stale: string | null = null): Promise<string> => {
      const token = await this.#chatgpt.accessToken(configId, origin, stale);
      if (signal?.aborted) throw new AssistantError('cancelled', 'Demande arrêtée par vous : aucune réponse n’a été demandée au service.');
      justBefore();
      return token;
    };
    const token = await access();
    const res = await sendHttp(withToken(token), timeoutMs, undefined, signal, onChunk);
    if (res.status !== 401) return res;
    return sendHttp(withToken(await access(token)), timeoutMs, undefined, signal, onChunk);
  }

  /** Avant chaque envoi (D-1485) : un modèle de ce poste qui s'exécute en fait ailleurs ne reçoit rien ; son texte n'était pas masqué. */
  async #assertPlace(r: ConfigRow, timeoutMs: number, authorization?: string, signal?: AbortSignal): Promise<void> {
    await assertOnStation(this.s, r, this.options(r), { timeoutMs, authorization, signal }, (summary) => this.record(r.id, 'updated', summary));
  }

  async test(id: string): Promise<ProviderTestResult> {
    const r = this.row(id);
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée.');
    const d = this.descriptor(r);
    let o = this.options(r);
    const started = Date.now();
    // `kept` : texte gardé de l'étape quand il diffère du texte montré (message du fournisseur, sonde P10).
    const steps: (ProviderTestResult['steps'][number] & { kept?: string })[] = [];
    let listed: ModelInfo[] | null = null;
    let error: AssistantError | null = null;
    let measured = false;
    const timeoutMs = Math.min(o.timeoutSeconds ?? defaultLimits(d).timeoutSeconds, TEST_TIMEOUT_SECONDS) * 1000;
    try {
      // Moteur embarqué (R-34) : auto-test sans réseau — présence des fichiers, chargement, inférence sur un silence.
      if (d.transcriptionProtocol === LOCAL_STT_PROTOCOL) {
        const ready = engineReadiness();
        steps.push({ label: 'Moteur de transcription', ok: ready.ok, detail: ready.detail });
        if (!ready.ok) throw new AssistantError('bad_request', ready.detail);
        const st = await localSelfTest(Math.max(timeoutMs, 60_000));
        steps.push({ label: 'Modèle de transcription', ok: st.ok, detail: st.ok ? 'Le modèle se charge et répond sur un court silence.' : st.detail });
        if (!st.ok) throw new AssistantError('invalid_response', st.detail);
        listed = [{ id: LOCAL_STT_MODEL_ID, label: LOCAL_STT_MODEL_LABEL, capabilities: {} }];
        measured = true;
        steps.push({ label: 'Requête de test', ok: true, detail: 'Contrôle mené sans aucun envoi : aucune donnée de l’Espace de travail ni audio n’a quitté le poste.' });
      } else {
        // Transcription (API compatible OpenAI) : même liste des modèles ; le test n'envoie jamais d'audio.
        const listProtocol = d.protocol ?? (d.transcriptionProtocol === 'openai-audio' ? 'openai' : null);
        if (d.protocol === 'claude-code') {
          // Claude Code du poste (D-430) : présent et connecté ? Rien d'autre que ce contrôle n'est envoyé.
          let auth: Awaited<ReturnType<typeof claudeCodeStatus>>;
          try {
            auth = await claudeCodeStatus();
          } catch (e) {
            steps.push({ label: 'Claude Code', ok: false, detail: errorMessages(e).join(' ') });
            throw e;
          }
          steps.push({ label: 'Claude Code', ok: auth.connected, detail: claudeCodeAuthLabel(auth) });
          if (!auth.connected) throw new AssistantError('auth', 'Connectez Claude Code à votre compte Claude : ouvrez un terminal, lancez « claude », puis suivez la connexion (commande /login).');
          listed = CLAUDE_CODE_MODELS.map((m) => ({ id: m.id, label: m.label, capabilities: {} }));
        }
        if (!listProtocol) throw new AssistantError('bad_request', `« ${d.label} » n’a pas encore d’adaptateur.`);
        if (!r.base_url) throw new AssistantError('bad_request', 'Saisissez l’adresse du point d’accès.');
        const endpoint = endpointOf(r, o);
        steps.push({ label: 'Adresse', ok: endpoint.ok, detail: endpoint.ok ? destinationLabel(endpoint) : endpoint.problems.join(' ') });
        if (!endpoint.ok) throw new AssistantError('bad_request', endpoint.problems.join(' '));
        let secret: string | null = null;
        try {
          secret = this.#secretFor(r, d);
        } catch (e) {
          if (isVaultLockedError(e)) throw e;
          steps.push({ label: 'Clé', ok: false, detail: errorMessages(e).join(' ') });
          throw new AssistantError('auth', errorMessages(e).join(' '));
        }
        if (d.auth === 'api-key' && !secret) {
          steps.push({ label: 'Clé', ok: false, detail: 'Aucune clé enregistrée dans le coffre du poste.' });
          throw new AssistantError('auth', 'Enregistrez la clé du fournisseur avant le test.');
        }
        const settings = endpointSettings(d, { url: endpoint.url!, model: r.model ?? '', apiVersion: o.apiVersion, sendsOutside: !endpoint.loopback });
        const modelsReq = listProtocol === 'claude-code' ? null : buildModelsRequest(listProtocol, settings, secret);
        if (modelsReq) {
          try {
            const res = await this.#send(id, modelsReq, timeoutMs);
            listed = parseModelsResponse(listProtocol, res.status, res.text);
            steps.push({ label: 'Liste des modèles', ok: true, detail: `${plural(listed.length, 'modèle lu', 'modèles lus')} auprès du fournisseur.` });
          } catch (e) {
            const err = e instanceof AssistantError ? e : new AssistantError('invalid_response', errorMessages(e).join(' '));
            // Une liste indisponible n'empêche pas la saisie explicite ; une erreur d'accès ou de réseau arrête le test.
            if (err.kind === 'auth' || err.kind === 'network' || err.kind === 'timeout' || err.kind === 'redirect') {
              steps.push({ label: 'Liste des modèles', ok: false, detail: err.message, kept: err.kept });
              throw err;
            }
            steps.push({ label: 'Liste des modèles', ok: false, detail: `${err.message} Saisissez le modèle explicitement.`, kept: `${err.kept} Saisissez le modèle explicitement.` });
          }
        } else if (listProtocol !== 'claude-code') {
          steps.push({ label: 'Liste des modèles', ok: true, detail: 'Non fournie par ce protocole : modèle (déploiement) saisi explicitement.' });
        }
        if (!r.model) {
          steps.push({ label: 'Requête de test', ok: false, detail: 'Choisissez un modèle, puis relancez le test.' });
          throw new AssistantError('bad_request', 'Choisissez un modèle, puis relancez le test.');
        }
        const place = d.auth === 'account' ? undefined : await newPlaceOf(r, o, { timeoutMs, authorization: modelsReq?.headers['authorization'] });
        if (place !== undefined) {
          keepPlace(this.s, id, place, (summary) => this.record(id, 'updated', summary));
          o = this.options(this.row(id));
          steps.push({ label: 'Lieu du modèle', ok: true, detail: placeStep(r.model, place) });
        }
        if (!d.protocol) {
          // Transcription : le test n'envoie aucun audio ; la transcription se vérifie au premier envoi, après accord.
          steps.push({ label: 'Modèle', ok: true, detail: `Modèle « ${r.model} » retenu. Le test n’envoie aucun audio : la transcription se vérifie au premier envoi, après votre accord.` });
        } else {
          const chat = buildChatRequest(d.protocol, settings, secret, { system: 'Test de connexion.', messages: [{ role: 'user', content: TEST_PROMPT }], maxTokens: testMaxTokens(o.maxTokens) });
          const res = await this.#send(id, chat, testTimeoutSeconds(d, endpoint.loopback, o.timeoutSeconds) * 1000);
          const answer = parseChatResponse(d.protocol, res.status, res.text, r.model);
          measured = true;
          steps.push({ label: 'Requête de test', ok: true, detail: `Réponse reçue du modèle « ${answer.model} » (message fixe, aucune donnée de l’Espace de travail).` });
        }
      }
    } catch (e) {
      // Coffre verrouillé : l'erreur dédiée remonte (invite de déverrouillage puis nouvel essai), aucun test échoué n'est enregistré.
      if (isVaultLockedError(e)) throw e;
      error = e instanceof AssistantError ? e : new AssistantError('invalid_response', errorMessages(e).join(' '));
    }
    // Aucune clé ni fragment de clé dans ce qui est conservé ni dans ce qui est rendu (un fournisseur peut renvoyer une
    // clé tronquée). Rien du message du fournisseur dans ce qui est conservé (sonde P10) : étapes et erreur gardées
    // avec leur texte `kept` ; le texte complet, épuré, n'est rendu qu'à l'auteur du test, dans la réponse de l'appel.
    const shownSteps: ProviderTestResult['steps'] = steps.map((s) => ({ label: s.label, ok: s.ok, detail: this.#scrub(id, s.detail, listed ?? []) }));
    const keptSteps: ProviderTestResult['steps'] = steps.map((s) => ({ label: s.label, ok: s.ok, detail: this.#scrub(id, s.kept ?? s.detail, listed ?? []) }));
    const errorMessage = error ? this.#scrub(id, error.kept, listed ?? []) : null;
    const errorShown = error ? this.#scrub(id, error.message, listed ?? []) : null;
    const testId = newId();
    this.s.tx(() => {
      const now = this.row(id);
      // Modèles lus fusionnés (les modèles saisis et les capacités déclarées sont conservés), texte mesuré.
      const opts = this.options(now);
      const models = mergeModels(opts.models ?? [], listed, measured ? now.model : null);
      const changed = JSON.stringify(models) !== JSON.stringify(opts.models ?? []);
      if (changed) {
        this.s.db.run('UPDATE provider_configs SET options = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', JSON.stringify({ ...opts, models }), this.s.now(), this.s.actor.name, id);
      }
      // Le test vaut pour le réglage testé (adresse, modèle, version d'API, liaison) : il est enregistré avec lui.
      this.s.db.run(
        `INSERT INTO provider_tests (id, config_id, rev, scope, at, by_name, ok, steps, error, error_kind, models, duration_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        testId,
        id,
        Number(r.rev),
        scopeOf(r, o),
        this.s.now(),
        this.s.actor.name,
        error ? 0 : 1,
        JSON.stringify(keptSteps),
        errorMessage,
        error?.kind ?? null,
        JSON.stringify((listed ?? []).map((m) => m.id)),
        Date.now() - started,
      );
      this.record(id, 'tested', error ? `Test de connexion de « ${r.label} » échoué : ${errorMessage}` : `Test de connexion de « ${r.label} » réussi`, { ok: !error });
    });
    const saved = this.toTest(this.s.db.get<TestRow>('SELECT * FROM provider_tests WHERE id = ?', testId)!, this.row(id));
    // Réponse de l'appel seulement (rien n'est stocké) : étapes et erreur avec le message du fournisseur, épurés.
    return { ...saved, steps: shownSteps, error: errorShown };
  }

  /**
   * Vérification complète sur le service réel (US-043, D-346 ; `verification.ts`) : test de connexion puis trois demandes
   * fictives contrôlées. Connexion d'assistant seulement ; aucune donnée de l'espace n'est envoyée, aucun accord exigé
   * (comme le test).
   */
  async verify(id: string): Promise<ProviderVerification> {
    const r = this.row(id);
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée.');
    const d = this.descriptor(r);
    if (!d.protocol) throw new PosError('UNSUPPORTED', 'La vérification complète concerne les connexions d’assistant ; une connexion de transcription se contrôle par son test.');
    if (!r.model) throw new PosError('VALIDATION', 'Choisissez un modèle, puis lancez la vérification.');
    const o = this.options(r);
    const endpoint = r.base_url ? endpointOf(r, o) : null;
    const scope = scopeOf(r, o);
    return runVerification({
      session: this.s,
      config: {
        id,
        providerId: d.id,
        label: r.label,
        model: r.model,
        destination: endpoint ? destinationLabel(endpoint) : 'adresse à saisir',
        scope,
        maxTokens: o.maxTokens ?? defaultLimits(d).maxTokens,
        onStation: endpoint?.loopback ?? false,
      },
      test: async () => {
        const t = await this.test(id);
        return { ok: t.ok, error: this.lastTest(this.row(id))?.error ?? null };
      },
      send: (request) => this.#sendFixed(id, request),
      unchanged: () => {
        const now = this.row(id);
        return !now.archived_at && scopeOf(now, this.options(now)) === scope;
      },
      scrub: (text) => this.#scrub(id, text),
      rethrow: (e) => isVaultLockedError(e),
      record: (summary, data) => this.record(id, 'verified', summary, data),
    });
  }

  /** Envoi d'une demande fixe (sans donnée de l'espace) au modèle de la connexion, avec la clé liée à l'adresse ; texte de la réponse. */
  async #sendFixed(id: string, request: AssistantRequest): Promise<string> {
    const r = this.row(id);
    const d = this.descriptor(r);
    const o = this.options(r);
    const endpoint = endpointOf(r, o);
    if (!d.protocol || !endpoint.ok || !r.model) throw new AssistantError('bad_request', 'Réglage de la connexion incomplet.');
    const spec = buildChatRequest(d.protocol, endpointSettings(d, { url: endpoint.url!, model: r.model, apiVersion: o.apiVersion, sendsOutside: !endpoint.loopback }), this.#secretFor(r, d), request);
    const res = await this.#send(r.id, spec, (o.timeoutSeconds ?? defaultLimits(d).timeoutSeconds) * 1000);
    return parseChatResponse(d.protocol, res.status, res.text, r.model).text;
  }

  /* ------------------------------------------------------------------ Connexion par clé en une étape */

  /**
   * Service branché par clé en une étape (D-318, étendu par D-581) : la connexion de ce service est reprise (la plus
   * ancienne non retirée) ou créée désactivée ; la clé va dans le coffre du poste ; `chooseModel` fait la suite. Rien
   * n'est activé : l'accord reste à donner par `enable`.
   */
  async connectKey(p: { providerId: KeyServiceId; key: string; model?: string | undefined; baseUrl?: string | undefined }): Promise<AssistantConnection> {
    let cfg = this.list().find((c) => c.providerId === p.providerId) ?? null;
    if (!cfg) cfg = this.create({ providerId: p.providerId, label: keyService(p.providerId)!.label, baseUrl: p.baseUrl });
    else if (p.baseUrl !== undefined && checkEndpoint(p.baseUrl).url !== cfg.baseUrl) cfg = this.update({ id: cfg.id, rev: cfg.rev, baseUrl: p.baseUrl });
    // La clé part à l'adresse gardée dans l'espace : une autre que celle du service (espace venu d'ailleurs) est refusée ici,
    // où l'écran ne nomme que le service (D-581). Une adresse de ce poste ne fait rien sortir.
    if (p.baseUrl === undefined && cfg.sendsOutside && !isServiceAddress(p.providerId, cfg.baseUrl)) throw new PosError('VALIDATION', `L’adresse de « ${cfg.label} » n’est pas celle du service (${keyService(p.providerId)!.company}) : la clé n’a pas été envoyée. Vérifiez l’adresse dans « Services d’IA », ou retirez cette connexion.`);
    const slot = secretKey(cfg.id);
    const before = cfg.hasKey ? this.#secrets.get(slot) : null;
    // Ancienne clé dite « en service » seulement si elle a déjà été vérifiée.
    const kept = before !== null && cfg.lastTest?.ok ? ' L’ancienne clé reste en service.' : '';
    cfg = this.setKey({ id: cfg.id, key: p.key });
    try {
      return await this.chooseModel({ id: cfg.id, model: p.model });
    } catch (e) {
      // Clé saisie refusée, ou service qui ne répond pas : l'ancienne, qui servait peut-être déjà, est remise.
      const refused = e instanceof PosError && (e.details as { kind?: AssistantErrorKind } | undefined)?.kind === 'auth';
      if (before !== null) {
        this.#secrets.set(slot, before);
        this.s.tx(() => this.record(cfg.id, 'key_set', `Nouvelle clé de « ${cfg.label} » ${refused ? 'refusée' : 'non vérifiée'} : l’ancienne est gardée`));
      }
      if (refused) throw new PosError('VALIDATION', `Cette clé a été refusée.${kept}`);
      if (kept && e instanceof PosError && !isVaultLockedError(e)) throw new PosError(e.code, `${e.message}${kept}`, e.details);
      throw e;
    }
  }

  /**
   * Choix du modèle puis test (D-581) : la liste est lue auprès du service (aucune donnée de l'espace n'est envoyée) ; le
   * modèle demandé est retenu, sinon celui déjà choisi s'il est toujours offert, sinon le modèle proposé. N'active rien.
   */
  async chooseModel(p: { id: string; model?: string | undefined }): Promise<AssistantConnection> {
    const models = await this.#listModelIds(p.id);
    const cfg = this.get(p.id);
    const model = p.model ?? (cfg.model && models.includes(cfg.model) ? cfg.model : preferredModel(cfg.providerId, models));
    if (!model) throw new PosError('VALIDATION', cfg.sendsOutside ? `« ${cfg.label} » ne propose aucun modèle pour cet accès : vérifiez-le auprès du service.` : `Aucun modèle n’est installé dans « ${cfg.label} » : téléchargez-en un, puis recommencez.`);
    if (model !== cfg.model) this.update({ id: cfg.id, rev: cfg.rev, model });
    const test = await this.test(cfg.id);
    return { config: this.get(cfg.id), test, models };
  }

  /**
   * Compte ChatGPT (D-430) : la connexion « ChatGPT (mon compte) » de l'espace est reprise ou créée désactivée, puis la
   * page de connexion d'OpenAI est ouverte dans le navigateur du système. Le retour est attendu en arrière-plan : la
   * connexion rendue porte l'adresse (à ouvrir ou copier si le navigateur n'a pas été ouvert) ; une fois les jetons
   * gardés, la trace « compte connecté » avertit l'écran, qui lance le test. Rien n'est activé.
   */
  async connectChatGpt(): Promise<ProviderConfig> {
    const cfg = this.list().find((c) => c.providerId === CHATGPT_PROVIDER_ID) ?? this.create({ providerId: CHATGPT_PROVIDER_ID, label: CHATGPT_CONNECTION_LABEL });
    // Jetons liés à la seule API du compte, jamais à l'adresse gardée dans l'espace (relecture D-430, B1).
    const api = chatGptEndpoints().api;
    const origin = originOf(api);
    if (!origin || cfg.baseUrl !== api) throw new PosError('VALIDATION', FIXED_ADDRESS_CHANGED);
    await this.#chatgpt.connect(cfg.id, origin);
    return this.get(cfg.id);
  }

  /** Abandon d'une connexion ChatGPT en cours (le navigateur n'a pas été utilisé). */
  cancelChatGpt(p: { id: string }): ProviderConfig {
    this.#chatgpt.cancel(this.row(p.id).id);
    return this.get(p.id);
  }

  /**
   * Compte Claude par Claude Code du poste (D-430) : la connexion « Claude (mon compte) » est reprise ou créée
   * désactivée, le modèle demandé (alias, « sonnet » par défaut) retenu, puis le test lancé (Claude Code présent et
   * connecté, courte demande fixe). Rien n'est activé.
   */
  async connectClaudeCode(p: { model?: string | undefined }): Promise<AssistantConnection> {
    let cfg = this.list().find((c) => c.providerId === CLAUDE_CODE_PROVIDER_ID) ?? this.create({ providerId: CLAUDE_CODE_PROVIDER_ID, label: CLAUDE_CODE_CONNECTION_LABEL, options: { timeoutSeconds: CLAUDE_CODE_TIMEOUT_SECONDS } });
    const model = p.model ?? cfg.model ?? CLAUDE_CODE_MODELS[0].id;
    if (model !== cfg.model) cfg = this.update({ id: cfg.id, rev: cfg.rev, model });
    const test = await this.test(cfg.id);
    return { config: this.get(cfg.id), test, models: CLAUDE_CODE_MODELS.map((m) => m.id) };
  }

  /**
   * Liste des modèles lue auprès du fournisseur (sans test enregistré, sans aucune donnée de l'espace) ; fusionnée dans
   * les modèles connus de la connexion. Une erreur rend le seul texte fixe (`kept`), épuré de la clé.
   */
  async #listModelIds(id: string): Promise<string[]> {
    const r = this.row(id);
    const d = this.descriptor(r);
    const o = this.options(r);
    if (!d.protocol || !r.base_url) throw new PosError('VALIDATION', 'Cette connexion ne lit pas de liste de modèles.');
    const endpoint = checkEndpoint(r.base_url, o.allowInsecure ?? false);
    if (!endpoint.ok) throw new PosError('VALIDATION', endpoint.problems.join(' '));
    const req = buildModelsRequest(d.protocol, { baseUrl: endpoint.url! }, this.#secretFor(r, d));
    if (!req) return [];
    let listed: ModelInfo[];
    try {
      const res = await this.#send(id, req, Math.min(o.timeoutSeconds ?? defaultLimits(d).timeoutSeconds, TEST_TIMEOUT_SECONDS) * 1000);
      listed = parseModelsResponse(d.protocol, res.status, res.text);
    } catch (e) {
      if (isVaultLockedError(e)) throw e;
      const kept = e instanceof AssistantError ? e.kept : errorMessages(e).join(' ');
      throw new PosError('VALIDATION', this.#scrub(id, kept), e instanceof AssistantError ? { kind: e.kind } : undefined);
    }
    this.s.tx(() => {
      const now = this.row(id);
      const opts = this.options(now);
      const merged = mergeModels(opts.models ?? [], listed, null);
      if (JSON.stringify(merged) !== JSON.stringify(opts.models ?? [])) {
        this.s.db.run('UPDATE provider_configs SET options = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', JSON.stringify({ ...opts, models: merged }), this.s.now(), this.s.actor.name, id);
      }
    });
    return listed.map((m) => m.id);
  }

  /* ---------------------------------------------------------------------------------- Activation */

  /**
   * Activation après accord (D6, tranche T3) : pour une connexion d'assistant, l'accord nomme ses assistants
   * (`assistants`, au moins un, valeurs de `CONSENT_ASSISTANTS` ; sans liste, « Réunion — actions » seul) et porte
   * leurs genres de données (`kinds`, clés stables) ; une connexion de transcription garde son accord d'avant T3 et
   * refuse `assistants`. Les libellés (`dataSent`) restent montrés ; seuls `assistants` et `kinds` sont relus.
   */
  enable(p: { id: string; rev: number; consent: true; assistants?: string[] | undefined }): ProviderConfig {
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      const config = this.toConfig(r);
      if (config.activationBlockers.length) {
        throw new PosError('VALIDATION', 'Cette connexion ne peut pas être activée.', config.activationBlockers.map((message) => ({ message })));
      }
      if (p.consent !== true) throw new PosError('VALIDATION', 'L’accord explicite sur les données envoyées est obligatoire.');
      if (config.capability === 'transcription' && p.assistants !== undefined) {
        throw new PosError('VALIDATION', 'Une connexion de transcription ne nomme aucun assistant : son accord porte sur l’audio envoyé.');
      }
      let named: { assistants: string[]; kinds: string[] } | null = null;
      if (config.capability !== 'transcription') {
        const assistants = [...new Set(p.assistants ?? [LEGACY_CONSENT_ASSISTANT])];
        if (!assistants.length) throw new PosError('VALIDATION', 'Nommez au moins un assistant couvert par l’accord.');
        const unknown = assistants.filter((a) => !CONSENT_ASSISTANTS.includes(a));
        if (unknown.length) throw new PosError('VALIDATION', `Assistant inconnu de cette version : ${unknown.join(', ')}.`, unknown.map((a) => ({ path: 'assistants', message: `Assistant inconnu : ${a}` })));
        const kinds = new Set(assistants.flatMap((a) => assistantConsentKinds(a)!));
        named = { assistants, kinds: DATA_KINDS.filter((k) => kinds.has(k)) };
      }
      const dataSent =
        config.capability === 'transcription'
          ? config.embedded
            ? ['l’audio de l’enregistrement choisi, préparé et transcrit sur ce poste à chaque demande, seulement après votre accord pour cet envoi : aucune donnée ne quitte le poste', 'un contrôle du moteur lors du test de connexion (aucun réseau, aucun audio de l’Espace de travail)']
            : ['l’audio de l’enregistrement choisi, à chaque envoi et seulement après votre accord pour cet envoi', 'une demande de la liste des modèles lors du test de connexion (aucun audio)']
          : [
              ...new Set([
                // Libellés d'avant T3 pour « Réunion — actions » (table figée de `consent.ts`) ; libellés des genres sinon.
                ...named!.assistants.flatMap((a) => ASSISTANTS.find((x) => x.kind === a)?.dataSent ?? (assistantConsentKinds(a) ?? []).map((k) => DATA_KIND_LABELS[k])),
                'un court message fixe lors du test de connexion',
              ]),
            ];
      const consent: StoredConsent = { by: this.s.actor.name, at: this.s.now(), destination: config.destination, dataSent, ...(named ?? {}) };
      this.s.db.run('UPDATE provider_configs SET enabled = 1, consent = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', JSON.stringify(consent), this.s.now(), this.s.actor.name, r.id);
      this.record(r.id, 'enabled', `Connexion « ${r.label} » activée — données envoyées acceptées pour ${config.destination}`, { consent });
    });
    return this.get(p.id);
  }

  disable(p: { id: string; rev: number }): ProviderConfig {
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      if (r.enabled !== 1) return;
      this.s.db.run('UPDATE provider_configs SET enabled = 0, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.actor.name, r.id);
      this.record(r.id, 'disabled', `Connexion « ${r.label} » désactivée`);
    });
    return this.get(p.id);
  }

  /* ---------------------------------------------------------------------------------- Assistants */

  private assistant(kind: AssistantKind): AssistantDefinition {
    const a = ASSISTANTS.find((x) => x.kind === kind);
    if (!a) throw new PosError('NOT_FOUND', `Assistant inconnu : ${kind}`);
    return a;
  }

  /**
   * Connexion d'assistant utilisable pour un envoi (partagée par `prepare` et le registre des envois) : activée, de
   * capacité `assistant`, protocole, adresse et modèle présents, adresse acceptée. Aucune clé lue ici.
   */
  private openAssistant(configId: string) {
    const r = this.row(configId);
    const d = this.descriptor(r);
    const o = this.options(r);
    if (r.archived_at || r.enabled !== 1) throw new PosError('VALIDATION', `La connexion « ${r.label} » n’est pas activée : activez-la dans « Services d’IA » (données envoyées acceptées) avant tout envoi.`);
    if (d.capability !== 'assistant') throw new PosError('VALIDATION', `« ${r.label} » n’est pas un assistant.`);
    if (!d.protocol || !r.base_url || !r.model) throw new PosError('VALIDATION', 'Réglage incomplet : adresse et modèle sont nécessaires.');
    const endpoint = endpointOf(r, o);
    if (!endpoint.ok) throw new PosError('VALIDATION', 'Adresse du point d’accès refusée.', endpoint.problems.map((message) => ({ message })));
    assertFixedAddress(r, d);
    if (endpoint.relayed) assertPlaceAgreed(r);
    // Claude Code envoie toujours chez Anthropic, quelle que soit l'adresse affichée : masquage et aperçu en tiennent compte.
    const sendsOutside = d.protocol === 'claude-code' || !endpoint.loopback;
    return { r, d, o, endpoint, protocol: d.protocol, baseUrl: r.base_url, model: r.model, sendsOutside };
  }

  /**
   * Préparation d'un aperçu (`moment` = `preview`) ou d'un envoi (`run`). Ordre des contrôles (T3) : connexion
   * (`openAssistant`), projet modifiable, type et source, **accord** (`checkPreviewConsent` à l'aperçu,
   * `checkConsent` à l'envoi), puis seulement la clé (coffre du poste) et les requêtes. Rend des requêtes non masquées :
   * membre privé ECMAScript.
   */
  /**
   * Masquage du texte d'une réunion avant l'envoi (IA-ANON, étape 4) : pour une connexion hors du poste seulement, noms
   * connus, courriels, téléphones, montants et adresses partent sous étiquettes. Recalculé à l'aperçu puis à l'envoi
   * (étiquettes déterministes : les corps sont identiques) ; rien n'en est gardé.
   */
  async #maskFor(p: AssistantInput): Promise<MaskedForSend | null> {
    const { sendsOutside } = this.openAssistant(p.configId);
    return maskIfOutside(this.s, this.call as unknown as AnonymizeCall, { sendsOutside, projectId: p.projectId }, p.text.trim());
  }

  #prepare(p: AssistantInput, moment: 'preview' | 'run', masked: MaskedForSend | null): Prepared {
    const { r, d, o, endpoint, model, sendsOutside } = this.openAssistant(p.configId);
    const project = this.s.projects.get(p.projectId);
    this.s.projects.assertWritable(project);
    const def = this.s.projects.methodOf(project);
    const type = findType(def, p.targetTypeKey);
    const assistant = this.assistant(p.assistant);
    if (!type) throw new PosError('VALIDATION', `Le type « ${p.targetTypeKey} » n’existe pas dans la méthode du projet.`);
    if (!type.traits.includes(assistant.targetTrait)) throw new PosError('VALIDATION', `Le type « ${type.label} » n’est pas un type d’action : choisissez un type d’action.`);
    const source = p.sourceItemId ? this.s.items.get(p.sourceItemId) : null;
    if (source && source.projectId !== project.id) throw new PosError('VALIDATION', 'La source doit appartenir au projet.');
    // Accord par assistant et par genre (D6, T3) : avant toute lecture du coffre et tout réseau. À l'envoi, la source est
    // connue (transcription avec `recordingGuard`, texte sinon) ; à l'aperçu, ses genres non couverts sont rendus.
    const consent = parseJson<StoredConsent | null>(r.consent ?? 'null', null);
    const task = RUN_TASKS[p.assistant];
    if (moment === 'run') checkConsent(consent, { assistant: p.assistant, task, source: p.recordingGuard ? 'transcription' : 'text' });
    const { gaps } = checkPreviewConsent(consent, { assistant: p.assistant, task });
    const reference = meetingReference({ today: toIsoDate(new Date(this.s.clockNow())), meetingDate: source && findType(def, source.typeKey)?.traits.includes('meeting') ? meetingDate(def, source) : null, covered: consentKinds(consent).includes('meeting.date') });
    // « store: false » (IA-ANON, étape 2 ; effet non vérifié, voir `retention.ts`) : seulement en ligne, pour le seul service OpenAI.
    const settings = endpointSettings(d, { url: endpoint.url!, model, apiVersion: o.apiVersion, sendsOutside });
    let secret: string | null = null;
    if (d.auth !== 'none') secret = this.#secretFor(r, d);
    if (d.auth === 'api-key' && !secret) throw new PosError('VALIDATION', 'Aucune clé enregistrée dans le coffre du poste pour cette connexion.');
    // Texte long (transcription) : une requête par partie de 20 000 caractères au plus (mission 2, D2-7).
    // En ligne : le texte part sous étiquettes (IA-ANON) ; les parties d'origine servent à relire la réponse retraduite.
    const parts = splitForAssistant(masked ? masked.text : p.text.trim());
    let specs;
    try {
      specs = parts.map((part) => buildChatRequest(d.protocol!, settings, secret, meetingActionsRequest(part, o.maxTokens ?? defaultLimits(d).maxTokens, reference.line)));
    } catch (e) {
      throw new PosError('VALIDATION', errorMessages(e).join(' '));
    }
    const spec = specs[0]!;
    const body = spec.body ?? '';
    const bodies = specs.map((x) => x.body ?? '');
    const fingerprint = checksumOf({ config: [r.id, Number(r.rev)], url: spec.url, bodies, projectId: project.id, target: type.key, source: p.sourceItemId ?? null });
    const preview: AssistantPreview = {
      config: { id: r.id, label: r.label, providerLabel: d.label, model, destination: destinationLabel(endpoint), sendsOutside },
      assistant,
      target: { key: type.key, label: type.label },
      // Mentions d'IA-ANON (étiquettes posées, paramètre transmis sur la conservation) : seulement pour une connexion hors du poste.
      dataSent: [...assistant.dataSent.flatMap((x) => (x === MEETING_DATE_SENT ? reference.sent : [x])), ...(masked ? masked.notices : []), ...[retentionNotice(body, sendsOutside)].filter((n): n is string => n !== null)],
      request: { method: spec.method, url: spec.url, headers: redactHeaders(spec.headers), body },
      requests: specs.map((x) => ({ method: x.method, url: x.url, headers: redactHeaders(x.headers), body: x.body ?? '' })),
      size: bodies.reduce((n, b) => n + b.length, 0),
      costs: costsOf(o),
      fingerprint,
      consentGaps: gaps,
    };
    // IA-ANON (relance 2) : `sourceParts` est le texte **d'origine** de chaque partie (positions et empreinte des citations) ;
    // `sources` garde aussi le texte retraduit, auquel la réponse retraduite est comparée.
    const sources = masked ? masked.sources(parts) : null;
    return { preview, row: r, descriptor: d, requests: specs, sourceParts: sources ? sources.map((x) => x.original) : parts, sources, masked, timeoutMs: (o.timeoutSeconds ?? defaultLimits(d).timeoutSeconds) * 1000 };
  }

  /** Vrai si l'accord enregistré sur cette ligne couvre encore l'envoi (relecture après la réponse, T3). */
  #consentHolds(row: ConfigRow, p: AssistantInput): boolean {
    try {
      checkConsent(parseJson<StoredConsent | null>(row.consent ?? 'null', null), { assistant: p.assistant, task: RUN_TASKS[p.assistant], source: p.recordingGuard ? 'transcription' : 'text' });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Intitulés de l'ordre du jour de la réunion source (r4-propositions), lus par le module des réunions ;
   * `[]` sans source, si la source n'est pas une réunion ou ne peut pas être lue (aucun point : hors ordre du jour).
   */
  async #agendaTitles(sourceItemId: string | undefined): Promise<string[]> {
    if (!sourceItemId) return [];
    try {
      return (await this.call('meetings.get', { meetingId: sourceItemId })).agenda.map((a) => a.title);
    } catch {
      return [];
    }
  }

  async preview(p: AssistantInput): Promise<AssistantPreview> {
    const { preview } = this.#prepare(p, 'preview', await this.#maskFor(p));
    this.#previews.remember(preview.fingerprint, true);
    return preview;
  }

  async run(p: AssistantInput & { fingerprint: string }): Promise<AssistantRunResult> {
    const rules = rulesInForce(this.s);
    const prepared = this.#prepare(p, 'run', await this.#maskFor(p));
    if (prepared.preview.fingerprint !== p.fingerprint) {
      throw new PosError('CONFLICT', 'Les données à envoyer ou le réglage ont changé depuis l’aperçu : rien n’a été envoyé. Revoyez l’aperçu puis confirmez.');
    }
    // Aperçu exigé (D-344) : l'empreinte, recalculée à l'identique, doit aussi venir d'un aperçu de ce service non encore
    // confirmé ; les refus d'accord, de réglage et de données changées passent avant (leur message dit quoi faire).
    if (this.#previews.take(p.fingerprint) !== true) throw new PosError('CONFLICT', NOT_PREVIEWED);
    const { preview, descriptor } = prepared;
    const runId = newId();
    // Une réponse par partie ; tout ou rien : un échec d'une partie n'écrit que sa trace.
    const responses: string[] = [];
    /** Parties dont la réponse a été coupée par le service. */
    const cutParts: number[] = [];
    let usage: AssistantUsage | null = null;
    let failure: AssistantError | null = null;
    // Texte d'une transcription : l'accord d'enregistrement est relu avant chaque partie et avant de conserver quoi que
    // ce soit (M2R1-M-1, M2R1-M-2) ; le module `recordings` en décide (dispatcher).
    const guard = async (): Promise<string | null> => {
      const stop = await recorded();
      // Dernier contrôle avant chaque partie : la règle du projet a pu changer (D-1010).
      return stop ?? (preview.config.sendsOutside && isOnlineForbidden(this.s, p.projectId) ? READING_FORBIDDEN : null);
    };
    const recorded = async (): Promise<string | null> => {
      if (!p.recordingGuard) return null;
      const g = await this.call('recordings.sendAllowed', { transcriptId: p.recordingGuard.transcriptId, consentId: p.recordingGuard.consentId });
      return g.allowed ? null : (g.reason ?? 'Envoi non permis.');
    };
    // Taille réellement envoyée (parties effectivement parties) : la trace d'un envoi arrêté ne compte que celles-ci (M2R3-M-2).
    let sentParts = 0;
    let sentChars = 0;
    // Empreinte des parties réellement parties (M2R4-M-4) ; une partie compte dès que son envoi commence (prudent).
    const sentBodies: string[] = [];
    let partsNoted = false;
    const partsNote = () => (sentParts ? ` (${sentParts} ${sentParts > 1 ? 'parties' : 'partie'} sur ${prepared.requests.length} déjà ${sentParts > 1 ? 'envoyées' : 'envoyée'} ; reçu après l’arrêt de l’envoi : non conservé)` : '');
    try {
      for (const [i, request] of prepared.requests.entries()) {
        let stop: string | null;
        try {
          stop = await guard();
        } catch (e) {
          partsNoted = true;
          throw new AssistantError('bad_request', `Contrôle de l’accord impossible avant la partie ${i + 1} sur ${prepared.requests.length} (${errorMessages(e).join(' ')})${partsNote()} : aucune proposition créée.`);
        }
        if (stop) {
          failure = new AssistantError('bad_request', `${stop} Envoi arrêté avant la partie ${i + 1} sur ${prepared.requests.length}${partsNote()} : aucune proposition créée.`);
          break;
        }
        sentParts++;
        sentChars += (request.body ?? '').length;
        sentBodies.push(request.body ?? '');
        const res = await this.#send(preview.config.id, request, prepared.timeoutMs, undefined, () => (assertStillThere(this.row(preview.config.id), preview.config, request.url), preview.config.sendsOutside && assertRulesUnchanged(this.s, rules)));
        const answer = parseChatResponse(descriptor.protocol!, res.status, res.text, preview.config.model);
        responses.push(answer.text);
        if (answer.truncated) cutParts.push(i + 1);
        usage = addUsage(usage, answer.usage);
      }
    } catch (e) {
      failure = e instanceof AssistantError ? e : new AssistantError('invalid_response', errorMessages(e).join(' '));
      // Panne après des parties déjà reçues : leurs réponses ne sont pas conservées, et le message le dit (M2R4-M-4).
      // La note complète les deux textes : celui rendu à l'appelant et celui gardé (sans message du fournisseur).
      if (sentParts > 1 && !partsNoted) {
        failure = withAssistantNote(failure, ` (${sentParts - 1} ${sentParts - 1 > 1 ? 'parties' : 'partie'} sur ${prepared.requests.length} déjà ${sentParts - 1 > 1 ? 'reçues' : 'reçue'} avant la panne : ${sentParts - 1 > 1 ? 'non conservées' : 'non conservée'})`);
      }
    }
    const sentSha = sha256(sentBodies.join('\n'));
    const base = {
      id: runId,
      config_id: preview.config.id,
      project_id: p.projectId,
      assistant: p.assistant,
      task: null,
      by_name: this.s.actor.name,
      destination: preview.config.destination,
      model: preview.config.model,
      sent_chars: sentChars,
      sent_sha256: sentSha,
      usage: usage ? JSON.stringify(usage) : null,
    };
    // Échec : la trace (`provider_runs`) et l'historique ne reçoivent que le texte gardé (`kept`), sans message du
    // fournisseur, qui peut recopier une partie du texte envoyé (sonde P10). Le message complet, épuré des secrets, est
    // rendu au seul appelant, dans la réponse de cet appel ; il n'est stocké nulle part.
    // Écriture extraite dans `recordFailedRun` (registre des envois, tranche T0), partagée avec le moteur des questions.
    const fail = (raw: AssistantError, warnings: string[] = []) => {
      const { shown } = this.recordFailedRun({ ...base, labels: { assistant: preview.assistant.label, config: preview.config.label } }, raw, warnings);
      return { run: { ...this.getRun(runId), error: shown }, proposals: [] };
    };
    // Échec d'écriture des propositions ou des brouillons : le détail peut citer des valeurs de la réponse de
    // l'assistant (tirées du texte envoyé) ; seul le code d'erreur est gardé, le détail est rendu à l'appelant.
    const notSaved = (e: unknown, what: string, end: string) => {
      const code = PosError.is(e) ? ` (${e.code})` : '';
      return new AssistantError('invalid_response', `${what} : ${errorMessages(e).join(' ; ')}. ${end}`, null, `${what}${code} : détail montré à l’envoi seulement, non conservé. ${end}`);
    };
    if (failure) return fail(failure);
    const project = this.s.projects.get(p.projectId);
    const method = this.s.projects.methodOf(project);
    const type = findType(method, p.targetTypeKey)!;
    // Mandat D-288, r4-propositions : type de la méthode par nature (action, décision, réserve, question).
    const types = natureTypes(method, type.key);
    // Réponse retraduite sur le poste avant lecture (IA-ANON) : titres, responsables et citations portent les vraies valeurs,
    // et la citation est comparée au texte lui aussi retraduit (jamais une réponse masquée contre un texte d'origine).
    // Une proposition qui cite encore une étiquette que ce poste n'a pas posée n'est pas créée ; un avertissement le dit (relance 1, M6).
    // AP-FIN-C : chaque avertissement a sa forme codée (rang, code, nombres) ; ceux que `withoutUnknownLabels` ajoute en
    // fin de liste reçoivent le code « étiquette inconnue » de leur partie (jamais l'étiquette, tirée de la réponse).
    const parsedParts = responses.map((t, i) => {
      const restored = prepared.masked ? prepared.masked.restoreReplyChecked(t) : { text: t, unknown: [] };
      const source = prepared.sources?.[i];
      const read = parseMeetingActions(restored.text, types, { text: source ? source.restored : prepared.sourceParts[i]!, part: i + 1 });
      // Citation retrouvée dans le texte retraduit, puis ramenée sur le texte d'origine de la partie (relance 2).
      return citedOnOriginal(padWarningCodes(withoutUnknownLabels(read, restored.unknown), { code: 'etiquette-inconnue', part: i + 1 }), source);
    });
    const parsed = parsedParts.every((x) => x !== null) ? mergeActions(parsedParts as NonNullable<(typeof parsedParts)[number]>[]) : null;
    if (parsed && responses.length > 1) {
      const partsNote: CodedWarning = { code: 'parties', count: responses.length };
      parsed.warnings.unshift(codedWarningText(partsNote));
      parsed.coded = [partsNote, ...(parsed.coded ?? parsed.warnings.slice(1).map(() => GENERIC_WARNING))];
    }
    if (!parsed && cutParts.length > 0) {
      return fail(new AssistantError('too_large', 'La réponse de l’assistant a été coupée par la limite de longueur : aucune proposition créée. Augmentez le nombre maximal de jetons de la connexion, ou envoyez un texte plus court.'));
    }
    if (!parsed) {
      return fail(new AssistantError('invalid_response', 'La réponse de l’assistant n’est pas exploitable (propositions par point au format JSON attendu, natures action, décision, réserve ou question) : aucune proposition créée.'));
    }
    // Mandat D-288, r4-propositions : point d'origine rangé **localement** sous un point de l'ordre du jour de la réunion source
    // (intitulé rendu par l'assistant, sinon place de la citation dans le texte envoyé) ; aucun intitulé n'est envoyé. Sans
    // réunion source lisible : aucun point (hors ordre du jour). Lecture seule, avant toute écriture.
    const agenda = await this.#agendaTitles(p.sourceItemId);
    const pointed = parsed.actions.map((a) => ({ ...a, typeKey: a.typeKey ?? type.key, point: pointOf(a.point ?? null, agenda, a.citation ? prepared.sourceParts[a.citation.part - 1]! : '', a.citation?.start ?? -1) }));
    // La connexion a pu changer ou être désactivée pendant l'envoi : rien n'est créé.
    const now = this.row(preview.config.id);
    if (now.enabled !== 1 || now.archived_at || now.base_url !== prepared.row.base_url || now.model !== prepared.row.model) {
      return fail(new AssistantError('bad_request', 'La connexion a été modifiée ou désactivée pendant l’envoi : aucune proposition créée.'));
    }
    // Accord relu avec la connexion après la réponse (T3, §2.4) : retiré ou réduit pendant l'envoi → trace seule.
    if (!this.#consentHolds(now, p)) return fail(new AssistantError('bad_request', CONSENT_LOST));
    // Dernier contrôle, suivi sans attente de la création des propositions (aucun retrait possible entre les deux) ;
    // une erreur de ce contrôle est tracée comme les autres : l'envoi a eu lieu, rien n'est conservé (M2R2-M-4).
    let late: string | null;
    try {
      late = await guard();
    } catch (e) {
      return fail(new AssistantError('bad_request', `Contrôle de l’accord impossible après l’envoi (${errorMessages(e).join(' ')}) : reçu après l’arrêt de l’envoi, non conservé ; aucune proposition créée.`));
    }
    if (late) return fail(new AssistantError('bad_request', `${late} Reçu après l’arrêt de l’envoi : non conservé ; aucune proposition créée.`));
    const current = this.row(preview.config.id);
    if (current.enabled !== 1 || current.archived_at) return fail(new AssistantError('bad_request', 'La connexion a été désactivée pendant l’envoi : aucune proposition créée.'));
    // Dernière relecture de l'accord (le contrôle de l'enregistrement ci-dessus attend une réponse du dispatcher).
    if (!this.#consentHolds(current, p)) return fail(new AssistantError('bad_request', CONSENT_LOST));
    const proposals: Proposal[] = [];
    // Deux listes : `warnings`, complète, rendue à l'appelant ; `keptWarnings`, seule gardée dans la trace, sans titre ni
    // valeur tirés de la réponse (elle vient du texte envoyé) : rang de l'action, code et nombres seulement (AP-FIN-C).
    const warnings = [...parsed.warnings];
    const keptWarnings = keptWarningTexts(parsed, responses.length);
    const position = (i: number) => ({ rank: i + 1, of: pointed.length });
    // Un refus (projet prêté, clôturé ou supprimé pendant l'envoi) touche sa seule proposition, signalé dans les
    // avertissements, jamais une annulation de l'ensemble.
    const actor = this.s.actor;
    let refused = 0;
    // Texte d'une transcription (Q3, ADK9-6) : la citation reste sur le poste (`recording_excerpts`, table propre au poste
    // du module `recordings`) ; la proposition, qui voyage avec le projet, ne porte que la mention.
    const recordingId = p.recordingGuard
      ? (this.s.db.get<{ recording_id: string }>('SELECT recording_id FROM recording_transcripts WHERE id = ?', p.recordingGuard.transcriptId)?.recording_id ?? null)
      : null;
    const source = `Assistant « ${preview.assistant.label} » (${preview.config.providerLabel}, modèle ${preview.config.model})`;
    try {
      this.s.runServiceOperation({ kind: 'assistant', operationId: runId, accountId: actor.id, accountName: actor.name }, () => this.s.tx(() => {
        for (const [i, a] of pointed.entries()) {
          // r4-propositions : nature, point et « à confirmer » en tête de l'extrait source (ligne écrite par Project OS seul).
          const header = assistantHeader(a);
          const create = (fields: FieldValues) => {
            const provenance = p.recordingGuard ? `${source} — ${UNSHARED_RECORDING_MENTION}` : `${source}${a.excerpt && a.citation ? ` — Passage retrouvé dans la partie ${a.citation.part} envoyée (caractères ${a.citation.start} à ${a.citation.end}, SHA-256 ${sha256(prepared.sourceParts[a.citation.part - 1]!)}), à interpréter : « ${a.excerpt} »` : ' — Aucune citation vérifiée : justification à contrôler avant validation.'}`;
            const proposal = this.s.proposals.create({
              projectId: p.projectId,
              sourceKind: 'ai',
              sourceId: p.sourceItemId ?? null,
              sourceExcerpt: header ? `${header}\n${provenance}` : provenance,
              targetTypeKey: a.typeKey,
              payload: { title: a.title, fields },
            });
            // Même point de sauvegarde que la proposition : un refus retire les deux.
            if (p.recordingGuard && a.excerpt) {
              this.s.db.run('INSERT INTO recording_excerpts (proposal_id, excerpt, recording_id, created_at) VALUES (?, ?, ?, ?)', proposal.id, a.excerpt, recordingId, this.s.now());
            }
            return proposal;
          };
          this.s.db.exec('SAVEPOINT assistant_proposal');
          try {
            try {
              proposals.push(create(a.fields));
            } catch (e) {
              if (!Object.keys(a.fields).length || !PosError.is(e) || e.code !== 'VALIDATION') throw e;
              warnings.push(`« ${a.title} » : valeurs non reprises (${errorMessages(e).join(' ; ')}).`);
              keptWarnings.push(codedWarningText({ code: 'valeurs-non-reprises', ...position(i), error: e.code }));
              proposals.push(create({}));
            }
            this.s.db.exec('RELEASE assistant_proposal');
          } catch (e) {
            this.s.db.exec('ROLLBACK TO assistant_proposal');
            this.s.db.exec('RELEASE assistant_proposal');
            if (!PosError.is(e) || e.code !== 'FORBIDDEN') throw e;
            refused++;
            warnings.push(`« ${a.title} » : proposition refusée (${errorMessages(e).join(' ; ')}).`);
            keptWarnings.push(codedWarningText({ code: 'refus', ...position(i), error: e.code }));
          }
        }
        // Avertissements fixes de Project OS : les mêmes dans les deux listes.
        const both = (w: string) => {
          warnings.push(w);
          keptWarnings.push(w);
        };
        if (refused && refused === pointed.length) both('Aucune proposition n’a pu être créée.');
        if (!pointed.length) both('L’assistant n’a proposé aucune action.');
        this.insertRun({ ...base, at: this.s.now(), outcome: 'proposed', error: null, error_kind: null, proposal_ids: JSON.stringify(proposals.map((x) => x.id)), warnings: JSON.stringify(keptWarnings) });
        this.s.record({
          projectId: p.projectId,
          entityKind: PROVIDER_RUN_ENTITY,
          entityId: runId,
          action: 'created',
          data: {
            ref: 'Assistant',
            title: preview.assistant.label,
            summary: `Assistant « ${preview.assistant.label} » (${preview.config.label}, ${preview.config.destination}) : ${plural(proposals.length, 'proposition', 'propositions')} à valider${refused ? `, ${plural(refused, 'refusée', 'refusées')}` : ''} — aucun élément créé`,
          },
        });
      }));
    } catch (e) {
      proposals.length = 0;
      return fail(notSaved(e, 'Les propositions n’ont pas pu être enregistrées', 'Aucune proposition créée.'));
    }
    // Réponse de l'appel seulement (rien n'est stocké) : avertissements complets, avec titres et détails.
    return { run: { ...this.getRun(runId), warnings }, proposals };
  }

  /* ------------------------------------------------------------------------------- Transcription */

  /**
   * Transcription d'un enregistrement (mission 2, D2-7) : seulement une **référence** et le jeton d'un accord d'envoi.
   * L'audio est remis par `recordings.redeemSendConsent` (dispatcher) contre ce jeton, valable une fois ; sans accord
   * tracé pour cet envoi, refus et rien n'est envoyé. Le résultat n'est pas conservé ici (le module `recordings` le fait).
   */
  async transcribe(p: { recordingId: string; configId: string; consentToken: string; localWavPath?: string | undefined }): Promise<TranscribeResult> {
    const r = this.row(p.configId);
    const d = this.descriptor(r);
    const o = this.options(r);
    if (d.capability !== 'transcription' || (d.transcriptionProtocol !== 'openai-audio' && d.transcriptionProtocol !== LOCAL_STT_PROTOCOL)) throw new PosError('VALIDATION', `« ${r.label} » n’est pas un moteur de transcription utilisable.`);
    if (r.archived_at || r.enabled !== 1) throw new PosError('VALIDATION', `La connexion « ${r.label} » n’est pas activée : activez-la dans « Services d’IA » (données envoyées acceptées) avant tout envoi.`);
    // Moteur embarqué (R-34) : aucune adresse ni clé ; l'accord d'envoi est le même, la destination est « ce poste ».
    if (d.transcriptionProtocol === LOCAL_STT_PROTOCOL) return this.transcribeLocal(p, r, d, o);
    if (p.localWavPath !== undefined) throw new PosError('VALIDATION', 'Un WAV décodé ne se remet qu’au moteur embarqué : rien n’a été envoyé.');
    if (!r.base_url || !r.model) throw new PosError('VALIDATION', 'Réglage incomplet : adresse et modèle sont nécessaires.');
    const endpoint = endpointOf(r, o);
    if (!endpoint.ok) throw new PosError('VALIDATION', 'Adresse du point d’accès refusée.', endpoint.problems.map((message) => ({ message })));
    const secret = this.#secretFor(r, d);
    if (d.auth === 'api-key' && !secret) throw new PosError('VALIDATION', 'Aucune clé enregistrée dans le coffre du poste pour cette connexion.');
    // Accord d'envoi : vérifié et consommé par le module qui l'a émis ; sinon refus (rien n'est lu ni envoyé).
    const audio = await this.call('recordings.redeemSendConsent', { recordingId: p.recordingId, configId: p.configId, consentToken: p.consentToken });
    // Le fichier remis doit être le son gardé, ou être dans le dossier des enregistrements de l'espace (défense en profondeur).
    const path = soundPath(this.s.db, this.s.info.directory, { path: audio.audioPath, sha256: audio.sha256 });
    if (path === null) throw new PosError('NOT_FOUND', 'Le fichier audio de cet enregistrement est introuvable dans l’Espace de travail : rien n’a été envoyé.');
    const limit = uploadLimit(endpoint.url);
    if (statSync(path).size > limit.maxBytes) throw new PosError('VALIDATION', `L’audio dépasse la taille maximale d’envoi (${limit.text}) : rien n’a été envoyé.`);
    const bytes = new Uint8Array(readFileSync(path));
    if (sha256(bytes) !== audio.sha256) throw new PosError('CONFLICT', 'L’audio a changé depuis son import : rien n’a été envoyé.');
    try {
      const asked = { baseUrl: endpoint.url!, model: r.model, untimedModel: o.untimedModel };
      const timeoutMs = (o.timeoutSeconds ?? defaultLimits(d).timeoutSeconds) * 1000;
      const spec = buildTranscriptionRequest(asked, secret, bytes, endpoint.loopback ? audio : { ...audio, fileName: sentSoundName(audio.fileName) });
      await this.#assertPlace(r, timeoutMs, spec.headers['authorization']);
      // Relu sans attente juste avant l'envoi (D-1010).
      if (!endpoint.loopback && audio.projectId && isOnlineForbidden(this.s, audio.projectId)) throw new AssistantError('bad_request', ONLINE_FORBIDDEN);
      const res = await sendHttp(spec, timeoutMs);
      if (replyAskedOf(asked) === 'detailed' && refusesTimes(res.status, res.text)) {
        this.rememberUntimed(r.id, r.model);
        throw new PosError('CONFLICT', 'Ce service rend le texte sans les heures des passages. Rien n’a été gardé. Recommencez : le texte seul lui sera demandé.', { kind: 'untimed_only' });
      }
      const result = parseTranscriptionResponse(res.status, res.text, r.model);
      return { result, configLabel: r.label, providerLabel: d.label, model: result.model, destination: destinationLabel(endpoint) };
    } catch (e) {
      if (e instanceof PosError) throw e;
      const err = e instanceof AssistantError ? e : new AssistantError('invalid_response', errorMessages(e).join(' '));
      // Le module `recordings` inscrit le message de cette erreur à l'historique : il ne porte que le texte gardé, sans
      // message du moteur (qui peut recopier ce qu'il a reçu, sonde P10). Le message du moteur, épuré des secrets, n'est
      // rendu qu'à l'appelant, dans le détail de l'erreur (`providerMessage`), et n'est stocké nulle part.
      const kept = this.#scrub(r.id, err.kept);
      const shown = this.#scrub(r.id, err.message);
      throw new PosError('CONFLICT', kept, shown === kept ? { kind: err.kind } : { kind: err.kind, providerMessage: shown });
    }
  }

  /** Le service a refusé la réponse avec les heures : retenu pour ce modèle, pour que l'aperçu suivant le dise (D-1255). */
  private rememberUntimed(id: string, model: string): void {
    this.s.tx(() => {
      const r = this.row(id);
      if (r.archived_at || r.model !== model) return;
      this.s.db.run('UPDATE provider_configs SET options = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', JSON.stringify({ ...this.options(r), untimedModel: model }), this.s.now(), this.s.actor.name, r.id);
      this.record(r.id, 'updated', `Connexion « ${r.label} » : le modèle rend le texte sans les heures`);
    });
  }

  /**
   * Transcription par le moteur embarqué (R-34, `local-sherpa`) : l'accord d'envoi est vérifié et consommé comme pour
   * un envoi externe (trace identique, destination « ce poste ») ; le WAV décodé par l'écran (`localWavPath`, écrit
   * par `recordings.transcribe` dans le dossier privé du poste) est confiné, borné et contrôlé avant le processus de
   * travail ; aucune donnée ne quitte le poste.
   */
  private async transcribeLocal(p: { recordingId: string; configId: string; consentToken: string; localWavPath?: string | undefined }, r: ConfigRow, d: ProviderDescriptor, o: ProviderOptions): Promise<TranscribeResult> {
    if (!p.localWavPath) throw new PosError('VALIDATION', 'Audio préparé absent : relancez la transcription depuis l’écran de la réunion (le moteur lit le son préparé à la demande).');
    // Suivi de la transcription du poste (une seule à la fois, liée à cet enregistrement) : pris avant de
    // consommer l'accord d'envoi, pour qu'une demande refusée parce qu'une autre tourne ne perde pas son jeton.
    const run = startTranscriptionRun({ recordingId: p.recordingId, audioSeconds: null });
    try {
      const audio = await this.call('recordings.redeemSendConsent', { recordingId: p.recordingId, configId: p.configId, consentToken: p.consentToken });
      const root = realpathSync(keptContentsOf(this.s.db)!.privateDir());
      const real = realpathSync(p.localWavPath);
      const rel = relative(root, real);
      if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new PosError('VALIDATION', 'Le fichier de travail est hors du dossier privé de l’application : refusé.');
      const bytes = statSync(real).size;
      if (bytes > LOCAL_STT_MAX_WAV_BYTES) throw new PosError('VALIDATION', `Le son préparé dépasse la borne du moteur (${Math.round(LOCAL_STT_MAX_WAV_BYTES / 1024 / 1024)} Mio) : rien n’a été transcrit.`);
      // En-tête contrôlé ici ; le contenu complet est relu par le processus de travail (défense en profondeur).
      const head = new Uint8Array(64);
      let fd: number | null = null;
      try {
        fd = openSync(real, 'r');
        readSync(fd, head, 0, head.length, 0);
      } catch {
        throw new PosError('VALIDATION', 'Le fichier de travail est illisible : rien n’a été transcrit.');
      } finally {
        if (fd !== null) closeSync(fd);
      }
      const problem = localWavHeaderProblem(head);
      if (problem) throw new PosError('VALIDATION', `Le son préparé est refusé (${problem}).`);
      // Durée du son d'après la taille du fichier de travail (PCM 16 bits mono 16 kHz : 32 000 octets par seconde).
      const audioSeconds = Math.max(0, bytes - 44) / 32000;
      run.setAudioSeconds(audioSeconds);
      const timeoutMs = o.timeoutSeconds ? o.timeoutSeconds * 1000 : engineTimeoutMs(audioSeconds);
      try {
        const out = await runLocalTranscription({ wavPath: real, language: audio.language ?? null, maxSeconds: LOCAL_STT_MAX_SECONDS, threads: 2 }, timeoutMs, {
          progress: (done, of, phase) => run.update(phase === 'transcribing' ? 'transcribing' : phase === 'vad' ? 'detecting' : phase === 'loading' ? 'loading' : 'transcribing', done, of),
          onCancelable: (cancel) => run.onCancel(cancel),
        });
        const result: TranscriptionResult = { language: out.language, text: out.text, segments: out.segments, model: LOCAL_STT_MODEL_ID };
        return { result, configLabel: r.label, providerLabel: d.label, model: LOCAL_STT_MODEL_ID, destination: LOCAL_STT_DESTINATION };
      } catch (e) {
        if (e instanceof LocalSttError && e.kind === 'cancelled') throw new PosError('CANCELLED', e.message, { kind: 'cancelled' });
        if (e instanceof LocalSttError) throw new PosError('CONFLICT', `Transcription locale échouée : ${e.message}`, { kind: e.kind });
        throw new PosError('CONFLICT', `Transcription locale échouée : ${e instanceof Error ? e.message : String(e)}`, { kind: 'failed' });
      }
    } finally {
      run.finish();
    }
  }

  /**
   * État du moteur de transcription du poste (C2, lecture seule : aucune écriture, aucune ligne d'historique). Le texte
   * de l'écran se compose côté écran ; ici l'état, le détail technique et la connexion concernée.
   */
  localEngine(): LocalEngineState {
    const ready = engineReadiness();
    const configs = this.list().filter((c) => findProvider(c.providerId)?.transcriptionProtocol === LOCAL_STT_PROTOCOL);
    const config = configs.find((c) => c.enabled) ?? configs[0] ?? null;
    const configId = config?.id ?? null;
    if (!ready.ok && ready.runtime) return { state: 'model_missing', detail: ready.detail, configId, modelBytes: LOCAL_STT_MODEL_BYTES, modelInstall: modelInstallProgress() };
    if (!ready.ok) return { state: 'not_installed', detail: ready.detail, configId };
    if (!config) return { state: 'to_prepare', detail: 'Aucune connexion au moteur du poste : elle se crée au premier usage.', configId };
    const t = config.lastTest;
    if (t && !t.ok && t.current) return { state: 'failing', detail: t.error ?? t.steps.find((x) => !x.ok)?.detail ?? 'Le dernier contrôle du moteur a échoué.', configId };
    if (config.enabled && t && t.ok && t.current) return { state: 'ready', detail: ready.detail, configId };
    return { state: 'to_prepare', detail: config.enabled ? 'Le dernier contrôle du moteur ne porte plus sur le réglage actuel.' : 'La connexion au moteur du poste n’est pas activée.', configId };
  }

  /* ------------------------------------------------------------------- Registre des envois (RunLedger) */

  private insertRun(r: LedgerRunRow): void {
    this.s.db.run(
      `INSERT INTO provider_runs (id, config_id, project_id, assistant, task, at, by_name, destination, model, sent_chars, sent_sha256, outcome, error, error_kind, proposal_ids, warnings, usage)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      r.id,
      r.config_id,
      r.project_id,
      r.assistant,
      r.task,
      r.at,
      r.by_name,
      r.destination,
      r.model,
      r.sent_chars,
      r.sent_sha256,
      r.outcome,
      r.error,
      r.error_kind,
      r.proposal_ids,
      r.warnings,
      r.usage,
    );
  }

  /**
   * Trace d'échec (extraite de la fermeture `fail` de `run()`, comportement inchangé) : la trace (`provider_runs`) et
   * l'historique ne reçoivent que le texte gardé (`kept`), sans message du fournisseur, qui peut recopier une partie du
   * texte envoyé (sonde P10). Le message complet, épuré des secrets, est rendu (`shown`) pour le seul appelant ; il
   * n'est stocké nulle part.
   */
  private recordFailedRun(base: FailedRunBase, raw: AssistantError, warnings: string[] = []): FailedRunRecord {
    const { labels, ...row } = base;
    const kept = this.#scrub(row.config_id, raw.kept);
    const shown = this.#scrub(row.config_id, raw.message);
    this.s.tx(() => {
      this.insertRun({ ...row, at: this.s.now(), outcome: 'failed', error: kept, error_kind: raw.kind, proposal_ids: '[]', warnings: JSON.stringify(warnings) });
      this.s.record({
        projectId: row.project_id,
        entityKind: PROVIDER_RUN_ENTITY,
        entityId: row.id,
        action: 'created',
        data: { ref: 'Assistant', title: labels.assistant, summary: `Assistant « ${labels.assistant} » (${labels.config}) : échec, ${labels.nothingKept ?? 'aucune proposition créée'} — ${kept}` },
      });
    });
    return { runId: row.id, kept, shown };
  }

  /**
   * Registre des envois exposé au moteur des questions (`ask-service.ts`) : fermetures sur les membres privés de ce
   * service, qui restent privés (ECMAScript `#`). Aucune méthode ne rend la clé, sauf dans `spec` : `chatRequest` la
   * place dans la seule requête, que l'appelant passe **telle quelle** à `send`, sans jamais la modifier, la garder, la
   * tracer, la journaliser, la comparer ni la rendre ; il montre `shown` (consigne du §2.2.1, T3). `send` refuse une
   * requête dont l'origine n'est pas celle de la connexion. L'accord n'est pas contrôlé ici : `checkConsent` (cœur),
   * avant `chatRequest` et après la réponse, par l'appelant.
   */
  runLedger(): RunLedger {
    return {
      connection: (configId) => {
        const { r, d, o, endpoint, baseUrl, model, sendsOutside } = this.openAssistant(configId);
        return {
          configId: r.id,
          rev: Number(r.rev),
          label: r.label,
          providerLabel: d.label,
          model,
          baseUrl,
          destination: destinationLabel(endpoint),
          sendsOutside,
          timeoutMs: (o.timeoutSeconds ?? defaultLimits(d).timeoutSeconds) * 1000,
          maxTokens: o.maxTokens ?? defaultLimits(d).maxTokens,
          costs: costsOf(o),
          consent: parseJson<StoredConsent | null>(r.consent ?? 'null', null),
        };
      },
      chatRequest: (conn, request) => {
        const { r, d, o, endpoint, protocol, baseUrl, model, sendsOutside } = this.openAssistant(conn.configId);
        if (baseUrl !== conn.baseUrl || model !== conn.model) throw new PosError('VALIDATION', 'La connexion a été modifiée depuis sa lecture : rien n’a été envoyé.');
        let secret: string | null = null;
        if (d.auth !== 'none') secret = this.#secretFor(r, d);
        if (d.auth === 'api-key' && !secret) throw new PosError('VALIDATION', 'Aucune clé enregistrée dans le coffre du poste pour cette connexion.');
        let spec: HttpRequestSpec;
        try {
          spec = buildChatRequest(protocol, endpointSettings(d, { url: endpoint.url!, model, apiVersion: o.apiVersion, sendsOutside }), secret, request);
        } catch (e) {
          throw new PosError('VALIDATION', errorMessages(e).join(' '));
        }
        return { spec, shown: { method: spec.method, url: spec.url, headers: redactHeaders(spec.headers), body: spec.body ?? '' } };
      },
      send: async (conn, spec, signal, justBefore, onChunk) => {
        // Contrôle d'origine (T3, §2.2.1) : schéma, hôte et port de la requête égaux à ceux de la connexion **enregistrée**
        // (jamais ceux de `conn`, que l'appelant peut avoir modifiés), avant tout réseau.
        const stored = this.row(conn.configId);
        const origin = originOf(spec.url);
        if (!origin || origin !== originOf(stored.base_url)) throw new AssistantError('bad_request', 'L’adresse de la requête n’est pas celle de la connexion : rien n’a été envoyé.');
        const protocol = this.descriptor(stored).protocol;
        if (!protocol) throw new AssistantError('bad_request', 'Cette connexion n’a pas d’adaptateur d’assistant : rien n’a été envoyé.');
        const res = await this.#send(conn.configId, spec, conn.timeoutMs, signal, () => (assertStillThere(this.row(conn.configId), conn, spec.url), justBefore?.()), onChunk);
        return parseChatResponse(protocol, res.status, res.text, conn.model);
      },
      unchanged: (conn) => {
        const now = this.s.db.get<ConfigRow>('SELECT * FROM provider_configs WHERE id = ?', conn.configId);
        return !!now && now.enabled === 1 && !now.archived_at && now.base_url === conn.baseUrl && now.model === conn.model;
      },
      scrub: (configId, text) => this.#scrub(configId, text),
      insertRun: (row) => this.insertRun(row),
      recordFailedRun: (base, raw, warnings) => this.recordFailedRun(base, raw, warnings),
    };
  }

  private toRun(r: RunRow): AssistantRun {
    const label = this.s.db.get<{ label: string }>('SELECT label FROM provider_configs WHERE id = ?', r.config_id)?.label ?? r.config_id;
    return {
      id: r.id,
      configId: r.config_id,
      configLabel: label,
      projectId: r.project_id,
      assistant: r.assistant as AssistantKind,
      at: r.at,
      by: r.by_name,
      destination: r.destination,
      model: r.model,
      sentChars: Number(r.sent_chars),
      outcome: r.outcome,
      error: r.error,
      errorKind: (r.error_kind as AssistantErrorKind | null) ?? null,
      proposalIds: parseJson(r.proposal_ids, []),
      warnings: parseJson(r.warnings, []),
      usage: parseJson(r.usage ?? 'null', null),
    };
  }

  private getRun(id: string): AssistantRun {
    return this.toRun(this.s.db.get<RunRow>('SELECT * FROM provider_runs WHERE id = ?', id)!);
  }

  runs(p: { projectId?: string | undefined; configId?: string | undefined } = {}): AssistantRun[] {
    if (p.projectId) this.s.projects.get(p.projectId);
    return this.s.db
      .all<RunRow>(
        // Envois de `providers.run` seulement : les demandes de `providers.ask` (tâche non nulle) n'y figurent jamais
        // (elles sont listées par `providers.askRuns`, sans contenu).
        'SELECT * FROM provider_runs WHERE task IS NULL AND (? IS NULL OR project_id = ?) AND (? IS NULL OR config_id = ?) ORDER BY at DESC, rowid DESC',
        p.projectId ?? null,
        p.projectId ?? null,
        p.configId ?? null,
        p.configId ?? null,
      )
      .map((r) => this.toRun(r));
  }
}
