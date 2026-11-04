/** Personnes dont l'écran « Mes jours de travail » écrit les jours (CAL-c, D-150) : la sienne, ou celles que l'Administrateur choisit. */
import type { WorkcalPerson, WorkcalSelf, WorkcalWithdrawn } from '../../../core/contracts/api/workcal';
import { sameName } from '../../../core/domain/workcal-resolve';

/** Jours rattachés à un compte (`account`) ou à un nom (`name`, personne sans compte), jamais les deux. */
export interface Target {
  account: string | null;
  name: string | null;
}
export interface TargetOption {
  value: string;
  label: string;
  target: Target;
}
export interface AccountChoice {
  id: string;
  name: string;
  active?: boolean;
}

export const OTHER_VALUE = 'other';
export const targetValue = (t: Target): string => (t.account !== null ? `a:${t.account}` : `n:${t.name ?? ''}`);

/**
 * Personnes proposées, **repérées par l'identité de leur ligne** (compte ou nom, D-156) : un compte non administrateur ne voit que la sienne ;
 * l'Administrateur (en équipe : écrit pour tous **et** lit tout) les comptes actifs, les comptes inactifs qui ont des jours et les personnes sans
 * compte déjà saisies ; en espace individuel, la seule personne écrit pour elle et pour toute autre, et une personne dont les jours sont rattachés
 * à un compte est proposée par ce compte (jamais par un nom : ce serait une seconde ligne).
 */
export function targetOptions(self: WorkcalSelf, people: readonly WorkcalPerson[], accounts: readonly AccountChoice[]): TargetOption[] {
  const out: TargetOption[] = [];
  const add = (target: Target, label: string) => {
    const value = targetValue(target);
    if (!out.some((o) => o.value === value)) out.push({ value, label, target });
  };
  if (self.team) {
    if (self.accountId !== null) add({ account: self.accountId, name: null }, `${self.name} (moi)`);
    if (self.admin) {
      for (const a of accounts) if (a.active !== false && a.id !== self.accountId) add({ account: a.id, name: null }, a.name);
      for (const p of people) if (p.account !== null) add({ account: p.account, name: null }, p.name);
      for (const p of people) if (p.account === null) add({ account: null, name: p.name }, `${p.name} (sans compte)`);
    }
  } else {
    const mine = people.find((p) => p.account !== null && sameName(p.name, self.name));
    add(mine ? { account: mine.account, name: null } : { account: null, name: self.name }, `${self.name} (moi)`);
    for (const p of people) {
      if (p.account !== null) add({ account: p.account, name: null }, p.name);
      else if (!sameName(p.name, self.name) || !mine) add({ account: null, name: p.name }, p.name);
    }
  }
  return out;
}

/** Clé du brouillon : « une autre personne » garde une clé fixe pendant la frappe du nom (rien n'est effacé à chaque lettre). */
export const targetKey = (picked: string, target: Target | null): string | null => (picked === OTHER_VALUE ? OTHER_VALUE : target ? targetValue(target) : null);

/** Jours retirés de la personne visée : par l'identité de sa ligne (compte, sinon nom d'une personne sans compte), jamais par le nom affiché (D-156 (e)). */
export function withdrawnOf(all: readonly WorkcalWithdrawn[], t: Target): WorkcalWithdrawn[] {
  return all.filter((w) => w.scope === 'person' && (t.account !== null ? w.account === t.account : w.account === null && sameName(w.person, t.name)));
}

/** La ligne « par nom » porte-t-elle le nom d'un compte ? (D-156 (c) : ses jours sont d'avant le compte, le compte l'emporte.) */
export function namedLikeAnAccount(t: Target, people: readonly WorkcalPerson[], accounts: readonly AccountChoice[]): boolean {
  if (t.account !== null) return false;
  return accounts.some((a) => sameName(a.name, t.name)) || people.some((p) => p.account !== null && sameName(p.name, t.name));
}

/** La ligne des jours de la personne visée dans l'état lu, s'il y en a une. */
export function personOf(people: readonly WorkcalPerson[], t: Target): WorkcalPerson | null {
  return people.find((p) => (t.account !== null ? p.account === t.account : p.account === null && sameName(p.name, t.name))) ?? null;
}
