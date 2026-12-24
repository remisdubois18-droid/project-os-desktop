/** Ordinateurs d'une équipe autour d'un même dossier partagé, joué par un dossier du poste. */
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import { TEAM_DIR } from '../../src/backend/modules/team/transport/folder/layout';
import { teamEnvelopeSchema, teamSealText } from '../../src/core/contracts/team';
import type { SharedFolders } from '../../src/backend/shared/folders';

export const jamais = new AbortController().signal;
const AUTEUR = '00000000-0000-4000-8000-000000000001';
const zeros = (octets: number) => Buffer.alloc(octets).toString('base64');
/** Enveloppe de bonne forme, au contenu factice : le transport n'en juge rien. `taille` : octets du contenu. */
export function lot(n: number, qui = 'a', taille = 30): Uint8Array {
  const header = {
    format: 'project-os/team-op', version: 1, teamId: AUTEUR, scope: { kind: 'team' }, deviceId: AUTEUR, seq: n, previous: n === 1 ? null : '0'.repeat(64),
    stamp: `${'0'.repeat(15)}:0000:${AUTEUR}`, seen: {}, teamSeen: {}, keyId: AUTEUR,
  };
  return Buffer.from(JSON.stringify({ header, iv: zeros(12), tag: zeros(16), data: Buffer.from(`lot ${n} de ${qui} `.padEnd(taille, '.')).toString('base64'), signature: zeros(64) }));
}
export const lots = (de: number, a: number, qui = 'a', taille?: number): Uint8Array[] => Array.from({ length: a - de + 1 }, (_, i) => lot(de + i, qui, taille));
export const octets = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
/** Empreinte d'un lot, recalculée d'après le contrat. */
export function empreinte(envoi: Uint8Array): string {
  const { data, ...reste } = teamEnvelopeSchema.parse(JSON.parse(Buffer.from(envoi).toString('utf8')));
  return octets(Buffer.from(teamSealText({ ...reste, data: octets(Buffer.from(data)) })));
}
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
