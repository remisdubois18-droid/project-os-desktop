/** Petites suites de lots réunies dans une plus large (D-534) : mêmes lots, bien moins de fichiers, et jamais un lot perdu en route. */
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FOLDER_LIMITS, GROUP_LOTS, parseRunName, runName, runsOf, toGroup } from '../../src/backend/modules/team/transport/folder/layout';
import { GROUP_EVERY } from '../../src/backend/modules/team/transport/folder/transport';
import { sharedFolders, SharedFolders } from '../../src/backend/shared/folders';
import type { GestureName, GestureResult } from '../../src/backend/shared/gestures';
import { DossierEquipe, empreinte, jamais, lot, lots, octets, textes } from '../helpers/equipe-dossier';

const projet = `project.${'1'.repeat(8)}-1111-4111-8111-${'1'.repeat(12)}.${'2'.repeat(8)}-2222-4222-8222-${'2'.repeat(12)}`;
let e: DossierEquipe;
beforeEach(async () => {
  e = new DossierEquipe();
  await sharedFolders.ask(e.partage, e.partage, 'openTeamFolder', { folder: e.partage, create: e.teamId });
});
afterEach(() => e.retire());

type Poste = ReturnType<DossierEquipe['poste']>;
const suites = (p: Poste, scope = projet): string[] => (existsSync(e.dossier(p.deviceId, scope)) ? readdirSync(e.dossier(p.deviceId, scope)).filter((f) => f.endsWith('.lots')).sort() : []);
/** Un envoi, un fichier : le cas ordinaire de quelqu'un qui travaille. */
async function unParUn(p: Poste, de: number, a: number, scope = projet): Promise<void> {
  for (let n = de; n <= a; n++) await p.transport.append(scope, n, [lot(n)], jamais);
}
async function toutLire(p: Poste, de: Poste, scope = projet): Promise<Uint8Array[]> {
  const lus: Uint8Array[] = [];
  for (;;) {
    const part = await p.transport.read({ scope, deviceId: de.deviceId, from: lus.length + 1, to: 9_999 }, jamais);
    if (part.length === 0) return lus;
    lus.push(...part);
  }
}
/** Partage dont un geste échoue, ou qui laisse agir l'essai juste avant. */
class Partage extends SharedFolders {
  constructor(private readonly avant: (geste: string, args: { name?: string }) => void | Promise<void>) {
    super();
  }
  override async ask<N extends GestureName>(...demande: Parameters<typeof SharedFolders.prototype.ask<N>>): Promise<GestureResult<N>> {
    await this.avant(demande[2], demande[3] as { name?: string });
    return super.ask<N>(...demande);
  }
}
const partage = (avant: (geste: string, args: { name?: string }) => void | Promise<void>): SharedFolders => new Partage(avant);

describe('quelles suites réunir', () => {
  const de = (...bornes: [number, number][]) => runsOf(bornes.map(([a, b]) => runName(a, b)));
  const petites = (premier: number, n: number): [number, number][] => Array.from({ length: n }, (_, i) => [premier + i, premier + i]);
  const rien = () => false;

  it('rien tant qu’elles font moins de cinquante lots ; puis celles-là, sans toucher aux larges', () => {
    expect(toGroup(de(...petites(1, 49)), rien)).toBeNull();
    expect(toGroup(de(...petites(1, 50)), rien)).toHaveLength(50);
    expect(toGroup(de([1, 60], ...petites(61, 49)), rien)).toBeNull();
    expect(toGroup(de([1, 60], ...petites(61, 50)), rien)!.map((r) => r.from)[0]).toBe(61);
  });
  it('un trou, ou une suite à laisser, coupe la série', () => {
    expect(toGroup(de(...petites(1, 30), ...petites(32, 30)), rien)).toBeNull();
    expect(toGroup(de(...petites(1, 60)), (r) => r.from === 30)).toBeNull();
  });
  it('une suite réunie tient toujours dans la limite d’un fichier', () => {
    for (let n = 1, runs = de(), graine = 7; n < 4_000; ) {
      graine = (graine * 1103515245 + 12345) % 2 ** 31;
      const long = 1 + (graine % 60);
      runs = [...runs, ...de([n, n + long - 1])];
      n += long;
      for (let serie = toGroup(runs, rien); serie; serie = toGroup(runs, rien)) {
        const nom = runName(serie[0]!.from, serie.at(-1)!.to);
        expect(parseRunName(nom), nom).not.toBeNull();
        runs = [...runs.filter((r) => !serie!.includes(r)), parseRunName(nom)!].sort((a, b) => a.from - b.from);
      }
      expect(runs.length).toBeLessThan(n / GROUP_LOTS.at(-1)! + 60);
    }
  });
});

