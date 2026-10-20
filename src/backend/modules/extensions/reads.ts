/**
 * Lectures du compte de l'appel, décidées « à blanc » (chantier `sec-fuites-modules`, §1 de la conception).
 *
 * `session.checkServiceWrite` rend, pour une méthode de lecture, la décision du contrôle d'un appel direct de
 * `items.get` / `projects.get` (permissions dérivées « invité » et « copie partielle » comprises), sans trace au Journal
 * ni écriture ; en mode individuel, tout est accordé. `app.checkAccess` et `app.call` sont écartés ici : un refus y est
 * inscrit au Journal (un événement par objet refusé), ce qui ne convient pas à une lecture qui décide candidat par
 * candidat.
 *
 * Même fichier dans chaque module qui en a besoin (`extensions`, `portfolio`, `imports`) : l'import entre modules est
 * interdit (frontières d'architecture) ; un emplacement commun est demandé à la coordination (H-7).
 */
import type { FieldValues } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import type { ServiceWriteTarget } from '../types';
import type { WorkspaceSession } from '../../workspace/session';

type Kind = Parameters<WorkspaceSession['checkServiceWrite']>[0]['operation']['kind'];

/** Ligne d'objet suffisante pour la décision (règles de portée sur le type, le titre, l'état et les valeurs). */
export interface ReadRow {
  id: string;
  projectId: string;
  typeKey: string;
  title: string;
  state: string | null;
  fields: FieldValues;
}

export type ReadDecider = ReturnType<typeof readDecider>;

/**
 * Décideur de lecture pour le compte actif, un par appel (il capture `s.actor` : jamais conservé d'un appel à l'autre).
 * Les décisions sont mémorisées le temps de l'appel. Règle d'emploi : décider AVANT de tester l'existence (un objet
 * introuvable est refusé à un compte partiel, comme un objet qu'il ne lit pas).
 */
export function readDecider(s: WorkspaceSession, kind: Kind) {
  const actor = s.actor;
  const operation = { kind, operationId: s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
  // `action` est sans effet pour une méthode de lecture (branche « lecture » de la décision).
  const ask = (method: 'items.get' | 'projects.get', target: ServiceWriteTarget) => s.checkServiceWrite({ operation, action: 'update', method, target }).allowed;
  const memo = new Map<string, boolean>();
  const once = (key: string, f: () => boolean): boolean => {
    const known = memo.get(key);
    if (known !== undefined) return known;
    const v = f();
    memo.set(key, v);
    return v;
  };
  const d = {
    /** Lit tout l'espace (objets et projets). */
    everything: () => once('w', () => ask('items.get', { projectId: null }) && ask('projects.get', { projectId: null })),
    /** Lit la fiche du projet (« Lire un projet »). */
    project: (id: string) => once(`p|${id}`, () => ask('projects.get', { projectId: id })),
    /** Lit sans condition tout objet du projet. */
    allItems: (id: string) => once(`a|${id}`, () => ask('items.get', { projectId: id })),
    /** Lit sans condition tout objet de ce type du projet. */
    allOfType: (id: string, typeKey: string) => once(`t|${id}|${typeKey}`, () => d.allItems(id) || ask('items.get', { projectId: id, typeKey })),
    /** Lit cet objet (ligne connue). */
    row: (r: ReadRow) =>
      once(
        `i|${r.id}`,
        () => d.allOfType(r.projectId, r.typeKey) || ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, objectId: r.id, subject: { title: r.title, state: r.state, fields: r.fields } }),
      ),
    /** Lit l'objet de cet identifiant (supprimés compris) ; introuvable : cible non résolue (seule une lecture de tout l'espace la couvre). */
    item: (id: string): boolean => {
      let found: ReadRow | null = null;
      try {
        found = s.items.get(id);
      } catch (e) {
        if (!PosError.is(e) || e.code !== 'NOT_FOUND') throw e;
      }
      return found ? d.row(found) : once(`i|${id}`, () => ask('items.get', { projectId: null, objectId: id }));
    },
  };
  return d;
}
