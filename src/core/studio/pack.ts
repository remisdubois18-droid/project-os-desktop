/**
 * Pack de méthode (UC-13) : enveloppe « project-os/method-pack » v1 d'une version publiée,
 * échangeable par fichier entre espaces et postes.
 *
 * {
 *   "format": "project-os/method-pack", "formatVersion": 1,
 *   "exportedAt": "2026-09-26T10:00:00.000Z", "author": "Nom de l'auteur de l'export",
 *   "software": { "name": "Project OS", "version": "0.1.0" },
 *   "checksum": "<SHA-256 du JSON canonique de method>",
 *   "method": { …définition project-os/method v1… },
 *   "dependencies": []   // réservé aux futurs modèles documentaires : vide en v1
 * }
 *
 * L'empreinte est calculée par l'appelant (fonction injectée) : le noyau pur n'embarque pas
 * de primitive cryptographique. C'est la même empreinte que celle des versions stockées.
 *
 * Enveloppe 1 ou 2 (SM-13, ADR-0019) : une méthode au format 1 s'exporte en enveloppe 1, octet pour octet comme avant ; une
 * méthode au format 2 s'exporte en enveloppe `formatVersion` 2. Une installation plus ancienne refuse l'enveloppe 2 par son
 * message « version plus récente ». Enveloppe et définition doivent s'accorder (1 avec une méthode au format 1, 2 avec une
 * méthode au format 2).
 *
 * Enveloppe 2 complète (SM-18, §27) : `requires` (format de méthode, modules), `methodChecksum` (empreinte de la méthode, celle de la
 * version stockée), `release` (date de publication, note), `about.appliesTo`, `lineage` (identité, filiation), `dependencies` (modèles de
 * documents, par empreinte) ; `checksum` couvre TOUTE l'enveloppe (sans lui-même) : une note, une identité ou un nom retouchés à la
 * main sont refusés comme une définition retouchée. Le nom de la personne qui exporte reste `author` (un seul membre, comme en
 * enveloppe 1) ; vide avec « Exporter sans mon nom ».
 */
import { z } from 'zod';
import { METHOD_APPLIES_TO_MAX, METHOD_RELEASE_NOTE_MAX } from '../contracts/api/core';
import { PosError, type Issue } from '../contracts/errors';
import { METHOD_FORMAT_VERSION_MAX, type MethodDefinition } from '../contracts/method';
import { UUID_PATTERN } from '../domain/ids';
import { assertGuardedJson } from '../domain/input-guard';
import { UNKNOWN_FORMAT_SENTENCE } from '../domain/method-reader';
import { validateMethodDefinition } from '../domain/method-validation';

export const METHOD_PACK_FORMAT = 'project-os/method-pack' as const;
export const METHOD_PACK_FORMAT_VERSION = 1 as const;
/** Plus grande version d'enveloppe lue par cette version du logiciel (SM-13) : l'enveloppe 2 porte une méthode au format 2. */
export const METHOD_PACK_FORMAT_VERSION_MAX = 2 as const;
/** Taille maximale acceptée pour un fichier de pack. */
export const METHOD_PACK_MAX_BYTES = 5 * 1024 * 1024;

