/**
 * Fiches de personnes uniques (DATA-02, D-319) : les champs « personne » des éléments et des informations du projet portent le nom exact
 * d'une personne de la liste. Ce fichier tient la règle côté noyau :
 * - `settlePersonFields` : appelé par chaque écriture d'éléments ou de projets, il règle les valeurs changées (`settlePersonValues`) et
 *   inscrit les nouvelles fiches par le registre du module `people` (clé de service, sans import du module) ;
 * - `PersonNames.replace` : renommage ou fusion d'une fiche — chaque champ qui porte l'ancien nom est réécrit, dans tous les projets
 *   (y compris clôturés, archivés ou à la corbeille : le nom suit la fiche), avec un événement « modifié » par élément ou projet ;
 * - `PersonNames.usage` : où une fiche est citée (retrait refusé tant qu'elle l'est) ;
 * - D-328 : la personne d'un rôle de projet suit la même règle (`settleRolePerson` à l'attribution, `RoleNames` au renommage et à la fusion :
 *   titulaire, et personnes relevées dans les absences datées).
 */
import { PosError } from '../../../core/contracts/errors';
import type { FieldValues } from '../../../core/contracts/entities';
import type { FieldDef } from '../../../core/contracts/method';
import { diffRecords } from '../../../core/domain/diff';
import { applyFormulas } from '../../../core/domain/expressions';
import { findType } from '../../../core/domain/method-model';
import { NO_PEOPLE_REGISTRY, PEOPLE_REGISTRY_SERVICE, replacePersonValues, settlePersonName, settlePersonValues, usesPerson, type PeopleRegistry, type PersonNameHolder, type PersonNamesPort, type PersonPlace, type PersonUsage, type ProjectFilter } from '../../../core/people/fields';
import { sameName } from '../../../core/domain/workcal-resolve';
import { closeNames, NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, personResolver, type PeopleDirectorySource, type PersonResolver } from '../../../core/people';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { guardedRoles } from './strict-roles';
import { isPersonField, NAME_SEPARATOR } from '../../../core/domain/fields';
import { listedRenameRefusal, listsPerson } from '../../../core/people/fields';

function registryOf(s: WorkspaceSession): PeopleRegistry {
  return s.service<PeopleRegistry>(PEOPLE_REGISTRY_SERVICE, () => NO_PEOPLE_REGISTRY);
}

/** Autres écritures des personnes de la liste, relues à l'appel ; sans module `people` : aucune. */
export function peopleNames(s: WorkspaceSession): PersonResolver {
  return personResolver(s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory());
}

/** Noms des personnes de la liste. */
export function listedNames(s: WorkspaceSession): string[] {
  return registryOf(s).directory().people.map((p) => p.name);
}

/** Valeurs à écrire, champs « personne » réglés ; nouvelles fiches inscrites. Doit être appelée dans la transaction de l'écriture. */
export function settlePersonFields(s: WorkspaceSession, defs: readonly FieldDef[], before: FieldValues, after: FieldValues): FieldValues {
  if (!defs.some(isPersonField)) return after;
  const registry = registryOf(s);
  const plan = settlePersonValues(defs, before, after, registry.directory());
  if (!plan.ok) throw new PosError('VALIDATION', 'Certaines valeurs sont invalides.', plan.issues);
  if (plan.register.length) registry.register(plan.register);
  return plan.values;
}

/**
 * Changement de version (D-613) : les noms d'un champ de texte devenu « personne » ou « plusieurs personnes » entrent dans la liste des
 * personnes. Un autre genre de champ ne porte pas de nom : une date ne devient jamais une personne.
 * Un nom qui ne diffère d'une seule fiche que par la casse ou les accents prend cette fiche ; sinon il en devient une, sans rien arrêter.
 */
export function settleMigratedPersons(s: WorkspaceSession, from: readonly FieldDef[], to: readonly FieldDef[], values: FieldValues): FieldValues {
  const defs = textsToPersons(from, to);
  if (!defs.length) return values;
  return keptPersons(s, { near: 'take' })(defs, values);
}

function textsToPersons(from: readonly FieldDef[], to: readonly FieldDef[]): FieldDef[] {
  const texts = new Set(from.filter((d) => d.type === 'text' || d.type === 'longtext').map((d) => d.key));
  return to.filter((d) => isPersonField(d) && texts.has(d.key));
}

