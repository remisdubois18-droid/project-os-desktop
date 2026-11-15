/**
 * F1A et F1B — lecture d'un fichier du projet reçu : un lien symbolique posé à la place du fichier est refusé sur **toutes**
 * les plates-formes, avec le même refus (`unreadable_source`). Sous Windows `constants.O_NOFOLLOW` n'existe pas : avant le
 * correctif, l'ouverture suivait le lien et le fichier visé était lu comme s'il était là (recette Windows unique :
 * `f1a-verification-hostile` « fichier inexistant, dossier, lien symbolique » échouait). Ce cas est joué ici sous Linux par
 * l'injection `noFollow: 0` des deux lecteurs, sans toucher à `node:fs`. Fichiers écrits à la main : aucune base, aucun espace.
 * Sous Windows sans le droit de créer un lien (EPERM : ni mode développeur, ni administrateur), les essais qui en posent un
 * sont sautés et le disent (même sonde que `f2-liste-lien-windows.test.ts`).
 */
import { createHash } from 'node:crypto';
import { constants, existsSync, lstatSync, lutimesSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PROJECT_FILE_FORMAT, PROJECT_FILE_FORMAT_VERSION, PROJECT_FILE_PHRASES } from '../../src/core/contracts/project-file';
import { readProjectFile, readProjectFileHeader, type ReadInternals } from '../../src/backend/modules/projectfile/read';

/** Ce poste : le corps est lu (le jugement de la signature n'est pas l'objet de cet essai). */
const mine = () => ({ state: 'mine' as const, fingerprint: null, label: null });
/** Cas de Windows : pas de drapeau « ne pas suivre de lien » à l'ouverture. */
const WINDOWS: ReadInternals = { noFollow: 0 };
const REFUS = { code: 'VALIDATION', message: PROJECT_FILE_PHRASES.unreadable_source, details: { reason: 'unreadable_source' } };

/** Fichier du projet bien formé (en-tête du contrat, longueur et code de contrôle exacts du corps). */
function projectFile(bodyText: string): Buffer {
  const body = Buffer.from(bodyText);
  const header = {
    format: PROJECT_FILE_FORMAT,
    formatVersion: PROJECT_FILE_FORMAT_VERSION,
    createdAt: '2026-10-29T10:00:00.000Z',
    createdBy: { id: '0192f0aa-0000-7000-8000-000000000001', name: 'Paul' },
    appVersion: '1.0.0',
    origin: { workspaceId: '0192f0aa-0000-7000-8000-000000000002', workspaceName: 'Espace de Paul' },
    project: { id: '0192f0aa-0000-7000-8000-000000000003', name: 'Déménagement', code: 'DEM', status: 'active', methodKey: 'simple', methodVersion: '1.0.0' },
    schema: { migrations: ['core.0001_init'] },
    history: { events: 2, head: { eventId: '0192f0aa-0000-7000-8000-000000000004', at: '2026-10-29T09:00:00.000Z' } },
    counts: { projects: 1, items: 3 },
    body: { bytes: body.length, sha256: createHash('sha256').update(body).digest('hex') },
  };
  return Buffer.concat([Buffer.from(JSON.stringify(header)), Buffer.from('\n'), body]);
}

/** Fichier bien formé d'exactement `size` octets (corps allongé) : sert à imiter le relevé d'un lien. */
function projectFileOfSize(size: number): Buffer {
  for (let n = 0; n < size; n++) {
    const file = projectFile(JSON.stringify({ x: 'a'.repeat(n) }));
    if (file.length === size) return file;
    if (file.length > size) break;
  }
  throw new Error(`Aucun fichier bien formé de ${size} octets.`);
}

/** Sonde : sous Windows, créer un lien symbolique demande un droit (mode développeur ou administrateur) ; sans lui, EPERM. */
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-sonde-'));
  try {
    writeFileSync(join(dir, 'cible'), '');
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
})();
const canLink = linkRefusal === null;

