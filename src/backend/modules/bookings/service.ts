/**
 * Matériel et salles partagés (D-806, D-807). Une réservation prise en trop n'est jamais effacée ni refusée en silence : à la saisie, elle demande un
 * second accord ; arrivée d'un autre ordinateur, elle se montre. Une réservation compte quel que soit l'état de son projet ici : dans une équipe, une
 * salle libre sur un ordinateur et prise sur un autre serait réservée deux fois.
 */
import type { ApiParsedParams, ApiResult } from '../../../core/contracts/api';
import type { Booking, BookingClash, SharedThing, TakenSlot, ThingFree } from '../../../core/contracts/api/bookings';
import { PosError } from '../../../core/contracts/errors';
import { BUSY_LABEL, mostTaken, overbooked, overlaps, spanProblem, type Span, type ThingKind } from '../../../core/bookings';
import { movedToDay, movedToHours, seriesProblem } from '../../../core/bookings/series';
import { spanText, thingText } from '../../../core/bookings/words';
import type { MeetingHours } from '../../../core/contracts/api/meetings';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { isIsoDate } from '../../../core/domain/dates';
import { newId } from '../../../core/domain/ids';
import { findType, stateCategory } from '../../../core/domain/method-model';
import { meetingDate } from '../../../core/meetings/preparation';
import { PORTFOLIO_SHARING_SERVICE, type PortfolioSharingOf } from '../../../core/portfolio/sharing';
import { hasTeamRight } from '../../../core/domain/project-writable';
import type { SqlValue } from '../../db/sqlite';
import { memberNameKey } from '../../../core/team/names';
import { historySteps, NO_TEAM_HISTORY, TEAM_HISTORY_SERVICE, textOf, type TeamHistory } from '../../../core/team/history';
import { NO_TEAM_WHO, TEAM_WHO_SERVICE, type TeamWho } from '../../../core/team/who';
import type { WorkspaceSession } from '../../workspace/session';

interface ThingRow {
  id: string;
  name: string;
  kind: ThingKind;
  place: string;
  count: number;
  notes: string;
  material_id: string | null;
  retired_at: string | null;
  rev: number;
}
interface SlotRow {
  id: string;
  thing_id: string;
  project_id: string | null;
  start_at: string;
  end_at: string;
  quantity: number;
  label: string;
  created_by: string;
  created_by_member: string | null;
  rev: number;
  thing_name: string;
  thing_kind: ThingKind;
  known_project: string | null;
  project_name: string;
  project_code: string | null;
  known_item: string | null;
  item_ref: string;
  item_title: string;
  item_id: string | null;
  series_id: string | null;
}

const FROM = `FROM bookings_slots b
  JOIN bookings_things t ON t.id = b.thing_id
  LEFT JOIN projects p ON p.id = b.project_id
  LEFT JOIN items i ON i.id = b.item_id AND i.project_id = b.project_id AND i.deleted_at IS NULL
  WHERE 1 = 1`;
const SLOT = `SELECT b.id, b.thing_id, b.project_id, b.item_id, b.start_at, b.end_at, b.quantity, b.label, b.created_by, b.created_by_member, b.series_id, b.rev, t.name AS thing_name, t.kind AS thing_kind,
  p.id AS known_project, p.name AS project_name, p.code AS project_code, i.id AS known_item, i.ref AS item_ref, i.title AS item_title ${FROM}`;

const spanOf = (r: { start_at: string; end_at: string }): Span => ({ startAt: r.start_at, endAt: r.end_at });
const takenOf = (r: { id: string; start_at: string; end_at: string; quantity: number }) => ({ id: r.id, quantity: r.quantity, ...spanOf(r) });
/** Raison du refus d'un projet prêté (`projectfile/lent-guard.ts`, qu'un autre module n'importe pas). */
const LENT_CONFIRMATION_REQUIRED = 'lent_confirmation_required';
const OUTDATED = 'a été modifiée entre-temps. Rien n’a été enregistré : fermez cette fenêtre, puis recommencez.';

function perThing(rows: readonly SlotRow[]): Map<string, SlotRow[]> {
  const out = new Map<string, SlotRow[]>();
  for (const r of rows) {
    const list = out.get(r.thing_id);
    if (list) list.push(r);
    else out.set(r.thing_id, [r]);
  }
  return out;
}

type SaveInput = ApiParsedParams<'bookings.save'>;

export class BookingsService {
  constructor(private readonly s: WorkspaceSession) {}

