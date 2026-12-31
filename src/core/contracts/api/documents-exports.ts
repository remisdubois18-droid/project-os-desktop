/**
 * Contrat des exports d'écran du module `documents` (BAO-16, UC-15, UC-21, D-259) : tableau de bord d'un projet et
 * indicateurs du portefeuille, en PDF ou en classeur `.xlsx`. Fichier tenu par BAO-16 (CH-131) ; branché dans
 * `documents.ts` par trois lignes (import, `...documentsExportsParams`, `extends DocumentsExportsResults`).
 *
 * Principes communs (modèle PLAN-PDF, `documents.exportTimelinePdf`) :
 * - **le serveur ne croit pas l'écran** : l'écran envoie un projet, des choix (encarts) et des identifiants, jamais du
 *   texte à imprimer ; le serveur relit tout sous les droits du compte (`ctx.app.call`) ;
 * - **aucun refus inscrit au Journal pour voir** (piège D-257) : une lecture facultative (jalon d'étape, budget, risques,
 *   propositions, dernières modifications, documents, météo, marchés et achats, graphique du budget) n'est faite que si elle est demandée dans `sections` et que son encart est
 *   affiché ;
 * - PDF : document imprimable commun (`printHtml`), port d'impression du processus principal, contrôle `%PDF-` avant
 *   écriture ; classeur : brique commune `core/documents/print-workbook.ts` (une feuille, toute valeur en texte) ;
 * - destination : aide R-41 (jamais dans l'espace ; remplacement seulement avec `overwrite`, venu de
 *   `shell.chooseSaveTarget`) ; extension imposée selon le format ; noms réservés de Windows, « : », programmes refusés ;
 * - lecture seule : aucune écriture dans une table, aucun événement ; non rejouées, non captées.
 */
import { z } from 'zod';
import { reportReadingSchema } from './portfolio-reports';
import { idSchema } from './common';
import { exportColorsSchema, exportTotalsSchema } from './export-looks';

/** Formats d'export d'un écran. */
export const SCREEN_EXPORT_FORMATS = ['pdf', 'xlsx'] as const;
export type ScreenExportFormat = (typeof SCREEN_EXPORT_FORMATS)[number];

/**
 * Lectures facultatives du tableau de bord exporté, faites **seulement** si elles sont demandées **et** que l'encart qui les
 * montre est affiché par la disposition du compte (relance D-264) : `milestone` (jalon de l'étape courante,
 * `phases.overview`), `budget` (`finance.budget`), `risks` (`risks.register`, risques ouverts), `proposals`
 * (`proposals.list`, propositions en attente), `activity` (`history.list`, 8 dernières modifications), `documents`
 * (`documents.list`, documents à examiner, étape E2), `weather` (`report.latest`, météo du dernier point, étape E3),
 * `procurement` (`procurement.summary`, marchés et achats, étape E4), `budgetChart` (`finance.budget`, graphique du budget
 * dans le PDF et ses valeurs en tableau dans le classeur, étape E5, D-265).
 */
export const DASHBOARD_EXPORT_SECTIONS = ['milestone', 'budget', 'risks', 'proposals', 'activity', 'documents', 'weather', 'procurement', 'budgetChart', 'bookings'] as const;
export type DashboardExportSection = (typeof DASHBOARD_EXPORT_SECTIONS)[number];

/** Listes d'un projet exportées par `documents.exportRegister` (D-636). */
export const PROJECT_LIST_KEYS = ['times', 'stakeholders', 'communications', 'procurement', 'quality', 'reports', 'runsheets', 'rollout', 'compliance', 'training', 'guests', 'income', 'visits', 'sitelog', 'followups'] as const;
export type ProjectListKey = (typeof PROJECT_LIST_KEYS)[number];
/** Registres d'un projet exportés par `documents.exportRegister` (D-572 à D-574), et ses autres listes. */
export const REGISTER_KEYS = ['risks', 'decisions', 'changes', 'deliverables', ...PROJECT_LIST_KEYS] as const;
export type RegisterKey = (typeof REGISTER_KEYS)[number];

