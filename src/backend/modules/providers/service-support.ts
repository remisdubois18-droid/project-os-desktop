/**
 * Services d'IA — constantes, lignes de la base, types du registre des envois et aides sans état du service (`service.ts`, US-053).
 */
import type { AssistantPreview, ProviderCatalogEntry, ProviderModelEntry, ProviderOptions } from '../../../core/contracts/api/providers';
import { AssistantError, PROVIDER_CATALOG, PROVIDER_STATUS_LABELS, isActivatable, LOCAL_STT_PROTOCOL, LOCAL_TESTED_LABEL, notActivatableReason, type AssistantRequest, type HttpRequestSpec, type StoredConsent, type AssistantKind, type AssistantUsage, type CapabilitySource, type ModelInfo, type ProviderDescriptor } from '../../../core/providers';
import { PosError } from '../../../core/contracts/errors';
import { parseJson } from '../../util/json';
import type { MaskedForSend } from './anonymize';
import type { SourcePart } from '../../../core/providers/anonymize';
import type { WorkspaceSession } from '../../workspace/session';


export const PROVIDER_ENTITY = 'provider';
export const PROVIDER_RUN_ENTITY = 'provider_run';

/** Message fixe envoyé par le test de connexion (aucune donnée de l'espace). */
export const TEST_PROMPT = 'Test de connexion de Project OS : réponds simplement « OK ».';

export const CAPABILITY_SOURCE_LABELS: Record<CapabilitySource, string> = {
  'declared-by-provider': 'déclaré par le fournisseur',
  'declared-by-user': 'déclaré par vous',
  measured: 'mesuré par un test',
  unknown: 'inconnu',
};

export interface ConfigRow {
  id: string;
  provider_id: string;
  label: string;
  base_url: string | null;
  model: string | null;
  options: string;
  enabled: number;
  consent: string | null;
  rev: number;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  archived_at: string | null;
  archived_by: string | null;
}

export interface TestRow {
  id: string;
  config_id: string;
  rev: number;
  scope: string;
  at: string;
  by_name: string;
  ok: number;
  steps: string;
  error: string | null;
  error_kind: string | null;
  models: string;
  duration_ms: number;
}

/**
 * Ligne de trace d'un envoi (`provider_runs`, table propre au poste ; migration `providers.0003_runs_scope`). `task` nul :
 * envoi de `providers.run` (« Réunion — actions »), toujours rattaché à un projet ; `task` non nul : demande de
 * `providers.ask` (T1, T2), projet nul pour l'assistant Administration. L'auteur est nommé par `by_name` (colonne du compte auteur
 * retirée par `providers.0010_drop_author_account`, D-460).
 */
export interface LedgerRunRow {
  id: string;
  config_id: string;
  project_id: string | null;
  assistant: string;
  task: string | null;
  at: string;
  by_name: string;
  destination: string;
  model: string;
  sent_chars: number;
  sent_sha256: string;
  outcome: 'proposed' | 'drafted' | 'answered' | 'failed';
  error: string | null;
  error_kind: string | null;
  proposal_ids: string;
  warnings: string;
  usage: string | null;
}

/** Trace d'un envoi de `providers.run` (tâche nulle, projet toujours présent : contrainte de 0003). */
export type RunRow = LedgerRunRow & { project_id: string; task: null; outcome: 'proposed' | 'drafted' | 'failed' };

/**
 * Base d'une trace d'échec : ce qui est connu avant l'échec (tout sauf l'heure, l'issue, l'erreur, les propositions et
 * les avertissements), et les libellés du résumé d'historique.
 */
export type FailedRunBase = Omit<LedgerRunRow, 'at' | 'outcome' | 'error' | 'error_kind' | 'proposal_ids' | 'warnings'> & {
  labels: {
    /** Libellé de l'assistant (« Réunion — actions », « Projet — questions et point »…). */
    assistant: string;
    /** Libellé de la connexion. */
    config: string;
    /** Fin du résumé d'historique ; « aucune proposition créée » par défaut (texte de `providers.run`). */
    nothingKept?: string | undefined;
  };
};

/** Trace d'échec écrite : texte gardé (sans message du fournisseur) et texte montré au seul appelant (épuré). */
export interface FailedRunRecord {
  runId: string;
  kept: string;
  shown: string;
}

