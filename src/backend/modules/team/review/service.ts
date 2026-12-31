/**
 * « À vérifier » (D-537) : ce que la réunion des changements n'a pas pu décider toute seule, dit en clair, et réglé par la personne. Le registre
 * (D-532) garde les désaccords ; rien n'est recopié ici, sauf ce que la personne a lu. Un choix est une saisie ordinaire : jugée par les droits,
 * envoyée à l'équipe, inscrite au Journal.
 */
import type { Project } from '../../../../core/contracts/entities';
import { TEAM_REVIEW_MAX, type TeamReviewAction, type TeamReviewEntry, type TeamReviewValue, type TeamReviewView } from '../../../../core/contracts/api/team-review';
import { PosError } from '../../../../core/contracts/errors';
import type { TeamCell, TeamRow, TeamScope } from '../../../../core/contracts/team';
import { MILESTONE_DECISION_LABELS } from '../../../../core/decisions';
import { jsonEqual } from '../../../../core/domain/canonical';
import { newId, UUID_PATTERN } from '../../../../core/domain/ids';
import { findType } from '../../../../core/domain/method-model';
import { twinKey } from '../../../../core/domain/method-twin';
import { isProjectTrashed, projectWriteRefusal } from '../../../../core/domain/project-trash';
import type { TeamMemberState } from '../../../../core/team/acts';
import { RULES } from '../../../../core/team/editions';
import { memberNameKey } from '../../../../core/team/names';
import { knewOp, type OpRef } from '../../../../core/team/merge';
import { projectRight, type ProjectRight } from '../../../../core/team/rights/judge';
import { isErased } from '../../../../core/team/rights/marks';
import { TEAM_RUBRICS, teamProfileRight, teamRightAtLeast, type TeamCellRight, type TeamRubric } from '../../../../core/team/profiles';
import { isByItself, isSealedTable } from '../../../../core/team/sealed';
import { rowWord } from './words';
import { rubricOfTraits } from '../../../../core/team/rights/rubrics';
import { authoredColumns, hasOwnId, PROJECT_TABLE_RULES } from '../../../../core/team/rights/tables';
import { hasSoundValues } from '../../../../core/team/rights/values';
import { NO_TIMESHEETS_NOTE, TIME_ENTRIES_MAX, TIMESHEETS_NOTE_SERVICE, type TimesheetsNotePort } from '../../../../core/timesheets';
import { formatAmount, roundAmount } from '../../../../core/finance/format';
import { formatDateFr } from '../../../../core/domain/dates';
import { STRICT_ROLE_NOTE, strictRoles } from '../../../../core/domain/decider-who';
import { pushTo } from '../../../../core/domain/grouping';
import { decisionPlace } from '../../../../core/quality/reserve-follow';
import { dbStamp, quoteIdent as q } from '../../../db/sqlite';
import { sha256 } from '../../../util/hash';
import type { WorkspaceSession } from '../../../workspace/session';
import { ADMINS } from '../changes/admin-scope';
import { daysLaidAside } from '../changes/arrival';
import type { ExchangedTable, Row, Value } from '../changes/catalog';
import type { AsideOp, TeamChanges } from '../changes/engine';
import { cellId, foldRow, type Write } from '../changes/fold';
import { keyText, keyValues, type OpHeader } from '../changes/register';
import { teamChangesOf } from '../changes/service';
import { projectOf } from '../changes/time-scope';
import { teamPort } from '../members/ports';
import { portfolioSharing } from '../portfolio-sharing';
import { doublesOf } from '../rights/doubles';
import { myRights, namesOf } from '../rights/gate';
import { teamHere } from '../rights/port';
import { ReviewTexts, shorten, splitCell, together } from './texts';

/** Où est une entrée. `of` : table échangée, ou la sorte de saisie refusée ; `cell` : première case du groupe. */
type Place = readonly [kind: 'cell' | 'gone' | 'aside' | 'lot' | 'unsent' | 'milestone' | 'late' | 'arrival' | 'double', scope: string, of: string, key: string, cell: string];
const idOf = (p: Place): string => JSON.stringify(p);
const markOf = (...parts: unknown[]): string => sha256(JSON.stringify(parts)).slice(0, 32);

interface ConflictLine {
  scope: string;
  tbl: string;
  key: string;
  cell: string;
  shown: string;
  others: string;
}
interface AsideLine {
  scope: string;
  tbl: string;
  key: string;
  reason: string;
  hidden: number;
  wanted: string;
  shown: string;
}
interface Decision {
  id: string;
  project_id: string;
  phase_key: string | null;
  point_key: string | null;
  kind: keyof typeof MILESTONE_DECISION_LABELS;
  comment: string | null;
  decided_by: string;
  decided_at: string;
}
/** Une entrée, et de quoi la régler. */
interface Found {
  place: Place;
  entry: TeamReviewEntry;
  /** Ce qui, en changeant, la montre de nouveau à qui l'avait lue. `entry.mark` dit plus : tout ce que la personne avait sous les yeux. */
  lasting: string;
  project: Project | null;
  /** Pour `late` : temps à ajouter, et ce qui était déjà décidé. */
  late?: { free: LateHour[]; settled: Settled };
}
type LateLot = OpRef & { memberId: string; at: string; stamp: string };
type LateHour = { itemId: string; day: string; quantity: number; unit: string; key: string; lot: LateLot; away: boolean };
type Settled = Record<string, string>;
const settledWith = (before: Settled, hours: readonly LateHour[]): string => JSON.stringify({ ...before, ...Object.fromEntries(hours.map((h) => [h.key, h.lot.stamp])) });
const HOURS = 'timesheets_entries';
type IsRead = (id: string, lasting: string) => boolean;
const CHANGED = 'Cette saisie a changé depuis : relisez la liste avant de choisir.';
const SUMMARY_MAX = 120;
const DAYS_MAX = 300;
const quoted = (text: string): string => (text === '' ? 'vide' : `« ${shorten(text.replace(/\s+/g, ' '), SUMMARY_MAX)} »`);

export class TeamReview {
  private readonly texts: ReviewTexts;
  private readonly changes: TeamChanges;
  constructor(private readonly s: WorkspaceSession) {
    this.texts = new ReviewTexts(s);
    this.changes = teamChangesOf(s);
  }

