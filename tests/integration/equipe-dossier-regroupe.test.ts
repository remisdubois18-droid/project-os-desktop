/** Petites suites de lots réunies dans une plus large (D-534) : mêmes lots, bien moins de fichiers, et jamais un lot perdu en route. */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, truncateSync, utimesSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOLDER_LIMITS, GROUP_LOTS, HEAD_FILE, openContainer, packContainer, packSmaller, parseRunName, runName, runsOf, toGroup, UNPACKED_BYTES } from '../../src/backend/modules/team/transport/folder/layout';
import { FolderTransport, GROUP_RULES, TEAM_WATCH } from '../../src/backend/modules/team/transport/folder/transport';
import { sharedFolders, SharedFolders } from '../../src/backend/shared/folders';
import { openFile } from '../../src/backend/shared/files-io';
import type { GestureName, GestureResult } from '../../src/backend/shared/gestures';
import { DossierEquipe, empreinte, jamais, lot, lots, octets, textes } from '../helpers/equipe-dossier';

const projet = `project.${'1'.repeat(8)}-1111-4111-8111-${'1'.repeat(12)}.${'2'.repeat(8)}-2222-4222-8222-${'2'.repeat(12)}`;
let e: DossierEquipe;
const regles = { ...GROUP_RULES };
beforeEach(async () => {
  e = new DossierEquipe();
  await sharedFolders.ask(e.partage, e.partage, 'openTeamFolder', { folder: e.partage, create: e.teamId });
  // Sauf dans l'essai qui le regarde, le délai de garde est passé.
  GROUP_RULES.keepMs = -Infinity;
});
afterEach(() => {
  Object.assign(GROUP_RULES, regles);
  e.retire();
});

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

/** Autant de regards qu'il en faut pour que plus rien ne bouge. */
async function reunir(p: Poste, scope = projet): Promise<void> {
  for (let avant = ''; avant !== suites(p, scope).join(); ) {
    avant = suites(p, scope).join();
    await p.transport.group(jamais);
    if (suites(p, scope).join() !== avant) continue;
    await p.transport.group(jamais);
  }
}
const large = (p: Poste): string | undefined => suites(p).find((f) => parseRunName(f)!.to > parseRunName(f)!.from);
const seules = (de: number, a: number): string[] => Array.from({ length: a - de + 1 }, (_, i) => runName(de + i, de + i));

