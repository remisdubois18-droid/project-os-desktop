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
 * Les autres modules sont appelés par l'API (`app.call`), jamais importés (frontières d'architecture).
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import type {
  ContributionOrigin,
  ExtensionContributionDecl,
  ExtensionContributionKind,
  ExtensionDetail,
  ExtensionFinding,
  ExtensionInspection,
  ExtensionManifest,
  ExtensionState,
  ExtensionSummary,
  InstalledContribution,
} from '../../../core/contracts/api/extensions';
import type { PackPreview } from '../../../core/contracts/api/studio';
import { PosError } from '../../../core/contracts/errors';
import { METHOD_FORMAT, METHOD_FORMAT_VERSION, type MethodStatus } from '../../../core/contracts/method';
import { compareSemver } from '../../../core/domain/semver';
import { avoidReservedName } from '../../../core/domain/archive-paths';
import { slugify } from '../../../core/domain/text';
import {
  EXTENSION_FILE_SUFFIX,
  EXTENSION_FORMAT,
  EXTENSION_FORMAT_VERSION,
  EXTENSION_MANIFEST_FILE,
  EXTENSION_MAX_BYTES,
  EXTENSION_MAX_ENTRIES,
  EXTENSION_MAX_ENTRY_BYTES,
  EXTENSION_MAX_TOTAL_BYTES,
  buildInstallPlan,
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
import { METHOD_PACK_FORMAT, METHOD_PACK_FORMAT_VERSION, METHOD_PACK_MAX_BYTES, buildPack, serializePack } from '../../../core/studio/pack';
import type { BackendApp } from '../../app/backend-app';
import { writeFileAtomic } from '../../util/files';
import { requireAbsolute } from '../../util/paths';
import { checksumOf, sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import { ZipReader, ZipWriter } from '../../util/zip';
import { workspacePaths } from '../../workspace/layout';
import type { WorkspaceSession } from '../../workspace/session';

export const EXTENSION_ENTITY = 'extension';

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
}

/** Résultat interne d'une analyse : inspection et fichiers extraits (dossier temporaire à supprimer). */
interface Analysis {
  inspection: ExtensionInspection;
  bytes: Buffer;
  tmp: string;
  /** Fichier extrait par contribution. */
  files: Map<string, string>;
  previews: Map<string, PackPreview>;
  existingTemplates: Map<string, string>;
}

/** Chemin donné en exemple quand un chemin complet est attendu. */
const EXTENSION_PATH_EXAMPLE = 'C:\\Dossier\\extension.posext';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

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
      throw new PosError('VALIDATION', 'Ce fichier n’est pas une extension Project OS lisible (archive ZIP attendue, endommagée ou tronquée).');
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

  private async templateExists(id: string): Promise<boolean> {
    try {
      await this.app.call('documents.getTemplate', { templateId: id });
      return true;
    } catch {
      return false;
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
      for (const c of manifest.contributions) {
        const file = files.get(c.id);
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
              facts.inspection = { slots: i.slots.length, problems: i.problems, remarks: i.remarks, identifying: i.identifying, activeContent: i.activeContent };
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
      const plan = buildInstallPlan({ manifest, installed: installed ? { ...installed, disabledContributions: disabledCount } : null, methods, templates });
      const all = [...findings, ...plan.findings];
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
      };
      return { inspection, bytes: archive.bytes, tmp, files, previews, existingTemplates };
    } catch (e) {
      rmSync(tmp, { recursive: true, force: true });
      throw e;
    }
  }

  /* ------------------------------------------------------------ Inspection et installation */

  async inspect(path: string): Promise<ExtensionInspection> {
    const a = await this.analyze(path);
    rmSync(a.tmp, { recursive: true, force: true });
    return a.inspection;
  }

  async install(p: { path: string; checksum: string }): Promise<{ extension: ExtensionDetail; added: number; unchanged: number }> {
    const a = await this.analyze(p.path);
    try {
      const { inspection } = a;
      if (inspection.checksum !== p.checksum) {
        throw new PosError('CONFLICT', 'Le fichier de l’extension a changé depuis son inspection : inspectez-le de nouveau avant de l’installer.');
      }
      const manifest = inspection.manifest!;
      if (!inspection.installable) {
        throw new PosError(
          'VALIDATION',
          'L’extension ne peut pas être installée : voir les constats bloquants de l’inspection.',
          inspection.findings.filter((f) => f.severity === 'blocking').map((f) => ({ path: f.contributionId ?? f.code, message: f.message })),
        );
      }
      const storedPath = this.storeArchive(manifest, a.bytes, inspection.checksum);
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
          `INSERT OR IGNORE INTO extension_versions (extension_id, version, manifest, sha256, stored_path, complete, installed_at, installed_by)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
          manifest.id, manifest.version, JSON.stringify(manifest), inspection.checksum, storedPath, now, who,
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
            summary: `Extension « ${manifest.name} » ${manifest.version} installée (${inspection.mode === 'upgrade' ? `mise à jour depuis ${before?.current_version}` : inspection.mode === 'reinstall' ? 'réinstallation' : 'nouvelle'}) : ${added} contribution(s) ajoutée(s), ${unchanged} déjà présente(s)${reactivated ? `, ${reactivated} remise(s) en service` : ''}`,
            version: manifest.version,
            checksum: inspection.checksum,
            mode: inspection.mode,
            added,
            unchanged,
            findings: shown,
            contributions: inspection.contributions.map((c) => ({ id: c.id, kind: c.kind, action: c.action })),
          },
        });
      });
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
  ): void {
    this.s.tx(() =>
      this.s.db.run(
        `INSERT INTO extension_contributions (extension_id, version, contribution_id, kind, name, sha256, outcome, method_key, method_version, template_id, disabled_by_extension, installed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        manifest.id, manifest.version, c.id, c.kind, c.name || (method ? `${method.key} ${method.version}` : c.id), c.sha256, outcome,
        method?.key ?? null, method?.version ?? null, templateId, this.s.now(),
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

  private async currentTemplates(): Promise<Map<string, { name: string; archived: boolean }>> {
    try {
      const list = await this.app.call('documents.listTemplates', { includeArchived: true });
      return new Map(list.map((t) => [t.id, { name: t.name, archived: t.archived }]));
    } catch {
      return new Map();
    }
  }

  private summary(r: ExtensionRow, versions: VersionRow[], contributions: ContributionRow[]): ExtensionSummary {
    const latest = versions.find((v) => v.version === r.current_version);
    const manifest = latest ? parseJson<ExtensionManifest | null>(latest.manifest, null) : null;
    const distinct = (kind: ExtensionContributionKind) =>
      new Set(contributions.filter((c) => c.kind === kind).map((c) => (kind === 'method' ? `${c.method_key}@${c.method_version}` : c.template_id))).size;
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
      capabilities: { method: distinct('method'), template: distinct('template') },
      incomplete: versions.some((v) => v.complete === 0),
      installedAt: r.installed_at,
      installedBy: r.installed_by,
      updatedAt: r.updated_at,
      stateReason: r.state_reason,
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
      })),
      contributions,
    };
  }

  /** Contributions apportées par l'extension (une seule ligne par méthode ou modèle, toutes versions confondues). */
  private addedContributions(id: string): ContributionRow[] {
    const seen = new Set<string>();
    return this.contributionRows(id).filter((c) => {
      if (c.outcome !== 'added') return false;
      const k = c.kind === 'method' ? `m:${c.method_key}@${c.method_version}` : `t:${c.template_id}`;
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
    const methods = await this.currentMethods();
    const templates = await this.currentTemplates();
    let count = 0;
    try {
      for (const c of this.addedContributions(id)) {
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
      this.traceInterruption(id, 'extensions.disable_interrupted', `Désactivation de l’extension « ${r.name} » interrompue après ${count} contribution(s) mise(s) hors service : ${message(e)} (l’extension reste active ; relancez la désactivation pour la compléter)`, { count });
      throw e;
    }
    this.s.tx(() => {
      this.s.db.run("UPDATE extensions SET state = 'disabled', state_reason = ?, updated_at = ?, updated_by = ? WHERE id = ?", reason, this.s.now(), this.s.actor.name, id);
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: id,
        action: 'extensions.disabled',
        data: { summary: `Extension « ${r.name} » désactivée (${reason}) : ${count} contribution(s) mise(s) hors service, rien n’est retiré des projets`, reason, count },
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
        data: { summary: `Extension « ${r.name} » réactivée : ${count} contribution(s) remise(s) en service`, count },
      });
    });
    return this.get(id);
  }

  async uninstall(id: string, reason: string | undefined): Promise<ExtensionDetail> {
    const r = this.requireRow(id);
    if (r.state === 'uninstalled') throw new PosError('VALIDATION', 'Cette extension est déjà désinstallée.');
    const kept = this.addedContributions(id).length;
    this.s.tx(() => {
      this.s.db.run("UPDATE extensions SET state = 'uninstalled', state_reason = ?, updated_at = ?, updated_by = ? WHERE id = ?", reason || null, this.s.now(), this.s.actor.name, id);
      this.s.record({
        projectId: null,
        entityKind: EXTENSION_ENTITY,
        entityId: id,
        action: 'extensions.uninstalled',
        data: {
          summary: `Extension « ${r.name} » désinstallée${reason ? ` (${reason})` : ''} : ${kept} contribution(s) conservée(s) avec leur origine, aucune méthode, version, modèle ni donnée retiré`,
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

  /* ------------------------------------------------------------ Création (partage) */

  async create(p: {
    targetPath: string;
    id: string;
    name: string;
    version: string;
    description?: string | undefined;
    publisher?: string | undefined;
    license?: string | undefined;
    methods: { key: string; version: string }[];
    templates: { templateId: string; anonymize: boolean }[];
  }): Promise<{ path: string; sha256: string; bytes: number; manifest: ExtensionManifest; removed: string[] }> {
    const problems = checkNewManifestFields(p);
    if (problems.length > 0) throw new PosError('VALIDATION', problems.join(' '), problems.map((m) => ({ message: m })));
    if (p.methods.length === 0 && p.templates.length === 0) throw new PosError('VALIDATION', 'Choisissez au moins une méthode publiée ou un modèle à partager.');
    const target = requireAbsolute(p.targetPath, EXTENSION_PATH_EXAMPLE);
    if (!existsSync(dirname(target)) || !statSync(dirname(target)).isDirectory()) throw new PosError('NOT_FOUND', `Le dossier de destination n’existe pas : ${dirname(target)}`);
    if (existsSync(target)) throw new PosError('CONFLICT', 'Un fichier porte déjà ce nom à cet emplacement : choisissez un autre nom.', { path: target });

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
        let file = `templates/${base}.docx`;
        for (let n = 2; usedFiles.has(file); n++) file = `templates/${base}-${n}.docx`;
        usedFiles.add(file);
        const path = join(tmp, `t${i}.docx`);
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
          `Extension non créée : ${refusals.size} modèle(s) seraient refusés à l’installation (contenu actif ou problèmes). Retirez-les de la sélection ou corrigez-les.`,
          [...refusals.values()].map(({ name, reasons }) => ({ message: `« ${name} » — ${reasons.join(' ; ')}` })),
        );
      }
      const methodRecords: { key: string; version: string; name: string; description: string }[] = [];
      const packLimits: string[] = [];
      for (const m of p.methods) {
        const ref = `${m.key}@${m.version}`;
        if (seen.has(ref)) continue;
        seen.add(ref);
        const record = await this.app.call('methods.get', { key: m.key, version: m.version });
        if (record.status === 'draft') throw new PosError('VALIDATION', `« ${record.name} » ${record.version} est un brouillon : seules les versions publiées se partagent.`);
        methodRecords.push({ key: m.key, version: m.version, name: record.name, description: record.description });
        // Taille EXACTE du pack, par les fonctions pures du format (celles de `studio.exportPack`, auteur non indiqué) :
        // le pack n'est pas encore exporté (NOUVEAU-R4-1).
        const packBytes = Buffer.byteLength(
          serializePack(buildPack(record.definition, { author: '', exportedAt: this.s.now(), software: { name: this.app.info().name, version: this.s.appVersion } }, checksumOf)),
          'utf8',
        );
        if (packBytes > METHOD_PACK_MAX_BYTES) {
          packLimits.push(`La méthode « ${record.name} » ${record.version} dépasse la taille maximale d’un pack de méthode (${METHOD_PACK_MAX_BYTES / 1024 / 1024} Mo).`);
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
            ...(methodRecords.length > 0 ? { [METHOD_PACK_FORMAT]: METHOD_PACK_FORMAT_VERSION, [METHOD_FORMAT]: METHOD_FORMAT_VERSION } : {}),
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
      const failure = `Extension non créée : le fichier n’a pas pu être écrit à l’emplacement choisi (${target}). Rien n’a été créé.`;
      let manifest: ExtensionManifest;
      try {
        const methodContributions: ExtensionContributionDecl[] = [];
        const methodPayload: { name: string; path: string }[] = [];
        for (const [n, m] of methodRecords.entries()) {
          const path = join(tmp, `${n}.json`);
          // Aucun nom de profil dans le fichier partagé : seul l'éditeur choisi par l'utilisateur y figure (C-I-7).
          await this.app.call('studio.exportPack', { key: m.key, version: m.version, path, anonymous: true, forArchive: target });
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
        if (existsSync(target)) throw new PosError('CONFLICT', 'Un fichier porte déjà ce nom à cet emplacement : rien n’a été créé ni remplacé.', { path: target });
        writeFileAtomic(target, readFileSync(archivePath), { failure });
      } catch (e) {
        const err = PosError.is(e) ? e : new PosError('INTERNAL', failure, { message: message(e) });
        this.traceInterruption(
          p.id,
          'extensions.create_failed',
          `Création de l’extension « ${p.name.trim()} » ${p.version} échouée : ${err.message} (aucune archive écrite à ${target})`,
          { path: target, methods: methodRecords.map((m) => `${m.key}@${m.version}`), detail: PosError.is(e) ? technicalDetail(e) : message(e) },
        );
        throw err;
      }
      contributions.unshift(...manifest.contributions.filter((c) => c.kind === 'method'));
      const bytes = readFileSync(target);
      const checksum = sha256(bytes);
      this.s.tx(() =>
        this.s.record({
          projectId: null,
          entityKind: EXTENSION_ENTITY,
          entityId: p.id,
          action: 'extensions.created',
          data: {
            summary: `Extension « ${manifest.name} » ${manifest.version} créée pour partage (${p.methods.length} méthode(s), ${p.templates.length} modèle(s)${stripped ? `, métadonnées identifiantes retirées de ${stripped} modèle(s)` : ''})`,
            path: target,
            checksum,
            contributions: contributions.map((c) => ({ id: c.id, kind: c.kind, name: c.name })),
          },
        }),
      );
      return { path: target, sha256: checksum, bytes: bytes.length, manifest, removed };
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
}

/**
 * Détail technique d'une erreur déjà expliquée à l'utilisateur (ex. cause système d'un échec d'écriture rendue par
 * `writeFileAtomic`), gardé dans la trace de l'échec (revue de la relance 5 de I, NOUVEAU-R5-1).
 */
function technicalDetail(e: PosError): string | null {
  const m = (e.details as { message?: unknown } | undefined)?.message;
  return typeof m === 'string' ? m : null;
}