/** Projets au plus par export du portefeuille (borne de l'appel, choix réversible). */
export const PORTFOLIO_EXPORT_MAX_PROJECTS = 5_000;

/** Photos au plus dans un compte rendu de visite, et taille au plus de chacune, en base64 (1 Mio d'octets). */
export const VISIT_PHOTOS_MAX = 40;
export const VISIT_PHOTO_MAX_CHARS = 1_400_000;
/** Toutes ensemble : un document imprimé ne dépasse pas 20 Mio. */
export const VISIT_PHOTOS_MAX_CHARS = 14 * 1024 * 1024;
/** Légende d'une photo, en caractères. */
export const VISIT_CAPTION_MAX = 200;

/** Lignes au plus d'un Gantt imprimé (D-943). */
export const GANTT_PRINT_MAX_ROWS = 2000;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
const exportTarget = { targetPath: z.string().min(1).max(4096), overwrite: z.boolean().optional() };

/** Lignes au plus d'une liste de tous les projets : la borne d'un fichier imprimé ou d'un classeur. */
export const PORTFOLIO_EXPORT_MAX_ROWS = 20_000;
const tooMany = (what: string) => `On n’exporte pas plus de ${PORTFOLIO_EXPORT_MAX_ROWS.toLocaleString('fr-FR')} ${what} à la fois.`;
/** Éléments affichés, rangés par projet. */
const projectRows = (what: string) =>
  z
    .array(z.strictObject({ projectId: idSchema, ids: z.array(idSchema).max(PORTFOLIO_EXPORT_MAX_ROWS) }))
    .max(PORTFOLIO_EXPORT_MAX_PROJECTS)
    .refine((list) => list.reduce((n, p) => n + p.ids.length, 0) <= PORTFOLIO_EXPORT_MAX_ROWS, tooMany(what));

/** Pages du portefeuille exportées par `documents.exportSheet` (D-575). */
const exportSheet = z.discriminatedUnion('kind', [
  /** Demandes affichées, dans l'ordre de l'écran. */
  z.strictObject({ kind: z.literal('requests'), ids: z.array(idSchema).max(PORTFOLIO_EXPORT_MAX_PROJECTS, `On n’exporte pas plus de ${PORTFOLIO_EXPORT_MAX_PROJECTS.toLocaleString('fr-FR')} demandes à la fois.`) }),
  /** Essai de choix selon le budget (D-576). */
  z.strictObject({ kind: z.literal('selection'), id: idSchema }),
  /** Fiche d'un programme : chiffres, objectifs, projets (D-578). */
  z.strictObject({ kind: z.literal('program'), id: idSchema }),
  /** Rapport enregistré, avec les filtres posés à la lecture (D-577). */
  z.strictObject({ kind: z.literal('report'), id: idSchema, reading: reportReadingSchema }),
  /** Budget de tous les projets par année (D-1535) ; `programId` : ceux de ce programme seulement. */
  z.strictObject({ kind: z.literal('budget-years'), includeClosed: z.boolean(), programId: idSchema.optional() }),
  /** Décisions affichées de tous les projets, dans l'ordre de l'écran, par leur clé dans le registre (D-636). */
  z.strictObject({ kind: z.literal('decisions'), keys: z.array(z.string().min(1).max(200)).max(PORTFOLIO_EXPORT_MAX_ROWS, tooMany('décisions')) }),
  /** Tâches affichées de tous les projets, projet par projet (D-636). */
  z.strictObject({
    kind: z.literal('tasks'),
    projects: projectRows('tâches'),
    colors: exportColorsSchema.optional(),
    /** Affichage en liste (D-1169) : ses colonnes sous leur nom, l'ordre de ses lignes et ses totaux. Absent : la table de départ, projet par projet. */
    list: z
      .strictObject({
        columns: z.array(z.strictObject({ key: z.string().min(1).max(200), label: z.string().max(500) })).min(1).max(200),
        order: z.array(idSchema).max(PORTFOLIO_EXPORT_MAX_ROWS, tooMany('tâches')),
        totals: exportTotalsSchema.optional(),
      })
      .optional(),
  }),
  /** Risques et problèmes affichés de tous les projets, dans l'ordre de l'écran (D-638). */
  z.strictObject({ kind: z.literal('risks'), rows: z.array(z.strictObject({ projectId: idSchema, id: idSchema })).max(PORTFOLIO_EXPORT_MAX_ROWS, tooMany('lignes')) }),
  /** Marchés affichés de tous les projets, dans l'ordre de l'écran (D-787). */
  z.strictObject({ kind: z.literal('markets'), rows: z.array(z.strictObject({ projectId: idSchema, id: idSchema })).max(PORTFOLIO_EXPORT_MAX_ROWS, tooMany('marchés')) }),
]);
export type ExportSheet = z.infer<typeof exportSheet>;

