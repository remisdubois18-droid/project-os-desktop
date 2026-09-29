/**
 * Pré-câblage P3-6 (D2-8 ; besoins de N, ADR-N9) : propositions de modification et de transition d'un objet existant,
 * sur l'API réelle (SQLite temporaire). Valeurs attendues lues par le noyau, révision de base, acceptation par les
 * services ordinaires (règles, workflow), proposition périmée refusée sans écrasement, décision des écritures de service.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { ServiceWriteInput } from '../../src/backend/modules/types';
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

describe('revue du pré-câblage P3-6', () => {
  const operation = { kind: 'extension' as const, operationId: 'exec-7', accountId: 'compte-camille', accountName: 'Camille', label: 'Extension « essai » 1.0.0' };

  it('P36-3 : aucune justification par défaut ; transition à commentaire obligatoire refusée sans note, puis acceptée avec la note', async () => {
    const decision = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choisir l’hébergement' });
    const p = await app.call('proposals.create', { projectId, ...src, kind: 'transition', itemId: decision.id, baseRev: decision.rev, to: 'abandonnee' });
    await expect(app.call('proposals.accept', { id: p.id })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
    expect((await app.call('proposals.list', { projectId }))[0]!.status).toBe('pending');
    expect((await app.call('items.get', { id: decision.id })).state).toBe(decision.state);
    const r = await app.call('proposals.accept', { id: p.id, note: 'Hébergement mutualisé retenu ailleurs' });
    expect(r.item.state).toBe('abandonnee');
    const transitioned = (await app.call('history.list', { entityId: decision.id })).find((e) => e.action === 'transitioned')!;
    expect(transitioned.correlationId).toBe(p.id);
    expect((transitioned.data as { comment: string }).comment).toBe('Hébergement mutualisé retenu ailleurs');
  });

  it('P36-4 : sujet transmis à la décision = objet tel qu’il serait après acceptation ; nature de la proposition', async () => {
    const withFields = await app.call('items.update', { id: item.id, rev: item.rev, fields: { priorite: 'normale', responsable: 'Camille' } });
    const s = app.requireSession();
    const seen: ServiceWriteInput[] = [];
    s.writeAuthorizer = (input) => {
      seen.push(input);
      return { allowed: true };
    };
    s.runServiceOperation(operation, () =>
      s.proposals.create({ projectId, sourceKind: 'extension', kind: 'update', itemId: item.id, baseRev: withFields.rev, payload: { fields: { priorite: 'haute' } } }),
    );
    const to = (await app.call('items.availableTransitions', { id: item.id })).find((t) => t.allowed)!.to;
    s.runServiceOperation(operation, () => s.proposals.create({ projectId, sourceKind: 'extension', kind: 'transition', itemId: item.id, baseRev: withFields.rev, to }));
    s.writeAuthorizer = null;
    expect(seen[0]!.target).toMatchObject({ proposalKind: 'update', objectId: item.id, subject: { state: item.state, fields: expect.objectContaining({ priorite: 'haute', responsable: 'Camille' }) } });
    expect(seen[1]!.target).toMatchObject({ proposalKind: 'transition', objectId: item.id, subject: { state: to, fields: expect.objectContaining({ priorite: 'normale', responsable: 'Camille' }) } });
  });

  it('P36-5 : application par politique tracée comme telle ; réservée aux opérations de service ; jamais pour l’IA ni vers un état terminé', async () => {
    const s = app.requireSession();
    const p = await app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: item.rev, payload: { title: 'Titre appliqué par politique' } });
    // Hors opération de service : refus (aucune méthode d'API ne l'expose).
    expect(() => s.proposals.applyByPolicy({ id: p.id, policyRef: 'Politique A' })).toThrow(/opération de service/);
    const seen: ServiceWriteInput[] = [];
    s.writeAuthorizer = (input) => {
      seen.push(input);
      return { allowed: true };
    };
    const r = s.runServiceOperation(operation, () => s.proposals.applyByPolicy({ id: p.id, policyRef: 'Politique A (accord data.write)' }));
    s.writeAuthorizer = null;
    expect(r.item.title).toBe('Titre appliqué par politique');
    expect(r.proposal).toMatchObject({ status: 'accepted', decisionMode: 'policy', decisionRef: 'Politique A (accord data.write)', decisionOperationId: 'exec-7', decidedBy: 'Camille' });
    expect(seen.map((i) => i.method)).toEqual(['proposals.accept', 'items.update']);
    expect(seen.every((i) => i.operation.accountId === 'compte-camille')).toBe(true);
    const applied = (await app.call('history.list', { entityId: p.id })).find((e) => e.action === 'policy_applied')!;
    expect(applied.data).toMatchObject({ mode: 'policy', policy: 'Politique A (accord data.write)', operationId: 'exec-7', account: { id: 'compte-camille', name: 'Camille' } });
    expect((await app.call('history.list', { entityId: item.id })).some((e) => e.action === 'updated' && e.correlationId === p.id)).toBe(true);
    // Validation humaine : mode « human ».
    const current = await app.call('items.get', { id: item.id });
    const q = await app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: current.rev, payload: { title: 'Titre validé' } });
    expect((await app.call('proposals.accept', { id: q.id })).proposal).toMatchObject({ decisionMode: 'human', decisionRef: null, decisionOperationId: null });
    // IA : jamais par politique.
    const ai = await app.call('proposals.create', { projectId, sourceKind: 'ai', targetTypeKey: 'action', payload: { title: 'Proposée par un assistant' } });
    expect(() => s.runServiceOperation(operation, () => s.proposals.applyByPolicy({ id: ai.id, policyRef: 'Politique A' }))).toThrow(/assistant/);
    // État terminé : toujours confirmé par une personne.
    const decision = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choisir' });
    const toDone = await app.call('proposals.create', { projectId, ...src, kind: 'transition', itemId: decision.id, baseRev: decision.rev, to: 'prise' });
    expect(() => s.runServiceOperation(operation, () => s.proposals.applyByPolicy({ id: toDone.id, policyRef: 'Politique A' }))).toThrow(/Décision arrivant dans un état terminé/);
    expect((await app.call('proposals.list', { projectId })).filter((x) => x.status === 'pending').map((x) => x.id).sort()).toEqual([ai.id, toDone.id].sort());
  });

  it('P36-6 et P36-7 : champ calculé refusé à la proposition ; titre modifiable seulement s’il est proposé ; espaces ignorés', async () => {
    await expect(
      app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: item.rev, payload: { fields: { duree: 3 } } }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('champ calculé') });
    const p = await app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: item.rev, payload: { fields: { priorite: 'haute' } } });
    await expect(app.call('proposals.accept', { id: p.id, overrides: { title: 'Autre titre' } })).rejects.toMatchObject({ code: 'VALIDATION' });
    const withTitle = await app.call('proposals.create', { projectId: projectId, ...src, kind: 'update', itemId: item.id, baseRev: item.rev, payload: { title: 'Titre proposé' } });
    const r = await app.call('proposals.accept', { id: withTitle.id, overrides: { title: '  Titre proposé  ' } });
    const accepted = (await app.call('history.list', { entityId: withTitle.id })).find((e) => e.action === 'accepted')!;
    expect(r.item.title).toBe('Titre proposé');
    expect((accepted.data as { modified: boolean }).modified).toBe(false);
  });

  it('P36-11 : source lisible prise de l’opération de service, jamais d’un paramètre', async () => {
    const s = app.requireSession();
    const p = s.runServiceOperation(operation, () => s.proposals.create({ projectId, sourceKind: 'extension', targetTypeKey: 'action', payload: { title: 'Depuis une extension' } }));
    expect(p.sourceLabel).toBe('Extension « essai » 1.0.0');
    const direct = await app.call('proposals.create', { projectId, ...src, targetTypeKey: 'action', payload: { title: 'Directe' } });
    expect(direct.sourceLabel).toBeNull();
    const forged = await app.invoke('proposals.create', { projectId, ...src, targetTypeKey: 'action', payload: { title: 'X' }, sourceLabel: 'Extension officielle' });
    expect(forged.ok).toBe(false);
  });

  it('P36-9 et P36-12 : erreur de contrat qui nomme le champ ; projet clos refusé à la proposition', async () => {
    const bad = await app.invoke('proposals.create', { projectId, ...src, kind: 'transition', itemId: item.id, baseRev: item.rev });
    expect(bad.ok).toBe(false);
    expect(JSON.stringify(!bad.ok && bad.error)).toContain('to');
    app.requireSession().db.run("UPDATE projects SET status = 'closed' WHERE id = ?", projectId);
    await expect(app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: item.rev, payload: { title: 'Y' } })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('vérification de levée de P3-6 (LP36-1 à LP36-8)', () => {
  const operation = { kind: 'extension' as const, operationId: 'exec-9', accountId: 'compte-camille', accountName: 'Camille', label: 'Extension « essai » 1.0.0' };

  it('LP36-1 : aucune décision humaine dans une opération de service', async () => {
    const s = app.requireSession();
    const p = await app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: item.rev, payload: { title: 'X' } });
    expect(() => s.runServiceOperation(operation, () => s.proposals.accept({ id: p.id }))).toThrow(/opération de service/);
    expect(() => s.runServiceOperation(operation, () => s.proposals.reject({ id: p.id }))).toThrow(/opération de service/);
    expect((await app.call('proposals.list', { projectId }))[0]!.status).toBe('pending');
  });

  it('LP36-2 et LP36-3 : politique refusée pour une transition à commentaire obligatoire et pour une autre source', async () => {
    const s = app.requireSession();
    const decision = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choisir', fields: { decideur: 'Camille', date_decision: '2026-09-29' } });
    const taken = await app.call('items.transition', { id: decision.id, rev: decision.rev, to: 'prise' });
    const reopen = await app.call('proposals.create', { projectId, ...src, kind: 'transition', itemId: decision.id, baseRev: taken.rev, to: 'a_instruire' });
    for (const note of [undefined, 'Réouverture automatique']) {
      expect(() => s.runServiceOperation(operation, () => s.proposals.applyByPolicy({ id: reopen.id, policyRef: 'Politique A', ...(note ? { note } : {}) }))).toThrow(/exige un commentaire/);
    }
    const fromMeeting = await app.call('proposals.create', { projectId, sourceKind: 'meeting', kind: 'update', itemId: item.id, baseRev: item.rev, payload: { title: 'Titre de réunion' } });
    expect(() => s.runServiceOperation(operation, () => s.proposals.applyByPolicy({ id: fromMeeting.id, policyRef: 'Politique A' }))).toThrow(/source « meeting »/);
    expect((await app.call('proposals.list', { projectId })).every((p) => p.status === 'pending')).toBe(true);
  });

  it('LP36-5 : opération « assistant » refusée ; état annulé terminal ; provenance d’une création par politique ; libellé borné', async () => {
    const s = app.requireSession();
    const created = await app.call('proposals.create', { projectId, ...src, targetTypeKey: 'action', payload: { title: 'Créée par politique' } });
    const assistant = { kind: 'assistant' as const, operationId: 'run-1', accountId: 'c', accountName: 'Camille' };
    expect(() => s.runServiceOperation(assistant, () => s.proposals.applyByPolicy({ id: created.id, policyRef: 'Politique A' }))).toThrow(/assistant/);
    // Même source que l'opération : l'opération d'un assistant n'applique jamais rien (D-08).
    const sameSource = await app.call('proposals.create', { projectId, sourceKind: 'assistant', targetTypeKey: 'action', payload: { title: 'Source assistant' } });
    expect(() => s.runServiceOperation(assistant, () => s.proposals.applyByPolicy({ id: sameSource.id, policyRef: 'Politique A' }))).toThrow(/IA/);
    const decision = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choisir' });
    const toCancelled = await app.call('proposals.create', { projectId, ...src, kind: 'transition', itemId: decision.id, baseRev: decision.rev, to: 'abandonnee' });
    expect(() => s.runServiceOperation(operation, () => s.proposals.applyByPolicy({ id: toCancelled.id, policyRef: 'Politique A', note: 'x' }))).toThrow(/état terminé/);
    const r = s.runServiceOperation(operation, () => s.proposals.applyByPolicy({ id: created.id, policyRef: 'Politique A' }));
    expect(r.item.origin).toMatchObject({ kind: 'proposal', validatedBy: 'Camille', policy: 'Politique A' });
    const long = s.runServiceOperation({ ...operation, label: 'L'.repeat(600) }, () =>
      s.proposals.create({ projectId, sourceKind: 'extension', targetTypeKey: 'action', payload: { title: 'Libellé long' } }),
    );
    expect(long.sourceLabel).toHaveLength(500);
  });

  it('LP36-8 : la décision d’une proposition transmet sa nature', async () => {
    const s = app.requireSession();
    const p = await app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: item.rev, payload: { title: 'Y' } });
    const seen: ServiceWriteInput[] = [];
    s.writeAuthorizer = (input) => {
      seen.push(input);
      return { allowed: true };
    };
    s.runServiceOperation(operation, () => s.proposals.applyByPolicy({ id: p.id, policyRef: 'Politique A' }));
    s.writeAuthorizer = null;
    expect(seen.find((i) => i.method === 'proposals.accept')!.target).toMatchObject({ proposalKind: 'update', objectId: item.id });
  });
});
