/**
 * Invités d'un événement (D-1112) : qui est invité, qui a répondu, combien de personnes sont attendues. Calcul pur. Les noms et les adresses
 * restent dans la fiche de chaque invité : ni titre, ni rappel, ni encart ne les porte.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { formatDateFr, isIsoDate } from '../domain/dates';
import { linkedIds } from '../domain/link-fields';
import { linesByAddress, splitAddress } from '../domain/mail-lines';
import { findWorkflow, stateCategory } from '../domain/method-model';
import { foldText } from '../domain/text';
import { NO_ROOM, type Moment } from './programme';
import type { GuestsPart } from './config';

export type GuestStatus = 'to_invite' | 'invited' | 'coming' | 'declined';
export const GUEST_STATUS_LABELS: Record<GuestStatus, string> = { to_invite: 'À inviter', invited: 'Réponse attendue', coming: 'Vient', declined: 'Ne vient pas' };

export interface GuestRow {
  id: string;
  ref: string;
  name: string;
  organisation: string | null;
  email: string | null;
  companions: number;
  /** Temps du programme où la personne est invitée ; vide : tout l'événement. */
  momentIds: string[];
  status: GuestStatus;
  invitedOn: string | null;
  present: boolean;
}
export interface GuestsOverview {
  guests: GuestRow[];
  counts: {
    guests: number;
    toInvite: number;
    waiting: number;
    coming: number;
    declined: number;
    /** Personnes attendues : celles qui viennent, avec leurs accompagnants. */
    expected: number;
    /** Personnes arrivées, accompagnants compris (D-1406). */
    arrived: number;
    /** À l'accueil, accompagnants compris : celles qui viennent, et celles qui sont arrivées sans l'avoir dit (D-1260). */
    atDoor: number;
  };
}

/** Attendue, ou déjà arrivée : la feuille d'accueil les porte toutes. */
export const isAtDoor = (g: GuestRow): boolean => g.status === 'coming' || g.present;

/** À l'accueil, ce que la personne avait répondu ; `null` : elle avait dit oui. */
export const DOOR_NOTES: Record<GuestStatus, string | null> = { to_invite: 'Invitation pas encore envoyée', invited: 'N’avait pas répondu', coming: null, declined: 'Avait dit ne pas venir' };

const textOf = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim() : null);

