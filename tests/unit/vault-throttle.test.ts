/**
 * Temporisation progressive anti-force-brute du déverrouillage du coffre applicatif (CH-95, constat
 * CH-90-C-6, option actée par la coordination) : chaque échec de vérification d'un mot de passe impose
 * une fenêtre d'attente croissante — 0,5 s, 1 s, 2 s, 4 s, 8 s, 16 s puis 30 s plafond — appliquée
 * AVANT la tentative suivante. Pendant la fenêtre, la tentative est refusée sans dérivation
 * (`VALIDATION` + `details.retryAfterMs`, message annonçant l'attente restante sans révéler le nombre
 * d'échecs) : mot de passe juste ou faux rendent la même erreur — aucun oracle.
 *
 * État en mémoire de session seulement, indexé par chemin de coffre : remis à zéro au succès, jamais
 * par `lock()` ni par `forget` puis redéclaration ; il disparaît au redémarrage — la vraie défense
 * reste scrypt et un mot de passe robuste (attaque réelle hors-ligne, documentée).
 */
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { AppVaultSecretStore, VaultManager, normalizeThrottlePath } from '../../src/backend/app/vault';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function dir(): string {
  const d = mkdtempSync(join(tmpdir(), 'pos-vault-throttle-'));
  dirs.push(d);
  return d;
}

const PW = 'mot-de-passe-du-coffre';
const authError = /Mot de passe incorrect ou fichier modifié|endommagé/i;
const waitError = /patientez/i;

/** Erreur levée par `fn`, ou `undefined`. */
function grab(fn: () => unknown): unknown {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return undefined;
}

/** `details.retryAfterMs` d'une erreur PosError, `-1` si absent. */
function retryAfterMs(e: unknown): number {
  const d = PosError.is(e) ? (e.details as { retryAfterMs?: unknown } | undefined)?.retryAfterMs : undefined;
  return typeof d === 'number' ? d : -1;
}

/** Coffre créé puis verrouillé à `path`, sur l'horloge manuelle `t`. */
function vaultAt(path: string, t: { now: number }): AppVaultSecretStore {
  const s = new AppVaultSecretStore(path, { now: () => t.now });
  s.create(PW);
  s.lock();
  return s;
}

