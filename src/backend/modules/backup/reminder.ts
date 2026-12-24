/**
 * Rappel de sauvegarde **sans programmation** (D-371, rouvre D-251 ; constat DATA-N03 de l'audit du 16/12/2026).
 *
 * Choix du propriétaire (16/12/2026) : « À la création d'un espace, un écran court propose où garder une copie. Sans
 * sauvegarde, un bandeau discret le signale après 7 jours et se reporte de 30 jours d'un clic. » Règles :
 * - **proposition** « Où garder une copie ? » : espace de moins de 7 jours, sans programmation, sans aucune sauvegarde
 *   chiffrée faite à la main, tant que la personne n'a ni programmé ni répondu « Plus tard » ;
 * - **bandeau « jamais sauvegardé »** : espace d'au moins 7 jours (comptés depuis sa création), sans programmation ni
 *   sauvegarde chiffrée faite à la main ;
 * - **bandeau « dernière sauvegarde il y a N jours »** : sans programmation, dernière sauvegarde chiffrée faite à la main
 *   de plus de 30 jours ;
 * - « Me le rappeler dans 30 jours » masque l'un ou l'autre bandeau 30 jours ;
 * - régler une programmation vaut réponse à la proposition (elle ne revient pas si la programmation est retirée) ;
 * - avec une programmation réglée, rien de tout cela : le rappel « Sauvegarde ancienne » de D-251 reste seul.
 *
 * Dossiers de projet (D-485) : la sauvegarde d'un Espace de travail peut réussir sans les fichiers d'un projet dont le dossier ne répond
 * pas. Chaque sauvegarde note donc, projet par projet, si son dossier a été pris ; un projet manqué depuis plus de 7 jours est nommé, même
 * quand la dernière sauvegarde est récente. Avec ou sans programmation.
 *
 * Les réponses (« Plus tard », report) sont propres au **poste**, comme la programmation : fichier `backup/rappels.json`
 * des réglages, par identifiant d'espace. Un fichier illisible n'empêche rien : il vaut « aucune réponse » (au pire le
 * rappel revient), et il est réécrit à la réponse suivante.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import type { BackupFreshness, UnscheduledReminder } from '../../../core/contracts/api/backup';
import type { ProjectFolderBackupReport } from '../../../core/contracts/project-folder';
import { writePrivateFileDurable } from '../../util/files';
import type { WorkspaceSession } from '../../workspace/session';
import { WAITING_PROJECTS } from './last-copies';
import { SCHEDULE_DIR } from './schedule-store';

const DAY_MS = 86_400_000;
/** Âge de l'espace à partir duquel « jamais sauvegardé » est dit ; la proposition de création vaut avant. */
export const NEVER_SAVED_DAYS = 7;
/** Âge de la dernière sauvegarde faite à la main au-delà duquel elle est rappelée (sans programmation). */
export const OLD_MANUAL_DAYS = 30;
/** Durée du report « Me le rappeler dans 30 jours ». */
export const SNOOZE_DAYS = 30;
/** Marge des dates du poste (même valeur que `FUTURE_SLACK_MS` de la programmation, sans dépendance circulaire). */
const SLACK_MS = 10 * 60 * 1000;
export const REMINDER_FILE = 'rappels.json';

/** Dossier d'un projet : dernière sauvegarde qui l'a pris, dernière qui l'a manqué. */
const folderSchema = z.object({ savedAt: z.string().optional(), missedAt: z.string().optional() });
const answerSchema = z.object({
  folders: z.record(z.string(), folderSchema).optional(),
  offerAnsweredAt: z.string().optional(),
  snoozedUntil: z.string().optional(),
  firstSeenAt: z.string().optional(),
  /** Dernière version du logiciel qui a ouvert l'espace sur ce poste, et mise à jour encore à dire (`update-notice.ts`). */
  opened: z.object({ version: z.string(), directory: z.string() }).optional(),
  updated: z.object({ version: z.string(), directory: z.string(), copy: z.string(), size: z.number() }).optional(),
});
const fileSchema = z.object({ version: z.literal(1), workspaces: z.record(z.string(), z.unknown()) });
export type ReminderAnswers = z.infer<typeof answerSchema>;

/** Réponses du poste aux rappels sans programmation. */
export class ReminderStore {
  readonly file: string;
  constructor(settingsDir: string) {
    this.file = join(settingsDir, SCHEDULE_DIR, REMINDER_FILE);
  }

  private load(): Record<string, ReminderAnswers> {
    try {
      const parsed = fileSchema.safeParse(JSON.parse(readFileSync(this.file, 'utf8')));
      if (!parsed.success) return {};
      // Entrée par entrée : une entrée abîmée ne fait pas perdre les réponses des autres espaces.
      const out: Record<string, ReminderAnswers> = {};
      for (const [id, value] of Object.entries(parsed.data.workspaces)) {
        const entry = answerSchema.safeParse(value);
        if (entry.success) out[id] = entry.data;
      }
      return out;
    } catch {
      return {};
    }
  }

  get(workspaceId: string): ReminderAnswers {
    return this.load()[workspaceId] ?? {};
  }

  set(workspaceId: string, answers: ReminderAnswers): void {
    const workspaces = this.load();
    workspaces[workspaceId] = { ...workspaces[workspaceId], ...answers };
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    writePrivateFileDurable(this.file, `${JSON.stringify({ version: 1, workspaces }, null, 2)}\n`);
  }
}

