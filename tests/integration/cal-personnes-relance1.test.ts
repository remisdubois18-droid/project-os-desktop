/**
 * CAL-c, relance 1 (D-156) — défauts confirmés à l'intégration, un essai par point, écrits ROUGES avant le correctif :
 * 1 sans compte choisi en équipe (aucun droit) ; 2 choix mémorisé protégé par un code, coffre vide (même refus que toute méthode) ;
 * 3 retour au mode individuel (la seule personne écrit les jours rattachés à un compte) ; 4 export anonymisé (identifiants `n:` des
 * personnes sans compte) ; 5 nom devenu celui d'un compte (D-156 (b), (c)) ; 7 écrire pour autrui exige de tout lire (D-156 (d)) ;
 * 11 opération `workcal.setPerson` forgée pour le compte d'un autre. Dates écrites en dur.
 */
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { WorkcalSpan } from '../../src/core/contracts/api/workcal';
import { calendarFor, calendarsOf } from '../../src/core/domain/workcal-resolve';
import { isWorkday } from '../../src/core/domain/workdays';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});
const POSVAULT_TIMEOUT = 120_000;
const day = (d: string, part: WorkcalSpan['part'] = 'day'): WorkcalSpan => ({ from: d, to: d, part });
const empty = { rhythms: [], off: [], worked: [] };
const contexts = new Map<string, ModuleContext>();
const withContexts = (): BackendModule[] =>
  BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
const rowsOf = (a: BackendApp, t: string) => a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n;
const ids = (a: BackendApp) => a.requireSession().db.all<{ id: string }>('SELECT id FROM workcal_people').map((r) => r.id);

async function team(opts: { vault?: VaultManager } = {}) {
  env = testEnv();
  contexts.clear();
  const a = env.makeApp({ modules: withContexts(), ...(opts.vault ? { vault: opts.vault } : {}) });
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await a.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const paul = await a.call('access.createAccount', { name: 'Paul' });
  const sophie = await a.call('access.createAccount', { name: 'Sophie' });
  const role = await a.call('access.createRole', { name: 'Un projet', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: p.id } }] });
  for (const acc of [paul, sophie]) await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: p.id } });
  return { a, p, admin, paul, sophie };
}

describe('relance 1 — point 1 : sans compte choisi en mode équipe, aucun droit', () => {
  it('après « Quitter son compte » : ni écrire pour autrui, ni pour soi, ni lire ; rien n’est écrit', async () => {
    const { a, paul } = await team();
    await a.call('access.leaveAccount');
    const before = ids(a);
    await expect(a.call('workcal.setPerson', { account: null, name: 'Zoé', ...empty, off: [day('2031-03-10')] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(a.call('workcal.setPerson', { account: paul.id, name: null, ...empty, off: [day('2031-03-10')] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(a.call('workcal.get')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ids(a)).toEqual(before);
    expect(rowsOf(a, 'workcal_person_days')).toBe(0);
  });
  it('un compte choisi garde ses droits (non-régression)', async () => {
    const { a, admin } = await team();
    await a.call('access.leaveAccount');
    await a.call('access.selectAccount', { accountId: admin.id });
    expect(await a.call('workcal.setPerson', { account: null, name: 'Zoé', ...empty, off: [day('2031-03-10')] })).toMatchObject({ self: { admin: true } });
  });
});

describe('relance 1 — point 2 : choix mémorisé protégé, coffre vide', () => {
  it('l’Administrateur : `workcal.setPerson` et `workcal.get` refusent comme `access.createAccount` (missing-verifier)', async () => {
    env = testEnv();
    const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore() });
    const app = env.makeApp({ vault });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'equipe'), name: 'Équipe' });
    const ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    await app.call('access.setAccountCode', { accountId: ownerId, secret: 'code-proprietaire' });
    await app.call('vault.create', { password: 'autre coffre vide' });
    await expect(app.call('access.createAccount', { name: 'Intrus' })).rejects.toMatchObject({ details: { accountCode: 'missing-verifier' } });
    await expect(app.call('workcal.setPerson', { account: null, name: 'Zoé', ...empty })).rejects.toMatchObject({ details: { accountCode: 'missing-verifier' } });
    await expect(app.call('workcal.get')).rejects.toMatchObject({ details: { accountCode: 'missing-verifier' } });
    expect(rowsOf(app, 'workcal_people')).toBe(0);
  }, POSVAULT_TIMEOUT);

  // Un compte limité à un projet : sa décision à blanc est « non » partout, aucune méthode ordinaire ne lui est garantie : il faut le port
  // de session d'`access` (callerAccount). Correctif exact : Demande 24.
  it('un compte limité à un projet, protégé, coffre vide : refusé aussi (Demande 24, faite par ORCH, D-158)', async () => {
    env = testEnv();
    const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore() });
    const app = env.makeApp({ vault });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'equipe'), name: 'Équipe' });
    const p = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    await app.call('access.enableTeam', { confirm: true });
    const paul = await app.call('access.createAccount', { name: 'Paul' });
    const role = await app.call('access.createRole', { name: 'Un projet', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: p.id } }] });
    await app.call('access.assign', { accountId: paul.id, roleId: role.id, scope: { kind: 'project', projectId: p.id } });
    await app.call('access.setAccountCode', { accountId: paul.id, secret: 'code-paul' });
    await app.call('access.selectAccount', { accountId: paul.id, secret: 'code-paul' });
    await app.call('vault.create', { password: 'autre coffre vide' });
    await expect(app.call('workcal.get')).rejects.toMatchObject({ details: { accountCode: 'missing-verifier' } });
  }, POSVAULT_TIMEOUT);
});

