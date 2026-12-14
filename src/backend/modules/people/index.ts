/**
 * Module backend « people » — responsable : chantier RES-PERS (liste des personnes de l'espace ; UC-18, UC-16, UC-20, UC-36).
 * Migrations : identifiants `people.NNNN_nom`. Méthodes d'API : `people.*` (contrat : src/core/contracts/api/people.ts).
 *
 * **Propre au poste** (fiche RES-PERS) : les tables (dont `people_distinct`, refus mémorisés de RES-PERS2) ne sont pas dans le fichier
 * d'un projet ; aucun événement. L'historique du lien personne-compte est retiré avec le mode équipe (`people.0004_drop_account_links`, D-313).
 */
import type { PeopleApi } from '../../../core/contracts/api';
import { PEOPLE_DIRECTORY_SERVICE, type PeopleDirectorySource } from '../../../core/people';
import { PEOPLE_REGISTRY_SERVICE, type PeopleRegistry } from '../../../core/people/fields';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { peopleMigrations } from './migrations';
import { readPeopleDirectory } from './read';
import { PeopleService } from './service';

function createPeopleHandlers(ctx: ModuleContext): Handlers<keyof PeopleApi & string> {
  const svc = () => ctx.requireSession().service('people', (s) => new PeopleService(s));
  return {
    'people.list': () => svc().list(),
    'people.add': (p) => svc().add(p.name),
    'people.rename': (p) => svc().rename(p.id, p.name),
    'people.remove': (p) => svc().remove(p.id),
    'people.merge': (p) => svc().merge(p.keep, p.absorb),
    'people.unmerge': (p) => svc().unmerge(p.id, p.alias),
    'people.markDistinct': (p) => svc().markDistinct(p.names[0], p.names[1]),
    'people.unmarkDistinct': (p) => svc().unmarkDistinct(p.names[0], p.names[1]),
    'people.setMe': (p) => svc().setMe(p.id),
  };
}

export const peopleModule: BackendModule = {
  id: 'people',
  migrations: peopleMigrations,
  createHandlers: createPeopleHandlers,
  /** Lecteur de la liste pour la charge du projet et la charge partagée (regroupement par personne), retrouvé par sa clé. */
  onSessionOpen(session) {
    session.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, (s) => ({ directory: () => readPeopleDirectory(s.db) }));
    // D-319 : registre des fiches pour les champs « personne » des éléments et des projets (inscription d'un nom inconnu).
    session.service<PeopleRegistry>(PEOPLE_REGISTRY_SERVICE, (s) => ({
      directory: () => readPeopleDirectory(s.db),
      register: (names) => s.service('people', (x) => new PeopleService(x)).register(names),
    }));
  },
  replication: { stationTables: ['people', 'people_aliases', 'people_distinct'], uncapturedMethods: ['people.*'] },
};
