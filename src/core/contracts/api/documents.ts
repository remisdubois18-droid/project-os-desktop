/**
 * CONTRAT DE MODULE « documents » — responsable : Chantier D — Documents (UC-23 à UC-28).
 * Les méthodes de ce module sont préfixées par `documents.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - un document géré EST un objet (`Item`) d'un type portant le trait `document` ; son statut documentaire est le
 *   workflow du type (configuré dans la méthode). Le module stocke les compléments : versions de fichier, modèle
 *   d'origine, correspondances utilisées, valeurs de référence au moment de la génération ;
 * - un modèle est un fichier (DOCX d'abord, hypothèse réversible derrière un adaptateur de format) importé dans
 *   l'espace, versionné (versions publiées immuables), rattaché à une méthode et à un type de document ;
 * - chaque emplacement du modèle est relié EXPLICITEMENT à une donnée ; une valeur absente est signalée, jamais
 *   inventée ; une divergence est présentée avec sa provenance, l'humain choisit ; aucune correction silencieuse ;
 * - une nouvelle version de document ne remplace jamais une version existante.
 */
import { exportColorsSchema, exportTotalsSchema } from './export-looks';
import { z } from 'zod';
import type { Issue } from '../errors';
import { KEY_PATTERN } from '../method';
import { fileRefSchema, isSafeFileRefName } from '../capture';
import { fieldValuesSchema, idSchema, revSchema, type ModuleApi } from './common';
import type { OnePreviewMetadata, OneReaderStatus } from '../../documents/one';
import { CONTROL_CHARS, PRINT_MAX_COLUMNS, PRINT_MAX_IDS, PRINT_MAX_IDS_PER_COLUMN } from '../../domain/board-print';
import { LEVELS_MAX } from '../../domain/list-levels';
import { TIMELINE_PRINT_MAX_GROUPS, TIMELINE_PRINT_MAX_IDS, TIMELINE_PRINT_MAX_IDS_PER_GROUP } from '../../documents/timeline-print';
import { DIAGRAM_SHEETS } from '../../documents/diagram-sheets';
import { DIAGRAM_EXPORT_FORMATS, DIAGRAM_PNG_LIMITS, DIAGRAM_TEMPLATE_TITLE_MAX, diagramModelSchema, type AnyDiagramKind, type AnyDiagramModel, type DiagramExportFormat, type DiagramModel, VISIO_MAX_PAGES } from '../../diagrams';
import { documentsExportsParams, type DocumentsExportsResults } from './documents-exports';
import { documentsOpenParams, type DocumentsOpenResults } from './documents-open';
import { EMPTY_CHOICES, LIST_FILTERS, type SourceCatalog, type BindingIssue } from './documents-sources';
import {
  TEMPLATE_FORMATS,
  type TemplateFormat,
  VIEW_EXPORT_FORMATS,
  EXPORT_IDS_MAX,
  type ViewExportFormat,
  type ConverterStatus,
  type UnreadablePart,
  type TemplateRemark,
  type ContentReview,
  type TemplateSlot,
  type TemplateVersion,
  TEMPLATE_ORIGINS,
  TEMPLATE_SCOPES,
  type TemplateSummary,
  type TemplateDetail,
  type BindingValidation,
  type TemplatePreview,
  type LibraryEntry,
} from './documents-templates';
import type {
  GenerationReport,
  DocumentVersion,
  DocumentSummary,
  DocumentDetail,
  ReusePlan,
  ReuseSources,
  DocumentsFolderState,
  DocumentsFolderChange,
  DivergenceReport,
  SearchHit,
} from './documents-versions';
import { liveDataParams, type LiveResult } from './documents-live';
import type { ImportedPage } from '../../documents/page-import';
import { charterSchema, type CharterRead } from './documents-charter';
import { CREATED_FORMATS, templateDesignSchema, templatePageSchema, templateAspectSchema, templateRunningSchema, type TemplateContent } from './documents-template-editor';
import { NATIVE_LIMITS, NATIVE_EXPORT_FORMATS, type NativeExportFormat, type NativeDocument, type VersionChanges, nativeEditBlockSchema, nativePicturesSchema } from './documents-native';

export * from './documents-sources';
export * from './documents-templates';
export * from './documents-versions';
export * from './documents-native';
export * from './documents-template-editor';
export * from './documents-charter';

/* ------------------------------------------------------------------ Paramètres */

const text = (max: number) => z.string().trim().max(max);
const pathParam = z.string().min(1).max(4096);
/**
 * Nom d'emplacement : même grammaire que `SLOT_NAME_PATTERN` de `core/documents/wordml.ts` (un essai les compare) — toute lettre
 * puis lettres, signes combinants, chiffres ou « _ » — et **forme composée (NFC) imposée** : un nom décomposé ne correspondrait
 * jamais au nom, ramené en NFC, de l'emplacement. Relâchement du contrat (B2) : un poste d'une version antérieure refuse les
 * opérations rejouées qui portent un nom accentué (`docs/CONTRACTS.md`, règle R-ANCIEN du guide).
 */
const SLOT_NAME_PATTERN = String.raw`\p{L}[\p{L}\p{M}\p{Nd}_]*`;
const slotName = z
  .string()
  .regex(new RegExp(`^${SLOT_NAME_PATTERN}$`, 'u'), 'Nom d’emplacement invalide.')
  .refine((s) => s === s.normalize('NFC'), 'Nom d’emplacement : utilisez la forme composée (NFC) des lettres accentuées.');
const sourcePath = z.string().min(1).max(200);

export const bindingSchema = z.discriminatedUnion('kind', [
  z.strictObject({ slot: slotName, kind: z.literal('scalar'), source: sourcePath, label: text(300), empty: z.enum(EMPTY_CHOICES).optional() }),
  z.strictObject({
    slot: slotName,
    kind: z.literal('list'),
    typeKey: z.string().min(1).max(64),
    label: text(300),
    filter: z.enum(LIST_FILTERS),
    columns: z.array(z.strictObject({ column: slotName, source: sourcePath, label: text(300), empty: z.enum(EMPTY_CHOICES).optional() })).max(50),
  }),
]);

/* ------------------------------------------------------------------ Modèles : forme validée avant l'écriture (DOC-2) */

/** Bornes des textes libres d'une version (DOC-0) : note de version et note d'une version de modèle. */
export const DOCUMENT_RECORD_LIMITS = {
  /** Notes et libellés libres. */
  note: 2000,
} as const;

const portableName = z
  .string()
  .min(1)
  .max(255)
  .refine(isSafeFileRefName, 'Nom de fichier portable attendu (sans dossier, caractère interdit, point final ni nom réservé).');

const CONTENT_OUT_OF_RANGE = 'Une version désigne un contenu absent de fileRefs.';

/** Version d'un modèle telle que le geste local l'écrit : aucun chemin, aucun octet (contenu désigné par `fileRefs`). */
const recordedTemplateVersionSchema = z
  .strictObject({
    versionId: idSchema,
    number: z.number().int().min(1).max(1_000_000),
    fileName: portableName,
    contentIndex: z.literal(0),
    slots: z.array(z.unknown()).max(2000),
    problems: z.array(z.string().max(2000)).max(500),
    notices: z.array(z.string().max(2000)).max(500).optional(),
    bindings: z.array(bindingSchema).max(500),
    note: text(DOCUMENT_RECORD_LIMITS.note).nullable().optional(),
  });

/**
 * Nouveau modèle et sa première version (brouillon), tels que le geste local (`importTemplate`, `addFromLibrary`, `copyTemplate`)
 * les valide avant d'écrire : le chemin du fichier est dérivé de `templateId`, du numéro et de `fileName` ; aucun chemin ni octet
 * ici. Anciens paramètres de la méthode interne `documents.recordTemplate`, retirée de l'API (D-460).
 */
export const templateRecordSchema = z
  .strictObject({
    templateId: idSchema,
    name: text(200).min(1),
    description: text(2000),
    methodKey: z.string().min(1).max(120).nullable(),
    typeKey: z.string().min(1).max(80).nullable(),
    format: z.enum(TEMPLATE_FORMATS),
    origin: z.enum(TEMPLATE_ORIGINS),
    originRef: z.string().max(200).nullable().optional(),
    scope: z.enum(TEMPLATE_SCOPES),
    version: recordedTemplateVersionSchema,
    fileRefs: z.array(fileRefSchema).max(1),
  })
  .refine((p) => p.version.contentIndex === undefined || p.fileRefs.length > 0, CONTENT_OUT_OF_RANGE);

/** Nouvelle version (brouillon) d'un modèle existant, validée par `importTemplateVersion` avant l'écriture (ancienne `documents.recordTemplateVersion`, D-460). */
export const templateVersionRecordSchema = z
  .strictObject({
    templateId: idSchema,
    version: recordedTemplateVersionSchema,
    fileRefs: z.array(fileRefSchema).max(1),
  })
  .refine((p) => p.version.contentIndex === undefined || p.fileRefs.length > 0, CONTENT_OUT_OF_RANGE);

/** Changements envoyés pour une présentation ou un classeur venus d'ailleurs, d'un document comme d'un modèle. */
const slideTextEdits = z
  .array(z.strictObject({ part: z.string().min(1).max(200), paragraph: z.number().int().min(0).max(1_000_000), text: z.string().max(NATIVE_LIMITS.text, `Un paragraphe dépasse ${NATIVE_LIMITS.text.toLocaleString('fr-FR')} caractères.`) }))
  .max(NATIVE_LIMITS.paragraphs, `Au plus ${NATIVE_LIMITS.paragraphs} paragraphes par enregistrement.`)
  .optional();
