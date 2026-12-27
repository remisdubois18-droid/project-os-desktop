/**
 * Fiches de personnes uniques (audit 2026-12-11, DATA-02 ; décision D-319) — noyau pur, sans base ni horloge.
 *
 * Règle : toute valeur non vide d'un champ « personne » (éléments et informations du projet) est **le nom exact d'une personne de la
 * liste**. La liste garde chaque nom unique ; renommer une personne réécrit ses champs, une fusion aussi : le nom enregistré suit
 * toujours la fiche. Ce module dit, sans rien écrire, ce qu'une écriture doit enregistrer :
 *   - le nom d'une personne de la liste (`sameName`) : gardé, écrit comme dans la liste ;
 *   - une autre écriture confirmée (alias) d'une personne : remplacée par le nom de la personne ;
 *   - un nom qui ne diffère d'une personne de la liste que par la casse, les accents, la ponctuation ou les espaces (`closeNames`
 *     « writing ») : **refusé** — rien n'est deviné ; l'écran propose la personne de la liste, ou l'inscription explicite d'une autre
 *     personne (`people.add`) ;
 *   - tout autre nom : une **nouvelle fiche** à inscrire dans la même transaction (import, assistant, lecture d'un fichier de projet,
 *     choix « Ajouter une personne » de l'écran).
 * Seules les valeurs **changées** par l'écriture sont réglées : une valeur déjà enregistrée n'empêche jamais une autre modification.
 */
import type { FieldValues } from '../contracts/entities';
import type { Issue } from '../contracts/errors';
import type { FieldDef } from '../contracts/method';
import { isPersonField, NAME_SEPARATOR, NAME_SLASH, namesIn } from '../domain/fields';
import { normalizeName, sameName } from '../domain/workcal-resolve';
import { closeNames, isDistinctPair, type PeopleDirectory } from './index';

const uniqueNames = (names: readonly string[]): string[] => names.filter((n, i) => names.findIndex((x) => sameName(x, n)) === i);

/** Clés des champs « personne », seuls ou à plusieurs, parmi des définitions, dans leur ordre. */
export function personFieldKeys(defs: readonly FieldDef[]): string[] {
  return defs.filter(isPersonField).map((d) => d.key);
}

export type PersonValuesPlan = { ok: true; values: FieldValues; register: string[] } | { ok: false; issues: Issue[] };

/**
 * Règle les champs « personne » de `after` (valeurs normalisées à écrire) par rapport à `before` (valeurs enregistrées ; `{}` à la
 * création). `lenient` : lecture d'un fichier de projet — un nom voisin n'est pas refusé, il devient une fiche.
 * `near: 'take'` (changement de version, D-613) : il prend le nom de la fiche voisine, s'il n'y en a qu'une et qu'elle n'est pas dite distincte.
 */
export function settlePersonValues(
  defs: readonly FieldDef[],
  before: FieldValues,
  after: FieldValues,
  dir: PeopleDirectory,
  opts: { lenient?: boolean; near?: 'take' } = {},
): PersonValuesPlan {
  const values: FieldValues = { ...after };
  const register: string[] = [];
  const issues: Issue[] = [];
  /** Nom à enregistrer pour cette écriture ; `null` : refusé, la raison est dans `issues`. */
  const settle = (def: FieldDef, raw: string): string | null => {
    const named = dir.people.find((p) => sameName(p.name, raw)) ?? dir.people.find((p) => p.aliases.some((a) => sameName(a, raw)));
    if (named) return normalizeName(named.name);
    const name = normalizeName(raw);
    const near = opts.lenient && !opts.near ? [] : [...dir.people, ...register.map((n) => ({ name: n }))].filter((p) => !sameName(p.name, name) && closeNames(p.name, name) === 'writing');
    if (opts.near && near.length === 1 && !isDistinctPair(dir, near[0]!.name, name)) return normalizeName(near[0]!.name);
    if (!opts.lenient) {
      if (near.length > 0) {
        issues.push({
          path: `fields.${def.key}`,
          message: `« ${def.label} » : « ${name} » ressemble à ${near.map((p) => `« ${normalizeName(p.name)} »`).join(' et à ')} de la liste des personnes. Choisissez la personne de la liste, ou inscrivez d’abord « ${name} » comme une autre personne.`,
        });
        return null;
      }
    }
    if (!register.some((n) => sameName(n, name))) register.push(name);
    return name;
  };
  for (const def of defs) {
    if (!isPersonField(def)) continue;
    const raw = after[def.key];
    if (Array.isArray(raw)) {
      // Plusieurs personnes (D-613) : seuls les noms ajoutés sont réglés ; une même personne n'y figure qu'une fois.
      const old = new Set(namesIn(before[def.key]));
      const names = namesIn(raw).flatMap((n) => {
        if (old.has(n) || normalizeName(n) === '') return [n];
        const name = settle(def, n);
        if (name === null) return [];
        // Contrôlé ici, sur le nom de la fiche, et jamais à la relecture : une valeur enregistrée se lit toujours.
        // Une fiche déjà nommée « DSI / Support » reste utilisable : seul un nom nouveau est refusé pour une barre oblique.
        const slashed = NAME_SLASH.test(name) && !dir.people.some((p) => sameName(p.name, name));
        if ((NAME_SEPARATOR.test(name) || slashed) && !opts.lenient) issues.push({ path: `fields.${def.key}`, message: `« ${def.label} » : ${separatorRefusal(name)}` });
        return [name];
      });
      values[def.key] = uniqueNames(names);
      continue;
    }
    if (typeof raw !== 'string' || normalizeName(raw) === '' || raw === before[def.key]) continue;
    const name = settle(def, raw);
    if (name !== null) values[def.key] = name;
  }
  return issues.length ? { ok: false, issues } : { ok: true, values, register };
}

