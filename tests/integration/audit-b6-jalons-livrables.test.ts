/**
 * Audit du 16/12/2026, chantier B6 (D-366), par l'API réelle et les gestes de l'écran :
 * - FUN-N14 : des actions créées pendant le cadrage et restées ouvertes sont comptées par le jalon « Fin de réalisation » (« Validé »
 *   n'est plus possible sans les traiter ou les reporter) ; le report à l'étape suivante, en un lot, les rend au jalon suivant.
 * - FUN-N15 : après « Créer un livrable… », un élément « Livrable » du même nom porte le document (créé, ou retrouvé s'il existe) ; passer
 *   le document à « Terminé » valide le livrable et remplit le prérequis du jalon du cadrage, sans ressaisie.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { attachDeliverable, type AttachCall } from '../../src/renderer/features/documents/deliverable-attach';
import { reportItems, type ReportCall } from '../../src/renderer/features/projects/carried-over';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const newProject = () => app.call('projects.create', { name: 'Messagerie', methodKey: 'builtin.phases' });
const project = (id: string) => app.call('projects.get', { id });
const checkOf = (o: { checks: { message: string; ok: boolean; detail: string; failing: { ref: string }[] }[] }, start: string) => o.checks.find((c) => c.message.startsWith(start))!;

async function passCadrage(projectId: string): Promise<void> {
  const l = await app.call('items.create', { projectId, typeKey: 'livrable', title: 'Note de cadrage' });
  await app.call('items.transition', { id: l.id, rev: l.rev, to: 'valide' });
  const p = (await project(projectId)).project;
  await app.call('phases.decide', { projectId, rev: p.rev, phaseKey: 'cadrage', kind: 'approved' });
}

describe('FUN-N14 — le jalon de réalisation compte les actions restées ouvertes du cadrage', () => {
  it('« Validé » impossible tant que les actions du cadrage sont ouvertes ; l’écran les cite', async () => {
    const p = await newProject();
    const a1 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Recenser les boîtes' });
    const a2 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Former les agents' });
    expect([a1.phase, a2.phase]).toEqual(['cadrage', 'cadrage']);
    await passCadrage(p.id);
    const o = await app.call('phases.overview', { projectId: p.id });
    expect(o.current).toBe('realisation');
    const actions = checkOf(o, 'Toutes les actions de la réalisation');
    expect(actions.ok).toBe(false);
    expect(actions.detail).toBe('Aucun élément sur 2 ne remplit la condition.');
    expect(actions.failing.map((f) => f.ref).sort()).toEqual([a1.ref, a2.ref].sort());
    expect(o.canApprove).toBe(false);
    const p2 = (await project(p.id)).project;
    await expect(app.call('phases.decide', { projectId: p.id, rev: p2.rev, phaseKey: 'realisation', kind: 'approved' })).rejects.toThrow();
  });

  it('une action terminée ou annulée ne compte plus ; une action ouverte de l’étape en cours compte toujours', async () => {
    const p = await newProject();
    const a1 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Faite' });
    await passCadrage(p.id);
    const a = await app.call('items.get', { id: a1.id });
    await app.call('items.transition', { id: a.id, rev: a.rev, to: 'terminee' });
    const o = await app.call('phases.overview', { projectId: p.id });
    expect(checkOf(o, 'Toutes les actions de la réalisation').ok).toBe(true);
    expect(o.canApprove).toBe(true);
  });

  it('report à l’étape suivante en un lot : le jalon de réalisation passe, celui de clôture ne voit que ses livrables, la clôture les voit', async () => {
    const p = await newProject();
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Recenser les boîtes' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Former les agents' });
    await passCadrage(p.id);
    const open = (await app.call('items.list', { projectId: p.id, typeKeys: ['action'] })) as Item[];
    const lot = await lotOf<ReportCall>(app);
    expect(await lot((c) => reportItems(c, open, 'cloture'))).toBe(2);
    const after = (await app.call('items.list', { projectId: p.id, typeKeys: ['action'] })) as Item[];
    expect(after.map((i) => i.phase)).toEqual(['cloture', 'cloture']);
    expect(after.map((i) => i.state)).toEqual(open.map((i) => i.state));
    const o = await app.call('phases.overview', { projectId: p.id });
    expect(checkOf(o, 'Toutes les actions de la réalisation')).toMatchObject({ ok: true, detail: 'Aucun élément concerné.' });
    expect(o.canApprove).toBe(true);
  });

  it('report refusé au milieu : le lot est annulé, rien ne change', async () => {
    const p = await newProject();
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Une' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Deux' });
    await passCadrage(p.id);
    const open = (await app.call('items.list', { projectId: p.id, typeKeys: ['action'] })) as Item[];
    let n = 0;
    const lot = await lotOf<ReportCall>(app, { fail: (m) => m === 'items.update' && ++n === 2 });
    await expect(lot((c) => reportItems(c, open, 'cloture'))).rejects.toThrow();
    const after = (await app.call('items.list', { projectId: p.id, typeKeys: ['action'] })) as Item[];
    expect(after.map((i) => i.phase)).toEqual(['cadrage', 'cadrage']);
  });
});

describe('FUN-N15 — « Créer un livrable… » donne un livrable que la validation du document valide', () => {
  const call = (): AttachCall => ((m: string, p: unknown) => app.call(m as never, p as never)) as unknown as AttachCall;

  it('crée le livrable « Note de cadrage » relié au document ; document terminé = livrable validé = prérequis du cadrage rempli', async () => {
    const p = await newProject();
    const doc = await app.call('items.create', { projectId: p.id, typeKey: 'document', title: 'Note de cadrage — Messagerie' });
    const before = await app.call('phases.overview', { projectId: p.id });
    expect(checkOf(before, 'Au moins un livrable du cadrage').ok).toBe(false);

    const r = await attachDeliverable(call(), await lotOf<AttachCall>(app), { def: (await project(p.id)).method.definition, projectId: p.id, documentId: doc.id, title: 'Note de cadrage' });
    expect(r.kind).toBe('create');
    const livrables = (await app.call('items.list', { projectId: p.id, typeKeys: ['livrable'] })) as Item[];
    expect(livrables.map((l) => [l.title, l.phase, l.state])).toEqual([['Note de cadrage', 'cadrage', 'a_produire']]);
    const links = await app.call('links.list', { projectId: p.id, itemId: livrables[0]!.id, kind: 'delivered_by' });
    expect(links.map((l) => [l.fromId, l.toId])).toEqual([[livrables[0]!.id, doc.id]]);

    // Rejouer le geste ne crée rien de plus.
    const again = await attachDeliverable(call(), await lotOf<AttachCall>(app), { def: (await project(p.id)).method.definition, projectId: p.id, documentId: doc.id, title: 'Note de cadrage' });
    expect(again.kind).toBe('linked');

    const d = await app.call('items.get', { id: doc.id });
    await app.call('items.transition', { id: d.id, rev: d.rev, to: 'termine' });
    const validated = await app.call('items.get', { id: livrables[0]!.id });
    expect(validated.state).toBe('valide');
    const history = await app.call('history.list', { entityId: validated.id });
    expect(JSON.stringify(history)).toContain(`Validé par son document ${doc.ref}`);
    const after = await app.call('phases.overview', { projectId: p.id });
    expect(checkOf(after, 'Au moins un livrable du cadrage').ok).toBe(true);
    expect(checkOf(after, 'Tous les livrables du cadrage').ok).toBe(true);
    expect(after.canApprove).toBe(true);
  });

  it('relie le livrable ouvert du même nom au lieu d’en créer un ; un livrable à deux documents attend les deux', async () => {
    const p = await newProject();
    const l = await app.call('items.create', { projectId: p.id, typeKey: 'livrable', title: 'note de  CADRAGE' });
    const d1 = await app.call('items.create', { projectId: p.id, typeKey: 'document', title: 'Note v1' });
    const d2 = await app.call('items.create', { projectId: p.id, typeKey: 'document', title: 'Annexe' });
    const def = (await project(p.id)).method.definition;
    const r = await attachDeliverable(call(), await lotOf<AttachCall>(app), { def, projectId: p.id, documentId: d1.id, title: 'Note de cadrage' });
    expect(r).toMatchObject({ kind: 'link', item: { id: l.id } });
    expect(((await app.call('items.list', { projectId: p.id, typeKeys: ['livrable'] })) as Item[]).length).toBe(1);
    await app.call('links.create', { projectId: p.id, fromId: l.id, toId: d2.id, kind: 'delivered_by' });
    await app.call('items.transition', { id: d1.id, rev: d1.rev, to: 'termine' });
    expect((await app.call('items.get', { id: l.id })).state).toBe('a_produire');
    const d2b = await app.call('items.get', { id: d2.id });
    await app.call('items.transition', { id: d2b.id, rev: d2b.rev, to: 'termine' });
    expect((await app.call('items.get', { id: l.id })).state).toBe('valide');
  });

  it('un lien simple posé à la main ne valide jamais un livrable', async () => {
    const p = await newProject();
    const l = await app.call('items.create', { projectId: p.id, typeKey: 'livrable', title: 'Plan de formation' });
    const d = await app.call('items.create', { projectId: p.id, typeKey: 'document', title: 'Compte rendu' });
    await app.call('links.create', { projectId: p.id, fromId: l.id, toId: d.id, kind: 'relates' });
    await app.call('items.transition', { id: d.id, rev: d.rev, to: 'termine' });
    expect((await app.call('items.get', { id: l.id })).state).toBe('a_produire');
  });

  it('un livrable déjà validé ou abandonné n’est pas repris ; échec du lot : rien n’est créé', async () => {
    const p = await newProject();
    const old = await app.call('items.create', { projectId: p.id, typeKey: 'livrable', title: 'Note de cadrage' });
    await app.call('items.transition', { id: old.id, rev: old.rev, to: 'abandonne' });
    const doc = await app.call('items.create', { projectId: p.id, typeKey: 'document', title: 'Note' });
    const def = (await project(p.id)).method.definition;
    const failed = await attachDeliverable(call(), await lotOf<AttachCall>(app, { fail: (m) => m === 'links.create' }), { def, projectId: p.id, documentId: doc.id, title: 'Note de cadrage' });
    expect(failed.kind).toBe('failed');
    expect(((await app.call('items.list', { projectId: p.id, typeKeys: ['livrable'] })) as Item[]).length).toBe(1);
    const ok = await attachDeliverable(call(), await lotOf<AttachCall>(app), { def, projectId: p.id, documentId: doc.id, title: 'Note de cadrage' });
    expect(ok.kind).toBe('create');
    expect(((await app.call('items.list', { projectId: p.id, typeKeys: ['livrable'] })) as Item[]).length).toBe(2);
  });
});