/** Personnes que `settleMigratedPersons` inscrirait pour ces valeurs, prises l'une après l'autre ; rien n'est écrit. */
export function arrivingPersons(s: WorkspaceSession, moved: readonly { from: readonly FieldDef[]; to: readonly FieldDef[]; values: FieldValues }[]): string[] {
  const directory = registryOf(s).directory();
  const names: string[] = [];
  for (const { from, to, values } of moved) {
    const defs = textsToPersons(from, to);
    if (!defs.length) continue;
    const people = [...directory.people, ...names.map((name) => ({ id: name, name, aliases: [] }))];
    const plan = settlePersonValues(defs, {}, values, { ...directory, people }, { lenient: true, near: 'take' });
    if (plan.ok) names.push(...plan.register);
  }
  return names;
}

/**
 * Règle sans refus les personnes de valeurs gardées, l'une après l'autre : nom d'aujourd'hui d'une fiche renommée ou fusionnée ; une personne
 * absente de la liste y entre. Sert au changement de version et à son retour arrière, dans la transaction de l'écriture.
 */
export function keptPersons(s: WorkspaceSession, opts: { near?: 'take' } = {}): (defs: readonly FieldDef[], values: FieldValues) => FieldValues {
  const registry = registryOf(s);
  let directory = registry.directory();
  return (defs, values) => {
    const plan = settlePersonValues(defs, {}, values, directory, { lenient: true, ...opts });
    if (!plan.ok) return values;
    if (plan.register.length) {
      registry.register(plan.register);
      directory = registry.directory();
    }
    return plan.values;
  };
}

/** Personnes citées par des valeurs gardées et absentes de la liste : `keptPersons` les y remettrait. */
export function absentPersons(s: WorkspaceSession, kept: readonly { defs: readonly FieldDef[]; values: FieldValues }[]): string[] {
  const directory = registryOf(s).directory();
  return [...new Set(kept.flatMap(({ defs, values }) => {
    const plan = settlePersonValues(defs, {}, values, directory, { lenient: true });
    return plan.ok ? plan.register : [];
  }))];
}

/**
 * Nom de la personne qui agit, tel que la liste des personnes l'écrit (D-596) : sa fiche, une autre écriture de sa fiche, ou une fiche
 * qui n'en diffère que par la casse ou les accents. Une mise à jour automatique n'est ainsi jamais refusée pour un nom voisin.
 */
export function ownPersonName(s: WorkspaceSession): string {
  const name = s.actor.name;
  const { people } = registryOf(s).directory();
  const own = people.find((p) => sameName(p.name, name) || p.aliases.some((a) => sameName(a, name))) ?? people.find((p) => closeNames(p.name, name) === 'writing');
  return own?.name ?? name;
}

/** D-328 : personne d'un rôle de projet réglée comme un champ « personne » (fiche gardée, alias remplacé, voisin refusé, nouveau inscrit). */
export function settleRolePerson(s: WorkspaceSession, raw: string, label: string): string {
  const plan = settlePersonName(registryOf(s), raw, label);
  if (!plan.ok) throw new PosError('VALIDATION', plan.message, [{ path: 'person', message: plan.message }]);
  return plan.name;
}

interface ProjectRow {
  id: string;
  method_key: string;
  method_version: string;
  name: string;
  fields: string;
}
interface ItemRow {
  id: string;
  project_id: string;
  ref: string;
  type_key: string;
  title: string;
  fields: string;
  deleted_at: string | null;
}

export class PersonNames implements PersonNamesPort {
  constructor(private readonly s: WorkspaceSession) {}

  private *rows(): Generator<{ project: ProjectRow; projectDefs: readonly FieldDef[]; items: { row: ItemRow; defs: readonly FieldDef[] }[] }> {
    for (const project of this.s.db.all<ProjectRow>('SELECT id, method_key, method_version, name, fields FROM projects ORDER BY id')) {
      const def = this.s.methods.definition(project.method_key, project.method_version);
      const items = this.s.db
        .all<ItemRow>('SELECT id, project_id, ref, type_key, title, fields, deleted_at FROM items WHERE project_id = ? ORDER BY type_key, seq', project.id)
        .map((row) => ({ row, defs: findType(def, row.type_key)?.fields ?? [] }));
      yield { project, projectDefs: def.projectFields, items };
    }
  }