  view(itemId?: string): TeamReviewView {
    const all = this.find().map((f) => f.entry).filter((e) => itemId === undefined || e.itemId === itemId);
    all.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? -1 : 1));
    return { entries: all.slice(0, TEAM_REVIEW_MAX), total: all.length, mine: all.filter((e) => (e.mine || e.kind === 'late') && e.actions.length > 0).length };
  }

  /* ---------------------------------------------------------------- Trouver */

  /** Relue par le bandeau, l'onglet et chaque fiche ouverte : tant que la base n'a pas changé, la même réponse sert à tous. */
  private last: { stamp: string; found: Found[] } | null = null;
  private find(): Found[] {
    if (!this.changes.register.writer()) return [];
    const stamp = dbStamp(this.s.db);
    if (this.last?.stamp !== stamp) this.last = { stamp, found: this.search() };
    return this.last.found;
  }
  private search(): Found[] {
    const read = new Map(this.s.db.all<{ id: string; mark: string }>('SELECT id, mark FROM team_review_read').map((r) => [r.id, r.mark]));
    const isRead: IsRead = (id, lasting) => [lasting, REDONE].includes(read.get(id) ?? '');
    const found = [...this.conflicts(), ...this.kept(), ...this.lostAdditions(), ...this.asides(), ...this.refused(isRead), ...this.late(), ...this.milestones(), ...this.arrival()];
    // Un projet à la corbeille n'attend plus rien ; tout revient avec lui.
    return found.filter(({ entry, lasting, project }) => !isRead(entry.id, lasting) && !(project && isProjectTrashed(project)));
  }

  private table(name: string): ExchangedTable {
    return this.changes.catalog.byName.get(name)!;
  }
  private rowOf(table: string, key: string): Row | null {
    const t = this.table(table);
    return this.s.db.get<Row>(`SELECT * FROM ${q(table)} WHERE ${t.key.map((c) => `${q(c)} = ?`).join(' AND ')}`, ...keyValues(key)) ?? null;
  }
  private keyRow(table: string, key: string): Row {
    const values = keyValues(key);
    return Object.fromEntries(this.table(table).key.map((c, i) => [c, values[i] ?? null]));
  }
  /** La ligne d'après les saisies retenues, même si elle ne se montre pas ici. */
  private foldedRow(scope: string, table: string, key: string): Row {
    const { register } = this.changes;
    return { ...this.keyRow(table, key), ...foldRow(this.table(table), register.counted(scope, table, key, register.writes(scope, table, key)), register.text).values };
  }

  /** Portées dont la personne peut régler quelque chose : ce que les administrateurs s'échangent attend les administrateurs. */
  private openScopes(): Map<string, string | null> {
    return new Map(this.changes.register.scopes().filter((x) => x.key !== ADMINS || this.isAdmin()).map((x) => [x.key, x.project ?? ('id' in x.scope ? x.scope.id : null)]));
  }
  private isAdmin(): boolean {
    return portfolioSharing(this.s) === 'admins';
  }
  private project(id: string | null): Project | null {
    return id !== null && this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', id) ? this.s.projects.get(id) : null;
  }
  /** Pourquoi la personne ne peut pas régler cette ligne ici, ou `null`. Le droit exact se juge de toute façon à l'écriture. */
  private refusalToSettle(project: Project | null, table: string, row: Row, cells: readonly string[] = [], right: TeamCellRight = 'edit'): string | null {
    if (this.table(table).scope === 'admins') return this.isAdmin() ? null : 'Seuls les administrateurs de l’équipe peuvent la régler.';
    if (!project) return null;
    // Clôturer ou rouvrir un projet se règle aussi quand il est clôturé.
    const closed = table === 'projects' && cells.includes('status') ? null : projectWriteRefusal(project);
    if (closed !== null) return closed;
    const mine = myRights(this.s, project.id);
    if (!mine || mine.owner) return null;
    if (table === 'projects' && cells.some((c) => splitCell(c).column === 'role_assignments' && strictRoles(this.s.projects.methodOf(project)).has(splitCell(c).key ?? ''))) return STRICT_ROLE_NOTE;
    const rule = PROJECT_TABLE_RULES[table];
    const wanted = cells.some((c) => rule?.hides?.includes(c)) ? 'delete' : right;
    const has = (r: TeamRubric): boolean => teamRightAtLeast(mine.rights[r], wanted);
    const rubrics = this.rubricsOf(project, table, row);
    const ok = !cells.some((c) => rule?.ownerColumns?.includes(c)) && (rubrics === null ? TEAM_RUBRICS.some(has) : rubrics.every(has));
    return ok ? null : 'Votre accès à ce projet ne permet pas de la régler.';
  }
  /** Rubriques d'une ligne ; `null` : rien ne dit laquelle. */
  private rubricsOf(project: Project, table: string, row: Row): TeamRubric[] | null {
    const place = PROJECT_TABLE_RULES[table]?.place;
    if (place?.at === 'rubric') return [place.rubric];
    const typeOf = (id: Value | undefined): Value => (typeof id === 'string' ? (this.s.db.get<{ t: string }>('SELECT type_key AS t FROM items WHERE id = ?', id)?.t ?? null) : null);
    const types = place?.at === 'item' ? place.columns.map((c) => typeOf(row[c])) : place?.at === 'type' && !place.via ? [row[place.column] ?? null] : [];
    const method = this.s.projects.methodOf(project);
    const known = types.flatMap((t) => (t === null ? [] : [rubricOfTraits(findType(method, String(t))?.traits ?? [])]));
    return known.length === 0 ? null : known;
  }

  private said(scope: string, ref: OpRef, text: string): TeamReviewValue {
    const op = this.changes.register.op(scope, ref);
    const memberId = op?.memberId ?? '';
    return {
      key: `${ref.deviceId}:${ref.seq}`,
      text,
      memberName: teamHere(this.s)?.state.listMembers().find((m) => m.id === memberId)?.name ?? null,
      mine: memberId === this.changes.register.writer()?.memberId,
      at: op?.at ?? '',
    };
  }
  /** Valeur d'une case dans un lot ; `null` : le lot ne l'écrit pas. */
  private written(scope: string, ref: OpRef, table: string, key: string, cell: string): { value: Value } | null {
    const row = this.changes.register.rowsOf(scope, ref).find((r) => r.table === table && keyText(r.key) === key);
    const c = row?.cells.find((x) => cellId(x) === cell);
    return c ? { value: this.valueOf(c) } : null;
  }
  private valueOf(c: TeamCell): Value {
    // La marque d'un contenu effacé ne se montre pas.
    return 'large' in c ? this.changes.register.text(c.large) : isErased(c.value) ? null : c.value;
  }
  private who(v: TeamReviewValue): string {
    return v.mine ? 'vous' : (v.memberName ?? 'une personne de l’équipe');
  }

  private together(shown: TeamReviewValue, others: readonly TeamReviewValue[]): string {
    const people = [...new Set([shown, ...others].map((v) => this.who(v)))].sort((a, b) => Number(b === 'vous') - Number(a === 'vous'));
    return people.length === 1 ? `Saisie en même temps sur deux ordinateurs par ${people[0]}.` : `Saisie en même temps par ${people.slice(0, -1).join(', ')} et ${people.at(-1)}.`;
  }

  /** Colonnes qui n'ont de sens qu'ensemble : un seul désaccord, sous la première. */
  private groupOf(t: ExchangedTable, cell: string): readonly string[] {
    return t.together.get(cell) ?? [cell];
  }

  private conflicts(): Found[] {
    const scopes = this.openScopes();
    const groups = new Map<string, ConflictLine[]>();
    for (const c of this.s.db.all<ConflictLine>("SELECT scope, tbl, key, cell, shown, others FROM team_conflicts WHERE cell <> '' ORDER BY scope, tbl, key, cell")) {
      if (!scopes.has(c.scope)) continue;
      const id = idOf(['cell', c.scope, c.tbl, c.key, this.groupOf(this.table(c.tbl), c.cell)[0]!]);
      pushTo(groups, id, c);
    }
    const settling = new Set<string>();
    const all = [...groups.values()];
    for (const [first] of all as [ConflictLine][]) {
      const row = this.rowOf(first.tbl, first.key);
      if (row && !this.texts.isComputed(first.tbl, this.project(scopes.get(first.scope)!), row, first.cell)) settling.add(JSON.stringify([first.scope, first.tbl, first.key]));
    }
    return all.flatMap((lines) => {
      const [first] = lines as [ConflictLine];
      const { scope, tbl, key } = first;
      const row = this.rowOf(tbl, key);
      if (!row || this.isTrashed(tbl, row)) return [];
      // Le nom d'un membre se règle par un administrateur seul : les autres n'ont rien à y faire.
      if (tbl === 'people' && first.cell === 'name' && this.memberOf(key) && !this.isAdmin()) return [];
      const t = this.table(tbl);
      const project = this.project(scopes.get(scope)!);
      const group = this.groupOf(t, first.cell);
      const cells = lines.map((l) => l.cell).sort((a, b) => group.indexOf(a) - group.indexOf(b));
      const shownRef = JSON.parse(first.shown) as OpRef;
      const refs = new Map(lines.flatMap((l) => (JSON.parse(l.others) as OpRef[]).map((r) => [`${r.deviceId}:${r.seq}`, r])));
      const text = (read: (cell: string) => Value, against: (cell: string) => Value): string =>
        together(cells.map((c) => ({ cell: c, text: this.texts.value(tbl, project, row, c, read(c), against(c)) })));
      const here = (c: string): Value => this.shownValue(row, c);
      const from = (ref: OpRef) => (c: string): Value => this.written(scope, ref, tbl, key, c)?.value ?? null;
      const shown = this.said(scope, shownRef, text(here, from([...refs.values()].reduce((a, b) => (this.sameStart(here(first.cell), from(b)(first.cell)) < this.sameStart(here(first.cell), from(a)(first.cell)) ? b : a)))));
      const others = [...refs.values()].map((ref) => this.said(scope, ref, text(from(ref), here))).sort((a, b) => (a.at < b.at ? 1 : -1));
      const label = [...new Set(cells.map((c) => this.texts.label(tbl, project, row, c)))].join(', ');
      const frozen = cells.some((c) => t.frozen.has(splitCell(c).column));
      // Deux méthodes publiées sous le même nom court : une seule entrée, chez la personne dont la méthode a changé de nom.
      const renamed = tbl === 'method_versions' && frozen ? this.renamedMethod(key, others.filter((o) => o.mine).map((o) => from(refs.get(o.key)!)('checksum'))) : null;
      if (tbl === 'method_versions' && frozen && (renamed === null || !cells.includes('definition'))) return [];
      const computed = this.texts.isComputed(tbl, project, row, first.cell);
      // Une valeur calculée suit le choix fait sur ce dont elle dépend ; déjà juste, elle n'a rien à demander.
      if (computed && (settling.has(JSON.stringify([scope, tbl, key])) || !this.texts.isStale(tbl, project, row, first.cell))) return [];
      const subject = this.texts.subject(tbl, row);
      const barred = frozen ? null : this.refusalToSettle(project, tbl, row, cells);
      const actions: TeamReviewAction[] = frozen ? ['seen'] : barred !== null ? [] : computed ? ['recompute'] : ['shown', 'other'];
      return [
        this.make(['cell', scope, tbl, key, group[0]!], markOf(shownRef, [...refs.keys()].sort()), project, subject, {
          kind: 'value',
          field: label,
          message: renamed ?? `${frozen
            ? 'Deux personnes l’ont écrit en même temps. Le premier texte reste : celui-ci ne se change plus.'
            : computed
              ? 'Cette valeur est calculée. Deux saisies faites en même temps l’ont calculée différemment.'
              : `${this.together(shown, others)} La plus récente est affichée.`}${barred === null ? '' : ` ${barred}`}`,
          shown,
          others,
          at: [shown, ...others].reduce((a, v) => (v.at > a ? v.at : a), ''),
          mine: shown.mine || others.some((o) => o.mine),
          actions,
        }),
      ];
    });
  }
  /** Longueur du début commun : un long texte se montre à partir de sa première différence, avec qui que ce soit. */
  private sameStart(a: Value, b: Value): number {
    const [x, y] = [String(a ?? ''), String(b ?? '')];
    let at = 0;
    while (at < x.length && x[at] === y[at]) at += 1;
    return at;
  }
  private shownValue(row: Row, cell: string): Value {
    const { column, key } = splitCell(cell);
    const raw = row[column] ?? null;
    if (key === null || raw === null) return key === null ? raw : null;
    const held = (JSON.parse(String(raw)) as Record<string, unknown>)[key];
    return held === undefined ? null : JSON.stringify(held);
  }
  private isTrashed(table: string, row: Row): boolean {
    const { trash } = this.table(table);
    if (trash !== null && (row[trash] ?? null) !== null) return true;
    return typeof row.item_id === 'string' && this.s.db.get('SELECT 1 AS x FROM items WHERE id = ? AND deleted_at IS NOT NULL', row.item_id) !== undefined;
  }

  private kept(): Found[] {
    const scopes = this.openScopes();
    return this.s.db.all<Omit<ConflictLine, 'cell'>>('SELECT scope, tbl, key, shown, others FROM team_review_kept').flatMap((k) => {
      const row = scopes.has(k.scope) ? this.rowOf(k.tbl, k.key) : null;
      if (!row) return [];
      const trashed = this.isTrashed(k.tbl, row);
      const t = this.table(k.tbl);
      const writes = this.changes.register.writes(k.scope, k.tbl, k.key);
      const removals = (JSON.parse(k.others) as OpRef[]).flatMap((r) => writes.filter((w) => w.deviceId === r.deviceId && w.seq === r.seq));
      // Suppression refusée depuis : l'avis n'a plus d'objet.
      if (removals.length === 0) return [];
      // Le désaccord ne nomme que la dernière écriture, souvent la suppression elle-même : ce qui l'a retenue est ce qu'elle n'avait pas vu.
      const isWork = (w: Write): boolean => !w.cleaning && (w.kind === 'insert' || w.kind === 'update') && w.cells.some((c) => c.column !== t.trash && !t.quiet.has(c.column));
      const work = writes.filter((w) => !removals.includes(w) && isWork(w) && removals.every((d) => !knewOp(d, w) && !knewOp(w, d)));
      const by = removals.map((w) => this.said(k.scope, w, ''));
      const keepers = work.map((w) => this.said(k.scope, w, ''));
      // Les personnes en cause suffisent : les autres n'ont rien perdu.
      if (![...by, ...keepers].some((v) => v.mine)) return [];
      const project = this.project(scopes.get(k.scope)!);
      const names = (all: readonly TeamReviewValue[]): string => [...new Set(all.map((v) => this.who(v)))].join(', ') || 'une personne de l’équipe';
      if (trashed) return this.goneAnyway(k, writes, keepers, project);
      const message = keepers.length > 0 && keepers.every((v) => v.mine) && by.every((v) => !v.mine)
        ? `Supprimé par ${names(by)} pendant que vous le modifiiez. Votre travail est gardé : l’élément est resté.`
        : names(by) === names(keepers)
          ? 'Supprimé sur un de vos ordinateurs, mais modifié au même moment sur un autre. L’élément est resté.'
          : `Supprimé par ${names(by)}, mais modifié au même moment par ${names(keepers)}. L’élément est resté.`;
      const canDelete = k.tbl === 'items' && this.refusalToSettle(project, k.tbl, row, [], 'delete') === null;
      const lasting = markOf(by.map((v) => v.key));
      const last = writes.at(-1)!;
      return [
        this.make(['gone', k.scope, k.tbl, k.key, ''], markOf(lasting, last.deviceId, last.seq), project, this.texts.subject(k.tbl, row), {
          kind: 'removed',
          message,
          at: [...by, ...keepers].reduce((a, v) => (v.at > a ? v.at : a), ''),
          mine: true,
          actions: canDelete ? ['seen', 'delete'] : ['seen'],
        }, lasting),
      ];
    });
  }

  /** Supprimé après que le travail de la personne l'avait retenu : elle l'apprend, même si elle avait rangé l'avis qui le disait gardé. */
  private goneAnyway(k: Omit<ConflictLine, 'cell'>, writes: readonly Write[], keepers: readonly TeamReviewValue[], project: Project | null): Found[] {
    const place: Place = ['gone', k.scope, k.tbl, k.key, 'corbeille'];
    const { trash } = this.table(k.tbl);
    const row = this.rowOf(k.tbl, k.key)!;
    const last = writes.findLast((w) => w.cells.some((c) => c.column === trash && this.valueOf(c) !== null));
    if (k.tbl !== 'items' || !last || !keepers.some((v) => v.mine)) return [];
    const by = this.said(k.scope, last, '');
    if (by.mine) return [];
    return [
      this.make(place, markOf('trashed', by.key), project, this.texts.subject(k.tbl, row), {
        kind: 'removed',
        message: `${by.memberName ?? 'Une personne de l’équipe'} a supprimé cet élément malgré votre modification. Il est dans la corbeille du projet.`,
        at: by.at,
        mine: true,
        actions: ['seen'],
      }),
    ];
  }

  /** Ce que la personne ajoutait à une fiche pendant qu'une autre la supprimait : la fiche est partie avec. */
  private lostAdditions(): Found[] {
    const { register } = this.changes;
    const mineHere = register.writer()!.memberId;
    const scopes = this.openScopes();
    const removals = new Map<string, Write | undefined>();
    const lost = new Map<string, { scope: string; item: string; projectId: string; words: Set<string>; by: TeamReviewValue }>();
    for (const [table, word] of ADDITIONS) {
      const rows = this.s.db.all<{ scope: string; device_id: string; seq: number; id: string; item: string; project_id: string }>(
        // L'ordre est imposé : partir des fiches de la corbeille, jamais de toutes les lignes échangées.
        `SELECT r.scope, r.device_id, r.seq, x.id, i.id AS item, i.project_id FROM items i CROSS JOIN ${q(table)} x ON x.item_id = i.id
         CROSS JOIN team_rows r ON r.tbl = '${table}' AND r.key = json_array(x.id) AND r.kind IN ('insert', 'update')
         CROSS JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq
         WHERE i.deleted_at IS NOT NULL AND o.member_id = ? AND o.state = 'accepted' AND o.method NOT LIKE 'trash.%'${this.table(table).trash === null ? '' : ` AND x.${q(this.table(table).trash!)} IS NULL`}`,
        mineHere,
      );
      for (const r of rows) {
        if (!scopes.has(r.scope)) continue;
        const key = keyText([r.item]);
        const place = `${r.scope} ${r.item}`;
        if (!removals.has(place)) removals.set(place, register.writes(r.scope, 'items', key).findLast((w) => w.cells.some((c) => c.column === 'deleted_at' && this.valueOf(c) !== null)));
        const removal = removals.get(place);
        const added = register.writes(r.scope, table, keyText([r.id])).find((w) => w.deviceId === r.device_id && w.seq === r.seq);
        if (!removal || !added || knewOp(removal, added) || knewOp(added, removal)) continue;
        const by = this.said(r.scope, removal, '');
        if (by.mine) continue;
        const at = lost.get(r.item) ?? { scope: r.scope, item: r.item, projectId: r.project_id, words: new Set<string>(), by };
        at.words.add(word);
        lost.set(r.item, at);
      }
    }
    return [...lost.values()].map(({ scope, item, projectId, words, by }) => {
      const what = [...words].join(' et ');
      return this.make(['gone', scope, 'items', keyText([item]), 'ajouts'], markOf(by.key), this.project(projectId), this.texts.subject('items', { id: item }), {
        kind: 'removed',
        message: `${by.memberName ?? 'Une personne de l’équipe'} a supprimé cet élément pendant que vous y travailliez. Il est dans la corbeille du projet, avec ${what}.`,
        at: by.at,
        mine: true,
        actions: ['seen'],
      });
    });
  }

  private renamedMethod(key: string, checksums: readonly Value[]): string | null {
    const [short, version] = keyValues(key);
    const name = checksums.flatMap((sum) => this.s.db.get<{ name: string }>('SELECT name FROM method_versions WHERE method_key = ? AND version = ?', twinKey(String(short), String(sum)), version)?.name ?? [])[0];
    return name === undefined ? null : `L’équipe avait déjà une méthode de même nom court et de même version. La vôtre s’appelle maintenant « ${name} », et vos projets la suivent toujours.`;
  }

  private asides(): Found[] {
    const scopes = this.openScopes();
    const me = this.changes.register.writer()?.memberId;
    // « twin » : la même chose saisie deux fois, une seule se montre ; « taken » : identifiant d'un autre projet. Rien à en faire, sauf
    // d'une demande : elle disparaît en entier.
    return this.s.db.all<AsideLine>("SELECT scope, tbl, key, reason, hidden, wanted, shown FROM team_aside WHERE (reason NOT IN ('twin', 'taken') OR (reason = 'twin' AND tbl = 'portfolio_requests')) AND tbl <> 'events'").flatMap((a) => {
      if (!scopes.has(a.scope)) return [];
      const authors = this.s.db.all<{ m: string; at: string }>(
        "SELECT o.member_id AS m, max(o.at) AS at FROM team_rows r JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq WHERE r.scope = ? AND r.tbl = ? AND r.key = ? AND o.state = 'accepted' GROUP BY o.member_id",
        a.scope,
        a.tbl,
        a.key,
      );
      if (!authors.some((x) => x.m === me)) return [];
      // Un numéro ou un nom déjà pris ne regarde que la personne qui l'a donné, et ne se redit pas tant qu'il ne change plus.
      const taken = a.reason === 'number' || a.reason === 'text' ? this.giver(a) : null;
      if (taken !== null && !taken.mine) return [];
      const project = this.project(scopes.get(a.scope)!);
      const row = this.rowOf(a.tbl, a.key);
      if (row && this.isTrashed(a.tbl, row)) return [];
      // Un numéro du Journal qui n'est pas encore là : rien que la personne ait saisi.
      if (a.reason === 'reference' && a.wanted === '{}') return [];
      const known = row ?? this.foldedRow(a.scope, a.tbl, a.key);
      return [
        this.make(['aside', a.scope, a.tbl, a.key, ''], markOf(a.reason, a.wanted, a.shown), project, this.texts.subject(a.tbl, known), {
          kind: 'moved',
          message: this.asideText(a, known),
          at: taken?.at ?? authors.reduce((x, y) => (y.at > x ? y.at : x), ''),
          mine: true,
          actions: ['seen'],
        }),
      ];
    });
  }
  /** Qui a donné ce numéro ou ce nom : la dernière saisie qui l'écrit, sinon la création. */
  private giver(a: AsideLine): TeamReviewValue | null {
    const writes = this.changes.register.writes(a.scope, a.tbl, a.key);
    const columns = Object.keys(JSON.parse(a.shown) as Row);
    const w = (a.reason === 'text' ? writes.findLast((x) => x.cells.some((c) => c.key === undefined && columns.includes(c.column))) : undefined) ?? writes.find((x) => x.kind === 'insert');
    return w ? this.said(a.scope, w, '') : null;
  }
  private asideText(a: AsideLine, row: Row): string {
    const wanted = JSON.parse(a.wanted) as Row;
    const shown = JSON.parse(a.shown) as Row;
    if (a.reason === 'number' || a.reason === 'text') {
      const column = 'ref' in shown ? 'ref' : (Object.keys(shown).find((c) => !['relative_path', 'file_name'].includes(c)) ?? '');
      const [before, now] = [wanted[column], shown[column]];
      return typeof now === 'number'
        ? `Le numéro ${String(before)} était déjà pris par une saisie plus ancienne : c’est maintenant le ${now}.`
        : `« ${String(before)} » était déjà pris par une saisie plus ancienne : c’est maintenant « ${String(now)} ».${a.tbl === 'items' ? this.sameAnswer(a.key) : ''}`;
    }
    if (a.reason === 'twin') return 'Votre demande n’est pas montrée : une autre demande est déjà devenue ce projet.';
    if (a.reason === 'cycle') return a.tbl === 'links' ? 'Cette dépendance n’est pas montrée : avec une autre, ajoutée au même moment, elle tournerait en rond.' : 'Deux rattachements faits au même moment tournaient en rond : le plus récent est retiré.';
    if (a.reason === 'parent') return 'Votre saisie n’est pas montrée : ce dont elle fait partie a été retiré. Elle revient si l’élément revient.';
    if (a.reason === 'reference') {
      const columns = Object.keys(wanted).map((c) => this.texts.label(a.tbl, null, row, c));
      return `${[...new Set(columns)].join(', ') || 'Un lien'} : l’élément choisi n’est plus là, la valeur est vide pour le moment.`;
    }
    const hidden = a.hidden === 0 ? this.hiddenFields(a, row) : '';
    if (hidden !== '') return `La méthode du projet n’a plus ces champs, ou n’accepte pas ces valeurs : ${hidden}. Elles ne sont plus montrées, mais l’équipe les garde.`;
    return 'Votre saisie n’est pas montrée : réunie avec celle d’une autre personne, elle n’est plus valable.';
  }

  /** La réponse de formulaire dont cette fiche est née a aussi été classée par quelqu'un d'autre (D-1214). */
  private sameAnswer(key: string): string {
    const other = this.s.db.get<{ ref: string; by: string }>(
      'SELECT i.ref, i.created_by AS by FROM form_receipts r JOIN form_receipts o ON o.form = r.form AND o.digest = r.digest AND o.item <> r.item JOIN items i ON i.id = o.item WHERE r.item = ? AND i.deleted_at IS NULL ORDER BY o.at LIMIT 1',
      JSON.parse(key)[0],
    );
    return other ? ` La même réponse de formulaire a aussi été classée par ${other.by}, en ${other.ref} : fusionnez les deux fiches depuis « Formulaires ».` : '';
  }

  /** Champs saisis que la fiche ne montre pas, avec leur valeur. */
  private hiddenFields(a: AsideLine, row: Row): string {
    if (a.tbl !== 'items') return '';
    const read = (r: Row): Record<string, unknown> => JSON.parse(String(r.fields ?? '{}')) as Record<string, unknown>;
    const now = read(row);
    const project = this.project(String(row.project_id));
    return Object.entries(read(this.foldedRow(a.scope, a.tbl, a.key)))
      .filter(([name]) => !(name in now) && !this.texts.isComputed(a.tbl, project, row, `fields/${name}`))
      .map(([name, value]) => `${this.texts.formerLabel(project, row, name)} (« ${this.texts.value(a.tbl, project, row, `fields/${name}`, JSON.stringify(value))} »)`)
      .join(', ');
  }

  private refused(isRead: IsRead): Found[] {
    const { register } = this.changes;
    const writer = register.writer()!;
    const projects = new Map(this.s.db.all<{ scope: string; descriptor: string }>('SELECT scope, descriptor FROM team_scopes').map((r) => [r.scope, projectOf(JSON.parse(r.descriptor) as TeamScope)]));
    const lots = this.s.db.all<{ scope: string; device_id: string; seq: number; at: string; reason: string | null }>("SELECT scope, device_id, seq, at, reason FROM team_ops WHERE state = 'refused' AND member_id = ? AND part_n = 1", writer.memberId);
    const unsent = this.s.db.all<{ n: number; op: string; reason: string }>('SELECT n, op, reason FROM team_unsent WHERE reason IS NOT NULL ORDER BY n');
    return [
      ...lots.map((l): Lost => {
        const ref = { deviceId: l.device_id, seq: l.seq };
        const why = l.reason?.startsWith('rights:') ? l.reason.slice('rights:'.length) : 'L’équipe n’a pas pu lire cette saisie.';
        return { place: ['lot', l.scope, '', `${ref.deviceId}:${ref.seq}`, ''], why, at: l.at, here: ref.deviceId === writer.deviceId, rows: () => this.lotRows(register.op(l.scope, ref)!) };
      }),
      ...unsent.map(({ n, op: text, reason }): Lost => {
        const op = JSON.parse(text) as AsideOp;
        return { place: ['unsent', op.scope, '', String(n), ''], why: reason, at: op.at, here: true, rows: () => op.rows };
      }),
      // Ce que dit un lot ne change plus : rangé, il ne se relit pas.
    ].flatMap((lost) => (isRead(idOf(lost.place), markOf(lost.why)) || !projects.has(lost.place[1]) ? [] : this.refusal(lost, projects.get(lost.place[1]) ?? null)));
  }
  private lotRows(op: OpHeader): TeamRow[] {
    return Array.from({ length: op.part.of }, (_, i) => this.changes.register.rowsOf(op.scope, { deviceId: op.deviceId, seq: op.seq + i })).flat();
  }

  /** Un geste d'ici que l'équipe n'a pas retenu. */
  private refusal({ place, why, at, here, rows: read }: Lost, projectId: string | null): Found[] {
    // Une valeur fermée partie d'elle-même : la personne n'a rien saisi.
    const rows = read().filter((r) => !r.cells.some((c) => c.column === 'sealed' && 'value' in c && isByItself(c.value)));
    // La méthode part avec un projet, sans que personne ne l'ait saisie : déjà là, elle n'est pas perdue.
    const useful = rows.filter((r) => isTold(r) && this.changes.catalog.byName.has(r.table) && !(r.table === 'method_versions' && r.kind === 'insert' && this.rowOf(r.table, keyText(r.key)) !== null));
    if (useful.length === 0) return this.sealedRefusal(place, why, at, rows, projectId);
    const project = this.project(projectId);
    const main = useful.find((r) => r.table === 'items') ?? useful[0]!;
    const lines: TeamReviewEntry['lines'] = [];
    let more = false;
    for (const r of useful) {
      if (lines.length > MAX_LINES) break;
      lines.push(...this.lines(r, this.rowFor(r), project, r !== main));
    }
    if (lines.length === 0) return this.sealedRefusal(place, why, at, rows, projectId);
    // La note partie fermée avec ces heures : son auteur la relit (D-544).
    for (const r of rows) {
      const note = r.table === 'sealed_notes' ? this.changes.noteIn(r, rows) : null;
      if (note !== null) lines.push({ label: rowWord(r.table), text: note, now: null });
    }
    // Ajoutés entre-temps par qui gère les temps : ils comptent, il n'y a plus rien à dire.
    if (useful.every((r) => r.table === HOURS && this.isDecided(place, r))) return [];
    if (lines.length > MAX_LINES) {
      more = true;
      lines.length = MAX_LINES;
    }
    const barred = !this.changes.register.isOpen(place[1]) || (place[1] !== 'team' && place[1] !== ADMINS && project === null) ? '' : this.barredRedo(place[1], useful, project, here);
    // Refusée faute d'accès : l'écran l'empêche d'ordinaire, l'accès a donc changé entre-temps. Ce qui aide est de savoir s'il est revenu.
    const byAccess = place[1] !== ADMINS && /^(Ce geste demande|Ce projet vous est ouvert|Ce projet partagé ne vous)/.test(why);
    const open = this.changes.register.isOpen(place[1]);
    const closed = project && open && useful.every((r) => r.table !== 'projects') ? projectWriteRefusal(project) : null;
    const back = byAccess && open && project !== null && this.refusalToRedo(project, useful) === null;
    const said = byAccess && closed !== null
      ? `Votre accès avait changé avant l’arrivée de cette saisie. ${closed.replace(/[.\s]*$/, '.')}`
      : back
      ? `Votre accès avait changé avant l’arrivée de cette saisie. Vous avez de nouveau l’accès${barred === null ? ' : vous pouvez la proposer à nouveau' : ''}.`
      : byAccess
        ? 'Votre accès au projet a changé avant l’arrivée de cette saisie. Demandez l’accès à la personne responsable du projet.'
        : why.trim().replace(/[.\s]*$/, '.');
    const message = `${said} Votre saisie n’est pas dans le ${place[1] === ADMINS ? 'portefeuille' : 'projet'} ; elle est gardée ici.${barred ? ` ${barred}` : ''}${useful.some((r) => r.table === HOURS) && barred !== null && !this.mayGive(project) ? ' Donnez ces temps à la personne responsable du projet : elle peut les ajouter.' : ''}`;
    const now = useful.map((r) => this.rowOf(r.table, keyText(r.key)));
    return [
      this.make(place, markOf(why, now, barred), project, useful.every((r) => r.table === HOURS) ? { ...this.texts.subject(main.table, this.rowFor(main)), text: 'Vos temps' } : this.texts.subject(main.table, this.rowFor(main)), { kind: 'refused', message, lines, more, at, mine: true, actions: barred === null ? ['again', 'seen'] : ['seen'] }, markOf(why)),
    ];
  }
  /** Une note ou un taux changés seuls (D-544) : la carte dit ce qui est à refaire. Une trace seule du Journal, un contenu effacé depuis : rien à reprendre. */
  private sealedRefusal(place: Place, why: string, at: string, rows: readonly TeamRow[], projectId: string | null): Found[] {
    const [kind, scope, , of] = place;
    const sealed = rows.find((r) => isSealedTable(r.table) && r.table !== 'sealed_keys');
    const lot = kind === 'lot' ? this.changes.register.op(scope, refOf(of)) : null;
    if (!sealed || (lot && this.changes.register.writes(scope, sealed.table, keyText(sealed.key)).some((w) => knewOp(w, lot)))) return [];
    const message = `${why.trim().replace(/[.\s]*$/, '.')} Votre saisie n’est pas dans le projet : si vous y avez de nouveau accès, refaites-la.`;
    const word = rowWord(sealed.table);
    return [
      this.make(place, markOf(why), this.project(projectId), { text: word, itemId: null }, { kind: 'refused', message, lines: [{ label: word, text: this.changes.noteIn(sealed, rows) ?? 'Changement non retenu', now: null }], more: false, at, mine: true, actions: ['seen'] }, markOf(why)),
    ];
  }
  /** Ces heures refusées ne demandent plus rien : elles sont dans le projet telles quelles, ou une saisie retenue, faite en les connaissant, en a décidé. */
  private isDecided([kind, scope, , of]: Place, r: TeamRow): boolean {
    const key = keyText(r.key);
    const cells = new Map(r.cells.map((c) => [c.column, this.valueOf(c)]));
    const removes = r.kind === 'delete' || r.kind === 'purge';
    // La note seule a changé : elle ne se reprend pas ici.
    if (!removes && !cells.has('quantity') && !cells.has('unit')) return true;
    const lot = kind === 'lot' ? this.changes.register.op(scope, refOf(of)) : null;
    if (lot && this.changes.register.writes(scope, HOURS, key).some((w) => knewOp(w, lot))) return true;
    const now = this.rowOf(HOURS, key);
    if (removes || now === null) return removes && now === null;
    return ['quantity', 'unit'].every((c) => !cells.has(c) || cells.get(c) === now[c]);
  }
  /** La personne peut-elle encore écrire des temps dans ce projet ? */
  private mayGive(project: Project | null): boolean {
    const mine = project && myRights(this.s, project.id);
    return !!mine && (mine.owner || TEAM_RUBRICS.some((r) => teamRightAtLeast(mine.rights[r], 'edit')));
  }

  /**
   * D-278, D-539 : les temps qu'un membre a notés pour lui-même, refusés faute d'un accès suffisant. Rien ne dit s'il le savait : qui gère les temps du
   * projet décide. Une carte par personne et par projet, sans ce qui est déjà dans le projet ni ce qu'une personne a changé après l'avoir reçu.
   */
  private late(): Found[] {
    const here = teamHere(this.s);
    const { register } = this.changes;
    const me = register.writer()!.memberId;
    if (!here) return [];
    const members = new Map(here.state.listMembers().map((m) => [m.id, m]));
    const gone = new Set(here.state.listDevices().flatMap((d) => (d.removed ? [d.device.id] : [])));
    return register.scopes().flatMap(({ key: scope, scope: at, project: projectId }) => {
      if (at.kind !== 'time') return [];
      // Dans l'ordre de l'équipe : l'heure d'un ordinateur peut reculer.
      const lots = this.s.db.all<LateLot>("SELECT device_id AS deviceId, seq, member_id AS memberId, at, stamp FROM team_ops WHERE scope = ? AND state = 'refused' AND member_id <> ? AND part_n = 1 ORDER BY stamp", scope, me);
      const project = lots.length === 0 ? null : this.project(projectId);
      const mine = project && myRights(this.s, project.id);
      if (!project || !mine || projectWriteRefusal(project) !== null || !(mine.owner || teamRightAtLeast(mine.rights.temps, 'edit'))) return [];
      const unit = this.hours().unitOf(project.id);
      return [...new Set(lots.map((l) => l.memberId))].flatMap((memberId) => {
        const member = members.get(memberId);
        if (!member || member.personId === null || unit === null) return [];
        const place: Place = ['late', scope, '', memberId, ''];
        const settled = this.settledLate(scope, idOf(place));
        const wanted = new Map<string, LateHour>();
        for (const l of lots) {
          if (l.memberId !== memberId) continue;
          // Un ordinateur retiré n'est peut-être plus celui de la personne : ce qu'il dit se lit, sans s'ajouter ni cacher ce que dit un autre.
          const away = member.removed || gone.has(l.deviceId);
          const seens = register.seensOf(scope, l);
          const verdict = seens && here.state.judge({ deviceId: l.deviceId, seq: l.seq, scope: at, teamSeen: seens.teamSeen });
          if (!verdict || (!verdict.ok && verdict.reason !== 'access')) continue;
          // Refusés pour une autre raison, avec un accès qui suffisait : ce n'est pas ce que dit cette carte.
          if (verdict.ok && verdict.access !== null && canEdit(projectRight(verdict.access))) continue;
          for (const r of this.lotRows(register.op(scope, l)!)) {
            const [itemId, personId, day] = r.key.map(String) as [string, string, string];
            if (r.table !== HOURS || personId !== member.personId) continue;
            const key = keyText(r.key);
            if (away && wanted.get(key)?.away === false) continue;
            if (r.kind === 'delete' || r.kind === 'purge') wanted.delete(key);
            const cells = Object.fromEntries(r.cells.filter((c) => c.key === undefined).map((c) => [c.column, this.valueOf(c)]));
            if ((r.kind !== 'insert' && r.kind !== 'update') || typeof cells.quantity !== 'number' || !hasSoundValues(r, ['item_id', 'person_id', 'day'])) continue;
            wanted.set(key, { itemId, day, quantity: cells.quantity, unit: typeof cells.unit === 'string' ? cells.unit : unit, key, lot: l, away });
          }
        }
        const left = [...wanted.values()].filter((h) => h.unit === unit && !((settled[h.key] ?? '') >= h.lot.stamp));
        const cells = this.hours().look(project.id, member.personId, left);
        const hours = left.flatMap((h, i) => {
          const cell = cells[i];
          const item = cell && this.s.db.get<{ ref: string; title: string }>('SELECT ref, title FROM items WHERE id = ?', h.itemId);
          if (!cell || !item || (cell.now?.quantity === h.quantity && cell.now.unit === unit)) return [];
          const decided = cell.people.some((p) => register.writes(scope, HOURS, keyText([h.itemId, p, h.day])).some((w) => knewOp(w, h.lot)));
          return decided ? [] : [{ ...h, item, now: cell.now, locked: cell.locked }];
        });
        if (hours.length === 0) return [];
        hours.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.item.ref < b.item.ref ? -1 : 1));
        const free = hours.filter((h) => !h.locked && !h.away);
        // Trop nombreux pour être tous montrés : les plus grands d'abord, pour qu'aucune valeur étonnante ne reste cachée.
        const largest = new Set([...hours].sort((a, b) => b.quantity - a.quantity).slice(0, MAX_LINES));
        const total = roundAmount(hours.reduce((n, h) => n + h.quantity, 0));
        const said = (quantity: number, of: string): string => `${formatAmount(quantity)} ${of}`;
        const message = [
          `L’accès de ${member.name} au projet ne permettait pas de noter ces temps.`,
          `Ils ne comptent pas dans le projet : ${hours.length > 1 ? `${hours.length} temps, ${said(total, unit)} en tout` : said(total, unit)}.`,
          ...(free.length > 0 ? [free.length < hours.length ? `Si ce travail a bien été fait, ajoutez-les : ${free.length} sur ${hours.length} peuvent l’être ici.` : 'Si ce travail a bien été fait, ajoutez-les.'] : []),
          ...(hours.some((h) => h.locked && !h.away) ? ['Une période validée ne change pas : pour ajouter ses temps, retirez d’abord son visa.'] : []),
          ...(hours.some((h) => h.away) ? [`${member.removed ? `${member.name} n’est plus dans l’équipe` : 'Un de ses ordinateurs a été retiré de l’équipe'} : vérifiez ces temps avec la personne, puis saisissez-les dans l’onglet Temps.`] : []),
        ].join(' ');
        return [
          {
            ...this.make(place, markOf(hours.map(({ key, quantity, lot, now, locked: l, away }) => [key, quantity, lot.stamp, now, l, away])), project, { text: `Temps de ${member.name}`, itemId: null }, {
              kind: 'late',
              message,
              lines: hours.filter((h) => largest.has(h)).map((h) => ({
                label: `${formatDateFr(h.day)}, ${h.item.ref} « ${shorten(h.item.title, SUMMARY_MAX)} »${h.away ? ' (à vérifier)' : h.locked ? ' (période validée)' : ''}`,
                text: said(h.quantity, h.unit),
                now: h.now ? said(h.now.quantity, h.now.unit) : null,
              })),
              more: hours.length > MAX_LINES,
              at: hours.map((h) => h.lot.at).reduce((a, b) => (a > b ? a : b)),
              mine: false,
              actions: free.length > 0 ? ['again', 'seen'] : ['seen'],
            }, settledWith(settled, hours)),
            late: { free, settled },
          },
        ];
      });
    });
  }
  /** Par case, le dernier lot dont une personne d'ici a déjà décidé. */
  private settledLate(scope: string, id: string): Settled {
    const read = this.s.db.get<{ mark: string }>('SELECT mark FROM team_review_read WHERE scope = ? AND id = ?', scope, id);
    return read ? (JSON.parse(read.mark) as Settled) : {};
  }
  private hours(): TimesheetsNotePort {
    return this.s.service<TimesheetsNotePort>(TIMESHEETS_NOTE_SERVICE, () => NO_TIMESHEETS_NOTE);
  }

  private rowFor(r: TeamRow): Row {
    return {
      ...this.keyRow(r.table, keyText(r.key)),
      ...Object.fromEntries(r.cells.filter((c) => c.key === undefined).map((c) => [c.column, this.valueOf(c)])),
      ...(this.rowOf(r.table, keyText(r.key)) ?? {}),
    };
  }
  private lines(r: TeamRow, row: Row, project: Project | null, named: boolean): TeamReviewEntry['lines'] {
    const t = this.table(r.table);
    const here = this.rowOf(r.table, keyText(r.key));
    if (r.table === HOURS) {
      const hours = this.hourLines(r, row, here);
      if (hours) return hours;
    }
    const prefix = named ? `${this.texts.subject(r.table, row).text} : ` : '';
    const trashed = r.cells.find((c) => c.column === t.trash);
    if (r.kind === 'delete' || r.kind === 'purge' || (trashed && r.kind === 'update' && this.valueOf(trashed) !== null)) return [{ label: `${prefix}Suppression`, text: 'Supprimer', now: here ? 'Toujours là' : 'Déjà retiré' }];
    const lines = r.cells.flatMap((c) => {
      const value = this.valueOf(c);
      // Le portefeuille n'a pas de corbeille : ses lignes se mettent de côté.
      if (c.column === 'archived_at' && t.scope === 'admins' && r.kind === 'update') {
        const said = (at: Value): string => (at === null ? 'Non' : 'Oui');
        return here && said(here.archived_at ?? null) === said(value) ? [] : [{ label: `${prefix}Mise de côté`, text: said(value), now: here ? said(here.archived_at ?? null) : null }];
      }
      if (t.quiet.has(c.column) || t.key.includes(c.column) || c.column === t.trash || (r.kind === 'insert' && (HIDDEN_AT_BIRTH.has(c.column) || value === null || value === ''))) return [];
      if (r.kind === 'insert' && c.column === 'currency' && (row[t.together.get(c.column)?.[0] ?? ''] ?? null) === null) return [];
      const cell = cellId(c);
      // Personne n'a saisi une valeur calculée, ni l'empreinte d'un contenu.
      if (this.texts.isComputed(r.table, project, row, cell) || c.column === 'checksum') return [];
      const now = r.kind === 'insert' || !here ? undefined : this.shownValue(here, cell);
      // Les valeurs se comparent, jamais leurs textes : deux contenus détaillés peuvent se dire de la même façon.
      if (now !== undefined && sameValue(cell, value, now)) return [];
      return [
        {
          label: `${prefix}${this.texts.label(r.table, project, row, cell)}`,
          text: this.texts.value(r.table, project, row, cell, value, now ?? null),
          now: now === undefined ? null : this.texts.value(r.table, project, here!, cell, now, value),
        },
      ];
    });
    return r.kind === 'insert' && lines.length === 0 ? [{ label: `${prefix}Ajout`, text: 'Ajouter', now: null }] : lines;
  }

  /** Un temps se lit comme sur sa feuille : le jour, la fiche, la durée. */
  private hourLines(r: TeamRow, row: Row, here: Row | null): TeamReviewEntry['lines'] | null {
    const item = this.texts.itemName(row.item_id);
    const label = `${formatDateFr(String(row.day))}${item ? `, ${item}` : ''}`;
    const said = (quantity: Value | undefined, unit: Value | undefined): string | null => (typeof quantity === 'number' ? `${formatAmount(quantity)} ${String(unit ?? '')}`.trim() : null);
    const now = here && said(here.quantity, here.unit);
    if (r.kind === 'delete' || r.kind === 'purge') return [{ label, text: 'Supprimer', now: here ? now : 'Déjà retiré' }];
    const wanted = Object.fromEntries(r.cells.filter((c) => c.key === undefined).map((c) => [c.column, this.valueOf(c)]));
    const text = said(wanted.quantity, wanted.unit ?? row.unit);
    return text === null ? null : [{ label, text, now }];
  }

  /** Le premier refus parmi les lignes d'une saisie, chacune avec ses colonnes et son droit. */
  private refusalToRedo(project: Project | null, rows: readonly TeamRow[]): string | null {
    const me = teamHere(this.s)?.state.listMembers().find((m) => m.id === this.changes.register.writer()?.memberId)?.personId ?? null;
    for (const r of rows) {
      const { trash } = this.table(r.table);
      const removes = r.kind === 'delete' || r.kind === 'purge' || r.cells.some((c) => c.column === trash && this.valueOf(c) !== null);
      const row = this.rowFor(r);
      // Ses propres temps se notent sans droit sur la rubrique Temps.
      if (r.table === HOURS && project && row.person_id === me && me !== null && projectWriteRefusal(project) === null && this.mayGive(project)) continue;
      const refusal = this.refusalToSettle(project, r.table, row, r.kind === 'insert' ? [] : r.cells.map((c) => (c.column === 'role_assignments' && c.key !== undefined ? `${c.column}/${c.key}` : c.column)), removes && r.kind !== 'insert' ? 'delete' : 'edit');
      if (refusal !== null) return refusal;
    }
    return null;
  }

  /** Pourquoi cette saisie ne se propose pas à nouveau (vide : rien à en dire de plus), ou `null` si elle le peut. */
  private barredRedo(scope: string, useful: readonly TeamRow[], project: Project | null, here: boolean): string | null {
    // Deux ordinateurs de la même personne la referaient en double.
    if (!here) return 'Elle se propose à nouveau depuis l’ordinateur où vous l’avez saisie.';
    if (this.refusalToRedo(project, useful) !== null) return '';
    const rows = this.moved(scope, useful);
    const born = new Set(rows.flatMap((r) => (r.kind === 'insert' ? [placeOf(r)] : [])));
    const isHere = (table: string, key: string): boolean => {
      const row = this.rowOf(table, key);
      return row !== null && !this.isTrashed(table, row);
    };
    for (const r of rows) {
      const t = this.table(r.table);
      // Un effacement définitif, une pièce dont le contenu a pu partir, un texte figé.
      if (r.kind === 'purge' || t.file !== null || t.frozen.has(t.key[0]!)) return 'Elle ne se propose pas à nouveau : refaites-la à la main.';
      if (r.kind !== 'insert' && !born.has(placeOf(r)) && !isHere(r.table, keyText(r.key))) return this.missing(scope, r.table, keyText(r.key));
      const cells = new Map(r.cells.filter((c) => c.key === undefined).map((c) => [c.column, this.valueOf(c)]));
      for (const x of t.references) {
        const values = x.from.map((c) => cells.get(c) ?? null);
        const target = this.changes.catalog.byName.get(x.table);
        if (values.includes(null) || !target || x.to.join() !== target.key.join()) continue;
        const key = keyText(values as (string | number)[]);
        if (born.has(`${x.table} ${key}`) || isHere(x.table, key)) continue;
        // Un rattachement facultatif à une chose retirée se vide ; à une saisie refusée, il se perdrait.
        if (x.required || this.wasRefused(scope, x.table, key)) return this.missing(scope, x.table, key);
      }
    }
    return null;
  }
  /** Ce dont une saisie refusée dépend n'est pas là : refusé aussi, ou retiré depuis. */
  private missing(scope: string, table: string, key: string): string {
    return this.wasRefused(scope, table, key) ? 'Elle dépend d’une autre saisie refusée : proposez d’abord celle-là.' : 'Elle dépend d’un élément qui n’est plus là.';
  }
  private wasRefused(scope: string, table: string, key: string): boolean {
    return (
      this.s.db.get(
        "SELECT 1 AS x FROM team_rows r JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq WHERE r.scope = ? AND r.tbl = ? AND r.key = ? AND r.kind = 'insert' AND o.state = 'refused'",
        scope,
        table,
        key,
      ) !== undefined
    );
  }
  /** Les lignes d'un lot, qui suivent ce qui a été proposé à nouveau sous un autre identifiant. */
  private moved(scope: string, rows: readonly TeamRow[]): TeamRow[] {
    const redone = new Map(this.s.db.all<{ before: string; now: string }>('SELECT before, now FROM team_review_redone WHERE scope = ?', scope).map((r) => [r.before, r.now]));
    return redone.size === 0 ? [...rows] : renamed(rows, redone);
  }

  /** Décisions prises sur le même jalon sans que l'une ait vu l'autre : la table ne se modifie pas, le registre n'y voit donc aucun désaccord. */
  private milestones(): Found[] {
    const { register } = this.changes;
    const scopes = this.openScopes();
    // Deux décisions du même ordinateur se sont toujours vues.
    const rows = this.s.db.all<Decision & { device_id: string }>(
      `SELECT d.id, d.project_id, d.phase_key, d.point_key, d.kind, d.comment, d.decided_by, d.decided_at, r.device_id FROM milestone_decisions d
       JOIN team_rows r ON r.tbl = 'milestone_decisions' AND r.key = json_array(d.id) AND r.kind = 'insert' ORDER BY d.decided_at DESC, d.rowid DESC`,
    );
    const groups = new Map<string, (Decision & { device_id: string })[]>();
    for (const d of rows) {
      const id = JSON.stringify([d.project_id, d.phase_key, d.point_key]);
      const group = groups.get(id) ?? [];
      group.push(d);
      groups.set(id, group);
    }
    return [...groups.values()].flatMap((group) => {
      const [last, ...later] = group as [Decision & { device_id: string }, ...(Decision & { device_id: string })[]];
      const before = later.filter((d) => d.device_id !== last.device_id);
      if (before.length === 0) return [];
      const scope = [...scopes].find(([, p]) => p === last.project_id)?.[0];
      const project = this.project(last.project_id);
      if (scope === undefined || !project) return [];
      const birth = (d: Decision) => register.writes(scope, 'milestone_decisions', keyText([d.id])).find((w) => w.kind === 'insert');
      const top = birth(last);
      if (!top) return [];
      const apart = before.flatMap((d) => {
        const w = birth(d);
        const same = w && w.deviceId === top.deviceId && w.seq === top.seq;
        return w && !same && !knewOp(top, w) && !knewOp(w, top) ? [{ d, w }] : [];
      });
      if (apart.length === 0) return [];
      const say = (d: Decision, ref: OpRef): TeamReviewValue => ({ ...this.said(scope, ref, `${MILESTONE_DECISION_LABELS[d.kind]}${d.comment ? ` : ${shorten(d.comment, 500)}` : ''}`), memberName: d.decided_by, at: d.decided_at });
      const place = decisionPlace(this.s.projects.methodOf(project), { phaseKey: last.phase_key, pointKey: last.point_key });
      // Une étape passée l'a été par une décision favorable, même si un refus est plus récent.
      const passed = last.phase_key !== null && last.point_key === null && this.s.db.get("SELECT 1 AS x FROM project_phases WHERE project_id = ? AND phase_key = ? AND status = 'passed'", last.project_id, last.phase_key) !== undefined;
      const both = [{ d: last, w: top }, ...apart];
      const favourable = passed ? both.find(({ d }) => d.kind !== 'rejected') : undefined;
      const counts = favourable ?? both[0]!;
      const shown = say(counts.d, counts.w);
      const others = both.filter((x) => x !== counts).map(({ d, w }) => say(d, w));
      const outcome = passed && !favourable
        ? 'L’étape est passée depuis.'
        : passed
        ? `L’étape est passée : la décision de ${counts.d.decided_by} s’applique. Si elle ne convient pas, voyez-le ensemble.`
        : last.phase_key !== null && last.point_key === null
          ? 'L’étape n’est pas passée : une nouvelle décision peut être prise.'
          : 'La dernière compte. Si ce n’est pas la bonne, décidez de nouveau.';
      return [
        this.make(['milestone', scope, 'milestone_decisions', keyText([last.id]), ''], markOf(apart.map(({ d }) => d.id)), project, { text: `${place.charAt(0).toUpperCase()}${place.slice(1)}`, itemId: null }, {
          kind: 'decisions',
          message: `${both.length === 2 ? 'Deux' : String(both.length)} décisions ont été prises en même temps. ${outcome}`,
          shown,
          others,
          at: last.decided_at,
          mine: shown.mine || others.some((o) => o.mine),
          actions: ['seen'],
        }),
      ];
    });
  }

  /** D-619 : ce que cet Espace de travail avait avant l'équipe, et qui ne s'est pas réuni avec elle. */
  private arrival(): Found[] {
    const days = daysLaidAside(this.s.db);
    return [
      ...(days
        ? [this.make(['arrival', 'team', 'events', days.id, ''], days.id, null, { text: 'Jours de travail', itemId: null }, {
            kind: 'moved',
            message: `Les jours de travail de l’équipe remplacent ceux réglés ici avant votre entrée. Avant : ${shorten(days.before.join(' ; '), DAYS_MAX)}. Le Journal garde la liste entière. Un administrateur de l’équipe peut les ajouter.`,
            at: days.at,
            mine: true,
            actions: ['seen'],
          })]
        : []),
      ...this.doubles(),
    ];
  }
  /** Les deux copies ne se mélangent pas : la personne choisit. Rangé avec l'équipe : la portée du projet n'est pas suivie ici. */
  private doubles(): Found[] {
    return doublesOf(this.s).flatMap(({ projectId, scope, by, sharer }) => {
      const project = this.project(projectId);
      if (!project) return [];
      const trashed = isProjectTrashed(project);
      // Rendue, la copie d'ici ne se duplique pas.
      const keep = this.s.handedBack(projectId) ? '' : 'dupliquez la vôtre si vous voulez la garder, puis ';
      const next = trashed ? 'La vôtre est à la corbeille : pour recevoir celle de l’équipe, effacez-la définitivement.' : `Vous voyez la vôtre, pas celle de l’équipe. Pour recevoir celle de l’équipe, ${keep}supprimez la vôtre définitivement.`;
      return [
        this.make(['double', 'team', 'projects', projectId, scope], `${by}${trashed ? ' corbeille' : ''}`, trashed ? null : project, { text: project.name, itemId: null }, {
          kind: 'moved',
          message: `Ce projet est partagé par ${sharer ?? 'une personne de l’équipe'}, mais une autre copie était déjà ici. ${next}`,
          at: '',
          mine: true,
          actions: ['seen'],
        }),
      ];
    });
  }

  private make(place: Place, mark: string, project: Project | null, subject: { text: string; itemId: string | null }, rest: Partial<TeamReviewEntry> & Pick<TeamReviewEntry, 'kind' | 'message' | 'at' | 'mine' | 'actions'>, lasting = mark): Found {
    return {
      place,
      lasting,
      project,
      entry: { id: idOf(place), mark, projectId: project?.id ?? null, projectName: project?.name ?? null, itemId: subject.itemId, subject: subject.text, field: null, shown: null, others: [], lines: [], more: false, ...rest },
    };
  }

  /* ---------------------------------------------------------------- Régler */

  /** Ce que la personne avait sous les yeux, ou une erreur : jamais un choix fait sur autre chose. */
  private wanted(id: string, mark: string, ...actions: TeamReviewAction[]): Found {
    const found = this.find().find((f) => f.entry.id === id);
    if (!found || found.entry.mark !== mark) throw new PosError('CONFLICT', CHANGED);
    if (!actions.some((a) => found.entry.actions.includes(a))) throw new PosError('FORBIDDEN', 'Ce choix n’est pas possible ici.');
    return found;
  }

  settle(id: string, mark: string, choice: { kind: 'shown' } | { kind: 'other'; key: string } | { kind: 'delete' }): void {
    this.s.tx(() => {
      const { place, entry } = choice.kind === 'shown' ? this.wanted(id, mark, 'shown', 'recompute') : this.wanted(id, mark, choice.kind);
      const computed = entry.actions.includes('recompute');
      const [, scope, table, key, cell] = place;
      if (choice.kind === 'delete') {
        this.s.items.delete({ id: entry.itemId!, rev: this.s.items.get(entry.itemId!).rev });
        this.s.db.run('DELETE FROM team_review_kept WHERE scope = ? AND tbl = ? AND key = ?', scope, table, key);
        return;
      }
      // Clôturer ou rouvrir un projet se règle aussi quand il est clôturé.
      if (entry.projectId !== null && !(table === 'projects' && cell === 'status')) this.s.projects.assertWritable(this.s.projects.get(entry.projectId));
      if (computed && table === 'projects') this.s.projects.update({ id: entry.projectId!, rev: this.s.projects.get(entry.projectId!).rev, fields: {} });
      else if (computed) this.s.items.update({ id: entry.itemId!, rev: this.s.items.get(entry.itemId!).rev, fields: {} });
      if (choice.kind === 'shown') {
        const left = this.cellsOf(scope, table, key, cell);
        const member = table === 'people' && left.includes('name') ? this.memberOf(key) : null;
        if (member) teamPort(this.s, 'naming').rename(member.id, String(this.rowOf(table, key)!.name));
        if (left.length > 0) this.changes.affirm(table, key, left);
        if (!computed) this.tell(place, entry, `${entry.field} : ${quoted(entry.shown!.text)} gardé, ${entry.others.map((o) => `${quoted(o.text)} (${o.memberName ?? 'autre personne'})`).join(', ')} écarté`);
        if (!computed) this.recompute(scope, table, key, entry);
        return;
      }
      const other = entry.others.find((o) => o.key === choice.key);
      if (!other) throw new PosError('CONFLICT', CHANGED);
      const cells = this.cellsOf(scope, table, key, cell);
      const shown = () => cells.map((c) => this.shownValue(this.rowOf(table, key)!, c));
      const before = shown();
      this.take(scope, table, key, cells, refOf(other.key));
      // La même une fois rangée (une espace en trop) : rien n'a été écrit, le désaccord se clôt quand même.
      if (jsonEqual(before, shown())) this.changes.affirm(table, key, cells);
      this.recompute(scope, table, key, entry);
      this.tell(place, entry, `${entry.field} : ${quoted(other.text)} (${other.memberName ?? 'autre personne'}) repris, à la place de ${quoted(entry.shown!.text)}`);
    });
  }

  /** Un choix fait : les valeurs calculées de la même ligne, elles aussi en désaccord, se recalculent sans rien demander. */
  private recompute(scope: string, table: string, key: string, { projectId, itemId }: TeamReviewEntry): void {
    const row = table === 'items' || table === 'projects' ? this.rowOf(table, key) : null;
    if (!row || projectId === null) return;
    const project = this.s.projects.get(projectId);
    const cells = this.s.db.all<{ cell: string }>("SELECT cell FROM team_conflicts WHERE scope = ? AND tbl = ? AND key = ? AND cell <> ''", scope, table, key).map((r) => r.cell).filter((c) => this.texts.isComputed(table, project, row, c));
    // Une valeur calculée peut devenir fausse sans avoir été en désaccord : chacun n'avait vu que sa saisie.
    if (cells.length === 0 && !this.texts.isStale(table, project, row, null)) return;
    try {
      if (table === 'projects') this.s.projects.update({ id: projectId, rev: project.rev, fields: {} });
      else if (itemId !== null) this.s.items.update({ id: itemId, rev: this.s.items.get(itemId).rev, fields: {} });
    } catch (e) {
      // Fiche à compléter d'abord : le choix tient, la valeur calculée gardera son avis.
      if (PosError.is(e)) return;
      throw e;
    }
    if (cells.length > 0) this.changes.affirm(table, key, cells);
  }

  /** Cases du groupe, celles en désaccord et celles qui les accompagnent. */
  private cellsOf(scope: string, table: string, key: string, first: string): string[] {
    const t = this.table(table);
    const group = this.groupOf(t, first);
    const open = this.s.db.all<{ cell: string }>("SELECT cell FROM team_conflicts WHERE scope = ? AND tbl = ? AND key = ? AND cell <> ''", scope, table, key).map((r) => r.cell);
    return group.some((c) => open.includes(c)) ? [...group] : [];
  }

  /** Le membre de l'équipe dont c'est la fiche. */
  private memberOf(key: string): TeamMemberState | null {
    return teamHere(this.s)?.state.listMembers().find((m) => !m.removed && m.personId === String(keyValues(key)[0])) ?? null;
  }

  /** Reprend la valeur d'un autre lot. Une fiche passe par sa saisie ordinaire, pour les mêmes contrôles et le même Journal qu'à la main. */
  private take(scope: string, table: string, key: string, cells: readonly string[], ref: OpRef): void {
    const values = cells.flatMap((cell) => {
      const w = this.written(scope, ref, table, key, cell);
      return w ? [{ ...splitCell(cell), value: w.value }] : [];
    });
    if (values.length === 0) throw new PosError('CONFLICT', CHANGED);
    const t = this.table(table);
    const [one] = values as [(typeof values)[number]];
    if (table === 'items' && one.column === 'parent_id') {
      this.s.items.setParent({ id: String(keyValues(key)[0]), parentId: one.value === null ? null : String(one.value) });
      return;
    }
    if (table === 'items' && (one.column === 'title' || one.column === 'phase' || one.column === 'fields')) {
      const id = String(keyValues(key)[0]);
      const { rev } = this.s.items.get(id);
      if (one.column === 'title') this.s.items.update({ id, rev, title: String(one.value) });
      else if (one.column === 'phase') this.s.items.update({ id, rev, phase: one.value === null ? null : String(one.value) });
      else this.s.items.update({ id, rev, fields: { [one.key!]: one.value === null ? null : (JSON.parse(String(one.value)) as string) }, asWritten: true });
      return;
    }
    if (table === 'people' && one.column === 'name') {
      // La fiche d'un membre porte le nom qu'il a dans l'équipe : les deux changent ensemble (D-549).
      const member = this.memberOf(key);
      if (member) return teamPort(this.s, 'naming').rename(member.id, String(one.value));
    }
    const now = this.rowOf(table, key)!;
    const set: Row = {};
    for (const v of values) {
      if (v.key === null) set[v.column] = v.value;
      else {
        const all = new Map(Object.entries(JSON.parse(String(set[v.column] ?? now[v.column] ?? '{}')) as Record<string, unknown>));
        if (v.value === null) all.delete(v.key);
        else all.set(v.key, JSON.parse(String(v.value)));
        set[v.column] = JSON.stringify(Object.fromEntries(all));
      }
    }
    this.signTaken(scope, table, set);
    if (t.columns.includes('updated_at')) set.updated_at = this.s.now();
    if (t.columns.includes('updated_by')) set.updated_by = this.s.actor.name;
    const columns = Object.keys(set);
    try {
      this.s.db.run(`UPDATE ${q(table)} SET ${columns.map((c) => `${q(c)} = ?`).join(', ')}${t.hasRev ? ', rev = rev + 1' : ''} WHERE ${t.key.map((c) => `${q(c)} = ?`).join(' AND ')}`, ...columns.map((c) => set[c]), ...keyValues(key));
    } catch (e) {
      if (String((e as { code?: unknown }).code).startsWith('SQLITE_CONSTRAINT')) throw new PosError('CONFLICT', 'Cette valeur ne convient plus : elle est déjà prise, ou ce qu’elle cite n’est plus là.');
      throw e;
    }
  }

  /** Reprendre la décision d'un autre, c'est la prendre à son compte : seule la personne responsable du projet garde son nom dessus (D-858, D-1483). */
  private signTaken(scope: string, table: string, set: Row): void {
    const project = this.openScopes().get(scope) ?? null;
    if (project === null || myRights(this.s, project)?.owner) return;
    const others = namesOf(this.s, project)?.others;
    const signs = PROJECT_TABLE_RULES[table]?.signs;
    for (const column of [...authoredColumns(table, RULES.edition), ...(signs ? [signs] : [])]) {
      const name = set[column];
      if (typeof name === 'string' && others?.has(memberNameKey(name))) set[column] = this.s.actor.name;
    }
  }

  /** Le choix, au Journal : sur la fiche si c'en est une, sinon sur le projet. */
  private tell(place: Place, entry: TeamReviewEntry, summary: string): void {
    const [, , table] = place;
    const text = `Saisies faites en même temps. ${table === 'items' || table === 'projects' ? '' : `${entry.subject}. `}${summary}`;
    if (entry.itemId !== null) this.s.record({ projectId: entry.projectId, entityKind: 'item', entityId: entry.itemId, action: 'team.settled', data: { summary: text } });
    else if (entry.projectId !== null) this.s.record({ projectId: entry.projectId, entityKind: 'project', entityId: entry.projectId, action: 'team.settled', data: { summary: text } });
    else this.s.record({ projectId: null, ...(portfolioEntity(place) ?? { entityKind: 'team', entityId: 'team' }), action: 'team.settled', data: { summary: text } });
  }

  read(entries: readonly { id: string; mark: string }[]): void {
    this.s.tx(() => {
      const found = new Map(this.find().map((f) => [f.entry.id, f]));
      for (const { id, mark } of entries) {
        const f = found.get(id);
        // Changée depuis : elle se montre encore, avec ce qu'elle dit maintenant.
        if (!f || f.entry.mark !== mark || !f.entry.actions.includes('seen')) continue;
        this.markRead(f.place[1], id, f.lasting);
        this.noteNumber(f);
      }
    });
  }
  private markRead(scope: string, id: string, mark: string): void {
    this.s.db.run('INSERT INTO team_review_read (scope, id, mark) VALUES (?, ?, ?) ON CONFLICT (scope, id) DO UPDATE SET mark = excluded.mark', scope, id, mark);
  }
  /** Référence changée par un doublon : son auteur l'inscrit au Journal en la lisant, une fois, depuis l'ordinateur qui a créé la fiche. */
  private noteNumber({ place, entry }: Found): void {
    const [kind, scope, table, key] = place;
    const entity = table === 'items' && entry.itemId !== null && entry.projectId !== null ? { entityKind: 'item' as const, entityId: entry.itemId } : portfolioEntity(place);
    if (kind !== 'aside' || !entity) return;
    const { register } = this.changes;
    const born = register.counted(scope, table, key, register.writes(scope, table, key)).find((w) => w.kind === 'insert');
    const reason = this.s.db.get<{ reason: string }>('SELECT reason FROM team_aside WHERE scope = ? AND tbl = ? AND key = ?', scope, table, key)?.reason;
    if (reason !== 'number' || born?.deviceId !== register.writer()?.deviceId) return;
    try {
      if (entry.projectId !== null) this.s.projects.assertWritable(this.s.projects.get(entry.projectId));
    } catch (e) {
      // Projet clôturé, prêté ou en Lecture : lire l'avis reste permis, sans trace.
      if (PosError.is(e)) return;
      throw e;
    }
    this.s.record({ projectId: entry.projectId, ...entity, action: 'team.renumbered', data: { summary: `Référence en double. ${entry.message}` } });
  }

  again(id: string, mark: string): void {
    this.s.tx(() => {
      const { place, entry, late } = this.wanted(id, mark, 'again');
      const [kind, scope, , key] = place;
      if (kind === 'late') {
        const personId = teamHere(this.s)!.state.listMembers().find((m) => m.id === key)!.personId!;
        const { free, settled } = late!;
        for (let i = 0; i < free.length; i += TIME_ENTRIES_MAX) this.hours().note(entry.projectId!, personId, free.slice(i, i + TIME_ENTRIES_MAX).map(({ itemId, day, quantity }) => ({ itemId, day, quantity })));
        this.markRead(scope, id, settledWith(settled, free));
        return;
      }
      if (entry.projectId !== null) this.s.projects.assertWritable(this.s.projects.get(entry.projectId));
      const op = kind === 'unsent' ? (JSON.parse(this.s.db.get<{ op: string }>('SELECT op FROM team_unsent WHERE n = ?', Number(key))!.op) as AsideOp) : this.changes.register.op(scope, refOf(key))!;
      const names = new Map<string, string>();
      const rows = reborn(this.moved(scope, 'rows' in op ? op.rows : this.lotRows(op)).filter((r) => !isSealedTable(r.table)), names);
      // Datée d'aujourd'hui : ce qui a changé depuis était sous les yeux de la personne.
      this.changes.giveAgain({ scope, gestureId: newId(), method: op.method, at: this.s.clockNow(), seen: this.changes.register.received(scope), rows, files: [] });
      for (const [before, now] of names) this.s.db.run('INSERT INTO team_review_redone (scope, before, now) VALUES (?, ?, ?) ON CONFLICT (scope, before) DO UPDATE SET now = excluded.now', scope, before, now);
      if (kind === 'unsent') this.s.db.run('DELETE FROM team_unsent WHERE n = ?', Number(key));
      else this.markRead(scope, id, REDONE);
    });
  }
}