describe('temporisation du déverrouillage (CH-95)', () => {
  it('dérivation plus longue que la fenêtre (scrypt N = 2^17 sous Electron, décision 4C) : fenêtre comptée depuis l’échec', () => {
    const t = { now: 0 };
    const store = vaultAt(join(dir(), 'coffre.posvault'), t);
    // L'horloge avance pendant la dérivation : 0 au début de la tentative, 1 500 ms à l'échec.
    const clock = [0, 1_500];
    const timed = new AppVaultSecretStore(store.file, { now: () => clock.shift() ?? t.now });
    expect(() => timed.unlock('mauvais-mot-de-passe')).toThrow(authError);
    // Tentative 100 ms après l'échec : encore dans la fenêtre de 500 ms, refusée sans dérivation.
    t.now = 1_600;
    const e = grab(() => timed.unlock(PW));
    expect((e as Error).message).toMatch(waitError);
    expect(retryAfterMs(e)).toBe(400);
    t.now = 2_000;
    timed.unlock(PW);
    expect(timed.locked).toBe(false);
  });

  it('rafale rapide : la première tentative est vérifiée, les suivantes refusées sans dérivation', () => {
    const t = { now: 1_000_000 };
    const store = vaultAt(join(dir(), 'coffre.posvault'), t);
    // 1re tentative : vérifiée (scrypt + GCM), erreur normalisée — et enregistrée.
    expect(() => store.unlock('mauvais-mot-de-passe')).toThrow(authError);
    // Rafale : chaque nouvelle tentative dans la fenêtre rend l'erreur d'attente, pas l'erreur de mot de
    // passe — aucune dérivation n'a lieu, juste ou faux indiscernables (pas d'oracle).
    for (const guess of ['mauvais-mot-de-passe', PW, 'autre-mauvais']) {
      const e = grab(() => store.unlock(guess));
      expect(PosError.is(e) && e.code === 'VALIDATION').toBe(true);
      expect((e as Error).message).toMatch(waitError);
      expect((e as Error).message).not.toMatch(authError);
      expect(retryAfterMs(e)).toBe(500);
    }
    // Fenêtre passée : la tentative est à nouveau vérifiée (et échoue — erreur de mot de passe).
    t.now += 500;
    expect(() => store.unlock('mauvais-mot-de-passe')).toThrow(authError);
  });

  it('progression bornée : 0,5 s, 1 s, 2 s, 4 s, 8 s, 16 s puis plafond 30 s', () => {
    const t = { now: 0 };
    const store = vaultAt(join(dir(), 'coffre.posvault'), t);
    for (const delay of [500, 1000, 2000, 4000, 8000, 16_000, 30_000, 30_000, 30_000]) {
      // Fenêtre passée : tentative vérifiée, échec → la fenêtre `delay` s'ouvre.
      expect(() => store.unlock('mauvais-mot-de-passe')).toThrow(authError);
      // Pendant la fenêtre : refus avec l'attente restante exacte ; jamais le nombre d'échecs.
      const e = grab(() => store.unlock('mauvais-mot-de-passe'));
      expect((e as Error).message).toMatch(waitError);
      expect((e as Error).message).not.toMatch(/\d+ (échec|tentative)s?/);
      expect(retryAfterMs(e)).toBe(delay);
      // Une seconde avant l'échéance : toujours refusé.
      t.now += delay - 1000;
      const late = grab(() => store.unlock('mauvais-mot-de-passe'));
      expect(retryAfterMs(late)).toBe(1000);
      t.now += 1000; // échéance atteinte : la prochaine tentative est vérifiée.
    }
  });

  it('succès : le compteur est remis à zéro, la fenêtre de base revient', () => {
    const t = { now: 0 };
    const store = vaultAt(join(dir(), 'coffre.posvault'), t);
    expect(() => store.unlock('mauvais')).toThrow(authError); // → 500
    t.now += 500;
    expect(() => store.unlock('mauvais')).toThrow(authError); // → 1000
    t.now += 1000;
    store.unlock(PW); // succès : état purgé.
    store.lock();
    expect(() => store.unlock('mauvais')).toThrow(authError); // → 500 à nouveau, pas 2000.
    expect(retryAfterMs(grab(() => store.unlock('mauvais')))).toBe(500);
  });

  it('verrouiller n’offre pas d’échappatoire : la progression continue après lock()', () => {
    const t = { now: 0 };
    const store = vaultAt(join(dir(), 'coffre.posvault'), t);
    expect(() => store.unlock('mauvais')).toThrow(authError); // → 500
    t.now += 500;
    store.lock(); // déjà verrouillé : appel sans effet — et il ne purge rien.
    expect(() => store.unlock('mauvais')).toThrow(authError); // → 1000
    expect(retryAfterMs(grab(() => store.unlock('mauvais')))).toBe(1000);
  });

  it('échecs enregistrés en session : une nouvelle instance du même fichier est retardée d’emblée', () => {
    const t = { now: 0 };
    const file = join(dir(), 'coffre.posvault');
    const a = vaultAt(file, t);
    expect(() => a.unlock('mauvais')).toThrow(authError); // → 500 enregistré pour ce fichier.
    // Nouvelle instance (oubli puis redéclaration, relance du gestionnaire) : le délai enregistré en
    // session s'applique avant la TOUTE première tentative — même au bon mot de passe.
    const b = new AppVaultSecretStore(file, { now: () => t.now });
    const e = grab(() => b.unlock(PW));
    expect((e as Error).message).toMatch(waitError);
    expect(retryAfterMs(e)).toBe(500);
    t.now += 500;
    b.unlock(PW); // fenêtre passée : vérifié, succès.
    expect(b.locked).toBe(false);
  });

  it('create n’est pas concerné : ni retardée par les échecs du fichier, ni comptée', () => {
    const t = { now: 0 };
    const d = dir();
    const file = join(d, 'coffre.posvault');
    const a = vaultAt(file, t);
    expect(() => a.unlock('mauvais')).toThrow(authError); // fenêtre ouverte sur `file`.
    // `create` sur le même fichier : refus CONFLICT comme toujours, jamais l'erreur d'attente.
    expect(() => new AppVaultSecretStore(file, { now: () => t.now }).create(PW)).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    // `create` sur un autre fichier : les échecs enregistrés ici ne retardent rien (état par chemin).
    const other = join(d, 'autre.posvault');
    const b = new AppVaultSecretStore(other, { now: () => t.now });
    b.create(PW);
    expect(b.locked).toBe(false);
  });

  it('VaultManager : unlock temporisé via l’horloge injectée ; lock/forget/declare ne purgent pas l’état', () => {
    const t = { now: 2_000_000 };
    const mgr = new VaultManager({ settingsDir: dir(), osStore: new MemorySecretStore(false), clock: () => new Date(t.now) });
    mgr.create({ password: PW });
    mgr.lock();
    // Échec : VALIDATION normalisée, puis fenêtre d'attente informative.
    expect(() => mgr.unlock({ password: 'mauvais' })).toThrow(authError);
    const e = grab(() => mgr.unlock({ password: 'mauvais' }));
    expect(PosError.is(e) && e.code === 'VALIDATION').toBe(true);
    expect((e as Error).message).toMatch(waitError);
    expect(retryAfterMs(e)).toBe(500);
    // Fenêtre passée, `lock()` entre-temps : la tentative est vérifiée → échec n°2 → fenêtre 1 s.
    mgr.lock();
    t.now += 500;
    expect(() => mgr.unlock({ password: 'mauvais' })).toThrow(authError);
    expect(retryAfterMs(grab(() => mgr.unlock({ password: 'mauvais' })))).toBe(1000);
    // forget + declare du même fichier : l'état de session survit — échec n°3 → fenêtre 2 s.
    const path = mgr.status().vaultPath!;
    t.now += 1000;
    mgr.forget();
    mgr.declare({ path });
    expect(mgr.status().status).toBe('app-vault-locked');
    expect(() => mgr.unlock({ password: 'mauvais' })).toThrow(authError);
    expect(retryAfterMs(grab(() => mgr.unlock({ password: 'mauvais' })))).toBe(2000);
    // Et le bon mot de passe passe une fois la fenêtre échue.
    t.now += 2000;
    mgr.unlock({ password: PW });
    expect(mgr.status().status).toBe('app-vault-unlocked');
  });
});

