/** D-631 à D-634 par l'API réelle : passage réservé sur un ordinateur seul et en équipe, Journal, date calculée, automatismes de la méthode. */
import { expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { toIsoDate, addDays } from '../../src/core/domain/dates';
import { withMethodFlows } from '../../src/core/domain/method-flows';
import { methodeIncident } from '../fixtures/champs-sous-condition';
import { admet, ana, equipeAssemblee, membre, ordinateur, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

/** Résoudre revient au chef ; confirmer, à une autre personne que celle qui a résolu. */
function methode(): MethodDefinition {
  const def = methodeIncident();
  const [flux, ...others] = def.workflows;
  return {
    ...def,
    projectRoles: [{ key: 'chef', label: 'Chef de projet' }],
    workflows: [
      {
        ...flux!,
        states: [{ ...flux!.states[0]!, description: 'Décrire la panne.', maxDays: 5 }, { ...flux!.states[1]!, category: 'active' }, { key: 'confirme', label: 'Confirmé', category: 'done' }],
        transitions: [
          { from: ['ouvert'], to: 'resolu', label: 'Résoudre', roles: ['chef'], set: [{ field: 'cloture', to: 'today', days: 10 }] },
          { from: ['resolu'], to: 'confirme', label: 'Confirmer', otherPerson: true },
        ],
      },
      ...others,
    ],
  };
}
const passer = async (o: Ordinateur, id: string, to: string) => o.call('items.transition', { id, rev: (await o.call('items.get', { id })).rev, to });
const chef = async (o: Ordinateur, projectId: string, person: string) => o.call('phases.assignRole', { projectId, roleKey: 'chef', person } as never);

it('ordinateur seul : le passage reste permis, la réserve est dite et gardée au Journal', async () => {
  await ana.call('methods.importDefinition', { definition: methode() });
  const projet = (await ana.call('projects.create', { name: 'Seul', methodKey: 'essai.incidents' })).id;
  const { id } = await ana.call('items.create', { projectId: projet, typeKey: 'incident', title: 'Écran noir' });
  const [option] = await ana.call('items.availableTransitions', { id });
  expect(option).toMatchObject({ to: 'resolu', allowed: true, reserved: expect.stringContaining('« Chef de projet »') as string });
  const done = await passer(ana, id, 'resolu');
  expect(done.fields.cloture).toBe(addDays(toIsoDate(new Date()), 10));
  await passer(ana, id, 'confirme');
  const said = (await ana.call('history.list', { entityId: id, limit: 50 })).filter((e) => e.action === 'transitioned').map((e) => (e.data as { reserved?: string }).reserved);
  expect(said).toHaveLength(2);
  expect(said.join(' ')).toMatch(/réservé au rôle/);
  expect(said.join(' ')).toMatch(/une autre personne/);

  // Le rôle tenu par la personne de l'ordinateur : plus rien à dire.
  await chef(ana, projet, 'Ana');
  const other = await ana.call('items.create', { projectId: projet, typeKey: 'incident', title: 'Son coupé' });
  expect((await ana.call('items.availableTransitions', { id: other.id }))[0]).not.toHaveProperty('reserved');
}, 60_000);

it('en équipe : refusé à qui ne tient pas le rôle, et à qui a fait le changement précédent', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  await ana.call('methods.importDefinition', { definition: methode() });
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'essai.incidents' })).id;
  await chef(ana, projet, 'Ana');
  const { id } = await ana.call('items.create', { projectId: projet, typeKey: 'incident', title: 'Écran noir' });
  const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: modification } }] });
  await tour(ana, bo);

  expect((await bo.call('items.availableTransitions', { id }))[0]).toMatchObject({ allowed: false });
  await expect(passer(bo, id, 'resolu')).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED', message: expect.stringContaining('« Chef de projet » (Ana)') as string });
  await passer(ana, id, 'resolu');
  await expect(passer(ana, id, 'confirme')).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED', message: expect.stringContaining('une autre personne') as string });
  await tour(ana, bo);
  expect(await passer(bo, id, 'confirme')).toMatchObject({ state: 'confirme' });
}, 90_000);

