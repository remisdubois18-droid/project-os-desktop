/**
 * Service des jours de travail (CAL-b, D-136 Q8, D-64, D-142). Une écriture : transaction, **valeurs absolues**, une ligne au Journal
 * **avec les dates** (rien de personnel : les jours de l'équipe), retrait marqué et restaurable, jamais une suppression. Les identifiants de
 * ligne sont **déterministes** (tirés de la date) : mêmes lignes sur tous les postes et au rejeu, sans identifiant à imposer ; ressaisir une
 * date retirée rétablit la même ligne. Les lectures passent par `read.ts`.
 *
 * Droit : l'administrateur seul écrit (catalogue, nature « administration ») ; tout le monde lit. Rien d'écrit si une valeur est refusée.
 */
import { PosError } from '../../../core/contracts/errors';
import type { WorkcalPart, WorkcalRhythm, WorkcalSpan, WorkcalState } from '../../../core/contracts/api/workcal';
import { frenchHolidays } from '../../../core/domain/public-holidays';
import { canonicalSpans, normalizeRhythm } from '../../../core/domain/workcal-resolve';
import { createWorkCalendar } from '../../../core/domain/workdays';
import type { WorkspaceSession } from '../../workspace/session';
import { readTeamRows, readWorkcal, TEAM_ID, type TeamDayRow } from './read';

export interface SetTeamInput {
  rhythm: WorkcalRhythm | null;
  closed: WorkcalSpan[];
  worked: WorkcalSpan[];
  alsaceMoselle: boolean;
  holidaysOff: { year: number; key: string }[];
}

interface Wanted {
  id: string;
  kind: 'closed' | 'worked' | 'holiday_off';
  from: string;
  to: string;
  part: WorkcalPart;
  key: string;
}

const PART_TEXT: Record<WorkcalPart, string> = { day: '', am: ' (matin)', pm: ' (après-midi)' };
const spanText = (s: { from: string; to: string; part: WorkcalPart }): string => `${s.from === s.to ? s.from : `du ${s.from} au ${s.to}`}${PART_TEXT[s.part]}`;
const rowText = (r: Wanted | TeamDayRow, from = 'from' in r ? r.from : (r as TeamDayRow).from_day, to = 'to' in r ? r.to : (r as TeamDayRow).to_day): string => (r.kind === 'holiday_off' ? `${r.key} ${from.slice(0, 4)}` : spanText({ from, to, part: r.part }));
const idOf = (kind: string, from: string, to: string, part: string, key: string): string => `${kind}:${from}:${to}:${part}:${key}`;
const SUMMARY_MAX_ITEMS = 20;

export class WorkcalService {
  constructor(private readonly s: WorkspaceSession) {}

  get(): WorkcalState {
    return readWorkcal(this.s.db);
  }

  /** Jours de l'équipe : l'état complet voulu (valeurs absolues). Administrateur seul (Q8). */
  setTeam(input: SetTeamInput): WorkcalState {
    const wanted = this.validate(input);
    const rhythm = normalizeRhythm(input.rhythm);
    const rhythmText = rhythm === null ? null : JSON.stringify(rhythm);
    return this.s.tx(() => {
      const db = this.s.db;
      const { team, days } = readTeamRows(db);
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
      const beforeRhythm = team?.rhythm ?? null;
      const beforeAlsace = team?.alsace_moselle === 1;
      const settingsChanged = !team || beforeRhythm !== rhythmText || beforeAlsace !== input.alsaceMoselle;
      if (!settingsChanged && added.length === 0 && restored.length === 0 && removed.length === 0) return readWorkcal(db);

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

      const changes: { field: string; before: unknown; after: unknown }[] = [];
      const rhythmWords = (t: string | null) => (t === null ? 'lundi à vendredi' : t);
      if (!team || beforeRhythm !== rhythmText) changes.push({ field: 'rhythm', before: rhythmWords(beforeRhythm), after: rhythmWords(rhythmText) });
      if ((!team && input.alsaceMoselle) || (team && beforeAlsace !== input.alsaceMoselle)) changes.push({ field: 'alsaceMoselle', before: beforeAlsace, after: input.alsaceMoselle });
      for (const [kind, field] of [['closed', 'closed'], ['worked', 'worked'], ['holiday_off', 'holidaysOff']] as const) {
        const before = days.filter((d) => d.kind === kind && d.removed_at === null).map((d) => rowText(d));
        const after = wanted.filter((w) => w.kind === kind).map((w) => rowText(w));
        if (JSON.stringify(before) !== JSON.stringify(after)) changes.push({ field, before, after });
      }
      const lines: string[] = [];
      const label = { closed: 'fermeture', worked: 'jour travaillé', holiday_off: 'férié retiré' } as const;
      for (const w of [...added, ...restored]) lines.push(`+ ${label[w.kind]} ${rowText(w)}`);
      for (const r of removed) lines.push(`− ${label[r.kind]} ${rowText(r)}`);
      if (!team || beforeRhythm !== rhythmText) lines.unshift(`rythme : ${rhythm === null ? 'lundi à vendredi' : rhythmSummary(rhythm)}`);
      if (changes.some((c) => c.field === 'alsaceMoselle')) lines.push(`Alsace-Moselle : ${input.alsaceMoselle ? 'oui' : 'non'}`);
      const shown = lines.slice(0, SUMMARY_MAX_ITEMS);
      const more = lines.length - shown.length;
      const summary = `Jours de l’équipe : ${shown.join(' ; ')}${more > 0 ? ` ; et ${more} autre${more > 1 ? 's' : ''} changement${more > 1 ? 's' : ''}` : ''}`;
      this.s.record({ projectId: null, entityKind: 'workspace', entityId: 'workcal_team', action: 'workcal.team_set', changes, data: { summary } });
      return readWorkcal(db);
    });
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

const WEEKDAY_WORDS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
function rhythmSummary(r: WorkcalRhythm): string {
  const week = (w: WorkcalRhythm['weeks'][number]) => (w.length === 0 ? 'aucun jour' : w.map((d) => `${WEEKDAY_WORDS[d.day - 1]!}${PART_TEXT[d.part]}`).join(', '));
  return r.weeks.length === 2 ? `semaine du ${r.anchor ?? ''} : ${week(r.weeks[0]!)} ; semaine suivante : ${week(r.weeks[1]!)}` : week(r.weeks[0]!);
}
