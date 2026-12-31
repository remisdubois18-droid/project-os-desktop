/**
 * Service des jours de travail (CAL-b, D-136 Q8, D-64, D-142). Une écriture : transaction, **valeurs absolues**, une ligne au Journal
 * **avec les dates** (rien de personnel : les jours de l'équipe), retrait marqué et restaurable, jamais une suppression. Les identifiants de
 * ligne sont **déterministes** (tirés de la date) : mêmes lignes sur tous les postes et au rejeu, sans identifiant à imposer ; ressaisir une
 * date retirée rétablit la même ligne. Les lectures passent par `read.ts`.
 *
 * Droit : V1 sans équipe (D-313), la seule personne du poste lit et écrit tout. Rien d'écrit si une valeur est refusée.
 */
import { formatDateFr } from '../../../core/domain/dates';
import { PosError } from '../../../core/contracts/errors';
import type { WorkcalInTeam, WorkcalPart, WorkcalProjectDays, WorkcalRhythm, WorkcalRhythmPeriod, WorkcalSelf, WorkcalSpan, WorkcalState } from '../../../core/contracts/api/workcal';
import { DAYS_TABLES, daysNews, lastDaysChanges, WORKDAYS_RIGHT_SERVICE, type WorkdaysRightOf } from '../../../core/domain/workcal-news';
import { frenchHolidays } from '../../../core/domain/public-holidays';
import { canonicalProjectDays, followsTeam, NO_PROJECT_DAYS, projectDayLines } from '../../../core/domain/workcal-project';
import { mergePersonDays, mergeProjectDays, mergeTeamDays, type PersonDays, type TeamDays } from '../../../core/domain/workcal-merge';
import { canonicalSpans, normalizeName, normalizeRhythm, sameName } from '../../../core/domain/workcal-resolve';
import { createWorkCalendar } from '../../../core/domain/workdays';
import { PART_TEXT, rhythmSummary } from '../../../core/journal/rhythm-text';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, personResolver, selfEntryOf, type PeopleDirectory, type PeopleDirectorySource } from '../../../core/people';
import type { Db } from '../../db/sqlite';
import type { WorkspaceSession } from '../../workspace/session';
import { parseRhythm, projectDaysOf, readPeople, readPersonRows, readTeamRows, readWorkcal, TEAM_ID, type PeopleView, type TeamDayRow, type TeamRhythmRow } from './read';
import { workdaysPersonId as nameKey } from '../../util/workdays-id';
import { TeamNews } from '../../workspace/team-news';

export interface SetTeamInput {
  /** Rythme de base (CAL-k : celui d'avant la première date). */
  rhythm: WorkcalRhythm | null;
  /** Rythmes datés (CAL-k) : absent, la liste ne change pas ; présent, elle est remplacée (valeurs absolues, retrait gardé). */
  rhythms?: WorkcalRhythmPeriod[];
  closed: WorkcalSpan[];
  worked: WorkcalSpan[];
  alsaceMoselle: boolean;
  holidaysOff: { year: number; key: string }[];
  /** Ce que la page avait lu (D-1480) : seul ce que la personne en a changé s'applique. */
  seen?: TeamDays | undefined;
}

interface Wanted {
  id: string;
  kind: 'closed' | 'worked' | 'holiday_off';
  from: string;
  to: string;
  part: WorkcalPart;
  key: string;
}

const spanText = (s: { from: string; to: string; part: WorkcalPart }): string => `${s.from === s.to ? s.from : `du ${s.from} au ${s.to}`}${PART_TEXT[s.part]}`;
const rowText = (r: Wanted | TeamDayRow, from = 'from' in r ? r.from : (r as TeamDayRow).from_day, to = 'to' in r ? r.to : (r as TeamDayRow).to_day): string => (r.kind === 'holiday_off' ? `${r.key} ${from.slice(0, 4)}` : spanText({ from, to, part: r.part }));
const idOf = (kind: string, from: string, to: string, part: string, key: string): string => `${kind}:${from}:${to}:${part}:${key}`;
const SUMMARY_MAX_ITEMS = 20;

