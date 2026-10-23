/**
 * Lectures du compte de l'appel, décidées « à blanc » (chantier SEC), sans trace ni écriture — contrairement à
 * `app.checkAccess` ou à un appel imbriqué, qui inscrivent chaque refus au Journal (un événement par candidat refusé). La
 * décision est celle de `session.checkServiceWrite` pour une méthode de lecture (`items.get`, `projects.get`) : branche
 * « lecture » de la décision installée par `access` (décision ordinaire, puis permissions dérivées « invité » et « copie
 * partielle »). Mode individuel (aucune décision installée, ou `access` hors équipe) : tout est accordé.
 *
 * Égalité vérifiée par les essais `tests/integration/sec-portfolio-lectures.test.ts` et `sec-portfolio-cibles.test.ts` :
 * `item`/`row` rendent la décision d'un appel direct de `items.get` et du filtre d'accès (`itemReader`), objet copié et
 * identifiant inconnu compris ; `project` rend celle du filtre `canRead('projects.get')` et d'un appel direct pour tout
 * projet réel. Écart voulu : `project` passe une cible résolue, il refuse donc un projet absent des tables réelles même
 * détenu en copie (l'appel direct l'accorderait) ; sans effet ici, un projet copié n'étant pas listé. Aucun raccourci
 * « lit tout l'espace » : une cible d'espace est accordée à un compte partiel par la permission dérivée « copie
 * partielle » dès qu'un projet est détenu en copie (`access/reach.ts`), elle ne prouve donc pas qu'un compte lit tout.
 *
 * Variante de référence : `extensions` et `imports` en tiennent chacun une copie (l'import entre modules est interdit,
 * `lint:boundaries`). Ces copies doivent être alignées sur celle-ci — seule différence voulue, la nature d'opération
 * propre au module (`PORTFOLIO_READ` ici) ; ce fichier n'affirme pas qu'elles le sont, leur alignement revient à leurs
 * responsables. Un emplacement commun, ou un port de lecture d'`access`, est demandé à la coordination. `item` ne lève
 * jamais : ligne illisible ou décision qui échoue (copie reçue corrompue) valent « non lu », comme dans `extensions`
 * (essai `sec-lectures-copie-illisible.test.ts`).
 *
 * Tranche SEC-2a (REV-PI-2) : `lists` (liste des projets accordée) et `narrow` (lecture de portée « type » ou « objet »)
 * reproduisent la règle de `projects.list` pour la synthèse et la charge partagée (`PortfolioService.seenItems`) ;
 * `reads` est `row` sans exception (décision qui échoue = non lu).
 *
 * Nature d'opération : « portfolio » est absente de `ServiceOperationKind` (contrat de la coordination, même point
 * ouvert que les natures « meeting » et « document ») ; la décision ne s'en sert que pour le libellé d'un message de
 * refus, jamais rendu ici. Un décideur par appel : il capture le compte actif, il n'est jamais conservé d'un appel à
 * l'autre ; ses décisions sont mémorisées le temps de l'appel.
 */
import type { FieldValues } from '../../../core/contracts/entities';
import { newId } from '../../../core/domain/ids';
import type { WorkspaceSession } from '../../workspace/session';
import type { ServiceWriteInput, ServiceWriteTarget } from '../types';

type Kind = ServiceWriteInput['operation']['kind'];

/** Nature d'opération du portefeuille (voir l'en-tête). */
export const PORTFOLIO_READ = 'portfolio' as string as Kind;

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
  const ask = (method: 'items.get' | 'items.list' | 'projects.get' | 'projects.list', target: ServiceWriteTarget) =>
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
    /** `row` qui ne lève jamais : décision qui échoue = non lu (tranche SEC-2a). */
    reads: (r: ReadRow): boolean => safe(() => d.row(r)),
    /**
     * Liste des projets accordée (`projects.list`, capacité de portée quelconque : il suffit d'une permission sans règle
     * sur une portée) ; refusée, le compte ne voit aucun projet (tranche SEC-2a).
     */
    lists: () => once('l', () => safe(() => ask('projects.list', { projectId: null }))),
    /**
     * Lecture de cet objet accordée par une permission de portée **« type » ou « objet »** de son projet (tranche SEC-2a) :
     * c'est la condition de `projects.list` pour un projet dont le compte ne lit pas la fiche — « une lecture de portée
     * plus étroite (type, objet) dans ce projet » **et** « au moins un élément lu » (`listsProject`, `partialSummary` du
     * module `access`). Décidée sans lire les attributions, par deux décisions à blanc dont l'écart isole la portée :
     * - « type » : `items.get` accordée sur le type et l'objet (valeurs comprises, règle évaluée), refusée sur le projet
     *   seul (aucune portée « espace » ou « projet » n'accepte cet objet) — sans identifiant d'objet, la permission
     *   dérivée « invité » ne joue pas ;
     * - « objet » : `items.list` (hors des lectures de l'invité, `GUEST_READ_METHODS`) accordée sur l'objet, refusée sur
     *   son type.
     * Vrai seulement si une telle permission existe et accepte l'objet ; jamais vrai par une permission de l'espace ou
     * du projet, avec ou sans règle (« @moi »), ni par une invitation. Écarts avec `projects.list` (toujours dans le sens
     * « moins vu ») : voir `PortfolioService.seenItems`. Décision qui échoue : faux.
     */
    narrow: (r: ReadRow): boolean =>
      once(`n|${r.id}`, () =>
        safe(() => {
          const subject = { title: r.title, state: r.state, fields: r.fields };
          const p = r.projectId;
          if (ask('items.get', { projectId: p, typeKey: r.typeKey, subject }) && !ask('items.get', { projectId: p, subject })) return true;
          return ask('items.list', { projectId: p, typeKey: r.typeKey, objectId: r.id, subject }) && !ask('items.list', { projectId: p, typeKey: r.typeKey, subject });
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
