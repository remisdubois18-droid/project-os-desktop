/**
 * Module backend « backup » — responsable : Chantier A — Résilience de l'espace (UC-03, UC-37).
 * Migrations : aucune (le module ne stocke rien en base ; les sauvegardes automatiques sont des fichiers
 * sous `files/backup/auto/`). Méthodes d'API : `backup.*` (contrat : src/core/contracts/api/backup.ts).
 */
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import type { BackupApi } from '../../../core/contracts/api';
import type { AutomaticBackup } from '../../../core/contracts/api/backup';
import { AUTO_BACKUP_DIR, BACKUP_EXTENSION } from '../../../core/backup/format';
import { PosError } from '../../../core/contracts/errors';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, BeforeMigrateInput, Handlers, ModuleContext } from '../types';
import { createArchive, inspectArchive, readArchiveManifest, restoreArchive, toInfo } from './archive';
import { AuditService } from './audit';
import { exportData } from './export';

function isInside(dir: string, target: string): boolean {
  const rel = relative(resolve(dir), resolve(target));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function refuseInsideWorkspace(ctx: ModuleContext, target: string, what: string): void {
  const s = ctx.app.currentSession;
  if (s && isInside(s.info.directory, target)) {
    throw new PosError('VALIDATION', `${what} doit être situé(e) en dehors du dossier de l’espace ouvert.`, { path: target });
  }
}

const knownMigrations = (ctx: ModuleContext) => ctx.app.modules.flatMap((m) => m.migrations.map((x) => x.id));
const audit = (s: WorkspaceSession) => s.service('backup.audit', (x) => new AuditService(x));
const autoDir = (directory: string) => join(directory, ...AUTO_BACKUP_DIR.split('/'));

/** Sauvegarde automatique avant migration (crochet `beforeMigrate`) ; un échec annule l'ouverture. */
export function backupBeforeMigrate(input: BeforeMigrateInput, now: Date = new Date()): string {
  const dir = autoDir(input.directory);
  let created: string | undefined;
  try {
    created = mkdirSync(dir, { recursive: true });
    const stamp = now.toISOString().replace(/[:.]/g, '-');
    const destination = join(dir, `avant-migration-${stamp}.${BACKUP_EXTENSION}`);
    createArchive({
      db: input.db,
      directory: input.directory,
      destination,
      appVersion: input.appVersion,
      createdBy: null,
      reason: 'before-migration',
      pendingMigrations: input.pending,
      now,
    });
    return destination;
  } catch (e) {
    if (created) rmSync(created, { recursive: true, force: true });
    throw new PosError(
      'INTERNAL',
      `La sauvegarde automatique préalable à la mise à jour de l’espace a échoué : ouverture annulée, l’espace n’a pas été modifié. ${e instanceof Error ? e.message : String(e)}`,
      { pending: input.pending },
    );
  }
}

function listAutomatic(s: WorkspaceSession): AutomaticBackup[] {
  const dir = autoDir(s.info.directory);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(`.${BACKUP_EXTENSION}`))
    .map((fileName): AutomaticBackup => {
      const path = join(dir, fileName);
      const st = statSync(path);
      try {
        const m = readArchiveManifest(path);
        return { path, fileName, size: st.size, createdAt: m.createdAt, appVersion: m.appVersion, pendingMigrations: m.pendingMigrations, valid: true, error: null };
      } catch (e) {
        return { path, fileName, size: st.size, createdAt: st.mtime.toISOString(), appVersion: '', pendingMigrations: [], valid: false, error: e instanceof Error ? e.message : String(e) };
      }
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function writeAtomic(destination: string, content: string): void {
  const tmp = `${destination}.tmp-${process.pid}`;
  try {
    writeFileSync(tmp, content, 'utf8');
    renameSync(tmp, destination);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw new PosError('VALIDATION', 'Impossible d’écrire le fichier à l’emplacement choisi.', { destination, message: e instanceof Error ? e.message : String(e) });
  }
}

export const backupModule: BackendModule = {
  id: 'backup',
  migrations: [],
  beforeMigrate: (input) => {
    backupBeforeMigrate(input);
  },
  createHandlers: (ctx): Handlers<keyof BackupApi & string> => ({
    'backup.create': (p) => {
      const s = ctx.requireSession();
      const destination = resolve(p.destination);
      refuseInsideWorkspace(ctx, destination, 'La sauvegarde');
      const info = createArchive({ db: s.db, directory: s.info.directory, destination, appVersion: s.appVersion, createdBy: s.actor, reason: 'manual', now: new Date(s.now()) });
      s.tx(() =>
        s.record({
          projectId: null,
          entityKind: 'workspace',
          entityId: s.info.id,
          action: 'backup.created',
          data: { path: info.path, fileName: basename(info.path), size: info.size, summary: info.summary },
        }),
      );
      return info;
    },
    'backup.inspect': (p) => {
      const path = resolve(p.path);
      const v = inspectArchive(path, knownMigrations(ctx));
      return { ...toInfo(path, v.manifest), valid: true as const, migrationsToApply: v.migrationsToApply, checks: v.checks };
    },
    'backup.restore': (p) => {
      const directory = resolve(p.directory);
      refuseInsideWorkspace(ctx, directory, 'Le dossier de restauration');
      const r = restoreArchive(resolve(p.path), directory, knownMigrations(ctx));
      return { directory: r.directory, workspace: { id: r.manifest.workspace.id, name: r.manifest.workspace.name }, summary: r.manifest.summary };
    },
    'backup.exportData': (p) => {
      const s = ctx.requireSession();
      const destination = resolve(p.destination);
      refuseInsideWorkspace(ctx, destination, 'L’export');
      const r = exportData(s, destination);
      s.tx(() =>
        s.record({ projectId: null, entityKind: 'workspace', entityId: s.info.id, action: 'data.exported', data: { path: r.path, fileName: basename(r.path), counts: r.counts } }),
      );
      return r;
    },
    'backup.listAutomatic': () => listAutomatic(ctx.requireSession()),

    'backup.auditQuery': (p) => audit(ctx.requireSession()).query(p),
    'backup.auditFacets': () => audit(ctx.requireSession()).facets(),
    'backup.auditExportCsv': (p) => {
      const s = ctx.requireSession();
      const destination = resolve(p.destination);
      refuseInsideWorkspace(ctx, destination, 'L’export du journal');
      const { destination: _d, ...filters } = p;
      const r = audit(s).csv(filters);
      writeAtomic(destination, r.content);
      return { path: destination, rows: r.rows };
    },
    'backup.auditIntegrity': () => audit(ctx.requireSession()).integrity(),
  }),
};
