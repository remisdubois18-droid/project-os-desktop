/**
 * EQUIPE-DROITS, étape 2, points 2 et 3 — l'aide unique « lit chaque élément » atteinte par les modules (`ServiceWriteTarget.everyItem`,
 * décision à blanc `items.get` de `checkServiceWrite`), sans port de plus, sans trace :
 * - Léa (portée « projet »), Tia (chaque type), Nadia (espace) : oui ; Wil, Pia, Eve : non ; Liv (chaque élément vivant, un par un) :
 *   oui sur les vivants, non supprimés compris ; Uma (lecture dérivée « invité ») : oui, comme la copie des points d'avancement ;
 * - méthode autre qu'`items.get`, ou sans projet : refus (cas de programmation) ; mode individuel : oui ; compte désactivé : non ;
 * - aucune ligne `access.denied` de plus ;
 * - point d'avancement de Tia : portée « tout le projet », comme avant l'étape ;
 * - les neuf appels du service gardent la lecture ordinaire (Q-2-5) : Uma, qui lit chaque élément par la seule lecture dérivée,
 *   ne reçoit pas un événement d'historique réservé au lecteur de tout le projet ; Tia le reçoit.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessAccount, AccessPermission } from '../../src/core/contracts/api/access';
import type { Condition } from '../../src/core/contracts/method';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const cap = (method: string): AccessPermission['grant'] => ({ kind: 'capability', method });
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const ME: Condition = { op: 'eq', field: 'responsable', value: '@moi' };
const TYPES = ['action', 'decision', 'reunion'];
type Scope = { kind: 'workspace' } | { kind: 'project'; projectId: string };

let env: TestEnv;
let app: BackendApp;
let travaux: string;
let vide: string;
let accounts: Map<string, AccessAccount>;
let individual: boolean;

const denials = () => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
/** Décision à blanc d'un module pour ce compte : `items.get` avec `everyItem` sur le projet. */
const ask = (account: { id: string; name: string } | null, target: Record<string, unknown>, method = 'items.get') =>
  app.requireSession().checkServiceWrite({
    operation: { kind: 'report' as never, operationId: newId(), accountId: account?.id ?? null, accountName: account?.name ?? 'Testeur' } as never,
    action: 'update',
    method,
    target: target as never,
  }).allowed;
const as = async (name: string) => {
  await app.call('access.selectAccount', { accountId: accounts.get(name)!.id });
  await app.call('access.status'); // pose les modules du dernier contrôle (port « invité »)
};

beforeAll(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
  travaux = p.id;
  vide = (await app.call('projects.create', { name: 'Vide', methodKey: 'builtin.simple' })).id;
  const action = (title: string, responsable: string) => app.call('items.create', { projectId: travaux, typeKey: 'action', title, fields: { responsable } });
  const dePia = await action('Action de Pia', 'Pia');
  const deBruno = await action('Action de Bruno', 'Bruno');
  const decision = await app.call('items.create', { projectId: travaux, typeKey: 'decision', title: 'Décision' });
  const gone = await action('Action supprimée de Bruno', 'Bruno');
  await app.call('items.delete', { id: gone.id, rev: gone.rev });
  const meeting = await app.call('meetings.schedule', { projectId: travaux, title: 'Copil', date: '2026-12-10' });
  await app.call('report.list', { projectId: travaux }); // crée le service des points
  individual = ask(null, { projectId: travaux, everyItem: 'withDeleted' });

  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const member = async (name: string, grants: { permissions: AccessPermission[]; scope?: Scope }[]) => {
    const acc = await app.call('access.createAccount', { name });
    for (const [i, g] of grants.entries()) {
      const role = await app.call('access.createRole', { name: `Rôle ${i + 1} de ${name}`, permissions: g.permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: g.scope ?? WS });
    }
    return acc;
  };
  const on: Scope = { kind: 'project', projectId: travaux };
  const one = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });
  await member('Léa', [{ permissions: [{ grant: READ, scope: WS }, { grant: WRITE, scope: WS }], scope: on }]);
  await member('Wil', [{ permissions: [{ grant: cap('items.list'), scope: WS }, group('projects')] }, { permissions: [readType('action')], scope: on }]);
  await member('Pia', [{ permissions: [group('projects'), { grant: cap('items.get'), scope: WS, rule: ME }], scope: on }]);
  await member('Tia', [{ permissions: [group('projects'), group('history'), { grant: cap('items.list'), scope: WS }, ...TYPES.map(readType)], scope: on }]);
  await member('Eve', [{ permissions: [group('projects'), one(dePia.id)] }]);
  await member('Liv', [{ permissions: [group('projects'), ...[dePia.id, deBruno.id, decision.id, meeting.meeting.id].map(one)] }]);
  const uma = await member('Uma', [{ permissions: [group('projects'), group('history'), readType('action'), readType('decision')], scope: on }]);
  await member('Nadia', [{ permissions: [{ grant: READ, scope: WS }] }]);
  const paul = await member('Paul', [{ permissions: [{ grant: READ, scope: WS }] }]);
  await app.call('access.updateAccount', { id: paul.id, rev: paul.rev, active: false });
  await app.call('meetings.addParticipant', { meetingId: meeting.meeting.id, accountId: uma.id });
  await app.call('access.selectAccount', { accountId: owner.id });
  accounts = new Map((await app.call('access.accounts')).map((a) => [a.name, a]));
}, 240_000);
afterAll(() => env?.cleanup());

