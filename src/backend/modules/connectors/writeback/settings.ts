/**
 * Renvoi vers l'outil (D-589) — réglages : activation, champs permis, correspondance des statuts, choix de création, trace.
 * Désactivé tant que la personne ne l'a pas activé ; à confirmer de nouveau si la connexion change (`scopeOf`).
 */
import type { ConnectorWriteback, WritebackField, WritebackOptions, WritebackOutcome, WritebackSend } from '../../../../core/contracts/api/connectors-renvoi';
import type { SpreadsheetConfig } from '../../../../core/contracts/api/connectors';
import type { Item, Project } from '../../../../core/contracts/entities';
import { PosError } from '../../../../core/contracts/errors';
import type { MethodDefinition, ObjectTypeDef } from '../../../../core/contracts/method';
import { findType, findWorkflow } from '../../../../core/domain/method-model';
import { plural } from '../../../../core/domain/text';
import { targetLabel, type ValueContext } from '../../../../core/connectors/values';
import { proposedStatuses, statusReadsBack, writebackAdapterOf, type AdapterContext, type StatusMap, type WriteKind, type WritebackAdapter } from '../../../../core/connectors/writeback';
import { parseJson } from '../../../util/json';
import { requireRev } from '../../core/errors';
import { peopleNames } from '../../core/person-names';
import { ConnectorServiceBase } from '../service-base';
import { CONNECTOR_ENTITY, type ConnectionRow } from '../service-support';
import { remoteProblems } from '../remote';
import { askTool, type ToolAccess } from './exchange';

interface SettingsRow {
  connection_id: string;
  enabled: number;
  fields: string;
  statuses: string;
  create_choices: string;
  scope: string;
  rev: number;
}
export interface SendRow {
  id: string;
  connection_id: string;
  at: string;
  by_name: string;
  kind: 'update' | 'create';
  item_id: string;
  row_key: string | null;
  outcome: 'pending' | Exclude<WritebackOutcome, 'linked'>;
  targets: string;
  cause: string | null;
  settled: number;
}
export interface WritebackSettings {
  enabled: boolean;
  fields: string[];
  statuses: StatusMap;
  create: Record<string, string>;
  scope: string;
  rev: number;
}
export type OfferedField = WritebackField & { kind: WriteKind };
/** Tout ce qui décrit une connexion de source renvoyable. */
export interface Target {
  conn: ConnectionRow;
  project: Project;
  def: MethodDefinition;
  type: ObjectTypeDef;
  config: SpreadsheetConfig;
  adapter: WritebackAdapter;
  ctx: AdapterContext;
}

const NOTHING = 'Rien n’est envoyé.';
const MAX_CREATABLE = 200;

export abstract class WritebackSettingsService extends ConnectorServiceBase {
  protected target(id: string): Target {
    const conn = this.row(id);
    if (conn.archived_at) throw new PosError('IMMUTABLE', `Cette connexion est retirée : aucun renvoi. ${NOTHING}`);
    this.assertUsable(conn);
    const remote = this.remoteOf(conn);
    const cfg = this.config(conn);
    const adapter = this.isSource(conn) && remote?.source ? writebackAdapterOf(remote.source.descriptor) : null;
    if (!adapter || !remote?.source || !('spreadsheet' in cfg)) throw new PosError('VALIDATION', `Cette connexion ne sait pas renvoyer de changement vers l’outil. ${NOTHING}`);
    const project = this.s.projects.get(conn.project_id);
    const def = this.s.projects.methodOf(project);
    const type = findType(def, cfg.spreadsheet.typeKey);
    if (!type) throw new PosError('VALIDATION', `Le type relié n’existe plus dans la méthode du projet : corrigez la connexion. ${NOTHING}`);
    return { conn, project, def, type, config: cfg.spreadsheet, adapter, ctx: { params: remote.source.params, filters: remote.source.filters ?? {} } };
  }

  protected access(t: Target): ToolAccess {
    const remote = this.remoteOf(t.conn)!;
    const problems = remoteProblems(remote);
    if (problems.length) throw new PosError('VALIDATION', `${problems.join(' ')} ${NOTHING}`);
    const secret = this.secretOf(t.conn);
    return { tool: t.adapter.tool, remote, secret, descriptor: this.sourceContext(t.conn, remote, null).descriptor };
  }

  protected stored(id: string): WritebackSettings {
    const r = this.s.db.get<SettingsRow>('SELECT * FROM connector_writeback WHERE connection_id = ?', id);
    if (!r) return { enabled: false, fields: [], statuses: {}, create: {}, scope: '', rev: 0 };
    return { enabled: r.enabled === 1, fields: parseJson<string[]>(r.fields, []), statuses: parseJson<StatusMap>(r.statuses, {}), create: parseJson<Record<string, string>>(r.create_choices, {}), scope: r.scope, rev: Number(r.rev) };
  }