/**
 * Connexion d'assistant prête à l'envoi, résolue par le registre des envois : activée, de capacité `assistant`,
 * adresse contrôlée (`checkEndpoint`), délai et jetons du réglage. Ne contient **jamais** la clé : elle n'est lue, liée
 * à l'adresse, qu'au moment de construire une requête (`chatRequest`).
 */
export interface LedgerConnection {
  configId: string;
  rev: number;
  label: string;
  providerLabel: string;
  model: string;
  /** Adresse du réglage, telle qu'enregistrée (comparée à chaque requête et après la réponse). */
  baseUrl: string;
  destination: string;
  sendsOutside: boolean;
  timeoutMs: number;
  maxTokens: number;
  /** Coûts et limites saisis, sinon « inconnu ». */
  costs: string;
  /** Accord enregistré sur la connexion (relu à chaque `connection`), `null` sans accord. */
  consent: StoredConsent | null;
}

/** Requête prête à l'envoi (clé liée à l'adresse comprise) et sa forme montrable (en-têtes masqués). */
export interface LedgerRequest {
  /**
   * Requête exacte, **clé en clair dans ses en-têtes** (consigne du §2.2.1 de la fiche `assistants-projet-admin`, T3) :
   * passée **telle quelle** à `send`, jamais modifiée, gardée, tracée, journalisée, comparée ni rendue. `send` refuse,
   * avant tout réseau, une requête dont l'origine n'est pas celle de la connexion. L'aperçu montre `shown`.
   */
  spec: HttpRequestSpec;
  /** Forme montrable : en-têtes masqués, corps exact ; seule à rendre ou à comparer. */
  shown: { method: string; url: string; headers: Record<string, string>; body: string };
}

/**
 * Registre des envois (`RunLedger`, fiche `assistants-projet-admin` v8, tranche T0) : interface **interne** au module
 * `providers`, par laquelle le moteur des questions (`ask-service.ts`, T1 et T2) résout sa connexion, envoie et trace
 * sans toucher aux membres privés de `ProviderService` ni dupliquer la gestion des clés. Mêmes règles que
 * `providers.run` : aucune clé dans une trace ni dans ce qui est rendu ; la trace et l'historique d'un échec ne
 * reçoivent que le texte gardé (`AssistantError.kept`), jamais le message du fournisseur.
 */
export interface RunLedger {
  /**
   * Connexion d'assistant activée, de capacité `assistant`, adresse et modèle présents, adresse acceptée ; sinon
   * `VALIDATION` (ou `NOT_FOUND`), rien n'est envoyé. Mêmes messages que `providers.preview`.
   */
  connection(configId: string): LedgerConnection;
  /**
   * Requête de clavardage pour cette connexion : clé lue dans le coffre du poste **seulement si elle est liée à
   * l'adresse actuelle** (R1-M-1), adresse et modèle inchangés depuis `connection` ; sinon `VALIDATION`, rien n'est
   * envoyé. Aucun contrôle d'accord ici : l'appelant appelle `checkConsent` avant (et le relit après la réponse).
   * `spec` porte la clé en clair : il va **tel quel** à `send`, jamais modifié, gardé, tracé, journalisé, comparé ni
   * rendu ; seul `shown` se montre (consigne du §2.2.1, T3).
   */
  chatRequest(conn: LedgerConnection, request: AssistantRequest): LedgerRequest;
  /**
   * Envoi d'une requête préparée (transport borné, délai de la connexion) et lecture de la réponse du protocole. Refus
   * (`AssistantError('bad_request')`), avant tout réseau, d'une requête dont l'origine (schéma, hôte, port) n'est pas
   * celle de la connexion (T3). `signal` : arrêt demandé par la personne (D-582), erreur de nature `cancelled`.
   * `justBefore` : contrôle appelé sans attente avant chaque départ ; une erreur arrête l'envoi. `onChunk` : morceaux de la
   * réponse dès leur arrivée (D-1395), pour l'écran seulement ; Claude Code n'en donne pas.
   */
  send(conn: LedgerConnection, spec: HttpRequestSpec, signal?: AbortSignal, justBefore?: () => void, onChunk?: (chunk: Uint8Array) => void): Promise<{ text: string; model: string; usage: AssistantUsage; truncated?: boolean }>;
  /** Vrai si la connexion est encore activée, non retirée, à la même adresse et au même modèle (relecture après la réponse). */
  unchanged(conn: LedgerConnection): boolean;
  /** Texte sans la clé de la connexion ni fragment reconnaissable de clé. */
  scrub(configId: string, text: string): string;
  /** Écrit une trace (dans la transaction de l'appelant s'il y en a une). */
  insertRun(row: LedgerRunRow): void;
  /**
   * Trace d'échec et son historique, en une transaction : seul `kept` (épuré) est écrit dans `provider_runs.error` et le
   * résumé d'historique ; `shown` (message complet, épuré des secrets) est rendu pour le seul appelant.
   */
  recordFailedRun(base: FailedRunBase, raw: AssistantError, warnings?: string[]): FailedRunRecord;
}

