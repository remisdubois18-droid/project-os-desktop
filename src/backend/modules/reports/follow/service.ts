/**
 * Page de suivi d'un projet pour une personne qui n'a pas Project OS (D-1082) : montrée avant d'être écrite, puis récrite au même endroit d'un
 * geste. L'emplacement et les choix restent sur cet ordinateur. Rien n'est envoyé : la personne partage le fichier comme elle l'entend.
 */
import { extname } from 'node:path';
import type { FollowContent, FollowOptions, FollowPage } from '../../../../core/contracts/api/reports';
import { PosError } from '../../../../core/contracts/errors';
import { progressTotal, typeProgress } from '../../../../core/domain/cockpit';
import { buildReportSnapshot, followContent, FOLLOW_DEFAULTS, followShown } from '../../../../core/reports';
import { editionsOutOfProgress } from '../../../../core/reports/edition-progress';
import type { BackendApp } from '../../../app/backend-app';
import type { AppSettings, AppSettingsStore } from '../../../app/settings';
import { sha256 } from '../../../util/hash';
import { requireAbsolute } from '../../../util/paths';
import type { WorkspaceSession } from '../../../workspace/session';
import { editionDocumentIdsOf } from '../service';
import { followHtml } from './page';
import { placeFollowPage, type Replacing } from './place';

type Stored = AppSettings['followPages'][string][string];

const moment = (iso: string): string => {
  const at = new Date(iso);
  return `${at.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} à ${at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
};

const storedOf = (settings: AppSettingsStore, workspaceId: string, projectId: string): Stored | null => settings.get().followPages[workspaceId]?.[projectId] ?? null;

function store(settings: AppSettingsStore, workspaceId: string, projectId: string, page: Stored | null): void {
  settings.update((draft) => {
    const pages = { ...draft.followPages[workspaceId] };
    if (page === null) delete pages[projectId];
    else pages[projectId] = page;
    if (Object.keys(pages).length === 0) delete draft.followPages[workspaceId];
    else draft.followPages[workspaceId] = pages;
  });
}

export class FollowPageService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly app: BackendApp,
  ) {
    // Un projet effacé pour de bon n'a plus de page : ses choix et son texte ne restent pas dans les réglages.
    for (const id of Object.keys(app.settings.get().followPages[s.info.id] ?? {})) if (!s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', id)) store(app.settings, s.info.id, id, null);
  }

  async look(projectId: string, asked: FollowOptions | undefined): Promise<FollowPage> {
    const stored = storedOf(this.app.settings, this.s.info.id, projectId);
    const options = asked ?? stored?.options ?? FOLLOW_DEFAULTS;
    const content = await this.content(projectId, options);
    const known = new Set(stored?.shown);
    return {
      place: stored && { path: stored.path, writtenAt: stored.writtenAt },
      options,
      content,
      added: stored ? followShown(content).filter((id) => !known.has(id)) : [],
    };
  }

  async write(p: { projectId: string; options: FollowOptions; targetPath?: string | undefined; overwrite?: boolean | undefined }): Promise<{ path: string; writtenAt: string; replaced: boolean }> {
    const stored = storedOf(this.app.settings, this.s.info.id, p.projectId);
    let path: string;
    let replacing: Replacing;
    if (p.targetPath !== undefined) {
      const chosen = requireAbsolute(p.targetPath, 'C:\\Partage\\Suivi.html');
      const isPage = ['.html', '.htm'].includes(extname(chosen).toLowerCase());
      path = isPage ? chosen : `${chosen}.html`;
      // La confirmation portait sur le nom choisi, pas sur le nom complété.
      replacing = { kind: isPage && p.overwrite ? 'confirmed' : 'never' };
    } else {
      if (!stored) throw new PosError('VALIDATION', 'Choisissez d’abord où enregistrer la page.');
      path = stored.path;
      replacing = { kind: 'ours', sha256: stored.sha256 };
    }
    const content = await this.content(p.projectId, p.options);
    const writtenAt = this.s.now();
    const html = followHtml(content, moment(writtenAt));
    const replaced = await placeFollowPage(path, html, this.s.info.directory, replacing);
    // La page est posée, même si l'Espace de travail a changé pendant l'attente : son empreinte est gardée, sinon la prochaine serait refusée.
    store(this.app.settings, this.s.info.id, p.projectId, { path, sha256: sha256(Buffer.from(html)), writtenAt, options: p.options, shown: followShown(content) });
    return { path, writtenAt, replaced };
  }

  forget(projectId: string): { forgotten: boolean } {
    const known = storedOf(this.app.settings, this.s.info.id, projectId) !== null;
    if (known) store(this.app.settings, this.s.info.id, projectId, null);
    return { forgotten: known };
  }

  private async content(projectId: string, options: FollowOptions): Promise<FollowContent> {
    const project = this.s.projects.get(projectId);
    this.s.items.requireWhole(projectId);
    const def = this.s.projects.methodOf(project);
    const items = await this.app.call('items.list', { projectId });
    const snap = buildReportSnapshot(def, items);
    if (!snap.ok) throw new PosError('VALIDATION', 'Ce projet a trop d’éléments pour tenir sur une page de suivi.');
    const latest = await this.app.call('report.latest', { projectId });
    return followContent({
      def,
      projectName: project.name,
      snapshot: snap.snapshot,
      progress: progressTotal(typeProgress(def, items, editionsOutOfProgress(def, items, editionDocumentIdsOf(this.s, projectId)))).ratio,
      latest: latest?.report ?? null,
      options,
    });
  }
}
