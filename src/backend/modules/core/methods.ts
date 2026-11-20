/**
 * Méthodes stockées dans l'espace : installation des méthodes fournies, brouillons,
 * publication versionnée et immuable (UC-04, UC-13 ; invariant « publication sans modification
 * silencieuse des projets existants »).
 */
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withAnalysesTabOnCopy } from '../../../core/analyses/config';
import { PosError, type Issue } from '../../../core/contracts/errors';
import type { ArchivedDraft, MethodVersionRecord, MethodVersionSummary } from '../../../core/contracts/entities';
import {
  METHOD_FORMAT,
  METHOD_FORMAT_VERSION,
  METHOD_KEY_PATTERN,
  SEMVER_PATTERN,
  STARTER_MODULE_ID,
  type MethodDefinition,
  type MethodOrigin,
  type MethodStatus,
} from '../../../core/contracts/method';
import { assertGuardedJson } from '../../../core/domain/input-guard';
import { newId, UUID_PATTERN } from '../../../core/domain/ids';
import { interpretMethod, minimalForm, readDraft, storedFormatRefusal, UNKNOWN_FORMAT_SENTENCE, type MethodModel } from '../../../core/domain/method-reader';
import { draftReservedKeyIssues, methodBoundIssues, validateMethodDefinition, validateMethodDraft } from '../../../core/domain/method-validation';
import { bumpMinor, compareSemver, maxSemver } from '../../../core/domain/semver';
import { slugify } from '../../../core/domain/text';
import { BUILTIN_METHODS } from '../../../core/methods/builtin';
import { copyName, isLibraryKey, libraryEntry, matchesLibrary } from '../../../core/studio/library';
import { isBarringMilestonePath } from '../../../core/studio/issue-text';
import { simulateMethod } from '../../../core/studio/simulation';
import { starterPublicationIssues } from '../../../core/studio/starter-items';
import { ARCHIVED_NAME_TAKEN, restoreTarget, RESTORE_OTHER_METHOD, RESTORE_VERSION_CHANGED } from '../../../core/studio/versions';
import { CONTENT_MAX_BYTES } from '../../../core/sync';
import { checksumOf, sha256 } from '../../util/hash';
import { POINT_SPACE_KEY, resolveDocumentPath } from '../../workspace/integrity';
import { logTech } from '../../app/tech-log';
import type { WorkspaceSession } from '../../workspace/session';
import { notFound } from './errors';

interface MethodRow {
  method_key: string;
  version: string;
  status: MethodStatus;
  origin: MethodOrigin;
  name: string;
  description: string;
  definition: string;
  checksum: string;
  created_at: string;
  created_by: string;
  published_at: string | null;
  published_by?: string | null;
  deprecated_at: string | null;
  deprecated_by: string | null;
  deprecation_reason: string | null;
  /** Filiation (core.0011, stu-T4) : parent direct de la clé. */
  derived_from_key: string | null;
  /** core.0014 (SM-11) : absents d'une ligne lue dans un espace qui n'a pas encore cette migration. */
  derived_from_version?: string | null;
  release_note?: string | null;
  applies_to?: string | null;
  method_uid?: string | null;
  project_count: number;
}

interface ArchiveRow {
  id: string;
  method_key: string;
  version: string;
  origin: MethodOrigin;
  name: string;
  description: string;
  definition: string;
  checksum: string;
  created_at: string;
  created_by: string;
  derived_from_key: string | null;
  derived_from_version: string | null;
  method_uid: string | null;
  applies_to: string | null;
  archived_at: string;
  archived_by: string;
  reason: string | null;
}

/** `trash` : « Utilisée par » ne compte jamais la corbeille (SM-07) ; filtre absent seulement d'un espace dont `projects` n'a pas encore `deleted_at`. */
const selectMethods = (trash: boolean) =>
  `SELECT m.*, (SELECT COUNT(*) FROM projects p WHERE p.method_key = m.method_key AND p.method_version = m.version${trash ? ' AND p.deleted_at IS NULL' : ''}) AS project_count
  FROM method_versions m`;

export function emptyDefinition(key: string, version: string, name: string): MethodDefinition {
  return {
    format: METHOD_FORMAT,
    formatVersion: METHOD_FORMAT_VERSION,
    key,
    version,
    name,
    description: '',
    projectFields: [],
    objectTypes: [],
    workflows: [],
    phases: [],
    views: [],
  };
}

/** Clé et version d'une entrée, pour une ligne du journal technique : seulement si ce sont deux textes (le journal contrôle leur forme). */
function refOf(key: unknown, version: unknown): string | undefined {
  return typeof key === 'string' && typeof version === 'string' ? `${key}@${version}` : undefined;
}

export class MethodService {
  private readonly cache = new Map<string, MethodDefinition>();
  /** Versions enregistrées déjà signalées au journal technique (format inconnu, empreinte invalide) : une ligne par version et par ouverture de l'espace. */
  private readonly reported = new Set<string>();

  constructor(private readonly s: WorkspaceSession) {}

  private trashColumn: boolean | undefined;
  private select(): string {
    this.trashColumn ??= this.s.db.all<{ name: string }>("SELECT name FROM pragma_table_info('projects')").some((c) => c.name === 'deleted_at');
    return selectMethods(this.trashColumn);
  }

  private summary(row: MethodRow): MethodVersionSummary {
    return {
      key: row.method_key,
      version: row.version,
      name: row.name,
      description: row.description,
      status: row.status,
      origin: row.origin,
      createdAt: row.created_at,
      publishedAt: row.published_at,
      projectCount: Number(row.project_count),
      deprecation:
        row.status === 'deprecated' ? { at: row.deprecated_at ?? '', by: row.deprecated_by ?? '', reason: row.deprecation_reason ?? '' } : null,
      ...(row.derived_from_key ? { derivedFromKey: row.derived_from_key } : {}),
      ...(row.derived_from_version ? { derivedFromVersion: row.derived_from_version } : {}),
      createdBy: row.created_by,
      ...(row.published_by ? { publishedBy: row.published_by } : {}),
      ...(row.release_note ? { releaseNote: row.release_note } : {}),
      ...(row.applies_to ? { appliesTo: row.applies_to } : {}),
      ...(row.method_uid ? { methodUid: row.method_uid } : {}),
    };
  }