const slideOrderEdit = z.array(z.string().min(1).max(200)).min(1, 'Une présentation garde au moins une diapositive.').max(500, 'Au plus 500 diapositives.').optional();
const cellEditsList = z
  .array(z.strictObject({ sheet: z.string().min(1).max(100), ref: z.string().regex(/^[A-Z]{1,3}[1-9]\d{0,6}$/, 'Référence de cellule illisible.'), value: z.string().max(NATIVE_LIMITS.text, `Une cellule dépasse ${NATIVE_LIMITS.text.toLocaleString('fr-FR')} caractères.`) }))
  .max(NATIVE_LIMITS.cells, `Au plus ${NATIVE_LIMITS.cells.toLocaleString('fr-FR')} cellules par enregistrement.`)
  .optional();

const templatePreviewParams = z
  .strictObject({ versionId: idSchema, projectId: idSchema.optional(), meetingId: idSchema.optional(), minutesVersion: z.number().int().min(1).optional() })
  .refine((p) => p.projectId === undefined || p.meetingId === undefined, { message: 'Aperçu sur un projet ou sur une réunion, pas les deux.', path: ['meetingId'] })
  .refine((p) => p.minutesVersion === undefined || p.meetingId !== undefined, { message: 'Une version de compte rendu se choisit avec sa réunion.', path: ['minutesVersion'] });

/** Modèle de schéma de l'Espace de travail (D-687) ; un projet en prend une copie. */
export interface DiagramTemplate {
  id: string;
  title: string;
  kind: AnyDiagramKind;
  archived: boolean;
  /** Proposé à toute l'équipe (D-660) ; sinon il reste sur l'ordinateur de son auteur. */
  shared: boolean;
  updatedAt: string;
  updatedBy: string;
  rev: number;
}
const diagramTemplateTitle = z.string().trim().min(1, 'Le nom est obligatoire.').max(DIAGRAM_TEMPLATE_TITLE_MAX);

/** Document montré dans tous les projets (D-1083), avec le projet où il est rangé. */
export interface CommonDocument {
  documentId: string;
  ref: string;
  title: string;
  projectId: string;
  projectName: string;
}

