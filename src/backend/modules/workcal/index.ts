/**
 * Module backend « workcal » — responsable : chantier CAL-JOURS-DE-TRAVAIL, lot CAL-b (D-132, D-136, UC-15, UC-16, UC-18, UC-36 visés ; aucun
 * UC couvert par ce lot). Migrations : identifiants `workcal.NNNN_nom`. Méthodes d'API : `workcal.*` (contrat : src/core/contracts/api/workcal.ts).
 */
import type { WorkcalApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { workcalMigrations } from './migrations';
import { WorkcalService } from './service';

function createWorkcalHandlers(ctx: ModuleContext): Handlers<keyof WorkcalApi & string> {
  const svc = () => ctx.requireSession().service('workcal', (s) => new WorkcalService(s));
  return {
    'workcal.get': () => svc().get(),
    'workcal.setTeam': (p) => svc().setTeam(p),
  };
}

const TABLES = ['workcal_team', 'workcal_team_days', 'workcal_people', 'workcal_person_days'] as const;

export const workcalModule: BackendModule = {
  id: 'workcal',
  migrations: workcalMigrations,
  createHandlers: createWorkcalHandlers,
  /**
   * Réplication (D-136 Q2 et Q8) : les jours de l'équipe et ceux des personnes sont du contenu de l'espace, copiés sur tous les postes (exception
   * à D-60 (14) et D-114 accordée par le propriétaire pour ces seules dates). `workcal.setTeam` est captée telle quelle, en valeurs absolues,
   * sans identifiant créé (lignes déterministes tirées de la date) ; événement `workcal.team_set` avec ses changements (dates comprises), de genre `workspace` (le genre `workcal_team` n'est pas encore dans `HISTORY_KINDS` : Demande de la fiche).
   * Aucune portée `account` : les deux tables sont de portée **espace**, comme `portfolio_capacities`.
   */
  replication: { replicatedTables: [...TABLES] },
  tableScopes: Object.fromEntries(TABLES.map((t) => [t, { kind: 'workspace' as const }])),
};
