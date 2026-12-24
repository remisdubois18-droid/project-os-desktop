/** Ordinateurs d'une équipe autour d'un même dossier partagé, joué par un dossier du poste. */
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import { TEAM_DIR } from '../../src/backend/modules/team/transport/folder/layout';
import type { SharedFolders } from '../../src/backend/shared/folders';

export const jamais = new AbortController().signal;
export const empreinte = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
/** Enveloppe factice : le transport ne lit rien. */
export const lot = (n: number, qui = 'a', taille = 40): Uint8Array => Buffer.from(`lot ${n} de ${qui} `.padEnd(taille, '.'));
export const lots = (de: number, a: number, qui = 'a', taille = 40): Uint8Array[] => Array.from({ length: a - de + 1 }, (_, i) => lot(de + i, qui, taille));
export const textes = (envois: readonly Uint8Array[]) => envois.map((e) => Buffer.from(e).toString('utf8'));

export class DossierEquipe {
  readonly racine = realpathSync.native(mkdtempSync(join(tmpdir(), 'pos-equipe-')));
  readonly partage = join(this.racine, 'partage');
  readonly teamId = randomUUID();

  constructor(private readonly shared?: SharedFolders) {
    mkdirSync(this.partage);
  }

  poste(deviceId: string = randomUUID()) {
    const workspace = join(this.racine, `espace-${deviceId}`);
    mkdirSync(workspace, { recursive: true });
    const transport = new FolderTransport({ folder: this.partage, real: this.partage, teamId: this.teamId, deviceId, workspace, requireOwned: () => undefined, ...(this.shared ? { shared: this.shared } : {}) });
    return { deviceId, workspace, transport };
  }

  dossier(deviceId: string, ...suite: string[]): string {
    return join(this.partage, TEAM_DIR, deviceId, ...suite);
  }

  /** Tous les fichiers du dossier d'équipe. */
  fichiers(): string[] {
    const base = join(this.partage, TEAM_DIR);
    return (readdirSync(base, { recursive: true }) as string[]).filter((f) => statSync(join(base, f)).isFile()).map((f) => relative(base, join(base, f)).replaceAll('\\', '/')).sort();
  }

  retire(): void {
    rmSync(this.racine, { recursive: true, force: true });
  }
}
