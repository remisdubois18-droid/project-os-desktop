/**
 * Lectures du compte de l'appel, décidées « à blanc » (chantier SEC, conception §1) : la décision d'accès d'un appel
 * direct de `items.get` / `projects.get` (décision ordinaire, puis permissions dérivées « invité » et « copie
 * partielle » : `session.checkServiceWrite`, branche « lecture » d'`authorizeServiceWrite` du module `access`), sans
 * trace ni écriture — contrairement à `app.checkAccess`, qui inscrit chaque refus au Journal. Mode individuel (aucune
 * décision installée, ou `access` hors équipe) : tout est accordé.
 *
 * Copie : les modules `extensions`, `portfolio` et `imports` ont chacun la leur (l'import entre modules est interdit,
 * `lint:boundaries`). Elles DOIVENT rendre les mêmes décisions. Vérifié par la sonde de la relecture finale SEC (7 comptes,
 * 31 cibles, à `a91f0ca`), puis par l'essai `sec-lectures-copie-illisible.test.ts` pour le dernier écart, corrigé
 * dans les deux autres : ligne d'objet illisible et décision qui échoue (copie reçue corrompue) valent « non lu » dans
 * les trois, `item` ne lève jamais. Écriture propre à ce module (`parseJson`, `try/catch` autour de la relecture et de la
 * décision), décisions égales. Écart voulu, commun aux trois copies : `project` passe une cible résolue ; il refuse donc
 * un projet absent des tables réelles même détenu en copie, que l'appel direct `projects.get` accorderait (permission
 * dérivée « copie partielle ») — effet ici : une exécution qui a lu un projet copié est masquée au compte qui ne lit ce
 * projet que par sa copie, sans fuite. Emplacement commun, ou port de lecture du module `access`, demandé à la
 * coordination. Propre à ce module : la nature d'opération `extension`.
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
 *
 * Écart voulu avec les copies `imports` et `portfolio` (tranche SEC-2e, même méthode que `backup/reads.ts`, SEC-2c) :
 * option `invited`, passée par le seul journal d'activité (`ExtensionService.activity`). La décision de lecture
 * d'`access` accorde `items.get` à l'invité d'une réunion (permission dérivée « invité » : la réunion, l'objet qu'elle a
 * produit, une pièce jointe) ; or le journal d'activité est un historique, et `history.list` est volontairement exclu
 * des lectures d'invité (`access/reach.ts`, `GUEST_READ_METHODS`). Avec `invited` (port `meetingGuests.guestsOf` relu
 * par l'appelant), un objet dont le compte est invité n'est tenu pour lu que par une lecture **hors invitation** : tout le
 * type dans le projet, ou la décision `items.get` sur la même cible sans identifiant d'objet (type et valeurs : les
 * règles des rôles sont évaluées ; la permission dérivée « invité », qui exige un objet, n'y entre pas). Objet absent des
 * tables (pièce jointe) dont le compte est invité : redécidé comme un objet inconnu (`UNKNOWN_TARGET_ID`, cible non
 * résolue : ni copie, ni invité, ni objet) — accordé au seul compte qui lit tout l'espace par une décision ordinaire
 * (mode individuel, administrateur, lecteur de tout l'espace : vues strictement inchangées), refusé à tout compte
 * partiel, que le poste détienne une copie ou non (reprise SEC-2e : la cible d'espace sans objet, employée d'abord, est
 * accordée par la copie partielle). Aussi prudent que `backup/reads.ts` (`&& !invité`), sans y masquer l'administrateur
 * ni le lecteur de tout l'espace invités. Limite prudente commune : une permission de portée « objet » sur un objet
 * dont le compte est aussi invité n'est pas reconnue (non lu). Sans `invited` (panneaux, libellés d'accords) : décision
 * de `items.get` telle quelle, invitation comprise — un panneau ne rend que ce qu'un appel direct rendrait.
 */
import type { FieldValues } from '../../../core/contracts/entities';
import { newId } from '../../../core/domain/ids';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import type { ServiceWriteInput, ServiceWriteTarget } from '../types';

type Kind = ServiceWriteInput['operation']['kind'];

/**
 * Cible du journal que la relecture ne reconnaît pas : décidée comme un objet introuvable (cible non résolue, que seule
 * une permission de lecture de tout l'espace couvre). Ni la copie partielle ni l'invité ne doivent l'accorder : aucun
 * objet, aucune copie ni aucune réunion ne doit porter cet identifiant. Il compte donc plus de 64 caractères, au-delà de
 * tout identifiant reçu d'un point de synchronisation (identifiants de copie bornés à 64 caractères par le protocole,
 * `src/core/sync/protocol.ts`) ; ses espaces le mettent en outre hors du motif des identifiants tirés par l'espace.
 * Jamais la cible d'espace `{ projectId: null }` sans objet, que la copie partielle accorde dès qu'un projet est détenu
 * en copie. Exportée pour l’essai qui vérifie que le protocole refuse une copie de cet identifiant. Définie ici (et non dans
 * `service.ts`, qui la réexporte) : `item` la reprend pour un objet absent des tables dont le compte est invité (SEC-2e).
 */
export const UNKNOWN_TARGET_ID = 'cible inconnue du journal d’activité : aucun objet, aucune copie ni aucune réunion ne porte cet identifiant';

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
    /** Lit cet objet (ligne connue, supprimée comprise) ; avec `invited`, hors invitation (voir l'en-tête). */
    row: (r: ReadRow) =>
      once(`i|${r.id}`, () => {
        if (d.allOfType(r.projectId, r.typeKey)) return true;
        const subject = { title: r.title, state: r.state, fields: r.fields };
        if (!ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, objectId: r.id, subject })) return false;
        // Lecture accordée, peut-être par la seule invitation : redécidée sans identifiant d'objet (aucune dérivée « invité »).
        return !isInvited(r.id) || ask('items.get', { projectId: r.projectId, typeKey: r.typeKey, subject });
      }),
    /**
     * Lit l'objet de cet identifiant (supprimés compris) ; introuvable : cible non résolue (seule une lecture de tout
     * l'espace, ou la copie de cet objet, la couvre). Ligne lue en SQL, mémoire consultée d'abord ; un objet qui ne se
     * relit plus (type absent de la méthode, valeurs non conformes) est décidé sur sa ligne ; valeurs illisibles ou qui
     * ne sont pas un objet (`parseJson` lève) et décision qui échoue (copie reçue corrompue) valent « non lu », jamais
     * une exception.
     */
    item: (id: string): boolean => {
      const known = memo.get(`i|${id}`);
      if (known !== undefined) return known;
      try {
        const r = s.db.get<{ id: string; project_id: string; type_key: string; title: string; state: string | null; fields: string }>(
          'SELECT id, project_id, type_key, title, state, fields FROM items WHERE id = ?',
          id,
        );
        if (!r) {
          // Absent des tables (pièce jointe…) et compte invité : redécidé sur un objet INCONNU (sentinelle), jamais sur la
          // cible d'espace sans objet (que la copie partielle accorde dès qu'un projet est détenu en copie).
          return once(`i|${id}`, () => ask('items.get', { projectId: null, objectId: id }) && (!isInvited(id) || ask('items.get', { projectId: null, objectId: UNKNOWN_TARGET_ID })));
        }
        return d.row({ id: r.id, projectId: r.project_id, typeKey: r.type_key, title: r.title, state: r.state, fields: parseJson<FieldValues>(r.fields, {}) });
      } catch {
        return once(`i|${id}`, () => false);
      }
    },
  };
  return d;
}
