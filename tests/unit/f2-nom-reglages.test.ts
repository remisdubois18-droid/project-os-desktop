/** F2 étape 4 — réglages du poste : le verrou du nom et son historique ; un ancien fichier se lit, une valeur illisible ne fait rien perdre. */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppSettingsStore } from '../../src/backend/app/settings';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pos-f2-reglages-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const base = { version: 1, profile: { id: 'p1', name: 'Paul' }, recent: [{ directory: '/espaces/a', name: 'A', lastOpenedAt: '2026-10-01T00:00:00.000Z' }], lastWorkspace: '/espaces/a', documentsFolders: { w1: '/partage' } };
const write = (extra: Record<string, unknown>): void => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({ ...base, ...extra }));
};

describe('F2 — réglages du poste : verrou du nom', () => {
  it('un ancien fichier de réglages (sans les champs) se lit : non confirmé, historique vide', () => {
    write({});
    const s = new AppSettingsStore(dir).get();
    expect(s.profile).toEqual({ id: 'p1', name: 'Paul' });
    expect(s.profileNameLock).toBeNull();
    expect(s.nameHistory).toEqual([]);
  });

  it.each([
    ['verrou de mauvais type', { profileNameLock: 'oui' }],
    ['verrou à compteur inconnu', { profileNameLock: { confirmedAt: '2026-10-29T10:00:00.000Z', changesUsed: 7 } }],
    ['verrou sans date', { profileNameLock: { changesUsed: 0 } }],
    ['historique de mauvais type', { nameHistory: 'Paul' }],
    ['historique à entrée illisible', { nameHistory: [{ name: 3 }] }],
  ])('%s : ni le profil, ni les espaces récents, ni les dossiers des documents ne sont perdus', (_label, extra) => {
    write(extra);
    const s = new AppSettingsStore(dir).get();
    expect(s.profile).toEqual({ id: 'p1', name: 'Paul' });
    expect(s.recent).toHaveLength(1);
    expect(s.lastWorkspace).toBe('/espaces/a');
    expect(s.documentsFolders).toEqual({ w1: '/partage' });
    expect(s.profileNameLock).toBeNull();
    expect(s.nameHistory).toEqual([]);
  });

  it('le verrou et l’historique survivent à la fermeture et à la réouverture de l’application', () => {
    const a = new AppSettingsStore(dir);
    a.update((d) => {
      d.profile = { id: 'p1', name: 'Pierre' };
      d.profileNameLock = { confirmedAt: '2026-10-29T10:00:00.000Z', changesUsed: 1 };
      d.nameHistory = [{ name: 'Paul', at: '2026-10-29T10:00:00.000Z' }, { name: 'Pierre', at: '2026-10-30T10:00:00.000Z' }];
    });
    const b = new AppSettingsStore(dir).get();
    expect(b.profileNameLock).toEqual({ confirmedAt: '2026-10-29T10:00:00.000Z', changesUsed: 1 });
    expect(b.nameHistory.map((h) => h.name)).toEqual(['Paul', 'Pierre']);
    expect(JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')).profileNameLock.changesUsed).toBe(1);
  });

  it('l’historique est borné à dix entrées, les plus récentes gardées', () => {
    const a = new AppSettingsStore(dir);
    a.update((d) => {
      d.nameHistory = Array.from({ length: 15 }, (_, i) => ({ name: `n${i}`, at: String(i) }));
    });
    const h = new AppSettingsStore(dir).get().nameHistory;
    expect(h).toHaveLength(10);
    expect(h[0]!.name).toBe('n5');
    expect(h[9]!.name).toBe('n14');
  });

  it('chaque poste a ses propres réglages : deux dossiers de réglages ne se verrouillent pas l’un l’autre', () => {
    const other = mkdtempSync(join(tmpdir(), 'pos-f2-reglages-bis-'));
    try {
      new AppSettingsStore(dir).update((d) => {
        d.profileNameLock = { confirmedAt: 'x', changesUsed: 1 };
      });
      expect(new AppSettingsStore(other).get().profileNameLock).toBeNull();
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
  });
});