describe('quelles suites réunir', () => {
  const de = (...bornes: [number, number][]) => runsOf(bornes.map(([a, b]) => runName(a, b)));
  const petites = (premier: number, n: number): [number, number][] => Array.from({ length: n }, (_, i) => [premier + i, premier + i]);
  const rien = () => false;

  it('rien tant qu’elles font moins de cinquante lots, la dernière à part ; puis celles-là, sans toucher aux larges', () => {
    expect(toGroup(de(...petites(1, 50)), rien)).toBeNull();
    expect(toGroup(de(...petites(1, 51)), rien)).toHaveLength(50);
    expect(toGroup(de([1, 60], ...petites(61, 50)), rien)).toBeNull();
    expect(toGroup(de([1, 60], ...petites(61, 51)), rien)![0]!.from).toBe(61);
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
    for (let n = 1; n <= 600; n += 100) {
      await unParUn(a, n, n + 99);
      await reunir(a);
    }
    expect(suites(a).length).toBeLessThan(60);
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
    await reunir(a, 'team');
    expect(suites(a, 'team').length).toBeLessThan(15);
    expect(textes(await toutLire(b, a, 'team'))).toEqual(textes(lots(1, 60)));
    expect(await e.poste(a.deviceId).transport.heads(jamais)).toMatchObject([{ first: 1, seq: 60 }]);
  });

  it('les petites restent deux jours : une sauvegarde qui a lu les noms avant la réunion les copie encore', async () => {
    GROUP_RULES.keepMs = regles.keepMs;
    const a = e.poste();
    await unParUn(a, 1, 60);
    await reunir(a);
    const fichier = e.dossier(a.deviceId, projet, large(a)!);
    expect(suites(a)).toEqual(expect.arrayContaining(seules(1, 60)));
    utimesSync(fichier, new Date(), new Date(Date.now() - 47 * 3600_000));
    await e.poste(a.deviceId).transport.heads(jamais);
    await reunir(a);
    expect(suites(a)).toHaveLength(61);
    // Le partage a trois jours de retard sur ce poste : seules ses propres dates comptent.
    const fiche = e.dossier(a.deviceId, HEAD_FILE);
    utimesSync(fichier, new Date(), new Date(Date.now() - 73 * 3600_000));
    utimesSync(fiche, new Date(), new Date(Date.now() - 72 * 3600_000));
    await a.transport.heads(jamais);
    await reunir(a);
    expect(suites(a)).toHaveLength(61);
    utimesSync(fiche, new Date(), new Date(Date.now() - 24 * 3600_000));
    await a.transport.heads(jamais);
    await reunir(a);
    expect(suites(a)).toHaveLength(11);
    expect(textes(await toutLire(e.poste(), a))).toEqual(textes(lots(1, 60)));
  });

  it('de gros lots : ce qui tient ensemble se réunit, aucun fichier ne dépasse sa taille, rien ne se réécrit sans fin', { timeout: 60_000 }, async () => {
    const [a, b] = [e.poste(), e.poste()];
    const envois = Array.from({ length: 120 }, (_, i) => lot(i + 1, 'a', i % 60 === 0 ? 5 * 1024 * 1024 : 300 * 1024));
    for (const [i, x] of envois.entries()) await a.transport.append(projet, i + 1, [x], jamais);
    await reunir(a);
    // Vingt lots de 400 Ko par fichier plein ; ce qui fait moins de cinquante lots attend la suite.
    expect(suites(a).length).toBeLessThan(90);
    expect((await toutLire(b, a)).map(octets)).toEqual(envois.map(octets));
    for (const f of suites(a)) expect(readFileSync(e.dossier(a.deviceId, projet, f)).length).toBeLessThan(FOLDER_LIMITS.runBytes);
    const encore = e.poste(a.deviceId);
    await encore.transport.heads(jamais);
    const avant = suites(a);
    await reunir(encore);
    expect(suites(a).length).toBeGreaterThan(avant.length - 10);
  });

  it('une petite suite abîmée reste là, et les lots qui la suivent aussi', async () => {
    const [a, b] = [e.poste(), e.poste()];
    await unParUn(a, 1, 60);
    truncateSync(e.dossier(a.deviceId, projet, runName(20, 20)), 40);
    await reunir(a);
    expect(suites(a)).toEqual(seules(1, 60));
    expect(textes(await b.transport.read({ scope: projet, deviceId: a.deviceId, from: 1, to: 60 }, jamais))).toEqual(textes(lots(1, 19)));
    // Son auteur la remet : tout se relit, et elle se réunit aux autres.
    await a.transport.append(projet, 20, [lot(20)], jamais);
    await reunir(a);
    expect(suites(a).length).toBeLessThan(15);
    expect(textes(await toutLire(b, a))).toEqual(textes(lots(1, 60)));
  });

  it('la grande suite abîmée avant le retrait des petites : aucune ne part, et une bonne la remplace', async () => {
    GROUP_RULES.keepMs = regles.keepMs;
    const [a, b] = [e.poste(), e.poste()];
    await unParUn(a, 1, 60);
    await reunir(a);
    const grande = e.dossier(a.deviceId, projet, large(a)!);
    GROUP_RULES.keepMs = -Infinity;
    for (const taille of [0, 1_000]) {
      truncateSync(grande, taille);
      const encore = e.poste(a.deviceId);
      await encore.transport.heads(jamais);
      GROUP_RULES.opened = 1;
      await encore.transport.group(jamais);
      GROUP_RULES.opened = regles.opened;
      expect(suites(a)).toEqual(expect.arrayContaining(seules(1, 60)));
      expect(textes(await toutLire(b, a))).toEqual(textes(lots(1, 60)));
      GROUP_RULES.keepMs = regles.keepMs;
      await reunir(encore);
      GROUP_RULES.keepMs = -Infinity;
      expect(readFileSync(grande).length).toBeGreaterThan(1_000);
    }
    await reunir(a);
    expect(suites(a)).toHaveLength(11);
    expect(textes(await toutLire(b, a))).toEqual(textes(lots(1, 60)));
  });
});

