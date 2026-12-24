/**
 * Renvoi vers l'outil (D-589, UC-39) : préparer (relire, comparer, montrer), puis appliquer après accord.
 *
 * Opération distincte de la lecture, où l'outil reste maître. Elle part des liens existants (`connector_links`) et de leur
 * dernier état, gardé en **empreinte à clé** (`linkFingerprint`) : jamais une valeur en base.
 * - Préparer : seuls les éléments dont un champ permis n'a plus l'empreinte du dernier état sont relus. Changé dans Project OS
 *   seulement → à envoyer ; changé des deux côtés, ou dernier état perdu → conflit à trancher ; changé dans l'outil seulement →
 *   laissé à la lecture. Rien n'est écrit dans l'outil.
 * - Appliquer : la préparation montrée est gardée en mémoire (dix minutes, une seule fois). Chaque enregistrement est relu juste
 *   avant l'envoi ; s'il diffère de ce qui a été montré, rien ne part pour lui. La trace est écrite avant la requête.
 * - Après l'envoi, l'enregistrement est relu : seuls les champs retrouvés sont dits envoyés, et eux seuls mettent à jour le
 *   dernier état du lien, si bien que la lecture suivante n'y voit ni conflit ni changement.
 */
import type { WritebackChange, WritebackChoices, WritebackLine, WritebackPreparation, WritebackResult, WritebackResultLine } from '../../../../core/contracts/api/connectors-renvoi';
import type { Item } from '../../../../core/contracts/entities';
import { PosError } from '../../../../core/contracts/errors';
import { newId } from '../../../../core/domain/ids';
import { plural } from '../../../../core/domain/text';
import { REKEYED_BASE } from '../../../../core/connectors';
import { pointerGet } from '../../../../core/connectors/descriptor';
import { itemValue, readTarget, showTarget, spellings, type TargetValue, type ValueContext } from '../../../../core/connectors/values';
import { isCutCell, outgoingText, recordCells, sameOutgoing, type ColumnChange, type StatusMap } from '../../../../core/connectors/writeback';
import { checksumOf } from '../../../util/hash';
import { parseJson } from '../../../util/json';
import { ACCORD_MINUTES } from '../accord';
import type { Fingerprint, LinkRow } from '../service-support';
import { askTool, type ToolAccess, type ToolAnswer } from './exchange';
import { WritebackSettingsService, type OfferedField, type SendRow, type Target } from './settings';

/** Enregistrements relus au plus par préparation : le reste est annoncé et vient à la suivante. */
export const PREPARE_MAX = 100;

interface PlannedChange extends ColumnChange {
  target: string;
  label: string;
}
interface PlannedLine {
  line: WritebackLine;
  itemRev: number;
  toolId: string | null;
  changes: PlannedChange[];
}
interface Plan {
  connectionId: string;
  at: number;
  connRev: number;
  settingsRev: number;
  lines: PlannedLine[];
}
interface ReadRecord {
  raw: unknown;
  cells: Map<string, string>;
  revision: string | null;
}
type Base = Record<string, unknown>;

/** Valeur changée depuis le dernier échange ; une personne renommée ou fusionnée n'est pas un changement. */
const changedSince = (ctx: ValueContext, target: string, value: TargetValue, known: unknown, fp: Fingerprint): boolean => !spellings(ctx, target, value).some((v) => known === fp(target, v));

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const NOT_SENT = 'Rien n’a été envoyé pour cette ligne.';

export class WritebackService extends WritebackSettingsService {
  private readonly plans = new Map<string, Plan>();

  /* ---------------------------------------------------------------------------------- Lecture seule */

  private async read(t: Target, access: ToolAccess, id: string): Promise<{ ok: true; record: ReadRecord } | { ok: false; cause: string; stop: boolean }> {
    if (!t.adapter.id.test(id)) return { ok: false, cause: 'Identifiant distant inattendu : il n’est pas envoyé à l’outil.', stop: false };
    const a = await askTool(access, t.adapter.read(t.ctx, id));
    if (a.kind !== 'ok') return { ok: false, cause: a.cause, stop: a.stop };
    return this.parse(t, access, a.body, id);
  }

