/**
 * Service de la liste des personnes (RES-PERS ; UC-18, UC-16). Toute écriture : une transaction ; **aucun événement** au Journal (la
 * liste est propre au poste tant que le partage en équipe est en pause : les noms n'entrent pas dans l'historique répliqué) ; la trace
 * d'une fusion est sur l'alias lui-même (qui a confirmé, quand). Les éléments, les capacités et les jours de travail ne sont jamais
 * réécrits (`src/backend/modules/core/**` reste intact) : une fusion pose un alias, que les lectures regroupées lisent.
 *
 * Les comptes de l'équipe sont lus par l'appelant (`access.status`, comptes actifs que l'écran propose déjà) et passés en paramètre :
 * `null` hors équipe.
 */
import { PosError } from '../../../core/contracts/errors';
import type { PeopleState } from '../../../core/contracts/api/people';
import { PEOPLE_MAX, planMerge, validatePersonName } from '../../../core/people';
import { normalizeName, sameName } from '../../../core/domain/workcal-resolve';
import { newId } from '../../../core/domain/ids';
import type { WorkspaceSession } from '../../workspace/session';
import { directoryOf, readPeople } from './read';

/** Comptes actifs de l'équipe (identifiant, nom affiché) ; `null` : espace individuel. */
export type TeamAccounts = readonly { id: string; name: string }[] | null;

const UNKNOWN_PERSON = 'Cette personne n’est plus dans la liste : rouvrez la liste et recommencez.';
const NOT_TEAM = 'Lier une personne à un compte demande un espace en équipe.';
const UNKNOWN_ACCOUNT = 'Ce compte n’est pas un compte actif de l’équipe.';

export class PeopleService {
  constructor(private readonly s: WorkspaceSession) {}

  list(): PeopleState {
    return readPeople(this.s.db);
  }

  private person(state: PeopleState, id: string) {
    const p = state.people.find((x) => x.id === id);
    if (!p) throw new PosError('NOT_FOUND', UNKNOWN_PERSON, { id });
    return p;
  }

  private addAlias(personId: string, alias: string): void {
    const position = (this.s.db.get<{ n: number | null }>('SELECT MAX(position) AS n FROM people_aliases WHERE person_id = ?', personId)?.n ?? 0) + 1;
    this.s.db.run('INSERT INTO people_aliases (alias, person_id, position, confirmed_at, confirmed_by) VALUES (?, ?, ?, ?, ?)', alias, personId, position, this.s.now(), this.s.actor.name);
  }

  /** Compte actif de ce nom, s'il n'y en a qu'un (deux comptes de même nom : ambigu, aucun). */
  private static accountNamed(accounts: TeamAccounts, name: string) {
    const named = (accounts ?? []).filter((a) => sameName(a.name, name));
    return named.length === 1 ? named[0]! : null;
  }