/** Ce qu'une carte raconte : ni le Journal, ni les effacements, ni les valeurs fermées. */
const isTold = (r: TeamRow): boolean => r.table !== 'events' && r.table !== 'trash_purges' && !isSealedTable(r.table);
const canEdit = (right: ProjectRight): boolean => right.owner || TEAM_RUBRICS.some((r) => teamProfileRight(right.cells, r) !== 'read');
const MAX_LINES = 12;
/** Ce qui s'ajoute à une fiche et part avec elle. */
const ADDITIONS = [['card_comments', 'votre commentaire'], ['checklist_items', 'votre case à cocher'], ['card_files', 'votre pièce jointe']] as const;
const REDONE = 'refaite';
/** À la création, ce qui ne dit rien à la personne. */
const HIDDEN_AT_BIRTH = new Set(['project_id', 'item_id', 'list_id', 'type_key', 'origin', 'method_element', 'meeting_id', 'document_id', 'request_id', 'arbitration_id']);
/** Ligne du portefeuille que le Journal nomme. */
const PORTFOLIO_ENTITIES = {
  portfolio_programs: 'portfolio_program',
  portfolio_selections: 'portfolio_selection',
  portfolio_requests: 'portfolio_request',
  portfolio_request_scores: 'portfolio_request',
  portfolio_arbitrations: 'portfolio_arbitration',
  portfolio_goals: 'portfolio_goal',
  portfolio_goal_projects: 'portfolio_goal',
  portfolio_goal_measures: 'portfolio_goal',
  portfolio_goal_gains: 'portfolio_goal',
  portfolio_freezes: 'portfolio_freeze',
  portfolio_freeze_projects: 'portfolio_freeze',
  portfolio_release_types: 'portfolio_freeze',
} as const;
const portfolioEntity = ([, , table, key]: Place): { entityKind: (typeof PORTFOLIO_ENTITIES)[keyof typeof PORTFOLIO_ENTITIES]; entityId: string } | null =>
  Object.hasOwn(PORTFOLIO_ENTITIES, table) ? { entityKind: PORTFOLIO_ENTITIES[table as keyof typeof PORTFOLIO_ENTITIES], entityId: String(keyValues(key)[0]) } : null;
