/**
 * Échange de méthodes par fichier (UC-13) : export d'une version publiée dans un pack
 * « project-os/method-pack » v1, aperçu et import sans remplacement silencieux.
 * Seuls les fichiers explicitement choisis par l'utilisateur sont lus ou écrits.
 */
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { PackInstallState, PackPreview } from '../../../core/contracts/api/studio';
import type { MethodVersionRecord } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { METHOD_KEY_PATTERN, type MethodDefinition } from '../../../core/contracts/method';
import { newId } from '../../../core/domain/ids';
import { METHOD_WRITE_LIMITS, methodBoundIssues, validateMethodDefinition } from '../../../core/domain/method-validation';
import { jsonByteLength } from '../../../core/contracts/api/common';
import { METHOD_PACK_MAX_BYTES, buildPack, parsePack, serializePack, type ParsedPack } from '../../../core/studio/pack';
import { simulateMethod } from '../../../core/studio/simulation';
import { isLibraryKey, matchesLibrary } from '../../../core/studio/library';
import { checksumOf } from '../../util/hash';
import { logTech } from '../../app/tech-log';
import { UNKNOWN_FORMAT_SENTENCE } from '../../../core/domain/method-reader';
import { refuseInsideDirectory, requireAbsolute } from '../../util/paths';
import type { WorkspaceSession } from '../../workspace/session';

/** Chemin donné en exemple quand un chemin complet est attendu. */
const PACK_PATH_EXAMPLE = 'C:\\Dossier\\methode.json';

