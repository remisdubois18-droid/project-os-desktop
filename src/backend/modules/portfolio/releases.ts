/** Mises en production de tous les projets et périodes interdites (D-1062 à D-1064). Lecture des projets, écriture des seules périodes et du réglage. */
import { FREEZES_MAX, type PortfolioFreeze, type PortfolioReleases, type ReleaseAlerts } from '../../../core/contracts/api/portfolio-releases';
import type { ApiParams } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { formatDateFr, isIsoDate } from '../../../core/domain/dates';
import { stateCategory } from '../../../core/domain/method-model';
import { pushTo } from '../../../core/domain/grouping';
import { computeReleases, releaseTypeKeys, releaseTypes, type ReleaseRunsheet } from '../../../core/portfolio/releases';
import { localDay } from '../../../core/reminders/personal';
import type { WorkspaceSession } from '../../workspace/session';
import { citedNames } from './goals';
import type { PortfolioService } from './service';

interface FreezeRow {
  id: string;
  title: string;
  reason: string;
  starts_on: string;
  ends_on: string;
  scope: 'all' | 'some';
  updated_at: string;
  updated_by: string;
  rev: number;
}

export function listFreezes(s: WorkspaceSession): PortfolioFreeze[] {
  const projects = new Map<string, string[]>();
  for (const r of s.db.all<{ freeze_id: string; project_id: string }>('SELECT freeze_id, project_id FROM portfolio_freeze_projects ORDER BY project_id')) pushTo(projects, r.freeze_id, r.project_id);
  return s.db
    .all<FreezeRow>('SELECT * FROM portfolio_freezes WHERE archived_at IS NULL ORDER BY starts_on, ends_on, id')
    .map((r) => ({ id: r.id, title: r.title, reason: r.reason, startsOn: r.starts_on, endsOn: r.ends_on, projectIds: r.scope === 'all' ? null : (projects.get(r.id) ?? []), updatedAt: r.updated_at, updatedBy: r.updated_by, rev: Number(r.rev) }));
}

function freezeOf(s: WorkspaceSession, id: string): PortfolioFreeze {
  const found = listFreezes(s).find((f) => f.id === id);
  if (!found) throw new PosError('NOT_FOUND', 'Cette période n’existe plus.', { id });
  return found;
}

const periodText = (f: Pick<PortfolioFreeze, 'startsOn' | 'endsOn'>): string => `du ${formatDateFr(f.startsOn)} au ${formatDateFr(f.endsOn)}`;