  private parse(t: Target, access: ToolAccess, body: unknown, id: string): { ok: true; record: ReadRecord } | { ok: false; cause: string; stop: boolean } {
    const raw = t.adapter.record(body);
    try {
      const row = recordCells(access.descriptor, raw);
      if (!row) return { ok: false, cause: `${t.adapter.tool} l’a archivé ou ne le range plus parmi les enregistrements lus.`, stop: false };
      if (row.id !== id) return { ok: false, cause: `${t.adapter.tool} a rendu un autre enregistrement que celui demandé.`, stop: false };
      return { ok: true, record: { raw, cells: row.cells, revision: t.adapter.revision(raw) } };
    } catch {
      return { ok: false, cause: `Réponse inattendue de ${t.adapter.tool}.`, stop: false };
    }
  }

  private links(id: string): LinkRow[] {
    return this.s.db.all<LinkRow>('SELECT * FROM connector_links WHERE connection_id = ? ORDER BY entry_key', id);
  }

  private fingerprints(t: Target, links: readonly LinkRow[]): Fingerprint {
    const fp = this.linkFingerprint(t.conn, links, true);
    if (!fp) throw new PosError('INTERNAL', 'Clé de comparaison absente : rien n’est comparé ni envoyé.');
    return fp;
  }

  /** Valeur de l'outil montrée : libellé du statut choisi plutôt que son identifiant (liste Trello). */
  private showCell(field: OfferedField, cell: string, statuses: StatusMap): string {
    return field.kind === 'status' ? (Object.values(statuses).find((s) => s.value === cell)?.label ?? cell) : cell;
  }

  /** Comparaison d'un champ : base (empreinte), Project OS, outil. `null` : même valeur des deux côtés. */
  private compare(ctx: ValueContext, field: OfferedField, item: Item, base: Base | null, cell: string, fp: Fingerprint, statuses: StatusMap, choice: 'send' | 'keep' | null): { change: WritebackChange; out: PlannedChange | null } | null {
    const mine = itemValue(item, field.target);
    const theirs = readTarget(ctx, field.target, cell);
    if (theirs.ok && sameOutgoing(field.kind, mine, theirs.value)) return null;
    const known = base?.[field.target];
    const lost = base !== null && (known === undefined || known === REKEYED_BASE);
    const mineChanged = base === null || lost || changedSince(ctx, field.target, mine, known, fp);
    const theirsChanged = base !== null && (lost || !theirs.ok || changedSince(ctx, field.target, theirs.value, known, fp));
    const change: WritebackChange = { target: field.target, label: field.label, before: this.showCell(field, cell, statuses), after: showTarget(ctx, field.target, mine), state: 'send', choice: null, note: null };
    if (!mineChanged) return { change: { ...change, state: 'tool', note: 'Changé dans l’outil seulement : la prochaine lecture le reprendra.' }, out: null };
    if (isCutCell(cell)) return { change: { ...change, before: `${cell.slice(0, 200)}…`, state: 'blocked', note: 'Texte de l’outil trop long pour être lu en entier : il n’est jamais réécrit.' }, out: null };
    const text = outgoingText(ctx, field, field.kind, mine, statuses);
    if (!text.ok) return { change: { ...change, state: 'blocked', note: text.reason }, out: null };
    if (field.kind === 'status') change.after = `${change.after} (${statuses[String(mine)]!.label})`;
    const out: PlannedChange = { column: field.column, kind: field.kind, text: text.text, ref: text.ref, before: cell, target: field.target, label: field.label };
    if (!theirsChanged) return { change, out };
    const note = lost ? 'Le dernier état échangé n’est plus connu et les deux valeurs diffèrent.' : !theirs.ok ? 'La valeur de l’outil n’est pas reconnue par la connexion.' : 'Changé des deux côtés depuis le dernier échange.';
    return { change: { ...change, state: 'conflict', choice, note }, out: choice === 'send' ? out : null };
  }

