/**
 * SAV-2 (REV-DE-1) : réglage de la sauvegarde programmée propre au poste (`<réglages>/backup/programmation.json`) et état
 * du coffre vu par la programmation. Chaque essai vise un défaut précis (relecture hostile du 2026-10-24) : version plus
 * récente jamais réécrite, erreur de lecture sans renommage, entrée invalide isolée, indication « illisible » par espace,
 * identifiants hérités refusés, passage tardif sans effet, bornes, droits.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { SCHEDULE_CLEARED_MAX, SCHEDULE_FILES_MAX, ScheduleStore, isPortableAbsolute, scheduleVaultState, schedulePasswordKey, type ScheduleEntry } from '../../src/backend/modules/backup/schedule-store';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const abs = (...parts: string[]) => join(process.platform === 'win32' ? 'C:\\' : '/', ...parts);
const entry = (over: Partial<ScheduleEntry> = {}): ScheduleEntry => ({
  host: 'poste-dsi',
  workspaceDir: abs('espaces', 'a'),
  accountId: 'compte-1',
  destination: abs('media', 'cle', 'sauvegardes'),
  rhythm: { kind: 'weekly', day: 5, time: '12:00' },
  keep: null,
  configuredAt: '2026-10-24T10:00:00.000Z',
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastError: null,
  failureStreak: 0,
  pendingReservation: null,
  files: [],
  ...over,
});
const written = (i: number) => ({ directory: abs('media', 'cle'), name: `s-${i}.posbackup`, size: 10 + i, createdAt: '2026-10-24T12:00:00.000Z', salt: `sel-${i}`, noncePrefix: `n-${i}` });

function setup() {
  env = testEnv();
  return new ScheduleStore(env.settingsDir, () => new Date('2026-10-24T09:00:00.000Z'), 'poste-dsi');
}

describe('réglage de la programmation sur le poste (SAV-2)', () => {
  it('fichier privé hors de tout espace, un réglage par espace', () => {
    const store = setup();
    expect(store.get('ws-a')).toEqual({ entry: null, unreadable: null, newer: false });
    store.set('ws-a', entry());
    store.set('ws-b', entry({ workspaceDir: abs('espaces', 'b'), keep: 10, rhythm: { kind: 'daily', time: '18:30' } }));
    expect(store.get('ws-a').entry).toMatchObject({ rhythm: { kind: 'weekly', day: 5, time: '12:00' }, keep: null, host: 'poste-dsi' });
    expect(store.get('ws-b').entry).toMatchObject({ rhythm: { kind: 'daily', time: '18:30' }, keep: 10 });
    expect(store.file).toBe(join(env.settingsDir, 'backup', 'programmation.json'));
    if (process.platform !== 'win32') {
      expect(statSync(store.file).mode & 0o777).toBe(0o600);
      expect(statSync(store.dir).mode & 0o777).toBe(0o700);
    }
    expect(store.remove('ws-a')).toBe(true);
    expect(store.remove('ws-a')).toBe(false);
    expect(store.get('ws-a').entry).toBeNull();
    expect(store.get('ws-b').entry).not.toBeNull();
  });

  it('passage tardif : sans effet sur un réglage retiré ou refait ; liste des fichiers bornée', () => {
    const store = setup();
    store.set('ws-a', entry());
    const t0 = '2026-10-24T10:00:00.000Z';
    expect(store.update('ws-a', t0, (e) => ({ ...e, lastAttemptAt: '2026-10-24T12:00:00.000Z' }))?.lastAttemptAt).toBe('2026-10-24T12:00:00.000Z');
    // Réglage refait entre-temps (autre `configuredAt`) : le passage lancé avant n'écrit rien.
    store.set('ws-a', entry({ configuredAt: '2026-10-24T11:00:00.000Z' }));
    expect(store.update('ws-a', t0, (e) => ({ ...e, failureStreak: 9 }))).toBeNull();
    expect(store.get('ws-a').entry?.failureStreak).toBe(0);
    store.remove('ws-a');
    expect(store.update('ws-a', '2026-10-24T11:00:00.000Z', (e) => e)).toBeNull();
    expect(store.get('ws-a').entry).toBeNull();
    // Au-delà de la borne, les plus anciens sortent de la liste ; l'état reste écrit.
    store.set('ws-b', entry());
    const many = Array.from({ length: SCHEDULE_FILES_MAX + 5 }, (_, i) => written(i));
    const r = store.update('ws-b', t0, (e) => ({ ...e, files: many, lastSuccessAt: '2026-10-24T12:00:00.000Z' }));
    expect(r?.files).toHaveLength(SCHEDULE_FILES_MAX);
    expect(r?.files[0]?.name).toBe('s-5.posbackup');
    expect(store.get('ws-b').entry?.lastSuccessAt).toBe('2026-10-24T12:00:00.000Z');
  });

  it('réglage mal formé : refus explicite, fichier existant inchangé à l’octet près', () => {
    const store = setup();
    store.set('ws-a', entry());
    const before = readFileSync(store.file);
    for (const bad of [
      entry({ rhythm: { kind: 'weekly', day: 8, time: '12:00' } }),
      entry({ rhythm: { kind: 'daily', time: '24:00' } }),
      entry({ keep: 0 }),
      entry({ keep: 100 }),
      entry({ destination: 'relatif/cle' }),
      entry({ configuredAt: 'hier' }),
      entry({ lastError: { kind: 'disk', message: 'plein', at: '' } }),
      { ...entry(), inconnu: true } as unknown as ScheduleEntry,
    ]) {
      expect(() => store.set('ws-b', bad)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    }
    expect(readFileSync(store.file).equals(before)).toBe(true);
  });

  it('identifiants hérités ou hors du motif des clés du coffre : refusés partout', () => {
    const store = setup();
    for (const id of ['__proto__', 'constructor', 'prototype', 'toString x', '', 'a/b']) {
      expect(() => store.get(id)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
      expect(() => store.set(id, entry())).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
      expect(() => store.remove(id)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
      expect(() => schedulePasswordKey(id)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    }
    // Un identifiant ordinaire, même nommé comme une méthode d'objet, ne lit rien d'hérité.
    expect(store.get('toString').entry).toBeNull();
    expect(store.get('hasOwnProperty').entry).toBeNull();
    expect(schedulePasswordKey('0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b')).toBe('backup/schedule-pw-0192a3b4-c5d6-7e8f-9a0b-1c2d3e4f5a6b');
  });
});

describe('fichier illisible, version plus récente, erreur de lecture', () => {
  it('JSON invalide : gardé à côté, signalé pour chaque espace jusqu’à son nouveau réglage', () => {
    const store = setup();
    mkdirSync(store.dir, { recursive: true });
    writeFileSync(store.file, '{ pas du JSON');
    const a = store.get('ws-a');
    expect(a.entry).toBeNull();
    expect(a.unreadable?.keptAs).toMatch(/^programmation\.illisible-2026-10-24T09-00-00-000Z-[0-9a-f]{8}\.json$/);
    expect(readFileSync(join(store.dir, a.unreadable!.keptAs!), 'utf8')).toBe('{ pas du JSON');
    store.set('ws-a', entry());
    // Le réglage d'un espace ne lève pas l'indication pour un autre.
    expect(store.get('ws-a').unreadable).toBeNull();
    expect(store.get('ws-b').unreadable?.keptAs).toBe(a.unreadable?.keptAs);
    store.set('ws-b', entry());
    expect(store.get('ws-b').unreadable).toBeNull();
    // Un second incident a sa propre copie, la première n'est jamais remplacée.
    writeFileSync(store.file, '[]');
    store.get('ws-a');
    expect(readdirSync(store.dir).filter((n) => n.startsWith('programmation.illisible-'))).toHaveLength(2);
  });

  it('entrée invalide d’un espace : cet espace seul est illisible, les autres restent', () => {
    const store = setup();
    store.set('ws-a', entry());
    const data = JSON.parse(readFileSync(store.file, 'utf8'));
    data.workspaces['ws-b'] = { ...entry(), champInconnu: 1 };
    writeFileSync(store.file, JSON.stringify(data));
    expect(store.get('ws-a').entry).not.toBeNull();
    expect(store.get('ws-a').unreadable).toBeNull();
    expect(store.get('ws-b')).toEqual({ entry: null, unreadable: { keptAs: null, at: null }, newer: false });
    expect(readdirSync(store.dir).filter((n) => n.startsWith('programmation.illisible-'))).toEqual([]);
  });

  it('version plus récente : lecture seule, jamais renommé ni réécrit', () => {
    const store = setup();
    mkdirSync(store.dir, { recursive: true });
    const future = JSON.stringify({ version: 2, workspaces: { 'ws-a': { nouveau: true } } });
    writeFileSync(store.file, future);
    expect(store.get('ws-a')).toEqual({ entry: null, unreadable: null, newer: true });
    expect(() => store.set('ws-a', entry())).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    expect(() => store.update('ws-a', '2026-10-24T10:00:00.000Z', (e) => e)).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    expect(() => store.remove('ws-a')).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(store.file, 'utf8')).toBe(future);
    expect(readdirSync(store.dir)).toEqual(['programmation.json']);
  });

  it('erreur de lecture du système : remonte, rien n’est renommé ni réinitialisé', () => {
    const store = setup();
    mkdirSync(store.file, { recursive: true });
    expect(() => store.get('ws-a')).toThrow(expect.objectContaining({ code: 'INTERNAL' }));
    expect(() => store.set('ws-a', entry())).toThrow(expect.objectContaining({ code: 'INTERNAL' }));
    expect(statSync(store.file).isDirectory()).toBe(true);
    expect(readdirSync(store.dir)).toEqual(['programmation.json']);
    expect(existsSync(join(store.file, 'programmation.json'))).toBe(false);
  });
});

describe('état du coffre vu par la programmation (SAV-2)', () => {
  it('aucun, risque accepté, coffre applicatif déverrouillé puis verrouillé, trousseau', async () => {
    env = testEnv();
    const settingsDir = join(env.root, 'reglages-coffre');
    const app = env.makeApp({ settingsDir, vault: new VaultManager({ settingsDir, osStore: new MemorySecretStore(false) }) });
    const read = () => scheduleVaultState((m) => app.call(m), true, () => true);
    expect(await read()).toBe('none');
    await app.call('vault.acceptRisk');
    expect(await read()).toBe('risk-accepted');
    await app.call('vault.revokeRisk', { plaintext: 'delete' });
    expect(await read()).toBe('none');
    await app.call('vault.create', { path: join(env.root, 'coffre.posvault'), password: 'mot-de-passe-coffre' });
    expect(await read()).toBe('usable');
    await app.call('vault.lock');
    expect(await read()).toBe('locked');
    const kDir = join(env.root, 'reglages-trousseau');
    const keyring = env.makeApp({ settingsDir: kDir, vault: new VaultManager({ settingsDir: kDir, osStore: new MemorySecretStore() }) });
    expect(await scheduleVaultState((m) => keyring.call(m), true, () => false)).toBe('usable');
  });

  it('sans gestionnaire de coffre : disponibilité du coffre de l’application ; état inconnu = aucun', async () => {
    let called = false;
    const never = async () => {
      called = true;
      return { status: 'os-keyring' };
    };
    expect(await scheduleVaultState(never, false, () => true)).toBe('usable');
    expect(await scheduleVaultState(never, false, () => false)).toBe('none');
    expect(called).toBe(false);
    expect(await scheduleVaultState(async () => ({ status: 'inconnu' }), true, () => true)).toBe('none');
    expect(await scheduleVaultState(async () => ({}), true, () => true)).toBe('none');
  });
});

describe('corrections de la relecture ciblée du 2026-10-24', () => {
  it('indication « illisible » : levée par un retrait ou une prise d’acte ; jamais pour un espace né après l’incident', () => {
    const store = setup();
    mkdirSync(store.dir, { recursive: true });
    writeFileSync(store.file, '{');
    const at = store.get('ws-a').unreadable!.at!;
    expect(store.remove('ws-a')).toBe(false);
    expect(store.get('ws-a').unreadable).toBeNull();
    store.acknowledge('ws-b');
    expect(store.get('ws-b').unreadable).toBeNull();
    expect(store.get('ws-c').unreadable).not.toBeNull();
    expect(store.get('ws-c', '2027-01-01T00:00:00.000Z').unreadable).toBeNull();
    expect(store.get('ws-c', at).unreadable).not.toBeNull();
  });

  it('au-delà de la borne des prises d’acte, l’indication est retirée pour tous, sans refus', () => {
    const store = setup();
    mkdirSync(store.dir, { recursive: true });
    writeFileSync(store.file, '{');
    store.get('ws-0');
    const data = JSON.parse(readFileSync(store.file, 'utf8'));
    data.unreadable.clearedFor = Array.from({ length: SCHEDULE_CLEARED_MAX }, (_, i) => `ws-${i}`);
    writeFileSync(store.file, JSON.stringify(data));
    expect(() => store.set('ws-nouveau', entry())).not.toThrow();
    expect(store.get('ws-autre').unreadable).toBeNull();
  });

  it('mise de côté : si le fichier neuf ne s’écrit pas, l’original reprend sa place et l’erreur est explicite', () => {
    env = testEnv();
    const failing = new ScheduleStore(env.settingsDir, () => new Date('2026-10-24T09:00:00.000Z'), 'poste-dsi', () => {
      throw Object.assign(new Error('disque plein'), { code: 'ENOSPC' });
    });
    mkdirSync(failing.dir, { recursive: true });
    writeFileSync(failing.file, '{ abîmé');
    expect(() => failing.get('ws-a')).toThrow(expect.objectContaining({ code: 'INTERNAL', details: expect.objectContaining({ code: 'ENOSPC' }) }));
    expect(readFileSync(failing.file, 'utf8')).toBe('{ abîmé');
    expect(readdirSync(failing.dir)).toEqual(['programmation.json']);
  });

  it('toute version numérique supérieure : lecture seule', () => {
    const store = setup();
    mkdirSync(store.dir, { recursive: true });
    for (const text of ['{"version":2.5,"workspaces":{}}', '{"version":1e309,"workspaces":{}}']) {
      writeFileSync(store.file, text);
      expect(store.get('ws-a').newer).toBe(true);
      expect(readFileSync(store.file, 'utf8')).toBe(text);
    }
  });

  it('un passage ne change que l’état, jamais le réglage', () => {
    const store = setup();
    store.set('ws-a', entry());
    const t0 = '2026-10-24T10:00:00.000Z';
    const r = store.update('ws-a', t0, (st) => ({ ...st, destination: '/ailleurs', configuredAt: '2030-01-01T00:00:00.000Z', failureStreak: 2 }) as never);
    expect(r).toMatchObject({ destination: entry().destination, configuredAt: t0, failureStreak: 2 });
    expect(() => store.update('ws-a', t0, (st) => ({ ...st, files: undefined as never }))).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => store.update('ws-a', t0, (st) => ({ ...st, pendingReservation: { path: 'relatif.posbackup', at: t0 } }))).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => store.update('ws-a', t0, (st) => ({ ...st, files: [{ ...written(1), directory: 'relatif' }] }))).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => store.update('ws-a', t0, (st) => ({ ...st, lastAttemptAt: '2026-99-99T99:99:99Z' }))).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
  });

  it('réglage d’un autre poste refusé ; chemins absolus sous Windows', () => {
    const store = setup();
    expect(() => store.set('ws-a', entry({ host: 'autre-poste' }))).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(isPortableAbsolute('C:\\Users\\marc', 'win32')).toBe(true);
    expect(isPortableAbsolute('\\\\serveur\\partage\\x', 'win32')).toBe(true);
    expect(isPortableAbsolute('\\media\\cle', 'win32')).toBe(false);
    expect(isPortableAbsolute('/media/cle', 'win32')).toBe(false);
    expect(isPortableAbsolute('C:relatif', 'win32')).toBe(false);
    expect(isPortableAbsolute('/media/cle', 'linux')).toBe(true);
  });
});
