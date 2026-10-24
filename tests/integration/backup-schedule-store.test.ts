/**
 * SAV-2 (REV-DE-1) : réglage de la sauvegarde programmée propre au PC (`<réglages>/backup/programmation.json`) et état du
 * coffre vu par la programmation. Preuves : écriture privée, espaces séparés, rien de secret dans le fichier, fichier illisible
 * gardé à côté et signalé (jamais réécrit par-dessus), retrait sans toucher aux sauvegardes ; état du coffre par
 * `vault.status` (trousseau, coffre applicatif verrouillé ou non, risque accepté) et repli sans gestionnaire de coffre.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { PosError } from '../../src/core/contracts/errors';
import { ScheduleStore, scheduleVaultState, schedulePasswordKey, type ScheduleEntry } from '../../src/backend/modules/backup/schedule-store';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const entry = (over: Partial<ScheduleEntry> = {}): ScheduleEntry => ({
  workspaceDir: '/espaces/a',
  accountId: 'compte-1',
  destination: '/media/cle/sauvegardes',
  rhythm: { kind: 'weekly', day: 5, time: '12:00' },
  keep: null,
  configuredAt: '2026-10-24T10:00:00.000Z',
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastError: null,
  failureStreak: 0,
  files: [],
  ...over,
});

describe('réglage de la programmation sur le PC (SAV-2)', () => {
  it('écrit un fichier privé hors de tout espace, un réglage par espace, rien de secret', () => {
    env = testEnv();
    const store = new ScheduleStore(env.settingsDir);
    expect(store.get('ws-a')).toEqual({ entry: null, unreadable: null });
    store.set('ws-a', entry());
    store.set('ws-b', entry({ workspaceDir: '/espaces/b', keep: 10, rhythm: { kind: 'daily', time: '18:30' } }));
    expect(store.get('ws-a').entry).toMatchObject({ rhythm: { kind: 'weekly', day: 5, time: '12:00' }, keep: null });
    expect(store.get('ws-b').entry).toMatchObject({ rhythm: { kind: 'daily', time: '18:30' }, keep: 10 });
    expect(store.file).toBe(join(env.settingsDir, 'backup', 'programmation.json'));
    if (process.platform !== 'win32') expect(statSync(store.file).mode & 0o777).toBe(0o600);
    const raw = readFileSync(store.file, 'utf8');
    expect(raw).not.toMatch(/password|mot de passe|secret/i);
    // Une mise à jour d'état ne touche que l'espace visé ; un réglage retiré n'est pas recréé par une mise à jour tardive.
    store.update('ws-a', (e) => ({ ...e, lastAttemptAt: '2026-10-24T12:00:00.000Z' }));
    expect(store.get('ws-b').entry?.lastAttemptAt).toBeNull();
    expect(store.remove('ws-a')).toBe(true);
    expect(store.update('ws-a', (e) => e)).toBeNull();
    expect(store.get('ws-a').entry).toBeNull();
    expect(store.remove('ws-a')).toBe(false);
  });

  it('refuse un réglage mal formé sans rien écrire', () => {
    env = testEnv();
    const store = new ScheduleStore(env.settingsDir);
    expect(() => store.set('ws-a', entry({ rhythm: { kind: 'weekly', day: 8, time: '12:00' } }))).toThrow();
    expect(() => store.set('ws-a', entry({ rhythm: { kind: 'daily', time: '24:00' } }))).toThrow();
    expect(() => store.set('ws-a', entry({ keep: 0 }))).toThrow();
    expect(() => store.set('ws-a', entry({ keep: 100 }))).toThrow();
    expect(existsSync(store.file)).toBe(false);
  });

  it('fichier illisible : gardé à côté, signalé, jamais réécrit par-dessus ; levé au réglage suivant', () => {
    env = testEnv();
    let t = Date.parse('2026-10-24T09:00:00.000Z');
    const store = new ScheduleStore(env.settingsDir, () => new Date(t));
    mkdirSync(store.dir, { recursive: true });
    writeFileSync(store.file, '{ pas du JSON');
    const first = store.get('ws-a');
    expect(first.entry).toBeNull();
    expect(first.unreadable?.keptAs).toMatch(/^programmation\.illisible-2026-10-24T09-00-00-000Z\.json$/);
    expect(readFileSync(join(store.dir, first.unreadable!.keptAs), 'utf8')).toBe('{ pas du JSON');
    // Toujours signalé tant qu'aucun réglage n'est refait.
    expect(store.get('ws-a').unreadable).toEqual(first.unreadable);
    // Un deuxième incident, à la même seconde, ne remplace pas la première copie.
    writeFileSync(store.file, JSON.stringify({ version: 2 }));
    const second = store.get('ws-a');
    expect(second.unreadable?.keptAs).not.toBe(first.unreadable?.keptAs);
    expect(readdirSync(store.dir).filter((n) => n.startsWith('programmation.illisible-'))).toHaveLength(2);
    t += 1000;
    store.set('ws-a', entry());
    expect(store.get('ws-a')).toMatchObject({ unreadable: null, entry: { destination: '/media/cle/sauvegardes' } });
  });

  it('clé du mot de passe : propre au module et à l’espace', () => {
    expect(schedulePasswordKey('0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b')).toBe('backup/schedule-pw-0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b');
    const store = new MemorySecretStore();
    store.set(schedulePasswordKey('ws-a'), 'x'.repeat(12));
    expect(store.get(schedulePasswordKey('ws-b'))).toBeNull();
  });
});

describe('état du coffre vu par la programmation (SAV-2)', () => {
  it('trousseau ou coffre applicatif déverrouillé : utilisable ; verrouillé ; aucun ; risque accepté', async () => {
    env = testEnv();
    const settingsDir = join(env.root, 'reglages-coffre');
    const vault = new VaultManager({ settingsDir, osStore: new MemorySecretStore(false) });
    const app = env.makeApp({ settingsDir, vault });
    const read = () => scheduleVaultState((m) => app.call(m), () => true);
    expect(await read()).toBe('none');
    await app.call('vault.acceptRisk');
    expect(await read()).toBe('risk-accepted');
    await app.call('vault.revokeRisk', { confirm: true } as never).catch(() => undefined);
    await app.call('vault.create', { path: join(env.root, 'coffre.posvault'), password: 'mot-de-passe-coffre' });
    expect(await read()).toBe('usable');
    await app.call('vault.lock');
    expect(await read()).toBe('locked');
    const keyring = env.makeApp({ settingsDir: join(env.root, 'reglages-trousseau'), vault: new VaultManager({ settingsDir: join(env.root, 'reglages-trousseau'), osStore: new MemorySecretStore() }) });
    expect(await scheduleVaultState((m) => keyring.call(m), () => true)).toBe('usable');
  });

  it('sans gestionnaire de coffre : seule la méthode inconnue est rattrapée', async () => {
    env = testEnv();
    const app = env.makeApp();
    expect(await scheduleVaultState((m) => app.call(m), () => true)).toBe('usable');
    expect(await scheduleVaultState((m) => app.call(m), () => false)).toBe('none');
    const other = new PosError('UNSUPPORTED', 'Autre chose non prise en charge.');
    await expect(scheduleVaultState(async () => { throw other; }, () => true)).rejects.toBe(other);
  });
});
