/**
 * Liens typés entre objets (relations, dépendances, provenance de réunion). Un lien appartient au projet de
 * l'objet source ; seuls les genres de `CROSS_PROJECT_LINK_KINDS` peuvent viser un autre projet (UC-21).
 */
import { PosError } from '../../../core/contracts/errors';
import { CROSS_PROJECT_LINK_KINDS, type DependencyType, type Link, type LinkEnd } from '../../../core/contracts/entities';
import type { StateCategory } from '../../../core/contracts/method';
import { effectiveTiming, isDependencyType, isValidLag, LAG_MAX, LAG_MIN } from '../../../core/domain/link-timing';
import type { WorkspaceSession } from '../../workspace/session';
import { notFound } from './errors';

/** Ligne `links` ; exportée avec `toLink` pour le portefeuille (une seule lecture du type et du décalage, CH-12). */
export interface LinkRow {
  id: string;
  project_id: string;
  from_id: string;
  to_id: string;
  kind: string;
  created_at: string;
  created_by: string;
  /** GANTT-LIENS (`core.0018_link_timing`) : `NULL` = « fin → début », « 0 jour » (absentes d'une base d'avant la migration). */
  dep_type?: string | null;
  lag_days?: number | null;
}

// Les deux champs de GANTT-LIENS ne sont écrits dans `Link` que s'ils diffèrent du défaut : un lien simple reste identique à celui d'avant.
export const toLink = (r: LinkRow): Link => ({
  id: r.id,
  projectId: r.project_id,
  fromId: r.from_id,
  toId: r.to_id,
  kind: r.kind,
  createdAt: r.created_at,
  createdBy: r.created_by,
  ...(r.dep_type && r.dep_type !== 'fs' && isDependencyType(r.dep_type) ? { dependencyType: r.dep_type } : {}),
  ...(typeof r.lag_days === 'number' && r.lag_days !== 0 ? { lagDays: r.lag_days } : {}),
});

/** Type et décalage effectifs d'une ligne (`NULL` = défaut). */
const rowTiming = (r: LinkRow): { type: DependencyType; lag: number } =>
  effectiveTiming({ type: isDependencyType(r.dep_type) ? r.dep_type : null, lag: typeof r.lag_days === 'number' ? r.lag_days : null });

const LINK_TIMING_KIND = 'depends_on';

/**
 * Ligne `link_ends` (lot L5, gel L5-0 §D1) : la charge D8 est toujours renseignée par le port du point ;
 * les colonnes restent sans contrainte dans le schéma et la lecture replie une valeur absente plutôt que de mentir
 * sur le type (`''` / `null` / `false`).
 */
interface LinkEndRow {
  link_id: string;
  item_id: string;
  project_id: string;
  ref: string | null;
  title: string | null;
  state_label: string | null;
  category: string | null;
  deleted: number | null;
  computed_at: string | null;
}

const toLinkEnd = (r: LinkEndRow): LinkEnd => ({
  itemId: r.item_id,
  projectId: r.project_id,
  ref: r.ref ?? '',
  title: r.title ?? '',
  stateLabel: r.state_label,
  category: (r.category ?? null) as StateCategory | null,
  deleted: r.deleted === 1,
  computedAt: r.computed_at ?? '',
});

export const LINK_KIND_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)?$/;

export class LinkService {
  constructor(private readonly s: WorkspaceSession) {}

