/**
 * `rmWithRetry` (sync/station.ts ; constat B2 de l'audit des retraits du 2026-10-16) : retrait des préparations et de la
 * copie mise de côté du réalignement à la reprise de ses reliquats ; sa variante asynchrone `rmWithRetryAsync` retire les
 * dossiers propres au poste et les contenus non désignés du magasin (`pruneUndesignatedContents`, chantier
 * retraits-async).
 *
 * Défaut établi sur Windows réel (recette du 2026-10-15, export XLSB) : dans le processus principal d'Electron et dans le
 * point (binaire d'Electron, `ELECTRON_RUN_AS_NODE=1`), `rmSync` — récursif ou non — refuse en EPERM un fichier à
 * l'attribut lecture seule (contenus en 0o400, versions en 0o444). `rmWithRetry` prenait ce refus pour un verrou passager
 * (`LOCKED`) : 8 essais, environ 1,4 s de thread bloqué (`Atomics.wait`), puis l'erreur. `node` ne montre pas ce défaut :
 * ces essais l'imitent à la frontière du système de fichiers (`vi.mock('node:fs')`, aucun NTFS sous Linux) :
 * - `fault.libcxx` : `rmSync` refuse en EPERM toute cible qui contient un élément sans droit d'écriture ; chaque refus
 *   est relevé (`fault.refused`) ;
 * - `fault.lock` : vrai verrou (antivirus, indexation) sur un chemin, aux primitives de l'effacement (`unlinkSync`,
 *   `rmdirSync`) comme à `rmSync` : `count` refus de code `code`, puis le passage.
 * Essais sans imitation (vrais fichiers, à rejouer sous Windows avec le Node d'Electron) :
 * `tests/unit/station-rm-lecture-seule-reel.test.ts`.
 *
 * Variante asynchrone `rmWithRetryAsync` (relecture ro-sync-station : appelants asynchrones, réalignement et
 * restauration sans données propres au poste) : mêmes reprises, même trace, et le fil n'est pas gelé — une minuterie
 * tourne pendant les attentes (au moins un battement par attente ; la variante synchrone n'en laisse passer aucun).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const fault = vi.hoisted(() => ({
  libcxx: false,
  refused: [] as string[],
  lock: { count: 0, match: /$^/, code: 'EBUSY', hits: 0 },
}));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  /** Élément sans droit d'écriture (attribut lecture seule sous Windows) dans la cible ; liens jamais suivis. */
  const readOnlyIn = (path: string): boolean => {
    let st;
    try {
      st = real.lstatSync(path);
    } catch {
      return false;
    }
    if ((st.mode & 0o200) === 0) return true;
    return st.isDirectory() && real.readdirSync(path).some((name) => readOnlyIn(`${path}/${name}`));
  };
  const locked = (path: string, syscall: string): void => {
    if (fault.lock.count > 0 && fault.lock.match.test(path)) {
      fault.lock.count -= 1;
      fault.lock.hits += 1;
      throw Object.assign(new Error(`${fault.lock.code}: resource busy or locked, ${syscall} '${path}'`), { code: fault.lock.code, syscall, path });
    }
  };
  const rmSync: typeof real.rmSync = (path, options) => {
    const text = String(path);
    locked(text, 'rm');
    if (fault.libcxx && readOnlyIn(text)) {
      fault.refused.push(text);
      throw Object.assign(new Error(`EPERM, Permission denied: ${text}`), { code: 'EPERM', syscall: 'rm', path: text });
    }
    return real.rmSync(path, options);
  };
  const unlinkSync: typeof real.unlinkSync = (path) => {
    locked(String(path), 'unlink');
    return real.unlinkSync(path);
  };
  const rmdirSync: typeof real.rmdirSync = (path, options) => {
    locked(String(path), 'rmdir');
    return real.rmdirSync(path, options);
  };
  return { ...real, default: { ...real, rmSync, unlinkSync, rmdirSync }, rmSync, unlinkSync, rmdirSync };
});

