/**
 * Annonces d'effacement montrées sur ce poste (D-1441), dans ses réglages et non dans l'espace. Une marque tirée au sort, la même des deux côtés,
 * change à chaque ouverture (comme `retention/station-mark.ts`) : une ancienne copie remise au même endroit n'a pas la bonne, un autre poste
 * n'en a pas encore, tout y est annoncé de nouveau. Fichier absent ou illisible : même effet, jamais un effacement de trop.
 */
import { mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { writePrivateFileDurable } from '../../util/files';
import { sha256 } from '../../util/hash';

const day = z.iso.date();
/** `station` : ce poste, dans la liste des marques de l'espace ; `last` : jour de la dernière ouverture ; `before` : celui d'avant, un autre jour ; `shown` : jour d'annonce de chaque élément. */
const entrySchema = z.object({ station: z.string(), mark: z.string(), last: day, before: day.nullable(), shown: z.record(z.string(), day) });
const fileSchema = z.object({ version: z.literal(1), workspaces: z.record(z.string(), entrySchema) });

export type StationNotice = z.infer<typeof entrySchema>;
type Space = { id: string; directory: string };

export class StationNotices {
  readonly file: string;
  constructor(settingsDir: string) {
    this.file = join(settingsDir, 'recordings', 'annonces.json');
  }

  private load(): z.infer<typeof fileSchema> {
    try {
      return fileSchema.parse(JSON.parse(readFileSync(this.file, 'utf8')));
    } catch {
      return { version: 1, workspaces: {} };
    }
  }

  /** L'espace sur ce poste : son identifiant et son dossier (chemin haché, jamais écrit en clair). */
  private key(space: Space): string {
    return sha256(`${space.id}\u0000${realpathSync(space.directory)}`);
  }

  get(space: Space): StationNotice | null {
    return this.load().workspaces[this.key(space)] ?? null;
  }

  /** `null` : ce poste oublie l'espace. */
  set(space: Space, entry: StationNotice | null): void {
    const { [this.key(space)]: was, ...others } = this.load().workspaces;
    if (entry === null && was === undefined) return;
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    writePrivateFileDurable(this.file, `${JSON.stringify({ version: 1, workspaces: entry === null ? others : { ...others, [this.key(space)]: entry } })}\n`);
  }
}
