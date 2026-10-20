/**
 * Lectures du compte de l'appel, décidées « à blanc » (chantier SEC, conception §1) : la décision d'accès d'un appel
 * direct de `items.get` / `projects.get` (décision ordinaire, puis permissions dérivées « invité » et « copie
 * partielle » : `session.checkServiceWrite`, branche « lecture » d'`authorizeServiceWrite` du module `access`), sans
 * trace ni écriture — contrairement à `app.checkAccess`, qui inscrit chaque refus au Journal. Mode individuel (aucune
 * décision installée, ou `access` hors équipe) : tout est accordé.
 *
 * Copie identique dans chaque module qui en a besoin (`extensions`, `portfolio`, `imports`) : l'import entre modules est
 * interdit (`lint:boundaries`) ; emplacement commun demandé à la coordination (H-7).
 *
 * Nature d'opération : « portfolio » est absente de `ServiceOperationKind` (contrat de la coordination, même point
 * ouvert que les natures « meeting » et « document ») ; la décision ne s'en sert que pour le libellé d'un message de
 * refus, jamais rendu ici. Un décideur par appel : il capture le compte actif, il n'est jamais conservé d'un appel à
 * l'autre.
 */
import type { FieldValues } from '../../../core/contracts/entities';
import { newId } from '../../../core/domain/ids';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import type { ServiceWriteInput, ServiceWriteTarget } from '../types';

type Kind = ServiceWriteInput['operation']['kind'];

/** Nature d'opération du portefeuille (voir l'en-tête). */
export const PORTFOLIO_READ = 'portfolio' as string as Kind;

/** Colonnes d'un objet utiles à la décision (règles de portée sur le titre, l'état ou les valeurs : « @moi »…). */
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
  // `action` est sans effet pour une méthode de lecture (décision de lecture d'`authorizeServiceWrite`).
  const ask = (method: 'items.get' | 'projects.get', target: ServiceWriteTarget) => s.checkServiceWrite({ operation, action: 'update', method, target }).allowed;
  const memo = new Map<string, boolean>();
  const once = (k: string, f: () => boolean): boolean => {
    let v = memo.get(k);
    if (v === undefined) memo.set(k, (v = f()));
    return v;
  };
  const d = {
    /** Lit tout l'espace (objets et projets). */
    everything: () => once('w', () => ask('items.get', { projectId: null }) && ask('projects.get', { projectId: null })),
    /** Lit le projet (« Lire un projet » : même règle que le filtre d'accès des listes du portefeuille). */
    project: (id: string) => once(`p|${id}`, () => ask('projects.get', { projectId: id })),
    /** Lit tout objet du projet, sans condition (raccourci : n'accorde que ce que la décision objet par objet accorderait). */
    allItems: (id: string) => once(`a|${id}`, () => ask('items.get', { projectId: id })),
    /** Lit tout objet d'un type du projet, sans condition (même raccourci). */
    allOfType: (id: string, t: string) => once(`t|${id}|${t}`, () => d.allItems(id) || ask('items.get', { projectId: id, typeKey: t })),
    /** Lit cet objet (ligne connue, supprimée comprise). */
    row: (r: ReadRow) =>
      once(`i|${r.id}`, () => d.allOfType(r.projectId, r.typeKey) || ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, objectId: r.id, subject: { title: r.title, state: r.state, fields: r.fields } })),
    /** Lit l'objet de cet identifiant ; introuvable : cible non résolue (seule une lecture de tout l'espace, ou une copie, la couvre). */
    item: (id: string): boolean => {
      const known = memo.get(`i|${id}`);
      if (known !== undefined) return known;
      const r = s.db.get<{ id: string; project_id: string; type_key: string; title: string; state: string | null; fields: string }>(
        'SELECT id, project_id, type_key, title, state, fields FROM items WHERE id = ?',
        id,
      );
      if (!r) return once(`i|${id}`, () => ask('items.get', { projectId: null, objectId: id }));
      return d.row({ id: r.id, projectId: r.project_id, typeKey: r.type_key, title: r.title, state: r.state, fields: parseJson<FieldValues>(r.fields, {}) });
    },
  };
  return d;
}
