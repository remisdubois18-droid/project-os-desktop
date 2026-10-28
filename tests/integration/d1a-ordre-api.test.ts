/**
 * D1A — ordre manuel des cartes, API réelle (UC-16, UC-10, UC-11, UC-37, UC-42) : `items.create` pose un rang, `items.reorder`
 * change la place d'une carte sans toucher à son contenu, `items.transition` accepte un rang facultatif ; droits, Journal,
 * export, sauvegarde et relance.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { findPreset } from '../../src/core/access/presets';
import { DESIGNATED_WRITES } from '../../src/core/access/partial-write';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { journalActionText } from '../../src/core/journal/action-labels';
import { compareItemsByRank, rankBetween } from '../../src/core/domain/rank';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { newId } from '../../src/core/domain/ids';
import { describeItemEvent } from '../../src/renderer/features/projects/history-text';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet test', code: 'PT', methodKey: 'builtin.simple' })).id;
});
afterEach(() => {
  vi.useRealTimers();
  env.cleanup();
});

const action = (title: string, pid = projectId) => app.call('items.create', { projectId: pid, typeKey: 'action', title });
/** Les cartes dans l'ordre du tableau (même tri que l'écran). */
const board = async (pid = projectId): Promise<Item[]> => (await app.call('items.list', { projectId: pid })).sort(compareItemsByRank);
const refs = async (pid = projectId) => (await board(pid)).map((i) => i.ref);
const events = async (id: string) => app.call('history.list', { entityId: id });

describe('items.create pose un rang (UC-42)', () => {
  it('chaque carte neuve arrive après les autres, même horloge figée (égalité tranchée par le numéro)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-28T10:00:00.000Z'));
    const a = await action('a');
    const b = await action('b');
    const c = await action('c');
    expect(a.rank).toMatch(/^[0-9A-Za-z]{11}$/);
    expect(a.rank! < b.rank! && b.rank! < c.rank!).toBe(true);
    vi.setSystemTime(new Date('2026-10-28T10:00:05.000Z'));
    const d = await action('d');
    expect(c.rank! < d.rank!).toBe(true);
    expect(await refs()).toEqual(['A-1', 'A-2', 'A-3', 'A-4']);
  });
});

