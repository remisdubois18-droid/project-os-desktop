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
 * méthode au format 2 s'exporte en enveloppe `formatVersion` 2, mêmes membres (SM-18 l'étendra). Une installation plus ancienne
 * refuse l'enveloppe 2 par son message « version plus récente ». Enveloppe et définition doivent s'accorder (1 avec une
 * méthode au format 1, 2 avec une méthode au format 2).
 */
import { z } from 'zod';
import { PosError, type Issue } from '../contracts/errors';
import type { MethodDefinition } from '../contracts/method';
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
/** Dépendance d'un fichier de méthode (SM-18) : le modèle de document d'un type, par son empreinte. */
export interface PackDependency {
  kind: 'document_template';
  typeKey: string;
  sha256: string;
}
/** Membres propres à l'enveloppe 2 (SM-18) ; absents de l'enveloppe 1. */
export interface PackV2Members {
  requires: { methodFormat: number; modules: string[] };
  methodChecksum: string;
  release: { publishedAt: string | null; note: string };
  about: { appliesTo: string };
  lineage: { uid: string | null; derivedFrom: { key: string; version: string | null } | null };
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

export function buildPack(definition: MethodDefinition, meta: PackMeta, checksumOf: ChecksumFn): MethodPack {
  return {
    format: METHOD_PACK_FORMAT,
    formatVersion: envelopeOf(definition),
    exportedAt: meta.exportedAt,
    author: meta.author,
    software: { ...meta.software },
    checksum: checksumOf(definition),
    method: definition,
    dependencies: [],
  };
}

/** Texte du fichier : JSON indenté, lisible et comparable ligne à ligne. */
export function serializePack(pack: MethodPack): string {
  return `${JSON.stringify(pack, null, 2)}\n`;
}

export interface ParsedPack {
  pack: MethodPack;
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
    throw new PosError('VALIDATION', 'Le fichier n’est pas un pack de méthode lisible (JSON invalide).');
  }
  // Garde d'entrée (SM-04) avant zod : profondeur, clés `__proto__`, `constructor`, `prototype` (phrase française, jamais INTERNAL).
  assertGuardedJson(raw);
  const head = raw as { format?: unknown; formatVersion?: unknown } | null;
  if (typeof head !== 'object' || head === null || head.format !== METHOD_PACK_FORMAT) {
    throw new PosError('VALIDATION', 'Ce fichier n’est pas un pack de méthode Project OS.');
  }
  if (typeof head.formatVersion === 'number' && head.formatVersion > METHOD_PACK_FORMAT_VERSION_MAX) {
    throw new PosError(
      'VALIDATION',
      `Ce pack a été créé par une version plus récente du logiciel (format ${head.formatVersion}) : mettez à jour Project OS pour l’importer.`,
    );
  }
  const parsed = MethodPackSchema.safeParse(raw);
  if (!parsed.success) {
    throw new PosError(
      'VALIDATION',
      'Le pack de méthode est mal formé.',
      parsed.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })),
    );
  }
  const pack = parsed.data;
  if (checksumOf(pack.method) !== pack.checksum) {
    throw new PosError(
      'VALIDATION',
      'Le pack a été modifié après son export (code de contrôle invalide) : il n’est pas importé. Demandez un nouvel export à son auteur.',
    );
  }
  if (pack.dependencies.length > 0) {
    throw new PosError(
      'VALIDATION',
      'Ce pack déclare des dépendances (modèles documentaires) que cette version du logiciel ne sait pas encore importer.',
    );
  }
  const v = validateMethodDefinition(pack.method);
  // Format de définition inconnu de ce poste (marqueur du lecteur, jamais une comparaison de texte) : la phrase unique, seule.
  if (!v.ok && v.unknownFormat) throw new PosError('VALIDATION', UNKNOWN_FORMAT_SENTENCE);
  if (!v.definition) {
    throw new PosError('VALIDATION', 'La méthode contenue dans le pack est mal formée.', v.issues);
  }
  // Enveloppe et définition s'accordent : 1 avec une méthode au format 1, 2 avec une méthode au format 2.
  if (envelopeOf(v.definition) !== pack.formatVersion) throw new PosError('VALIDATION', 'Le pack de méthode est mal formé.');
  return { pack: { ...pack, method: v.definition }, issues: v.issues };
}