  usage(name: string): PersonUsage {
    const out: PersonUsage = { items: 0, projects: 0 };
    for (const { project, projectDefs, items } of this.rows()) {
      if (this.s.handedBack(project.id)) continue;
      if (usesPerson(projectDefs, parseJson<FieldValues>(project.fields, {}), name)) out.projects += 1;
      for (const { row, defs } of items) if (row.deleted_at === null && usesPerson(defs, parseJson<FieldValues>(row.fields, {}), name)) out.items += 1;
    }
    return out;
  }

  where(names: readonly string[]): PersonPlace[] {
    const roles = new RoleNames(this.s).byProject();
    const out: PersonPlace[] = [];
    for (const { project, projectDefs, items } of this.rows()) {
      if (this.s.handedBack(project.id)) continue;
      const fields = parseJson<FieldValues>(project.fields, {});
      const live = items.filter(({ row }) => row.deleted_at === null).map(({ row, defs }) => ({ defs, values: parseJson<FieldValues>(row.fields, {}) }));
      for (const name of names) {
        const place = { name, projectId: project.id, items: live.filter((i) => usesPerson(i.defs, i.values, name)).length, elsewhere: Number(usesPerson(projectDefs, fields, name)) + rolesOf(roles.get(project.id) ?? {}, name) };
        if (place.items + place.elsewhere > 0) out.push(place);
      }
    }
    return out;
  }

  /**
   * Réécrit `from` en `to` dans tous les champs « personne » (éléments, supprimés compris, et informations des projets ; une copie
   * rendue, en lecture seule, n'est pas réécrite). Un événement
   * « modifié » par élément ou projet changé, relié par `correlationId`. Rend le nombre d'éléments et de projets réécrits.
   */
  replace(from: string, to: string, correlationId: string, within?: ProjectFilter): PersonUsage {
    if (!this.s.db.inTransaction) throw new Error('PersonNames.replace doit être appelée dans une transaction.');
    const out: PersonUsage = { items: 0, projects: 0 };
    const now = this.s.now();
    const who = this.s.actor.name;
    for (const { project, projectDefs, items } of this.rows()) {
      const current = parseJson<FieldValues>(project.fields, {});
      const replaced = replacePersonValues(projectDefs, current, from, to);
      // Un champ calculé peut citer la personne.
      const next = replaced && applyFormulas([...projectDefs], replaced, project.name);
      // Copie rendue (F3D) : lecture seule, instantané de ce qui a été rendu ; elle garde le nom de l'époque.
      if (this.s.handedBack(project.id) || within?.(project.id) === false) continue;
      const touched = items.filter(({ row, defs }) => replacePersonValues(defs, parseJson<FieldValues>(row.fields, {}), from, to) !== null);
      // Projet donné à un autre poste (F3B) : la réécriture demande la même confirmation que toute écriture.
      if (next || touched.length) this.s.projects.assertLentConfirmed({ id: project.id });
      // D-613 : une liste de personnes ne reçoit jamais un nom qu'un fichier relirait comme deux personnes.
      if (NAME_SEPARATOR.test(to) && (listsPerson(projectDefs, current, from) || items.some(({ row, defs }) => listsPerson(defs, parseJson<FieldValues>(row.fields, {}), from)))) {
        const message = listedRenameRefusal(from, to);
        throw new PosError('VALIDATION', message, [{ path: 'name', message }]);
      }
      if (next) {
        this.s.db.run('UPDATE projects SET fields = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', JSON.stringify(next), now, who, project.id);
        this.s.record({ projectId: project.id, entityKind: 'project', entityId: project.id, action: 'updated', changes: diffRecords(current, next, 'fields.'), correlationId });
        out.projects += 1;
      }
      for (const { row, defs } of touched) {
        const before = parseJson<FieldValues>(row.fields, {});
        const replaced = replacePersonValues(defs, before, from, to);
        if (!replaced) continue;
        const after = applyFormulas([...defs], replaced, row.title);
        this.s.db.run('UPDATE items SET fields = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', JSON.stringify(after), now, who, row.id);
        this.s.record({ projectId: row.project_id, entityKind: 'item', entityId: row.id, action: 'updated', changes: diffRecords(before, after, 'fields.'), data: { ref: row.ref }, correlationId });
        out.items += 1;
      }
    }
    return out;
  }
}

type RoleEntry = { person: string | null; absences?: { holder?: { person: string }; delegates?: { person: string | null }[] }[] } & Record<string, unknown>;

