/**
 * Libellés et logique pure de l'écran « Mes jours de travail » (CAL-c, D-136 Q2 et Q6, D-150) : aucun motif d'absence (jamais demandé),
 * demi-journées, rythme d'une ou de deux semaines ancré sur un lundi, rythme daté (le passé garde l'ancien). Aucune lecture de l'horloge.
 */
import type { WorkcalPart, WorkcalPerson, WorkcalRhythm, WorkcalRhythmPeriod, WorkcalSpan } from '../../../core/contracts/api/workcal';
import { dayNumber, isIsoDate } from '../../../core/domain/dates';

export const MY_DAYS_TITLE = 'Mes jours de travail';
export const MY_DAYS_SECTION = 'workdays';

export const MY_DAYS_LEAD = 'Notez ici les jours où vous ne travaillez pas, les jours travaillés exceptionnels et votre rythme de semaine. Aucun motif n’est demandé.';
export const ONLY_RECORDED_NOTE =
  'Pour l’instant, seules les règles d’échéance du tableau comptent ces jours, avec les rappels du projet, les rappels du tableau, les messages, les boutons d’échéance et les répétitions « tous les N jours de travail » (pour les cartes et les éléments dont vous êtes le responsable), la charge (dont vous êtes la ressource) et le planning (les barres dont vous êtes le responsable) : les autres alertes ne les utilisent pas, et les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois » restent comptées en jours du calendrier.';
export const COPY_NOTE =
  'Ces dates sont copiées sur les ordinateurs de toute l’équipe, pour que les alertes partent le même jour partout. Elles ne s’affichent que pour la personne, pour l’Administrateur, pour les comptes qui lisent tout l’espace et, au planning, pour les comptes qui lisent le projet : les jours non travaillés d’une personne sont montrés sur la barre de tout élément dont elle est nommée responsable, pendant la période de cet élément. Un compte qui écrit un élément peut y nommer une personne, avec les dates de son choix. Le Journal dit qui a changé les jours de qui, sans les dates.';
export const NO_ACCOUNT_NOTE = 'Cette personne n’a pas de compte : seul l’Administrateur écrit ses jours.';
export const SAVED_MESSAGE = 'Jours enregistrés.';
export const PICK_LABEL = 'Personne';
export const OTHER_PERSON = 'Une autre personne sans compte…';
export const OTHER_NAME_LABEL = 'Nom de la personne sans compte';
export const WITHDRAWN_TITLE = 'Jours retirés';
export const WITHDRAWN_NOTE = 'Un jour retiré est gardé, marqué « retiré » ; il se rétablit d’un geste. Pour rétablir un rythme, saisissez-le de nouveau à la même date.';
export const NOTHING_WITHDRAWN = 'Aucun jour retiré.';

export const PART_LABELS: Record<WorkcalPart, string> = { day: 'Journée entière', am: 'Matin', pm: 'Après-midi' };
export const WEEKDAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'] as const;
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'] as const;

/** « 10 mars 2031 » (date civile, sans fuseau). */
export function frDate(iso: string): string {
  if (!isIsoDate(iso)) return iso;
  const [y, m, d] = iso.split('-');
  return `${Number(d)}${d === '01' ? 'er' : ''} ${MONTHS[Number(m) - 1]!} ${y}`;
}

const PART_SUFFIX: Record<WorkcalPart, string> = { day: '', am: ' (matin)', pm: ' (après-midi)' };
export function spanText(s: WorkcalSpan): string {
  return `${s.from === s.to ? `le ${frDate(s.from)}` : `du ${frDate(s.from)} au ${frDate(s.to)}`}${PART_SUFFIX[s.part]}`;
}

/** Jour de la semaine d'une semaine du rythme : travaillé en journée, le matin, l'après-midi, ou pas du tout. */
export type DayKind = 'off' | 'day' | 'am' | 'pm';
export const DAY_KIND_LABELS: Record<DayKind, string> = { off: 'Ne travaille pas', day: 'Journée entière', am: 'Matin seulement', pm: 'Après-midi seulement' };

export interface SpanDraft {
  from: string;
  to: string;
  part: WorkcalPart;
}
export interface RhythmDraft {
  from: string;
  /** « Comme l'équipe » : aucun rythme propre à partir de cette date. */
  sameAsTeam: boolean;
  two: boolean;
  /** Lundi d'ancrage (deux semaines). */
  anchor: string;
  weeks: [DayKind[], DayKind[]];
}
export interface PersonDraft {
  rhythms: RhythmDraft[];
  off: SpanDraft[];
  worked: SpanDraft[];
}

const MON_FRI: DayKind[] = ['day', 'day', 'day', 'day', 'day', 'off', 'off'];
export const emptyRhythm = (from = ''): RhythmDraft => ({ from, sameAsTeam: false, two: false, anchor: '', weeks: [[...MON_FRI], [...MON_FRI]] });
export const emptySpan = (): SpanDraft => ({ from: '', to: '', part: 'day' });
export const emptyDraft = (): PersonDraft => ({ rhythms: [], off: [], worked: [] });

const weekOf = (w: WorkcalRhythm['weeks'][number] | undefined): DayKind[] => {
  const out: DayKind[] = ['off', 'off', 'off', 'off', 'off', 'off', 'off'];
  for (const d of w ?? []) out[d.day - 1] = d.part;
  return out;
};

