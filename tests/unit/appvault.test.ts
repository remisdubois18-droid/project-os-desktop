/**
 * Coffre applicatif du poste (CH-87, SEC-01, décision propriétaire) : fichier `.posvault` — enveloppe
 * POSENC (`docs/formats/POSENC.md`, genre `vault`) dont le contenu chiffré est le JSON des secrets.
 * États : absent, verrouillé, déverrouillé. Le mot de passe ne vit qu'en mémoire ; un mot de passe faux,
 * une falsification ou une troncature rendent la même erreur normalisée, sans oracle.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, truncateSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isVaultLockedError, MemorySecretStore } from '../../src/backend/app/secrets';
import { AppVaultSecretStore, VaultManager } from '../../src/backend/app/vault';
import { encryptPayload, PosencReader } from '../../src/backend/modules/backup/crypto';
import type { AclStatus } from '../../src/backend/util/acl';

/**
 * Durcissement NTFS simulé (`hardenFile`) : quand `harden` est posé, il remplace le vrai (sans effet hors Windows) — de
 * quoi éprouver sous Linux le câblage du re-durcissement d'un coffre hors des réglages, pas le comportement de Windows.
 */
const aclSim = vi.hoisted(() => ({ harden: null as null | ((path: string) => AclStatus) }));
vi.mock('../../src/backend/util/acl', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/backend/util/acl')>();
  return { ...actual, hardenFile: (path: string) => (aclSim.harden ? aclSim.harden(path) : actual.hardenFile(path)) };
});

