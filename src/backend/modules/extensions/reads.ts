/**
 * Lectures du compte de l'appel, décidées « à blanc » (chantier SEC, conception §1) : la décision d'accès d'un appel
 * direct de `items.get` / `projects.get` (décision ordinaire, puis permissions dérivées « invité » et « copie
 * partielle » : `session.checkServiceWrite`, branche « lecture » d'`authorizeServiceWrite` du module `access`), sans
 * trace ni écriture — contrairement à `app.checkAccess`, qui inscrit chaque refus au Journal. Mode individuel (aucune
 * décision installée, ou `access` hors équipe) : tout est accordé.
 *
 * Copie : les modules `extensions`, `portfolio` et `imports` ont chacun la leur (l'import entre modules est interdit,
 * `lint:boundaries`). Elles DOIVENT rendre les mêmes décisions ; à ce jour, elles ne sont pas entièrement alignées (ligne
 * d'objet illisible, décision qui échoue : traitées différemment d'une copie à l'autre). Emplacement commun, ou port de
 * lecture du module `access`, demandé à la coordination. Propre à ce module : la nature d'opération `extension`, et
 * `item` qui ne lève jamais (une ligne illisible ou une décision qui échoue vaut « non lu »).
 *
 * Aucun raccourci « lit tout l'espace » : la cible d'espace `{ projectId: null }` est accordée par la permission dérivée
 * « copie partielle » dès que le poste détient un projet en copie (bornée ensuite, pour les listes, par le filtrage du
 * résultat) ; elle ne prouve donc pas qu'un compte lit tout. Chaque cible est décidée pour elle-même, avec mémoire le
 * temps de l'appel ; seuls raccourcis : par projet (`allItems`) et par type d'un projet (`allOfType`, mémoire par projet
 * ET par type), qui n'accordent que ce que la décision objet par objet accorderait.
 *
 * Un décideur par appel : il capture le compte actif, il n'est jamais conservé d'un appel à l'autre. Règle d'emploi :
 * décider AVANT de tester l'existence (un objet introuvable est refusé à un compte partiel, comme un objet qu'il ne lit
 * pas).
 */
import type { FieldValues } from '../../../core/contracts/entities';
import { newId } from '../../../core/domain/ids';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import type { ServiceWriteInput, ServiceWriteTarget } from '../types';

type Kind = ServiceWriteInput['operation']['kind'];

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
    /** Lit le projet (« Lire un projet »). */
    project: (id: string) => once(`p|${id}`, () => ask('projects.get', { projectId: id })),
    /** Lit tout objet du projet, sans condition (raccourci : n'accorde que ce que la décision objet par objet accorderait). */
    allItems: (id: string) => once(`a|${id}`, () => ask('items.get', { projectId: id })),
    /** Lit tout objet d'un type du projet, sans condition (même raccourci). */
    allOfType: (id: string, t: string) => once(`t|${id}|${t}`, () => d.allItems(id) || ask('items.get', { projectId: id, typeKey: t })),
    /** Lit cet objet (ligne connue, supprimée comprise). */
    row: (r: ReadRow) =>
      once(`i|${r.id}`, () => d.allOfType(r.projectId, r.typeKey) || ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, objectId: r.id, subject: { title: r.title, state: r.state, fields: r.fields } })),
    /**
     * Lit l'objet de cet identifiant (supprimés compris) ; introuvable : cible non résolue (seule une lecture de tout
     * l'espace, ou la copie de cet objet, la couvre). Ligne lue en SQL, mémoire consultée d'abord ; un objet qui ne se
     * relit plus (type absent de la méthode, valeurs non conformes) est décidé sur sa ligne ; une décision qui échoue
     * vaut « non lu », jamais une exception.
     */
    item: (id: string): boolean => {
      const known = memo.get(`i|${id}`);
      if (known !== undefined) return known;
      try {
        const r = s.db.get<{ id: string; project_id: string; type_key: string; title: string; state: string | null; fields: string }>(
          'SELECT id, project_id, type_key, title, state, fields FROM items WHERE id = ?',
          id,
        );
        if (!r) return once(`i|${id}`, () => ask('items.get', { projectId: null, objectId: id }));
        return d.row({ id: r.id, projectId: r.project_id, typeKey: r.type_key, title: r.title, state: r.state, fields: parseJson<FieldValues>(r.fields, {}) });
      } catch {
        return once(`i|${id}`, () => false);
      }
    },
  };
  return d;
}
