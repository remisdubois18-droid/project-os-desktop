/**
 * Lectures du compte de l'appel, décidées « à blanc » (chantier SEC), sans trace ni écriture — contrairement à
 * `app.checkAccess`, qui inscrit chaque refus au Journal. La décision est celle de `session.checkServiceWrite` pour une
 * méthode de lecture (`items.get`, `projects.get`, `projects.list`) : branche « lecture » de la décision installée par
 * `access` (décision ordinaire, puis permissions dérivées « invité » et « copie partielle »). Mode individuel (aucune
 * décision installée, ou `access` hors équipe) : tout est accordé.
 *
 * Copie de la variante de référence `portfolio/reads.ts` (l'import entre modules est interdit par `lint:boundaries`) :
 * depuis la tranche SEC-2f, même code que la référence de la tranche SEC-2a (comparé par `diff`, du premier `import` à
 * la fin), sauf la constante `PORTFOLIO_READ`, absente ici (la nature d'opération est passée par l'appelant :
 * `'import'`) ; les commentaires de `narrow` et d'`item` renvoient au portefeuille, leur règle vaut ici à l'identique.
 * `lists`, `narrow` (avec le port des invitations `GuestPort`) et `reads` servent la règle « projet listé » du nom de
 * projet de l'aperçu (`ImportService.listedProject`, décision SEC-9 du propriétaire, 2026-10-24). `item` ne lève
 * jamais : un objet qui ne se relit plus, ou une décision qui échoue (copie reçue illisible), est non lu, sans message
 * (comme `extensions`) ; le module n'appelle pas `item` aujourd'hui (essai `sec-lectures-copie-illisible.test.ts`).
 * Emplacement commun, ou port de lecture d'`access` (D-SEC-4), demandé à la coordination, non encore décidé.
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
import type { MeetingGuestPorts, ServiceWriteInput, ServiceWriteTarget } from '../types';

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

/**
 * Port des invitations du poste (module des réunions), tel que le module `access` le consulte pour la permission dérivée
 * « invité » (`guestReadGranted` : même port, `ctx.app.modules`) : `null`, aucun module ne le fournit (aucune lecture
 * n'est alors tenue d'une invitation) ; `undefined`, inconnu de l'appelant — refus prudent : toute lecture accordée sur
 * un objet précis est alors tenue pour une invitation possible (`narrow` ne s'y fie pas).
 */
export type GuestPort = MeetingGuestPorts | null | undefined;

