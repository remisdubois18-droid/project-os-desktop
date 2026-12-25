/** Personnes dont l'écran « Mes jours de travail » écrit les jours. */
import type { WorkcalPerson, WorkcalSelf, WorkcalWithdrawn } from '../../../core/contracts/api/workcal';
import { personNamed, sameName } from '../../../core/domain/workcal-resolve';

/** Jours rattachés à un identifiant (`account`, anciennes lignes) ou à un nom (`name`), jamais les deux. */
export interface Target {
  account: string | null;
  name: string | null;
}
export interface TargetOption {
  value: string;
  label: string;
  target: Target;
}

export const OTHER_VALUE = 'other';
export const targetValue = (t: Target): string => (t.account !== null ? `a:${t.account}` : `n:${t.name ?? ''}`);

/**
 * Personnes proposées, **repérées par l'identité de leur ligne** : une personne dont les jours sont rattachés à un identifiant est
 * proposée par lui, jamais par son nom (ce serait une seconde ligne).
 */
export function targetOptions(self: WorkcalSelf, people: readonly WorkcalPerson[]): TargetOption[] {
  const out: TargetOption[] = [];
  const add = (target: Target, label: string) => {
    const value = targetValue(target);
    if (!out.some((o) => o.value === value)) out.push({ value, label, target });
  };
  const mine = people.find((p) => p.account !== null && sameName(p.name, self.name));
  add(mine ? { account: mine.account, name: null } : { account: null, name: self.name }, `${self.name} (moi)`);
  for (const p of people) {
    if (p.account !== null) add({ account: p.account, name: null }, p.name);
    else if (!sameName(p.name, self.name) || !mine) {
      const counted = personNamed(people, p.name);
      add({ account: null, name: p.name }, counted && counted !== p && counted.account === null ? `${p.name} (autre écriture de ${counted.name}, non comptée)` : p.name);
    }
  }
  return out;
}

/** Clé du brouillon : « une autre personne » garde une clé fixe pendant la frappe du nom (rien n'est effacé à chaque lettre). */
export const targetKey = (picked: string, target: Target | null): string | null => (picked === OTHER_VALUE ? OTHER_VALUE : target ? targetValue(target) : null);

/** Jours retirés de la personne visée : par l'identité de sa ligne (identifiant, sinon nom), jamais par le nom affiché. */
export function withdrawnOf(all: readonly WorkcalWithdrawn[], t: Target): WorkcalWithdrawn[] {
  return all.filter((w) => w.scope === 'person' && (t.account !== null ? w.account === t.account : w.account === null && sameName(w.person, t.name)));
}

/** La ligne « par nom » porte-t-elle le nom d'une ligne à identifiant ? Celle-ci l'emporte dans le calcul. */
export function sharesNameWithIdLine(t: Target, people: readonly WorkcalPerson[]): boolean {
  return t.account === null && people.some((p) => p.account !== null && sameName(p.name, t.name));
}

/** La ligne des jours de la personne visée dans l'état lu, s'il y en a une ; une autre écriture sans ligne à elle désigne celle de la personne. */
export function personOf(people: readonly WorkcalPerson[], t: Target): WorkcalPerson | null {
  if (t.account !== null) return people.find((p) => p.account === t.account) ?? null;
  const byName = people.filter((p) => p.account === null);
  return byName.find((p) => sameName(p.name, t.name)) ?? personNamed(byName, t.name) ?? null;
}

/** Autres écritures de « moi » sous lesquelles des jours restent notés : dites à qui ouvre sa fiche, jamais déplacées. */
export function daysUnderOtherNames(self: WorkcalSelf, people: readonly WorkcalPerson[], t: Target | null): string[] {
  if (!t || !sameName(t.account === null ? t.name : personOf(people, t)?.name, self.name)) return [];
  const noted = (p: WorkcalPerson) => p.off.length > 0 || p.worked.length > 0 || p.rhythm !== null || (p.rhythms ?? []).length > 0;
  return people.filter((p) => noted(p) && (self.otherNames ?? []).some((n) => sameName(n, p.name))).map((p) => p.name);
}
