/**
 * Module backend « people » — responsable : chantier RES-PERS (liste des personnes de l'espace ; UC-18, UC-16, UC-20, UC-36).
 * Migrations : identifiants `people.NNNN_nom`. Méthodes d'API : `people.*` (contrat : src/core/contracts/api/people.ts).
 *
 * **Propre au poste** (fiche RES-PERS) : les tables (dont `people_distinct`, refus mémorisés de RES-PERS2) ne sont pas dans le fichier
 * d'un projet ; aucun événement. L'historique du lien personne-compte est retiré avec le mode équipe (`people.0004_drop_account_links`, D-313).
 */
import type { PeopleApi } from '../../../core/contracts/api';
import { BACKUP_PORT, type BackupPort } from '../../../core/backup/port';
import { EVERYTHING_SHOWN_MAX } from '../../../core/contracts/api/people';
import type { SearchHit } from '../../../core/contracts/api/search';
import { PosError } from '../../../core/contracts/errors';
import { plural } from '../../../core/domain/text';
import { PEOPLE_DIRECTORY_SERVICE, type PeopleDirectorySource } from '../../../core/people';
import { PEOPLE_REGISTRY_SERVICE, type PeopleRegistry } from '../../../core/people/fields';
import { isPersonTracesHtml, personTracesHtml, type PersonTraces } from '../../../core/people/everything';
import { PEOPLE_FICHES_PORT, type PeopleFichesPort } from '../../../core/people/port';
import { SEARCH_FILES_PORT, type SearchFiles } from '../../../core/search/port';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { gatherPerson } from './everything';
import { peopleFiches } from './fiches';
import { peopleMigrations } from './migrations';
import { readPeople, readPeopleDirectory } from './read';
import { PeopleService } from './service';

function createPeopleHandlers(ctx: ModuleContext): Handlers<keyof PeopleApi & string> {
  const svc = () => ctx.requireSession().service('people', (s) => new PeopleService(s));
  const port = (s: WorkspaceSession) =>
    s.service<BackupPort>(BACKUP_PORT, () => {
      throw new PosError('UNSUPPORTED', 'L’export chiffré n’est pas disponible dans ce service.');
    });
  /** Pièces jointes dont le nom ou le texte porte les mots cherchés : la recherche de l'application, page par page. */
  const find = async (query: string): Promise<{ hits: SearchHit[]; cut: boolean }> => {
    const hits: SearchHit[] = [];
    let cut = false;
    for (let more = true; more; ) {
      const r = await ctx.app.call('search.run', { query, kinds: ['file'], includeArchived: true, includeTrash: true, offset: hits.length, limit: 100, sort: 'recent' }).catch((e: unknown) => {
        // Nom d'une seule lettre par mot : la recherche le refuse ; les autres données ont été lues.
        if (PosError.is(e) && e.code === 'VALIDATION') return null;
        throw e;
      });
      if (r === null) return { hits, cut };
      cut ||= r.capped;
      if (r.hits.length === 0) return { hits, cut };
      hits.push(...r.hits);
      more = r.more;
    }
    return { hits, cut };
  };
  const readAll = (s: WorkspaceSession) => s.service<SearchFiles>(SEARCH_FILES_PORT, () => ({ readAll: () => Promise.resolve([]) })).readAll();
  const everything = (id: string, max: number, exported: boolean) => {
    const s = ctx.requireSession();
    return gatherPerson(s, readPeople(s.db).people, id, { readAll: () => readAll(s), find }, max, exported);
  };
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
    // FDP-08 (D-469) : demande d'accès d'une personne ; lecture seule de l'espace.
    'people.everything': (p) => everything(p.id, EVERYTHING_SHOWN_MAX, false),
    'people.exportEverything': async (p) => {
      const s = ctx.requireSession();
      let found: PersonTraces | null = null;
      const written = await port(s).encryptedExport(
        { destination: p.destination, overwrite: p.overwrite, password: p.password, what: 'L’export', example: 'C:\\Users\\vous\\Documents\\demande-d-acces.posexport', phase: 'Tout ce qui concerne une personne' },
        async () => {
          found = await everything(p.id, Number.POSITIVE_INFINITY, true);
          return personTracesHtml(found, s.info.name);
        },
      );
      const { total, privateCount } = found as unknown as PersonTraces;
      // Sans le nom de la personne : le Journal est en ajout seul, et l'effacer plus tard serait impossible.
      if (!s.isClosed) {
        s.tx(() =>
          s.record({ projectId: null, entityKind: 'workspace', entityId: s.info.id, action: 'people.everything_exported', data: { total, encrypted: true, summary: `Demande d’accès d’une personne : ${plural(total, 'donnée exportée', 'données exportées')} dans un fichier chiffré` } }),
        );
      }
      return { ...written, total, privateCount };
    },
    'people.openEverything': async (p) => {
      const s = ctx.requireSession();
      const page = await port(s).readEncryptedExport(p.path, p.password);
      if (!isPersonTracesHtml(page)) throw new PosError('VALIDATION', 'Ce fichier chiffré n’a pas été écrit par « Tout ce qui la concerne » : rien n’a été écrit.');
      const target = prepareExportTarget(p.destination, { workspaceDir: s.info.directory, overwrite: p.overwrite, what: 'La page lisible', example: 'C:\\Users\\vous\\Documents\\demande-d-acces.html' });
      const written = writeExportFile(target, page, 'Impossible d’écrire la page à l’emplacement choisi.');
      return { path: written.path, replaced: written.replaced };
    },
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
    // D-469 : fiches qui ne sont plus citées après l'effacement d'un projet à l'échéance.
    session.service<PeopleFichesPort>(PEOPLE_FICHES_PORT, peopleFiches);
  },
  replication: { stationTables: ['people', 'people_aliases', 'people_distinct'], uncapturedMethods: ['people.*'] },
};