export const documentsParams = {
  /** Données disponibles pour un type de document (version de méthode : dernière publiée par défaut). */
  'documents.sources': z.union([
    z.strictObject({ methodKey: z.string().min(1), methodVersion: z.string().min(1).optional(), typeKey: z.string().min(1) }),
    /** CR-MODELE (point 3) : catalogue d'un modèle de compte rendu ; avec `meetingId`, sections et champs de cette réunion. */
    z.strictObject({ usage: z.literal('minutes'), meetingId: idSchema.optional() }),
  ]),

  'documents.listTemplates': z
    .strictObject({
      methodKey: z.string().min(1).optional(),
      includeArchived: z.boolean().optional(),
      /** Filtre de rattachement : `none` = sans rattachement. */
      association: z.enum(['all', 'none', 'associated']).optional(),
      scope: z.enum(TEMPLATE_SCOPES).optional(),
      /** SM-19 : les modèles qui servent ce projet (ceux de sa méthode, puis ceux de ses méthodes d'origine) ; remplace `methodKey`. */
      projectId: idSchema.optional(),
    })
    .optional(),
  'documents.getTemplate': z.strictObject({ templateId: idSchema }),
  /** Importe un fichier modèle : crée le modèle et son brouillon v1 (emplacements détectés). */
  /**
   * Importe un fichier modèle : crée le modèle et son brouillon v1 (emplacements détectés). L'association à une méthode
   * et à un type de document est facultative (les deux ou aucun) ; `anonymize` retire les métadonnées identifiantes
   * de la copie conservée dans l'espace (le fichier source n'est jamais modifié).
   */
  'documents.importTemplate': z
    .strictObject({
      sourcePath: pathParam,
      name: text(200).min(1, 'Le nom du modèle est obligatoire.'),
      description: text(2000).optional(),
      methodKey: z.string().min(1).optional(),
      typeKey: z.string().min(1).optional(),
      /**
       * Métadonnées identifiantes du fichier (auteur, dernier modificateur, société, responsable, modèle d'origine…) :
       * retirées par défaut (`remove`) ; `keep` = conservation choisie explicitement (modèle privé seulement).
       */
      metadata: z.enum(['remove', 'keep']).optional(),
      /** Verser directement dans la bibliothèque générique de l'espace (retrait des métadonnées identifiantes imposé, sans rattachement). */
      library: z.boolean().optional(),
      /**
       * Contenu actif accepté explicitement (macros, objets incorporés, ressources externes : écart EC-31) ; sans cette
       * confirmation, un fichier qui en contient est refusé (VALIDATION, `details.activeContent`).
       */
      acceptActiveContent: z.boolean().optional(),
    })
    .refine((p) => !!p.methodKey === !!p.typeKey, 'Indiquez la méthode et le type de document ensemble, ou aucun des deux.')
    .refine((p) => !p.library || (!p.methodKey && p.metadata !== 'keep'), 'Un modèle de la bibliothèque générique est sans rattachement et ses métadonnées identifiantes sont retirées.'),
  /** Inspection d'un fichier avant import (rien n'est écrit) : emplacements, problèmes, métadonnées identifiantes. */
  'documents.inspectFile': z.strictObject({ sourcePath: pathParam }),
  /**
   * Écrit hors de l'espace une copie du fichier d'une version de modèle (partage, création d'une extension : revue du
   * lancement de I, NOUVEAU-3) ; `anonymize` retire les métadonnées identifiantes par l'adaptateur du format. Aucune
   * écriture dans l'espace ; un fichier existant n'est remplacé que si la personne l'a confirmé dans la fenêtre d'enregistrement (`overwrite`, venu de `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`), jamais dans le dossier de l'espace ; dossier de destination absent : refus.
   */
  'documents.exportTemplateFile': z.strictObject({ versionId: idSchema, targetPath: pathParam, anonymize: z.boolean().optional(), overwrite: z.boolean().optional() }),
  /**
   * Export d'une vue de la méthode (mission 3 de L, point 4 ; UC-16, fin de FMT-2) : colonnes et lignes **telles
   * qu'affichées** (table calculée par le noyau, `core/domain/view-table.ts`, avec les options de l'écran), écrites en
   * `.xlsx`, `.ods`, `.csv` ou `.pdf` à l'emplacement choisi (PDF : impression intégrée, `ctx.print`, décision Q-23 ;
   * 20 000 lignes au plus par impression, refus `VALIDATION` avant l'impression ; sans imprimeur, `UNSUPPORTED`). Chaque valeur est écrite comme du texte : une valeur qui commence
   * par `=`, `+`, `-` ou `@` n'est jamais une formule (préfixe « ' » en CSV). Hors de l'espace ; un fichier existant n'est remplacé que si la personne l'a confirmé dans la fenêtre d'enregistrement (`overwrite`, venu de `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`), jamais dans le dossier de l'espace ; dossier de destination absent : refus. Portée : les vues de la méthode (les registres propres des modules sont hors mission).
   *
   * `itemIds` (TL3B, facultatif) : les éléments affichés par la Liste. Absent : toutes les lignes de la vue, comme avant, octet pour
   * octet. Présent : le serveur ne garde, parmi les éléments du projet, que ceux dont l'identifiant figure dans la liste (en
   * mémoire, avant la règle de la table : même ordre qu'à l'écran) ; un identifiant bien formé mais inconnu, d'un autre projet, supprimé
   * ou illisible est ignoré sans le dire ; une liste vide, un identifiant mal formé ou plus de `EXPORT_IDS_MAX` identifiants sont refusés
   * en entier ; zéro ligne après croisement : refus « Aucune ligne à exporter. » avant toute écriture. Le résultat dit les lignes écrites.
   */
  'documents.exportView': z.strictObject({
    projectId: idSchema,
    viewKey: z.string().min(1).max(120),
    format: z.enum(VIEW_EXPORT_FORMATS),
    targetPath: pathParam,
    overwrite: z.boolean().optional(),
    options: z
      .strictObject({
        query: z.string().max(500),
        hideClosed: z.boolean(),
        sort: z.strictObject({ key: z.string().min(1).max(200), dir: z.union([z.literal(1), z.literal(-1)]) }),
        /** Colonnes choisies à l'écran (D-561) ; absent : celles de la méthode. */
        columns: z.array(z.string().min(1).max(200)).max(200).optional(),
        /** Regroupement choisi (D-561) : l'ordre des lignes suit celui des groupes. */
        groupBy: z.string().min(1).max(200).optional(),
        /** Tris et regroupements suivants (D-1386). */
        sortThen: z.array(z.strictObject({ key: z.string().min(1).max(200), dir: z.union([z.literal(1), z.literal(-1)]) })).max(LEVELS_MAX - 1).optional(),
        groupThen: z.array(z.string().min(1).max(200)).max(LEVELS_MAX - 1).optional(),
      })
      .optional(),
    itemIds: z
      .array(idSchema)
      .min(1, 'Aucune ligne à exporter.')
      .max(EXPORT_IDS_MAX, `On n’exporte pas plus de ${EXPORT_IDS_MAX.toLocaleString('fr-FR')} lignes choisies à la fois : filtrez davantage ou exportez tout.`)
      .optional(),
    /** Couleurs et totaux de l'écran (D-1168) : portés par le PDF et les classeurs, jamais par le `.csv`, qui se relit ligne à ligne. */
    colors: exportColorsSchema.optional(),
    totals: exportTotalsSchema.optional(),
  }),
  /**
   * Imprime un tableau en colonnes (T9c, UC-16 partiel) : PDF paysage, une colonne du tableau par colonne de la page, cinq colonnes au plus par
   * tableau imprimé, numéro, titre et échéance de chaque carte. Lecture seule (aucune écriture dans une table, aucun événement). L'écran envoie
   * **ce qu'il montre** (colonnes dans l'ordre de l'écran, cartes dans l'ordre de la colonne, filtre appliqué, cartes archivées exclues,
   * colonnes repliées comprises) ; le serveur croise chaque identifiant avec les éléments du projet (`items.list`, comme `documents.exportView`) :
   * un identifiant bien formé mais inconnu, d'un autre projet, supprimé ou illisible est ignoré sans le dire. **Le serveur ne filtre pas
   * l'archive** (seul l'écran exclut les cartes archivées). 30 colonnes, 500 identifiants par colonne et 2 000 au total au plus : au-delà, un
   * nom de colonne à saut de ligne ou trop long, ou un identifiant mal formé, l'appel est refusé en entier avant toute écriture. Aucune carte
   * restante : refus « Aucune carte à imprimer. ». Destination : mêmes refus que `projectfile.build` (extension `.pdf`, noms réservés de
   * Windows, « : », noms de programmes, dossier de l'espace) ; un fichier existant n'est remplacé que s'il l'a été confirmé (`overwrite`, venu
   * de `shell.chooseSaveTarget`). Non rejouée, non captée.
   */
  'documents.exportBoardPdf': z
    .strictObject({
      projectId: idSchema,
      viewKey: z.string().min(1).max(120),
      columns: z
        .array(
          z.strictObject({
            label: z.string().max(200).refine((v) => !CONTROL_CHARS.test(v), 'Le nom d’une colonne ne peut pas contenir de saut de ligne ni de caractère de contrôle.'),
            itemIds: z.array(idSchema).max(PRINT_MAX_IDS_PER_COLUMN, `On n’imprime pas plus de ${PRINT_MAX_IDS_PER_COLUMN} cartes dans une colonne.`),
          }),
        )
        .min(1, 'Aucune colonne à imprimer.')
        .max(PRINT_MAX_COLUMNS, `On n’imprime pas plus de ${PRINT_MAX_COLUMNS} colonnes à la fois.`),
      targetPath: pathParam,
      overwrite: z.boolean().optional(),
    })
    .superRefine((v, ctx) => {
      const total = v.columns.reduce((n, c) => n + c.itemIds.length, 0);
      if (total > PRINT_MAX_IDS) ctx.addIssue({ code: 'custom', message: `On n’imprime pas plus de ${PRINT_MAX_IDS.toLocaleString('fr-FR')} cartes à la fois : filtrez davantage.`, path: ['columns'] });
    }),
  /**
   * PLAN-PDF (UC-16) : imprime la frise du projet (vue Planning) **telle qu'affichée** : PDF A4 paysage, pages numérotées, titre du projet et
   * date de production sur chaque page. Lecture seule (aucune écriture dans une table, aucun événement). L'écran envoie l'échelle réellement
   * dessinée (`scale` : jour, semaine ou mois), le regroupement (`groupBy`) et, par groupe, les identifiants des éléments datés qu'il montre,
   * puis ceux de « Non planifiés » ; **les dates viennent du serveur** (règle `shownSpans`), qui croise chaque identifiant avec les
   * éléments du projet (`items.list`) : un identifiant inconnu, d'un autre projet, supprimé, d'un autre type que la vue ou illisible est ignoré sans le
   * dire, et aucun titre d'un élément non lu n'atteint le document. Un élément dans plusieurs groupes (étiquettes) est imprimé dans chacun et
   * compté une fois. Bornes : 100 groupes, 500 identifiants par groupe, 2 000 au total ; une frise de plus de 400 unités de temps est refusée
   * (choisir une échelle plus large) ; un nom de groupe à saut de ligne ou trop long, un identifiant mal formé : refus en entier avant toute
   * écriture. Aucun élément à imprimer : refus « Aucun élément à imprimer. ». Destination : mêmes refus que `documents.exportBoardPdf`
   * (extension `.pdf`, noms réservés de Windows, « : », noms de programmes, dossier) ; un fichier existant n'est remplacé que s'il l'a été confirmé
   * (`overwrite`, venu de `shell.chooseSaveTarget`). Non rejouée, non captée. Format A4 paysage seulement (le port d'impression n'accepte que l'A4).
   */
  'documents.exportTimelinePdf': z
    .strictObject({
      projectId: idSchema,
      viewKey: z.string().min(1).max(120),
      scale: z.enum(['day', 'week', 'month']),
      groupBy: z.union([z.enum(['none', 'assignee', 'label', 'column']), z.templateLiteral(['field:', z.string().max(120)]).refine((v) => KEY_PATTERN.test(v.slice('field:'.length)), 'Regroupement inconnu.')]),
      groups: z
        .array(
          z.strictObject({
            label: z
              .string()
              .max(200)
              .refine((v) => !CONTROL_CHARS.test(v), 'Le nom d’un groupe ne peut pas contenir de saut de ligne ni de caractère de contrôle.')
              .nullable(),
            itemIds: z.array(idSchema).max(TIMELINE_PRINT_MAX_IDS_PER_GROUP, `On n’imprime pas plus de ${TIMELINE_PRINT_MAX_IDS_PER_GROUP} lignes dans un groupe.`),
          }),
        )
        .max(TIMELINE_PRINT_MAX_GROUPS, `On n’imprime pas plus de ${TIMELINE_PRINT_MAX_GROUPS} groupes à la fois.`),
      unplannedIds: z.array(idSchema).max(TIMELINE_PRINT_MAX_IDS),
      targetPath: pathParam,
      overwrite: z.boolean().optional(),
    })
    .superRefine((v, ctx) => {
      const total = v.groups.reduce((n, g) => n + g.itemIds.length, 0) + v.unplannedIds.length;
      if (total > TIMELINE_PRINT_MAX_IDS) ctx.addIssue({ code: 'custom', message: `On n’imprime pas plus de ${TIMELINE_PRINT_MAX_IDS.toLocaleString('fr-FR')} lignes à la fois : filtrez davantage.`, path: ['groups'] });
    }),
  /**
   * SCHEMAS (UC-16, UC-21) — **crée un schéma** (carte d'idées, procédure ou, TABLEAU-BLANC TB-3, tableau blanc) : nouveau document du
   * projet, du type de document choisi (`typeKey`, un type de la méthode d'usage « document », comme `documents.importFile`), version 1. Le
   * contenu est le modèle du produit, aiguillé par sa sorte (`kind`) : carte et procédure en `schemaVersion: 1` (`src/core/diagrams/model.ts`),
   * tableau blanc en `schemaVersion: 2` (`whiteboard-model.ts`) ; bornes de nombre contrôlées avant l'analyse des éléments, `zod` strict (clé inconnue
   * refusée), structure contrôlée ; le service le revalide, borne ses octets (4 Mio) et l'écrit lui-même en fichier `.posschema`. Le texte de
   * recherche du document est le plan textuel du schéma (sans titre ni identifiant de tâche). Tout refus : en entier, avant toute écriture.
   * Journal : « Schéma créé ».
   */
  'documents.createDiagram': z.strictObject({
    projectId: idSchema,
    typeKey: z.string().min(1).max(80),
    title: text(500).min(1),
    fields: fieldValuesSchema.optional(),
    content: diagramModelSchema,
  }),
  /**
   * D-590 — **crée une page** écrite dans Project OS : nouveau document Word (`.docx`) du projet, version 1, avec son titre et les blocs
   * donnés (points de départ : `core/documents/page-docx.ts`). Elle se modifie ensuite par `documents.saveNativeVersion`, comme tout
   * document Word. Tout refus : en entier, avant toute écriture. Journal : « Page créée ».
   */
  'documents.createPage': z.strictObject({
    projectId: idSchema,
    typeKey: z.string().min(1).max(80),
    title: text(500).min(1),
    fields: fieldValuesSchema.optional(),
    blocks: z.array(nativeEditBlockSchema).max(NATIVE_LIMITS.blocks).optional(),
    /** D-737 : images que citent les blocs, celles d'un modèle de page ; jugées de nouveau par leurs octets. */
    pictures: nativePicturesSchema.optional(),
    /** D-591 : dossier où ranger la page, dans la même transaction. */
    folderId: idSchema.optional(),
  }),
  /**
   * D-593 — **lit un fichier Markdown ou texte** choisi par la personne et en rend le titre et les blocs, à donner à
   * `documents.createPage`. Fichier de `PAGE_FILE_MAX_BYTES` au plus ; aucune image n'est chargée. N'écrit rien, non captée.
   */
  'documents.readPageFile': z.strictObject({ sourcePath: pathParam }),
  /**
   * D-725 — **lit un fichier Visio** (`.vsdx`) choisi par la personne et rend, page par page, ce qui peut devenir un schéma ; `content` : le
   * schéma de la page `page` (sinon la première qui en a un), à donner à `documents.createDiagram`. Fichier non fiable : rien n'y est suivi ni
   * exécuté. N'écrit rien, non captée.
   */
  'documents.readVisioFile': z.strictObject({ sourcePath: pathParam, page: z.number().int().min(0).max(VISIO_MAX_PAGES - 1).optional() }),
  /**
   * SCHEMAS — **enregistre une nouvelle version** d'un schéma existant. `baseVersion` (numéro de la version que l'écran a ouverte) est
   * **exigée** : refus `CONFLICT` si une version plus récente existe (rien n'est écrasé ; la personne rouvre le schéma). Refusé si le document
   * n'est pas un schéma (`.posschema`). Une copie de travail modifiée hors de l'application est d'abord conservée comme version, comme pour
   * `documents.importVersion`. Journal : « Version N du schéma enregistrée ». `baseVersionId` : l'identifiant de cette version, que
   * l'écran envoie toujours ; il décide seul (règle au-dessus de `documents.saveNativeVersion`).
   */
  'documents.saveDiagramVersion': z.strictObject({
    documentId: idSchema,
    baseVersion: z.number({ error: 'La version de départ du schéma est exigée.' }).int().min(1),
    baseVersionId: idSchema.optional(),
    content: diagramModelSchema,
    note: text(2000).optional(),
  }),
  /**
   * SCHEMAS — **lit une version** d'un schéma (la dernière par défaut). Le fichier rangé est une entrée non fiable (autre poste, copie de
   * travail modifiée hors de l'application) : empreinte contrôlée, taille bornée **avant** toute analyse, puis validation entière ; un contenu
   * non valide est refusé (`VALIDATION`, message en français), jamais rendu « au mieux ». Lecture seule, non captée.
   */
  'documents.readDiagram': z.strictObject({ documentId: idSchema, versionId: idSchema.optional() }),
  /**
   * D-288 (Doc-A, ajout) — **lit en blocs** une version d'un document Word (`.docx`, la dernière par défaut) pour la modifier dans
   * Project OS : titre, intertitres, champs « libellé : valeur », paragraphes, tableaux (le sous-ensemble écrit par la bibliothèque
   * générique). Tout autre contenu est un bloc `locked` avec son motif. Fichier contrôlé par son empreinte, borné
   * (`NATIVE_LIMITS.fileBytes`) ; un fichier d'un autre format, trop gros ou illisible rend `editable: false` avec la raison (jamais
   * un refus pour un document lisible : la page le montre). Lecture seule, non captée.
   * D-288 (Doc-G, ajout) — une présentation `.pptx` ou un classeur `.xlsx` sans macros se lit aussi : `blocks` vide, `slides` ou
   * `sheets`, et `losses` (pertes dites avant toute saisie). Fichier avec macros, modèle, trop gros ou illisible : `editable: false`
   * avec le motif. La réponse d'un document Word ne change pas.
   * D-288 (Doc-I, ajout) — document Word : `comments`, `revisions` (et `reviewOmitted`), `header`, `footer`, présents seulement si le
   * fichier en porte ; lus sans rien écrire. Partie des commentaires, de l'en-tête ou du pied illisible : `editable: false` avec le motif.
   * `commonWith` (D-538) : lit la dernière version que `versionId` et cette version-là ont en commun, d'où part leur fusion.
   */
  'documents.readNative': z.strictObject({ documentId: idSchema, versionId: idSchema.optional(), commonWith: idSchema.optional() }),
  /**
   * D-288 (Doc-F, ajout) — **relevé de préservation** d'une version d'un DOCX, XLSX ou PPTX : partie par partie du paquet (texte,
   * styles, en-têtes et pieds, commentaires, médias, propriétés, structure), « identique », « modifiée », « ajoutée » ou « retirée »
   * depuis la version précédente. Octets des deux versions relus et contrôlés (empreinte) ; lecture bornée (`PACKAGE_DIFF_LIMITS`) :
   * un paquet hors bornes ou illisible rend `available: false` avec le motif. Aucun contenu rendu, rien n'est écrit. Rend aussi le
   * fichier d'origine gardé de la version (`original`). Lecture seule, non captée.
   */
  'documents.versionChanges': z.strictObject({ documentId: idSchema, versionId: idSchema }),
  /** D-717, D-718 — données du moment des listes et graphiques du projet d'une page, une réponse par demande. Lecture seule. */
  'documents.liveData': liveDataParams,
  /**
   * D-288 (Doc-F, ajout) — **exporte à l'identique le fichier d'origine** d'une version importée par conversion (`.doc`, `.xls`,
   * `.ppt`…, D-305) : octets relus et comparés à l'empreinte gardée à l'import. Destination : mêmes refus que
   * `documents.exportNative` (jamais dans l'espace, remplacement seulement confirmé par `overwrite`, venu de `shell.chooseSaveTarget`) ;
   * elle doit porter l'extension du fichier d'origine. Version sans original : `NOT_FOUND`. Lecture seule, non rejouée, non captée.
   */
  'documents.exportOriginal': z.strictObject({ documentId: idSchema, versionId: idSchema, targetPath: pathParam, overwrite: z.boolean().optional() }),
  /**
   * D-288 (Doc-A, ajout) — **enregistre une nouvelle version** d'un document Word modifié dans Project OS. Modèle de
   * `documents.saveDiagramVersion` : `baseVersion` (dernière version que l'écran a vue) est **exigée** ; si une version plus récente
   * existe, rien n'est écrit (`CONFLICT`, `details.latestVersion`). `sourceVersion` (facultatif, défaut `baseVersion`) : version d'où
   * part le brouillon, à laquelle renvoient les `from` — reprise d'un brouillon refusé : il s'enregistre **après** la version arrivée,
   * qui reste intacte. Chaque bloc `locked` de la version de départ doit être gardé (`keep`) une fois ; un rang n'est repris qu'une
   * fois. Le fichier est écrit par le service (paquet de départ, seule la partie principale réécrite ; blocs gardés à l'octet) :
   * version DOCX immuable, les précédentes restent. Une copie de travail modifiée hors de l'application est d'abord conservée comme
   * version, comme pour `documents.importVersion`. Journal : « Version N modifiée dans Project OS ».
   *
   * **L'identifiant d'une version fait foi, son numéro sert à la nommer** (D-538) : un numéro peut passer à la version d'un collègue
   * quand elle arrive. `baseVersionId`, `sourceVersionId`, `merge.otherId`, `merge.commonId` disent quelles versions l'écran a lues ;
   * présents, ils décident seuls, et le numéro qui les accompagne n'est plus lu. L'écran les envoie toujours (essai
   * `ecran-identifiants-versions`). Le refus `CONFLICT` donne aussi `details.latestVersionId`.
   */
  'documents.saveNativeVersion': z.strictObject({
    documentId: idSchema,
    baseVersion: z.number({ error: 'La version de départ du document est exigée.' }).int().min(1),
    baseVersionId: idSchema.optional(),
    sourceVersion: z.number().int().min(1).optional(),
    sourceVersionId: idSchema.optional(),
    /**
     * Fusion d'un brouillon avec la version arrivée (`sourceVersionId`) : la version d'où partait le brouillon. La nouvelle version les
     * reprend toutes les deux.
     */
    draftVersionId: idSchema.optional(),
    blocks: z.array(nativeEditBlockSchema).max(NATIVE_LIMITS.blocks, `Un document compte au plus ${NATIVE_LIMITS.blocks} blocs.`),
    note: text(2000).optional(),
    /** D-608 (ajout) — document Word : images nouvelles, citées par leur repère dans `blocks`. */
    pictures: nativePicturesSchema.optional(),
    /**
     * D-288 (Doc-G, ajout) — présentation PowerPoint (`.pptx`) : paragraphes réécrits (partie et rang lus par `readNative`).
     * `blocks` est alors vide. Un paragraphe verrouillé, inconnu ou visé deux fois : `VALIDATION`, rien d'écrit.
     */
    slides: slideTextEdits,
    /**
     * D-288 (b3-editeur, ajout) — présentation PowerPoint (`.pptx`) : **liste finale** des diapositives, chacune nommée par sa
     * partie lue par `readNative` (`NativeSlide.part`). Une partie absente est retirée, une partie répétée est dupliquée (copie
     * placée à ce rang, notes comprises) ; appliquée après `slides`. Partie inconnue, liste vide, duplication d'une diapositive
     * verrouillée (`copyLock`), section coupée, diapositive retirée encore visée par un lien ou paragraphe modifié d'une diapositive
     * retirée : `VALIDATION`, rien d'écrit.
     */
    slideOrder: slideOrderEdit,
    /**
     * D-288 (Doc-G, ajout) — classeur Excel (`.xlsx`) : valeurs de cellules (feuille, référence, texte saisi à la française).
     * `blocks` est alors vide. Une cellule calculée ou verrouillée : `VALIDATION`, rien d'écrit.
     */
    cells: cellEditsList,
    /**
     * D-288 (doc-h2, ajout) — fusion de deux versions **déjà enregistrées** (document Word seulement) : la version de départ
     * (`sourceVersion`, gardée à l'octet) et la version `other`, comparées depuis leur version commune `common`. Provenance gardée
     * avec la nouvelle version (`DocumentVersion.merged`) et note « Fusion dans Project OS des versions A et B (version commune
     * C) ». `other` différente de la version de départ, `common` plus ancienne que les deux, toutes existantes : sinon
     * `VALIDATION`, rien d'écrit. Le résultat (`blocks`) est calculé à l'écran par `core/documents/native-merge.ts`.
     */
    merge: z.strictObject({ other: z.number().int().min(1), otherId: idSchema.optional(), common: z.number().int().min(1), commonId: idSchema.optional() }).optional(),
  }),
  /**
   * D-288 (Doc-A, ajout) — **exporte** une version d'un document Word sans programme tiers : `docx`, copie à l'identique du fichier
   * de la version (empreinte contrôlée) ; `pdf`, imprimé par le port d'impression de l'application depuis ses blocs (refus expliqué si
   * la version contient un bloc hors du sous-ensemble : « Exporter en PDF… » par le convertisseur reste proposé). Fichier dérivé hors
   * de l'espace, jamais une nouvelle version ; destination : mêmes refus que `documents.exportPdf` (R-41). Lecture seule, non captée.
   * D-288 (Doc-C, ajout) — `original` : copie à l'identique d'une version de tout format (octets relus et comparés à l'empreinte,
   * aucun convertisseur) ; la destination doit porter l'extension du fichier de la version (`VALIDATION` sinon). Seule exception :
   * une présentation OOXML qui porte des repères invisibles sort sans eux (D-255/D-256, `identical: false`, `markersRemoved: true`).
   * D-593 (ajout) — `odt`, `html`, `md`, `txt` : écrits depuis les blocs ; `losses` dit ce qui n'est pas repris.
   */
  'documents.exportNative': z.strictObject({
    documentId: idSchema,
    versionId: idSchema.optional(),
    format: z.enum(NATIVE_EXPORT_FORMATS),
    targetPath: pathParam,
    overwrite: z.boolean().optional(),
  }),
  /**
   * SCHEMAS — **exporte** une version d'un schéma (la dernière par défaut) en SVG, `.vsdx` ou PDF. Le fichier est produit **par le service
   * depuis la version rangée**, relue et validée : rien de ce que l'écran affiche n'est envoyé. SVG : écrivain du noyau. `.vsdx` : écrivain
   * existant, qui recalcule la disposition et ne dessine que des rectangles (positions, losanges, couleurs et couloirs perdus). PDF : port
   * d'impression, figure puis plan textuel. Destination : mêmes refus que `documents.exportTimelinePdf` ; `overwrite` vient de
   * `shell.chooseSaveTarget`. Lecture seule, non rejouée, non captée.
   */
  'documents.exportDiagram': z.strictObject({
    documentId: idSchema,
    versionId: idSchema.optional(),
    format: z.enum(DIAGRAM_EXPORT_FORMATS),
    /** PDF : `false` pour le dessin seul, sans le plan écrit. */
    plan: z.boolean().optional(),
    /** PDF : feuille (D-1423) ; absent : une page A4. */
    sheet: z.enum(DIAGRAM_SHEETS).optional(),
    targetPath: pathParam,
    overwrite: z.boolean().optional(),
  }),
  /**
   * SCHEMAS — **écrit le PNG** d'un schéma. Seule exception à « produit par le service » : le PNG est dessiné dans la fenêtre depuis le SVG
   * du noyau (aucune fenêtre cachée nouvelle) et envoyé en base64 ; le service contrôle le droit de lire le document, la signature PNG,
   * l'en-tête (dimensions bornées) et la taille (16 Mio) avant d'écrire. Lecture seule, non rejouée, non captée.
   */
  'documents.exportDiagramPng': z.strictObject({
    documentId: idSchema,
    versionId: idSchema.optional(),
    png: z
      .string()
      .min(1)
      .max(Math.ceil(DIAGRAM_PNG_LIMITS.maxBytes / 3) * 4, `L’image dépasse ${DIAGRAM_PNG_LIMITS.maxBytes / 1024 / 1024} Mio.`)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/, 'Image illisible (base64 attendu).'),
    targetPath: pathParam,
    overwrite: z.boolean().optional(),
  }),
  /**
   * SCHEMAS — **liste les schémas** d'un projet : les documents de `documents.list` (même contrôle d'accès, même filtrage du résultat :
   * la méthode passe par elle) dont le fichier est un schéma (`.posschema`). Lecture seule, non captée.
   */
  /** Modèles de schémas de l'Espace de travail (D-687), par nom, sans leur dessin (les archivés seulement sur demande). */
  'documents.listDiagramTemplates': z.strictObject({ includeArchived: z.boolean().optional() }),
  /** Le dessin est gardé seul : ni lien vers une tâche, ni vote. */
  'documents.createDiagramTemplate': z.strictObject({ title: diagramTemplateTitle, content: diagramModelSchema }),
  'documents.readDiagramTemplate': z.strictObject({ id: idSchema }),
  /** Renomme ou redessine ; `rev` (révision lue) évite d'écraser un changement plus récent. La sorte ne change pas. */
  'documents.updateDiagramTemplate': z.strictObject({ id: idSchema, title: diagramTemplateTitle.optional(), content: diagramModelSchema.optional(), rev: revSchema }),
  'documents.archiveDiagramTemplate': z.strictObject({ id: idSchema, archived: z.boolean() }),
  /** Propose à toute l'équipe un modèle resté sur cet ordinateur (D-660). */
  'documents.shareDiagramTemplate': z.strictObject({ id: idSchema }),
  'documents.listDiagrams': z.strictObject({ projectId: idSchema, includeArchived: z.boolean().optional() }),
  /**
   * État du convertisseur facultatif du poste (mission 4 de L, FMT-4 et FMT-5) : détection, version et conversion
   * témoin par famille ; `refresh` refait la détection (sinon résultat mémorisé). Lecture seule.
   */
  'documents.converterStatus': z.strictObject({ refresh: z.boolean().optional() }).optional(),
  /**
   * Export PDF d'une version de document (FMT-4) par le convertisseur facultatif : fichier dérivé écrit hors de l'espace,
   * jamais une nouvelle version ; dernière version par défaut ; un fichier existant n'est remplacé que si la personne l'a confirmé dans la fenêtre d'enregistrement (`overwrite`, venu de `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`), jamais dans le dossier de l'espace ; dossier de destination absent : refus. Sans
   * convertisseur capable de traiter la famille du document : refus expliqué, rien d'écrit.
   */
  'documents.exportPdf': z.strictObject({ documentId: idSchema, versionId: idSchema.optional(), targetPath: pathParam, overwrite: z.boolean().optional() }),
  /** Export dérivé explicite vers un format Office compatible ; conversion facultative et fidélité à relire. */
  'documents.exportOfficeFile': z.strictObject({ documentId: idSchema, versionId: idSchema.optional(), targetPath: pathParam, format: z.enum(['doc', 'dot', 'xls', 'xlt', 'xlsb', 'ppt', 'pot', 'pps', 'odg', 'otg', 'fodg']), overwrite: z.boolean().optional(), acknowledgeLosses: z.boolean().optional() }),
  /**
   * Aperçu fidèle d'une version de document (FMT-4) : PDF produit par le convertisseur facultatif dans le dossier
   * temporaire du système (jamais dans l'espace), à montrer dans son dossier ; rend son chemin.
   */
  'documents.previewPdf': z.strictObject({ documentId: idSchema, versionId: idSchema.optional() }),
  /**
   * Visionneuse de l'onglet Documents (B1-VISIONNEUSE-DOCUMENTS ; UC-26, UC-27, UC-30 ; D-59) : octets à afficher d'une
   * version (PDF ou image tels quels ; texte, classeur, présentation ou dessin convertis en PDF par le convertisseur
   * facultatif), en base64 dans le résultat (la fenêtre n'a pas accès aux fichiers). Dernière version par défaut. Lecture
   * seule : rien n'est écrit, aucun cache ; non captée.
   */
  'documents.viewVersion': z.strictObject({ documentId: idSchema, versionId: idSchema.optional() }),
  /**
   * Export en XML de projet (MSPDI) d'une version de planning importée comme pièce (`.mpx`, ou XML de projet en `.xml` ;
   * mission 4 de L, FMT-6) : écrit par Project OS sans convertisseur, à partir de la lecture unique de l'import (R) ;
   * fichier dérivé hors de l'espace, jamais une nouvelle version ; un fichier existant n'est remplacé que si la personne l'a confirmé dans la fenêtre d'enregistrement (`overwrite`, venu de `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`), jamais dans le dossier de l'espace ; dossier de destination absent : refus. Planning
   * coupé à la lecture (bornes de R) : refus expliqué, rien d'écrit.
   */
  'documents.exportProjectXml': z.strictObject({ documentId: idSchema, versionId: idSchema.optional(), targetPath: pathParam, overwrite: z.boolean().optional() }),
  /**
   * Export du planning d'un projet vers Microsoft Project (XML de projet, MSPDI ; D-337) depuis le Gantt : éléments de la vue `viewKey`,
   * arbre, dates, dépendances (type et décalage), avancement réel (D-333) et, si `baselineId` est donné, les dates de cette référence du projet en
   * référence n° 0 (règle pure `core/formats/planning-mspdi.ts`). **Les données viennent du serveur**, jamais de l'écran. Fichier relu par la lecture
   * unique de l'import avant d'être écrit ; destination : aide commune R-41 (`.xml`, remplacement seulement s'il est confirmé, jamais dans l'espace).
   * Aucun élément daté : refus « Aucune tâche datée à exporter. ». Lecture seule : rien n'est écrit dans l'espace, aucun événement.
   */
  'documents.exportProjectPlanXml': z.strictObject({ projectId: idSchema, viewKey: z.string().min(1).max(120), baselineId: idSchema.optional(), targetPath: pathParam, overwrite: z.boolean().optional() }),
  /**
   * Export en PDF d'une version de planning importée comme pièce (`.mpx`, XML de projet ; décision Q-23, demande L-17) :
   * planning lu par la lecture unique de R, document imprimable de Project OS (`core/documents/print-html.ts`), imprimé
   * par le port d'impression (`ctx.print`, aucun convertisseur) ; fichier dérivé écrit par l'aide commune R-41
   * (remplacement seulement s'il est confirmé, jamais dans l'espace), jamais une nouvelle version. Refus : pas un
   * planning (`UNSUPPORTED`), planning coupé à la lecture ou plus de 20 000 lignes (`VALIDATION`), sans imprimeur
   * (`UNSUPPORTED`).
   */
  'documents.exportPlanningPdf': z.strictObject({ documentId: idSchema, versionId: idSchema.optional(), targetPath: pathParam, overwrite: z.boolean().optional() }),
  /** Bibliothèque générique fournie : modèles anonymes, sans appartenance, avec aperçu. */
  'documents.library': z.strictObject({}).optional(),
  /**
   * Aide à la relecture d'un modèle de l'espace (EC-33) : version donnée, ou dernière version publiée du modèle (à
   * défaut la dernière version). Lecture seule.
   */
  'documents.reviewTemplate': z.union([z.strictObject({ versionId: idSchema }), z.strictObject({ templateId: idSchema })]),
  /** Ajoute à l'espace une copie d'un modèle de la bibliothèque (brouillon, association facultative). */
  'documents.addFromLibrary': z.strictObject({ libraryKey: z.string().min(1).max(100), name: text(200).min(1).optional() }),
  /**
   * Copie un modèle de l'espace (version donnée, dernière par défaut) en un nouveau modèle, pour l'adapter sans toucher
   * l'original ; association et correspondances reprises sauf `detach` ; `anonymize` retire les métadonnées.
   */
  'documents.copyTemplate': z
    .strictObject({
      templateId: idSchema,
      versionId: idSchema.optional(),
      name: text(200).min(1, 'Le nom de la copie est obligatoire.'),
      detach: z.boolean().optional(),
      anonymize: z.boolean().optional(),
      /** Rattacher la copie à une autre méthode / un autre type (l'original et ses versions restent inchangés). */
      methodKey: z.string().min(1).optional(),
      typeKey: z.string().min(1).optional(),
      /** Verser la copie dans la bibliothèque générique (anonymisée, sans rattachement). */
      library: z.boolean().optional(),
    })
    .refine((p) => !!p.methodKey === !!p.typeKey, 'Indiquez la méthode et le type de document ensemble, ou aucun des deux.')
    .refine((p) => !p.library || !p.methodKey, 'Un modèle de la bibliothèque générique est sans rattachement.'),
  /** Associe un modèle non encore publié à une méthode et à un type de document (décision de l'utilisateur). */
  'documents.associateTemplate': z.strictObject({ templateId: idSchema, methodKey: z.string().min(1), typeKey: z.string().min(1) }),
  /** Retire volontairement le rattachement d'un modèle non publié (correspondances conservées dans la version). */
  'documents.dissociateTemplate': z.strictObject({ templateId: idSchema }),
  /** SM-19 (ARB-R-16) : rattache un modèle à un document attendu d'une méthode (`null` : retire le lien). Le lien reste au module Documents. */
  'documents.setDeliverableTemplate': z.strictObject({ methodKey: z.string().min(1), deliverableId: z.string().min(1).max(120), templateId: idSchema.nullable() }),
  /** Nouveau brouillon à partir d'un nouveau fichier ; les correspondances des emplacements conservés sont reprises. */
  'documents.importTemplateVersion': z.strictObject({
    templateId: idSchema,
    sourcePath: pathParam,
    note: text(2000).optional(),
    /** Même règle que `documents.importTemplate` (écart EC-31). */
    acceptActiveContent: z.boolean().optional(),
  }),
  'documents.updateTemplate': z.strictObject({
    templateId: idSchema,
    name: text(200).min(1).optional(),
    description: text(2000).optional(),
    archived: z.boolean().optional(),
  }),
  /**
   * D-622 (ajout) — crée un modèle dans Project OS : un vrai fichier, en brouillon. `blocks` (Word) ou `design` (Excel, PowerPoint)
   * donnent son contenu de départ, `bindings` ses données déjà reliées. Rattachement facultatif, comme à l'import.
   */
  'documents.createTemplate': z
    .strictObject({
      format: z.enum(CREATED_FORMATS),
      name: text(200).min(1, 'Donnez un nom au modèle.'),
      description: text(2000).optional(),
      methodKey: z.string().min(1).max(120).optional(),
      typeKey: z.string().min(1).max(80).optional(),
      blocks: z.array(nativeEditBlockSchema).max(NATIVE_LIMITS.blocks).optional(),
      design: templateDesignSchema.optional(),
      bindings: z.array(bindingSchema).max(500).optional(),
      /** D-691 (ajout) : faux, le modèle garde l'aspect de Project OS. Absent : la charte de l'espace, s'il en a une. */
      charter: z.boolean().optional(),
    })
    .refine((p) => !!p.methodKey === !!p.typeKey, 'Indiquez la méthode et le type de document ensemble, ou aucun des deux.')
    .refine((p) => (p.format === 'docx' ? p.design === undefined : p.blocks === undefined && p.design?.kind === p.format), 'Le contenu ne correspond pas au format du modèle.'),
  /** D-622 (ajout) — contenu d'une version de modèle pour l'éditeur. Lecture seule. */
  'documents.readTemplateContent': z.strictObject({ versionId: idSchema }),
  /**
   * D-622 (ajout) — enregistre le contenu d'un modèle. Un brouillon est réécrit ; depuis une version publiée, le brouillon suivant est
   * créé. `baseSha256` : fichier que l'écran a lu ; s'il a changé, rien n'est écrit (`CONFLICT`). Une seule forme de contenu à la fois.
   */
  'documents.saveTemplateContent': z.strictObject({
    versionId: idSchema,
    baseSha256: z.string().regex(/^[0-9a-f]{64}$/),
    blocks: z.array(nativeEditBlockSchema).max(NATIVE_LIMITS.blocks, `Un modèle compte au plus ${NATIVE_LIMITS.blocks} blocs.`).optional(),
    pictures: nativePicturesSchema.optional(),
    /** D-678 (ajout) : en-tête et pied d'un modèle Word, envoyés avec ses blocs. */
    running: templateRunningSchema.optional(),
    /** D-754 (ajout) : page d'un modèle Word, envoyée avec ses blocs. */
    page: templatePageSchema.optional(),
    /** D-755 (ajout) : couleurs et polices d'un modèle Word écrit ici, envoyées avec ses blocs. */
    aspect: templateAspectSchema.optional(),
    design: templateDesignSchema.optional(),
    slides: slideTextEdits,
    slideOrder: slideOrderEdit,
    cells: cellEditsList,
    bindings: z.array(bindingSchema).max(500),
  }),
  /**
   * D-691 (ajout) — met un modèle écrit ici à la charte de l'espace. Mêmes règles que `documents.saveTemplateContent` : un brouillon est
   * réécrit, une version publiée donne le brouillon suivant.
   */
  'documents.applyCharter': z.strictObject({ versionId: idSchema, baseSha256: z.string().regex(/^[0-9a-f]{64}$/) }),
  /** Charte de l'espace (D-690). Lecture seule. */
  'documents.getCharter': z.strictObject({}),
  /** `logo` : image PNG ou JPEG en base64 ; `null` la retire, absent la garde. `rev` : révision lue, 0 si rien n'était écrit. */
  'documents.saveCharter': z.strictObject({ charter: charterSchema, logo: z.string().max(1_400_000, 'Le logo dépasse 1 Mio.').nullable().optional(), rev: z.number().int().min(0) }),
  /** Retire la charte : les prochains documents reprennent l'aspect de Project OS. Rien de ce qui existe ne change. */
  'documents.removeCharter': z.strictObject({ rev: z.number().int().min(0) }),
  'documents.setBindings': z.strictObject({ versionId: idSchema, bindings: z.array(bindingSchema).max(500) }),
  /** Valide les correspondances d'une version contre une version de méthode (dernière publiée par défaut). */
  'documents.validateBindings': z.strictObject({ versionId: idSchema, methodVersion: z.string().min(1).optional() }),
  /** Impact d'une version de méthode (y compris brouillon) sur les modèles publiés rattachés : pour la migration. */
  'documents.checkMethodVersion': z.strictObject({ methodKey: z.string().min(1), version: z.string().min(1) }),
  /**
   * Publie une version ; les correspondances sont validées contre `methodVersion` (par défaut la dernière version en
   * service de la méthode, ou la dernière version dépréciée si la méthode est retirée du catalogue).
   */
  'documents.publishTemplateVersion': z.strictObject({ versionId: idSchema, methodVersion: z.string().min(1).optional() }),
  'documents.discardTemplateDraft': z.strictObject({ versionId: idSchema }),
  /**
   * Aperçu : exemple, projet (`projectId`) ou, pour un modèle de compte rendu (CR-MODELE, point 5), réunion (`meetingId`) et version **publiée** de son compte rendu (`minutesVersion`, la dernière par défaut) ;
   * `meetingId` et `projectId` s'excluent, `minutesVersion` exige `meetingId`.
   */
  'documents.previewTemplate': templatePreviewParams,
  /**
   * D-675 (ajout) — les pages de ce même aperçu : le document rempli, mis en PDF par LibreOffice ou Office du poste (`UNSUPPORTED` avec
   * `details.converter` sans eux). Rien n'est écrit dans l'espace. `notes` : notes de l'orateur d'une présentation.
   */
  'documents.viewTemplate': templatePreviewParams,

  'documents.list': z.strictObject({ projectId: idSchema, includeArchived: z.boolean().optional() }),
  'documents.get': z.strictObject({ documentId: idSchema }),
  /**
   * Génère un document depuis la dernière version publiée d'un modèle : nouveau document (objet du type du
   * modèle) ou nouvelle version d'un document existant (`documentId`).
   */
  'documents.generate': z.strictObject({
    projectId: idSchema,
    templateId: idSchema,
    documentId: idSchema.optional(),
    title: text(500).min(1).optional(),
    fields: fieldValuesSchema.optional(),
    /** Version publiée du modèle à utiliser (projet historique) ; la dernière publiée par défaut. */
    templateVersion: z.number().int().positive().optional(),
    /** La même, par son identifiant : c'est lui que l'écran envoie, et il décide seul. */
    templateVersionId: idSchema.optional(),
    /**
     * Reprise des valeurs d'un autre document (B3) : des **clés seulement**. Le serveur relit la version d'origine, refait le
     * calcul et écrit la valeur qu'il a lue ; les clés de `fields` déclarent les champs du formulaire restés tels que
     * préremplis (leur valeur, envoyée dans `fields`, est vérifiée). Aucun texte d'emplacement ne voyage ici.
     */
    carryOver: z
      .strictObject({
        fromDocumentId: idSchema,
        fromVersionId: idSchema.optional(),
        fields: z.array(z.string().regex(KEY_PATTERN).max(120)).max(200).optional(),
        slots: z.array(slotName).max(200).optional(),
      })
      .optional(),
    /**
     * Réponses écrites par la personne dans la fenêtre (D-1312), par emplacement « à rédiger dans le document » du modèle.
     * Écrites dans le fichier produit, jamais dans la fiche ni dans le compte rendu : une nouvelle version les redemande.
     */
    written: z.record(slotName, text(500).min(1)).optional(),
    /**
     * Restriction des listes (BAO-14 étape 4, UC-25 : procès-verbal d'une campagne). Chaque liste du modèle qui porte un type
     * donné ne garde que ces identifiants, parmi les éléments vivants de ce type du projet, dans l'ordre des références ; un
     * identifiant inconnu, d'un autre type, d'un autre projet ou supprimé est ignoré sans le dire ; une liste vide d'un type
     * (rôle sans élément) ou zéro ligne restante : liste vide, dite au compte rendu (`restricted`). Au plus 20 types, aucun en
     * double, `EXPORT_IDS_MAX` identifiants en tout. Absent : génération identique. Avec `documentId` : refus `VALIDATION`
     * (une génération restreinte crée toujours un nouveau document) ; une régénération réapplique la restriction rangée avec la
     * dernière version générée. La lecture des éléments reste décidée **par type** (`assertReadsEveryUsedItem`, inchangé).
     */
    restrictLists: z
      .array(z.strictObject({ typeKey: z.string().regex(KEY_PATTERN).max(120), itemIds: z.array(idSchema).max(EXPORT_IDS_MAX) }))
      .min(1)
      .max(20, 'Une génération restreinte porte sur 20 types au plus.')
      .refine((l) => new Set(l.map((r) => r.typeKey)).size === l.length, 'Un type ne figure qu’une fois dans la restriction des listes.')
      .refine((l) => l.reduce((n, r) => n + r.itemIds.length, 0) <= EXPORT_IDS_MAX, `Une génération restreinte porte sur ${EXPORT_IDS_MAX.toLocaleString('fr-FR')} éléments au plus.`)
      .optional(),
  }),
  /** Donne leur fichier aux documents que la méthode vient de créer d'office (D-816) : `elements`, documents attendus de la méthode. */
  'documents.fillExpected': z.strictObject({ projectId: idSchema, elements: z.array(z.string().min(1).max(120)).max(200) }),
  /** Importe un fichier existant comme document géré (sans modèle). */
  'documents.importFile': z.strictObject({
    projectId: idSchema,
    typeKey: z.string().min(1),
    sourcePath: pathParam,
    title: text(500).min(1),
    fields: fieldValuesSchema.optional(),
    /** Provenance facultative (reprise d'un projet déjà commencé, demande H-3), enregistrée sur l'objet document. */
    origin: z.strictObject({ kind: z.literal('import'), importId: idSchema, sourceLabel: text(500).min(1) }).optional(),
  }),
  /** Ajoute un fichier comme nouvelle version d'un document existant. */
  'documents.importVersion': z.strictObject({ documentId: idSchema, sourcePath: pathParam, note: text(2000).optional() }),
  /**
   * Détecte les copies de travail modifiées hors application (empreinte) et les enregistre comme nouvelles
   * versions (source `external`). Sans paramètre de document : tous les documents du projet.
   * `automatic` (facultatif, projet seulement) : relevé automatique au retour dans l'application, sans demande de la
   * personne — une copie dont l'identité complète n'a pas bougé n'est pas relue (coût borné) et une copie trop
   * volumineuse pour une version est passée sans erreur. Absent : demande de la personne (« Vérifier les fichiers
   * modifiés », « Relire ») — chaque copie est relue en entier. Dans les deux cas, un document que le relevé d'un projet
   * refuse (copie OneNote refusée par le lecteur ou illisible, copie trop volumineuse sur demande) n'arrête pas le relevé
   * des autres : il est signalé à la fin, avec les versions enregistrées. Une copie ordinaire présente mais illisible
   * (verrou de l'éditeur, droits) est passée sans erreur dans les deux modes : elle reste sur le disque, hors des
   * versions (point ouvert : la signaler suppose un champ d'avertissement dans le contrat, décision du propriétaire).
   * D-880 : une copie abîmée, dont la version d'avant se lisait, n'est jamais enregistrée d'office ; `keepDamaged` : la personne le demande.
   */
  'documents.syncExternal': z.union([z.strictObject({ projectId: idSchema, automatic: z.boolean().optional() }), z.strictObject({ documentId: idSchema, keepDamaged: z.boolean().optional() })]),
  /**
   * Aperçu du texte d'une version de document (mission 4 de L ; dernière version par défaut) : paragraphes lus par
   * l'adaptateur du format ou par un lecteur en lecture seule (formats importés comme pièce, FMT-6). Lecture seule.
   */
  'documents.previewFile': z.strictObject({ documentId: idSchema, versionId: idSchema.optional() }),
  'documents.oneStatus': z.strictObject({ refresh: z.boolean().optional() }).optional(),
  /** Documents du projet dont la dernière version cite cette fiche par « @ » (D-1081). Lecture seule. */
  'documents.citing': z.strictObject({ projectId: idSchema, itemId: idSchema }),
  'documents.search': z.strictObject({ projectId: idSchema, query: text(200), includeArchived: z.boolean().optional() }),
  /** D-1083 : montrer un document dans tous les projets, ou dans le sien seulement. */
  'documents.setCommon': z.strictObject({ documentId: idSchema, common: z.boolean() }),
  'documents.commons': z.strictObject({}).optional(),
  'documents.setArchived': z.strictObject({ documentId: idSchema, archived: z.boolean() }),
  /** D-538 : garde la version en cours `versionId` après avoir vu les versions à part `seen` ; elles restent dans la liste. */
  'documents.keepCurrentVersion': z.strictObject({ documentId: idSchema, versionId: idSchema, seen: z.array(idSchema).min(1).max(100) }),
  /**
   * D-881 : le contenu d'une version gardée redevient celui de la version en cours, comme version nouvelle ; rien n'est effacé. `currentId` :
   * la dernière version que l'écran a lue. Un fichier modifié hors application est d'abord gardé comme version. La version en cours elle-même
   * ne se reprend que si le fichier du document est abîmé.
   */
  'documents.resumeVersion': z.strictObject({ documentId: idSchema, versionId: idSchema, currentId: idSchema }),
  'documents.divergences': z.strictObject({ documentId: idSchema, versionId: idSchema.optional() }),
  /**
   * Plan de reprise des valeurs d'un document (B3, lecture seule, aucune écriture, non captée) : ce qui serait repris du
   * document `fromDocumentId` (version `fromVersionId`, la dernière par défaut) pour générer depuis `templateId`. Le
   * document d'origine ne se nomme jamais `documentId` : ce nom de premier niveau désigne le document **écrit** (cible
   * d'accès) ; `documentId` n'est donné que pour la version précédente du même document.
   */
  'documents.reusePlan': z.strictObject({
    projectId: idSchema,
    templateId: idSchema,
    templateVersion: z.number().int().positive().optional(),
    templateVersionId: idSchema.optional(),
    fromDocumentId: idSchema,
    fromVersionId: idSchema.optional(),
    documentId: idSchema.optional(),
  }),
  /**
   * Documents d'autres projets de la même méthode qui peuvent être repris (B4, lecture seule, non captée) : `projectId`
   * est le projet où l'on génère.
   */
  'documents.reuseSources': z.strictObject({ projectId: idSchema }),
  /** Reporte la valeur lue dans le document vers la donnée de référence (écriture par le noyau, tracée). */
  'documents.applyDivergence': z.strictObject({ documentId: idSchema, versionId: idSchema, key: z.string().min(1).max(300) }),
  /** « Dossier des documents » de ce poste (P4B) : état du réglage et du dossier. */
  'documents.getFolder': z.strictObject({}),
  /**
   * Règle (chemin absolu choisi par `shell.chooseDirectory`) ou retire (`null`) le dossier des documents de ce poste.
   * `acceptRefused` : « Changer quand même » malgré des éléments refusés qui retiennent le réglage (case cochée à l'écran) ;
   * sans effet pour le retour dans l'espace.
   */
  'documents.setFolder': z.strictObject({ folderPath: z.string().min(1).max(1024).nullable(), acceptRefused: z.boolean().optional() }),
  /** Contrôle un dossier candidat (`folderPath`) ou, sans paramètre, le dossier réglé : joignable, inscriptible. */
  'documents.checkFolder': z.strictObject({ folderPath: z.string().min(1).max(1024).optional() }),
  ...documentsExportsParams,
  ...documentsOpenParams,
} as const;

