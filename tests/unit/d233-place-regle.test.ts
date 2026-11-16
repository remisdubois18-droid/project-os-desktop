/**
 * D233-DISQUE-SANS-LETTRE (UC-42, UC-26), étape 1, session 1b-α : la règle à deux signes de `src/backend/util/place.ts`.
 * Point 14 de D-226, option (c), « en laissant le choix » : un dossier créé par Project OS n'est refusé comme « disque monté
 * sans lettre » que si son volume diffère de celui de son dossier parent **et** si son chemin réel ne se relève pas. Table de la
 * fiche (section 1) :
 *   lisible / lisible : `samePlace` (here ou elsewhere, jamais levable) ; illisible + volumes différents : unletteredMount ;
 *   illisible + même volume ou volume non relevé : here ; attendu illisible + réel lisible : here.
 * Fonction pure et relevé synchrone injectable : aucune variable d'environnement. Essais portables (Node rend ce que le système
 * donne ; les relevés sont injectés ; les liens du dossier temporaire sont sautés si le poste refuse d'en créer).
 */
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { removeTreeSync } from '../../src/backend/util/files';
import { NODE_PLACE_READS, placeReads, placeVerdict, readPlaceSync, type PlaceReads, type PlaceStat } from '../../src/backend/util/place';

const v = (over: Partial<Parameters<typeof placeVerdict>[0]> = {}) =>
  placeVerdict({ parentDev: 1n, dev: 1n, expected: '/r/a', actual: '/r/a', platform: 'linux', ...over });

describe('placeVerdict : la table de la fiche', () => {
  it('chemin réel lisible et juste : here (disque ou NAS monté dans un dossier sous Linux ou macOS : témoin vert, autre volume)', () => {
    expect(v()).toBe('here');
    expect(v({ parentDev: 1n, dev: 2n })).toBe('here'); // un seul signe (autre volume) ne suffit jamais
  });
  it('chemin réel lisible mais autre : elsewhere, même volume ou non (refus dur, jamais levable)', () => {
    expect(v({ actual: '/ailleurs/a' })).toBe('elsewhere');
    expect(v({ actual: '/ailleurs/a', parentDev: 1n, dev: 2n })).toBe('elsewhere');
  });
  it('chemin réel illisible et autre volume : unletteredMount (les deux signes réunis)', () => {
    expect(v({ actual: null, parentDev: 1n, dev: 2n })).toBe('unletteredMount');
    expect(v({ actual: null, expected: null, parentDev: 1n, dev: 2n })).toBe('unletteredMount');
  });
  it('chemin réel illisible et même volume : here (comme avant D-233)', () => {
    expect(v({ actual: null, parentDev: 3n, dev: 3n })).toBe('here');
  });
  it('chemin réel illisible et un volume non relevé : here (volume non relevé : aucun faux refus)', () => {
    expect(v({ actual: null, parentDev: null, dev: 2n })).toBe('here');
    expect(v({ actual: null, parentDev: 1n, dev: null })).toBe('here');
    expect(v({ actual: null, parentDev: null, dev: null })).toBe('here');
  });
  it('chemin attendu illisible et chemin réel lisible : here (un seul signe possible)', () => {
    expect(v({ expected: null, actual: '/n/importe/quoi' })).toBe('here');
    expect(v({ expected: null, actual: '/n/importe/quoi', parentDev: 1n, dev: 2n })).toBe('here');
  });
  it('parent illisible et dossier lisible : here', () => {
    expect(v({ parentDev: null, dev: 4n })).toBe('here');
  });
  it('volumes comparés en bigint : deux valeurs au-delà de 2^53 qui diffèrent ne sont jamais confondues', () => {
    const big = 2n ** 60n;
    expect(Number(big)).toBe(Number(big + 1n)); // en nombre, elles seraient égales
    expect(v({ actual: null, parentDev: big, dev: big + 1n })).toBe('unletteredMount');
    expect(v({ actual: null, parentDev: big + 1n, dev: big + 1n })).toBe('here');
  });
  it('Windows : la casse ne compte pas (here) ; une autre chose reste elsewhere', () => {
    expect(v({ platform: 'win32', expected: 'C:\\Espace\\Doc', actual: 'c:\\espace\\doc' })).toBe('here');
    expect(v({ platform: 'win32', expected: 'C:\\Espace\\Doc', actual: 'D:\\Espace\\Doc' })).toBe('elsewhere');
    expect(v({ platform: 'linux', expected: '/r/Doc', actual: '/r/doc' })).toBe('elsewhere');
  });
  it('macOS : la casse et la forme Unicode ne comptent pas (here)', () => {
    expect(v({ platform: 'darwin', expected: '/V/\u00c9quipe'.normalize('NFC'), actual: '/v/\u00e9quipe'.normalize('NFD') })).toBe('here');
    expect(v({ platform: 'linux', expected: '/V/\u00c9quipe'.normalize('NFC'), actual: '/V/\u00c9quipe'.normalize('NFD') })).toBe('elsewhere');
  });
  it('aucune variable d’environnement dans la règle', () => {
    for (const f of ['src/backend/util/place.ts', 'src/backend/workspace/mount-port.ts', 'src/backend/app/mount-permits.ts']) {
      expect(readFileSync(join(__dirname, '..', '..', f), 'utf8'), f).not.toMatch(/process\.env/);
    }
  });
});

