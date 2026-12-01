/**
 * EQUIPE-DROITS, étape 1b-suite, point 5, décision (j) de la coordination (D-274 ; UC-08, UC-36) : **le résumé d'un projet dans la liste
 * des projets ne compte que les éléments que le compte lit**. Un compte qui lit la fiche (« Lire un projet ») sans lire chaque élément
 * garde le résumé entier (nom, code, description, dates, auteurs) ; ses `counts` sont recomptés sur ses seuls éléments lus, comme le
 * résumé réduit. Avant : les nombres de tout le projet. Lecteur sans condition : réponse inchangée, sans décision ni lecture de plus.
 * Prénoms : Pia (« Lire un projet », « Lire un objet » sous « @moi » : 3 éléments sur 10), Léa (lit tout), Paul (lecture limitée au type
 * « action » : résumé réduit), Tia (fiche seule), Rémi (restaure les projets, lit sous « @moi »), Gus (invité d'un élément, lit la fiche).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import type { Condition } from '../../src/core/contracts/method';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
});

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const cap = (method: string): AccessPermission['grant'] => ({ kind: 'capability', method });
const ME: Condition = { op: 'eq', field: 'responsable', value: '@moi' };
const ZERO = { total: 0, todo: 0, active: 0, done: 0, cancelled: 0, none: 0 };

/** Invitations simulées (comme `access-reach.test.ts`) : comptes invités par objet. */
const guests = new Map<string, string[]>();
const guestsStub: BackendModule = { id: 'meetings-guests-stub', migrations: [], meetingGuests: { guestsOf: (_s, objectId) => guests.get(objectId) ?? [], guestDocument: () => null } };

/**
 * « Travaux » (code, description) : neuf actions et une décision. Trois actions nomment Pia (deux à faire, une terminée) ; les six
 * autres nomment Bruno (dont deux terminées et une annulée). « Vide » : aucun élément.
 */
async function world() {
  guests.clear();
  env = testEnv();
  const app = env.makeApp({ modules: [guestsStub, ...BACKEND_MODULES] });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const travaux = await app.call('projects.create', { name: 'Travaux', code: 'TRV', description: 'Réfection du local', methodKey: 'builtin.simple' });
  const vide = await app.call('projects.create', { name: 'Vide', methodKey: 'builtin.simple' });
  const action = async (title: string, responsable: string, to?: string) => {
    const item = await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title, fields: { responsable } });
    if (to) await app.call('items.transition', { id: item.id, rev: item.rev, to });
    return item;
  };
  const pia1 = await action('Pia 1', 'Pia');
  await action('Pia 2', 'Pia');
  await action('Pia 3', 'Pia', 'terminee');
  const bruno1 = await action('SECRET-1', 'Bruno');
  await action('SECRET-2', 'Bruno');
  await action('SECRET-3', 'Bruno');
  await action('SECRET-4', 'Bruno', 'terminee');
  await action('SECRET-5', 'Bruno', 'terminee');
  await action('SECRET-6', 'Bruno', 'annulee');
  await app.call('items.create', { projectId: travaux.id, typeKey: 'decision', title: 'SECRET-DEC' });
  const individual = await app.call('projects.list', {});
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[]) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  const pia = () => member('Pia', [{ grant: cap('projects.get'), scope: WS }, { grant: cap('items.list'), scope: WS }, { grant: cap('items.get'), scope: WS, rule: ME }]);
  const lea = () => member('Léa', [{ grant: READ, scope: WS }]);
  const full = (list: ProjectSummary[], id: string) => list.find((p) => p.id === id)!;
  return { app, travaux, vide, pia1, bruno1, individual, owner, member, pia, lea, full };
}

const denials = (app: BackendApp) => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
/** Aides privées du service des droits, observées sans changer leur réponse (le service est celui que les appels emploient). */
function spies(app: BackendApp) {
  const svc = accessService(app.requireSession()) as unknown as Record<'decideFor' | 'readableItemsOf', (...a: unknown[]) => unknown>;
  const decide = vi.spyOn(svc, 'decideFor');
  const readable = vi.spyOn(svc, 'readableItemsOf');
  return {
    itemDecisions: () => decide.mock.calls.filter(([method, target]) => method === 'items.get' && (target as { objectId?: string } | undefined)?.objectId !== undefined).length,
    readableReads: () => readable.mock.calls.length,
    reset: () => (decide.mockClear(), readable.mockClear()),
  };
}

