/**
 * Lectures du compte de l'appel, décidées « à blanc » (chantier SEC), sans trace ni écriture — contrairement à
 * `app.checkAccess`, qui inscrit chaque refus au Journal. La décision est celle de `session.checkServiceWrite` pour une
 * méthode de lecture (`items.get`, `projects.get`) : branche « lecture » de la décision installée par `access`
 * (décision ordinaire, puis permissions dérivées « invité » et « copie partielle »). Mode individuel (aucune décision
 * installée, ou `access` hors équipe) : tout est accordé.
 *
 * Copie de la variante de référence `portfolio/reads.ts` (l'import entre modules est interdit par `lint:boundaries`) :
 * à l'écriture de ce fichier, même code (comparé par `diff`), sauf la constante `PORTFOLIO_READ`, absente ici (la nature
 * d'opération est passée par l'appelant : `'import'`). En particulier, `item` ne lève jamais : un objet qui ne se
 * relit plus, ou une décision qui échoue (copie reçue illisible), est non lu, sans message (comme `extensions`). Le
 * module n'appelle pas `item` aujourd'hui (rapprochement : `row` et `allOfType` sur des cibles résolues, qui ne
 * consultent pas les copies) ; essai `sec-lectures-copie-illisible.test.ts`. Emplacement commun demandé à la
 * coordination, non encore décidé.
 *
 * Aucun raccourci « lit tout l'espace » : une cible d'espace est accordée à un compte partiel par la permission dérivée
 * « copie partielle » dès que le poste détient une copie d'un projet (`access/reach.ts`, `copyReadGranted`) ; elle ne
 * prouve donc jamais qu'un compte lit tout, et le module ne s'en sert pas (critère « compte partiel » : `allOfType` de
 * chaque type, `ImportService.partialAccount`). Un décideur par appel : il capture le compte actif, il n'est jamais
 * conservé d'un appel à l'autre ; ses décisions sont mémorisées le temps de l'appel.
 */
import type { FieldValues } from '../../../core/contracts/entities';
import { newId } from '../../../core/domain/ids';
import type { WorkspaceSession } from '../../workspace/session';
import type { ServiceWriteInput, ServiceWriteTarget } from '../types';

type Kind = ServiceWriteInput['operation']['kind'];

/** Colonnes d'un objet utiles à la décision (règles de portée sur le type, le titre, l'état ou les valeurs : « @moi »…). */
export interface ReadRow {
  id: string;
  projectId: string;
  typeKey: string;
  title: string;
  state: string | null;
  fields: FieldValues;
}

interface ItemColumns {
  id: string;
  project_id: string;
  type_key: string;
  title: string;
  state: string | null;
  fields: string | null;
}

/**
 * Ligne de l'objet relue telle quelle (supprimée comprise), sans recharger la méthode ni valider les valeurs ;
 * `undefined` : introuvable ; `null` : ne se relit plus (erreur de lecture, valeurs illisibles ou qui ne sont pas un
 * objet).
 */
function readRow(s: WorkspaceSession, id: string): ReadRow | null | undefined {
  try {
    const r = s.db.get<ItemColumns>('SELECT id, project_id, type_key, title, state, fields FROM items WHERE id = ?', id);
    if (!r) return undefined;
    const fields: unknown = r.fields === null ? {} : JSON.parse(r.fields);
    if (fields === null || typeof fields !== 'object' || Array.isArray(fields)) return null;
    return { id: r.id, projectId: r.project_id, typeKey: r.type_key, title: r.title, state: r.state, fields: fields as FieldValues };
  } catch {
    return null;
  }
}

export type ReadDecider = ReturnType<typeof readDecider>;

export function readDecider(s: WorkspaceSession, kind: Kind) {
  const actor = s.actor;
  const operation = { kind, operationId: s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
  // `action` est sans effet pour une méthode de lecture (décision de lecture d'`authorizeServiceWrite`).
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
    /** Lit la fiche du projet (« Lire un projet » : même règle que le filtre d'accès des listes du portefeuille). */
    project: (id: string) => once(`p|${id}`, () => ask('projects.get', { projectId: id })),
    /** Lit tout objet du projet, sans condition (raccourci : n'accorde que ce que la décision objet par objet accorderait). */
    allItems: (id: string) => once(`a|${id}`, () => ask('items.get', { projectId: id })),
    /** Lit tout objet d'un type du projet, sans condition (même raccourci). */
    allOfType: (id: string, typeKey: string) => once(`t|${id}|${typeKey}`, () => d.allItems(id) || ask('items.get', { projectId: id, typeKey })),
    /** Lit cet objet (ligne connue du module, supprimée comprise). */
    row: (r: ReadRow) =>
      once(
        `i|${r.id}`,
        () => d.allOfType(r.projectId, r.typeKey) || ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, objectId: r.id, subject: { title: r.title, state: r.state, fields: r.fields } }),
      ),
    /**
     * Lit l'objet de cet identifiant, relu par SQL (supprimé compris). Introuvable : cible non résolue (une lecture de
     * tout l'espace, ou la copie détenue de cet objet, la couvre ; comme l'appel direct). Objet qui ne se relit plus, ou
     * décision qui échoue (copie reçue illisible : `INTERNAL` levé par le port des copies, message portant l'identifiant
     * de l'objet) : non lu, jamais une exception — l'appelant n'échoue pas et ne transmet
     * aucun message ; même règle que la copie d'`extensions`.
     */
    item: (id: string): boolean => {
      const known = memo.get(`i|${id}`);
      if (known !== undefined) return known;
      try {
        const r = readRow(s, id);
        if (r === null) return once(`i|${id}`, () => false);
        if (r === undefined) return once(`i|${id}`, () => ask('items.get', { projectId: null, objectId: id }));
        return d.row(r);
      } catch {
        return once(`i|${id}`, () => false);
      }
    },
  };
  return d;
}