describe('items.reorder', () => {
  it('change la place dans items.list triée comme l’écran ; état, rev, dates et auteur inchangés ; un événement sans valeur de rang', async () => {
    const [a1, a2, a3] = [await action('un'), await action('deux'), await action('trois')];
    const before = await app.call('items.get', { id: a3.id });
    const out = await app.call('items.reorder', { id: a3.id, rank: rankBetween(null, a1.rank!) });
    expect(await refs()).toEqual(['A-3', 'A-1', 'A-2']);
    expect(out).toMatchObject({ id: a3.id, state: before.state, rev: before.rev, updatedAt: before.updatedAt, updatedBy: before.updatedBy });
    const after = await app.call('items.get', { id: a3.id });
    expect({ ...after, rank: undefined }).toEqual({ ...before, rank: undefined });
    expect(after.rank).not.toBe(before.rank);
    const ev = (await events(a3.id))[0]!;
    expect(ev).toMatchObject({ action: 'reordered', entityKind: 'item', entityId: a3.id, changes: [], data: { ref: 'A-3' } });
    expect(JSON.stringify(ev)).not.toContain(after.rank!);
    // entre deux voisines : A-2 passe entre A-3 et A-1
    await app.call('items.reorder', { id: a2.id, rank: rankBetween(after.rank!, a1.rank!) });
    expect(await refs()).toEqual(['A-3', 'A-2', 'A-1']);
  });

  it('même rang : aucune écriture, aucun événement', async () => {
    const a = await action('un');
    const n = (await events(a.id)).length;
    const out = await app.call('items.reorder', { id: a.id, rank: a.rank! });
    expect(out.rank).toBe(a.rank);
    expect((await events(a.id)).length).toBe(n);
  });

  it('refuse une forme invalide (VALIDATION, français) sans rien écrire', async () => {
    const a = await action('un');
    const n = (await events(a.id)).length;
    for (const rank of ['', 'x'.repeat(129), 'é', 'ab-c', 'a b']) {
      const e = await app.call('items.reorder', { id: a.id, rank }).catch((x) => x);
      expect(e, JSON.stringify(rank)).toMatchObject({ code: 'VALIDATION' });
      expect(String(e.message) + JSON.stringify(e.details ?? '')).toMatch(/rang|signe|lettre|chiffre|caractère/i);
    }
    await expect(app.call('items.reorder', { id: a.id, rank: 'abc', extra: 1 } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('items.get', { id: a.id })).rank).toBe(a.rank);
    expect((await events(a.id)).length).toBe(n);
  });

  it('refuse un élément supprimé, inconnu, ou un projet clôturé / archivé : rien n’est écrit', async () => {
    const a = await action('un');
    const gone = await action('deux');
    await app.call('items.delete', { id: gone.id, rev: gone.rev });
    await expect(app.call('items.reorder', { id: gone.id, rank: 'zz' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await expect(app.call('items.reorder', { id: 'inconnu', rank: 'zz' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const refused = async () => {
      const e = await app.call('items.reorder', { id: a.id, rank: 'zz' }).catch((x) => x);
      expect(e).toMatchObject({ code: 'FORBIDDEN' });
      expect(e.message).toMatch(/clôturé ou archivé/);
    };
    const closed = await app.call('projects.close', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev, kind: 'approved', comment: 'Essai' });
    await refused();
    await app.call('projects.archive', { id: projectId, rev: closed.rev });
    await refused();
    expect((await app.call('items.get', { id: a.id })).rank).toBe(a.rank);
    expect((await events(a.id)).map((x) => x.action)).toEqual(['created']);
  });
});

/** Méthode d'essai publiée par l'API : « Enregistrer la décision » est dérogeable (conditions : décideur et date). */
async function publishDerogableMethod(): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.d1a', name: 'Méthode d’essai D1A' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  const wf = def.workflows.find((w) => w.key === 'decision')!;
  wf.transitions!.find((t) => t.to === 'prise')!.derogable = true;
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return (await app.call('projects.create', { name: 'Projet dérogations', methodKey: 'test.d1a' })).id;
}

describe('items.transition avec rang', () => {
  it('état et rang changent ensemble ; événement transitioned inchangé ; crochets appelés', async () => {
    const [a1, a2] = [await action('un'), await action('deux')];
    const before = await app.call('items.get', { id: a2.id });
    const rank = rankBetween(null, a1.rank!);
    const out = await app.call('items.transition', { id: a2.id, rev: before.rev, to: 'en_cours', rank });
    expect(out).toMatchObject({ state: 'en_cours', rank, rev: before.rev + 1 });
    const ev = (await events(a2.id))[0]!;
    expect(ev).toMatchObject({ action: 'transitioned', changes: [{ field: 'state', before: 'a_faire', after: 'en_cours' }], data: { ref: 'A-2', comment: null } });
    expect(Object.keys(ev.data as object).sort()).toEqual(['comment', 'ref']);
    expect(JSON.stringify(ev)).not.toContain(rank);
    // sans rang : la carte garde le sien
    const t = await app.call('items.transition', { id: a1.id, rev: a1.rev, to: 'en_cours' });
    expect(t.rank).toBe(a1.rank);
  });

  it('transition refusée (commentaire manquant, condition) : ni état ni rang ne changent', async () => {
    const d = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choix' });
    const rank = rankBetween(null, d.rank!);
    await expect(app.call('items.transition', { id: d.id, rev: d.rev, to: 'abandonnee', rank })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
    await expect(app.call('items.transition', { id: d.id, rev: d.rev, to: 'prise', rank })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
    const now = await app.call('items.get', { id: d.id });
    expect(now).toMatchObject({ state: 'a_instruire', rank: d.rank, rev: d.rev });
    // avec le commentaire : passe, au rang demandé
    const ok = await app.call('items.transition', { id: d.id, rev: d.rev, to: 'abandonnee', rank, comment: 'Plus d’actualité' });
    expect(ok).toMatchObject({ state: 'abandonnee', rank });
  });

  it('avec dérogation et rang : tracée comme aujourd’hui, rang posé', async () => {
    const pid = await publishDerogableMethod();
    const d = await app.call('items.create', { projectId: pid, typeKey: 'decision', title: 'Choix' });
    const rank = rankBetween(null, d.rank!);
    await expect(app.call('items.transition', { id: d.id, rev: d.rev, to: 'prise', rank })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED', details: { derogable: true } });
    const ok = await app.call('items.transition', { id: d.id, rev: d.rev, to: 'prise', rank, derogation: { reason: 'Validé en séance' } });
    expect(ok).toMatchObject({ state: 'prise', rank });
    const ev = (await events(d.id))[0]!;
    expect(ev.data).toMatchObject({ comment: 'Validé en séance', derogation: { reason: 'Validé en séance' } });
  });

  it('refuse un rang mal formé sans rien changer', async () => {
    const a = await action('un');
    await expect(app.call('items.transition', { id: a.id, rev: a.rev, to: 'en_cours', rank: 'é' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('items.get', { id: a.id })).toMatchObject({ state: 'a_faire', rev: a.rev });
  });
});

describe('droits en équipe', () => {
  it('Contributeur réordonne ; Valideur change de colonne avec un rang mais ne réordonne pas ; Observateur refusé ; lecture partielle refusée par défaut', async () => {
    const team = env.makeApp({ settingsDir: join(env.root, 'reglages-eq'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Camille', secrets: new MemorySecretStore() });
    try {
      await team.call('workspace.create', { directory: join(env.root, 'espaces', 'eq'), name: 'Équipe' });
      const pid = (await team.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
      const a1 = await team.call('items.create', { projectId: pid, typeKey: 'action', title: 'un' });
      const a2 = await team.call('items.create', { projectId: pid, typeKey: 'action', title: 'deux' });
      const camille = (await team.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
      const accounts: Record<string, string> = {};
      for (const [name, preset] of [['Cora', 'contributeur'], ['Val', 'valideur'], ['Obs', 'observateur']] as const) {
        await team.call('access.selectAccount', { accountId: camille.id });
        const acc = await team.call('access.createAccount', { name });
        const role = await team.call('access.createRole', { name: `${preset} (${name})`, permissions: [...findPreset(preset)!.permissions] as AccessPermission[] });
        await team.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
        accounts[name] = acc.id;
      }
      const as = (name: string) => team.call('access.selectAccount', { accountId: accounts[name]! });
      const up = rankBetween(null, a1.rank!);

      await as('Cora');
      await expect(team.call('items.reorder', { id: a2.id, rank: up })).resolves.toMatchObject({ id: a2.id, rank: up });

      await as('Val');
      const fresh = await team.call('items.get', { id: a1.id });
      await expect(team.call('items.reorder', { id: a1.id, rank: rankBetween(null, up) })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(team.call('items.transition', { id: a1.id, rev: fresh.rev, to: 'en_cours', rank: rankBetween(null, up) })).resolves.toMatchObject({ state: 'en_cours' });

      await as('Obs');
      await expect(team.call('items.reorder', { id: a1.id, rank: 'zz' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      const o = await team.call('items.get', { id: a1.id });
      await expect(team.call('items.transition', { id: a1.id, rev: o.rev, to: 'fait', rank: 'zz' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    } finally {
      team.dispose();
    }
    // Lecture partielle : la liste fermée des écritures permises sur une action désignée ne contient pas le changement de place.
    expect(DESIGNATED_WRITES.has('items.reorder')).toBe(false);
    expect(DESIGNATED_WRITES.has('items.transition')).toBe(true);
  });
});

describe('Journal et historique', () => {
  it('dit « Changement de place » / « Carte déplacée dans sa colonne », jamais l’action brute', async () => {
    const [a1, a2] = [await action('un'), await action('deux')];
    await app.call('items.reorder', { id: a2.id, rank: rankBetween(null, a1.rank!) });
    expect(journalActionText('reordered', 'item')).toBe('Changement de place');
    const method = await app.call('methods.get', { key: 'builtin.simple', version: '1.3.0' });
    const ev = (await events(a2.id))[0]!;
    const detail = describeItemEvent(ev, method.definition.objectTypes.find((t) => t.key === 'action'), method, 'action');
    expect(detail).toBe('Carte déplacée dans sa colonne');
    const all = await app.call('history.list', { projectId, limit: 50 });
    expect(all.some((e) => e.action === 'reordered')).toBe(true);
    const row = (await app.call('portfolio.overview', { today: '2026-10-28' })).rows.find((r: { projectId: string }) => r.projectId === projectId)!;
    expect(row.lastActivity?.summary).toBe('Changement de place : A-2 « deux »');
  });
});

describe('export, sauvegarde, relance', () => {
  it('l’export garde les rangs ; un espace fermé puis rouvert garde l’ordre', async () => {
    const [a1, a2, a3] = [await action('un'), await action('deux'), await action('trois')];
    await app.call('items.reorder', { id: a3.id, rank: rankBetween(null, a1.rank!) });
    await app.call('items.reorder', { id: a1.id, rank: rankBetween(a2.rank!, null) });
    const order = await refs();
    const dest = join(env.root, 'export.json');
    await app.call('backup.exportData', { destination: dest, password: 'mot-de-passe-de-test' });
    const doc = JSON.parse((await decryptPayload(dest, { password: 'mot-de-passe-de-test' })).plain.toString('utf8'));
    const exported = (doc.items as Item[]).filter((i) => i.projectId === projectId).sort(compareItemsByRank).map((i) => i.ref);
    expect(exported).toEqual(order);
    expect((doc.items as Item[]).every((i) => typeof i.rank === 'string' && i.rank.length > 0)).toBe(true);

    app.dispose();
    const app2 = env.makeApp();
    await app2.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    const again = (await app2.call('items.list', { projectId })).sort(compareItemsByRank).map((i) => i.ref);
    expect(again).toEqual(order);
  });
});

describe('rejeu d’une opération reçue', () => {
  it('un rang mal formé est refusé sans rien écrire et sans arrêter la suite ; un rang valide est rejoué', async () => {
    env.cleanup();
    env = testEnv();
    const contexts = new Map<string, ModuleContext>();
    const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
      m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
    );
    const team = env.makeApp({ settingsDir: join(env.root, 'reglages-rj'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Camille', secrets: new MemorySecretStore(), modules });
    await team.call('workspace.create', { directory: join(env.root, 'espaces', 'rj'), name: 'Rejeu' });
    const pid = (await team.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const a = await team.call('items.create', { projectId: pid, typeKey: 'action', title: 'un' });
    const camille = (await team.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const replay = (rank: string) =>
      contexts.get('sync')!.capture.replay({ id: newId(), method: 'items.reorder', params: { id: a.id, rank }, createdIds: [], accountId: camille.id, accountName: 'Camille', source: 'received', scopes: [{ kind: 'project', projectId: pid }] });
    const bad = await replay('é-forgé');
    expect(bad).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
    expect((await team.call('items.get', { id: a.id })).rank).toBe(a.rank);
    expect((await team.call('history.list', { entityId: a.id })).map((e) => e.action)).toEqual(['created']);
    // La suite n'est pas arrêtée : un rang valide, rejoué ensuite, s'applique.
    const good = rankBetween(null, a.rank!);
    expect(await replay(good)).toMatchObject({ ok: true });
    expect((await team.call('items.get', { id: a.id })).rank).toBe(good);
    // Une valeur absurde mais valide ne touche que cette carte.
    const b = await team.call('items.create', { projectId: pid, typeKey: 'action', title: 'deux' });
    expect(await replay('z'.repeat(128))).toMatchObject({ ok: true });
    expect((await team.call('items.get', { id: b.id })).rank).toBe(b.rank);
    team.dispose();
  }, 60_000);
});
