import { parseGrantScope } from './grant-scope';
/**
 * Service des extensions déclaratives (UC-38).
 *
 * - `inspect` : lit l'archive choisie (copie en mémoire, empreinte), contrôle le manifeste, la compatibilité et les
 *   empreintes, puis fait inspecter chaque contribution par son responsable : packs par `studio.readPack`, modèles par
 *   `documents.inspectFile` (fichiers extraits dans un dossier temporaire hors de l'espace). Rien n'est écrit dans
 *   l'espace.
 * - `install` : refait l'inspection ; refus si le fichier a changé depuis (empreinte) ou si un constat est bloquant.
 *   Méthodes importées UNIQUEMENT par `studio.importPack` (versions immuables, aucun remplacement), modèles versés dans
 *   la bibliothèque de l'espace par `documents.importTemplate` (métadonnées identifiantes retirées, sans association). Chaque contribution
 *   installée est enregistrée avec son origine ; la même version réinstallée ne crée aucun doublon.
 * - `disable` / `enable` : `methods.deprecate` / `methods.reinstate` et archivage des modèles
 *   (`documents.updateTemplate`), seulement pour ce que l'extension a apporté et qu'elle a elle-même mis hors service.
 * - `uninstall` : l'extension est marquée désinstallée ; aucune méthode, version, modèle ni donnée n'est retiré.
 * - `create` : packs par `studio.exportPack`, fichiers de modèles par `documents.exportTemplateFile` (retrait des
 *   métadonnées identifiantes par l'adaptateur de D), archive par l'utilitaire ZIP partagé.
 *
 * Extensions à code (R-17, R-29 ; lot X2, ADR-N1 à N4 de la fiche du chantier N) : signature vérifiée à l'inspection
 * (`signature.ts`) et politique de l'espace ; installation sur accord explicite des permissions (portée comprise) et,
 * pour une extension non signée, sur consentement ; exécution uniquement par l'hôte isolé branché par le processus
 * principal (`host-port.ts`), sinon échec explicite ; courtier en lecture seule (`broker.ts`) ; exécutions et appels
 * tracés ; retrait d'un accord, désactivation, désinstallation et « Arrêter » détruisent les exécutions en cours.
 *
 * Les autres modules sont appelés par l'API (`app.call`), jamais importés (frontières d'architecture).
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import type {
  ContributionOrigin,
  ExtensionContributionDecl,
  ExtensionContributionKind,
  ExtensionDetail,
  ExtensionFinding,
  ExtensionInspection,
  ExtensionCallRecord,
  ExtensionAppliedWrites,
  ExtensionGrant,
  ExtensionGrantHost,
  ExtensionPanelPlacement,
  ExtensionPanelView,
  ExtensionManifest,
  ExtensionPermissionRequest,
  ExtensionPolicy,
  ExtensionRunOutcome,
  ExtensionRunRecord,
  ExtensionSignatureInfo,
  ExtensionState,
  ExtensionSummary,
  InstalledContribution,
  IsolationReport,
  IsolationStatus,
} from '../../../core/contracts/api/extensions';
import type { PackPreview } from '../../../core/contracts/api/studio';
import type { PackFilePreview } from '../../../core/contracts/api/packs';
import { PosError } from '../../../core/contracts/errors';
import { METHOD_FORMAT, METHOD_FORMAT_VERSION, METHOD_FORMAT_VERSION_MAX, type MethodStatus } from '../../../core/contracts/method';
import { compareSemver } from '../../../core/domain/semver';
import { newId } from '../../../core/domain/ids';
import { intersectScope, scopeCovers, scopeText } from '../../../core/access';
import { originOf } from '../../../core/providers/endpoint';
import { INDIVIDUAL_STATION, grantNodeFor, grantOnStation, stationProblem, type StationView } from './station';
import { withinCeiling } from './ceiling';
import type { AccessScope } from '../../../core/contracts/api/access';
import { avoidReservedName } from '../../../core/domain/archive-paths';
import { plural, slugify, stripInvisibleChars } from '../../../core/domain/text';
import {
  EXTENSION_FILE_SUFFIX,
  EXTENSION_FORMAT,
  EXTENSION_FORMAT_VERSION,
  EXTENSION_MANIFEST_FILE,
  EXTENSION_MAX_BYTES,
  EXTENSION_MAX_ENTRIES,
  EXTENSION_MAX_ENTRY_BYTES,
  EXTENSION_MAX_TOTAL_BYTES,
  CONTRIBUTION_FILES,
  DEFAULT_RUN_LIMITS,
  SCHEDULE_MAX_MINUTES,
  SCHEDULE_MIN_MINUTES,
  panelDescriptionSchema,
  panelElementCount,
  panelLinkedItems,
  panelValuesProblem,
  type PanelDescription,
  EXTENSION_CODE_MAX_BYTES,
  EXTENSION_SIGNATURE_FILE,
  EXTENSION_SIGNATURE_MAX_BYTES,
  formatFingerprint,
  grantHostsText,
  permissionDef,
  capabilityPermission,
  isUnscopedPermission,
  buildInstallPlan,
  type PackFacts,
  checkPlannedEntries,
  deprecationReason,
  uniqueContributionIds,
  checkArchive,
  checkCompatibility,
  checkNewManifestFields,
  normalizeAppVersion,
  parseManifest,
  serializeManifest,
  type ArchiveEntryFact,
  type MethodFacts,
  type PlannedEntry,
  type TemplateFacts,
} from '../../../core/extensions';
import { METHOD_PACK_FORMAT, METHOD_PACK_FORMAT_VERSION, METHOD_PACK_FORMAT_VERSION_MAX, METHOD_PACK_MAX_BYTES, buildPack, serializePack } from '../../../core/studio/pack';
import { METHOD_WRITE_LIMITS } from '../../../core/domain/method-validation';
import { jsonByteLength } from '../../../core/contracts/api/common';
import type { BackendApp } from '../../app/backend-app';
import { copyExportFile, prepareExportTarget, type ExportWritten } from '../../util/export-target';
import { writeFileAtomic } from '../../util/files';
import { requireAbsolute } from '../../util/paths';
import { checksumOf, sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import { ZipReader, ZipWriter } from '../../util/zip';
import { workspacePaths } from '../../workspace/layout';
import type { WorkspaceSession } from '../../workspace/session';
import { RunBroker } from './broker';
import { parseGrantHosts, serializeGrantHosts, widenedOrigins } from './grant-hosts';
import { codeRuleFor } from './code-rule';
import { extensionHostFor } from './host-port';
import { readDecider, UNKNOWN_TARGET_ID, type ReadDecider } from './reads';
import { callDesignation, type CallDesignation } from './call-targets';
import { UNSIGNED, verifyExtensionSignature } from './signature';

export const EXTENSION_ENTITY = 'extension';

/** Mentions neutres du journal d'activité (décision SEC-2) : exécution ou appel qui a touché ce que le compte ne lit pas. */
const NEUTRAL_RUN_MESSAGE = 'Détail non présenté : cette exécution a touché un élément ou un projet que ce compte ne lit pas.';
const NEUTRAL_CALL_TARGET = 'élément non présenté';
const NEUTRAL_CALL_MESSAGE = 'Détail non présenté (élément ou projet que ce compte ne lit pas).';
/**
 * Capacité d'un appel d'une exécution masquée, quand son nom n'est pas une capacité connue du courtier : le nom est alors
 * un texte choisi par l'extension (jusqu'à 64 caractères), donc un message libre au sens de SEC-2.
 */
const NEUTRAL_CALL_CAPABILITY = 'capacité non présentée';
/** Cible du journal que la relecture ne reconnaît pas : sentinelle « objet inconnu », définie dans `reads.ts` (voir là). */
export { UNKNOWN_TARGET_ID };

interface ExtensionRow {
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

interface VersionRow {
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

interface GrantRow {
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

interface RunRow {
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

interface CallRow {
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
  scope: AccessScope;
  hosts?: (string | { origin: string; local?: boolean | undefined })[] | undefined;
  schedule?: { everyMinutes: number } | undefined;
}

/** Accord contrôlé : origines normalisées, chacune avec l'accès local accordé ou non (M2-N-1). */
interface CheckedGrant {
  permission: string;
  scope: AccessScope;
  hosts?: ExtensionGrantHost[];
  schedule?: { everyMinutes: number };
}

interface ContributionRow {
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
interface Analysis {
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
interface PanelEntry {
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

interface ActiveRun {
  runId: string;
  extensionId: string;
  broker: RunBroker;
}

/** Signature enregistrée d'une version (colonne JSON) ; versions antérieures au lot X2 : non signées. */
function storedSignature(text: string | null): ExtensionSignatureInfo {
  return text ? parseJson<ExtensionSignatureInfo>(text, UNSIGNED) : UNSIGNED;
}

/** Chemin donné en exemple quand un chemin complet est attendu. */
const EXTENSION_PATH_EXAMPLE = 'C:\\Dossier\\extension.posext';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Horodatage ISO augmenté de `minutes`. */
function addMinutes(iso: string, minutes: number): string {
  return new Date(Date.parse(iso) + minutes * 60_000).toISOString();
}

export class ExtensionService {
  constructor(
    private readonly app: BackendApp,
    private readonly s: WorkspaceSession,
  ) {}

  /* ------------------------------------------------------------ Lecture de l'archive */

  private readArchive(path: string, tmp: string): { bytes: Buffer; checksum: string; entries: (ArchiveEntryFact & { data: Buffer | null })[]; manifestText: string } {
    const abs = requireAbsolute(path, EXTENSION_PATH_EXAMPLE);
    if (!existsSync(abs) || !statSync(abs).isFile()) throw new PosError('NOT_FOUND', `Fichier introuvable : ${abs}`);
    if (statSync(abs).size > EXTENSION_MAX_BYTES) {
      throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale d’une extension (${EXTENSION_MAX_BYTES / 1024 / 1024} Mo).`);
    }
    let bytes: Buffer;
    try {
      bytes = readFileSync(abs);
    } catch (e) {
      throw new PosError('INTERNAL', `Impossible de lire le fichier : ${message(e)}`);
    }
    // Taille recontrôlée sur les octets lus : le fichier a pu grandir depuis `statSync` (C-I-10).
    if (bytes.length > EXTENSION_MAX_BYTES) {
      throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale d’une extension (${EXTENSION_MAX_BYTES / 1024 / 1024} Mo).`);
    }
    // L'archive est lue depuis une copie : le fichier choisi peut changer pendant l'analyse sans effet.
    const copy = join(tmp, 'archive.zip');
    writeFileSync(copy, bytes);
    let zip: ZipReader;
    try {
      zip = ZipReader.open(copy);
    } catch {
      throw new PosError('VALIDATION', 'Ce fichier n’est pas une extension Project OS que l’on peut lire : il est abîmé, incomplet ou d’un autre format. Demandez-en une nouvelle copie à la personne qui vous l’a remise.', {
        technique: 'Archive ZIP attendue, endommagée ou tronquée.',
      });
    }
    try {
      if (zip.entries.length > EXTENSION_MAX_ENTRIES) {
        throw new PosError('VALIDATION', `L’extension contient trop de fichiers (${zip.entries.length} ; ${EXTENSION_MAX_ENTRIES} au plus).`);
      }
      const total = zip.entries.reduce((n, e) => n + e.size, 0);
      if (total > EXTENSION_MAX_TOTAL_BYTES) {
        throw new PosError('VALIDATION', `Le contenu de l’extension dépasse la taille maximale (${EXTENSION_MAX_TOTAL_BYTES / 1024 / 1024} Mo une fois décompressé).`);
      }
      const manifestEntry = zip.find(EXTENSION_MANIFEST_FILE);
      if (!manifestEntry) throw new PosError('VALIDATION', 'Ce fichier n’est pas une extension Project OS : le manifeste « extension.json » est absent.');
      const entries = zip.entries.map((e) => {
        if (e.size > EXTENSION_MAX_ENTRY_BYTES) {
          throw new PosError('VALIDATION', `Le fichier « ${e.name} » de l’extension est trop volumineux (${EXTENSION_MAX_ENTRY_BYTES / 1024 / 1024} Mo au plus).`);
        }
        let data: Buffer;
        try {
          data = zip.read(e);
        } catch {
          throw new PosError('VALIDATION', `L’archive de l’extension est endommagée (fichier « ${e.name} » illisible).`);
        }
        return { name: e.name, size: e.size, sha256: sha256(data), data };
      });
      const manifestText = entries.find((e) => e.name === EXTENSION_MANIFEST_FILE)!.data!.toString('utf8');
      return { bytes, checksum: sha256(bytes), entries, manifestText };
    } finally {
      zip.close();
    }
  }

  private row(id: string): ExtensionRow | undefined {
    return this.s.db.get<ExtensionRow>('SELECT * FROM extensions WHERE id = ?', id);
  }

  private requireRow(id: string): ExtensionRow {
    const r = this.row(id);
    if (!r) throw new PosError('NOT_FOUND', `Extension introuvable dans cet espace : ${id}`);
    return r;
  }

  private contributionRows(extensionId: string): ContributionRow[] {
    return this.s.db.all<ContributionRow>('SELECT * FROM extension_contributions WHERE extension_id = ? ORDER BY installed_at, version, contribution_id', extensionId);
  }

  /** Vrai si le modèle existe ; seule son absence réelle (ou celle du module Documents) rend `false`, un refus remonte. */
  private async templateExists(id: string): Promise<boolean> {
    try {
      await this.app.call('documents.getTemplate', { templateId: id });
      return true;
    } catch (e) {
      if (PosError.is(e) && (e.code === 'NOT_FOUND' || e.code === 'UNSUPPORTED')) return false;
      throw e;
    }
  }

