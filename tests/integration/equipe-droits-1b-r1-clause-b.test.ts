/**
 * EQUIPE-DROITS, étape 1b, relance 1, décision (e) de la coordination (D-274, réponse à 1b-Q1 ; UC-08, UC-21) : la clause (b) « projet lu »
 * de la vue des dépendances est **retirée**. Seules restent (a) l'élément lu (`items.get`) et (c) « Lire les dépendances » sans condition
 * sur ce projet précisément. Avant : un compte qui lisait chaque élément **vivant** d'un projet y recevait en clair une extrémité
 * **supprimée** qu'il ne lit pas (B2 de la relecture du moment C).
 * Prénoms : Pia (lit sous « @moi » ; toutes les actions vivantes de « Travaux » la nomment), Léa (lit tout « Travaux »).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { DependencyEnd, DependencyOverview } from '../../src/core/contracts/api/portfolio';
import type { Condition } from '../../src/core/contracts/method';
import { isMaskedEnd } from '../../src/core/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const TODAY = '2026-12-01';
const group = (g: string, nature: 'read' | 'write'): AccessPermission['grant'] => ({ kind: 'group', group: g, nature });
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const ME: Condition = { op: 'eq', field: 'responsable', value: '@moi' };
const inProject = (projectId: string) => ({ kind: 'project', projectId }) as const;
const NEUTRAL = { typeLabel: '', start: null, due: null, projectName: 'projet non accessible', projectStatus: 'active', nature: 'replacement' };
const endOf = (o: DependencyOverview, id: string): DependencyEnd => o.edges.flatMap((e) => [e.downstream, e.upstream]).find((x) => x.itemId === id)!;

/**
 * « Travaux » : deux actions vivantes qui nomment Pia, et une action de Bruno (datée) **supprimée** dont dépendent encore une action de
 * « Fermé » (autre projet) et une action de Pia (même projet).
 */
async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const travaux = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
  const ferme = await app.call('projects.create', { name: 'Fermé', methodKey: 'builtin.simple' });
  const a1 = await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'Action de Pia', fields: { responsable: 'Pia' } });
  await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'Autre action de Pia', fields: { responsable: 'Pia' } });
  const gone = await app.call('items.create', {
    projectId: travaux.id,
    typeKey: 'action',
    title: 'SECRET-SUPPRIMEE',
    fields: { responsable: 'Bruno', description: 'SECRET-A2', debut: '2026-05-01', echeance: '2026-05-20' },
  });
  const far = await app.call('items.create', { projectId: ferme.id, typeKey: 'action', title: 'Livrer le local' });
  const fromFerme = await app.call('links.create', { projectId: ferme.id, fromId: far.id, toId: gone.id, kind: 'depends_on' });
  const internal = await app.call('links.create', { projectId: travaux.id, fromId: a1.id, toId: gone.id, kind: 'depends_on' });
  await app.call('items.delete', { id: gone.id, rev: gone.rev });
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    await app.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  return { app, travaux, ferme, a1, gone, far, fromFerme, internal, member };
}

describe('relance 1 de 1b, (e) : la clause (b) « projet lu » est retirée', () => {
  it('Pia lit chaque action vivante de « Travaux » : l’action supprimée de Bruno est réduite dans l’onglet de « Fermé » (ni type, ni dates, ni projet) et masquée sous sa propre action', async () => {
    const w = await world();
    await w.member('Pia', [
      { grant: group('projects', 'read'), scope: inProject(w.travaux.id) },
      { grant: group('items', 'read'), scope: inProject(w.travaux.id), rule: ME },
      { grant: group('links', 'read'), scope: inProject(w.travaux.id) },
      { grant: READ, scope: inProject(w.ferme.id) },
      { grant: group('portfolio', 'read'), scope: WS },
    ]);
    // Témoins : Pia lit toutes les actions vivantes de « Travaux » (2 sur 2), pas l'action supprimée de Bruno.
    expect((await w.app.call('items.get', { id: w.a1.id })).title).toBe('Action de Pia');
    await expect(w.app.call('items.get', { id: w.gone.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const ferme = await w.app.call('portfolio.dependencies', { today: TODAY, projectId: w.ferme.id });
    expect(endOf(ferme, w.far.id)).toMatchObject({ title: 'Livrer le local', projectName: 'Fermé', nature: 'real' });
    const reduced = endOf(ferme, w.gone.id);
    expect(reduced).toMatchObject({ itemId: w.gone.id, ref: w.gone.ref, title: 'SECRET-SUPPRIMEE', deleted: true, projectId: w.travaux.id, ...NEUTRAL });
    expect(JSON.stringify(ferme)).not.toMatch(/"Travaux"|2026-05-01|2026-05-20|SECRET-A2/);

    const travaux = await w.app.call('portfolio.dependencies', { today: TODAY, projectId: w.travaux.id });
    const own = travaux.edges.find((e) => e.linkId === w.internal.id)!;
    expect(own.downstream).toMatchObject({ title: 'Action de Pia', projectName: 'Travaux', nature: 'real' });
    // Même projet que l'extrémité en clair : masquée (R-48 ne porte que sur un autre projet).
    expect(isMaskedEnd(own.upstream)).toBe(true);
    expect(JSON.stringify(travaux)).not.toMatch(/2026-05-01|2026-05-20|SECRET-A2/);
  });

  it('garde : Léa, qui lit tout « Travaux » sans condition, voit l’action supprimée en clair (clause (a)) ; le poste seul aussi', async () => {
    const w = await world();
    const solo = await w.app.call('portfolio.dependencies', { today: TODAY, projectId: w.ferme.id });
    expect(endOf(solo, w.gone.id)).toMatchObject({ title: 'SECRET-SUPPRIMEE', projectName: 'Travaux', due: '2026-05-20', nature: 'real' });
    await w.member('Léa', [{ grant: READ, scope: WS }]);
    const ferme = await w.app.call('portfolio.dependencies', { today: TODAY, projectId: w.ferme.id });
    expect(endOf(ferme, w.gone.id)).toEqual(endOf(solo, w.gone.id));
  });
});
