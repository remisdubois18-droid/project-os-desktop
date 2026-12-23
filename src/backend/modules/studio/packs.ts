/**
 * Échange de méthodes par fichier (UC-13) : export d'une version publiée dans un pack « project-os/method-pack » (enveloppe 1 pour une
 * méthode au format 1, enveloppe 2 pour le format 2, SM-18), aperçu avec « Ce qui change » et import sans remplacement silencieux.
 * Seuls les fichiers explicitement choisis par l'utilisateur sont lus ou écrits.
 *
 * Import (SM-18, §27), dans l'ordre : taille, JSON, garde, version, empreinte, définition, modules exigés, dépendances, collisions,
 * zéro bloquant, aperçu, écriture en UNE transaction. Un import refusé n'écrit rien et laisse une ligne au journal technique.
 */
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { PackInstallState, PackPreview } from '../../../core/contracts/api/studio';
import type { MethodChanges } from '../../../core/domain/method-diff';
import { diffMethods } from '../../../core/domain/method-diff';
import { previousVersion } from '../../../core/studio/diff';
import {
  checkDependencies,
  classifyCollision,
  unknownModules,
  unknownModulesNote,
  type CollisionFacts,
  type PackCollision,
} from '../../../core/studio/pack-import';
import type { MethodVersionRecord } from '../../../core/contracts/entities';
import { PosError, type Issue } from '../../../core/contracts/errors';
import { METHOD_KEY_PATTERN, type MethodDefinition } from '../../../core/contracts/method';
import { newId } from '../../../core/domain/ids';
import { METHOD_WRITE_LIMITS, methodBoundIssues, validateMethodDefinition } from '../../../core/domain/method-validation';
import { jsonByteLength } from '../../../core/contracts/api/common';
import { METHOD_PACK_MAX_BYTES, buildPack, parsePack, serializePack, type PackDependency, type ParsedPack } from '../../../core/studio/pack';
import type { SecretStore } from '../../app/secrets';
import { judgePack, signPack } from './pack-signature';
import { simulateMethod } from '../../../core/studio/simulation';
import { isLibraryKey, matchesLibrary } from '../../../core/studio/library';
import { checksumOf } from '../../util/hash';
import { logTech } from '../../app/tech-log';
import { UNKNOWN_FORMAT_SENTENCE } from '../../../core/domain/method-reader';
import { refuseDirectoryTarget } from '../../util/export-target';
import { refuseInsideDirectory, requireAbsolute } from '../../util/paths';
import type { WorkspaceSession } from '../../workspace/session';

/** Chemin donné en exemple quand un chemin complet est attendu. */
const PACK_PATH_EXAMPLE = 'C:\\Dossier\\methode.json';