let root = '';
let good = '';
let link = '';
const refusal = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
/**
 * Refus des deux lecteurs (en-tête seul, lecture entière) sur le même chemin, attendus ENSEMBLE. Chaque promesse reçoit son
 * traitement de rejet dès sa création (`map(refusal)` dans `Promise.all`) : avant D-228, `both` rendait les deux promesses
 * nues et la boucle n'attendait que la première ; la seconde, rejetée pendant ce temps (fichier absent, dossier : refus en
 * quelques microsecondes), était un rejet non traité que Vitest comptait comme erreur (code 1, 1 fois sur 6 constatée avec
 * f2-liste-lien-windows sous charge).
 */
const refusalsOfBoth = (path: string, internals: ReadInternals) => Promise.all([readProjectFileHeader(path, undefined, internals), readProjectFile(path, mine, undefined, internals)].map(refusal));

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'pos-lien-'));
  good = join(root, 'bon.posprojet');
  writeFileSync(good, projectFile('{"x":1}'));
  link = join(root, 'lien.posprojet');
  if (canLink) symlinkSync(good, link);
  mkdirSync(join(root, 'dossier.posprojet'));
});
afterAll(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});

describe('F1A — sans lien : le fichier visé est lu, un fichier absent ou un dossier est refusé, sans O_NOFOLLOW', () => {
  it('le fichier visé, lu directement sans O_NOFOLLOW, est accepté : le refus qui suit vient du lien', async () => {
    expect((await readProjectFileHeader(good, undefined, WINDOWS)).header.project.name).toBe('Déménagement');
    expect((await readProjectFile(good, mine, undefined, WINDOWS)).bodyValue).toEqual({ x: 1 });
  });

  it('sans O_NOFOLLOW : fichier absent et dossier gardent le même refus', async () => {
    for (const path of [join(root, 'absent.posprojet'), join(root, 'dossier.posprojet')]) {
      for (const e of await refusalsOfBoth(path, WINDOWS)) expect(e).toMatchObject(REFUS);
    }
  });

  it('sans O_NOFOLLOW : un fichier sain réécrit entre le relevé et l’ouverture est lu au second relevé (pas de faux refus)', async () => {
    const path = join(root, 'reecrit.posprojet');
    writeFileSync(path, projectFile('{"x":1}'));
    let calls = 0;
    const rewrite = () => {
      calls++;
      if (calls === 1) writeFileSync(path, projectFile('{"x":333}'));
    };
    expect((await readProjectFile(path, mine, undefined, { ...WINDOWS, beforeOpen: rewrite })).bodyValue).toEqual({ x: 333 });
    expect(calls).toBe(2);
  });

  // Linux et macOS par conception : « le drapeau de la plate-forme » est O_NOFOLLOW. Sous Windows il n'existe pas (read.ts :
  // `constants.O_NOFOLLOW ?? 0`), le produit recoupe alors le relevé par chemin : ce cas y est couvert par l'essai « sans
  // O_NOFOLLOW : un fichier sain réécrit … est lu au second relevé » ci-dessus (revue D-228, portabilite-W1 ; même garde que
  // `f2-liste-lien-windows.test.ts` itWithNoFollow).
  it.skipIf(constants.O_NOFOLLOW === undefined)('avec le drapeau de la plate-forme, là où O_NOFOLLOW existe (Linux, macOS) : aucun recoupement par chemin, un fichier réécrit dans l’intervalle est lu dès la première ouverture', async () => {
    const path = join(root, 'reecrit-drapeau.posprojet');
    writeFileSync(path, projectFile('{"x":1}'));
    let calls = 0;
    const rewrite = () => {
      calls++;
      writeFileSync(path, projectFile('{"x":4444}'));
    };
    expect((await readProjectFile(path, mine, undefined, { beforeOpen: rewrite })).bodyValue).toEqual({ x: 4444 });
    expect(calls).toBe(1);
  });
});