  add(rawName: string): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      if (state.people.length >= PEOPLE_MAX) throw new PosError('VALIDATION', `La liste garde ${PEOPLE_MAX} personnes au plus.`);
      const check = validatePersonName(rawName, directoryOf(state));
      if (!check.ok) throw new PosError('VALIDATION', check.message);
      this.s.db.run('INSERT INTO people (id, name, account_id, created_at) VALUES (?, ?, NULL, ?)', newId(), check.name, this.s.now());
      return this.list();
    });
  }

  /** Renomme : l'ancien nom devient un alias (les éléments ne sont pas réécrits) ; un de ses alias repris comme nom cesse d'être un alias. */
  rename(id: string, rawName: string): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      const person = this.person(state, id);
      const check = validatePersonName(rawName, directoryOf(state), id);
      if (!check.ok) throw new PosError('VALIDATION', check.message);
      if (check.name === person.name) return state;
      this.renameTo(person.id, person.name, check.name);
      return this.list();
    });
  }

  private renameTo(id: string, from: string, to: string): void {
    this.s.db.run('DELETE FROM people_aliases WHERE person_id = ? AND alias = ?', id, to);
    this.s.db.run('UPDATE people SET name = ? WHERE id = ?', to, id);
    this.addAlias(id, from);
  }

  setAccount(id: string, accountId: string | null, accounts: TeamAccounts): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      const person = this.person(state, id);
      if (accountId === null) {
        this.s.db.run('UPDATE people SET account_id = NULL WHERE id = ?', id);
        return this.list();
      }
      if (accounts === null) throw new PosError('VALIDATION', NOT_TEAM);
      const account = accounts.find((a) => a.id === accountId);
      if (!account) throw new PosError('VALIDATION', UNKNOWN_ACCOUNT);
      const other = state.people.find((p) => p.accountId === accountId && p.id !== id);
      if (other) throw new PosError('VALIDATION', `Ce compte est déjà lié à « ${other.name} ».`);
      // Le nom suit celui du compte : la personne le prend, son ancien nom devient un alias.
      const accountName = normalizeName(account.name);
      if (accountName !== '' && accountName !== person.name) {
        const check = validatePersonName(accountName, directoryOf(state), id);
        if (!check.ok) throw new PosError('VALIDATION', `${check.message} Fusionnez d’abord les deux écritures, en gardant « ${accountName} ».`);
        this.renameTo(id, person.name, accountName);
      }
      this.s.db.run('UPDATE people SET account_id = ? WHERE id = ?', accountId, id);
      return this.list();
    });
  }

  remove(id: string): PeopleState {
    return this.s.tx(() => {
      this.person(this.list(), id);
      this.s.db.run('DELETE FROM people_aliases WHERE person_id = ?', id);
      this.s.db.run('DELETE FROM people WHERE id = ?', id);
      return this.list();
    });
  }

  /**
   * Fusion confirmée (le contrat exige `confirmed: true`). Règles pures : `planMerge`. Le compte d'une écriture est celui auquel sa
   * personne est liée, sinon le compte actif de ce nom. Le nom d'un compte fait foi : une écriture qui a un compte ne devient jamais
   * l'alias d'une écriture qui n'a pas ce même compte (on garde le nom du compte) ; deux comptes ne se fusionnent pas ; la personne
   * créée sous le nom d'un compte lui est liée.
   */
  merge(keep: string, absorb: string, accounts: TeamAccounts): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      const dir = directoryOf(state);
      const plan = planMerge(dir, keep, absorb);
      if (!plan.ok) throw new PosError('VALIDATION', plan.message);
      const absorbedName = plan.aliases[0]!;
      const absorbed = plan.removePersonId === null ? null : state.people.find((p) => p.id === plan.removePersonId) ?? null;
      const kept = plan.keep.id === null ? null : state.people.find((p) => p.id === plan.keep.id) ?? null;
      const keptAccount = PeopleService.accountNamed(accounts, plan.keep.name);
      const absorbedAccountId = absorbed?.accountId ?? PeopleService.accountNamed(accounts, absorbedName)?.id ?? null;
      const keptAccountId = kept?.accountId ?? keptAccount?.id ?? null;
      if (absorbedAccountId !== null && absorbedAccountId !== keptAccountId) {
        throw new PosError(
          'VALIDATION',
          keptAccountId !== null
            ? `« ${plan.keep.name} » et « ${absorbedName} » sont deux comptes de l’équipe : deux comptes ne se fusionnent pas.`
            : `« ${absorbedName} » est le nom d’un compte de l’équipe : gardez ce nom (le nom du compte fait foi), et fusionnez l’autre écriture avec lui.`,
        );
      }
      let keepId = plan.keep.id;
      if (plan.create) {
        if (state.people.length >= PEOPLE_MAX) throw new PosError('VALIDATION', `La liste garde ${PEOPLE_MAX} personnes au plus.`);
        keepId = newId();
        const linked = keptAccount && !state.people.some((p) => p.accountId === keptAccount.id) ? keptAccount.id : null;
        this.s.db.run('INSERT INTO people (id, name, account_id, created_at) VALUES (?, ?, ?, ?)', keepId, plan.keep.name, linked, this.s.now());
      }
      if (plan.removePersonId !== null) {
        this.s.db.run('DELETE FROM people_aliases WHERE person_id = ?', plan.removePersonId);
        this.s.db.run('DELETE FROM people WHERE id = ?', plan.removePersonId);
      }
      if (plan.accountId !== null) this.s.db.run('UPDATE people SET account_id = ? WHERE id = ? AND account_id IS NULL', plan.accountId, keepId);
      for (const alias of plan.aliases) this.addAlias(keepId!, alias);
      return this.list();
    });
  }

  /** Défait une fusion : l'écriture redevient un nom à part (hors liste) ; rien d'autre ne change. */
  unmerge(id: string, rawAlias: string): PeopleState {
    return this.s.tx(() => {
      const person = this.person(this.list(), id);
      const alias = person.aliases.find((a) => sameName(a.name, rawAlias));
      if (!alias) throw new PosError('NOT_FOUND', `« ${normalizeName(rawAlias)} » n’est pas une autre écriture de « ${person.name} ».`);
      this.s.db.run('DELETE FROM people_aliases WHERE person_id = ? AND alias = ?', id, alias.name);
      return this.list();
    });
  }
}
