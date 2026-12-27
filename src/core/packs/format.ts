/**
 * Pack d'éléments (« project-os/element-pack » v1, ADR G-2) : workflows et formulaires partageables entre méthodes et
 * entre espaces, avec des **références** de modèles documentaires (empreinte de version, aucun fichier transporté).
 *
 * {
 *   "format": "project-os/element-pack", "formatVersion": 1,
 *   "key": "suivi_achats", "version": "1.0.0", "name": "…", "description": "…",
 *   "author": "texte libre, peut être vide", "createdAt": "2026-09-29T10:00:00.000Z",
 *   "software": { "name": "Project OS", "version": "0.1.0" },
 *   "checksum": "<SHA-256 du JSON canonique de toute l'enveloppe, sans le champ checksum>",
 *   "content": { "workflows": [ { workflow, fields } ], "forms": [ { key, label, fields, form } ],
 *                "templates": [ { sha256, name, format } ] }
 * }
 *
 * L'empreinte couvre **toute l'enveloppe sauf `checksum`** (clé, version, nom, description, auteur, date, logiciel,
 * contenu : choix de la coordination, revue M2-G-6) : aucune de ces informations ne se modifie sans être détectée.
 *
 * Lecture sans exécution : JSON puis schémas stricts ; taille et nombre d'éléments bornés ; empreinte vérifiée ; chaque
 * élément est contrôlé par `validateMethodDefinition` sur une méthode d'essai qui ne contient que lui. L'empreinte est
 * calculée par l'appelant (fonction injectée, `checksumOf` de `src/backend/util/hash.ts`) : le noyau pur n'embarque
 * pas de primitive cryptographique.
 */
import { z } from 'zod';
import { PosError, type Issue } from '../contracts/errors';
import {
  FieldDefSchema,
  FormLayoutSchema,
  KEY_PATTERN,
  METHOD_FORMAT,
  METHOD_FORMAT_VERSION,
  SEMVER_PATTERN,
  WorkflowSchema,
  type FieldDef,
  type FormLayoutDef,
  type MethodDefinition,
  type ObjectTypeDef,
  type WorkflowDef,
  ProjectRoleSchema,
  type ProjectRoleDef,
} from '../contracts/method';
import { validateMethodDefinition } from '../domain/method-validation';
import { isLinkField } from '../domain/link-fields';
import type { ChecksumFn } from '../studio/pack';

export const ELEMENT_PACK_FORMAT = 'project-os/element-pack' as const;
export const ELEMENT_PACK_FORMAT_VERSION = 1 as const;
/** Bornes de lecture : un pack d'éléments reste un petit fichier lisible. */
export const ELEMENT_PACK_MAX_BYTES = 1024 * 1024;
export const ELEMENT_PACK_LIMITS = { workflows: 50, forms: 50, templates: 100, fields: 200 } as const;

const keySchema = z.string().regex(KEY_PATTERN, 'Nom court invalide : minuscules, chiffres et « _ », commençant par une lettre.');
const sha256Schema = z.string().regex(/^[0-9a-f]{64}$/, 'Code de contrôle SHA-256 attendu.');

export const WorkflowElementSchema = z.strictObject({
  workflow: WorkflowSchema,
  /** Champs cités par les conditions du workflow (et ceux dont dépendent leurs formules). */
  fields: z.array(FieldDefSchema).max(ELEMENT_PACK_LIMITS.fields),
  /** Rôles de projet à qui des passages sont réservés (D-631) ; absent : aucun. */
  roles: z.array(ProjectRoleSchema).max(ELEMENT_PACK_LIMITS.fields).optional(),
});
export type WorkflowElement = { workflow: WorkflowDef; fields: FieldDef[]; roles?: ProjectRoleDef[] | undefined };

export const FormElementSchema = z.strictObject({
  key: keySchema,
  /** Libellé du formulaire (celui du type d'origine, modifiable). */
  label: z.string().trim().min(1).max(120),
  /** Champs que suppose la mise en page : champs des sections et champs dont dépendent leurs formules. */
  fields: z.array(FieldDefSchema).min(1).max(ELEMENT_PACK_LIMITS.fields),
  form: FormLayoutSchema,
});
export type FormElement = { key: string; label: string; fields: FieldDef[]; form: FormLayoutDef };

export const TemplateRefSchema = z.strictObject({
  sha256: sha256Schema,
  name: z.string().trim().min(1).max(200),
  format: z.string().max(16),
});
export type TemplateRef = z.infer<typeof TemplateRefSchema>;