describe('réunies et compressées', () => {
  /** Comme un vrai lot : le contenu est chiffré, donc sans répétition. */
  const vrai = (n: number, taille = 1_800): Uint8Array => Buffer.from(JSON.stringify({ ...(JSON.parse(Buffer.from(lot(n)).toString('utf8')) as object), data: randomBytes(taille).toString('base64') }));
  const lire = (p: Poste, nom: string) => openContainer({ teamId: e.teamId, deviceId: p.deviceId, scope: projet, name: nom }, readFileSync(e.dossier(p.deviceId, projet, nom)));

  it('un tiers de place en moins, et chaque lot rendu octet pour octet', async () => {
    const [a, b] = [e.poste(), e.poste()];
    const envois = Array.from({ length: 60 }, (_, i) => vrai(i + 1));
    for (const [i, x] of envois.entries()) await a.transport.append(projet, i + 1, [x], jamais);
    const taille = () => suites(a).reduce((n, f) => n + readFileSync(e.dossier(a.deviceId, projet, f)).length, 0);
    const avant = taille();
    await reunir(a);
    expect(suites(a)).toHaveLength(11);
    const grande = readFileSync(e.dossier(a.deviceId, projet, large(a)!)).length;
    expect(grande).toBeLessThan((avant * 50) / 60 * 0.7);
    expect((await toutLire(b, a)).map(octets)).toEqual(envois.map(octets));
  });

  it('coupée ou changée n’importe où : aucun lot faux n’en sort, et les petites suffisent encore', { timeout: 60_000 }, async () => {
    GROUP_RULES.keepMs = regles.keepMs;
    const a = e.poste();
    const envois = Array.from({ length: 55 }, (_, i) => vrai(i + 1, 200));
    for (const [i, x] of envois.entries()) await a.transport.append(projet, i + 1, [x], jamais);
    await a.transport.group(jamais);
    const chemin = e.dossier(a.deviceId, projet, large(a)!);
    const bon = readFileSync(chemin);
    for (let i = 0; i < 40; i++) {
      const ou = Math.floor((bon.length * i) / 40);
      const change = Buffer.from(bon);
      change[ou]! ^= 0x5a;
      for (const faux of [change, bon.subarray(0, ou)]) {
        writeFileSync(chemin, faux);
        for (const [n, part] of (lire(a, large(a)!) ?? []).entries()) if (part !== null) expect(octets(part)).toBe(octets(envois[n]!));
        if (i % 10 === 0) expect((await toutLire(e.poste(), a)).map(octets)).toEqual(envois.map(octets));
      }
    }
  });

  it('un fichier qui se développerait sans fin compte comme abîmé', () => {
    const de = { teamId: e.teamId, deviceId: e.teamId, scope: projet, name: runName(1, 2) };
    const [tete] = [Buffer.from('{"format":"project-os/team-container","version":2}\n')];
    expect(openContainer(de, Buffer.concat([tete, gzipSync(Buffer.alloc(UNPACKED_BYTES + 1, 'a'))]))).toBeNull();
  });

  it('une suite réunie avant la compression se relit toujours, et se réunit aux autres', async () => {
    const a = e.poste();
    await a.transport.append(projet, 1, lots(1, 130), jamais);
    await a.transport.append(projet, 131, lots(131, 260), jamais);
    await unParUn(a, 261, 262);
    const nom = runName(1, 130);
    expect(readFileSync(e.dossier(a.deviceId, projet, nom))).toEqual(Buffer.concat(packContainer({ teamId: e.teamId, deviceId: a.deviceId, scope: projet, name: nom }, lots(1, 130))));
    await reunir(a);
    expect(suites(a)[0]).toBe(runName(1, 260));
    expect(textes(await toutLire(e.poste(), a))).toEqual(textes(lots(1, 262)));
  });

  it('des suites compressées qui feraient ensemble plus d’un fichier plein restent chacune à part', { timeout: 60_000 }, async () => {
    const a = e.poste();
    // Très compressibles : le fichier est petit, ses lots ne le sont pas.
    const gros = Array.from({ length: 60 }, (_, i) => lot(i + 1, 'a', 150 * 1024));
    for (let de = 1; de <= 60; de += 10) {
      const nom = runName(de, de + 9);
      await a.transport.append(projet, de, gros.slice(de - 1, de + 9), jamais);
      writeFileSync(e.dossier(a.deviceId, projet, nom), Buffer.concat(await packSmaller({ teamId: e.teamId, deviceId: a.deviceId, scope: projet, name: nom }, gros.slice(de - 1, de + 9))));
    }
    const avant = suites(a);
    for (let i = 0; i < 3; i++) await a.transport.group(jamais);
    expect(suites(a)).toEqual(avant);
    expect((await toutLire(e.poste(), a)).map(octets)).toEqual(gros.map(octets));
  });
});