/** Entrée de `workcal.setPerson` (déjà jugée par le contrat : formes et bornes de liste). */
export interface SetPersonInput {
  account: string | null;
  name: string | null;
  rhythms: WorkcalRhythmPeriod[];
  off: WorkcalSpan[];
  worked: WorkcalSpan[];
  /** Ce que la page avait lu (D-1480) : seul ce que la personne en a changé s'applique. */
  seen?: PersonDays | undefined;
}

/** Dernier lot de chaque ordinateur dont les changements de jours ont été vus ici (D-1482). */
export const DAYS_SEEN_META = 'jours_vus';

export class WorkcalService {
  readonly news: TeamNews;
  constructor(private readonly s: WorkspaceSession) {
    this.news = new TeamNews(s, DAYS_SEEN_META);
  }

  /**
   * Qui appelle, et ce qu'il lit des jours des personnes (D-136 Q2). V1 sans équipe (D-313) : la seule personne du poste lit et écrit tout.
   */
  private view(): PeopleView {
    return { seeAll: true, self: this.self() };
  }

  private directory(): PeopleDirectory {
    return this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory();
  }

  /** « Moi » est la fiche de la liste des personnes (`selfEntryOf`), comme dans les temps passés : c'est son nom que portent les éléments. */
  private self(): WorkcalSelf {
    const profile = this.s.actor.name;
    const { people } = this.directory();
    const entry = selfEntryOf(people, profile);
    if (!entry) return { name: profile };
    // Un nom porté par une fiche (la sienne ou celle de quelqu'un d'autre) n'est pas une autre écriture de « moi ».
    const otherNames = [...new Set([...entry.aliases, profile].map(normalizeName))].filter((n) => n !== '' && !people.some((p) => sameName(p.name, n)));
    return { name: entry.name, ...(otherNames.length > 0 ? { otherNames } : {}) };
  }

  get(): WorkcalState {
    return readWorkcal(this.s.db, this.view());
  }

  /** Jours de toutes les personnes et dates retirées : le catalogue réserve cette lecture à qui lit tout l'espace. */
  people(): Pick<WorkcalState, 'people' | 'withdrawn'> {
    return readPeople(this.s.db);
  }

  /** Ce que l'équipe sait des jours des personnes : lu dans les envois signés, jamais dans un nom écrit sur la ligne (D-1482). */
  inTeam(): WorkcalInTeam {
    const right = this.s.service<WorkdaysRightOf>(WORKDAYS_RIGHT_SERVICE, () => () => null)();
    if (!right) return { news: [], to: '', last: [], mayWriteOthers: true, admins: [] };
    const writes = this.news.history.writes(DAYS_TABLES);
    const self = this.self();
    const mine = new Set([self.name, ...(self.otherNames ?? [])].map(nameKey));
    const { names } = readPersonRows(this.s.db);
    const last = [...lastDaysChanges(writes)].flatMap(([id, change]) => (names.has(id) ? [{ name: names.get(id)!, ...change }] : []));
    return { news: daysNews(writes, mine, this.news.seen()), to: this.news.mark(), last, ...right };
  }