  /**
   * Parents d'une clé, du parent direct à l'ancêtre le plus lointain (filiation par copies successives, stu-T4). Bornée et
   * protégée des cycles (une filiation n'en forme pas, mais une base altérée ne doit pas boucler).
   */
  ancestorsOf(key: string): string[] {
    const out: string[] = [];
    let current: string | null = key;
    for (let i = 0; current && i < 64; i++) {
      const parent: { derived_from_key: string | null } | undefined = this.s.db.get<{ derived_from_key: string | null }>(
        'SELECT derived_from_key FROM method_versions WHERE method_key = ? AND derived_from_key IS NOT NULL LIMIT 1',
        current,
      );
      current = parent?.derived_from_key ?? null;
      if (!current || out.includes(current) || current === key) break;
      out.push(current);
    }
    return out;
  }

  private row(key: string, version: string): MethodRow {
    const row = this.s.db.get<MethodRow>(`${this.select()} WHERE m.method_key = ? AND m.version = ?`, key, version);
    if (!row) throw notFound('Méthode', `${key}@${version}`);
    return row;
  }

  private record(row: MethodRow): MethodVersionRecord {
    return { ...this.summary(row), definition: this.parseDefinition(row), checksum: row.checksum };
  }

  private parseDefinition(row: MethodRow): MethodDefinition {
    const cacheKey = `${row.method_key}@${row.version}`;
    if (row.status !== 'draft') {
      const cached = this.cache.get(cacheKey);
      if (cached) return cached;
    }
    const def = JSON.parse(row.definition) as MethodDefinition;
    if (row.status !== 'draft' && checksumOf(def) !== row.checksum) {
      this.reportOnce('METHOD_ALTERED', cacheKey);
      throw new PosError('WORKSPACE_INVALID', `La méthode ${cacheKey} a été altérée (empreinte invalide).`, { method: cacheKey });
    }
    // Lecteur (SM-13) : une version enregistrée d'un format plus récent que celui que ce poste lit est refusée par la phrase unique.
    // Seul le numéro de format est contrôlé : la structure d'une version enregistrée n'est jamais rejugée à la lecture.
    const refusal = storedFormatRefusal(def);
    if (refusal !== null) {
      this.reportOnce('METHOD_FORMAT_UNKNOWN', cacheKey);
      throw new PosError('VALIDATION', refusal);
    }
    if (row.status !== 'draft') this.cache.set(cacheKey, def);
    return def;
  }

  /** Erreur de chargement d'une version enregistrée : une ligne au journal technique du poste (code, clé et version ; aucun texte). */
  private reportOnce(code: 'METHOD_FORMAT_UNKNOWN' | 'METHOD_ALTERED', ref: string): void {
    if (this.reported.has(`${code} ${ref}`)) return;
    this.reported.add(`${code} ${ref}`);
    logTech({ code, ref });
  }

  /**
   * Refus d'une définition d'un format inconnu de ce poste (SM-13) : la phrase unique, seule, et une ligne au journal technique
   * (code, méthode d'API, clé et version si elles en ont la forme) — jamais au rejeu, jamais une valeur de la définition.
   */
  private unknownFormat(method: string, ref: string | undefined): PosError {
    if (!this.s.callInfo().replayed) logTech({ code: 'METHOD_FORMAT_UNKNOWN', method, ...(ref ? { ref } : {}) });
    return new PosError('VALIDATION', UNKNOWN_FORMAT_SENTENCE);
  }

  /** Lecture de structure d'un brouillon (garde déjà passée) : la définition rendue a la plus ancienne forme qui suffit. */
  private draftStructure(input: unknown, method: string, ref: string | undefined): MethodDefinition {
    const read = readDraft(input);
    if (read.ok) return read.definition;
    if (read.unknownFormat) throw this.unknownFormat(method, ref);
    throw new PosError('VALIDATION', 'La définition de méthode est mal formée.', read.issues);
  }

  /** Installe les méthodes fournies absentes. Une version déjà présente n'est jamais remplacée. */
  installBuiltins(defs: readonly MethodDefinition[] = BUILTIN_METHODS): string[] {
    const installed: string[] = [];
    this.s.tx(() => {
      for (const def of defs) {
        const v = validateMethodDefinition(def);
        if (!v.ok) throw new Error(`Méthode fournie invalide ${def.key}@${def.version} : ${v.issues.map((i) => i.message).join(' ')}`);
        const exists = this.s.db.get('SELECT 1 FROM method_versions WHERE method_key = ? AND version = ?', def.key, def.version);
        if (exists) continue;
        const now = this.s.now();
        this.s.db.run(
          `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
           VALUES (?, ?, 'published', 'builtin', ?, ?, ?, ?, ?, 'Project OS', ?, 'Project OS')`,
          def.key,
          def.version,
          def.name,
          def.description,
          JSON.stringify(def),
          checksumOf(def),
          now,
          now,
        );
        this.s.record({ projectId: null, entityKind: 'method', entityId: `${def.key}@${def.version}`, action: 'installed', data: { origin: 'builtin' } });
        installed.push(`${def.key}@${def.version}`);
      }
    });
    return installed;
  }

  list(opts: { includeDrafts?: boolean } = {}): MethodVersionSummary[] {
    const rows = this.s.db.all<MethodRow>(`${this.select()} WHERE ? = 1 OR m.status <> 'draft'`, opts.includeDrafts ? 1 : 0);
    return rows
      .map((r) => this.summary(r))
      .sort((a, b) => (a.key === b.key ? compareSemver(b.version, a.version) : a.name.localeCompare(b.name, 'fr')));
  }

  get(key: string, version: string): MethodVersionRecord {
    return this.record(this.row(key, version));
  }

  definition(key: string, version: string): MethodDefinition {
    return this.parseDefinition(this.row(key, version));
  }

  /**
   * Modèle interprété d'une version (SM-13, ARB-R-06) : réservé au moteur — chaque notion du format 2 y a sa valeur par défaut.
   * Jamais rendu par l'API, ni copié, ni exporté (ceux-là servent la définition stockée). En cache avec la définition d'une
   * version non brouillon : deux lectures rendent le même modèle.
   */
  model(key: string, version: string): MethodModel {
    return interpretMethod(this.definition(key, version));
  }

  /** Dernière version en vigueur (publiée et non dépréciée) : version par défaut d'un nouveau projet. */
  latestPublished(key: string): string | null {
    const rows = this.s.db.all<{ version: string }>(
      `SELECT version FROM method_versions WHERE method_key = ? AND status = 'published'`,
      key,
    );
    return maxSemver(rows.map((r) => r.version));
  }

  /** Dernière version diffusée, dépréciée ou non : une nouvelle version doit lui être supérieure. */
  private latestReleased(key: string): string | null {
    const rows = this.s.db.all<{ version: string }>(`SELECT version FROM method_versions WHERE method_key = ? AND status <> 'draft'`, key);
    return maxSemver(rows.map((r) => r.version));
  }