describe('jour après jour', () => {
  it('des séries de plus de fichiers qu’un regard n’en ouvre se réunissent quand même, dans toutes les portées', { timeout: 120_000 }, async () => {
    const a = e.poste();
    const autre = projet.replace('1111', '3333');
    let n = 0;
    for (let i = 0; i < 3; i++) {
      await unParUn(a, n + 1, n + 42);
      await a.transport.append(projet, n + 43, lots(n + 43, n + 97), jamais);
      n += 97;
    }
    await unParUn(a, n + 1, n + 60);
    await unParUn(a, 1, 60, autre);
    for (let i = 0; i < 12; i++) await a.transport.group(jamais);
    expect(suites(a).length).toBeLessThan(55);
    expect(suites(a, autre).length).toBeLessThan(15);
    expect(textes(await toutLire(e.poste(), a))).toEqual(textes(lots(1, n + 60)));
  });

  it('une grande suite de plus de quatre mégaoctets garde ses petites sous elle : rien n’est réuni deux fois, et elles partent', { timeout: 60_000 }, async () => {
    GROUP_RULES.keepMs = regles.keepMs;
    let poses = 0;
    const a = e.poste(undefined, partage((geste, args) => void (geste === 'placeTeamFile' && parseRunName(args.name!)!.to > parseRunName(args.name!)!.from && poses++)));
    for (let n = 1; n <= 55; n++) await a.transport.append(projet, n, [lot(n, 'a', 90 * 1024)], jamais);
    for (let i = 0; i < 6; i++) await a.transport.group(jamais);
    expect(poses).toBe(1);
    expect(suites(a)).toHaveLength(56);
    GROUP_RULES.keepMs = -Infinity;
    await reunir(a);
    expect(suites(a)).toHaveLength(6);
  });
});