  /** Inspection complète ; l'appelant supprime `tmp`. */
  private async analyze(path: string): Promise<Analysis> {
    const tmp = mkdtempSync(join(tmpdir(), 'pos-extension-'));
    try {
      const archive = this.readArchive(path, tmp);
      const { manifest, findings: manifestFindings } = parseManifest(archive.manifestText);
      const findings: ExtensionFinding[] = [
        ...manifestFindings,
        ...checkCompatibility(manifest, this.s.appVersion),
        ...checkArchive(manifest, archive.entries),
      ];
      const row = this.row(manifest.id);
      const own = row ? this.contributionRows(row.id) : [];
      const disabledCount = own.filter((c) => c.disabled_by_extension === 1).length;
      const installed = row ? { version: row.current_version, state: row.state } : null;

      // Seules les contributions dont le fichier est présent et conforme à son empreinte sont inspectées.
      const files = new Map<string, string>();
      const byName = new Map(archive.entries.map((e) => [e.name, e]));
      manifest.contributions.forEach((c, i) => {
        const e = byName.get(c.file);
        if (!e || e.sha256 !== c.sha256 || !e.data) return;
        const dir = join(tmp, String(i));
        mkdirSync(dir);
        // Nom portable (NOUVEAU-C-1) : une archive d'une version antérieure peut nommer un fichier `aux.docx`.
        const file = join(dir, avoidReservedName(basename(c.file)));
        writeFileSync(file, e.data);
        files.set(c.id, file);
      });

      const previews = new Map<string, PackPreview>();
      const methods: MethodFacts[] = [];
      const templates: TemplateFacts[] = [];
      const existingTemplates = new Map<string, string>();
      const packs: PackFacts[] = [];
      const elementPacks = new Map<string, PackFilePreview>();
      for (const c of manifest.contributions) {
        const file = files.get(c.id);
        if (c.kind === 'pack') {
          // Pack d'éléments (mission 4) : lu par la fonction de G (`packs.read`), sans rien modifier.
          const facts: PackFacts = { contributionId: c.id, preview: null, readError: file ? null : 'fichier absent ou altéré' };
          if (file) {
            try {
              facts.preview = await this.app.call('packs.read', { path: file });
              elementPacks.set(c.id, facts.preview);
            } catch (e) {
              facts.readError = message(e);
            }
          }
          packs.push(facts);
          continue;
        }
        if (c.kind === 'method') {
          const facts: MethodFacts = { contributionId: c.id, preview: null, readError: file ? null : 'fichier absent ou altéré', ownVersions: [] };
          if (file) {
            try {
              facts.preview = await this.app.call('studio.readPack', { path: file });
              previews.set(c.id, facts.preview);
              facts.ownVersions = own.filter((o) => o.outcome === 'added' && o.method_key === facts.preview!.key).map((o) => o.method_version!);
            } catch (e) {
              facts.readError = message(e);
            }
          }
          methods.push(facts);
        } else {
          const facts: TemplateFacts = { contributionId: c.id, inspection: null, readError: file ? null : 'fichier absent ou altéré', existingTemplateId: null };
          if (file) {
            try {
              const i = await this.app.call('documents.inspectFile', { sourcePath: file });
              // `unreadable` : champ de L-5 (lu s'il est présent, sans dépendre de sa forme exacte avant son intégration).
              const unreadable = (i as unknown as { unreadable?: { part: string; reason: string; metadata: boolean }[] }).unreadable ?? [];
              facts.inspection = { slots: i.slots.length, problems: i.problems, remarks: i.remarks, identifying: i.identifying, activeContent: i.activeContent, unreadable };
            } catch (e) {
              facts.readError = message(e);
            }
            for (const o of own) {
              if (o.kind === 'template' && o.sha256 === c.sha256 && o.template_id && (await this.templateExists(o.template_id))) {
                facts.existingTemplateId = o.template_id;
                existingTemplates.set(c.id, o.template_id);
                break;
              }
            }
          }
          templates.push(facts);
        }
      }
      const plan = buildInstallPlan({ manifest, installed: installed ? { ...installed, disabledContributions: disabledCount } : null, methods, templates, packs });
      const signature = this.checkSignature(archive.entries, row ?? null, manifest.execution !== undefined);
      // Même version, contenu différent (R1-N-3) : pour une extension à code, refus nommé ; l'ancienne version reste en
      // service et rien n'est annoncé qui n'ait eu lieu.
      const sameVersion = row ? this.versionRows(row.id).find((v) => v.version === manifest.version) : undefined;
      if (sameVersion && sameVersion.sha256 !== archive.checksum) {
        const storedHasCode = parseJson<ExtensionManifest | null>(sameVersion.manifest, null)?.execution !== undefined;
        if (manifest.execution !== undefined || storedHasCode) {
          findings.push({
            severity: 'blocking',
            code: 'version_content_changed',
            message: `La version ${manifest.version} ${row!.state === 'uninstalled' ? 'a déjà été installée dans cet espace (extension désinstallée depuis)' : 'est déjà installée'} avec un contenu différent : même version, contenu différent — changez le numéro de version pour installer ce paquet.`,
          });
        }
      }
      // Accords en vigueur, que le paquet ait du code ou non (R3-N-1) : un paquet sans code les retire.
      const existingGrants = row && row.state !== 'uninstalled' ? (await this.grants(row.id)).filter((g) => g.revokedAt === null && g.onThisStation) : [];
      if (!manifest.execution && existingGrants.length > 0) {
        findings.push({
          severity: 'warning',
          code: 'grants_dropped',
          message: `Cette version n’exécute pas de code : ${existingGrants.length > 1 ? `les ${existingGrants.length} accords de permission en vigueur seront retirés` : 'l’accord de permission en vigueur sera retiré'}. Une version ultérieure avec du code devra les obtenir de nouveau.`,
        });
      }
      // Reprise des accords sans reconfirmation (R-29, R2-N-1, R2-N-3) : seulement si le paquet est IDENTIQUE à la version
      // en service (aucun code nouveau), ou si la version en service est signée valide ET que le paquet l'est par la même
      // clé. Sinon (non signé, première signature, autre clé) : aucune identité commune, reconfirmation explicite.
      const inService = row && row.state !== 'uninstalled' ? this.versionRows(row.id).find((v) => v.version === row.current_version) : undefined;
      const inServiceSig = inService ? storedSignature(inService.signature) : null;
      const identicalPackage = inService?.sha256 === archive.checksum;
      const sameKey = signature.info.status === 'valid' && inServiceSig?.status === 'valid' && inServiceSig.fingerprint === signature.info.fingerprint;
      const grantsNeedReconfirmation = manifest.execution !== undefined && existingGrants.length > 0 && !identicalPackage && !sameKey;
      const permissionRequests = this.permissionRequests(manifest, row ?? null);
      if (grantsNeedReconfirmation) {
        // Les accords existants ne sont pas « déjà accordés » pour ce paquet : ils sont à reconduire explicitement.
        for (const r of permissionRequests.requests) r.granted = false;
      }
      // Origine accordée que ce paquet déclare « hôte local » alors que la version en service ne la déclare pas
      // « local » (M2-N-1, M2R1-N-1) : l'accord réseau n'est pas reconduit, même signé par la même clé et même si un
      // accord « local » ancien existe ; un nouvel accord explicite de `network.hosts` est exigé.
      const inServiceManifest = inService ? parseJson<ExtensionManifest | null>(inService.manifest, null) : null;
      const widened = manifest.execution ? existingGrants.flatMap((g) => widenedOrigins(inServiceManifest, manifest, g.hosts)) : [];
      if (widened.length > 0) {
        findings.push({
          severity: 'warning',
          code: 'network_local_widened',
          message: `Cette version déclare « hôte local » (accès au réseau local) une origine accordée que la version en service ne déclare pas ainsi : ${[...new Set(widened)].join(', ')}. L’accord réseau en vigueur ne sera pas reconduit : l’accès à ces hôtes exige un nouvel accord explicite de « ${permissionDef('network.hosts')?.label ?? 'network.hosts'} ».`,
        });
        for (const r of permissionRequests.requests) if (r.permission === 'network.hosts') r.granted = false;
      }
      // EC-53, LN3-2 : accords « Appliquer sans confirmation » en vigueur retirés si cette version déclare relayer une IA.
      if (manifest.relaysAiOutput === true && existingGrants.some((g) => g.permission === 'data.apply')) {
        findings.push({
          severity: 'warning',
          code: 'ai_output_apply_revoked',
          message: 'Cette version déclare relayer la sortie d’un assistant (IA) : l’accord « Appliquer sans confirmation » en vigueur sera retiré à son installation ; ses propositions attendront la validation d’une personne.',
        });
        for (const r of permissionRequests.requests) if (r.permission === 'data.apply') r.granted = false;
      }
      // REV-IA-5 (a), SEC-6 : sur une plateforme où le code est désactivé, tout paquet qui contient du code est refusé
      // en entier (contenu compris : rien n'est installé à moitié) ; un paquet de contenu seul reste installable.
      const codeRefusal = manifest.execution ? this.codePlatformRefusal() : null;
      if (codeRefusal) {
        findings.push({
          severity: 'blocking',
          code: 'code_platform_disabled',
          message:
            manifest.contributions.length > 0
              ? `Installation refusée : ce paquet contient du code en plus de son contenu ; il est refusé en entier, rien n’est installé. ${codeRefusal}`
              : `Installation refusée : cette extension exécute du code. ${codeRefusal}`,
        });
      }
      // Reprise SEC-2d (m-2) : extension à code désactivée sur un poste où la règle refuse le code — la réactivation y est
      // refusée ; le constat ne renvoie donc pas vers elle, il donne le chemin possible (désinstaller, puis installer).
      const ruleRefusal = row?.state === 'disabled' && this.installedHasCode(row) ? this.codePlatformRefusal() : null;
      const planFindings = ruleRefusal
        ? plan.findings.map((f) =>
            f.code === 'disabled'
              ? { ...f, message: `Cette extension est désactivée dans l’espace et ne peut pas être réactivée sur ce poste : pour en installer une autre version, désinstallez-la d’abord, puis installez ce fichier. ${ruleRefusal}` }
              : f,
          )
        : plan.findings;
      const all = [...findings, ...planFindings, ...signature.findings, ...permissionRequests.findings];
      const inspection: ExtensionInspection = {
        path: requireAbsolute(path, EXTENSION_PATH_EXAMPLE),
        checksum: archive.checksum,
        bytes: archive.bytes.length,
        manifest,
        mode: plan.mode,
        installed,
        contributions: plan.contributions,
        findings: all,
        installable: !all.some((f) => f.severity === 'blocking'),
        signature: signature.info,
        execution: manifest.execution ?? null,
        permissionRequests: permissionRequests.requests,
        // Consentement explicite exigé pour exécuter du code non signé (R-29) ; une extension déclarative reste inchangée.
        requiresUnsignedConsent: signature.info.status === 'unsigned' && manifest.execution !== undefined,
        existingGrants,
        grantsNeedReconfirmation,
      };
      return { inspection, identityShared: identicalPackage || sameKey, bytes: archive.bytes, tmp, files, previews, existingTemplates, elementPacks };
    } catch (e) {
      rmSync(tmp, { recursive: true, force: true });
      throw e;
    }
  }

  /* ------------------------------------------------------------ Signature, politique, permissions demandées */

  /** Signature du paquet et constats selon la politique de l'espace et la version installée (ADR-N4). */
  private checkSignature(entries: { name: string; data: Buffer | null }[], installed: ExtensionRow | null, hasCode: boolean): { info: ExtensionSignatureInfo; findings: ExtensionFinding[] } {
    const manifestBytes = entries.find((e) => e.name === EXTENSION_MANIFEST_FILE)!.data!;
    const sigEntries = entries.filter((e) => e.name === EXTENSION_SIGNATURE_FILE);
    const findings: ExtensionFinding[] = [];
    let info: ExtensionSignatureInfo;
    if (sigEntries.length > 1 || (sigEntries[0] && (sigEntries[0].data?.length ?? 0) > EXTENSION_SIGNATURE_MAX_BYTES)) {
      info = { status: 'invalid', publisher: null, fingerprint: null, message: 'Signature invalide : fichier de signature en double ou trop volumineux.' };
    } else {
      info = verifyExtensionSignature(manifestBytes, sigEntries[0]?.data ? sigEntries[0].data.toString('utf8') : null);
    }
    const policy = this.policy();
    if (info.status === 'invalid') findings.push({ severity: 'blocking', code: 'signature_invalid', message: `${info.message} L’extension est refusée.` });
    else if (info.status === 'unsigned') {
      if (policy.requireSignature) findings.push({ severity: 'blocking', code: 'signature_required', message: 'La politique de cet espace exige une extension signée : cette extension non signée est refusée.' });
      // Extension déclarative non signée : inchangée (aucun constat nouveau) ; son statut « non signée » est affiché.
      else if (hasCode) findings.push({ severity: 'warning', code: 'unsigned', message: `${info.message} Son installation exige votre consentement explicite ; elle reste isolée et n’obtient que les permissions accordées.` });
    } else {
      findings.push({ severity: 'info', code: 'signature', message: info.message });
      if (policy.approvedPublishers.length > 0 && !policy.approvedPublishers.some((p) => p.fingerprint === info.fingerprint)) {
        findings.push({ severity: 'blocking', code: 'publisher_not_approved', message: `L’éditeur (clé ${formatFingerprint(info.fingerprint!)}) ne figure pas parmi les éditeurs approuvés de cet espace : l’extension est refusée.` });
      }
    }
    // Changement d'éditeur jamais silencieux : une mise à jour doit être signée par la même clé que la version installée.
    const before = installed ? storedSignature(this.versionRows(installed.id).find((v) => v.version === installed.current_version)?.signature ?? null) : null;
    if (before?.status === 'valid' && info.status !== 'invalid' && info.fingerprint !== before.fingerprint) {
      findings.push({
        severity: 'blocking',
        code: 'publisher_changed',
        message: `La version installée est signée par la clé ${formatFingerprint(before.fingerprint!)} ; ${info.status === 'valid' ? `celle-ci par une autre clé (${formatFingerprint(info.fingerprint!)})` : 'celle-ci n’est pas signée'} : changement d’éditeur refusé.`,
      });
    }
    return { info, findings };
  }

  /** Permissions demandées par une extension à code, pour l'accord (aucune élévation silencieuse, R-29). */
  private permissionRequests(manifest: ExtensionManifest, installed: ExtensionRow | null): { requests: ExtensionPermissionRequest[]; findings: ExtensionFinding[] } {
    if (!manifest.execution) return { requests: [], findings: [] };
    const granted = new Set(installed && installed.state !== 'uninstalled' ? this.grantRows(installed.id).filter((g) => this.grantHere(g)).map((g) => g.permission) : []);
    const requests = manifest.permissions.flatMap((p) => {
      const def = permissionDef(p);
      return def ? [{ permission: p, label: def.label, description: def.description, available: def.available, granted: granted.has(p) }] : [];
    });
    const findings: ExtensionFinding[] = [
      {
        severity: 'info',
        code: 'code',
        message: `Cette extension exécute du code (${manifest.execution.entry}). Il ne s’exécute que dans un environnement isolé par le système et vérifié ; sans lui, l’exécution échoue, sans repli. Il n’obtient que les permissions accordées explicitement.`,
      },
    ];
    // Mise à jour d'une extension en service : permission demandée sans accord en vigueur (après une désinstallation,
    // aucun accord n'existe plus : c'est une nouvelle installation, sans ce constat).
    const fresh = installed && installed.state !== 'uninstalled' ? requests.filter((r) => r.available && !r.granted) : [];
    if (fresh.length > 0) {
      findings.push({
        severity: 'warning',
        code: 'permission_new',
        message: `Cette version demande une permission sans accord en vigueur (${fresh.map((r) => r.label).join(', ')}) : rien n’est accordé sans votre accord ; sans lui, les appels qui en dépendent sont refusés.`,
      });
    }
    return { requests, findings };
  }

  policy(): ExtensionPolicy {
    const r = this.s.db.get<{ require_signature: number; approved_publishers: string; updated_at: string; updated_by: string; ceiling: string | null }>('SELECT * FROM extension_policy WHERE id = 1');
    return r
      ? {
          // Plafond illisible : rien n'est permis (jamais la portée la plus large).
          ceiling: r.ceiling === null ? null : parseJson<ExtensionPolicy['ceiling']>(r.ceiling, []),
          requireSignature: r.require_signature === 1,
          approvedPublishers: parseJson(r.approved_publishers, []),
          updatedAt: r.updated_at,
          updatedBy: r.updated_by,
        }
      : { ceiling: null, requireSignature: false, approvedPublishers: [], updatedAt: null, updatedBy: null };
  }

  setPolicy(p: { requireSignature: boolean; approvedPublishers: { fingerprint: string; name: string }[]; ceiling?: { permission: string; scope: AccessScope }[] | null | undefined }): ExtensionPolicy {
    const approved = [...new Map(p.approvedPublishers.map((a) => [a.fingerprint, { fingerprint: a.fingerprint, name: a.name.trim() }])).values()];
    const ceiling = p.ceiling === undefined ? this.policy().ceiling : p.ceiling === null ? null : p.ceiling.map((c) => ({ permission: c.permission, scope: canonicalScope(c.scope) }));
    for (const c of ceiling ?? []) {
      if (!permissionDef(c.permission)?.available) throw new PosError('VALIDATION', `Plafond : permission inconnue ou indisponible (« ${c.permission} »).`);
      if (isUnscopedPermission(c.permission) && c.scope.kind !== 'workspace') throw new PosError('VALIDATION', `Plafond : la permission « ${c.permission} » n’a pas de portée de données (tout l’espace).`);
    }
    this.s.tx(() => {
      this.s.db.run(
        `INSERT INTO extension_policy (id, require_signature, approved_publishers, updated_at, updated_by, ceiling) VALUES (1, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET require_signature = excluded.require_signature, approved_publishers = excluded.approved_publishers, updated_at = excluded.updated_at, updated_by = excluded.updated_by, ceiling = excluded.ceiling`,
        p.requireSignature ? 1 : 0, JSON.stringify(approved), this.s.now(), this.s.actor.name, ceiling === null ? null : JSON.stringify(ceiling),
      );
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: 'policy',
        action: 'extensions.policy_changed',
        data: {
          summary: `Politique des extensions : signature ${p.requireSignature ? 'exigée' : 'non exigée'}, ${approved.length ? `${plural(approved.length, 'éditeur approuvé', 'éditeurs approuvés')}` : 'tout éditeur à la signature valide'}`,
          requireSignature: p.requireSignature,
          approvedPublishers: approved,
          ceiling: ceiling === null ? null : ceiling.map((c) => ({ permission: c.permission, scope: scopeText(c.scope, this.projectName) })),
        },
      });
    });
    // Tout changement de politique ou de plafond retire les panneaux publiés (ADRN8-1 e).
    this.clearPanels();
    // Durcissement de la politique : les exécutions devenues non conformes sont arrêtées (R1-N-8), comme celles dont un
    // accord sort du nouveau plafond.
    for (const run of [...this.active.values()]) {
      const r = this.row(run.extensionId);
      if (r && this.policyViolation(r)) this.stopRuns(run.extensionId, 'politique de signature modifiée');
      else if (this.grantRows(run.extensionId).some((g) => g.revoked_at === null && !this.grantWithinCeiling(g, ceiling))) this.stopRuns(run.extensionId, 'plafond des accords modifié');
    }
    return this.policy();
  }

  /* ------------------------------------------------------------ Inspection et installation */

  async inspect(path: string): Promise<ExtensionInspection> {
    const a = await this.analyze(path);
    rmSync(a.tmp, { recursive: true, force: true });
    return a.inspection;
  }