describe('1b-suite, (j) : les compteurs d’un projet lu en partie ne comptent que les éléments lus', () => {
  it('Pia lit la fiche de « Travaux » et 3 de ses 10 éléments : nombres des 3 ; nom, code, description, dates et auteurs rendus ; aucun refus inscrit', async () => {
    const w = await world();
    await w.pia();
    const before = denials(w.app);
    // Témoin : sa liste d'éléments ne rend que les trois actions qui la nomment.
    const mine = await w.app.call('items.list', { projectId: w.travaux.id });
    expect(mine.map((i) => i.title).sort()).toEqual(['Pia 1', 'Pia 2', 'Pia 3']);
    const list = await w.app.call('projects.list', {});
    const whole = w.full(w.individual, w.travaux.id);
    // Témoin : les nombres du projet entier, que Pia ne doit pas recevoir.
    expect(whole.counts).toEqual({ total: 10, todo: 6, active: 0, done: 3, cancelled: 1, none: 0 });
    const seen = w.full(list, w.travaux.id);
    expect(seen.counts).toEqual({ total: 3, todo: 2, active: 0, done: 1, cancelled: 0, none: 0 });
    // Le reste du résumé est celui du projet, inchangé (elle lit la fiche).
    expect({ ...seen, counts: null }).toEqual({ ...whole, counts: null });
    expect(seen).toMatchObject({ name: 'Travaux', code: 'TRV', description: 'Réfection du local', createdBy: whole.createdBy });
    expect(seen.createdAt).not.toBe('');
    // Le projet sans élément : gardé, nombres à zéro, comme avant.
    expect(w.full(list, w.vide.id)).toEqual(w.full(w.individual, w.vide.id));
    // Le filtre d'état rend le même résumé.
    expect(w.full(await w.app.call('projects.list', { status: ['active'] }), w.travaux.id)).toEqual(seen);
    expect(denials(w.app)).toBe(before);
  });

  it('Léa (lit tout), l’administrateur et le poste seul : nombres des 10, réponse identique à celle d’avant', async () => {
    const w = await world();
    expect(await w.app.call('projects.list', {})).toEqual(w.individual);
    await w.lea();
    expect(await w.app.call('projects.list', {})).toEqual(w.individual);
    expect(w.full(await w.app.call('projects.list', {}), w.travaux.id).counts.total).toBe(10);
  });

  it('Paul (lecture limitée au type « action », sans « Lire un projet ») : résumé réduit inchangé, nombres de ses 9 actions', async () => {
    const w = await world();
    await w.member('Paul', [{ grant: READ, scope: { kind: 'type', typeKey: 'action' } }]);
    const list = await w.app.call('projects.list', {});
    expect(list.map((p) => p.name)).toEqual(['Travaux']);
    expect(list[0]).toMatchObject({ code: null, description: '', createdAt: '', createdBy: '', updatedAt: '', counts: { total: 9, todo: 5, active: 0, done: 3, cancelled: 1, none: 0 } });
  });

  it('Tia (fiche seule, aucun élément lu) : le projet reste dans sa liste, nombres à zéro, fiche rendue', async () => {
    const w = await world();
    await w.member('Tia', [{ grant: cap('projects.get'), scope: WS }]);
    const list = await w.app.call('projects.list', {});
    expect(list.map((p) => p.name).sort()).toEqual(['Travaux', 'Vide']);
    const seen = w.full(list, w.travaux.id);
    expect(seen.counts).toEqual(ZERO);
    expect(seen).toMatchObject({ code: 'TRV', description: 'Réfection du local' });
  });

  it('projet supprimé, rendu à qui le restaure : recompté de même (Rémi, « @moi » : 0 de 10 ; l’administrateur : 10)', async () => {
    const w = await world();
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    const current = await w.app.call('projects.get', { id: w.travaux.id });
    await w.app.call('projects.delete', { id: w.travaux.id, rev: current.project.rev });
    const trashedWhole = await w.app.call('projects.list', { deleted: 'only' });
    expect(trashedWhole.map((p) => [p.name, p.counts.total])).toEqual([['Travaux', 10]]);
    await w.member('Rémi', [{ grant: cap('projects.get'), scope: WS }, { grant: cap('projects.restore'), scope: WS }, { grant: cap('items.get'), scope: WS, rule: ME }]);
    const trashed = await w.app.call('projects.list', { deleted: 'only' });
    expect(trashed.map((p) => p.name)).toEqual(['Travaux']);
    expect(trashed[0]!.counts).toEqual(ZERO);
    expect(trashed[0]).toMatchObject({ code: 'TRV', deletedAt: trashedWhole[0]!.deletedAt });
  });

  it('Gus, invité d’un élément, lit la fiche : ses nombres ne dépassent jamais sa liste d’éléments', async () => {
    const w = await world();
    const gus = await w.member('Gus', [{ grant: cap('projects.get'), scope: WS }, { grant: cap('items.list'), scope: WS }]);
    guests.set(w.bruno1.id, [gus.id]);
    const mine = await w.app.call('items.list', { projectId: w.travaux.id });
    const seen = w.full(await w.app.call('projects.list', {}), w.travaux.id);
    expect(mine.map((i) => i.title)).toEqual(['SECRET-1']);
    expect(seen.counts.total).toBeLessThanOrEqual(mine.length);
    // Écart connu, dit au journal : la lecture dérivée « invité » n'entre pas dans le recompte (`readableItemsOf` ne lit que les
    // permissions du compte) — l'élément où Gus est invité n'est pas compté. Moins que sa liste, jamais plus.
    expect(seen.counts).toEqual(ZERO);
  });

  it('lecteur sans condition : aucune décision par élément, aucune lecture d’éléments de plus (raccourci) ; lecteur « @moi » : une lecture par projet', async () => {
    const w = await world();
    await w.lea();
    const probe = spies(w.app);
    await w.app.call('projects.list', {});
    expect(probe.itemDecisions()).toBe(0);
    expect(probe.readableReads()).toBe(0);
    await w.pia();
    probe.reset();
    await w.app.call('projects.list', {});
    // « Travaux » et « Vide » : une lecture des éléments lus chacun ; décisions seulement sur les éléments que sa règle peut viser.
    expect(probe.readableReads()).toBe(2);
    expect(probe.itemDecisions()).toBe(10);
  });

  it('charge : 20 projets de 500 éléments, lecteur « @moi » : `projects.list` sous 1 s', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const db = app.requireSession().db;
    for (let n = 0; n < 20; n++) {
      const p = await app.call('projects.create', { name: `Grand ${n}`, methodKey: 'builtin.simple' });
      const seed = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action 0', fields: { responsable: 'Carla' } });
      const row = db.get<Record<string, unknown>>('SELECT * FROM items WHERE id = ?', seed.id)!;
      const columns = Object.keys(row);
      const insert = `INSERT INTO items (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`;
      db.run('BEGIN');
      for (let i = 1; i < 500; i++) {
        const copy = { ...row, id: newId(), ref: `X-${n}-${i}`, title: `Action ${i}`, fields: JSON.stringify({ responsable: i % 2 ? 'Bruno' : 'Carla' }) };
        db.run(insert, ...columns.map((c) => copy[c as keyof typeof copy] as string | number | null));
      }
      db.run('COMMIT');
    }
    const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
    const whole = await app.call('projects.list', {});
    expect(whole.map((p) => p.counts.total)).toEqual(Array(20).fill(500));
    const acc = await app.call('access.createAccount', { name: 'Carla' });
    const role = await app.call('access.createRole', { name: 'Rôle de Carla', permissions: [{ grant: cap('projects.get'), scope: WS }, { grant: cap('items.list'), scope: WS }, { grant: cap('items.get'), scope: WS, rule: ME }] });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
    await app.call('projects.list', { status: ['archived'] }); // amorce (attributions, méthode)
    const started = performance.now();
    const list = await app.call('projects.list', {});
    const ms = performance.now() - started;
    console.log(`[1b-suite, charge] projects.list, 20 projets de 500 éléments, lecteur « @moi » : ${Math.round(ms)} ms`);
    expect(list.map((p) => p.counts.total)).toEqual(Array(20).fill(250));
    expect(ms).toBeLessThan(1000);
    void owner;
  }, 120_000);
});