describe.skipIf(!canLink)('F1A — un lien n’est jamais suivi, même sans O_NOFOLLOW (hors la limite connue, bloc suivant)', () => {
  it('sans O_NOFOLLOW (cas de Windows) : un lien vers ce fichier valide est refusé, en-tête seul comme lecture entière', async () => {
    for (const e of await refusalsOfBoth(link, WINDOWS)) expect(e).toMatchObject(REFUS);
  });

  it('avec le drapeau de la plate-forme : le même refus, mot pour mot', async () => {
    const [header, whole] = await refusalsOfBoth(link, {});
    const [headerW, wholeW] = await refusalsOfBoth(link, WINDOWS);
    expect(header).toMatchObject(REFUS);
    expect(whole).toMatchObject(REFUS);
    for (const [a, b] of [[header, headerW], [whole, wholeW]] as const) {
      expect((b as Error).message).toBe((a as Error).message);
      expect((b as { code: string }).code).toBe((a as { code: string }).code);
      expect((b as { details: unknown }).details).toEqual((a as { details: unknown }).details);
    }
  });

  it('sans O_NOFOLLOW : même un lien dont le relevé imite le fichier visé (même taille, même date) est refusé avant l’ouverture', async () => {
    // Le contenu d'un lien fait sa taille au relevé : un chemin relatif allongé (« ./ » répétés) l'amène à celle d'un fichier bien formé.
    const mimic = join(root, 'imite-lien.posprojet');
    symlinkSync(`${'./'.repeat(600)}imite.posprojet`, mimic);
    const target = join(root, 'imite.posprojet');
    writeFileSync(target, projectFileOfSize(lstatSync(mimic).size));
    const t = new Date('2026-10-01T08:00:00.000Z');
    utimesSync(target, t, t);
    lutimesSync(mimic, t, t);
    // Préconditions : le relevé du lien et celui du fichier visé coïncident (le recoupement du descripteur ne verrait rien) ;
    // le fichier visé, lu directement, serait accepté.
    expect([lstatSync(mimic).isSymbolicLink(), lstatSync(mimic).size, lstatSync(mimic).mtimeMs]).toEqual([true, statSync(target).size, statSync(target).mtimeMs]);
    expect((await readProjectFile(target, mine, undefined, WINDOWS)).bodyValue).toMatchObject({ x: expect.any(String) });
    for (const e of await refusalsOfBoth(mimic, WINDOWS)) expect(e).toMatchObject(REFUS);
  });

  it('un lien posé entre le relevé et l’ouverture est refusé : recoupement du descripteur sans O_NOFOLLOW, refus à l’ouverture avec', async () => {
    const other = join(root, 'autre.posprojet');
    writeFileSync(other, projectFile('{"x":22}'));
    // Contrôle : le fichier visé par l'échange serait accepté s'il était lu directement.
    expect((await readProjectFile(other, mine, undefined, WINDOWS)).bodyValue).toEqual({ x: 22 });
    let n = 0;
    for (const noFollow of [{}, WINDOWS]) {
      for (const read of [readProjectFileHeader, (p: string, l: undefined, i: ReadInternals) => readProjectFile(p, mine, l, i)] as const) {
        const path = join(root, `echange-${n++}.posprojet`);
        writeFileSync(path, projectFile('{"x":1}'));
        const swap = () => {
          rmSync(path);
          symlinkSync(other, path);
        };
        expect(await refusal(read(path, undefined, { ...noFollow, beforeOpen: swap }))).toMatchObject(REFUS);
      }
    }
  });

  // Même convention que `tests/unit/bounded-file.test.ts:23` : le drapeau n'existe pas sous Windows.
  it.skipIf(constants.O_NOFOLLOW === undefined)('là où O_NOFOLLOW existe, il est gardé : un échange vers une cible de même taille et même date est refusé à l’ouverture', async () => {
    const header = swapToTwin('jumeau-entete.posprojet');
    expect(await refusal(readProjectFileHeader(header.path, undefined, { beforeOpen: header.swap }))).toMatchObject(REFUS);
    const whole = swapToTwin('jumeau-entier.posprojet');
    expect(await refusal(readProjectFile(whole.path, mine, undefined, { beforeOpen: whole.swap }))).toMatchObject(REFUS);
  });

  /**
   * Revue adverse de D-226 : chaque moitié du recoupement est éprouvée seule (une cible de même taille et d'une autre date,
   * puis d'une autre taille et de même date), et l'écart passager d'un fichier sain (cache de métadonnées d'un partage
   * réseau) ne fait pas refuser.
   */
  const swapTo = (name: string, target: { body: string; date: Date }, original: { body: string; date: Date }) => {
    const path = join(root, name);
    const twin = join(root, `cible-${name}`);
    writeFileSync(path, projectFile(original.body));
    writeFileSync(twin, projectFile(target.body));
    utimesSync(path, original.date, original.date);
    utimesSync(twin, target.date, target.date);
    return { path, swap: () => { rmSync(path); symlinkSync(twin, path); } };
  };
  const t1 = new Date('2026-10-03T08:00:00.000Z');
  const t2 = new Date('2026-10-04T08:00:00.000Z');

  it('sans O_NOFOLLOW : un échange vers une cible de même taille mais d’une autre date est refusé (date recoupée)', async () => {
    const { path, swap } = swapTo('meme-taille.posprojet', { body: '{"x":2}', date: t2 }, { body: '{"x":1}', date: t1 });
    expect(statSync(join(root, 'cible-meme-taille.posprojet')).size).toBe(statSync(path).size);
    expect(await refusal(readProjectFile(path, mine, undefined, { ...WINDOWS, beforeOpen: swap }))).toMatchObject(REFUS);
  });

  it('sans O_NOFOLLOW : un échange vers une cible d’une autre taille mais de même date est refusé (taille recoupée)', async () => {
    const { path, swap } = swapTo('meme-date.posprojet', { body: '{"x":22}', date: t1 }, { body: '{"x":1}', date: t1 });
    expect(statSync(join(root, 'cible-meme-date.posprojet')).size).not.toBe(statSync(path).size);
    expect(await refusal(readProjectFileHeader(path, undefined, { ...WINDOWS, beforeOpen: swap }))).toMatchObject(REFUS);
  });

  it.skipIf(!existsSync('/proc/self/fd'))('aucun descripteur ne reste ouvert après un refus du recoupement ou du type', async () => {
    const open = () => readdirSync('/proc/self/fd').length;
    const before = open();
    for (let i = 0; i < 20; i++) {
      const { path, swap } = swapTo(`fd-${i}.posprojet`, { body: '{"x":22}', date: t2 }, { body: '{"x":1}', date: t1 });
      expect(await refusal(readProjectFile(path, mine, undefined, { ...WINDOWS, beforeOpen: swap }))).toMatchObject(REFUS);
      const dir = join(root, `fd-dossier-${i}`);
      mkdirSync(dir);
      const viaLien = join(root, `fd-lien-${i}.posprojet`);
      writeFileSync(viaLien, projectFile('{"x":1}'));
      const toDir = () => { rmSync(viaLien); symlinkSync(dir, viaLien); };
      expect(await refusal(readProjectFileHeader(viaLien, undefined, { ...WINDOWS, beforeOpen: toDir }))).toMatchObject(REFUS);
    }
    expect(open()).toBeLessThanOrEqual(before + 2);
  });
});