const dirs: string[] = [];
afterEach(() => {
  aclSim.harden = null;
  vi.restoreAllMocks();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function dir(): string {
  const d = mkdtempSync(join(tmpdir(), 'pos-appvault-'));
  dirs.push(d);
  return d;
}

const PW = 'mot-de-passe-du-coffre';
const lockError = /coffre.*verrouill|verrouillé/i;
const authError = /Mot de passe incorrect ou fichier modifié|endommagé|n’est pas un fichier Project OS/i;

describe('coffre applicatif du poste (.posvault)', () => {
  it('états absent → déverrouillé → verrouillé : aller-retour complet, aucune valeur en clair sur disque', () => {
    const file = join(dir(), 'secrets.posvault');
    const store = new AppVaultSecretStore(file);
    expect(store.exists()).toBe(false);
    expect(store.available()).toBe(false);
    store.create(PW);
    expect(store.exists()).toBe(true);
    expect(store.available()).toBe(true);
    store.set('providers/openai', 'sk-valeur-secrete');
    store.set('connectors/agenda-equipe', 'mot de passe é');
    expect(store.get('providers/openai')).toBe('sk-valeur-secrete');
    expect(store.keys()).toEqual(['connectors/agenda-equipe', 'providers/openai']);
    expect(store.keys('providers/')).toEqual(['providers/openai']);
    // Le fichier ne contient ni la valeur ni le mot de passe en clair.
    const raw = readFileSync(file);
    expect(raw.toString('utf8')).not.toContain('sk-valeur-secrete');
    expect(raw.toString('utf8')).not.toContain('mot de passe é');
    expect(raw.toString('utf8')).toContain('project-os/encrypted');
    // Persistance : une nouvelle instance est verrouillée, puis lit après déverrouillage.
    const again = new AppVaultSecretStore(file);
    expect(again.available()).toBe(true);
    expect(() => again.get('providers/openai')).toThrow(lockError);
    again.unlock(PW);
    expect(again.get('providers/openai')).toBe('sk-valeur-secrete');
    expect(again.delete('providers/openai')).toBe(true);
    expect(again.get('providers/openai')).toBeNull();
    // Verrouillage : le mot de passe n'est plus en mémoire, les opérations rendent l'erreur dédiée.
    again.lock();
    expect(() => again.get('providers/openai')).toThrow(lockError);
    expect(() => again.keys()).toThrow(lockError);
  });

  it('mot de passe faux : même erreur normalisée qu’une falsification, jamais d’oracle', () => {
    const d = dir();
    const file = join(d, 'secrets.posvault');
    const store = new AppVaultSecretStore(file);
    store.create(PW);
    store.set('providers/openai', 'sk');
    const locked = new AppVaultSecretStore(file);
    let wrong: unknown;
    try {
      locked.unlock('autre-mot-de-passe');
    } catch (e) {
      wrong = e;
    }
    expect(wrong).toBeInstanceOf(Error);
    expect((wrong as Error).message).toMatch(authError);
    // Falsification du corps : exactement le même message (indiscernable d'un mot de passe faux).
    // Copie sous un autre nom : la temporisation CH-95 est par chemin — hors de sa fenêtre, la lecture
    // est vérifiée normalement et rend l'erreur d'authentification.
    const raw = readFileSync(file);
    raw[raw.length - 20] = raw[raw.length - 20]! ^ 0xff;
    const tamperedPath = join(d, 'falsifie.posvault');
    writeFileSync(tamperedPath, raw);
    const tampered = new AppVaultSecretStore(tamperedPath);
    let tamperedError: unknown;
    try {
      tampered.unlock(PW);
    } catch (e) {
      tamperedError = e;
    }
    expect((tamperedError as Error).message).toBe((wrong as Error).message);
  });

  it('falsification, troncature, format inconnu, autre genre POSENC : toujours refusé en VALIDATION', () => {
    const d = dir();
    const file = join(d, 'secrets.posvault');
    const store = new AppVaultSecretStore(file);
    store.create(PW);
    store.set('providers/openai', 'sk');
    // Troncature.
    const trunc = join(d, 'tronque.posvault');
    writeFileSync(trunc, readFileSync(file));
    truncateSync(trunc, 40);
    expect(() => new AppVaultSecretStore(trunc).unlock(PW)).toThrow(authError);
    // Contenu quelconque.
    const garbage = join(d, 'rien.txt');
    writeFileSync(garbage, 'ceci n’est pas un coffre');
    expect(() => new AppVaultSecretStore(garbage).unlock(PW)).toThrow(authError);
    // Fichier POSENC d'un autre genre (sauvegarde/export), jamais accepté comme coffre.
    const other = join(d, 'export.posenc');
    writeFileSync(other, encryptPayload('export', PW, Buffer.from('données')));
    expect(() => new AppVaultSecretStore(other).unlock(PW)).toThrow(/pas un coffre|genre/i);
  });

  it('opérations verrouillées : erreur dédiée `vaultLocked`, jamais de lecture ni d’écriture', () => {
    const file = join(dir(), 'secrets.posvault');
    const store = new AppVaultSecretStore(file);
    store.create(PW);
    store.set('providers/openai', 'sk');
    const locked = new AppVaultSecretStore(file);
    for (const act of [() => locked.get('providers/openai'), () => locked.set('providers/x', 'y'), () => locked.delete('providers/openai'), () => locked.keys()]) {
      let thrown: unknown;
      try {
        act();
      } catch (e) {
        thrown = e;
      }
      expect(isVaultLockedError(thrown), `opération ${act}`).toBe(true);
    }
  });

  it('création sur un fichier existant : refus CONFLICT, jamais écrasé', () => {
    const d = dir();
    const file = join(d, 'secrets.posvault');
    new AppVaultSecretStore(file).create(PW);
    const before = readFileSync(file);
    expect(() => new AppVaultSecretStore(file).create(PW)).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(file)).toEqual(before);
    // Un fichier quelconque n'est pas écrasé non plus.
    const other = join(d, 'deja-la.txt');
    writeFileSync(other, 'précieux');
    expect(() => new AppVaultSecretStore(other).create(PW)).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(other, 'utf8')).toBe('précieux');
  });

  it('clés de secrets contrôlées comme le coffre du système', () => {
    const file = join(dir(), 'secrets.posvault');
    const store = new AppVaultSecretStore(file);
    store.create(PW);
    for (const bad of ['sans-module', '../providers/x', 'Providers/x', 'providers/', 'providers/a b']) {
      expect(() => store.set(bad, 'x')).toThrow(/Clé de secret invalide/);
    }
  });

  it('contenu JSON du coffre non conforme : refus, jamais lu comme vide', () => {
    const d = dir();
    // Un coffre chiffré valable au sens POSENC mais dont le contenu n'est pas le format v1 attendu.
    const wrong = (content: unknown) => {
      const f = join(d, `c${Math.random().toString(36).slice(2)}.posvault`);
      writeFileSync(f, encryptPayload('vault', PW, Buffer.from(JSON.stringify(content))));
      return f;
    };
    for (const content of [{ version: 2, secrets: {} }, { secrets: {} }, { version: 1, secrets: ['a'] }, 'texte', 12]) {
      expect(() => new AppVaultSecretStore(wrong(content)).unlock(PW)).toThrow(/illisible|inconnu|endommagé|conforme/i);
    }
  });

  it('fichier du coffre déclaré disparu : erreur explicite, jamais vide', () => {
    const file = join(dir(), 'secrets.posvault');
    const store = new AppVaultSecretStore(file);
    store.create(PW);
    rmSync(file);
    expect(() => store.get('providers/openai')).toThrow(/introuvable|illisible/i);
    expect(store.exists()).toBe(false);
    expect(store.available()).toBe(false);
  });

  it('réécriture atomique : aucun temporaire ne reste après une modification', () => {
    const d = dir();
    const file = join(d, 'secrets.posvault');
    const store = new AppVaultSecretStore(file);
    store.create(PW);
    store.set('providers/openai', 'sk');
    store.set('providers/mistral', 'sk2');
    const leftovers = readdirSync(d).filter((n) => n.includes('.tmp'));
    expect(leftovers).toEqual([]);
    expect(store.keys()).toEqual(['providers/mistral', 'providers/openai']);
  });
});

