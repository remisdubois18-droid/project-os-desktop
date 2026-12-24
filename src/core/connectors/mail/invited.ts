/**
 * Invitations d'une réunion parties par la messagerie du projet (D-588) : qui est encore invité, d'après la trace des envois,
 * et ce que chacun a répondu, d'après les courriels de réponse. Fonctions pures.
 *
 * RFC 5546 (§ 3.2.3 et 3.2.5) : une réponse porte l'identifiant de l'événement et l'invité, avec son choix ; une annulation
 * porte le même identifiant et une révision plus grande.
 */
export interface InvitationTrace {
  /** Plus ancien d'abord ; seulement les envois aboutis ou d'issue inconnue. */
  at: string;
  recipients: readonly string[];
  cancel: boolean;
}

const same = (a: string) => a.trim().toLowerCase();

export interface InvitedState {
  /** Personnes qui ont une invitation en cours dans leur agenda. */
  invited: string[];
  /** Parmi elles, absentes de la dernière invitation envoyée : à prévenir. */
  dropped: string[];
}

export function invitedState(traces: readonly InvitationTrace[]): InvitedState {
  const last = new Map<string, { address: string; cancel: boolean }>();
  let latest: Set<string> | null = null;
  for (const t of traces) {
    for (const r of t.recipients) last.set(same(r), { address: r.trim(), cancel: t.cancel });
    if (!t.cancel) latest = new Set(t.recipients.map(same));
  }
  const invited = [...last.values()].filter((x) => !x.cancel).map((x) => x.address);
  return { invited, dropped: invited.filter((a) => latest !== null && !latest.has(same(a))) };
}

export type ReplyStatus = 'accepted' | 'declined' | 'tentative';

export interface InvitationReply {
  uid: string;
  sequence: number;
  attendee: string;
  status: ReplyStatus;
  /** `DTSTAMP` de la réponse (ISO), `null` s'il est illisible. */
  stamp: string | null;
}

const PARTSTAT: Readonly<Record<string, ReplyStatus>> = { ACCEPTED: 'accepted', DECLINED: 'declined', TENTATIVE: 'tentative' };

/** Réponse lue dans un texte iCalendar `METHOD:REPLY` d'un seul événement et d'un seul invité ; `null` sinon. */
export function readInvitationReply(ics: string): InvitationReply | null {
  const lines = ics.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  if (!lines.some((l) => /^METHOD:REPLY\s*$/i.test(l))) return null;
  const starts = lines.flatMap((l, i) => (/^BEGIN:VEVENT\s*$/i.test(l) ? [i] : []));
  if (starts.length !== 1) return null;
  const end = lines.findIndex((l, i) => i > starts[0]! && /^END:VEVENT\s*$/i.test(l));
  const event = lines.slice(starts[0]! + 1, end < 0 ? undefined : end);
  const value = (name: string) => event.find((l) => new RegExp(`^${name}(;[^:]*)?:`, 'i').test(l))?.replace(/^[^:]*:/, '').trim() ?? '';
  const attendees = event.filter((l) => /^ATTENDEE[;:]/i.test(l));
  if (attendees.length !== 1) return null;
  const who = /:\s*mailto:([^\s;]+)\s*$/i.exec(attendees[0]!)?.[1];
  const choice = /;PARTSTAT="?([A-Z-]+)"?/i.exec(attendees[0]!)?.[1]?.toUpperCase() ?? '';
  const status = PARTSTAT[choice];
  const uid = value('UID');
  if (!who || !status || !uid) return null;
  const at = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(value('DTSTAMP'));
  const time = at ? Date.parse(`${at[1]}-${at[2]}-${at[3]}T${at[4]}:${at[5]}:${at[6]}Z`) : NaN;
  const sequence = Number(value('SEQUENCE') || '0');
  return { uid, sequence: Number.isInteger(sequence) && sequence >= 0 ? sequence : 0, attendee: who, status, stamp: Number.isNaN(time) ? null : new Date(time).toISOString() };
}

export interface ReplyMail {
  /** Adresse de l'expéditeur du courriel. */
  from: string;
  ics: string;
}

export interface GuestReply {
  address: string;
  /** `none` : aucune réponse trouvée. */
  status: ReplyStatus | 'none';
  at: string | null;
  /** Réponse à une version de l'invitation plus ancienne que la dernière envoyée. */
  outdated: boolean;
  /** Le courriel vient d'une autre adresse que celle de l'invité : à vérifier. */
  otherSender: boolean;
}

/** Dernière réponse de chaque invité ; celle d'une personne qui n'est pas invitée est ignorée. */
export function guestReplies(p: { uid: string; sequence: number; invited: readonly string[]; mails: readonly ReplyMail[] }): GuestReply[] {
  const best = new Map<string, { reply: InvitationReply; from: string }>();
  for (const m of p.mails) {
    const reply = readInvitationReply(m.ics);
    if (!reply || reply.uid !== p.uid) continue;
    const key = same(reply.attendee);
    const before = best.get(key)?.reply;
    // Révision la plus grande, puis réponse la plus récente ; à égalité, la dernière lue (ordre de la boîte).
    if (before && (before.sequence > reply.sequence || (before.sequence === reply.sequence && (before.stamp ?? '') > (reply.stamp ?? '')))) continue;
    best.set(key, { reply, from: m.from });
  }
  return p.invited.map((address) => {
    const b = best.get(same(address));
    if (!b) return { address, status: 'none', at: null, outdated: false, otherSender: false };
    return { address, status: b.reply.status, at: b.reply.stamp, outdated: b.reply.sequence < p.sequence, otherSender: same(b.from) !== same(address) };
  });
}
