/**
 * D233-DISQUE-SANS-LETTRE (UC-42, UC-26), étape 1, session 1b-α : le magasin des autorisations du poste (`mountPermits` de
 * `settings.json`), la mémoire des refus récents et le passage étroit sur `AppSettingsStore.update` (décision 12 d'ORCH).
 * Lecture d'ORCH de « fait comme tu recommandes », à confirmer par le propriétaire : l'autorisation vaut « pour ce dossier, sur ce
 * poste » ; elle n'est jamais dans la base de l'espace ; une autorisation illisible ne vaut pas autorisation.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MountPermits, MOUNT_REFUSED_MAX, wellFormedMountPath } from '../../src/backend/app/mount-permits';
import { AppSettingsStore, MOUNT_PERMITS_MAX } from '../../src/backend/app/settings';
import { removeTreeSync } from '../../src/backend/util/files';
import { attachMountPort, mountPermitted } from '../../src/backend/workspace/mount-port';
import type { Db } from '../../src/backend/db/sqlite';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pos-permits-'));
});
afterEach(() => removeTreeSync(dir));

const file = () => join(dir, 'settings.json');
const permit = (path: string, dev: string, ino: string, label = 'Dossier') => ({ place: 'documents' as const, path, dev, ino, allowedAt: '2026-11-16T10:00:00.000Z', label });
const key = (path: string, dev: bigint, ino: bigint) => ({ place: 'documents' as const, path, dev, ino });
const BASE = { version: 1, profile: { id: 'p1', name: 'Marie' }, recent: [{ directory: '/e/A', name: 'A', lastOpenedAt: '2026-11-01T00:00:00.000Z' }], lastWorkspace: '/e/A' };
const write = (extra: unknown) => writeFileSync(file(), JSON.stringify({ ...BASE, ...(extra as object) }));

describe('lecture de settings.json : une autorisation illisible ne vaut jamais autorisation', () => {
  it('fichier absent : aucune autorisation', () => {
    const s = new AppSettingsStore(dir);
    expect(s.get().mountPermits).toEqual({});
    expect(new MountPermits(s).permitted('A', key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(false);
  });
  it('fichier illisible (pas du JSON) : aucune autorisation', () => {
    writeFileSync(file(), '{ pas du json');
    const s = new AppSettingsStore(dir);
    expect(s.get().mountPermits).toEqual({});
    expect(new MountPermits(s).permitted('A', key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(false);
  });
  it('champ illisible (pas un objet) : aucune autorisation, profil et espaces récents gardés', () => {
    write({ mountPermits: 'oui' });
    const s = new AppSettingsStore(dir);
    expect(s.get().mountPermits).toEqual({});
    expect(s.get().profile).toEqual({ id: 'p1', name: 'Marie' });
    expect(s.get().recent).toHaveLength(1);
    expect(new MountPermits(s).permitted('A', key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(false);
  });
  it('entrée abîmée d’un espace : aucune autorisation pour cet espace seulement ; profil, espaces récents et autre espace gardés', () => {
    write({ mountPermits: { A: [permit('files/documents/x', '1', '2'), { place: 'documents', path: 'files/documents/y', dev: 'abc', ino: '2', allowedAt: 't', label: 'l' }], B: [permit('files/documents/z', '5', '6')] } });
    const s = new AppSettingsStore(dir);
    expect(s.get().mountPermits.A).toEqual([]);
    expect(s.get().mountPermits.B).toHaveLength(1);
    expect(s.get().profile?.name).toBe('Marie');
    expect(s.get().recent).toHaveLength(1);
    const m = new MountPermits(s);
    expect(m.permitted('A', key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(false);
    expect(m.permitted('B', key('files/documents/z', 5n, 6n), 'documents', 'Z')).toBe(true);
  });
  it('lieu inconnu ou numéro négatif : entrée abîmée, aucune autorisation', () => {
    write({ mountPermits: { A: [{ place: 'ailleurs', path: 'files/documents/x', dev: '1', ino: '2', allowedAt: 't', label: 'l' }], B: [permit('files/documents/x', '-1', '2')] } });
    const s = new AppSettingsStore(dir);
    expect(s.get().mountPermits).toEqual({ A: [], B: [] });
  });
});

describe('clé, bornes et espaces', () => {
  it('50 autorisations au plus par espace : les plus anciennes sortent', () => {
    const s = new AppSettingsStore(dir);
    s.update((d) => {
      d.mountPermits.A = Array.from({ length: 60 }, (_, i) => permit(`files/documents/d${i}`, '1', String(i)));
    });
    expect(s.get().mountPermits.A).toHaveLength(MOUNT_PERMITS_MAX);
    expect(s.get().mountPermits.A![0]!.path).toBe('files/documents/d10');
    expect(s.get().mountPermits.A!.at(-1)!.path).toBe('files/documents/d59');
    // Relu du disque : même borne.
    expect(new AppSettingsStore(dir).get().mountPermits.A).toHaveLength(50);
  });
  it('une autorisation de l’espace A ne vaut pas pour l’espace B', () => {
    const s = new AppSettingsStore(dir);
    s.update((d) => {
      d.mountPermits.A = [permit('files/documents/x', '1', '2')];
    });
    const m = new MountPermits(s);
    expect(m.permitted('A', key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(true);
    expect(m.permitted('B', key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(false);
    expect(m.view('B').allowed).toEqual([]);
  });
  it('la clé est le dossier tel qu’il est : lieu, chemin, volume et numéro ; un dossier remplacé (autre numéro) n’est plus autorisé', () => {
    const s = new AppSettingsStore(dir);
    s.update((d) => {
      d.mountPermits.A = [permit('files/documents/x', '10', '20')];
    });
    const m = new MountPermits(s);
    expect(m.permitted('A', key('files/documents/x', 10n, 20n), 'documents', 'X')).toBe(true);
    expect(m.permitted('A', key('files/documents/x', 10n, 21n), 'documents', 'X')).toBe(false); // autre numéro (dossier remplacé)
    expect(m.permitted('A', key('files/documents/x', 11n, 20n), 'documents', 'X')).toBe(false); // autre volume
    expect(m.permitted('A', key('files/documents/y', 10n, 20n), 'documents', 'X')).toBe(false); // autre chemin
    expect(m.permitted('A', { place: 'partage', path: 'files/documents/x', dev: 10n, ino: 20n }, 'partage', 'X')).toBe(false); // autre lieu
  });
  it('dev et ino lus sans perte (bigint en chiffres décimaux, au-delà de 2^53)', () => {
    const dev = 2n ** 63n + 5n;
    const ino = 2n ** 62n + 7n;
    const s = new AppSettingsStore(dir);
    s.update((d) => {
      d.mountPermits.A = [permit('files/documents/x', dev.toString(), ino.toString())];
    });
    const text = readFileSync(file(), 'utf8');
    expect(text).toContain(`"${dev}"`);
    expect(text).toContain(`"${ino}"`);
    const m = new MountPermits(new AppSettingsStore(dir));
    expect(m.permitted('A', key('files/documents/x', dev, ino), 'documents', 'X')).toBe(true);
    expect(m.permitted('A', key('files/documents/x', dev, ino + 1n), 'documents', 'X')).toBe(false); // en nombre : confondus
    expect(m.permitted('A', key('files/documents/x', dev + 1n, ino), 'documents', 'X')).toBe(false);
  });
  it('un volume sans numéro (ino à 0) : la clé se réduit au chemin et au volume', () => {
    const s = new AppSettingsStore(dir);
    s.update((d) => {
      d.mountPermits.A = [permit('files/documents/x', '3', '0')];
    });
    const m = new MountPermits(s);
    expect(m.permitted('A', key('files/documents/x', 3n, 0n), 'documents', 'X')).toBe(true);
    expect(m.permitted('A', key('files/documents/x', 4n, 0n), 'documents', 'X')).toBe(false);
  });
});

describe('mémoire des refus récents', () => {
  it('bornée à 20 par espace, sans doublon par lieu et chemin, le plus récent d’abord, jamais écrite sur le disque', () => {
    const s = new AppSettingsStore(dir);
    let n = 0;
    const m = new MountPermits(s, () => `2026-11-16T10:00:${String(n++).padStart(2, '0')}.000Z`);
    for (let i = 0; i < 30; i++) m.permitted('A', key(`files/documents/d${i}`, 1n, BigInt(i)), 'documents', `Dossier ${i}`);
    expect(m.view('A').refused).toHaveLength(MOUNT_REFUSED_MAX);
    expect(m.view('A').refused[0]!.path).toBe('files/documents/d29');
    // Même lieu et même chemin, vu de nouveau : une seule ligne, remontée en tête, avec le nouvel endroit.
    m.permitted('A', key('files/documents/d20', 1n, 20n), 'synchronisation', 'Dossier 20');
    const list = m.view('A').refused;
    expect(list.filter((r) => r.path === 'files/documents/d20')).toHaveLength(1);
    expect(list[0]).toMatchObject({ path: 'files/documents/d20', seenIn: 'synchronisation', label: 'Dossier 20' });
    expect(list).toHaveLength(MOUNT_REFUSED_MAX);
    expect(m.view('B').refused).toEqual([]);
    // Rien n'est écrit : le fichier n'existe pas (aucune écriture de réglage n'a eu lieu).
    expect(() => readFileSync(file())).toThrow();
  });
  it('un dossier autorisé sort de la mémoire des refus', () => {
    const s = new AppSettingsStore(dir);
    const m = new MountPermits(s);
    expect(m.permitted('A', key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(false);
    expect(m.view('A').refused.map((r) => r.path)).toEqual(['files/documents/x']);
    s.update((d) => {
      d.mountPermits.A = [permit('files/documents/x', '1', '2')];
    });
    expect(m.permitted('A', key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(true);
    expect(m.view('A').refused).toEqual([]);
    expect(m.view('A').allowed).toMatchObject([{ place: 'documents', path: 'files/documents/x', label: 'Dossier' }]);
    expect(Object.keys(m.view('A')).sort()).toEqual(['allowed', 'refused']); // jamais de `canAllow`
  });
});

describe('consultation sans note (session 1c, avenant D-234 : demande P-9 n° 3 de D234-CHANGEMENT-DOSSIER)', () => {
  it('`permitted(…, { note: false })` : vrai pour un dossier autorisé, faux sinon, et la liste des refusés reste vide', () => {
    const s = new AppSettingsStore(dir);
    s.update((d) => {
      d.mountPermits.A = [permit('files/documents/x', '1', '2')];
    });
    const m = new MountPermits(s);
    expect(m.permitted('A', key('files/documents/x', 1n, 2n), 'documents', 'X', { note: false })).toBe(true);
    expect(m.permitted('A', key('files/documents/x', 1n, 3n), 'documents', 'X', { note: false })).toBe(false); // autre numéro : autre dossier
    expect(m.permitted('A', key('files/documents/y', 1n, 2n), 'documents', 'Y', { note: false })).toBe(false);
    expect(m.permitted('B', key('files/documents/x', 1n, 2n), 'documents', 'X', { note: false })).toBe(false); // autre espace
    expect(m.view('A').refused).toEqual([]);
    expect(m.view('B').refused).toEqual([]);
  });
  it('sans l’option (ou avec `note: true`), le refus est noté comme avant', () => {
    const m = new MountPermits(new AppSettingsStore(dir));
    expect(m.permitted('A', key('files/documents/y', 1n, 2n), 'documents', 'Y')).toBe(false);
    expect(m.permitted('A', key('files/documents/z', 1n, 2n), 'synchronisation', 'Z', { note: true })).toBe(false);
    expect(m.permitted('A', key('files/documents/w', 1n, 2n), 'documents', 'W', {})).toBe(false);
    expect(m.view('A').refused.map((r) => r.path)).toEqual(['files/documents/w', 'files/documents/z', 'files/documents/y']);
  });
  it('une consultation sans note ne touche jamais la mémoire : un refus déjà noté y reste, même si un dossier du même chemin est reconnu autorisé', () => {
    const s = new AppSettingsStore(dir);
    const m = new MountPermits(s);
    // Le dossier en usage (numéro 2) est refusé et noté ; un autre dossier du même chemin (numéro 9, une autre racine) est autorisé.
    expect(m.permitted('A', key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(false);
    s.update((d) => {
      d.mountPermits.A = [permit('files/documents/x', '1', '9')];
    });
    expect(m.permitted('A', key('files/documents/x', 1n, 9n), 'documents', 'X', { note: false })).toBe(true);
    expect(m.view('A').refused.map((r) => r.path)).toEqual(['files/documents/x']);
  });
  it('port des modules : `mountPermitted(…, { note: false })` porte l’option jusqu’au magasin ; défaut : la note', () => {
    const s = new AppSettingsStore(dir);
    const m = new MountPermits(s);
    const db = {} as Db;
    attachMountPort(db, m.portFor('A'));
    expect(mountPermitted(db, key('files/documents/x', 1n, 2n), 'documents', 'X', { note: false })).toBe(false);
    expect(m.view('A').refused).toEqual([]);
    expect(mountPermitted(db, key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(false);
    expect(m.view('A').refused.map((r) => r.path)).toEqual(['files/documents/x']);
    s.update((d) => {
      d.mountPermits.A = [permit('files/documents/x', '1', '2')];
    });
    expect(mountPermitted(db, key('files/documents/x', 1n, 2n), 'documents', 'X', { note: false })).toBe(true);
    attachMountPort(db, null);
    expect(mountPermitted(db, key('files/documents/x', 1n, 2n), 'documents', 'X', { note: false })).toBe(false); // sans port : jamais autorisé
  });
});

describe('port des modules', () => {
  it('sans port rattaché ou si le port échoue : jamais autorisé ; jamais une autorisation tenue pour vraie', () => {
    const db = {} as Db;
    expect(mountPermitted(db, key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(false);
    attachMountPort(db, { permitted: () => true, allowed: () => [] });
    expect(mountPermitted(db, key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(true);
    attachMountPort(db, {
      permitted: () => {
        throw new Error('réglages illisibles');
      },
      allowed: () => [],
    });
    expect(mountPermitted(db, key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(false);
    attachMountPort(db, null);
    expect(mountPermitted(db, key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(false);
  });
  it('chemins bien formés : relatifs à l’espace, avec « / », jamais la racine, « .. » ni lecteur', () => {
    expect(wellFormedMountPath('partage', 'projets-partages')).toBe(true);
    expect(wellFormedMountPath('partage', 'files/documents/x')).toBe(false);
    expect(wellFormedMountPath('documents', 'files/documents/abc/versions')).toBe(true);
    for (const bad of ['files/documents', 'files/documents/', '/files/documents/x', 'files/documents/../x', 'files/documents/./x', 'files/documents//x', 'files\\documents\\x', 'files/documents/C:/x', 'autre/x', 'C:/files/documents/x']) {
      expect(wellFormedMountPath('documents', bad), bad).toBe(false);
    }
  });
});

describe('écriture de settings.json refusée (décision 12 d’ORCH : la valeur en mémoire est rétablie)', () => {
  /** Après une première écriture réussie, `settings.json` devient un dossier non vide : le renommage du temporaire échoue, même sous root. */
  function breakWrites(): void {
    removeTreeSync(file());
    mkdirSync(file());
    writeFileSync(join(file(), 'occupe.txt'), 'x');
  }
  it('update rend l’erreur ; mountPermitted reste faux ; un autre réglage garde sa valeur d’avant dans get()', () => {
    const s = new AppSettingsStore(dir);
    s.update((d) => {
      d.endNoticesClosed.A = ['avant'];
      d.desktopReminders = true;
    });
    const before = s.get();
    breakWrites();
    expect(() =>
      s.update((d) => {
        d.mountPermits.A = [permit('files/documents/x', '1', '2')];
        d.endNoticesClosed.A = ['avant', 'apres'];
        d.desktopReminders = false;
        d.profile = { id: 'p2', name: 'Autre' };
      }),
    ).toThrow();
    expect(s.get()).toEqual(before);
    expect(s.get().endNoticesClosed.A).toEqual(['avant']);
    expect(s.get().desktopReminders).toBe(true);
    expect(new MountPermits(s).permitted('A', key('files/documents/x', 1n, 2n), 'documents', 'X')).toBe(false);
  });
  it('un réglage ordinaire seul (sans autorisation) : écriture refusée, la valeur en mémoire est rétablie (effet voulu sur tous les réglages, dont les espaces récents)', () => {
    const s = new AppSettingsStore(dir);
    s.update((d) => {
      d.recent = [{ directory: '/e/A', name: 'A', lastOpenedAt: '2026-11-01T00:00:00.000Z' }];
      d.lastWorkspace = '/e/A';
    });
    breakWrites();
    expect(() =>
      s.update((d) => {
        d.recent = [{ directory: '/e/B', name: 'B', lastOpenedAt: '2026-11-02T00:00:00.000Z' }, ...d.recent];
        d.lastWorkspace = '/e/B';
        d.desktopReminders = false;
      }),
    ).toThrow();
    expect(s.get().recent.map((r) => r.directory)).toEqual(['/e/A']);
    expect(s.get().lastWorkspace).toBe('/e/A');
    expect(s.get().desktopReminders).toBe(true);
  });
  it('dossier des réglages impossible à créer : valeur en mémoire rétablie aussi', () => {
    // Le « dossier » des réglages est un fichier : `mkdirSync` échoue après le remplacement de la mémoire.
    const blocked = join(dir, 'fichier');
    writeFileSync(blocked, 'x');
    const s = new AppSettingsStore(join(blocked, 'reglages'));
    expect(() =>
      s.update((d) => {
        d.mountPermits.A = [permit('files/documents/x', '1', '2')];
      }),
    ).toThrow();
    expect(s.get().mountPermits).toEqual({});
  });
  it('une écriture qui réussit ensuite repart de la valeur rétablie (rien du refus ne revient)', () => {
    const s = new AppSettingsStore(dir);
    s.update((d) => {
      d.endNoticesClosed.A = ['avant'];
    });
    breakWrites();
    expect(() => s.update((d) => void (d.mountPermits.A = [permit('files/documents/x', '1', '2')]))).toThrow();
    removeTreeSync(file());
    s.update((d) => {
      d.desktopReminders = false;
    });
    expect(s.get().mountPermits).toEqual({});
    expect(new AppSettingsStore(dir).get().desktopReminders).toBe(false);
  });
});
