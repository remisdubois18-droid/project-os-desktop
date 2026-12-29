/**
 * Invitation Outlook (chantier CONN-M365 ; UC-29, UC-32) : corps exact de la création d'un événement avec invités par
 * Microsoft Graph (`POST /me/events`) — Outlook envoie lui-même les invitations aux invités. Fonctions pures : le même
 * corps sert à l'aperçu montré avant l'accord et à l'envoi (aucune reconstruction entre les deux).
 */
import { impossibleAddress } from '../../domain/mail-address';

export interface InvitationInput {
  subject: string;
  /** Texte de l'invitation (texte brut). */
  body: string;
  /** Heure civile `AAAA-MM-JJTHH:MM` dans `timeZone`. */
  start: string;
  end: string;
  timeZone: string;
  location: string;
  attendees: string[];
  /**
   * D-358 (US-039) : réunion Teams. Outlook crée la réunion en ligne avec l'événement et ajoute le lien pour rejoindre à
   * l'invitation de chaque invité (`isOnlineMeeting`, fournisseur `teamsForBusiness`) ; aucune permission de plus.
   */
  teams?: boolean | undefined;
}

const LOCAL_MINUTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const TZ = /^[A-Za-z0-9_+\-/]{1,64}$/;
/** Adresse simple, sans espace ni caractère de contrôle (même exigence que la messagerie : une seule arobase). */
const ADDRESS = /^[^\s@<>"',;:\\\u0000-\u001F]+@[^\s@<>"',;:\\\u0000-\u001F]+\.[^\s@<>"',;:\\\u0000-\u001F]+$/;

export const validInvitee = (a: string): boolean => ADDRESS.test(a) && !impossibleAddress(a);

function validLocal(v: string): boolean {
  if (!LOCAL_MINUTE.test(v)) return false;
  const d = new Date(`${v}:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 16) === v;
}

export function invitationProblems(p: InvitationInput): string[] {
  const problems: string[] = [];
  if (!p.subject.trim()) problems.push('Objet manquant.');
  if (/[\r\n]/.test(p.subject)) problems.push('Objet invalide (retour à la ligne).');
  if (!validLocal(p.start) || !validLocal(p.end)) problems.push('Date ou heure invalide : AAAA-MM-JJTHH:MM attendu.');
  else if (p.end <= p.start) problems.push('La fin doit être après le début.');
  if (!TZ.test(p.timeZone)) problems.push('Fuseau horaire invalide.');
  const bad = p.attendees.filter((a) => !validInvitee(a));
  if (!p.attendees.length) problems.push('Aucun invité.');
  if (bad.length) problems.push(`${bad.length > 1 ? 'Adresses invalides' : 'Adresse invalide'} : ${bad.join(', ')}.`);
  if (new Set(p.attendees.map((a) => a.toLowerCase())).size !== p.attendees.length) problems.push('Un invité figure deux fois.');
  return problems;
}

/**
 * Corps exact de la requête. `transactionId` : identifiant d'idempotence de Graph — un même envoi répété ne crée pas un
 * second événement.
 */
export function invitationRequest(p: InvitationInput, transactionId: string): string {
  const event = {
    subject: p.subject.trim(),
    body: { contentType: 'text', content: p.body },
    start: { dateTime: `${p.start}:00`, timeZone: p.timeZone },
    end: { dateTime: `${p.end}:00`, timeZone: p.timeZone },
    ...(p.location.trim() ? { location: { displayName: p.location.trim() } } : {}),
    attendees: p.attendees.map((address) => ({ emailAddress: { address }, type: 'required' })),
    ...(p.teams ? { isOnlineMeeting: true, onlineMeetingProvider: 'teamsForBusiness' } : {}),
    transactionId,
  };
  return JSON.stringify(event, null, 2);
}

/** Identifiant d'idempotence dérivé de l'empreinte de l'accord (caractères sûrs). */
export const invitationTransactionId = (fingerprint: string): string => `pos-${fingerprint.replace(/[^A-Za-z0-9]/g, '').slice(0, 60)}`;

/**
 * Jour et heures proposés pour l'invitation d'une réunion, repris de la **valeur du champ de date de la réunion** :
 * son jour ; ses heures seulement si la valeur en porte une (`AAAA-MM-JJTHH:MM`), la fin étant alors une heure plus
 * tard (bornée à 23:59). Une réunion sans heure laisse les heures **vides** : aucune heure n'est inventée, la personne
 * la saisit avant tout aperçu.
 */
export function invitationDefaults(value: unknown): { date: string; start: string; end: string } {
  const m = typeof value === 'string' ? /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(value) : null;
  if (!m) return { date: '', start: '', end: '' };
  if (m[2] === undefined || m[3] === undefined || Number(m[2]) > 23 || Number(m[3]) > 59) return { date: m[1]!, start: '', end: '' };
  const minutes = Math.min(Number(m[2]) * 60 + Number(m[3]) + 60, 23 * 60 + 59);
  const pad = (n: number) => String(n).padStart(2, '0');
  return { date: m[1]!, start: `${m[2]}:${m[3]}`, end: `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}` };
}

/**
 * Lien pour rejoindre la réunion Teams, lu dans la réponse de Graph (`onlineMeeting.joinUrl`) : une adresse https
 * seulement, sans identifiant, bornée ; `null` sinon (jamais deviné).
 */
export function teamsJoinUrl(event: Record<string, unknown>): string | null {
  const online = event.onlineMeeting;
  const raw = online && typeof online === 'object' ? (online as Record<string, unknown>).joinUrl : undefined;
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Début et fin d'une réunion saisis avec un seul jour (D-588) : une fin plus tôt que le début est celle du lendemain (réunion
 * qui passe minuit), et l'écran le dit. Deux heures égales restent telles quelles : `invitationProblems` les refuse.
 */
export function invitationSpan(date: string, start: string, end: string): { start: string; end: string; nextDay: boolean } {
  const nextDay = date !== '' && start !== '' && end !== '' && end < start;
  let day = date;
  if (nextDay) {
    const d = new Date(`${date}T00:00:00Z`);
    if (!Number.isNaN(d.getTime())) day = new Date(d.getTime() + 86_400_000).toISOString().slice(0, 10);
  }
  return { start: `${date}T${start}`, end: `${day}T${end}`, nextDay };
}
