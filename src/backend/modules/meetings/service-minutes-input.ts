/**
 * Réunions — données du compte rendu au jour de la réunion : éléments relus, parole, écarts et fraîcheur du brouillon (US-053).
 */
import { liveEvent } from '../../workspace/aside-events';
import type { MeetingTypeConfig, MinutesDayState, MinutesDraft, MinutesMode, MinutesSection, MinutesSourceInfo } from '../../../core/contracts/api/meetings';
import type { Item, Project, UnreadableItem } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { findType, findWorkflow, roleField, stateCategory } from '../../../core/domain/method-model';
import { withoutUndoneMoves } from '../../../core/domain/undone-moves';
import { jsonEqual } from '../../../core/domain/canonical';
import { unreadableNames } from '../../../core/domain/unreadable-items';
import { fingerprintMinutesSource } from '../../../core/meetings/fingerprint';
import { dayStateChanges, type AgendaLift, type MinutesInput } from '../../../core/meetings/minutes';
import { notedParticipants } from '../../../core/meetings/noted-participants';
import { effectiveMinutesMode, joinSpoken, type EffectiveMode, type SpokenSource } from '../../../core/meetings/spoken';
import { meetingDate } from '../../../core/meetings/preparation';
import { sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import { joinedOf, readCaptureTiming, readSpokenTranscripts, type SpokenTranscript } from './spoken';
import { partialSpokenSentence } from '../../../core/contracts/api/recordings';
import { entriesForCapture, SESSION_LOG_MAX_ENTRIES, sessionMarks, type SessionCaptureTiming, type SessionLogEntry, type SessionLogKind } from '../../../core/meetings/session-log';
import { AGENDA_LINK_KIND, ASSISTANT_SOURCE_KIND, type DayGap, MEETING_SOURCE_KIND, type MeetingContext, dayGapSentence, partialSource } from './service-support';
import { MeetingServiceBase } from './service-base';

/** Couche des données du compte rendu du service des réunions (voir `service.ts`). */
export abstract class MeetingMinutesInput extends MeetingServiceBase {
  /**
   * Mémoire bornée des textes du brouillon par révision (R-48, lot L4.6, MA48-9) : base de la fusion à
   * trois points faite **ici**, au poste qui enregistre. Propre à la session (le service est rattaché à
   * elle par `session.service`) — réouverture ou réalignement de l'espace : la base est oubliée, la
   * fusion demandée est refusée `CONFLICT` et le brouillon rechargé, jamais écrasé en silence.
   * `MINUTES_BASE_KEEP` dernières révisions par réunion ; écrite à chaque texte posé (enregistrement,
   * régénération).
   */
  protected readonly minutesBase = new Map<string, Map<number, MinutesSection[]>>();
  protected static readonly MINUTES_BASE_KEEP = 8;

  /** Texte du brouillon mémorisé à `rev` ; `null` : base introuvable (éviction, session neuve). */
  protected minutesBaseAt(meetingId: string, rev: number): MinutesSection[] | null {
    const found = this.minutesBase.get(meetingId)?.get(rev);
    return found ? found.map((s) => ({ ...s })) : null;
  }

  /** Mémorise le texte du brouillon à `rev` (borne : les `MINUTES_BASE_KEEP` dernières révisions). */
  protected rememberMinutesBase(meetingId: string, rev: number, sections: MinutesSection[]): void {
    let mem = this.minutesBase.get(meetingId);
    if (!mem) {
      mem = new Map();
      this.minutesBase.set(meetingId, mem);
    }
    mem.set(rev, sections.map((s) => ({ ...s })));
    const revs = [...mem.keys()].sort((a, b) => b - a);
    for (const r of revs.slice(MeetingMinutesInput.MINUTES_BASE_KEEP)) mem.delete(r);
  }

  /**
   * Objets reliés à la réunion pour chaque section `items` (genre configuré ou `AGENDA_LINK_KIND`). L'ordre du jour
   * part de la réunion ; les autres genres se lisent dans les deux sens : « issu de la réunion » et « décision prise en réunion » partent de l'élément.
   */
  protected linkedItemsBySection(c: { project: Project; meeting: Item }, meetingType: MeetingTypeConfig, includeDeleted = false): Map<string, Item[]> {
    const out = new Map<string, Item[]>();
    const links = new Map<string, Set<string>>();
    for (const sec of meetingType.sections) {
      if (sec.kind !== 'items' || !sec.items) continue;
      const kind = sec.items.linkKind ?? AGENDA_LINK_KIND;
      if (!links.has(kind)) {
        const ids = this.s.links
          .list({ projectId: c.project.id, itemId: c.meeting.id, kind })
          .filter((l) => kind !== AGENDA_LINK_KIND || l.fromId === c.meeting.id)
          .map((l) => (l.fromId === c.meeting.id ? l.toId : l.fromId));
        links.set(kind, new Set(ids));
      }
      const ids = [...links.get(kind)!];
      out.set(sec.key, ids.length ? this.s.items.listReadable({ projectId: c.project.id, ids, typeKeys: [sec.items.typeKey], includeDeleted }) : []);
    }
    return out;
  }

  /**
   * Fiches citées par la réunion qui ne se lisent pas (D-532) : liées, à l'ordre du jour, créées par ses propositions, ou décisions prises en
   * séance. Le compte rendu ne les reprendrait pas, ou pas en entier. Celles de la corbeille comptent si le texte se tire du jour de la réunion.
   */
  protected unreadableCited(c: MeetingContext): UnreadableItem[] {
    const kinds = new Set(this.meetingTypeFor(c).sections.flatMap((x) => (x.kind === 'items' && x.items ? [x.items.linkKind ?? AGENDA_LINK_KIND] : [])));
    const linked = this.s.links
      .list({ projectId: c.project.id, itemId: c.meeting.id })
      .flatMap((l) => (l.fromId === c.meeting.id && kinds.has(l.kind) ? [l.toId] : l.toId === c.meeting.id && l.kind === 'decided_in' ? [l.fromId] : []));
    const ids = [...linked, ...[...this.agenda(c.meeting.id).map((p) => p.itemId), ...this.minutesProposals(c).map((p) => p.resultItemId)].filter((id): id is string => !!id)];
    return ids.length ? this.s.items.unreadable({ projectId: c.project.id, ids, includeDeleted: this.meetingDayEnd(c) !== null }) : [];
  }

  /**
   * Mandat D-288, suites-cr (D-310 Q7) : éléments de l'ordre du jour passés à un état de catégorie « terminé » **pendant la
   * réunion**, lus de l'historique : changement d'état le jour de la réunion (date locale du poste ; toute date si la réunion
   * n'en a pas), postérieur à l'inscription du point, la réunion n'étant pas close à ce moment-là ; s'il tombe aussi dans la
   * fenêtre d'une autre réunion où l'élément est inscrit, rattaché par le journal de séance, sinon écarté. L'ordre est celui des heures
   * d'origine des événements (`at`), jamais le rang local. Le dernier changement
   * d'état de cette fenêtre compte ; un élément illisible est ignoré.
   */
  protected agendaLifts(c: MeetingContext): AgendaLift[] {
    const points = this.s.db.all<{ id: string; item_id: string | null; created_at: string }>(
      'SELECT id, item_id, created_at FROM meeting_agenda WHERE meeting_id = ? AND item_id IS NOT NULL ORDER BY position',
      c.meeting.id,
    );
    if (!points.length) return [];
    const transitions = (entityId: string) =>
      withoutUndoneMoves(this.s.db.all<{ seq: number; at: string; changes: string; data: string | null }>(`SELECT seq, at, changes, data FROM events WHERE entity_id = ? AND entity_kind = 'item' AND action = 'transitioned' AND ${liveEvent(this.s.db, 'events')} ORDER BY seq`, entityId).map((e) => ({ ...e, seq: Number(e.seq), entityId, action: 'transitioned', data: parseJson<unknown>(e.data ?? 'null', null) }))).map((e) => {
        const to = parseJson<{ field: string; after?: unknown }[]>(e.changes, []).find((ch) => ch.field === 'state')?.after;
        return { seq: e.seq, at: e.at, to: typeof to === 'string' ? to : null };
      });
    type Move = ReturnType<typeof transitions>[number];
    const before = (a: Move, b: Move) => a.at < b.at || (a.at === b.at && a.seq < b.seq);
    // Fenêtre « pendant la réunion » d'une réunion : son jour, après l'inscription du point, la réunion n'étant pas close.
    const windowOf = (meeting: Item, inscribedAt: string): ((move: Move) => boolean) => {
      const moves = transitions(meeting.id);
      const initial = findWorkflow(c.def, meeting.typeKey)?.initial ?? null;
      const day = meetingDate(c.def, meeting);
      return (move) => {
        if (move.at <= inscribedAt || (day !== null && toIsoDate(new Date(move.at)) !== day)) return false;
        const state = moves.filter((m) => before(m, move) && m.to !== null).at(-1)?.to ?? initial;
        const category = state === null ? null : stateCategory(c.def, meeting.typeKey, state);
        return category !== 'done' && category !== 'cancelled';
      };
    };
    const inThisMeeting = (move: Move, itemId: string): boolean => {
      // Relance 1 : l'élément est aussi inscrit à une autre réunion dont la fenêtre contient ce changement (deux comités le même
      // jour) : la levée n'est rattachée à cette réunion que si sa séance était la dernière tenue sur ce poste à ce moment-là
      // (journal de séance, même jour). Dans le doute, aucune ligne.
      const others = this.s.db.all<{ meeting_id: string; created_at: string }>('SELECT meeting_id, created_at FROM meeting_agenda WHERE item_id = ? AND meeting_id <> ?', itemId, c.meeting.id);
      const rival = others.some((o) => {
        const m = this.safeItem(o.meeting_id);
        return !!m && !m.deletedAt && windowOf(m, o.created_at)(move);
      });
      if (!rival) return true;
      const session = this.s.db.get<{ meeting_id: string; at: string }>('SELECT meeting_id, at FROM meeting_session_log WHERE at <= ? ORDER BY at DESC, seq DESC LIMIT 1', move.at);
      return session?.meeting_id === c.meeting.id && toIsoDate(new Date(session.at)) === toIsoDate(new Date(move.at));
    };
    const out: AgendaLift[] = [];
    for (const point of points) {
      const item = this.safeItem(point.item_id!);
      if (!item || item.deletedAt) continue;
      const during = windowOf(c.meeting, point.created_at);
      const last = transitions(item.id).filter(during).at(-1);
      if (!last?.to || stateCategory(c.def, item.typeKey, last.to) !== 'done' || !inThisMeeting(last, item.id)) continue;
      const wf = findWorkflow(c.def, item.typeKey);
      out.push({
        agendaId: point.id,
        itemId: item.id,
        ref: item.ref,
        typeLabel: findType(c.def, item.typeKey)?.label ?? item.typeKey,
        title: item.title,
        state: last.to,
        stateLabel: wf?.states.find((st) => st.key === last.to)?.label ?? last.to,
        on: toIsoDate(new Date(last.at)),
      });
    }
    return out;
  }

  /**
   * Mandat D-288, suites-cr (relance 2, D-311) : fin du jour de la réunion (minuit suivant, fuseau du poste), si ce jour est
   * passé ; `null` sans date ou tant que le jour n'est pas fini (l'état actuel est alors celui du jour).
   */
  protected meetingDayEnd(c: MeetingContext): string | null {
    const day = meetingDate(c.def, c.meeting)?.slice(0, 10);
    const m = day ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(day) : null;
    if (!m) return null;
    const end = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1).toISOString();
    return end <= this.s.now() ? end : null;
  }

  /**
   * Mandat D-288, suites-cr (relances 2 et 3, D-311) : un élément tel qu'il était à la fin du jour de la réunion (`end`),
   * reconstitué depuis son historique : titre, état, chaque champ et suppression, en partant de l'événement de création puis en
   * appliquant chaque changement dans l'ordre des heures d'origine (`at`, puis le rang à heure égale). Rien n'est deviné : une
   * donnée dont un changement ne part pas de la valeur connue, ou dont la chaîne n'aboutit pas à la valeur actuelle, garde sa
   * valeur actuelle ; sans événement de création, ou créé après ce jour, tout l'élément garde son état actuel. `item: null` :
   * l'élément n'existait pas (ou plus) à la fin du jour. `gap` : ce qui n'a pas pu être reconstitué, parmi ce que le compte
   * rendu affiche (`shown` : clés de champs affichées).
   */
  protected itemAtDayEnd(c: MeetingContext, item: Item, end: string, shown: ReadonlySet<string>): { item: Item | null; gap: DayGap | null } {
    const label = findWorkflow(c.def, item.typeKey)?.states.find((st) => st.key === item.state)?.label ?? item.state ?? 'sans état';
    const gap = (why: DayGap['why'], parts?: string[]): DayGap => ({ ref: item.ref, title: item.title, why, stateLabel: label, ...(parts ? { parts } : {}) });
    const events = this.s.db.all<{ at: string; action: string; changes: string; data: string | null }>(`SELECT at, action, changes, data FROM events WHERE entity_id = ? AND entity_kind = 'item' AND ${liveEvent(this.s.db, 'events')} ORDER BY at, seq`, item.id);
    const created = events.find((e) => e.action === 'created');
    if (!created) return item.deletedAt ? { item: null, gap: gap('deleted') } : { item, gap: gap('history') };
    if (created.at >= end) return item.deletedAt ? { item: null, gap: null } : { item, gap: gap('after') };
    const data = parseJson<{ title?: unknown; state?: unknown; fields?: Record<string, unknown> }>(created.data ?? '{}', {});
    const running = new Map<string, unknown>([
      ['title', data.title ?? null],
      ['state', data.state ?? null],
      ['deleted', false],
    ]);
    for (const [k, v] of Object.entries(data.fields ?? {})) running.set(`fields.${k}`, v ?? null);
    const atEnd = new Map(running);
    const broken = new Set<string>();
    const tracked = (f: string) => f === 'title' || f === 'state' || f.startsWith('fields.');
    for (const e of events) {
      if (e === created) continue;
      const set = (k: string, v: unknown) => {
        running.set(k, v);
        if (e.at < end) atEnd.set(k, v);
      };
      if (e.action === 'deleted' || e.action === 'restored') {
        if ((running.get('deleted') === true) === (e.action === 'deleted')) broken.add('deleted');
        set('deleted', e.action === 'deleted');
        continue;
      }
      for (const ch of parseJson<{ field: string; before?: unknown; after?: unknown }[]>(e.changes, [])) {
        if (!tracked(ch.field)) continue;
        if (!jsonEqual(ch.before ?? null, running.get(ch.field) ?? null)) broken.add(ch.field);
        set(ch.field, ch.after ?? null);
      }
    }
    const current = new Map<string, unknown>([
      ['title', item.title],
      ['state', item.state],
      ['deleted', !!item.deletedAt],
    ]);
    for (const [k, v] of Object.entries(item.fields)) current.set(`fields.${k}`, v ?? null);
    const keys = new Set([...running.keys(), ...current.keys()]);
    for (const k of keys) if (!jsonEqual(running.get(k) ?? null, current.get(k) ?? null)) broken.add(k);
    const value = (k: string) => (broken.has(k) ? (current.get(k) ?? null) : (atEnd.get(k) ?? null));
    if (value('deleted') === true) return { item: null, gap: broken.has('deleted') ? gap('deleted') : null };
    const type = findType(c.def, item.typeKey);
    const parts = [
      ...(broken.has('title') ? ['son titre'] : []),
      ...(broken.has('state') ? ['son état'] : []),
      ...[...broken].filter((k) => k.startsWith('fields.') && shown.has(k.slice(7))).map((k) => `le champ « ${type?.fields.find((f) => f.key === k.slice(7))?.label ?? k.slice(7)} »`),
    ];
    const out: Item = { ...item, fields: { ...item.fields }, deletedAt: null };
    let same = !item.deletedAt;
    for (const k of keys) {
      if (k === 'deleted') continue;
      const v = value(k);
      if (jsonEqual(v, current.get(k) ?? null)) continue;
      same = false;
      if (k === 'title') out.title = typeof v === 'string' ? v : item.title;
      else if (k === 'state') out.state = typeof v === 'string' ? v : null;
      else out.fields[k.slice(7)] = v as Item['fields'][string];
    }
    return { item: same ? item : out, gap: parts.length ? gap(parts.length === 1 && parts[0] === 'son état' ? 'history' : 'parts', parts) : null };
  }

  /** Clés des champs qu'une ligne du compte rendu affiche pour un type (champs à rôle et champs choisis par la section). */
  protected shownFields(c: MeetingContext, typeKey: string, chosen: string[] | undefined): Set<string> {
    const type = findType(c.def, typeKey);
    const roles = (['assignee', 'due', 'date'] as const).flatMap((r) => (roleField(type, r) ? [roleField(type, r)!.key] : []));
    return new Set([...roles, ...(chosen ?? [])]);
  }

  /**
   * Mandat D-288, suites-cr (relances 2 et 3, D-311) : objets des sections « éléments » (supprimés compris) et éléments créés par
   * une proposition de la réunion, tels qu'au jour de la réunion une fois ce jour passé, et ce qui n'a pas pu être reconstitué ;
   * `null` sans reconstitution (pas de date, jour en cours ou à venir).
   */
  protected itemsAtMeetingDay(
    c: MeetingContext,
    meetingType: MeetingTypeConfig,
    live: Map<string, Item[]>,
    resultItems: Map<string, Item>,
  ): { sectionItems: Map<string, Item[]>; resultItems: Map<string, Item>; gaps: DayGap[]; resultGaps: DayGap[] } | null {
    const end = this.meetingDayEnd(c);
    if (!end) return null;
    const gaps = new Map<string, DayGap>();
    const sectionItems = new Map<string, Item[]>();
    for (const [key, items] of live) {
      const chosen = meetingType.sections.find((x) => x.key === key)?.items?.fields;
      const kept: Item[] = [];
      for (const item of items) {
        const r = this.itemAtDayEnd(c, item, end, this.shownFields(c, item.typeKey, chosen));
        if (r.gap) gaps.set(item.id, r.gap);
        if (r.item) kept.push(r.item);
      }
      sectionItems.set(key, kept);
    }
    const rebuiltResults = new Map<string, Item>();
    const resultGaps: DayGap[] = [];
    for (const [id, item] of resultItems) {
      const r = this.itemAtDayEnd(c, item, end, this.shownFields(c, item.typeKey, undefined));
      // Un élément créé par la validation d'une proposition après la réunion est attendu : rien à dire.
      if (r.gap && r.gap.why !== 'after' && !gaps.has(id)) resultGaps.push(r.gap);
      rebuiltResults.set(id, r.item ?? item);
    }
    const byRef = (a: DayGap, b: DayGap) => a.ref.localeCompare(b.ref, 'fr', { numeric: true });
    return { sectionItems, resultItems: rebuiltResults, gaps: [...gaps.values()].sort(byRef), resultGaps: resultGaps.sort(byRef) };
  }

  /**
   * Mandat D-288, suites-cr (D-310 Q8) : texte des sections « éléments » gardé par le compte rendu, par clé (relevé à la
   * version 1, ou repris à la demande en régénérant) ; `null` avant la première publication.
   */
  protected dayItems(meetingId: string): { sections: Map<string, string>; gaps: DayGap[] } | null {
    const raw = this.s.db.get<{ day_items: string | null }>('SELECT day_items FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId)?.day_items;
    if (!raw) return null;
    // Relance 3 : `{ sections: [{ key, body }], gaps }` — les trous relevés à la version 1 sont gardés avec le texte.
    const kept = parseJson<{ sections?: { key: string; body: string }[]; gaps?: DayGap[] }>(raw, {});
    return { sections: new Map((kept.sections ?? []).map((x) => [x.key, x.body])), gaps: kept.gaps ?? [] };
  }

  /** Éléments créés par les propositions de la réunion (tels qu'aujourd'hui). */
  protected resultItemsOf(proposals: { resultItemId?: string | null }[]): Map<string, Item> {
    const out = new Map<string, Item>();
    for (const p of proposals) {
      const item = p.resultItemId ? this.safeItem(p.resultItemId) : null;
      if (item) out.set(item.id, item);
    }
    return out;
  }

  /**
   * Décisions reliées à la réunion par « décision prise en réunion » (`decided_in`, décision → réunion) qui ne viennent pas d'une
   * proposition de la réunion (FUN-N20, D-422) : celles-là sont déjà dites par leur proposition acceptée. Éléments supprimés écartés.
   */
  protected decidedHereOf(c: MeetingContext, resultItems: Map<string, Item>): Item[] {
    const ids = this.s.links
      .list({ projectId: c.project.id, itemId: c.meeting.id, kind: 'decided_in' })
      .filter((l) => l.toId === c.meeting.id && !resultItems.has(l.fromId))
      .map((l) => l.fromId);
    return [...new Set(ids)].map((id) => this.safeItem(id)).filter((i): i is Item => !!i && !i.deletedAt);
  }

  /** Propositions de la réunion, et celles qu'un assistant a rattachées à elle. */
  protected minutesProposals(c: MeetingContext) {
    return [
      ...this.s.proposals.list({ projectId: c.project.id, sourceKind: MEETING_SOURCE_KIND, sourceId: c.meeting.id }),
      ...this.s.proposals.list({ projectId: c.project.id, sourceKind: ASSISTANT_SOURCE_KIND, sourceId: c.meeting.id }),
    ];
  }

  /** Reconstitution au jour de la réunion des éléments liés et des éléments créés par ses propositions (voir `itemsAtMeetingDay`). */
  protected rebuiltAtMeetingDay(c: MeetingContext) {
    const meetingType = this.meetingTypeFor(c);
    return this.itemsAtMeetingDay(c, meetingType, this.linkedItemsBySection(c, meetingType, true), this.resultItemsOf(this.minutesProposals(c)));
  }

  /** Données de la réunion dont le brouillon est tiré : source unique de la génération et de l'empreinte. */
  protected minutesInput(c: MeetingContext, meetingType: MeetingTypeConfig, generalNotes: string): MinutesInput {
    const meetingId = c.meeting.id;
    // Propositions de la réunion, et celles qu'un assistant a rattachées à elle (source `ai`, espace individuel).
    const proposals = this.minutesProposals(c);
    // Les passages ne sont lus que si le texte parlé est repris (mode effectif « transcription »).
    let state = this.spokenState(meetingId);
    if (state.effective.mode === 'transcription') state = this.spokenState(meetingId, true);
    const partial = (state.joined.length ? state.joined : state.selected ? [state.selected] : []).flatMap((t) => (t.partialUntilMs === null || t.partialUntilMs === undefined ? [] : [`${state.joined.length ? `« ${t.fileName} » : ` : ''}${partialSpokenSentence(t.partialUntilMs)}`]));
    const resultItems = this.resultItemsOf(proposals);
    const lifts = this.agendaLifts(c);
    const decidedHere = this.decidedHereOf(c, resultItems);
    const participants = this.participants(meetingId);
    const noted = notedParticipants(findType(c.def, c.meeting.typeKey), c.meeting.fields, participants);
    const dayItems = this.dayItems(meetingId)?.sections ?? null;
    // Mandat D-288, suites-cr (relances 2 et 3, D-311) : avant la version 1, les sections « éléments » lisent les éléments tels
    // qu'au jour de la réunion (titre, état, champs ; supprimés depuis compris), jamais tels qu'au moment de la publication ;
    // après, le texte gardé (`dayItems`) les remplace. Les éléments créés par une proposition de la réunion sont toujours lus au
    // jour de la réunion (une levée le lendemain ne périme pas le brouillon).
    const rebuilt = this.itemsAtMeetingDay(c, meetingType, dayItems ? new Map() : this.linkedItemsBySection(c, meetingType, true), resultItems);
    const sectionItems = dayItems || !rebuilt ? this.linkedItemsBySection(c, meetingType) : rebuilt.sectionItems;
    return {
      method: c.def,
      meetingType,
      meeting: c.meeting,
      agenda: this.agenda(meetingId),
      participants,
      ...(noted ? { notedParticipants: noted } : {}),
      generalNotes,
      proposals,
      resultItems: rebuilt?.resultItems ?? resultItems,
      sectionItems,
      mode: state.effective.mode,
      spoken: state.effective.mode === 'transcription' ? (state.source ?? undefined) : undefined,
      // Mandat D-288, rd-4g (relance 2) : résumé par une IA d'une transcription partielle : le compte rendu le dit dans ses notes,
      // hors du texte transmis à l'IA (l'IA ne reçoit que la transcription).
      ...(state.effective.mode === 'ia' && partial.length ? { generalNotes: [generalNotes.trim(), ...partial].filter(Boolean).join('\n\n') } : {}),
      // Mandat D-288, ti-invitation (TI-5) : séance tenue dans l'outil d'un tiers → mention « sans source orale » sans texte parlé.
      ...(this.details(meetingId)?.modality === 'remote' ? { withoutSpokenSource: true } : {}),
      // Mandat D-288, suites-cr : levées pendant la réunion (Q7), état du jour gardé après la version 1 (Q8).
      ...(lifts.length ? { lifts } : {}),
      ...(dayItems?.size ? { dayItems } : {}),
      // FUN-N20 (D-422) : décisions inscrites avant la séance, enregistrées prises en séance.
      ...(decidedHere.length ? { decidedHere } : {}),
    };
  }

  /* ------------------------------------------------------------ Choix du compte rendu (C1) */

  /** Choix par défaut de la personne : celui de la réunion cochée « pour mes prochaines réunions » (jamais `ia`). */
  protected defaultMode(): MinutesMode | null {
    const r = this.s.db.get<{ mode: MinutesMode | null }>('SELECT mode FROM meeting_minutes_choice WHERE is_default = 1 AND mode IS NOT NULL ORDER BY updated_at DESC, rowid DESC LIMIT 1');
    return r?.mode && r.mode !== 'ia' ? r.mode : null;
  }

  /**
   * Mode effectif, enregistrement retenu et texte parlé de la réunion.
   * L'enregistrement retenu est celui du choix s'il porte une transcription, sinon le plus récent.
   */
  protected spokenState(meetingId: string, withSegments = false): {
    chosen: MinutesMode | null;
    defaultMode: MinutesMode | null;
    effective: EffectiveMode;
    transcripts: SpokenTranscript[];
    selected: SpokenTranscript | null;
    marks: { agendaId: string; startMs: number; origin?: 'session' }[];
    source: SpokenSource | null;
    /** Enregistrements réunis dans le compte rendu, dans leur ordre ; vide : un seul, le retenu. */
    joined: SpokenTranscript[];
    session: NonNullable<MinutesSourceInfo['session']> | null;
  } {
    const choice = this.choiceRow(meetingId);
    const chosen = choice?.mode ?? null;
    const defaultMode = this.defaultMode();
    const transcripts = readSpokenTranscripts(this.s.db, meetingId, withSegments);
    const wanted = joinedOf(choice?.joined_ids ?? null, transcripts);
    const joined = wanted.length > 1 ? wanted : [];
    const selected = (wanted.length === 1 ? wanted[0] : undefined) ?? transcripts.find((t) => t.recordingId === choice?.recording_id) ?? transcripts[transcripts.length - 1] ?? null;
    const order = new Map(this.agenda(meetingId).map((p, i) => [p.id, i]));
    const own = selected && this.spokenOf(meetingId, selected, order, withSegments);
    // Aucun enregistrement retenu : la séance se lit quand même (journal vide), comme avant.
    const session = own ? own.session : withSegments ? this.sessionOf(meetingId, null) : null;
    const effective = effectiveMinutesMode({ chosen, defaultMode, hasTranscript: selected !== null });
    const source = joined.length ? joinSpoken(joined.map((t) => (t === selected ? own! : this.spokenOf(meetingId, t, order, withSegments)).source)) : (own?.source ?? null);
    return { chosen, defaultMode, effective, transcripts, selected, marks: own?.marks ?? [], source, session, joined };
  }

  /** Texte parlé d'un enregistrement, avec ses repères (posés à la main, puis par la séance) et ses intervalles. */
  private spokenOf(meetingId: string, t: SpokenTranscript, order: ReadonlyMap<string, number>, withSegments: boolean) {
    const manual = this.s.db
      .all<{ agenda_id: string; start_ms: number }>('SELECT agenda_id, start_ms FROM meeting_spoken_marks WHERE meeting_id = ? AND recording_id = ?', meetingId, t.recordingId)
      .map((m) => ({ agendaId: m.agenda_id, startMs: Number(m.start_ms) }));
    // Mandat D-288, r2-seance (RD-2c) : repères posés par la séance, calculés à la lecture (jamais écrits), pour les points
    // sans repère manuel ni repère retiré ; seulement quand les passages sont lus (borne de la fin du texte).
    const session = withSegments ? this.sessionOf(meetingId, t.recordingId) : null;
    const fromSession = session?.capture
      ? sessionMarks(session.entries, session.capture, {
          agendaIds: [...order.keys()],
          endMs: t.segments.reduce((m, x) => Math.max(m, x.endMs), 0),
          manual: new Set(manual.map((m) => m.agendaId)),
          manualMs: new Set(manual.map((m) => m.startMs)),
          refused: new Set(session.refused),
        }).map((m) => ({ agendaId: m.agendaId, startMs: m.startMs, origin: 'session' as const }))
      : [];
    const marks: { agendaId: string; startMs: number; origin?: 'session' }[] = [...manual, ...fromSession].sort((a, b) => a.startMs - b.startMs || (order.get(a.agendaId) ?? 0) - (order.get(b.agendaId) ?? 0));
    const source: SpokenSource = {
      recordingId: t.recordingId,
      transcriptId: t.transcriptId,
      version: t.version,
      textSha256: t.textSha256,
      // Mandat D-288, rd-4g : un compte rendu préparé depuis une transcription partielle le dit, à la fin du texte reçu.
      segments: partialSource(t),
      marks: marks.map((m) => ({ agendaId: m.agendaId, startMs: m.startMs })),
      // Mandat D-288, r2-seance (RD-4f) : intervalles de la capture, seulement s'il y en a.
      ...(session?.capture?.gaps?.length ? { gaps: session.capture.gaps } : {}),
    };
    return { marks, source, session };
  }

  /* ------------------------------------------------------------ Journal de séance (mandat D-288, r2-seance) */

  protected sessionEntries(meetingId: string): SessionLogEntry[] {
    return this.s.db
      .all<{ at: string; kind: SessionLogKind; agenda_id: string | null; attachment_id: string | null; file_name: string | null; sha256: string | null; slide: number | null }>(
        'SELECT at, kind, agenda_id, attachment_id, file_name, sha256, slide FROM meeting_session_log WHERE meeting_id = ? ORDER BY seq DESC LIMIT ?',
        meetingId,
        SESSION_LOG_MAX_ENTRIES,
      )
      .reverse()
      .map((r) => ({ at: r.at, kind: r.kind, agendaId: r.agenda_id, attachmentId: r.attachment_id, fileName: r.file_name, sha256: r.sha256, slide: r.slide === null ? null : Number(r.slide) }));
  }

  /** Journal de la réunion, capture de l'enregistrement retenu (`null` : aucun, ou importé) et points au repère retiré. */
  protected sessionOf(meetingId: string, recordingId: string | null): NonNullable<MinutesSourceInfo['session']> {
    const capture: SessionCaptureTiming | null = recordingId ? readCaptureTiming(this.s.db, recordingId) : null;
    const refused = recordingId
      ? this.s.db.all<{ agenda_id: string }>('SELECT agenda_id FROM meeting_session_mark_refusals WHERE meeting_id = ? AND recording_id = ? ORDER BY refused_at, rowid', meetingId, recordingId).map((r) => r.agenda_id)
      : [];
    // Relance 1 (D5) : seules les entrées utiles à la capture retenue sont rendues ; sans capture (aucun enregistrement, son ou
    // transcription importés), aucune.
    return { entries: capture ? entriesForCapture(this.sessionEntries(meetingId), capture) : [], capture, refused };
  }

  /** Brouillon avec l'indicateur « données modifiées depuis la génération » pour l'écran. */
  protected draftWithFreshness(c: MeetingContext, meetingId: string): MinutesDraft | null {
    const draft = this.draft(meetingId);
    if (!draft) return null;
    const dayState = this.dayState(c, meetingId);
    const lost = this.unreadableCited(c).map((i) => `${unreadableNames([i])} : cette fiche ne se lit pas, ce brouillon ne la reprend pas ou pas en entier.`);
    const dayGaps = [...lost, ...this.dayGaps(c, meetingId, dayState)];
    return { ...draft, sourceChanged: this.draftSourceChanged(c, draft), ...(dayState ? { dayState } : {}), ...(dayGaps.length ? { dayGaps } : {}) };
  }

  /**
   * Mandat D-288, suites-cr (relance 2, D-311) : éléments dont l'état au jour de la réunion n'a pas pu être reconstitué, en
   * phrases (rien n'est deviné : l'état actuel est repris, ou celui gardé à la version 1).
   */
  protected dayGaps(c: MeetingContext, meetingId: string, dayState: MinutesDayState | null): string[] {
    if (dayState?.retaken) return [];
    const rebuilt = this.rebuiltAtMeetingDay(c);
    // Après la version 1 : les trous relevés ce jour-là (texte gardé), jamais recalculés sur les liens d'aujourd'hui.
    const kept = dayState ? (this.dayItems(meetingId)?.gaps ?? []) : null;
    return [...(kept ? kept.map((g) => dayGapSentence(g, true)) : (rebuilt?.gaps ?? []).map((g) => dayGapSentence(g, false))), ...(rebuilt?.resultGaps ?? []).map((g) => dayGapSentence(g, false))];
  }


  /**
   * Mandat D-288, suites-cr (D-310 Q8) : état des éléments liés gardé depuis la version 1, et ce qui a changé depuis, en mots.
   * `null` avant la première publication.
   */
  protected dayState(c: MeetingContext, meetingId: string): MinutesDayState | null {
    const kept = this.s.db.get<{ day_items: string | null; day_items_at: string | null }>('SELECT day_items, day_items_at FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId);
    if (!kept?.day_items || !kept.day_items_at) return null;
    const v1 = this.s.db.get<{ published_at: string }>('SELECT published_at FROM meeting_minutes WHERE meeting_id = ? AND version = 1', meetingId);
    const input = this.minutesInput(c, this.meetingTypeFor(c), this.details(meetingId)?.general_notes ?? '');
    const known = new Map<string, Item>();
    for (const items of input.sectionItems?.values() ?? []) for (const i of items) known.set(i.ref, i);
    const changes = dayStateChanges(input, (ref) => {
      const item = known.get(ref);
      if (!item) return null;
      return { title: item.title, state: findWorkflow(c.def, item.typeKey)?.states.find((st) => st.key === item.state)?.label ?? item.state };
    });
    return { since: kept.day_items_at, retaken: v1?.published_at !== kept.day_items_at, changes };
  }

  /** Brouillon périmé : les données de la réunion ont changé depuis sa génération (`false` sans empreinte : brouillon ancien). */
  protected draftSourceChanged(c: MeetingContext, draft: MinutesDraft): boolean {
    if (!draft.sourceFingerprint) return false;
    const meetingType = this.meetingTypeFor(c);
    const input = this.minutesInput(c, meetingType, this.details(c.meeting.id)?.general_notes ?? '');
    return fingerprintMinutesSource(input, sha256) !== draft.sourceFingerprint;
  }

  /** Texte de la dernière génération gardé avec le brouillon (r1-regen) ; `null` : brouillon ancien, sans base. */
  protected generatedBase(meetingId: string): MinutesSection[] | null {
    const r = this.s.db.get<{ generated_sections: string | null }>('SELECT generated_sections FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId);
    return r?.generated_sections ? parseJson<MinutesSection[]>(r.generated_sections, []) : null;
  }

  /**
   * Mandat D-288, suites-cr (D-310 Q8) : pose l'état gardé par le compte rendu, puis relève à nouveau l'empreinte du brouillon
   * (à jour) : l'état gardé remplace l'état actuel dans la source, sans quoi le brouillon serait aussitôt dit « modifié ».
   */
  protected keepDayItems(c: MeetingContext, meetingId: string, dayItems: string, at: string): void {
    this.s.db.run('UPDATE meeting_minutes_drafts SET day_items = ?, day_items_at = ? WHERE meeting_id = ?', dayItems, at, meetingId);
    if (!this.draft(meetingId)?.sourceFingerprint) return;
    const input = this.minutesInput(c, this.meetingTypeFor(c), this.details(meetingId)?.general_notes ?? '');
    this.s.db.run('UPDATE meeting_minutes_drafts SET source_fingerprint = ? WHERE meeting_id = ?', fingerprintMinutesSource(input, sha256), meetingId);
  }

  /**
   * `write` change un nom de personne dans la réunion. Compte rendu déjà validé : il garde le nom du jour, et son brouillon, à jour avant, le reste.
   * Pas encore validé : le brouillon écrit toujours l'ancien nom, il est à régénérer.
   */
  keepingPublished(meeting: { id: string; deleted_at: string | null }, write: () => void): void {
    const draft = meeting.deleted_at === null && this.s.db.get('SELECT 1 AS x FROM meeting_minutes WHERE meeting_id = ?', meeting.id) ? this.draft(meeting.id) : null;
    const c = draft?.sourceFingerprint ? this.context(meeting.id) : null;
    const fresh = c !== null && draft !== null && !this.draftSourceChanged(c, draft);
    write();
    if (!fresh) return;
    const input = this.minutesInput(c, this.meetingTypeFor(c), this.details(meeting.id)?.general_notes ?? '');
    this.s.db.run('UPDATE meeting_minutes_drafts SET source_fingerprint = ? WHERE meeting_id = ?', fingerprintMinutesSource(input, sha256), meeting.id);
  }

  /**
   * Sections « éléments » du brouillon telles que générées (texte de la dernière génération, sinon texte du brouillon pour un
   * brouillon ancien), en JSON `[{ key, body }]` ; `null` si le type de réunion n'en a pas.
   */
  protected dayItemsOfDraft(meetingId: string, draft: MinutesDraft): { key: string; body: string }[] | null {
    const generated = this.generatedBase(meetingId) ?? draft.sections;
    const items = generated.filter((x) => x.kind === 'items').map((x) => ({ key: x.key, body: x.body }));
    return items.length ? items : null;
  }
}
