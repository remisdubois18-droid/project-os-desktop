/**
 * Annonces d'effacement montrées sur ce poste (D-1441), dans ses réglages et non dans l'espace : une copie restaurée ou un dossier apporté d'un
 * autre poste n'en a aucune, tout y est annoncé de nouveau. Fichier absent ou illisible : même effet, jamais un effacement de trop.
 */
import { mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import type { ShownNotices } from '../../../core/recordings/retention-notice';
import { writePrivateFileDurable } from '../../util/files';
import { sha256 } from '../../util/hash';

const fileSchema = z.object({ version: z.literal(1), workspaces: z.record(z.string(), z.record(z.string(), z.iso.date())) });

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
  private key(space: { id: string; directory: string }): string {
    return sha256(`${space.id}\u0000${realpathSync(space.directory)}`);
  }

  get(space: { id: string; directory: string }): ShownNotices {
    return this.load().workspaces[this.key(space)] ?? {};
  }

  set(space: { id: string; directory: string }, shown: ShownNotices): void {
    const all = this.load();
    const { [this.key(space)]: _was, ...others } = all.workspaces;
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    writePrivateFileDurable(this.file, `${JSON.stringify({ version: 1, workspaces: Object.keys(shown).length === 0 ? others : { ...others, [this.key(space)]: shown } })}\n`);
  }
}