  /* ------------------------------------------------------------------ Matériel et salles */

  things(includeRetired = false): ApiResult<'bookings.things'> {
    const rows = this.s.db.all<ThingRow>(`SELECT * FROM bookings_things ${includeRetired ? '' : 'WHERE retired_at IS NULL'}`);
    const upcoming = new Map(this.s.db.all<{ thing: string; n: number }>(`SELECT b.thing_id AS thing, count(*) AS n ${FROM} AND b.end_at > ? GROUP BY b.thing_id`, this.localNow()).map((r) => [r.thing, r.n]));
    const things = rows.map((r) => this.toldThing(r, upcoming.get(r.id) ?? 0)).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true }) || (a.id < b.id ? -1 : 1));
    return { things, inTeam: (this.s.teamIdOf?.(this.s) ?? null) !== null };
  }

  addThing(p: ApiParsedParams<'bookings.addThing'>): SharedThing {
    return this.s.tx(() => {
      const id = this.s.newEntityId();
      const now = this.s.now();
      const by = this.s.actor.name;
      this.s.db.run(
        'INSERT INTO bookings_things (id, name, kind, place, count, notes, material_id, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ...[id, p.name, p.kind, p.place, this.countOf(p), p.notes, p.materialId ?? null, now, by, now, by],
      );
      this.recordThing(id, p.name, 'created', 'ajouté au matériel et aux salles');
      return this.thing(id);
    });
  }

  updateThing(p: ApiParsedParams<'bookings.updateThing'>): SharedThing {
    return this.s.tx(() => {
      const before = this.thingRow(p.id);
      if (before.rev !== p.rev) throw new PosError('CONFLICT', `Cette fiche ${OUTDATED}`, { currentRev: before.rev });
      const after = { name: p.name, kind: p.kind, place: p.place, count: this.countOf(p), notes: p.notes };
      const changes = (Object.keys(after) as (keyof typeof after)[]).filter((k) => after[k] !== before[k]).map((field) => ({ field, before: before[field], after: after[field] }));
      if (changes.length === 0) return this.thing(p.id);
      this.s.db.run('UPDATE bookings_things SET name = ?, kind = ?, place = ?, count = ?, notes = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', after.name, after.kind, after.place, after.count, after.notes, this.s.now(), this.s.actor.name, p.id);
      this.recordThing(p.id, after.name, 'updated', 'modifié', changes);
      return this.thing(p.id);
    });
  }

  retireThing(id: string, retired: boolean): SharedThing {
    return this.s.tx(() => {
      const before = this.thingRow(id);
      if ((before.retired_at !== null) === retired) return this.thing(id);
      const now = this.s.now();
      this.s.db.run('UPDATE bookings_things SET retired_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', retired ? now : null, now, this.s.actor.name, id);
      this.recordThing(id, before.name, retired ? 'retired' : 'restored', retired ? 'retiré de la liste' : 'remis dans la liste');
      return this.thing(id);
    });
  }

  /* ------------------------------------------------------------------ Réservations */

  list(p: { from?: string | undefined; to?: string | undefined; projectId?: string | undefined; itemId?: string | undefined; seriesId?: string | undefined }): Booking[] {
    const asked: [string, SqlValue | undefined][] = [['b.end_at > ?', p.from], ['b.start_at < ?', p.to], ['b.project_id = ?', p.projectId], ['b.item_id = ?', p.itemId], ['b.series_id = ?', p.seriesId]];
    const kept = asked.filter((a): a is [string, SqlValue] => a[1] !== undefined);
    return this.told(this.s.db.all<SlotRow>(`${SLOT}${kept.map(([where]) => ` AND ${where}`).join('')} ORDER BY b.start_at, t.name, b.id`, ...kept.map(([, value]) => value)));
  }

  /** `also` : autres dates réservées en une fois ; le nombre rendu est alors le plus petit de toutes. */
  free(first: Span, except?: string, also: readonly Span[] = []): ThingFree[] {
    const spans = [first, ...also];
    const problem = spans.map(spanProblem).find((p) => p !== null);
    if (problem) throw new PosError('VALIDATION', problem);
    const things = this.s.db.all<{ id: string; count: number }>('SELECT id, count FROM bookings_things WHERE retired_at IS NULL');
    const taken = spans.map((span) => ({ span, byThing: perThing(this.during(span, except)) }));
    return things.map((t) => ({ thingId: t.id, free: Math.max(0, t.count - Math.max(...taken.map(({ span, byThing }) => mostTaken((byThing.get(t.id) ?? []).map(takenOf), span)))) }));
  }

  save(p: SaveInput): ApiResult<'bookings.save'> {
    const problem = spanProblem(p);
    if (problem) throw new PosError('VALIDATION', problem);
    return this.s.tx(() => {
      const before = p.id === undefined ? null : this.slotRow(p.id);
      if (before) {
        this.assertChangeable(before);
        if (before.rev !== p.rev) throw new PosError('CONFLICT', `Cette réservation ${OUTDATED}`, { currentRev: before.rev });
      }
      const thing = this.bookable(p, before);
      this.assertItem(p, before);
      const { others, free } = this.takenAt(thing, p, p.id);
      if (free < p.quantity && !p.anyway && !p.restoring) return { saved: null, clashes: this.told(others), free };
      const id = before?.id ?? this.insert(p, (p.restoring && p.seriesId) || null, (p.restoring && p.cancelledId && this.cancelled.get(p.cancelledId)) || undefined);
      if (before) this.s.db.run('UPDATE bookings_slots SET thing_id = ?, project_id = ?, item_id = ?, start_at = ?, end_at = ?, quantity = ?, label = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', thing.id, p.projectId, p.itemId, p.startAt, p.endAt, p.quantity, p.label, this.s.now(), this.s.actor.name, id);
      // Remise, elle n'est plus annulée : l'avis part avec ce geste.
      if (p.restoring && p.cancelledId) this.s.db.run('DELETE FROM booking_cancel_notices WHERE booking_id = ?', p.cancelledId);
      const after = this.slotRow(id);
      this.recordSlot(after, before ? 'updated' : 'created', before ? 'Réservation changée' : 'Réservé');
      // Passée d'un projet à un autre : le premier le dit aussi.
      if (before?.known_project && before.project_id !== after.project_id) this.recordSlot(before, 'left', 'Réservation passée hors du projet');
      return { saved: this.told([after])[0]!, clashes: [] };
    });
  }

  saveSeries(p: ApiParsedParams<'bookings.saveSeries'>): ApiResult<'bookings.saveSeries'> {
    const problem = seriesProblem(p.slots);
    if (problem) throw new PosError('VALIDATION', problem);
    return this.s.tx(() => {
      const thing = this.bookable(p, null);
      const kept: typeof p.slots = [];
      const taken: TakenSlot[] = [];
      for (const slot of p.slots) {
        this.assertItem({ projectId: p.projectId, itemId: slot.itemId }, null);
        const { others, free } = this.takenAt(thing, slot);
        if (free >= p.quantity) kept.push(slot);
        else taken.push({ startAt: slot.startAt, endAt: slot.endAt, free, clashes: this.told(others) });
      }
      if (taken.length > 0 && (p.ifTaken === 'ask' || (p.ifTaken === 'skip' && kept.length === 0))) return { saved: null, taken };
      const slots = p.ifTaken === 'anyway' ? p.slots : kept;
      const seriesId = slots.length > 1 ? this.s.newEntityId() : null;
      const ids = slots.map((slot) => this.insert({ thingId: p.thingId, quantity: p.quantity, label: p.label, projectId: p.projectId, ...slot }, seriesId));
      const rows = ids.map((id) => this.slotRow(id));
      for (const r of rows) this.recordSlot(r, 'created', 'Réservé');
      return { saved: this.told(rows), taken: p.ifTaken === 'skip' ? taken : [] };
    });
  }

  cancel(id: string): Booking {
    return this.s.tx(() => this.cancelRow(this.slotRow(id)));
  }

  /** Tout, ou rien : une seule réservation qui ne s'annule pas arrête le geste. */
  cancelSeries(id: string): Booking[] {
    return this.s.tx(() => {
      const from = this.slotRow(id);
      const rows = from.series_id === null ? [from] : this.s.db.all<SlotRow>(`${SLOT} AND b.series_id = ? AND (b.id = ? OR b.start_at > ?) ORDER BY b.start_at, b.id`, from.series_id, id, from.start_at);
      return rows.map((r) => this.cancelRow(r));
    });
  }

  /** Qui avait réservé ce qui vient d'être annulé ici : remise par « Annuler », la réservation reste à cette personne, qu'un conflit prévient (D-822). */
  private readonly cancelled = new Map<string, { name: string; member: string | null }>();

  private cancelRow(row: SlotRow, more?: Record<string, string>): Booking {
    const told = this.told([row])[0]!;
    if (told.may !== 'cancel') this.assertChangeable(row);
    const owner = this.ownerOf(row);
    this.s.db.run('DELETE FROM bookings_slots WHERE id = ?', row.id);
    this.cancelled.set(row.id, { name: row.created_by, member: row.created_by_member });
    this.recordSlot(row, 'cancelled', more ? 'Réservation annulée avec sa réunion' : 'Réservation annulée', more);
    // La réservation d'un autre membre, annulée par une personne qui n'en est pas l'auteure, laisse un avis à son auteure (EQ-6) : la réservation
    // effacée ne lui reviendrait pas autrement, surtout sans projet (son Journal ne se partage pas). L'annulation avec une réunion est déjà dite.
    if (!more && owner !== null && !told.mine && (this.s.teamIdOf?.(this.s) ?? null) !== null) {
      this.s.db.run(
        'INSERT INTO booking_cancel_notices (id, booking_id, for_member, by_name, title, span, at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        newId(), row.id, owner, this.s.actor.name, thingText(row.thing_name, row.quantity), spanText(spanOf(row)), this.s.now(),
      );
    }
    return told;
  }

  /** Avis des réservations de la personne d'ici annulées par quelqu'un d'autre, qu'elle n'a pas encore écartés (EQ-6). */
  cancelledForMe(): { id: string; title: string; when: string; byName: string }[] {
    if ((this.s.teamMemberIdOf?.(this.s) ?? null) === null) return [];
    const rows = this.s.db.all<{ id: string; booking_id: string }>('SELECT id, booking_id FROM booking_cancel_notices WHERE for_member IN (SELECT value FROM json_each(?)) AND booking_id NOT IN (SELECT id FROM bookings_slots) ORDER BY at, id', JSON.stringify([...this.ownIds()]));
    if (rows.length === 0) return [];
    // Ce qui a été annulé, quand et par qui se lit dans les envois signés de l'équipe (D-1210) : l'avis ne fait que le signaler.
    const mine = this.ownership();
    const things = new Map(this.s.db.all<{ id: string; name: string }>('SELECT id, name FROM bookings_things').map((t) => [t.id, t.name]));
    const gone = new Map(
      historySteps(this.s.service<TeamHistory>(TEAM_HISTORY_SERVICE, () => NO_TEAM_HISTORY).writes(['bookings_slots'])).flatMap(({ write, before, after }) =>
        after === null && before !== null && !write.mine && mine({ created_by: textOf(before, 'created_by'), created_by_member: typeof before.created_by_member === 'string' ? before.created_by_member : null }) ? [[write.id, { before, by: write.by }] as const] : [],
      ),
    );
    return rows.flatMap((r) => {
      const found = gone.get(r.booking_id);
      if (!found) return [];
      const { before, by } = found;
      return [{ id: r.id, title: thingText(things.get(textOf(before, 'thing_id')) ?? 'Matériel ou salle', Number(before.quantity)), when: spanText({ startAt: textOf(before, 'start_at'), endAt: textOf(before, 'end_at') }), byName: by }];
    });
  }

  /** « J'ai vu » : l'avis s'efface pour tout le monde. On n'écarte que les siens. */
  dismissCancelNotice(id: string): void {
    this.s.tx(() => this.s.db.run('DELETE FROM booking_cancel_notices WHERE id = ? AND for_member IN (SELECT value FROM json_each(?))', id, JSON.stringify([...this.ownIds()])));
  }

  /* ------------------------------------------------------------------ Réservations d'avant l'équipe (D-1210) */

  /**
   * Réservations à venir de la personne d'ici que l'équipe ne connaît pas, alors qu'elle connaît la salle : elle y paraît libre. Leur motif a été écrit pour
   * soi (D-808) : rien ne part sans son accord.
   */
  hiddenFromTeam(): Booking[] {
    if ((this.s.teamMemberIdOf?.(this.s) ?? null) === null) return [];
    const who = this.who();
    const mine = this.ownership();
    const rows = this.s.db.all<SlotRow>(`${SLOT} AND t.retired_at IS NULL AND b.end_at > ? ORDER BY b.start_at, t.name, b.id`, this.localNow());
    return this.told(rows.filter((r) => mine(r) && !who.isShared('bookings_slots', r.id) && who.isShared('bookings_things', r.thing_id)));
  }

  /** Les montre à toute l'équipe. `busy` : « Occupé » remplace le motif, ici aussi. */
  showToTeam(busy: boolean): Booking[] {
    return this.s.tx(() => {
      const shown = this.hiddenFromTeam().filter((b) => b.may === 'change');
      for (const b of shown) {
        this.s.db.run('UPDATE bookings_slots SET label = ?, created_by_member = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', busy ? BUSY_LABEL : b.label, this.creatorId(), this.s.now(), this.s.actor.name, b.id);
        this.recordSlot(this.slotRow(b.id), 'shown', 'Réservation montrée à l’équipe');
      }
      return shown;
    });
  }

  /** Réservations à venir de la personne d'ici dont la salle ou le matériel a été retiré de la liste : son avis (EQ-8). */
  inRetired(): Booking[] {
    const rows = this.s.db.all<SlotRow>(`${SLOT} AND t.retired_at IS NOT NULL AND b.end_at > ? ORDER BY b.start_at, t.name, b.id`, this.localNow());
    const alone = (this.s.teamIdOf?.(this.s) ?? null) === null;
    return this.told(rows).filter((b) => alone || b.mine);
  }

  /* ------------------------------------------------------------------ Réunion déplacée (D-821) */

  /** Réservations déplacées ici et pas encore dites à l'écran, avec la place qu'elles ont reçue. */
  private moved = new Map<string, Span>();

  /** La réunion a changé de jour. Dans la transaction de son écriture : la réservation suit, même si la salle est prise ce jour-là ; le conflit se dit. */
  followDate(item: Item, before: Item, undo: boolean): void {
    this.follow(item, undo, (def, row) => {
      const from = meetingDate(def, before);
      const to = meetingDate(def, item);
      if (!isIsoDate(from) || !isIsoDate(to)) return null;
      const span = movedToDay(spanOf(row), from, to);
      // « Annuler » ne ramène que ce que le déplacement avait emmené : une salle prise ce jour-là pour préparer la réunion y reste.
      return span && (!undo || this.cameFrom(row.id, to, from)) ? { span, days: { from, to } } : null;
    });
  }

  followHours(meeting: Item, before: MeetingHours | null, after: MeetingHours | null): void {
    if (!before || !after) return;
    this.follow(meeting, false, (def, row) => {
      const day = meetingDate(def, meeting);
      const span = isIsoDate(day) ? movedToHours(spanOf(row), day, before, after) : null;
      return span && { span };
    });
  }

  /** Cette réservation a-t-elle suivi sa réunion d'un jour à l'autre ? */
  private cameFrom(id: string, from: string, to: string): boolean {
    return !!this.s.db.get(`SELECT 1 AS x FROM events WHERE entity_id = ? AND action = 'booking.moved' AND json_extract(data, '$.from') = ? AND json_extract(data, '$.to') = ? LIMIT 1`, id, from, to);
  }

  private follow(item: Item, undo: boolean, next: (def: MethodDefinition, row: SlotRow) => { span: Span; days?: { from: string; to: string } } | null): void {
    const rows = this.s.db.all<SlotRow>(`${SLOT} AND b.item_id = ? AND b.project_id = ? ORDER BY b.start_at, b.id`, item.id, item.projectId);
    if (rows.length === 0) return;
    const def = this.s.projects.methodOf(this.s.projects.get(item.projectId));
    if (!findType(def, item.typeKey)?.traits.includes('meeting')) return;
    for (const row of rows) {
      const move = next(def, row);
      if (!move) continue;
      const { span, days } = move;
      this.s.db.run('UPDATE bookings_slots SET start_at = ?, end_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', span.startAt, span.endAt, this.s.now(), this.s.actor.name, row.id);
      this.recordSlot(this.slotRow(row.id), 'moved', 'Réservation déplacée avec sa réunion', days);
      if (undo) this.moved.delete(row.id);
      else this.moved.set(row.id, span);
    }
  }

  takeMoved(): Booking[] {
    const moved = this.moved;
    this.moved = new Map();
    // Un geste annulé en entier, ou une réservation changée depuis : il n'y a plus rien à dire.
    const rows = [...moved].flatMap(([id, span]) => this.s.db.all<SlotRow>(`${SLOT} AND b.id = ? AND b.start_at = ? AND b.end_at = ?`, id, span.startAt, span.endAt));
    return this.told(rows.sort((a, b) => (a.start_at < b.start_at ? -1 : 1)));
  }

  /** Réservations annulées ici avec leur réunion, et pas encore dites à l'écran. */
  private released = new Map<string, Booking>();

  /** La réunion vient d'être annulée : ses réservations pas encore finies s'annulent avec elle, et la salle est de nouveau libre pour les autres. */
  releaseCancelled(item: Item, before: Item): void {
    const rows = this.s.db.all<SlotRow>(`${SLOT} AND b.item_id = ? AND b.project_id = ? AND b.end_at > ? ORDER BY b.start_at, b.id`, item.id, item.projectId, this.localNow());
    if (rows.length === 0) return;
    const def = this.s.projects.methodOf(this.s.projects.get(item.projectId));
    const cancelled = (i: Item): boolean => stateCategory(def, i.typeKey, i.state) === 'cancelled';
    if (!findType(def, item.typeKey)?.traits.includes('meeting') || !cancelled(item) || cancelled(before)) return;
    for (const row of rows) this.released.set(row.id, this.cancelRow(row, { cause: 'meeting' }));
  }

  takeReleased(): Booking[] {
    const released = this.released;
    this.released = new Map();
    // Le geste a pu être défait en entier ensuite : seul le Journal, défait avec lui, dit ce qui a vraiment été annulé avec la réunion.
    return [...released.values()].filter((b) => this.s.db.get(`SELECT 1 AS x FROM events WHERE entity_id = ? AND action = 'booking.cancelled' AND json_extract(data, '$.cause') = 'meeting'`, b.id));
  }

  /* ------------------------------------------------------------------ Conflits (D-822) */

  conflicts(): BookingClash[] {
    const now = this.localNow();
    const clashing = this.list({ from: now }).filter((b) => b.clash);
    const alone = (this.s.teamIdOf?.(this.s) ?? null) === null;
    return clashing
      .filter((b) => alone || b.mine)
      .map((booking) => ({ booking, others: clashing.filter((o) => o.id !== booking.id && o.thingId === booking.thingId && overlaps(o, booking)) }));
  }

  /* ------------------------------------------------------------------ Lectures */

  /** Heure du lieu, comme les réservations. */
  private localNow(): string {
    const now = new Date(this.s.now());
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }

  /** La chose demandée, si elle se réserve. */
  private bookable(p: Pick<SaveInput, 'thingId' | 'quantity' | 'projectId' | 'restoring'>, before: SlotRow | null): ThingRow {
    const thing = this.thingRow(p.thingId);
    // Remise après « Annuler », elle retrouve sa place, même si la fiche a changé depuis.
    if (!p.restoring && thing.retired_at !== null && before?.thing_id !== thing.id) throw new PosError('VALIDATION', `« ${thing.name} » n’est plus dans la liste : il ne se réserve plus.`);
    if (!p.restoring && p.quantity > thing.count) throw new PosError('VALIDATION', `« ${thing.name} » : ${thing.count === 1 ? 'il n’y en a qu’un exemplaire' : `il n’y en a que ${thing.count}`}.`);
    const refused = p.projectId === null ? null : this.writeRefusal(p.projectId);
    if (refused) throw refused;
    return thing;
  }
  private assertItem(p: Pick<SaveInput, 'projectId' | 'itemId' | 'restoring'>, before: SlotRow | null): void {
    if (p.itemId === null) return;
    if (p.projectId === null) throw new PosError('VALIDATION', 'Une tâche se choisit avec son projet.');
    // Le lien déjà là se garde : son élément est peut-être à la corbeille.
    if (p.restoring || (before?.item_id === p.itemId && before.project_id === p.projectId)) return;
    if (!this.s.db.get('SELECT 1 AS x FROM items WHERE id = ? AND project_id = ? AND deleted_at IS NULL', p.itemId, p.projectId)) throw new PosError('NOT_FOUND', 'Cet élément n’est plus dans le projet.');
  }
  private takenAt(thing: ThingRow, span: Span, except?: string): { others: SlotRow[]; free: number } {
    const others = this.during(span, except).filter((r) => r.thing_id === thing.id);
    return { others, free: Math.max(0, thing.count - mostTaken(others.map(takenOf), span)) };
  }
  private insert(
    p: Pick<SaveInput, 'thingId' | 'projectId' | 'itemId' | 'startAt' | 'endAt' | 'quantity' | 'label'>,
    seriesId: string | null,
    made: { name: string; member: string | null } = { name: this.s.actor.name, member: this.creatorId() },
  ): string {
    const id = this.s.newEntityId();
    const now = this.s.now();
    const by = this.s.actor.name;
    this.s.db.run(
      'INSERT INTO bookings_slots (id, thing_id, project_id, item_id, start_at, end_at, quantity, label, series_id, created_at, created_by, created_by_member, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ...[id, p.thingId, p.projectId, p.itemId, p.startAt, p.endAt, p.quantity, p.label, seriesId, now, made.name, made.member, now, by],
    );
    return id;
  }

  /** Identité stable de la personne de cet ordinateur : son identifiant de membre ; `null` hors d'une équipe, où seul le nom est écrit (D-857). */
  private creatorId(): string | null {
    return this.s.teamMemberIdOf?.(this.s) ?? null;
  }
  private who(): TeamWho {
    return this.s.service<TeamWho>(TEAM_WHO_SERVICE, () => NO_TEAM_WHO);
  }
  /** La personne d'ici : son membre, même après son départ, et son profil, que la 0.10.8 à la 0.10.10 écrivaient hors d'une équipe. */
  private ownIds(): Set<string> {
    const me = this.creatorId();
    return new Set([this.s.actor.id, ...(me === null ? [] : [me]), ...this.who().members().flatMap((m) => (m.me ? [m.id] : []))]);
  }
  /**
   * Cette réservation est-elle à la personne d'ici ? Par l'identité stable. À défaut (réservation d'avant, ou écrite avec le profil d'un autre ordinateur)
   * par le nom, sauf si c'est celui d'un autre membre.
   */
  private ownership(): (r: Pick<SlotRow, 'created_by' | 'created_by_member'>) => boolean {
    const own = this.ownIds();
    const others = this.who().members().filter((m) => !m.me);
    const members = new Set(others.map((m) => m.id));
    const names = new Set(others.map((m) => memberNameKey(m.name)));
    const byName = (name: string): boolean => name === this.s.actor.name && !names.has(memberNameKey(name));
    return ({ created_by: name, created_by_member: id }) => (id !== null && (own.has(id) || members.has(id)) ? own.has(id) : byName(name));
  }
  /** Membre à qui est cette réservation ; `null` : son nom n'est celui d'aucun, ou de plusieurs. */
  private ownerOf(r: Pick<SlotRow, 'created_by' | 'created_by_member'>): string | null {
    const members = this.who().members();
    if (members.some((m) => m.id === r.created_by_member)) return r.created_by_member;
    const named = members.filter((m) => memberNameKey(m.name) === memberNameKey(r.created_by));
    return named.length === 1 ? named[0]!.id : null;
  }

  private countOf = (p: { kind: ThingKind; count: number }): number => (p.kind === 'room' ? 1 : p.count);

  private thingRow(id: string): ThingRow {
    const row = this.s.db.get<ThingRow>('SELECT * FROM bookings_things WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce matériel ou cette salle n’existe plus.');
    return row;
  }
  private thing(id: string): SharedThing {
    return this.toldThing(this.thingRow(id), this.s.db.get<{ n: number }>(`SELECT count(*) AS n ${FROM} AND b.thing_id = ? AND b.end_at > ?`, id, this.localNow())!.n);
  }
  private toldThing(r: ThingRow, upcoming: number): SharedThing {
    return { id: r.id, name: r.name, kind: r.kind, place: r.place, count: r.count, notes: r.notes, materialId: r.material_id, retired: r.retired_at !== null, upcoming, rev: r.rev };
  }

  private slotRow(id: string): SlotRow {
    const row = this.s.db.get<SlotRow>(`${SLOT} AND b.id = ?`, id);
    if (!row) throw new PosError('NOT_FOUND', 'Cette réservation n’existe plus.');
    return row;
  }
  private during(span: Span, except?: string): SlotRow[] {
    return this.s.db.all<SlotRow>(`${SLOT} AND b.end_at > ? AND b.start_at < ? AND b.id <> ? ORDER BY b.start_at, b.id`, span.startAt, span.endAt, except ?? '');
  }

  /** Une réservation est en trop si, à un moment, il faudrait plus d'exemplaires qu'il n'y en a : ses voisines hors de la période lue comptent aussi. */
  private told(rows: readonly SlotRow[]): Booking[] {
    if (rows.length === 0) return [];
    let from = rows[0]!.start_at;
    let to = rows[0]!.end_at;
    for (const r of rows) {
      if (r.start_at < from) from = r.start_at;
      if (r.end_at > to) to = r.end_at;
    }
    const counts = new Map(this.s.db.all<{ id: string; count: number }>('SELECT id, count FROM bookings_things').map((t) => [t.id, t.count]));
    const clashing = new Set<string>();
    for (const [thing, near] of perThing(this.during({ startAt: from, endAt: to }))) for (const id of overbooked(near.map(takenOf), counts.get(thing)!)) clashing.add(id);
    const mine = this.ownership();
    const may = new Map<string, Booking['may']>();
    // Projet absent d'ici : encore chez un autre, ou effacé partout, rien ne le dit. Seuls la personne qui a réservé et un administrateur libèrent alors la salle.
    const mayRelease = (r: SlotRow): boolean => mine(r) || this.s.service<PortfolioSharingOf>(PORTFOLIO_SHARING_SERVICE, () => () => 'none')() === 'admins';
    const mayOf = (r: SlotRow): Booking['may'] => {
      if (r.project_id === null) return 'change';
      if (r.known_project === null) return mayRelease(r) ? 'cancel' : null;
      if (!may.has(r.project_id)) may.set(r.project_id, this.mayTouch(r.project_id));
      const found = may.get(r.project_id)!;
      return found === null && this.isClosed(r.project_id) && mayRelease(r) ? 'cancel' : found;
    };
    return rows.map((r) => ({
      id: r.id,
      thingId: r.thing_id,
      thingName: r.thing_name,
      thingKind: r.thing_kind,
      ...spanOf(r),
      quantity: r.quantity,
      label: r.label,
      project: r.project_id === null ? null : r.known_project === null ? 'unknown' : { id: r.known_project, name: r.project_name, code: r.project_code },
      item: r.known_item === null ? null : { id: r.known_item, ref: r.item_ref, title: r.item_title },
      itemId: r.item_id,
      createdBy: r.created_by,
      mine: mine(r),
      seriesId: r.series_id,
      may: mayOf(r),
      clash: clashing.has(r.id),
      rev: r.rev,
    }));
  }

  private writeRefusal(projectId: string): PosError | null {
    try {
      this.s.projects.assertWritable(this.s.projects.get(projectId));
    } catch (e) {
      if (PosError.is(e)) return e;
      throw e;
    }
    return this.mayWrite(projectId) ? null : new PosError('FORBIDDEN', 'Vous avez ce projet en lecture : sa réservation se lit seulement.');
  }
  /**
   * Projet à la corbeille ou clôturé : sa réservation ne se change plus, mais elle s'annule. Sans cette issue, un projet effacé garderait
   * la salle prise pour toujours.
   */
  private mayTouch(projectId: string): Booking['may'] {
    const refused = this.writeRefusal(projectId);
    // Un projet prêté demande une confirmation au moment du geste : rien n'est encore refusé.
    if (refused === null || (refused.details as { reason?: string } | undefined)?.reason === LENT_CONFIRMATION_REQUIRED) return this.mayWrite(projectId) ? 'change' : null;
    return this.isClosed(projectId) && this.mayWrite(projectId) ? 'cancel' : null;
  }
  private isClosed(projectId: string): boolean {
    const project = this.s.projects.get(projectId);
    return project.status !== 'active' || !!project.deletedAt;
  }
  private mayWrite(projectId: string): boolean {
    return hasTeamRight({ teamRights: this.s.teamRightsOf?.(this.s, projectId) ?? undefined });
  }
  private assertChangeable(r: SlotRow): void {
    if (r.project_id === null) return;
    if (r.known_project === null) throw new PosError('FORBIDDEN', `Cette réservation est d’un projet qui n’est pas sur cet ordinateur. Demandez à ${r.created_by}, ou à un administrateur de l’équipe, de l’annuler.`);
    const refused = this.writeRefusal(r.project_id);
    if (refused) throw refused;
  }

  /* ------------------------------------------------------------------ Journal */

  private recordThing(id: string, name: string, action: string, said: string, changes: { field: string; before: unknown; after: unknown }[] = []): void {
    this.s.record({ projectId: null, entityKind: 'shared_thing', entityId: id, action: `shared_thing.${action}`, ...(changes.length ? { changes } : {}), data: { title: name, summary: `« ${name} » ${said}` } });
  }
  private recordSlot(r: SlotRow, action: string, said: string, more: Record<string, string> = {}): void {
    const title = thingText(r.thing_name, r.quantity);
    // Le Journal d'un projet fermé ou supprimé ne reçoit plus rien : l'annulation s'écrit alors dans celui de l'espace.
    const project = r.known_project !== null && this.writeRefusal(r.known_project) === null ? r.known_project : null;
    this.s.record({ projectId: project, entityKind: 'booking', entityId: r.id, action: `booking.${action}`, data: { title, summary: `${said} : ${title}, ${spanText(spanOf(r))}`, ...more } });
  }
}
