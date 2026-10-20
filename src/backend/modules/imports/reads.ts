/**
 * Lectures du compte de l'appel, décidées « à blanc » (chantier `sec-fuites-modules`, conception §1.7).
 *
 * Décision d'accès d'un appel direct de `items.get` / `projects.get` (permissions dérivées « invité » et « copie
 * partielle » comprises : branche « lecture » de la décision installée par `access`, via `session.checkServiceWrite`),
 * **sans trace ni écriture** — à la différence de `app.checkAccess` ou d'un appel imbriqué, qui inscrivent chaque refus
 * au Journal. Mode individuel : tout accordé. Un décideur par appel (il capture le compte de la session, jamais conservé
 * d'un appel à l'autre). Copie identique dans chaque module qui en a besoin (import entre modules interdit par
 * `lint:boundaries`) ; promotion en un emplacement commun demandée à la coordination (H-7).
 */
import type { FieldValues } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import type { WorkspaceSession } from '../../workspace/session';
import type { ServiceWriteTarget } from '../types';

type Kind = Parameters<WorkspaceSession['checkServiceWrite']>[0]['operation']['kind'];

/** Ce que la décision d'une lecture d'objet examine (ligne de `items`, supprimée ou non). */
export interface ReadRow {
  id: string;
  projectId: string;
  typeKey: string;
  title: string;
  state: string | null;
  fields: FieldValues;
}

export type ReadDecider = ReturnType<typeof readDecider>;

export function readDecider(s: WorkspaceSession, kind: Kind) {
  const actor = s.actor;
  const operation = { kind, operationId: s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
  // `action` est sans effet pour une méthode de lecture (seule la règle de la méthode décide).
  const ask = (method: 'items.get' | 'projects.get', target: ServiceWriteTarget) => s.checkServiceWrite({ operation, action: 'update', method, target }).allowed;
  const memo = new Map<string, boolean>();
  const once = (k: string, f: () => boolean): boolean => {
    const known = memo.get(k);
    if (known !== undefined) return known;
    const v = f();
    memo.set(k, v);
    return v;
  };
  const d = {
    /** Lecture de tout l'espace (objets et projets). */
    everything: () => once('w', () => ask('items.get', { projectId: null }) && ask('projects.get', { projectId: null })),
    /** Lecture du projet (« Lire un projet »). */
    project: (id: string) => once(`p|${id}`, () => ask('projects.get', { projectId: id })),
    /** Lecture sans condition de tout objet du projet (une portée type ou objet, une règle n'y suffisent pas). */
    allItems: (id: string) => once(`a|${id}`, () => ask('items.get', { projectId: id })),
    /** Lecture sans condition de tout objet d'un type du projet (raccourci : même réponse que la décision par objet). */
    allOfType: (id: string, t: string) => once(`t|${id}|${t}`, () => d.allItems(id) || ask('items.get', { projectId: id, typeKey: t })),
    /** Lecture d'un objet connu (ligne lue par le module). */
    row: (r: ReadRow) =>
      once(`i|${r.id}`, () => d.allOfType(r.projectId, r.typeKey) || ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, objectId: r.id, subject: { title: r.title, state: r.state, fields: r.fields } })),
    /** Lecture d'un objet par son identifiant ; introuvable : cible non résolue (seule une lecture de tout l'espace la couvre). */
    item: (id: string): boolean => {
      let r: ReadRow | null = null;
      try {
        r = s.items.get(id); // supprimés compris
      } catch (e) {
        if (!PosError.is(e) || e.code !== 'NOT_FOUND') throw e;
      }
      return r ? d.row(r) : once(`i|${id}`, () => ask('items.get', { projectId: null, objectId: id }));
    },
  };
  return d;
}