  /** Jours de l'équipe : l'état complet voulu (valeurs absolues). Administrateur seul (Q8). */
  setTeam(asked: SetTeamInput): WorkcalState {
    const input = this.withTeamNow(asked);
    const wanted = this.validate(input);
    const periods = input.rhythms === undefined ? null : this.validateTeamPeriods(input.rhythms);
    const rhythm = normalizeRhythm(input.rhythm);
    const rhythmText = rhythm === null ? null : JSON.stringify(rhythm);
    return this.s.tx(() => {
      const db = this.s.db;
      const { team, days, rhythms: rhythmRows } = readTeamRows(db);
      const now = this.s.now();
      const who = this.s.actor.name;
      const byId = new Map(days.map((d) => [d.id, d]));
      const wantedIds = new Set(wanted.map((w) => w.id));
      const added: Wanted[] = [];
      const restored: Wanted[] = [];
      const removed: TeamDayRow[] = [];
      for (const w of wanted) {
        const row = byId.get(w.id);
        if (!row) added.push(w);
        else if (row.removed_at !== null) restored.push(w);
      }
      for (const row of days) if (row.removed_at === null && !wantedIds.has(row.id)) removed.push(row);
      // Rythmes datés (CAL-k) : seulement si la liste est envoyée ; absente, rien n'est lu ni touché.
      const rhById = new Map(rhythmRows.map((r) => [r.id, r]));
      const rhWanted = periods ?? [];
      const rhWantedIds = new Set(rhWanted.map((r) => r.id));
      const rhAdded = periods === null ? [] : rhWanted.filter((r) => !rhById.has(r.id));
      const rhRestored = periods === null ? [] : rhWanted.filter((r) => rhById.get(r.id)?.removed_at != null);
      const rhChanged = periods === null ? [] : rhWanted.filter((r) => rhById.get(r.id)?.removed_at === null && rhById.get(r.id)!.rhythm !== r.text);
      const rhRemoved: TeamRhythmRow[] = periods === null ? [] : rhythmRows.filter((r) => r.removed_at === null && !rhWantedIds.has(r.id));
      const rhChangedCount = rhAdded.length + rhRestored.length + rhChanged.length + rhRemoved.length;
      const beforeRhythm = team?.rhythm ?? null;
      const beforeAlsace = team?.alsace_moselle === 1;
      const settingsChanged = !team || beforeRhythm !== rhythmText || beforeAlsace !== input.alsaceMoselle;
      if (!settingsChanged && added.length === 0 && restored.length === 0 && removed.length === 0 && rhChangedCount === 0) return this.get();

      if (!team) {
        db.run('INSERT INTO workcal_team (id, rhythm, alsace_moselle, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)', TEAM_ID, rhythmText, input.alsaceMoselle ? 1 : 0, now, who);
      } else if (settingsChanged) {
        db.run('UPDATE workcal_team SET rhythm = ?, alsace_moselle = ?, updated_at = ?, updated_by = ? WHERE id = ?', rhythmText, input.alsaceMoselle ? 1 : 0, now, who, TEAM_ID);
      }
      for (const w of added) {
        db.run(
          `INSERT INTO workcal_team_days (id, kind, from_day, to_day, part, key, removed_at, removed_by, updated_at, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
          w.id, w.kind, w.from, w.to, w.part, w.key, now, who,
        );
      }
      for (const w of restored) db.run('UPDATE workcal_team_days SET removed_at = NULL, removed_by = NULL, updated_at = ?, updated_by = ? WHERE id = ?', now, who, w.id);
      for (const r of removed) db.run('UPDATE workcal_team_days SET removed_at = ?, removed_by = ?, updated_at = ?, updated_by = ? WHERE id = ?', now, who, now, who, r.id);
      for (const r of rhAdded) db.run('INSERT INTO workcal_team_rhythms (id, from_day, rhythm, removed_at, removed_by, updated_at, updated_by) VALUES (?, ?, ?, NULL, NULL, ?, ?)', r.id, r.from, r.text, now, who);
      for (const r of [...rhRestored, ...rhChanged]) db.run('UPDATE workcal_team_rhythms SET rhythm = ?, removed_at = NULL, removed_by = NULL, updated_at = ?, updated_by = ? WHERE id = ?', r.text, now, who, r.id);
      for (const r of rhRemoved) db.run('UPDATE workcal_team_rhythms SET removed_at = ?, removed_by = ?, updated_at = ?, updated_by = ? WHERE id = ?', now, who, now, who, r.id);

      const changes: { field: string; before: unknown; after: unknown }[] = [];
      const rhythmWords = (t: string | null) => (t === null ? 'lundi à vendredi' : rhythmSummary(JSON.parse(t) as WorkcalRhythm));
      if (beforeRhythm !== rhythmText) changes.push({ field: 'rhythm', before: rhythmWords(beforeRhythm), after: rhythmWords(rhythmText) });
      if ((!team && input.alsaceMoselle) || (team && beforeAlsace !== input.alsaceMoselle)) changes.push({ field: 'alsaceMoselle', before: beforeAlsace, after: input.alsaceMoselle });
      for (const [kind, field] of [['closed', 'closed'], ['worked', 'worked'], ['holiday_off', 'holidaysOff']] as const) {
        const before = days.filter((d) => d.kind === kind && d.removed_at === null).map((d) => rowText(d));
        const after = wanted.filter((w) => w.kind === kind).map((w) => rowText(w));
        if (JSON.stringify(before) !== JSON.stringify(after)) changes.push({ field, before, after });
      }
      // Rythmes datés, avec leurs dates (Q8) : avant / après, rien de personnel.
      if (periods !== null && rhChangedCount > 0) {
        const textOf = (from: string, text: string | null): string => `à partir du ${from} : ${text === null ? 'lundi à vendredi' : rhythmSummary(JSON.parse(text) as WorkcalRhythm)}`;
        changes.push({
          field: 'rhythms',
          before: rhythmRows.filter((r) => r.removed_at === null).map((r) => textOf(r.from_day, r.rhythm)),
          after: rhWanted.map((r) => textOf(r.from, r.text)),
        });
      }
      const lines: string[] = [];
      const label = { closed: 'fermeture', worked: 'jour travaillé', holiday_off: 'férié retiré' } as const;
      for (const w of [...added, ...restored]) lines.push(`+ ${label[w.kind]} ${rowText(w)}`);
      for (const r of removed) lines.push(`− ${label[r.kind]} ${rowText(r)}`);
      const rhLine = (from: string, text: string | null): string => `rythme à partir du ${from} : ${text === null ? 'lundi à vendredi' : rhythmSummary(JSON.parse(text) as WorkcalRhythm)}`;
      for (const r of [...rhAdded, ...rhRestored, ...rhChanged]) lines.push(`+ ${rhLine(r.from, r.text)}`);
      for (const r of rhRemoved) lines.push(`− ${rhLine(r.from_day, r.rhythm)}`);
      if (!team || beforeRhythm !== rhythmText) lines.unshift(`rythme : ${rhythm === null ? 'lundi à vendredi' : rhythmSummary(rhythm)}`);
      if (changes.some((c) => c.field === 'alsaceMoselle')) lines.push(`Alsace-Moselle : ${input.alsaceMoselle ? 'oui' : 'non'}`);
      const shown = lines.slice(0, SUMMARY_MAX_ITEMS);
      const more = lines.length - shown.length;
      const summary = `Jours de l’équipe : ${shown.join(' ; ')}${more > 0 ? ` ; et ${more} autre${more > 1 ? 's' : ''} changement${more > 1 ? 's' : ''}` : ''}`;
      this.s.record({ projectId: null, entityKind: 'workcal_team', entityId: 'workcal_team', action: 'workcal.team_set', changes, data: { summary } });
      return this.get();
    });
  }

  /**
   * Jours d'une personne : l'état complet voulu (valeurs absolues). V1 sans équipe (D-313) : la seule personne du poste écrit tout, par un
   * nom, jamais par un compte (l'espace n'a pas de comptes). Rien d'écrit si une valeur est refusée. Journal : qui, pour qui, **sans aucune
   * date**.
   */
  setPerson(input: SetPersonInput): WorkcalState {
    const refuse = (message: string, path?: string): never => {
      throw new PosError('VALIDATION', message, path ? [{ path, message }] : undefined);
    };
    const name = input.name === null ? null : normalizeName(input.name);
    if (input.account !== null && input.name !== null) return refuse('Les jours d’une personne sont rattachés à un compte ou à un nom, pas aux deux.');
    if (input.account === null && !name) return refuse('Indiquez le compte ou le nom de la personne.', 'name');
    // L'espace n'a pas de comptes (D-313) : une personne s'écrit par son nom.
    if (input.account !== null) return refuse('Cet Espace de travail n’a pas de comptes : indiquez le nom de la personne.', 'account');
    const db = this.s.db;
    // Une autre écriture d'une personne désigne la personne, sauf si des jours se montrent encore sous cette écriture.
    const known = readPersonRows(db);
    const noted = known.people.some((p) => p.id === nameKey(name!) && p.removed_at === null && !known.outdated.has(p.id));
    const shown = noted ? name! : personResolver(this.directory()).canonical(name!);
    const personId = nameKey(shown);
    return this.s.tx(() => {
      const now = this.s.now();
      const who = this.s.actor.name;
      const rows = readPersonRows(db);
      const person = rows.people.find((p) => p.id === personId);
      // Renommée ou fusionnée : ses jours lus sous une autre écriture (jours retirés compris) deviennent d'abord les siens. L'autre ligne reste.
      const counted = rows.people.find((p) => p.id !== personId && p.removed_at === null && rows.others.has(p.id) && sameName(rows.names.get(p.id), shown));
      const from = person ? undefined : counted;
      const source = from?.id ?? personId;
      const own = <T extends { id: string; person: string }>(list: readonly T[]): Map<string, T> =>
        new Map(list.filter((x) => x.person === source).map((x) => ({ ...x, id: `${personId}${x.id.slice(source.length)}` })).map((x) => [x.id, x]));
      const dayById = own(rows.days);
      const rhythmById = own(rows.rhythms);
      const spansNow = (kind: 'off' | 'worked'): WorkcalSpan[] => [...dayById.values()].filter((d) => d.kind === kind && d.removed_at === null).map((d) => ({ from: d.from_day, to: d.to_day, part: d.part }));
      const kept: PersonDays = { rhythms: [...rhythmById.values()].filter((r) => r.removed_at === null).map((r) => ({ from: r.from_day, rhythm: parseRhythm(r.rhythm) })), off: spansNow('off'), worked: spansNow('worked') };
      const days = input.seen ? mergePersonDays(input.seen, input, kept) : input;
      const periods = this.validatePeriods(days).map((r) => ({ ...r, id: `${personId}|r:${r.from}` }));
      const wantedDays = [
        ...canonicalSpans(days.off).map((c) => ({ id: `${personId}|off:${c.from}:${c.to}:${c.part}`, kind: 'off' as const, ...c })),
        ...canonicalSpans(days.worked).map((c) => ({ id: `${personId}|worked:${c.from}:${c.to}:${c.part}`, kind: 'worked' as const, ...c })),
      ];
      const wantedDayIds = new Set(wantedDays.map((d) => d.id));
      const wantedRhythmIds = new Set(periods.map((r) => r.id));
      const dayAdded = wantedDays.filter((d) => !dayById.has(d.id));
      const dayRestored = wantedDays.filter((d) => dayById.get(d.id)?.removed_at != null);
      const dayRemoved = [...dayById.values()].filter((d) => d.removed_at === null && !wantedDayIds.has(d.id));
      const rhAdded = periods.filter((r) => !rhythmById.has(r.id));
      const rhRestored = periods.filter((r) => rhythmById.get(r.id)?.removed_at != null);
      const rhChanged = periods.filter((r) => rhythmById.get(r.id)?.removed_at === null && rhythmById.get(r.id)!.rhythm !== r.text);
      const rhRemoved = [...rhythmById.values()].filter((r) => r.removed_at === null && !wantedRhythmIds.has(r.id));
      const created = !person;
      // Sa ligne, dépassée par une saisie sous un autre nom, compte de nouveau même si elle disait déjà ces jours.
      if ((from || (!created && !counted)) && !person?.removed_at && dayAdded.length + dayRestored.length + dayRemoved.length + rhAdded.length + rhRestored.length + rhChanged.length + rhRemoved.length === 0) return this.get();

      if (created) db.run('INSERT INTO workcal_people (id, name, account, rhythm, removed_at, removed_by, updated_at, updated_by) VALUES (?, ?, ?, NULL, NULL, NULL, ?, ?)', personId, shown, null, now, who);
      else db.run('UPDATE workcal_people SET removed_at = NULL, removed_by = NULL, updated_at = ?, updated_by = ? WHERE id = ?', now, who, personId);
      if (from) {
        for (const d of dayById.values()) db.run('INSERT INTO workcal_person_days (id, person, kind, from_day, to_day, part, removed_at, removed_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', d.id, personId, d.kind, d.from_day, d.to_day, d.part, d.removed_at, d.removed_by, now, who);
        for (const r of rhythmById.values()) db.run('INSERT INTO workcal_person_rhythms (id, person, from_day, rhythm, removed_at, removed_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', r.id, personId, r.from_day, r.rhythm, r.removed_at, r.removed_by, now, who);
      }
      for (const d of dayAdded) db.run('INSERT INTO workcal_person_days (id, person, kind, from_day, to_day, part, removed_at, removed_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)', d.id, personId, d.kind, d.from, d.to, d.part, now, who);
      for (const d of dayRestored) db.run('UPDATE workcal_person_days SET removed_at = NULL, removed_by = NULL, updated_at = ?, updated_by = ? WHERE id = ?', now, who, d.id);
      for (const d of dayRemoved) db.run('UPDATE workcal_person_days SET removed_at = ?, removed_by = ?, updated_at = ?, updated_by = ? WHERE id = ?', now, who, now, who, d.id);
      for (const r of rhAdded) db.run('INSERT INTO workcal_person_rhythms (id, person, from_day, rhythm, removed_at, removed_by, updated_at, updated_by) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?)', r.id, personId, r.from, r.text, now, who);
      for (const r of [...rhRestored, ...rhChanged]) db.run('UPDATE workcal_person_rhythms SET rhythm = ?, removed_at = NULL, removed_by = NULL, updated_at = ?, updated_by = ? WHERE id = ?', r.text, now, who, r.id);
      for (const r of rhRemoved) db.run('UPDATE workcal_person_rhythms SET removed_at = ?, removed_by = ?, updated_at = ?, updated_by = ? WHERE id = ?', now, who, now, who, r.id);

      const parts: string[] = [];
      if (rhAdded.length + rhRestored.length + rhChanged.length + rhRemoved.length > 0) parts.push('rythme');
      if ([...dayAdded, ...dayRestored].some((d) => d.kind === 'off') || dayRemoved.some((d) => d.kind === 'off')) parts.push('jours non travaillés');
      if ([...dayAdded, ...dayRestored].some((d) => d.kind === 'worked') || dayRemoved.some((d) => d.kind === 'worked')) parts.push('jours travaillés');
      const summary = `Jours de travail de ${shown} modifiés${parts.length > 0 ? ` (${parts.join(', ')})` : ''}`;
      // Aucun champ `changes` ni valeur de date : l'événement n'a pas de projet, tout lecteur le reçoit (D-60 (14), D-114).
      this.s.record({ projectId: null, entityKind: 'workcal_person', entityId: personId, action: 'workcal.person_set', changes: [], data: { summary, person: shown } });
      return this.get();
    });
  }

  /** Ce que la personne a changé, posé sur les jours de l'équipe gardés à présent (D-1480). */
  private withTeamNow({ seen, ...asked }: SetTeamInput): SetTeamInput {
    if (!seen) return asked;
    const merged = mergeTeamDays(seen, asked, readWorkcal(this.s.db).team);
    // Un férié d'Alsace-Moselle retiré n'a plus de sens si la case vient d'être décochée.
    const known = (h: { year: number; key: string }): boolean => merged.alsaceMoselle || !frenchHolidays(h.year, { alsaceMoselle: true }).some((x) => x.key === h.key && x.zone === 'alsace-moselle');
    return { ...merged, holidaysOff: merged.holidaysOff.filter(known) };
  }

  /** Jours propres à un projet (D-1367), valeurs absolues ; tout vide : il suit de nouveau l'équipe. La ligne reste, pour que deux postes ne se croisent pas. */
  setProject({ projectId, seen, ...input }: { projectId: string; seen?: WorkcalProjectDays | undefined } & WorkcalProjectDays): WorkcalState {
    const canonical = (days: WorkcalProjectDays): WorkcalProjectDays => {
      try {
        return canonicalProjectDays(days);
      } catch (e) {
        if (e instanceof RangeError) throw new PosError('VALIDATION', `${e.message}.`.replace(/\.\.$/, '.'));
        throw e;
      }
    };
    canonical(input);
    return this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(projectId));
      const was = projectDaysOf(this.s.db, projectId);
      // Jours illisibles : rien à garder, ceux qu'on enregistre les remplacent (D-1480).
      const next = canonical(seen && was !== null ? mergeProjectDays(seen, input, was ?? NO_PROJECT_DAYS) : input);
      if (was !== null && JSON.stringify(was ?? NO_PROJECT_DAYS) === JSON.stringify(next)) return this.get();
      const text = [next.rhythm === null ? null : JSON.stringify(next.rhythm), JSON.stringify(next.closed), JSON.stringify(next.worked), next.openOnClosures ? 1 : 0, next.openOnHolidays ? 1 : 0, next.everyone ? 1 : 0];
      this.s.db.run(
        `INSERT INTO workcal_project_days (project_id, rhythm, closed, worked, open_on_closures, open_on_holidays, everyone, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (project_id) DO UPDATE SET rhythm = excluded.rhythm, closed = excluded.closed, worked = excluded.worked, open_on_closures = excluded.open_on_closures,
           open_on_holidays = excluded.open_on_holidays, everyone = excluded.everyone, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        projectId, ...text, this.s.now(), this.s.actor.name,
      );
      const lines = projectDayLines(next);
      const shown = lines.slice(0, SUMMARY_MAX_ITEMS);
      const summary = followsTeam(next) ? 'Jours de travail du projet : ceux de l’équipe' : `Jours de travail du projet : ${shown.join(' ; ')}${lines.length > shown.length ? ` ; et ${lines.length - shown.length} de plus` : ''}`;
      const before = was === null ? 'jours illisibles' : projectDayLines(was ?? NO_PROJECT_DAYS);
      this.s.record({ projectId, entityKind: 'workcal_project', entityId: projectId, action: 'workcal.project_set', changes: [{ field: 'projectDays', before, after: lines }], data: { summary } });
      return this.get();
    });
  }

  /** Rythmes datés voulus, rangés, chacun sous sa forme canonique ; refuse en entier une date hors bornes, une date répétée, un rythme impossible. */
  private validatePeriods(input: PersonDays): { from: string; text: string | null }[] {
    const refuse = (message: string): never => {
      throw new PosError('VALIDATION', message, [{ path: 'rhythms', message }]);
    };
    const out: { from: string; text: string | null }[] = [];
    const seen = new Set<string>();
    try {
      createWorkCalendar({ weekdays: [1], closed: input.off, workedRanges: input.worked });
      for (const p of [...input.rhythms].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))) {
        if (seen.has(p.from)) return refuse(`Deux rythmes commencent le même jour (${p.from}).`);
        seen.add(p.from);
        createWorkCalendar({ weekdays: [1], workedRanges: [{ from: p.from, to: p.from }] });
        const rhythm = normalizeRhythm(p.rhythm);
        out.push({ from: p.from, text: rhythm === null ? null : JSON.stringify(rhythm) });
      }
    } catch (e) {
      if (e instanceof RangeError) return refuse(`${e.message}.`.replace(/\.\.$/, '.'));
      throw e;
    }
    return out;
  }