export const documentsExportsParams = {
  /**
   * Tableau de bord du projet (UC-15) en PDF (A4 portrait) ou en `.xlsx`, selon **la disposition choisie** (D-264) : le
   * serveur lit la disposition du compte qui exporte (`ui.getPreferences`, entrée `dashboard:<clé de la méthode>`, poste
   * compris) et l'applique à la composition de la méthode ou à la composition par défaut du projet (règle unique,
   * `dashboardExportPlan`) : mêmes encarts, même ordre, encarts masqués absents, listes de vues comprises. L'écran n'envoie
   * aucune disposition. Les encarts sont calculés par le serveur (`computeCockpit`, `viewCardEntries`) sur les éléments que
   * le compte lit (`items.list`) à la date `today` de l'écran ; un encart facultatif n'est lu que s'il est dans `sections`.
   * Un élément que le compte ne lit pas n'atteint jamais le fichier.
   */
  'documents.exportDashboard': z.strictObject({
    projectId: idSchema,
    today: isoDate,
    sections: z.array(z.enum(DASHBOARD_EXPORT_SECTIONS)).max(DASHBOARD_EXPORT_SECTIONS.length),
    format: z.enum(SCREEN_EXPORT_FORMATS),
    ...exportTarget,
  }),
  /**
   * Indicateurs du portefeuille (UC-21) en PDF (A4 paysage) ou en `.xlsx`. Le serveur lit `portfolio.overview` (`today`,
   * `includeClosed`, sous les droits du compte) et ne garde que les projets **affichés** que l'écran envoie
   * (`projectIds` : même recherche et mêmes filtres que la synthèse) ; un identifiant inconnu ou illisible est ignoré sans
   * le dire. Aucun projet restant : refus « Aucun projet à exporter. ». Une valeur sans objet est écrite « Sans objet »,
   * une valeur absente « — », jamais 0 ; aucun total de montants de devises différentes.
   */
  'documents.exportPortfolio': z.strictObject({
    today: isoDate,
    includeClosed: z.boolean().optional(),
    projectIds: z.array(idSchema).max(PORTFOLIO_EXPORT_MAX_PROJECTS, `On n’exporte pas plus de ${PORTFOLIO_EXPORT_MAX_PROJECTS.toLocaleString('fr-FR')} projets à la fois.`),
    format: z.enum(SCREEN_EXPORT_FORMATS),
    ...exportTarget,
  }),
  /** Fiche d'une version de méthode (UC-07, D-598), en PDF (A4 portrait) ou en `.xlsx` : le serveur relit la version. */
  'documents.exportMethod': z.strictObject({ key: z.string().min(1).max(120), version: z.string().min(1).max(32), format: z.enum(SCREEN_EXPORT_FORMATS), ...exportTarget }),
  /** Un registre du projet en PDF (A4 paysage) ou en `.xlsx`, tous statuts compris ; le contenu est relu, jamais envoyé par l'écran. */
  'documents.exportRegister': z.strictObject({
    projectId: idSchema,
    register: z.enum(REGISTER_KEYS),
    /** Temps : ajoute le détail de ce mois, jour par jour. Journal de chantier : ce mois seulement. */
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mois attendu au format AAAA-MM.').optional(),
    /** Un seul déroulé (D-790) ; absent : tous ceux du projet. */
    runsheetId: idSchema.optional(),
    /** Formations seulement : la feuille de présence à signer de cette session, à la place de la liste. */
    sessionId: idSchema.optional(),
    /** Invités seulement : la liste d'accueil du jour, sans adresse, à la place du programme et des invités (D-1112). */
    arrivals: z.literal(true).optional(),
    /**
     * Réserves et visites seulement : le compte rendu de cette visite, à la place de la liste (D-792). `photos` : pièces des réserves et de la
     * visite, réduites par l'écran ; chacune est contrôlée sur ses octets, une pièce étrangère à la visite est ignorée. `caption` : sa légende
     * (D-1408) ; vide, aucune ; absente, celle que dit son nom de fichier.
     */
    visit: z.strictObject({ id: idSchema, photos: z.array(z.strictObject({ id: idSchema, data: z.string().max(VISIT_PHOTO_MAX_CHARS), caption: z.string().max(VISIT_CAPTION_MAX).optional() })).max(VISIT_PHOTOS_MAX).optional() }).optional(),
    today: isoDate,
    format: z.enum(SCREEN_EXPORT_FORMATS),
    ...exportTarget,
  }),
  /**
   * Une page du portefeuille en PDF ou en Excel (D-575). `sheet` dit laquelle et porte les choix de l'écran ; les valeurs sont relues
   * par le noyau, un identifiant inconnu est ignoré.
   */
  'documents.exportSheet': z.strictObject({ sheet: exportSheet, today: isoDate, format: z.enum(SCREEN_EXPORT_FORMATS), ...exportTarget }),
  /**
   * Le Gantt d'un planning en PDF (D-943), A4 paysage : tableau, barres, flèches, chemin critique, référence. L'écran envoie ses lignes, dans
   * l'ordre (un élément, ou `phase:<clé>` pour un jalon d'étape), et lesquelles sont critiques selon son calcul ; titres, dates, dépendances et
   * référence sont relus sous les droits du compte, un identifiant inconnu est ignoré.
   */
  'documents.exportGanttPdf': z.strictObject({
    projectId: idSchema,
    viewKey: z.string().min(1).max(120),
    scale: z.enum(['day', 'week', 'month']),
    /** `page` : toute la période sur la largeur d'une page ; `pages` : à cette échelle, sur autant de pages qu'il faut. */
    fit: z.enum(['page', 'pages']),
    rowIds: z
      .array(z.union([idSchema, z.templateLiteral(['phase:', z.string().min(1).max(120)])]))
      .min(1, 'Aucun élément daté à imprimer.')
      .max(GANTT_PRINT_MAX_ROWS, `On n’imprime pas plus de ${GANTT_PRINT_MAX_ROWS.toLocaleString('fr-FR')} lignes à la fois : filtrez le planning.`),
    links: z.boolean(),
    /** Absent : le chemin critique n'est pas montré. */
    criticalIds: z.array(idSchema).max(GANTT_PRINT_MAX_ROWS).optional(),
    /** Référence à montrer sous les barres. */
    baselineId: idSchema.optional(),
    ...exportTarget,
  }),
} as const;

