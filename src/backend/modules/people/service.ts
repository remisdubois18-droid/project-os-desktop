/**
 * Service de la liste des personnes (RES-PERS ; UC-18, UC-16). Toute écriture : une transaction ; **aucun nom** au Journal (la
 * liste vit hors des projets : ses noms n'entrent pas dans l'historique, qui part avec un projet exporté), où seul un retrait s'inscrit ; la trace
 * d'une fusion est sur l'alias lui-même (qui a confirmé, quand). Le nom est réécrit partout où la personne est choisie, par le noyau et par les
 * porteurs inscrits (D-319, D-328) ; les capacités et les jours de travail ne le sont pas : leurs lectures suivent l'alias.
 * Les temps passés suivent par le port du module des temps (BAO-4, demande D4, D-274).
 *
 * **Aucun alias sans confirmation** (relance 1, B2) : un alias n'est posé que par `merge`, confirmé, ou — D-319 — par `rename`, qui garde
 * l'ancien nom comme autre écriture de la fiche (le renommage en est la confirmation) ; `add` n'en pose jamais (`rename` vers une écriture
 * déjà fusionnée échange seulement les deux écritures, en gardant la confirmation d'origine). **Une fusion ne déplace que ce que la fenêtre cite** (B3, `planMerge`).
 *
 * RES-PERS2 — **refus mémorisé** (`markDistinct`, `unmarkDistinct`) : une ligne de `people_distinct` par paire de noms, signée (qui, quand).
 * Ni alias ni personne écrits : un refus n'est jamais une fusion, sa levée non plus ; `merge` ne lit pas les refus (une fusion volontaire
 * reste permise, toujours confirmée) et ne les efface pas ; `rename` et `remove` ne les touchent pas (ils valent pour deux noms écrits ainsi).
 */
import { PosError } from '../../../core/contracts/errors';
import type { Project } from '../../../core/contracts/entities';
import type { OpenProfile, PeopleState, PersonDistinctRecord, PersonRecord } from '../../../core/contracts/api/people';
import { directoryOf, distinctPairOf, PEOPLE_DISTINCT_MAX, PEOPLE_MAX, PERSON_ALIASES_MAX, personResolver, planDistinct, planMerge, validatePersonName } from '../../../core/people';
import { normalizeName, sameName } from '../../../core/domain/workcal-resolve';
import { newId } from '../../../core/domain/ids';
import { NO_TIMESHEETS_PEOPLE, TIMESHEETS_PEOPLE_SERVICE, type TimesheetsPeoplePort } from '../../../core/timesheets';
import { NO_PERSON_NAMES, PERSON_NAME_HOLDERS_SERVICE, PERSON_NAMES_SERVICE, PersonNameHolders, type PersonNamesPort, type ProjectFilter } from '../../../core/people/fields';
import { isPersonName } from '../../../core/team/rights/values';
import { NO_TEAM_PEOPLE, TEAM_PEOPLE_SERVICE, type PeopleFollow, type PeopleFollowing, type TeamPeople } from '../../../core/people/team';
import { everyRubricWritable, everyTypeWritable, projectWritable } from '../../../core/domain/project-writable';
import { settleSkills } from '../../../core/people/profiles';
import { NO_RESOURCES_PEOPLE, RESOURCES_PEOPLE_SERVICE, type ResourcesPeoplePort } from '../../../core/resources';
import type { WorkspaceSession } from '../../workspace/session';
import { removeCard } from './fiches';
import { readPeople } from './read';

const UNKNOWN_PERSON = 'Cette personne n’est plus dans la liste : rouvrez la liste et recommencez.';

export class PeopleService implements PeopleFollow {
  constructor(private readonly s: WorkspaceSession) {}

  /**
   * La liste ; « moi » (D-319) : la fiche marquée, sinon — sans marque enregistrée — la fiche qui porte le nom du profil (calculé, rien
   * n'est écrit par une lecture).
   */
  list(): PeopleState {
    const state = readPeople(this.s.db);
    if (state.people.some((p) => p.me)) return state;
    const own = state.people.find((p) => !p.profile && sameName(p.name, this.s.actor.name));
    return own ? { ...state, people: state.people.map((p) => (p === own ? { ...p, me: true } : p)) } : state;
  }

