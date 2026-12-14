/**
 * Service de la liste des personnes (RES-PERS ; UC-18, UC-16). Toute écriture : une transaction ; **aucun événement** au Journal (la
 * liste est propre au poste tant que le partage en équipe est en pause : les noms n'entrent pas dans l'historique répliqué) ; la trace
 * d'une fusion est sur l'alias lui-même (qui a confirmé, quand). Les éléments, les capacités et les jours de travail ne sont jamais
 * réécrits (`src/backend/modules/core/**` reste intact) : une fusion pose un alias, que les lectures regroupées lisent.
 * Les temps passés suivent par le port du module des temps (BAO-4, demande D4, D-274).
 *
 * **Aucun alias sans confirmation** (relance 1, B2) : un alias n'est posé que par `merge`, confirmé ; `add` et `rename` n'en posent jamais (`rename` échange seulement deux écritures déjà fusionnées, en gardant
 * la confirmation d'origine). **Une fusion ne déplace que l'écriture confirmée** (B3, `planMerge`).
 *
 * Le lien d'une personne à un compte de l'équipe a été retiré avec le mode équipe (D-313) : `account_id` reste `NULL`.
 *
 * RES-PERS2 — **refus mémorisé** (`markDistinct`, `unmarkDistinct`) : une ligne de `people_distinct` par paire de noms, signée (qui, quand).
 * Ni alias ni personne écrits : un refus n'est jamais une fusion, sa levée non plus ; `merge` ne lit pas les refus (une fusion volontaire
 * reste permise, toujours confirmée) et ne les efface pas ; `rename` et `remove` ne les touchent pas (ils valent pour deux noms écrits ainsi).
 */
import { PosError } from '../../../core/contracts/errors';
import type { PeopleState, PersonDistinctRecord, PersonRecord } from '../../../core/contracts/api/people';
import { directoryOf, distinctPairOf, PEOPLE_DISTINCT_MAX, PEOPLE_MAX, PERSON_ALIASES_MAX, planDistinct, planMerge, validatePersonName } from '../../../core/people';
import { normalizeName, sameName } from '../../../core/domain/workcal-resolve';
import { newId } from '../../../core/domain/ids';
import { NO_TIMESHEETS_PEOPLE, TIMESHEETS_PEOPLE_SERVICE, type TimesheetsPeoplePort } from '../../../core/timesheets';
import type { WorkspaceSession } from '../../workspace/session';
import { readPeople } from './read';

const UNKNOWN_PERSON = 'Cette personne n’est plus dans la liste : rouvrez la liste et recommencez.';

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

  /** Pose un alias **signé** (qui confirme, quand) : appelé seulement après une confirmation (`merge`). */
  private addAlias(personId: string, alias: string): void {
    const position = (this.s.db.get<{ n: number | null }>('SELECT MAX(position) AS n FROM people_aliases WHERE person_id = ?', personId)?.n ?? 0) + 1;
    this.s.db.run('INSERT INTO people_aliases (alias, person_id, position, confirmed_at, confirmed_by) VALUES (?, ?, ?, ?, ?)', alias, personId, position, this.s.now(), this.s.actor.name);
  }

  /** Inscrit une personne ; aucun alias. */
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

  /**
   * Renomme. **Aucun alias n'est posé** : l'ancien nom redevient un nom libre (le garder compté avec la personne est une fusion, à
   * confirmer par `merge`). Reprendre comme nom une écriture déjà fusionnée avec la personne échange les deux écritures : rien de
   * nouveau n'est fusionné, la ligne de l'alias garde sa confirmation d'origine (date, auteur).
   */
  rename(id: string, rawName: string): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      const person = this.person(state, id);
      const check = validatePersonName(rawName, directoryOf(state), id);
      if (!check.ok) throw new PosError('VALIDATION', check.message);
      if (check.name === person.name) return state;
      const own = person.aliases.find((a) => sameName(a.name, check.name));
      if (own) this.swapWithAlias(person, own.name);
      else this.s.db.run('UPDATE people SET name = ? WHERE id = ?', check.name, id);
      return this.list();
    });
  }

  /** Échange le nom de la personne et une de ses écritures déjà fusionnées : la ligne de l'alias garde sa confirmation d'origine. */
  private swapWithAlias(person: PersonRecord, alias: string): void {
    this.s.db.run('UPDATE people_aliases SET alias = ? WHERE person_id = ? AND alias = ?', person.name, person.id, alias);
    this.s.db.run('UPDATE people SET name = ? WHERE id = ?', alias, person.id);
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
   * Fusion confirmée (le contrat exige `confirmed: true`). Règles pures : `planMerge` — **une seule écriture est déplacée**, celle que la
   * fenêtre a citée (ni alias gardé ou absorbé, ni personne absorbée avec ses propres alias). Les alias déjà posés de la personne gardée
   * ne sont pas touchés (confirmation d'origine intacte).
   */
  merge(keep: string, absorb: string): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      const plan = planMerge(directoryOf(state), keep, absorb);
      if (!plan.ok) throw new PosError('VALIDATION', plan.message);
      let keepId = plan.keep.id;
      if (plan.create) {
        if (plan.removePersonId === null && state.people.length >= PEOPLE_MAX) throw new PosError('VALIDATION', `La liste garde ${PEOPLE_MAX} personnes au plus.`);
        keepId = newId();
        this.s.db.run('INSERT INTO people (id, name, account_id, created_at) VALUES (?, ?, NULL, ?)', keepId, plan.keep.name, this.s.now());
      }
      if (plan.removePersonId !== null) this.s.db.run('DELETE FROM people WHERE id = ?', plan.removePersonId);
      this.addAlias(keepId!, plan.alias);
      // BAO-4, demande D4 (D-274) : les temps passés de la personne absorbée suivent la personne gardée, par le port du module des temps
      // (clé de service, sans import du module), dans cette transaction : s'il échoue, toute la fusion est annulée. Le nombre qu'il rend
      // n'est ni rendu ni écrit (la réponse ne dit rien des temps).
      if (plan.removePersonId !== null) {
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