  async prepare(id: string, choices: WritebackChoices): Promise<WritebackPreparation> {
    const { t, s, fields } = this.ready(id);
    // Un envoi en cours a sa trace `pending` : elle ne se relit pas avant la fin.
    if (this.inFlight.has(id)) throw new PosError('CONFLICT', 'Un renvoi ou une synchronisation est en cours pour cette connexion : attendez sa fin.');
    const access = this.access(t);
    const items = this.s.items.list({ projectId: t.project.id, includeDeleted: true });
    const byId = new Map(items.map((i) => [i.id, i]));
    const ctx = this.values(t, items);
    const links = this.links(id);
    const fp = this.fingerprints(t, links);
    const unknown = this.unknownSends(id);
    const lines: PlannedLine[] = [];
    let stopped: string | null = null;

    const candidates = links.flatMap((link) => {
      const item = link.item_id ? byId.get(link.item_id) : undefined;
      if (!item || item.deletedAt || !link.row_key) return [];
      const base = parseJson<Base>(link.base, {});
      const pending = unknown.filter((u) => u.kind === 'update' && u.item_id === item.id);
      return pending.length || fields.some((f) => changedSince(ctx, f.target, itemValue(item, f.target), base[f.target], fp)) ? [{ item, base, toolId: link.row_key, pending }] : [];
    });
    // Un envoi d'issue inconnue est relu en premier : il ne doit pas attendre derrière une longue liste.
    candidates.sort((a, b) => Number(b.pending.length > 0) - Number(a.pending.length > 0));
    for (const c of candidates.slice(0, PREPARE_MAX)) {
      const line: WritebackLine = { itemId: c.item.id, ref: c.item.ref, title: c.item.title, kind: 'update', toolId: c.toolId, status: 'none', note: null, changes: [], twins: [] };
      const got = await this.read(t, access, c.toolId);
      this.assertOpen();
      if (!got.ok) {
        lines.push({ line: { ...line, status: 'error', note: got.cause }, itemRev: c.item.rev, toolId: c.toolId, changes: [] });
        if (got.stop) {
          stopped = `${got.cause} La préparation s’est arrêtée là.`;
          break;
        }
        continue;
      }
      if (c.pending.length) line.note = this.settleUpdate(t, ctx, c.item, got.record, c.pending, fp);
      const out: PlannedChange[] = [];
      for (const f of fields) {
        const r = this.compare(ctx, f, c.item, c.base, got.record.cells.get(f.column) ?? '', fp, s.statuses, choices.conflicts?.[c.item.id]?.[f.target] ?? null);
        if (!r) continue;
        line.changes.push(r.change);
        if (r.out) out.push(r.out);
      }
      const allowed = await this.permitted(t, access, c.toolId, got.record.raw, out, line);
      this.assertOpen();
      if (line.changes.some((x) => x.state === 'conflict' && x.choice === null)) line.status = 'waiting';
      else if (line.status !== 'error' && allowed.length) line.status = 'ready';
      if (line.changes.length || line.note) lines.push({ line, itemRev: c.item.rev, toolId: c.toolId, changes: line.status === 'ready' ? allowed : [] });
    }
    if (!stopped && choices.create && Object.keys(choices.create).length) {
      const created = await this.prepareCreations(t, ctx, fields, s.statuses, s.create, choices.create, items, unknown);
      lines.push(...created.lines);
      stopped = created.stopped;
    }
    this.assertOpen();
    const fingerprint = checksumOf({ id, conn: t.conn.rev, settings: s.rev, lines: lines.map((l) => ({ line: l.line, rev: l.itemRev, changes: l.changes })) });
    const now = Date.now();
    for (const [k, p] of this.plans) if (now - p.at > ACCORD_MINUTES * 60_000) this.plans.delete(k);
    this.plans.set(fingerprint, { connectionId: id, at: now, connRev: Number(t.conn.rev), settingsRev: s.rev, lines });
    return { connectionId: id, tool: t.adapter.tool, fingerprint, at: this.s.now(), lines: lines.map((l) => l.line), ready: lines.filter((l) => l.line.status === 'ready').length, remaining: Math.max(0, candidates.length - PREPARE_MAX), stopped };
  }

  /** Retire les changements que l'outil refuserait d'emblée (passage de statut non offert) et le dit sur la ligne. */
  private async permitted(t: Target, access: ToolAccess, toolId: string, raw: unknown, out: PlannedChange[], line: WritebackLine): Promise<PlannedChange[]> {
    if (!out.length) return out;
    const more = t.adapter.before?.(t.ctx, toolId, out) ?? null;
    const extra = more ? await askTool(access, more) : null;
    if (extra && extra.kind !== 'ok') {
      line.status = 'error';
      line.note = extra.cause;
      return [];
    }
    const { refused } = t.adapter.update(t.ctx, toolId, raw, out, extra?.kind === 'ok' ? extra.body : undefined);
    for (const r of refused) {
      const c = out.find((x) => x.column === r.column);
      const shown = line.changes.find((x) => x.target === c?.target);
      if (shown) Object.assign(shown, { state: 'blocked', note: r.reason });
    }
    return out.filter((c) => !refused.some((r) => r.column === c.column));
  }