  validate(definition: unknown): Issue[] {
    assertGuardedJson(definition);
    // Juge d'un brouillon (SM-13) : l'écran n'a pas à connaître le numéro de format. Aucune ligne au journal technique ici.
    const v = validateMethodDraft(definition);
    return v.ok && v.definition ? this.moduleBlockIssues(v.definition) : v.issues;
  }

  /**
   * Problèmes des blocs `modules.<id>` selon les modules installés (EC-15). Un bloc d'un module absent de cette
   * installation n'est pas contrôlé (méthode venue d'une installation plus riche) : il est conservé tel quel.
   * Éléments de départ (`modules.starter`, contrat stu-C1, tranche stu-T7-b) : contrôlés par le noyau lui-même, propriétés et
   * éléments d'une version plus récente ignorés (`starterPublicationIssues`) ; à la publication, jamais au rejeu (`publish`).
   */
  moduleBlockIssues(def: MethodDefinition): Issue[] {
    const issues: Issue[] = starterPublicationIssues(def);
    for (const [id, block] of Object.entries(def.modules ?? {})) {
      if (id === STARTER_MODULE_ID) continue; // contrôlé ci-dessus ; aucun module ne porte cet identifiant (garde de stu-C1)
      const validate = this.s.methodBlockValidators.get(id);
      if (!validate) continue;
      for (const issue of validate(block, def)) {
        const prefix = `modules.${id}`;
        const path = issue.path === undefined ? prefix : issue.path.startsWith(prefix) ? issue.path : `${prefix}.${issue.path}`;
        issues.push({ ...issue, path });
      }
    }
    return issues;
  }

  /**
   * Barre unique « zéro bloquant » (SM-04, UC-13) de la publication et de l'import d'un fichier de méthode ou de la bibliothèque :
   * blocs de modules invalides (y compris les éléments de départ), prérequis de jalon jamais remplissable (P3), contrôle « erreur »
   * jamais satisfait. La structure (`validateMethodDefinition`) est contrôlée avant. Réservée à l'écriture : une version déjà
   * enregistrée reste lisible, et le relais du fichier du projet ne s'y heurte jamais (D-139 Q-RELAIS : `relayIssues`).
   */
  barIssues(def: MethodDefinition): Issue[] {
    const issues: Issue[] = [...this.moduleBlockIssues(def)];
    for (const f of simulateMethod(def).findings) {
      const isMilestone = f.rule === 'impossible_condition' && isBarringMilestonePath(f.path ?? '', def);
      const rule = f.rule === 'impossible_rule' ? /^objectTypes\[(\d+)\]\.rules\[(\d+)\]$/.exec(f.path ?? '') : null;
      const isErrorRule = !!rule && def.objectTypes[Number(rule[1])]?.rules?.[Number(rule[2])]?.severity === 'error';
      if (isMilestone || isErrorRule) issues.push({ path: f.path ?? '', message: f.message });
    }
    return issues;
  }

  /** Problèmes bloquants qu'une méthode reçue dans un fichier du projet porte et qui y sont tolérés (relais, D-139 Q-RELAIS). */
  relayIssues(def: MethodDefinition): Issue[] {
    return [...methodBoundIssues(def), ...this.barIssues(def)];
  }

  /** Refus d'écriture : garde déjà passée ; bornes et clés réservées (jamais au rejeu), puis barre quand elle est demandée. */
  private assertWritable(def: MethodDefinition, opts: { bar: boolean; draft?: boolean }): void {
    if (this.s.callInfo().replayed) return;
    const issues = [...(opts.draft ? draftReservedKeyIssues(def) : []), ...methodBoundIssues(def), ...(opts.bar ? this.barIssues(def) : [])];
    if (issues.length) throw new PosError('VALIDATION', issues[0]!.message, issues);
  }

  /** Clé portée par une version ou, à défaut, par un brouillon archivé : une clé archivée reste réservée à la création locale. */
  private keyTaken(key: string): boolean {
    return !!this.s.db.get('SELECT 1 FROM method_versions WHERE method_key = ?', key) || this.keyArchived(key);
  }

  private keyArchived(key: string): boolean {
    return !!this.s.db.get('SELECT 1 FROM method_draft_archive WHERE method_key = ?', key);
  }

  private uniqueKey(base: string): string {
    let key = base;
    for (let i = 2; this.keyTaken(key); i++) key = `${base}_${i}`;
    return key;
  }

  /** Identité d'une clé : celle de ses versions, à défaut celle de ses brouillons archivés ; nulle si la clé n'en a pas. */
  private uidOfKey(key: string): string | null {
    return (
      this.s.db.get<{ method_uid: string }>('SELECT method_uid FROM method_versions WHERE method_key = ? AND method_uid IS NOT NULL LIMIT 1', key)?.method_uid ??
      this.s.db.get<{ method_uid: string }>('SELECT method_uid FROM method_draft_archive WHERE method_key = ? AND method_uid IS NOT NULL LIMIT 1', key)?.method_uid ??
      null
    );
  }

  /** Une autre clé porte-t-elle déjà cette identité (versions ou archives) ? */
  private uidCarriedElsewhere(uid: string, key: string): boolean {
    return (
      !!this.s.db.get('SELECT 1 FROM method_versions WHERE method_uid = ? AND method_key <> ?', uid, key) ||
      !!this.s.db.get('SELECT 1 FROM method_draft_archive WHERE method_uid = ? AND method_key <> ?', uid, key)
    );
  }

  private versionsOfKey(key: string): { all: string[]; released: string[] } {
    const rows = this.s.db.all<{ version: string; status: string }>('SELECT version, status FROM method_versions WHERE method_key = ?', key);
    return { all: rows.map((r) => r.version), released: rows.filter((r) => r.status !== 'draft').map((r) => r.version) };
  }