/** Rôles qui citent ce nom : le titulaire, et ceux relevés dans les absences. `replace` les réécrit tous, `people.remove` les compte tous. */
function rolesOf(roles: Record<string, RoleEntry>, name: string): number {
  const cites = (v: unknown) => typeof v === 'string' && sameName(v, name);
  return Object.values(roles).filter((e) => cites(e.person) || (e.absences ?? []).some((a) => cites(a.holder?.person) || (a.delegates ?? []).some((d) => cites(d.person)))).length;
}

/** D-328 : personnes des rôles de projet (colonne `projects.role_assignments`) — comptées avant un retrait, réécrites au renommage et à la fusion. */
export class RoleNames implements PersonNameHolder {
  readonly what = ['rôle de projet', 'rôles de projet'] as const;
  constructor(private readonly s: WorkspaceSession) {}

  private projects(): { id: string; roles: Record<string, RoleEntry> }[] {
    return this.s.db
      .all<{ id: string; role_assignments: string | null }>('SELECT id, role_assignments FROM projects WHERE role_assignments IS NOT NULL ORDER BY id')
      .map((r) => ({ id: r.id, roles: parseJson<Record<string, RoleEntry>>(r.role_assignments, {}) }));
  }

  /** Les rôles réécrits (titulaire et relevés d'absence) ; `null` si rien ne change. */
  private static rewrite(roles: Record<string, RoleEntry>, from: string, to: string, kept?: ReadonlySet<string>): { next: Record<string, RoleEntry>; changed: { key: string; before: string | null; after: string | null }[] } | null {
    const swap = (v: string | null | undefined) => (typeof v === 'string' && sameName(v, from) ? to : v);
    let touched = false;
    const changed: { key: string; before: string | null; after: string | null }[] = [];
    const next: Record<string, RoleEntry> = {};
    for (const [key, entry] of Object.entries(roles)) {
      if (kept?.has(key)) {
        next[key] = entry;
        continue;
      }
      const person = swap(entry.person) ?? null;
      if (person !== entry.person) changed.push({ key, before: entry.person, after: person });
      const absences = entry.absences?.map((a) => ({
        ...a,
        ...(a.holder ? { holder: { ...a.holder, person: swap(a.holder.person)! } } : {}),
        ...(a.delegates ? { delegates: a.delegates.map((d) => ({ ...d, person: swap(d.person) ?? null })) } : {}),
      }));
      if (JSON.stringify(absences) !== JSON.stringify(entry.absences)) touched = true;
      next[key] = { ...entry, person, ...(absences ? { absences } : {}) };
    }
    return changed.length || touched ? { next, changed } : null;
  }

  /** Rôles de tous les projets, lus une fois : pour chercher plusieurs noms. */
  byProject(): Map<string, Record<string, RoleEntry>> {
    return new Map(this.projects().map((p) => [p.id, p.roles]));
  }

  usage(name: string): number {
    return this.projects().reduce((n, p) => (this.s.handedBack(p.id) ? n : n + rolesOf(p.roles, name)), 0);
  }

  replace(from: string, to: string, correlationId: string, within?: ProjectFilter): number {
    let n = 0;
    for (const p of this.projects()) {
      // D-772 : un rôle qui dit qui peut valider garde le nom d'avant tant que la personne responsable n'est pas passée ; réunir deux fiches
      // lèverait sinon le blocage.
      if (!RoleNames.rewrite(p.roles, from, to) || within?.(p.id) === false) continue;
      const plan = RoleNames.rewrite(p.roles, from, to, guardedRoles(this.s, p.id));
      // Copie rendue (F3D) : lecture seule, elle garde le nom de l'époque.
      if (!plan || this.s.handedBack(p.id)) continue;
      this.s.projects.assertLentConfirmed({ id: p.id });
      this.s.db.run('UPDATE projects SET role_assignments = ? WHERE id = ?', JSON.stringify(plan.next), p.id);
      this.s.record({
        projectId: p.id,
        entityKind: 'project',
        entityId: p.id,
        action: 'role_assigned',
        changes: plan.changed.map((c) => ({ field: `roles.${c.key}`, before: c.before, after: c.after })),
        data: { summary: `Rôles du projet : « ${from} » devient « ${to} »` },
        correlationId,
      });
      n += plan.changed.length;
    }
    return n;
  }
}
