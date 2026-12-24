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
import { normalizeName, sameName } from '../domain/workcal-resolve';
import { closeNames, type PeopleDirectory } from './index';

/** Clés des champs « personne » parmi des définitions, dans leur ordre. */
export function personFieldKeys(defs: readonly FieldDef[]): string[] {
  return defs.filter((d) => d.type === 'person').map((d) => d.key);
}

export type PersonValuesPlan = { ok: true; values: FieldValues; register: string[] } | { ok: false; issues: Issue[] };

/**
 * Règle les champs « personne » de `after` (valeurs normalisées à écrire) par rapport à `before` (valeurs enregistrées ; `{}` à la
 * création). `lenient` : lecture d'un fichier de projet — un nom voisin n'est pas refusé, il devient une fiche.
 */
export function settlePersonValues(
  defs: readonly FieldDef[],
  before: FieldValues,
  after: FieldValues,
  dir: PeopleDirectory,
  opts: { lenient?: boolean } = {},
): PersonValuesPlan {
  const values: FieldValues = { ...after };
  const register: string[] = [];
  const issues: Issue[] = [];
  for (const def of defs) {
    if (def.type !== 'person') continue;
    const raw = after[def.key];
    if (typeof raw !== 'string' || normalizeName(raw) === '' || raw === before[def.key]) continue;
    const named = dir.people.find((p) => sameName(p.name, raw));
    if (named) {
      values[def.key] = normalizeName(named.name);
      continue;
    }
    const bearer = dir.people.find((p) => p.aliases.some((a) => sameName(a, raw)));
    if (bearer) {
      values[def.key] = normalizeName(bearer.name);
      continue;
    }
    const name = normalizeName(raw);
    if (!opts.lenient) {
      const near = dir.people.filter((p) => closeNames(p.name, name) === 'writing');
      if (near.length > 0) {
        issues.push({
          path: `fields.${def.key}`,
          message: `« ${def.label} » : « ${name} » ressemble à ${near.map((p) => `« ${normalizeName(p.name)} »`).join(' et à ')} de la liste des personnes. Choisissez la personne de la liste, ou inscrivez d’abord « ${name} » comme une autre personne.`,
        });
        continue;
      }
    }
    values[def.key] = name;
    if (!register.some((n) => sameName(n, name))) register.push(name);
  }
  return issues.length ? { ok: false, issues } : { ok: true, values, register };
}

/** Remplace `from` par `to` dans les champs « personne » de `values` ; `null` si aucun champ ne change. */
export function replacePersonValues(defs: readonly FieldDef[], values: FieldValues, from: string, to: string): FieldValues | null {
  let next: FieldValues | null = null;
  for (const key of personFieldKeys(defs)) {
    const v = values[key];
    if (typeof v === 'string' && sameName(v, from) && v !== to) {
      next ??= { ...values };
      next[key] = to;
    }
  }
  return next;
}

/** Vrai si un champ « personne » de `values` porte ce nom. */
export function usesPerson(defs: readonly FieldDef[], values: FieldValues, name: string): boolean {
  return personFieldKeys(defs).some((key) => {
    const v = values[key];
    return typeof v === 'string' && sameName(v, name);
  });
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
}
export const NO_PEOPLE_REGISTRY: PeopleRegistry = { directory: () => ({ people: [] }), register: () => undefined };

/** Où une fiche est citée : éléments (non supprimés) et projets dont un champ « personne » porte son nom. */
export interface PersonUsage {
  items: number;
  projects: number;
}

/**
 * Port du noyau pour les champs « personne » (inscrit par le module `core` à l'ouverture de l'espace) : le module `people` compte où une
 * fiche est citée et réécrit son nom après un renommage ou une fusion, sans importer le noyau. Sans noyau : rien n'est cité ni réécrit.
 */
export const PERSON_NAMES_SERVICE = 'core.personNames';
export type ProjectFilter = (projectId: string) => boolean;
export interface PersonNamesPort {
  usage(name: string): PersonUsage;
  /**
   * Réécrit `from` en `to` dans tous les champs « personne » (dans la transaction en cours) ; un événement par élément ou projet changé.
   * `within` : seulement dans ces projets (D-539, projets partagés que la personne peut modifier).
   */
  replace(from: string, to: string, correlationId: string, within?: ProjectFilter): PersonUsage;
}
export const NO_PERSON_NAMES: PersonNamesPort = { usage: () => ({ items: 0, projects: 0 }), replace: () => ({ items: 0, projects: 0 }) };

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
  /** Ce que compte `usage`, au singulier et au pluriel (« rôle de projet », « rôles de projet »). */
  readonly what: readonly [string, string];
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