/** Pourquoi un nom n'entre pas dans une liste de personnes (D-613) : un fichier la relirait comme plusieurs personnes. */
export function separatorRefusal(name: string): string {
  return `le nom « ${name} » contient une virgule, un point-virgule ou une barre (| ou /). Dans une liste de personnes, ces signes séparent deux noms.`;
}

/** Refus d'un renommage : la personne figure dans une liste de personnes, et le nouveau nom s'y lirait comme deux noms. */
export function listedRenameRefusal(from: string, to: string): string {
  return `« ${from} » figure dans une liste de personnes : ${separatorRefusal(to)} Choisissez un nom sans ces signes.`;
}

/** Vrai si une liste de personnes de `values` cite ce nom. */
export function listsPerson(defs: readonly FieldDef[], values: FieldValues, name: string): boolean {
  return defs.some((d) => d.type === 'people' && namesIn(values[d.key]).some((n) => sameName(n, name)));
}

/** Remplace `from` par `to` dans les champs « personne » de `values` ; `null` si aucun champ ne change. */
export function replacePersonValues(defs: readonly FieldDef[], values: FieldValues, from: string, to: string): FieldValues | null {
  let next: FieldValues | null = null;
  for (const key of personFieldKeys(defs)) {
    const v = values[key];
    const names = namesIn(v);
    if (!names.some((n) => sameName(n, from) && n !== to)) continue;
    next ??= { ...values };
    // Une fusion ne laisse pas deux fois la même personne dans une liste.
    next[key] = Array.isArray(v) ? uniqueNames(names.map((n) => (sameName(n, from) ? to : n))) : to;
  }
  return next;
}

/** Vrai si un champ « personne » de `values` porte ce nom. */
export function usesPerson(defs: readonly FieldDef[], values: FieldValues, name: string): boolean {
  return personFieldKeys(defs).some((key) => namesIn(values[key]).some((v) => sameName(v, name)));
}

/**
 * Registre des fiches pour les écritures des champs « personne » : le module `people` l'inscrit à l'ouverture de l'espace sous cette clé
 * (`session.service`) ; les éléments et les projets le retrouvent par la même clé, sans importer le module. Sans module `people` :
 * `NO_PEOPLE_REGISTRY` (aucune liste, aucune fiche inscrite, valeurs gardées telles quelles).
 */
export const PEOPLE_REGISTRY_SERVICE = 'people.registry';
export interface PeopleRegistry {
  directory(): PeopleDirectory;
  /** Inscrit ces noms comme nouvelles fiches (dans la transaction en cours). */
  register(names: readonly string[]): void;
  /** Renomme une fiche, comme depuis la liste des personnes : l'ancien nom reste une autre écriture (dans la transaction en cours). */
  rename(id: string, name: string): void;
}
export const NO_PEOPLE_REGISTRY: PeopleRegistry = { directory: () => ({ people: [] }), register: () => undefined, rename: () => undefined };