it('deux collègues font le même passage chacun de leur côté : le dernier fait compte, le même partout (D-661)', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const def = methode();
  for (const t of def.workflows[0]!.transitions ?? []) delete t.roles;
  await ana.call('methods.importDefinition', { definition: def });
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'essai.incidents' })).id;
  const { id } = await ana.call('items.create', { projectId: projet, typeKey: 'incident', title: 'Écran noir' });
  const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: modification } }] });
  await tour(ana, bo);
  await passer(ana, id, 'resolu');
  await new Promise((fait) => setTimeout(fait, 20));
  await passer(bo, id, 'resolu');
  await tour(ana, bo, ana, bo);
  const peut = async (o: Ordinateur) => (await o.call('items.availableTransitions', { id })).find((t) => t.to === 'confirme')?.allowed;
  expect([await peut(ana), await peut(bo)]).toEqual([true, false]);
}, 90_000);

it('une version de la méthode réunit deux statuts : qui a fait le dernier passage reste celui qui l’a fait (D-661)', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const def = methode();
  const flux = def.workflows[0]!;
  const avant: MethodDefinition = {
    ...def,
    workflows: [
      {
        ...flux,
        states: [...flux.states.slice(0, 2), { key: 'controle', label: 'Contrôlé', category: 'active' }, flux.states[2]!],
        transitions: [{ from: ['ouvert'], to: 'resolu', label: 'Résoudre' }, { from: ['resolu'], to: 'controle', label: 'Contrôler' }, { from: ['controle'], to: 'confirme', label: 'Confirmer', otherPerson: true }],
      },
      ...def.workflows.slice(1),
    ],
  };
  const apres: MethodDefinition = { ...def, version: '2.0.0', workflows: [{ ...flux, transitions: [{ from: ['ouvert'], to: 'resolu', label: 'Résoudre' }, { from: ['resolu'], to: 'confirme', label: 'Confirmer', otherPerson: true }] }, ...def.workflows.slice(1)] };
  await ana.call('methods.importDefinition', { definition: avant });
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'essai.incidents' })).id;
  const { id } = await ana.call('items.create', { projectId: projet, typeKey: 'incident', title: 'Écran noir' });
  const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: modification } }] });
  await tour(ana, bo);
  await passer(ana, id, 'resolu');
  await tour(ana, bo);
  await passer(bo, id, 'controle');
  await tour(bo, ana);
  await ana.call('methods.importDefinition', { definition: apres });
  const { rev } = (await ana.call('projects.get', { id: projet })).project;
  await ana.call('projects.migrate', { id: projet, rev, toVersion: '2.0.0', stateMappings: { incident: { controle: 'resolu' } } } as never);
  await tour(ana, bo);
  const peut = async (o: Ordinateur) => (await o.call('items.availableTransitions', { id })).find((t) => t.to === 'confirme')?.allowed;
  expect((await bo.call('items.get', { id })).state).toBe('resolu');
  expect([await peut(ana), await peut(bo)]).toEqual([true, false]);
}, 90_000);

it('automatismes : la méthode les garde, un projet n’en reçoit aucun d’office, une personne nommée est refusée', async () => {
  const spec = { typeKey: 'incident', when: { kind: 'state' as const, to: 'resolu' }, only: [], then: [{ kind: 'comment' as const, text: 'Merci' }] };
  const propose = (then: Parameters<typeof withMethodFlows>[1][number]['spec']['then']) => withMethodFlows(methode(), [{ key: 'merci', name: 'Remercier', spec: { ...spec, then } }]);
  await expect(ana.call('methods.importDefinition', { definition: propose([{ kind: 'person', field: 'clos_par', name: 'Bo' }]) })).rejects.toMatchObject({ code: 'VALIDATION' });
  await ana.call('methods.importDefinition', { definition: propose(spec.then) });
  const projet = (await ana.call('projects.create', { name: 'P', methodKey: 'essai.incidents' })).id;
  expect((await ana.call('flow.list', { projectId: projet })).flows).toEqual([]);
}, 60_000);