  /** Envoi d'issue inconnue, relu : ce qui est arrivé est dit, et le dernier état du lien suit. Rien n'est renvoyé ici. */
  private settleUpdate(t: Target, ctx: ValueContext, item: Item, record: ReadRecord, pending: readonly SendRow[], fp: Fingerprint): string {
    const offered = this.offered(t).fields;
    const targets = new Set(pending.flatMap((p) => parseJson<string[]>(p.targets, [])));
    const sent = offered.filter((f) => targets.has(f.label));
    const arrived = sent.filter((f) => this.sameNow(ctx, f, item, record));
    const all = arrived.length === sent.length;
    const some = arrived.length > 0;
    // Un champ qui n'est plus relié ne se relit pas : son issue reste inconnue, jamais dite arrivée ou non envoyée.
    const [outcome, cause, note] =
      sent.length < targets.size
        ? ['unknown', 'Relu depuis, mais un champ envoyé n’est plus relié : à vérifier dans l’outil.', `L’envoi précédent est d’issue inconnue et un de ses champs n’est plus relié : vérifiez-le dans ${t.adapter.tool}.`]
        : all
          ? ['sent', 'Issue inconnue, relue depuis : arrivé.', 'L’envoi précédent, d’issue inconnue, est bien arrivé.']
          : some
            ? ['partial', 'Issue inconnue, relue depuis : arrivé en partie.', 'L’envoi précédent, d’issue inconnue, est arrivé en partie.']
            : ['not_sent', 'Issue inconnue, relue depuis : non retrouvé dans l’outil.', 'L’envoi précédent est d’issue inconnue : la valeur de Project OS n’est pas retrouvée dans l’outil.'];
    this.s.tx(() => {
      this.mergeBase(t, item.id, ctx, arrived, record, fp);
      for (const p of pending) this.s.db.run('UPDATE connector_writeback_sends SET settled = 1, outcome = ?, cause = ? WHERE id = ?', outcome, cause, p.id);
    });
    return note;
  }

  private sameNow(ctx: ValueContext, f: OfferedField, item: Item, record: ReadRecord): boolean {
    const r = readTarget(ctx, f.target, record.cells.get(f.column) ?? '');
    return r.ok && sameOutgoing(f.kind, itemValue(item, f.target), r.value);
  }

  /** Dernier état du lien : la valeur **relue dans l'outil**, en empreinte, pour les champs donnés seulement. */
  private mergeBase(t: Target, itemId: string, ctx: ValueContext, fields: readonly OfferedField[], record: ReadRecord, fp: Fingerprint): void {
    if (!fields.length) return;
    const link = this.s.db.get<LinkRow>('SELECT * FROM connector_links WHERE connection_id = ? AND item_id = ?', t.conn.id, itemId);
    if (!link) return;
    const base = parseJson<Base>(link.base, {});
    for (const f of fields) {
      const r = readTarget(ctx, f.target, record.cells.get(f.column) ?? '');
      if (r.ok) base[f.target] = fp(f.target, r.value);
    }
    this.s.db.run('UPDATE connector_links SET base = ? WHERE connection_id = ? AND entry_key = ?', JSON.stringify(base), t.conn.id, link.entry_key);
  }

