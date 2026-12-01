/**
 * Service de la liste des personnes (RES-PERS ; UC-18, UC-16). Toute écriture : une transaction ; **aucun événement** au Journal (la
 * liste est propre au poste tant que le partage en équipe est en pause : les noms n'entrent pas dans l'historique répliqué) ; la trace
 * d'une fusion est sur l'alias lui-même (qui a confirmé, quand). Les éléments, les capacités et les jours de travail ne sont jamais
 * réécrits (`src/backend/modules/core/**` reste intact) : une fusion pose un alias, que les lectures regroupées lisent.
 * Les temps passés suivent par le port du module des temps (BAO-4, demande D4, D-274).
 *
 * EQUIPE-DROITS 5 (D-274, réponse 27) — **historique du lien personne-compte** : toute écriture qui pose ou retire un lien écrit une ligne
 * de `people_account_links` (`logLink` : personne, compte relié, compte auteur par son identifiant, date, sens), dans la même transaction,
 * jamais au Journal ; 20 lignes par personne ; effacées avec la personne (`remove`), rattachées à la personne gardée (`merge`) ; rendues
 * par `list` seulement à qui tient `people.setAccount`.
 *
 * **Aucun alias sans confirmation** (relance 1, B2) : un alias n'est posé que par `merge` et par `setAccount` vers un compte d'un autre
 * nom, tous deux confirmés ; `add` et `rename` n'en posent jamais (`rename` échange seulement deux écritures déjà fusionnées, en gardant
 * la confirmation d'origine). **Une fusion ne déplace que l'écriture confirmée** (B3, `planMerge`).
 *
 * Les comptes de l'équipe sont lus par l'appelant (`access.status`, comptes actifs que l'écran propose déjà) et passés en paramètre :
 * `null` hors équipe.
 *
 * RES-PERS2 — **refus mémorisé** (`markDistinct`, `unmarkDistinct`) : une ligne de `people_distinct` par paire de noms, signée (qui, quand).
 * Ni alias ni personne écrits : un refus n'est jamais une fusion, sa levée non plus ; `merge` ne lit pas les refus (une fusion volontaire
 * reste permise, toujours confirmée) et ne les efface pas ; `rename` et `remove` ne les touchent pas (ils valent pour deux noms écrits ainsi).
 */
import { PosError } from '../../../core/contracts/errors';
import type { PeopleState, PersonDistinctRecord, PersonRecord } from '../../../core/contracts/api/people';
import { directoryOf, distinctPairOf, keptAfterMerge, PEOPLE_DISTINCT_MAX, PEOPLE_MAX, PERSON_ALIASES_MAX, planDistinct, planMerge, validatePersonName } from '../../../core/people';
import { normalizeName, sameName } from '../../../core/domain/workcal-resolve';
import { newId } from '../../../core/domain/ids';
import { NO_TIMESHEETS_PEOPLE, TIMESHEETS_PEOPLE_SERVICE, type TimesheetsPeoplePort } from '../../../core/timesheets';
import type { ServiceOperationKind } from '../../workspace/call-context';
import type { WorkspaceSession } from '../../workspace/session';
import { readAccountLinks, readPeople } from './read';

/** Comptes actifs de l'équipe (identifiant, nom affiché) ; `null` : espace individuel. */
export type TeamAccounts = readonly { id: string; name: string }[] | null;

const UNKNOWN_PERSON = 'Cette personne n’est plus dans la liste : rouvrez la liste et recommencez.';
const NOT_TEAM = 'Lier une personne à un compte demande un espace en équipe.';
const UNKNOWN_ACCOUNT = 'Ce compte n’est pas un compte actif de l’équipe.';
/** EQUIPE-DROITS 5a (D-274, réponse 10) : texte du refus du lien à soi, repris mot pour mot par l'écran (`SELF_LINK_NOTE`). */
const SELF_LINK = 'Vous ne pouvez pas vous relier vous-même à une personne de la liste : demandez-le à un autre chef de projet ou à l’administrateur.';
/** EQUIPE-DROITS 5b (D-274, Q-5a-1) : texte du refus de la fusion dans sa propre personne, repris mot pour mot par l'écran (`SELF_MERGE_NOTE`). */
const SELF_MERGE = 'Vous ne pouvez pas fusionner un nom dans votre propre personne : demandez-le à un autre chef de projet ou à l’administrateur.';
const twoAccounts = (a: string, b: string) => `« ${a} » et « ${b} » sont deux comptes de l’équipe : deux comptes ne se fusionnent pas.`;

