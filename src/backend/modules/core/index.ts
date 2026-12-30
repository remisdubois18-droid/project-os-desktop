import { acceptedAiTexts } from './ai-texts';
import { aiTextsOf } from '../../workspace/ai-mark';
import { PERSON_NAME_HOLDERS_SERVICE, PERSON_NAMES_SERVICE, PersonNameHolders, type PersonNamesPort } from '../../../core/people/fields';
import type { BackendModule } from '../types';
import { createCoreHandlers } from './handlers';
import { coreMigrations } from './migrations';
import { cardFileFollowers } from '../../util/card-file-removed';
import { recomputeOnce } from './recompute';
import { PersonNames, RoleNames } from './person-names';
import { readCoreDecisions } from './decision-sources';
import { coreItemTrashSource } from './trash-source';

export const coreModule: BackendModule = {
  id: 'core',
  migrations: coreMigrations,
  createHandlers: (ctx) => createCoreHandlers(ctx),
  // Avant le relevé du mode équipe : le noyau est le premier module (D-876).
  onSessionStart: (session) => recomputeOnce(session),
  /** Fiches de personnes uniques (D-319) : le module `people` réécrit et compte les champs « personne » par ce port, sans importer le noyau. */
  onSessionOpen(session) {
    session.service<PersonNamesPort>(PERSON_NAMES_SERVICE, (s) => new PersonNames(s));
    // D-328 : la personne d'un rôle de projet suit aussi la fiche (renommage, fusion, retrait).
    session.service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders()).add('core.roles', new RoleNames(session));
    aiTextsOf(session).add('core.proposals', () => acceptedAiTexts(session));
    cardFileFollowers(session).set('items', (fileId, itemId) => session.items.forgetFile(itemId, fileId));
  },
  // Registre unique des décisions (D-317) : éléments de trait `decision` et décisions de jalon.
  readDecisions: (session, scope) => readCoreDecisions(session, scope),
  // Corbeille commune (D-326) : éléments supprimés depuis leur fiche, et leur suppression définitive.
  trashSources: [coreItemTrashSource],
  /**
   * Déclarations de réplication du noyau (pré-câblage P3-1, D3-2) : tables du contenu de l'espace, qui convergent par le
   * rejeu des opérations ; l'historique (`events`) est **reproduit** par le rejeu, avec ses propres identifiants, jamais
   * copié ni envoyé (revue P31-17) ; `actors` (personnes vues sur ce poste) est propre au poste. Les créations d'entités
   * passent par `session.newEntityId()`.
   */
  replication: {
    replicatedTables: [
      'workspace_meta',
      'method_versions',
      'method_draft_archive',
      'projects',
      'ref_counters',
      'items',
      'links',
      'proposals',
      'project_migrations',
      'migration_resolutions',
      'project_phases',
      'milestone_decisions',
      'project_baselines',
    ],
    reproducedTables: ['events'],
    // Chaîne du Journal (D-397) : propre à l'espace qui l'a calculée, jamais rejouée ni transportée telle quelle. Table des contenus (D-500) :
    // tenue par des déclencheurs, donc refaite par les lignes reçues.
    stationTables: ['actors', 'event_chain', 'stored_contents'],
  },
  /**
   * Portées des tables du noyau (R-48, lot L0 de K ; portées proposées par K, déclarées par la coordination, moment C
   * MC86) : distinctes de `replication`, sans effet sur la capture. Un événement sans projet (`project_id` nul) est de
   * portée espace ; un lien a la portée de ses deux extrémités (projet de l'objet d'origine, projet de l'objet cible).
   * `link_ends` (lot L5, gel L5-0 §D1) : lignes **posées**, jamais rejouées — hors `replicatedTables` (la concordance ne
   * les compare pas : un poste ne détient que les extrémités des liens qui lui sont remis) et hors `stationTables` ;
   * portée projet par le lien, remise et retirée exactement avec lui.
   */
  tableScopes: {
    workspace_meta: { kind: 'workspace' },
    method_versions: { kind: 'workspace' },
    method_draft_archive: { kind: 'workspace' },
    projects: { kind: 'project', project: { column: 'id' } },
    ref_counters: { kind: 'project', project: { column: 'project_id' } },
    items: { kind: 'project', project: { column: 'project_id' } },
    proposals: { kind: 'project', project: { column: 'project_id' } },
    project_migrations: { kind: 'project', project: { column: 'project_id' } },
    migration_resolutions: { kind: 'project', project: { column: 'project_id' } },
    project_phases: { kind: 'project', project: { column: 'project_id' } },
    milestone_decisions: { kind: 'project', project: { column: 'project_id' } },
    project_baselines: { kind: 'project', project: { column: 'project_id' } },
    links: {
      kind: 'link',
      ends: [{ column: 'project_id' }, { column: 'to_id', via: [{ table: 'items', key: 'id', column: 'project_id' }] }],
    },
    link_ends: { kind: 'project', project: { column: 'link_id', via: [{ table: 'links', key: 'id', column: 'project_id' }] } },
    events: { kind: 'project', project: { column: 'project_id' } },
  },
};