/** Résultat d'un export d'écran : fichier écrit, nombre de tableaux, cellules raccourcies (classeur), empreinte. */
export interface ScreenExportResult {
  path: string;
  format: ScreenExportFormat;
  tables: number;
  truncated: number;
  sha256: string;
  replaced: boolean;
  /** Ce que le fichier ne reprend pas, à dire à qui l'écrit et jamais dans le fichier. */
  leftOut?: string;
}

export interface DocumentsExportsResults {
  /**
   * `omitted` : encarts affichés que le fichier ne reprend pas (nommés aussi dans le fichier, tableau « Encarts non
   * repris ») ; vide pour tout encart connu une fois les étapes E1 à E5 faites (D-265) ; il ne sert ensuite qu'à un encart
   * de module ajouté plus tard sans lecture pour l'export.
   */
  'documents.exportDashboard': ScreenExportResult & { omitted: { label: string; reason: string }[] };
  'documents.exportPortfolio': ScreenExportResult & { projects: number };
  'documents.exportMethod': ScreenExportResult;
  'documents.exportRegister': ScreenExportResult & { rows: number };
  'documents.exportSheet': ScreenExportResult & { count: number };
  'documents.exportGanttPdf': { path: string; rows: number; pages: number; sha256: string; replaced: boolean };
}