/** Échange, entre le relevé et l'ouverture, vers un lien dont la cible a la même taille et la même date que le fichier relevé. */
function swapToTwin(name: string): { path: string; swap: () => void } {
  const t = new Date('2026-10-02T08:00:00.000Z');
  const path = join(root, name);
  const twin = join(root, `jumeau-${name}`);
  writeFileSync(path, projectFile('{"x":1}'));
  writeFileSync(twin, projectFile('{"x":2}'));
  utimesSync(path, t, t);
  utimesSync(twin, t, t);
  return {
    path,
    swap: () => {
      rmSync(path);
      symlinkSync(twin, path);
    },
  };
}

describe.skipIf(!canLink)('F1A — limite connue sans O_NOFOLLOW (risque résiduel ratifié, D-227 point 1) : le jumeau passe', () => {
  it('limite connue sans O_NOFOLLOW (Windows) : un échange dans l’intervalle vers une cible de même taille et même date n’est pas vu', async () => {
    // Risque résiduel ratifié par le propriétaire (D-227 point 1), écrit dans `read.ts` (`openSource`) : le recoupement
    // n'utilise pas le numéro de nœud.
    const { path, swap } = swapToTwin('jumeau-windows.posprojet');
    expect((await readProjectFile(path, mine, undefined, { ...WINDOWS, beforeOpen: swap })).bodyValue).toEqual({ x: 2 });
  });
});

describe('F1A — essais sautés sur ce poste, dits', () => {
  it.skipIf(canLink)(`NOTE : les essais qui posent un lien sont sautés ici, ce poste refuse d’en créer (${linkRefusal ?? 'sans objet'} : droit absent sous Windows)`, () => {
    expect(canLink).toBe(false);
  });
});