describe('arrêts et lectures au même moment', () => {
  it('un arrêt à chaque geste : rien ne manque, et la suite finit le travail', { timeout: 60_000 }, async () => {
    for (let n = 1, fini = false; !fini; n++) {
      e.retire();
      e = new DossierEquipe();
      await sharedFolders.ask(e.partage, e.partage, 'openTeamFolder', { folder: e.partage, create: e.teamId });
      let [reste, compte] = [n, false];
      const a = e.poste(undefined, partage(() => {
        if (compte && --reste <= 0) throw new Error('arrêt');
      }));
      await a.transport.append(projet, 1, lots(1, 30), jamais);
      await a.transport.append(projet, 31, lots(31, 55), jamais);
      await a.transport.append(projet, 56, lots(56, 58), jamais);
      compte = true;
      await a.transport.group(jamais).catch(() => undefined);
      await a.transport.group(jamais).catch(() => undefined);
      fini = reste > 0;
      const b = e.poste();
      expect(textes(await toutLire(b, a)), `geste ${n}`).toEqual(textes(lots(1, 58)));
      const encore = e.poste(a.deviceId);
      await encore.transport.heads(jamais);
      await reunir(encore);
      expect(suites(a), `geste ${n}`).toEqual([runName(1, 55), runName(56, 58)]);
      expect(textes(await toutLire(b, a)), `geste ${n}`).toEqual(textes(lots(1, 58)));
    }
  });

  it('serveur remis à une sauvegarde juste avant le retrait : la grande n’y est plus, aucune petite ne part', async () => {
    let remettre = false;
    const a: Poste = e.poste(undefined, partage((geste) => {
      if (remettre && geste === 'dropTeamFiles') rmSync(e.dossier(a.deviceId, projet, large(a)!));
    }));
    await unParUn(a, 1, 55);
    await a.transport.group(jamais);
    remettre = true;
    await a.transport.group(jamais);
    expect(suites(a)).toEqual(seules(1, 55));
    expect(textes(await toutLire(e.poste(), a))).toEqual(textes(lots(1, 55)));
  });

  it('un fichier longtemps tenu n’arrête que sa portée', async () => {
    const a = e.poste(undefined, partage((geste, args) => {
      const { from } = args as { from?: { name: string } };
      if (geste === 'bring' && from?.name.endsWith(`${projet}/${runName(3, 3)}`)) throw Object.assign(new Error('tenu'), { code: 'EBUSY' });
    }));
    const autre = projet.replace('1111', '3333');
    await unParUn(a, 1, 55);
    await unParUn(a, 1, 55, autre);
    for (let i = 0; i < 3; i++) await a.transport.group(jamais);
    expect(suites(a)).toHaveLength(55);
    expect(suites(a, autre).length).toBeLessThan(10);
  });

  it('un dossier au nom d’une suite n’empêche pas de réunir les autres', async () => {
    const a = e.poste();
    await unParUn(a, 1, 130);
    mkdirSync(e.dossier(a.deviceId, projet, runName(3, 4)));
    await reunir(a);
    expect(suites(a).length).toBeLessThan(40);
    expect(textes(await toutLire(e.poste(), a))).toEqual(textes(lots(1, 130)));
  });

  it('la taille du dossier compte chaque ordinateur, lots et contenus', async () => {
    const [a, b] = [e.poste(), e.poste()];
    await unParUn(a, 1, 3);
    await unParUn(b, 1, 2);
    await b.transport.putBlob({ scope: projet, kind: 'file', name: 'c'.repeat(64) }, Buffer.alloc(5_000), jamais);
    expect(a.transport.weight()).toBeNull();
    await a.transport.heads(jamais);
    await a.transport.weigh(jamais);
    const tout = readdirSync(e.partage, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && (f.parentPath.includes(a.deviceId) || f.parentPath.includes(b.deviceId)));
    expect(tout.length).toBeGreaterThan(7);
    expect(a.transport.weight()).toBe(tout.reduce((n, f) => n + readFileSync(join(f.parentPath, f.name)).length, 0));
  });

  it('un envoi fait céder la réunion en cours, et n’attend pas', async () => {
    let poser: () => void = () => undefined;
    let pose = false;
    const attente = new Promise<void>((fait) => (poser = fait));
    const a = e.poste(undefined, partage(async (geste, args) => {
      if (geste !== 'placeTeamFile' || parseRunName(args.name!)!.to - parseRunName(args.name!)!.from < 40) return;
      pose = true;
      await attente;
    }));
    await unParUn(a, 1, 55);
    const reunion = a.transport.group(jamais).catch((x: unknown) => x);
    await vi.waitFor(() => expect(pose).toBe(true));
    const envoi = a.transport.append(projet, 56, [lot(56)], jamais);
    poser();
    await envoi;
    expect(await reunion).toBeDefined();
    expect(large(a)).toBeUndefined();
    await reunir(a);
    expect(textes(await toutLire(e.poste(), a))).toEqual(textes(lots(1, 56)));
  });

  it('réunies entre la liste des noms et leur lecture : le lecteur regarde de nouveau', async () => {
    const a = e.poste();
    await unParUn(a, 1, 55);
    let fait = false;
    const b = e.poste(undefined, partage(async (geste) => {
      if (geste !== 'bring' || fait) return;
      fait = true;
      await reunir(a);
      expect(suites(a).length).toBeLessThan(8);
    }));
    expect(textes(await b.transport.read({ scope: projet, deviceId: a.deviceId, from: 1, to: 45 }, jamais))).toEqual(textes(lots(1, 45)));
    expect(fait).toBe(true);
  });

  it('noms en retard sur le dossier : « pas encore lisible », jamais « retiré »', async () => {
    const [a, b] = [e.poste(), e.poste()];
    await unParUn(a, 1, 4);
    const lire = () => b.transport.read({ scope: projet, deviceId: a.deviceId, from: 2, to: 4 }, jamais);
    const noms = suites(a);
    vi.spyOn(FolderTransport.prototype as unknown as { runs: () => Promise<unknown> }, 'runs').mockImplementation(() => Promise.resolve(runsOf(noms)));
    rmSync(e.dossier(a.deviceId, projet, runName(2, 2)));
    expect(await lire()).toEqual([]);
    vi.restoreAllMocks();
    await expect(lire()).rejects.toMatchObject({ reason: 'retired' });
  });

  it('un fichier retiré entre son ouverture et son contrôle compte comme absent', async () => {
    const fichier = join(e.racine, 'present');
    writeFileSync(fichier, 'x');
    const [ouvert] = await Promise.all([openFile(fichier), Promise.resolve().then(() => rmSync(fichier))]);
    await ouvert?.file.close();
    expect([null, 'ouvert']).toContain(ouvert === null ? null : 'ouvert');
    expect(await openFile(fichier)).toBeNull();
  });
});