const refOf = (key: string): OpRef => {
  const at = key.lastIndexOf(':');
  return { deviceId: key.slice(0, at), seq: Number(key.slice(at + 1)) };
};
const placeOf = (r: TeamRow): string => `${r.table} ${keyText(r.key)}`;
const sameValue = (cell: string, a: Value, b: Value): boolean => a === b || (cell.includes('/') && typeof a === 'string' && typeof b === 'string' && jsonEqual(JSON.parse(a), JSON.parse(b)));

/** Une saisie refusée, lue seulement si elle se montre. `here` : saisie sur cet ordinateur. */
interface Lost {
  place: Place;
  why: string;
  at: string;
  here: boolean;
  rows: () => readonly TeamRow[];
}

const ANY_UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
/** Remplace des identifiants partout où ils sont cités ; un identifiant remplacé deux fois va jusqu'au dernier. */
function renamed(rows: readonly TeamRow[], names: ReadonlyMap<string, string>): TeamRow[] {
  const last = (id: string): string => {
    const seen = new Set<string>();
    let at = id;
    for (let next = names.get(at); next !== undefined && !seen.has(at); next = names.get(at)) {
      seen.add(at);
      at = next;
    }
    return at;
  };
  return JSON.parse(JSON.stringify(rows).replace(ANY_UUID, last)) as TeamRow[];
}
/**
 * Une création refusée garde son identifiant au registre, où il ne sert plus : la même chose repart sous des identifiants neufs, ajoutés à `names`.
 * Une ligne qui en complète une autre, comme un fil réglé, garde l'identifiant de l'autre, ou la suit.
 */