describe('étape 2, point 3 : `everyItem`, l’aide atteinte par une décision à blanc', () => {
  it('mode individuel : oui', () => {
    expect(individual).toBe(true);
  });

  it('Léa, Tia, Nadia, Uma : oui (vivants et supprimés compris) ; Wil, Pia, Eve : non ; Liv : oui sur les vivants, non supprimés compris ; aucun refus inscrit', async () => {
    const before = denials();
    const got: Record<string, [boolean, boolean]> = {};
    for (const name of ['Léa', 'Tia', 'Nadia', 'Uma', 'Wil', 'Pia', 'Eve', 'Liv']) {
      await as(name);
      const a = accounts.get(name)!;
      got[name] = [ask(a, { projectId: travaux, everyItem: 'live' }), ask(a, { projectId: travaux, everyItem: 'withDeleted' })];
    }
    expect(got).toEqual({
      Léa: [true, true],
      Tia: [true, true],
      Nadia: [true, true],
      Uma: [true, true],
      Wil: [false, false],
      Pia: [false, false],
      Eve: [false, false],
      Liv: [true, false],
    });
    expect(denials()).toBe(before);
  }, 60_000);

  it('compte désactivé : non, même sur un projet vide ; compte actif sur un projet vide : oui (aucun élément)', async () => {
    await as('Marc');
    expect(ask(accounts.get('Paul')!, { projectId: travaux, everyItem: 'live' })).toBe(false);
    expect(ask(accounts.get('Paul')!, { projectId: vide, everyItem: 'live' })).toBe(false);
    await as('Pia');
    expect(ask(accounts.get('Pia')!, { projectId: vide, everyItem: 'live' })).toBe(true);
  });

  it('`everyItem` avec une autre méthode, ou sans projet : refus, même pour qui lit tout (cas de programmation)', async () => {
    await as('Nadia');
    const nadia = accounts.get('Nadia')!;
    const before = denials();
    expect(ask(nadia, { projectId: travaux, everyItem: 'live' }, 'items.list')).toBe(false);
    expect(ask(nadia, { projectId: travaux, everyItem: 'live' }, 'history.list')).toBe(false);
    expect(ask(nadia, { projectId: travaux, everyItem: 'live' }, 'items.update')).toBe(false);
    expect(ask(nadia, { projectId: null, everyItem: 'live' })).toBe(false);
    // Témoin : sans `everyItem`, ces décisions restent celles d'avant.
    expect(ask(nadia, { projectId: travaux }, 'items.list')).toBe(true);
    expect(ask(nadia, { projectId: travaux })).toBe(true);
    expect(denials()).toBe(before);
  });

  it('sans `everyItem`, la décision d’`items.get` sur le projet reste le raccourci : Tia refusée (elle ne lit que par type)', async () => {
    await as('Tia');
    expect(ask(accounts.get('Tia')!, { projectId: travaux })).toBe(false);
    expect(ask(accounts.get('Tia')!, { projectId: travaux, everyItem: 'live' })).toBe(true);
  });

  it('point d’avancement de Tia : portée « tout le projet », comme avant l’étape', async () => {
    await as('Tia');
    const reports = app.requireSession().service<{ readableItems(p: unknown): Promise<{ items: unknown[]; scope: string[] | null }> }>('reports', () => {
      throw new Error('service des points non créé');
    });
    const read = await reports.readableItems((await app.call('projects.get', { id: travaux })).project);
    expect(read.scope).toBeNull();
    expect(read.items).toHaveLength(4);
    // Wil ne lit que les actions : portée réduite à ses types, jamais « tout le projet ».
    await as('Wil');
    expect((await reports.readableItems((await app.call('projects.get', { id: travaux })).project)).scope).toEqual(['action']);
  }, 60_000);
});

describe('étape 2, point 2 : les neuf appels gardent la lecture ordinaire (Q-2-5)', () => {
  it('historique : événement réservé au lecteur de tout le projet rendu à Tia, pas à Uma (lecture dérivée « invité » non comptée)', async () => {
    const kinds = async (name: string) => {
      await as(name);
      const events = await app.call('history.list', { projectId: travaux } as never);
      return (events as { entityKind: string; action: string }[]).map((e) => `${e.entityKind}:${e.action}`).sort();
    };
    // L'attribution d'un rôle sur le projet (`access_assignment`) n'est rendue qu'au lecteur de tout le projet, supprimés compris
    // (`entireProjectReader`, un des neuf appels). Tia lit chaque élément par ses permissions ordinaires ; Uma lit la réunion par la
    // seule lecture dérivée « invité » : l'aide lui répond « oui » avec les lectures dérivées (point 3), « non » pour cet appel.
    const assigned = (list: string[]) => list.filter((k) => k === 'access_assignment:access.assigned').length;
    expect(assigned(await kinds('Marc'))).toBe(5);
    expect(assigned(await kinds('Tia'))).toBe(1);
    expect(assigned(await kinds('Uma'))).toBe(0);
    expect(ask(accounts.get('Uma')!, { projectId: travaux, everyItem: 'withDeleted' })).toBe(true);
  }, 60_000);
});