  list(params: { projectId: string; itemId?: string | undefined; kind?: string | undefined; includeIncoming?: boolean | undefined }): Link[] {
    // DATA-N11 : clauses posées seulement quand le filtre est donné (un « ? IS NULL OR … » empêche SQLite de lire par
    // index) ; le projet se lit par `links_project`, les liens entrants par `links_to`.
    const where: string[] = [params.includeIncoming ? '(project_id = ? OR to_id IN (SELECT id FROM items WHERE project_id = ?))' : 'project_id = ?'];
    const args: unknown[] = params.includeIncoming ? [params.projectId, params.projectId] : [params.projectId];
    if (params.itemId !== undefined && params.itemId !== null) {
      where.push('(from_id = ? OR to_id = ?)');
      args.push(params.itemId, params.itemId);
    }
    if (params.kind !== undefined && params.kind !== null) {
      where.push('kind = ?');
      args.push(params.kind);
    }
    const rows = this.s.db.all<LinkRow>(`SELECT * FROM links WHERE ${where.join(' AND ')} ORDER BY created_at, id`, ...args);
    const ends = this.replacementEnds(rows);
    return rows.map((r) => {
      const link = toLink(r);
      const end = ends.get(link.id);
      return end ? { ...link, toEnd: end } : link;
    });
  }

  /**
   * Extrémités de remplacement des liens donnés, par `link_id` (lot L5, §D8) : servie seulement quand l'objet
   * `to_id` est absent d'`items` — le vrai objet prime dès qu'il est détenu (D4 : au réalignement, `to_id` le
   * désigne déjà). Les extrémités des liens entrants visent des objets du projet, toujours présents.
   */
  private replacementEnds(rows: readonly LinkRow[]): Map<string, LinkEnd> {
    const ends = new Map<string, LinkEnd>();
    if (!rows.length) return ends;
    const marks = rows.map(() => '?').join(', ');
    const found = this.s.db.all<LinkEndRow>(
      `SELECT e.link_id, e.item_id, e.project_id, e.ref, e.title, e.state_label, e.category, e.deleted, e.computed_at
       FROM link_ends e
       JOIN links l ON l.id = e.link_id
       LEFT JOIN items i ON i.id = l.to_id
       WHERE i.id IS NULL AND e.link_id IN (${marks})`,
      ...rows.map((r) => r.id),
    );
    for (const r of found) ends.set(r.link_id, toLinkEnd(r));
    return ends;
  }

