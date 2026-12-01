/**
 * Aide commune des écrans « le compte lit chaque élément du projet » et son libellé de nombre (EQUIPE-DROITS, relance 1 de l'étape 1b,
 * décision (f) de la coordination, D-274 ; fichier propre depuis l'étape 1b-suite, demande 1b-R1-D2). Une seule définition (CH-12) :
 * aucun autre fichier ne la réexporte.
 */
import { wholeProjectReadable } from '../../../core/finance/earned-value';
import { accountOfStatus, call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { capabilitiesFor } from '../../components/permissions';
import { plural } from '../../components/text';

/**
 * **Aide commune des écrans : « le compte lit chaque élément du projet »** (EQUIPE-DROITS, relance 1 de l'étape 1b, décision (f) de la
 * coordination, D-274 ; CH-12 : aucune autre aide). Depuis 1b, une liste ne rend que ce que le compte lit : un écran qui compte, copie,
 * trie ou applique un geste à « toutes » les cartes ne le fait comme pour tout le projet que si cette aide répond oui.
 * Lu **sans trace** dans l'aperçu des droits (`access.status`, puis `access.myPermissions` du projet par `capabilitiesFor`, D-235) et jugé
 * par le prédicat unique du noyau, `wholeProjectReadable` (décisions entières sur `items.list` **et** `items.get`), le même que la valeur
 * acquise. Hors équipe : oui. Une copie reçue ne porte qu'une partie des éléments : non.
 * `analyses/data.ts` (`readsAllItems`) la réemploie.
 */
export async function readsEachItem(project: { id: string; copy?: true | undefined }): Promise<boolean> {
  if (project.copy) return false;
  const status = await call('access.status');
  if (!status.team) return true;
  const capabilities = await capabilitiesFor(accountOfStatus(status), project.id);
  return wholeProjectReadable({ account: true, capabilities });
}

/**
 * La même, pour un écran : `null` tant que la lecture n'est pas faite (l'écran ne dit alors aucun nombre comme complet et n'offre aucun
 * geste sur « tout ») ; une lecture en échec vaut non (au plus prudent). Relue quand les comptes ou les droits changent.
 */
export function useReadsEachItem(project: { id: string; copy?: true | undefined }): boolean | null {
  const q = useQuery(
    () => readsEachItem({ id: project.id, copy: project.copy }),
    [project.id, project.copy === true],
    (notices) => notices.some((n) => n.entityKind.startsWith('access') || n.entityKind === 'workspace'),
  );
  if (q.error) return false;
  return q.data ?? null;
}

/**
 * Nombre d'éléments dit par l'en-tête d'un projet et par la fenêtre de suppression (EQUIPE-DROITS, relance 1 de 1b, décision (f)) :
 * « N éléments » seulement pour un compte qui lit chaque élément du projet (`readsEach`, aide commune `readsEachItem`) ; sinon
 * « N éléments que vous lisez » — la liste ne rend que ce que le compte lit, le nombre n'est jamais présenté comme celui du projet.
 * `none` : mot pour zéro (« Aucun élément » en en-tête, « aucun élément » dans une phrase).
 */
export function readItemCountLabel(count: number, readsEach: boolean, none = 'Aucun élément'): string {
  return readsEach ? plural(count, 'élément', 'éléments', none) : plural(count, 'élément que vous lisez', 'éléments que vous lisez', `${none} que vous lisez`);
}

/**
 * Gestes de colonne « sur toutes les cartes » (EQUIPE-DROITS 1b-suite, décision (k) de la coordination, D-274, suite de (f) et du tri) :
 * « Copier la colonne », « Déplacer toutes les cartes » et « Archiver toutes les cartes » sont réservés à qui lit chaque élément du
 * projet — faits pour un lecteur partiel, ils porteraient sur des cartes qu'il ne voit pas. `rights` : ce que ses droits permettent
 * déjà ; `readsEach` : réponse de `useReadsEachItem` (`null`, pas encore lue : rien n'est offert). La phrase dite est celle du tri
 * (`BOARD_PARTIAL_READ`). Garde d'écran seulement : l'API les permet encore (limite m5 de la relecture).
 */
export function wholeColumnGestures(readsEach: boolean | null, rights: { copy: boolean; moveAll: boolean; archiveAll: boolean }): { copy: boolean; moveAll: boolean; archiveAll: boolean } {
  const whole = readsEach === true;
  return { copy: whole && rights.copy, moveAll: whole && rights.moveAll, archiveAll: whole && rights.archiveAll };
}

/**
 * Mention de la carte d'un projet dont le compte ne lit pas chaque élément (EQUIPE-DROITS 1b-suite, point m6 de la coordination, suite de
 * (f)) : ses nombres sont ceux de ses éléments lus (`projects.list`, décision (j)) ; la carte le dit, entre parenthèses après les nombres.
 */
export const CARD_PARTIAL_READ = 'éléments que vous lisez';
