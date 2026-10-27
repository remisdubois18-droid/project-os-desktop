/**
 * CONTRAT DE MODULE « packs » — responsable : Chantier G — Studio (mission 2, UC-13, écart EC-39 ; décision R-15).
 * Les méthodes de ce module sont préfixées par `packs.`. Seul le responsable du module modifie ce fichier.
 * Packs d'éléments (workflows, formulaires, références de modèles documentaires) créés, versionnés et partagés par les
 * utilisateurs, sans appartenance obligatoire ; importés par copie, jamais par remplacement ; évolution sans effacer ni
 * imposer. Distinct du pack de méthode (`project-os/method-pack`, `studio.*`, coordination). Un pack ne transporte
 * aucun fichier de modèle : il le référence (D3-8, revue A3-GP-1) ; le transport reste l'extension déclarative (N).
 * Format : `project-os/element-pack` v1 (ADR G-2, `src/core/packs/format.ts`).
 */
import { z } from 'zod';
import { KEY_PATTERN, SEMVER_PATTERN } from '../method';
import { ElementPackContentSchema, type ElementPackContent, type TemplateRef } from '../../packs/format';
import { type ModuleApi } from './common';

const pathSchema = z.string().min(1).max(1024);
const packKey = z.string().regex(KEY_PATTERN, 'Clé de pack invalide : minuscules, chiffres et « _ », commençant par une lettre.').max(80);
const version = z.string().regex(SEMVER_PATTERN, 'Version attendue au format MAJEUR.MINEUR.CORRECTIF.');
const ref = z.strictObject({ key: packKey, version });

export const packsParams = {
  /** Versions de packs de la bibliothèque de l'espace (plus récentes d'abord pour une même clé). */
  'packs.list': z.strictObject({}).optional(),
  /** Une version de pack, avec son contenu. */
  'packs.get': ref,
  /**
   * Crée une version de pack depuis des éléments d'une méthode de l'espace (brouillon ou publiée) : workflows (clés),
   * formulaires (clés des types organisés en sections), références de versions de modèles documentaires (dernière
   * version publiée si `versionId` est absent). Refus si la clé et la version existent déjà (jamais de remplacement).
   */
  'packs.create': z.strictObject({
    methodKey: z.string().min(1).max(120),
    methodVersion: z.string().min(1).max(32),
    key: packKey,
    version,
    name: z.string().trim().min(1, 'Nom obligatoire.').max(120),
    description: z.string().max(2000).optional(),
    /** Auteur libre (peut être vide) ; aucune appartenance n'est exigée. */
    author: z.string().max(200).optional(),
    workflows: z.array(z.string().min(1).max(80)).max(50),
    forms: z.array(z.string().min(1).max(80)).max(50),
    templates: z.array(z.strictObject({ templateId: z.string().min(1).max(64), versionId: z.string().min(1).max(64).optional() })).max(100),
  }),
  /**
   * Écrit une version de pack dans un fichier choisi par l'utilisateur (hors du dossier de l'espace) ; un fichier
   * existant n'est remplacé que si la personne l'a confirmé dans la fenêtre d'enregistrement (`overwrite`, venu de
   * `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`), de façon atomique ; dossier de
   * destination absent : refus.
   */
  'packs.export': z.strictObject({ key: packKey, version, path: pathSchema, overwrite: z.boolean().optional() }),
  /** Lit et vérifie un fichier de pack, sans rien modifier : aperçu, situation dans la bibliothèque. */
  'packs.read': z.strictObject({ path: pathSchema }),
  /**
   * Importe par copie le pack lu au préalable (`checksum` vu à l'aperçu : refus si le fichier a changé). Une version
   * déjà présente à l'identique ne change rien ; présente avec un autre contenu : refus, sauf import sous `targetKey`.
   */
  'packs.import': z
    .strictObject({
      path: pathSchema,
      checksum: z.string().regex(/^[0-9a-f]{64}$/),
      targetKey: packKey.optional(),
      /**
       * Import par l'installation d'une extension (mission 3 de G, contrat écrit dans la fiche G pour N) : provenance
       * tracée ; une version présente avec un autre contenu est refusée (jamais de copie sous une autre clé).
       */
      via: z.strictObject({ extensionId: z.string().min(1).max(120), extensionVersion: z.string().min(1).max(64) }).optional(),
    })
    .refine((p) => !(p.targetKey && p.via), { message: 'Une extension n’importe pas de copie sous une autre clé (targetKey et via ne se combinent pas).' }),
  /**
   * **Méthode interne de rejeu** (DOC-3) : écrit une version de pack complète
   * reçue d'un autre poste (clé, version, contenu, somme de contrôle, origine, provenance), avec l'heure et l'auteur de
   * l'opération. `packs.create` et `packs.import` se journaliseront sous ce nom ; `packs.import` ne portera plus de `path`
   * (le pack lu est déjà dans les paramètres). Un appel direct est refusé (règle 5 de `docs/CONTRACTS.md`).
   */
  'packs.record': z.strictObject({
    key: packKey,
    version,
    name: z.string().trim().min(1).max(120),
    description: z.string().max(2000),
    author: z.string().max(200),
    createdAt: z.string().min(1).max(40),
    software: z.strictObject({ name: z.string().min(1).max(120), version: z.string().min(1).max(64) }),
    checksum: z.string().regex(/^[0-9a-f]{64}$/),
    content: ElementPackContentSchema,
    origin: z.enum(['created', 'imported']),
    source: z.strictObject({ kind: z.literal('extension'), extensionId: z.string().min(1).max(120), extensionVersion: z.string().min(1).max(64) }).nullable(),
    /** Libellé de l'historique de la version (même texte sur tous les postes : le rejeu n'a pas la lecture d'origine). */
    summary: z.string().min(1).max(500),
  }),
  /** Situation des modèles référencés par une version de pack dans l'espace (lecture seule de `documents.*`). */
  'packs.resolveTemplates': ref,
} as const;