/** Où une fiche est citée : éléments (non supprimés) et projets dont un champ « personne » porte son nom. */
export interface PersonUsage {
  items: number;
  projects: number;
}

/** Un projet où un nom est cité (D-728). */
export interface PersonPlace {
  name: string;
  projectId: string;
  /** Éléments non supprimés, terminés compris, puis les informations et les rôles du projet. */
  items: number;
  elsewhere: number;
}

/**
 * Port du noyau pour les champs « personne » (inscrit par le module `core` à l'ouverture de l'espace) : le module `people` compte où une
 * fiche est citée et réécrit son nom après un renommage ou une fusion, sans importer le noyau. Sans noyau : rien n'est cité ni réécrit.
 */
export const PERSON_NAMES_SERVICE = 'core.personNames';
export type ProjectFilter = (projectId: string) => boolean;
export interface PersonNamesPort {
  usage(name: string): PersonUsage;
  /** Où chacun de ces noms est cité, par projet (D-728) : champs « personne » et rôles. Une copie rendue n'y est pas. */
  where(names: readonly string[]): PersonPlace[];
  /**
   * Réécrit `from` en `to` dans tous les champs « personne » (dans la transaction en cours) ; un événement par élément ou projet changé.
   * `within` : seulement dans ces projets (D-539, projets partagés que la personne peut modifier).
   */
  replace(from: string, to: string, correlationId: string, within?: ProjectFilter): PersonUsage;
}
export const NO_PERSON_NAMES: PersonNamesPort = { usage: () => ({ items: 0, projects: 0 }), where: () => [], replace: () => ({ items: 0, projects: 0 }) };

/**
 * D-328 (suite de D-319) — un nom de personne tenu **hors** des champs « personne » (personne d'un rôle de projet, responsable d'une case
 * de liste de contrôle, personne d'une étape de bouton) suit la même règle : nom d'une fiche gardé, autre écriture remplacée par le nom de
 * la fiche, écriture voisine refusée (`lenient` : fichier de projet, inscrite), nom nouveau inscrit comme fiche dans la transaction de l'écriture.
 * `label` : nom de la donnée dans le message de refus. Rend le nom à enregistrer.
 */
export function settlePersonName(registry: PeopleRegistry, raw: string, label: string, opts: { lenient?: boolean } = {}): { ok: true; name: string } | { ok: false; message: string } {
  const plan = settlePersonValues([{ key: 'person', label, type: 'person' } as FieldDef], {}, { person: raw }, registry.directory(), opts);
  if (!plan.ok) return { ok: false, message: plan.issues[0]?.message ?? `« ${label} » : nom refusé.` };
  if (plan.register.length) registry.register(plan.register);
  const value = plan.values.person;
  return { ok: true, name: typeof value === 'string' ? value : normalizeName(raw) };
}

/**
 * D-328 — **autres endroits** où un module garde le nom d'une personne hors des champs « personne » : chacun s'inscrit à l'ouverture de
 * l'espace dans ce registre (clé de service commune), et le module `people` les compte avant un retrait et les réécrit au renommage et à
 * la fusion, dans la même transaction, sans importer ces modules.
 */
export interface PersonNameHolder {
  /** Tenu par l'Espace de travail (portefeuille, recherches gardées), par aucun projet : un geste limité à un projet n'y touche pas. */
  readonly ofWorkspace?: true;
  /** Ce que compte `usage`, au singulier et au pluriel (« rôle de projet », « rôles de projet »). */
  readonly what: readonly [string, string];
  /** Une copie rendue ne compte pas : plus personne ne peut y changer le nom. */
  usage(name: string): number;
  /** Réécrit `from` en `to` (dans la transaction en cours), dans les seuls projets de `within` s'il est donné ; rend le nombre d'endroits réécrits. */
  replace(from: string, to: string, correlationId: string, within?: ProjectFilter): number;
}
export const PERSON_NAME_HOLDERS_SERVICE = 'people.nameHolders';
export class PersonNameHolders {
  private readonly holders = new Map<string, PersonNameHolder>();
  add(key: string, holder: PersonNameHolder): void {
    this.holders.set(key, holder);
  }
  all(): PersonNameHolder[] {
    return [...this.holders.values()];
  }
}
