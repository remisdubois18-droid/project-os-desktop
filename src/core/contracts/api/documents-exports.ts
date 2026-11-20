/**
 * Contrat des exports d'écran du module `documents` (BAO-16, UC-15, UC-21, D-259) : tableau de bord d'un projet et
 * indicateurs du portefeuille, en PDF ou en classeur `.xlsx`. Fichier tenu par BAO-16 (CH-131) ; branché dans
 * `documents.ts` par trois lignes (import, `...documentsExportsParams`, `extends DocumentsExportsResults`).
 *
 * Principes communs (modèle PLAN-PDF, `documents.exportTimelinePdf`) :
 * - **le serveur ne croit pas l'écran** : l'écran envoie un projet, des choix (encarts) et des identifiants, jamais du
 *   texte à imprimer ; le serveur relit tout sous les droits du compte (`ctx.app.call`) ;
 * - **aucun refus inscrit au Journal pour voir** (piège D-257) : un encart facultatif (jalon d'étape, budget, risques)
 *   n'est lu que s'il est demandé dans `sections` ; l'écran ne le demande que si le compte a le droit (`permissionFor`) ;
 * - PDF : document imprimable commun (`printHtml`), port d'impression du processus principal, contrôle `%PDF-` avant
 *   écriture ; classeur : brique commune `core/documents/print-workbook.ts` (une feuille, toute valeur en texte) ;
 * - destination : aide R-41 (jamais dans l'espace ; remplacement seulement avec `overwrite`, venu de
 *   `shell.chooseSaveTarget`) ; extension imposée selon le format ; noms réservés de Windows, « : », programmes refusés ;
 * - lecture seule : aucune écriture dans une table, aucun événement ; non rejouées, non captées.
 */
import { z } from 'zod';
import { idSchema } from './common';

/** Formats d'export d'un écran. */
export const SCREEN_EXPORT_FORMATS = ['pdf', 'xlsx'] as const;
export type ScreenExportFormat = (typeof SCREEN_EXPORT_FORMATS)[number];

/**
 * Encarts facultatifs du tableau de bord exporté, lus **seulement** s'ils sont demandés : `milestone` (jalon de l'étape
 * courante, `phases.overview`), `budget` (`finance.budget`), `risks` (`risks.register`, risques ouverts).
 */
export const DASHBOARD_EXPORT_SECTIONS = ['milestone', 'budget', 'risks'] as const;
export type DashboardExportSection = (typeof DASHBOARD_EXPORT_SECTIONS)[number];

/** Projets au plus par export du portefeuille (borne de l'appel, choix réversible). */
export const PORTFOLIO_EXPORT_MAX_PROJECTS = 5_000;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
const exportTarget = { targetPath: z.string().min(1).max(4096), overwrite: z.boolean().optional() };

export const documentsExportsParams = {
  /**
   * Tableau de bord du projet (UC-15) en PDF (A4 portrait) ou en `.xlsx` : avancement par type, prochaine action,
   * prochaine réunion, prochain jalon, retards, blocages, décisions attendues — calculés par le serveur (`computeCockpit`)
   * sur les éléments que le compte lit (`items.list`) à la date `today` de l'écran — puis Budget et Risques s'ils sont
   * demandés. Un élément que le compte ne lit pas n'atteint jamais le fichier.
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
} as const;

/** Résultat d'un export d'écran : fichier écrit, nombre de tableaux, cellules raccourcies (classeur), empreinte. */
export interface ScreenExportResult {
  path: string;
  format: ScreenExportFormat;
  tables: number;
  truncated: number;
  sha256: string;
  replaced: boolean;
}

export interface DocumentsExportsResults {
  'documents.exportDashboard': ScreenExportResult;
  'documents.exportPortfolio': ScreenExportResult & { projects: number };
}
