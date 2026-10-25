/**
 * Tranche `uc08-BLANC` (UC-08, UC-36 ; demande D-SEC-11 de SEC, attribuée à UC08) : une lecture décidée « à blanc »
 * (`session.checkServiceWrite`, branche lecture d'`authorizeServiceWrite`) et refusée ne fabrique plus le texte du
 * refus — liste des projets du compte (`listsProject`) et noms (`projectName`) — puisque les modules n'en gardent que le
 * sens (portefeuille, extensions, imports, documents, réunions). Le sens de la décision ne change pas : il est comparé,
 * cible par cible, à celui du contrôle d'un appel direct de la même lecture. Une écriture refusée garde son message, rendu
 * au client (le refus de LIRE, tranche distincte, n'est pas essayé ici).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
});

const WS = { kind: 'workspace' } as const;

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await a.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
  const q = await a.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
  const action = await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action secrète', fields: { description: 'SECRET-B' } });
  const dec = await a.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision lisible' });
  const mine = await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action de Rémi', fields: { responsable: 'Rémi' } });
  const other = await a.call('items.create', { projectId: q.id, typeKey: 'decision', title: 'Décision d’un autre projet' });
  const owner = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const remi = await a.call('access.createAccount', { name: 'Rémi' });
  const perms: AccessPermission[] = [
    { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'decision', projectId: p.id } },
    { grant: { kind: 'capability', method: 'items.get' }, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } },
    { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey: 'action' } },
  ];
  const role = await a.call('access.createRole', { name: 'Partiel', permissions: perms });
  await a.call('access.assign', { accountId: remi.id, roleId: role.id, scope: WS });
  await a.call('access.selectAccount', { accountId: remi.id });
  const s = a.requireSession();
  const svc = accessService(s) as unknown as { listsProject: (...x: unknown[]) => boolean; projectName: (id: string) => string };
  const operation = { kind: 'extension' as const, operationId: newId(), accountId: remi.id, accountName: 'Rémi' };
  const targetOf = (it: { id: string; projectId: string; typeKey: string; title: string; state: string | null; fields: Record<string, unknown> }) => ({
    projectId: it.projectId,
    typeKey: it.typeKey,
    objectId: it.id,
    subject: { title: it.title, state: it.state, fields: it.fields as never },
  });
  return { a, s, svc, operation, owner, p, q, action, dec, mine, other, targetOf };
}

describe('uc08-BLANC : refus à blanc sans message (D-SEC-11)', () => {
  it('lecture à blanc refusée : refusée, sans liste des projets ni nom construits ; même sens que l’appel direct pour chaque cible', async () => {
    const w = await world();
    const lists = vi.spyOn(w.svc, 'listsProject');
    const names = vi.spyOn(w.svc, 'projectName');
    const cases = [
      { label: 'action illisible', item: w.action },
      { label: 'décision lisible (type, projet)', item: w.dec },
      { label: 'action qui le nomme (@moi)', item: w.mine },
      { label: 'décision d’un autre projet', item: w.other },
    ];
    for (const c of cases) {
      const blank = w.s.checkServiceWrite({ operation: w.operation, action: 'update', method: 'items.get', target: w.targetOf(c.item) });
      const direct = await w.a.call('items.get', { id: c.item.id }).then(
        () => true,
        () => false,
      );
      expect({ cas: c.label, allowed: blank.allowed }).toEqual({ cas: c.label, allowed: direct });
      if (!blank.allowed) expect(JSON.stringify(blank)).not.toMatch(/SECRET-B|Travaux|Autre|Action secrète/);
    }
    // Objet introuvable et projet sans type : refus prudent, comme `items.get` d'un identifiant inconnu.
    expect(w.s.checkServiceWrite({ operation: w.operation, action: 'update', method: 'items.get', target: { projectId: null, objectId: newId() } }).allowed).toBe(false);
    expect(w.s.checkServiceWrite({ operation: w.operation, action: 'update', method: 'projects.get', target: { projectId: w.p.id } }).allowed).toBe(false);
    lists.mockClear();
    names.mockClear();
    for (let i = 0; i < 50; i++) expect(w.s.checkServiceWrite({ operation: w.operation, action: 'update', method: 'items.get', target: w.targetOf(w.action) }).allowed).toBe(false);
    expect(lists).not.toHaveBeenCalled();
    expect(names).not.toHaveBeenCalled();
  }, 60_000);

  it('écriture refusée : message construit et rendu, comme avant (garde)', async () => {
    const w = await world();
    const lists = vi.spyOn(w.svc, 'listsProject');
    // Écriture ordinairement refusée (décision, que Rémi ne peut pas modifier) : message avec le nom du projet listé.
    const write = w.s.checkServiceWrite({ operation: w.operation, action: 'update', method: 'items.update', target: w.targetOf(w.dec) });
    expect(write.allowed).toBe(false);
    expect(lists).toHaveBeenCalled();
    expect(!write.allowed && write.message).toMatch(/^Écriture refusée pendant l’exécution d’une extension : /);
  }, 60_000);
});
