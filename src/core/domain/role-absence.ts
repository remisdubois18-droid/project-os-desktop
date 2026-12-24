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
import { ofName } from './text';
import { MAX_DATE, MAX_YEAR, MIN_DATE, MIN_YEAR } from './workdays';

/** Attribution d'un rôle telle que la règle la lit (forme de `projects.role_assignments`). */
export interface RoleHolding {
  person: string;
  accountId: string | null;
  absences?: readonly ProjectRoleAbsence[] | undefined;
}

/** Bornes communes des dates du produit (`workdays.ts`, CH-12) : du 1er janvier 2000 au 31 décembre 2999. */
const validDay = (d: unknown): d is string => isIsoDate(d) && d >= MIN_DATE && d <= MAX_DATE;

/** Refus des dates d'une absence (même phrase au noyau et à l'écran) ; `null` si elles sont valables. Jamais le format technique. */
export function absenceDatesError(from: unknown, to: unknown): string | null {
  if (from === '' || from === null || from === undefined) return 'Saisissez la date de début.';
  if (!validDay(from)) return `Date de début invalide : choisissez une date entre ${MIN_YEAR} et ${MAX_YEAR}.`;
  if (to === '' || to === null || to === undefined) return 'Saisissez la date de fin.';
  if (!validDay(to)) return `Date de fin invalide : choisissez une date entre ${MIN_YEAR} et ${MAX_YEAR}.`;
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

/**
 * Délégataires prévus d'UN jalon pour le rôle (M1, aide unique, j4b relance 1) : ses `delegateRoles` s'il est à approbation réservée et
 * que le rôle en est le décideur, sans le rôle lui-même ni doublon ; aucun sinon. Lue par `plannedDelegateRoles` (absence, j4a) et par
 * la preuve au jalon (`visaDelegateRoles`, j4b).
 */
export function milestoneDelegateRoles(m: Pick<PointModel, 'approval' | 'deciderRole' | 'delegateRoles'> | null | undefined, roleKey: string): string[] {
  if (m?.approval !== 'reserved' || m.deciderRole !== roleKey) return [];
  return [...new Set((m.delegateRoles ?? []).filter((k) => k !== roleKey))];
}

/** Rôles délégataires prévus par la méthode pour le rôle (M1), dans l'ordre de la méthode, sans doublon. */
export function plannedDelegateRoles(def: MethodDefinition, roleKey: string): string[] {
  const model = interpretMethod(def);
  const out: string[] = [];
  const add = (m: PointModel | null) => {
    for (const key of milestoneDelegateRoles(m, roleKey)) if (!out.includes(key)) out.push(key);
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

/** Jour écrit « 19/12 », ou en entier si l'année diffère de celle de référence (`null` : en entier). Aide unique (j4b). */
export const shortDay = (day: string, refYear: string | null): string => (refYear !== null && day.slice(0, 4) === refYear ? formatDateFr(day).slice(0, 5) : formatDateFr(day));

/** « du 10/12 au 20/12 » ; années différentes : dates écrites en entier. */
export function absencePeriodText(a: Pick<ProjectRoleAbsence, 'from' | 'to'>): string {
  // Même année : « jj/mm » ; sinon dates entières (aide `shortDay`, j4b relance 1).
  const year = a.from.slice(0, 4) === a.to.slice(0, 4) ? a.from.slice(0, 4) : null;
  return `du ${shortDay(a.from, year)} au ${shortDay(a.to, year)}`;
}

const delegateWords = (d: { label: string; person: string | null }) => (d.person ? `${d.person} (« ${d.label} »)` : `« ${d.label} » (non attribué)`);

/** « délégataire prévu : Luc Petit (« Suppléant ») » ; aucun : « aucun délégataire prévu par la méthode pour ce rôle ». */
export function delegatesText(delegates: readonly { label: string; person: string | null }[]): string {
  return delegates.length === 0
    ? 'aucun délégataire prévu par la méthode pour ce rôle'
    : `${delegates.length > 1 ? 'délégataires prévus' : 'délégataire prévu'} : ${delegates.map(delegateWords).join(', ')}`;
}

/**
 * Ligne d'une absence : « absence de Marie Martin du 10/12 au 20/12 — délégataire prévu : Luc Petit (« Suppléant ») ». L'état est dit
 * à part. Texte neutre (j4b, question de j4a sur le genre) : « absence de … », jamais « absente ».
 */
export function absenceLineText(a: ProjectRoleAbsence): string {
  return `absence ${ofName(a.holder.person)} ${absencePeriodText(a)} — ${delegatesText(a.delegates)}`;
}

/** État d'une absence en toutes lettres, dit une seule fois devant la ligne. */
export function absenceStateText(a: ProjectRoleAbsence, state: RoleAbsenceState): string {
  return { current: 'En vigueur', upcoming: 'À venir', past: 'Passée', withdrawn: 'Retirée', stale: `Sans effet (${a.holder.person} ne tient plus ce rôle)` }[state];
}

/** Résumé de la ligne d'historique. */
export function absenceHistoryText(roleLabel: string, a: ProjectRoleAbsence, kind: 'added' | 'withdrawn'): string {
  const base = `Rôle « ${roleLabel} » : absence ${ofName(a.holder.person)} ${absencePeriodText(a)}`;
  return kind === 'withdrawn' ? `${base} retirée` : base;
}

/** Note d'approbation d'un jalon réservé pendant l'absence du titulaire (texte neutre, j4b : « Absence de … du … au … »). */
export function holderAbsenceText(h: NonNullable<MilestoneApprovalView['holderAbsence']>): string {
  const start = `Absence ${ofName(h.holder)} ${absencePeriodText(h)} : `;
  // Délégataires de CE jalon : un autre jalon du même rôle peut en prévoir (la phrase ne parle donc pas du rôle).
  if (h.delegates.length === 0) return `${start}la méthode ne prévoit aucun délégataire pour ce jalon.`;
  const named = h.delegates.filter((d) => d.person !== null).map((d) => d.person!);
  if (named.length === 0) return `${start}aucun délégataire prévu n’était nommé quand l’absence a été déclarée.`;
  return `${start}${named.join(' ou ')} ${named.length > 1 ? 'peuvent' : 'peut'} décider à sa place.`;
}

/**
 * Note d'un jalon réservé pendant l'absence (relance 1, C5) : les délégataires dits sont ceux du relevé ; si une personne a changé
 * depuis, une phrase le dit — « Depuis la déclaration de l’absence, le rôle « Suppléant » est tenu par Paul Durand. ». `null` sinon.
 */
export function delegatesChangedText(recorded: readonly { key: string; label: string; person: string | null }[], today: readonly { key: string; person: string | null }[]): string | null {
  const changed = recorded.filter((r) => {
    const now = today.find((t) => t.key === r.key);
    return now !== undefined && (now.person ?? null) !== (r.person ?? null);
  });
  if (changed.length === 0) return null;
  const words = changed.map((r) => {
    const now = today.find((t) => t.key === r.key)!.person;
    return now ? `le rôle « ${r.label} » est tenu par ${now}` : `le rôle « ${r.label} » n’est plus attribué`;
  });
  return `Depuis la déclaration de l’absence, ${words.join(' ; ')}.`;
}

/**
 * Valeur d'une absence dans la trace (clé `absences.<rôle>.<absence>`) : l'absence entière, lisible telle quelle au Journal et dans
 * une carte de conflit — « du 10/12/2026 au 20/12/2026, Marie Martin ; délégataire prévu : Luc Petit (« Suppléant ») ».
 */
export const absenceChangeValue = (a: ProjectRoleAbsence): string =>
  `du ${formatDateFr(a.from)} au ${formatDateFr(a.to)}, ${a.holder.person}${a.holder.accountId ? ' (compte associé)' : ''} ; ${delegatesText(a.delegates)}`;

/** Les délégataires portés par un appel sont-ils exactement ceux du relevé ? (ordre, rôles, personnes, comptes) */
export function sameDelegates(a: readonly ProjectRoleAbsence['delegates'][number][], b: readonly ProjectRoleAbsence['delegates'][number][]): boolean {
  return a.length === b.length && a.every((d, i) => d.roleKey === b[i]!.roleKey && d.label === b[i]!.label && (d.person ?? null) === (b[i]!.person ?? null) && (d.accountId ?? null) === (b[i]!.accountId ?? null));
}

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
