/**
 * « À vérifier » (D-537) : ce que la réunion des changements n'a pas pu décider toute seule, dit en clair, et réglé par la personne. Le registre
 * (D-532) garde les désaccords ; rien n'est recopié ici, sauf ce que la personne a lu. Un choix est une saisie ordinaire : jugée par les droits,
 * envoyée à l'équipe, inscrite au Journal.
 */
import type { Project } from '../../../../core/contracts/entities';
import { TEAM_REVIEW_MAX, type TeamReviewAction, type TeamReviewEntry, type TeamReviewValue, type TeamReviewView } from '../../../../core/contracts/api/team-review';
import { PosError } from '../../../../core/contracts/errors';
import type { TeamCell, TeamRow } from '../../../../core/contracts/team';
import { MILESTONE_DECISION_LABELS } from '../../../../core/decisions';
import { newId } from '../../../../core/domain/ids';
import { sawOp, type OpRef } from '../../../../core/team/merge';
import { TEAM_RUBRICS } from '../../../../core/team/profiles';
import { decisionPlace } from '../../../../core/quality/reserve-follow';
import { quoteIdent as q } from '../../../db/sqlite';
import { sha256 } from '../../../util/hash';
import type { WorkspaceSession } from '../../../workspace/session';
import type { ExchangedTable, Row, Value } from '../changes/catalog';
import type { AsideOp, TeamChanges } from '../changes/engine';
import { cellId, foldRow } from '../changes/fold';
import { keyText, keyValues, type OpHeader } from '../changes/register';
import { teamChangesOf } from '../changes/service';
import { myRights } from '../rights/gate';
import { teamHere } from '../rights/port';
import { ReviewTexts, shorten, splitCell } from './texts';