function reborn(rows: readonly TeamRow[], names: Map<string, string>): TeamRow[] {
  const derivedOf = (r: TeamRow) => {
    const derived = PROJECT_TABLE_RULES[r.table]?.derived;
    return typeof derived === 'object' ? derived : null;
  };
  const births = rows.filter((r) => r.kind === 'insert' && hasOwnId(r.table) && r.key.length === 1 && UUID_PATTERN.test(String(r.key[0])));
  for (const r of births) if (!derivedOf(r)) names.set(String(r.key[0]), newId());
  // Identifiant calculé d'après la fiche citée : le même calcul, sur ce qu'elle est devenue.
  for (const r of births) {
    const derived = derivedOf(r);
    if (!derived) continue;
    const [now] = renamed([r], names);
    const from = derived.from.map((c) => now!.cells.find((x) => x.column === c && x.key === undefined)).map((c) => (c && 'value' in c ? c.value : null));
    const id = from.every((v) => typeof v === 'string') ? derived.id(...(from as string[])) : newId();
    if (id !== r.key[0]) names.set(String(r.key[0]), id);
  }
  return renamed(rows, names);
}

const SERVICE = 'team.review';
export const teamReviewOf = (session: WorkspaceSession): TeamReview => session.service(SERVICE, (s) => new TeamReview(s));
