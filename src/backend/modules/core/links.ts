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
    const rows = this.s.db.all<LinkRow>(
      `SELECT * FROM links
       WHERE (project_id = ? OR (? = 1 AND to_id IN (SELECT id FROM items WHERE project_id = ?)))
         AND (? IS NULL OR from_id = ? OR to_id = ?) AND (? IS NULL OR kind = ?)
       ORDER BY created_at, id`,
      params.projectId,
      params.includeIncoming ? 1 : 0,
      params.projectId,
      params.itemId ?? null,
      params.itemId ?? null,
      params.itemId ?? null,
      params.kind ?? null,
      params.kind ?? null,
    );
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

  create(params: { projectId: string; fromId: string; toId: string; kind: string; dependencyType?: string | undefined; lagDays?: number | undefined }): Link {
    return this.s.tx(() => {
      if (!LINK_KIND_PATTERN.test(params.kind)) throw new PosError('VALIDATION', 'Genre de lien invalide.');
      if (params.fromId === params.toId) throw new PosError('VALIDATION', 'Un élément ne peut pas être lié à lui-même.');
      const project = this.s.projects.get(params.projectId);
      this.s.projects.assertWritable(project);
      const from = this.s.items.get(params.fromId);
      const to = this.s.items.get(params.toId);
      if (from.projectId !== project.id) throw new PosError('VALIDATION', 'L’élément source doit appartenir au projet du lien.');
      if (to.projectId !== project.id && !(CROSS_PROJECT_LINK_KINDS as readonly string[]).includes(params.kind)) {
        throw new PosError('VALIDATION', 'Les deux éléments doivent appartenir au même projet pour ce genre de lien.');
      }
      if (from.deletedAt || to.deletedAt) throw new PosError('VALIDATION', 'Impossible de lier un élément supprimé.');
      const timing = this.timing(params, params.kind, to.projectId !== project.id);
      if (params.kind === 'depends_on' && this.wouldCycle(params.fromId, params.toId, params.kind)) {
        throw new PosError('VALIDATION', `Dépendance circulaire : ${to.ref} dépend déjà, directement ou non, de ${from.ref}.`);
      }
      const existing = this.s.db.get<LinkRow>('SELECT * FROM links WHERE from_id = ? AND to_id = ? AND kind = ?', params.fromId, params.toId, params.kind);
      let id: string | null = null;
      if (existing && this.s.callInfo().replayed) {
        // Rejeu (GANTT-LIENS, relance 1 ; demande D7 de BAO-12) : la même paire posée sur deux postes avant synchronisation. Jamais le refus d'un
        // autre type (réservé à l'appel local) ; l'identifiant imposé est pris, et la même règle sur chaque poste et au point départage les deux
        // liens : le plus petit identifiant reste. Plus grand : le lien déjà là est gardé tel quel. Plus petit : il remplace le lien déjà là,
        // posé avec les paramètres de l'opération rejouée — la ligne est alors la même partout.
        this.s.authorizeServiceWrite('link', 'links.create', { projectId: project.id, typeKey: from.typeKey, objectId: from.id });
        id = this.s.newEntityId();
        if (id >= existing.id) return toLink(existing);
        this.s.db.run('DELETE FROM links WHERE id = ?', existing.id);
      } else if (existing) {
        // Un seul lien par paire (I1, GANTT-LIENS) : même type et même décalage → le lien rendu comme avant ; sinon refus.
        const now = rowTiming(existing);
        if (now.type === (timing.type ?? 'fs') && now.lag === (timing.lag ?? 0)) return toLink(existing);
        throw new PosError('VALIDATION', 'Ce lien existe déjà : changez son type par « Changer… ».');
      } else {
        this.s.authorizeServiceWrite('link', 'links.create', { projectId: project.id, typeKey: from.typeKey, objectId: from.id });
        id = this.s.newEntityId();
      }
      this.s.db.run(
        'INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by, dep_type, lag_days) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        id,
        project.id,
        params.fromId,
        params.toId,
        params.kind,
        this.s.now(),
        this.s.actor.name,
        timing.type,
        timing.lag,
      );
      this.s.record({
        projectId: project.id,
        entityKind: 'link',
        entityId: id,
        action: 'created',
        data: {
          fromId: params.fromId,
          toId: params.toId,
          kind: params.kind,
          ...(to.projectId !== project.id ? { toProjectId: to.projectId } : {}),
          ...(timing.type !== null ? { dependencyType: timing.type } : {}),
          ...(timing.lag !== null ? { lagDays: timing.lag } : {}),
        },
      });
      return toLink(this.s.db.get<LinkRow>('SELECT * FROM links WHERE id = ?', id)!);
    });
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
    return this.s.tx(() => {
      const row = this.s.db.get<LinkRow>('SELECT * FROM links WHERE id = ?', id);
      // Rejeu d'un retrait déjà fait ici (le même lien retiré sur deux postes, GANTT-LIENS relance 1, D7 de BAO-12) : rien à écrire, rien d'inscrit.
      if (!row && this.s.callInfo().replayed) return null;
      if (!row) throw notFound('Lien', id);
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
      this.s.db.run('DELETE FROM links WHERE id = ?', id);
      this.s.record({
        projectId: row.project_id,
        entityKind: 'link',
        entityId: id,
        action: 'deleted',
        data: { fromId: row.from_id, toId: row.to_id, kind: row.kind, ...(target && target.project_id !== row.project_id ? { toProjectId: target.project_id } : {}) },
      });
      return null;
    });
  }
}
