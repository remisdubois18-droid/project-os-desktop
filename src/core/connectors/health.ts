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
  failed: 'En échec',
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
  /** Geste propre à cette erreur (agenda supprimé, fermé, trop plein) ; `null` : le conseil ordinaire. */
  lost?: string | null;
  endsAt: string | null;
  /** Fin du mot de passe ou du jeton, saisie par la personne. */
  endsOn: string | null;
  now: string;
}

/** Les serveurs de messagerie et certains services disent le refus sans code HTTP. */
const ACCESS_REFUSED = /identification|identifiant|mot de passe|accès refusé|a refusé/i;

/** Agenda qui ne se lira plus sans un geste de la personne (D-1486), d'après l'erreur gardée ; `null` : autre chose. Un partage peut être rendu : il reste relu. */
export function lostAgenda(message: string): string | null {
  if (/(?:^Trop d’événements dans cette période)|la liste est trop longue/.test(message)) return 'Trop d’événements à lire : réduisez la période dans les réglages de l’agenda.';
  if (/n’existe plus, ou ne vous est plus ouvert|cette adresse n’existe pas sur « |(?:^Aucun agenda trouvé sur « )|introuvable (chez Google|dans Microsoft Graph)/.test(message)) return 'Agenda supprimé ou plus partagé : demandez-le à nouveau, ou choisissez-en un autre.';
  if (/accès refusé par le serveur \(403\)|: (Google|Microsoft Graph) a refusé|cette API n’est pas activée/.test(message)) return 'Lecture refusée : demandez à nouveau l’accès à cet agenda.';
  return null;
}

/** L'erreur dit-elle que le service ne répond pas ou refuse l'accès ? Sinon, elle parle du geste (accord à redonner, envoi déjà parti…). */
export const speaksOfConnection = (message: string): boolean =>
  ['connection', 'rights'].includes(failureCause(message).kind) || /injoignable|pas répondu|refusé par le serveur|accès refusé|a refusé|reconnexion nécessaire|certificat du serveur|réponse (inattendue|\d{3})|ne propose (pas|ni)/i.test(message);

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
  if (p.lastError && (!p.lastOkAt || p.lastError.at > p.lastOkAt)) return { state: 'failed', todo: p.lost ?? failureTodo(p.lastError.message) };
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

/** Nouveautés entrées seulement parce que la période lue avance d'un jour : elles étaient déjà dans l'agenda. */
export const enteredWindow = (rows: readonly AgendaRow[], knownTo: string | null): AgendaRow[] => (knownTo === null ? [] : rows.filter((r) => r.kind === 'new_in_agenda' && !!r.day && r.day >= knownTo));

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