describe('relance 1 — point 3 : retour au mode individuel', () => {
  it('la seule personne écrit les jours rattachés à un compte encore présent ; une seule ligne, lue par `calendarFor`', async () => {
    const { a, paul } = await team();
    await a.call('workcal.setPerson', { account: paul.id, name: null, ...empty, off: [day('2031-03-10')] });
    await a.call('access.disableTeam', { reason: 'retour au mode individuel' });
    const state = await a.call('workcal.setPerson', { account: paul.id, name: null, ...empty, off: [day('2031-03-10'), day('2031-03-11')] });
    expect(state.people.filter((p) => p.name === 'Paul')).toHaveLength(1);
    expect(state.people.find((p) => p.name === 'Paul')).toMatchObject({ account: paul.id, off: [day('2031-03-10'), day('2031-03-11')] });
    expect(ids(a).filter((i) => i.startsWith('n:'))).toEqual([]);
    const cal = calendarFor('Paul', calendarsOf(state));
    expect(isWorkday(cal.calendar, '2031-03-11')).toBe(false);
    // Un compte inconnu reste refusé en espace individuel.
    await expect(a.call('workcal.setPerson', { account: newId(), name: null, ...empty })).rejects.toMatchObject({ code: expect.stringMatching(/VALIDATION|NOT_FOUND/) });
  });
});

describe('relance 1 — point 4 : export anonymisé', () => {
  it('l’empreinte du vrai nom d’une personne sans compte n’est plus dans le fichier exporté', async () => {
    const { a } = await team();
    const name = 'Camille Durand';
    await a.call('workcal.setPerson', { account: null, name, ...empty, off: [day('2031-03-10')], rhythms: [{ from: '2031-01-01', rhythm: { weeks: [[1, 2].map((d) => ({ day: d, part: 'day' as const }))], anchor: null } }] });
    const fingerprint = `n:${createHash('sha256').update(name).digest('hex').slice(0, 16)}`;
    expect(ids(a)).toContain(fingerprint);
    const dir = join(env!.root, 'sorties');
    mkdirSync(dir, { recursive: true });
    const dest = join(dir, 'export.json');
    await a.call('backup.exportData', { destination: dest, password: 'mot-de-passe-de-test', privacy: { anonymizeOthers: true } });
    const raw = (await decryptPayload(dest, { password: 'mot-de-passe-de-test' })).plain.toString('utf8');
    expect(raw).not.toContain(name);
    expect(raw).not.toContain(fingerprint);
    expect(raw).not.toContain(fingerprint.slice(2));
    // Cohérence : la ligne des personnes, ses jours, son rythme et son événement portent le même pseudonyme.
    const tables = JSON.parse(raw).tables as { name: string; rows: Record<string, unknown>[] }[];
    const people = tables.find((t) => t.name === 'workcal_people')!.rows;
    const pseudo = String(people.find((r) => r.account === null)!.name);
    expect(pseudo).toMatch(/^Personne \d+$/);
    expect(String(people.find((r) => r.account === null)!.id)).toBe(pseudo);
    for (const r of tables.find((t) => t.name === 'workcal_person_days')!.rows) expect(String(r.person)).toBe(pseudo);
    for (const r of tables.find((t) => t.name === 'workcal_person_rhythms')!.rows) expect(String(r.person)).toBe(pseudo);
  });
});