export interface AssistantInput {
  configId: string;
  projectId: string;
  assistant: AssistantKind;
  targetTypeKey: string;
  text: string;
  sourceItemId?: string | undefined;
  recordingGuard?: { transcriptId: string; consentId: string } | undefined;
}

/** Préparation complète d'un envoi (publique et données d'exécution). */
export interface Prepared {
  preview: AssistantPreview;
  row: ConfigRow;
  descriptor: ProviderDescriptor;
  /** Une requête par partie du texte. */
  requests: { method: 'GET' | 'POST'; url: string; headers: Record<string, string>; body: string | null }[];
  timeoutMs: number;
  sourceParts: string[];
  /** IA-ANON (relance 2) : parties d'origine et retraduites d'un texte masqué, pour ramener une citation sur le texte d'origine ; `null` sans masquage. */
  sources: SourcePart[] | null;
  /** Masquage de cet envoi (IA-ANON, étape 4) : en mémoire le temps de l'appel, jamais gardé ; `null` sans masquage. */
  masked: MaskedForSend | null;
}

export const catalogEntry = (d: ProviderDescriptor): ProviderCatalogEntry => ({
  ...d,
  verification: null,
  // Moteur embarqué sans serveur : son état testé se lit « testé (tests automatisés du dépôt) » (status.ts).
  statusLabel: d.transcriptionProtocol === LOCAL_STT_PROTOCOL && d.status === 'simulated' ? LOCAL_TESTED_LABEL : PROVIDER_STATUS_LABELS[d.status],
  activatable: isActivatable(d.status),
  notActivatableReason: notActivatableReason(d.label, d.status),
});


/** Champs dont le changement désactive la connexion (destination ou modèle : nouvel accord). */
export const scopeOf = (r: Pick<ConfigRow, 'base_url' | 'model'>, o: ProviderOptions) => JSON.stringify([r.base_url, r.model, o.apiVersion ?? null, o.allowInsecure ?? false, ...(o.runsAt ? [o.runsAt] : [])]);

/** Modèle exécuté chez Ollama (D-1397) : un accord donné quand la connexion se disait « ce poste » ne vaut pas pour lui. */
export function assertPlaceAgreed(r: ConfigRow): void {
  if (!parseJson<StoredConsent | null>(r.consent ?? 'null', null)?.destination.startsWith('ce poste')) return;
  throw new PosError('VALIDATION', `Le modèle « ${r.model} » s’exécute sur les serveurs d’Ollama, pas sur ce poste, et votre accord ne le disait pas : rien n’a été envoyé. Choisissez un modèle téléchargé, ou désactivez cette connexion puis redonnez votre accord.`);
}

/** Mention fixe des coûts sans saisie (REV-IA-5 d : aucun prix estimé ni calculé). */
export const COSTS_UNKNOWN = 'inconnu (aucune information saisie ; consultez les conditions du fournisseur)';
/** Coûts et limites : le texte saisi par l'administrateur (`costNote`), sinon la mention fixe ; aucun nombre calculé. */
export const costsOf = (o: ProviderOptions): string => (o.costNote?.trim() ? o.costNote.trim() : COSTS_UNKNOWN);

