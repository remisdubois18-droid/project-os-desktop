/** Service du module « reminders » (D-602) : rappels posés par la personne. Aucun événement : un rappel ne change rien au projet. */
import { PosError } from '../../../core/contracts/errors';
import type { ApiParsedParams } from '../../../core/contracts/api';
import type { PersonalReminder } from '../../../core/contracts/api/reminders';
import { newId } from '../../../core/domain/ids';
import { addDays } from '../../../core/domain/dates';
import { findType, roleDate, stateCategory } from '../../../core/domain/method-model';
import { withProjectCode } from '../../../core/domain/qualified-ref';
import { followupType } from '../../../core/followups/config';
import { isClosedItem, isSetAside } from '../../../core/domain/work-due';
import { reminderInstant, REMINDERS_MAX, type ReminderWhen } from '../../../core/reminders/personal';
import { boardMarks } from '../../workspace/board-marks';
import type { WorkspaceSession } from '../../workspace/session';

interface Row {
  id: string;
  project_id: string | null;
  item_id: string | null;
  note: string;
  remind_at: string | null;
  days_before: number | null;
  time_of_day: string | null;
  notified_for: string | null;
  rev: number;
  title: string | null;
  ref: string | null;
  type_key: string | null;
  state: string | null;
  project_status: string | null;
  fields: string | null;
  project_name: string | null;
  code: string | null;
  method_key: string | null;
  method_version: string | null;
}

const SELECT = `SELECT r.*, i.title, i.ref, i.type_key, i.state, i.fields, p.name AS project_name, p.status AS project_status, p.code, p.method_key, p.method_version
  FROM personal_reminders r LEFT JOIN items i ON i.id = r.item_id LEFT JOIN projects p ON p.id = r.project_id`;
const LIVE = '(r.item_id IS NULL OR (i.deleted_at IS NULL AND p.deleted_at IS NULL AND i.id IS NOT NULL AND p.id IS NOT NULL))';

export class RemindersService {
  constructor(private readonly s: WorkspaceSession) {}

  list(itemId?: string): PersonalReminder[] {
    const rows = itemId === undefined ? this.s.db.all<Row>(`${SELECT} WHERE ${LIVE}`) : this.s.db.all<Row>(`${SELECT} WHERE ${LIVE} AND r.item_id = ?`, itemId);
    // Sans instant (échéance retirée) : en dernier.
    return rows.map((r) => this.view(r)).sort((a, b) => (a.at ?? '9').localeCompare(b.at ?? '9') || a.id.localeCompare(b.id));
  }

  create(p: ApiParsedParams<'reminder.create'>, max = REMINDERS_MAX): PersonalReminder {
    return this.s.tx(() => this.dated(this.insert(p, max)));
  }

  restore({ notified, ...p }: ApiParsedParams<'reminder.restore'>): PersonalReminder {
    return this.s.tx(() => {
      const r = this.insert(p);
      if (notified) this.s.db.run('UPDATE personal_reminders SET notified_for = ? WHERE id = ?', this.mark(r.id), r.id);
      return this.one(r.id);
    });
  }

