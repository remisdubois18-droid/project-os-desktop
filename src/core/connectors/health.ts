/** État d'une connexion et ce qu'il y a à faire (D-1020). Calcul pur. */
import { addDays, formatDateFr, toIsoDate } from '../domain/dates';
import type { AgendaRow } from './agenda/plan';
import { failureCause } from './failure-cause';

export const HEALTH_STATES = ['ok', 'never', 'soon', 'failed', 'blocked', 'locked'] as const;
/** `soon` : la connexion par compte finit bientôt ; `blocked` : un geste de la personne manque ; `locked` : coffre verrouillé. */
export type HealthState = (typeof HEALTH_STATES)[number];

export const HEALTH_LABELS: Readonly<Record<HealthState, string>> = {
  ok: 'En ordre',
  never: 'Jamais lue',
  soon: 'Fin proche',
  failed: 'Dernière lecture en échec',
  blocked: 'À reconnecter',
  locked: 'Coffre verrouillé',
};

/** Une fin annoncée par le fournisseur est dite trois jours avant (certaines connexions n'en durent que sept), une fin saisie quatorze. */
const SOON_DAYS = { told: 3, typed: 14 };

export interface HealthInput {
  /** Geste qui manque (mot de passe à saisir, compte à reconnecter) ; `null` : aucun. */
  blocked: string | null;
  /** Le coffre est verrouillé et cette connexion en a besoin. */
  locked: boolean;
  lastOkAt: string | null;
  lastError: { at: string; message: string } | null;
  endsAt: string | null;
  /** Fin du mot de passe ou du jeton, saisie par la personne. */
  endsOn: string | null;
  now: string;
}

/** Les serveurs de messagerie et certains services disent le refus sans code HTTP. */
const ACCESS_REFUSED = /identification|identifiant|mot de passe|accès refusé|a refusé/i;

function failureTodo(message: string): string {
  const cause = failureCause(message);
  if (cause.transient) return 'Réessayez plus tard : l’erreur semble passagère.';
  if (cause.kind === 'rights' || ACCESS_REFUSED.test(message)) return 'Vérifiez le mot de passe ou le jeton, puis les droits du compte.';
  if (cause.kind === 'connection') return 'Vérifiez l’adresse et votre réseau.';
  return 'Lisez l’erreur, puis vérifiez la connexion.';
}

export function healthOf(p: HealthInput): { state: HealthState; todo: string | null } {
  if (p.locked) return { state: 'locked', todo: 'Déverrouillez le coffre à mots de passe.' };
  if (p.blocked) return { state: 'blocked', todo: p.blocked };
  if (p.lastError && (!p.lastOkAt || p.lastError.at > p.lastOkAt)) return { state: 'failed', todo: failureTodo(p.lastError.message) };
  const today = toIsoDate(new Date(p.now));
  if (p.endsOn && p.endsOn <= addDays(today, SOON_DAYS.typed)) return { state: 'soon', todo: p.endsOn < today ? `Le jeton ou le mot de passe devait finir le ${formatDateFr(p.endsOn)} : remplacez-le.` : `Remplacez le jeton ou le mot de passe avant le ${formatDateFr(p.endsOn)}.` };
  const told = p.endsAt ? toIsoDate(new Date(p.endsAt)) : null;
  if (told && told <= addDays(today, SOON_DAYS.told)) return { state: 'soon', todo: `Reconnectez le compte avant le ${formatDateFr(told)}.` };
  return { state: p.lastOkAt ? 'ok' : 'never', todo: null };
}

/** Ordre du tableau : ce qui demande un geste d'abord. */
export const healthRank = (s: HealthState): number => ['blocked', 'failed', 'soon', 'locked', 'never', 'ok'].indexOf(s);
export const needsAttention = (s: HealthState): boolean => s === 'blocked' || s === 'failed' || s === 'soon';

/**
 * Ce qu'un nouveau relevé change (D-1023). `seen` : marques déjà vues par la personne ; `null` : première fois, le relevé sert de
 * départ et rien n'est annoncé. Une marque disparue du relevé est oubliée : si elle revient, elle est annoncée de nouveau.
 */
export function newMarks(current: readonly string[], seen: readonly string[] | null): { seen: string[]; fresh: string[] } {
  if (seen === null) return { seen: [...current], fresh: [] };
  const known = new Set(seen);
  return { seen: current.filter((x) => known.has(x)), fresh: current.filter((x) => !known.has(x)) };
}

/**
 * Marques d'une comparaison d'agenda : ce que l'agenda a changé, une marque par événement. Un changement du projet n'en donne aucune.
 * Empreintes seulement : un titre ou une date ne sont jamais gardés.
 */
export function agendaMarks(rows: readonly AgendaRow[], hash: (value: unknown) => string): string[] {
  return rows.flatMap((r) => {
    if (r.kind === 'missing_in_agenda') return [hash([r.id, r.kind])];
    if (r.kind === 'new_in_agenda') return [hash([r.id, r.kind, r.title, r.when, r.place])];
    if (r.kind !== 'linked') return [];
    const theirs = r.changes.filter((c) => c.direction === 'to_project' || c.direction === 'conflict');
    return theirs.length ? [hash([r.id, r.kind, ...theirs.flatMap((c) => [c.field, c.agenda])])] : [];
  });
}
