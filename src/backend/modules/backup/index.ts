/**
 * Module backend « backup » — responsable : Chantier A — Résilience de l'espace (UC-03, UC-37).
 * Migrations : aucune (le module ne stocke rien en base ; les sauvegardes automatiques sont des fichiers
 * sous `files/backup/auto/`). Méthodes d'API : `backup.*` (contrat : src/core/contracts/api/backup.ts).
 */
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import type { BackupApi } from '../../../core/contracts/api';
import type { AutomaticBackup } from '../../../core/contracts/api/backup';
import { AUTO_BACKUP_DIR, BACKUP_EXTENSION } from '../../../core/backup/format';
import { PosError } from '../../../core/contracts/errors';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { refuseInsideDirectory } from '../../util/paths';
import { LONG_WORKSPACE_PATH, systemFailure } from '../../workspace/fs-failure';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, BeforeMigrateInput, Handlers, ModuleContext } from '../types';
import { LEGACY_CREATE_TEMP_PREFIX, createArchive, inspectArchive, readArchiveManifest, restoreArchive, toInfo } from './archive';
import { OperationTracker, cleanStaleTemps } from './operation';
import { AuditService } from './audit';
import { exportData } from './export';

function refuseInsideWorkspace(ctx: ModuleContext, target: string, what: string): void {
  // Règle commune (chemin réel : un lien vers l'espace ou un dossier nommé « ..x » dans l'espace, écart EC-32).
  refuseInsideDirectory(ctx.app.currentSession?.info.directory, target, what);
}

const knownMigrations = (ctx: ModuleContext) => ctx.app.modules.flatMap((m) => m.migrations.map((x) => x.id));
const audit = (s: WorkspaceSession) => s.service('backup.audit', (x) => new AuditService(x));
const autoDir = (directory: string) => join(directory, ...AUTO_BACKUP_DIR.split('/'));

/** Causes liées à la longueur du chemin, pour lesquelles la longueur est citée (revue MC79-CO-9). */
const PATH_CAUSES = new Set(['ENOENT', 'SQLITE_CANTOPEN', 'SQLITE_IOERR']);

/** Étape affichée à l'ouverture pendant la sauvegarde automatique (EC-25). */
export const BEFORE_MIGRATE_PHASE = 'Sauvegarde de sécurité avant mise à jour';

/**
 * Sauvegarde automatique avant migration (crochet `beforeMigrate`), asynchrone depuis l'écart EC-25 : l'application
 * reste réactive et affiche la progression ; l'annulation (`input.signal`) ou un échec annule l'ouverture, sans
 * rien laisser (sauvegarde partielle et dossier créé supprimés).
 */
