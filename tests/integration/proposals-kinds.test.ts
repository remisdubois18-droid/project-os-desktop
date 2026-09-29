/**
 * Pré-câblage P3-6 (D2-8 ; besoins de N, ADR-N9) : propositions de modification et de transition d'un objet existant,
 * sur l'API réelle (SQLite temporaire). Valeurs attendues lues par le noyau, révision de base, acceptation par les
 * services ordinaires (règles, workflow), proposition périmée refusée sans écrasement, décision des écritures de service.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { join } from 'node:path';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let item: Item;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' })).id;
  item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Rédiger le cahier des charges' });
});
afterEach(() => env.cleanup());

const src = { sourceKind: 'extension', sourceExcerpt: 'Extension « essai » 1.0.0' };

describe('propositions de modification', () => {
  it('valeurs attendues lues par le noyau ; acceptation par la modification ordinaire, tracée', async () => {
    const p = await app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: item.rev, payload: { title: 'Rédiger et valider le cahier des charges' } });
    expect(p).toMatchObject({ kind: 'update', targetItemId: item.id, baseRev: item.rev, stale: false, targetTypeKey: 'action', status: 'pending' });
    expect(p.expected).toEqual({ title: 'Rédiger le cahier des charges', fields: {} });
    expect(p.payload).toEqual({ title: 'Rédiger et valider le cahier des charges', fields: {} });
    const { proposal, item: updated } = await app.call('proposals.accept', { id: p.id, note: 'Vu' });
    expect(updated.id).toBe(item.id);
    expect(updated.title).toBe('Rédiger et valider le cahier des charges');
    expect(proposal).toMatchObject({ status: 'accepted', resultItemId: item.id, decisionNote: 'Vu' });
    const history = await app.call('history.list', { entityId: item.id });
    expect(history.some((e) => e.action === 'updated' && e.correlationId === p.id)).toBe(true);
  });

  it('champs : seuls les champs modifiés sont proposés, avec leur valeur avant ; valeur invalide refusée', async () => {
    const withFields = await app.call('items.update', { id: item.id, rev: item.rev, fields: { priorite: 'normale', responsable: 'Camille' } });
    const p = await app.call('proposals.create', {
      projectId,
      ...src,
      kind: 'update',
      itemId: item.id,
      baseRev: withFields.rev,
      payload: { fields: { priorite: 'haute', responsable: 'Camille', echeance: '2026-10-15' } },
    });
    expect(p.expected).toEqual({ fields: { priorite: 'normale', echeance: null } });
    expect(p.payload.fields).toEqual({ priorite: 'haute', echeance: '2026-10-15' });
    expect(p.payload.title).toBe(item.title);
    await expect(app.call('proposals.accept', { id: p.id, overrides: { fields: { responsable: 'Alex' } } })).rejects.toMatchObject({ code: 'VALIDATION' });
    const r = await app.call('proposals.accept', { id: p.id });
    expect(r.item.fields).toMatchObject({ priorite: 'haute', echeance: '2026-10-15', responsable: 'Camille' });
    expect(r.item.title).toBe(item.title);
    await expect(
      app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: r.item.rev, payload: { fields: { priorite: 'inconnue' } } }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('périmée si l’objet change : acceptation refusée, rien d’écrasé, rejet possible', async () => {
    const p = await app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: item.rev, payload: { title: 'Titre proposé' } });
    const changed = await app.call('items.update', { id: item.id, rev: item.rev, title: 'Titre changé à la main' });
    const listed = (await app.call('proposals.list', { projectId }))[0]!;
    expect(listed.stale).toBe(true);
    await expect(app.call('proposals.accept', { id: p.id })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('périmée') });
    expect((await app.call('items.get', { id: item.id })).title).toBe(changed.title);
    expect((await app.call('proposals.list', { projectId }))[0]!.status).toBe('pending');
    expect((await app.call('proposals.reject', { id: p.id, note: 'Dépassée' })).status).toBe('rejected');
  });

  it('refus à la proposition : révision lue dépassée, aucun changement, objet d’un autre projet ou supprimé', async () => {
    await expect(app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: item.rev + 1, payload: { title: 'X' } })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: item.rev, payload: { title: item.title } })).rejects.toMatchObject({ code: 'VALIDATION' });
    const other = (await app.call('projects.create', { name: 'Q', methodKey: 'exemple.simple_pilotage' })).id;
    await expect(app.call('proposals.create', { projectId: other, ...src, kind: 'update', itemId: item.id, baseRev: item.rev, payload: { title: 'X' } })).rejects.toMatchObject({ code: 'VALIDATION' });
    const deleted = await app.call('items.delete', { id: item.id, rev: item.rev });
    await expect(app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: deleted.rev, payload: { title: 'X' } })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('acceptation avec modification limitée aux champs de la proposition', async () => {
    const p = await app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: item.rev, payload: { title: 'Proposé' } });
    const r = await app.call('proposals.accept', { id: p.id, overrides: { title: 'Retenu par la personne' } });
    expect(r.item.title).toBe('Retenu par la personne');
    const history = await app.call('history.list', { entityId: p.id });
    expect(history.find((e) => e.action === 'accepted')!.data).toMatchObject({ modified: true, kind: 'update' });
  });
});

describe('propositions de transition', () => {
  it('transition existante proposée puis acceptée ; état de départ attendu enregistré', async () => {
    const options = await app.call('items.availableTransitions', { id: item.id });
    const to = options.find((o) => o.allowed)!.to;
    const p = await app.call('proposals.create', { projectId, ...src, kind: 'transition', itemId: item.id, baseRev: item.rev, to });
    expect(p).toMatchObject({ kind: 'transition', toState: to, expected: { state: item.state } });
    await expect(app.call('proposals.accept', { id: p.id, overrides: { title: 'x' } })).rejects.toMatchObject({ code: 'VALIDATION' });
    const r = await app.call('proposals.accept', { id: p.id });
    expect(r.item.state).toBe(to);
    expect(r.proposal.status).toBe('accepted');
  });

  it('transition inexistante refusée à la proposition', async () => {
    await expect(app.call('proposals.create', { projectId, ...src, kind: 'transition', itemId: item.id, baseRev: item.rev, to: 'etat_inexistant' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('décision des écritures de service (P3-2) pour une proposition', () => {
  it('la cible transmise est l’objet visé', async () => {
    const s = app.requireSession();
    const seen: unknown[] = [];
    s.writeAuthorizer = (input) => {
      seen.push(input);
      return { allowed: false, message: 'Proposition refusée pour ce compte.' };
    };
    const operation = { kind: 'extension' as const, operationId: 'exec-1', accountId: 'c', accountName: 'Camille' };
    expect(() =>
      s.runServiceOperation(operation, () => s.proposals.create({ projectId, sourceKind: 'extension', kind: 'update', itemId: item.id, baseRev: item.rev, payload: { title: 'Y' } })),
    ).toThrow(/Proposition refusée/);
    expect(seen).toEqual([expect.objectContaining({ action: 'propose', method: 'proposals.create', target: expect.objectContaining({ projectId, objectId: item.id, typeKey: 'action' }) })]);
    s.writeAuthorizer = null;
    expect(await app.call('proposals.list', { projectId })).toHaveLength(0);
  });
});