describe('coffre déclaré hors du dossier des réglages : re-durci après chaque écriture (SEC-D-5, relecture croisée du 2026-10-16)', () => {
  // L'écriture durable remplace le fichier par un temporaire né dans le dossier du coffre (droits de ce dossier) : l'ACL
  // posée au démarrage (`hardenStationStorage`) était perdue dès la première écriture de la session. Flux simulé : le
  // vrai `hardenFile` (icacls) est éprouvé par `acl-ntfs.test.ts`, sous Windows réel et sur faux poste.
  const manager = (settingsDir: string) => new VaultManager({ settingsDir, osStore: new MemorySecretStore(false) });

  it('création, secret posé, secret retiré : coffre re-durci après le renommage, à chaque écriture', () => {
    const settingsDir = dir();
    const file = join(dir(), 'poste.posvault');
    const seen: { path: string; bytes: Buffer; leftovers: string[] }[] = [];
    aclSim.harden = (path) => {
      seen.push({ path, bytes: readFileSync(path), leftovers: readdirSync(dirname(path)).filter((n) => n.includes('.tmp')) });
      return { kind: 'applied' };
    };
    const vault = manager(settingsDir);
    vault.create({ path: file, password: PW });
    expect(seen.map((s) => s.path)).toEqual([file]);
    vault.store.set('providers/openai', 'sk');
    expect(seen).toHaveLength(2);
    // Appelé APRÈS le renommage : le fichier durci est celui qui reste, aucun temporaire à côté.
    expect(seen[1]!.bytes.equals(readFileSync(file))).toBe(true);
    expect(seen[1]!.leftovers).toEqual([]);
    expect(vault.store.delete('providers/openai')).toBe(true);
    expect(seen).toHaveLength(3);
    // Lecture : rien n'est écrit, rien n'est re-durci.
    expect(vault.store.get('providers/openai')).toBeNull();
    expect(seen).toHaveLength(3);
    expect(vault.status().storageWarnings).toBeUndefined();
  });

  it('coffre dans le dossier des réglages : couvert par l’héritage du dossier durci, jamais re-durci à part', () => {
    const settingsDir = dir();
    const harden = vi.fn((): AclStatus => ({ kind: 'applied' }));
    aclSim.harden = harden;
    const vault = manager(settingsDir);
    vault.create({ password: PW });
    vault.store.set('providers/openai', 'sk');
    expect(harden).not.toHaveBeenCalled();
  });

  it('re-durcissement en échec : anomalie rendue par vault.status (bannière) et dite une fois sur la console, effacée par un re-durcissement réussi', () => {
    const settingsDir = dir();
    const file = join(dir(), 'poste.posvault');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    aclSim.harden = () => ({ kind: 'failed', reason: 'Accès refusé' });
    const vault = manager(settingsDir);
    vault.create({ path: file, password: PW });
    vault.store.set('providers/openai', 'sk');
    const expected = `Le durcissement des droits NTFS de « ${file} » a échoué : Accès refusé.`;
    expect(vault.status().storageWarnings).toEqual([expected]);
    // Deux écritures, même anomalie : une seule ligne `[securite]`.
    expect(warn.mock.calls.map((c) => String(c[0]))).toEqual([`[securite] ${expected}`]);
    aclSim.harden = () => ({ kind: 'applied' });
    vault.store.set('providers/mistral', 'sk2');
    expect(vault.status().storageWarnings).toBeUndefined();
  });

  it('anomalie déjà dite au démarrage : pas répétée dans la bannière', () => {
    const settingsDir = dir();
    const file = join(dir(), 'poste.posvault');
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    aclSim.harden = () => ({ kind: 'failed', reason: 'Accès refusé' });
    const startup = `Le durcissement des droits NTFS de « ${file} » a échoué : Accès refusé.`;
    const vault = new VaultManager({ settingsDir, osStore: new MemorySecretStore(false), storageWarnings: [startup] });
    vault.create({ path: file, password: PW });
    expect(vault.status().storageWarnings).toEqual([startup]);
  });
});