describe('réunies dans le dossier', () => {
  it('six cents envois, quelques fichiers, les mêmes lots pour les autres', { timeout: 60_000 }, async () => {
    const [a, b] = [e.poste(), e.poste()];
    await unParUn(a, 1, 600);
    expect(suites(a).length).toBeLessThan(60 + GROUP_EVERY);
    expect((await toutLire(b, a)).map(octets)).toEqual(lots(1, 600).map(octets));
    expect(await b.transport.heads(jamais)).toEqual([{ scope: projet, deviceId: a.deviceId, first: 1, seq: 600, sha256: empreinte(lot(600)) }]);
    // Relancé, il continue sans rien voir de changé, et rejouer un dépôt reste sans effet.
    const encore = e.poste(a.deviceId);
    await encore.transport.append(projet, 10, lots(10, 12), jamais);
    await encore.transport.append(projet, 601, [lot(601)], jamais);
    await expect(encore.transport.append(projet, 20, lots(20, 21, 'copie'), jamais)).rejects.toMatchObject({ reason: 'taken' });
    expect(textes(await toutLire(b, a))).toEqual(textes(lots(1, 601)));
  });

  it('la portée « équipe » aussi, depuis son premier lot', async () => {
    const [a, b] = [e.poste(), e.poste()];
    await unParUn(a, 1, 60, 'team');
    expect(suites(a, 'team').length).toBeLessThan(15);
    expect(textes(await toutLire(b, a, 'team'))).toEqual(textes(lots(1, 60)));
    expect(await e.poste(a.deviceId).transport.heads(jamais)).toMatchObject([{ first: 1, seq: 60 }]);
  });

  it('un gros lot n’empêche rien : ce qui ne tient pas ensemble reste à part', { timeout: 60_000 }, async () => {
    const [a, b] = [e.poste(), e.poste()];
    const envois = Array.from({ length: 50 }, (_, i) => lot(i + 1, 'a', i % 10 === 0 ? 3 * 1024 * 1024 : 30));
    for (const [i, x] of envois.entries()) await a.transport.append(projet, i + 1, [x], jamais);
    await unParUn(a, 51, 65);
    expect((await toutLire(b, a)).map(octets)).toEqual([...envois, ...lots(51, 65)].map(octets));
    for (const f of suites(a)) expect(readFileSync(e.dossier(a.deviceId, projet, f)).length).toBeLessThan(FOLDER_LIMITS.runBytes + FOLDER_LIMITS.envelopeBytes);
  });

  it('une petite suite abîmée reste là, et les lots qui la suivent aussi', async () => {
    const [a, b] = [e.poste(), e.poste()];
    await unParUn(a, 1, 45);
    truncateSync(e.dossier(a.deviceId, projet, runName(20, 20)), 40);
    await unParUn(a, 46, 72);
    expect(suites(a)).toContain(runName(20, 20));
    expect(textes(await b.transport.read({ scope: projet, deviceId: a.deviceId, from: 1, to: 72 }, jamais))).toEqual(textes(lots(1, 19)));
    // Son auteur la remet : tout se relit, et elle se réunit aux autres.
    await a.transport.append(projet, 20, [lot(20)], jamais);
    await unParUn(a, 73, 90);
    expect(suites(a).length).toBeLessThan(45);
    expect(textes(await toutLire(b, a))).toEqual(textes(lots(1, 90)));
  });

  it('la grande suite abîmée avant le retrait des petites : aucune ne part', async () => {
    const a = e.poste();
    await unParUn(a, 1, 45);
    cpSync(e.dossier(a.deviceId, projet), join(e.racine, 'petites'), { recursive: true });
    await unParUn(a, 46, 51);
    const large = suites(a).find((f) => parseRunName(f)!.to > parseRunName(f)!.from)!;
    expect(large).toBeDefined();
    cpSync(join(e.racine, 'petites'), e.dossier(a.deviceId, projet), { recursive: true });
    truncateSync(e.dossier(a.deviceId, projet, large), 5_000);
    const [encore, b] = [e.poste(a.deviceId), e.poste()];
    await encore.transport.append(projet, 52, [lot(52)], jamais);
    expect(suites(a)).toEqual(expect.arrayContaining(Array.from({ length: 45 }, (_, i) => runName(i + 1, i + 1))));
    expect(textes(await b.transport.read({ scope: projet, deviceId: a.deviceId, from: 1, to: 45 }, jamais))).toEqual(textes(lots(1, 45)));
  });
});