describe('temporisation : le même coffre sous un autre libellé garde son compteur (revue du 2026-10-14 zone 1 m-1)', () => {
  it.skipIf(process.platform === 'win32')('alias par lien symbolique : la fenêtre ouverte sur le chemin réel s’applique à l’alias', () => {
    const t = { now: 0 };
    const d = dir();
    const real = join(d, 'coffre.posvault');
    const store = vaultAt(real, t);
    expect(() => store.unlock('mauvais-mot-de-passe')).toThrow(authError); // fenêtre de 500 ms ouverte
    const alias = join(d, 'alias.posvault');
    symlinkSync(real, alias);
    const viaAlias = new AppVaultSecretStore(alias, { now: () => t.now });
    const e = grab(() => viaAlias.unlock(PW));
    expect((e as Error).message).toMatch(waitError);
    expect(retryAfterMs(e)).toBe(500);
  });

  it('Windows : préfixe `\\\\?\\` retiré et casse repliée ; POSIX : libellé inchangé (casse significative)', () => {
    expect(normalizeThrottlePath('\\\\?\\C:\\Users\\Essai\\S.posvault', 'win32')).toBe('c:\\users\\essai\\s.posvault');
    expect(normalizeThrottlePath('C:\\Users\\Essai\\S.posvault', 'win32')).toBe(normalizeThrottlePath('c:\\users\\ESSAI\\s.POSVAULT', 'win32'));
    expect(normalizeThrottlePath('/home/essai/S.posvault', 'linux')).toBe('/home/essai/S.posvault');
  });
});