  /**
   * Créations demandées : la source est relue en entier pour chercher un enregistrement non relié de même titre (doublon, ou
   * création précédente d'issue inconnue). Un tel cas attend un choix explicite : relier, ou créer malgré tout.
   */
  private async prepareCreations(t: Target, ctx: ValueContext, fields: OfferedField[], statuses: StatusMap, defaults: Record<string, string>, asked: NonNullable<WritebackChoices['create']>, items: Item[], unknown: readonly SendRow[]): Promise<{ lines: PlannedLine[]; stopped: string | null }> {
    const possible = new Map(this.creatable(t, items).map((i) => [i.id, i]));
    const reading = await this.snapshot(t.conn);
    if (!reading || !('source' in reading)) return { lines: [], stopped: `La recherche de doublons a échoué : ${reading && 'error' in reading ? reading.error : 'lecture impossible.'} Aucune création n’est préparée.` };
    const linked = new Set(this.links(t.conn.id).map((l) => l.entry_key));
    const titleColumn = t.config.fields.find((f) => f.target === 'title')?.column;
    const at = titleColumn ? reading.source.table.headers.indexOf(titleColumn) : -1;
    const free = at < 0 ? [] : reading.source.table.rows.filter((r) => !linked.has(r.cells[0]!)).map((r) => ({ id: r.cells[0]!, title: r.cells[at] ?? '' }));
    const key = (x: string) => x.trim().toLowerCase();
    const missing = t.adapter.optionRequests(t.ctx).length ? t.adapter.parseOptions([]).create.filter((c) => !defaults[c.key]) : [];
    const lines: PlannedLine[] = [];
    for (const [itemId, choice] of Object.entries(asked)) {
      const item = possible.get(itemId);
      if (!item || lines.length >= PREPARE_MAX) continue;
      const twins = free.filter((r) => key(r.title) === key(item.title)).slice(0, 5);
      const before = unknown.some((u) => u.kind === 'create' && u.item_id === item.id);
      const line: WritebackLine = { itemId, ref: item.ref, title: item.title, kind: typeof choice === 'object' ? 'link' : 'create', toolId: null, status: 'ready', note: null, changes: [], twins };
      const changes: PlannedChange[] = [];
      if (typeof choice === 'object') {
        if (twins.some((x) => x.id === choice.link)) line.toolId = choice.link;
        else Object.assign(line, { status: 'waiting', kind: 'create', note: 'Cet enregistrement n’est plus libre dans l’outil : choisissez de nouveau.' });
      } else {
        for (const f of fields) {
          if (itemValue(item, f.target) === null) continue;
          const r = this.compare(ctx, f, item, null, '', () => '', statuses, null);
          if (!r) continue;
          line.changes.push(r.change);
          if (r.out) changes.push(r.out);
        }
        const needed = missing.filter((m) => !(m.unlessStatus && changes.some((c) => c.kind === 'status')));
        if (!changes.some((c) => c.target === 'title')) Object.assign(line, { status: 'error', note: 'Le titre doit faire partie des champs renvoyés pour créer un enregistrement.' });
        else if (needed.length) Object.assign(line, { status: 'error', note: `Réglages du renvoi : choisissez d’abord ${needed.map((m) => `« ${m.label} »`).join(' et ')}.` });
        else if (choice === 'ask' && (twins.length || before))
          Object.assign(line, { status: 'waiting', note: before ? 'Une création précédente a une issue inconnue : vérifiez dans l’outil avant de créer de nouveau.' : 'Un enregistrement de même titre existe déjà dans l’outil.' });
      }
      lines.push({ line, itemRev: item.rev, toolId: line.toolId, changes: line.status === 'ready' ? changes : [] });
    }
    return { lines, stopped: null };
  }

  /* ------------------------------------------------------------------------------------- Application */

  async apply(p: { id: string; fingerprint: string }): Promise<WritebackResult> {
    const { t, s, fields } = this.ready(p.id);
    const plan = this.plans.get(p.fingerprint);
    if (!plan || plan.connectionId !== p.id || Date.now() - plan.at > ACCORD_MINUTES * 60_000)
      throw new PosError('CONFLICT', `Cette préparation n’est plus valable : elle sert une seule fois, pendant ${ACCORD_MINUTES} minutes. Préparez de nouveau le renvoi. Rien n’a été envoyé.`);
    if (plan.connRev !== Number(t.conn.rev) || plan.settingsRev !== s.rev) throw new PosError('CONFLICT', 'La connexion ou les réglages du renvoi ont changé : préparez de nouveau le renvoi. Rien n’a été envoyé.');
    if (this.inFlight.has(p.id)) throw new PosError('CONFLICT', 'Un renvoi ou une synchronisation est déjà en cours pour cette connexion. Rien n’a été envoyé.');
    if (!plan.lines.some((l) => l.line.status === 'ready')) throw new PosError('VALIDATION', 'Aucune ligne n’est prête : rien n’a été envoyé.');
    const access = this.access(t);
    this.inFlight.add(p.id);
    this.plans.delete(p.fingerprint);
    const lines: WritebackResultLine[] = [];
    let stopped: string | null = null;
    try {
      for (const planned of plan.lines) {
        const l = planned.line;
        if (l.status !== 'ready') continue;
        const line: WritebackResultLine = { itemId: l.itemId, ref: l.ref, title: l.title, toolId: l.toolId, outcome: 'not_sent', done: [], refused: [], cause: null };
        lines.push(line);
        if (stopped) {
          line.cause = 'Le renvoi s’est arrêté avant cette ligne.';
          continue;
        }
        const stop = l.kind === 'link' ? await this.link(t, access, planned, line) : l.kind === 'create' ? await this.create(t, access, fields, planned, line, s.create) : await this.update(t, access, fields, planned, line);
        this.assertOpen();
        if (stop) stopped = line.cause;
      }
    } finally {
      this.inFlight.delete(p.id);
      if (lines.length && !this.s.isClosed) this.s.tx(() => this.journal(t, this.resultText(t, lines)));
    }
    return { connectionId: p.id, tool: t.adapter.tool, lines, stopped };
  }