  protected offered(t: Target): { fields: OfferedField[]; notOffered: { label: string; reason: string }[] } {
    const fields: OfferedField[] = [];
    const notOffered: { label: string; reason: string }[] = [];
    for (const f of t.config.fields) {
      const label = targetLabel(t.type, f.target);
      const column = t.adapter.columns.find((c) => c.column === f.column);
      const reason = !column
        ? (t.adapter.notOffered[f.column] ?? `« ${f.column} » se lit seulement.`)
        : f.target === 'phase'
          ? 'L’étape d’un élément n’est pas renvoyée.'
          : (column.kind === 'status') !== (f.target === 'state')
            ? 'Seul le statut de l’élément se renvoie vers le statut de l’outil.'
            : null;
      if (reason) notOffered.push({ label, reason });
      else fields.push({ target: f.target, label, column: f.column, allowed: false, kind: column!.kind });
    }
    return { fields, notOffered };
  }

  protected values(t: Target, items: Item[]): ValueContext {
    return { def: t.def, type: t.type, items, valueMappings: t.config.valueMappings, people: peopleNames(this.s) };
  }

  protected statesOf(t: Target): { key: string; label: string }[] {
    return (findWorkflow(t.def, t.type.key)?.states ?? []).map((s) => ({ key: s.key, label: s.label }));
  }

  /** Envois d'issue inconnue non relus : `pending` compris (arrêt de l'application pendant un envoi). */
  protected unknownSends(id: string): SendRow[] {
    return this.s.db.all<SendRow>("SELECT * FROM connector_writeback_sends WHERE connection_id = ? AND settled = 0 AND outcome IN ('pending', 'unknown') ORDER BY at, rowid", id);
  }

  /** Éléments du type relié, présents, reliés à aucune connexion active du projet. */
  protected creatable(t: Target, items: readonly Item[]): Item[] {
    const linked = new Set(this.s.db.all<{ item_id: string }>('SELECT item_id FROM connector_links WHERE connection_id = ? AND item_id IS NOT NULL', t.conn.id).map((l) => l.item_id));
    const elsewhere = this.followedElsewhere(t.conn);
    return items.filter((i) => i.typeKey === t.type.key && !i.deletedAt && !linked.has(i.id) && !elsewhere.has(i.id));
  }

  settings(id: string): ConnectorWriteback {
    const conn = this.row(id);
    const none = (reason: string): ConnectorWriteback => ({ connectionId: id, tool: '', offered: false, reason, enabled: false, current: false, rev: 0, fields: [], notOffered: [], states: [], create: {}, rights: '', guard: '', unknown: 0, creatable: [] });
    let t: Target;
    try {
      t = this.target(conn.id);
    } catch (e) {
      if (PosError.is(e)) return none(e.message);
      throw e;
    }
    const s = this.stored(id);
    const { fields, notOffered } = this.offered(t);
    const current = s.scope === this.scopeOf(conn);
    const read = !!this.lastSync(id, 'applied');
    return {
      connectionId: id,
      tool: t.adapter.tool,
      offered: true,
      reason: !read ? 'Appliquez d’abord une première lecture : le renvoi compare avec le dernier état échangé.' : s.enabled && !current ? 'La connexion a changé depuis l’activation du renvoi : vérifiez ses réglages et enregistrez-les.' : null,
      enabled: s.enabled,
      current,
      rev: s.rev,
      fields: fields.map(({ kind: _kind, ...f }) => ({ ...f, allowed: s.fields.includes(f.target) })),
      notOffered,
      states: fields.some((f) => f.target === 'state') ? this.statesOf(t).map((x) => ({ ...x, status: s.statuses[x.key] ?? null })) : [],
      create: s.create,
      rights: t.adapter.rights,
      guard: t.adapter.guard,
      unknown: this.unknownSends(id).length,
      creatable: read && s.enabled ? this.creatable(t, this.s.items.listReadable({ projectId: t.project.id })).slice(0, MAX_CREATABLE).map((i) => ({ itemId: i.id, ref: i.ref, title: i.title })) : [],
    };
  }

  /** Statuts et choix de création lus dans l'outil ; aucune écriture. */
  async options(id: string): Promise<WritebackOptions> {
    const t = this.target(id);
    const access = this.access(t);
    const bodies: unknown[] = [];
    for (const r of t.adapter.optionRequests(t.ctx)) {
      const a = await askTool(access, r);
      if (a.kind !== 'ok') throw new PosError('CONFLICT', `Les choix de ${t.adapter.tool} n’ont pas pu être lus. ${a.cause} ${NOTHING}`);
      bodies.push(a.body);
    }
    const read = t.adapter.parseOptions(bodies);
    const ctx = this.values(t, []);
    const states = this.statesOf(t).map((x) => x.key);
    return {
      ...read,
      proposed: proposedStatuses(ctx, 'state', states, read.statuses),
      accepted: Object.fromEntries(states.map((k) => [k, read.statuses.filter((s) => statusReadsBack(ctx, 'state', k, s.value)).map((s) => s.value)])),
    };
  }