export const ElementPackContentSchema = z.strictObject({
  workflows: z.array(WorkflowElementSchema).max(ELEMENT_PACK_LIMITS.workflows),
  forms: z.array(FormElementSchema).max(ELEMENT_PACK_LIMITS.forms),
  templates: z.array(TemplateRefSchema).max(ELEMENT_PACK_LIMITS.templates),
});
export type ElementPackContent = { workflows: WorkflowElement[]; forms: FormElement[]; templates: TemplateRef[] };

export const ElementPackSchema = z.strictObject({
  format: z.literal(ELEMENT_PACK_FORMAT),
  formatVersion: z.literal(ELEMENT_PACK_FORMAT_VERSION),
  key: keySchema,
  version: z.string().regex(SEMVER_PATTERN, 'Version attendue au format MAJEUR.MINEUR.CORRECTIF.'),
  name: z.string().trim().min(1, 'Nom obligatoire.').max(120),
  description: z.string().max(2000),
  author: z.string().max(200),
  createdAt: z.string().min(1).max(64),
  software: z.strictObject({ name: z.string().max(120), version: z.string().max(64) }),
  checksum: sha256Schema,
  content: ElementPackContentSchema,
});
export type ElementPack = Omit<z.infer<typeof ElementPackSchema>, 'content'> & { content: ElementPackContent };

/** Fonction d'empreinte injectée : même type que le pack de méthode (`studio/pack.ts`, lecture seule). */
export type { ChecksumFn };

/** Enveloppe couverte par l'empreinte : tout le pack sauf le champ `checksum`. */
export function envelopeOf(pack: Omit<ElementPack, 'checksum'> & { checksum?: string }): Omit<ElementPack, 'checksum'> {
  const { checksum: _c, ...rest } = pack;
  return rest;
}

export interface ElementPackMeta {
  key: string;
  version: string;
  name: string;
  description: string;
  author: string;
  createdAt: string;
  software: { name: string; version: string };
}

export function buildElementPack(meta: ElementPackMeta, content: ElementPackContent, checksumOf: ChecksumFn): ElementPack {
  const envelope: Omit<ElementPack, 'checksum'> = {
    format: ELEMENT_PACK_FORMAT,
    formatVersion: ELEMENT_PACK_FORMAT_VERSION,
    key: meta.key,
    version: meta.version,
    name: meta.name.trim(),
    description: meta.description,
    author: meta.author,
    createdAt: meta.createdAt,
    software: { ...meta.software },
    content,
  };
  return { ...envelope, checksum: checksumOf(envelope) };
}

/** Texte du fichier : JSON indenté, lisible et comparable ligne à ligne. */
export function serializeElementPack(pack: ElementPack): string {
  return `${JSON.stringify(pack, null, 2)}\n`;
}

/* ------------------------------------------------------------------------ Méthode d'essai */

function probeMethod(objectTypes: ObjectTypeDef[], workflows: WorkflowDef[]): MethodDefinition {
  return {
    format: METHOD_FORMAT,
    formatVersion: METHOD_FORMAT_VERSION,
    key: 'pack.essai',
    version: '1.0.0',
    name: 'Essai d’un élément d’ensemble',
    description: '',
    projectFields: [],
    objectTypes,
    workflows,
    phases: [],
    views: [],
  };
}

/** Types de substitution pour les champs « référence » (le type cité n'existe pas dans la méthode d'essai). */
function refStubs(fields: FieldDef[], taken: string[]): ObjectTypeDef[] {
  const keys = [...new Set(fields.filter((f) => isLinkField(f) && f.refType).map((f) => f.refType!))].filter((k) => !taken.includes(k));
  return keys.map((key, i) => ({ key, label: key, pluralLabel: key, refPrefix: `R${i + 1}`.slice(0, 6), traits: [], fields: [] }));
}

/** Problèmes d'un workflow du pack, contrôlé seul avec ses champs (validation du noyau). */
export function workflowElementIssues(el: WorkflowElement): Issue[] {
  const type: ObjectTypeDef = { key: 'element', label: 'Élément', pluralLabel: 'Éléments', refPrefix: 'E', traits: [], fields: el.fields, workflow: el.workflow.key };
  return validateMethodDefinition(probeMethod([type, ...refStubs(el.fields, ['element'])], [el.workflow]), { skipLinkedCitations: true }).issues;
}

/** Problèmes d'un formulaire du pack, contrôlé seul avec ses champs (validation du noyau). */
export function formElementIssues(el: FormElement): Issue[] {
  const type: ObjectTypeDef = { key: 'element', label: el.label, pluralLabel: el.label, refPrefix: 'E', traits: [], fields: el.fields, form: el.form };
  return validateMethodDefinition(probeMethod([type, ...refStubs(el.fields, ['element'])], [])).issues;
}