  /** Vrai si `toId` dépend déjà, directement ou non, de `fromId` (le nouveau lien fermerait un cycle). */
  private wouldCycle(fromId: string, toId: string, kind: string): boolean {
    const seen = new Set<string>();
    const stack = [toId];
    while (stack.length) {
      const id = stack.pop()!;
      if (id === fromId) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const r of this.s.db.all<{ to_id: string }>('SELECT to_id FROM links WHERE from_id = ? AND kind = ?', id, kind)) stack.push(r.to_id);
    }
    return false;
  }

  /**
   * Contrôle d'un type et d'un décalage demandés (GANTT-LIENS, CH-128) : quatre types, décalage entier de −365 à 365, seulement sur une dépendance
   * `depends_on` d'un même projet (les copies « avec extrémité » vers un autre projet écrivent les colonnes de `links` par leur nom et les perdraient).
   * Rend les valeurs à écrire : `NULL` pour le défaut, jamais `'fs'` ni `0`.
   */
  private timing(params: { dependencyType?: string | undefined; lagDays?: number | undefined }, kind: string, crossProject: boolean): { type: DependencyType | null; lag: number | null; given: boolean } {
    const given = params.dependencyType !== undefined || params.lagDays !== undefined;
    if (params.dependencyType !== undefined && !isDependencyType(params.dependencyType)) {
      throw new PosError('VALIDATION', `Type de lien inconnu : « ${params.dependencyType} ». Types permis : fs (fin → début), ss (début → début), ff (fin → fin), sf (début → fin).`);
    }
    if (params.lagDays !== undefined && !isValidLag(params.lagDays)) {
      throw new PosError('VALIDATION', `Décalage invalide : un nombre entier de jours de travail, de ${LAG_MIN} à ${LAG_MAX}.`);
    }
    if (given && kind !== LINK_TIMING_KIND) throw new PosError('VALIDATION', 'Un type ou un décalage ne se donne qu’à une dépendance (« dépend de »).');
    if (given && crossProject) throw new PosError('VALIDATION', 'Un type ou un décalage n’est pas permis sur une dépendance vers un autre projet : seul « fin → début, 0 jour » s’y applique.');
    const type = params.dependencyType === undefined || params.dependencyType === 'fs' ? null : (params.dependencyType as DependencyType);
    const lag = params.lagDays === undefined || params.lagDays === 0 ? null : params.lagDays;
    return { type, lag, given };
  }

  /**
   * `internal.cycleChecked` (D-424, relecture) : réservé à l'import d'un planning (`imports/links.ts`), qui a déjà fait le contrôle de boucle en
   * mémoire sur tous les liens `depends_on` de l'espace et les liens qu'il crée ; le contrôle par requêtes n'est alors pas rejoué. Jamais exposé
   * au canal (`handlers.ts` ne passe que `params`) : tout autre appelant garde le contrôle complet. `internal.lastDeletes` (même appelant) :
   * heures du dernier retrait des paires du projet, lues une fois pour tout le lot (`lastDeletesOf`), au lieu de relire l'historique du projet à
   * chaque lien (`pairMemory`) ; même règle, mêmes refus.
   */
  create(
    params: { projectId: string; fromId: string; toId: string; kind: string; dependencyType?: string | undefined; lagDays?: number | undefined },
    internal?: { cycleChecked?: true; lastDeletes?: ReadonlyMap<string, string> },
  ): Link {
    // Un seul instant pour l'opération (relance 2) : l'heure de pose écrite ici est celle que les autres postes et le point reprennent au rejeu ; la règle
    // du retrait (`pairMemory`) compare ces heures, qui doivent donc être les mêmes partout.
    return this.s.atInstant(this.s.now(), () => this.s.tx(() => {
      if (!LINK_KIND_PATTERN.test(params.kind)) throw new PosError('VALIDATION', 'Genre de lien invalide.');
      if (params.fromId === params.toId) throw new PosError('VALIDATION', 'Un élément ne peut pas être lié à lui-même.');
      // Fuite n° 11 (EQUIPE-DROITS 1a, CH-264) : projet introuvable décidé comme un projet non lu pendant une opération de service.
      const project = this.s.projects.getForWrite(params.projectId, 'link', 'links.create');
      this.s.projects.assertWritable(project);
      const from = this.s.items.get(params.fromId);
      const to = this.s.items.get(params.toId);
      if (from.projectId !== project.id) throw new PosError('VALIDATION', 'L’élément source doit appartenir au projet du lien.');
      if (to.projectId !== project.id && !(CROSS_PROJECT_LINK_KINDS as readonly string[]).includes(params.kind)) {
        throw new PosError('VALIDATION', 'Les deux éléments doivent appartenir au même projet pour ce genre de lien.');
      }
      if (from.deletedAt || to.deletedAt) throw new PosError('VALIDATION', 'Impossible de lier un élément supprimé.');
      const timing = this.timing(params, params.kind, to.projectId !== project.id);
      if (params.kind === 'depends_on' && internal?.cycleChecked !== true && this.wouldCycle(params.fromId, params.toId, params.kind)) {
        throw new PosError('VALIDATION', `Dépendance circulaire : ${to.ref} dépend déjà, directement ou non, de ${from.ref}.`);
      }
      const existing = this.s.db.get<LinkRow>('SELECT * FROM links WHERE from_id = ? AND to_id = ? AND kind = ?', params.fromId, params.toId, params.kind);
      const pair: Pair = { projectId: project.id, fromId: params.fromId, toId: params.toId, kind: params.kind };
      const toProjectId = to.projectId !== project.id ? to.projectId : null;
      let id: string | null = null;
      if (this.s.callInfo().replayed) {
        // Rejeu (GANTT-LIENS, relances 1 et 2 ; demande D7 de BAO-12) : la même paire posée sur deux postes avant synchronisation. Jamais le refus
        // d'un autre type (réservé à l'appel local) ; l'identifiant imposé est pris. Règle, la même sur chaque poste et au point, quel que soit
        // l'ordre d'arrivée : un lien posé au plus tard à l'heure du dernier retrait de la paire est effacé ; parmi les autres, le plus petit
        // identifiant est la ligne `links`, les autres restent « en réserve » (événement « retiré » avec `superseded`, `pairMemory`).
        this.s.authorizeServiceWrite('link', 'links.create', { projectId: project.id, typeKey: from.typeKey, objectId: from.id });
        id = this.s.newEntityId();
        const memory = this.pairMemory(pair);
        const mine: ReserveRow = { id, createdAt: this.s.now(), createdBy: this.s.actor.name, type: timing.type, lag: timing.lag, toProjectId };
        if (memory.lastDelete !== null && mine.createdAt <= memory.lastDelete) {
          // Posé avant un retrait de la paire déjà connu ici : effacé, comme au point et sur les autres postes ; gardé en mémoire (un retrait de cet
          // identifiant rejoué plus tard retrouve sa paire).
          this.reserve(pair, mine, null);
          return reserveLink(pair, mine);
        }
        if (existing && id >= existing.id) {
          this.reserve(pair, mine, existing.id);
          return toLink(existing);
        }
        if (existing) {
          const end = this.endOf(existing.id);
          this.reserve(pair, rowReserve(existing, toProjectId), id);
          this.s.db.run('DELETE FROM links WHERE id = ?', existing.id);
          this.insertRow(pair, mine, end);
          this.recordCreated(pair, mine, { replaces: existing.id });
          return toLink(this.s.db.get<LinkRow>('SELECT * FROM links WHERE id = ?', id)!);
        }
      } else if (existing) {
        // Un seul lien par paire (I1, GANTT-LIENS) : même type et même décalage → le lien rendu comme avant ; sinon refus.
        const now = rowTiming(existing);
        if (now.type === (timing.type ?? 'fs') && now.lag === (timing.lag ?? 0)) return toLink(existing);
        throw new PosError('VALIDATION', 'Ce lien existe déjà : changez son type par « Changer… ».');
      } else {
        // Appel local : une paire retirée ici à une heure qui n'est pas encore passée sur l'horloge de ce poste (horloge en retard sur celle d'un
        // autre poste) serait effacée partout ailleurs par la règle du rejeu : refusée plutôt que de laisser ce poste seul avec le lien (relance 2).
        const lastDelete = internal?.lastDeletes ? (internal.lastDeletes.get(pairKey(pair)) ?? null) : this.pairMemory(pair).lastDelete;
        if (lastDelete !== null && this.s.now() <= lastDelete) {
          throw new PosError('VALIDATION', `Ce lien a été retiré à ${lastDelete}, une heure que l’horloge de ce poste n’a pas encore atteinte : vérifiez l’heure de ce poste, puis recommencez.`);
        }
        this.s.authorizeServiceWrite('link', 'links.create', { projectId: project.id, typeKey: from.typeKey, objectId: from.id });
        id = this.s.newEntityId();
      }
      const mine: ReserveRow = { id, createdAt: this.s.now(), createdBy: this.s.actor.name, type: timing.type, lag: timing.lag, toProjectId };
      this.insertRow(pair, mine, null);
      this.recordCreated(pair, mine, {});
      return toLink(this.s.db.get<LinkRow>('SELECT * FROM links WHERE id = ?', id)!);
    }));
  }

  /* ------------------------------------------------------------ Même paire sur deux postes (GANTT-LIENS, relance 2) */

  /**
   * Mémoire locale d'une paire (`from_id`, `to_id`, `kind`), lue dans l'historique du poste (`events`, reproduit par le rejeu) : heure du dernier
   * retrait (événement « retiré » sans `superseded`) et liens « en réserve » (dernier événement de l'identifiant : « retiré » avec `superseded`,
   * posés après ce retrait). La règle qui en découle ne dépend pas de l'ordre d'arrivée des opérations : un retrait efface tout lien de la paire posé
   * au plus tard à son heure ; parmi les liens restants, le plus petit identifiant est la ligne `links`.
   */
  private pairMemory(pair: Pair): { lastDelete: string | null; reserves: ReserveRow[] } {
    const events = this.s.db.all<{ entity_id: string; action: string; at: string; data: string | null }>(
      `SELECT entity_id, action, at, data FROM events
       WHERE project_id = ? AND entity_kind = 'link' AND json_extract(data, '$.fromId') = ? AND json_extract(data, '$.toId') = ? AND json_extract(data, '$.kind') = ?
       ORDER BY seq`,
      pair.projectId,
      pair.fromId,
      pair.toId,
      pair.kind,
    );
    let lastDelete: string | null = null;
    const latest = new Map<string, { action: string; data: ReserveData | null }>();
    for (const e of events) {
      const data = e.data ? (JSON.parse(e.data) as ReserveData) : null;
      if (e.action === 'deleted' && !data?.superseded && (lastDelete === null || e.at > lastDelete)) lastDelete = e.at;
      latest.set(e.entity_id, { action: e.action, data });
    }
    const reserves: ReserveRow[] = [];
    for (const [id, e] of latest) {
      if (e.action !== 'deleted' || !e.data?.superseded || typeof e.data.createdAt !== 'string') continue;
      if (lastDelete !== null && e.data.createdAt <= lastDelete) continue;
      reserves.push({
        id,
        createdAt: e.data.createdAt,
        createdBy: e.data.createdBy ?? '',
        type: isDependencyType(e.data.dependencyType) && e.data.dependencyType !== 'fs' ? e.data.dependencyType : null,
        lag: typeof e.data.lagDays === 'number' && e.data.lagDays !== 0 ? e.data.lagDays : null,
        toProjectId: e.data.toProjectId ?? null,
      });
    }
    return { lastDelete, reserves };
  }

  /**
   * Heure du dernier retrait de chaque paire du projet (même règle que `pairMemory` : événement « retiré » sans `superseded`), par `pairKey`, en
   * une lecture de l'historique : pour un appelant qui crée beaucoup de liens dans une même opération (import d'un planning, D-424).
   */
  lastDeletesOf(projectId: string): Map<string, string> {
    const out = new Map<string, string>();
    const events = this.s.db.all<{ at: string; data: string | null }>(
      `SELECT at, data FROM events WHERE project_id = ? AND entity_kind = 'link' AND action = 'deleted' ORDER BY seq`,
      projectId,
    );
    for (const e of events) {
      const data = e.data ? (JSON.parse(e.data) as ReserveData & { fromId?: unknown; toId?: unknown; kind?: unknown }) : null;
      if (!data || data.superseded || typeof data.fromId !== 'string' || typeof data.toId !== 'string' || typeof data.kind !== 'string') continue;
      const key = pairKey({ fromId: data.fromId, toId: data.toId, kind: data.kind });
      const before = out.get(key);
      if (before === undefined || e.at > before) out.set(key, e.at);
    }
    return out;
  }

  /** Met un lien « en réserve » : événement « retiré » qui garde de quoi le reposer (`replacedBy` : le lien gardé ; `null` : effacé par un retrait). */
  private reserve(pair: Pair, r: ReserveRow, replacedBy: string | null): void {
    this.s.record({
      projectId: pair.projectId,
      entityKind: 'link',
      entityId: r.id,
      action: 'deleted',
      data: {
        fromId: pair.fromId,
        toId: pair.toId,
        kind: pair.kind,
        ...(r.toProjectId ? { toProjectId: r.toProjectId } : {}),
        superseded: true,
        replacedBy,
        createdAt: r.createdAt,
        createdBy: r.createdBy,
        ...(r.type !== null ? { dependencyType: r.type } : {}),
        ...(r.lag !== null ? { lagDays: r.lag } : {}),
      },
    });
  }

  private recordCreated(pair: Pair, r: ReserveRow, extra: { replaces?: string; restored?: true }): void {
    this.s.record({
      projectId: pair.projectId,
      entityKind: 'link',
      entityId: r.id,
      action: 'created',
      data: {
        fromId: pair.fromId,
        toId: pair.toId,
        kind: pair.kind,
        ...(r.toProjectId ? { toProjectId: r.toProjectId } : {}),
        ...(r.type !== null ? { dependencyType: r.type } : {}),
        ...(r.lag !== null ? { lagDays: r.lag } : {}),
        ...extra,
      },
    });
  }

  /** Extrémité de remplacement d'un lien (`link_ends`, lot L5), reposée sur le lien qui le remplace : même paire, donc même objet cible. */
  private endOf(linkId: string): LinkEndRow | null {
    return this.s.db.get<LinkEndRow>('SELECT * FROM link_ends WHERE link_id = ?', linkId) ?? null;
  }

  private insertRow(pair: Pair, r: ReserveRow, end: LinkEndRow | null): void {
    this.s.db.run(
      'INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by, dep_type, lag_days) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      r.id,
      pair.projectId,
      pair.fromId,
      pair.toId,
      pair.kind,
      r.createdAt,
      r.createdBy,
      r.type,
      r.lag,
    );
    if (end) {
      this.s.db.run(
        `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        r.id,
        end.item_id,
        end.project_id,
        end.ref,
        end.title,
        end.state_label,
        end.category,
        end.deleted,
        end.computed_at,
      );
    }
  }

  /**
   * Après un retrait : la ligne de la paire, si elle est posée au plus tard à l'heure du dernier retrait, est retirée elle aussi ; puis le plus petit
   * des liens en réserve encore valables (posés après ce retrait, sur un autre poste) devient la ligne. Même calcul partout : mêmes lignes partout.
   */
  private settlePair(pair: Pair, removedEnd: LinkEndRow | null = null): void {
    const memory = this.pairMemory(pair);
    let row = this.s.db.get<LinkRow>('SELECT * FROM links WHERE from_id = ? AND to_id = ? AND kind = ?', pair.fromId, pair.toId, pair.kind) ?? null;
    // Extrémité du lien que le retrait vient d'emporter (CASCADE) : même paire, donc même objet cible ; reposée sur le lien qui revient.
    let end: LinkEndRow | null = removedEnd;
    if (row && memory.lastDelete !== null && row.created_at <= memory.lastDelete) {
      end = this.endOf(row.id);
      this.s.db.run('DELETE FROM links WHERE id = ?', row.id);
      this.s.record({ projectId: pair.projectId, entityKind: 'link', entityId: row.id, action: 'deleted', data: { fromId: pair.fromId, toId: pair.toId, kind: pair.kind } });
      row = null;
    }
    const best = [...memory.reserves].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))[0];
    if (!best || (row && row.id <= best.id)) return;
    if (row) {
      end = this.endOf(row.id);
      this.reserve(pair, rowReserve(row, best.toProjectId), best.id);
      this.s.db.run('DELETE FROM links WHERE id = ?', row.id);
    }
    this.insertRow(pair, best, end);
    this.recordCreated(pair, best, { restored: true });
  }

  /**
   * Change le type ou le décalage d'une dépendance (GANTT-LIENS, D-258, CH-128) : une seule écriture, un seul événement, le même identifiant (l'annulation
   * et la réplication le suivent). Gardes de `delete` (lien introuvable, projet non modifiable) et droit comme `links.create`. Aucun changement : rien
   * n'est écrit ni inscrit. L'historique porte les valeurs effectives (`'fs'`, `0`), jamais `NULL`.
   */
  update(params: { id: string; dependencyType?: string | undefined; lagDays?: number | undefined }): Link {
    return this.s.tx(() => {
      if (params.dependencyType === undefined && params.lagDays === undefined) throw new PosError('VALIDATION', 'Donnez un type de lien ou un décalage à changer.');
      const row = this.s.db.get<LinkRow>('SELECT * FROM links WHERE id = ?', params.id);
      if (!row) throw notFound('Lien', params.id);
      const project = this.s.projects.get(row.project_id);
      this.s.projects.assertWritable(project);
      const target =
        this.s.db.get<{ project_id: string; deleted_at: string | null }>('SELECT project_id, deleted_at FROM items WHERE id = ?', row.to_id) ??
        this.s.db.get<{ project_id: string; deleted: number | null }>('SELECT project_id, deleted FROM link_ends WHERE link_id = ?', row.id);
      // Extrémité supprimée : même refus que `create` (GANTT-LIENS, relance 1).
      const fromDeleted = this.s.db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM items WHERE id = ?', row.from_id)?.deleted_at;
      if (fromDeleted || (target && (('deleted_at' in target && target.deleted_at) || ('deleted' in target && target.deleted === 1)))) {
        throw new PosError('VALIDATION', 'Impossible de lier un élément supprimé.');
      }
      const timing = this.timing(params, row.kind, !target || target.project_id !== row.project_id);
      const before = rowTiming(row);
      const after = { type: params.dependencyType === undefined ? before.type : (timing.type ?? 'fs'), lag: params.lagDays === undefined ? before.lag : (timing.lag ?? 0) };
      if (after.type === before.type && after.lag === before.lag) return toLink(row);
      const from = this.s.db.get<{ type_key: string }>('SELECT type_key FROM items WHERE id = ?', row.from_id);
      this.s.authorizeServiceWrite('link', 'links.update', { projectId: row.project_id, ...(from ? { typeKey: from.type_key } : {}), objectId: row.from_id });
      this.s.db.run('UPDATE links SET dep_type = ?, lag_days = ? WHERE id = ?', after.type === 'fs' ? null : after.type, after.lag === 0 ? null : after.lag, row.id);
      this.s.record({
        projectId: row.project_id,
        entityKind: 'link',
        entityId: row.id,
        action: 'updated',
        data: { fromId: row.from_id, toId: row.to_id, kind: row.kind },
        changes: [
          { field: 'dependencyType', before: before.type, after: after.type },
          { field: 'lagDays', before: before.lag, after: after.lag },
        ],
      });
      return toLink(this.s.db.get<LinkRow>('SELECT * FROM links WHERE id = ?', row.id)!);
    });
  }

  delete(id: string): null {
    // Un seul instant pour l'opération (relance 2) : l'heure du retrait est la même partout (règle de `pairMemory`).
    return this.s.atInstant(this.s.now(), () => this.s.tx(() => {
      const row = this.s.db.get<LinkRow>('SELECT * FROM links WHERE id = ?', id);
      if (!row) {
        // Lien « en réserve » ici (remplacé par le même lien d'un autre poste, GANTT-LIENS relance 2) : son retrait vaut pour la paire — il est
        // inscrit, et la ligne de la paire posée avant lui est retirée (`settlePair`), comme sur le poste où ce lien était la ligne.
        const reserved = this.reservedPair(id);
        if (reserved) {
          this.s.projects.assertWritable(this.s.projects.get(reserved.projectId));
          const from = this.s.db.get<{ type_key: string }>('SELECT type_key FROM items WHERE id = ?', reserved.fromId);
          this.s.authorizeServiceWrite('delete', 'links.delete', { projectId: reserved.projectId, ...(from ? { typeKey: from.type_key } : {}), objectId: reserved.fromId });
          this.s.record({ projectId: reserved.projectId, entityKind: 'link', entityId: id, action: 'deleted', data: { fromId: reserved.fromId, toId: reserved.toId, kind: reserved.kind } });
          this.settlePair(reserved);
          return null;
        }
        // Rejeu d'un retrait déjà fait ici (le même lien retiré sur deux postes, relance 1, D7 de BAO-12), ou d'un lien jamais reçu : rien à écrire.
        if (this.s.callInfo().replayed) return null;
        throw notFound('Lien', id);
      }
      this.s.projects.assertWritable(this.s.projects.get(row.project_id));
      const from = this.s.db.get<{ type_key: string }>('SELECT type_key FROM items WHERE id = ?', row.from_id);
      this.s.authorizeServiceWrite('delete', 'links.delete', { projectId: row.project_id, ...(from ? { typeKey: from.type_key } : {}), objectId: row.from_id });
      // Projet de la cible lu avant la suppression, pour tracer une dépendance entre projets comme à sa création
      // (`toProjectId`, demande F-6 / F-9) ; une cible supprimée logiquement garde son projet. Quand l'objet est
      // hors de la copie détenue, l'extrémité de remplacement posée avec le lien le donne encore (lot L5, §D7) ;
      // le DELETE emporte la ligne `link_ends` par CASCADE.
      const target =
        this.s.db.get<{ project_id: string }>('SELECT project_id FROM items WHERE id = ?', row.to_id) ??
        this.s.db.get<{ project_id: string }>('SELECT project_id FROM link_ends WHERE link_id = ?', id);
      const removedEnd = this.endOf(id);
      this.s.db.run('DELETE FROM links WHERE id = ?', id);
      this.s.record({
        projectId: row.project_id,
        entityKind: 'link',
        entityId: id,
        action: 'deleted',
        data: { fromId: row.from_id, toId: row.to_id, kind: row.kind, ...(target && target.project_id !== row.project_id ? { toProjectId: target.project_id } : {}) },
      });
      // Un lien en réserve posé après ce retrait (sur un autre poste dont l'opération est déjà arrivée) devient la ligne (relance 2).
      this.settlePair({ projectId: row.project_id, fromId: row.from_id, toId: row.to_id, kind: row.kind }, removedEnd);
      return null;
    }));
  }

  /** Paire d'un identifiant dont le dernier événement le met « en réserve » ; `null` sinon. */
  private reservedPair(id: string): Pair | null {
    const e = this.s.db.get<{ project_id: string; action: string; data: string | null }>(
      `SELECT project_id, action, data FROM events WHERE entity_kind = 'link' AND entity_id = ? ORDER BY seq DESC LIMIT 1`,
      id,
    );
    if (!e || e.action !== 'deleted' || !e.data) return null;
    const data = JSON.parse(e.data) as ReserveData & { fromId?: string; toId?: string; kind?: string };
    if (!data.superseded || !data.fromId || !data.toId || !data.kind) return null;
    return { projectId: e.project_id, fromId: data.fromId, toId: data.toId, kind: data.kind };
  }
}

/** Paire d'un lien : un seul lien par (`from_id`, `to_id`, `kind`). */
interface Pair {
  projectId: string;
  fromId: string;
  toId: string;
  kind: string;
}

/** Clé d'une paire dans un même projet (`lastDeletesOf`). */
const pairKey = (p: Pick<Pair, 'fromId' | 'toId' | 'kind'>): string => `${p.kind}\u0000${p.fromId}\u0000${p.toId}`;

/** Lien « en réserve » (relance 2) : de quoi reposer la ligne à l'identique (heure et auteur d'origine, type et décalage en valeurs stockées). */
interface ReserveRow {
  id: string;
  createdAt: string;
  createdBy: string;
  type: DependencyType | null;
  lag: number | null;
  toProjectId: string | null;
}

interface ReserveData {
  superseded?: boolean;
  createdAt?: string;
  createdBy?: string;
  dependencyType?: string;
  lagDays?: number;
  toProjectId?: string;
}

const rowReserve = (r: LinkRow, toProjectId: string | null): ReserveRow => ({
  id: r.id,
  createdAt: r.created_at,
  createdBy: r.created_by,
  type: isDependencyType(r.dep_type) && r.dep_type !== 'fs' ? r.dep_type : null,
  lag: typeof r.lag_days === 'number' && r.lag_days !== 0 ? r.lag_days : null,
  toProjectId,
});

/** Lien rendu par un rejeu dont la pose est effacée par un retrait déjà connu (aucune ligne). */
const reserveLink = (pair: Pair, r: ReserveRow): Link =>
  toLink({ id: r.id, project_id: pair.projectId, from_id: pair.fromId, to_id: pair.toId, kind: pair.kind, created_at: r.createdAt, created_by: r.createdBy, dep_type: r.type, lag_days: r.lag });
