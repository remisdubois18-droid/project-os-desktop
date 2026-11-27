/**
 * Module backend « analyses » — responsable : chantier BAO-22 (D-259 ; rattaché à UC-17, UC-18, UC-19, aucun UC clos).
 * Migrations : identifiants `analyses.NNNN_nom`. Méthodes d'API : `analysis.*` (contrat : src/core/contracts/api/analyses.ts).
 *
 * Réplication : la table `analyses` suit le projet entre les postes (portée projet, colonne `project_id`) et voyage avec le
 * fichier du projet. `create`, `update`, `archive` et `restore` sont captées et rejouées (identifiant imposé au rejeu par
 * `newEntityId()`, heure et auteur de l'opération ; `update` remplace le titre et le contenu en entier). Aucun fichier géré.
 * Le module n'est pas une source de l'assistant : rien n'est envoyé à une IA.
 *
 * Relance D-264, étape R-1 : `hasProjectData` dit si le projet a des analyses (archivées comprises), pour que l'onglet reste
 * visible sur une méthode qui ne le propose pas (EC-21) ; `validateMethodBlock` contrôle le bloc `modules.analyses` (`{}`
 * seulement, `core/analyses/config.ts`).
 *
 * Étape 3 : `analysis.exportPdf` (lecture) imprime un dossier d'opportunité en PDF par le port d'impression du module
 * (`export-pdf.ts`) ; aucun appel `finance.*`.
 */
import { validateAnalysesBlock } from '../../../core/analyses/config';
import type { AnalysesApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { exportOpportunityPdf } from './export-pdf';
import { analysesMigrations } from './migrations';
import { AnalysesService } from './service';

function createAnalysesHandlers(ctx: ModuleContext): Handlers<keyof AnalysesApi & string> {
  const a = () => ctx.requireSession().service('analyses', (s) => new AnalysesService(s));
  return {
    'analysis.list': (p) => a().list(p.projectId, p.includeArchived ?? false),
    'analysis.get': (p) => a().get(p.projectId, p.id),
    'analysis.create': (p) => a().create(p.projectId, p.kind, p.title, p.data),
    'analysis.update': (p) => a().update(p.projectId, p.id, p.rev, p.title, p.data),
    'analysis.archive': (p) => a().archive(p.projectId, p.id, p.rev),
    'analysis.restore': (p) => a().restore(p.projectId, p.id, p.rev),
    'analysis.exportPdf': (p) => exportOpportunityPdf(ctx, p),
  };
}

export const analysesModule: BackendModule = {
  id: 'analyses',
  migrations: analysesMigrations,
  createHandlers: createAnalysesHandlers,
  replication: { replicatedTables: ['analyses'] },
  tableScopes: { analyses: { kind: 'project', project: { column: 'project_id' } } },
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM analyses WHERE project_id = ? LIMIT 1', projectId),
  validateMethodBlock: (block) => validateAnalysesBlock(block),
};