export function exportPack(
  s: WorkspaceSession,
  softwareName: string,
  params: { key: string; version: string; path: string; overwrite?: boolean | undefined; anonymous?: boolean | undefined; forArchive?: string | undefined },
): { path: string; checksum: string; bytes: number } {
  const record = s.methods.get(params.key, params.version);
  if (record.status === 'draft') {
    throw new PosError('VALIDATION', 'Seule une version publiée peut être exportée : publiez d’abord ce brouillon.');
  }
  // Export borné (SM-04, ARB-I-19) : de 1,75 à 10 Mio, une version reste lisible mais ne s'exporte pas.
  const definitionBytes = jsonByteLength(record.definition);
  if (definitionBytes !== null && definitionBytes > METHOD_WRITE_LIMITS.definitionBytes) {
    throw new PosError(
      'VALIDATION',
      `Cette version pèse ${(definitionBytes / 1024 / 1024).toFixed(2).replace('.', ',')} Mio : elle reste lisible dans l’espace, mais elle est trop volumineuse pour être exportée (1,75 Mio au plus).`,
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
    if (statSync(path).isDirectory()) throw new PosError('VALIDATION', 'Le chemin indiqué est un dossier : ajoutez un nom de fichier.');
    if (!params.overwrite) throw new PosError('CONFLICT', `Le fichier existe déjà : ${path}`, { path });
  }
  const pack = buildPack(
    record.definition,
    { author: params.anonymous ? '' : s.actor.name, exportedAt: s.now(), software: { name: softwareName, version: s.appVersion } },
    checksumOf,
  );
  const text = serializePack(pack);
  if (Buffer.byteLength(text, 'utf8') > METHOD_PACK_MAX_BYTES) {
    throw new PosError('VALIDATION', `Le fichier exporté dépasserait la taille maximale d’un pack (${METHOD_PACK_MAX_BYTES / 1024 / 1024} Mio) : cette version ne peut pas être exportée.`);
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
  return { path, checksum: pack.checksum, bytes: Buffer.byteLength(text, 'utf8') };
}

/**
 * Lecture d'un fichier de méthode pour l'aperçu ou l'import. Une définition d'un format inconnu de ce poste (phrase unique de `parsePack`, SM-13) laisse
 * UNE ligne `METHOD_FORMAT_UNKNOWN` au journal technique, avec la seule méthode d'API (SM-13, étape 2-T, faite par ORCH à l'intégration g31) : ni chemin,
 * ni nom, ni valeur du fichier.
 */
function readPackFileFor(method: 'studio.readPack' | 'studio.importPack', path: string): ParsedPack {
  try {
    return readPackFile(path);
  } catch (e) {
    if (PosError.is(e) && e.message === UNKNOWN_FORMAT_SENTENCE) logTech({ code: 'METHOD_FORMAT_UNKNOWN', method });
    throw e;
  }
}

function readPackFile(path: string): ParsedPack {
  const abs = requireAbsolute(path, PACK_PATH_EXAMPLE);
  if (!existsSync(abs) || !statSync(abs).isFile()) throw new PosError('NOT_FOUND', `Fichier introuvable : ${abs}`);
  if (statSync(abs).size > METHOD_PACK_MAX_BYTES) {
    throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale d’un pack (${METHOD_PACK_MAX_BYTES / 1024 / 1024} Mo).`);
  }
  let text: string;
  try {
    text = readFileSync(abs, 'utf8');
  } catch (e) {
    throw new PosError('INTERNAL', `Impossible de lire le fichier : ${(e as Error).message}`);
  }
  return parsePack(text, checksumOf);
}

function installState(s: WorkspaceSession, def: MethodDefinition): { install: PackInstallState; message: string } {
  if (isLibraryKey(def.key) && !matchesLibrary(def)) {
    // Méthode prête à l'emploi falsifiée ou inconnue de cette installation : refusée (une extension aussi, par `plan.ts`).
    return {
      install: 'reserved',
      message: 'Le préfixe « pret. » est réservé aux méthodes prêtes à l’emploi de cette installation : importez la méthode sous une autre clé.',
    };
  }
  if (def.key.startsWith('builtin.')) {
    const existing = s.methods.list({ includeDrafts: true }).find((m) => m.key === def.key && m.version === def.version);
    if (existing && s.methods.get(def.key, def.version).checksum === checksumOf(def)) {
      return { install: 'identical', message: 'Cette méthode fournie est déjà présente à l’identique : l’import ne changera rien.' };
    }
    return {
      install: 'reserved',
      message: 'Le préfixe « builtin. » est réservé aux méthodes fournies avec le logiciel : importez la méthode sous une autre clé.',
    };
  }
  const existing = s.methods.list({ includeDrafts: true }).find((m) => m.key === def.key && m.version === def.version);
  if (!existing) return { install: 'absent', message: `La version ${def.version} de « ${def.key} » sera ajoutée à l’espace, publiée et non modifiable.` };
  const record = s.methods.get(def.key, def.version);
  if (record.status === 'draft') {
    return {
      install: 'conflict',
      message: `Un brouillon ${def.key} ${def.version} existe dans cet espace : il n’est pas remplacé. Importez sous une autre clé, ou supprimez ou renumérotez le brouillon.`,
    };
  }
  if (record.checksum === checksumOf(def)) {
    return { install: 'identical', message: `La version ${def.version} de « ${def.key} » est déjà présente à l’identique : l’import ne changera rien.` };
  }
  return {
    install: 'conflict',
    message: `La version ${def.version} de « ${def.key} » existe déjà dans cet espace avec un contenu différent : elle ne sera jamais remplacée. Importez sous une autre clé.`,
  };
}

function suggestKey(s: WorkspaceSession, key: string): string {
  const taken = new Set(s.methods.list({ includeDrafts: true }).map((m) => m.key));
  const base = key.startsWith('builtin.') ? `user.${key.slice('builtin.'.length)}` : isLibraryKey(key) ? `user.${key.slice('pret.'.length)}` : `${key}_importee`;
  let candidate = base;
  for (let i = 2; taken.has(candidate); i++) candidate = `${base}_${i}`;
  return candidate;
}

export function readPack(s: WorkspaceSession, path: string): PackPreview {
  const { pack, issues } = readPackFileFor('studio.readPack', path);
  const def = pack.method;
  const { install, message } = installState(s, def);
  // Mêmes bornes et même barre que l'import (SM-04) : l'aperçu dit ce que l'import refuserait. Une méthode déjà en place à l'identique
  // n'est pas jugée (elle ne s'importe pas).
  const previewIssues = issues.length > 0 || install === 'identical' ? issues : [...methodBoundIssues(def), ...s.methods.barIssues(def)];
  const installedVersions = s.methods
    .list({ includeDrafts: true })
    .filter((m) => m.key === def.key)
    .map((m) => ({ version: m.version, status: m.status, origin: m.origin, checksum: s.methods.get(m.key, m.version).checksum }));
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
    suggestedKey: install === 'conflict' || install === 'reserved' ? suggestKey(s, def.key) : null,
    ...(previewIssues.length === 0 ? { definition: def } : {}),
  };
}

export function importPack(
  s: WorkspaceSession,
  params: { path: string; checksum: string; targetKey?: string | undefined },
): { record: MethodVersionRecord; created: boolean } {
  const { pack } = readPackFileFor('studio.importPack', params.path);
  if (pack.checksum !== params.checksum) {
    throw new PosError('CONFLICT', 'Le fichier a changé depuis son aperçu : relisez-le avant de l’importer.');
  }
  let def: MethodDefinition = pack.method;
  if (params.targetKey !== undefined && params.targetKey !== def.key) {
    if (!METHOD_KEY_PATTERN.test(params.targetKey)) {
      throw new PosError('VALIDATION', 'Clé de méthode invalide : minuscules, chiffres, « _ » et « . », commençant par une lettre.');
    }
    if (params.targetKey.startsWith('builtin.')) {
      throw new PosError('VALIDATION', 'Le préfixe « builtin. » est réservé aux méthodes fournies avec le logiciel.');
    }
    if (isLibraryKey(params.targetKey)) {
      throw new PosError('VALIDATION', 'Le préfixe « pret. » est réservé aux méthodes prêtes à l’emploi.');
    }
    def = { ...def, key: params.targetKey };
  }
  const v = validateMethodDefinition(def);
  if (!v.ok) throw new PosError('VALIDATION', 'La méthode contenue dans le pack contient des erreurs : elle ne peut pas être importée.', v.issues);
  // Le noyau refuse tout remplacement : identique → sans effet ; différent → CONFLICT.
  return s.methods.importDefinition(def);
}