/** Relevés injectés : `dev` par chemin, appels notés. */
function fakeReads(devs: Record<string, bigint>, unreadable: readonly string[] = []) {
  const calls: string[] = [];
  const stat = (dev: bigint, dir = true): PlaceStat => ({ dev, ino: 1n, isDirectory: () => dir, isSymbolicLink: () => false });
  const reads: PlaceReads = {
    // `stat` suit les liens : le volume que la racine désigne ; `lstat` ne les suit pas.
    stat: (p) => {
      calls.push(`stat ${p}`);
      return stat(devs[`stat:${p}`] ?? devs[p]!);
    },
    lstat: (p) => {
      calls.push(`lstat ${p}`);
      if (devs[p] === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return stat(devs[p]);
    },
    realpath: (p) => {
      if (unreadable.includes(p)) throw new Error('EINVAL');
      return p;
    },
    platform: 'linux',
  };
  return { reads, calls };
}

describe('readPlaceSync : le relevé synchrone commun', () => {
  const root = join(sep, 'espace', 'documents');
  it('le premier niveau est relevé par stat (suit les liens), les suivants par lstat ; chaque niveau est jugé avec le volume du précédent', () => {
    const a = join(root, 'a');
    const b = join(a, 'b');
    const { reads, calls } = fakeReads({ [root]: 1n, [a]: 1n, [b]: 2n }, [b]);
    const levels = readPlaceSync(root, ['a', 'b'], reads);
    expect(levels.map((l) => [l.rel, l.kind, l.verdict])).toEqual([
      ['a', 'directory', 'here'],
      ['a/b', 'directory', 'unletteredMount'], // volume 2 sous le volume 1 et chemin illisible
    ]);
    expect(calls).toEqual([`stat ${root}`, `lstat ${a}`, `lstat ${b}`]);
    expect(levels[1]).toMatchObject({ dev: 2n, ino: 1n });
  });
  it('la racine n’est jamais contrôlée : une racine d’un autre volume que son parent, au chemin réel illisible, ne fait rien refuser', () => {
    const a = join(root, 'a');
    const { reads } = fakeReads({ [root]: 9n, [a]: 9n }, [root]);
    expect(readPlaceSync(root, ['a'], reads).map((l) => l.verdict)).toEqual(['here']);
  });
  it('une racine qui est un lien vers un autre volume ne fait rien refuser (parent relevé en suivant le lien : stat, pas lstat)', () => {
    const a = join(root, 'a');
    // `lstat` de la racine donnerait le volume du lien lui-même (1) ; `stat` le volume que la racine désigne (2), celui de son contenu.
    const { reads, calls } = fakeReads({ [root]: 1n, [`stat:${root}`]: 2n, [a]: 2n }, [a]);
    expect(readPlaceSync(root, ['a'], reads).map((l) => l.verdict)).toEqual(['here']);
    expect(calls).not.toContain(`lstat ${root}`);
  });
  it('un niveau absent arrête le relevé sans rien créer ; un lien et un fichier sont rendus, jamais jugés', () => {
    const { reads } = fakeReads({ [root]: 1n, [join(root, 'a')]: 1n });
    expect(readPlaceSync(root, ['a', 'absent', 'c'], reads).map((l) => l.rel)).toEqual(['a']);
    const link: PlaceReads = {
      ...reads,
      lstat: (p) => ({ dev: 1n, ino: 5n, isDirectory: () => false, isSymbolicLink: () => p.endsWith('lien') }),
    };
    expect(readPlaceSync(root, ['lien', 'z'], link)).toMatchObject([{ rel: 'lien', kind: 'link' }]);
    expect(readPlaceSync(root, ['fichier', 'z'], link)).toMatchObject([{ rel: 'fichier', kind: 'other' }]);
  });
  it('chemin attendu : chemin réel de la racine suivi du chemin relatif ; racine illisible : jamais de refus « ailleurs » pour le premier niveau', () => {
    const a = join(root, 'a');
    const real = { ...fakeReads({ [root]: 1n, [a]: 1n }).reads, realpath: (p: string) => (p === root ? join(sep, 'reel', 'documents') : join(sep, 'reel', 'documents', 'a')) };
    expect(readPlaceSync(root, ['a'], real).map((l) => l.verdict)).toEqual(['here']);
    const moved = { ...real, realpath: (p: string) => (p === root ? join(sep, 'reel', 'documents') : join(sep, 'autre', 'a')) };
    expect(readPlaceSync(root, ['a'], moved).map((l) => l.verdict)).toEqual(['elsewhere']);
    const rootUnreadable = { ...real, realpath: (p: string) => { if (p === root) throw new Error('EINVAL'); return join(sep, 'autre', 'a'); } };
    expect(readPlaceSync(root, ['a'], rootUnreadable).map((l) => l.verdict)).toEqual(['here']);
  });

  /**
   * Correctif c2 de la session 1c (demande P-9 de l'étape 2 de D233, décision d'ORCH, D-234) : sous une racine dont le chemin réel
   * ne se relève pas, un niveau plus bas est comparé au chemin réel du niveau précédent suivi de son nom (comme la réception
   * le faisait avant de passer sur cette marche, étape 2 de D233) ; seul le premier niveau reste sans attente. Racine lisible : rien ne change.
   */
  describe('chemin attendu sous une racine illisible : le chemin réel du niveau précédent suivi du nom', () => {
    const a = join(root, 'a');
    const b = join(a, 'b');
    const c = join(b, 'c');
    const devs = { [root]: 1n, [a]: 1n, [b]: 1n, [c]: 1n };
    /** Chemins réels joués : `null` = illisible (lève) ; absent de la table = le chemin lui-même. */
    const withReal = (table: Record<string, string | null>): PlaceReads => ({
      ...fakeReads(devs).reads,
      realpath: (p: string) => {
        const real = p in table ? table[p]! : p;
        if (real === null) throw new Error('EINVAL');
        return real;
      },
    });
    const verdicts = (reads: PlaceReads, parts = ['a', 'b', 'c']) => readPlaceSync(root, parts, reads).map((l) => l.verdict);
    const R = join(sep, 'reel', 'documents');

    it('un niveau plus bas qui mène ailleurs est rendu `elsewhere` ; le premier niveau, jamais', () => {
      // Le premier niveau n'a pas d'attente : où qu'il mène, `here`. Le second doit être le chemin réel du premier suivi de « b ».
      // Décision d'ORCH (D-235) : le relevé s'arrête au niveau `elsewhere`, rendu ; le troisième niveau n'est plus relevé (attente d'avant : un troisième `here`).
      expect(verdicts(withReal({ [root]: null, [a]: join(R, 'a'), [b]: join(sep, 'autre', 'b'), [c]: join(sep, 'autre', 'b', 'c') }))).toEqual(['here', 'elsewhere']);
      expect(verdicts(withReal({ [root]: null, [a]: join(sep, 'nimporte', 'ou'), [b]: join(sep, 'nimporte', 'ou', 'b'), [c]: join(sep, 'nimporte', 'ou', 'b', 'c') }))).toEqual(['here', 'here', 'here']);
      // Troisième niveau seul ailleurs.
      expect(verdicts(withReal({ [root]: null, [a]: join(R, 'a'), [b]: join(R, 'a', 'b'), [c]: join(sep, 'autre', 'c') }))).toEqual(['here', 'here', 'elsewhere']);
    });

    it('dossiers ordinaires sous une racine illisible : tous à leur place (aucun faux refus)', () => {
      expect(verdicts(withReal({ [root]: null }))).toEqual(['here', 'here', 'here']);
      expect(verdicts(withReal({ [root]: null, [a]: join(R, 'a'), [b]: join(R, 'a', 'b'), [c]: join(R, 'a', 'b', 'c') }))).toEqual(['here', 'here', 'here']);
    });

    it('niveau précédent au chemin réel illisible : le suivant reste sans attente (jamais `elsewhere`), puis la chaîne reprend', () => {
      expect(verdicts(withReal({ [root]: null, [a]: null, [b]: join(sep, 'autre', 'b'), [c]: join(sep, 'autre', 'b', 'c') }))).toEqual(['here', 'here', 'here']);
      expect(verdicts(withReal({ [root]: null, [a]: null, [b]: join(sep, 'autre', 'b'), [c]: join(sep, 'encore', 'c') }))).toEqual(['here', 'here', 'elsewhere']);
      // Niveau du milieu illisible : le suivant n'est jamais comparé à un chemin réel plus ancien (celui du premier niveau).
      expect(verdicts(withReal({ [root]: null, [a]: join(R, 'a'), [b]: null, [c]: join(sep, 'autre', 'c') }))).toEqual(['here', 'here', 'here']);
    });

    it('la casse sous Windows et la forme sous macOS suivent `samePlace`, comme pour une racine lisible', () => {
      const reads = withReal({ [root]: null, [a]: join(R, 'Été'), [b]: join(R, 'été', 'B') });
      expect(verdicts({ ...reads, platform: 'win32' }, ['a', 'b'])).toEqual(['here', 'here']);
      expect(verdicts({ ...reads, platform: 'linux' }, ['a', 'b'])).toEqual(['here', 'elsewhere']);
    });

    it('racine lisible : inchangé, l’attente reste le chemin réel de la racine suivi du chemin relatif, jamais la chaîne', () => {
      // Premier niveau ailleurs : rendu `elsewhere`, et le relevé s'arrête là (décision d'ORCH, D-235 ; attente d'avant : le second, posé
      // sous lui, rendu `elsewhere` aussi, que la chaîne aurait dit « à sa place » : le cas suivant garde ce contrôle contre la racine).
      expect(verdicts(withReal({ [root]: R, [a]: join(sep, 'autre', 'a'), [b]: join(sep, 'autre', 'a', 'b') }), ['a', 'b'])).toEqual(['elsewhere']);
      // Premier niveau au chemin réel illisible (même volume) : le second est encore jugé contre la racine (la chaîne n'aurait pas d'attente).
      expect(verdicts(withReal({ [root]: R, [a]: null, [b]: join(sep, 'autre', 'b') }), ['a', 'b'])).toEqual(['here', 'elsewhere']);
      expect(verdicts(withReal({ [root]: R, [a]: null, [b]: join(R, 'a', 'b') }), ['a', 'b'])).toEqual(['here', 'here']);
    });
  });
  it('placeReads complète les relevés de Node : seuls les relevés donnés sont remplacés', () => {
    const own = placeReads({ platform: 'win32' });
    expect(own.platform).toBe('win32');
    expect(own.stat).toBe(NODE_PLACE_READS.stat);
    expect(own.lstat).toBe(NODE_PLACE_READS.lstat);
    expect(own.realpath).toBe(NODE_PLACE_READS.realpath);
  });
});

describe('readPlaceSync sur le disque (Linux, macOS, Windows)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-place-'));
  afterAll(() => removeTreeSync(dir));
  const linkRefusal = ((): string | null => {
    const probe = join(dir, 'sonde');
    mkdirSync(join(probe, 'cible'), { recursive: true });
    try {
      symlinkSync(join(probe, 'cible'), join(probe, 'lien'), 'junction');
      return null;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === 'EPERM' || code === 'EACCES') return code;
      throw e;
    }
  })();

  it('un dossier ordinaire est à sa place, bigint lus tels quels ; un niveau absent arrête', () => {
    mkdirSync(join(dir, 'ordinaire', 'a'), { recursive: true });
    writeFileSync(join(dir, 'ordinaire', 'a', 'f.txt'), 'x');
    const levels = readPlaceSync(join(dir, 'ordinaire'), ['a', 'f.txt', 'z']);
    expect(levels.map((l) => [l.rel, l.kind, l.verdict])).toEqual([
      ['a', 'directory', 'here'],
      ['a/f.txt', 'other', 'here'],
    ]);
    expect(typeof levels[0]!.dev).toBe('bigint');
    expect(typeof levels[0]!.ino).toBe('bigint');
    expect(readPlaceSync(join(dir, 'ordinaire'), ['absent'])).toEqual([]);
  });
  it.skipIf(linkRefusal !== null)('un lien est rendu comme tel ; une racine qui est un lien ne fait rien refuser', () => {
    mkdirSync(join(dir, 'vrai', 'a'), { recursive: true });
    symlinkSync(join(dir, 'vrai'), join(dir, 'racine-lien'), 'junction');
    symlinkSync(join(dir, 'vrai'), join(dir, 'vrai', 'lien'), 'junction');
    expect(readPlaceSync(join(dir, 'racine-lien'), ['a']).map((l) => [l.kind, l.verdict])).toEqual([['directory', 'here']]);
    expect(readPlaceSync(join(dir, 'vrai'), ['lien', 'a']).map((l) => [l.rel, l.kind])).toEqual([['lien', 'link']]);
  });
});