  async install(p: {
    path: string;
    checksum: string;
    acceptUnsigned?: boolean | undefined;
    grants?: GrantInput[] | undefined;
    keepGrants?: string[] | undefined;
  }): Promise<{ extension: ExtensionDetail; added: number; unchanged: number }> {
    const a = await this.analyze(p.path);
    try {
      const { inspection } = a;
      if (inspection.checksum !== p.checksum) {
        throw new PosError('CONFLICT', 'Le fichier de l’extension a changé depuis son inspection : inspectez-le de nouveau avant de l’installer.');
      }
      const manifest = inspection.manifest!;
      const platformFinding = inspection.findings.find((f) => f.code === 'code_platform_disabled');
      if (platformFinding) throw new PosError('UNSUPPORTED', platformFinding.message);
      if (!inspection.installable) {
        throw new PosError(
          'VALIDATION',
          'L’extension ne peut pas être installée : voir les constats bloquants de l’inspection.',
          inspection.findings.filter((f) => f.severity === 'blocking').map((f) => ({ path: f.contributionId ?? f.code, message: f.message })),
        );
      }
      // Consentement et accords contrôlés AVANT toute écriture (R-29) : rien n'est installé sans eux.
      if (inspection.requiresUnsignedConsent && p.acceptUnsigned !== true) {
        throw new PosError('VALIDATION', 'Extension non signée : son installation exige votre consentement explicite (elle sera marquée « non vérifiée »).');
      }
      const grants: CheckedGrant[] = [];
      for (const g of p.grants ?? []) grants.push(await this.checkGrant(manifest, g));
      const keep = new Set(p.keepGrants ?? []);
      // Paquet sans code : aucun accord ne peut être reconduit (R4-N-2), ils sont tous retirés.
      if (!manifest.execution && keep.size > 0) {
        throw new PosError('VALIDATION', 'Cette version n’exécute pas de code : aucun accord ne peut être reconduit, ils sont tous retirés à son installation.');
      }
      if ([...keep].some((id) => !inspection.existingGrants.some((g) => g.id === id))) {
        throw new PosError('VALIDATION', 'Un accord à reconduire n’existe pas (ou plus) pour cette extension : inspectez-la de nouveau.');
      }
      // Retrait décidé par la règle d'identité, appliqué aux accords en vigueur AU MOMENT de la transaction finale : un
      // accord donné pendant l'installation n'y échappe pas (R4-N-1). Sans code : tous ; sans identité commune : ceux
      // qui ne sont pas reconduits explicitement.
      const mustDrop = !manifest.execution || (inspection.execution !== null && !a.identityShared);
      let dropped: ExtensionGrant[] = [];
      let widenedDropped: string[] = [];
      let aiDropped: string[] = [];
      const storedPath = this.storeArchive(manifest, a.bytes, inspection.checksum);
      const inService = this.row(manifest.id) ? this.versionRows(manifest.id).find((v) => v.version === manifest.version) : undefined;
      const now = this.s.now();
      const who = this.s.actor.name;
      const before = this.row(manifest.id);
      this.s.tx(() => {
        if (!before) {
          this.s.db.run(
            `INSERT INTO extensions (id, name, description, publisher, license, current_version, state, state_reason, installed_at, installed_by, updated_at, updated_by)
             VALUES (?, ?, ?, ?, ?, ?, 'active', NULL, ?, ?, ?, ?)`,
            manifest.id, manifest.name, manifest.description, manifest.publisher, manifest.license, manifest.version, now, who, now, who,
          );
        }
        this.s.db.run(
          `INSERT OR IGNORE INTO extension_versions (extension_id, version, manifest, sha256, stored_path, complete, installed_at, installed_by, signature)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`,
          manifest.id, manifest.version, JSON.stringify(manifest), inspection.checksum, storedPath, now, who, JSON.stringify(inspection.signature),
        );
      });

      let added = 0;
      let unchanged = 0;
      try {
        for (const c of inspection.contributions) {
          if (c.action === 'refused') continue; // impossible ici : un refus est bloquant
          const done = this.s.db.get<ContributionRow>(
            'SELECT * FROM extension_contributions WHERE extension_id = ? AND version = ? AND contribution_id = ?',
            manifest.id, manifest.version, c.id,
          );
          if (c.kind === 'pack') {
            // Import par la fonction de G (dispatcher), jamais sous une autre clé (aucun `targetKey`) ; conflit : refus du
            // module. Provenance `via` (contrat de G, intégré ; MC10-N-1).
            const preview = a.elementPacks.get(c.id)!;
            const r = await this.app.call('packs.import', {
              path: a.files.get(c.id)!,
              checksum: preview.pack.checksum,
              via: { extensionId: manifest.id, extensionVersion: manifest.version },
            });
            if (r.created) added++;
            else unchanged++;
            if (!done) this.insertContribution(manifest, c, r.created ? 'added' : 'identical', null, null, { key: r.detail.key, version: r.detail.version });
            continue;
          }
          if (c.kind === 'method') {
            const preview = a.previews.get(c.id)!;
            const r = await this.app.call('studio.importPack', { path: a.files.get(c.id)!, checksum: preview.checksum });
            if (r.created) added++;
            else unchanged++;
            if (!done) this.insertContribution(manifest, c, r.created ? 'added' : 'identical', { key: r.record.key, version: r.record.version }, null);
          } else {
            let templateId = a.existingTemplates.get(c.id) ?? (done?.template_id && (await this.templateExists(done.template_id)) ? done.template_id : null);
            let outcome: 'added' | 'identical' = 'identical';
            if (!templateId) {
              const t = await this.app.call('documents.importTemplate', {
                sourcePath: a.files.get(c.id)!,
                name: c.name,
                ...(c.description ? { description: c.description } : {}),
                library: true,
              });
              templateId = t.id;
              outcome = 'added';
              added++;
            } else {
              unchanged++;
            }
            if (!done) this.insertContribution(manifest, c, outcome, null, templateId);
          }
        }
      } catch (e) {
        this.s.tx(() =>
          this.s.record({
            projectId: null,
            entityKind: EXTENSION_ENTITY,
            entityId: manifest.id,
            action: 'extensions.install_interrupted',
            data: {
              summary: `Installation de l’extension « ${manifest.name} » ${manifest.version} interrompue : ${message(e)} (les contributions déjà installées sont conservées ; réinstallez pour compléter)`,
              version: manifest.version,
              added,
            },
          }),
        );
        throw e;
      }

      let reactivated = 0;
      if (before?.state === 'uninstalled') {
        try {
          reactivated = await this.reinstateDisabled(manifest.id);
        } catch (e) {
          this.traceInterruption(manifest.id, 'extensions.install_interrupted', `Installation de l’extension « ${manifest.name} » ${manifest.version} interrompue pendant la remise en service des contributions : ${message(e)} (réinstallez pour compléter)`, { version: manifest.version, added });
          throw e;
        }
      }
      this.s.tx(() => {
        if (mustDrop) {
          const active = new Set(this.grantRows(manifest.id).filter((g) => g.revoked_at === null).map((g) => g.id));
          dropped = [...active]
            .filter((id) => !manifest.execution || !keep.has(id))
            .map((id) => ({ id }) as ExtensionGrant);
        }
        // Élargissement au réseau local d'une origine accordée (M2-N-1) : l'accord n'est jamais reconduit, même reconduit
        // explicitement ou signé par la même clé ; évalué sur les accords en vigueur au moment de la transaction.
        if (manifest.execution) {
          // Version en service AU MOMENT de la transaction (avant sa mise à jour ci-dessous).
          const serving = this.row(manifest.id)!;
          const servingRow = this.versionRows(manifest.id).find((v) => v.version === serving.current_version);
          const servingManifest = servingRow ? parseJson<ExtensionManifest | null>(servingRow.manifest, null) : null;
          widenedDropped = this.grantRows(manifest.id)
            .filter((g) => g.revoked_at === null && !dropped.some((d) => d.id === g.id) && widenedOrigins(servingManifest, manifest, parseGrantHosts(g.hosts)).length > 0)
            .map((g) => g.id);
          // EC-53, LN3-2 : version mise en service qui déclare relayer la sortie d'une IA → accords « Appliquer sans
          // confirmation » en vigueur retirés, motif tracé (jamais reconduits, même signés par la même clé).
          if (manifest.relaysAiOutput === true && compareSemver(manifest.version, serving.current_version) >= 0) {
            aiDropped = this.grantRows(manifest.id)
              .filter((g) => g.revoked_at === null && g.permission === 'data.apply' && !dropped.some((d) => d.id === g.id))
              .map((g) => g.id);
          }
        }
        const current = this.row(manifest.id)!;
        const newest = compareSemver(manifest.version, current.current_version) >= 0;
        this.s.db.run(
          `UPDATE extensions SET name = ?, description = ?, publisher = ?, license = ?, current_version = ?, state = 'active', state_reason = NULL, updated_at = ?, updated_by = ? WHERE id = ?`,
          newest ? manifest.name : current.name,
          newest ? manifest.description : current.description,
          newest ? manifest.publisher : current.publisher,
          newest ? manifest.license : current.license,
          newest ? manifest.version : current.current_version,
          now, who, manifest.id,
        );
        this.s.db.run('UPDATE extension_versions SET complete = 1 WHERE extension_id = ? AND version = ?', manifest.id, manifest.version);
        // Constats non bloquants montrés à la confirmation (attention et information), conservés tels quels (C-I-8).
        const shown = inspection.findings.filter((f) => f.severity !== 'blocking').map((f) => ({ severity: f.severity, code: f.code, message: f.message }));
        this.s.record({
          projectId: null,
          entityKind: EXTENSION_ENTITY,
          entityId: manifest.id,
          action: 'extensions.installed',
          data: {
            summary: `Extension « ${manifest.name} » ${manifest.version} installée (${inspection.mode === 'upgrade' ? `mise à jour depuis ${before?.current_version}` : inspection.mode === 'reinstall' ? 'réinstallation' : 'nouvelle'}) : ${plural(added, 'contribution ajoutée', 'contributions ajoutées')}, ${plural(unchanged, 'déjà présente', 'déjà présentes')}${reactivated ? `, ${plural(reactivated, 'remise', 'remises')} en service` : ''}`,
            version: manifest.version,
            checksum: inspection.checksum,
            mode: inspection.mode,
            added,
            unchanged,
            findings: shown,
            contributions: inspection.contributions.map((c) => ({ id: c.id, kind: c.kind, action: c.action })),
            signature: inspection.signature,
            // Empreinte de ce qui est en service (une version déjà installée n'est jamais remplacée).
            ...(inService && inService.sha256 !== inspection.checksum ? { checksum: inService.sha256, packageChecksum: inspection.checksum } : {}),
            ...(manifest.execution
              ? {
                  code: manifest.execution.entry,
                  acceptUnsigned: inspection.requiresUnsignedConsent,
                  grantsKept: inspection.existingGrants.filter((g) => !dropped.some((d) => d.id === g.id) && !widenedDropped.includes(g.id) && !aiDropped.includes(g.id)).map((g) => ({ id: g.id, permission: g.permission, scope: g.scopeText })),
                }
              : {}),
          },
        });
        this.revokeGrantRows(
          manifest.id,
          dropped.map((g) => g.id),
          !manifest.execution
            ? 'version sans code : accords retirés'
            : inspection.signature.status === 'valid'
              ? 'mise à jour signée sans identité commune avec la version installée : accord non reconfirmé'
              : 'mise à jour non signée : accord non reconfirmé',
        );
        this.revokeGrantRows(manifest.id, widenedDropped, 'origine désormais déclarée « hôte local » : nouvel accord explicite requis');
        this.revokeGrantRows(manifest.id, aiDropped, 'version qui déclare relayer la sortie d’un assistant (IA) : « Appliquer sans confirmation » retiré (D-08, EC-53)');
        for (const g of grants) this.insertGrant(manifest.id, manifest.version, g);
      });
      // Accords retirés : les exécutions en cours sont arrêtées, comme pour tout retrait (R2-N-2).
      if (aiDropped.length > 0 && dropped.length === 0) this.stopRuns(manifest.id, 'accord « Appliquer sans confirmation » retiré (sortie d’IA relayée)');
      if (widenedDropped.length > 0 && dropped.length === 0 && aiDropped.length === 0) this.stopRuns(manifest.id, 'accord réseau non reconduit (hôte local)');
      if (dropped.length > 0) this.stopRuns(manifest.id, manifest.execution ? 'accords non reconduits à la mise à jour' : 'version sans code : accords retirés');
      // Mise à jour ou réinstallation : panneaux publiés retirés (ADRN8-3).
      this.clearPanels(manifest.id);
      return { extension: await this.get(manifest.id), added, unchanged };
    } finally {
      rmSync(a.tmp, { recursive: true, force: true });
    }
  }

