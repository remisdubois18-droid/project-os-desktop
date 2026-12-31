/**
 * Libellés et logique pure de l'écran « Mes jours de travail » (CAL-c, D-136 Q2 et Q6, D-150) : aucun motif d'absence (jamais demandé),
 * demi-journées, rythme d'une ou de deux semaines ancré sur un lundi, rythme daté (le passé garde l'ancien). Aucune lecture de l'horloge.
 */
import { formatDate } from '../../components/dates';
import type { WorkcalPart, WorkcalPerson, WorkcalRhythm, WorkcalRhythmPeriod, WorkcalSpan } from '../../../core/contracts/api/workcal';
import { dayNumber, isIsoDate } from '../../../core/domain/dates';
import { mergePeriods, mergeSpans } from '../../../core/domain/workcal-merge';

export const MY_DAYS_TITLE = 'Mes jours de travail';
export const MY_DAYS_SECTION = 'workdays';

export const MY_DAYS_LEAD = 'Notez ici les jours où vous ne travaillez pas, les jours travaillés exceptionnels et votre rythme de semaine. Aucun motif n’est demandé.';
export const ONLY_RECORDED_NOTE =
  'Ces jours comptent pour ce dont vous êtes responsable : règles et boutons d’échéance, rappels, messages, planning, répétitions « tous les N jours de travail ». Ils comptent aussi pour votre charge, la revue de vos risques, le préavis de vos marchés et vos jalons à surveiller. Les autres répétitions restent en jours du calendrier : tous les N jours, semaines, mois ou années, jours de la semaine choisis, rang dans le mois.';
export const SAVED_MESSAGE = 'Jours enregistrés.';
export const PICK_LABEL = 'Personne';
export const OTHER_PERSON = 'Une autre personne…';
export const OTHER_NAME_LABEL = 'Nom de la personne';
export const WITHDRAWN_TITLE = 'Jours retirés';
export const WITHDRAWN_NOTE = 'Un jour retiré est gardé, marqué « retiré » ; il se rétablit d’un geste. Pour rétablir un rythme, saisissez-le de nouveau à la même date.';

export const PART_LABELS: Record<WorkcalPart, string> = { day: 'Journée entière', am: 'Matin', pm: 'Après-midi' };
export const WEEKDAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'] as const;