export const MethodPackSchema = z.strictObject({
  format: z.literal(METHOD_PACK_FORMAT),
  formatVersion: z.union([z.literal(METHOD_PACK_FORMAT_VERSION), z.literal(METHOD_PACK_FORMAT_VERSION_MAX)]),
  exportedAt: z.string().min(1).max(64),
  author: z.string().max(200),
  software: z.strictObject({ name: z.string().max(120), version: z.string().max(64) }),
  checksum: z.string().regex(/^[0-9a-f]{64}$/, 'Code de contrôle SHA-256 attendu.'),
  method: z.unknown(),
  dependencies: z.array(z.unknown()),
});
const sha256Schema = z.string().regex(/^[0-9a-f]{64}$/, 'Code de contrôle SHA-256 attendu.');
const PackDependencySchema = z.strictObject({ kind: z.literal('document_template'), typeKey: z.string().min(1).max(120), sha256: sha256Schema, deliverable: z.string().min(1).max(120).optional() });
/** Enveloppe 2 (SM-18) : tous les membres, dans la forme stricte (un membre inconnu fait un fichier « mal formé »). */
export const MethodPackV2Schema = z.strictObject({
  format: z.literal(METHOD_PACK_FORMAT),
  formatVersion: z.literal(METHOD_PACK_FORMAT_VERSION_MAX),
  exportedAt: z.string().min(1).max(64),
  author: z.string().max(200),
  software: z.strictObject({ name: z.string().max(120), version: z.string().max(64) }),
  requires: z.strictObject({ methodFormat: z.number().int().min(1).max(1000), modules: z.array(z.string().min(1).max(64)).max(64) }),
  method: z.unknown(),
  methodChecksum: sha256Schema,
  release: z.strictObject({ publishedAt: z.string().min(1).max(64).nullable(), note: z.string().max(METHOD_RELEASE_NOTE_MAX) }),
  about: z.strictObject({ appliesTo: z.string().max(METHOD_APPLIES_TO_MAX) }),
  lineage: z.strictObject({
    uid: z.string().regex(UUID_PATTERN).nullable(),
    derivedFrom: z.strictObject({ key: z.string().min(1).max(120), version: z.string().min(1).max(32).nullable() }).nullable(),
  }),
  dependencies: z.array(PackDependencySchema).max(200),
  checksum: sha256Schema,
  /** SM-35 : membre facultatif, jugé à part (F1B) ; mal formé, il est « invalide » et le fichier est refusé, jamais ignoré. */
  signature: z.unknown().optional(),
});

/** Phrase du fichier abîmé ou modifié (SM-18, critère (2), ARB-I-24) : JSON illisible et empreinte qui ne s'accorde plus. */
export const PACK_ALTERED_SENTENCE = 'Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié.';

/** Dépendance d'un fichier de méthode (SM-18) : le modèle de document d'un type, par son empreinte. */
export interface PackDependency {
  kind: 'document_template';
  typeKey: string;
  sha256: string;
  /** SM-19 : document attendu auquel le modèle est rattaché (lien du module Documents) ; absent = rattaché à la sorte seule. */
  deliverable?: string;
}
/** Membres propres à l'enveloppe 2 (SM-18) ; absents de l'enveloppe 1. */
export interface PackV2Members {
  requires: { methodFormat: number; modules: string[] };
  methodChecksum: string;
  release: { publishedAt: string | null; note: string };
  about: { appliesTo: string };
  lineage: { uid: string | null; derivedFrom: { key: string; version: string | null } | null };
  /** SM-35 : signature facultative de l'enveloppe 2 (membre du fichier de projet, F1B). Absente = fichier non signé. */
  signature: unknown;
}
export type MethodPack = Omit<z.infer<typeof MethodPackSchema>, 'method' | 'dependencies'> & { method: MethodDefinition; dependencies: unknown[] } & Partial<PackV2Members>;

export type ChecksumFn = (value: unknown) => string;

/** Ce que l'enveloppe 2 ajoute (SM-18) ; chaque membre est facultatif : sans lui, la valeur « vide » du format. */
export interface PackV2Meta {
  uid: string | null;
  derivedFrom: { key: string; version: string | null } | null;
  note: string;
  appliesTo: string;
  publishedAt: string | null;
  dependencies: PackDependency[];
}

export interface PackMeta {
  author: string;
  exportedAt: string;
  software: { name: string; version: string };
  /** Enveloppe 2 seulement ; ignoré pour une méthode au format 1. */
  v2?: Partial<PackV2Meta>;
}

/** Version d'enveloppe qui porte cette définition : 2 pour une méthode au format 2, sinon 1. */
function envelopeOf(definition: MethodDefinition): 1 | 2 {
  return definition.formatVersion === 2 ? METHOD_PACK_FORMAT_VERSION_MAX : METHOD_PACK_FORMAT_VERSION;
}