  private insertContribution(
    manifest: ExtensionManifest,
    c: ExtensionContributionDecl,
    outcome: 'added' | 'identical',
    method: { key: string; version: string } | null,
    templateId: string | null,
    pack: { key: string; version: string } | null = null,
  ): void {
    this.s.tx(() =>
      this.s.db.run(
        `INSERT INTO extension_contributions (extension_id, version, contribution_id, kind, name, sha256, outcome, method_key, method_version, template_id, disabled_by_extension, installed_at, pack_key, pack_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
        manifest.id, manifest.version, c.id, c.kind, c.name || (method ? `${method.key} ${method.version}` : pack ? `${pack.key} ${pack.version}` : c.id), c.sha256, outcome,
        method?.key ?? null, method?.version ?? null, templateId, this.s.now(), pack?.key ?? null, pack?.version ?? null,
      ),
    );
  }

  /** Copie de l'archive installée, conservée dans l'espace pour référence (jamais relue pour installer). */
  private storeArchive(manifest: ExtensionManifest, bytes: Buffer, checksum: string): string {
    const rel = join('extensions', manifest.id, `${manifest.version}-${checksum.slice(0, 12)}.${EXTENSION_FILE_SUFFIX}`);
    const abs = join(workspacePaths(this.s.info.directory).files, rel);
    // Écriture atomique commune (temporaire `.project-os-tmp`, CH-11) : aucun fichier voisin n'est touché.
    if (!existsSync(abs)) writeFileAtomic(abs, bytes, { failure: 'La copie de l’extension n’a pas pu être conservée dans l’espace.' });
    return rel.split('\\').join('/');
  }

  /* ------------------------------------------------------------ Gestion */

  private async currentMethods(): Promise<Map<string, { status: MethodStatus; projectCount: number }>> {
    const list = await this.app.call('methods.list', { includeDrafts: true });
    return new Map(list.map((m) => [`${m.key}@${m.version}`, { status: m.status, projectCount: m.projectCount }]));
  }

  /**
   * Modèles de l'espace. Seule l'absence du module Documents (`UNSUPPORTED`) rend une liste vide ; un refus du contrôle
   * d'accès (`FORBIDDEN`) ou toute autre erreur remonte, au lieu d'être affiché comme « modèle absent » (contre-revue du
   * moment A du 2026-09-28).
   */
  private async currentTemplates(): Promise<Map<string, { name: string; archived: boolean }>> {
    try {
      const list = await this.app.call('documents.listTemplates', { includeArchived: true });
      return new Map(list.map((t) => [t.id, { name: t.name, archived: t.archived }]));
    } catch (e) {
      if (PosError.is(e) && e.code === 'UNSUPPORTED') return new Map();
      throw e;
    }
  }

  private summary(r: ExtensionRow, versions: VersionRow[], contributions: ContributionRow[]): ExtensionSummary {
    const latest = versions.find((v) => v.version === r.current_version);
    const manifest = latest ? parseJson<ExtensionManifest | null>(latest.manifest, null) : null;
    const distinct = (kind: ExtensionContributionKind) =>
      new Set(contributions.filter((c) => c.kind === kind).map((c) => (kind === 'method' ? `${c.method_key}@${c.method_version}` : kind === 'pack' ? `${c.pack_key}@${c.pack_version}` : c.template_id))).size;
    return {
      id: r.id,
      name: r.name,
      description: r.description,
      publisher: r.publisher,
      license: r.license,
      version: r.current_version,
      state: r.state,
      permissions: manifest?.permissions ?? [],
      compatibility: manifest?.compatibility ?? { minAppVersion: '0.0.0', formats: {} },
      capabilities: { method: distinct('method'), template: distinct('template'), pack: distinct('pack') },
      incomplete: versions.some((v) => v.complete === 0),
      installedAt: r.installed_at,
      installedBy: r.installed_by,
      updatedAt: r.updated_at,
      stateReason: r.state_reason,
      kind: manifest?.execution ? 'code' : 'content',
      signature: storedSignature(latest?.signature ?? null),
    };
  }

  list(includeUninstalled = true): ExtensionSummary[] {
    const rows = this.s.db.all<ExtensionRow>('SELECT * FROM extensions ORDER BY name COLLATE NOCASE, id');
    return rows
      .filter((r) => includeUninstalled || r.state !== 'uninstalled')
      .map((r) => this.summary(r, this.versionRows(r.id), this.contributionRows(r.id)));
  }

  private versionRows(id: string): VersionRow[] {
    return this.s.db.all<VersionRow>('SELECT * FROM extension_versions WHERE extension_id = ?', id).sort((a, b) => compareSemver(a.version, b.version));
  }

  async get(id: string): Promise<ExtensionDetail> {
    const r = this.requireRow(id);
    const versions = this.versionRows(id);
    const rows = this.contributionRows(id);
    const methods = await this.currentMethods();
    const templates = await this.currentTemplates();
    const packs = await this.currentPacks(rows);
    const contributions: InstalledContribution[] = rows.map((c) => {
      const m = c.kind === 'method' ? methods.get(`${c.method_key}@${c.method_version}`) : undefined;
      const t = c.template_id ? templates.get(c.template_id) : undefined;
      return {
        version: c.version,
        contributionId: c.contribution_id,
        kind: c.kind,
        name: c.name,
        sha256: c.sha256,
        outcome: c.outcome,
        method: c.kind === 'method' ? { key: c.method_key!, version: c.method_version!, status: m?.status ?? 'missing', projectCount: m?.projectCount ?? 0 } : null,
        template: c.kind === 'template' ? { templateId: c.template_id!, name: t?.name ?? c.name, archived: t?.archived ?? false, exists: !!t } : null,
        pack: c.kind === 'pack' ? { key: c.pack_key!, version: c.pack_version!, exists: packs.has(`${c.pack_key}@${c.pack_version}`) } : null,
        disabledByExtension: c.disabled_by_extension === 1,
      };
    });
    return {
      ...this.summary(r, versions, rows),
      versions: versions.map((v) => ({
        version: v.version,
        sha256: v.sha256,
        installedAt: v.installed_at,
        installedBy: v.installed_by,
        complete: v.complete === 1,
        manifest: parseJson<ExtensionManifest>(v.manifest, null as unknown as ExtensionManifest),
        signature: storedSignature(v.signature),
      })),
      contributions,
      grants: await this.grants(id),
    };
  }

  /** Packs d'éléments présents dans la bibliothèque (clé@version), lus par `packs.get` pour les packs apportés. */
  private async currentPacks(rows: ContributionRow[]): Promise<Set<string>> {
    const out = new Set<string>();
    for (const c of rows) {
      if (c.kind !== 'pack' || !c.pack_key || !c.pack_version) continue;
      try {
        await this.app.call('packs.get', { key: c.pack_key, version: c.pack_version });
        out.add(`${c.pack_key}@${c.pack_version}`);
      } catch (e) {
        if (!(PosError.is(e) && e.code === 'NOT_FOUND')) throw e;
      }
    }
    return out;
  }

  /** Contributions apportées par l'extension (une seule ligne par méthode ou modèle, toutes versions confondues). */
  private addedContributions(id: string): ContributionRow[] {
    const seen = new Set<string>();
    return this.contributionRows(id).filter((c) => {
      if (c.outcome !== 'added') return false;
      const k = c.kind === 'method' ? `m:${c.method_key}@${c.method_version}` : c.kind === 'pack' ? `p:${c.pack_key}@${c.pack_version}` : `t:${c.template_id}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  private setDisabledFlag(c: ContributionRow, flag: 0 | 1): void {
    this.s.tx(() => {
      if (c.kind === 'method') {
        this.s.db.run(
          'UPDATE extension_contributions SET disabled_by_extension = ? WHERE extension_id = ? AND kind = ? AND method_key = ? AND method_version = ?',
          flag, c.extension_id, 'method', c.method_key, c.method_version,
        );
      } else {
        this.s.db.run('UPDATE extension_contributions SET disabled_by_extension = ? WHERE extension_id = ? AND kind = ? AND template_id = ?', flag, c.extension_id, 'template', c.template_id);
      }
    });
  }

  async disable(id: string, reason: string): Promise<ExtensionDetail> {
    const r = this.requireRow(id);
    if (r.state !== 'active') throw new PosError('VALIDATION', r.state === 'disabled' ? 'Cette extension est déjà désactivée.' : 'Cette extension est désinstallée.');
    // Désactivation immédiate : aucun nouveau lancement dès maintenant (RX-1 : la fenêtre des `await` ci-dessous ne
    // laisse passer aucune exécution), puis arrêt des exécutions en cours (ADR-N2).
    this.disabling.add(id);
    try {
      return await this.disableInner(r, id, reason);
    } finally {
      this.disabling.delete(id);
      // Filet : une exécution lancée malgré tout pendant la désactivation est arrêtée.
      if (this.row(id)?.state === 'disabled') this.stopRuns(id, 'extension désactivée');
    }
  }

  /** Extensions en cours de désactivation : aucun lancement (RX-1). */
  private readonly disabling = new Set<string>();

  private async disableInner(r: ExtensionRow, id: string, reason: string): Promise<ExtensionDetail> {
    this.stopRuns(id, 'extension désactivée');
    const methods = await this.currentMethods();
    const templates = await this.currentTemplates();
    let count = 0;
    try {
      for (const c of this.addedContributions(id)) {
        // Pack d'éléments : la bibliothèque des packs n'a ni mise hors service ni retrait ; il reste (annoncé à
        // l'installation et dans la fiche de l'extension).
        if (c.kind === 'pack') continue;
        if (c.kind === 'method') {
          // Seules les versions en service sont dépréciées ; une version déjà dépréciée par l'utilisateur reste telle quelle.
          if (methods.get(`${c.method_key}@${c.method_version}`)?.status !== 'published') continue;
          await this.app.call('methods.deprecate', { key: c.method_key!, version: c.method_version!, reason: deprecationReason(r.name, reason) });
        } else {
          const t = templates.get(c.template_id!);
          if (!t || t.archived) continue;
          await this.app.call('documents.updateTemplate', { templateId: c.template_id!, archived: true });
        }
        this.setDisabledFlag(c, 1);
        count++;
      }
    } catch (e) {
      // L'extension reste active ; ce qui a déjà été mis hors service est connu (réactivation) ; relancer complète.
      this.traceInterruption(id, 'extensions.disable_interrupted', `Désactivation de l’extension « ${r.name} » interrompue après ${plural(count, 'contribution mise', 'contributions mises')} hors service : ${message(e)} (l’extension reste active ; relancez la désactivation pour la compléter)`, { count });
      throw e;
    }
    this.s.tx(() => {
      this.s.db.run("UPDATE extensions SET state = 'disabled', state_reason = ?, updated_at = ?, updated_by = ? WHERE id = ?", reason, this.s.now(), this.s.actor.name, id);
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: id,
        action: 'extensions.disabled',
        data: { summary: `Extension « ${r.name} » désactivée (${reason}) : ${plural(count, 'contribution mise', 'contributions mises')} hors service, rien n’est retiré des projets`, reason, count },
      });
    });
    return this.get(id);
  }

  /** Événement d'interruption : une opération faite contribution par contribution ne reste jamais partielle sans trace. */
  private traceInterruption(id: string, action: string, summary: string, data: Record<string, unknown>): void {
    this.s.tx(() => this.s.record({ projectId: null, entityKind: EXTENSION_ENTITY, entityId: id, action, data: { summary, ...data } }));
  }

  /** Remet en service ce que la désactivation avait mis hors service ; retourne le nombre de contributions. */
  private async reinstateDisabled(id: string): Promise<number> {
    const methods = await this.currentMethods();
    const templates = await this.currentTemplates();
    let count = 0;
    for (const c of this.contributionRows(id).filter((x) => x.disabled_by_extension === 1)) {
      if (c.kind === 'pack') continue;
      if (c.kind === 'method') {
        const key = `${c.method_key}@${c.method_version}`;
        if (methods.get(key)?.status === 'deprecated') {
          await this.app.call('methods.reinstate', { key: c.method_key!, version: c.method_version! });
          methods.set(key, { ...methods.get(key)!, status: 'published' });
          count++;
        }
      } else {
        const t = templates.get(c.template_id!);
        if (t?.archived) {
          await this.app.call('documents.updateTemplate', { templateId: c.template_id!, archived: false });
          templates.set(c.template_id!, { ...t, archived: false });
          count++;
        }
      }
      this.setDisabledFlag(c, 0);
    }
    return count;
  }

  async enable(id: string): Promise<ExtensionDetail> {
    const r = this.requireRow(id);
    if (r.state !== 'disabled') throw new PosError('VALIDATION', r.state === 'active' ? 'Cette extension est déjà active.' : 'Cette extension est désinstallée : réinstallez-la depuis son fichier.');
    // REV-IA-5 (a) : une version à code (contenu compris, SEC-6) n'est pas remise en service sur ce poste. La règle ne
    // vise que le code (seconde relecture SEC-2d, R-1) : manifeste illisible (état dégradé), réactivation comme avant la
    // règle, sur toute plateforme ; le code reste refusé plus loin (exécution : `installedHasCode` réputé à code ; accord).
    const codeRefusal = this.codePlatformRefusal();
    if (codeRefusal && this.installedManifest(r)?.execution) throw new PosError('UNSUPPORTED', `Réactivation refusée : ${codeRefusal}`);
    let count: number;
    try {
      count = await this.reinstateDisabled(id);
    } catch (e) {
      this.traceInterruption(id, 'extensions.enable_interrupted', `Réactivation de l’extension « ${r.name} » interrompue : ${message(e)} (l’extension reste désactivée ; relancez la réactivation pour la compléter)`, {});
      throw e;
    }
    this.s.tx(() => {
      this.s.db.run("UPDATE extensions SET state = 'active', state_reason = NULL, updated_at = ?, updated_by = ? WHERE id = ?", this.s.now(), this.s.actor.name, id);
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: id,
        action: 'extensions.enabled',
        data: { summary: `Extension « ${r.name} » réactivée : ${plural(count, 'contribution remise', 'contributions remises')} en service`, count },
      });
    });
    return this.get(id);
  }

  async uninstall(id: string, reason: string | undefined): Promise<ExtensionDetail> {
    const r = this.requireRow(id);
    if (r.state === 'uninstalled') throw new PosError('VALIDATION', 'Cette extension est déjà désinstallée.');
    this.stopRuns(id, 'extension désinstallée');
    const kept = this.addedContributions(id).length;
    this.s.tx(() => {
      this.s.db.run("UPDATE extensions SET state = 'uninstalled', state_reason = ?, updated_at = ?, updated_by = ? WHERE id = ?", reason || null, this.s.now(), this.s.actor.name, id);
      // Désinstaller retire tous les accords (R-29, R1-N-2) : une réinstallation n'en retrouve aucun.
      this.revokeGrantRows(id, this.grantRows(id).filter((g) => g.revoked_at === null).map((g) => g.id), 'extension désinstallée');
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: id,
        action: 'extensions.uninstalled',
        data: {
          summary: `Extension « ${r.name} » désinstallée${reason ? ` (${reason})` : ''} : ${plural(kept, 'contribution conservée', 'contributions conservées')} avec leur origine, aucune méthode, version, modèle ni donnée retiré`,
          reason: reason || null,
          kept,
        },
      });
    });
    return this.get(id);
  }

  origins(): { methods: Record<string, ContributionOrigin>; templates: Record<string, ContributionOrigin> } {
    const rows = this.s.db.all<ContributionRow & { ext_name: string; ext_state: ExtensionState }>(
      `SELECT c.*, e.name AS ext_name, e.state AS ext_state FROM extension_contributions c JOIN extensions e ON e.id = c.extension_id
       WHERE c.outcome = 'added' ORDER BY c.installed_at`,
    );
    const methods: Record<string, ContributionOrigin> = {};
    const templates: Record<string, ContributionOrigin> = {};
    for (const c of rows) {
      const origin = { extensionId: c.extension_id, extensionName: c.ext_name, extensionVersion: c.version, state: c.ext_state };
      if (c.kind === 'method') methods[`${c.method_key}@${c.method_version}`] ??= origin;
      else if (c.template_id) templates[c.template_id] ??= origin;
    }
    return { methods, templates };
  }

  /* ------------------------------------------------------------ Extensions à code : accords (R-29) */

  /** Nœud de ce poste (EC-46), relu par `refreshStation` avant chaque appel `extensions.*` et chaque échéance. */
  private station: StationView = INDIVIDUAL_STATION;

  async refreshStation(): Promise<StationView> {
    try {
      const n = await this.app.call('sync.node');
      this.station = { state: n.state, node: n.node };
    } catch {
      // Nœud illisible : aucun accord en vigueur (A3L-4), jamais un repli sur l'accord de l'espace.
      this.station = { state: 'unavailable', node: null };
    }
    return this.station;
  }

  async refreshStationIfGranted(): Promise<void> {
    if (this.s.db.get('SELECT 1 AS x FROM extension_grants LIMIT 1')) await this.refreshStation();
  }

  /** Accord en vigueur SUR CE POSTE (non retiré, de l'espace ou de ce nœud selon l'inscription, EC-46). */
  private grantHere(g: GrantRow): boolean {
    return g.revoked_at === null && grantOnStation(g.node, this.station);
  }

  private grantRows(extensionId: string): GrantRow[] {
    // Ordre stable (M2-N-2) : deux accords donnés dans la même milliseconde restent dans l'ordre des permissions.
    return this.s.db.all<GrantRow>('SELECT * FROM extension_grants WHERE extension_id = ? ORDER BY granted_at, permission, id', extensionId);
  }

  /** Nom d'un projet pour les libellés de portée (identifiant si le projet n'existe plus). */
  private projectName = (id: string): string => this.s.db.get<{ name: string }>('SELECT name FROM projects WHERE id = ?', id)?.name ?? id;

