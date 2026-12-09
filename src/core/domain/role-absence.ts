/**
 * Absence datée du titulaire d'un rôle de projet (mandat D-288, tranche j4a, S04-b ; D-297, D-64). Règle pure, **unique** : le noyau
 * (`core/phases.ts`) et les écrans la lisent ; aucune seconde copie.
 * - Dates `AAAA-MM-JJ`, entre 2000 et 2999, bornes comprises ; jamais de motif (vie privée).
 * - Une absence ne vaut que si elle n'est pas retirée et que son titulaire relevé tient encore le rôle (comparé par le compte s'il
 *   en avait un, sinon par le nom).
 * - Délégataires prévus d'un rôle (lecture M1 de D-297, « même règle que pour les décisions de jalon ») : les `delegateRoles` des jalons
 *   (sortie, point, clôture) à approbation réservée dont ce rôle est le décideur, dans l'ordre de la méthode. Aucun format nouveau.
 * - Variante A+ : à l'enregistrement, les personnes qui tiennent alors ces rôles sont copiées dans l'absence ; jamais relues ensuite.
 */
import type { MilestoneApprovalView, ProjectRoleAbsence, RoleAbsenceState } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { formatDateFr, isIsoDate } from './dates';
import { interpretMethod, type PointModel } from './method-reader';

/** Attribution d'un rôle telle que la règle la lit (forme de `projects.role_assignments`). */
export interface RoleHolding {
  person: string;
  accountId: string | null;
  absences?: readonly ProjectRoleAbsence[] | undefined;
}

const validDay = (d: unknown): d is string => isIsoDate(d) && Number(d.slice(0, 4)) >= 2000 && Number(d.slice(0, 4)) <= 2999;

/** Refus des dates d'une absence (même phrase au noyau et à l'écran) ; `null` si elles sont valables. */
export function absenceDatesError(from: unknown, to: unknown): string | null {
  if (!validDay(from)) return 'Date de début invalide : attendue au format AAAA-MM-JJ, entre 2000 et 2999.';
  if (!validDay(to)) return 'Date de fin invalide : attendue au format AAAA-MM-JJ, entre 2000 et 2999.';
  if (from > to) return `La date de début (${formatDateFr(from)}) est après la date de fin (${formatDateFr(to)}).`;
  return null;
}

/** Le titulaire relevé dans l'absence tient-il encore le rôle ? Par le compte s'il en avait un, sinon par le nom. */
export function isAbsenceHolder(absence: Pick<ProjectRoleAbsence, 'holder'>, holding: Pick<RoleHolding, 'person' | 'accountId'> | null | undefined): boolean {
  if (!holding) return false;
  return absence.holder.accountId ? holding.accountId === absence.holder.accountId : holding.person === absence.holder.person;
}

/** Le jour (AAAA-MM-JJ) tombe-t-il dans l'absence, bornes comprises ? */
export function absenceCovers(absence: Pick<ProjectRoleAbsence, 'from' | 'to'>, day: string): boolean {
  return absence.from <= day && day <= absence.to;
}

/** Absence en vigueur le jour donné : non retirée, de titulaire actuel, qui couvre le jour ; la première dans l'ordre gardé. */
export function absenceOn(holding: RoleHolding | null | undefined, day: string): ProjectRoleAbsence | null {
  if (!holding) return null;
  return (holding.absences ?? []).find((a) => !a.withdrawnAt && isAbsenceHolder(a, holding) && absenceCovers(a, day)) ?? null;
}

/** État d'une absence le jour donné. */
export function absenceState(absence: ProjectRoleAbsence, holding: RoleHolding | null | undefined, day: string): RoleAbsenceState {
  if (absence.withdrawnAt) return 'withdrawn';
  if (!isAbsenceHolder(absence, holding)) return 'stale';
  if (day < absence.from) return 'upcoming';
  if (day > absence.to) return 'past';
  return 'current';
}

/** Rôles délégataires prévus par la méthode pour le rôle (M1), dans l'ordre de la méthode, sans doublon. */
export function plannedDelegateRoles(def: MethodDefinition, roleKey: string): string[] {
  const model = interpretMethod(def);
  const out: string[] = [];
  const add = (m: PointModel | null) => {
    if (m?.approval !== 'reserved' || m.deciderRole !== roleKey) return;
    for (const key of m.delegateRoles ?? []) if (key !== roleKey && !out.includes(key)) out.push(key);
  };
  for (const phase of model.phases) {
    add(phase.exit);
    for (const point of phase.points) add(point);
  }
  add(model.closure);
  return out;
}

