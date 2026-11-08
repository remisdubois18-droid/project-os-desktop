/**
 * Limite (h), D-179 : à revoir si le propriétaire pose une borne.
 *
 * CAL-h (D-136 Q2 (1), D-175) — essai de CONSTAT, vert à l'écriture : il fige le comportement actuel, il ne le juge pas.
 *
 * Q2 (1) dit : « Sophie aura ces dates sur son disque sans les voir à l'écran » ; la borne du planning est « pendant la période d'un élément lu ».
 * Or un compte qui écrit un élément peut y nommer n'importe quelle personne comme responsable : il lit alors cet élément, et reçoit par
 * `planning.workdays` les jours non travaillés de cette personne sur toute la période qu'il a choisie, même s'il ne lit aucun autre élément d'elle.
 * Fermer cette porte est une règle de droit (qui peut-on nommer, ou que montre-t-on d'une personne nommée par soi-même) : seul le propriétaire
 * peut la poser. Aucun code ne change ici ; si une borne est posée, cet essai est à revoir (il rougira).
 *
 * En regard : un compte en lecture seule dans Beta, qui ne lit aucun élément de Claire, ne reçoit rien d'elle, alors que la réponse du module
 * pour Beta contient bien ses jours (contrôle de l'administrateur). C'est le filtre d'accès qui retire ces jours : si ce filtre cesse de réduire
 * la réponse, cet essai rougit (mutation prouvée hors du dépôt, voir le compte rendu d'ORCH).
 *
 * Dates distinctives : 2031-03-12 et 2031-03-13 (pendant l'action de Claire dans Alpha), 2031-06-04 (hors de tout élément de Claire,
 * dans la période de l'action « Sonde »), 2031-07-15 (hors de tout élément).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { findPreset } from '../../src/core/access/presets';
import { calendarsOf } from '../../src/core/domain/workcal-resolve';
import { planningDays } from '../../src/core/domain/workday-spans';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const span = (from: string, to: string = from) => ({ from, to, part: 'day' as const });
const WIN = { from: '2031-03-01', to: '2031-07-31' };
const CLAIRE = /Claire|2031-03-1[23]|2031-06-04|2031-07-15/;

async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[], scope: AccessPermission['scope']) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
  return acc;
}

async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const beta = (await app.call('projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage' })).id;
  await app.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Action de Claire', fields: { responsable: 'Claire', debut: '2031-03-10', echeance: '2031-03-14' } });
  const eva = await app.call('items.create', { projectId: beta, typeKey: 'action', title: 'Action d’Eva', fields: { responsable: 'Eva', debut: '2031-03-10', echeance: '2031-03-14' } });
  await app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2031-03-12', '2031-03-13'), span('2031-06-04'), span('2031-07-15')], worked: [] });
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  return { app, alpha, beta, eva, owner };
}
const days = (app: BackendApp, projectId: string) => app.call('planning.workdays', { projectId, viewKey: 'planning', ...WIN });
const decisionOf = async (app: BackendApp, projectId: string) => (await app.call('access.myPermissions', { projectId })).capabilities.find((c) => c.method === 'planning.workdays')?.decision;

describe('limite (h), D-179 : à revoir si le propriétaire pose une borne', () => {
  it('un Contributeur de Beta seul nomme Claire sur son action et reçoit ses jours sur la période de cette action ; un lecteur de Beta sans élément de Claire ne reçoit rien d’elle', async () => {
    const w = await world();
    const contributeur = findPreset('contributeur')!;
    const sophie = await member(w.app, w.owner.id, 'Sophie', [...contributeur.permissions], { kind: 'project', projectId: w.beta });
    // Lecteur de Beta en lecture seule, limité à l'action d'Eva (il ne lit aucun élément de Claire) ; la capacité du planning lui est accordée.
    const basile = await member(
      w.app,
      w.owner.id,
      'Basile',
      [
        { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS },
        { grant: { kind: 'capability', method: 'planning.workdays' }, scope: WS },
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: w.eva.id } },
      ],
      { kind: 'project', projectId: w.beta },
    );

    // Sophie : Contributeur attribué sur Beta seul. Elle ne lit pas Alpha, ni donc l'action de Claire ; avant d'écrire, rien de Claire dans Beta.
    await w.app.call('access.selectAccount', { accountId: sophie.id });
    expect(await decisionOf(w.app, w.beta)).toBe('granted');
    await expect(w.app.call('items.list', { projectId: w.alpha })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(JSON.stringify(await days(w.app, w.beta))).not.toMatch(CLAIRE);

    // Elle crée dans Beta une action dont Claire est la responsable, du 2031-05-01 au 2031-06-30.
    const sonde = await w.app.call('items.create', { projectId: w.beta, typeKey: 'action', title: 'Sonde', fields: { responsable: 'Claire', debut: '2031-05-01', echeance: '2031-06-30' } });
    const seen = await days(w.app, w.beta);
    const claire = seen.calendars.find((c) => c.key.kind === 'person');
    // Constat : elle reçoit l'absence de Claire du 2031-06-04 (un mercredi, ni férié ni fin de semaine), hors de tout élément de Claire qu'elle lirait autrement…
    expect(seen.rows.find((r) => r.itemId === sonde.id)).toEqual({ itemId: sonde.id, calendar: { kind: 'person', name: 'Claire' }, assignee: 'Claire', from: '2031-05-01', to: '2031-06-30' });
    expect(claire?.key).toEqual({ kind: 'person', name: 'Claire' });
    expect(claire?.off).toContainEqual(span('2031-06-04'));
    // … mais seulement sur la période de son action : ni les jours pendant l'action de Claire dans Alpha, ni ceux d'après.
    expect(claire?.off.every((s) => s.from >= '2031-05-01' && s.to <= '2031-06-30')).toBe(true);
    expect(JSON.stringify(seen)).not.toMatch(/2031-03-1[23]|2031-07-15/);

    // Contrôle : la réponse du module pour Beta contient bien les jours de Claire (l'administrateur la reçoit telle quelle), et le calendrier
    // reçu par Sophie est exactement celui que le noyau calcule pour la seule action « Sonde » (fins de semaine et fériés compris).
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    expect(JSON.stringify(await days(w.app, w.beta))).toContain('2031-06-04');
    const alone = planningDays({ calendars: calendarsOf(await w.app.call('workcal.get')), def: pilotageSimpleMethod(), items: [sonde], typeKeys: ['action'], ...WIN });
    expect(claire).toEqual(alone.calendars.find((c) => c.key.kind === 'person'));

    // En regard : Basile, en lecture seule dans Beta, sans élément de Claire, ne reçoit d'elle ni nom, ni calendrier, ni date.
    await w.app.call('access.selectAccount', { accountId: basile.id });
    expect(await decisionOf(w.app, w.beta)).toBe('granted');
    const other = await days(w.app, w.beta);
    expect(other.rows.map((r) => r.itemId)).toEqual([w.eva.id]);
    expect(other.calendars.map((c) => c.key)).toEqual([{ kind: 'team' }]);
    expect(JSON.stringify(other)).not.toMatch(CLAIRE);
  });
});