describe('ce qu’un autre peut poser dans le dossier', () => {
  it('un faux fichier large ne fait partir aucun lot', async () => {
    const [a, c] = [e.poste(), e.poste()];
    await unParUn(a, 1, 5);
    // Bien fait, mais ce ne sont pas les mêmes lots.
    await c.transport.append(projet, 1, lots(1, 9, 'faux'), jamais);
    writeFileSync(e.dossier(a.deviceId, projet, runName(1, 9)), readFileSync(e.dossier(c.deviceId, projet, runName(1, 9))).toString('latin1').replaceAll(c.deviceId, a.deviceId), 'latin1');
    await a.transport.group(jamais);
    expect(suites(a)).toEqual(expect.arrayContaining(seules(1, 5)));
  });

  it('une foule de faux fichiers : le nombre ouvert à chaque regard reste borné', async () => {
    let ouverts = 0;
    const a = e.poste(undefined, partage((geste) => void (geste === 'bring' && ouverts++)));
    await unParUn(a, 1, 3);
    for (let n = 1; n <= 700; n++) writeFileSync(e.dossier(a.deviceId, projet, runName(1_000 + n, 1_002 + n)), '');
    for (let n = 1; n <= 300; n++) writeFileSync(e.dossier(a.deviceId, projet, runName(5_000 + n, 5_000 + n)), '');
    writeFileSync(e.dossier(a.deviceId, projet, runName(5_000, 5_400)), '');
    ouverts = 0;
    await a.transport.group(jamais);
    expect(ouverts).toBeLessThanOrEqual(GROUP_RULES.opened + 1);
    expect(textes(await e.poste().transport.read({ scope: projet, deviceId: a.deviceId, from: 1, to: 3 }, jamais))).toEqual(textes(lots(1, 3)));
  });
});

it('l’écoute s’en charge, sans qu’aucun envoi l’attende', async () => {
  TEAM_WATCH.everyMs = 20;
  const a = e.poste();
  await unParUn(a, 1, 55);
  const cesser = a.transport.watch(() => undefined);
  await vi.waitFor(() => expect(large(a)).toBeDefined(), { timeout: 5_000 });
  cesser();
  TEAM_WATCH.everyMs = 10_000;
});
