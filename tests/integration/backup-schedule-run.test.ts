/**
 * Sauvegarde programmée branchée (P8b, UC-03) : réglage, passage, rotation, coffre, équipe, minuteur — sur le backend réel,
 * horloge injectée (aucune attente réelle). Les briques pures sont éprouvées par `backup-schedule-{echeances,rotation,store}`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { SCHEDULE_FILE, SCHEDULE_DIR, SCHEDULE_FILES_MAX } from '../../src/backend/modules/backup/schedule-store';
import { runScheduleTick } from '../../src/backend/modules/backup/schedule';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-programme-secret-42';
const DAILY = { kind: 'daily', time: '12:00' } as const;
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

let env: TestEnv;
afterEach(() => {
  vi.useRealTimers();
  env?.cleanup();
});

interface Ctx {
  app: BackendApp;
  os: MemorySecretStore;
  dest: string;
  /** Horloge injectée : déplacer `clock.t`. */
  clock: { t: number };
  workspaceDir: string;
  settingsFile: string;
}

/** `vault` : trousseau du système utilisable (`os`) ou aucun coffre (`none`). */
async function setup(opts: { vault?: 'os' | 'none'; desktop?: boolean } = {}): Promise<Ctx> {
  env = testEnv();
  const os = new MemorySecretStore(opts.vault !== 'none');
  const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: os });
  const clock = { t: new Date(2026, 9, 5, 13, 0, 0).getTime() };
  const app = env.makeApp({ vault, clock: () => new Date(clock.t), desktop: opts.desktop ?? false });
  const workspaceDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: workspaceDir, name: 'Espace de test' });
  const dest = join(env.root, 'cle-usb');
  mkdirSync(dest, { recursive: true });
  return { app, os, dest, clock, workspaceDir, settingsFile: join(env.settingsDir, SCHEDULE_DIR, SCHEDULE_FILE) };
}

const files = (dir: string) => readdirSync(dir).sort();
const programmed = (dir: string) => files(dir).filter((n) => n.endsWith('(programmée).posbackup') || / \(programmée\) \(\d+\)\.posbackup$/.test(n));
const set = (c: Ctx, over: Record<string, unknown> = {}) => c.app.call('backup.scheduleSet', { destination: c.dest, rhythm: DAILY, keep: null, password: PW, ...over } as never);
/** Tout le contenu des fichiers sous `dir` (base de l'espace comprise) contient-il `text` ? */
function anyFileHolds(dir: string, text: string): string | null {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, e.name);
    if (e.isDirectory()) {
      const found = anyFileHolds(path, text);
      if (found) return found;
    } else if (readFileSync(path).includes(text)) return path;
  }
  return null;
}