  save(p: { id: string; rev: number; enabled: boolean; fields: string[]; statuses: StatusMap; create: Record<string, string> }): ConnectorWriteback {
    this.s.tx(() => {
      const t = this.target(p.id);
      this.s.projects.assertWritable(t.project);
      const before = this.stored(p.id);
      if (before.rev !== p.rev) requireRev(before.rev, p.rev);
      const offered = this.offered(t).fields;
      const issues: string[] = [];
      for (const f of p.fields) if (!offered.some((o) => o.target === f)) issues.push(`Ce champ ne se renvoie pas vers ${t.adapter.tool} : ${targetLabel(t.type, f)}.`);
      if (p.enabled && p.fields.length === 0) issues.push('Choisissez au moins un champ à renvoyer.');
      const ctx = this.values(t, []);
      const states = this.statesOf(t);
      for (const [key, status] of Object.entries(p.statuses)) {
        const state = states.find((x) => x.key === key);
        if (!state) issues.push('Un statut du projet n’existe plus : rouvrez les réglages.');
        else if (!statusReadsBack(ctx, 'state', key, status.value)) issues.push(`« ${status.label} » se relit autrement que « ${state.label} » : la lecture suivante changerait le statut du projet. Corrigez d’abord la correspondance de lecture.`);
      }
      if (p.enabled && p.fields.includes('state') && Object.keys(p.statuses).length === 0) issues.push('Choisissez au moins une correspondance de statut, ou retirez le statut des champs renvoyés.');
      if (issues.length) throw new PosError('VALIDATION', 'Les réglages du renvoi ne sont pas enregistrés.', issues.map((message) => ({ message })));
      const now = this.s.now();
      this.s.db.run(
        `INSERT INTO connector_writeback (connection_id, project_id, enabled, fields, statuses, create_choices, scope, rev, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
         ON CONFLICT (connection_id) DO UPDATE SET enabled = excluded.enabled, fields = excluded.fields, statuses = excluded.statuses, create_choices = excluded.create_choices, scope = excluded.scope, rev = rev + 1, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        p.id, t.project.id, p.enabled ? 1 : 0, JSON.stringify(p.fields), JSON.stringify(p.statuses), JSON.stringify(p.create), this.scopeOf(t.conn), now, this.s.actor.name,
      );
      this.journal(t, p.enabled ? `Renvoi vers ${t.adapter.tool} activé pour « ${t.conn.label} » : ${plural(p.fields.length, 'champ permis', 'champs permis')} (${offered.filter((o) => p.fields.includes(o.target)).map((o) => o.label).join(', ')})` : `Renvoi vers ${t.adapter.tool} désactivé pour « ${t.conn.label} »`);
    });
    return this.settings(p.id);
  }

  protected journal(t: Target, summary: string): void {
    this.s.record({ projectId: t.project.id, entityKind: CONNECTOR_ENTITY, entityId: t.conn.id, action: 'updated', data: { ref: 'Connecteur', title: t.conn.label, summary } });
  }

  /** Renvoi utilisable : activé, réglages valables pour la connexion actuelle, première lecture appliquée, projet modifiable. */
  protected ready(id: string): { t: Target; s: WritebackSettings; fields: OfferedField[] } {
    const t = this.target(id);
    this.s.projects.assertWritable(t.project);
    const s = this.stored(id);
    if (!s.enabled) throw new PosError('VALIDATION', `Le renvoi vers ${t.adapter.tool} n’est pas activé pour cette connexion. ${NOTHING}`);
    const reason = this.settings(id).reason;
    if (reason) throw new PosError('VALIDATION', `${reason} ${NOTHING}`);
    return { t, s, fields: this.offered(t).fields.filter((f) => s.fields.includes(f.target)) };
  }

  sends(id: string): WritebackSend[] {
    this.row(id);
    return this.s.db.all<SendRow & { ref: string | null }>('SELECT s.*, i.ref FROM connector_writeback_sends s LEFT JOIN items i ON i.id = s.item_id WHERE s.connection_id = ? ORDER BY s.at DESC, s.rowid DESC LIMIT 100', id).map((r) => ({
      id: r.id, at: r.at, by: r.by_name, kind: r.kind, ref: r.ref, toolId: r.row_key, outcome: r.outcome === 'pending' ? 'unknown' : r.outcome, fields: parseJson<string[]>(r.targets, []), cause: r.cause,
    }));
  }
}