/** Brouillon d'une personne telle que le serveur la rend (modifiable sans toucher à l'état lu). */
export function draftOf(person: WorkcalPerson | null | undefined): PersonDraft {
  if (!person) return emptyDraft();
  return {
    rhythms: person.rhythms.map((p) => {
      const r = p.rhythm;
      return r === null
        ? { ...emptyRhythm(p.from), sameAsTeam: true }
        : { from: p.from, sameAsTeam: false, two: r.weeks.length === 2, anchor: r.anchor ?? '', weeks: [weekOf(r.weeks[0]), weekOf(r.weeks[1] ?? r.weeks[0])] as [DayKind[], DayKind[]] };
    }),
    off: person.off.map((s) => ({ ...s })),
    worked: person.worked.map((s) => ({ ...s })),
  };
}

const toWeek = (kinds: DayKind[]): WorkcalRhythm['weeks'][number] => kinds.flatMap((k, i) => (k === 'off' ? [] : [{ day: i + 1, part: k }]));

export function rhythmOf(r: RhythmDraft): WorkcalRhythmPeriod {
  return { from: r.from, rhythm: r.sameAsTeam ? null : { weeks: r.two ? [toWeek(r.weeks[0]), toWeek(r.weeks[1])] : [toWeek(r.weeks[0])], anchor: r.two ? r.anchor : null } };
}

/** Ce que `workcal.setPerson` reçoit (valeurs absolues) : les lignes vides sont ignorées. */
export function paramsOfDraft(d: PersonDraft): { rhythms: WorkcalRhythmPeriod[]; off: WorkcalSpan[]; worked: WorkcalSpan[] } {
  const spans = (list: SpanDraft[]): WorkcalSpan[] => list.filter((s) => s.from !== '' || s.to !== '').map((s) => ({ from: s.from, to: s.to === '' ? s.from : s.to, part: s.part }));
  return { rhythms: d.rhythms.filter((r) => r.from !== '').map(rhythmOf), off: spans(d.off), worked: spans(d.worked) };
}

/** Le brouillon diffère-t-il de ce que le serveur rend de la personne ? (garde de sortie UI-02 : rien à perdre si faux.) */
export function draftDirty(draft: PersonDraft, person: WorkcalPerson | null | undefined): boolean {
  return JSON.stringify(draft) !== JSON.stringify(draftOf(person));
}

/** Phrase de refus avant tout appel (le serveur juge de nouveau) ; `null` : rien à dire. */
export function draftProblem(d: PersonDraft): string | null {
  for (const [what, list] of [['non travaillés', d.off], ['travaillés', d.worked]] as const) {
    for (const s of list) {
      if (s.from === '' && s.to === '') continue;
      if (!isIsoDate(s.from)) return `Un jour ${what} n’a pas de date de début.`;
      const to = s.to === '' ? s.from : s.to;
      if (!isIsoDate(to)) return `Un jour ${what} a une date de fin impossible.`;
      if (dayNumber(to) < dayNumber(s.from)) return `Un jour ${what} finit avant de commencer (${frDate(s.from)}).`;
    }
  }
  const seen = new Set<string>();
  for (const [i, r] of d.rhythms.entries()) {
    if (r.from === '') return `Le rythme ${i + 1} n’a pas de date « À partir du » : indiquez-la, ou retirez ce rythme.`;
    if (!isIsoDate(r.from)) return 'Un rythme a une date de début impossible.';
    if (seen.has(r.from)) return `Deux rythmes commencent le même jour (${frDate(r.from)}).`;
    seen.add(r.from);
    if (r.sameAsTeam) continue;
    const weeks = r.two ? r.weeks : [r.weeks[0]];
    if (weeks.some((w) => w.every((k) => k === 'off'))) return `Le rythme du ${frDate(r.from)} ne compte aucun jour de travail.`;
    if (r.two) {
      if (!isIsoDate(r.anchor)) return `Le rythme de deux semaines du ${frDate(r.from)} demande le lundi de sa première semaine.`;
      if ((dayNumber(r.anchor) + 3) % 7 !== 0) return `Le rythme de deux semaines du ${frDate(r.from)} commence un lundi.`;
    }
  }
  return null;
}

/** Ligne de la liste des jours retirés. */
export const withdrawnText = (w: { kind: string; from: string; to: string; part: WorkcalPart }): string =>
  w.kind === 'rhythm' ? `Rythme à partir du ${frDate(w.from)}` : `${w.kind === 'off' ? 'Jour non travaillé' : 'Jour travaillé'} ${spanText(w)}`;

/** Résumé d'une personne pour la liste : « Paul — compte », « Prestataire — sans compte ». */
export const personOptionText = (p: { name: string; account: string | null }): string => (p.account === null ? `${p.name} (sans compte)` : p.name);

/** Ligne « par nom » dont le nom est celui d'un compte (D-156 (c)) : le compte l'emporte dans le calcul. */
export const BEFORE_ACCOUNT_NOTE = 'Ce nom est aussi celui d’un compte : ces jours sont des jours d’avant le compte, non comptés.';
/** « Une autre personne » dont le nom est déjà une ligne : l'enregistrer écraserait ses jours (valeurs absolues). */
export const ALREADY_THERE_PROBLEM = 'Cette personne existe déjà : choisissez-la dans la liste pour modifier ses jours.';
export const ACCOUNT_NAME_PROBLEM = 'Ce nom est celui d’un compte : choisissez ce compte dans la liste pour saisir ses jours.';