describe('réglage', () => {
  it('écrit le mot de passe au coffre seulement : ni programmation.json, ni journal, ni réponses, ni espace', async () => {
    const c = await setup();
    const answers: unknown[] = [await set(c)];
    answers.push(await c.app.call('backup.scheduleGet'), await c.app.call('backup.freshness'));
    c.clock.t += 3 * DAY;
    answers.push(await c.app.call('backup.scheduleRunNow'));
    expect(await c.app.call('backup.scheduleClear')).toMatchObject({ status: 'off' });
    await set(c);
    // Le mot de passe est au coffre du poste, sous la clé du module.
    expect(c.os.keys('backup/').some((k) => k.startsWith('backup/schedule-pw-'))).toBe(true);
    expect(JSON.stringify(answers)).not.toContain(PW);
    expect(readFileSync(c.settingsFile, 'utf8')).not.toContain(PW);
    expect(JSON.stringify(await c.app.call('history.list', { limit: 500 }))).not.toContain(PW);
    expect(anyFileHolds(env.settingsDir, PW)).toBeNull();
    expect(anyFileHolds(c.workspaceDir, PW)).toBeNull();
    // Aucune trace du mot de passe dans le nom des fichiers non plus.
    expect(files(c.dest).join('|')).not.toContain(PW);
  });

  it('refuse : dossier inexistant, relatif, dans l’espace ; mot de passe absent au premier réglage ; modification sans mot de passe', async () => {
    const c = await setup();
    await expect(set(c, { destination: join(env.root, 'absent') })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('n’existe pas') });
    await expect(set(c, { destination: 'dossier-relatif' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const inside = join(c.workspaceDir, 'files');
    mkdirSync(inside, { recursive: true });
    await expect(set(c, { destination: inside })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('en dehors') });
    await expect(set(c, { password: undefined })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('mot de passe') });
    await expect(set(c, { password: 'court' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await set(c);
    // Modifier le rythme sans ressaisir le mot de passe : le coffre le garde.
    const again = await set(c, { password: undefined, keep: 3 });
    expect(again).toMatchObject({ status: 'ready', passwordSet: true, settings: { keep: 3 } });
    // N invalide.
    await expect(set(c, { keep: 0 })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('refuse sans coffre utilisable, avec la marche à suivre ; sous risque accepté aussi', async () => {
    const c = await setup({ vault: 'none' });
    await expect(set(c)).rejects.toMatchObject({ code: 'VALIDATION', details: { vaultRequired: true }, message: expect.stringContaining('Coffre des secrets') });
    await c.app.call('vault.acceptRisk');
    await expect(set(c)).rejects.toMatchObject({ code: 'VALIDATION', details: { vaultRequired: true } });
    expect(existsSync(c.settingsFile)).toBe(false);
  });

  it('retrait : réglage et mot de passe retirés, fichiers déjà écrits intacts', async () => {
    const c = await setup();
    await set(c);
    c.clock.t += DAY;
    await c.app.call('backup.scheduleRunNow');
    const before = programmed(c.dest);
    expect(before).toHaveLength(1);
    const view = await c.app.call('backup.scheduleClear');
    expect(view).toMatchObject({ status: 'off', settings: null });
    expect(c.os.keys('backup/').filter((k) => k.includes('schedule-pw'))).toEqual([]);
    expect(programmed(c.dest)).toEqual(before);
    expect(await c.app.call('backup.freshness')).toMatchObject({ configured: false, stale: false });
  });
});

describe('passage', () => {
  it('trois échéances manquées → une seule sauvegarde, relisible avec le mot de passe, nom rendu et état écrit', async () => {
    const c = await setup();
    await set(c);
    expect(await runScheduleTick(c.app)).toBe('idle'); // l'échéance du jour est antérieure au réglage
    c.clock.t += 3 * DAY; // poste éteint trois jours
    expect(await runScheduleTick(c.app)).toBe('ran');
    const written = programmed(c.dest);
    expect(written).toHaveLength(1);
    const path = join(c.dest, written[0]!);
    expect((await c.app.call('backup.inspect', { path, password: PW })).valid).toBe(true);
    await expect(c.app.call('backup.inspect', { path, password: 'mauvais-mot-de-passe' })).rejects.toBeTruthy();
    // Rien de plus tant que la prochaine échéance n'est pas passée.
    expect(await runScheduleTick(c.app)).toBe('idle');
    c.clock.t += 6 * 60 * MIN;
    expect(await runScheduleTick(c.app)).toBe('idle');
    expect(programmed(c.dest)).toHaveLength(1);
    const view = await c.app.call('backup.scheduleGet');
    expect(view).toMatchObject({ status: 'ready', lastError: null, failureStreak: 0, lastFileName: written[0], passwordSet: true });
    expect(view.lastSuccessAt).toBe(new Date(c.clock.t - 6 * 60 * MIN).toISOString());
    // Le jour suivant, une nouvelle sauvegarde, sous un autre nom (jamais de remplacement).
    c.clock.t += DAY;
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect(programmed(c.dest)).toHaveLength(2);
    expect(new Set(programmed(c.dest)).size).toBe(2);
    // Journal : réussite tracée, sans le mot de passe.
    const actions = (await c.app.call('history.list', { limit: 100 })).map((e) => e.action);
    expect(actions).toContain('backup.schedule_set');
    expect(actions.filter((a) => a === 'backup.scheduled_created')).toHaveLength(2);
  });

  it('« sauvegarder maintenant » passe hors échéance ; deux fois le même instant : deux fichiers, aucun remplacé', async () => {
    const c = await setup();
    await set(c);
    const first = await c.app.call('backup.scheduleRunNow');
    expect(first).toMatchObject({ lastError: null, failureStreak: 0 });
    expect(first.lastSuccessAt).toBe(new Date(c.clock.t).toISOString());
    await c.app.call('backup.scheduleRunNow');
    const written = programmed(c.dest);
    expect(written).toHaveLength(2);
    expect(written.some((n) => / \(2\)\.posbackup$/.test(n))).toBe(true);
  });

  it('dossier retiré → échec lisible puis nouvelle tentative espacée, réussite au retour du dossier', async () => {
    const c = await setup();
    await set(c);
    c.clock.t += DAY;
    const away = `${c.dest}-retire`;
    renameSync(c.dest, away);
    expect(await runScheduleTick(c.app)).toBe('ran');
    let view = await c.app.call('backup.scheduleGet');
    expect(view.lastError).toMatchObject({ kind: 'destination', message: expect.stringContaining('introuvable') });
    expect(view.failureStreak).toBe(1);
    expect(view.lastSuccessAt).toBeNull();
    // Pas de nouvelle tentative avant 30 minutes.
    c.clock.t += 10 * MIN;
    expect(await runScheduleTick(c.app)).toBe('idle');
    renameSync(away, c.dest);
    c.clock.t += 25 * MIN;
    expect(await runScheduleTick(c.app)).toBe('ran');
    view = await c.app.call('backup.scheduleGet');
    expect(view).toMatchObject({ lastError: null, failureStreak: 0 });
    expect(view.lastSuccessAt).not.toBeNull();
    expect(programmed(c.dest)).toHaveLength(1);
    const events = await c.app.call('history.list', { limit: 100 });
    expect(events.find((e) => e.action === 'backup.schedule_failed')).toBeTruthy();
    expect(JSON.stringify(events)).not.toContain(PW);
  });

  it('rotation N = 2 : n’efface ni la sauvegarde manuelle ni un fichier étranger, seulement les programmées en trop', async () => {
    const c = await setup();
    const manual = (await c.app.call('backup.create', { destination: join(c.dest, 'Manuelle.posbackup'), password: PW })).path;
    writeFileSync(join(c.dest, 'photo-de-vacances.jpg'), 'pas une sauvegarde');
    writeFileSync(join(c.dest, 'Espace de test 2020-01-01 (programmée).posbackup'), 'nom ressemblant, jamais écrit par la programmation');
    await set(c, { keep: 2 });
    for (let i = 0; i < 4; i++) {
      c.clock.t += DAY;
      expect(await runScheduleTick(c.app)).toBe('ran');
    }
    const ours = (await c.app.call('backup.scheduleGet')).lastFileName;
    const left = files(c.dest);
    expect(left).toContain('Manuelle.posbackup');
    expect(left).toContain('photo-de-vacances.jpg');
    expect(left).toContain('Espace de test 2020-01-01 (programmée).posbackup');
    expect(existsSync(manual)).toBe(true);
    // Deux programmées restent, la dernière en fait partie ; aucun reste de mise à l'écart.
    const mine = left.filter((n) => n.startsWith('Espace de test 2026-'));
    expect(mine).toHaveLength(2);
    expect(mine).toContain(ours);
    expect(left.filter((n) => n.startsWith('.efface-'))).toEqual([]);
    expect((await c.app.call('history.list', { limit: 100 })).filter((e) => e.action === 'backup.pruned')).toHaveLength(2);
  });

  it('sans N : tout est gardé', async () => {
    const c = await setup();
    await set(c, { keep: null });
    for (let i = 0; i < 4; i++) {
      c.clock.t += DAY;
      await runScheduleTick(c.app);
    }
    expect(programmed(c.dest)).toHaveLength(4);
  });

  it('refuse « sauvegarder maintenant » sans réglage', async () => {
    const c = await setup();
    await expect(c.app.call('backup.scheduleRunNow')).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await runScheduleTick(c.app)).toBe('idle');
  });
});

describe('coffre verrouillé', () => {
  it('rien n’est sauvegardé ni compté en échec tant que le coffre est verrouillé ; reprise au déverrouillage', async () => {
    const c = await setup({ vault: 'none' });
    await c.app.call('vault.create', { password: 'coffre-de-test-solide-1' });
    await set(c);
    c.clock.t += DAY;
    await c.app.call('vault.lock');
    expect(await runScheduleTick(c.app)).toBe('idle');
    const locked = await c.app.call('backup.scheduleGet');
    expect(locked).toMatchObject({ status: 'vault-locked', vault: 'locked', passwordSet: null, lastAttemptAt: null, lastError: null, failureStreak: 0 });
    expect(locked.statusMessage).toContain('verrouillé');
    expect(programmed(c.dest)).toEqual([]);
    await expect(c.app.call('backup.scheduleRunNow')).rejects.toMatchObject({ details: { vaultLocked: true } });
    // Réglage refusé aussi, avec l'erreur de déverrouillage.
    await expect(set(c)).rejects.toMatchObject({ details: { vaultLocked: true } });
    await c.app.call('vault.unlock', { password: 'coffre-de-test-solide-1' });
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect(programmed(c.dest)).toHaveLength(1);
  });
});

describe('réglage d’un autre poste ou d’un espace déplacé', () => {
  const rewrite = (c: Ctx, edit: (entry: Record<string, unknown>) => void) => {
    const data = JSON.parse(readFileSync(c.settingsFile, 'utf8')) as { workspaces: Record<string, Record<string, unknown>> };
    for (const e of Object.values(data.workspaces)) edit(e);
    writeFileSync(c.settingsFile, JSON.stringify(data));
  };

  it('autre poste ou espace déplacé : état dit à l’écran, aucune sauvegarde', async () => {
    const c = await setup();
    await set(c);
    c.clock.t += DAY;
    rewrite(c, (e) => (e.host = 'AUTRE-POSTE'));
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ status: 'other-host' });
    expect(await runScheduleTick(c.app)).toBe('idle');
    await expect(c.app.call('backup.scheduleRunNow')).rejects.toMatchObject({ code: 'VALIDATION' });
    rewrite(c, (e) => {
      e.host = hostname();
      e.workspaceDir = join(env.root, 'ailleurs');
    });
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ status: 'moved' });
    expect(await runScheduleTick(c.app)).toBe('idle');
    expect(programmed(c.dest)).toEqual([]);
  });

  it('réglage illisible : signalé, jamais d’échec ni de sauvegarde', async () => {
    const c = await setup();
    await set(c);
    writeFileSync(c.settingsFile, '{ pas du json');
    const view = await c.app.call('backup.scheduleGet');
    expect(view).toMatchObject({ status: 'unreadable', settings: null });
    expect(await runScheduleTick(c.app)).toBe('idle');
    // Refaire le réglage lève l'indication.
    await set(c);
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ status: 'ready' });
  });
});