  private resultText(t: Target, lines: readonly WritebackResultLine[]): string {
    const n = (o: WritebackResultLine['outcome']) => lines.filter((l) => l.outcome === o).length;
    const parts = [
      n('sent') ? plural(n('sent'), 'envoyé', 'envoyés') : '', n('partial') ? `${n('partial')} en partie` : '', n('linked') ? plural(n('linked'), 'relié', 'reliés') : '',
      n('refused') ? plural(n('refused'), 'refusé', 'refusés') : '', n('unknown') ? `${n('unknown')} d’issue inconnue` : '', n('not_sent') ? plural(n('not_sent'), 'non envoyé', 'non envoyés') : '',
    ].filter(Boolean);
    return `Renvoi vers ${t.adapter.tool} (« ${t.conn.label} ») : ${parts.join(', ')}`;
  }

  /** Élément inchangé depuis la préparation, sinon `null` et la cause. */
  private unchanged(planned: PlannedLine, line: WritebackResultLine): Item | null {
    const item = this.s.db.get<{ id: string }>('SELECT id FROM items WHERE id = ?', planned.line.itemId) ? this.s.items.get(planned.line.itemId) : null;
    if (item && !item.deletedAt && item.rev === planned.itemRev) return item;
    line.cause = `L’élément a changé dans Project OS depuis la préparation. ${NOT_SENT}`;
    return null;
  }

  private linkOf(t: Target, itemId: string): LinkRow | undefined {
    return this.s.db.get<LinkRow>('SELECT * FROM connector_links WHERE connection_id = ? AND item_id = ?', t.conn.id, itemId);
  }

  private trace(t: Target, kind: SendRow['kind'], itemId: string, rowKey: string | null, targets: readonly string[]): string {
    const id = newId();
    this.s.tx(() =>
      this.s.db.run("INSERT INTO connector_writeback_sends (id, connection_id, project_id, at, by_name, kind, item_id, row_key, outcome, targets) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)", id, t.conn.id, t.project.id, this.s.now(), this.s.actor.name, kind, itemId, rowKey, JSON.stringify(targets)),
    );
    return id;
  }

  private settle(id: string, line: WritebackResultLine): void {
    const cause = [line.cause, ...line.refused.map((r) => `${r.label} : ${r.reason}`)].filter(Boolean).join(' ').slice(0, 1000) || null;
    this.s.db.run('UPDATE connector_writeback_sends SET outcome = ?, cause = ?, row_key = ? WHERE id = ?', line.outcome, cause, line.toolId, id);
  }

  /** Une ligne à modifier ; rend vrai si le renvoi doit s'arrêter. */
  private async update(t: Target, access: ToolAccess, fields: OfferedField[], planned: PlannedLine, line: WritebackResultLine): Promise<boolean> {
    const item = this.unchanged(planned, line);
    if (!item) return false;
    const toolId = planned.toolId!;
    if (this.linkOf(t, item.id)?.row_key !== toolId) {
      line.cause = `L’élément n’est plus relié à cet enregistrement. ${NOT_SENT}`;
      return false;
    }
    const now = await this.read(t, access, toolId);
    this.assertOpen();
    if (!now.ok) {
      line.cause = `${now.cause} ${NOT_SENT}`;
      return now.stop;
    }
    if (planned.changes.some((c) => (now.record.cells.get(c.column) ?? '') !== c.before)) {
      line.cause = `L’enregistrement a changé dans ${t.adapter.tool} depuis la préparation : préparez de nouveau. ${NOT_SENT}`;
      return false;
    }
    return this.push(t, access, fields, item, toolId, now.record, planned.changes, line);
  }

