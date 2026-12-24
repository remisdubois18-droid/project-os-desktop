/** Les lots d'un ordinateur dans la portée du projet, tels qu'ils sont rangés à l'endroit des échanges : les lire, ou y toucher comme un intrus. */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openContainer, packContainer, parseMarker, runName, runsOf, TEAM_DIR, TEAM_MARKER } from '../../src/backend/modules/team/transport/folder/layout';
import { expect } from 'vitest';
import type { TeamEnvelope } from '../../src/core/contracts/team';
import type { Poste } from './postes';

export class Rangement {
  private readonly base: string;
  readonly portee: string;
  constructor(partage: string, readonly ordinateur: string) {
    this.base = join(partage, TEAM_DIR);
    this.portee = readdirSync(this.base).flatMap((d) => (d === TEAM_MARKER ? [] : readdirSync(join(this.base, d)))).find((d) => d.startsWith('project.'))!;
  }
  static de = async (p: Poste): Promise<Rangement> => new Rangement(p.equipe.partage, (await p.etat()).ordinateur!);

  private get dossier(): string {
    return join(this.base, this.ordinateur, this.portee);
  }
  private de = (name: string) => ({ teamId: (parseMarker(readFileSync(join(this.base, TEAM_MARKER), 'utf8')) as { teamId: string }).teamId, deviceId: this.ordinateur, scope: this.portee, name });
  lots(): Buffer[] {
    return runsOf(readdirSync(this.dossier)).flatMap((r) => (openContainer(this.de(r.name), readFileSync(join(this.dossier, r.name))) ?? []).map((x) => Buffer.from(x!)));
  }
  /** Clé sous laquelle chaque lot est fermé. */
  cles = (): string[] => this.lots().map((l) => (JSON.parse(l.toString()) as TeamEnvelope).header.keyId);
  /** Le dernier fichier de lots, dont le dernier lot devient `lot` ; les empreintes du fichier sont refaites. */
  remplacerDernier(lot: Uint8Array): void {
    const { name } = runsOf(readdirSync(this.dossier)).at(-1)!;
    const chemin = join(this.dossier, name);
    const lots = openContainer(this.de(name), readFileSync(chemin))! as Uint8Array[];
    writeFileSync(chemin, Buffer.concat(packContainer(this.de(name), [...lots.slice(0, -1), lot])));
  }
  /** Un lot de plus à la suite. Rend de quoi l'enlever. */
  ajouter(lot: Uint8Array): () => void {
    mkdirSync(this.dossier, { recursive: true });
    const n = (runsOf(readdirSync(this.dossier)).at(-1)?.to ?? 0) + 1;
    const chemin = join(this.dossier, runName(n, n));
    writeFileSync(chemin, Buffer.concat(packContainer(this.de(runName(n, n)), [lot])));
    return () => rmSync(chemin);
  }
}

/** Le dernier lot de `auteur` est fermé sous une clé que l'ordinateur retiré n'a jamais reçue, alors qu'il tenait celle d'avant. */
export async function cleNeuve(admin: Poste, auteur: Poste, retire: string): Promise<void> {
  const cles = (await Rangement.de(auteur)).cles();
  const actes = (await admin.lire<{ acts: string }>('SELECT acts FROM team_acts')).flatMap((l) => (JSON.parse(l.acts) as unknown[]).map((a) => JSON.stringify(a)));
  const remise = (cle: string): boolean => actes.some((a) => a.includes(cle) && a.includes(retire));
  const neuve = cles.at(-1)!;
  expect(actes.some((a) => a.includes(neuve))).toBe(true);
  expect(remise(neuve)).toBe(false);
  // Le contrôle voit bien une remise, quand il y en a une.
  const anciennes = new Set(actes.flatMap((a) => (a.includes(retire) ? [...a.matchAll(/"keyId":"([^"]+)"/g)].map((m) => m[1]) : [])));
  expect(anciennes.size).toBeGreaterThan(0);
}