/** Origine d'une version dans la bibliothèque : créée dans cet espace ou importée d'un fichier. */
export type PackOrigin = 'created' | 'imported';

/** Provenance d'une version de la bibliothèque (import par une extension). */
export interface PackSource {
  kind: 'extension';
  extensionId: string;
  extensionVersion: string;
}

export interface PackSummary {
  key: string;
  version: string;
  name: string;
  description: string;
  author: string;
  createdAt: string;
  checksum: string;
  origin: PackOrigin;
  /** Provenance d'une version importée par une extension ; `null` sinon. */
  source: PackSource | null;
  addedAt: string;
  addedBy: string;
  counts: { workflows: number; forms: number; templates: number };
}

export interface PackDetail extends PackSummary {
  content: ElementPackContent;
  software: { name: string; version: string };
}

/** Situation d'une version lue dans un fichier par rapport à la bibliothèque. */
export type PackFileState = 'absent' | 'identical' | 'conflict';

export interface PackFilePreview {
  path: string;
  pack: Omit<PackDetail, 'origin' | 'addedAt' | 'addedBy' | 'source'>;
  state: PackFileState;
  stateMessage: string;
  /** Versions de même clé déjà présentes. */
  installedVersions: string[];
  /** Clé proposée pour importer une copie sans conflit (si `state` vaut `conflict`). */
  suggestedKey: string | null;
}

export interface TemplateCandidate {
  templateId: string;
  templateName: string;
  versionId: string;
  version: number;
  status: 'draft' | 'published';
}

/** Référence de modèle et sa situation : correspondance exacte par empreinte, sinon modèles de même nom à choisir. */
export interface TemplateRefResolution {
  ref: TemplateRef;
  /** Version de modèle de l'espace de même empreinte (correspondance exacte), sinon `null` : « modèle absent ». */
  match: TemplateCandidate | null;
  /** Modèles de même nom (proposés au choix de l'utilisateur, jamais associés automatiquement). */
  sameName: TemplateCandidate[];
}

export interface PacksResults {
  'packs.list': PackSummary[];
  'packs.get': PackDetail;
  'packs.create': PackDetail;
  /** `replaced` : un fichier existant a été remplacé (remplacement confirmé, R-41). */
  'packs.export': { path: string; checksum: string; bytes: number; replaced: boolean };
  'packs.read': PackFilePreview;
  'packs.import': { detail: PackDetail; created: boolean };
  'packs.record': { key: string; version: string };
  'packs.resolveTemplates': TemplateRefResolution[];
}

/** Paramètres de `packs.record` (rejeu seul). */
export type PackRecordParams = z.infer<(typeof packsParams)['packs.record']>;

/** Méthodes « enregistrer » dont le contrat est posé (DOC-0) mais sans gestionnaire : « à venir » (voir `DOCUMENT_RECORD_METHODS_PENDING`). Vide depuis DOC-3 : `packs.record` a son gestionnaire. */
export const PACK_RECORD_METHODS_PENDING = [] as const;
export type PackRecordMethodPending = (typeof PACK_RECORD_METHODS_PENDING)[number];

export type PacksApi = Omit<ModuleApi<typeof packsParams, PacksResults>, PackRecordMethodPending>;