  /** Envoi des changements d'un enregistrement déjà relu, puis relecture : seuls les champs retrouvés sont dits envoyés. */
  private async push(t: Target, access: ToolAccess, fields: OfferedField[], item: Item, toolId: string, record: ReadRecord, changes: readonly PlannedChange[], line: WritebackResultLine): Promise<boolean> {
    const labelOf = (column: string) => changes.find((c) => c.column === column)?.label ?? column;
    const more = t.adapter.before?.(t.ctx, toolId, changes) ?? null;
    const extra = more ? await askTool(access, more) : null;
    this.assertOpen();
    if (extra && extra.kind !== 'ok') {
      line.cause = `${extra.cause} ${NOT_SENT}`;
      return extra.stop;
    }
    const plan = t.adapter.update(t.ctx, toolId, record.raw, changes, extra?.kind === 'ok' ? extra.body : undefined);
    line.refused.push(...plan.refused.map((r) => ({ label: labelOf(r.column), reason: r.reason })));
    if (!plan.steps.length) {
      line.outcome = 'refused';
      return false;
    }
    const tried = plan.steps.flatMap((x) => x.columns);
    const traceId = this.trace(t, 'update', item.id, toolId, tried.map(labelOf));
    let bad: Exclude<ToolAnswer, { kind: 'ok' }> | null = null;
    const accepted = new Set<string>();
    const why = new Map<string, string>();
    for (const [i, step] of plan.steps.entries()) {
      if (i > 0 && t.adapter.pauseMs) await wait(t.adapter.pauseMs);
      const a = await askTool(access, step.request);
      if (a.kind === 'ok') for (const c of step.columns) accepted.add(c);
      else {
        for (const c of step.columns) why.set(c, a.cause);
        bad = a;
        if (a.stop) break;
      }
    }
    if (bad?.kind === 'unknown') {
      line.outcome = 'unknown';
      line.cause = `${bad.cause} La prochaine préparation relira cet enregistrement ; rien n’est renvoyé d’ici là.`;
      this.assertOpen();
      this.settle(traceId, line);
      return true;
    }
    if (t.adapter.pauseMs) await wait(t.adapter.pauseMs);
    const after = accepted.size ? await this.read(t, access, toolId) : null;
    this.assertOpen();
    if (after && !after.ok) {
      line.outcome = 'unknown';
      line.cause = `${t.adapter.tool} a accepté l’envoi, mais la relecture a échoué : ${after.cause} La prochaine préparation le relira.`;
      this.settle(traceId, line);
      return after.stop;
    }
    const items = this.s.items.list({ projectId: t.project.id, includeDeleted: true });
    const ctx = this.values(t, items);
    const kept: OfferedField[] = [];
    for (const column of tried) {
      const field = fields.find((f) => f.column === column)!;
      const change = changes.find((c) => c.column === column)!;
      if (after?.ok && this.arrived(ctx, field, change.text, after.record)) {
        kept.push(field);
        line.done.push(field.label);
      } else line.refused.push({ label: field.label, reason: why.get(column) ?? (accepted.has(column) ? `${t.adapter.tool} a accepté l’envoi sans retenir cette valeur : ce changement n’est sans doute pas permis à la connexion.` : 'Non envoyé : le renvoi s’est arrêté.') });
    }
    line.outcome = !line.refused.length ? 'sent' : line.done.length ? 'partial' : bad?.kind === 'not_sent' ? 'not_sent' : 'refused';
    if (bad) line.cause = bad.cause;
    this.s.tx(() => {
      if (after?.ok) this.mergeBase(t, item.id, ctx, kept, after.record, this.fingerprints(t, this.links(t.conn.id)));
      this.settle(traceId, line);
    });
    return bad?.stop ?? false;
  }

  /** La valeur relue est celle qui a été envoyée (les deux textes passent par la conversion de la lecture). */
  private arrived(ctx: ValueContext, field: OfferedField, text: string, record: ReadRecord): boolean {
    const sent = readTarget(ctx, field.target, text);
    const got = readTarget(ctx, field.target, record.cells.get(field.column) ?? '');
    return sent.ok && got.ok && sameOutgoing(field.kind, sent.value as TargetValue, got.value);
  }

  /** Lien neuf : dernier état connu pour les champs égaux des deux côtés, « à comparer » pour les autres. */
  private insertLink(t: Target, item: Item, toolId: string, record: ReadRecord | null, syncId: string): void {
    const links = this.links(t.conn.id);
    if (links.some((l) => l.item_id === item.id || l.entry_key === toolId)) throw new PosError('CONFLICT', 'L’élément ou l’enregistrement est déjà relié.');
    const fp = this.fingerprints(t, links);
    const ctx = this.values(t, this.s.items.list({ projectId: t.project.id, includeDeleted: true }));
    const base: Record<string, string> = {};
    for (const f of t.config.fields) {
      const mine = itemValue(item, f.target);
      const theirs = record ? readTarget(ctx, f.target, record.cells.get(f.column) ?? '') : null;
      const kind = t.adapter.columns.find((c) => c.column === f.column)?.kind ?? 'text';
      base[f.target] = theirs?.ok && sameOutgoing(kind, mine, theirs.value) ? fp(f.target, theirs.value) : REKEYED_BASE;
    }
    this.s.db.run('INSERT INTO connector_links (connection_id, entry_key, item_id, row_key, base, sync_id) VALUES (?, ?, ?, ?, ?, ?)', t.conn.id, toolId, item.id, toolId, JSON.stringify(base), syncId);
    // Une création d'issue inconnue de cet élément est réglée : il est relié.
    this.s.db.run("UPDATE connector_writeback_sends SET settled = 1 WHERE connection_id = ? AND item_id = ? AND kind = 'create' AND outcome IN ('pending', 'unknown')", t.conn.id, item.id);
  }

