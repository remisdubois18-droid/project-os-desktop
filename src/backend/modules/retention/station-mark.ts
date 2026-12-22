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

const fileSchema = z.object({ version: z.literal(1), workspaces: z.record(z.string(), z.string()) });

export class StationMarks {
  readonly file: string;
  constructor(settingsDir: string) {
    this.file = join(settingsDir, 'retention', 'marques.json');
  }

  /** Un espace sur ce poste : son identifiant **et** son dossier (chemin haché, jamais écrit en clair). */
  private key(workspaceId: string, directory: string): string {
    return createHash('sha256').update(`${workspaceId}\u0000${realpathSync(directory)}`).digest('hex');
  }

  private load(): Record<string, string> {
    try {
      return fileSchema.parse(JSON.parse(readFileSync(this.file, 'utf8'))).workspaces;
    } catch {
      return {};
    }
  }

  get(workspaceId: string, directory: string): string | null {
    return this.load()[this.key(workspaceId, directory)] ?? null;
  }

  set(workspaceId: string, directory: string, mark: string | null): void {
    const workspaces = this.load();
    const key = this.key(workspaceId, directory);
    if (mark === null) delete workspaces[key];
    else workspaces[key] = mark;
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    writePrivateFileDurable(this.file, `${JSON.stringify({ version: 1, workspaces }, null, 2)}\n`);
  }
}
