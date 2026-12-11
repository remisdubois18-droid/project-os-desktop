/**
 * Décision de lecture d'un contenu du magasin de ce poste **par son empreinte** (correctif SD-CONTENUS-EMPREINTE, CH-299 ;
 * UC-42, UC-08) — le seul endroit où elle est écrite. Même règle que le point (`sync-server/authority.ts`, « décision de
 * lecture d'abord ») au grain du **projet lu en entier** : un contenu n'est lisible que si une ligne gérée (`managedFiles`
 * des modules) le désigne dans un projet que le compte lit en entier, ou dans une table déclarée **sans** colonne de projet
 * (portée espace : versions de modèles), dont le contenu vaut pour tout compte de l'espace, comme au point.
 *
 * Aucune liste de tables ici (CH-12) : les lignes sont lues par `designatedContentsOfProjects` et `designatedContents`
 * (`station.ts`, appelées, jamais recopiées), sur les seules déclarations des modules. Aucune lecture du magasin : l'appelant
 * décide **avant** `files.has` et avant toute requête au point, et répond la même chose que le contenu soit ici ou non.
 * Au plus prudent : une ligne d'un projet sans valeur de projet ne désigne rien ; un invité d'une réunion (qui ne lit pas
 * le projet) ne lit pas par cette voie — ses pièces passent par `sync.fetchCopyAttachment`.
 */
import type { Db } from '../../db/sqlite';
import type { BackendModule } from '../types';
import { designatedContents, designatedContentsOfProjects } from './station';

/** Modules réduits à leurs déclarations de fichiers gérés **sans** colonne de projet (portée espace). */
function spaceDeclarations(modules: readonly BackendModule[]): BackendModule[] {
  const out: BackendModule[] = [];
  for (const m of modules) {
    const space = (m.replication?.managedFiles ?? []).filter((f) => f.projectColumn === undefined);
    if (space.length) out.push({ ...m, replication: { ...m.replication, managedFiles: space } });
  }
  return out;
}

/**
 * `true` si une ligne gérée de cette copie désigne `sha256` dans un projet retenu par `readsEntire`, ou dans une table de
 * portée espace. `readsEntire` est décidé par l'appelant **sans trace** (jamais un appel contrôlé qui inscrit un refus).
 */
export function contentReadableByDesignation(db: Pick<Db, 'all'>, modules: readonly BackendModule[], sha256: string, readsEntire: (projectId: string) => boolean): boolean {
  const present = new Set(db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name));
  if (designatedContentsOfProjects(db, modules, present, readsEntire).has(sha256)) return true;
  return designatedContents(db, spaceDeclarations(modules), present).has(sha256);
}