  private async link(t: Target, access: ToolAccess, planned: PlannedLine, line: WritebackResultLine): Promise<boolean> {
    const item = this.unchanged(planned, line);
    if (!item) return false;
    const now = await this.read(t, access, planned.toolId!);
    this.assertOpen();
    if (!now.ok) {
      line.cause = now.cause;
      return now.stop;
    }
    if (this.creatable(t, [item]).length === 0 || this.links(t.conn.id).some((l) => l.entry_key === planned.toolId)) {
      line.cause = 'L’élément ou l’enregistrement est déjà relié.';
      return false;
    }
    this.s.tx(() => this.insertLink(t, item, planned.toolId!, now.record, newId()));
    line.outcome = 'linked';
    return false;
  }

  private async create(t: Target, access: ToolAccess, fields: OfferedField[], planned: PlannedLine, line: WritebackResultLine, choices: Record<string, string>): Promise<boolean> {
    const item = this.unchanged(planned, line);
    if (!item) return false;
    if (this.creatable(t, [item]).length === 0) {
      line.cause = `L’élément est déjà relié. ${NOT_SENT}`;
      return false;
    }
    const step = t.adapter.create(t.ctx, planned.changes, choices);
    const traceId = this.trace(t, 'create', item.id, null, planned.changes.map((c) => c.label));
    const a = await askTool(access, step.request);
    this.assertOpen();
    if (a.kind !== 'ok') {
      line.outcome = a.kind;
      line.cause = a.kind === 'unknown' ? `${a.cause} Rien n’est recréé tout seul : vérifiez dans ${t.adapter.tool}, puis reliez-le d’ici s’il y est, avant la prochaine lecture.` : a.cause;
      this.settle(traceId, line);
      return a.stop;
    }
    const made = pointerGet(t.adapter.record(a.body), access.descriptor.records.id);
    const toolId = typeof made === 'number' || typeof made === 'string' ? String(made) : '';
    if (!t.adapter.id.test(toolId)) {
      line.outcome = 'unknown';
      line.cause = `${t.adapter.tool} a accepté la création sans rendre d’identifiant lisible : vérifiez dans l’outil avant de recommencer.`;
      this.settle(traceId, line);
      return false;
    }
    line.toolId = toolId;
    const now = await this.read(t, access, toolId);
    this.assertOpen();
    // Relié tout de suite, même si la relecture échoue : la lecture suivante ne créera pas un second élément.
    line.outcome = 'sent';
    this.s.tx(() => {
      this.settle(traceId, line);
      this.insertLink(t, item, toolId, now.ok ? now.record : null, traceId);
    });
    if (!now.ok) {
      line.outcome = 'partial';
      line.cause = `Créé et relié, mais la relecture a échoué : ${now.cause}`;
      this.s.tx(() => this.settle(traceId, line));
      return now.stop;
    }
    const ctx = this.values(t, this.s.items.list({ projectId: t.project.id, includeDeleted: true }));
    const fieldOf = (c: PlannedChange) => fields.find((f) => f.column === c.column)!;
    const same = planned.changes.filter((c) => this.arrived(ctx, fieldOf(c), c.text, now.record));
    line.done.push(...same.map((c) => c.label));
    // Ce que la création ne porte pas (statut le plus souvent) passe par la modification ordinaire de l'enregistrement créé.
    const rest = planned.changes.filter((c) => !same.includes(c)).map((c) => ({ ...c, before: now.record.cells.get(c.column) ?? '' }));
    if (!rest.length) return false;
    if (t.adapter.pauseMs) await wait(t.adapter.pauseMs);
    const stop = await this.push(t, access, fields, item, toolId, now.record, rest, line);
    if (line.outcome !== 'sent') {
      if (line.outcome !== 'unknown') line.outcome = 'partial';
      line.cause = `Créé et relié. ${line.cause ?? 'Certains champs n’ont pas été retenus.'}`;
    }
    return stop;
  }

  private assertOpen(): void {
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail a été fermé pendant le renvoi : rouvrez-le, puis préparez de nouveau. Un envoi en cours sera relu.');
  }
}