/**
 * Projets qui ont leur dossier, et ceux qui l'attendent depuis une restauration (`restored`) ; un projet à la corbeille n'est pas rappelé.
 * `since` : choix du dossier, ou sauvegarde restaurée. Ce qui est noté avant concerne un ancien dossier.
 */
const folderRows = (s: WorkspaceSession) =>
  s.db.all<{ id: string; name: string; since: string; restored: number }>(
    `SELECT p.id, p.name, f.chosen_at AS since, 0 AS restored FROM project_folders f JOIN projects p ON p.id = f.project_id WHERE p.deleted_at IS NULL
     UNION ALL SELECT p.id, p.name, t.saved_at, 1 FROM project_folder_traces t JOIN projects p ON p.id = t.project_id WHERE p.deleted_at IS NULL AND t.project_id IN (${WAITING_PROJECTS})
     ORDER BY 2`,
  );

/** Note, projet par projet, ce qu'une sauvegarde réussie a pris ; les projets qui n'ont plus de dossier sortent de la liste. Jamais bloquant. */
export function noteSavedFolders(store: ReminderStore, s: WorkspaceSession, reports: readonly ProjectFolderBackupReport[]): void {
  if (s.isClosed) return;
  const at = s.now();
  const before = store.get(s.info.id).folders ?? {};
  const folders = Object.fromEntries(
    folderRows(s).map(({ id, restored }) => {
      const taken = reports.find((r) => r.projectId === id)?.taken ?? (restored === 1 ? true : undefined);
      return [id, { ...before[id], ...(taken === undefined ? {} : taken ? { savedAt: at } : { missedAt: at }) }];
    }),
  );
  if (Object.keys(folders).length + Object.keys(before).length === 0) return;
  try {
    store.set(s.info.id, { folders });
  } catch {
    /* réglages non inscriptibles : noté à la sauvegarde suivante */
  }
}

/** Projets que les dernières sauvegardes ont manqués depuis plus de `threshold` jours. */
export function lateFolders(answers: ReminderAnswers, s: WorkspaceSession, now: number, threshold: number): Pick<BackupFreshness, 'folders'> {
  const late = folderRows(s).flatMap(({ id, name, since: from, restored }) => {
    const known = answers.folders?.[id];
    const start = pastTime(from, now) ?? now;
    const after = (value: string | undefined) => {
      const t = pastTime(value, now);
      return t === null || t < start ? null : t;
    };
    const saved = after(known?.savedAt);
    const missed = after(known?.missedAt);
    if (missed === null || (saved !== null && saved >= missed)) return [];
    const since = now - Math.min(saved ?? start, now);
    return since > threshold * DAY_MS ? [{ projectId: id, name, days: Math.floor(since / DAY_MS), never: saved === null && restored === 0 }] : [];
  });
  return late.length === 0 ? {} : { folders: late };
}

/** Date lisible et pas au-delà de l'heure du poste (marge comprise) ; sinon `null`. */
function pastTime(value: string | undefined | null, now: number): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) && t <= now + SLACK_MS ? t : null;
}

/**
 * Report en cours : date à venir, et jamais plus loin que la durée d'un report (une date écrite pendant que l'horloge du
 * poste avançait ne fait pas taire le rappel pour des années).
 */
export function snoozeActive(answers: ReminderAnswers, now: number): boolean {
  const t = answers.snoozedUntil ? Date.parse(answers.snoozedUntil) : NaN;
  return Number.isFinite(t) && t > now && t - now <= SNOOZE_DAYS * DAY_MS + SLACK_MS;
}

/**
 * Calcul pur, sans programmation réglée : proposition de création et rappel. `createdAt` : création de l'espace (une date
 * illisible ou à venir compte comme maintenant) ; `lastManual` : dernière sauvegarde chiffrée faite à la main de cet espace
 * (millisecondes), déjà filtrée comme pour D-251.
 */
export function unscheduledState(p: { now: number; createdAt: string; lastManual: number | null; answers: ReminderAnswers }): { offer: boolean; unscheduled: UnscheduledReminder | null } {
  // Création datée au-delà de l'heure du poste (horloge avancée puis corrigée) : la première fois que ce poste a vu l'espace
  // (`firstSeenAt`, noté par l'appelant) en tient lieu, pour que le rappel ne se taise pas jusqu'à cette date.
  const created = Math.min(pastTime(p.createdAt, p.now) ?? pastTime(p.answers.firstSeenAt, p.now) ?? p.now, p.now);
  const age = p.now - created;
  const snoozed = snoozeActive(p.answers, p.now);
  if (p.lastManual === null) {
    const offer = age < NEVER_SAVED_DAYS * DAY_MS && !p.answers.offerAnsweredAt;
    const unscheduled = age >= NEVER_SAVED_DAYS * DAY_MS && !snoozed ? { kind: 'never' as const, days: Math.floor(age / DAY_MS) } : null;
    return { offer, unscheduled };
  }
  const since = Math.max(0, p.now - p.lastManual);
  return { offer: false, unscheduled: since > OLD_MANUAL_DAYS * DAY_MS && !snoozed ? { kind: 'old', days: Math.floor(since / DAY_MS) } : null };
}

/** Date de création de l'espace au-delà de l'heure du poste (marge comprise) : à remplacer par la première vue du poste. */
export function createdInFuture(createdAt: string, now: number): boolean {
  const t = Date.parse(createdAt);
  return Number.isFinite(t) && t > now + SLACK_MS;
}