const PART_SUFFIX: Record<WorkcalPart, string> = { day: '', am: ' (matin)', pm: ' (après-midi)' };
export function spanText(s: WorkcalSpan): string {
  return `${s.from === s.to ? `le ${formatDate(s.from)}` : `du ${formatDate(s.from)} au ${formatDate(s.to)}`}${PART_SUFFIX[s.part]}`;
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

/** Les jours viennent d'être changés ailleurs pendant une saisie : l'état reçu, et par-dessus ce que la personne a ajouté, changé ou retiré (D-1480). */
export function rebaseDraft(draft: PersonDraft, was: WorkcalPerson | null | undefined, now: WorkcalPerson | null | undefined): PersonDraft {
  const next = draftOf(now);
  if (!draftDirty(draft, was)) return next;
  const base = draftOf(was);
  const merged: PersonDraft = { rhythms: mergePeriods(base.rhythms, draft.rhythms, next.rhythms), off: mergeSpans(base.off, draft.off, next.off), worked: mergeSpans(base.worked, draft.worked, next.worked) };
  const rows = (d: PersonDraft): string => JSON.stringify([d.rhythms, d.off, d.worked].map((list) => list.map((x) => JSON.stringify(x)).sort()));
  return rows(merged) === rows(next) ? next : merged;
}
/** Dit au-dessus du bouton, le temps de cette saisie. */
export const JOINED_NOTE = 'Ces jours viennent d’être changés ailleurs. La liste est à jour, et votre saisie y est gardée.';

/** Phrase de refus avant tout appel (le serveur juge de nouveau) ; `null` : rien à dire. */
export function draftProblem(d: PersonDraft): string | null {
  for (const [what, list] of [['non travaillés', d.off], ['travaillés', d.worked]] as const) {
    for (const s of list) {
      if (s.from === '' && s.to === '') continue;
      if (!isIsoDate(s.from)) return `Un jour ${what} n’a pas de date de début.`;
      const to = s.to === '' ? s.from : s.to;
      if (!isIsoDate(to)) return `Un jour ${what} a une date de fin impossible.`;
      if (dayNumber(to) < dayNumber(s.from)) return `Un jour ${what} finit avant de commencer (${formatDate(s.from)}).`;
    }
  }
  const seen = new Set<string>();
  for (const [i, r] of d.rhythms.entries()) {
    if (r.from === '') return `Le rythme ${i + 1} n’a pas de date « À partir du » : indiquez-la, ou retirez ce rythme.`;
    if (!isIsoDate(r.from)) return 'Un rythme a une date de début impossible.';
    if (seen.has(r.from)) return `Deux rythmes commencent le même jour (${formatDate(r.from)}).`;
    seen.add(r.from);
    if (r.sameAsTeam) continue;
    const weeks = r.two ? r.weeks : [r.weeks[0]];
    if (weeks.some((w) => w.every((k) => k === 'off'))) return `Le rythme du ${formatDate(r.from)} ne compte aucun jour de travail.`;
    if (r.two) {
      if (!isIsoDate(r.anchor)) return `Le rythme de deux semaines du ${formatDate(r.from)} demande le lundi de sa première semaine.`;
      if ((dayNumber(r.anchor) + 3) % 7 !== 0) return `Le rythme de deux semaines du ${formatDate(r.from)} commence un lundi.`;
    }
  }
  return null;
}

/** Ligne de la liste des jours retirés. */
export const withdrawnText = (w: { kind: string; from: string; to: string; part: WorkcalPart }): string =>
  w.kind === 'rhythm' ? `Rythme à partir du ${formatDate(w.from)}` : `${w.kind === 'off' ? 'Jour non travaillé' : 'Jour travaillé'} ${spanText(w)}`;

/** Ligne « par nom » dont le nom est aussi celui d'une ligne à identifiant : celle-ci l'emporte dans le calcul. */
export const BEFORE_ACCOUNT_NOTE = 'Une autre ligne de la liste porte ce nom : ces jours-ci ne sont pas comptés.';
/** « Moi » est la fiche : des jours notés sous le nom du profil ou un ancien nom y restent, et ne comptent pas partout pour elle. */
export const otherNamesNote = (names: readonly string[]): string => `Des jours sont notés sous ${names.map((n) => `« ${n} »`).join(', ')} et y restent. Pour qu’ils comptent partout pour vous, notez-les aussi ici. Pour les relire, choisissez ce nom dans « ${PICK_LABEL} ».`;
/** Dans une équipe, une personne qui n'est pas administratrice lit les jours des autres sans les changer (D-1482). */
export const othersDaysNote = (admins: readonly string[]): string => {
  const who = admins.length === 0 ? 'un administrateur de l’équipe' : `${admins.slice(0, 3).join(', ')}${admins.length > 3 ? ' ou un autre administrateur' : ''}`;
  return `Chacun note ses propres jours. Pour changer ceux-ci, demandez à la personne, ou à ${who}.`;
};
/** Une ligne vide ferait oublier dans la charge les jours notés sous un ancien nom : on ne la crée pas. */
export const NOTHING_TO_SAVE = 'Il n’y a encore rien à enregistrer : notez d’abord un jour ou un rythme.';
/** « Une autre personne » dont le nom est déjà une ligne : l'enregistrer écraserait ses jours (valeurs absolues). */
export const ALREADY_THERE_PROBLEM = 'Cette personne existe déjà : choisissez-la dans la liste pour modifier ses jours.';
export const ACCOUNT_NAME_PROBLEM = 'Ce nom est déjà dans la liste : choisissez cette personne dans la liste pour saisir ses jours.';
