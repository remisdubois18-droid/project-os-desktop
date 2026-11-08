/**
 * Service des jours de travail (CAL-b, D-136 Q8, D-64, D-142). Une écriture : transaction, **valeurs absolues**, une ligne au Journal
 * **avec les dates** (rien de personnel : les jours de l'équipe), retrait marqué et restaurable, jamais une suppression. Les identifiants de
 * ligne sont **déterministes** (tirés de la date) : mêmes lignes sur tous les postes et au rejeu, sans identifiant à imposer ; ressaisir une
 * date retirée rétablit la même ligne. Les lectures passent par `read.ts`.
 *
 * Droit : l'administrateur seul écrit (catalogue, nature « administration ») ; tout le monde lit. Rien d'écrit si une valeur est refusée.
 */
import { createHash } from 'node:crypto';
import { PosError } from '../../../core/contracts/errors';
import type { WorkcalPart, WorkcalRhythm, WorkcalRhythmPeriod, WorkcalSelf, WorkcalSpan, WorkcalState } from '../../../core/contracts/api/workcal';
import { frenchHolidays } from '../../../core/domain/public-holidays';
import { canonicalSpans, normalizeName, normalizeRhythm, sameName } from '../../../core/domain/workcal-resolve';
import { createWorkCalendar } from '../../../core/domain/workdays';
import { newId } from '../../../core/domain/ids';
import type { ServiceOperationKind } from '../../workspace/call-context';
import type { WorkspaceSession } from '../../workspace/session';
import { readPeople, readPersonRows, readTeamRows, readWorkcal, TEAM_ID, type PeopleView, type TeamDayRow, type TeamRhythmRow } from './read';

export interface SetTeamInput {
  /** Rythme de base (CAL-k : celui d'avant la première date). */
  rhythm: WorkcalRhythm | null;
  /** Rythmes datés (CAL-k) : absent, la liste ne change pas ; présent, elle est remplacée (valeurs absolues, retrait gardé). */
  rhythms?: WorkcalRhythmPeriod[];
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

/** Entrée de `workcal.setPerson` (déjà jugée par le contrat : formes et bornes de liste). */
export interface SetPersonInput {
  account: string | null;
  name: string | null;
  rhythms: WorkcalRhythmPeriod[];
  off: WorkcalSpan[];
  worked: WorkcalSpan[];
}

/** Nature de l'opération déclarée à la décision d'accès (décision à blanc, sans trace). */
const WORKCAL_DECISION = 'workcal' as string as ServiceOperationKind;
const nameKey = (name: string): string => `n:${createHash('sha256').update(name).digest('hex').slice(0, 16)}`;

export class WorkcalService {
  constructor(private readonly s: WorkspaceSession) {}

  private isTeam(): boolean {
    return this.s.db.get<{ value: string }>(`SELECT value FROM access_settings WHERE key = 'team'`)?.value === '1';
  }

