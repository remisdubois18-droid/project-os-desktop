/**
 * Module backend « people » — responsable : chantier RES-PERS (liste des personnes de l'espace ; UC-18, UC-16, UC-20, UC-36).
 * Migrations : identifiants `people.NNNN_nom`. Méthodes d'API : `people.*` (contrat : src/core/contracts/api/people.ts).
 *
 * **Propre au poste** tant que le partage en équipe est en pause (fiche RES-PERS) : les quatre tables (dont `people_distinct`, refus
 * mémorisés de RES-PERS2, et `people_account_links`, historique du lien personne-compte, EQUIPE-DROITS 5) ne sont ni répliquées ni dans le
 * fichier d'un projet, aucune méthode n'est captée ni rejouée, aucun événement. Ce qu'il faudrait pour la répliquer est écrit en
 * demande dans la fiche du chantier, sans toucher `sync/**`.
 */
import type { PeopleApi } from '../../../core/contracts/api';
import { PEOPLE_DIRECTORY_SERVICE, type PeopleDirectorySource } from '../../../core/people';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { peopleMigrations } from './migrations';
import { readPeopleDirectory } from './read';
import { PeopleService, type TeamAccounts } from './service';

function createPeopleHandlers(ctx: ModuleContext): Handlers<keyof PeopleApi & string> {
  const svc = () => ctx.requireSession().service('people', (s) => new PeopleService(s));
  /** Comptes actifs de l'équipe, tels que l'écran les propose déjà (`access.status`, toujours permise) ; `null` hors équipe. */
  const accounts = async (): Promise<TeamAccounts> => {
    const status = await ctx.app.call('access.status');
    return status.team ? status.selectableAccounts.map((a) => ({ id: a.id, name: a.name })) : null;
  };
  return {
    'people.list': () => svc().list(),
    'people.add': async (p) => svc().add(p.name, await accounts()),
    'people.rename': async (p) => svc().rename(p.id, p.name, await accounts()),
    'people.setAccount': async (p) => svc().setAccount(p.id, p.accountId, await accounts(), { confirmed: p.confirmed === true, restoreName: p.restoreName ?? null }),
    'people.remove': (p) => svc().remove(p.id),
    'people.merge': async (p) => svc().merge(p.keep, p.absorb, await accounts()),
    'people.unmerge': (p) => svc().unmerge(p.id, p.alias),
    'people.markDistinct': (p) => svc().markDistinct(p.names[0], p.names[1]),
    'people.unmarkDistinct': (p) => svc().unmarkDistinct(p.names[0], p.names[1]),
  };
}

export const peopleModule: BackendModule = {
  id: 'people',
  migrations: peopleMigrations,
  createHandlers: createPeopleHandlers,
  /** Lecteur de la liste pour la charge du projet et la charge partagée (regroupement par personne), retrouvé par sa clé. */
  onSessionOpen(session) {
    session.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, (s) => ({ directory: () => readPeopleDirectory(s.db) }));
  },
  replication: { stationTables: ['people', 'people_aliases', 'people_distinct', 'people_account_links'], uncapturedMethods: ['people.*'] },
};