export async function backupBeforeMigrate(input: BeforeMigrateInput, now: Date = new Date()): Promise<string> {
  const dir = autoDir(input.directory);
  let created: string | undefined;
  try {
    created = mkdirSync(dir, { recursive: true });
    cleanAutoTemps(input.directory);
    const stamp = now.toISOString().replace(/[:.]/g, '-');
    const destination = join(dir, `avant-migration-${stamp}.${BACKUP_EXTENSION}`);
    input.progress?.({ phase: BEFORE_MIGRATE_PHASE, detail: null, doneBytes: 0, totalBytes: 0, currentEntry: null });
    await createArchive(
      {
        db: input.db,
        directory: input.directory,
        destination,
        appVersion: input.appVersion,
        createdBy: null,
        reason: 'before-migration',
        pendingMigrations: input.pending,
        now,
      },
      {
        signal: input.signal,
        onProgress: (p) =>
          input.progress?.({ phase: BEFORE_MIGRATE_PHASE, detail: p.phase, doneBytes: p.doneBytes, totalBytes: p.totalBytes, currentEntry: p.currentEntry }),
      },
    );
    return destination;
  } catch (e) {
    if (created) rmSync(created, { recursive: true, force: true });
    if (PosError.is(e) && e.code === 'CANCELLED') {
      throw new PosError(
        'CANCELLED',
        'Ouverture annulée à votre demande : la sauvegarde de sécurité a été interrompue et supprimée ; l’espace n’a pas été modifié.',
        { cancelled: true, pending: input.pending },
      );
    }
    // Refus du système (droits, chemin trop long, disque plein) : expliqué, jamais une erreur interne (revue MC78-CO-2) ;
    // le sous-dossier de la sauvegarde est nommé, la longueur du chemin citée seulement pour une cause liée au chemin
    // (revue MC79-CO-9). Verbe neutre : l'échec peut venir de la lecture de l'espace, pas seulement de l'écriture
    // (revue MC79-B-2). Pour une cause liée au chemin, la longueur constatée est dite d'abord : sinon le message
    // commencerait par « le support a peut-être été retiré » alors que la cause réelle est le chemin (revue
    // MC80-CO-5, information d'abord).
    const failure = systemFailure(e, input.directory, 'ouvert', false);
    const archived = PosError.is(e) && e.code === 'VALIDATION' ? e : null;
    if (failure || archived) {
      const details = (archived?.details ?? {}) as Record<string, unknown>;
      const code = failure?.code ?? details.code;
      const length = input.directory.length;
      const long =
        length > LONG_WORKSPACE_PATH && typeof code === 'string' && PATH_CAUSES.has(code)
          ? `Le chemin du dossier de l’espace est long (${length} caractères) et la sauvegarde écrit plus loin encore, dans « ${AUTO_BACKUP_DIR} » : déplacez l’espace plus près de la racine du disque. `
          : '';
      throw new PosError(
        'VALIDATION',
        `La sauvegarde automatique préalable à la mise à jour de l’espace (sous-dossier « ${AUTO_BACKUP_DIR} ») n’a pas pu être menée : ouverture annulée, l’espace n’a pas été modifié. ${long}${failure?.reason ?? archived?.message ?? ''}`,
        {
          ...details,
          ...(failure ? { code: failure.code, ...(failure.code !== failure.reported ? { systemCode: failure.reported } : {}), message: e instanceof Error ? e.message : String(e) } : {}),
          directory: input.directory,
          pending: input.pending,
        },
      );
    }
    throw new PosError(
      'INTERNAL',
      `La sauvegarde automatique préalable à la mise à jour de l’espace a échoué : ouverture annulée, l’espace n’a pas été modifié. ${e instanceof Error ? e.message : String(e)}`,
      { pending: input.pending },
    );
  }
}

/**
 * Dossiers temporaires laissés dans `files/backup/auto/` par une sauvegarde automatique interrompue
 * (arrêt brutal pendant l'ouverture). L'espace étant verrouillé par une seule instance, ceux d'un
 * processus disparu, ou sans marqueur (version antérieure), sont supprimés.
 */
function cleanAutoTemps(directory: string): string[] {
  return cleanStaleTemps(autoDir(directory), LEGACY_CREATE_TEMP_PREFIX, { legacyWithoutMarker: true });
}

