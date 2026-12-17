/**
 * Extensions — constantes, lignes de la base et aides sans état partagées par les couches du service (`service.ts`, US-053).
 */
import type { ExtensionContributionKind, ExtensionInspection, ExtensionGrantHost, ExtensionScope, ExtensionPanelPlacement, ExtensionRunOutcome, ExtensionSignatureInfo, ExtensionState } from '../../../core/contracts/api/extensions';
import type { PackPreview } from '../../../core/contracts/api/studio';
import type { PackFilePreview } from '../../../core/contracts/api/packs';
import { PosError } from '../../../core/contracts/errors';
import { stripInvisibleChars } from '../../../core/domain/text';
import type { PanelDescription } from '../../../core/extensions';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { RunBroker } from './broker';
import { UNKNOWN_TARGET_ID } from './reads';
import { UNSIGNED } from './signature';


export const EXTENSION_ENTITY = 'extension';

/** Mentions neutres du journal d'activité (décision SEC-2) : exécution ou appel qui a touché ce que le compte ne lit pas. */
export const NEUTRAL_RUN_MESSAGE = 'Détail non présenté : cette exécution a touché un élément ou un projet que ce compte ne lit pas.';
export const NEUTRAL_CALL_TARGET = 'élément non présenté';
export const NEUTRAL_CALL_MESSAGE = 'Détail non présenté (élément ou projet que ce compte ne lit pas).';
/**
 * Capacité d'un appel d'une exécution masquée, quand son nom n'est pas une capacité connue du courtier : le nom est alors
 * un texte choisi par l'extension (jusqu'à 64 caractères), donc un message libre au sens de SEC-2.
 */
export const NEUTRAL_CALL_CAPABILITY = 'capacité non présentée';
/** Cible du journal que la relecture ne reconnaît pas : sentinelle « objet inconnu », définie dans `reads.ts` (voir là). */
export { UNKNOWN_TARGET_ID };

export interface ExtensionRow {
  id: string;
  name: string;
  description: string;
  publisher: string | null;
  license: string | null;
  current_version: string;
  state: ExtensionState;
  state_reason: string | null;
  installed_at: string;
  installed_by: string;
  updated_at: string;
  updated_by: string;
}

export interface VersionRow {
  extension_id: string;
  version: string;
  manifest: string;
  sha256: string;
  stored_path: string | null;
  complete: number;
  installed_at: string;
  installed_by: string;
  signature: string | null;
}

export interface GrantRow {
  id: string;
  extension_id: string;
  permission: string;
  scope: string;
  version: string;
  granted_at: string;
  granted_by: string;
  revoked_at: string | null;
  revoked_by: string | null;
  revoke_reason: string | null;
  hosts: string | null;
  schedule: string | null;
  granted_by_id: string | null;
  /** Nœud du poste qui a donné l'accord (EC-46) ; `NULL` : accord de l'espace. */
  node: string | null;
}

export interface RunRow {
  id: string;
  extension_id: string;
  version: string;
  started_at: string;
  started_by: string;
  ended_at: string | null;
  outcome: ExtensionRunOutcome;
  message: string;
  calls: number;
  refused: number;
  isolation: string | null;
  trigger: 'manual' | 'schedule' | 'panel';
  /** Nœud du poste au lancement (MC10-N-2, migration `extensions.0006_station_data`) ; NULL hors inscription. */
  node?: string | null;
}

export interface CallRow {
  run_id: string;
  seq: number;
  at: string;
  capability: string;
  target: string;
  allowed: number;
  code: string | null;
  message: string;
}

/** Accord demandé (paramètre de `extensions.install` et `extensions.grant`). */
export interface GrantInput {
  permission: string;
  scope: ExtensionScope;
  hosts?: (string | { origin: string; local?: boolean | undefined })[] | undefined;
  schedule?: { everyMinutes: number } | undefined;
}

/** Accord contrôlé : origines normalisées, chacune avec l'accès local accordé ou non (M2-N-1). */
export interface CheckedGrant {
  permission: string;
  scope: ExtensionScope;
  hosts?: ExtensionGrantHost[];
  schedule?: { everyMinutes: number };
}

export interface ContributionRow {
  extension_id: string;
  version: string;
  contribution_id: string;
  kind: ExtensionContributionKind;
  name: string;
  sha256: string;
  outcome: 'added' | 'identical';
  method_key: string | null;
  method_version: string | null;
  template_id: string | null;
  disabled_by_extension: number;
  installed_at: string;
  /** Pack d'éléments apporté (mission 4, migration `extensions.0005_station_grants`). */
  pack_key: string | null;
  pack_version: string | null;
}