describe('en-tête hostile acceptée par le format : jamais de dérivation synchrone démesurée (revue du 2026-10-14 zone 1 m-2)', () => {
  it('N = 2^18, r = 8, p = 8 (~7 s de scrypt) : refus immédiat au déverrouillage, fichier intact', () => {
    const file = join(dir(), 'hostile.posvault');
    new AppVaultSecretStore(file).create(PW);
    const bytes = readFileSync(file);
    const end = bytes.indexOf(0x0a);
    const header = JSON.parse(bytes.subarray(0, end).toString('utf8')) as { kdf: { N: number; r: number; p: number } };
    header.kdf = { ...header.kdf, N: 2 ** 18, r: 8, p: 8 };
    const forged = Buffer.concat([Buffer.from(JSON.stringify(header), 'utf8'), bytes.subarray(end)]);
    writeFileSync(file, forged);
    const store = new AppVaultSecretStore(file);
    const started = performance.now();
    expect(() => store.unlock(PW)).toThrow(authError);
    expect(performance.now() - started).toBeLessThan(1_000);
    expect(readFileSync(file).equals(forged)).toBe(true);
  });
});

describe('contenu gardé pendant le déverrouillage (décision 4C, scrypt N = 2^17 : ~1 s par dérivation sous Electron)', () => {
  it('lectures et écritures sans relire le fichier : aucune dérivation de lecture une fois déverrouillé', () => {
    const file = join(dir(), 'secrets.posvault');
    const store = new AppVaultSecretStore(file);
    store.create(PW);
    store.set('sync/jeton', 'valeur-1');
    const opened = vi.spyOn(PosencReader, 'openSync');
    for (let i = 0; i < 5; i++) expect(store.get('sync/jeton')).toBe('valeur-1');
    store.set('sync/jeton', 'valeur-2');
    expect(store.get('sync/jeton')).toBe('valeur-2');
    expect(store.keys('sync/')).toEqual(['sync/jeton']);
    expect(store.delete('sync/jeton')).toBe(true);
    expect(store.get('sync/jeton')).toBeNull();
    expect(opened).not.toHaveBeenCalled();
    // Le fichier reste la référence : une autre instance le relit tel qu'écrit.
    const other = new AppVaultSecretStore(file);
    other.unlock(PW);
    expect(other.keys()).toEqual([]);
  });

  it('fichier réécrit ailleurs (autre instance) : relu, la valeur nouvelle est servie', () => {
    const file = join(dir(), 'secrets.posvault');
    const a = new AppVaultSecretStore(file);
    a.create(PW);
    a.set('essai/k', 'de-a');
    const b = new AppVaultSecretStore(file);
    b.unlock(PW);
    b.set('essai/k', 'de-b');
    const opened = vi.spyOn(PosencReader, 'openSync');
    expect(a.get('essai/k')).toBe('de-b');
    expect(opened).toHaveBeenCalledTimes(1);
    expect(a.get('essai/k')).toBe('de-b');
    expect(opened).toHaveBeenCalledTimes(1);
    // Une écriture de A part du contenu relu : rien de B n'est perdu.
    a.set('essai/autre', 'x');
    const c = new AppVaultSecretStore(file);
    c.unlock(PW);
    expect(c.keys()).toEqual(['essai/autre', 'essai/k']);
  });

  it('écriture refusée (coffre trop grand) : le contenu gardé reste celui du fichier, jamais la valeur refusée', () => {
    const file = join(dir(), 'secrets.posvault');
    const store = new AppVaultSecretStore(file);
    store.create(PW);
    store.set('essai/k', 'v');
    const opened = vi.spyOn(PosencReader, 'openSync');
    expect(() => store.set('essai/k', 'x'.repeat(5 * 1024 * 1024))).toThrow(/taille/);
    expect(store.get('essai/k')).toBe('v');
    expect(store.keys()).toEqual(['essai/k']);
    expect(opened).not.toHaveBeenCalled();
  });

  it('verrouillage : contenu oublié, plus rien n’est servi ; nouveau déverrouillage relit le fichier', () => {
    const file = join(dir(), 'secrets.posvault');
    const store = new AppVaultSecretStore(file);
    store.create(PW);
    store.set('essai/k', 'v');
    store.lock();
    expect(() => store.get('essai/k')).toThrow(lockError);
    const opened = vi.spyOn(PosencReader, 'openSync');
    store.unlock(PW);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(store.get('essai/k')).toBe('v');
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('fichier altéré après la dernière écriture : relu et refusé, jamais servi depuis la mémoire', () => {
    const file = join(dir(), 'secrets.posvault');
    const store = new AppVaultSecretStore(file);
    store.create(PW);
    store.set('essai/k', 'v');
    const bytes = readFileSync(file);
    bytes.writeUInt8(bytes.readUInt8(bytes.length - 1) ^ 1, bytes.length - 1);
    writeFileSync(file, bytes);
    expect(() => store.get('essai/k')).toThrow(authError);
  });

  /**
   * Le contenu gardé est validé par les **octets** du fichier, jamais par ses métadonnées. Sous NTFS, la date de
   * modification avance probablement par pas de l'horloge système (grossier ; mécanisme établi par élimination, non mesuré) : un fichier
   * altéré sur place, de même taille, dans le même pas que l'écriture ou le déverrouillage précédent, garde appareil,
   * nœud, taille et date. Constat du poste Windows hébergé (essai de fuzz POSVAULT (e)) : `set` sur un coffre corrompu réussissait en
   * silence. L'horloge grossière est reproduite ici en figeant la date à la main (`utimes`), donc sur tout système.
   */
  describe('métadonnées du fichier inchangées (horloge grossière de NTFS) : seuls les octets font foi', () => {
    const FROZEN = new Date('2026-06-01T12:00:00.000Z');
    const freeze = (file: string) => utimesSync(file, FROZEN, FROZEN);
    /** Altère un octet **sur place** (même nœud, même taille) puis rend sa date au fichier. */
    const corruptInPlace = (file: string) => {
      const bytes = readFileSync(file);
      bytes.writeUInt8(bytes.readUInt8(bytes.length - 1) ^ 1, bytes.length - 1);
      writeFileSync(file, bytes);
      freeze(file);
      return bytes;
    };
    const metadata = (file: string) => {
      const st = statSync(file, { bigint: true });
      return [st.dev, st.ino, st.size, st.mtimeNs].join(':');
    };
    /** Coffre déverrouillé dont le fichier porte la date figée, comme après un déverrouillage dans le même pas d'horloge. */
    function unlockedFrozen(secret = 'v') {
      const file = join(dir(), 'secrets.posvault');
      const creator = new AppVaultSecretStore(file);
      creator.create(PW);
      creator.set('essai/k', secret);
      freeze(file);
      const store = new AppVaultSecretStore(file);
      store.unlock(PW);
      return { file, store };
    }

    it('lecture après altération sur place : relue et refusée, jamais servie depuis la mémoire', () => {
      const { file, store } = unlockedFrozen();
      expect(store.get('essai/k')).toBe('v');
      const before = metadata(file);
      corruptInPlace(file);
      expect(metadata(file), 'préalable de l’essai : le fichier altéré garde appareil, nœud, taille et date').toBe(before);
      expect(() => store.get('essai/k')).toThrow(authError);
      expect(() => store.keys()).toThrow(authError);
    });

    it('écriture après altération sur place : refusée, le fichier n’est ni réécrit ni « réparé » en silence', () => {
      const { file, store } = unlockedFrozen();
      const before = metadata(file);
      const corrupted = corruptInPlace(file);
      expect(metadata(file)).toBe(before);
      expect(() => store.set('essai/autre', 'x')).toThrow(authError);
      expect(() => store.delete('essai/k')).toThrow(authError);
      expect(readFileSync(file).equals(corrupted)).toBe(true);
      expect(readdirSync(dirname(file)).sort()).toEqual(['secrets.posvault']);
    });

    it('fichier remplacé sur place par un autre coffre de même taille et de même date : la valeur nouvelle est servie', () => {
      const { file, store } = unlockedFrozen('de-a');
      const otherFile = join(dir(), 'secrets.posvault');
      const other = new AppVaultSecretStore(otherFile);
      other.create(PW);
      other.set('essai/k', 'de-b');
      const replacement = readFileSync(otherFile);
      expect(replacement.length).toBe(readFileSync(file).length);
      const before = metadata(file);
      writeFileSync(file, replacement);
      freeze(file);
      expect(metadata(file)).toBe(before);
      expect(store.get('essai/k')).toBe('de-b');
    });

    it('même contenu, date modifiée : le contenu gardé reste servi sans nouvelle dérivation', () => {
      const { file, store } = unlockedFrozen();
      expect(store.get('essai/k')).toBe('v');
      const opened = vi.spyOn(PosencReader, 'openSync');
      const later = new Date(FROZEN.getTime() + 60_000);
      utimesSync(file, later, later);
      expect(store.get('essai/k')).toBe('v');
      expect(store.keys()).toEqual(['essai/k']);
      expect(opened).not.toHaveBeenCalled();
    });

    it('fichier redevenu identique après une altération : servi de nouveau, la valeur gardée correspond aux octets', () => {
      const { file, store } = unlockedFrozen();
      const original = readFileSync(file);
      corruptInPlace(file);
      expect(() => store.get('essai/k')).toThrow(authError);
      writeFileSync(file, original);
      freeze(file);
      expect(store.get('essai/k')).toBe('v');
    });
  });
});