export function guestsOverview(def: MethodDefinition, config: GuestsPart, items: readonly Item[]): GuestsOverview {
  const guests = items
    .filter((i) => i.typeKey === config.typeKey && !i.deletedAt && i.copy !== true)
    .map((i): GuestRow => {
      const at = (key: string | undefined) => (key ? i.fields[key] : null);
      const category = stateCategory(def, i.typeKey, i.state);
      const companions = at(config.companionsField);
      const invitedOn = at(config.invitedOnField);
      return {
        id: i.id,
        ref: i.ref,
        name: textOf(at(config.nameField)) ?? `Sans nom (${i.ref})`,
        organisation: textOf(at(config.organisationField)),
        email: textOf(at(config.emailField)),
        companions: typeof companions === 'number' && companions > 0 ? Math.floor(companions) : 0,
        momentIds: linkedIds(at(config.momentsField)),
        status: category === 'done' ? 'coming' : category === 'cancelled' ? 'declined' : i.state === config.invitedState ? 'invited' : 'to_invite',
        invitedOn: isIsoDate(invitedOn) ? invitedOn : null,
        present: at(config.presentField) === true,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'fr') || a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
  const n = (s: GuestStatus) => guests.filter((g) => g.status === s).length;
  // Arrivée sans avoir répondu : il n'y a plus rien à lui demander.
  const open = (s: GuestStatus) => guests.filter((g) => g.status === s && !g.present).length;
  const persons = (which: (g: GuestRow) => boolean) => guests.filter(which).reduce((sum, g) => sum + 1 + g.companions, 0);
  return {
    guests,
    counts: {
      guests: guests.length,
      toInvite: open('to_invite'),
      waiting: open('invited'),
      coming: n('coming'),
      declined: n('declined'),
      expected: persons((g) => g.status === 'coming'),
      arrived: persons((g) => g.present),
      atDoor: persons(isAtDoor),
    },
  };
}

/** Personnes attendues à un temps du programme : invitées à celui-là, ou à tout. */
export const expectedAt = (o: GuestsOverview, momentId: string): number => o.guests.filter((g) => g.status === 'coming' && (g.momentIds.length === 0 || g.momentIds.includes(momentId))).reduce((sum, g) => sum + 1 + g.companions, 0);

export function guestFigures(o: GuestsOverview): { key: string; label: string; value: string | number; tone?: 'warning' | 'danger' }[] {
  const c = o.counts;
  return [
    { key: 'expected', label: 'Personnes attendues', value: c.expected },
    { key: 'coming', label: 'Réponses « vient »', value: `${c.coming} sur ${c.guests}` },
    { key: 'waiting', label: 'Réponses attendues', value: c.waiting, ...(c.waiting > 0 ? { tone: 'warning' as const } : {}) },
    { key: 'to-invite', label: 'À inviter', value: c.toInvite, ...(c.toInvite > 0 ? { tone: 'warning' as const } : {}) },
    ...(c.arrived > 0 ? [{ key: 'arrived', label: 'Personnes arrivées', value: c.arrived }] : []),
  ];
}

/* ------------------------------------------------------------------ Ajouter des invités */

export interface GuestLine {
  name: string;
  organisation: string | null;
  email: string | null;
}
export const GUESTS_PASTE_MAX = 300;

/** Une personne par ligne : « Nom ; organisation ; courriel », dans un tableau collé ou à la main. L'adresse se reconnaît partout ; sans nom, la ligne est rendue à part. */
export function readGuestLines(text: string): { lines: GuestLine[]; unnamed: string[] } {
  const lines: GuestLine[] = [];
  const unnamed: string[] = [];
  for (const [n, raw] of linesByAddress(text).entries()) {
    let email: string | null = null;
    const parts = raw.split(/[;\t]/).flatMap((part) => {
      const read = splitAddress(part.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, ''));
      email ??= read.email;
      const said = read.text.replace(/\s+/g, ' ').trim();
      return said ? [said] : [];
    });
    // Ligne de titres d'un tableau copié.
    if (n === 0 && !email && /^(?:nom|noms|personne|invite)(?: et prenom)?$/.test(foldText(parts[0] ?? ''))) continue;
    // Première case vide : le reste n'est pas un nom.
    if (parts.length === 0 || /^[ ]*[;\t]/.test(raw)) unnamed.push(raw.replace(/\s+/g, ' ').trim());
    else lines.push({ name: parts[0]!.slice(0, 200), organisation: parts[1]?.slice(0, 200) ?? null, email });
  }
  return { lines, unnamed };
}

const same = (a: { name: string; organisation: string | null }) => `${foldText(a.name)}|${foldText(a.organisation ?? '')}`;

/** Les lignes à créer : une personne déjà dans la liste n'y entre pas deux fois. Même nom et même organisation, mais deux adresses : deux homonymes. */
export function planGuests(o: GuestsOverview, lines: readonly GuestLine[]): { create: GuestLine[]; known: GuestLine[] } {
  const plan = { create: [] as GuestLine[], known: [] as GuestLine[] };
  const there: { name: string; organisation: string | null; email: string | null }[] = [...o.guests];
  for (const l of lines) {
    const mail = l.email?.toLowerCase() ?? null;
    // Une même adresse pour deux noms différents : un secrétariat, deux invités.
    const known = there.some((g) => {
      const other = g.email?.toLowerCase() ?? null;
      return mail !== null && other !== null ? mail === other && foldText(g.name) === foldText(l.name) : same(g) === same(l);
    });
    (known ? plan.known : plan.create).push(l);
    there.push(l);
  }
  return plan;
}

/** Titre d'un invité : jamais son nom, qui change ou s'efface dans son champ. */
export const GUEST_TITLE = 'Invitation';

export function guestFields(def: MethodDefinition, config: GuestsPart, line: GuestLine, momentIds: readonly string[]): Record<string, unknown> {
  const many = def.objectTypes.find((t) => t.key === config.typeKey)?.fields.find((f) => f.key === config.momentsField)?.type === 'references';
  return {
    [config.nameField]: line.name,
    ...(config.organisationField && line.organisation ? { [config.organisationField]: line.organisation } : {}),
    ...(config.emailField && line.email ? { [config.emailField]: line.email } : {}),
    ...(config.momentsField && momentIds.length > 0 ? { [config.momentsField]: many ? [...momentIds] : momentIds[0] } : {}),
  };
}

/** Statut « ne vient pas » de la méthode. */
export const declinedStateOf = (def: MethodDefinition, config: GuestsPart): string | null => findWorkflow(def, config.typeKey)?.states.find((s) => s.category === 'cancelled')?.key ?? null;

/* ------------------------------------------------------------------ Inviter */

/** Invités d'un temps du programme, ou de tout : ceux qui ont dit non ne sont plus dérangés. */
export const toInvite = (o: GuestsOverview, momentId: string | null): GuestRow[] => o.guests.filter((g) => g.status !== 'declined' && (momentId === null || g.momentIds.length === 0 || g.momentIds.includes(momentId)));

const momentLine = (m: Moment, withTitle: boolean): string => {
  const when = [m.date && `le ${formatDateFr(m.date)}`, m.hours].filter(Boolean).join(', ');
  return `${withTitle ? `- ${m.title}${when ? ` : ${when}` : ''}` : `Quand : ${when}`}${withTitle && m.room && m.room !== NO_ROOM ? ` (${m.room})` : ''}`;
};

/** Texte proposé, le même pour tous. Un temps pas encore confirmé n'est pas annoncé, sauf si aucun ne l'est. */
export function invitationDraft(eventName: string, moment: Moment | null, moments: readonly Moment[]): { subject: string; body: string } {
  const what = moment?.title ?? eventName;
  const sure = moments.filter((m) => !m.draft);
  const shown = (sure.length > 0 ? sure : moments).slice(0, 40);
  const facts = moment ? [...(moment.date || moment.hours ? [momentLine(moment, false)] : []), ...(moment.room ? [`Où : ${moment.room}`] : [])] : shown.length > 0 ? ['Au programme :', ...shown.map((m) => momentLine(m, true))] : [];
  return {
    subject: `Invitation : ${what}`.slice(0, 200),
    body: [`Bonjour,`, `Nous serions heureux de vous accueillir : ${what}.`, ...(facts.length > 0 ? [facts.join('\n')] : []), 'Merci de nous répondre pour dire si vous viendrez, et avec combien de personnes.'].join('\n\n'),
  };
}

/** Ce qui s'écrit sur la fiche une fois l'invitation partie. */
export function invitedFields(config: GuestsPart, today: string, email: string): Record<string, string> {
  return { ...(config.emailField ? { [config.emailField]: email } : {}), ...(config.invitedOnField ? { [config.invitedOnField]: today } : {}) };
}