/** Résultat interne d'une analyse : inspection et fichiers extraits (dossier temporaire à supprimer). */
export interface Analysis {
  inspection: ExtensionInspection;
  /** Identité commune avec la version en service (paquet identique, ou même clé de signature valide). */
  identityShared: boolean;
  bytes: Buffer;
  tmp: string;
  /** Fichier extrait par contribution. */
  files: Map<string, string>;
  previews: Map<string, PackPreview>;
  existingTemplates: Map<string, string>;
  /** Aperçus des packs d'éléments (`packs.read`, mission 4). */
  elementPacks: Map<string, PackFilePreview>;
}

/** Exécution en cours (une au plus par extension). */
/** Description publiée d'un panneau (en mémoire de la session seulement). */
export interface PanelEntry {
  instanceId: string;
  extensionId: string;
  version: string;
  placement: ExtensionPanelPlacement;
  projectId: string | null;
  accountId: string;
  runId: string;
  description: PanelDescription;
  publishedAt: string;
}

export interface ActiveRun {
  runId: string;
  extensionId: string;
  broker: RunBroker;
}

/** Signature enregistrée d'une version (colonne JSON) ; versions antérieures au lot X2 : non signées. */
/** Forme enregistrée d'une signature : sans `approvedName`, relu à chaque réponse selon la politique du moment. */
export function storedForm(sig: ExtensionSignatureInfo): ExtensionSignatureInfo {
  const { approvedName: _approvedName, ...rest } = sig;
  return rest;
}

export function storedSignature(text: string | null): ExtensionSignatureInfo {
  return text ? parseJson<ExtensionSignatureInfo>(text, UNSIGNED) : UNSIGNED;
}

/** Chemin donné en exemple quand un chemin complet est attendu. */
export const EXTENSION_PATH_EXAMPLE = 'C:\\Dossier\\extension.posext';

export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Horodatage ISO augmenté de `minutes`. */
export function addMinutes(iso: string, minutes: number): string {
  return new Date(Date.parse(iso) + minutes * 60_000).toISOString();
}


/**
 * Texte de fin sans caractère invisible (RX-6) : saut de ligne remplacé par une espace, puis chaque caractère de la liste
 * unique (`stripInvisibleChars`, CH-12), jugé dans le texte entier, par « ? » (un emoji composé est gardé) ; lot G, CH-246.
 */
export function safeRunMessage(text: string): string {
  return stripInvisibleChars(text.replace(/\n/g, ' '), { replacement: '?' });
}

/**
 * Détail technique d'une erreur déjà expliquée à l'utilisateur (ex. cause système d'un échec d'écriture rendue par
 * `writeFileAtomic`), gardé dans la trace de l'échec (revue de la relance 5 de I, NOUVEAU-R5-1).
 */
export function technicalDetail(e: PosError): string | null {
  const m = (e.details as { message?: unknown } | undefined)?.message;
  return typeof m === 'string' ? m : null;
}

/** Portée sous une forme canonique (clés ordonnées, champs facultatifs absents) : deux accords identiques se reconnaissent. */
export function canonicalScope(scope: ExtensionScope): ExtensionScope {
  switch (scope.kind) {
    case 'workspace':
      return { kind: 'workspace' };
    case 'project':
      return { kind: 'project', projectId: scope.projectId };
    case 'type':
      return scope.projectId ? { kind: 'type', typeKey: scope.typeKey, projectId: scope.projectId } : { kind: 'type', typeKey: scope.typeKey };
    case 'object':
      return { kind: 'object', objectId: scope.objectId };
  }
}

/**
 * Exécutions restées « en cours » dans l'espace (fermeture ou arrêt de l'application pendant une exécution, R1-N-4) :
 * closes à l'ouverture suivante, issue tracée. Aucune exécution ne peut être réellement en cours à ce moment.
 */
export function closeStaleRuns(s: WorkspaceSession): number {
  const stale = s.db.all<{ id: string; extension_id: string; version: string }>("SELECT id, extension_id, version FROM extension_runs WHERE outcome = 'running'");
  if (stale.length === 0) return 0;
  s.tx(() => {
    for (const r of stale) {
      const message = 'Exécution arrêtée : espace fermé ou application interrompue pendant l’exécution.';
      s.db.run("UPDATE extension_runs SET outcome = 'stopped', ended_at = ?, message = ? WHERE id = ?", s.now(), message, r.id);
      s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: r.extension_id,
        action: 'extensions.run_failed',
        data: { summary: `Exécution de l’extension ${r.extension_id} ${r.version} close à l’ouverture de l’espace : ${message}`, runId: r.id, outcome: 'stopped' },
      });
    }
  });
  return stale.length;
}