export function exportPack(
  s: WorkspaceSession,
  softwareName: string,
  params: { key: string; version: string; path: string; overwrite?: boolean | undefined; anonymous?: boolean | undefined; forArchive?: string | undefined; sign?: boolean | undefined },
  secrets?: SecretStore,
): { path: string; checksum: string; bytes: number; signed: boolean } {
  const record = s.methods.get(params.key, params.version);
  if (record.status === 'draft') {
    throw new PosError('VALIDATION', 'Seule une version publiée peut être exportée : publiez d’abord ce brouillon.');
  }
  // Export borné (SM-04, ARB-I-19) : de 1,75 à 10 Mio, une version reste lisible mais ne s'exporte pas.
  const definitionBytes = jsonByteLength(record.definition);
  if (definitionBytes !== null && definitionBytes > METHOD_WRITE_LIMITS.definitionBytes) {
    throw new PosError(
      'VALIDATION',
      `Cette version pèse ${(definitionBytes / 1024 / 1024).toFixed(2).replace('.', ',')} Mio : elle reste lisible dans l’Espace de travail, mais elle est trop volumineuse pour être exportée (1,75 Mio au plus).`,
    );
  }
  const path = requireAbsolute(params.path, PACK_PATH_EXAMPLE);
  // Jamais dans l'espace : un paquet exporté ne remplace ni la base ni un fichier d'un projet (R3-K-2).
  refuseInsideDirectory(s.info.directory, path, 'Le paquet de méthode exporté');
  const forArchive = params.forArchive === undefined ? null : requireAbsolute(params.forArchive, PACK_PATH_EXAMPLE);
  if (!existsSync(dirname(path)) || !statSync(dirname(path)).isDirectory()) {
    throw new PosError('NOT_FOUND', `Le dossier de destination n’existe pas : ${dirname(path)}`);
  }
  if (existsSync(path)) {
    refuseDirectoryTarget(path, { details: false });
    if (!params.overwrite) throw new PosError('CONFLICT', `Le fichier existe déjà : ${path}`, { path });
  }
  // Enveloppe 2 (SM-18) : identité, filiation, note, « À quels projets » et modèles publiés voyagent avec la méthode ; ignorés pour une v1.
  const unsigned = buildPack(
    record.definition,
    {
      // Le fichier porte le nom de la personne qui exporte, vide avec « Exporter sans mon nom ».
      author: params.anonymous ? '' : s.actor.name,
      exportedAt: s.now(),
      software: { name: softwareName, version: s.appVersion },
      v2: {
        uid: record.methodUid ?? null,
        derivedFrom: record.derivedFromKey ? { key: record.derivedFromKey, version: record.derivedFromVersion ?? null } : null,
        note: record.releaseNote ?? '',
        appliesTo: record.appliesTo ?? '',
        publishedAt: record.publishedAt,
        dependencies: record.definition.formatVersion === 2 ? templateDependencies(s, record.key, record.definition) : [],
      },
    },
    checksumOf,
  );
  // SM-35 : signature facultative, à l'instant où le fichier est prêt (après tous les autres contrôles, avant toute écriture).
  const pack = params.sign ? signPack(s, secrets, unsigned) : unsigned;
  const text = serializePack(pack);
  if (Buffer.byteLength(text, 'utf8') > METHOD_PACK_MAX_BYTES) {
    throw new PosError('VALIDATION', `Le fichier exporté dépasserait la taille maximale d’un fichier de méthode (${METHOD_PACK_MAX_BYTES / 1024 / 1024} Mio) : cette version ne peut pas être exportée.`);
  }
  // Écriture atomique : fichier temporaire dans le même dossier, puis renommage.
  const tmp = `${path}.${newId()}.tmp`;
  try {
    writeFileSync(tmp, text, { encoding: 'utf8', flag: 'wx' });
    renameSync(tmp, path);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw new PosError('INTERNAL', `Impossible d’écrire le fichier : ${(e as Error).message}`);
  }
  s.tx(() =>
    s.record({
      projectId: null,
      entityKind: 'method',
      entityId: `${record.key}@${record.version}`,
      action: 'exported',
      // ARB-R-18 : le Journal d'un export ne garde ni chemin ni nom de fichier (ni celui du pack, ni celui de l'archive).
      data: forArchive ? { checksum: pack.checksum, forArchive: true, summary: `Version ${record.version} exportée pour une archive` } : { checksum: pack.checksum },
    }),
  );
  return { path, checksum: pack.checksum, bytes: Buffer.byteLength(text, 'utf8'), signed: params.sign === true };
}

/** Refus déjà tracé : une erreur n'a jamais deux lignes au journal technique. */
const traced = new WeakSet<object>();

/**
 * Une ligne au journal technique pour un fichier refusé d'après son contenu (SM-18, critère (8), §47). Format de méthode plus récent :
 * `METHOD_FORMAT_UNKNOWN` (SM-13) ; autre refus de contenu (fichier abîmé, dépendance bloquante, collision refusée, méthode non
 * publiable) : `METHOD_IMPORT_REFUSED`. Seulement la méthode d'API et un nombre : ni chemin, ni nom, ni valeur du fichier. Un fichier
 * introuvable ou une erreur de lecture du poste n'est pas un refus de contenu.
 */