/** Paramètres de `documents.generate`. */
export type GenerateParams = z.infer<(typeof documentsParams)['documents.generate']>;
/** Restriction des listes d'une génération (BAO-14 M5) : un type et ses identifiants retenus ; seule déclaration du produit. */
export type ListRestriction = NonNullable<GenerateParams['restrictLists']>[number];

/**
 * Début du paragraphe qui signale un texte d'aperçu tronqué (lecteurs bornés, MC13-L-1) ; il est placé en tête et en
 * fin des paragraphes de `documents.previewFile`, et l'écran d'aperçu le montre comme avertissement.
 */
export const PREVIEW_TRUNCATED_PREFIX = 'Aperçu tronqué';

export interface DocumentsResults extends DocumentsExportsResults, DocumentsOpenResults {
  'documents.sources': SourceCatalog;
  'documents.listTemplates': TemplateSummary[];
  'documents.getTemplate': TemplateDetail;
  'documents.importTemplate': TemplateDetail;
  /** `activeContent` : contenu actif détecté (écart EC-31), dont l'import exige une confirmation explicite. */
  /** `notices` : textes de `remarks`, dans le même ordre. */
  /** `review` : aide à la relecture du contenu visible (EC-33). */
  /** `unreadable` : parties illisibles (relance 2 de L, ajout) ; `identifying` ne contient que des métadonnées lues. */
  /** `convertedFrom` (mission 4, FMT-5) : phrase de trace quand le fichier est un format binaire ancien converti avant l'inspection. */
  'documents.inspectFile': { format: TemplateFormat; slots: TemplateSlot[]; problems: string[]; notices: string[]; remarks: TemplateRemark[]; identifying: string[]; activeContent: string[]; unreadable: UnreadablePart[]; review: ContentReview; convertedFrom?: string };
  'documents.reviewTemplate': ContentReview;
  /** `removed` : métadonnées retirées par l'anonymisation ; `sha256` : empreinte du fichier écrit. */
  /** `replaced` : un fichier existant a été remplacé (remplacement confirmé, R-41). */
  'documents.exportTemplateFile': { path: string; removed: string[]; sha256: string; replaced: boolean };
  /**
   * Fichier écrit, nombre de colonnes et de lignes exportées (en-tête non compris), empreinte ; `truncated` : cellules
   * raccourcies à 32 767 caractères, limite d'une cellule de classeur (`.xlsx`, `.ods` ; 0 pour le CSV, écrit en entier).
   */
  'documents.exportView': { path: string; format: ViewExportFormat; columns: number; rows: number; truncated: number; sha256: string; replaced: boolean };
  /** Fichier écrit, colonnes et cartes imprimées, tableaux imprimés (groupes de cinq colonnes au plus), empreinte ; `replaced` : un fichier existant confirmé a été remplacé. */
  'documents.exportBoardPdf': { path: string; columns: number; cards: number; tables: number; sha256: string; replaced: boolean };
  'documents.exportTimelinePdf': { path: string; items: number; unplanned: number; tables: number; sha256: string; replaced: boolean };
  /** SCHEMAS : le document créé (version 1) ; puis le document avec sa nouvelle version. */
  'documents.createDiagram': DocumentDetail;
  /** D-590 : la page créée (version 1). */
  'documents.createPage': DocumentDetail;
  'documents.saveDiagramVersion': DocumentDetail;
  /** SCHEMAS : version lue (`version`), dernière version du document (`latestVersionId`, à rendre comme `baseVersionId`), contenu validé, plan textuel. */
  'documents.readDiagram': { documentId: string; versionId: string; version: number; latestVersion: number; latestVersionId: string; title: string; content: AnyDiagramModel; outline: string };
  /** D-288 (Doc-A) : version lue en blocs ; le document avec sa nouvelle version ; fichier exporté (`engine` : « Project OS »). */
  'documents.readNative': NativeDocument;
  'documents.readPageFile': ImportedPage & { fileName: string };
  'documents.readVisioFile': { fileName: string; pages: { name: string; shapes: number; links: number; /** Pourquoi cette page ne se reprend pas (trop de formes, trop de liens). */ problem?: string }[]; page: number; content: DiagramModel; losses: string[] };
  /** D-288 (Doc-F, ajout) : relevé de préservation d'une version ; fichier d'origine écrit (`identical` : toujours vrai). */
  'documents.versionChanges': VersionChanges;
  'documents.liveData': LiveResult[];
  'documents.exportOriginal': { path: string; version: number; fileName: string; sha256: string; size: number; replaced: boolean; identical: true };
  'documents.saveNativeVersion': DocumentDetail;
  /**
   * D-288 (Doc-C, ajout) : `identical` (copies `docx` et `original`) — vrai si les octets écrits sont ceux de la version (empreinte
   * égale) ; `markersRemoved` — vrai si une présentation est sortie sans ses repères invisibles (seul cas où `identical` est faux).
   */
  'documents.exportNative': { path: string; format: NativeExportFormat; version: number; sha256: string; size: number; replaced: boolean; engine: string; identical?: boolean; markersRemoved?: boolean; /** D-593 : ce que le format ouvert ne reprend pas, en phrases. */ losses?: string[] };
  /** SCHEMAS : fichier écrit, format, version exportée, empreinte, taille ; `replaced` : un fichier existant confirmé a été remplacé. */
  'documents.exportDiagram': { path: string; format: DiagramExportFormat; version: number; sha256: string; size: number; replaced: boolean };
  'documents.exportDiagramPng': { path: string; format: 'png'; version: number; width: number; height: number; sha256: string; size: number; replaced: boolean };
  'documents.listDiagramTemplates': DiagramTemplate[];
  'documents.createDiagramTemplate': DiagramTemplate;
  'documents.readDiagramTemplate': DiagramTemplate & { content: AnyDiagramModel; outline: string };
  'documents.updateDiagramTemplate': DiagramTemplate;
  'documents.archiveDiagramTemplate': DiagramTemplate;
  'documents.shareDiagramTemplate': DiagramTemplate;
  'documents.listDiagrams': DocumentSummary[];
  'documents.converterStatus': ConverterStatus;
  /** Fichier écrit, empreinte, taille ; `version` : numéro de la version exportée ; `converter` : « LibreOffice x.y ». */
  'documents.exportPdf': { path: string; sha256: string; size: number; version: number; converter: string; replaced: boolean };
  'documents.exportOfficeFile': { path: string; sha256: string; size: number; version: number; converter: string | null; replaced: boolean; warnings?: string[] };
  'documents.previewPdf': { path: string; version: number; converter: string };
  /**
   * `kind` : genre contrôlé sur les octets ; `imageType` : type d'image (genre « image ») ; `converted` : les octets sont le
   * PDF produit par `converter` (« LibreOffice x.y ») ; `notes` : notes de l'orateur par diapositive (`.pptx` seulement).
   */
  'documents.viewVersion': { fileName: string; version: number; kind: 'pdf' | 'image'; imageType?: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp'; converted: boolean; converter?: string; dataBase64: string; notes?: Array<string | null> };
  /** Fichier écrit, empreinte, taille, numéro de la version exportée ; nombre de tâches et de ressources écrites. */
  'documents.exportProjectXml': { path: string; sha256: string; size: number; version: number; tasks: number; resources: number; replaced: boolean };
  'documents.exportProjectPlanXml': { path: string; sha256: string; size: number; tasks: number; unplanned: number; links: number; ignoredLinks: number; resources: number; withReference: number; replaced: boolean; /** Jours de travail illisibles : durées non écrites. */ withoutWorkdays?: true };
  'documents.exportPlanningPdf': { path: string; sha256: string; size: number; version: number; tasks: number; resources: number; replaced: boolean };
  'documents.library': LibraryEntry[];
  'documents.addFromLibrary': TemplateDetail;
  'documents.copyTemplate': TemplateDetail;
  'documents.associateTemplate': TemplateDetail;
  'documents.dissociateTemplate': TemplateDetail;
  'documents.setDeliverableTemplate': { methodKey: string; deliverableId: string; templateId: string | null };
  'documents.importTemplateVersion': TemplateDetail;
  'documents.updateTemplate': TemplateDetail;
  'documents.createTemplate': TemplateDetail;
  'documents.readTemplateContent': TemplateContent;
  'documents.saveTemplateContent': TemplateContent;
  'documents.applyCharter': TemplateContent;
  'documents.getCharter': CharterRead;
  'documents.saveCharter': CharterRead;
  'documents.removeCharter': CharterRead;
  'documents.setBindings': TemplateVersion;
  'documents.validateBindings': BindingValidation;
  'documents.checkMethodVersion': { templateId: string; templateName: string; version: number; issues: BindingIssue[] }[];
  'documents.publishTemplateVersion': TemplateDetail;
  'documents.discardTemplateDraft': null;
  'documents.previewTemplate': TemplatePreview;
  'documents.viewTemplate': { fileName: string; converter: string; dataBase64: string; notes?: Array<string | null> };
  'documents.list': DocumentSummary[];
  'documents.get': DocumentDetail;
  'documents.generate': { document: DocumentDetail; version: DocumentVersion; report: GenerationReport };
  /** Un document sans modèle rattaché n'est cité nulle part ; `failed` : sa fiche reste, son fichier est à créer à la main. */
  'documents.fillExpected': { made: { documentId: string; title: string }[]; failed: { documentId: string; title: string; why: string }[] };
  'documents.importFile': DocumentDetail;
  'documents.importVersion': DocumentDetail;
  'documents.syncExternal': { documentId: string; ref: string; version: number }[];
  'documents.previewFile': { version: number; fileName: string; paragraphs: string[]; one?: OnePreviewMetadata };
  'documents.oneStatus': OneReaderStatus;
  /** `unread` : documents dont le fichier n'a pas pu être lu ; ils la citent peut-être. */
  'documents.citing': { documents: { id: string; ref: string; title: string; version: number }[]; unread: number };
  'documents.search': SearchHit[];
  'documents.setCommon': DocumentDetail;
  'documents.commons': CommonDocument[];
  'documents.setArchived': DocumentDetail;
  'documents.keepCurrentVersion': DocumentDetail;
  'documents.resumeVersion': DocumentDetail;
  'documents.divergences': DivergenceReport;
  'documents.reusePlan': ReusePlan;
  'documents.reuseSources': ReuseSources;
  'documents.applyDivergence': { divergences: DivergenceReport; issues: Issue[] };
  'documents.getFolder': DocumentsFolderState;
  'documents.setFolder': DocumentsFolderChange;
  'documents.checkFolder': DocumentsFolderState;
}

export type DocumentsApi = ModuleApi<typeof documentsParams, DocumentsResults>;