describe('relance 1 — point 5 : une personne sans compte dont le nom devient celui d’un compte (D-156 (b), (c))', () => {
  it('la ligne reste modifiable et retirable par l’Administrateur ; seule la création par ce nom est refusée', async () => {
    const { a } = await team();
    await a.call('workcal.setPerson', { account: null, name: 'Clara', ...empty, off: [day('2031-03-10')] });
    await a.call('access.createAccount', { name: 'Clara' });
    const changed = await a.call('workcal.setPerson', { account: null, name: 'Clara', ...empty, off: [day('2031-03-10'), day('2031-03-12')] });
    expect(changed.people.find((p) => p.account === null && p.name === 'Clara')?.off).toEqual([day('2031-03-10'), day('2031-03-12')]);
    const gone = await a.call('workcal.setPerson', { account: null, name: 'Clara', ...empty });
    expect(gone.withdrawn.filter((w) => w.person === 'Clara')).toHaveLength(2);
    // Une ligne nouvelle par ce nom : refusée, rien n'est rattaché en silence.
    await expect(a.call('workcal.setPerson', { account: null, name: 'Clara', ...empty, off: [day('2031-04-01')] })).resolves.toBeDefined(); // même ligne (retirée) : rétablie, pas une création
    await a.call('access.createAccount', { name: 'Léo' });
    await expect(a.call('workcal.setPerson', { account: null, name: 'Léo', ...empty, off: [day('2031-04-01')] })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
  it('`calendarFor` : la personne à compte l’emporte sur la sans-compte de même nom, quel que soit l’ordre des lignes', () => {
    const team = { source: 'team' as const, rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null };
    const withAccount = { name: 'Clara', account: 'acc-clara', rhythm: null, rhythms: [], off: [day('2031-03-10')], worked: [] };
    const byName = { name: 'Clara', account: null, rhythm: null, rhythms: [], off: [day('2031-03-11')], worked: [] };
    for (const people of [[withAccount, byName], [byName, withAccount]]) {
      const r = calendarFor('Clara', calendarsOf({ team, people, project: null }));
      expect(isWorkday(r.calendar, '2031-03-10')).toBe(false);
      expect(isWorkday(r.calendar, '2031-03-11')).toBe(true);
    }
  });
});

describe('relance 1 — point 7 : écrire pour autrui exige de lire toutes les personnes (D-156 (d))', () => {
  it('`setTeam` sans `people` : pas `admin`, écriture pour autrui refusée sans nom ; écrire les siens reste permis', async () => {
    const { a, paul, sophie } = await team();
    const role = await a.call('access.createRole', { name: 'Équipe seule', permissions: [{ grant: { kind: 'capability', method: 'workcal.setTeam' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: paul.id, roleId: role.id, scope: { kind: 'workspace' } });
    await a.call('workcal.setPerson', { account: sophie.id, name: null, ...empty, off: [day('2031-03-10')] });
    await a.call('access.selectAccount', { accountId: paul.id });
    const state = await a.call('workcal.get');
    expect(state.self.admin).toBe(false);
    await expect(a.call('workcal.setPerson', { account: sophie.id, name: null, ...empty })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(a.call('workcal.setPerson', { account: null, name: 'Zoé', ...empty })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(a.call('workcal.setPerson', { account: paul.id, name: null, ...empty, off: [day('2031-05-05')] })).resolves.toBeDefined();
    expect((await a.call('workcal.get')).people.map((p) => p.name)).toEqual(['Paul']);
  });
});

describe('relance 1 — point 11 : opération forgée pour le compte d’un autre', () => {
  it('au point (source reçue) et en rejeu local : refusée, rien n’est écrit', async () => {
    const { a, paul, sophie } = await team();
    const sync = contexts.get('sync')!;
    const before = [rowsOf(a, 'workcal_people'), rowsOf(a, 'workcal_person_days'), rowsOf(a, 'workcal_person_rhythms')];
    const op = (extra: object) => ({
      id: newId(),
      method: 'workcal.setPerson',
      params: { account: sophie.id, name: null, ...empty, off: [day('2031-03-10')] },
      createdIds: [],
      accountId: paul.id,
      accountName: 'Paul',
      at: '2031-01-01T10:00:00Z',
      ...extra,
    });
    for (const extra of [{}, { source: 'received' as const, scopes: [{ kind: 'workspace' as const }] }]) {
      const res = await sync.capture.replay(op(extra));
      expect(res).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    }
    expect([rowsOf(a, 'workcal_people'), rowsOf(a, 'workcal_person_days'), rowsOf(a, 'workcal_person_rhythms')]).toEqual(before);
    // Contrôle : la même opération pour son propre compte est appliquée.
    const own = await sync.capture.replay({ ...op({ source: 'received' as const, scopes: [{ kind: 'workspace' as const }] }), params: { account: paul.id, name: null, ...empty, off: [day('2031-03-10')] } });
    expect(own).toMatchObject({ ok: true });
  });
});