  /** Rythmes datés voulus de l'équipe (CAL-k), rangés, chacun sous sa forme canonique ; mêmes bornes et mêmes refus que pour une personne. */
  private validateTeamPeriods(list: readonly WorkcalRhythmPeriod[]): { id: string; from: string; text: string | null }[] {
    const refuse = (message: string): never => {
      throw new PosError('VALIDATION', message, [{ path: 'rhythms', message }]);
    };
    const out: { id: string; from: string; text: string | null }[] = [];
    const seen = new Set<string>();
    try {
      for (const p of [...list].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))) {
        if (seen.has(p.from)) return refuse(`Deux rythmes commencent le même jour (${p.from}).`);
        seen.add(p.from);
        createWorkCalendar({ weekdays: [1], workedRanges: [{ from: p.from, to: p.from }] });
        const rhythm = normalizeRhythm(p.rhythm);
        out.push({ id: `r:${p.from}`, from: p.from, text: rhythm === null ? null : JSON.stringify(rhythm) });
      }
    } catch (e) {
      if (e instanceof RangeError) return refuse(`${e.message}.`.replace(/\.\.$/, '.'));
      throw e;
    }
    return out;
  }

  /** Refuse en entier une valeur impossible ; rend les lignes voulues, rangées, sans doublon. */
  private validate(input: SetTeamInput): Wanted[] {
    const refuse = (message: string, path?: string): never => {
      throw new PosError('VALIDATION', message, path ? [{ path, message }] : undefined);
    };
    let wanted: Wanted[];
    try {
      createWorkCalendar({ ...(input.rhythm ? { weeks: input.rhythm.weeks.map((w) => w.map((d) => ({ day: d.day, part: d.part }))), ...(input.rhythm.anchor !== null ? { anchor: input.rhythm.anchor } : {}) } : { weekdays: [1] }), closed: input.closed, workedRanges: input.worked });
      normalizeRhythm(input.rhythm);
      wanted = [
        ...canonicalSpans(input.closed).map((c) => ({ id: idOf('closed', c.from, c.to, c.part, ''), kind: 'closed' as const, from: c.from, to: c.to, part: c.part, key: '' })),
        ...canonicalSpans(input.worked).map((c) => ({ id: idOf('worked', c.from, c.to, c.part, ''), kind: 'worked' as const, from: c.from, to: c.to, part: c.part, key: '' })),
      ];
    } catch (e) {
      if (e instanceof RangeError) return refuse(`${e.message}.`.replace(/\.\.$/, '.'));
      throw e;
    }
    const seen = new Set<string>();
    for (const h of [...input.holidaysOff].sort((a, b) => a.year - b.year || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))) {
      const k = `${h.year}:${h.key}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const found = frenchHolidays(h.year, { alsaceMoselle: true }).find((x) => x.key === h.key);
      if (!found) return refuse(`Jour férié inconnu pour ${h.year} : ${h.key}.`, 'holidaysOff');
      if (found.zone === 'alsace-moselle' && !input.alsaceMoselle) return refuse(`« ${found.label} » n’est un jour férié que si la case Alsace-Moselle est cochée.`, 'holidaysOff');
      wanted.push({ id: idOf('holiday_off', found.date, found.date, 'day', h.key), kind: 'holiday_off', from: found.date, to: found.date, part: 'day', key: h.key });
    }
    return wanted;
  }
}

/** Les jours de travail communs d'ici, une ligne par réglage ; vide : le départ (lundi à vendredi, fériés de métropole). */
export function teamDayLines(db: Db): string[] {
  const { team, days, rhythms } = readTeamRows(db);
  const words = (text: string | null): string => {
    const rhythm = parseRhythm(text);
    return rhythm === null ? 'lundi à vendredi' : rhythmSummary(rhythm);
  };
  const label = { closed: 'fermeture', worked: 'jour travaillé', holiday_off: 'férié retiré' } as const;
  return [
    ...(team && team.rhythm !== null ? [`rythme : ${words(team.rhythm)}`] : []),
    ...rhythms.filter((r) => r.removed_at === null).map((r) => `rythme à partir du ${formatDateFr(r.from_day)} : ${words(r.rhythm)}`),
    ...(team?.alsace_moselle === 1 ? ['jours fériés d’Alsace-Moselle'] : []),
    ...days.filter((d) => d.removed_at === null).map((d) => `${label[d.kind]} ${rowText(d)}`.replace(/\d{4}-\d{2}-\d{2}/g, formatDateFr)),
  ];
}

/** À l'entrée dans une équipe, ils laissent la place aux siens (D-619). L'appelant les écrit d'abord au Journal. */
export function dropTeamDays(db: Db): void {
  for (const table of ['workcal_team', 'workcal_team_days', 'workcal_team_rhythms']) db.run(`DELETE FROM ${table}`);
}
