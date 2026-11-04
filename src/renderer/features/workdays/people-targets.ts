/** Personnes dont l'écran « Mes jours de travail » écrit les jours (CAL-c, D-150) : la sienne, ou celles que l'Administrateur choisit. */
import type { WorkcalPerson, WorkcalSelf } from '../../../core/contracts/api/workcal';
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
 * Personnes proposées : un compte non administrateur ne voit que la sienne ; l'Administrateur (en équipe) les comptes actifs et les personnes
 * sans compte déjà saisies ; en espace individuel, la seule personne écrit pour elle et pour toute autre.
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
      for (const p of people) if (p.account === null) add({ account: null, name: p.name }, `${p.name} (sans compte)`);
    }
  } else {
    add({ account: null, name: self.name }, `${self.name} (moi)`);
    for (const p of people) if (!sameName(p.name, self.name)) add({ account: null, name: p.name }, p.name);
  }
  return out;
}

/** La ligne des jours de la personne visée dans l'état lu, s'il y en a une. */
export function personOf(people: readonly WorkcalPerson[], t: Target): WorkcalPerson | null {
  return people.find((p) => (t.account !== null ? p.account === t.account : p.account === null && sameName(p.name, t.name))) ?? null;
}