/** Relevé A+ : personnes qui tiennent alors les rôles délégataires prévus (rôle non attribué : personne `null`). */
export function delegatesAt(def: MethodDefinition, roleKey: string, assigned: Readonly<Record<string, { person: string; accountId: string | null; label?: string } | undefined>>): ProjectRoleAbsence['delegates'] {
  return plannedDelegateRoles(def, roleKey).map((key) => ({
    roleKey: key,
    label: (def.projectRoles ?? []).find((r) => r.key === key)?.label ?? assigned[key]?.label ?? key,
    person: assigned[key]?.person ?? null,
    accountId: assigned[key]?.person ? (assigned[key]!.accountId ?? null) : null,
  }));
}

/** « du 10/12 au 20/12 » ; années différentes : dates écrites en entier. */
export function absencePeriodText(a: Pick<ProjectRoleAbsence, 'from' | 'to'>): string {
  const short = (d: string) => formatDateFr(d).slice(0, 5);
  return a.from.slice(0, 4) === a.to.slice(0, 4) ? `du ${short(a.from)} au ${short(a.to)}` : `du ${formatDateFr(a.from)} au ${formatDateFr(a.to)}`;
}

const delegateWords = (d: { label: string; person: string | null }) => (d.person ? `${d.person} (« ${d.label} »)` : `« ${d.label} » (non attribué)`);

/** Ligne d'une absence : « Marie Martin absente du 10/12 au 20/12 — délégataire prévu : Luc Petit (« Suppléant ») », puis son état. */
export function absenceLineText(a: ProjectRoleAbsence, state: RoleAbsenceState): string {
  const delegates =
    a.delegates.length === 0
      ? 'aucun délégataire prévu par la méthode pour ce rôle'
      : `${a.delegates.length > 1 ? 'délégataires prévus' : 'délégataire prévu'} : ${a.delegates.map(delegateWords).join(', ')}`;
  const tail = state === 'withdrawn' ? ' — absence retirée' : state === 'stale' ? ` — sans effet : ${a.holder.person} ne tient plus ce rôle` : '';
  return `${a.holder.person} absente ${absencePeriodText(a)} — ${delegates}${tail}`;
}

/** Résumé de la ligne d'historique. */
export function absenceHistoryText(roleLabel: string, a: ProjectRoleAbsence, kind: 'added' | 'renewed' | 'withdrawn'): string {
  const base = `Rôle « ${roleLabel} » : absence de ${a.holder.person} ${absencePeriodText(a)}`;
  return kind === 'withdrawn' ? `${base} retirée` : kind === 'renewed' ? `${base}, délégataires prévus relus` : base;
}

/** Note d'approbation d'un jalon réservé pendant l'absence du titulaire. */
export function holderAbsenceText(h: NonNullable<MilestoneApprovalView['holderAbsence']>): string {
  const start = `${h.holder} est absente ${absencePeriodText(h)} : `;
  if (h.delegates.length === 0) return `${start}la méthode ne prévoit aucun délégataire pour ce rôle.`;
  const named = h.delegates.filter((d) => d.person !== null).map((d) => d.person!);
  if (named.length === 0) return `${start}aucun délégataire prévu n’était nommé à l’enregistrement de l’absence.`;
  return `${start}${named.join(' ou ')} ${named.length > 1 ? 'peuvent' : 'peut'} décider à sa place.`;
}

/** Valeur courte d'une absence dans une clé de changement de l'historique (« 2026-12-10 → 2026-12-20 »). */
export const absenceChangeValue = (a: Pick<ProjectRoleAbsence, 'from' | 'to'>): string => `${a.from} → ${a.to}`;

/** Forme canonique d'une liste d'absences : triées par début puis identifiant, membres dans un ordre fixe. */
export function canonicalAbsences(list: readonly ProjectRoleAbsence[]): ProjectRoleAbsence[] {
  return [...list]
    .sort((x, y) => (x.from < y.from ? -1 : x.from > y.from ? 1 : x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
    .map((a) => ({
      id: a.id,
      from: a.from,
      to: a.to,
      holder: { person: a.holder.person, accountId: a.holder.accountId ?? null },
      delegates: a.delegates.map((d) => ({ roleKey: d.roleKey, label: d.label, person: d.person ?? null, accountId: d.accountId ?? null })),
      ...(a.withdrawnAt ? { withdrawnAt: a.withdrawnAt } : {}),
    }));
}