/** EQUIPE-DROITS 5 : lignes d'historique du lien gardées par personne ; les plus anciennes au-delà sont effacées à l'écriture. */
const PERSON_ACCOUNT_LINKS_MAX = 20;
/** Nature de l'opération déclarée à la décision d'accès (décision à blanc, sans trace). */
const PEOPLE_DECISION = 'people' as string as ServiceOperationKind;

export class PeopleService {
  constructor(private readonly s: WorkspaceSession) {}

  /** La liste ; l'historique des liens (`accountLinks`) seulement pour qui tient la liste (D-274, réponse 27). */
  list(): PeopleState {
    const state = readPeople(this.s.db);
    return this.holdsList() ? { ...state, accountLinks: readAccountLinks(this.s.db) } : state;
  }

  /**
   * Ce compte tient-il la liste (`people.setAccount`) ? Décision à blanc, **sans trace**, pour l'auteur réel (même forme que les jours de
   * travail) ; une décision qui échoue vaut « non ». Espace individuel : oui (la seule personne).
   */
  private holdsList(): boolean {
    try {
      const actor = this.s.actor;
      const operation = { kind: PEOPLE_DECISION, operationId: this.s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
      return this.s.checkServiceWrite({ operation, action: 'update', method: 'people.setAccount', target: { projectId: null } }).allowed;
    } catch {
      return false;
    }
  }

  /**
   * Historique du lien (EQUIPE-DROITS 5) : une ligne pour un lien posé (`linked`) ou retiré — qui (identifiant du compte de l'appel, jamais
   * son nom) et quand. Seule écriture de la table avec `remove` et `merge` ; appelée dans la transaction de l'écriture.
   */
  private logLink(personId: string, accountId: string, linked: boolean): void {
    this.s.db.run('INSERT INTO people_account_links (person_id, account_id, by_account_id, changed_at, linked) VALUES (?, ?, ?, ?, ?)', personId, accountId, this.s.actor.id, this.s.now(), linked ? 1 : 0);
    this.trimLinks(personId);
  }

  /** Borne de l'historique d'une personne : les lignes les plus anciennes au-delà de `PERSON_ACCOUNT_LINKS_MAX` sont effacées. */
  private trimLinks(personId: string): void {
    this.s.db.run(
      'DELETE FROM people_account_links WHERE person_id = ? AND id NOT IN (SELECT id FROM people_account_links WHERE person_id = ? ORDER BY id DESC LIMIT ?)',
      personId,
      personId,
      PERSON_ACCOUNT_LINKS_MAX,
    );
  }

  private person(state: PeopleState, id: string) {
    const p = state.people.find((x) => x.id === id);
    if (!p) throw new PosError('NOT_FOUND', UNKNOWN_PERSON, { id });
    return p;
  }

  /** Pose un alias **signé** (qui confirme, quand) : appelé seulement après une confirmation (`merge`, `setAccount` confirmé). */
  private addAlias(personId: string, alias: string): void {
    const position = (this.s.db.get<{ n: number | null }>('SELECT MAX(position) AS n FROM people_aliases WHERE person_id = ?', personId)?.n ?? 0) + 1;
    this.s.db.run('INSERT INTO people_aliases (alias, person_id, position, confirmed_at, confirmed_by) VALUES (?, ?, ?, ?, ?)', alias, personId, position, this.s.now(), this.s.actor.name);
  }

  /** Comptes actifs de ce nom (écriture exacte). */
  private static accountsNamed(accounts: TeamAccounts, name: string) {
    return (accounts ?? []).filter((a) => sameName(a.name, name));
  }

  /** Compte actif de ce nom, s'il n'y en a qu'un (deux comptes de même nom : ambigu, aucun). */
  private static accountNamed(accounts: TeamAccounts, name: string) {
    const named = PeopleService.accountsNamed(accounts, name);
    return named.length === 1 ? named[0]! : null;
  }

  /**
   * Inscrit une personne ; aucun alias. Le nom d'un compte fait foi : inscrite sous le nom d'un compte actif, la personne est ce compte
   * (liée, comme à la fusion) ; refus si ce compte est déjà lié à une autre personne.
   */
  add(rawName: string, accounts: TeamAccounts): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      if (state.people.length >= PEOPLE_MAX) throw new PosError('VALIDATION', `La liste garde ${PEOPLE_MAX} personnes au plus.`);
      const check = validatePersonName(rawName, directoryOf(state));
      if (!check.ok) throw new PosError('VALIDATION', check.message);
      const account = PeopleService.accountNamed(accounts, check.name);
      const holder = account ? state.people.find((p) => p.accountId === account.id) : undefined;
      if (holder) throw new PosError('VALIDATION', `« ${check.name} » est le nom d’un compte de l’équipe, déjà lié à « ${holder.name} » : le nom du compte fait foi.`);
      const id = newId();
      this.s.db.run('INSERT INTO people (id, name, account_id, created_at) VALUES (?, ?, ?, ?)', id, check.name, account?.id ?? null, this.s.now());
      if (account) this.logLink(id, account.id, true);
      return this.list();
    });
  }

  /**
   * Renomme. **Aucun alias n'est posé** : l'ancien nom redevient un nom libre (le garder compté avec la personne est une fusion, à
   * confirmer par `merge`). Reprendre comme nom une écriture déjà fusionnée avec la personne échange les deux écritures : rien de
   * nouveau n'est fusionné, la ligne de l'alias garde sa confirmation d'origine (date, auteur). Le nom d'un compte fait foi : une
   * personne liée à un compte actif ne prend que le nom de ce compte ; une personne ne prend pas le nom d'un compte auquel elle n'est
   * pas liée ; le nom d'un compte ne devient pas l'autre écriture d'un autre nom.
   */
  rename(id: string, rawName: string, accounts: TeamAccounts): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      const person = this.person(state, id);
      const check = validatePersonName(rawName, directoryOf(state), id);
      if (!check.ok) throw new PosError('VALIDATION', check.message);
      if (check.name === person.name) return state;
      const linked = person.accountId === null ? undefined : (accounts ?? []).find((a) => a.id === person.accountId);
      if (linked && !sameName(linked.name, check.name)) {
        throw new PosError('VALIDATION', `« ${person.name} » est liée au compte « ${linked.name} » : le nom du compte fait foi. Pour lui donner un autre nom, déliez d’abord le compte.`);
      }
      if (!linked && PeopleService.accountsNamed(accounts, check.name).length > 0) {
        throw new PosError('VALIDATION', `« ${check.name} » est le nom d’un compte de l’équipe : pour donner ce nom à la personne, liez-la à ce compte.`);
      }
      const own = person.aliases.find((a) => sameName(a.name, check.name));
      if (own) {
        if (PeopleService.accountsNamed(accounts, person.name).length > 0) {
          throw new PosError('VALIDATION', `« ${person.name} » est le nom d’un compte de l’équipe : il ne devient pas une autre écriture de « ${check.name} » (le nom du compte fait foi).`);
        }
        this.swapWithAlias(person, own.name);
      } else {
        this.s.db.run('UPDATE people SET name = ? WHERE id = ?', check.name, id);
      }
      return this.list();
    });
  }

  /** Échange le nom de la personne et une de ses écritures déjà fusionnées : la ligne de l'alias garde sa confirmation d'origine. */
  private swapWithAlias(person: PersonRecord, alias: string): void {
    this.s.db.run('UPDATE people_aliases SET alias = ? WHERE person_id = ? AND alias = ?', person.name, person.id, alias);
    this.s.db.run('UPDATE people SET name = ? WHERE id = ?', alias, person.id);
  }

  /**
   * Lie ou délie un compte.
   * - Lier un compte du même nom : rien d'autre que le lien.
   * - Lier un compte d'un autre nom **fusionne deux écritures** (la personne prend le nom du compte, son ancien nom devient un alias
   *   signé) : `confirmed` exigé, sinon rien n'est écrit ; refusé si l'ancien nom est lui-même celui d'un autre compte.
   * - Délier : le lien seul ; avec `restoreName` (une autre écriture de la personne), la personne reprend ce nom, cette écriture cesse
   *   d'être un alias et le nom quitté n'en devient pas un — ce qu'un lien avait fait est défait.
   * - **Pas soi-même** (EQUIPE-DROITS 5a ; D-274, réponse 10 du propriétaire) : en équipe, relier une personne **au compte de l'acteur**
   *   est refusé, quel que soit son droit (Administrateur compris) — un autre chef de projet ou l'Administrateur le fait. Refus `FORBIDDEN`,
   *   un seul texte, rien d'écrit, posé après la vérification du compte et avant toute autre règle (« déjà lié », noms, confirmation) :
   *   il ne dit rien de la personne ni des autres comptes (règle des fuites, D-267). Délier (`accountId: null`) reste permis. Les autres
   *   chemins vers un lien au compte de l'acteur n'atteignent qu'une personne neuve (`add`) ; `merge` refuse, en équipe, une personne gardée
   *   qui est ou deviendrait celle de l'acteur (EQUIPE-DROITS 5b) ; `rename`, `unmerge`, `remove` et les refus mémorisés ne lient jamais.
   */
  setAccount(id: string, accountId: string | null, accounts: TeamAccounts, opts: { confirmed?: boolean; restoreName?: string | null } = {}): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      const person = this.person(state, id);
      const restore = opts.restoreName ?? null;
      if (accountId === null) {
        if (restore === null) {
          this.s.db.run('UPDATE people SET account_id = NULL WHERE id = ?', id);
          if (person.accountId !== null) this.logLink(id, person.accountId, false);
          return this.list();
        }
        const alias = person.aliases.find((a) => sameName(a.name, restore));
        if (!alias) throw new PosError('VALIDATION', `« ${normalizeName(restore)} » n’est pas une autre écriture de « ${person.name} ».`);
        if (PeopleService.accountsNamed(accounts, alias.name).length > 0) {
          throw new PosError('VALIDATION', `« ${alias.name} » est le nom d’un compte de l’équipe : la personne ne le reprend pas sans être liée à ce compte.`);
        }
        this.s.db.run('DELETE FROM people_aliases WHERE person_id = ? AND alias = ?', id, alias.name);
        this.s.db.run('UPDATE people SET name = ?, account_id = NULL WHERE id = ?', alias.name, id);
        if (person.accountId !== null) this.logLink(id, person.accountId, false);
        return this.list();
      }
      if (restore !== null) throw new PosError('VALIDATION', 'Reprendre un ancien nom ne va qu’avec « Aucun compte ».');
      if (accounts === null) throw new PosError('VALIDATION', NOT_TEAM);
      const account = accounts.find((a) => a.id === accountId);
      if (!account) throw new PosError('VALIDATION', UNKNOWN_ACCOUNT);
      if (accountId === this.s.actor.id) throw new PosError('FORBIDDEN', SELF_LINK);
      const other = state.people.find((p) => p.accountId === accountId && p.id !== id);
      if (other) throw new PosError('VALIDATION', `Ce compte est déjà lié à « ${other.name} ».`);
      const accountName = normalizeName(account.name);
      if (accountName !== '' && accountName !== person.name) {
        // Le nom du compte fait foi : la personne le prend. Son ancien nom deviendrait une autre écriture du compte : c'est une fusion.
        if (accounts.some((a) => a.id !== accountId && (a.id === person.accountId || sameName(a.name, person.name)))) throw new PosError('VALIDATION', twoAccounts(person.name, accountName));
        const check = validatePersonName(accountName, directoryOf(state), id);
        if (!check.ok) throw new PosError('VALIDATION', `${check.message} Fusionnez d’abord les deux écritures, en gardant « ${accountName} ».`);
        const own = person.aliases.find((a) => sameName(a.name, accountName));
        if (own) {
          // Les deux écritures sont déjà fusionnées (confirmation d'origine gardée) : elles s'échangent, aucun alias nouveau.
          this.swapWithAlias(person, own.name);
        } else {
          if (person.aliases.length + 1 > PERSON_ALIASES_MAX) throw new PosError('VALIDATION', `Une personne garde ${PERSON_ALIASES_MAX} écritures au plus.`);
          if (opts.confirmed !== true) {
            throw new PosError('VALIDATION', `Lier « ${person.name} » au compte « ${accountName} » fusionne ces deux écritures : cela se confirme. Rien n’a été lié.`);
          }
          this.s.db.run('UPDATE people SET name = ? WHERE id = ?', accountName, id);
          this.addAlias(id, person.name);
        }
      }
      this.s.db.run('UPDATE people SET account_id = ? WHERE id = ?', accountId, id);
      // Historique : rien si le même compte est relié de nouveau ; changement de compte : « retiré » de l'ancien, puis « posé » du nouveau.
      if (person.accountId !== accountId) {
        if (person.accountId !== null) this.logLink(id, person.accountId, false);
        this.logLink(id, accountId, true);
      }
      return this.list();
    });
  }

  remove(id: string): PeopleState {
    return this.s.tx(() => {
      this.person(this.list(), id);
      this.s.db.run('DELETE FROM people_aliases WHERE person_id = ?', id);
      this.s.db.run('DELETE FROM people_account_links WHERE person_id = ?', id);
      this.s.db.run('DELETE FROM people WHERE id = ?', id);
      return this.list();
    });
  }

  /**
   * Fusion confirmée (le contrat exige `confirmed: true`). Règles pures : `planMerge` — **une seule écriture est déplacée**, celle que la
   * fenêtre a citée (ni alias gardé ou absorbé, ni personne absorbée avec ses propres alias ou un compte lié). Le nom d'un compte fait
   * foi : une écriture qui est le nom d'un compte actif ne devient l'alias que d'une personne de ce même compte (on garde le nom du
   * compte) ; deux comptes ne se fusionnent pas ; la personne créée sous le nom d'un compte lui est liée. Les alias déjà posés de la
   * personne gardée ne sont pas touchés (confirmation d'origine intacte).
   *
   * **Pas dans sa propre personne** (EQUIPE-DROITS 5b ; D-274, Q-5a-1, par analogie avec la réponse 10) : en équipe, une fusion dont la
   * personne gardée est liée au compte de l'acteur, ou le deviendrait (créée sous le nom de son compte et liée à lui), est refusée, quel que
   * soit son droit (Administrateur compris) — un autre chef de projet ou l'Administrateur la fait. Règle unique : `keptAfterMerge` (noyau, lu
   * aussi par la fenêtre de fusion). Refus `FORBIDDEN`, un seul texte, posé après les refus d'avant (`planMerge`, deux comptes) et avant
   * toute écriture : il ne dit rien de la personne absorbée ni de ses temps (règle des fuites, D-267). Hors équipe : rien ne change.
   */
  merge(keep: string, absorb: string, accounts: TeamAccounts): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      const plan = planMerge(directoryOf(state), keep, absorb);
      if (!plan.ok) throw new PosError('VALIDATION', plan.message);
      const kept = plan.keep.id === null ? null : state.people.find((p) => p.id === plan.keep.id) ?? null;
      const keptAccount = PeopleService.accountNamed(accounts, plan.keep.name);
      const keptAccountId = kept?.accountId ?? keptAccount?.id ?? null;
      // La personne absorbée n'a ni compte lié ni alias (`planMerge`) : reste le cas où l'écriture absorbée est le nom d'un compte actif.
      const absorbedAccounts = PeopleService.accountsNamed(accounts, plan.alias);
      if (absorbedAccounts.length > 0 && !(keptAccountId !== null && absorbedAccounts.some((a) => a.id === keptAccountId))) {
        throw new PosError(
          'VALIDATION',
          keptAccountId !== null
            ? twoAccounts(plan.keep.name, plan.alias)
            : `« ${plan.alias} » est le nom d’un compte de l’équipe : gardez ce nom (le nom du compte fait foi), et fusionnez l’autre écriture avec lui.`,
        );
      }
      // Compte réellement lié à la personne gardée après la fusion (jamais `keptAccountId`, qui compte aussi un compte du même nom lié à une
      // autre personne) : calculé une fois, avant toute écriture, et réemployé par la création de la personne gardée.
      const after = keptAfterMerge(directoryOf(state), plan, accounts, this.s.actor.id);
      if (after.own) throw new PosError('FORBIDDEN', SELF_MERGE);
      let keepId = plan.keep.id;
      if (plan.create) {
        if (plan.removePersonId === null && state.people.length >= PEOPLE_MAX) throw new PosError('VALIDATION', `La liste garde ${PEOPLE_MAX} personnes au plus.`);
        keepId = newId();
        this.s.db.run('INSERT INTO people (id, name, account_id, created_at) VALUES (?, ?, ?, ?)', keepId, plan.keep.name, after.link, this.s.now());
        if (after.link !== null) this.logLink(keepId, after.link, true);
      }
      if (plan.removePersonId !== null) {
        this.s.db.run('DELETE FROM people WHERE id = ?', plan.removePersonId);
        // Historique du lien de la personne absorbée : il suit la personne gardée (comme ses temps), borne réappliquée.
        this.s.db.run('UPDATE people_account_links SET person_id = ? WHERE person_id = ?', keepId, plan.removePersonId);
        this.trimLinks(keepId!);
      }
      this.addAlias(keepId!, plan.alias);
      // BAO-4, demande D4 (D-274) : les temps passés de la personne absorbée suivent la personne gardée, par le port du module des temps
      // (clé de service, sans import du module), dans cette transaction : s'il échoue, toute la fusion est annulée. Le nombre qu'il rend
      // n'est ni rendu ni écrit (la réponse ne dit rien des temps). Exception, en équipe (règle des fuites D-267) : rien ne suit quand la
      // personne gardée est celle du compte qui fusionne — sinon ce compte lirait en détail, comme « ses » temps, ceux d'une autre personne.
      // Depuis EQUIPE-DROITS 5b, cette fusion est refusée plus haut : la garde n'est plus atteinte en équipe ; elle reste en défense si la
      // règle 5b (réversible) était levée. Elle n'agit qu'au moment de la fusion : une fusion faite avant 5b garde son alias (« Défaire la
      // fusion » reste possible).
      const ownPerson = after.own;
      if (plan.removePersonId !== null && !ownPerson) {
        this.s.service<TimesheetsPeoplePort>(TIMESHEETS_PEOPLE_SERVICE, () => NO_TIMESHEETS_PEOPLE).personMerged(plan.removePersonId, keepId!);
      }
      return this.list();
    });
  }

  /**
   * Défait une fusion : l'écriture cesse d'être un alias et redevient un nom à part, **hors liste** ; rien d'autre ne change. Une fusion
   * ne déplaçant qu'une écriture, c'est tout ce qu'elle avait déplacé ; ce qui n'est pas rendu : l'inscription dans la liste d'une
   * personne absorbée (à réinscrire), dit dans la fenêtre de confirmation et dans le guide.
   */
  unmerge(id: string, rawAlias: string): PeopleState {
    return this.s.tx(() => {
      const person = this.person(this.list(), id);
      const alias = person.aliases.find((a) => sameName(a.name, rawAlias));
      if (!alias) throw new PosError('NOT_FOUND', `« ${normalizeName(rawAlias)} » n’est pas une autre écriture de « ${person.name} ».`);
      this.s.db.run('DELETE FROM people_aliases WHERE person_id = ? AND alias = ?', id, alias.name);
      return this.list();
    });
  }

  /**
   * Refus enregistré pour ces deux noms, **dans un ordre ou dans l'autre** (comme `isDistinctPair`, par `sameName`) : l'ordre d'une ligne
   * est celui du tri du jour où elle a été écrite (`localeCompare(…, 'fr')`) ; un autre tri ne doit rendre ni `NOT_FOUND` ni un doublon inversé.
   */
  private static distinctOf(state: PeopleState, [a, b]: readonly [string, string]): PersonDistinctRecord | undefined {
    return state.distinct.find((d) => (sameName(d.names[0], a) && sameName(d.names[1], b)) || (sameName(d.names[0], b) && sameName(d.names[1], a)));
  }

  /**
   * RES-PERS2 — « ce sont deux personnes différentes » : la fusion n'est plus proposée pour ces deux noms. Règles pures : `planDistinct`
   * (écritures voisines, pas déjà la même personne, aucune n'est un alias). Déjà refusée, dans un ordre ou dans l'autre : rien ne change
   * (date et auteur d'origine).
   */
  markDistinct(a: string, b: string): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      const plan = planDistinct(directoryOf(state), a, b);
      if (!plan.ok) throw new PosError('VALIDATION', plan.message);
      const [x, y] = plan.names;
      if (PeopleService.distinctOf(state, plan.names)) return state;
      if (state.distinct.length >= PEOPLE_DISTINCT_MAX) throw new PosError('VALIDATION', `La liste garde ${PEOPLE_DISTINCT_MAX} refus au plus : levez-en un (« Proposer à nouveau ») avant d’en enregistrer un autre.`);
      this.s.db.run('INSERT INTO people_distinct (name_a, name_b, decided_at, decided_by) VALUES (?, ?, ?, ?)', x, y, this.s.now(), this.s.actor.name);
      return this.list();
    });
  }

  /** RES-PERS2 — lève un refus : la ligne seule est retirée, telle qu'elle est enregistrée (dans un ordre ou dans l'autre) ; rien n'est fusionné, la proposition peut revenir. */
  unmarkDistinct(a: string, b: string): PeopleState {
    return this.s.tx(() => {
      const names = distinctPairOf(a, b);
      const known = names ? PeopleService.distinctOf(this.list(), names) : undefined;
      if (!names || !known) throw new PosError('NOT_FOUND', `Aucun refus n’est enregistré pour « ${(names ?? [normalizeName(a), normalizeName(b)])[0]} » et « ${(names ?? [normalizeName(a), normalizeName(b)])[1]} ».`);
      this.s.db.run('DELETE FROM people_distinct WHERE name_a = ? AND name_b = ?', known.names[0], known.names[1]);
      return this.list();
    });
  }
}