  private insert(p: ApiParsedParams<'reminder.create'>, max = REMINDERS_MAX): PersonalReminder {
    if (p.itemId === null && p.note === '') throw new PosError('VALIDATION', 'Écrivez ce qu’il faut vous rappeler.');
    if (p.itemId === null && p.when.kind === 'due') throw new PosError('VALIDATION', 'Un rappel lié à une échéance demande un élément.');
    const item = p.itemId === null ? null : this.s.db.get<{ project_id: string }>('SELECT i.project_id FROM items i JOIN projects x ON x.id = i.project_id WHERE i.id = ? AND i.deleted_at IS NULL AND x.deleted_at IS NULL', p.itemId);
    if (item === undefined) throw new PosError('NOT_FOUND', 'Cet élément n’existe plus.');
    if (this.s.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM personal_reminders r LEFT JOIN items i ON i.id = r.item_id LEFT JOIN projects p ON p.id = r.project_id WHERE ${LIVE}`)!.n >= max) throw new PosError('VALIDATION', `${max} rappels en attente au plus : retirez-en un.`);
    const id = newId();
    const now = this.s.now();
    const w = columns(p.when);
    this.s.db.run(
      'INSERT INTO personal_reminders (id, project_id, item_id, note, remind_at, days_before, time_of_day, notified_for, rev, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?)',
      id, item?.project_id ?? null, p.itemId, p.note, w.at, w.days, w.time, now, now,
    );
    return this.one(id);
  }

  update(p: ApiParsedParams<'reminder.update'>): PersonalReminder {
    return this.s.tx(() => {
      const before = this.expect(p.id, p.rev);
      const note = p.note ?? before.note;
      const when = p.when ?? before.when;
      if (before.itemId === null && note === '') throw new PosError('VALIDATION', 'Écrivez ce qu’il faut vous rappeler.');
      if (before.itemId === null && when.kind === 'due') throw new PosError('VALIDATION', 'Un rappel lié à une échéance demande un élément.');
      const w = columns(when);
      this.s.db.run('UPDATE personal_reminders SET note = ?, remind_at = ?, days_before = ?, time_of_day = ?, rev = rev + 1, updated_at = ? WHERE id = ?', note, w.at, w.days, w.time, this.s.now(), p.id);
      const after = this.one(p.id);
      return p.when ? this.dated(after) : after;
    });
  }

  remove(id: string, rev: number): { id: string } {
    return this.s.tx(() => {
      this.expect(id, rev);
      this.s.db.run('DELETE FROM personal_reminders WHERE id = ?', id);
      return { id };
    });
  }

  /** Rappel d'un automatisme dont le geste est annulé ; déjà retiré : rien à faire, changé ou reporté depuis : il reste. */
  withdraw(id: string): void {
    this.s.tx(() => {
      const r = this.find(id);
      if (r && r.rev > 1) throw new PosError('CONFLICT', 'Ce rappel a été modifié depuis.');
      if (r) this.remove(id, r.rev);
    });
  }

  markNotified(ids: readonly string[]): { marked: number } {
    return this.s.tx(() => {
      let marked = 0;
      for (const id of new Set(ids)) {
        const r = this.find(id);
        // Retiré entre-temps, ou reporté à plus tard : rien à marquer.
        if (!r?.at || r.at > this.s.now()) continue;
        marked += this.s.db.run('UPDATE personal_reminders SET notified_for = ? WHERE id = ?', this.mark(id), id).changes;
      }
      return { marked };
    });
  }

  /** Ce qui est noté d'un rappel signalé : l'instant choisi, ou le jour et l'heure du poste s'il suit l'échéance. */
  private mark(id: string): string | null {
    const row = this.s.db.get<Row>(`${SELECT} WHERE r.id = ?`, id);
    return row ? markOf(row, this.dueOf(row)) : null;
  }

  private find(id: string): PersonalReminder | null {
    const row = this.s.db.get<Row>(`${SELECT} WHERE r.id = ?`, id);
    return row ? this.view(row) : null;
  }

  private one(id: string): PersonalReminder {
    const r = this.find(id);
    if (!r) throw new PosError('NOT_FOUND', 'Ce rappel n’existe plus.');
    return r;
  }

  private expect(id: string, rev: number): PersonalReminder {
    const r = this.one(id);
    if (r.rev !== rev) throw new PosError('CONFLICT', 'Ce rappel a changé entre-temps. Relisez-le, puis recommencez.');
    return r;
  }

  private dated(r: PersonalReminder): PersonalReminder {
    if (r.at === null) throw new PosError('VALIDATION', REFUSED[r.waiting ?? 'no-due']);
    return r;
  }

  private view(r: Row): PersonalReminder {
    const when: ReminderWhen = r.remind_at !== null ? { kind: 'at', at: r.remind_at } : { kind: 'due', daysBefore: r.days_before!, time: r.time_of_day! };
    const due = this.dueOf(r);
    const waiting = when.kind === 'at' ? undefined : this.waitingOf(r, due);
    const at = waiting ? null : reminderInstant(when, due);
    return {
      id: r.id,
      itemId: r.item_id,
      projectId: r.project_id,
      projectName: r.project_name,
      ...withProjectCode({ code: r.code ?? undefined }),
      title: r.title,
      ref: r.ref,
      note: r.note,
      when,
      at,
      ...(waiting ? { waiting } : {}),
      notified: at !== null && r.notified_for !== null && r.notified_for === markOf(r, due),
      rev: r.rev,
    };
  }

  /** Un rappel d'échéance n'a plus d'objet une fois l'élément terminé, annulé ou archivé, ou le projet arrêté ; un moment choisi par la personne sonne toujours. */
  private waitingOf(r: Row, due: string | null): PersonalReminder['waiting'] {
    if (due === null) return 'no-due';
    const def = this.s.methods.definition(r.method_key!, r.method_version!);
    // Une suite reste vivante après la clôture (D-794) : son rappel sonne encore.
    if (r.project_status !== 'active' && followupType(def) !== r.type_key) return 'project';
    const item = { id: r.item_id!, typeKey: r.type_key!, state: r.state };
    if (isClosedItem(def, item, false)) return stateCategory(def, item.typeKey, item.state) === 'cancelled' ? 'cancelled' : 'done';
    const marks = boardMarks(this.s, this.s.projects.get(r.project_id!));
    return isSetAside(def, item, marks) ? (marks.done.has(item.id) ? 'done' : 'archived') : undefined;
  }

  private dueOf(r: Row): string | null {
    if (r.type_key === null || r.fields === null || r.method_key === null || r.method_version === null) return null;
    try {
      return roleDate(findType(this.s.methods.definition(r.method_key, r.method_version), r.type_key), JSON.parse(r.fields), 'due', 'date');
    } catch {
      return null; // méthode ou fiche illisible : le rappel reste dans la liste, sans date
    }
  }
}

const REFUSED: Record<NonNullable<PersonalReminder['waiting']>, string> = {
  'no-due': 'Cet élément n’a pas d’échéance : choisissez une date.',
  done: 'Cet élément est terminé : choisissez une date.',
  cancelled: 'Cet élément est annulé : choisissez une date.',
  archived: 'Cette carte est archivée : choisissez une date.',
  project: 'Ce projet n’est plus en cours : choisissez une date.',
};

const markOf = (r: Row, due: string | null): string | null => r.remind_at ?? (due === null ? null : `${addDays(due, -r.days_before!)}T${r.time_of_day!}`);

const columns = (w: ReminderWhen): { at: string | null; days: number | null; time: string | null } =>
  // Même écriture pour tous les instants : ils se comparent comme des textes.
  w.kind === 'at' ? { at: new Date(w.at).toISOString(), days: null, time: null } : { at: null, days: w.daysBefore, time: w.time };