export function readDecider(s: WorkspaceSession, kind: Kind, guestPort?: GuestPort) {
  const actor = s.actor;
  const operation = { kind, operationId: s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
  // `action` est sans effet pour une méthode de lecture (décision de lecture d'`authorizeServiceWrite`).
  const ask = (method: 'items.get' | 'projects.get' | 'projects.list', target: ServiceWriteTarget) =>
    s.checkServiceWrite({ operation, action: 'update', method, target }).allowed;
  /** Décision qui échoue : refus (« non lu »), jamais une exception ni un message transmis. */
  const safe = (f: () => boolean): boolean => {
    try {
      return f();
    } catch {
      return false;
    }
  };
  const memo = new Map<string, boolean>();
  const once = (key: string, f: () => boolean): boolean => {
    const known = memo.get(key);
    if (known !== undefined) return known;
    const v = f();
    memo.set(key, v);
    return v;
  };
  /**
   * Le compte est-il (peut-être) invité à cet objet (réunion, objet qu'elle a produit, pièce jointe) ? Port inconnu ou
   * qui échoue : oui (prudent) ; aucun port : non.
   */
  const guest = (objectId: string): boolean => {
    if (guestPort === null) return false;
    if (guestPort === undefined) return true;
    try {
      return guestPort.guestsOf(s, objectId).includes(actor.id);
    } catch {
      return true;
    }
  };
  const d = {
    /** Lit la fiche du projet (« Lire un projet » : même règle que le filtre d'accès des listes du portefeuille). */
    project: (id: string) => once(`p|${id}`, () => ask('projects.get', { projectId: id })),
    /** Lit tout objet du projet, sans condition (raccourci : n'accorde que ce que la décision objet par objet accorderait). */
    allItems: (id: string) => once(`a|${id}`, () => ask('items.get', { projectId: id })),
    /**
     * Lit tout objet d'un type du projet, sans condition (même raccourci). Cible sans objet ni valeurs : ni l'invitation
     * (cible objet), ni la copie partielle (cible résolue), ni une permission à règle ne l'accordent — seulement une
     * permission **sans règle** de portée « espace », « projet » ou « type ».
     */
    allOfType: (id: string, typeKey: string) => once(`t|${id}|${typeKey}`, () => d.allItems(id) || ask('items.get', { projectId: id, typeKey })),
    /** Lit cet objet (ligne connue du module, supprimée comprise). */
    row: (r: ReadRow) =>
      once(
        `i|${r.id}`,
        () => d.allOfType(r.projectId, r.typeKey) || ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, objectId: r.id, subject: { title: r.title, state: r.state, fields: r.fields } }),
      ),
    /** `row` qui ne lève jamais : décision qui échoue = non lu (tranche SEC-2a). */
    reads: (r: ReadRow): boolean => safe(() => d.row(r)),
    /**
     * Liste des projets accordée (`projects.list`, capacité de portée quelconque : il suffit d'une permission sans règle
     * sur une portée) ; refusée, le compte ne voit aucun projet (tranche SEC-2a).
     */
    lists: () => once('l', () => safe(() => ask('projects.list', { projectId: null }))),
    /**
     * Cet objet est lu par une permission **ordinaire** de portée « type » ou « objet » de son projet (tranche SEC-2a,
     * reprise AC-1) : preuve, pour un projet dont le compte ne lit pas la fiche, des deux conditions de `projects.list`
     * (`listsProject` du module `access`) — une lecture de portée plus étroite (type, objet) dans ce projet
     * (`readsWithin`) **et** un objet vivant lu par la décision ordinaire d'`items.get` (`readableItemsOf`, qui ignore
     * invitations et copies). Décidée sans lire les attributions, par des décisions à blanc dont l'écart isole la portée
     * (les règles ne portent que sur le titre, l'état et les valeurs — `subject` —, jamais sur le type) :
     * - précondition : l'objet est lu (`row`) ;
     * - « type » : `items.get` accordée sur le type avec les valeurs de l'objet, refusée sur le projet avec les mêmes
     *   valeurs — seule une permission de portée « type » (de ce projet, ou de tout projet) accepte l'une sans l'autre ;
     *   sans identifiant d'objet, ni l'invitation ni la copie ne jouent ;
     * - « objet » : `items.get` accordée sur l'objet, refusée sur son type avec les mêmes valeurs, **et le compte n'est pas
     *   invité à l'objet** (`guest` : l'invitation est la seule permission dérivée sur une cible objet résolue) — seule une
     *   permission de portée « objet » l'accorde alors.
     * Jamais vrai par une permission de l'espace ou du projet (avec ou sans règle), par une invitation, ni par une autre
     * capacité qu'`items.get` (`items.list` seule sur l'objet : relecture, compte G2/G4). Écarts avec `projects.list`,
     * toujours « moins vu » : voir `PortfolioService.seenItems` — dont l'objet aussi lu par une permission à règle
     * remplie de portée espace ou projet : la branche « type » rend alors faux et la branche « objet » n'est pas tentée
     * (formes X4, X5, X16 de la seconde relecture). Décision qui échoue : faux.
     */
    narrow: (r: ReadRow): boolean =>
      once(`n|${r.id}`, () =>
        safe(() => {
          if (!d.row(r)) return false;
          const subject = { title: r.title, state: r.state, fields: r.fields };
          if (ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, subject })) return !ask('items.get', { projectId: r.projectId, subject });
          return !guest(r.id);
        }),
      ),
    /**
     * Lit l'objet de cet identifiant, relu par SQL (supprimé compris). Introuvable : cible non résolue (une lecture de
     * tout l'espace, ou la copie détenue de cet objet, la couvre ; comme l'appel direct). Objet qui ne se relit plus, ou
     * décision qui échoue (copie reçue illisible : `INTERNAL` levé par le port des copies, message portant l'identifiant
     * de l'objet) : non lu, jamais une exception — l'appelant (synthèse du portefeuille) n'échoue pas et ne transmet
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