describe('équipe', () => {
  it('seul l’administrateur règle et lance ; un autre compte, même administrateur, ne déclenche pas la sauvegarde d’un autre', async () => {
    const c = await setup();
    const owner = (await c.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await set(c);
    // Compte sans droit d'administration : refus par la règle par défaut, pour chaque méthode.
    const bob = await c.app.call('access.createAccount', { name: 'Bob' });
    const reader = await c.app.call('access.createRole', { name: 'Lecteur', fromPreset: 'contributeur' });
    await c.app.call('access.assign', { accountId: bob.id, roleId: reader.id, scope: { kind: 'workspace' } });
    await c.app.call('access.selectAccount', { accountId: bob.id });
    for (const m of ['backup.scheduleGet', 'backup.scheduleRunNow', 'backup.scheduleClear', 'backup.freshness'] as const) {
      await expect(c.app.call(m)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    await expect(set(c, { password: undefined })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    c.clock.t += DAY;
    expect(await runScheduleTick(c.app)).toBe('idle');
    expect(programmed(c.dest)).toEqual([]);
    // Deuxième administrateur : peut lire l'état (autre compte), pas déclencher.
    await c.app.call('access.selectAccount', { accountId: owner.id });
    const carol = await c.app.call('access.createAccount', { name: 'Carol' });
    const adminRole = (await c.app.call('access.roles'))[0]!;
    await c.app.call('access.assign', { accountId: carol.id, roleId: adminRole.id, scope: { kind: 'workspace' } });
    await c.app.call('access.selectAccount', { accountId: carol.id });
    const view = await c.app.call('backup.scheduleGet');
    expect(view).toMatchObject({ status: 'other-account' });
    expect(view.statusMessage).toContain('autre compte');
    expect(await runScheduleTick(c.app)).toBe('idle');
    expect(programmed(c.dest)).toEqual([]);
    await expect(c.app.call('backup.scheduleRunNow')).rejects.toMatchObject({ code: 'VALIDATION' });
    // Le compte qui a programmé reprend la main : la sauvegarde manquée est faite.
    await c.app.call('access.selectAccount', { accountId: owner.id });
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect(programmed(c.dest)).toHaveLength(1);
  });
});

describe('messages de rotation à l’écran (D-30, O-8 et O-11)', () => {
  type Raw = { workspaces: Record<string, { files: Array<Record<string, unknown>>; keep: number | null }> };
  const edit = (c: Ctx, change: (e: Raw['workspaces'][string]) => void) => {
    const data = JSON.parse(readFileSync(c.settingsFile, 'utf8')) as Raw;
    for (const e of Object.values(data.workspaces)) change(e);
    writeFileSync(c.settingsFile, JSON.stringify(data));
  };

  it('entrées gelées après une incohérence de dates : nombre exact à la lecture, rien écrit ni effacé, rotation inchangée', async () => {
    const c = await setup();
    await set(c, { keep: 2 });
    for (let i = 0; i < 2; i++) {
      c.clock.t += DAY;
      expect(await runScheduleTick(c.app)).toBe('ran');
    }
    expect(await c.app.call('backup.scheduleGet')).not.toHaveProperty('frozenCount');
    // La plus ancienne porte une date postérieure aux suivantes : elle est gelée (incohérence d'ordre).
    edit(c, (e) => (e.files[0]!.createdAt = new Date(c.clock.t + 30 * DAY).toISOString()));
    const before = readFileSync(c.settingsFile, 'utf8');
    const names = files(c.dest);
    const view = await c.app.call('backup.scheduleGet');
    expect(view.frozenCount).toBe(1);
    expect(view).not.toHaveProperty('listFullCount');
    // Passage à blanc : ni écriture du réglage, ni effacement.
    expect(readFileSync(c.settingsFile, 'utf8')).toBe(before);
    expect(files(c.dest)).toEqual(names);
    // La rotation ne change pas : la gelée n'est jamais effacée, les suivantes tournent.
    for (let i = 0; i < 2; i++) {
      c.clock.t += DAY;
      expect(await runScheduleTick(c.app)).toBe('ran');
    }
    expect(programmed(c.dest)).toHaveLength(3);
    expect((await c.app.call('backup.scheduleGet')).frozenCount).toBe(1);
    // Sans rotation (tout garder), rien à dire.
    await set(c, { keep: null, password: undefined });
    expect(await c.app.call('backup.scheduleGet')).not.toHaveProperty('frozenCount');
  });

  it('liste de 200 atteinte avec « garder N » : le message porte le nombre exact ; pas en dessous ni sans N', async () => {
    const c = await setup();
    await set(c, { keep: 2 });
    c.clock.t += DAY;
    expect(await runScheduleTick(c.app)).toBe('ran');
    const real = (JSON.parse(readFileSync(c.settingsFile, 'utf8')) as Raw);
    const last = Object.values(real.workspaces)[0]!.files.at(-1)!;
    const fill = (n: number) =>
      edit(c, (e) => {
        const old = Array.from({ length: n - 1 }, (_, i) => ({
          ...last,
          name: `ancienne-${i}.posbackup`,
          createdAt: new Date(c.clock.t - (n + 5 - i) * DAY).toISOString(),
          salt: `sel-${i}`,
          noncePrefix: `nonce-${i}`,
        }));
        e.files = [...old, last];
      });
    fill(SCHEDULE_FILES_MAX - 1);
    expect(await c.app.call('backup.scheduleGet')).not.toHaveProperty('listFullCount');
    fill(SCHEDULE_FILES_MAX);
    const view = await c.app.call('backup.scheduleGet');
    expect(view.listFullCount).toBe(SCHEDULE_FILES_MAX);
    expect(view).not.toHaveProperty('frozenCount');
    edit(c, (e) => (e.keep = null));
    expect(await c.app.call('backup.scheduleGet')).not.toHaveProperty('listFullCount');
  });
});

describe('droit perdu (not-allowed)', () => {
  it('le compte programmateur perd le droit de sauvegarder : état « suspendue », passage refusé, refus tracé une seule fois par heure', async () => {
    const c = await setup();
    const owner = (await c.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const [adminRole] = await c.app.call('access.roles');
    const carol = await c.app.call('access.createAccount', { name: 'Carol' });
    const role = await c.app.call('access.createRole', { name: 'Programmeuse', fromRole: adminRole!.id });
    await c.app.call('access.assign', { accountId: carol.id, roleId: role.id, scope: { kind: 'workspace' } });
    await c.app.call('access.selectAccount', { accountId: carol.id });
    await set(c);
    c.clock.t += DAY;
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ status: 'ready' });
    // Le propriétaire retire à ce rôle le droit de créer des sauvegardes ; Carol garde la lecture et le lancement du réglage.
    await c.app.call('access.selectAccount', { accountId: owner.id });
    const cap = (method: string) => ({ grant: { kind: 'capability', method }, scope: { kind: 'workspace' } }) as const;
    await c.app.call('access.updateRole', { id: role.id, rev: role.rev, permissions: [cap('backup.scheduleGet'), cap('backup.scheduleRunNow')] });
    await c.app.call('access.selectAccount', { accountId: carol.id });
    // Le contrôle du droit n'est refait qu'une fois par heure (le minuteur passe toutes les 5 minutes) : on compte ses appels.
    const checks = vi.spyOn(c.app, 'checkAccess');
    const asked = () => checks.mock.calls.filter((a) => a[0] === 'backup.create').length;
    const view = await c.app.call('backup.scheduleGet');
    expect(view).toMatchObject({ status: 'not-allowed' });
    expect(view.statusMessage).toContain('pas le droit');
    expect(await runScheduleTick(c.app)).toBe('idle');
    await expect(c.app.call('backup.scheduleRunNow')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(programmed(c.dest)).toEqual([]);
    const first = asked();
    expect(first).toBe(1);
    c.clock.t += 20 * MIN;
    expect(await runScheduleTick(c.app)).toBe('idle');
    expect(asked()).toBe(first);
    c.clock.t += 61 * MIN;
    expect(await runScheduleTick(c.app)).toBe('idle');
    expect(asked()).toBe(first + 1);
    // Le refus est inscrit au Journal (lu par le propriétaire), pas de sauvegarde.
    await c.app.call('access.selectAccount', { accountId: owner.id });
    const denials = (await c.app.call('history.list', { limit: 500 })).filter((e) => e.action === 'access.denied');
    expect(denials.length).toBeGreaterThanOrEqual(1);
    await c.app.call('access.selectAccount', { accountId: carol.id });
    expect(programmed(c.dest)).toEqual([]);
    // Le droit revient : la sauvegarde manquée est faite.
    await c.app.call('access.selectAccount', { accountId: owner.id });
    await c.app.call('access.updateRole', { id: role.id, rev: (await c.app.call('access.roles')).find((r) => r.id === role.id)!.rev, permissions: [{ grant: { kind: 'all' }, scope: { kind: 'workspace' } }] });
    await c.app.call('access.selectAccount', { accountId: carol.id });
    // Le refus mémorisé court jusqu'à la fin de l'heure, puis la sauvegarde manquée est faite.
    c.clock.t += 61 * MIN;
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect(programmed(c.dest)).toHaveLength(1);
  });
});

describe('fraîcheur (bandeau)', () => {
  it('muette sans réglage ; s’allume après plus de 7 jours sans réussite ; s’éteint à la réussite', async () => {
    const c = await setup();
    expect(await c.app.call('backup.freshness')).toEqual({ configured: false, lastSuccessAt: null, daysSince: null, thresholdDays: 7, stale: false });
    await set(c);
    c.clock.t += 7 * DAY - MIN;
    expect(await c.app.call('backup.freshness')).toMatchObject({ configured: true, stale: false });
    c.clock.t += 2 * MIN;
    expect(await c.app.call('backup.freshness')).toMatchObject({ configured: true, stale: true, daysSince: 7, lastSuccessAt: null });
    await c.app.call('backup.scheduleRunNow');
    expect(await c.app.call('backup.freshness')).toMatchObject({ stale: false, daysSince: 0 });
    c.clock.t += 8 * DAY;
    expect(await c.app.call('backup.freshness')).toMatchObject({ stale: true, daysSince: 8 });
  });
});

describe('minuteur de l’application de bureau', () => {
  it('premier passage 2 minutes après l’ouverture de l’espace', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval'] });
    const c = await setup({ desktop: true });
    await set(c);
    c.clock.t += DAY;
    // Réouverture de l'espace : le minuteur du premier passage repart.
    await c.app.closeWorkspace();
    await c.app.openWorkspace(c.workspaceDir);
    await vi.advanceTimersByTimeAsync(2 * MIN - 1000);
    expect(programmed(c.dest)).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(2000);
    await vi.waitFor(() => expect(programmed(c.dest)).toHaveLength(1), { timeout: 20_000, interval: 100 });
  });

  it('application hors bureau : aucun minuteur', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval'] });
    const c = await setup({ desktop: false });
    await set(c);
    c.clock.t += DAY;
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(programmed(c.dest)).toEqual([]);
  });
});