  /** Retire des accords (dans une transaction ouverte), un événement par accord. */
  private revokeGrantRows(extensionId: string, ids: string[], reason: string): void {
    if (ids.length > 0) this.clearPanels(extensionId);
    for (const id of ids) {
      const g = this.grantRows(extensionId).find((x) => x.id === id && x.revoked_at === null);
      if (!g) continue;
      this.s.db.run('UPDATE extension_grants SET revoked_at = ?, revoked_by = ?, revoke_reason = ? WHERE id = ?', this.s.now(), this.s.actor.name, reason, id);
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: extensionId,
        action: 'extensions.permission_revoked',
        data: { summary: `Permission « ${permissionDef(g.permission)?.label ?? g.permission} » retirée à l’extension ${extensionId} (${reason})`, grantId: id, permission: g.permission, reason },
      });
    }
  }

  private grantWithinCeiling(g: GrantRow, ceiling: ExtensionPolicy['ceiling']): boolean {
    const scope = parseGrantScope(g.scope);
    return scope !== null && withinCeiling(this.s, ceiling, g.permission, scope);
  }

  private async grants(extensionId: string): Promise<ExtensionGrant[]> {
    // Libellé de portée (chantier `sec-fuites-modules`, correctif C) : un projet que le compte de l'appel ne lit pas
    // (« Lire un projet », décision à blanc, sans trace) n'est pas nommé — même mot que les refus du contrôle d'accès.
    // Mode individuel : tout est lu, libellés inchangés.
    const reads = readDecider(this.s, 'extension');
    const shown = (id: string): string => (reads.project(id) ? this.projectName(id) : '(projet non visible)');
    return this.grantRows(extensionId).map((g) => {
      // Accord illisible : affiché comme tel (il n'ouvre rien au courtier), jamais comme la portée la plus large.
      const scope = parseGrantScope(g.scope);
      return {
        id: g.id,
        permission: g.permission,
        scope,
        scopeText: scope ? scopeText(scope, shown) : 'portée illisible (n’ouvre aucun accès)',
        hosts: parseGrantHosts(g.hosts),
        schedule: this.grantSchedule(g),
        version: g.version,
        grantedAt: g.granted_at,
        grantedBy: g.granted_by,
        revokedAt: g.revoked_at,
        revokedBy: g.revoked_by,
        revokeReason: g.revoke_reason,
        node: g.node,
        onThisStation: grantOnStation(g.node, this.station),
      };
    });
  }

  /** Contrôle d'un accord demandé ; aucune écriture. */
  private async checkGrant(manifest: ExtensionManifest, g: GrantInput): Promise<CheckedGrant> {
    // REV-IA-5 (a) : premier contrôle (accord, installation avec accords, poste qui a reçu l'extension).
    const codeRefusal = manifest.execution ? this.codePlatformRefusal() : null;
    if (codeRefusal) throw new PosError('UNSUPPORTED', `Permission refusée : ${codeRefusal}`);
    const problem = stationProblem(await this.refreshStation());
    if (problem) throw new PosError('UNSUPPORTED', problem);
    if (!manifest.execution) throw new PosError('VALIDATION', 'Cette extension n’exécute pas de code : aucune permission ne peut lui être accordée.');
    const def = permissionDef(g.permission);
    if (!manifest.permissions.includes(g.permission)) {
      throw new PosError('VALIDATION', `La version ${manifest.version} de l’extension ne demande pas la permission « ${def?.label ?? g.permission} » : rien n’est accordé au-delà de sa demande.`);
    }
    if (!def?.available) throw new PosError('VALIDATION', `La permission « ${def?.label ?? g.permission} » n’est pas disponible dans cette version du logiciel.`);
    // Portée choisie explicitement (aucune portée « tout » par défaut) ; ses références doivent exister.
    const scope = g.scope;
    if (isUnscopedPermission(g.permission) && scope.kind !== 'workspace') {
      throw new PosError('VALIDATION', `La permission « ${def.label} » n’a pas de portée de données : son accord vaut pour tout l’espace.`);
    }
    // Panneaux (ADR-N8, ADRN8-11) : portée « tout l'espace » ou « un projet » seulement (emplacements P3-7).
    if (g.permission === 'ui.panel' && scope.kind !== 'workspace' && !(scope.kind === 'project' && scope.projectId)) {
      throw new PosError('VALIDATION', 'Un panneau s’accorde pour tout l’espace (accueil et écrans des projets) ou pour un projet (son écran).');
    }
    // EC-53 (D-08) : une extension qui déclare relayer la sortie d'une IA n'obtient jamais l'application sans confirmation.
    if (g.permission === 'data.apply' && manifest.relaysAiOutput === true) {
      throw new PosError('VALIDATION', 'Cette extension déclare relayer la sortie d’un assistant (IA) : « Appliquer sans confirmation » ne lui est pas accordé ; ses propositions attendent la validation d’une personne.');
    }
    // SEC-G-1 (CH-86, décision du propriétaire) : idem pour une version qui déclare l'accès au réseau — tout contenu
    // qui en vient exige une acceptation humaine consignée. Les versions déclarant les deux permissions sont refusées
    // à l'inspection (constat bloquant `apply_network`) ; cette règle vaut les versions déjà installées qui les
    // déclarent encore. Un accord réseau en vigueur rend ailleurs l'accord inerte (courtier, motif fermé), sans le
    // retirer : il est conservé comme politique et redevient effectif au retrait de l'accord réseau.
    if (g.permission === 'data.apply' && manifest.permissions.includes('network.hosts')) {
      throw new PosError('VALIDATION', 'Cette version déclare l’accès au réseau : une extension reliée au réseau ne peut pas appliquer elle-même ses résultats — « Appliquer sans confirmation » ne lui est pas accordé ; ses propositions exigent une acceptation humaine consignée.');
    }
    // `data.write` (P3-6) : une portée « objet » ne couvre que la modification ou le changement d'état de cet objet
    // (jamais une création) ; elle est donc permise.
    let hosts: ExtensionGrantHost[] | undefined;
    if (g.permission === 'network.hosts') {
      const declared = new Map((manifest.network?.hosts ?? []).map((h) => [h.origin, h.local]));
      const asked = new Map<string, boolean>();
      for (const h of g.hosts ?? []) {
        const raw = typeof h === 'string' ? h : h.origin;
        const origin = originOf(raw) ?? raw;
        asked.set(origin, (asked.get(origin) ?? false) || (typeof h !== 'string' && h.local === true));
      }
      if (asked.size === 0) throw new PosError('VALIDATION', 'Choisissez au moins un hôte déclaré par l’extension.');
      const outside = [...asked.keys()].filter((h) => !declared.has(h));
      if (outside.length > 0) throw new PosError('VALIDATION', `${outside.length > 1 ? 'Hôtes non déclarés' : 'Hôte non déclaré'} par l’extension : ${outside.join(', ')} — rien n’est accordé au-delà de sa déclaration.`);
      // Accès au réseau local : seulement pour une origine déclarée « hôte local », et accordé explicitement (M2-N-1).
      const notLocal = [...asked].filter(([o, local]) => local && declared.get(o) !== true).map(([o]) => o);
      if (notLocal.length > 0) throw new PosError('VALIDATION', `Accès au réseau local demandé pour une origine que l’extension ne déclare pas « hôte local » : ${notLocal.join(', ')} — rien n’est accordé.`);
      hosts = [...asked].map(([origin, local]) => ({ origin, local })).sort((a, b) => a.origin.localeCompare(b.origin));
    } else if (g.hosts !== undefined) {
      throw new PosError('VALIDATION', 'Des hôtes ne s’accordent qu’avec la permission « network.hosts ».');
    }
    // Planification (mission 3) : intervalle choisi explicitement, borné ; aucun intervalle par défaut.
    let schedule: { everyMinutes: number } | undefined;
    if (g.permission === 'schedule') {
      const every = g.schedule?.everyMinutes;
      if (every === undefined) throw new PosError('VALIDATION', 'Choisissez l’intervalle des exécutions planifiées.');
      if (!Number.isInteger(every) || every < SCHEDULE_MIN_MINUTES || every > SCHEDULE_MAX_MINUTES) {
        throw new PosError('VALIDATION', `Intervalle des exécutions planifiées : de ${SCHEDULE_MIN_MINUTES} minutes à ${SCHEDULE_MAX_MINUTES / 1440} jours.`);
      }
      schedule = { everyMinutes: every };
    } else if (g.schedule !== undefined) {
      throw new PosError('VALIDATION', 'Un intervalle ne s’accorde qu’avec la permission « Planification ».');
    }
    if ((scope.kind === 'project' || scope.kind === 'type') && scope.projectId) await this.app.call('projects.get', { id: scope.projectId });
    if (scope.kind === 'object') await this.app.call('items.get', { id: scope.objectId });
    // Plafond (R-29) : l'accord reste contenu dans le plafond de l'espace, décidé par `scopeContains` de K.
    if (!withinCeiling(this.s, this.policy().ceiling, g.permission, scope)) {
      throw new PosError('VALIDATION', `Accord hors du plafond fixé pour cet espace (« ${def.label} », ${scopeText(scope, this.projectName)}) : rien n’est accordé.`);
    }
    return { permission: g.permission, scope, ...(hosts ? { hosts } : {}), ...(schedule ? { schedule } : {}) };
  }

  /** Enregistre un accord (dans une transaction) ; un accord identique en vigueur n'est pas dupliqué. */
  private insertGrant(extensionId: string, version: string, g: CheckedGrant): void {
    this.clearPanels(extensionId);
    const scope = JSON.stringify(canonicalScope(g.scope));
    const hosts = g.hosts ? serializeGrantHosts(g.hosts) : null;
    const schedule = g.schedule ? JSON.stringify({ everyMinutes: g.schedule.everyMinutes }) : null;
    const node = grantNodeFor(this.station);
    const same = this.grantRows(extensionId).find((x) => this.grantHere(x) && x.permission === g.permission && x.scope === scope && x.hosts === hosts && x.schedule === schedule);
    if (same) return;
    const id = newId();
    const now = this.s.now();
    this.s.db.run(
      'INSERT INTO extension_grants (id, extension_id, permission, scope, version, granted_at, granted_by, hosts, schedule, granted_by_id, node) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, extensionId, g.permission, scope, version, now, this.s.actor.name, hosts, schedule, this.s.actor.id, node,
    );
    // Première échéance : un intervalle après l'accord (jamais d'exécution immédiate à l'accord).
    if (g.schedule) this.s.db.run('INSERT INTO extension_schedule_state (grant_id, next_due_at) VALUES (?, ?)', id, addMinutes(now, g.schedule.everyMinutes));
    this.s.record({
      projectId: null,
      entityKind: EXTENSION_ENTITY,
      entityId: extensionId,
      action: 'extensions.permission_granted',
      data: {
        summary: `Permission « ${permissionDef(g.permission)?.label ?? g.permission} » accordée à l’extension ${extensionId} (${scopeText(g.scope, this.projectName)}${g.hosts ? ` ; hôtes : ${grantHostsText(g.hosts)}` : ''}${g.schedule ? ` ; toutes les ${g.schedule.everyMinutes} min, sous le compte ${this.s.actor.name}` : ''})`,
        grantId: id,
        permission: g.permission,
        scope: g.scope,
        ...(g.hosts ? { hosts: g.hosts } : {}),
        ...(g.schedule ? { schedule: g.schedule, account: { id: this.s.actor.id, name: this.s.actor.name } } : {}),
        version,
        // Accord propre au poste (EC-46) : nœud du poste inscrit, sinon accord de l'espace.
        node,
      },
    });
  }

  async grant(id: string, g: GrantInput): Promise<ExtensionDetail> {
    const r = this.requireRow(id);
    if (r.state === 'uninstalled') throw new PosError('VALIDATION', 'Cette extension est désinstallée.');
    const manifest = this.currentManifest(r);
    const checked = await this.checkGrant(manifest, g);
    this.s.tx(() => this.insertGrant(id, r.current_version, checked));
    return this.get(id);
  }

  async revoke(id: string, grantId: string, reason: string | undefined): Promise<ExtensionDetail> {
    this.requireRow(id);
    const g = this.grantRows(id).find((x) => x.id === grantId);
    if (!g) throw new PosError('NOT_FOUND', 'Accord introuvable pour cette extension.');
    if (g.revoked_at !== null) throw new PosError('VALIDATION', 'Cet accord est déjà retiré.');
    // Retrait immédiat : l'accord est retiré en base (relu à chaque appel) PUIS les exécutions en cours sont arrêtées.
    this.s.tx(() => {
      this.s.db.run('UPDATE extension_grants SET revoked_at = ?, revoked_by = ?, revoke_reason = ? WHERE id = ?', this.s.now(), this.s.actor.name, reason || null, grantId);
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: id,
        action: 'extensions.permission_revoked',
        data: { summary: `Permission « ${permissionDef(g.permission)?.label ?? g.permission} » retirée à l’extension ${id}${reason ? ` (${reason})` : ''} ; exécutions en cours arrêtées`, grantId, permission: g.permission, reason: reason || null },
      });
    });
    this.stopRuns(id, 'permission retirée');
    return this.get(id);
  }

  private currentManifest(r: ExtensionRow): ExtensionManifest {
    const v = this.versionRows(r.id).find((x) => x.version === r.current_version);
    const m = v ? parseJson<ExtensionManifest | null>(v.manifest, null) : null;
    if (!m) throw new PosError('INTERNAL', 'Manifeste de la version installée illisible.');
    return m;
  }

  /* ------------------------------------------------------------ Extensions à code : exécution isolée (lot X2) */

  isolation(): IsolationStatus {
    return codeRuleFor(this.app).status;
  }

  /**
   * Refus de la règle de plateforme (REV-IA-5 a, `src/core/extensions/platform.ts`, `code-rule.ts`), lue depuis l'hôte
   * branché ; échec FERMÉ (sans hôte, statut illisible, plateforme inattendue : refus). `null` seulement là où le code
   * est admis. Distinct d'une isolation momentanément indisponible, qui ne bloque que l'exécution.
   */
  private codePlatformRefusal(): string | null {
    return codeRuleFor(this.app).refusal;
  }

  /** Manifeste de la version en service, ou `null` s'il est illisible (ligne de version absente, contenu corrompu). */
  private installedManifest(r: ExtensionRow): ExtensionManifest | null {
    return parseJson<ExtensionManifest | null>(this.versionRows(r.id).find((v) => v.version === r.current_version)?.manifest ?? 'null', null);
  }

  /** La version en service exécute du code ; manifeste illisible : réputé à code (la règle échoue fermée). */
  private installedHasCode(r: ExtensionRow): boolean {
    const m = this.installedManifest(r);
    return m === null || m.execution !== undefined;
  }

  /**
   * Code de la version courante, vérifié : copie conservée dans l'espace conforme à l'empreinte enregistrée à
   * l'installation (paquet altéré depuis : refus), fichier de code conforme à son empreinte déclarée.
   */
  private loadCode(r: ExtensionRow, manifest: ExtensionManifest): string {
    const v = this.versionRows(r.id).find((x) => x.version === r.current_version)!;
    const altered = () => new PosError('VALIDATION', 'Le paquet de l’extension conservé dans l’espace a été modifié ou est illisible depuis son installation : exécution refusée. Réinstallez l’extension depuis son fichier.');
    if (!v.stored_path) throw altered();
    const abs = join(workspacePaths(this.s.info.directory).files, v.stored_path);
    let bytes: Buffer;
    try {
      bytes = readFileSync(abs);
    } catch {
      throw altered();
    }
    if (sha256(bytes) !== v.sha256) throw altered();
    const tmp = mkdtempSync(join(tmpdir(), 'pos-extension-run-'));
    try {
      const copy = join(tmp, 'archive.zip');
      writeFileSync(copy, bytes);
      const zip = ZipReader.open(copy);
      try {
        const entry = zip.find(manifest.execution!.entry);
        if (!entry || entry.size > EXTENSION_CODE_MAX_BYTES) throw altered();
        const code = zip.read(entry);
        if (sha256(code) !== manifest.execution!.sha256) throw altered();
        return code.toString('utf8');
      } finally {
        zip.close();
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }

  private readonly active = new Map<string, ActiveRun>();
  /**
   * Lancement par la planification, porté par l'appel lui-même (M3-N-5) : `scheduleTick` appelle `extensions.run` dans ce
   * contexte asynchrone ; une exécution lancée à la main en même temps n'y est pas, et ne peut donc pas être prise pour
   * une exécution planifiée. `runId` est rempli quand l'exécution est créée (sinon, le report est tracé).
   */
  private readonly scheduledCall = new AsyncLocalStorage<{ extensionId: string; runId: string | null }>();
  private ticking = false;

  /** Intervalle et prochaine échéance d'un accord `schedule` ; `null` pour les autres permissions. */
  private grantSchedule(g: GrantRow): ExtensionGrant['schedule'] {
    if (g.permission !== 'schedule' || g.schedule === null) return null;
    const every = parseJson<{ everyMinutes?: unknown } | null>(g.schedule, null)?.everyMinutes;
    if (typeof every !== 'number') return null;
    const state = this.s.db.get<{ next_due_at: string }>('SELECT next_due_at FROM extension_schedule_state WHERE grant_id = ?', g.id);
    return { everyMinutes: every, nextDueAt: g.revoked_at === null ? (state?.next_due_at ?? null) : null };
  }

  /**
   * Échéances des exécutions planifiées (mission 3, ADR-N7), vérifiées pendant que l'application est ouverte (appelé par
   * le planificateur, `scheduler.ts`). Pour chaque accord `schedule` en vigueur et échu : prochaine échéance fixée à
   * maintenant + intervalle (aucun rattrapage) ; exécution lancée par le dispatcher (contrôle d'accès du compte) si le
   * compte actif est celui qui a accordé la planification, que l'extension est active et qu'aucune de ses exécutions
   * n'est en cours ; sinon, report tracé dans l'historique. Rend les exécutions lancées et les reports.
   */
  async scheduleTick(now: string = this.s.now()): Promise<{ started: string[]; skipped: { extensionId: string; reason: string }[] }> {
    const out = { started: [] as string[], skipped: [] as { extensionId: string; reason: string }[] };
    if (this.ticking || this.s.isClosed) return out;
    this.ticking = true;
    try {
      await this.refreshStation();
      const rows = this.s.db.all<GrantRow & { next_due_at: string | null }>(
        `SELECT g.*, st.next_due_at FROM extension_grants g LEFT JOIN extension_schedule_state st ON st.grant_id = g.id
         WHERE g.permission = 'schedule' AND g.revoked_at IS NULL ORDER BY g.granted_at, g.id`,
      );
      const ceiling = this.policy().ceiling;
      const launches: Promise<void>[] = [];
      for (const g of rows) {
        // Planification d'un autre poste, ou nœud illisible : rien ici (EC-46).
        if (!grantOnStation(g.node, this.station)) continue;
        const sched = this.grantSchedule(g);
        if (!sched) continue;
        const due = g.next_due_at ?? addMinutes(g.granted_at, sched.everyMinutes);
        if (now < due) continue;
        // Échéance consommée d'abord : un échec ou un report ne relance rien avant l'intervalle suivant.
        this.s.tx(() =>
          this.s.db.run(
            'INSERT INTO extension_schedule_state (grant_id, next_due_at) VALUES (?, ?) ON CONFLICT(grant_id) DO UPDATE SET next_due_at = excluded.next_due_at',
            g.id, addMinutes(now, sched.everyMinutes),
          ),
        );
        const r = this.row(g.extension_id);
        const skip = (reason: string) => {
          out.skipped.push({ extensionId: g.extension_id, reason });
          if (this.s.isClosed) return;
          this.s.tx(() =>
            this.s.record({
              projectId: null,
              entityKind: EXTENSION_ENTITY,
              entityId: g.extension_id,
              action: 'extensions.schedule_skipped',
              data: { summary: `Exécution planifiée de l’extension ${g.extension_id} non lancée : ${reason}`, grantId: g.id, reason },
            }),
          );
        };
        if (!r || r.state !== 'active') continue; // désactivée ou désinstallée : rien (l'accord est retiré à la désinstallation)
        // REV-IA-5 (a) : plateforme où le code est désactivé — report sans créer d'exécution ; une seule trace par accord.
        const codeRefusal = this.codePlatformRefusal();
        if (codeRefusal) {
          out.skipped.push({ extensionId: g.extension_id, reason: codeRefusal });
          if (!this.s.isClosed && !this.platformSkipTraced(g.id)) {
            this.s.tx(() =>
              this.s.record({
                projectId: null,
                entityKind: EXTENSION_ENTITY,
                entityId: g.extension_id,
                action: 'extensions.schedule_skipped',
                data: { summary: `Exécutions planifiées de l’extension ${g.extension_id} non lancées sur ce poste : ${codeRefusal}`, grantId: g.id, reason: codeRefusal, platformDisabled: true },
              }),
            );
          }
          continue;
        }
        if (!withinCeiling(this.s, ceiling, 'schedule', { kind: 'workspace' })) {
          skip('planification hors du plafond des accords de l’espace');
          continue;
        }
        if (g.granted_by_id === null || g.granted_by_id !== this.s.actor.id) {
          skip(`le compte actif (${this.s.actor.name}) n’est pas celui qui a accordé la planification (${g.granted_by})`);
          continue;
        }
        if ([...this.active.values()].some((x) => x.extensionId === g.extension_id)) {
          skip('une exécution de cette extension est déjà en cours');
          continue;
        }
        const marker = { extensionId: g.extension_id, runId: null as string | null };
        out.started.push(g.extension_id);
        launches.push(
          this.scheduledCall
            .run(marker, () => this.app.call('extensions.run', { id: g.extension_id }))
            .then(() => undefined)
            .catch((e: unknown) => {
              // Aucune exécution créée (refus du contrôle d'accès, exécution lancée entre-temps à la main…) : report
              // tracé. Les autres issues sont déjà tracées par l'exécution elle-même (isolation, politique, limites).
              if (marker.runId === null) skip(`refusée : ${message(e)}`);
            }),
        );
      }
      await Promise.all(launches);
      return out;
    } finally {
      this.ticking = false;
    }
  }

  /** Report d'un accord de planification pour la règle de plateforme déjà tracé (une trace au plus par accord). */
  private platformSkipTraced(grantId: string): boolean {
    return (
      this.s.db.get<{ one: number }>(
        "SELECT 1 AS one FROM events WHERE action = 'extensions.schedule_skipped' AND entity_kind = ? AND json_extract(data, '$.grantId') = ? AND json_extract(data, '$.platformDisabled') = 1 LIMIT 1",
        EXTENSION_ENTITY, grantId,
      ) !== undefined
    );
  }

  /** Arrête les exécutions en cours de l'extension (processus détruit, jetons invalidés) ; retourne leur nombre. */
  stopRuns(extensionId: string, reason: string): number {
    this.clearPanels(extensionId);
    let n = 0;
    for (const run of [...this.active.values()].filter((x) => x.extensionId === extensionId)) {
      run.broker.close(reason);
      extensionHostFor(this.app)?.stop(run.runId, reason);
      n++;
    }
    return n;
  }

  stop(id: string): { stopped: number } {
    this.requireRow(id);
    return { stopped: this.stopRuns(id, 'arrêt demandé') };
  }

  async run(id: string, input: { projectId?: string | undefined } | undefined): Promise<{ run: ExtensionRunRecord; result: unknown }> {
    return this.runInternal(id, { projectId: input?.projectId ?? null }, null);
  }

  /**
   * Exécution (lancée à la main, planifiée ou depuis un panneau). `panel` : panneau d'où l'exécution est lancée par une
   * personne (`trigger: 'panel'`, ADR-N8) ; sa description est publiée à l'issue `completed` seulement.
   */
  private async runInternal(
    id: string,
    runInput: unknown,
    panel: { placement: ExtensionPanelPlacement; projectId: string | null; accountId: string } | null,
  ): Promise<{ run: ExtensionRunRecord; result: unknown; draft: PanelDescription | null }> {
    const r = this.requireRow(id);
    // REV-IA-5 (a), reprise SEC-2d (C-3, m-3) : la règle de plateforme passe AVANT tout (état, politique) et avant toute
    // inscription : aucune exécution « refusée » n'est créée pour une extension à code sur un poste qui la refuse.
    const codeRefusal = r.state !== 'uninstalled' ? this.codePlatformRefusal() : null;
    if (codeRefusal && this.installedHasCode(r)) throw new PosError('UNSUPPORTED', `Exécution impossible : ${codeRefusal}`);
    if (r.state !== 'active') throw new PosError('VALIDATION', r.state === 'disabled' ? 'Cette extension est désactivée : réactivez-la pour l’exécuter.' : 'Cette extension est désinstallée.');
    const manifest = this.currentManifest(r);
    if (!manifest.execution) throw new PosError('VALIDATION', 'Cette extension n’exécute pas de code : elle apporte seulement du contenu.');
    if (this.disabling.has(id)) throw new PosError('VALIDATION', 'Cette extension est en cours de désactivation : elle n’est pas exécutée.');
    if ([...this.active.values()].some((x) => x.extensionId === id)) throw new PosError('CONFLICT', 'Cette extension est déjà en cours d’exécution.');
    const runId = newId();
    const who = this.s.actor.name;
    // Lancement par la planification : porté par l'appel de `scheduleTick` (passé par le contrôle d'accès), M3-N-5.
    const scheduled = panel ? undefined : this.scheduledCall.getStore();
    const trigger = panel ? 'panel' : scheduled && scheduled.extensionId === id && scheduled.runId === null ? 'schedule' : 'manual';
    if (trigger === 'schedule') scheduled!.runId = runId;
    this.s.tx(() =>
      this.s.db.run(
        "INSERT INTO extension_runs (id, extension_id, version, started_at, started_by, outcome, trigger, node) VALUES (?, ?, ?, ?, ?, 'running', ?, ?)",
        runId, id, r.current_version, this.s.now(), who, trigger, grantNodeFor(this.station),
      ),
    );
    // Politique de signature réappliquée à chaque exécution (elle a pu changer depuis l'installation).
    const policyProblem = this.policyViolation(r);
    if (policyProblem) {
      this.finishRun(runId, r, { outcome: 'failed', message: policyProblem, isolation: null }, { calls: 0, refused: 0 });
      throw new PosError('VALIDATION', policyProblem, { runId });
    }
    const { host, status } = codeRuleFor(this.app);
    if (!host || !status.available) {
      // Échec explicite, tracé, sans aucun repli (RC-02 corrigée).
      const message = `Exécution impossible : ${status.reason}`;
      this.finishRun(runId, r, { outcome: 'isolation_unavailable', message, isolation: null }, { calls: 0, refused: 0 });
      throw new PosError('UNSUPPORTED', message, { runId, platform: status.platform });
    }
    let code: string;
    try {
      code = this.loadCode(r, manifest);
    } catch (e) {
      this.finishRun(runId, r, { outcome: 'failed', message: PosError.is(e) ? e.message : 'Code illisible.', isolation: null }, { calls: 0, refused: 0 });
      throw e;
    }
    const limits = { ...DEFAULT_RUN_LIMITS };
    const token = randomBytes(32).toString('hex');
    const actorId = this.s.actor.id;
    const broker = new RunBroker(this.app, this.s, { id: runId, extensionId: id, extensionName: r.name, version: r.current_version, permissions: manifest.permissions, token, limits, actorId, network: manifest.network ?? null, relaysAiOutput: manifest.relaysAiOutput === true, station: this.station, trigger, panel: panel ? { placement: panel.placement, projectId: panel.projectId } : null }, (why) => {
      broker.close(why);
      host.stop(runId, why);
    });
    this.active.set(runId, { runId, extensionId: id, broker });
    // Changement de compte pendant l'exécution : arrêt immédiat (le courtier refuse aussi tout appel suivant).
    const watch = setInterval(() => {
      if (this.s.isClosed || this.s.actor.id !== actorId) {
        broker.close(this.s.isClosed ? 'espace fermé' : 'changement de compte');
        host.stop(runId, this.s.isClosed ? 'espace fermé' : 'changement de compte');
      }
    }, 200);
    let outcome: Awaited<ReturnType<typeof host.run>>;
    try {
      outcome = await host.run(
        { runId, token, extensionId: id, version: r.current_version, code, input: runInput, limits },
        (call, clock) => broker.handle(call, clock),
      );
    } catch (e) {
      outcome = { outcome: 'failed', message: `L’hôte isolé a échoué : ${message(e)}`, isolation: null };
    } finally {
      // Tentatives coupées par l'isolation : tracées au journal de l'exécution (X4-3).
      if (outcome! && (outcome.blockedRequests ?? 0) > 0) broker.traceIsolationBlocked(outcome.blockedRequests!);
      clearInterval(watch);
      broker.close('fin de l’exécution');
      this.active.delete(runId);
    }
    // Message de fin : caractères de contrôle et bidirectionnels du texte de l'extension remplacés (RX-6).
    outcome = { ...outcome, message: safeRunMessage(outcome.message) };
    const record = this.finishRun(runId, r, outcome, broker.counts());
    const draft = outcome.outcome === 'completed' ? broker.panelDraft() : null;
    if (panel) this.publishPanel(r, panel, runId, record, draft);
    if (outcome.outcome === 'isolation_unavailable') throw new PosError('UNSUPPORTED', record.message, { runId, isolation: outcome.isolation });
    return { run: record, result: outcome.outcome === 'completed' ? (outcome.result ?? null) : null, draft };
  }

  /* ------------------------------------------------------------ Panneaux (ui.panel, mission 3, ADR-N8) */

  /** Descriptions publiées, EN MÉMOIRE de la session seulement (jamais en base) ; clé : extension, emplacement, projet, compte. */
  private readonly panelStore = new Map<string, PanelEntry>();
  /** Issue de la dernière exécution lancée depuis un panneau quand elle n'a rien publié (même clé). */
  private readonly panelIssues = new Map<string, { outcome: ExtensionRunOutcome; message: string }>();

  private panelKey(extensionId: string, placement: ExtensionPanelPlacement, projectId: string | null, accountId: string): string {
    return JSON.stringify([extensionId, placement, projectId, accountId]);
  }

  /** Retrait des panneaux (d'une extension, ou de toutes) : arrêt, accord, plafond, politique, mise à jour (ADRN8-1 e, ADRN8-3). */
  private clearPanels(extensionId?: string): void {
    for (const [k, e] of [...this.panelStore]) if (!extensionId || e.extensionId === extensionId) this.panelStore.delete(k);
    for (const k of [...this.panelIssues.keys()]) if (!extensionId || (JSON.parse(k) as string[])[0] === extensionId) this.panelIssues.delete(k);
  }

  /** Publication unique par exécution, à l'issue `completed` ; sinon rien publié et l'issue est gardée pour l'affichage. */
  private publishPanel(r: ExtensionRow, panel: { placement: ExtensionPanelPlacement; projectId: string | null; accountId: string }, runId: string, run: ExtensionRunRecord, draft: PanelDescription | null): void {
    if (this.s.isClosed) return;
    const key = this.panelKey(r.id, panel.placement, panel.projectId, panel.accountId);
    this.panelStore.delete(key);
    if (run.outcome !== 'completed' || !draft) {
      this.panelIssues.set(key, { outcome: run.outcome, message: run.outcome === 'completed' ? 'L’exécution n’a décrit aucun panneau.' : run.message });
      return;
    }
    this.panelIssues.delete(key);
    const text = JSON.stringify(draft);
    const entry: PanelEntry = { instanceId: newId(), extensionId: r.id, version: r.current_version, placement: panel.placement, projectId: panel.projectId, accountId: panel.accountId, runId, description: draft, publishedAt: this.s.now() };
    this.panelStore.set(key, entry);
    // Journal : taille, nombre d'éléments, empreinte ; jamais le contenu.
    this.s.tx(() =>
      this.s.record({
        projectId: panel.projectId,
        entityKind: EXTENSION_ENTITY,
        entityId: r.id,
        action: 'extensions.panel_published',
        data: {
          summary: `Panneau de l’extension « ${r.name} » publié (${panel.placement === 'project' ? 'écran du projet' : 'accueil de l’espace'}) : ${plural(panelElementCount(draft), 'élément', 'éléments')}, ${Buffer.byteLength(text, 'utf8')} octets`,
          runId,
          placement: panel.placement,
          elements: panelElementCount(draft),
          bytes: Buffer.byteLength(text, 'utf8'),
          sha256: sha256(Buffer.from(text, 'utf8')),
        },
      }),
    );
  }

  /** Portée de l'accord `ui.panel` couvrant l'emplacement (espace, ou ce projet), dans le plafond ; sinon `null`. */
  private panelGrantCovers(extensionId: string, placement: ExtensionPanelPlacement, projectId: string | null): boolean {
    const ceiling = this.policy().ceiling;
    return this.grantRows(extensionId).some((g) => {
      if (!this.grantHere(g) || g.permission !== 'ui.panel') return false;
      const scope = parseGrantScope(g.scope);
      if (!scope || !withinCeiling(this.s, ceiling, 'ui.panel', scope)) return false;
      return scope.kind === 'workspace' || (placement === 'project' && scope.kind === 'project' && scope.projectId === projectId);
    });
  }

  /** Le compte actif peut-il lire le projet du panneau ? (contrôle d'accès de K par le dispatcher ; ADRN8-2) */
  private async canReadProject(projectId: string | null): Promise<boolean> {
    if (projectId === null) return true;
    try {
      await this.app.call('projects.get', { id: projectId });
      return true;
    } catch (e) {
      if (PosError.is(e) && (e.code === 'FORBIDDEN' || e.code === 'NOT_FOUND')) return false;
      throw e;
    }
  }

  /**
   * La description est-elle toujours valable pour ce compte (version, liens couverts par les accords `data.read` et lus
   * par le compte) ?
   */
  private panelStillValid(r: ExtensionRow, e: PanelEntry): boolean {
    if (e.version !== r.current_version || e.accountId !== this.s.actor.id) return false;
    // Liens seulement si la version demande `data.read` (RX-3).
    const manifest = parseJson<ExtensionManifest | null>(this.versionRows(r.id).find((v) => v.version === r.current_version)?.manifest ?? 'null', null);
    if (panelLinkedItems(e.description).length > 0 && !manifest?.permissions.includes('data.read')) return false;
    const reads = this.grantRows(r.id).flatMap((g) => {
      if (!this.grantHere(g) || g.permission !== 'data.read') return [];
      const scope = parseGrantScope(g.scope);
      return scope && this.grantWithinCeiling(g, this.policy().ceiling) ? [intersectScope({ kind: 'workspace' }, scope)!] : [];
    });
    // Lecture du compte du panneau (chantier `sec-fuites-modules`, correctif B ; `e.accountId` est le compte actif,
    // vérifié ci-dessus) : décision à blanc, sans trace ; mode individuel : tout est lu.
    const account = readDecider(this.s, 'extension');
    for (const itemId of panelLinkedItems(e.description)) {
      const row = this.s.db.get<{ project_id: string; type_key: string; deleted_at: string | null }>('SELECT project_id, type_key, deleted_at FROM items WHERE id = ?', itemId);
      if (!row || row.deleted_at !== null) return false;
      if (e.placement === 'project' && row.project_id !== e.projectId) return false;
      if (!reads.some((x) => scopeCovers(x, { projectId: row.project_id, typeKey: row.type_key, objectId: itemId }))) return false;
      // Objet que le compte ne lit pas (droits retirés depuis la publication) : même issue qu'un objet supprimé.
      if (!account.item(itemId)) return false;
    }
    return panelDescriptionSchema.safeParse(e.description).success;
  }

  /** Panneaux d'un emplacement pour le compte actif, revérifiés à chaque lecture (ADRN8-1 d, ADRN8-2). */
  async panels(placement: ExtensionPanelPlacement, projectId: string | null): Promise<ExtensionPanelView[]> {
    if (placement === 'project' && !projectId) throw new PosError('VALIDATION', 'Panneau de projet : projet attendu.');
    if (placement === 'workspace') projectId = null;
    // Retrait au changement de compte : ce qui a été produit pour un autre compte est oublié.
    for (const [k, e] of [...this.panelStore]) if (e.accountId !== this.s.actor.id) this.panelStore.delete(k);
    if (!(await this.canReadProject(projectId))) return [];
    const out: ExtensionPanelView[] = [];
    for (const r of this.s.db.all<ExtensionRow>("SELECT * FROM extensions WHERE state = 'active' ORDER BY name COLLATE NOCASE, id")) {
      const view = this.panelView(r, placement, projectId);
      if (view) out.push(view);
    }
    return out;
  }

  private panelView(r: ExtensionRow, placement: ExtensionPanelPlacement, projectId: string | null): ExtensionPanelView | null {
    const manifest = parseJson<ExtensionManifest | null>(this.versionRows(r.id).find((v) => v.version === r.current_version)?.manifest ?? 'null', null);
    if (!manifest?.execution || !manifest.permissions.includes('ui.panel')) return null;
    if (this.policyViolation(r) || !this.panelGrantCovers(r.id, placement, projectId)) return null;
    const key = this.panelKey(r.id, placement, projectId, this.s.actor.id);
    let entry = this.panelStore.get(key) ?? null;
    if (entry && !this.panelStillValid(r, entry)) {
      // Description écartée à la lecture (M3-N-7) : l'écart est dit au panneau, rien n'est affiché.
      this.panelStore.delete(key);
      this.panelIssues.set(key, { outcome: 'completed', message: 'Le panneau affiché n’est plus valable (lien vers un objet supprimé ou hors des accords de lecture, version ou compte changé) : actualisez-le.' });
      entry = null;
    }
    const sig = storedSignature(this.versionRows(r.id).find((v) => v.version === r.current_version)?.signature ?? null);
    // REV-IA-5 (a) : le refus de la plateforme est dit d'emblée au panneau, sans attendre une exécution refusée.
    const platformRefusal = this.codePlatformRefusal();
    const platformIssue = platformRefusal ? { outcome: 'isolation_unavailable' as const, message: `Exécution impossible : ${platformRefusal}` } : null;
    const network = this.grantRows(r.id).filter((g) => this.grantHere(g) && g.permission === 'network.hosts').flatMap((g) => (parseGrantHosts(g.hosts) ?? []).map((h) => h.origin));
    return {
      extensionId: r.id,
      name: r.name,
      version: r.current_version,
      verifiedPublisher: sig.status === 'valid' ? (sig.publisher ?? r.publisher) : null,
      placement,
      projectId,
      running: [...this.active.values()].some((x) => x.extensionId === r.id),
      instanceId: entry?.instanceId ?? null,
      description: entry?.description ?? null,
      publishedAt: entry?.publishedAt ?? null,
      lastIssue: entry ? null : (platformIssue ?? this.panelIssues.get(key) ?? null),
      networkOrigins: [...new Set(network)].sort(),
    };
  }

  /**
   * Action d'une personne sur un panneau (ADRN8-9) : « Afficher »/« Actualiser » (sans `action`), ou action déclarée par
   * la description EN VIGUEUR pour ce compte (instance affichée ; sinon « panneau périmé »). Entrée construite ici :
   * `{ panel: { placement, projectId }, action, values }` ; valeurs contrôlées (champs déclarés, bornes, choix).
   */
  async panelAction(p: { id: string; placement: ExtensionPanelPlacement; projectId?: string | null | undefined; instanceId?: string | null | undefined; action?: string | null | undefined; values?: Record<string, string> | undefined }): Promise<{ run: ExtensionRunRecord; panel: ExtensionPanelView | null }> {
    const projectId = p.placement === 'project' ? (p.projectId ?? null) : null;
    if (p.placement === 'project' && !projectId) throw new PosError('VALIDATION', 'Panneau de projet : projet attendu.');
    const r = this.requireRow(p.id);
    if (!(await this.canReadProject(projectId))) throw new PosError('FORBIDDEN', 'Ce projet n’est pas lisible par le compte actif : le panneau n’est pas disponible.');
    const view = r.state === 'active' ? this.panelView(r, p.placement, projectId) : null;
    if (!view) throw new PosError('VALIDATION', 'Aucun panneau accordé à cette extension à cet emplacement.');
    if (view.running) throw new PosError('CONFLICT', 'Une exécution de cette extension est en cours : attendez sa fin.');
    const key = this.panelKey(r.id, p.placement, projectId, this.s.actor.id);
    let action: string | null = null;
    let values: Record<string, string> = {};
    if (p.action) {
      const entry = this.panelStore.get(key);
      if (!entry || entry.instanceId !== p.instanceId) throw new PosError('CONFLICT', 'Panneau périmé : actualisez-le avant d’agir.');
      if (!(entry.description.actions ?? []).some((a) => a.id === p.action)) throw new PosError('VALIDATION', 'Action inconnue de ce panneau.');
      const problem = panelValuesProblem(entry.description, p.values ?? {});
      if (problem) throw new PosError('VALIDATION', `Valeurs refusées : ${problem}.`);
      action = p.action;
      values = { ...(p.values ?? {}) };
    } else if (p.values && Object.keys(p.values).length > 0) {
      throw new PosError('VALIDATION', 'Des valeurs ne s’envoient qu’avec une action du panneau.');
    }
    const input = { panel: { placement: p.placement, projectId }, action, values };
    let run: ExtensionRunRecord;
    try {
      run = (await this.runInternal(r.id, input, { placement: p.placement, projectId, accountId: this.s.actor.id })).run;
    } catch (e) {
      // Échec explicite tracé (isolation indisponible, politique) : l'issue reste affichée au panneau.
      if (PosError.is(e) && e.details && typeof (e.details as { runId?: unknown }).runId === 'string') {
        run = this.runRecord(this.s.db.get<RunRow>('SELECT * FROM extension_runs WHERE id = ?', (e.details as { runId: string }).runId)!);
        this.panelStore.delete(key);
        this.panelIssues.set(key, { outcome: run.outcome, message: run.message });
        return { run, panel: this.panelView(this.requireRow(r.id), p.placement, projectId) };
      }
      throw e;
    }
    const fresh = this.requireRow(r.id);
    return { run, panel: fresh.state === 'active' ? this.panelView(fresh, p.placement, projectId) : null };
  }

  /** Motif de refus si la version courante n'est plus conforme à la politique de signature de l'espace. */
  private policyViolation(r: ExtensionRow): string | null {
    const policy = this.policy();
    const sig = storedSignature(this.versionRows(r.id).find((v) => v.version === r.current_version)?.signature ?? null);
    if (policy.requireSignature && sig.status !== 'valid') {
      return 'Exécution refusée : la politique de cet espace exige une extension signée, et cette version ne l’est pas (« non vérifiée »).';
    }
    if (policy.approvedPublishers.length > 0 && (sig.status !== 'valid' || !policy.approvedPublishers.some((p) => p.fingerprint === sig.fingerprint))) {
      return 'Exécution refusée : l’éditeur de cette extension ne figure pas (ou plus) parmi les éditeurs approuvés de cet espace.';
    }
    return null;
  }

  private finishRun(
    runId: string,
    r: ExtensionRow,
    o: { outcome: Exclude<ExtensionRunOutcome, 'running'>; message: string; isolation: IsolationReport | null },
    counts: { calls: number; refused: number },
  ): ExtensionRunRecord {
    const labels: Record<Exclude<ExtensionRunOutcome, 'running'>, string> = {
      completed: 'terminée',
      failed: 'échouée',
      stopped: 'arrêtée',
      limit: 'arrêtée à une limite',
      isolation_unavailable: 'refusée faute d’environnement isolé vérifié',
    };
    if (this.s.isClosed) return this.runRecord({ id: runId, extension_id: r.id, version: r.current_version, started_at: '', started_by: '', ended_at: null, outcome: o.outcome, message: o.message, calls: counts.calls, refused: counts.refused, isolation: o.isolation ? JSON.stringify(o.isolation) : null, trigger: 'manual' });
    this.s.tx(() => {
      this.s.db.run(
        'UPDATE extension_runs SET ended_at = ?, outcome = ?, message = ?, calls = ?, refused = ?, isolation = ? WHERE id = ?',
        this.s.now(), o.outcome, o.message.slice(0, 2000), counts.calls, counts.refused, o.isolation ? JSON.stringify(o.isolation) : null, runId,
      );
      // Lancement lu dans la colonne de l'exécution (M3-N-6) : « manual », « schedule » ou « panel ».
      const column = this.s.db.get<{ trigger: string }>('SELECT trigger FROM extension_runs WHERE id = ?', runId)?.trigger;
      const trigger = column === 'schedule' || column === 'panel' ? column : 'manual';
      const scheduled = trigger === 'schedule';
      const applied = this.s.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM proposals WHERE decision_mode = 'policy' AND decision_operation = ? AND status = 'accepted'", runId)?.n ?? 0;
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: r.id,
        action: o.outcome === 'completed' ? 'extensions.run_completed' : 'extensions.run_failed',
        data: {
          summary: `Exécution ${scheduled ? 'planifiée ' : ''}de l’extension « ${r.name} » ${r.current_version} ${labels[o.outcome]} : ${plural(counts.calls, 'appel accepté', 'appels acceptés')}, ${plural(counts.refused, 'refusé', 'refusés')}${applied ? `, ${plural(applied, 'écriture appliquée', 'écritures appliquées')} sans confirmation` : ''}${o.outcome === 'completed' ? '' : ` — ${o.message}`}`,
          runId,
          outcome: o.outcome,
          trigger,
          appliedWrites: applied,
          calls: counts.calls,
          refused: counts.refused,
        },
      });
    });
    return this.runRecord(this.s.db.get<RunRow>('SELECT * FROM extension_runs WHERE id = ?', runId)!);
  }

  /**
   * Écritures appliquées par politique pendant l'exécution (R-36) : propositions acceptées en mode `policy` dans
   * l'opération de service de l'exécution (`decision_operation` = identifiant de l'exécution) ; origines réseau dont
   * l'accord était en vigueur pendant l'exécution — depuis SEC-G-1 (CH-86), seulement un accord donné (ou retiré) en
   * cours d'exécution : tant qu'il est en vigueur, rien ne peut être appliqué (courtier, motif fermé).
   */
  private appliedWrites(r: RunRow): ExtensionAppliedWrites | null {
    if (this.s.isClosed || !r.started_at) return null;
    const rows = this.s.db.all<{ result_item_id: string; project_id: string; kind: string }>(
      "SELECT result_item_id, project_id, kind FROM proposals WHERE decision_mode = 'policy' AND decision_operation = ? AND status = 'accepted' AND result_item_id IS NOT NULL ORDER BY decided_at, id",
      r.id,
    );
    if (rows.length === 0) return null;
    const end = r.ended_at ?? this.s.now();
    const origins = this.grantRows(r.extension_id)
      // Accords du poste de l'exécution (son nœud enregistré), pas du poste courant (MC10-N-2).
      .filter((g) => g.permission === 'network.hosts' && (g.node ?? null) === (r.node ?? null) && g.granted_at <= end && (g.revoked_at === null || g.revoked_at >= r.started_at))
      .flatMap((g) => (parseGrantHosts(g.hosts) ?? []).map((h) => h.origin));
    const items = new Map<string, ExtensionAppliedWrites['items'][number]>();
    for (const x of rows) {
      const kind = x.kind === 'update' || x.kind === 'transition' ? x.kind : 'create';
      const seen = items.get(x.result_item_id);
      // Genres réunis par objet (LN5-3) : « modifié, état changé ».
      if (seen) {
        if (!seen.kinds.includes(kind)) seen.kinds.push(kind);
      } else items.set(x.result_item_id, { itemId: x.result_item_id, projectId: x.project_id, kind, kinds: [kind] });
    }
    return { count: rows.length, items: [...items.values()], networkOrigins: [...new Set(origins)].sort() };
  }

  private runRecord(r: RunRow): ExtensionRunRecord {
    return {
      id: r.id,
      extensionId: r.extension_id,
      version: r.version,
      startedAt: r.started_at,
      startedBy: r.started_by,
      trigger: r.trigger === 'schedule' || r.trigger === 'panel' ? r.trigger : 'manual',
      endedAt: r.ended_at,
      outcome: r.outcome,
      message: r.message,
      calls: r.calls,
      refused: r.refused,
      isolation: r.isolation ? parseJson<IsolationReport | null>(r.isolation, null) : null,
      appliedWrites: this.appliedWrites(r),
    };
  }

  /**
   * Journal d'activité, vu par le compte de l'appel (décision SEC-2 du propriétaire, chantier `sec-fuites-modules`,
   * correctif A) : toutes les exécutions restent listées (dates, compte, statut, nombres) ; pour une exécution qui a
   * touché un objet ou un projet que ce compte ne lit pas, le message libre, les objets écrits et, pour chacun de ses
   * appels, la cible et le message sont remplacés par une mention neutre, ainsi que le nom d'une capacité inconnue du
   * courtier (texte choisi par l'extension). Lecteur de tout l'espace et mode individuel : journal inchangé. Aucun
   * raccourci « lit tout » : chaque cible est décidée (avec mémoire), même pour le propriétaire (la cible d'espace,
   * accordée par une copie partielle, ne prouve pas qu'un compte lit tout).
   *
   * Invité de réunion (tranche SEC-2e, même méthode que le Journal de l'espace, SEC-2c) : le journal d'activité est un
   * historique ; un objet que le compte ne tient que d'une invitation (réunion, objet produit, pièce jointe : port
   * `meetingGuests.guestsOf` du module des réunions, relu des modules installés) n'y vaut pas lecture — l'exécution qui
   * l'a touché est masquée comme pour un non-lecteur (`reads.ts`, option `invited`). Un invité qui a aussi un vrai droit
   * de lecture la voit comme avant. Les panneaux (`panels`) gardent la décision de `items.get`, invitation comprise.
   */
  activity(id: string, limit = 50): { runs: ExtensionRunRecord[]; calls: ExtensionCallRecord[] } {
    this.requireRow(id);
    const runs = this.s.db.all<RunRow>('SELECT * FROM extension_runs WHERE extension_id = ? ORDER BY started_at DESC, id DESC LIMIT ?', id, limit);
    const calls = runs.length
      ? this.s.db.all<CallRow>(
          `SELECT * FROM extension_calls WHERE run_id IN (${runs.map(() => '?').join(', ')}) ORDER BY at DESC, seq DESC LIMIT 1000`,
          ...runs.map((x) => x.id),
        )
      : [];
    const guests = this.app.modules.find((m) => m.meetingGuests)?.meetingGuests ?? null;
    const accountId = this.s.actor.id;
    const reads = readDecider(this.s, 'extension', guests ? (objectId) => guests.guestsOf(this.s, objectId).includes(accountId) : undefined);
    const records = runs.map((x) => this.runRecord(x));
    const hidden = this.runsTouchingUnread(records, reads);
    return {
      runs: records.map((r) => (hidden.has(r.id) ? { ...r, message: NEUTRAL_RUN_MESSAGE, appliedWrites: r.appliedWrites && { ...r.appliedWrites, items: [] } } : r)),
      calls: calls.map((c) => {
        const r = { runId: c.run_id, seq: c.seq, at: c.at, capability: c.capability, target: c.target, allowed: c.allowed === 1, code: c.code, message: c.message };
        if (!hidden.has(c.run_id)) return r;
        const known = capabilityPermission(c.capability) !== null || c.capability === 'isolation';
        return { ...r, capability: known ? c.capability : NEUTRAL_CALL_CAPABILITY, target: NEUTRAL_CALL_TARGET, message: NEUTRAL_CALL_MESSAGE };
      }),
    };
  }

  /**
   * Exécutions qui ont désigné un projet ou un objet que le compte ne lit pas : TOUTES les cibles de leur journal (pas
   * seulement la page affichée), relues par `callDesignation`, et les objets écrits par politique. Cible inconnue :
   * décidée comme un objet introuvable (`UNKNOWN_TARGET_ID`).
   */
  private runsTouchingUnread(records: ExtensionRunRecord[], reads: ReadDecider): Set<string> {
    const readable = (d: CallDesignation): boolean => {
      switch (d.kind) {
        case 'none':
          return true;
        case 'project':
          return reads.project(d.projectId);
        case 'items':
          return d.typeKeys ? d.typeKeys.every((t) => reads.allOfType(d.projectId, t)) : reads.allItems(d.projectId);
        case 'item':
          return reads.item(d.itemId);
        case 'unknown':
          return reads.item(UNKNOWN_TARGET_ID);
      }
    };
    const hidden = new Set<string>();
    for (const r of records) if (r.appliedWrites?.items.some((x) => !reads.item(x.itemId))) hidden.add(r.id);
    const ids = records.map((r) => r.id);
    for (let i = 0; i < ids.length; i += 400) {
      const batch = ids.slice(i, i + 400);
      const rows = this.s.db.all<{ run_id: string; target: string }>(
        `SELECT DISTINCT run_id, target FROM extension_calls WHERE run_id IN (${batch.map(() => '?').join(', ')})`,
        ...batch,
      );
      for (const row of rows) if (!hidden.has(row.run_id) && !readable(callDesignation(row.target))) hidden.add(row.run_id);
    }
    return hidden;
  }

  /* ------------------------------------------------------------ Création (partage) */

  async create(p: {
    targetPath: string;
    overwrite?: boolean | undefined;
    id: string;
    name: string;
    version: string;
    description?: string | undefined;
    publisher?: string | undefined;
    license?: string | undefined;
    methods: { key: string; version: string }[];
    templates: { templateId: string; anonymize: boolean }[];
  }): Promise<{ path: string; sha256: string; bytes: number; manifest: ExtensionManifest; removed: string[]; replaced: boolean }> {
    const problems = checkNewManifestFields(p);
    if (problems.length > 0) throw new PosError('VALIDATION', problems.join(' '), problems.map((m) => ({ message: m })));
    if (p.methods.length === 0 && p.templates.length === 0) throw new PosError('VALIDATION', 'Choisissez au moins une méthode publiée ou un modèle à partager.');
    // Destination contrôlée par l'aide commune des exports (R-41) : jamais dans le dossier de l'espace (règle commune,
    // revue R3-K-2) ; un fichier existant n'est remplacé que si la personne l'a confirmé (`overwrite`), `CONFLICT` sinon.
    const target = prepareExportTarget(p.targetPath, {
      workspaceDir: this.s.info.directory,
      overwrite: p.overwrite,
      what: 'Le fichier de l’extension',
      example: EXTENSION_PATH_EXAMPLE,
    });

    const tmp = mkdtempSync(join(tmpdir(), 'pos-extension-new-'));
    try {
      const contributions: ExtensionContributionDecl[] = [];
      const payload: { name: string; path: string }[] = [];
      const removed: string[] = [];
      const seen = new Set<string>();
      // 1. Contrôles, sans aucune écriture hors du dossier temporaire : modèles (exportés dans le dossier temporaire puis
      //    inspectés comme à l'installation), méthodes (existence, version publiée), manifeste (identifiants, champs).
      //    Une extension qui serait refusée à l'inspection n'est pas créée (NOUVEAU-R-8, NOUVEAU-R2-3).
      // Refus regroupés par identifiant de modèle (le nom sert à l'affichage) : un modèle compte une fois, quelles que
      // soient ses raisons, et deux modèles de même nom comptent deux fois (NOUVEAU-R3-2, NOUVEAU-R4-2).
      const refusals = new Map<string, { name: string; reasons: string[] }>();
      const refuse = (id: string, name: string, reason: string) => refusals.set(id, { name, reasons: [...(refusals.get(id)?.reasons ?? []), reason] });
      let stripped = 0;
      const planned: PlannedEntry[] = [];
      const usedFiles = new Set<string>();
      for (const [i, t] of p.templates.entries()) {
        if (seen.has(`t:${t.templateId}`)) continue;
        seen.add(`t:${t.templateId}`);
        const detail = await this.app.call('documents.getTemplate', { templateId: t.templateId });
        const chosen =
          detail.versions.find((v) => v.version === detail.publishedVersion) ?? [...detail.versions].sort((a, b) => b.version - a.version)[0];
        if (!chosen) throw new PosError('VALIDATION', `Le modèle « ${detail.name} » n’a aucune version à partager.`);
        // Nom de fichier sûr : règle unique du noyau (`slugify`, CH-12 ; revue du moment C, C-I-1).
        // Nom réservé par Windows évité (« Aux » → `aux_.docx`, revue NOUVEAU-C-2) : l'extension reste installable partout.
        const base = avoidReservedName(slugify(detail.name, 60));
        // Extension réelle du fichier de la version (L-1) : un modèle ODT, OTT ou DOTX garde son format.
        const suffix = (/\.[^./\\]+$/.exec(chosen.fileName)?.[0] ?? '').toLowerCase();
        if (!CONTRIBUTION_FILES.template.suffixes.includes(suffix)) {
          throw new PosError(
            'VALIDATION',
            `Le modèle « ${detail.name} » est au format « ${suffix || 'sans extension'} », non pris en charge dans une extension (formats acceptés : ${CONTRIBUTION_FILES.template.suffixes.join(', ')}).`,
          );
        }
        let file = `templates/${base}${suffix}`;
        for (let n = 2; usedFiles.has(file); n++) file = `templates/${base}-${n}${suffix}`;
        usedFiles.add(file);
        const path = join(tmp, `t${i}${suffix}`);
        const out = await this.app.call('documents.exportTemplateFile', { versionId: chosen.id, targetPath: path, anonymize: t.anonymize });
        const inspected = await this.app.call('documents.inspectFile', { sourcePath: path });
        if (inspected.activeContent.length > 0) refuse(detail.id, detail.name, `contenu actif : ${inspected.activeContent.join(' ; ')}`);
        if (inspected.problems.length > 0) refuse(detail.id, detail.name, `problèmes : ${inspected.problems.join(' ; ')}`);
        if (out.removed.length > 0) stripped++;
        planned.push({ label: `Le modèle « ${detail.name} »`, size: statSync(path).size });
        removed.push(...out.removed.map((r) => `${detail.name} : ${r}`));
        contributions.push({ id: `modele-${i + 1}`, kind: 'template', file, sha256: out.sha256, name: detail.name, description: detail.description });
        payload.push({ name: file, path });
      }
      if (refusals.size > 0) {
        throw new PosError(
          'VALIDATION',
          `Extension non créée : ${refusals.size > 1 ? `${refusals.size} modèles seraient refusés` : '1 modèle serait refusé'} à l’installation (contenu actif ou problèmes). ${refusals.size > 1 ? 'Retirez-les de la sélection ou corrigez-les' : 'Retirez-le de la sélection ou corrigez-le'}.`,
          [...refusals.values()].map(({ name, reasons }) => ({ message: `« ${name} » — ${reasons.join(' ; ')}` })),
        );
      }
      // `v2` (SM-13) : la méthode est au format 2 — l'extension déclare alors les formats 2 ; une extension de méthodes au format 1
      // déclare les formats 1 et reste installable par une installation plus ancienne.
      const methodRecords: { key: string; version: string; name: string; description: string; v2: boolean }[] = [];
      const packLimits: string[] = [];
      for (const m of p.methods) {
        const ref = `${m.key}@${m.version}`;
        if (seen.has(ref)) continue;
        seen.add(ref);
        const record = await this.app.call('methods.get', { key: m.key, version: m.version });
        if (record.status === 'draft') throw new PosError('VALIDATION', `« ${record.name} » ${record.version} est un brouillon : seules les versions publiées se partagent.`);
        methodRecords.push({ key: m.key, version: m.version, name: record.name, description: record.description, v2: record.definition.formatVersion === METHOD_FORMAT_VERSION_MAX });
        // Taille EXACTE du pack, par les fonctions pures du format (celles de `studio.exportPack`, auteur non indiqué) :
        // le pack n'est pas encore exporté (NOUVEAU-R4-1).
        const packBytes = Buffer.byteLength(
          serializePack(buildPack(record.definition, { author: '', exportedAt: this.s.now(), software: { name: this.app.info().name, version: this.s.appVersion } }, checksumOf)),
          'utf8',
        );
        if (packBytes > METHOD_PACK_MAX_BYTES) {
          packLimits.push(`La méthode « ${record.name} » ${record.version} dépasse la taille maximale d’un pack de méthode (${METHOD_PACK_MAX_BYTES / 1024 / 1024} Mo).`);
        }
        // Borne d'export de la définition (SM-04, ARB-I-19), contrôlée ici comme dans `studio.exportPack` : refus avant tout export,
        // rien d'inscrit (NOUVEAU-R4-1), au lieu d'un échec tracé en cours d'export.
        const definitionBytes = jsonByteLength(record.definition);
        if (definitionBytes !== null && definitionBytes > METHOD_WRITE_LIMITS.definitionBytes) {
          packLimits.push(
            `La méthode « ${record.name} » ${record.version} pèse ${(definitionBytes / 1024 / 1024).toFixed(2).replace('.', ',')} Mio : elle est trop volumineuse pour être exportée (1,75 Mio au plus).`,
          );
        }
        planned.push({ label: `La méthode « ${record.name} » ${record.version}`, size: packBytes });
      }
      // Identifiants dérivés, bornés et uniques, dans l'ordre des méthodes (NOUVEAU-R3-1, NOUVEAU-R4-4).
      const methodIds = uniqueContributionIds(methodRecords.map((m) => ({ base: `methode-${m.key}-${m.version}`, digest: sha256(`${m.key}@${m.version}`) })));
      const methodDecl = (m: (typeof methodRecords)[number], sha: string): ExtensionContributionDecl => ({
        id: methodIds[methodRecords.indexOf(m)]!,
        kind: 'method',
        file: `methods/${m.key}-${m.version}.json`,
        sha256: sha,
        name: m.name,
        description: m.description,
      });
      const buildManifest = (methodContributions: ExtensionContributionDecl[]): ExtensionManifest => ({
        format: EXTENSION_FORMAT,
        formatVersion: EXTENSION_FORMAT_VERSION,
        id: p.id,
        name: p.name.trim(),
        version: p.version,
        description: (p.description ?? '').trim(),
        publisher: p.publisher?.trim() || null,
        license: p.license?.trim() || null,
        compatibility: {
          minAppVersion: normalizeAppVersion(this.s.appVersion) ?? '0.0.0',
          formats: {
            ...(methodRecords.length === 0
              ? {}
              : methodRecords.some((m) => m.v2)
                ? { [METHOD_PACK_FORMAT]: METHOD_PACK_FORMAT_VERSION_MAX, [METHOD_FORMAT]: METHOD_FORMAT_VERSION_MAX }
                : { [METHOD_PACK_FORMAT]: METHOD_PACK_FORMAT_VERSION, [METHOD_FORMAT]: METHOD_FORMAT_VERSION }),
          },
        },
        permissions: [],
        contributions: [...methodContributions, ...contributions],
        createdAt: this.s.now(),
      });
      // Manifeste contrôlé AVANT tout export (empreintes des méthodes provisoires, de forme valide).
      const draftManifest = serializeManifest(buildManifest(methodRecords.map((m) => methodDecl(m, '0'.repeat(64)))));
      const precheck = parseManifest(draftManifest).findings.filter((f) => f.severity === 'blocking');
      if (precheck.length > 0) throw new PosError('VALIDATION', precheck.map((f) => f.message).join(' '), precheck.map((f) => ({ message: f.message })));
      // Limites de l'archive, les mêmes qu'à l'inspection, manifeste compté : une extension qui serait refusée n'est pas
      // créée (NOUVEAU-R3-3, NOUVEAU-R4-1).
      planned.push({ label: 'Le manifeste', size: Buffer.byteLength(draftManifest, 'utf8') });
      const limits = [...packLimits, ...checkPlannedEntries(planned)];
      if (limits.length > 0) throw new PosError('VALIDATION', `Extension non créée : ${limits.join(' ')}`, limits.map((message) => ({ message })));

      // 2. Exports et écriture : à partir du premier export, tout échec est tracé (`extensions.create_failed`), car
      //    l'historique des méthodes cite déjà l'archive visée (`forArchive`, NOUVEAU-R-10, NOUVEAU-R2-1).
      // L'archive est construite et contrôlée dans le dossier temporaire du logiciel ; elle n'atteint la destination que
      // complète et dans les limites, par l'écriture atomique commune (temporaire `<destination>.project-os-tmp`, CH-11 :
      // aucun fichier de l'utilisateur voisin de la destination n'est touché).
      const failure = `Extension non créée : le fichier n’a pas pu être écrit à l’emplacement choisi (${target.path}). Rien n’a été créé.`;
      let manifest: ExtensionManifest;
      let written: ExportWritten;
      try {
        const methodContributions: ExtensionContributionDecl[] = [];
        const methodPayload: { name: string; path: string }[] = [];
        for (const [n, m] of methodRecords.entries()) {
          const path = join(tmp, `${n}.json`);
          // Aucun nom de profil dans le fichier partagé : seul l'éditeur choisi par l'utilisateur y figure (C-I-7).
          await this.app.call('studio.exportPack', { key: m.key, version: m.version, path, anonymous: true, forArchive: target.path });
          methodContributions.push(methodDecl(m, sha256(readFileSync(path))));
          methodPayload.push({ name: `methods/${m.key}-${m.version}.json`, path });
        }
        payload.unshift(...methodPayload);
        manifest = buildManifest(methodContributions);
        const check = parseManifest(serializeManifest(manifest)).findings.filter((f) => f.severity === 'blocking');
        if (check.length > 0) throw new PosError('VALIDATION', check.map((f) => f.message).join(' '));
        const archivePath = join(tmp, 'archive.posext');
        const zip = new ZipWriter(archivePath);
        try {
          zip.add(EXTENSION_MANIFEST_FILE, Buffer.from(serializeManifest(manifest), 'utf8'));
          for (const f of payload) zip.add(f.name, readFileSync(f.path));
          zip.finish();
        } finally {
          zip.close();
        }
        // Taille compressée connue seulement maintenant : contrôlée avant que l'archive n'atteigne la destination.
        if (statSync(archivePath).size > EXTENSION_MAX_BYTES) {
          throw new PosError('VALIDATION', `Extension non créée : l’archive dépasse la taille maximale d’une extension (${EXTENSION_MAX_BYTES / 1024 / 1024} Mo une fois compressée). Rien n’a été créé.`);
        }
        // L'archive complète atteint la destination par l'aide commune des exports (R-41) : copie atomique en flux
        // vers un temporaire du même dossier puis publication ; sans remplacement confirmé, un fichier apparu depuis
        // le contrôle n'est jamais remplacé (`CONFLICT`).
        written = await copyExportFile(archivePath, target, failure);
      } catch (e) {
        const err = PosError.is(e) ? e : new PosError('INTERNAL', failure, { message: message(e) });
        this.traceInterruption(
          p.id,
          'extensions.create_failed',
          `Création de l’extension « ${p.name.trim()} » ${p.version} échouée : ${err.message} (aucune archive écrite à ${target.path})`,
          { path: target.path, methods: methodRecords.map((m) => `${m.key}@${m.version}`), detail: PosError.is(e) ? technicalDetail(e) : message(e) },
        );
        throw err;
      }
      contributions.unshift(...manifest.contributions.filter((c) => c.kind === 'method'));
      const checksum = written.sha256;
      this.s.tx(() =>
        this.s.record({
          projectId: null,
          entityKind: EXTENSION_ENTITY,
          entityId: p.id,
          action: 'extensions.created',
          data: {
            summary: `Extension « ${manifest.name} » ${manifest.version} créée pour partage (${plural(p.methods.length, 'méthode', 'méthodes')}, ${plural(p.templates.length, 'modèle', 'modèles')}${stripped ? `, métadonnées identifiantes retirées de ${plural(stripped, 'modèle', 'modèles')}` : ''})`,
            path: written.path,
            checksum,
            // Remplacement d'un fichier existant confirmé par la personne : tracé (R-41).
            ...(written.replaced ? { replaced: true } : {}),
            contributions: contributions.map((c) => ({ id: c.id, kind: c.kind, name: c.name })),
          },
        }),
      );
      return { path: written.path, sha256: checksum, bytes: written.size, manifest, removed, replaced: written.replaced };
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
}

/**
 * Texte de fin sans caractère invisible (RX-6) : saut de ligne remplacé par une espace, puis chaque caractère de la liste
 * unique (`stripInvisibleChars`, CH-12), jugé dans le texte entier, par « ? » (un emoji composé est gardé) ; lot G, CH-246.
 */
function safeRunMessage(text: string): string {
  return stripInvisibleChars(text.replace(/\n/g, ' '), { replacement: '?' });
}

/**
 * Détail technique d'une erreur déjà expliquée à l'utilisateur (ex. cause système d'un échec d'écriture rendue par
 * `writeFileAtomic`), gardé dans la trace de l'échec (revue de la relance 5 de I, NOUVEAU-R5-1).
 */
function technicalDetail(e: PosError): string | null {
  const m = (e.details as { message?: unknown } | undefined)?.message;
  return typeof m === 'string' ? m : null;
}

/** Portée sous une forme canonique (clés ordonnées, champs facultatifs absents) : deux accords identiques se reconnaissent. */
function canonicalScope(scope: AccessScope): AccessScope {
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