/** Où est une entrée. `of` : table échangée, ou la sorte de saisie refusée ; `cell` : première case du groupe. */
type Place = readonly [kind: 'cell' | 'gone' | 'aside' | 'lot' | 'unsent' | 'milestone', scope: string, of: string, key: string, cell: string];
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
}
const CHANGED = 'Cette saisie a changé depuis : relisez la liste avant de choisir.';
const SUMMARY_MAX = 120;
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
    return { entries: all.slice(0, TEAM_REVIEW_MAX), total: all.length, mine: all.filter((e) => e.mine).length };
  }

  /* ---------------------------------------------------------------- Trouver */

  private find(): Found[] {
    if (!this.changes.register.writer()) return [];
    const read = new Map(this.s.db.all<{ id: string; mark: string }>('SELECT id, mark FROM team_review_read').map((r) => [r.id, r.mark]));
    const found = [...this.conflicts(), ...this.kept(), ...this.asides(), ...this.refused(), ...this.unsent(), ...this.milestones()];
    return found.filter(({ entry, lasting }) => ![lasting, REDONE].includes(read.get(entry.id) ?? ''));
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
    return { ...this.keyRow(table, key), ...foldRow(this.table(table), register.writes(scope, table, key), register.text).values };
  }

  private openScopes(): Map<string, string | null> {
    return new Map(this.changes.register.scopes().map((x) => [x.key, x.project ?? ('id' in x.scope ? x.scope.id : null)]));
  }
  private project(id: string | null): Project | null {
    return id !== null && this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', id) ? this.s.projects.get(id) : null;
  }
  /** Une personne en Lecture partout voit les désaccords ; les régler n'est pas à elle. */
  private maySettle(project: Project | null): boolean {
    const mine = project && myRights(this.s, project.id);
    return !mine || mine.owner || TEAM_RUBRICS.some((r) => mine.rights[r] !== 'read');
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
    return 'large' in c ? this.changes.register.text(c.large) : c.value;
  }
  private who(v: TeamReviewValue): string {
    return v.mine ? 'vous' : (v.memberName ?? 'une personne de l’équipe');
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
      groups.set(id, [...(groups.get(id) ?? []), c]);
    }
    return [...groups.values()].flatMap((lines) => {
      const [first] = lines as [ConflictLine];
      const { scope, tbl, key } = first;
      const row = this.rowOf(tbl, key);
      if (!row || this.isTrashed(tbl, row)) return [];
      const t = this.table(tbl);
      const project = this.project(scopes.get(scope)!);
      const cells = lines.map((l) => l.cell);
      const group = this.groupOf(t, first.cell);
      const shownRef = JSON.parse(first.shown) as OpRef;
      const refs = new Map(lines.flatMap((l) => (JSON.parse(l.others) as OpRef[]).map((r) => [`${r.deviceId}:${r.seq}`, r])));
      const text = (read: (cell: string) => Value): string => [...new Set(cells.map((c) => this.texts.value(tbl, project, row, c, read(c))))].filter((x) => x !== '').join(', ');
      const shown = this.said(scope, shownRef, text((c) => this.shownValue(row, c)));
      const others = [...refs.values()].map((ref) => this.said(scope, ref, text((c) => this.written(scope, ref, tbl, key, c)?.value ?? null))).sort((a, b) => (a.at < b.at ? 1 : -1));
      const label = [...new Set((cells.length > 1 ? group.filter((c) => cells.includes(c)) : cells).map((c) => this.texts.label(tbl, project, row, c)))].join(', ');
      const frozen = cells.some((c) => t.frozen.has(splitCell(c).column));
      const computed = this.texts.isComputed(tbl, project, row, first.cell);
      const subject = this.texts.subject(tbl, row);
      const actions: TeamReviewAction[] = frozen ? ['seen'] : !this.maySettle(project) ? [] : computed ? ['recompute'] : ['shown', 'other'];
      return [
        this.make(['cell', scope, tbl, key, group[0]!], markOf(shownRef, [...refs.keys()].sort()), project, subject, {
          kind: 'value',
          field: label,
          message: frozen
            ? 'Deux personnes l’ont écrit en même temps. Le premier texte reste : celui-ci ne se change plus.'
            : computed
              ? 'Cette valeur est calculée. Deux saisies faites en même temps l’ont calculée différemment.'
              : `Saisie en même temps par ${this.who(shown)} et ${[...new Set(others.map((o) => this.who(o)))].join(', ')}. La plus récente est affichée.`,
          shown,
          others,
          at: [shown, ...others].reduce((a, v) => (v.at > a ? v.at : a), ''),
          mine: shown.mine || others.some((o) => o.mine),
          actions,
        }),
      ];
    });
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
      if (!row || this.isTrashed(k.tbl, row)) return [];
      const others = (JSON.parse(k.others) as OpRef[]).map((r) => this.said(k.scope, r, ''));
      const shown = this.said(k.scope, JSON.parse(k.shown) as OpRef, '');
      const mine = shown.mine || others.some((o) => o.mine);
      // Les deux personnes en cause suffisent : les autres n'ont rien perdu.
      if (!mine) return [];
      const project = this.project(scopes.get(k.scope)!);
      const by = others[0] ? this.who(others[0]) : 'une personne de l’équipe';
      const message = shown.mine && others.every((o) => !o.mine)
        ? `Supprimé par ${by} pendant que vous le modifiiez. Votre travail est gardé : l’élément est resté.`
        : `Supprimé par ${by}, mais modifié au même moment par ${this.who(shown)}. L’élément est resté.`;
      const canDelete = k.tbl === 'items' && this.maySettle(project);
      return [
        this.make(['gone', k.scope, k.tbl, k.key, ''], markOf(others.map((o) => o.key)), project, this.texts.subject(k.tbl, row), {
          kind: 'removed',
          message,
          at: others.reduce((a, o) => (o.at > a ? o.at : a), shown.at),
          mine,
          actions: canDelete ? ['seen', 'delete'] : ['seen'],
        }),
      ];
    });
  }

  private asides(): Found[] {
    const scopes = this.openScopes();
    const me = this.changes.register.writer()?.memberId;
    // « twin » : la même chose saisie deux fois, une seule se montre ; « taken » : identifiant d'un autre projet. Rien à en faire.
    return this.s.db.all<AsideLine>("SELECT scope, tbl, key, reason, hidden, wanted, shown FROM team_aside WHERE reason NOT IN ('twin', 'taken') AND tbl <> 'events'").flatMap((a) => {
      if (!scopes.has(a.scope)) return [];
      const authors = this.s.db.all<{ m: string; at: string }>(
        "SELECT o.member_id AS m, max(o.at) AS at FROM team_rows r JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq WHERE r.scope = ? AND r.tbl = ? AND r.key = ? AND o.state = 'accepted' GROUP BY o.member_id",
        a.scope,
        a.tbl,
        a.key,
      );
      if (!authors.some((x) => x.m === me)) return [];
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
          at: authors.reduce((x, y) => (y.at > x ? y.at : x), ''),
          mine: true,
          actions: ['seen'],
        }),
      ];
    });
  }
  private asideText(a: AsideLine, row: Row): string {
    const wanted = JSON.parse(a.wanted) as Row;
    const shown = JSON.parse(a.shown) as Row;
    if (a.reason === 'number' || a.reason === 'text') {
      const column = 'ref' in shown ? 'ref' : (Object.keys(shown).find((c) => !['relative_path', 'file_name'].includes(c)) ?? '');
      const [before, now] = [wanted[column], shown[column]];
      return typeof now === 'number'
        ? `Le numéro ${String(before)} était déjà pris par une saisie plus ancienne : c’est maintenant le ${now}.`
        : `« ${String(before)} » était déjà pris par une saisie plus ancienne : c’est maintenant « ${String(now)} ».`;
    }
    if (a.reason === 'cycle') return a.tbl === 'links' ? 'Cette dépendance n’est pas montrée : avec une autre, ajoutée au même moment, elle tournerait en rond.' : 'Deux rattachements faits au même moment tournaient en rond : le plus récent est retiré.';
    if (a.reason === 'parent') return 'Votre saisie n’est pas montrée : ce dont elle fait partie a été retiré. Elle revient si l’élément revient.';
    if (a.reason === 'reference') {
      const columns = Object.keys(wanted).map((c) => this.texts.label(a.tbl, null, row, c));
      return `${[...new Set(columns)].join(', ') || 'Un lien'} : l’élément choisi n’est plus là, la valeur est vide pour le moment.`;
    }
    return 'Votre saisie n’est pas montrée : réunie avec celle d’une autre personne, elle n’est plus valable.';
  }

  private refused(): Found[] {
    const { register } = this.changes;
    const me = register.writer()!.memberId;
    const projects = new Map(this.s.db.all<{ scope: string; of_project: string | null }>('SELECT scope, of_project FROM team_scopes').map((r) => [r.scope, r.of_project]));
    const lots = this.s.db.all<{ scope: string; device_id: string; seq: number }>("SELECT scope, device_id, seq FROM team_ops WHERE state = 'refused' AND member_id = ? AND part_n = 1 ORDER BY at", me);
    return lots.flatMap(({ scope, device_id: deviceId, seq }) => {
      const op = register.op(scope, { deviceId, seq })!;
      const rows = this.lotRows(op);
      const why = op.reason?.startsWith('rights:') ? op.reason.slice('rights:'.length) : 'L’équipe n’a pas pu lire cette saisie.';
      return this.refusal(['lot', scope, '', `${deviceId}:${seq}`, ''], projects.get(scope) ?? null, rows, why, op.at);
    });
  }
  private lotRows(op: OpHeader): TeamRow[] {
    return Array.from({ length: op.part.of }, (_, i) => this.changes.register.rowsOf(op.scope, { deviceId: op.deviceId, seq: op.seq + i })).flat();
  }

  private unsent(): Found[] {
    const projects = new Map(this.s.db.all<{ scope: string; of_project: string | null }>('SELECT scope, of_project FROM team_scopes').map((r) => [r.scope, r.of_project]));
    return this.s.db.all<{ n: number; op: string; reason: string }>('SELECT n, op, reason FROM team_unsent WHERE reason IS NOT NULL ORDER BY n').flatMap(({ n, op: text, reason }) => {
      const op = JSON.parse(text) as AsideOp;
      return projects.has(op.scope) ? this.refusal(['unsent', op.scope, '', String(n), ''], projects.get(op.scope)!, op.rows, reason, op.at) : [];
    });
  }

  /** Un geste d'ici que l'équipe n'a pas retenu. */
  private refusal(place: Place, projectId: string | null, rows: readonly TeamRow[], why: string, at: string): Found[] {
    const useful = rows.filter((r) => r.table !== 'events' && r.table !== 'trash_purges' && this.changes.catalog.byName.has(r.table));
    // Une trace seule du Journal, ou un contenu effacé pour de bon depuis : rien à reprendre.
    if (useful.length === 0) return [];
    const project = this.project(projectId);
    const main = useful.find((r) => r.table === 'items') ?? useful[0]!;
    const rowFor = (r: TeamRow): Row => ({
      ...this.keyRow(r.table, keyText(r.key)),
      ...Object.fromEntries(r.cells.filter((c) => c.key === undefined).map((c) => [c.column, this.valueOf(c)])),
      ...(this.rowOf(r.table, keyText(r.key)) ?? {}),
    });
    const lines = useful.flatMap((r) => this.lines(r, rowFor(r), project, r !== main));
    if (lines.length === 0) return [];
    const open = this.changes.register.isOpen(place[1]);
    const message = `${why.trim().replace(/[.\s]*$/, '.')} Votre saisie n’est pas dans le projet ; elle est gardée ici.`;
    const actions: TeamReviewAction[] = open && this.canRedo(useful) && (place[1] === 'team' || project !== null) && this.maySettle(project) ? ['again', 'seen'] : ['seen'];
    return [this.make(place, markOf(rows, lines, why), project, this.texts.subject(main.table, rowFor(main)), { kind: 'refused', message, lines: lines.slice(0, MAX_LINES), at, mine: true, actions }, markOf(rows, why))];
  }
  private lines(r: TeamRow, row: Row, project: Project | null, named: boolean): TeamReviewEntry['lines'] {
    const t = this.table(r.table);
    const here = this.rowOf(r.table, keyText(r.key));
    const prefix = named ? `${this.texts.subject(r.table, row).text} : ` : '';
    const trashed = r.cells.find((c) => c.column === t.trash);
    if (r.kind === 'delete' || r.kind === 'purge' || (trashed && r.kind === 'update' && this.valueOf(trashed) !== null)) return [{ label: `${prefix}Suppression`, text: 'Supprimer', now: here ? 'Toujours là' : 'Déjà retiré' }];
    const told = r.cells.filter((c) => !t.quiet.has(c.column) && !t.key.includes(c.column) && c.column !== t.trash && !(r.kind === 'insert' && (HIDDEN_AT_BIRTH.has(c.column) || this.valueOf(c) === null)));
    const lines = told.map((c) => {
      const cell = cellId(c);
      return {
        label: `${prefix}${this.texts.label(r.table, project, row, cell)}`,
        text: this.texts.value(r.table, project, row, cell, this.valueOf(c)),
        now: r.kind === 'insert' || !here ? null : this.texts.value(r.table, project, here, cell, this.shownValue(here, cell)),
      };
    });
    return r.kind === 'insert' && lines.length === 0 ? [{ label: `${prefix}Ajout`, text: 'Ajouter', now: null }] : lines.filter((l) => l.text !== (l.now ?? ''));
  }
  /** Refaire une saisie : jamais un effacement définitif, ni une pièce dont le contenu a pu partir, ni une ligne retirée depuis. */
  private canRedo(rows: readonly TeamRow[]): boolean {
    const born = new Set(rows.filter((r) => r.kind === 'insert').map((r) => `${r.table} ${keyText(r.key)}`));
    return rows.every((r) => {
      const t = this.table(r.table);
      if (r.kind === 'purge' || t.file !== null || t.frozen.has(t.key[0]!)) return false;
      if (r.kind === 'insert' || born.has(`${r.table} ${keyText(r.key)}`)) return true;
      const here = this.rowOf(r.table, keyText(r.key));
      return here !== null && !this.isTrashed(r.table, here);
    });
  }

  /** Décisions prises sur le même jalon sans que l'une ait vu l'autre : la table ne se modifie pas, le registre n'y voit donc aucun désaccord. */
  private milestones(): Found[] {
    const { register } = this.changes;
    const scopes = this.openScopes();
    const rows = this.s.db.all<Decision>(
      `SELECT d.id, d.project_id, d.phase_key, d.point_key, d.kind, d.comment, d.decided_by, d.decided_at FROM milestone_decisions d
       WHERE EXISTS (SELECT 1 FROM milestone_decisions x WHERE x.project_id = d.project_id AND x.phase_key IS d.phase_key AND x.point_key IS d.point_key AND x.id <> d.id) ORDER BY d.decided_at DESC, d.rowid DESC`,
    );
    const groups = new Map<string, Decision[]>();
    for (const d of rows) groups.set(JSON.stringify([d.project_id, d.phase_key, d.point_key]), [...(groups.get(JSON.stringify([d.project_id, d.phase_key, d.point_key])) ?? []), d]);
    return [...groups.values()].flatMap((group) => {
      const [last, ...before] = group as [Decision, ...Decision[]];
      const scope = [...scopes].find(([, p]) => p === last.project_id)?.[0];
      const project = this.project(last.project_id);
      if (scope === undefined || !project) return [];
      const birth = (d: Decision) => register.writes(scope, 'milestone_decisions', keyText([d.id])).find((w) => w.kind === 'insert');
      const top = birth(last);
      if (!top) return [];
      const apart = before.flatMap((d) => {
        const w = birth(d);
        const same = w && w.deviceId === top.deviceId && w.seq === top.seq;
        return w && !same && !sawOp(top, w) && !sawOp(w, top) ? [{ d, w }] : [];
      });
      if (apart.length === 0) return [];
      const say = (d: Decision, ref: OpRef): TeamReviewValue => ({ ...this.said(scope, ref, `${MILESTONE_DECISION_LABELS[d.kind]}${d.comment ? ` : ${shorten(d.comment, 500)}` : ''}`), memberName: d.decided_by, at: d.decided_at });
      const place = decisionPlace(this.s.projects.methodOf(project), { phaseKey: last.phase_key, pointKey: last.point_key });
      const shown = say(last, top);
      const others = apart.map(({ d, w }) => say(d, w));
      return [
        this.make(['milestone', scope, 'milestone_decisions', keyText([last.id]), ''], markOf(apart.map(({ d }) => d.id)), project, { text: `${place.charAt(0).toUpperCase()}${place.slice(1)}`, itemId: null }, {
          kind: 'decisions',
          message: 'Deux décisions ont été prises en même temps. La dernière compte, les deux sont au Journal. Si ce n’est pas la bonne, décidez de nouveau.',
          shown,
          others,
          at: last.decided_at,
          mine: shown.mine || others.some((o) => o.mine),
          actions: ['seen'],
        }),
      ];
    });
  }

  private make(place: Place, mark: string, project: Project | null, subject: { text: string; itemId: string | null }, rest: Partial<TeamReviewEntry> & Pick<TeamReviewEntry, 'kind' | 'message' | 'at' | 'mine' | 'actions'>, lasting = mark): Found {
    return {
      place,
      lasting,
      entry: { id: idOf(place), mark, projectId: project?.id ?? null, projectName: project?.name ?? null, itemId: subject.itemId, subject: subject.text, field: null, shown: null, others: [], lines: [], ...rest },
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
      if (computed) this.s.items.update({ id: entry.itemId!, rev: this.s.items.get(entry.itemId!).rev, fields: {} });
      if (choice.kind === 'shown') {
        const left = this.cellsOf(scope, table, key, cell);
        if (left.length > 0) this.changes.affirm(table, key, left);
        if (!computed) this.tell(place, entry, `${entry.field} : ${quoted(entry.shown!.text)} gardé, ${entry.others.map((o) => `${quoted(o.text)} (${o.memberName ?? 'autre personne'})`).join(', ')} écarté`);
        return;
      }
      const other = entry.others.find((o) => o.key === choice.key);
      if (!other) throw new PosError('CONFLICT', CHANGED);
      this.take(scope, table, key, this.cellsOf(scope, table, key, cell), refOf(other.key));
      this.tell(place, entry, `${entry.field} : ${quoted(other.text)} (${other.memberName ?? 'autre personne'}) repris, à la place de ${quoted(entry.shown!.text)}`);
    });
  }

  /** Cases du groupe, celles en désaccord et celles qui les accompagnent. */
  private cellsOf(scope: string, table: string, key: string, first: string): string[] {
    const t = this.table(table);
    const group = this.groupOf(t, first);
    const open = this.s.db.all<{ cell: string }>("SELECT cell FROM team_conflicts WHERE scope = ? AND tbl = ? AND key = ? AND cell <> ''", scope, table, key).map((r) => r.cell);
    return group.some((c) => open.includes(c)) ? [...group] : [];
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
    if (table === 'items' && (one.column === 'title' || one.column === 'phase' || one.column === 'fields')) {
      const id = String(keyValues(key)[0]);
      const { rev } = this.s.items.get(id);
      if (one.column === 'title') this.s.items.update({ id, rev, title: String(one.value) });
      else if (one.column === 'phase') this.s.items.update({ id, rev, phase: one.value === null ? null : String(one.value) });
      else this.s.items.update({ id, rev, fields: { [one.key!]: one.value === null ? null : (JSON.parse(String(one.value)) as string) } });
      return;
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

  /** Le choix, au Journal : sur la fiche si c'en est une, sinon sur le projet. */
  private tell(place: Place, entry: TeamReviewEntry, summary: string): void {
    const [, , table] = place;
    const text = `Saisies faites en même temps. ${table === 'items' || table === 'projects' ? '' : `${entry.subject}. `}${summary}`;
    if (entry.itemId !== null) this.s.record({ projectId: entry.projectId, entityKind: 'item', entityId: entry.itemId, action: 'team.settled', data: { summary: text } });
    else if (entry.projectId !== null) this.s.record({ projectId: entry.projectId, entityKind: 'project', entityId: entry.projectId, action: 'team.settled', data: { summary: text } });
    else this.s.record({ projectId: null, entityKind: 'team', entityId: 'team', action: 'team.settled', data: { summary: text } });
  }

  read(entries: readonly { id: string; mark: string }[]): void {
    this.s.tx(() => {
      const found = new Map(this.find().map((f) => [f.entry.id, f]));
      for (const { id, mark } of entries) {
        const f = found.get(id);
        // Changée depuis : elle se montre encore, avec ce qu'elle dit maintenant.
        if (!f || f.entry.mark !== mark || !f.entry.actions.includes('seen')) continue;
        this.s.db.run('INSERT INTO team_review_read (scope, id, mark) VALUES (?, ?, ?) ON CONFLICT (scope, id) DO UPDATE SET mark = excluded.mark', f.place[1], id, f.lasting);
        this.noteNumber(f);
      }
    });
  }
  /** Référence changée par un doublon : son auteur l'inscrit au Journal en la lisant, une fois, depuis l'ordinateur qui a créé la fiche. */
  private noteNumber({ place: [kind, scope, table, key], entry }: Found): void {
    if (kind !== 'aside' || table !== 'items' || entry.itemId === null || entry.projectId === null) return;
    const { register } = this.changes;
    const born = register.writes(scope, table, key).find((w) => w.kind === 'insert');
    const reason = this.s.db.get<{ reason: string }>('SELECT reason FROM team_aside WHERE scope = ? AND tbl = ? AND key = ?', scope, table, key)?.reason;
    if (reason !== 'number' || born?.deviceId !== register.writer()?.deviceId) return;
    try {
      this.s.projects.assertWritable(this.s.projects.get(entry.projectId));
    } catch (e) {
      // Projet clôturé, prêté ou en Lecture : lire l'avis reste permis, sans trace.
      if (PosError.is(e)) return;
      throw e;
    }
    this.s.record({ projectId: entry.projectId, entityKind: 'item', entityId: entry.itemId, action: 'team.renumbered', data: { summary: `Référence en double. ${entry.message}` } });
  }

  again(id: string, mark: string): void {
    this.s.tx(() => {
      const { place, entry } = this.wanted(id, mark, 'again');
      const [kind, scope, , key] = place;
      if (entry.projectId !== null) this.s.projects.assertWritable(this.s.projects.get(entry.projectId));
      if (kind === 'unsent') {
        const { op } = this.s.db.get<{ op: string }>('SELECT op FROM team_unsent WHERE n = ?', Number(key))!;
        this.changes.giveAgain(JSON.parse(op) as AsideOp);
        this.s.db.run('DELETE FROM team_unsent WHERE n = ?', Number(key));
        return;
      }
      const { register } = this.changes;
      const op = register.op(scope, refOf(key))!;
      // Datée d'aujourd'hui : ce qui a changé depuis était sous les yeux de la personne.
      const rows = reborn(this.lotRows(op));
      this.changes.giveAgain({ scope, gestureId: newId(), method: op.method, at: this.s.clockNow(), seen: register.received(scope), rows, files: [] });
      this.s.db.run('INSERT INTO team_review_read (scope, id, mark) VALUES (?, ?, ?) ON CONFLICT (scope, id) DO UPDATE SET mark = excluded.mark', scope, id, REDONE);
    });
  }
}

const MAX_LINES = 12;
const REDONE = 'refaite';
/** À la création, ce qui ne dit rien à la personne. */
const HIDDEN_AT_BIRTH = new Set(['project_id', 'item_id', 'list_id', 'type_key', 'origin', 'method_element', 'meeting_id', 'document_id']);
const refOf = (key: string): OpRef => {
  const at = key.lastIndexOf(':');
  return { deviceId: key.slice(0, at), seq: Number(key.slice(at + 1)) };
};
/** Une création refusée garde son identifiant au registre, où il ne sert plus : la même chose repart sous des identifiants neufs. */
function reborn(rows: readonly TeamRow[]): TeamRow[] {
  let text = JSON.stringify(rows);
  for (const r of rows) if (r.kind === 'insert' && r.key.length === 1 && UUID.test(String(r.key[0]))) text = text.replaceAll(String(r.key[0]), newId());
  return JSON.parse(text) as TeamRow[];
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const SERVICE = 'team.review';
export const teamReviewOf = (session: WorkspaceSession): TeamReview => session.service(SERVICE, (s) => new TeamReview(s));