function traceRefusal(method: 'studio.readPack' | 'studio.importPack', e: unknown): void {
  if (!PosError.is(e) || traced.has(e)) return;
  traced.add(e);
  if (e.message === UNKNOWN_FORMAT_SENTENCE) logTech({ code: 'METHOD_FORMAT_UNKNOWN', method });
  else if (e.code === 'VALIDATION' || e.code === 'CONFLICT') logTech({ code: 'METHOD_IMPORT_REFUSED', method, ...(Array.isArray(e.details) ? { count: e.details.length } : {}) });
}

function readPackFile(path: string): ParsedPack {
  const abs = requireAbsolute(path, PACK_PATH_EXAMPLE);
  if (!existsSync(abs) || !statSync(abs).isFile()) throw new PosError('NOT_FOUND', `Fichier introuvable : ${abs}`);
  if (statSync(abs).size > METHOD_PACK_MAX_BYTES) {
    throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale d’un fichier de méthode (${METHOD_PACK_MAX_BYTES / 1024 / 1024} Mo).`);
  }
  let text: string;
  try {
    text = readFileSync(abs, 'utf8');
  } catch (e) {
    throw new PosError('INTERNAL', `Impossible de lire le fichier : ${(e as Error).message}`);
  }
  return parsePack(text, checksumOf);
}

/**
 * Dépendances de modèle de l'enveloppe 2 (SM-18, puis SM-19). L'empreinte qui fait foi d'un modèle est celle de sa **dernière version
 * publiée** (constat 2 de D-196, proposition réversible : la même règle à l'import, `packChecks`). Un document attendu relié à un modèle
 * publié porte une dépendance `{ typeKey, sha256, deliverable }` ; une sorte qui a un modèle publié mais aucun lien garde la dépendance
 * sans `deliverable` de SM-18 : le modèle publié en dernier fait foi (puis l'identifiant du modèle : ordre total). Sans lien, l'export
 * reste identique à celui de SM-18.
 */
function templateDependencies(s: WorkspaceSession, key: string, definition: MethodDefinition): PackDependency[] {
  const latest = latestByTemplate(publishedTemplates(s, key));
  const out: PackDependency[] = [];
  const linkedTypes = new Set<string>();
  // Revue g36 : seuls comptent les liens vers un document attendu de la version exportée, de la même sorte (règle de l'import).
  const expected = new Map((definition.deliverables ?? []).map((d) => [d.id, d.typeKey]));
  for (const link of templateLinks(s, key)) {
    const t = latest.get(link.templateId);
    if (!t || expected.get(link.deliverableId) !== t.typeKey) continue;
    out.push({ kind: 'document_template', typeKey: t.typeKey, sha256: t.sha256, deliverable: link.deliverableId });
    linkedTypes.add(t.typeKey);
  }
  const byType = new Map<string, PublishedTemplate>();
  for (const t of latest.values()) {
    if (linkedTypes.has(t.typeKey)) continue;
    const best = byType.get(t.typeKey);
    if (!best || t.publishedAt > best.publishedAt || (t.publishedAt === best.publishedAt && t.templateId > best.templateId)) byType.set(t.typeKey, t);
  }
  for (const t of byType.values()) out.push({ kind: 'document_template', typeKey: t.typeKey, sha256: t.sha256 });
  return out.sort((a, b) => a.typeKey.localeCompare(b.typeKey) || (a.deliverable ?? '').localeCompare(b.deliverable ?? ''));
}

interface PublishedTemplate {
  templateId: string;
  typeKey: string;
  version: number;
  sha256: string;
  publishedAt: string;
}

/** Lecture seule des versions publiées des modèles d'une méthode (le transport d'un modèle est celui du module Documents) : toutes, sans archivés. */
function publishedTemplates(s: WorkspaceSession, key: string): PublishedTemplate[] {
  try {
    return s.db.all<PublishedTemplate>(
      `SELECT t.id AS templateId, t.type_key AS typeKey, v.version AS version, v.sha256 AS sha256, COALESCE(v.published_at, '') AS publishedAt
         FROM document_templates t JOIN document_template_versions v ON v.template_id = t.id
        WHERE t.method_key = ? AND t.archived_at IS NULL AND v.status = 'published'
        ORDER BY t.type_key, t.id, v.version DESC`,
      key,
    );
  } catch {
    return []; // espace sans module Documents : aucune dépendance
  }
}

/** La dernière version publiée de chaque modèle. */
function latestByTemplate(rows: readonly PublishedTemplate[]): Map<string, PublishedTemplate> {
  const latest = new Map<string, PublishedTemplate>();
  for (const r of rows) {
    const cur = latest.get(r.templateId);
    if (!cur || r.version > cur.version) latest.set(r.templateId, r);
  }
  return latest;
}

/** Liens modèle ↔ document attendu de cette méthode (module Documents, SM-19) ; aucun lien si le module est absent. */
function templateLinks(s: WorkspaceSession, key: string): { deliverableId: string; templateId: string }[] {
  try {
    return s.db.all<{ deliverableId: string; templateId: string }>('SELECT deliverable_id AS deliverableId, template_id AS templateId FROM document_template_links WHERE method_key = ? ORDER BY deliverable_id', key);
  } catch {
    return [];
  }
}

/** Clé d'un brouillon archivé qui porte cette identité sous une autre clé (même règle que le noyau : versions ou archives). */
function archivedKeyOfUid(s: WorkspaceSession, uid: string, key: string): string | null {
  return s.db.get<{ method_key: string }>('SELECT method_key FROM method_draft_archive WHERE method_uid = ? AND method_key <> ? LIMIT 1', uid, key)?.method_key ?? null;
}

/** Identité et clés de l'espace utiles aux collisions (lecture seule). */
function collisionFacts(s: WorkspaceSession, key: string, uid: string | null): CollisionFacts {
  const all = s.methods.list({ includeDrafts: true });
  const sameKey = all.filter((m) => m.key === key);
  return {
    sameKey: sameKey.map((m) => ({ version: m.version, status: m.status, checksum: s.methods.get(m.key, m.version).checksum })),
    uidOfKey: sameKey.find((m) => m.methodUid !== undefined)?.methodUid ?? null,
    otherKeyOfUid: uid === null ? null : (all.find((m) => m.methodUid === uid && m.key !== key)?.key ?? archivedKeyOfUid(s, uid, key)),
  };
}

interface Installation {
  install: PackInstallState;
  message: string;
  collision: PackCollision;
  facts: CollisionFacts;
}

function installState(s: WorkspaceSession, def: MethodDefinition, checksum: string, uid: string | null): Installation {
  const facts = collisionFacts(s, def.key, uid);
  if (isLibraryKey(def.key) && !matchesLibrary(def)) {
    // Méthode prête à l'emploi falsifiée ou inconnue de cette installation : refusée (une extension aussi, par `plan.ts`).
    return {
      install: 'reserved',
      collision: 'none',
      facts,
      message: 'Le préfixe « pret. » est réservé aux méthodes prêtes à l’emploi de cette installation : importez la méthode sous un autre nom court.',
    };
  }
  if (def.key.startsWith('builtin.')) {
    const existing = facts.sameKey.find((m) => m.version === def.version);
    if (existing && existing.checksum === checksum) {
      return { install: 'identical', collision: 'none', facts, message: 'Cette méthode fournie est déjà présente à l’identique : l’import ne changera rien.' };
    }
    return {
      install: 'reserved',
      collision: 'none',
      facts,
      message: 'Le préfixe « builtin. » est réservé aux méthodes fournies avec le logiciel : importez la méthode sous un autre nom court.',
    };
  }
  const r = classifyCollision({ key: def.key, name: def.name, version: def.version, checksum, uid }, facts);
  return { install: r.install, message: r.message, collision: r.collision, facts };
}

function suggestKey(s: WorkspaceSession, key: string): string {
  const taken = new Set(s.methods.list({ includeDrafts: true }).map((m) => m.key));
  const base = key.startsWith('builtin.') ? `user.${key.slice('builtin.'.length)}` : isLibraryKey(key) ? `user.${key.slice('pret.'.length)}` : `${key}_importee`;
  let candidate = base;
  for (let i = 2; taken.has(candidate); i++) candidate = `${base}_${i}`;
  return candidate;
}

/** Ce que l'enveloppe 2 porte en plus de la définition : identité, filiation, note, « À quels projets » (vide pour une enveloppe 1). */
function originOf(pack: ParsedPack['pack']): { uid: string | null; derivedFrom: { key: string; version: string | null } | null; note: string; appliesTo: string } {
  return {
    uid: pack.lineage?.uid ?? null,
    derivedFrom: pack.lineage?.derivedFrom ?? null,
    note: pack.release?.note ?? '',
    appliesTo: pack.about?.appliesTo ?? '',
  };
}
const carriesOrigin = (o: ReturnType<typeof originOf>): boolean => o.uid !== null || o.derivedFrom !== null || o.note !== '' || o.appliesTo !== '';

/** Mentions « à vérifier » et problèmes bloquants des dépendances et des modules exigés (enveloppe 2). */
function packChecks(s: WorkspaceSession, pack: ParsedPack['pack'], def: MethodDefinition): { blocking: Issue[]; warnings: string[] } {
  if (pack.formatVersion !== 2) return { blocking: [], warnings: [] };
  const warnings: string[] = [];
  const unknown = unknownModules(pack.requires?.modules ?? [], (id) => s.methodBlockValidators.has(id));
  if (unknown.length > 0) warnings.push(unknownModulesNote(unknown.length));
  const templates = publishedTemplates(s, def.key);
  const report = checkDependencies(
    pack.dependencies as PackDependency[],
    (typeKey) => {
      const published = templates.filter((t) => t.typeKey === typeKey).map((t) => t.sha256);
      const latest = [...latestByTemplate(templates.filter((t) => t.typeKey === typeKey)).values()].map((t) => t.sha256);
      return published.length === 0 ? null : { published, latest };
    },
    (typeKey) => def.objectTypes.find((t) => t.key === typeKey)?.label ?? typeKey,
    (id) => (def.deliverables ?? []).find((d) => d.id === id)?.typeKey,
  );
  warnings.push(...report.toCheck);
  return { blocking: report.blocking.map((message) => ({ path: 'dependencies', message })), warnings };
}

/** « Ce qui change » (SM-16) contre la version précédente de la même méthode ; `undefined` si la comparaison échoue : rien n'est bloqué. */
function changesAgainstPrevious(s: WorkspaceSession, def: MethodDefinition): { previous: string | null; changes: MethodChanges | null | undefined } {
  const versions = s.methods.list({ includeDrafts: true }).filter((m) => m.key === def.key);
  const previous = previousVersion(versions, def.version);
  if (previous === null) return { previous: null, changes: null };
  try {
    return { previous, changes: diffMethods(s.methods.get(def.key, previous).definition, def) };
  } catch {
    return { previous, changes: undefined };
  }
}

export function readPack(s: WorkspaceSession, path: string, secrets?: SecretStore): PackPreview {
  try {
    return readPackInner(s, path, secrets);
  } catch (e) {
    traceRefusal('studio.readPack', e);
    throw e;
  }
}

function readPackInner(s: WorkspaceSession, path: string, secrets: SecretStore | undefined): PackPreview {
  const { pack, issues, raw } = readPackFile(path);
  // SM-35 : la signature est jugée avant tout le reste de l'aperçu (fausse ou retirée : refus, rien n'est écrit).
  const signature = judgePack(s, secrets, raw, pack.author);
  const def = pack.method;
  const origin = originOf(pack);
  const { install, message, collision } = installState(s, def, checksumOf(def), origin.uid);
  const checks = packChecks(s, pack, def);
  // Mêmes bornes et même barre que l'import (SM-04) : l'aperçu dit ce que l'import refuserait. Une méthode déjà en place à l'identique
  // n'est pas jugée (elle ne s'importe pas).
  const previewIssues =
    issues.length > 0 || install === 'identical' ? issues : [...methodBoundIssues(def), ...s.methods.barIssues(def), ...checks.blocking];
  const installedVersions = s.methods
    .list({ includeDrafts: true })
    .filter((m) => m.key === def.key)
    .map((m) => ({ version: m.version, status: m.status, origin: m.origin, checksum: s.methods.get(m.key, m.version).checksum }));
  const compare = install === 'absent' && installedVersions.length > 0 ? changesAgainstPrevious(s, def) : { previous: null, changes: null };
  return {
    path: resolve(path),
    exportedAt: pack.exportedAt,
    author: pack.author,
    software: pack.software,
    checksum: pack.checksum,
    key: def.key,
    version: def.version,
    name: def.name,
    description: def.description,
    summary: {
      objectTypes: def.objectTypes.map((t) => t.pluralLabel),
      workflows: def.workflows.map((w) => w.label),
      views: def.views.map((v) => v.label),
      phases: def.phases.map((p) => p.label),
    },
    issues: previewIssues,
    findings: previewIssues.length === 0 ? simulateMethod(def).findings : [],
    install,
    installMessage: message,
    installedVersions,
    suggestedKey: (install === 'conflict' || install === 'reserved') && collision !== 'other_key' ? suggestKey(s, def.key) : null,
    ...(previewIssues.length === 0 ? { definition: def } : {}),
    envelope: pack.formatVersion,
    collision,
    ...(pack.formatVersion === 2 ? { note: origin.note, appliesTo: origin.appliesTo, carriesOrigin: carriesOrigin(origin) } : {}),
    ...(install === 'absent' && installedVersions.length > 0 ? { previous: compare.previous, ...(compare.changes !== undefined ? { changes: compare.changes } : {}) } : { previous: null, changes: null }),
    warnings: checks.warnings,
    signature,
  };
}

export function importPack(
  s: WorkspaceSession,
  params: { path: string; checksum: string; targetKey?: string | undefined },
  secrets?: SecretStore,
): { record: MethodVersionRecord; created: boolean } {
  try {
    return importPackInner(s, params, secrets);
  } catch (e) {
    traceRefusal('studio.importPack', e);
    throw e;
  }
}

function importPackInner(
  s: WorkspaceSession,
  params: { path: string; checksum: string; targetKey?: string | undefined },
  secrets: SecretStore | undefined,
): { record: MethodVersionRecord; created: boolean } {
  const { pack, raw } = readPackFile(params.path);
  // SM-35 : l'import rejuge la signature (jamais l'aperçu seul) ; fausse ou retirée : refus avant toute écriture.
  judgePack(s, secrets, raw, pack.author);
  if (pack.checksum !== params.checksum) {
    throw new PosError('CONFLICT', 'Le fichier a changé depuis son aperçu : relisez-le avant de l’importer.');
  }
  let def: MethodDefinition = pack.method;
  if (params.targetKey !== undefined && params.targetKey !== def.key) {
    if (!METHOD_KEY_PATTERN.test(params.targetKey)) {
      throw new PosError('VALIDATION', 'Nom court de méthode invalide : minuscules, chiffres, « _ » et « . », commençant par une lettre.');
    }
    if (params.targetKey.startsWith('builtin.')) {
      throw new PosError('VALIDATION', 'Le préfixe « builtin. » est réservé aux méthodes fournies avec le logiciel.');
    }
    if (isLibraryKey(params.targetKey)) {
      throw new PosError('VALIDATION', 'Le préfixe « pret. » est réservé aux méthodes prêtes à l’emploi.');
    }
    // STU-01 (audit du 21/12/2026) : « Importer sous un autre nom court » crée une méthode distincte, jamais une version de plus d'une
    // autre méthode de l'espace (ce serait contourner la confirmation d'une nouvelle version d'origine non garantie).
    if (s.methods.list({ includeDrafts: true }).some((m) => m.key === params.targetKey) || s.db.get('SELECT 1 AS x FROM method_draft_archive WHERE method_key = ? LIMIT 1', params.targetKey)) {
      throw new PosError('CONFLICT', `Le nom court « ${params.targetKey} » est déjà utilisé dans cet Espace de travail : choisissez un nom court nouveau, la méthode importée devient une méthode distincte.`, { key: params.targetKey });
    }
    def = { ...def, key: params.targetKey };
  }
  const v = validateMethodDefinition(def);
  if (!v.ok) throw new PosError('VALIDATION', 'La méthode contenue dans le fichier de méthode contient des erreurs : elle ne peut pas être importée.', v.issues);
  const origin = originOf(pack);
  // Collisions (SM-18) : sous la clé choisie, d'après l'identité du fichier. Aucune version n'est jamais remplacée.
  const state = installState(s, def, checksumOf(def), origin.uid);
  // Déjà présente à l'identique : rien n'est écrit, rien n'est jugé (l'aperçu ne la juge pas non plus).
  if (state.install === 'identical') {
    return carriesOrigin(origin) ? { record: s.methods.get(def.key, def.version), created: false } : s.methods.importDefinition(def);
  }
  const checks = packChecks(s, pack, def);
  if (checks.blocking.length > 0) {
    throw new PosError('VALIDATION', 'Un modèle de document de cet Espace de travail n’a pas le contenu attendu par cette méthode : elle ne peut pas être importée.', checks.blocking);
  }
  // Clé réservée : refus de validation, comme avant ; vraie collision : refus de conflit. Rien n'est écrit.
  if (state.install === 'reserved') throw new PosError('VALIDATION', state.message);
  if (state.install === 'conflict') throw new PosError('CONFLICT', state.message, { key: def.key, version: def.version });
  if (!carriesOrigin(origin)) {
    // Enveloppe 1 (ou enveloppe 2 sans origine) : l'écriture d'avant, par le noyau — le noyau refuse tout remplacement.
    return s.methods.importDefinition(def);
  }
  return writeWithOrigin(s, def, origin, state.facts);
}

/**
 * Écriture d'une version importée avec son origine (SM-18) : identité, note de version, « À quels projets », filiation. Le noyau
 * (`methods.importDefinition`) ne les reçoit pas et le déclencheur d'immuabilité interdit de les poser après l'insertion d'une
 * version publiée : l'insertion est faite ici, avec les mêmes gardes (bornes, barre unique), en une transaction (Demande D1 de la fiche :
 * une provenance facultative de `methods.importDefinition` la remplacera). Locale : jamais répliquée.
 */
function writeWithOrigin(
  s: WorkspaceSession,
  def: MethodDefinition,
  origin: ReturnType<typeof originOf>,
  facts: CollisionFacts,
): { record: MethodVersionRecord; created: boolean } {
  return s.tx(() => {
    const issues = [...methodBoundIssues(def), ...s.methods.barIssues(def)];
    if (issues.length) throw new PosError('VALIDATION', 'Cette méthode contient des erreurs : elle ne peut pas être importée.', issues);
    const keyPresent = facts.sameKey.length > 0;
    // Identité : celle de l'espace pour une clé déjà présente (nouvelle version, ou règle d'avant si elle manque d'un côté) ; celle du
    // fichier pour une clé neuve. Filiation : portée par toutes les versions d'une clé, reprise de la clé existante.
    const uid = keyPresent ? facts.uidOfKey : origin.uid;
    const existing = keyPresent ? s.db.get<{ derived_from_key: string | null; derived_from_version: string | null }>('SELECT derived_from_key, derived_from_version FROM method_versions WHERE method_key = ? LIMIT 1', def.key) : undefined;
    const derivedKey = keyPresent ? (existing?.derived_from_key ?? null) : (origin.derivedFrom?.key ?? null);
    const derivedVersion = keyPresent ? (existing?.derived_from_version ?? null) : (origin.derivedFrom?.version ?? null);
    const checksum = checksumOf(def);
    const now = s.now();
    s.db.run(
      `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by, derived_from_key, derived_from_version, release_note, applies_to, method_uid)
       VALUES (?, ?, 'published', 'imported', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      def.key,
      def.version,
      def.name,
      def.description,
      JSON.stringify(def),
      checksum,
      now,
      s.actor.name,
      now,
      s.actor.name,
      derivedKey,
      derivedVersion,
      origin.note === '' ? null : origin.note,
      origin.appliesTo === '' ? null : origin.appliesTo,
      uid,
    );
    s.record({ projectId: null, entityKind: 'method', entityId: `${def.key}@${def.version}`, action: 'imported', data: { checksum } });
    return { record: s.methods.get(def.key, def.version), created: true };
  });
}
