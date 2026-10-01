/**
 * K-15, MC16-K-5, MC17-R-5 (chantier R) : décision d'une proposition reçue du point, enregistrée par le noyau
 * (`ProposalService.recordReplicatedDecision`, `resetReplicatedDecision`) avec sa ligne d'historique écrite par
 * `session.record()` et l'option `recordedAs` (R-9) : aucun contenu appliqué, décision locale contraire remplacée et
 * rendue, rejeu idempotent sur l'opération du point, action cohérente avec le noyau, écouteurs avertis.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const s = () => app.currentSession!;
const propose = (title: string) =>
  app.call('proposals.create', { projectId, sourceKind: 'test', targetTypeKey: 'action', payload: { title } } as never) as Promise<{ id: string }>;
const counts = () => ({
  items: s().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items')!.n,
  events: s().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n,
});
const point = { accountId: 'compte-point', name: 'Camille' };

describe('décision d’une proposition reçue du point (K-15)', () => {
  it('acceptation du point : colonnes et ligne d’historique (heure et auteur du point), aucun objet créé, écouteurs avertis', async () => {
    const p = await propose('Préparer la recette');
    const before = counts();
    const notices: string[] = [];
    const off = s().onChange((n) => notices.push(...n.map((x) => `${x.entityKind}:${x.action}`)));
    const r = s().proposals.recordReplicatedDecision({ id: p.id, status: 'accepted', decidedBy: point, decidedAt: '2026-10-01T08:00:00.000Z', pointOperationId: 'op-1', note: 'ok' });
    off();
    expect(r).toMatchObject({ changed: true, previous: { status: 'pending' }, proposal: { status: 'accepted', decidedBy: 'Camille', decidedAt: '2026-10-01T08:00:00.000Z', decisionMode: 'human', decisionOperationId: 'op-1', resultItemId: null } });
    expect(counts()).toEqual({ items: before.items, events: before.events + 1 });
    const ev = (await app.call('history.list', { projectId })).find((e) => e.entityKind === 'proposal' && e.action === 'accepted')!;
    expect(ev).toMatchObject({ at: '2026-10-01T08:00:00.000Z', actorId: 'compte-point', actorName: 'Camille — décision reçue du point', correlationId: p.id, data: { note: 'ok', receivedFromPoint: true, syncOperation: 'op-1' } });
    expect(notices).toContain('proposal:accepted');
  });

  it('rejeu de la même opération du point : rien de plus (idempotent)', async () => {
    const p = await propose('A');
    s().proposals.recordReplicatedDecision({ id: p.id, status: 'rejected', decidedBy: point, decidedAt: '2026-10-01T08:00:00.000Z', pointOperationId: 'op-2' });
    const before = counts();
    const again = s().proposals.recordReplicatedDecision({ id: p.id, status: 'rejected', decidedBy: point, decidedAt: '2026-10-01T08:00:00.000Z', pointOperationId: 'op-2' });
    expect(again.changed).toBe(false);
    expect(counts()).toEqual(before);
  });

  it('décision locale contraire (acceptée ici, rejetée au point) : remplacée, état d’avant rendu, aucun CONFLICT', async () => {
    const p = await propose('B');
    const accepted = await app.call('proposals.accept', { id: p.id });
    const items = counts().items;
    const r = s().proposals.recordReplicatedDecision({ id: p.id, status: 'rejected', decidedBy: point, decidedAt: '2026-10-01T09:00:00.000Z', pointOperationId: 'op-3', note: 'refusée en comité' });
    expect(r.previous).toMatchObject({ status: 'accepted', resultItemId: accepted.item.id, decidedBy: expect.any(String) });
    expect(r.proposal).toMatchObject({ status: 'rejected', resultItemId: null, decisionOperationId: 'op-3' });
    // Aucun contenu touché : l'objet créé ici reste (K présente le conflit d'effet).
    expect(counts().items).toBe(items);
    const ev = (await app.call('history.list', { projectId })).find((e) => e.entityKind === 'proposal' && e.action === 'rejected')!;
    expect(ev.data).toMatchObject({ replaced: 'accepted', receivedFromPoint: true });
  });

  it('MC18-R-2 : même statut déjà décidé ici (autre opération du point) : rien remplacé, objet gardé, seule l’opération inscrite', async () => {
    const p = await propose('C');
    const accepted = await app.call('proposals.accept', { id: p.id, note: 'locale' } as never);
    const local = s().proposals.get(p.id);
    const before = counts();
    const r = s().proposals.recordReplicatedDecision({ id: p.id, status: 'accepted', decidedBy: point, decidedAt: '2026-10-01T10:00:00.000Z', pointOperationId: 'op-9' });
    expect(r.changed).toBe(false);
    expect(r.proposal).toMatchObject({ status: 'accepted', resultItemId: accepted.item.id, decidedBy: local.decidedBy, decidedAt: local.decidedAt, decisionOperationId: 'op-9' });
    expect(counts()).toEqual(before); // ni objet ni ligne d'historique
  });

  it('MC19-R-2 : même statut, opération déjà portée ou décision de politique : rien n’est modifié', async () => {
    // Opération du point déjà portée : la seconde opération (même statut) ne la remplace pas.
    const a = await propose('D');
    s().proposals.recordReplicatedDecision({ id: a.id, status: 'rejected', decidedBy: point, decidedAt: '2026-10-01T10:00:00.000Z', pointOperationId: 'op-a' });
    const before = counts();
    const ra = s().proposals.recordReplicatedDecision({ id: a.id, status: 'rejected', decidedBy: point, decidedAt: '2026-10-01T11:00:00.000Z', pointOperationId: 'op-b' });
    expect(ra).toMatchObject({ changed: false, proposal: { decisionOperationId: 'op-a', decidedAt: '2026-10-01T10:00:00.000Z' } });
    expect(counts()).toEqual(before);
    // Décision locale d'une politique (opération de l'exécution d'extension) : opération gardée.
    const b = await propose('E');
    await app.call('proposals.accept', { id: b.id });
    s().db.run("UPDATE proposals SET decision_mode = 'policy', decision_ref = 'politique-1', decision_operation = 'run-1' WHERE id = ?", b.id);
    const rb = s().proposals.recordReplicatedDecision({ id: b.id, status: 'accepted', decidedBy: point, decidedAt: '2026-10-01T11:00:00.000Z', pointOperationId: 'op-c' });
    expect(rb).toMatchObject({ changed: false, proposal: { decisionMode: 'policy', decisionOperationId: 'run-1' } });
    // Politique sans opération : rien non plus.
    s().db.run('UPDATE proposals SET decision_operation = NULL WHERE id = ?', b.id);
    expect(s().proposals.recordReplicatedDecision({ id: b.id, status: 'accepted', decidedBy: point, decidedAt: '2026-10-01T11:00:00.000Z', pointOperationId: 'op-d' }).proposal.decisionOperationId).toBeNull();
  });

  it('mode politique : action `policy_applied`, référence gardée', async () => {
    const p = await propose('C');
    const r = s().proposals.recordReplicatedDecision({ id: p.id, status: 'accepted', decidedBy: point, decidedAt: '2026-10-01T10:00:00.000Z', pointOperationId: 'op-4', decisionMode: 'policy', decisionRef: 'politique-1' });
    expect(r.proposal).toMatchObject({ decisionMode: 'policy', decisionRef: 'politique-1' });
    const ev = (await app.call('history.list', { projectId })).find((e) => e.entityKind === 'proposal' && e.action === 'policy_applied')!;
    expect(ev.data).toMatchObject({ mode: 'policy', policy: 'politique-1' });
  });

  it('remise en attente (rejetée ici, acceptée au point) : tracée, idempotente ; proposition inconnue : NOT_FOUND', async () => {
    const p = await propose('D');
    await app.call('proposals.reject', { id: p.id });
    const r = s().proposals.resetReplicatedDecision({ id: p.id, pointOperationId: 'op-5', decidedBy: point, at: '2026-10-01T11:00:00.000Z' });
    expect(r).toMatchObject({ changed: true, previous: { status: 'rejected' }, proposal: { status: 'pending', decidedAt: null } });
    expect(s().proposals.resetReplicatedDecision({ id: p.id, pointOperationId: 'op-5', decidedBy: point, at: '2026-10-01T11:00:00.000Z' }).changed).toBe(false);
    // Le rejeu normal de l'acceptation est ensuite possible.
    await expect(app.call('proposals.accept', { id: p.id })).resolves.toMatchObject({ proposal: { status: 'accepted' } });
    expect(() => s().proposals.recordReplicatedDecision({ id: 'inconnue', status: 'accepted', decidedBy: point, decidedAt: '2026-10-01T08:00:00.000Z', pointOperationId: 'x' })).toThrow(
      expect.objectContaining({ code: 'NOT_FOUND' }),
    );
  });

  it('`recordedAs` absent : heure et auteur du poste (comportement inchangé)', async () => {
    const p = await propose('E');
    await app.call('proposals.reject', { id: p.id });
    const ev = (await app.call('history.list', { projectId })).find((e) => e.entityKind === 'proposal' && e.action === 'rejected')!;
    expect(ev.actorName).not.toContain('décision reçue du point');
    expect(ev.actorId).toBe(s().actor.id);
  });
});
