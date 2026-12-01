/**
 * EQUIPE-DROITS, étape 1b, relance 1, décision (h) de la coordination (D-274 ; m1 de la relecture du moment C ; UC-08, UC-36) : le
 * nombre d'éléments d'une référence (`itemCount`) ne compte jamais un élément que le compte ne lit pas — nombre des éléments **lus** du
 * cliché (`project_baselines.snapshot`), contrat `number`, jamais `null`. Même règle, et `changeId` nul si la demande de changement
 * d'origine n'est pas lue, sur `baselines.list`, sur `cmp.baseline` de `baselines.compare` et sur le résultat de `baselines.capture`.
 * Prénoms : Pia (lit sous « @moi » : une action sur quatre éléments), Léa (lit tout).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Condition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const ME: Condition = { op: 'eq', field: 'responsable', value: '@moi' };
const PIA: AccessPermission[] = [
  { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS },
  { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: WS, rule: ME },
  cap('baselines.list'),
  cap('baselines.compare'),
  cap('baselines.capture'),
];

/**
 * « Travaux » : l'action de Pia, une action de Bruno, une décision ; référence n° 1 (3 éléments) ; puis une demande de changement
 * approuvée (CHG-SECRET) et la référence n° 2, prise depuis elle (4 éléments).
 */
async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const project = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.phases' });
  const mine = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Action de Pia', fields: { responsable: 'Pia', echeance: '2031-01-10' } });
  await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'SECRET-ACTION', fields: { responsable: 'Bruno', echeance: '2031-03-01' } });
  await app.call('items.create', { projectId: project.id, typeKey: 'decision', title: 'SECRET-DEC', fields: {} });
  const first = await app.call('baselines.capture', { projectId: project.id, label: 'Référence initiale' });
  let change = await app.call('items.create', { projectId: project.id, typeKey: 'changement', title: 'CHG-SECRET', fields: { justification: 'Sol instable', impact_delai: 3 } });
  change = await app.call('items.transition', { id: change.id, rev: change.rev, to: 'en_instruction' });
  change = await app.call('items.transition', { id: change.id, rev: change.rev, to: 'approuvee', comment: 'Accordé en comité' });
  const second = await app.call('baselines.capture', { projectId: project.id, label: 'Après le changement', changeId: change.id });
  const individual = await app.call('baselines.list', { projectId: project.id });
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[]) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  return { app, project, mine, first, second, change, individual, owner, member };
}

describe('relance 1 de 1b, (h) : le nombre d’une référence est celui des éléments lus', () => {
  it('témoin : les deux clichés portent 3 puis 4 éléments (poste seul et administrateur : inchangés)', async () => {
    const w = await world();
    expect(w.individual.map((b) => [b.number, b.itemCount, b.changeId])).toEqual([
      [2, 4, w.change.id],
      [1, 3, null],
    ]);
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    expect(await w.app.call('baselines.list', { projectId: w.project.id })).toEqual(w.individual);
  });

  it('Pia (cliché de 4 éléments, en lit 1) : `itemCount` 1 et `changeId` nul dans la liste ; le reste de la ligne est inchangé', async () => {
    const w = await world();
    await w.member('Pia', PIA);
    await expect(w.app.call('items.get', { id: w.change.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const list = await w.app.call('baselines.list', { projectId: w.project.id });
    expect(list.map((b) => [b.number, b.itemCount, b.changeId])).toEqual([
      [2, 1, null],
      [1, 1, null],
    ]);
    expect(list.map(({ itemCount: _n, changeId: _c, ...rest }) => rest)).toEqual(w.individual.map(({ itemCount: _n, changeId: _c, ...rest }) => rest));
    expect(JSON.stringify(list)).not.toContain(w.change.id);
  });

  it('Pia : même règle sur la référence rendue par `baselines.compare`', async () => {
    const w = await world();
    await w.member('Pia', PIA);
    const cmp = await w.app.call('baselines.compare', { projectId: w.project.id, baselineId: w.second.id });
    expect(cmp.baseline).toMatchObject({ id: w.second.id, number: 2, itemCount: 1, changeId: null });
    expect(JSON.stringify(cmp)).not.toContain(w.change.id);
  });

  it('prendre une référence : refusé à Pia comme avant (il faut lire tous les éléments) ; un compte qui lit tout reçoit le nombre entier', async () => {
    const w = await world();
    await w.member('Pia', PIA);
    await expect(w.app.call('baselines.capture', { projectId: w.project.id, label: 'Prise par Pia' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await w.member('Léa', [
      { grant: { kind: 'nature', nature: 'read' }, scope: WS },
      { grant: { kind: 'nature', nature: 'write' }, scope: WS },
    ]);
    expect(await w.app.call('baselines.capture', { projectId: w.project.id, label: 'Prise par Léa' })).toMatchObject({ number: 3, itemCount: 4, changeId: null });
  });

  it('garde : Léa, qui lit tout, reçoit les nombres et la demande de changement des clichés entiers (liste et comparaison)', async () => {
    const w = await world();
    await w.member('Léa', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]);
    expect(await w.app.call('baselines.list', { projectId: w.project.id })).toEqual(w.individual);
    expect((await w.app.call('baselines.compare', { projectId: w.project.id, baselineId: w.second.id })).baseline).toMatchObject({ itemCount: 4, changeId: w.change.id });
  });
});
