/**
 * D233-DISQUE-SANS-LETTRE (UC-42, UC-26), étape 1, session 1c, partie serveur (avenant D-234, section 5 bis, demande P-9 n° 2 de
 * `D234-CHANGEMENT-DOSSIER`) : `walkPlaceSync` de `src/backend/util/place.ts`, la seule marche « relever, créer un niveau, relever
 * de nouveau » (CH-12). Elle rend, pour le premier niveau qui n'est pas un dossier ordinaire à sa place, un verdict typé (`link`,
 * `elsewhere`, `unletteredMount`, `other`) ; sinon aucun verdict. **C'est l'appelant qui décide** : `refusalOf` du service des
 * documents traduit `other` par « aucun refus de place », comme avant (témoin en fin de fichier).
 *
 * Essais portables : dossier temporaire réel, relevés injectés (`placeReads`) pour jouer un lien, une jonction qui mène ailleurs ou
 * un disque monté sans lettre ; aucune variable d'environnement. Le seul essai à lien réel est sauté si le poste refuse d'en créer.
 */
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { COPY_PLACE } from '../../src/backend/modules/documents/service-support';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { removeTreeSync } from '../../src/backend/util/files';
import { isPlacePart, placeReads, walkPlaceSync, type PlaceLevel, type PlaceReads, type PlaceStat } from '../../src/backend/util/place';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import type { Binding } from '../../src/core/contracts/api/documents';
import { PosError } from '../../src/core/contracts/errors';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Sonde : sous Windows, une jonction se crée sans droit ; ailleurs un lien symbolique. Sans ce droit, l'essai à lien réel est sauté. */
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-d233-marche-sonde-'));
  try {
    mkdirSync(join(dir, 'cible'));
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'), 'junction');
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    removeTreeSync(dir);
  }
})();
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien (${linkRefusal})` : '';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pos-d233-marche-'));
});
afterEach(() => removeTreeSync(root));

const at = (...parts: string[]) => join(root, ...parts);
const under = (target: string) => (p: string) => p === target || p.startsWith(`${target}${sep}`);
const realLstat = (p: string): PlaceStat => lstatSync(p, { bigint: true });
/** Copie d'un relevé avec d'autres valeurs (volume, type), sans toucher le relevé réel. */
function statWith(st: PlaceStat, over: Partial<PlaceStat>): PlaceStat {
  return { dev: st.dev, ino: st.ino, isDirectory: () => st.isDirectory(), isSymbolicLink: () => st.isSymbolicLink(), ...over };
}

interface Played {
  /** Dossiers joués comme des disques montés sans lettre (autre volume, chemin réel illisible, eux et leur contenu). */
  mounts?: string[];
  /** Dossiers dont le chemin réel se relève et mène ailleurs. */
  elsewhere?: string[];
  /** Chemins vus comme des liens par `lstat`. */
  links?: string[];
}
/** Relevés joués sur le dossier temporaire réel ; `seen` : chaque chemin relevé par `lstat`, dans l'ordre. */
function played(play: Played = {}, seen: string[] = []): PlaceReads {
  const inMount = (p: string) => (play.mounts ?? []).some((m) => under(m)(p));
  return placeReads({
    stat: (p) => {
      const st = statSync(p, { bigint: true });
      return inMount(p) ? statWith(st, { dev: st.dev + 1000n }) : st;
    },
    lstat: (p) => {
      seen.push(p);
      const st = realLstat(p);
      if ((play.links ?? []).includes(p)) return statWith(st, { isDirectory: () => false, isSymbolicLink: () => true });
      return inMount(p) ? statWith(st, { dev: st.dev + 1000n }) : st;
    },
    realpath: (p) => {
      if (inMount(p)) throw new Error('EINVAL : chemin réel illisible');
      if ((play.elsewhere ?? []).includes(p)) return join(realpathSync.native(root), 'ailleurs');
      return realpathSync.native(p);
    },
  });
}
function errno(code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(`${code} : joué par l’essai`), { code });
}
function thrown(fn: () => unknown): unknown {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return null;
}

describe('walkPlaceSync, création demandée : un niveau à la fois, puis tous les niveaux relevés de nouveau', () => {
  it('crée un niveau à la fois, jamais « recursive » (espion de la création injectée) ; chaque création est suivie du relevé de tous les niveaux', () => {
    const calls: unknown[][] = [];
    const seen: string[] = [];
    const verdict = walkPlaceSync(root, ['a', 'b', 'c'], {
      reads: played({}, seen),
      create: (...args: unknown[]) => {
        calls.push(args);
        mkdirSync(args[0] as string); // sans « recursive » : le parent doit déjà exister
      },
    });
    expect(verdict).toBeNull();
    // Un appel par niveau, dans l'ordre, avec le seul chemin du niveau : jamais une option « recursive ».
    expect(calls).toEqual([[at('a')], [at('a', 'b')], [at('a', 'b', 'c')]]);
    expect(lstatSync(at('a', 'b', 'c')).isDirectory()).toBe(true);
    // Relevés : a (absent) ; puis a, b (absent) ; puis a, b, c (absent) ; puis a, b, c : après chaque création, tout est relu.
    expect(seen).toEqual([at('a'), at('a'), at('a', 'b'), at('a'), at('a', 'b'), at('a', 'b', 'c'), at('a'), at('a', 'b'), at('a', 'b', 'c')]);
  });

  it('`create: true` : la création de Node, un niveau à la fois (même suite de relevés), sous un premier niveau déjà là', () => {
    mkdirSync(at('a'));
    const seen: string[] = [];
    expect(walkPlaceSync(root, ['a', 'b', 'c'], { reads: played({}, seen), create: true })).toBeNull();
    expect(lstatSync(at('a', 'b', 'c')).isDirectory()).toBe(true);
    expect(seen).toEqual([at('a'), at('a', 'b'), at('a'), at('a', 'b'), at('a', 'b', 'c'), at('a'), at('a', 'b'), at('a', 'b', 'c')]);
  });

  it('EEXIST relance le relevé : un dossier apparu entre le relevé et la création est relevé comme les autres, la marche continue', () => {
    const calls: string[] = [];
    const verdict = walkPlaceSync(root, ['a', 'b'], {
      create: (p) => {
        calls.push(p);
        mkdirSync(p);
        if (p === at('a')) throw errno('EEXIST'); // quelqu'un d'autre l'a créé juste avant
      },
    });
    expect(verdict).toBeNull();
    expect(calls).toEqual([at('a'), at('a', 'b')]);
    expect(lstatSync(at('a', 'b')).isDirectory()).toBe(true);
  });

  it('EEXIST sur autre chose qu’un dossier : le relevé refait le dit (verdict `other`), rien n’est créé dessous', () => {
    const verdict = walkPlaceSync(root, ['a', 'b'], {
      create: (p) => {
        writeFileSync(p, 'un fichier a pris la place');
        throw errno('EEXIST');
      },
    });
    expect(verdict).toMatchObject({ cause: 'other', level: { rel: 'a', path: at('a'), kind: 'other' } });
    expect(existsSync(at('a', 'b'))).toBe(false);
  });

  it('une autre erreur de création remonte telle quelle (jamais avalée), rien d’autre n’est créé', () => {
    const calls: string[] = [];
    const e = thrown(() =>
      walkPlaceSync(root, ['a', 'b'], {
        create: (p) => {
          calls.push(p);
          throw errno('EACCES');
        },
      }),
    );
    expect(e).toMatchObject({ code: 'EACCES' });
    expect(calls).toEqual([at('a')]);
    expect(existsSync(at('a'))).toBe(false);
  });

  it('une création sans effet (le niveau reste absent) : la marche s’arrête sur l’erreur du relevé, jamais une boucle sans fin', () => {
    const calls: string[] = [];
    const e = thrown(() => walkPlaceSync(root, ['a', 'b'], { create: (p) => void calls.push(p) }));
    expect(e).toMatchObject({ code: 'ENOENT' });
    expect(calls).toEqual([at('a')]);
  });

  it('un lien posé à la place d’un niveau juste créé est refusé : le relevé est refait après la création (relevés joués)', () => {
    const links: string[] = [];
    const calls: string[] = [];
    const verdict = walkPlaceSync(root, ['a', 'b'], {
      reads: played({ links }),
      create: (p) => {
        calls.push(p);
        mkdirSync(p);
        if (p === at('a')) links.push(p); // dès sa création, le niveau est vu comme un lien
      },
    });
    expect(verdict).toMatchObject({ cause: 'link', level: { rel: 'a', path: at('a'), kind: 'link' } });
    expect(calls).toEqual([at('a')]); // rien n'est créé à travers le lien
    expect(existsSync(at('a', 'b'))).toBe(false);
  });

  it.skipIf(linkRefusal !== null)(`un lien réel posé à la place d’un niveau juste créé est refusé, rien n’est créé à travers lui${IGNORE}`, () => {
    const outside = mkdtempSync(join(tmpdir(), 'pos-d233-marche-ailleurs-'));
    try {
      const verdict = walkPlaceSync(root, ['a', 'b'], {
        create: (p) => {
          if (p === at('a')) symlinkSync(outside, p, 'junction');
          else mkdirSync(p);
        },
      });
      expect(verdict).toMatchObject({ cause: 'link', level: { rel: 'a', kind: 'link' } });
      expect(existsSync(join(outside, 'b'))).toBe(false);
    } finally {
      if (lstatSync(at('a'), { throwIfNoEntry: false })) unlinkSync(at('a')); // le lien lui-même, jamais sa cible
      removeTreeSync(outside);
    }
  });

  it('un verdict arrête la marche avant toute création dessous (lien, dossier qui mène ailleurs, disque monté sans lettre non admis)', () => {
    mkdirSync(at('a'));
    for (const play of [{ links: [at('a')] }, { elsewhere: [at('a')] }, { mounts: [at('a')] }] as Played[]) {
      const calls: string[] = [];
      expect(walkPlaceSync(root, ['a', 'b'], { reads: played(play), create: (p) => void calls.push(p) })).not.toBeNull();
      expect(calls).toEqual([]);
    }
  });
});

/**
 * Correctif de la revue de la session 1c (décision d'ORCH) : une partie qui n'est pas un simple nom de niveau ferait sortir la marche
 * de la racine (`['..', 'evade']` avec création créait un dossier hors de la racine). Avant tout relevé et toute création, la marche
 * lève une erreur `EINVAL` : jamais un verdict silencieux.
 */
describe('walkPlaceSync, parties du chemin : seulement des noms de niveau, sinon erreur EINVAL avant tout relevé et toute création', () => {
  const NUL = String.fromCharCode(0);
  const FORMS: [string, string][] = [
    ['vide', ''],
    ['« . »', '.'],
    ['« .. »', '..'],
    ['avec « / »', 'a/b'],
    ['avec « \\ »', 'a\\b'],
    ['avec le caractère nul', `a${NUL}b`],
    ['« ../evade » en une partie', '../evade'],
    ['« ..\\evade » en une partie', '..\\evade'],
  ];
  /** La racine de ces essais est un dossier du dossier temporaire : ce qui en sortirait resterait sous lui, retiré après l'essai. */
  const inner = () => at('racine');
  const listing = () => readdirSync(root).sort();
  beforeEach(() => mkdirSync(join(inner(), 'la'), { recursive: true }));

  for (const [name, bad] of FORMS) {
    it(`partie ${name} : erreur EINVAL en tête, au milieu et en fin de chemin, avec et sans création ; rien relevé, rien créé`, () => {
      for (const parts of [[bad, 'evade'], ['la', bad, 'evade'], ['la', 'neuf', bad]]) {
        for (const create of [undefined, true, 'espion'] as const) {
          const seen: string[] = [];
          const calls: string[] = [];
          const e = thrown(() =>
            walkPlaceSync(inner(), parts, { reads: played({}, seen), admits: () => true, ...(create === undefined ? {} : { create: create === true ? true : (p: string) => void calls.push(p) }) }),
          ) as NodeJS.ErrnoException | null;
          const cas = `${JSON.stringify(parts)} création=${String(create)}`;
          expect(e, cas).toBeInstanceOf(Error);
          expect(e!.code, cas).toBe('EINVAL');
          // Le message nomme la partie fautive, jamais le chemin de la racine ni les autres parties.
          expect(e!.message, cas).not.toContain(root);
          expect(e!.message, cas).not.toContain('neuf');
          expect(seen, cas).toEqual([]); // avant tout relevé
          expect(calls, cas).toEqual([]); // avant toute création
          expect(listing(), cas).toEqual(['racine']); // rien hors de la racine
          expect(readdirSync(inner()), cas).toEqual(['la']);
          expect(readdirSync(join(inner(), 'la')), cas).toEqual([]); // même le niveau valable d'avant n'est pas créé
        }
      }
    });
  }

  it('la preuve de la revue : « .. » puis « evade », avec création : rien n’est créé hors de la racine, aucun verdict n’est rendu', () => {
    let verdict: unknown = 'jamais rendu';
    const e = thrown(() => {
      verdict = walkPlaceSync(inner(), ['..', 'evade'], { create: true });
    });
    expect(e).toMatchObject({ code: 'EINVAL' });
    expect(verdict).toBe('jamais rendu');
    expect(existsSync(at('evade'))).toBe(false);
    expect(listing()).toEqual(['racine']);
  });

  it('`isPlacePart` dit la même condition, pour un appelant qui trie ses parties avant la marche', () => {
    for (const [, bad] of FORMS) expect(isPlacePart(bad), JSON.stringify(bad)).toBe(false);
    for (const good of ['a', 'versions', 'Compte rendu.docx', '..x', 'x..', '...', 'é', ' ', '01a1e561-e9d5-7f76-86ba-53b9d2fb1991']) expect(isPlacePart(good), good).toBe(true);
  });

  // Filet « strictement sous la racine » : aucune partie acceptée n'en fait sortir hors Windows ; sous Windows, une partie « D: »
  // (lettre de lecteur) donne un chemin relatif absolu. Essai Windows réel, sauté ailleurs : non éprouvé avant la recette Windows.
  it.skipIf(process.platform !== 'win32')('Windows : une partie qui est une lettre de lecteur (« D: ») : erreur EINVAL, rien relevé ni créé — ignoré hors Windows : sans objet', () => {
    const seen: string[] = [];
    expect(thrown(() => walkPlaceSync(inner(), ['D:', 'evade'], { reads: played({}, seen), create: true }))).toMatchObject({ code: 'EINVAL' });
    expect(seen).toEqual([]);
    expect(readdirSync(inner())).toEqual(['la']);
  });

  it('des noms qui ressemblent à « .. » sans l’être restent des niveaux ordinaires, créés sous la racine', () => {
    expect(walkPlaceSync(inner(), ['..x', 'x..', '...'], { create: true })).toBeNull();
    expect(lstatSync(join(inner(), '..x', 'x..', '...')).isDirectory()).toBe(true);
    expect(listing()).toEqual(['racine']);
  });
});

describe('walkPlaceSync, sans création', () => {
  it('rien n’est créé et le premier niveau absent arrête la marche (aucun verdict, rien relevé au-delà)', () => {
    mkdirSync(at('a'));
    const seen: string[] = [];
    expect(walkPlaceSync(root, ['a', 'b', 'c'], { reads: played({}, seen) })).toBeNull();
    expect(seen).toEqual([at('a'), at('a', 'b')]);
    expect(existsSync(at('a', 'b'))).toBe(false);
    // Sans option du tout : mêmes relevés de Node, rien créé non plus.
    expect(walkPlaceSync(root, ['a', 'b', 'c'])).toBeNull();
    expect(walkPlaceSync(root, ['a', 'b', 'c'], { create: false })).toBeNull();
    expect(existsSync(at('a', 'b'))).toBe(false);
  });

  it('tous les niveaux sont des dossiers ordinaires à leur place : aucun verdict ; aucun niveau : aucun verdict, la racine n’est jamais jugée', () => {
    mkdirSync(at('a', 'b'), { recursive: true });
    expect(walkPlaceSync(root, ['a', 'b'])).toBeNull();
    const seen: string[] = [];
    expect(walkPlaceSync(root, [], { reads: played({ mounts: [root] }, seen) })).toBeNull();
    expect(seen).toEqual([]);
    // Une racine qui paraît montée sans lettre ne fait rien refuser dessous (même volume que son contenu).
    expect(walkPlaceSync(root, ['a', 'b'], { reads: played({ mounts: [root] }) })).toBeNull();
  });

  it('un fichier ordinaire à la place d’un niveau rend le verdict `other` (c’est l’appelant qui décide), avec ou sans création', () => {
    mkdirSync(at('a'));
    writeFileSync(at('a', 'b'), 'pas un dossier');
    const expected = { cause: 'other', level: { rel: 'a/b', path: at('a', 'b'), kind: 'other' } };
    expect(walkPlaceSync(root, ['a', 'b', 'c'])).toMatchObject(expected);
    const calls: string[] = [];
    expect(walkPlaceSync(root, ['a', 'b', 'c'], { create: (p) => void calls.push(p) })).toMatchObject(expected);
    expect(calls).toEqual([]);
  });

  it('un lien rend `link`, un dossier dont le chemin réel mène ailleurs rend `elsewhere`, avec le niveau en cause', () => {
    mkdirSync(at('a', 'b'), { recursive: true });
    expect(walkPlaceSync(root, ['a', 'b'], { reads: played({ links: [at('a', 'b')] }) })).toMatchObject({ cause: 'link', level: { rel: 'a/b', path: at('a', 'b') } });
    expect(walkPlaceSync(root, ['a', 'b'], { reads: played({ elsewhere: [at('a')] }) })).toMatchObject({ cause: 'elsewhere', level: { rel: 'a', path: at('a') } });
  });
});

describe('walkPlaceSync sous une racine au chemin réel illisible (correctif c2, demande de l’étape 2 de D233)', () => {
  /** Relevés du dossier temporaire ; le chemin réel de la racine ne se relève pas ; `elsewhere` : dossiers qui mènent ailleurs. */
  const unreadableRoot = (elsewhere: string[] = []): PlaceReads =>
    placeReads({
      realpath: (p) => {
        if (p === root) throw new Error('EINVAL : chemin réel illisible');
        const moved = elsewhere.find((e) => under(e)(p));
        return moved ? join(realpathSync.native(root), 'ailleurs', p.slice(moved.length)) : realpathSync.native(p);
      },
    });
  beforeEach(() => mkdirSync(at('a', 'b', 'c'), { recursive: true }));

  it('une jonction plus bas qui mène ailleurs est refusée (`elsewhere`), rien n’est créé dessous ; le premier niveau n’est jamais refusé pour cette cause', () => {
    const calls: string[] = [];
    const create = (p: string) => void calls.push(p);
    expect(walkPlaceSync(root, ['a', 'b', 'c', 'neuf'], { reads: unreadableRoot([at('a', 'b')]), create })).toMatchObject({ cause: 'elsewhere', level: { rel: 'a/b', path: at('a', 'b') } });
    expect(walkPlaceSync(root, ['a', 'b', 'c', 'neuf'], { reads: unreadableRoot([at('a', 'b', 'c')]), create })).toMatchObject({ cause: 'elsewhere', level: { rel: 'a/b/c' } });
    expect(calls).toEqual([]);
    // Premier niveau : sans attente sous une racine illisible ; ce qu'il contient est jugé contre son chemin réel à lui.
    expect(walkPlaceSync(root, ['a', 'b', 'c'], { reads: unreadableRoot([at('a')]) })).toBeNull();
  });

  it('dossiers ordinaires : aucun verdict, et la création marche comme sous une racine lisible', () => {
    expect(walkPlaceSync(root, ['a', 'b', 'c'], { reads: unreadableRoot() })).toBeNull();
    expect(walkPlaceSync(root, ['a', 'b', 'c', 'neuf', 'plus'], { reads: unreadableRoot(), create: true })).toBeNull();
    expect(lstatSync(at('a', 'b', 'c', 'neuf', 'plus')).isDirectory()).toBe(true);
  });

  it('l’admission n’est pas consultée pour ce refus (jamais levable)', () => {
    let consulted = 0;
    const verdict = walkPlaceSync(root, ['a', 'b', 'c'], { reads: unreadableRoot([at('a', 'b')]), admits: () => (consulted++, true) });
    expect(verdict?.cause).toBe('elsewhere');
    expect(consulted).toBe(0);
  });
});

describe('walkPlaceSync, point de montage au chemin réel lisible (avenant D-240, quatrième recette Windows)', () => {
  /**
   * Relevés du dossier temporaire, joués comme à la recette : le chemin réel de la racine est écrit sous une autre forme que le chemin
   * par lequel on l'atteint ; `mount` et son contenu rendent le chemin relevé lui-même (le point de montage avec une barre finale),
   * sur un autre volume ; les autres dossiers suivent la forme de la racine ; `elsewhere` : dossiers qui mènent ailleurs.
   */
  const AUTRE_FORME = '-forme-longue';
  const mounted = (mount: string, elsewhere: string[] = [], consulted: string[] = []): { reads: PlaceReads; admits: (level: PlaceLevel) => boolean } => ({
    reads: placeReads({
      stat: (p) => statSync(p, { bigint: true }),
      lstat: (p) => {
        const st = realLstat(p);
        return under(mount)(p) ? statWith(st, { dev: st.dev + 1000n }) : st;
      },
      realpath: (p) => {
        if (elsewhere.includes(p)) return join(`${root}${AUTRE_FORME}`, 'ailleurs');
        if (p === mount) return `${p}${sep}`;
        if (under(mount)(p)) return p;
        return `${root}${AUTRE_FORME}${p.slice(root.length)}`;
      },
    }),
    admits: (level) => {
      consulted.push(level.rel);
      return false;
    },
  });

  it('le point de montage est à sa place : aucun verdict, l’admission n’est jamais consultée, et la création continue sous lui', () => {
    mkdirSync(at('a', 'disque'), { recursive: true });
    const consulted: string[] = [];
    const { reads, admits } = mounted(at('a', 'disque'), [], consulted);
    expect(walkPlaceSync(root, ['a', 'disque'], { reads, admits })).toBeNull();
    expect(walkPlaceSync(root, ['a', 'disque', 'b', 'c'], { reads, admits, create: true })).toBeNull();
    expect(statSync(at('a', 'disque', 'b', 'c')).isDirectory()).toBe(true);
    expect(consulted).toEqual([]);
  });

  it('sous le point de montage, un dossier qui mène ailleurs reste refusé (`elsewhere`), rien n’est créé dessous', () => {
    mkdirSync(at('a', 'disque', 'b'), { recursive: true });
    const { reads, admits } = mounted(at('a', 'disque'), [at('a', 'disque', 'b')]);
    expect(walkPlaceSync(root, ['a', 'disque', 'b', 'c'], { reads, admits, create: true })).toMatchObject({ cause: 'elsewhere', level: { rel: 'a/disque/b' } });
    expect(existsSync(at('a', 'disque', 'b', 'c'))).toBe(false);
  });

  it('témoin : le même dossier dont le chemin réel mène ailleurs (jonction, disque avec lettre) reste refusé `elsewhere`', () => {
    mkdirSync(at('a', 'disque'), { recursive: true });
    const { reads, admits } = mounted(at('a', 'autre'), [at('a', 'disque')]);
    expect(walkPlaceSync(root, ['a', 'disque', 'b'], { reads, admits, create: true })).toMatchObject({ cause: 'elsewhere', level: { rel: 'a/disque' } });
    expect(existsSync(at('a', 'disque', 'b'))).toBe(false);
  });
});

describe('walkPlaceSync, admission d’un disque monté sans lettre : consultée pour ce seul verdict', () => {
  const consulted = (answer: boolean, levels: PlaceLevel[]) => (level: PlaceLevel) => {
    levels.push(level);
    return answer;
  };
  beforeEach(() => mkdirSync(at('a', 'b', 'c'), { recursive: true }));

  it('sans fonction d’admission, ou non admis : verdict `unletteredMount`, avec le volume et le numéro du niveau (de quoi l’autoriser)', () => {
    const st = realLstat(at('a'));
    const expected = { cause: 'unletteredMount', level: { rel: 'a', path: at('a'), kind: 'directory', verdict: 'unletteredMount', dev: st.dev + 1000n, ino: st.ino } };
    expect(walkPlaceSync(root, ['a', 'b'], { reads: played({ mounts: [at('a')] }) })).toMatchObject(expected);
    const levels: PlaceLevel[] = [];
    expect(walkPlaceSync(root, ['a', 'b'], { reads: played({ mounts: [at('a')] }), admits: consulted(false, levels) })).toMatchObject(expected);
    expect(levels).toHaveLength(1);
    expect(levels[0]).toMatchObject(expected.level);
  });

  it('admis : la marche continue ; l’admission n’est jamais consultée pour un dossier ordinaire', () => {
    const levels: PlaceLevel[] = [];
    expect(walkPlaceSync(root, ['a', 'b', 'c'], { reads: played({ mounts: [at('a', 'b')] }), admits: consulted(true, levels) })).toBeNull();
    expect(levels.map((l) => l.rel)).toEqual(['a/b']);
  });

  it('jamais consultée pour un lien ni pour `elsewhere` : ces refus ne se lèvent pas, même si la fonction répondrait oui', () => {
    for (const play of [{ links: [at('a')] }, { elsewhere: [at('a')] }, { links: [at('a', 'b')] }, { elsewhere: [at('a', 'b')] }] as Played[]) {
      const levels: PlaceLevel[] = [];
      const verdict = walkPlaceSync(root, ['a', 'b', 'c'], { reads: played(play), admits: consulted(true, levels) });
      expect(verdict?.cause).toBe(play.links ? 'link' : 'elsewhere');
      expect(levels).toEqual([]);
    }
  });

  it('sous un disque admis, un lien ou un dossier qui mène ailleurs reste refusé ; l’admission n’a été consultée que pour le disque', () => {
    const levels: PlaceLevel[] = [];
    const reads = placeReads({
      lstat: (p) => {
        const st = realLstat(p);
        if (p === at('a', 'b')) return statWith(st, { dev: st.dev + 1000n, isDirectory: () => false, isSymbolicLink: () => true });
        return under(at('a'))(p) ? statWith(st, { dev: st.dev + 1000n }) : st;
      },
      realpath: (p) => {
        if (under(at('a'))(p)) throw new Error('EINVAL : chemin réel illisible');
        return realpathSync.native(p);
      },
    });
    expect(walkPlaceSync(root, ['a', 'b', 'c'], { reads, admits: consulted(true, levels) })).toMatchObject({ cause: 'link', level: { rel: 'a/b' } });
    expect(levels.map((l) => l.rel)).toEqual(['a']);
  });

  it('deux disques l’un sous l’autre : le second est consulté à son tour ; non admis, c’est lui qui est rendu', () => {
    const reads = placeReads({
      lstat: (p) => {
        const st = realLstat(p);
        return under(at('a', 'b'))(p) ? statWith(st, { dev: st.dev + 2000n }) : under(at('a'))(p) ? statWith(st, { dev: st.dev + 1000n }) : st;
      },
      realpath: (p) => {
        if (under(at('a'))(p)) throw new Error('EINVAL : chemin réel illisible');
        return realpathSync.native(p);
      },
    });
    const levels: PlaceLevel[] = [];
    const verdict = walkPlaceSync(root, ['a', 'b', 'c'], { reads, admits: (level) => (levels.push(level), level.rel === 'a') });
    expect(verdict).toMatchObject({ cause: 'unletteredMount', level: { rel: 'a/b' } });
    expect(levels.map((l) => l.rel)).toEqual(['a', 'a/b']);
  });
});

describe('témoin : `refusalOf` du service des documents (réécrite sur `walkPlaceSync`) garde son comportement', () => {
  let env: TestEnv;
  let app: BackendApp;
  let projectId: string;
  let templateId: string;
  let shared: string;

  async function rejection(p: Promise<unknown>): Promise<PosError> {
    try {
      await p;
    } catch (e) {
      return e as PosError;
    }
    throw new Error('L’appel devait être refusé.');
  }
  const service = () => (app as unknown as { session: WorkspaceSession }).session.service('documents', (s) => new DocumentService(s));
  /** La marche privée, lue telle quelle (comme `docContext` dans l'essai d'intégration de 1b-α). */
  const copyLink = (relativePath: string) => (service() as unknown as { copyLink(p: string): string | null }).copyLink(relativePath);

  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note de lancement.docx')), name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    templateId = t.id;
    shared = join(env.root, 'partage');
    mkdirSync(shared, { recursive: true });
    await app.call('documents.setFolder', { folderPath: shared });
  });
  afterEach(() => env.cleanup());

  it('un fichier ordinaire à la place du dossier d’un document : aucun refus de place (ni « lien », ni « disque monté sans lettre »), rien noté, rien à autoriser', async () => {
    const item = await app.call('items.create', { projectId, typeKey: 'note', title: 'Compte rendu A' });
    writeFileSync(join(shared, item.id), 'un fichier ordinaire à la place du dossier');
    const path = `files/documents/${item.id}`;
    // La marche ne refuse pas : ni le niveau lui-même, ni un chemin dessous.
    expect(copyLink(path)).toBeNull();
    expect(copyLink(`${path}/versions`)).toBeNull();
    expect(service().mountCandidate(path)).toBeNull();
    // Le geste échoue plus loin, à l'écriture : jamais avec le refus de place d'un lien ni celui d'un disque monté sans lettre.
    const e = await rejection(app.call('documents.generate', { projectId, templateId, documentId: item.id }));
    expect(e.message).not.toContain('a été remplacé par un lien');
    expect(e.message).not.toContain('disque monté sans lettre');
    expect((e.details ?? {}) as object).not.toHaveProperty('mount');
    expect((await app.call('workspace.mounts')).refused).toEqual([]);
    expect(await rejection(app.call('workspace.allowMount', { place: 'documents', path, acknowledged: true }))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('rien à autoriser') });
  });

  it('un chemin dont une partie n’est pas un nom de niveau (caractère nul, « \\ ») : jamais une exception, comme avant ; les niveaux au-dessus restent jugés', async () => {
    const NUL = String.fromCharCode(0);
    const item = await app.call('items.create', { projectId, typeKey: 'note', title: 'Compte rendu C' });
    const dir = join(shared, item.id);
    mkdirSync(dir);
    const path = `files/documents/${item.id}`;
    // Dossier ordinaire au-dessus : aucun refus, aucune exception (la marche s'arrête avant cette partie, comme le relevé d'avant).
    for (const bad of [`a${NUL}b`, 'a\\b']) {
      expect(thrown(() => copyLink(`${path}/${bad}/x`)), JSON.stringify(bad)).toBeNull();
      expect(copyLink(`${path}/${bad}/x`), JSON.stringify(bad)).toBeNull();
      expect(copyLink(`${path}/${bad}`), JSON.stringify(bad)).toBeNull();
    }
    // Dossier du document joué comme un disque monté sans lettre : il reste refusé (et noté), la partie fautive n'y change rien.
    const inside = (p: string) => p === dir || p.startsWith(`${dir}${sep}`);
    const realpath = COPY_PLACE.realpath;
    COPY_PLACE.realpath = (p) => {
      if (inside(p)) throw new Error('EINVAL : chemin réel illisible');
      return realpath(p);
    };
    COPY_PLACE.lstat = (p) => {
      const st = lstatSync(p, { bigint: true });
      return inside(p) ? (Object.assign(Object.create(Object.getPrototypeOf(st) as object) as typeof st, st, { dev: st.dev + 1000n }) as typeof st) : st;
    };
    try {
      for (const bad of [`a${NUL}b`, 'a\\b']) expect(copyLink(`${path}/${bad}/x`), JSON.stringify(bad)).toBe(dir);
      expect((await app.call('workspace.mounts')).refused.map((r) => r.path)).toEqual([path]);
    } finally {
      COPY_PLACE.realpath = realpath;
      delete COPY_PLACE.lstat;
    }
  });

  it('un dossier ordinaire : aucun refus ; un niveau absent : aucun refus (rien n’est créé par la marche)', async () => {
    const item = await app.call('items.create', { projectId, typeKey: 'note', title: 'Compte rendu B' });
    const path = `files/documents/${item.id}`;
    expect(copyLink(`${path}/versions`)).toBeNull();
    expect(existsSync(join(shared, item.id))).toBe(false);
    mkdirSync(join(shared, item.id));
    expect(copyLink(`${path}/versions`)).toBeNull();
    expect(existsSync(join(shared, item.id, 'versions'))).toBe(false);
  });
});