/** Tâche de `consent.ts`/`ask.ts` portée par chaque assistant de `providers.run`. */
export const RUN_TASKS: Record<AssistantKind, string> = { 'meeting-actions': 'meeting.actions' };
/** Échec tracé quand l'accord ne couvre plus l'envoi après la réponse (T3). */
export const CONSENT_LOST = 'L’accord sur les données envoyées a été retiré ou ne couvre plus cette demande pendant l’envoi : reçu après l’arrêt de l’envoi, non conservé ; aucune proposition créée.';


/** Fournisseurs d'assistant (l'onglet « Assistants » ne s'affiche pas pour une connexion de transcription). */
export const ASSISTANT_PROVIDER_IDS = PROVIDER_CATALOG.filter((d) => d.capability === 'assistant').map((d) => d.id);

/** Consommation cumulée de plusieurs parties : inconnue dès qu'une partie ne la donne pas. */
export function addUsage(total: AssistantUsage | null, part: AssistantUsage): AssistantUsage {
  if (!total) return part;
  const sum = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b);
  return { inputTokens: sum(total.inputTokens, part.inputTokens), outputTokens: sum(total.outputTokens, part.outputTokens) };
}

/** Vrai si un assistant est activé dans l'espace, ou si le projet a déjà des envois (onglet « Assistants »). */
export function hasAssistantData(s: WorkspaceSession, projectId: string): boolean {
  return !!(
    s.db.get(
      `SELECT 1 FROM provider_configs WHERE enabled = 1 AND archived_at IS NULL AND provider_id IN (${ASSISTANT_PROVIDER_IDS.map(() => '?').join(', ')}) LIMIT 1`,
      ...ASSISTANT_PROVIDER_IDS,
    ) ||
    s.db.get('SELECT 1 FROM provider_runs WHERE project_id = ? LIMIT 1', projectId)
  );
}

/** Bornes du contrat des options (`models`, `id`, `label`). */
export const MODELS_MAX = 500;
export const MODEL_TEXT_MAX = 200;

/**
 * Fusion des modèles : modèles lus (source `listed`, capacités déclarées par le fournisseur), modèles saisis et
 * capacités déclarées par l'utilisateur conservés ; texte **mesuré** pour le modèle qui a répondu au test.
 */
export function mergeModels(current: ProviderModelEntry[], listed: ModelInfo[] | null, measuredModel: string | null): ProviderModelEntry[] {
  const byId = new Map(current.map((m) => [m.id, { ...m, capabilities: { ...(m.capabilities ?? {}) } }]));
  for (const m of listed ?? []) {
    // Bornes du contrat des options (id et libellé de 200 signes) : sans elles, tout enregistrement suivant de la connexion serait refusé.
    if (m.id.length > MODEL_TEXT_MAX) continue;
    const prev = byId.get(m.id);
    const caps = { ...(prev?.capabilities ?? {}) };
    for (const [k, v] of Object.entries(m.capabilities)) {
      const key = k as keyof typeof caps;
      // Une capacité déclarée par l'utilisateur ou mesurée n'est pas remplacée par la déclaration du fournisseur.
      if (!caps[key] || caps[key]!.source === 'declared-by-provider' || caps[key]!.source === 'unknown') caps[key] = v;
    }
    byId.set(m.id, { id: m.id, label: (m.label ?? prev?.label ?? null)?.slice(0, MODEL_TEXT_MAX) ?? null, source: prev?.source === 'manual' ? 'manual' : 'listed', capabilities: caps });
  }
  if (measuredModel) {
    const prev = byId.get(measuredModel) ?? { id: measuredModel, label: null, source: 'manual' as const, capabilities: {} };
    byId.set(measuredModel, { ...prev, capabilities: { ...(prev.capabilities ?? {}), text: { value: true, source: 'measured' } } });
  }
  // Au plus MODELS_MAX entrées : les modèles saisis, déclarés et mesurés d'abord, puis les modèles lus dans l'ordre reçu.
  const all = [...byId.values()];
  const kept = all.length <= MODELS_MAX ? all : [...all.filter((m) => m.source === 'manual' || m.id === measuredModel), ...all.filter((m) => m.source !== 'manual' && m.id !== measuredModel)].slice(0, MODELS_MAX);
  return kept.sort((a, b) => a.id.localeCompare(b.id));
}