/** Modules dont la méthode porte la configuration (hors éléments de départ, propres au noyau), dans l'ordre alphabétique. */
function moduleIds(definition: MethodDefinition): string[] {
  return Object.keys(definition.modules ?? {})
    .filter((id) => id !== 'starter')
    .sort();
}

export function buildPack(definition: MethodDefinition, meta: PackMeta, checksumOf: ChecksumFn): MethodPack {
  if (envelopeOf(definition) === METHOD_PACK_FORMAT_VERSION) {
    // Enveloppe 1 : inchangée à l'octet (membres, ordre, empreinte de la définition seule) ; un poste « avant Studio » la lit.
    return {
      format: METHOD_PACK_FORMAT,
      formatVersion: METHOD_PACK_FORMAT_VERSION,
      exportedAt: meta.exportedAt,
      author: meta.author,
      software: { ...meta.software },
      checksum: checksumOf(definition),
      method: definition,
      dependencies: [],
    };
  }
  const v2 = meta.v2 ?? {};
  const body = {
    format: METHOD_PACK_FORMAT,
    formatVersion: METHOD_PACK_FORMAT_VERSION_MAX,
    exportedAt: meta.exportedAt,
    author: meta.author,
    software: { ...meta.software },
    requires: { methodFormat: METHOD_FORMAT_VERSION_MAX, modules: moduleIds(definition) },
    method: definition,
    methodChecksum: checksumOf(definition),
    release: { publishedAt: v2.publishedAt ?? null, note: v2.note ?? '' },
    about: { appliesTo: v2.appliesTo ?? '' },
    lineage: { uid: v2.uid ?? null, derivedFrom: v2.derivedFrom ?? null },
    dependencies: (v2.dependencies ?? []).map((d) => ({ kind: d.kind, typeKey: d.typeKey, sha256: d.sha256, ...(d.deliverable !== undefined ? { deliverable: d.deliverable } : {}) })),
  };
  // L'empreinte couvre toute l'enveloppe, sans elle-même.
  return { ...body, checksum: checksumOf(body) };
}

/** Texte du fichier : JSON indenté, lisible et comparable ligne à ligne. */
export function serializePack(pack: MethodPack): string {
  return `${JSON.stringify(pack, null, 2)}\n`;
}

export interface ParsedPack {
  pack: MethodPack;
  /** SM-35 : le fichier tel que lu (JSON gardé, avant normalisation de la définition) : ce que la signature couvre. */
  raw: Record<string, unknown>;
  /** Problèmes de validation de la définition (vide si la méthode est publiable). */
  issues: Issue[];
}

/**
 * Lit et vérifie un pack : JSON, format, version de format, intégrité (empreinte), dépendances,
 * structure de la définition. Lève une `PosError` VALIDATION explicite si le pack est inexploitable ;
 * retourne les problèmes de cohérence de la méthode sans lever (ils sont montrés dans l'aperçu).
 */
