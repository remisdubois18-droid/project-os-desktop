/**
 * Marque du poste (FDP-09, D-469) : reconnaît une **copie** d'un espace dont la règle de conservation est active. La même marque, tirée au
 * sort, est dans l'espace et dans les réglages du poste ; elle change à chaque ouverture. Une copie restaurée ou un dossier copié d'un
 * autre poste n'a pas la bonne : ses annonces, devenues vieilles, sont oubliées, et tout le délai de prévenance recommence. Fichier
 * absent ou illisible : même effet, jamais un effacement de trop.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { writePrivateFileDurable } from '../../util/files';

const fileSchema = z.object({ version: z.literal(1), workspaces: z.record(z.string(), z.string()), days: z.record(z.string(), z.object({ last: z.string(), before: z.string().nullable() })).optional() });
type Marks = z.infer<typeof fileSchema>;

export class StationMarks {
  readonly file: string;
  constructor(settingsDir: string) {
    this.file = join(settingsDir, 'retention', 'marques.json');
  }

  /** Un espace sur ce poste : son identifiant **et** son dossier (chemin haché, jamais écrit en clair). */
  private key(workspaceId: string, directory: string): string {
    return createHash('sha256').update(`${workspaceId}\u0000${realpathSync(directory)}`).digest('hex');
  }

  private load(): Marks {
    try {
      return fileSchema.parse(JSON.parse(readFileSync(this.file, 'utf8')));
    } catch {
      return { version: 1, workspaces: {} };
    }
  }

  private save(marks: Marks): void {
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    writePrivateFileDurable(this.file, `${JSON.stringify(marks, null, 2)}\n`);
  }

  /**
   * Note un passage du jour ; rend le jour du passage **précédent** (un autre jour), ou `null`. Une vieille copie de sécurité se juge à ce
   * jour-là : une horloge avancée par erreur n'en efface aucune tant qu'elle n'est pas restée fausse d'un jour à l'autre.
   */
  passed(workspaceId: string, directory: string, today: string): string | null {
    const marks = this.load();
    const key = this.key(workspaceId, directory);
    const known = marks.days?.[key];
    if (known?.last === today) return known.before;
    const before = known && known.last < today ? known.last : null;
    this.save({ ...marks, days: { ...marks.days, [key]: { last: today, before } } });
    return before;
  }

  get(workspaceId: string, directory: string): string | null {
    return this.load().workspaces[this.key(workspaceId, directory)] ?? null;
  }

  set(workspaceId: string, directory: string, mark: string | null): void {
    const marks = this.load();
    const workspaces = marks.workspaces;
    const key = this.key(workspaceId, directory);
    if (mark === null) delete workspaces[key];
    else workspaces[key] = mark;
    this.save(marks);
  }
}