const { pruneUndesignatedContents, rmWithRetry, rmWithRetryAsync } = await import('../../src/backend/modules/sync/station');
const { removeTreeSync } = await import('../../src/backend/util/files');

/** Essais de `rmWithRetry` (revue LK5-3 : reprises visibles et testées) ; attentes de 50 ms × n entre deux essais. */
const ATTEMPTS = 8;
const roots: string[] = [];
const root = () => {
  const d = mkdtempSync(join(tmpdir(), 'pos-station-rm-'));
  roots.push(d);
  return d;
};
afterEach(() => {
  Object.assign(fault, { libcxx: false, refused: [] });
  Object.assign(fault.lock, { count: 0, match: /$^/, code: 'EBUSY', hits: 0 });
  vi.restoreAllMocks();
  for (const d of roots.splice(0)) removeTreeSync(d);
});

/** Copie d'espace fictive comme celles que retire le réalignement : contenus 0o400, version 0o444, base inscriptible. */
function espace(dir: string): void {
  mkdirSync(join(dir, 'files', '.contents'), { recursive: true, mode: 0o700 });
  writeFileSync(join(dir, 'files', '.contents', 'a'.repeat(64)), 'contenu', { mode: 0o400 });
  mkdirSync(join(dir, 'files', 'documents', 'v1'), { recursive: true });
  writeFileSync(join(dir, 'files', 'documents', 'v1', 'note.docx'), 'version');
  chmodSync(join(dir, 'files', 'documents', 'v1', 'note.docx'), 0o444);
  writeFileSync(join(dir, 'project.db'), 'base');
}

const timed = (task: () => void): number => {
  const t0 = performance.now();
  task();
  return performance.now() - t0;
};

describe('rmWithRetry — fichiers en lecture seule (rmSync du processus principal sous Windows imité)', () => {
  it('copie d’espace avec contenus 0o400 et version 0o444 : retirée au premier essai, sans attente ni rmSync', () => {
    const dir = join(root(), '.Espace.realign-ancien');
    espace(dir);
    fault.libcxx = true;
    const ms = timed(() => rmWithRetry(dir));
    expect(existsSync(dir)).toBe(false);
    expect(fault.refused).toEqual([]);
    // Avant la correction : 8 refus EPERM, ~1,4 s de thread bloqué, puis l'erreur. Borne large (machines lentes).
    expect(ms).toBeLessThan(500);
  });

  it('contenu non désigné seul en 0o400 (magasin d’une copie restaurée) : retiré par `pruneUndesignatedContents`', async () => {
    const dir = join(root(), 'espace');
    const contents = join(dir, 'files', '.contents');
    mkdirSync(contents, { recursive: true, mode: 0o700 });
    const kept = 'b'.repeat(64);
    const orphan = 'c'.repeat(64);
    writeFileSync(join(contents, kept), 'gardé', { mode: 0o400 });
    writeFileSync(join(contents, orphan), 'orphelin', { mode: 0o400 });
    mkdirSync(join(contents, 'pas-une-empreinte'), { mode: 0o700 });
    writeFileSync(join(contents, 'pas-une-empreinte', 'x'), 'x', { mode: 0o400 });
    fault.libcxx = true;
    expect(await pruneUndesignatedContents(dir, new Set([kept]))).toBe(2);
    expect(existsSync(join(contents, kept))).toBe(true);
    expect(existsSync(join(contents, orphan))).toBe(false);
    expect(existsSync(join(contents, 'pas-une-empreinte'))).toBe(false);
    expect(fault.refused).toEqual([]);
  });

  it('lien vers un dossier extérieur : retiré lui-même, jamais suivi (fichier extérieur en 0o400 intact)', () => {
    const r = root();
    const outside = join(r, 'dehors');
    mkdirSync(outside);
    writeFileSync(join(outside, 'temoin.txt'), 'témoin', { mode: 0o400 });
    const dir = join(r, '.Espace.preparation-pos');
    espace(dir);
    symlinkSync(outside, join(dir, 'files', 'lien'), process.platform === 'win32' ? 'junction' : 'dir');
    fault.libcxx = true;
    rmWithRetry(dir);
    expect(existsSync(dir)).toBe(false);
    expect(readFileSync(join(outside, 'temoin.txt'), 'utf8')).toBe('témoin');
  });

  it('chemin absent : rien, aucune erreur', () => {
    expect(() => rmWithRetry(join(root(), 'absent', 'rien'))).not.toThrow();
  });
});

