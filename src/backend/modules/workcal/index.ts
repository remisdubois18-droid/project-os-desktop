/**
 * Module backend « workcal » — responsable : chantier CAL-JOURS-DE-TRAVAIL, lot CAL-b (D-132, D-136, UC-15, UC-16, UC-18, UC-36 visés ; aucun
 * UC couvert par ce lot). Migrations : identifiants `workcal.NNNN_nom`. Méthodes d'API : `workcal.*` (contrat : src/core/contracts/api/workcal.ts).
 */
import { PosError } from '../../../core/contracts/errors';
import type { WorkcalApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { workcalMigrations } from './migrations';
import { WorkcalService } from './service';

function createWorkcalHandlers(ctx: ModuleContext): Handlers<keyof WorkcalApi & string> {
  const svc = () => ctx.requireSession().service('workcal', (s) => new WorkcalService(s));
  /**
   * `workcal.get` et `workcal.setPerson` sont toujours permises au catalogue : le dispatcher sort avant `callerAccount`. En équipe, ce garde en
   * refait ce que toute méthode ordinaire subit (D-156) : sans compte choisi sur ce poste, aucun droit ; compte mémorisé dont le code a perdu
   * son vérificateur (coffre vide ou verrouillé) : refus du contrôle d'accès (`callerChecked`, D-158). Lu par l'API publique `access.status` ; le rejeu
   * garde l'auteur de l'opération (`callInfo().replayed`, décidé par le service pour `session.actor`).
   */
  const guard = async (): Promise<WorkcalService> => {
    const session = ctx.requireSession();
    const service = svc();
    if (!session.callInfo().replayed) {
      const status = await ctx.app.call('access.status');
      if (status.team) {
        if (!status.currentAccount) throw new PosError('FORBIDDEN', 'Aucun compte n’est choisi sur ce poste : choisissez votre compte pour lire ou écrire les jours de travail.');
        // Compte protégé dont le code a perdu son vérificateur : refusé par le contrôle d'accès lui-même (`callerChecked`, Demande 24, D-158).
      }
    }
    return service;
  };
  return {
    'workcal.get': async () => (await guard()).get(),
    'workcal.people': () => svc().people(),
    'workcal.setTeam': (p) => svc().setTeam(p),
    'workcal.setPerson': async (p) => (await guard()).setPerson(p),
  };
}

const TABLES = ['workcal_team', 'workcal_team_days', 'workcal_people', 'workcal_person_days', 'workcal_person_rhythms', 'workcal_team_rhythms'] as const;

export const workcalModule: BackendModule = {
  id: 'workcal',
  migrations: workcalMigrations,
  createHandlers: createWorkcalHandlers,
  /**
   * Réplication (D-136 Q2 et Q8) : les jours de l'équipe et ceux des personnes sont du contenu de l'espace, copiés sur tous les postes (exception
   * à D-60 (14) et D-114 accordée par le propriétaire pour ces seules dates). `workcal.setTeam` est captée telle quelle, en valeurs absolues,
   * sans identifiant créé (lignes déterministes tirées de la date) ; événement `workcal.team_set` avec ses changements (dates comprises), de genre `workcal_team`.
   * CAL-c : `workcal.setPerson` est captée telle quelle (valeurs absolues, identifiants déterministes) ; l'événement `workcal.person_set`, de
   * genre `workcal_person`, n'a ni projet ni date. Aucune portée `account` : les tables sont de portée **espace**, comme `portfolio_capacities`
   * (les dates d'une personne sont sur le disque de tous les postes : exception accordée, D-136 Q2 ; jamais à l'écran d'un compte qui ne lit pas tout).
   * CAL-k : `workcal_team_rhythms` (rythmes datés de l'équipe, migration `workcal.0003_team_rhythms`) est de même portée ; un poste sans cette migration
   * refuse l'opération qui la porte et ne rejoint pas l'équipe tant qu'il n'est pas mis à jour (comme CAL-b).
   */
  replication: { replicatedTables: [...TABLES], unservedTables: ['workcal_project_copies'] },
  tableScopes: {
    ...Object.fromEntries(TABLES.map((t) => [t, { kind: 'workspace' as const }])),
    // CAL-i : la copie des jours portée par un prêt est de portée projet directe (le fichier du projet la reprend, F1A). Elle n'est
    // jamais dans `replicatedTables` (la concordance du poste d'origine différerait) ; condition I1 : `unservedTables` (jamais servie
    // par le point, vidée dans toute copie de préparation, reportée au réalignement).
    workcal_project_copies: { kind: 'project' as const, project: { column: 'project_id' } },
  },
};