  /** Champs « personne » du noyau (D-319) : compter et réécrire, par le port inscrit par le module `core`. */
  private names(): PersonNamesPort {
    return this.s.service<PersonNamesPort>(PERSON_NAMES_SERVICE, () => NO_PERSON_NAMES);
  }

  /** D-328 : autres endroits où un module garde un nom de personne (rôles, cases, réunions, portefeuille…), inscrits à l'ouverture. */
  private holders() {
    return this.s.service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders()).all();
  }

  /** L'équipe de cet Espace de travail, s'il en a une (D-539). */
  private team(): TeamPeople {
    return this.s.service<TeamPeople>(TEAM_PEOPLE_SERVICE, () => NO_TEAM_PEOPLE);
  }

  /** Une fiche neuve ; rend son identifiant. */
  private insert(name: string): string {
    const id = this.team().newCardId(name) ?? newId();
    this.s.db.run('INSERT INTO people (id, name, created_at) VALUES (?, ?, ?)', id, name, this.s.now());
    return id;
  }

  /**
   * Réécrit le nom partout : champs « personne » (noyau) et autres endroits (D-328), dans la transaction en cours. Un projet partagé que la personne ne
   * peut pas modifier garde l'ancien nom, une autre écriture de la fiche, jusqu'à ce qu'un responsable passe (`follow`).
   */
  private replaceEverywhere(from: string, to: string, within: ProjectFilter = (id) => everyRubricWritable({ teamRights: this.s.teamRightsOf?.(this.s, id) ?? undefined }), correlationId = newId()): void {
    this.names().replace(from, to, correlationId, within);
    for (const h of this.holders()) h.replace(from, to, correlationId, within);
  }

  /**
   * Renommage ou fusion : toutes les autres écritures de la fiche prennent son nom d'aujourd'hui, pas seulement la dernière. Un nom resté en
   * arrière (projet qui n'avait pas suivi, base d'une version d'avant) se rattrape ainsi au geste suivant.
   */
  private gather(name: string): void {
    const correlationId = newId();
    for (const other of personResolver(directoryOf(readPeople(this.s.db))).namesOf(name).slice(1)) this.replaceEverywhere(other, name, undefined, correlationId);
  }

  /** La marque « moi » enregistrée sur cette fiche (la fiche qui la portait la perd). */
  private storeMe(id: string): void {
    this.s.db.run('UPDATE people SET me = 0 WHERE me = 1 AND id <> ?', id);
    this.s.db.run('UPDATE people SET me = 1 WHERE id = ?', id);
  }

  /** D-319 — désigne la fiche « moi » de ce poste. */
  setMe(id: string): PeopleState {
    return this.s.tx(() => {
      if (this.person(this.list(), id).profile) throw new PosError('VALIDATION', 'Un profil à pourvoir n’est encore personne : il ne peut pas être « moi ».');
      const mine = this.team().mine();
      if (mine === null && this.team().isMember(id)) throw new PosError('VALIDATION', 'Cette fiche est celle d’un autre membre de l’équipe.');
      if (mine !== null && mine !== id && this.s.db.get('SELECT 1 AS x FROM people WHERE id = ?', mine)) {
        throw new PosError('VALIDATION', 'Dans une équipe, « moi » est votre fiche de membre. Pour y réunir une autre fiche, fusionnez les deux.');
      }
      this.storeMe(id);
      return this.list();
    });
  }

  /**
   * D-319 — inscrit de nouvelles fiches pour les noms qu'une écriture d'élément ou de projet cite (registre des champs « personne »),
   * dans la transaction de cette écriture. Un nom déjà inscrit est ignoré.
   */
  register(names: readonly string[]): void {
    let state = readPeople(this.s.db);
    for (const raw of names) {
      const check = validatePersonName(raw, directoryOf(state));
      if (!check.ok) {
        if (state.people.some((p) => sameName(p.name, raw))) continue;
        throw new PosError('VALIDATION', check.message);
      }
      if (state.people.length >= PEOPLE_MAX) throw new PosError('VALIDATION', `La liste garde ${PEOPLE_MAX} personnes au plus.`);
      this.insert(check.name);
      state = readPeople(this.s.db);
    }
  }

  private person(state: PeopleState, id: string) {
    const p = state.people.find((x) => x.id === id);
    if (!p) throw new PosError('NOT_FOUND', UNKNOWN_PERSON, { id });
    return p;
  }

  /**
   * Pose un alias **signé** (qui confirme, quand) : appelé seulement après une confirmation (`merge`). `absorbed` : la fiche qui portait ce
   * nom, notée si un projet partagé la cite encore (D-539). Ailleurs, ce qui n'a pas suivi reste sans nom (D-274). `cameWith` : '' pour un ancien
   * nom, l'écriture elle-même pour une fusion.
   */
  private addAlias(personId: string, alias: string, cameWith: string, absorbed: string | null = null): void {
    const position = (this.s.db.get<{ n: number | null }>('SELECT MAX(position) AS n FROM people_aliases WHERE person_id = ?', personId)?.n ?? 0) + 1;
    this.s.db.run('INSERT INTO people_aliases (alias, person_id, position, confirmed_at, confirmed_by, came_with, absorbed_id) VALUES (?, ?, ?, ?, ?, ?, (SELECT person_id FROM people_cited WHERE person_id = ? LIMIT 1))', alias, personId, position, this.s.now(), this.s.actor.name, cameWith, absorbed);
  }

  /**
   * Les autres écritures d'une fiche absorbée (`name`) suivent la fiche gardée ; chacune garde qui l'a confirmée, et quand. Celles d'une fiche
   * qu'elle avait elle-même absorbée restent notées avec cette fiche : les fusions se défont l'une après l'autre.
   */
  private moveAliases(from: string, name: string, to: string): void {
    const { n } = this.s.db.get<{ n: number }>('SELECT coalesce(max(position), 0) AS n FROM people_aliases WHERE person_id = ?', to)!;
    this.s.db.run("UPDATE people_aliases SET person_id = ?, position = position + ?, came_with = CASE WHEN coalesce(came_with, '') IN ('', alias) THEN ? ELSE came_with END WHERE person_id = ?", to, n, name, from);
  }

  /** Les écritures arrivées avec `name`, et celles arrivées avec elles. */
  private followersOf(personId: string, name: string): string[] {
    const rows = this.s.db.all<{ alias: string; came_with: string }>("SELECT alias, came_with FROM people_aliases WHERE person_id = ? AND alias <> ? AND came_with <> '' ORDER BY position", personId, name);
    const found = [name];
    for (const from of found) found.push(...rows.filter((r) => r.came_with === from && !found.includes(r.alias)).map((r) => r.alias));
    return found.slice(1);
  }

  /**
   * Inscrit une personne ; aucun alias. D-319 : une fiche du même nom exact (`sameName`) existe déjà — par exemple inscrite en la choisissant
   * dans un champ « personne » — : rien ne change, la liste est rendue telle quelle.
   */
  add(rawName: string): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      if (state.people.some((p) => sameName(p.name, rawName))) return state;
      if (state.people.length >= PEOPLE_MAX) throw new PosError('VALIDATION', `La liste garde ${PEOPLE_MAX} personnes au plus.`);
      const check = validatePersonName(rawName, directoryOf(state));
      if (!check.ok) throw new PosError('VALIDATION', check.message);
      this.insert(check.name);
      return this.list();
    });
  }

  /**
   * Renomme. D-319 : l'ancien nom devient une autre écriture de la fiche (alias signé par qui renomme) et les champs « personne » qui le
   * citent sont réécrits. Reprendre comme nom une écriture déjà fusionnée avec la personne échange les deux écritures : rien de
   * nouveau n'est fusionné, la ligne de l'alias garde sa confirmation d'origine (date, auteur).
   */
  rename(id: string, rawName: string): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      const person = this.person(state, id);
      const check = validatePersonName(rawName, directoryOf(state), id);
      if (!check.ok) throw new PosError('VALIDATION', check.message);
      if (check.name === person.name) return state;
      const own0 = person.aliases.some((a) => sameName(a.name, check.name));
      if (!own0 && person.aliases.length >= PERSON_ALIASES_MAX) {
        throw new PosError('VALIDATION', `« ${person.name} » a déjà ${PERSON_ALIASES_MAX} autres écritures : l’ancien nom ne pourrait pas être gardé. Défaites d’abord une fusion de cette personne.`);
      }
      // D-319 : la marque « moi » calculée par le nom du profil suit la fiche (enregistrée avant que le nom ne change).
      if (person.me) this.storeMe(id);
      const own = person.aliases.find((a) => sameName(a.name, check.name));
      if (own) this.swapWithAlias(person, own.name);
      else {
        this.s.db.run('UPDATE people SET name = ? WHERE id = ?', check.name, id);
        // D-319 : l'ancien nom reste une autre écriture de la fiche (le renommage, geste de la personne, en est la confirmation) : ce qui
        // est encore noté sous ce nom ailleurs que dans les champs « personne » (capacités, jours de travail) reste compté avec elle.
        // « Défaire la fusion » le libère.
        this.addAlias(id, person.name, '');
      }
      // D-319 : le nom enregistré suit la fiche dans tous les champs « personne » ; D-328 : et dans les rôles, cases et boutons.
      this.gather(check.name);
      return this.list();
    });
  }

  /**
   * Échange le nom de la personne et une de ses écritures déjà fusionnées : la ligne de l'alias garde sa confirmation d'origine. L'écriture reprise
   * est maintenant son nom : ce qui était arrivé avec elle est à elle, comme un ancien nom.
   */
  private swapWithAlias(person: PersonRecord, alias: string): void {
    this.s.db.run("UPDATE people_aliases SET came_with = '' WHERE person_id = ? AND came_with = ?", person.id, alias);
    this.s.db.run("UPDATE people_aliases SET alias = ?, came_with = '' WHERE person_id = ? AND alias = ?", person.name, person.id, alias);
    this.s.db.run('UPDATE people SET name = ? WHERE id = ?', alias, person.id);
  }

  remove(id: string): PeopleState {
    return this.s.tx(() => {
      const person = this.person(this.list(), id);
      if (this.team().isMember(id)) throw new PosError('VALIDATION', `« ${person.name} » est la fiche d’un membre de l’équipe : elle reste dans la liste.`);
      // D-319 : une fiche citée par un champ « personne » reste dans la liste ; un projet qui n'a pas suivi la cite sous une autre écriture.
      const names = [person.name, ...person.aliases.map((a) => a.name)];
      // D-328 : rôles de projet, cases de liste de contrôle, boutons… comptent aussi.
      const holders = this.holders();
      const found = names.map((name) => ({ name, fields: this.names().usage(name), held: holders.map((h) => h.usage(name)) }));
      const used = { items: found.reduce((n, f) => n + f.fields.items, 0), projects: found.reduce((n, f) => n + f.fields.projects, 0) };
      const elsewhere = holders.map((h, i) => ({ what: h.what, n: found.reduce((n, f) => n + f.held[i]!, 0) })).filter((x) => x.n > 0);
      if (used.items + used.projects > 0 || elsewhere.length > 0) {
        const parts = [
          used.items ? `${used.items} élément${used.items > 1 ? 's' : ''}` : '',
          used.projects ? `${used.projects} projet${used.projects > 1 ? 's' : ''}` : '',
          ...elsewhere.map((x) => `${x.n} ${x.what[x.n > 1 ? 1 : 0]}`),
        ].filter(Boolean);
        const where = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}` : parts[0]!;
        // Le nom à chercher : l'endroit peut montrer une autre écriture que celle de la fiche.
        const citing = found.filter((f) => f.fields.items + f.fields.projects + f.held.reduce((a, b) => a + b, 0) > 0).map((f) => f.name);
        const others = citing.filter((n) => n !== person.name).map((n) => `« ${n} »`);
        const under = others.length === 0 ? '' : `, ${citing.length > others.length ? 'dont certains ' : ''}sous ${others.length > 1 ? 'ses autres écritures' : 'son autre écriture'} ${others.join(', ')}`;
        throw new PosError('VALIDATION', `« ${person.name} » est citée dans ${where}${under} : choisissez d’abord une autre personne à ces endroits, ou fusionnez cette fiche avec une autre.`, used);
      }
      removeCard(this.s, id);
      // Qui l'a retirée et quand, sans dire de qui il s'agit : cette ligne ne doit pas garder le nom que la personne vient de faire disparaître.
      this.s.record({ projectId: null, entityKind: 'workspace', entityId: this.s.info.id, action: 'people.removed', data: { summary: 'Une personne a été retirée de la liste des personnes' } });
      return this.list();
    });
  }

  /**
   * Fusion confirmée (le contrat exige `confirmed: true`). Règles pures : `planMerge` — l'écriture que la fenêtre a citée, et les autres
   * écritures de la personne absorbée, qu'elle cite aussi. Les alias déjà posés gardent leur confirmation d'origine.
   */
  merge(keep: string, absorb: string): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      const plan = planMerge(directoryOf(state), keep, absorb);
      if (!plan.ok) throw new PosError('VALIDATION', plan.message);
      const absorbed = state.people.find((p) => p.id === plan.removePersonId);
      if (absorbed && absorbed.profile !== state.people.find((p) => p.id === plan.keep.id)?.profile) {
        throw new PosError('VALIDATION', 'Un profil à pourvoir ne se fusionne pas avec une personne. Pour lui donner ce travail, utilisez « Confier… » sur sa ligne.');
      }
      let keepId = plan.keep.id;
      if (plan.create) {
        if (plan.removePersonId === null && state.people.length >= PEOPLE_MAX) throw new PosError('VALIDATION', `La liste garde ${PEOPLE_MAX} personnes au plus.`);
        keepId = this.insert(plan.keep.name);
      }
      if (plan.removePersonId !== null && this.team().isMember(plan.removePersonId)) {
        throw new PosError('VALIDATION', `« ${plan.alias} » est la fiche d’un membre de l’équipe : gardez ce nom, et fusionnez l’autre avec lui.`);
      }
      const absorbedMe = plan.removePersonId !== null && state.people.some((p) => p.id === plan.removePersonId && p.me);
      if (plan.removePersonId !== null) {
        this.s.db.run('DELETE FROM people WHERE id = ?', plan.removePersonId);
        this.moveAliases(plan.removePersonId, plan.alias, keepId!);
        this.moveSkills(plan.removePersonId, keepId!);
      }
      this.addAlias(keepId!, plan.alias, plan.alias, plan.removePersonId);
      // D-319 : l'écriture absorbée (fiche ou nom hors liste) est remplacée par le nom de la fiche gardée dans tous les champs
      // « personne » ; la marque « moi » d'une fiche absorbée la suit.
      this.gather(plan.keep.name);
      if (absorbedMe) this.storeMe(keepId!);
      // BAO-4, demande D4 (D-274) : les temps passés de la personne absorbée suivent la personne gardée, par le port du module des temps
      // (clé de service, sans import du module), dans cette transaction : s'il échoue, toute la fusion est annulée. Le nombre qu'il rend
      // n'est ni rendu ni écrit (la réponse ne dit rien des temps).
      if (plan.removePersonId !== null) {
        this.times().personMerged(plan.removePersonId, keepId!);
      }
      return this.list();
    });
  }

  /** Une fusion réunit les compétences des deux fiches. */
  private moveSkills(from: string, to: string): void {
    this.s.db.run('INSERT OR IGNORE INTO people_skills (person_id, skill) SELECT ?, skill FROM people_skills WHERE person_id = ?', to, from);
    this.s.db.run('DELETE FROM people_skills WHERE person_id = ?', from);
  }

  /* ------------------------------------------------------------------------------------ Profils à pourvoir, compétences (D-728 à D-730) */

  /** Inscrit un profil. Un profil porte ou a porté ce nom : rien ne change ; une personne le porte : refusé. */
  ensureProfile(rawName: string): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      const known = state.people.find((p) => sameName(p.name, rawName) || p.aliases.some((a) => sameName(a.name, rawName)));
      if (known?.profile) return state;
      if (known) throw new PosError('VALIDATION', `« ${known.name} » est déjà une personne de la liste. Donnez un autre nom à ce profil.`);
      if (sameName(this.s.actor.name, rawName)) throw new PosError('VALIDATION', 'C’est votre nom : il ne peut pas devenir un profil à pourvoir.');
      const { people } = this.add(rawName);
      const added = people.find((p) => sameName(p.name, rawName));
      if (!added) throw new PosError('VALIDATION', 'Ce nom ne se retrouve pas une fois inscrit : donnez un autre nom.');
      this.s.db.run('UPDATE people SET profile = 1 WHERE id = ?', added.id);
      return this.list();
    });
  }

  setProfile(id: string, profile: boolean): PeopleState {
    return this.s.tx(() => {
      const person = this.person(this.list(), id);
      if (profile && person.me) throw new PosError('VALIDATION', 'Cette fiche est la vôtre : elle ne peut pas devenir un profil à pourvoir.');
      if (profile && this.team().isMember(id)) throw new PosError('VALIDATION', `« ${person.name} » est la fiche d’un membre de l’équipe : elle ne peut pas devenir un profil à pourvoir.`);
      if (profile && this.times().hasTimes(id)) throw new PosError('VALIDATION', `« ${person.name} » a déjà noté des heures : cette fiche reste celle d’une personne.`);
      this.s.db.run('UPDATE people SET profile = ? WHERE id = ?', profile ? 1 : 0, id);
      return this.list();
    });
  }

  setSkills(id: string, wanted: readonly string[]): PeopleState {
    return this.s.tx(() => {
      const state = this.list();
      const person = this.person(state, id);
      // L'écriture des autres fiches vaut ; une compétence que personne d'autre n'a prend celle qui vient d'être saisie.
      const skills = settleSkills(wanted, state.people.filter((p) => p.id !== person.id).flatMap((p) => p.skills ?? []));
      this.s.db.run('DELETE FROM people_skills WHERE person_id = ?', id);
      for (const skill of skills) this.s.db.run('INSERT INTO people_skills (person_id, skill) VALUES (?, ?)', id, skill);
      return this.list();
    });
  }

  /** Tout ce qui cite un profil peut-il être réécrit dans ce projet ? Ses parts de charge relèvent des temps. */
  private replaceable(project: Pick<Project, 'id' | 'status'>, parts: number): boolean {
    const seen = { status: project.status, handedBack: this.s.handedBack(project.id) ?? undefined, teamRights: this.s.teamRightsOf?.(this.s, project.id) ?? undefined };
    return everyTypeWritable(seen) && (parts === 0 || projectWritable(seen, 'temps'));
  }

  private resources(): ResourcesPeoplePort {
    return this.s.service<ResourcesPeoplePort>(RESOURCES_PEOPLE_SERVICE, () => NO_RESOURCES_PEOPLE);
  }

  openProfiles(): OpenProfile[] {
    const profiles = readPeople(this.s.db).people.filter((p) => p.profile);
    if (profiles.length === 0) return [];
    const namesOf = (p: PersonRecord) => [p.name, ...p.aliases.map((a) => a.name)];
    const places = this.names().where(profiles.flatMap(namesOf));
    const projects = this.s.projects.list().sort((a, b) => a.name.localeCompare(b.name, 'fr') || (a.id < b.id ? -1 : 1));
    return profiles.map((p) => {
      const names = new Set(namesOf(p));
      const parts = this.resources().assignmentsOf(p.id);
      return {
        personId: p.id,
        projects: projects.flatMap((project) => {
          const here = places.filter((x) => x.projectId === project.id && names.has(x.name));
          const items = here.reduce((n, x) => n + x.items, 0);
          const elsewhere = here.reduce((n, x) => n + x.elsewhere, 0);
          const { all, live: assignments } = parts.get(project.id) ?? { all: 0, live: 0 };
          if (items + elsewhere + assignments === 0) return [];
          return [{ projectId: project.id, name: project.name, items, elsewhere, assignments, writable: this.replaceable(project, all) }];
        }),
      };
    });
  }

  /** Confie un profil à une personne dans un projet : tout ce qui y citait le profil, en une transaction. */
  fillProfile(projectId: string, from: string, to: string): OpenProfile[] {
    return this.s.tx(() => {
      const project = this.s.projects.get(projectId);
      this.s.projects.assertWritable(project);
      const state = this.list();
      const profile = this.person(state, from);
      const person = this.person(state, to);
      if (!profile.profile) throw new PosError('VALIDATION', `« ${profile.name} » n’est plus un profil à pourvoir : rouvrez la liste et recommencez.`);
      if (person.profile) throw new PosError('VALIDATION', `« ${person.name} » est un profil à pourvoir. Choisissez une personne.`);
      if (this.team().without(projectId)?.has(to)) throw new PosError('VALIDATION', `« ${person.name} » n’a pas accès à ce projet. Choisissez une autre personne, ou donnez-lui d’abord un accès.`);
      const parts = this.resources().assignmentsOf(from).get(projectId)?.all ?? 0;
      // Le nom peut être dans n'importe quelle rubrique : un remplacement à moitié laisserait le profil et la personne côte à côte.
      if (!this.replaceable(project, parts)) throw new PosError('FORBIDDEN', 'Pour confier un profil, il faut pouvoir modifier toutes les rubriques de ce projet.');
      const correlationId = newId();
      const here: ProjectFilter = (id) => id === projectId;
      let changed = this.resources().handOver(projectId, from, to);
      for (const name of [profile.name, ...profile.aliases.map((a) => a.name)]) {
        const { items, projects } = this.names().replace(name, person.name, correlationId, here);
        changed += items + projects;
        for (const h of this.holders()) if (!h.ofWorkspace) changed += h.replace(name, person.name, correlationId, here);
      }
      if (changed === 0) throw new PosError('NOT_FOUND', `« ${profile.name} » n’est plus cité dans ce projet : quelqu’un l’a peut-être déjà confié.`);
      this.s.record({ projectId, entityKind: 'project', entityId: projectId, action: 'people.profile_filled', data: { summary: `Profil « ${profile.name} » confié à « ${person.name} »` }, correlationId });
      return this.openProfiles();
    });
  }

  /** D-539 : voir `PeopleFollow`. Sans rien à faire suivre, rien n'est écrit. */
  follow(team: PeopleFollowing): void {
    const { db } = this.s;
    const mine = this.team().mine();
    const card = mine === null ? undefined : this.list().people.find((p) => p.id === mine);
    if (card && !db.get('SELECT 1 AS x FROM people WHERE id = ? AND me = 1', card.id)) this.becomeMe(card, team);
    // Un profil qui portait le nom d'un nouveau membre est devenu cette personne (D-728).
    const members = JSON.stringify(team.members);
    if (db.get('SELECT 1 AS x FROM people WHERE profile = 1 AND id IN (SELECT value FROM json_each(?))', members)) {
      team.locally(() => {
        db.run('UPDATE people SET profile = 0 WHERE profile = 1 AND id IN (SELECT value FROM json_each(?))', members);
        this.s.notify({ entityKind: 'workspace', entityId: this.s.info.id, projectId: null, action: 'updated' });
      });
    }
    const names = (id: string): boolean => team.names(id) && this.isFree(id);
    for (const p of db.all<{ id: string; name: string; followed: string | null }>('SELECT id, name, followed FROM people WHERE followed IS NOT name AND id IN (SELECT value FROM json_each(?))', JSON.stringify(team.members))) {
      const { people } = readPeople(db);
      const before = p.followed;
      // Reçu avant ce contrôle, ou d'un autre programme : un nom illisible ne remplace rien.
      if (!isPersonName(p.name)) continue;
      // Ce nom est aussi celui d'une autre fiche d'ici : ce qui le porte peut être à elle.
      if (before !== null && !people.some((x) => x.id !== p.id && (sameName(x.name, before) || x.aliases.some((a) => sameName(a.name, before))))) {
        if (!people.find((x) => x.id === p.id)!.aliases.some((a) => sameName(a.name, before))) team.locally(() => this.addAlias(p.id, before, ''));
        this.s.tx(() => this.replaceEverywhere(before, p.name, names));
      }
      team.locally(() => db.run('UPDATE people SET followed = ? WHERE id = ?', p.name, p.id));
    }
  }

  /** Un projet prêté par fichier demande l'accord de la personne : ses noms attendent. */
  private isFree(projectId: string): boolean {
    try {
      this.s.projects.assertLentConfirmed({ id: projectId });
      return true;
    } catch (e) {
      if (!PosError.is(e)) throw e;
      return false;
    }
  }

  /** La fiche « moi » d'avant l'équipe se fond dans celle du membre, avec les temps des projets personnels ; celle d'un autre membre reste à lui. */
  private becomeMe(card: PersonRecord, team: PeopleFollowing): void {
    const before = this.list().people.find((p) => p.me && p.id !== card.id);
    const absorbs = before !== undefined && !team.members.includes(before.id);
    team.locally(() => {
      if (absorbs) {
        this.s.db.run('DELETE FROM people WHERE id = ?', before.id);
        this.moveAliases(before.id, before.name, card.id);
        this.moveSkills(before.id, card.id);
        this.addAlias(card.id, before.name, before.name, before.id);
        this.times().personMerged(before.id, card.id);
      }
      this.storeMe(card.id);
      // L'écran relit la liste des personnes : sans cet avis, « Moi » y resterait l'ancien nom jusqu'au redémarrage.
      this.s.notify({ entityKind: 'workspace', entityId: this.s.info.id, projectId: null, action: 'updated' });
    });
    if (absorbs) this.s.tx(() => this.replaceEverywhere(before.name, card.name, (id) => team.names(id) && this.isFree(id)));
  }

  private times(): TimesheetsPeoplePort {
    return this.s.service<TimesheetsPeoplePort>(TIMESHEETS_PEOPLE_SERVICE, () => NO_TIMESHEETS_PEOPLE);
  }

  /**
   * Défait une fusion : l'écriture cesse d'être un alias et redevient un nom à part, **hors liste** ; rien d'autre ne change. Une fiche absorbée
   * avec d'anciens noms revient dans la liste et les reprend, avec les jours de travail notés dessous. Sans ancien nom, elle est à
   * réinscrire : dit dans la fenêtre de confirmation et dans le guide.
   */
  unmerge(id: string, rawAlias: string): PeopleState {
    return this.s.tx(() => {
      const person = this.person(this.list(), id);
      const alias = person.aliases.find((a) => sameName(a.name, rawAlias));
      if (!alias) throw new PosError('NOT_FOUND', `« ${normalizeName(rawAlias)} » n’est pas une autre écriture de « ${person.name} ».`);
      // Citée dans un projet partagé, l'écriture y est encore une personne : sa fiche revient, sinon ses heures resteraient sans nom.
      const cited = this.s.db.get<{ id: string }>('SELECT absorbed_id AS id FROM people_aliases WHERE person_id = ? AND alias = ? AND EXISTS (SELECT 1 FROM people_cited c WHERE c.person_id = absorbed_id) AND absorbed_id NOT IN (SELECT id FROM people)', id, alias.name);
      const followers = this.followersOf(id, alias.name);
      this.s.db.run('DELETE FROM people_aliases WHERE person_id = ? AND alias = ?', id, alias.name);
      if (cited) this.s.db.run('INSERT INTO people (id, name, created_at) VALUES (?, ?, ?)', cited.id, alias.name, this.s.now());
      if (followers.length > 0) {
        const back = cited?.id ?? this.insert(alias.name);
        this.s.db.run("UPDATE people_aliases SET person_id = ?, came_with = CASE came_with WHEN ? THEN '' ELSE came_with END WHERE alias IN (SELECT value FROM json_each(?))", back, alias.name, JSON.stringify(followers));
      }
      // Seules deux fiches de même nature se fusionnent : celle qui revient a celle de la fiche gardée.
      if (person.profile) this.s.db.run('UPDATE people SET profile = 1 WHERE name = ?', alias.name);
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