export function saveFreeze(s: WorkspaceSession, p: ApiParams<'portfolio.saveFreeze'>): PortfolioFreeze {
  return s.tx(() => {
    if (!isIsoDate(p.startsOn) || !isIsoDate(p.endsOn)) throw new PosError('VALIDATION', 'Cette date n’existe pas.');
    const before = p.id === undefined ? null : freezeOf(s, p.id);
    if (before && p.rev !== before.rev) throw new PosError('CONFLICT', 'Cette période a été modifiée entre-temps. Relisez-la puis recommencez.', { currentRev: before.rev, expectedRev: p.rev ?? null });
    for (const id of p.projectIds ?? []) if (!before?.projectIds?.includes(id) && s.projects.get(id).deletedAt) throw new PosError('VALIDATION', 'Ce projet est dans la corbeille : restaurez-le pour le choisir.');
    const [at, by, scope] = [s.now(), s.actor.name, p.projectIds === null ? 'all' : 'some'];
    const id = before?.id ?? s.newEntityId();
    if (before) {
      s.db.run('UPDATE portfolio_freezes SET title = ?, reason = ?, starts_on = ?, ends_on = ?, scope = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', p.title, p.reason, p.startsOn, p.endsOn, scope, at, by, id);
      s.db.run('DELETE FROM portfolio_freeze_projects WHERE freeze_id = ?', id);
    } else {
      if (s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM portfolio_freezes WHERE archived_at IS NULL')!.n >= FREEZES_MAX) throw new PosError('VALIDATION', `Au plus ${FREEZES_MAX} périodes : supprimez-en d’abord une ancienne.`);
      s.db.run('INSERT INTO portfolio_freezes (id, title, reason, starts_on, ends_on, scope, created_at, created_by, updated_at, updated_by, rev) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)', id, p.title, p.reason, p.startsOn, p.endsOn, scope, at, by, at, by);
    }
    for (const projectId of p.projectIds ?? []) s.db.run('INSERT INTO portfolio_freeze_projects (freeze_id, project_id) VALUES (?, ?)', id, projectId);
    const names = (ids: readonly string[] | null) => (ids === null ? 'Tous les projets' : citedNames(s, ids));
    const changes = before
      ? [
          { field: 'title', before: before.title, after: p.title },
          { field: 'startsOn', before: before.startsOn, after: p.startsOn },
          { field: 'endsOn', before: before.endsOn, after: p.endsOn },
          { field: 'note', before: before.reason, after: p.reason },
          { field: 'freezeProjects', before: names(before.projectIds), after: names(p.projectIds) },
        ].filter((c) => c.before !== c.after)
      : [];
    s.record({ projectId: null, entityKind: 'portfolio_freeze', entityId: id, action: before ? 'portfolio.freeze_updated' : 'portfolio.freeze_created', changes, data: { summary: `Période sans mise en production « ${p.title} » ${before ? 'modifiée' : 'créée'}, ${periodText(p)}` } });
    return freezeOf(s, id);
  });
}

/** La ligne reste, sans se montrer : dans une équipe, un collègue qui la changeait au même moment ne la fait pas revenir sans ses projets (D-1170). */
export function removeFreeze(s: WorkspaceSession, p: ApiParams<'portfolio.removeFreeze'>): null {
  return s.tx(() => {
    const before = freezeOf(s, p.id);
    if (p.rev !== before.rev) throw new PosError('CONFLICT', 'Cette période a été modifiée entre-temps. Relisez-la puis recommencez.', { currentRev: before.rev, expectedRev: p.rev });
    const at = s.now();
    s.db.run('UPDATE portfolio_freezes SET archived_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', at, at, s.actor.name, p.id);
    s.record({ projectId: null, entityKind: 'portfolio_freeze', entityId: p.id, action: 'portfolio.freeze_removed', data: { summary: `Période sans mise en production « ${before.title} » supprimée, ${periodText(before)}` } });
    return null;
  });
}

const chosenTypes = (s: WorkspaceSession): Map<string, boolean> => new Map(s.db.all<{ type_key: string; counted: number }>('SELECT type_key, counted FROM portfolio_release_types').map((r) => [r.type_key, Number(r.counted) === 1]));

export function setReleaseTypes(s: WorkspaceSession, svc: PortfolioService, p: ApiParams<'portfolio.setReleaseTypes'>): null {
  const defs = svc.seenForPlanning(false).filter((x) => x.project.status === 'active').map((x) => x.def);
  return s.tx(() => {
    const words = () => releaseTypes(defs, chosenTypes(s)).filter((t) => t.counted).map((t) => t.label).join(', ');
    const before = words();
    for (const t of p.types) s.db.run('INSERT INTO portfolio_release_types (type_key, counted) VALUES (?, ?) ON CONFLICT (type_key) DO UPDATE SET counted = excluded.counted', t.key, t.counted ? 1 : 0);
    const after = words();
    if (before !== after) s.record({ projectId: null, entityKind: 'portfolio_freeze', entityId: 'types', action: 'portfolio.release_types', changes: [{ field: 'releaseTypes', before, after }], data: { summary: 'Types comptés comme mises en production modifiés' } });
    return null;
  });
}

/** Déroulés pas terminés, liés à un élément ; la durée est celle des étapes prévues, hors retour en arrière. */
function openRunsheets(s: WorkspaceSession): ReleaseRunsheet[] {
  return s.db
    .all<{ item_id: string; start_at: string; minutes: number | null }>(
      `SELECT r.item_id, r.start_at, MAX(t.offset_min + t.duration_min) AS minutes
         FROM runsheets r LEFT JOIN runsheet_steps t ON t.runsheet_id = r.id AND t.track = 'main'
        WHERE r.item_id IS NOT NULL AND r.ended_at IS NULL GROUP BY r.id`,
    )
    .map((r) => {
      const from = new Date(r.start_at);
      const to = new Date(from.getTime() + Number(r.minutes ?? 0) * 60_000);
      return { itemId: r.item_id, startDay: localDay(from), endDay: localDay(to), from: from.toISOString(), to: to.toISOString() };
    });
}

export function portfolioReleases(s: WorkspaceSession, svc: PortfolioService, today: string, only?: string): PortfolioReleases {
  return computeReleases(svc.seenForPlanning(false), openRunsheets(s), listFreezes(s), chosenTypes(s), today, only);
}

/** Pour la fiche d'un élément : rien n'est lu des autres projets si son type ne compte pas. */
export function releaseAlerts(s: WorkspaceSession, svc: PortfolioService, p: ApiParams<'portfolio.releaseAlerts'>): ReleaseAlerts {
  const none: ReleaseAlerts = { freezes: [], clashes: [], moreClashes: 0 };
  const project = s.projects.get(p.projectId);
  const item = s.db.get<{ type_key: string; state: string | null }>('SELECT type_key, state FROM items WHERE id = ? AND project_id = ? AND deleted_at IS NULL', p.itemId, p.projectId);
  if (!item || project.status !== 'active') return none;
  const def = s.projects.methodOf(project);
  if (!releaseTypeKeys(def, chosenTypes(s)).has(item.type_key)) return none;
  const category = stateCategory(def, item.type_key, item.state);
  if (category === 'done' || category === 'cancelled') return none;
  const { releases, freezes } = portfolioReleases(s, svc, p.today, p.itemId);
  const mine = releases.find((r) => r.itemId === p.itemId);
  if (!mine) return none;
  return {
    freezes: freezes.filter((f) => mine.freezeIds.includes(f.id)).map(({ id, title, startsOn, endsOn, reason }) => ({ id, title, startsOn, endsOn, reason })),
    clashes: mine.clashes.map(({ itemId, hours }) => {
      const { ref, title, projectId, projectCode, projectName } = releases.find((r) => r.itemId === itemId)!;
      return { itemId, ref, title, projectId, projectCode, projectName, hours };
    }),
    moreClashes: mine.moreClashes,
  };
}