  createDraft(params: {
    from?: { key: string; version: string };
    key?: string;
    version?: string;
    name?: string;
    definition?: unknown;
    appliesTo?: string;
    methodUid?: string;
  }): MethodVersionRecord {
    return this.s.tx(() => {
      const call = this.s.callInfo();
      const replayed = call.replayed;
      // SM-11 : l'identité est tirée par le service et portée par l'opération (voir plus bas) ; un appel local ne la fournit jamais.
      if (params.methodUid !== undefined && !replayed) throw new PosError('VALIDATION', 'L’identité d’une méthode ne se fournit pas : elle est attribuée à la création.');
      let key: string;
      let version: string;
      let definition: MethodDefinition;
      const source = params.from ? this.get(params.from.key, params.from.version) : null;

      if (params.key !== undefined) {
        if (!METHOD_KEY_PATTERN.test(params.key)) throw new PosError('VALIDATION', 'Nom court de méthode invalide.', [{ path: 'key', message: 'Nom court invalide.' }]);
        if (params.key.startsWith('builtin.')) throw new PosError('VALIDATION', 'Le préfixe « builtin. » est réservé aux méthodes fournies.');
        // Réservation contrôlée à l'appel local seulement : un rejeu reçu d'un poste plus ancien est appliqué tel quel.
        if (isLibraryKey(params.key) && !replayed) throw new PosError('VALIDATION', 'Le préfixe « pret. » est réservé aux méthodes prêtes à l’emploi.');
      }
      if (params.version !== undefined && !SEMVER_PATTERN.test(params.version)) {
        throw new PosError('VALIDATION', 'Version attendue au format MAJEUR.MINEUR.CORRECTIF.');
      }

      // Définition initiale (SM-11, ARB-I-06 (4)) : même garde que `updateDraft`, clé, version et nom imposés par l'appel.
      let initial: MethodDefinition | null = null;
      if (params.definition !== undefined) {
        assertGuardedJson(params.definition);
        initial = this.draftStructure(params.definition, 'methods.createDraft', refOf(params.key, params.version));
      }

      // Une méthode fournie ou prête à l'emploi se copie (nouvelle clé) ; seule une méthode de l'espace reçoit une nouvelle version.
      const newVersionOfKey = !!source && (params.key === undefined || params.key === source.key) && !source.key.startsWith('builtin.') && !isLibraryKey(source.key);
      let name: string;
      if (newVersionOfKey) {
        // Nouvelle version d'une méthode de l'utilisateur.
        key = source!.key;
        const versions = this.s.db.all<{ version: string }>('SELECT version FROM method_versions WHERE method_key = ?', key).map((r) => r.version);
        version = params.version ?? bumpMinor(maxSemver(versions) ?? source!.version);
        name = params.name ?? initial?.name ?? source!.definition.name;
        definition = { ...structuredClone(initial ?? source!.definition), key, version, name };
      } else {
        name = params.name ?? initial?.name ?? (source ? copyName(source.name) : 'Nouvelle méthode');
        key = params.key ?? this.uniqueKey(`user.${slugify(name)}`);
        if (params.key !== undefined && this.s.db.get('SELECT 1 FROM method_versions WHERE method_key = ?', key)) {
          throw new PosError('CONFLICT', `Une méthode utilise déjà le nom court ${key}.`);
        }
        // Clé gardée par un brouillon archivé : réservée à la création locale (sinon une restauration mêlerait deux méthodes).
        if (params.key !== undefined && !replayed && this.keyArchived(key)) throw new PosError('CONFLICT', ARCHIVED_NAME_TAKEN);
        version = params.version ?? '1.0.0';
        definition = initial
          ? { ...structuredClone(initial), key, version, name }
          : source
            ? // Copie d'une méthode complète de la bibliothèque : elle garde l'onglet « Analyses » (BAO-22, relance R-1, demande D1).
              withAnalysesTabOnCopy({ ...structuredClone(source.definition), key, version, name }, source.key)
            : emptyDefinition(key, version, name);
      }
      // La plus ancienne forme qui suffit (SM-13, ARB-R-01), quelle que soit l'origine de la définition construite. Un document reçu
      // l'a déjà (lecture de structure) ; une copie ou une nouvelle version reprend une définition stockée, jamais rejugée : la mise
      // en forme s'y applique directement, et une source d'une forme inattendue donne un refus, jamais une erreur interne.
      if (!initial && source) {
        definition = minimalForm(definition);
        try {
          this.assertWritable(definition, { bar: false, draft: true });
        } catch (e) {
          if (PosError.is(e)) throw e;
          throw new PosError('VALIDATION', 'Cette version ne peut pas être reprise en brouillon : sa définition n’a pas la forme attendue.');
        }
      } else {
        this.assertWritable(definition, { bar: false, draft: true });
      }

      if (this.s.db.get('SELECT 1 FROM method_versions WHERE method_key = ? AND version = ?', key, version)) {
        throw new PosError('CONFLICT', `La version ${version} de la méthode ${key} existe déjà.`);
      }

      // Identité (SM-11, ARB-R-01) : une nouvelle version reprend l'identité de sa clé (nulle si elle n'en a pas) ; une méthode
      // neuve (vide, copiée, assistant) en reçoit une. Au rejeu, la valeur portée par l'opération est contrôlée, jamais retirée de nouveau.
      let uid: string | null;
      if (newVersionOfKey) {
        uid = this.uidOfKey(key);
        if (replayed && (params.methodUid ?? null) !== uid) {
          throw new PosError('CONFLICT', 'Cette création ne correspond pas à l’identité de la méthode sur ce poste : rien n’a été appliqué.');
        }
      } else if (replayed) {
        uid = params.methodUid ?? null;
        if (uid !== null && this.uidCarriedElsewhere(uid, key)) {
          throw new PosError('CONFLICT', 'Cette création ne correspond pas à l’identité de la méthode sur ce poste : rien n’a été appliqué.');
        }
      } else {
        uid = newId();
      }
      // Appel de premier niveau : l'identité tirée ici est portée par l'opération journalisée (rien d'autre n'est ajouté),
      // pour que chaque poste retrouve la même au rejeu (entrée `methods.createDraft` de `JOURNAL_ADDABLE_KEYS`, D-173).
      if (!replayed && uid !== null && call.operationId !== null && call.depth === 0 && call.method === 'methods.createDraft') {
        const { methodUid: _ignored, ...rest } = params;
        void _ignored;
        this.s.journalUnder('methods.createDraft', { ...rest, methodUid: uid });
      }

      // Filiation (stu-T4) : une copie a pour parent la clé copiée (et la version copiée) ; une nouvelle version garde le parent de sa clé.
      let derivedFrom: string | null;
      let derivedVersion: string | null;
      if (source && source.key !== key) {
        derivedFrom = source.key;
        derivedVersion = source.version;
      } else {
        const known = this.s.db.get<{ derived_from_key: string | null; derived_from_version: string | null }>(
          'SELECT derived_from_key, derived_from_version FROM method_versions WHERE method_key = ? AND derived_from_key IS NOT NULL LIMIT 1',
          key,
        );
        derivedFrom = known?.derived_from_key ?? null;
        derivedVersion = known?.derived_from_version ?? null;
      }
      const appliesTo = (params.appliesTo ?? source?.appliesTo ?? '').trim() || null;
      const now = this.s.now();
      this.s.db.run(
        `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, derived_from_key, derived_from_version, method_uid, applies_to)
         VALUES (?, ?, 'draft', 'user', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        key,
        version,
        definition.name,
        definition.description,
        JSON.stringify(definition),
        checksumOf(definition),
        now,
        this.s.actor.name,
        derivedFrom,
        derivedVersion,
        uid,
        appliesTo,
      );
      this.s.record({
        projectId: null,
        entityKind: 'method',
        entityId: `${key}@${version}`,
        action: 'draft_created',
        data: { from: params.from ?? null },
      });
      return this.get(key, version);
    });
  }

  updateDraft(key: string, version: string, input: unknown, baseChecksum?: string): MethodVersionRecord {
    return this.s.tx(() => {
      const row = this.row(key, version);
      if (row.status !== 'draft') throw new PosError('IMMUTABLE', 'Une version publiée ne peut plus être modifiée : créez une nouvelle version.');
      assertGuardedJson(input);
      const definition: MethodDefinition = { ...this.draftStructure(input, 'methods.updateDraft', `${key}@${version}`), key, version };
      this.assertWritable(definition, { bar: false, draft: true });
      const checksum = checksumOf(definition);
      if (checksum === row.checksum) return this.record(row);
      // stu-T5a : brouillon modifié depuis sa lecture (autre fenêtre, autre personne sur ce poste, réception) : jamais écrasé
      // en silence. Au rejeu, le contrôle est levé : la dernière écriture reste appliquée (conflit entre PC : STU-5 c, SD).
      if (baseChecksum !== undefined && baseChecksum !== row.checksum && !this.s.callInfo().replayed) {
        // Seule l'empreinte actuelle est rendue : le contenu se relit par `methods.get`, soumis au droit de lecture (relecture F5).
        throw new PosError('CONFLICT', 'Ce brouillon a été modifié depuis que vous l’avez ouvert : choisissez quelle version garder.', {
          currentChecksum: row.checksum,
        });
      }
      this.s.db.run(
        'UPDATE method_versions SET name = ?, description = ?, definition = ?, checksum = ? WHERE method_key = ? AND version = ?',
        definition.name,
        definition.description,
        JSON.stringify(definition),
        checksum,
        key,
        version,
      );
      this.s.record({ projectId: null, entityKind: 'method', entityId: `${key}@${version}`, action: 'draft_updated', data: { checksum } });
      return this.get(key, version);
    });
  }

  private archiveView(row: ArchiveRow): ArchivedDraft {
    const { all, released } = this.versionsOfKey(row.method_key);
    return {
      id: row.id,
      key: row.method_key,
      version: row.version,
      name: row.name,
      createdBy: row.created_by,
      archivedAt: row.archived_at,
      archivedBy: row.archived_by,
      reason: row.reason,
      restoreAs: restoreTarget(row.version, all, released).version,
    };
  }

  /** Brouillons archivés d'une clé ou de toutes, avec la version de restauration calculée maintenant. */
  archivedDrafts(key?: string): ArchivedDraft[] {
    const rows = key
      ? this.s.db.all<ArchiveRow>('SELECT * FROM method_draft_archive WHERE method_key = ? ORDER BY archived_at, id', key)
      : this.s.db.all<ArchiveRow>('SELECT * FROM method_draft_archive ORDER BY method_key, archived_at, id');
    return rows.map((r) => this.archiveView(r));
  }

  /** Déplace un brouillon vers l'archive (une transaction : copie puis retrait, jamais d'effacement sec). */
  private moveToArchive(row: MethodRow, id: string, reason: string | null): ArchivedDraft {
    this.s.db.run(
      `INSERT INTO method_draft_archive (id, method_key, version, origin, name, description, definition, checksum, created_at, created_by, derived_from_key, derived_from_version, method_uid, applies_to, archived_at, archived_by, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      row.method_key,
      row.version,
      row.origin,
      row.name,
      row.description,
      row.definition,
      row.checksum,
      row.created_at,
      row.created_by,
      row.derived_from_key,
      row.derived_from_version ?? null,
      row.method_uid ?? null,
      row.applies_to ?? null,
      this.s.now(),
      this.s.actor.name,
      reason,
    );
    this.s.db.run('DELETE FROM method_versions WHERE method_key = ? AND version = ?', row.method_key, row.version);
    this.s.record({
      projectId: null,
      entityKind: 'method',
      entityId: `${row.method_key}@${row.version}`,
      action: 'draft_archived',
      data: { archiveId: id, reason, summary: `Brouillon ${row.version} de « ${row.name} » archivé` },
    });
    return this.archiveView(this.s.db.get<ArchiveRow>('SELECT * FROM method_draft_archive WHERE id = ?', id)!);
  }

  /**
   * Archive un brouillon (SM-11, ARB-I-06). L'empreinte passée est celle que l'écran a lue : différente, rien n'est archivé
   * (à l'appel local comme au rejeu : une archive est figée, une divergence ne s'efface pas).
   */
  archiveDraft(key: string, version: string, checksum: string, reason?: string, methodUid?: string): ArchivedDraft {
    return this.s.tx(() => {
      const row = this.row(key, version);
      if (row.status !== 'draft') throw new PosError('IMMUTABLE', 'Seul un brouillon peut être archivé.');
      if (checksum !== row.checksum) {
        throw new PosError(
          'CONFLICT',
          'Ce brouillon a été modifié depuis que vous l’avez ouvert : rouvrez-le avant de l’archiver.',
          this.s.callInfo().replayed ? undefined : { currentChecksum: row.checksum },
        );
      }
      // Identité lue par l'écran avec l'empreinte : une autre identité sous la même clé@version (même contenu, autre brouillon) n'est jamais archivée.
      if (methodUid !== undefined && methodUid !== row.method_uid) {
        throw new PosError('CONFLICT', 'Ce brouillon n’est pas celui que vous avez ouvert : rien n’a été archivé.');
      }
      const id = this.s.newEntityId();
      if (this.s.db.get('SELECT 1 FROM method_draft_archive WHERE id = ?', id)) {
        throw new PosError('CONFLICT', 'Cet archivage ne peut pas être appliqué ici : rien n’a été modifié.');
      }
      return this.moveToArchive(row, id, reason?.trim() || null);
    });
  }

  /**
   * Ancien appel (forme inchangée, ARB-I-06 (4)) : ARCHIVE le brouillon, sous l'identifiant de l'opération (le même à l'origine,
   * au point et sur chaque poste qui rejoue). Archive de cet identifiant déjà présente (réalignement) : rien à faire.
   */
  deleteDraft(key: string, version: string): null {
    return this.s.tx(() => {
      const id = this.s.callInfo().operationId ?? newId();
      // Rejeu : l'archive porte l'identifiant de l'opération, et `restoreDraft` n'accepte que la forme d'un identifiant de
      // l'application (constat 7) ; un identifiant d'une autre forme rendrait l'archive non restaurable : refus en entier.
      if (this.s.callInfo().replayed && !UUID_PATTERN.test(id)) {
        throw new PosError('VALIDATION', 'Identifiant reçu invalide : rien n’a été appliqué.');
      }
      if (this.s.db.get('SELECT 1 FROM method_draft_archive WHERE id = ?', id)) return null;
      const row = this.row(key, version);
      if (row.status !== 'draft') throw new PosError('IMMUTABLE', 'Seul un brouillon peut être archivé.');
      this.moveToArchive(row, id, null);
      return null;
    });
  }

  /**
   * Restaure un brouillon archivé à la version annoncée (SM-11). À l'appel local, la version doit être celle que le calcul
   * donne maintenant ; au rejeu, elle doit être libre et supérieure à la dernière version diffusée ici. Définition inchangée
   * hors `version` : même empreinte quand la version est gardée.
   */
  restoreDraft(id: string, version: string): MethodVersionRecord {
    return this.s.tx(() => {
      const archived = this.s.db.get<ArchiveRow>('SELECT * FROM method_draft_archive WHERE id = ?', id);
      if (!archived) {
        // Rejeu d'une restauration dont l'effet est déjà là (copie réalignée sur le point : archive retirée, brouillon présent, ligne
        // « restored » au Journal) : rien à écrire, le brouillon restauré est rendu (constat 8). Sans cette ligne, l'archive absente reste une erreur.
        // Seulement à la même version : une autre restauration du même brouillon archivé, à une autre version, est refusée (R8).
        if (this.s.callInfo().replayed) {
          const done = this.s.db.get<{ entity_id: string }>(
            `SELECT entity_id FROM events WHERE entity_kind = 'method' AND action = 'restored' AND json_extract(data, '$.archiveId') = ? ORDER BY seq DESC LIMIT 1`,
            id,
          );
          const at = done ? done.entity_id.lastIndexOf('@') : -1;
          if (done && at > 0 && done.entity_id.slice(at + 1) === version && this.s.db.get('SELECT 1 FROM method_versions WHERE method_key = ? AND version = ?', done.entity_id.slice(0, at), done.entity_id.slice(at + 1))) {
            return this.get(done.entity_id.slice(0, at), done.entity_id.slice(at + 1));
          }
        }
        throw new PosError('NOT_FOUND', 'Brouillon archivé introuvable.');
      }
      // Identité : la clé porte-t-elle déjà, dans ses versions, une autre méthode que celle de l'archive (création rejouée sous une clé
      // gardée, constats 1, 6, 10) ? Alors rien n'est restauré, à l'appel local comme au rejeu ; l'archive reste conservée.
      if (archived.method_uid !== null) {
        const carried = this.s.db.get<{ method_uid: string }>(
          'SELECT method_uid FROM method_versions WHERE method_key = ? AND method_uid IS NOT NULL AND method_uid <> ? LIMIT 1',
          archived.method_key,
          archived.method_uid,
        );
        if (carried) throw new PosError('CONFLICT', RESTORE_OTHER_METHOD);
      }
      const { all, released } = this.versionsOfKey(archived.method_key);
      if (this.s.callInfo().replayed) {
        const latest = maxSemver(released);
        if (all.includes(version) || (latest !== null && compareSemver(version, latest) <= 0)) {
          throw new PosError('CONFLICT', 'Cette restauration ne peut pas être appliquée ici : la version est déjà prise ou n’est pas plus récente que la dernière version diffusée.');
        }
      } else if (restoreTarget(archived.version, all, released).version !== version) {
        throw new PosError('CONFLICT', RESTORE_VERSION_CHANGED);
      }
      const original = JSON.parse(archived.definition) as MethodDefinition;
      const definition: MethodDefinition = version === archived.version ? original : { ...original, version };
      const checksum = version === archived.version ? archived.checksum : checksumOf(definition);
      this.s.db.run(
        `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, derived_from_key, derived_from_version, method_uid, applies_to)
         VALUES (?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        archived.method_key,
        version,
        archived.origin,
        archived.name,
        archived.description,
        version === archived.version ? archived.definition : JSON.stringify(definition),
        checksum,
        archived.created_at,
        archived.created_by,
        archived.derived_from_key,
        archived.derived_from_version,
        archived.method_uid,
        archived.applies_to,
      );
      this.s.db.run('DELETE FROM method_draft_archive WHERE id = ?', id);
      this.s.record({
        projectId: null,
        entityKind: 'method',
        entityId: `${archived.method_key}@${version}`,
        action: 'restored',
        data: { archiveId: id, fromVersion: archived.version, summary: `Brouillon ${archived.version} de « ${archived.name} » restauré en version ${version}` },
      });
      return this.get(archived.method_key, version);
    });
  }

  /**
   * Importe une version de méthode publiée ailleurs, avec sa clé et sa version d'origine.
   * - absente : ajoutée comme version publiée d'origine « imported » ;
   * - présente et identique (même empreinte) : rien n'est modifié ;
   * - présente et différente : refus (CONFLICT), jamais de remplacement silencieux.
   */
  importDefinition(input: unknown): { record: MethodVersionRecord; created: boolean; warnings?: Issue[] } {
    return this.s.tx(() => {
      assertGuardedJson(input);
      const v = validateMethodDefinition(input);
      if (!v.ok && v.unknownFormat) {
        const raw = input as { key?: unknown; version?: unknown } | null;
        throw this.unknownFormat(this.s.callInfo().method ?? 'methods.importDefinition', refOf(raw?.key, raw?.version));
      }
      if (!v.ok || !v.definition) throw new PosError('VALIDATION', 'La méthode importée contient des erreurs.', v.issues);
      const def = v.definition;
      if (def.key.startsWith('builtin.')) {
        const existing = this.s.db.get<MethodRow>(`${this.select()} WHERE m.method_key = ? AND m.version = ?`, def.key, def.version);
        if (existing && existing.checksum === checksumOf(def)) return { record: this.record(existing), created: false };
        throw new PosError('VALIDATION', 'Le préfixe « builtin. » est réservé aux méthodes fournies avec le logiciel.');
      }
      const library = isLibraryKey(def.key);
      if (library) this.assertLibraryDefinition(def);
      const checksum = checksumOf(def);
      const existing = this.s.db.get<MethodRow>(`${this.select()} WHERE m.method_key = ? AND m.version = ?`, def.key, def.version);
      if (existing) {
        if (existing.checksum === checksum && existing.status !== 'draft') return { record: this.record(existing), created: false };
        throw new PosError(
          'CONFLICT',
          `La version ${def.version} de la méthode « ${def.key} » existe déjà dans cet espace avec un contenu différent. Importez-la sous un autre nom court ou une autre version.`,
          { key: def.key, version: def.version, existingChecksum: existing.checksum, importedChecksum: checksum },
        );
      }
      // Barre unique (SM-04) : bornes et zéro bloquant à l'import d'un fichier de méthode ou de la bibliothèque. Ni le rejeu, ni la
      // méthode reçue dans un fichier du projet (relais, D-139 Q-RELAIS : reprise avec avertissement, `verify.ts`) n'y sont soumis.
      // Relais du fichier du projet (D-139 Q-RELAIS) et rejeu : seules la garde et la structure s'appliquent.
      const lenient = (this.s.callInfo().method ?? '').startsWith('projectfile.') || this.s.callInfo().replayed;
      if (!lenient) {
        const issues = [...methodBoundIssues(def), ...this.barIssues(def)];
        if (issues.length) throw new PosError('VALIDATION', 'Cette méthode contient des erreurs : elle ne peut pas être importée.', issues);
      }
      const now = this.s.now();
      this.s.db.run(
        `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
         VALUES (?, ?, 'published', 'imported', ?, ?, ?, ?, ?, ?, ?, ?)`,
        def.key,
        def.version,
        def.name,
        def.description,
        JSON.stringify(def),
        checksum,
        now,
        this.s.actor.name,
        now,
        this.s.actor.name,
      );
      // Blocs de modules invalides : refusés ci-dessus ; seul le relais (ou le rejeu) les laisse entrer, avec avertissement.
      const warnings = this.moduleBlockIssues(def);
      this.s.record({
        projectId: null,
        entityKind: 'method',
        entityId: `${def.key}@${def.version}`,
        // Méthode prête à l'emploi ajoutée depuis la bibliothèque : action distincte au Journal (stu-T3a).
        ...(library ? { action: 'library_added' } : { action: 'imported' }),
        data: warnings.length ? { checksum, moduleWarnings: warnings.length } : { checksum },
      });
      return warnings.length ? { record: this.get(def.key, def.version), created: true, warnings } : { record: this.get(def.key, def.version), created: true };
    });
  }

  /**
   * Espace réservé `pret.` (méthodes prêtes à l'emploi, stu-T3a). Appel qui n'est pas un rejeu, quelle que soit sa
   * profondeur (écran, extension qui importe un pack) : la définition doit être exactement une entrée de la bibliothèque de
   * cette installation. Rejeu (opération reçue d'un autre poste, ou sur le point) : seul le cas sûr est refusé — clé et
   * version connues de la bibliothèque locale avec un autre contenu ; une entrée inconnue (bibliothèque locale plus
   * ancienne) est acceptée telle quelle, la définition complète voyageant avec l'opération.
   */
  private assertLibraryDefinition(def: MethodDefinition): void {
    const known = libraryEntry(def.key, def.version);
    if (this.s.callInfo().replayed && !known) return;
    if (matchesLibrary(def)) return;
    throw new PosError(
      'VALIDATION',
      known
        ? `La méthode « ${def.key} » ${def.version} ne correspond pas à la méthode prête à l’emploi du même nom : le préfixe « pret. » est réservé, importez-la sous un autre nom court.`
        : `Le préfixe « pret. » est réservé aux méthodes prêtes à l’emploi de cette installation : « ${def.key} » ${def.version} n’en fait pas partie. Mettez à jour le logiciel, ou importez la méthode sous un autre nom court.`,
    );
  }

  /**
   * Corruption de modèle à la publication (SM-29, Demande DC de SM-24, bloquant). Le lien modèle ↔ document attendu est tenu par le module
   * Documents (SM-19, ARB-R-16) : il n'est pas dans la définition, donc lu ici, au service. Pour chaque document attendu de la version publiée
   * qui a un modèle (non archivé) de la même sorte, la dernière version publiée du modèle doit avoir son fichier, au code de contrôle
   * enregistré. Une première version n'a aucun lien ; un espace sans module Documents n'a rien à contrôler. Dans l'espace du point, ou pour un
   * fichier trop gros pour être transporté d'un espace d'équipe, l'absence du fichier est normale (même règle que le contrôle de l'espace).
   */
  private damagedTemplateIssues(key: string, def: MethodDefinition): Issue[] {
    const deliverables = def.deliverables ?? [];
    if (deliverables.length === 0) return [];
    let rows: { deliverableId: string; name: string; typeKey: string; relativePath: string; size: number; sha256: string }[];
    try {
      rows = this.s.db.all(
        `SELECT l.deliverable_id AS deliverableId, t.name AS name, t.type_key AS typeKey, v.relative_path AS relativePath, v.size AS size, v.sha256 AS sha256
           FROM document_template_links l
           JOIN document_templates t ON t.id = l.template_id
           JOIN document_template_versions v ON v.template_id = t.id AND v.status = 'published'
          WHERE l.method_key = ? AND t.archived_at IS NULL
            AND v.version = (SELECT MAX(w.version) FROM document_template_versions w WHERE w.template_id = t.id AND w.status = 'published')
          ORDER BY l.deliverable_id`,
        key,
      );
    } catch {
      return []; // espace sans module Documents
    }
    if (rows.length === 0) return [];
    const team = this.readSetting(`SELECT value FROM access_settings WHERE key = 'team'`) === '1';
    const point = team && this.readSetting('SELECT value FROM sync_state WHERE key = ?', POINT_SPACE_KEY) === '1';
    const issues: Issue[] = [];
    for (const r of rows) {
      const index = deliverables.findIndex((d) => d.id === r.deliverableId && d.typeKey === r.typeKey);
      if (index < 0) continue; // lien vers un document que cette version n'attend plus : rien à contrôler
      const rel = r.relativePath;
      const path = resolveDocumentPath(this.s.db, this.s.info.directory, rel);
      const where = `Le modèle « ${r.name} » du document attendu « ${deliverables[index]!.label} »`;
      let bytes: Buffer | null = null;
      try {
        bytes = lstatSync(path).isFile() ? readFileSync(path) : null;
      } catch {
        bytes = null;
      }
      if (bytes === null) {
        if (point || (team && Number(r.size) > CONTENT_MAX_BYTES)) continue;
        issues.push({ path: `deliverables[${index}]`, message: `${where} est introuvable : son fichier a disparu. Importez-le de nouveau dans « Modèles de documents » avant de publier.` });
      } else if (sha256(bytes) !== r.sha256) {
        issues.push({ path: `deliverables[${index}]`, message: `${where} est abîmé : son fichier ne correspond plus à son code de contrôle. Importez-le de nouveau dans « Modèles de documents » avant de publier.` });
      }
    }
    return issues;
  }

  private readSetting(sql: string, ...params: unknown[]): string | null {
    try {
      return this.s.db.get<{ value: string }>(sql, ...params)?.value ?? null;
    } catch {
      return null;
    }
  }

  publish(key: string, version: string, releaseNote?: string, checksum?: string): MethodVersionRecord {
    return this.s.tx(() => {
      const row = this.row(key, version);
      if (row.status !== 'draft') throw new PosError('IMMUTABLE', 'Cette version est déjà publiée.');
      // Contenu lu par l'écran : un autre contenu (au rejeu, un brouillon resté périmé sur ce poste) n'est jamais figé (constat 5).
      if (checksum !== undefined && checksum !== row.checksum) {
        throw new PosError('CONFLICT', 'Ce brouillon n’a pas le contenu que vous avez publié : rien n’a été publié. Rouvrez-le avant de le publier.');
      }
      const stored: unknown = JSON.parse(row.definition);
      assertGuardedJson(stored);
      const replayed = this.s.callInfo().replayed;
      // Refus de publication : une ligne au journal technique du poste (SM-10 critère (7), SM-05 : code, méthode, clé et version, nombre ;
      // aucun message, aucun nom ; jamais au rejeu).
      const refused = (message: string, issues: Issue[]): PosError => {
        if (!replayed) logTech({ code: 'PUBLISH_REFUSED', method: 'methods.publish', ref: `${key}@${version}`, count: issues.length });
        return new PosError('VALIDATION', message, issues);
      };
      const v = validateMethodDefinition(stored);
      if (!v.ok) throw refused('La méthode contient des erreurs à corriger avant publication.', v.issues);
      if (v.definition && !replayed) {
        // Bornes d'écriture et barre unique (P3, contrôle « erreur » impossible) : les blocs de modules suivent, avec leurs phrases.
        const barred = [...methodBoundIssues(v.definition), ...this.barIssues(v.definition).filter((i) => !i.path?.startsWith('modules.'))];
        if (barred.length) throw refused('La méthode contient des erreurs à corriger avant publication.', barred);
      }
      // Blocs de modules : une version publiée est immuable, un bloc invalide y serait figé (EC-15).
      // Éléments de départ : jamais refusés au rejeu (publication faite sur un autre poste, plus ancien ou plus récent : appliquée).
      const moduleIssues = (v.definition ? this.moduleBlockIssues(v.definition) : []).filter((i) => !(replayed && i.path?.startsWith(`modules.${STARTER_MODULE_ID}`)));
      if (moduleIssues.length) {
        const starterOnly = moduleIssues.every((i) => i.path?.startsWith(`modules.${STARTER_MODULE_ID}`));
        throw refused(
          starterOnly ? 'Les éléments de départ contiennent des erreurs à corriger avant publication.' : 'La configuration d’un module contient des erreurs à corriger avant publication.',
          moduleIssues,
        );
      }
      // Corruption de modèle (SM-29, Demande DC de SM-24) : jamais au rejeu (le fichier d'un modèle est propre à ce poste).
      const damaged = v.definition && !replayed ? this.damagedTemplateIssues(key, v.definition) : [];
      if (damaged.length) throw refused('Un modèle de document lié à la méthode est abîmé : rien n’a été publié.', damaged);
      const latest = this.latestReleased(key);
      if (latest && compareSemver(version, latest) <= 0) {
        throw new PosError('VALIDATION', `La version doit être supérieure à la dernière version publiée (${latest}).`);
      }
      const now = this.s.now();
      this.s.db.run(
        `UPDATE method_versions SET status = 'published', published_at = ?, published_by = ?, release_note = ? WHERE method_key = ? AND version = ?`,
        now,
        this.s.actor.name,
        releaseNote?.trim() || null,
        key,
        version,
      );
      this.s.record({ projectId: null, entityKind: 'method', entityId: `${key}@${version}`, action: 'published', data: { checksum: row.checksum } });
      return this.get(key, version);
    });
  }

  deprecate(key: string, version: string, reason: string): MethodVersionRecord {
    return this.s.tx(() => {
      const row = this.row(key, version);
      if (row.status !== 'published') {
        throw new PosError('VALIDATION', row.status === 'draft' ? 'Un brouillon s’archive depuis l’éditeur ou le catalogue.' : 'Cette version est déjà archivée.');
      }
      const motif = reason.trim();
      this.s.db.run(
        `UPDATE method_versions SET status = 'deprecated', deprecated_at = ?, deprecated_by = ?, deprecation_reason = ? WHERE method_key = ? AND version = ?`,
        this.s.now(),
        this.s.actor.name,
        motif,
        key,
        version,
      );
      this.s.record({
        projectId: null,
        entityKind: 'method',
        entityId: `${key}@${version}`,
        action: 'archived',
        changes: [{ field: 'status', before: 'published', after: 'deprecated' }],
        data: { reason: motif, projectCount: Number(row.project_count), summary: `Version ${version} de « ${row.name} » archivée — motif : « ${motif} »` },
      });
      return this.get(key, version);
    });
  }

  reinstate(key: string, version: string): MethodVersionRecord {
    return this.s.tx(() => {
      const row = this.row(key, version);
      if (row.status !== 'deprecated') throw new PosError('VALIDATION', 'Seule une version archivée peut être restaurée.');
      this.s.db.run(
        `UPDATE method_versions SET status = 'published', deprecated_at = NULL, deprecated_by = NULL, deprecation_reason = NULL WHERE method_key = ? AND version = ?`,
        key,
        version,
      );
      this.s.record({
        projectId: null,
        entityKind: 'method',
        entityId: `${key}@${version}`,
        action: 'restored',
        changes: [{ field: 'status', before: 'deprecated', after: 'published' }],
        data: { previousReason: row.deprecation_reason, summary: `Version ${version} de « ${row.name} » restaurée` },
      });
      return this.get(key, version);
    });
  }
}