async function listAutomatic(s: WorkspaceSession): Promise<AutomaticBackup[]> {
  const dir = autoDir(s.info.directory);
  if (!existsSync(dir)) return [];
  const out: AutomaticBackup[] = [];
  for (const fileName of readdirSync(dir).filter((f) => f.endsWith(`.${BACKUP_EXTENSION}`))) {
    const path = join(dir, fileName);
    const st = statSync(path);
    try {
      const m = await readArchiveManifest(path);
      out.push({ path, fileName, size: st.size, createdAt: m.createdAt, appVersion: m.appVersion, pendingMigrations: m.pendingMigrations, valid: true, error: null });
    } catch (e) {
      out.push({ path, fileName, size: st.size, createdAt: st.mtime.toISOString(), appVersion: '', pendingMigrations: [], valid: false, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const backupModule: BackendModule = {
  id: 'backup',
  migrations: [],
  beforeMigrate: async (input) => {
    await backupBeforeMigrate(input);
  },
  onSessionOpen: (session) => {
    cleanAutoTemps(session.info.directory);
  },
  createHandlers: (ctx): Handlers<keyof BackupApi & string> => {
    const ops = new OperationTracker();
    return {
      'backup.create': (p) =>
        ops.run('create', 'Préparation de la sauvegarde', async (ctl) => {
          const s = ctx.requireSession();
          const destination = resolve(p.destination);
          refuseInsideWorkspace(ctx, destination, 'La sauvegarde');
          const info = await createArchive(
            { db: s.db, directory: s.info.directory, destination, appVersion: s.appVersion, createdBy: s.actor, reason: 'manual', now: new Date(s.now()) },
            ctl,
          );
          // L'espace a pu être fermé pendant la copie des fichiers : la sauvegarde reste valable, sans inscription au journal.
          if (ctx.app.currentSession === s && !s.isClosed) {
            s.tx(() =>
              s.record({
                projectId: null,
                entityKind: 'workspace',
                entityId: s.info.id,
                action: 'backup.created',
                data: { path: info.path, fileName: basename(info.path), size: info.size, summary: info.summary },
              }),
            );
          }
          return info;
        }),
      'backup.inspect': (p) =>
        ops.run('inspect', 'Vérification de la sauvegarde', async (ctl) => {
          const path = resolve(p.path);
          const v = await inspectArchive(path, knownMigrations(ctx), ctx.app.modules, ctl);
          return { ...toInfo(path, v.manifest), valid: true as const, migrationsToApply: v.migrationsToApply, checks: v.checks };
        }),
      'backup.restore': (p) =>
        ops.run('restore', 'Restauration', async (ctl) => {
          const directory = resolve(p.directory);
          refuseInsideWorkspace(ctx, directory, 'Le dossier de restauration');
          // Comme copie (R-14, écart EC-35) : nouvel identifiant et nom distinct ; auteur = profil local du poste.
          const copy = p.copy ? { name: p.copy.name, actor: ctx.app.profile(), at: ctx.app.opts.clock?.() ?? new Date() } : undefined;
          const r = await restoreArchive(resolve(p.path), directory, knownMigrations(ctx), ctx.app.modules, ctl, copy);
          return { directory: r.directory, workspace: r.workspace, summary: r.manifest.summary, copiedFrom: r.copiedFrom };
        }),
      'backup.exportData': (p) =>
        ops.run('export', 'Export des données', async (ctl) => {
          const s = ctx.requireSession();
          // Destination contrôlée par l'aide commune des exports (R-41) : jamais dans l'espace ; remplacement atomique
          // seulement s'il a été confirmé (`overwrite`, venu de `shell.chooseSaveTarget`) ; `CONFLICT` sinon.
          const target = prepareExportTarget(p.destination, {
            workspaceDir: s.info.directory,
            overwrite: p.overwrite,
            what: 'L’export',
            example: 'C:\\Users\\vous\\Documents\\export.json',
          });
          const r = await exportData(s, target, ctl, p.privacy);
          if (ctx.app.currentSession === s && !s.isClosed) {
            s.tx(() =>
              s.record({
                projectId: null,
                entityKind: 'workspace',
                entityId: s.info.id,
                action: 'data.exported',
                data: {
                  path: r.path,
                  fileName: basename(r.path),
                  counts: r.counts,
                  ...(r.replaced ? { replaced: true } : {}),
                  // EC-61 bis : l'export anonymisé est tracé comme tel (les pseudonymes ne livrent rien).
                  ...(r.anonymized ? { anonymized: true } : {}),
                },
              }),
            );
          }
          return r;
        }),
      'backup.listAutomatic': () => listAutomatic(ctx.requireSession()),
      'backup.progress': () => ops.progress(),
      'backup.cancel': () => ({ cancelled: ops.cancel() }),

      'backup.auditQuery': (p) => audit(ctx.requireSession()).query(p),
      'backup.auditFacets': () => audit(ctx.requireSession()).facets(),
      'backup.auditExportCsv': (p) => {
        const s = ctx.requireSession();
        // Destination contrôlée par l'aide commune des exports (R-41) : jamais dans l'espace ; remplacement atomique
        // seulement s'il a été confirmé (`overwrite`, venu de `shell.chooseSaveTarget`) ; `CONFLICT` sinon.
        const target = prepareExportTarget(p.destination, {
          workspaceDir: s.info.directory,
          overwrite: p.overwrite,
          what: 'L’export du journal',
          example: 'C:\\Users\\vous\\Documents\\journal.csv',
        });
        const { destination: _d, overwrite: _o, ...filters } = p;
        const r = audit(s).csv(filters);
        const written = writeExportFile(target, r.content, 'Impossible d’écrire le fichier à l’emplacement choisi.');
        return { path: written.path, rows: r.rows, replaced: written.replaced };
      },
      'backup.auditIntegrity': () => audit(ctx.requireSession()).integrity(ctx.app.modules),
    };
  },
};