describe('rmWithRetry — vrais verrous : reprises gardées (LK5-3, Q6)', () => {
  it('verrou passager (EBUSY ×3 sur le dossier) : repris puis retiré, avec des contenus en lecture seule', () => {
    const dir = join(root(), 'verrou-passager');
    espace(dir);
    fault.libcxx = true;
    Object.assign(fault.lock, { count: 3, match: /verrou-passager$/ });
    rmWithRetry(dir);
    expect(existsSync(dir)).toBe(false);
    expect(fault.lock).toMatchObject({ count: 0, hits: 3 });
  });

  it('verrou persistant (EBUSY) : erreur d’origine rendue après 8 essais, consignée au journal ; attente mesurée', () => {
    const dir = join(root(), 'verrou-persistant');
    espace(dir);
    Object.assign(fault.lock, { count: 1000, match: /verrou-persistant$/ });
    const journal = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let error: unknown;
    const ms = timed(() => {
      try {
        rmWithRetry(dir);
      } catch (e) {
        error = e;
      }
    });
    expect(error).toMatchObject({ code: 'EBUSY', path: dir });
    expect(fault.lock.hits).toBe(ATTEMPTS);
    // 50 × (1 + … + 7) = 1400 ms d'attente : le prix des reprises testées, appelants synchrones.
    expect(ms).toBeGreaterThanOrEqual(1300);
    console.log(`MESURE-GEL rmWithRetry, verrou persistant : ${Math.round(ms)} ms pour ${ATTEMPTS} essais`);
    expect(journal).toHaveBeenCalledTimes(1);
    expect(String(journal.mock.calls[0]![0])).toMatch(/^\[sync\] Retrait impossible après 8 essais \(EBUSY\) : .*verrou-persistant.* reste sur le disque/);
    // Ce qui précède l'élément verrouillé est déjà retiré (`removeTreeSync`) : seul le dossier verrouillé demeure.
    expect(existsSync(join(dir, 'files'))).toBe(false);
    expect(existsSync(dir)).toBe(true);
  });

  it('refus qui n’est pas un verrou (EIO) : rendu au premier essai, sans attente', () => {
    const dir = join(root(), 'refus-eio');
    espace(dir);
    Object.assign(fault.lock, { count: 1000, match: /refus-eio$/, code: 'EIO' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let error: unknown;
    const ms = timed(() => {
      try {
        rmWithRetry(dir);
      } catch (e) {
        error = e;
      }
    });
    expect(error).toMatchObject({ code: 'EIO' });
    expect(fault.lock.hits).toBe(1);
    expect(ms).toBeLessThan(500);
  });
});

/**
 * Battements d'une minuterie de 5 ms pendant `task` : nombre de battements avant la fin de `task` et plus long écart
 * entre deux battements (blocage du fil). Une attente synchrone (`Atomics.wait`) n'en laisse passer aucun.
 */
async function heartbeat(task: () => Promise<void>): Promise<{ ms: number; ticks: number; gap: number; error: unknown }> {
  let ticks = 0;
  let last = performance.now();
  let gap = 0;
  const beat = setInterval(() => {
    const now = performance.now();
    gap = Math.max(gap, now - last);
    last = now;
    ticks += 1;
  }, 5);
  const t0 = performance.now();
  let error: unknown;
  try {
    await task();
  } catch (e) {
    error = e;
  }
  const ms = performance.now() - t0;
  const seen = ticks;
  clearInterval(beat);
  gap = Math.max(gap, performance.now() - last);
  return { ms, ticks: seen, gap, error };
}

describe('rmWithRetryAsync — mêmes reprises, fil jamais gelé (relecture ro-sync-station)', () => {
  it('copie d’espace avec contenus 0o400 et version 0o444 : retirée au premier essai, sans rmSync', async () => {
    const dir = join(root(), '.Espace.realign-ancien');
    espace(dir);
    fault.libcxx = true;
    await rmWithRetryAsync(dir);
    expect(existsSync(dir)).toBe(false);
    expect(fault.refused).toEqual([]);
  });

  it('verrou passager (EBUSY ×3 sur le dossier) : repris puis retiré (LK5-3, Q6)', async () => {
    const dir = join(root(), 'verrou-passager');
    espace(dir);
    Object.assign(fault.lock, { count: 3, match: /verrou-passager$/ });
    const r = await heartbeat(() => rmWithRetryAsync(dir));
    expect(r.error).toBeUndefined();
    expect(existsSync(dir)).toBe(false);
    expect(fault.lock).toMatchObject({ count: 0, hits: 3 });
    // Trois attentes (50, 100, 150 ms) : au moins un battement pendant chacune.
    expect(r.ticks).toBeGreaterThanOrEqual(3);
  });

  it('verrou persistant (EBUSY) : erreur d’origine après 8 essais, même trace ; une minuterie tourne pendant les attentes', async () => {
    const dir = join(root(), 'verrou-persistant');
    espace(dir);
    Object.assign(fault.lock, { count: 1000, match: /verrou-persistant$/ });
    const journal = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await heartbeat(() => rmWithRetryAsync(dir));
    console.log(`MESURE-GEL rmWithRetryAsync, verrou persistant : ${Math.round(r.ms)} ms d’attente, ${r.ticks} battements, plus long blocage du fil ${Math.round(r.gap)} ms`);
    expect(r.error).toMatchObject({ code: 'EBUSY', path: dir });
    expect(fault.lock.hits).toBe(ATTEMPTS);
    // Reprises gardées : 50 × (1 + … + 7) = 1400 ms d'attente, comme la variante synchrone.
    expect(r.ms).toBeGreaterThanOrEqual(1300);
    // Fil libre : au moins un battement par attente (7 attentes) ; la variante synchrone n'en laisse passer aucun.
    expect(r.ticks).toBeGreaterThanOrEqual(ATTEMPTS - 1);
    expect(journal).toHaveBeenCalledTimes(1);
    expect(String(journal.mock.calls[0]![0])).toMatch(/^\[sync\] Retrait impossible après 8 essais \(EBUSY\) : .*verrou-persistant.* reste sur le disque/);
    expect(existsSync(join(dir, 'files'))).toBe(false);
    expect(existsSync(dir)).toBe(true);
  });

  it('refus qui n’est pas un verrou (EIO) : rendu au premier essai, sans attente', async () => {
    const dir = join(root(), 'refus-eio');
    espace(dir);
    Object.assign(fault.lock, { count: 1000, match: /refus-eio$/, code: 'EIO' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await heartbeat(() => rmWithRetryAsync(dir));
    expect(r.error).toMatchObject({ code: 'EIO' });
    expect(fault.lock.hits).toBe(1);
    expect(r.ms).toBeLessThan(500);
  });

  it('témoin de la mesure : la variante synchrone ne laisse passer aucun battement (réservée aux appelants synchrones)', async () => {
    const dir = join(root(), 'verrou-synchrone');
    espace(dir);
    Object.assign(fault.lock, { count: 1000, match: /verrou-synchrone$/ });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await heartbeat(async () => rmWithRetry(dir));
    expect(r.error).toMatchObject({ code: 'EBUSY' });
    expect(r.ticks).toBe(0);
  });
});