describe('arrêts et lectures au même moment', () => {
  it('arrêt après la grande suite, avant le retrait : rien ne manque, et le dépôt suivant finit', async () => {
    let coupe = false;
    const a = e.poste(undefined, partage((geste) => {
      if (coupe && geste === 'dropTeamFiles') throw new Error('arrêt');
    }));
    const b = e.poste();
    coupe = true;
    await unParUn(a, 1, 51);
    const large = suites(a).find((f) => parseRunName(f)!.to > parseRunName(f)!.from);
    expect(large).toBeDefined();
    expect(suites(a)).toHaveLength(52);
    expect(textes(await toutLire(b, a))).toEqual(textes(lots(1, 51)));
    await e.poste(a.deviceId).transport.append(projet, 52, [lot(52)], jamais);
    expect(suites(a)).toEqual([large, ...suites(a).filter((f) => f !== large)]);
    expect(suites(a).length).toBeLessThan(5);
    expect(textes(await toutLire(b, a))).toEqual(textes(lots(1, 52)));
  });

  it('un échec du regroupement ne fait pas échouer l’envoi', async () => {
    const a = e.poste(undefined, partage((geste, args) => {
      if (geste === 'placeTeamFile' && String(args.name).startsWith('lots-') && parseRunName(String(args.name))!.to > parseRunName(String(args.name))!.from) throw new Error('plein');
    }));
    const b = e.poste();
    await unParUn(a, 1, 61);
    expect(suites(a)).toHaveLength(61);
    expect(textes(await toutLire(b, a))).toEqual(textes(lots(1, 61)));
  });

  it('réunies entre la liste des noms et leur lecture : le lecteur regarde de nouveau', async () => {
    const a = e.poste();
    await unParUn(a, 1, 45);
    let fait = false;
    const b = e.poste(undefined, partage(async (geste) => {
      if (geste !== 'bring' || fait) return;
      fait = true;
      await unParUn(a, 46, 51);
      expect(suites(a).length).toBeLessThan(5);
    }));
    expect(textes(await b.transport.read({ scope: projet, deviceId: a.deviceId, from: 1, to: 45 }, jamais))).toEqual(textes(lots(1, 45)));
    expect(fait).toBe(true);
  });

  it('un faux fichier large, posé par un autre, ne fait partir aucun lot', async () => {
    const a = e.poste();
    await unParUn(a, 1, 5);
    // Bien fait, mais ce ne sont pas les mêmes lots.
    const c = e.poste();
    await c.transport.append(projet, 1, lots(1, 9, 'faux'), jamais);
    writeFileSync(e.dossier(a.deviceId, projet, runName(1, 9)), readFileSync(e.dossier(c.deviceId, projet, runName(1, 9))));
    await e.poste(a.deviceId).transport.append(projet, 6, [lot(6)], jamais).catch(() => undefined);
    expect(suites(a)).toEqual(expect.arrayContaining(Array.from({ length: 5 }, (_, i) => runName(i + 1, i + 1))));
    rmSync(e.dossier(a.deviceId, projet, runName(1, 9)));
  });
});