export function parsePack(text: string, checksumOf: ChecksumFn): ParsedPack {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    // Un fichier coupé ou abîmé : la même phrase qu'un fichier modifié (SM-18, critère (2)).
    throw new PosError('VALIDATION', PACK_ALTERED_SENTENCE);
  }
  // Garde d'entrée (SM-04) avant zod : profondeur, clés `__proto__`, `constructor`, `prototype` (phrase française, jamais INTERNAL).
  assertGuardedJson(raw);
  const head = raw as { format?: unknown; formatVersion?: unknown; requires?: { methodFormat?: unknown } } | null;
  if (typeof head !== 'object' || head === null || head.format !== METHOD_PACK_FORMAT) {
    throw new PosError('VALIDATION', 'Ce fichier n’est pas un fichier de méthode Project OS.');
  }
  // Version : une enveloppe, ou un format de méthode exigé, plus récents que ce poste : la phrase unique d'ARB-I-24 (SM-18, critère (3)).
  const requiredFormat = head.requires?.methodFormat;
  if (
    (typeof head.formatVersion === 'number' && head.formatVersion > METHOD_PACK_FORMAT_VERSION_MAX) ||
    (typeof requiredFormat === 'number' && requiredFormat > METHOD_FORMAT_VERSION_MAX)
  ) {
    throw new PosError('VALIDATION', UNKNOWN_FORMAT_SENTENCE);
  }
  const schema = head.formatVersion === METHOD_PACK_FORMAT_VERSION_MAX ? MethodPackV2Schema : MethodPackSchema;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new PosError(
      'VALIDATION',
      'Le fichier de méthode est mal formé.',
      parsed.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })),
    );
  }
  const pack = parsed.data as MethodPack;
  if (pack.formatVersion === METHOD_PACK_FORMAT_VERSION_MAX) {
    // Enveloppe 2 : l'empreinte couvre tout, la méthode garde la sienne.
    // SM-35 : le code de contrôle ne couvre pas le membre `signature` (un fichier signé et le même non signé ont le même code).
    const { checksum, signature: _signature, ...body } = pack as MethodPack & { checksum: string };
    void _signature;
    if (checksumOf(body) !== checksum || checksumOf(pack.method) !== pack.methodChecksum) throw new PosError('VALIDATION', PACK_ALTERED_SENTENCE);
  } else {
    if (checksumOf(pack.method) !== pack.checksum) throw new PosError('VALIDATION', PACK_ALTERED_SENTENCE);
    if (pack.dependencies.length > 0) {
      throw new PosError(
        'VALIDATION',
        'Ce fichier de méthode déclare des dépendances (modèles documentaires) que cette version du logiciel ne sait pas encore importer.',
      );
    }
  }
  const v = validateMethodDefinition(pack.method);
  // Format de définition inconnu de ce poste (marqueur du lecteur, jamais une comparaison de texte) : la phrase unique, seule.
  if (!v.ok && v.unknownFormat) throw new PosError('VALIDATION', UNKNOWN_FORMAT_SENTENCE);
  if (!v.definition) {
    throw new PosError('VALIDATION', 'La méthode contenue dans le fichier de méthode est mal formée.', v.issues);
  }
  // Enveloppe et définition s'accordent : 1 avec une méthode au format 1, 2 avec une méthode au format 2.
  if (envelopeOf(v.definition) !== pack.formatVersion) throw new PosError('VALIDATION', 'Le fichier de méthode est mal formé.');
  return { pack: { ...pack, method: v.definition }, raw: raw as Record<string, unknown>, issues: v.issues };
}

/** SM-35 : le fichier avec son membre `signature`, posé en dernier (le code de contrôle, lui, ne change pas). Enveloppe 2 seulement. */
export function withSignature(pack: MethodPack, member: unknown): MethodPack {
  if (pack.formatVersion !== METHOD_PACK_FORMAT_VERSION_MAX) throw new PosError('VALIDATION', PACK_V1_NOT_SIGNABLE_SENTENCE);
  return { ...pack, signature: member };
}

/** Une méthode au format 1 se garde en enveloppe 1 inchangée : elle ne se signe pas (même règle que le fichier de projet en version 1). */
export const PACK_V1_NOT_SIGNABLE_SENTENCE = 'Cette méthode est au format 1 : ce format ne se signe pas. Exportez-la sans signature. Rien n’a été écrit.';

/** Phrase de l'aperçu pour un fichier de méthode, d'après le jugement de F1B (états `mine`, `recognized`, `unknown`, `unsigned`). */
export function packSignatureSentence(view: { state: string; short: string | null; name: string }): string {
  const who = view.name === '' ? 'une personne qui n’a pas donné son nom' : view.name;
  const computer = view.short === null ? '' : ` (ordinateur ${view.short})`;
  switch (view.state) {
    case 'mine':
      return `Signé par cet ordinateur${computer}.`;
    case 'recognized':
      return `Signé par ${who}, personne reconnue sur ce poste${computer}.`;
    case 'unknown':
      return `Signé par ${who} (nom écrit dans le fichier, non vérifié), que ce poste ne connaît pas${computer}. Vérifiez qui l’a fait avant d’importer.`;
    default:
      return 'Ce fichier n’est pas signé : personne ne garantit d’où il vient. Il peut être importé.';
  }
}