/** Problèmes de tout le contenu, préfixés par l'élément concerné. */
export function contentIssues(content: ElementPackContent): Issue[] {
  const issues: Issue[] = [];
  content.workflows.forEach((w, i) =>
    workflowElementIssues(w).forEach((x) => issues.push({ path: `workflows.${i}`, message: `Statuts « ${w.workflow.label} » : ${x.message}` })),
  );
  content.forms.forEach((f, i) => formElementIssues(f).forEach((x) => issues.push({ path: `forms.${i}`, message: `Formulaire « ${f.label} » : ${x.message}` })));
  const dup = (keys: string[], what: string, path: string) => {
    const seen = new Set<string>();
    for (const k of keys) {
      if (seen.has(k)) issues.push({ path, message: `${what} en double : ${k}.` });
      seen.add(k);
    }
  };
  dup(content.workflows.map((w) => w.workflow.key), 'Statuts', 'workflows');
  dup(content.forms.map((f) => f.key), 'Formulaire', 'forms');
  dup(content.templates.map((t) => t.sha256), 'Référence de modèle', 'templates');
  // Portée d'une transition par types (`typeKeys`) : propre à la méthode d'origine, jamais admise dans un pack (ADR G-2).
  content.workflows.forEach((w, i) => {
    if ((w.workflow.transitions ?? []).some((t) => t.typeKeys !== undefined)) {
      issues.push({ path: `workflows.${i}`, message: `Statuts « ${w.workflow.label} » : une transition porte un périmètre par types (typeKeys), propre à une méthode : non admis dans un ensemble.` });
    }
  });
  return issues;
}

/**
 * Lit et vérifie un pack d'éléments : JSON, format, version de format, structure, intégrité (empreinte) et
 * cohérence de chaque élément. Lève une `PosError` VALIDATION explicite si le pack est inexploitable (rien n'est
 * importé) ; aucune partie du contenu n'est exécutée.
 */
export function parseElementPack(text: string, checksumOf: ChecksumFn): ElementPack {
  try {
    return parseUnguarded(text, checksumOf);
  } catch (e) {
    // Imbrication excessive (conditions ou expressions très profondes) : dépassement de pile de la lecture (M2-G-7).
    if (e instanceof RangeError) throw new PosError('VALIDATION', 'L’ensemble est trop imbriqué pour être lu : il n’est pas importé.');
    throw e;
  }
}

function parseUnguarded(text: string, checksumOf: ChecksumFn): ElementPack {
  if (text.length > ELEMENT_PACK_MAX_BYTES) throw new PosError('VALIDATION', `L’ensemble dépasse la taille maximale (${ELEMENT_PACK_MAX_BYTES / 1024} Kio).`);
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    throw new PosError('VALIDATION', 'Le fichier n’est pas un ensemble d’éléments réutilisables lisible (JSON invalide).');
  }
  const head = raw as { format?: unknown; formatVersion?: unknown } | null;
  if (typeof head !== 'object' || head === null || head.format !== ELEMENT_PACK_FORMAT) {
    if (typeof head === 'object' && head !== null && head.format === 'project-os/method-pack') {
      throw new PosError('VALIDATION', 'Ce fichier est une méthode exportée : importez-le depuis la section « Méthodes ».');
    }
    throw new PosError('VALIDATION', 'Ce fichier n’est pas un ensemble d’éléments réutilisables Project OS.');
  }
  if (typeof head.formatVersion === 'number' && head.formatVersion > ELEMENT_PACK_FORMAT_VERSION) {
    throw new PosError('VALIDATION', `Cet ensemble a été créé par une version plus récente du logiciel (format ${head.formatVersion}) : mettez à jour Project OS pour l’importer.`);
  }
  const parsed = ElementPackSchema.safeParse(raw);
  if (!parsed.success) {
    throw new PosError(
      'VALIDATION',
      'L’ensemble d’éléments réutilisables est mal formé.',
      parsed.error.issues.slice(0, 20).map((i) => ({ path: i.path.map(String).join('.'), message: i.message })),
    );
  }
  const pack = parsed.data as ElementPack;
  if (checksumOf(envelopeOf(pack)) !== pack.checksum) {
    throw new PosError('VALIDATION', 'L’ensemble a été modifié après sa création (code de contrôle invalide) : il n’est pas importé. Demandez un nouvel export à son auteur.');
  }
  const issues = contentIssues(pack.content);
  if (issues.length > 0) throw new PosError('VALIDATION', 'L’ensemble contient des éléments incohérents : il n’est pas importé.', issues.slice(0, 20));
  return pack;
}