  /**
   * Ce compte a-t-il ce droit du catalogue ? Décision à blanc, **sans trace** (jamais un appel pour voir) et pour l'auteur réel, y compris
   * au rejeu (`session.actor`). Espace individuel : toujours oui (la seule personne).
   */
  private may(method: string): boolean {
    const actor = this.s.actor;
    const operation = { kind: WORKCAL_DECISION, operationId: this.s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
    return this.s.checkServiceWrite({ operation, action: 'update', method, target: { projectId: null } }).allowed;
  }

  /** Qui appelle, et ce qu'il lit des jours des personnes (D-136 Q2). */
  private view(): PeopleView {
    const team = this.isTeam();
    const actor = this.s.actor;
    const accountId = team && this.s.db.get('SELECT 1 AS x FROM access_accounts WHERE id = ?', actor.id) ? actor.id : null;
    const self: WorkcalSelf = { accountId, name: actor.name, team, admin: this.writesForOthers() };
    return { seeAll: this.may('workcal.people'), self };
  }

  /** Écrire les jours d'une autre personne exige de tous les lire (D-156 (d)) : `workcal.setTeam` **et** `workcal.people`. */
  private writesForOthers(): boolean {
    return this.may('workcal.setTeam') && this.may('workcal.people');
  }

  /** Ce compte lit-il les jours de toutes les personnes ? (décision à blanc, sans trace). */
  readsEverything(): boolean {
    return this.may('workcal.people');
  }

  get(): WorkcalState {
    return readWorkcal(this.s.db, this.view());
  }

  /** Jours de toutes les personnes et dates retirées : le catalogue réserve cette lecture à qui lit tout l'espace. */
  people(): Pick<WorkcalState, 'people' | 'withdrawn'> {
    return readPeople(this.s.db);
  }

  /** Jours de l'équipe : l'état complet voulu (valeurs absolues). Administrateur seul (Q8). */
  setTeam(input: SetTeamInput): WorkcalState {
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
      const rhythmWords = (t: string | null) => (t === null ? 'lundi à vendredi' : t);
      if (!team || beforeRhythm !== rhythmText) changes.push({ field: 'rhythm', before: rhythmWords(beforeRhythm), after: rhythmWords(rhythmText) });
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
   * Jours d'une personne : l'état complet voulu (valeurs absolues). D-150 : une personne **à compte** (`account`) est écrite par son compte
   * ou par l'Administrateur, tout autre compte est refusé ; une personne **sans compte** (`name`) par l'Administrateur seul ; espace
   * individuel : la seule personne écrit tout (un nom, jamais un compte). Rien d'écrit si une valeur est refusée. Journal : qui, pour
   * qui, **sans aucune date** (l'événement n'a pas de projet : un lecteur partiel le reçoit).
   */
  setPerson(input: SetPersonInput): WorkcalState {
    const refuse = (message: string, path?: string): never => {
      throw new PosError('VALIDATION', message, path ? [{ path, message }] : undefined);
    };
    const name = input.name === null ? null : normalizeName(input.name);
    if (input.account !== null && input.name !== null) return refuse('Les jours d’une personne sont rattachés à un compte ou à un nom, pas aux deux.');
    if (input.account === null && !name) return refuse('Indiquez le compte ou le nom de la personne.', 'name');
    const team = this.isTeam();
    const db = this.s.db;
    let personId: string;
    let shown: string;
    let accountId: string | null = null;
    if (input.account !== null) {
      const account = db.get<{ id: string; name: string }>('SELECT id, name FROM access_accounts WHERE id = ?', input.account);
      // D-156 (a) : en espace individuel, la seule personne écrit tout, y compris les jours d'un compte encore présent (jamais un compte inconnu).
      if (!team && !account) return refuse('Cet espace n’a pas de comptes : indiquez le nom de la personne.', 'account');
      // Le droit se décide avant l'existence : un compte qui n'est ni la personne ni l'Administrateur n'apprend rien (ni nom, ni existence).
      if (team && this.s.actor.id !== input.account && !this.writesForOthers()) this.deny(account?.name ?? 'un compte inconnu');
      if (!account) throw new PosError('NOT_FOUND', 'Ce compte n’existe pas.');
      accountId = account.id;
      personId = `a:${account.id}`;
      shown = account.name;
    } else {
      shown = name!;
      personId = nameKey(shown);
      if (team && !this.writesForOthers()) this.deny(shown);
      // D-156 (b) : seule la **création** d'une ligne par un nom de compte est refusée ; une ligne déjà là reste modifiable et retirable.
      // Aussi en espace individuel (comptes gardés après le retour, D-156 (a)) : la personne d'un compte s'écrit par son compte,
      // jamais par une seconde ligne à son nom, masquée ensuite par la ligne du compte (intégration de CAL-c, D-157).
      const taken = db.all<{ name: string }>('SELECT name FROM access_accounts').find((a) => sameName(a.name, shown));
      if (taken && !db.get('SELECT 1 AS x FROM workcal_people WHERE id = ?', personId)) return refuse(`« ${shown} » est le nom d’un compte : saisissez les jours de ce compte.`, 'name');
    }
    const periods = this.validatePeriods(input).map((r) => ({ ...r, id: `${personId}|r:${r.from}` }));
    const wantedDays = [
      ...canonicalSpans(input.off).map((c) => ({ id: `${personId}|off:${c.from}:${c.to}:${c.part}`, kind: 'off' as const, ...c })),
      ...canonicalSpans(input.worked).map((c) => ({ id: `${personId}|worked:${c.from}:${c.to}:${c.part}`, kind: 'worked' as const, ...c })),
    ];
    return this.s.tx(() => {
      const now = this.s.now();
      const who = this.s.actor.name;
      const rows = readPersonRows(db);
      const person = rows.people.find((p) => p.id === personId);
      const dayById = new Map(rows.days.filter((d) => d.person === personId).map((d) => [d.id, d]));
      const rhythmById = new Map(rows.rhythms.filter((r) => r.person === personId).map((r) => [r.id, r]));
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
      if (!created && !person.removed_at && dayAdded.length + dayRestored.length + dayRemoved.length + rhAdded.length + rhRestored.length + rhChanged.length + rhRemoved.length === 0) return this.get();

      if (created) db.run('INSERT INTO workcal_people (id, name, account, rhythm, removed_at, removed_by, updated_at, updated_by) VALUES (?, ?, ?, NULL, NULL, NULL, ?, ?)', personId, accountId !== null ? '' : shown, accountId, now, who);
      else db.run('UPDATE workcal_people SET removed_at = NULL, removed_by = NULL, updated_at = ?, updated_by = ? WHERE id = ?', now, who, personId);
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

  /** Refus d'un compte qui n'est ni la personne ni l'Administrateur ; le vrai refus est inscrit au Journal (poste seul, sans date). */
  private deny(person: string): never {
    // Le message ne nomme pas la personne visée : un refus n'apprend rien à qui n'a pas le droit (le Journal du poste, lui, la nomme).
    const message = 'Seule la personne elle-même ou l’Administrateur écrit ces jours de travail.';
    try {
      this.s.outsideOperation(() => this.s.tx(() => this.s.record({ projectId: null, entityKind: 'workcal_person', entityId: 'workcal.setPerson', action: 'workcal.person_refused', changes: [], data: { summary: `Refus : ${this.s.actor.name} a voulu changer les jours de travail de ${person}`, person } })));
    } catch {
      // La trace d'un refus ne doit jamais masquer le refus.
    }
    throw new PosError('FORBIDDEN', message);
  }

  /** Rythmes datés voulus, rangés, chacun sous sa forme canonique ; refuse en entier une date hors bornes, une date répétée, un rythme impossible. */
  private validatePeriods(input: SetPersonInput): { from: string; text: string | null }[] {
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

const WEEKDAY_WORDS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
function rhythmSummary(r: WorkcalRhythm): string {
  const week = (w: WorkcalRhythm['weeks'][number]) => (w.length === 0 ? 'aucun jour' : w.map((d) => `${WEEKDAY_WORDS[d.day - 1]!}${PART_TEXT[d.part]}`).join(', '));
  return r.weeks.length === 2 ? `semaine du ${r.anchor ?? ''} : ${week(r.weeks[0]!)} ; semaine suivante : ${week(r.weeks[1]!)}` : week(r.weeks[0]!);
}
