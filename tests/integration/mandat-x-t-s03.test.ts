/**
 * Mandat D-288, tranche x-t-essais (CH-379), situation 03 — demande refusée puis reprise, dans la mesure de ce qui existe sans Q11
 * (méthode fournie « par phases » : livrables, demandes de changement, références). Application réelle, base temporaire.
 *
 * 1. Référence initiale prise ; demande C-1 sur le livrable L-1 (« élément concerné »), rejetée avec son motif.
 * 2. Rien n'a changé : la comparaison à la référence ne montre aucun écart ; le motif du refus est dans l'historique de C-1 ; L-1 reste
 *    l'élément concerné de C-1.
 * 3. Reprise : nouvelle demande C-2 (aucun état « différée » ni « rouverte » n'existe : Q11), instruite, approuvée ; L-1 modifié.
 * 4. La comparaison montre l'écart de L-1 ; l'historique garde les deux arbitrages ; la nouvelle référence est rattachée à C-2.
 * Panne : approbation sans impact décrit refusée, rien d'écrit ; nouvelle référence depuis la demande rejetée refusée.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

const AFFECTS = 'changes.affects';
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let livrable: Item;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Portail' });
  projectId = (await app.call('projects.create', { name: 'Portail des usagers', methodKey: 'builtin.phases' })).id;
  livrable = await app.call('items.create', {
    projectId,
    typeKey: 'livrable',
    title: 'Paiement en ligne',
    fields: { description: 'Paiement par carte seulement.', echeance: '2027-04-15', responsable: 'Claire Petit' },
  });
});
afterEach(() => env.cleanup());

const transitionComments = async (id: string) =>
  (await app.call('history.list', { projectId, entityId: id }))
    .filter((e) => e.action === 'transitioned' || /transition/.test(e.action))
    .map((e) => JSON.stringify(e.data) + JSON.stringify(e.changes));

describe('S03 — demande refusée puis reprise', () => {
  it('refus motivé sans effet, reprise par une nouvelle demande approuvée, écart et motifs retrouvés', async () => {
    const base = await app.call('baselines.capture', { projectId, label: 'Référence initiale' });

    // 1. Demande C-1, liée au livrable concerné, rejetée avec son motif.
    const c1 = await app.call('items.create', { projectId, typeKey: 'changement', title: 'Ajouter le prélèvement', fields: { demandeur: 'Marie Martin', justification: 'Demande du service des finances', impact_perimetre: 'Prélèvement mensuel' } });
    await app.call('links.create', { projectId, fromId: c1.id, toId: livrable.id, kind: AFFECTS });
    const i1 = await app.call('items.transition', { id: c1.id, rev: c1.rev, to: 'en_instruction' });
    await expect(app.call('items.transition', { id: c1.id, rev: i1.rev, to: 'rejetee' })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
    await app.call('items.transition', { id: c1.id, rev: i1.rev, to: 'rejetee', comment: 'Hors budget 2027 : à revoir au prochain exercice' });

    // 2. Aucun écart ; motif dans l'historique ; élément concerné gardé.
    let cmp = await app.call('baselines.compare', { projectId, baselineId: base.id });
    expect(cmp.changed).toEqual([]);
    expect(cmp.added.map((a) => a.title)).toEqual(['Ajouter le prélèvement']);
    expect((await transitionComments(c1.id)).join('\n')).toContain('Hors budget 2027 : à revoir au prochain exercice');
    const affects = async (id: string) => (await app.call('links.list', { projectId, kind: AFFECTS })).filter((l) => l.fromId === id).map((l) => l.toId);
    expect(await affects(c1.id)).toEqual([livrable.id]);
    await expect(app.call('baselines.capture', { projectId, label: 'Depuis un refus', changeId: c1.id })).rejects.toMatchObject({ code: 'VALIDATION' });

    // 3. Reprise : nouvelle demande, qui cite la première, instruite puis approuvée ; le livrable change.
    const c2 = await app.call('items.create', { projectId, typeKey: 'changement', title: 'Ajouter le prélèvement (reprise de C-1)', fields: { demandeur: 'Marie Martin', justification: 'Budget 2028 voté' } });
    await app.call('links.create', { projectId, fromId: c2.id, toId: livrable.id, kind: AFFECTS });
    const i2 = await app.call('items.transition', { id: c2.id, rev: c2.rev, to: 'en_instruction' });
    await expect(app.call('items.transition', { id: c2.id, rev: i2.rev, to: 'approuvee', comment: 'Accord du comité' })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
    expect((await app.call('items.get', { id: c2.id })).state).toBe('en_instruction');
    const u2 = await app.call('items.update', { id: c2.id, rev: i2.rev, fields: { impact_delai: 10, impact_perimetre: 'Prélèvement mensuel' } });
    await app.call('items.transition', { id: c2.id, rev: u2.rev, to: 'approuvee', comment: 'Accord du comité de pilotage du 12/01' });
    const cur = await app.call('items.get', { id: livrable.id });
    await app.call('items.update', { id: livrable.id, rev: cur.rev, fields: { description: 'Paiement par carte et par prélèvement.', echeance: '2027-04-29' } });

    // 4. Écart du livrable, les deux arbitrages retrouvés, nouvelle référence rattachée à la reprise.
    cmp = await app.call('baselines.compare', { projectId, baselineId: base.id });
    const l1 = cmp.changed.find((c) => c.id === livrable.id)!;
    expect(l1.changes.map((c) => c.field).sort()).toEqual(['due', 'fields.description']);
    expect(l1.changes.find((c) => c.field === 'due')).toMatchObject({ baseline: '2027-04-15', current: '2027-04-29' });
    expect((await transitionComments(c1.id)).join('\n')).toContain('Hors budget 2027');
    expect((await transitionComments(c2.id)).join('\n')).toContain('Accord du comité de pilotage du 12/01');
    expect(await affects(c2.id)).toEqual([livrable.id]);
    const v2 = await app.call('baselines.capture', { projectId, label: 'Après la reprise', changeId: c2.id });
    expect(v2).toMatchObject({ number: 2, changeId: c2.id });
    expect((await app.call('items.get', { id: c1.id })).state).toBe('rejetee');
  });
});
