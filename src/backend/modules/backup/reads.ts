/**
 * Lectures du compte de l'appel, décidées « à blanc » (chantier SEC, tranche SEC-2c), sans trace ni écriture —
 * contrairement à `app.checkAccess` ou à un appel imbriqué, qui inscrivent chaque refus au Journal. La décision est celle
 * de `session.checkServiceWrite` pour une méthode de lecture (`items.get`, `projects.get`) : branche « lecture » de la
 * décision installée par `access` (décision ordinaire, puis permissions dérivées « invité » et « copie partielle »).
 * Mode individuel (aucune décision installée, ou `access` hors équipe) : tout est accordé.
 *
 * Copie de la variante de référence `portfolio/reads.ts` (l'import entre modules est interdit par `lint:boundaries`) :
 * à l'écriture de ce fichier, même code (comparé par `diff`), sauf la constante de nature d'opération (`BACKUP_READ`
 * ici, au lieu de `PORTFOLIO_READ`) et le nom de l'appelant dans un commentaire. Quatrième copie (après `extensions`,
 * `imports`, `portfolio`) : emplacement commun, ou port de lecture du module `access`, demandé à la coordination
 * (D-SEC-4). `item` ne lève jamais : ligne illisible ou décision qui échoue (copie reçue corrompue) valent « non lu ».
 *
 * Aucun raccourci « lit tout l'espace » : une cible d'espace est accordée à un compte partiel par la permission dérivée
 * « copie partielle » dès qu'un projet est détenu en copie (`access/reach.ts`) ; elle ne prouve donc pas qu'un compte lit
 * tout (le Journal ne s'en sert pas : voir `audit.ts`, « administrateur »). Un décideur par appel : il capture le compte
 * actif, il n'est jamais conservé d'un appel à l'autre ; ses décisions sont mémorisées le temps de l'appel.
 *
 * Nature d'opération : « backup » est absente de `ServiceOperationKind` (contrat de la coordination, même point ouvert
 * que « portfolio ») ; la décision ne s'en sert que pour le libellé d'un message de refus, jamais rendu ici.
 *
 * Écart voulu avec `portfolio/reads.ts` (reprise SEC-2c, relecture B-1) : option `invited`. La décision de lecture
 * d'`access` accorde `items.get` à l'invité d'une réunion (permission dérivée « invité » : la réunion, l'objet qu'elle a
 * produit, une pièce jointe) ; or `history.list` est volontairement exclu de ces lectures (`access/reach.ts`,
 * `GUEST_READ_METHODS` : l'historique de la réunion contournerait la neutralisation du document invité). Avec `invited`
 * (port `meetingGuests.guestsOf` relu par l'appelant), un objet dont le compte est invité n'est tenu pour lu que par une
 * lecture **hors invitation** : tout le type dans le projet, ou la décision `items.get` sur une cible sans identifiant
 * d'objet (type et valeurs de l'objet : les règles des rôles sont évaluées ; la permission dérivée « invité », qui exige
 * un objet, et la « copie partielle », qui exige une cible non résolue, n'y entrent pas). Limite prudente : une
 * permission de portée « objet » sur un objet dont le compte est aussi invité n'est pas reconnue (non lu). Objet absent
 * des tables dont le compte est invité (pièce jointe) : non lu.
 */
import type { FieldValues } from '../../../core/contracts/entities';
import { newId } from '../../../core/domain/ids';
import type { WorkspaceSession } from '../../workspace/session';
import type { ServiceWriteInput, ServiceWriteTarget } from '../types';

type Kind = ServiceWriteInput['operation']['kind'];

/** Nature d'opération du Journal de l'espace (voir l'en-tête). */
export const BACKUP_READ = 'backup' as string as Kind;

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

export function readDecider(s: WorkspaceSession, kind: Kind, invited?: (objectId: string) => boolean) {
  const actor = s.actor;
  const operation = { kind, operationId: s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
  // `action` est sans effet pour une méthode de lecture (décision de lecture d'`authorizeServiceWrite`).
  const ask = (method: 'items.get' | 'projects.get', target: ServiceWriteTarget) => s.checkServiceWrite({ operation, action: 'update', method, target }).allowed;
  const memo = new Map<string, boolean>();
  // Invitation illisible (le port lève) : tenue pour une invitation — seule une lecture hors invitation compte alors.
  const isInvited = (id: string): boolean => {
    if (!invited) return false;
    try {
      return invited(id);
    } catch {
      return true;
    }
  };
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
    /** Lit cet objet (ligne connue du module, supprimée comprise) ; avec `invited`, hors invitation (voir l'en-tête). */
    row: (r: ReadRow) =>
      once(`i|${r.id}`, () => {
        if (d.allOfType(r.projectId, r.typeKey)) return true;
        const subject = { title: r.title, state: r.state, fields: r.fields };
        if (!ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, objectId: r.id, subject })) return false;
        // Lecture accordée, peut-être par la seule invitation : redécidée sans identifiant d'objet (aucune dérivée).
        return !isInvited(r.id) || ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, subject });
      }),
    /**
     * Lit l'objet de cet identifiant, relu par SQL (supprimé compris). Introuvable : cible non résolue (une lecture de
     * tout l'espace, ou la copie détenue de cet objet, la couvre ; comme l'appel direct). Objet qui ne se relit plus, ou
     * décision qui échoue (copie reçue illisible : `INTERNAL` levé par le port des copies, message portant l'identifiant
     * de l'objet) : non lu, jamais une exception — l'appelant (Journal de l'espace) n'échoue pas et ne transmet
     * aucun message ; même règle que la copie d'`extensions`.
     */
    item: (id: string): boolean => {
      const known = memo.get(`i|${id}`);
      if (known !== undefined) return known;
      try {
        const r = readRow(s, id);
        if (r === null) return once(`i|${id}`, () => false);
        if (r === undefined) return once(`i|${id}`, () => ask('items.get', { projectId: null, objectId: id }) && !isInvited(id));
        return d.row(r);
      } catch {
        return once(`i|${id}`, () => false);
      }
    },
  };
  return d;
}
