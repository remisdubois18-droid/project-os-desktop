/**
 * Tranche `uc08-E2` (sécurité en lecture ; UC-08 M1, M3, UC-30 ; R-21, 10A ; fiche `uc08-visibilite` v14 §3, C-18 (i)) —
 * poste détenteur, mode équipe. Un lien `produced_by` d'un objet vers une réunion ouvre la lecture de l'objet à tous les
 * invités de la réunion (`guestsOf`). Trois chemins le posaient sans droit sur la réunion (§1.9) : `proposals.create` puis
 * acceptation (chemin 1), `providers.run` direct (chemin 2), `links.create` (chemin 3). Après E2 :
 * - règle 1 : `links.create` de genre `produced_by` par l'API refusé `VALIDATION` en équipe (mode individuel inchangé) ;
 * - règle 2 : `links.delete` d'un lien `produced_by` vers une réunion exige **en plus** « Créer une proposition depuis une
 *   réunion » sur elle (décision ordinaire du catalogue faite d'abord, inchangée) ;
 * - règle 3 : la source d'une proposition est décidée à blanc (`meetings.createProposal` sur une réunion, `items.get` sur
 *   un autre élément), quel que soit `sourceKind` ; un seul refus `FORBIDDEN` pour une source inconnue et une source non
 *   accessible.
 *
 * Classement des cases : « rouge » (échoue à la tête `cdd64cdc`), « garde » (verte à la tête, échoue après une
 * modification fautive), « relevé » (constaté, même résultat avant et après). Comptes de la fiche (sondes rev11 à v14) :
 * Tia (type « action » en lecture et écriture), Lia (type « reunion » en lecture, liens en écriture), Rémi (type
 * « reunion » en lecture et écriture), Rémi-L (Rémi plus les liens en écriture sur le projet), Wil (écrit les actions sans
 * les lire), Direct (lecture du projet, « Envoyer une demande à un assistant », propositions en écriture sur le projet,
 * aucun droit `meetings`), Gus (portée objet sur Copil), Obs (préréglage Observateur), Gil (invité de Copil, aucun rôle),
 * Ext2 et Ext (extracteurs sans droit `meetings`, avec et sans « Créer une proposition » ; gardes de la fiche).
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { findPreset } from '../../src/core/access/presets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { newId } from '../../src/core/domain/ids';
import { PROVIDER_CATALOG } from '../../src/core/providers';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

let env: TestEnv;
afterEach(() => env?.cleanup());
let server: SimulatedAssistantServer;
const REPLY = JSON.stringify({ actions: [{ title: 'Action de l’assistant', assignee: null, due: null, excerpt: null }] });
beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: 'cle-factice', reply: () => REPLY, transcript: 'Compte rendu du copil. Une action à mener.' });
});
afterAll(async () => {
  await server.close();
});

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const type = (typeKey: string) => ({ kind: 'type', typeKey }) as const;
const object = (objectId: string) => ({ kind: 'object', objectId }) as const;
const project = (projectId: string) => ({ kind: 'project', projectId }) as const;
const group = (g: string, nature: 'read' | 'write'): AccessPermission['grant'] => ({ kind: 'group', group: g, nature });

const SOURCE_REFUSED = 'La source indiquée n’existe pas ou ce compte ne peut pas y rattacher une proposition.';
const DETACH_REFUSED =
  'Retrait refusé : ce lien rattache un élément à la réunion qui l’a produit ; le retirer demande aussi « Créer une proposition depuis une réunion » sur cette réunion.';
const RESERVED_KIND = 'Ce genre de lien est posé par l’acceptation d’une proposition de réunion ; il ne se crée pas à la main.';

/** Refus d'un appel (code, message, détails). */
async function failure(call: Promise<unknown>): Promise<{ code: unknown; message: unknown; details: unknown }> {
  try {
    await call;
  } catch (e) {
    const x = e as { code?: unknown; message?: unknown; details?: unknown };
    return { code: x.code, message: x.message, details: x.details };
  }
  throw new Error('Appel accepté : un refus était attendu.');
}

/**
 * Projet Alpha (méthode fournie), réunion Copil (ref, titre « Copil secret »), actions AUTRE et SECRETE-S, invité Gil
 * (participant relié, aucun rôle) ; comptes de la fiche créés par l'administratrice Camille. `modules` : modules réels
 * dont on garde le contexte (rejeu d'une opération reçue).
 */
async function world() {
  env = testEnv();
  const contexts = new Map<string, ModuleContext>();
  const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
    m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
  );
  const app = env.makeApp({ modules });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const copil = (await app.call('meetings.schedule', { projectId: alpha, title: 'Copil secret', date: '2026-10-10' })).meeting;
  const autre = await app.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Action AUTRE' });
  const secrete = await app.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Action SECRETE-S' });
  const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const accounts: Record<string, { id: string; name: string }> = {};
  const add = async (name: string, permissions: AccessPermission[]) => {
    await app.call('access.selectAccount', { accountId: camille.id });
    const acc = await app.call('access.createAccount', { name });
    if (permissions.length) {
      const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    }
    accounts[name] = acc;
    return acc;
  };
  await add('Tia', [
    { grant: READ, scope: type('action') },
    { grant: WRITE, scope: type('action') },
  ]);
  await add('Lia', [
    { grant: READ, scope: type('reunion') },
    { grant: group('links', 'write'), scope: WS },
  ]);
  await add('Rémi', [
    { grant: READ, scope: type('reunion') },
    { grant: WRITE, scope: type('reunion') },
  ]);
  await add('Rémi-L', [
    { grant: READ, scope: type('reunion') },
    { grant: WRITE, scope: type('reunion') },
    { grant: group('links', 'write'), scope: project(alpha) },
  ]);
  await add('Wil', [{ grant: WRITE, scope: type('action') }]);
  await add('Direct', [
    { grant: READ, scope: project(alpha) },
    { grant: { kind: 'capability', method: 'providers.run' }, scope: project(alpha) },
    { grant: group('proposals', 'write'), scope: project(alpha) },
  ]);
  await add('Gus', [
    { grant: READ, scope: object(copil.id) },
    { grant: WRITE, scope: object(copil.id) },
  ]);
  // Q-AP-8 : le préréglage Observateur n'a plus l'aperçu de l'assistant ; ces gardes l'exigent, il est donc ajouté explicitement.
  await add('Obs', [...findPreset('observateur')!.permissions, { grant: { kind: 'capability', method: 'providers.preview' }, scope: WS }]);
  const gil = await add('Gil', []);
  await app.call('access.selectAccount', { accountId: camille.id });
  await app.call('meetings.addParticipant', { meetingId: copil.id, accountId: gil.id });
  const as = async (name: string) => {
    await app.call('access.selectAccount', { accountId: name === 'Camille' ? camille.id : accounts[name]!.id });
  };
  return { app, alpha, copil, autre, secrete, camille, accounts, as, sync: () => contexts.get('sync')! };
}
type World = Awaited<ReturnType<typeof world>>;

/** Lien `produced_by` d'un objet vers la réunion, posé par l'acceptation d'une proposition de Copil (administratrice). */
async function producedByCopil(w: World, title: string): Promise<{ itemId: string; linkId: string }> {
  await w.as('Camille');
  const prop = await w.app.call('meetings.createProposal', { meetingId: w.copil.id, targetTypeKey: 'action', title });
  const { item } = await w.app.call('meetings.acceptProposal', { id: prop.proposal.id });
  const link = (await w.app.call('links.list', { projectId: w.alpha, itemId: item.id, kind: 'produced_by' })).find((l) => l.toId === w.copil.id)!;
  expect(link).toBeTruthy();
  return { itemId: item.id, linkId: link.id };
}

const linksOf = (w: World, fromId: string) =>
  w.app.requireSession().db.all<{ to_id: string; kind: string }>('SELECT to_id, kind FROM links WHERE from_id = ? ORDER BY kind', fromId);

/* ------------------------------------------------------------------ Règle 3 : source d'une proposition (chemins 1 et 2) */

describe('règle 3 : source d’une proposition décidée à blanc, quel que soit sourceKind', () => {
  it('Tia (type action) : création et modification rattachées à Copil refusées FORBIDDEN, `meeting` et `bidon` (rouge) ; source AUTRE acceptée (garde)', async () => {
    const w = await world();
    await w.as('Tia');
    for (const sourceKind of ['meeting', 'bidon']) {
      const create = await failure(
        w.app.call('proposals.create', { projectId: w.alpha, sourceKind, sourceId: w.copil.id, targetTypeKey: 'action', payload: { title: `Action A TIA ${sourceKind}` } }),
      );
      expect(create).toEqual({ code: 'FORBIDDEN', message: SOURCE_REFUSED, details: { reason: 'proposal_source' } });
      const update = await failure(
        w.app.call('proposals.create', { projectId: w.alpha, sourceKind, sourceId: w.copil.id, kind: 'update', itemId: w.autre.id, baseRev: w.autre.rev, payload: { title: 'Nouveau titre' } }),
      );
      expect(update).toEqual(create);
    }
    await w.as('Camille');
    expect(await w.app.call('proposals.list', { projectId: w.alpha })).toEqual([]);
    await w.as('Tia');
    // Source lisible qui n'est pas une réunion : acceptée avant [V : v14] et après.
    const ok = await w.app.call('proposals.create', { projectId: w.alpha, sourceKind: 'bidon', sourceId: w.autre.id, targetTypeKey: 'action', payload: { title: 'Suite de AUTRE' } });
    expect(ok).toMatchObject({ status: 'pending', sourceId: w.autre.id });
    const upd = await w.app.call('proposals.create', { projectId: w.alpha, sourceKind: 'meeting', sourceId: w.autre.id, kind: 'update', itemId: w.autre.id, baseRev: w.autre.rev, payload: { title: 'Titre revu' } });
    expect(upd).toMatchObject({ status: 'pending', sourceId: w.autre.id, kind: 'update' });
    // Source qui n'est pas une réunion : seule la lecture est demandée — Direct (lit le projet, n'écrit pas les actions,
    // aucun droit `meetings`) y rattache.
    await w.as('Direct');
    const read = await w.app.call('proposals.create', { projectId: w.alpha, sourceKind: 'bidon', sourceId: w.autre.id, targetTypeKey: 'action', payload: { title: 'Suite lue par Direct' } });
    expect(read).toMatchObject({ status: 'pending', sourceId: w.autre.id, createdBy: 'Direct' });
  }, 60_000);

  it('chaîne rev11c : la proposition de Tia rattachée à Copil n’existe pas, rien n’est produit par Copil (rouge)', async () => {
    const w = await world();
    await w.as('Tia');
    const refused = await failure(
      w.app.call('proposals.create', { projectId: w.alpha, sourceKind: 'bidon', sourceId: w.copil.id, targetTypeKey: 'action', payload: { title: 'Action A TIA' } }),
    );
    expect(refused.code).toBe('FORBIDDEN');
    await w.as('Camille');
    expect((await w.app.call('proposals.list', { projectId: w.alpha })).map((p) => p.payload.title)).not.toContain('Action A TIA');
    const detail = await w.app.call('meetings.get', { meetingId: w.copil.id });
    expect(JSON.stringify(detail)).not.toContain('Action A TIA');
    expect(detail.produced).toEqual([]);
  }, 60_000);

  it('Wil (écrit les actions sans les lire) : Copil, action illisible et source inconnue — même code, même message, mêmes détails (rouge : NOT_FOUND à la tête)', async () => {
    const w = await world();
    await w.as('Wil');
    const attempt = (sourceId: string) =>
      failure(w.app.call('proposals.create', { projectId: w.alpha, sourceKind: 'bidon', sourceId, targetTypeKey: 'action', payload: { title: 'Action de Wil' } }));
    const copil = await attempt(w.copil.id);
    const hidden = await attempt(w.secrete.id);
    const unknown = await attempt(newId());
    expect(copil).toEqual({ code: 'FORBIDDEN', message: SOURCE_REFUSED, details: { reason: 'proposal_source' } });
    expect(hidden).toEqual(copil);
    expect(unknown).toEqual(copil);
    // Aucun titre ni référence de la source dans le refus.
    for (const secret of ['Copil secret', w.copil.ref, 'SECRETE-S', w.secrete.ref]) expect(JSON.stringify([copil, hidden, unknown])).not.toContain(secret);
  }, 60_000);

  it('gardes : Rémi propose depuis Copil (meetings.createProposal et proposals.create d’une réunion) ; l’administratrice reçoit encore « introuvable »', async () => {
    const w = await world();
    await w.as('Rémi');
    const viaMeeting = await w.app.call('meetings.createProposal', { meetingId: w.copil.id, targetTypeKey: 'action', title: 'Action issue du copil' });
    expect(viaMeeting.proposal).toMatchObject({ status: 'pending', sourceId: w.copil.id });
    const direct = await w.app.call('proposals.create', { projectId: w.alpha, sourceKind: 'meeting', sourceId: w.copil.id, targetTypeKey: 'reunion', payload: { title: 'Autre suivi', fields: { date_reunion: '2026-10-20' } } });
    expect(direct).toMatchObject({ status: 'pending', sourceId: w.copil.id });
    // Lecture de tout l'espace : la source inconnue reste « introuvable » (aucun oracle pour qui lit tout).
    await w.as('Camille');
    const unknown = await failure(w.app.call('proposals.create', { projectId: w.alpha, sourceKind: 'bidon', sourceId: newId(), targetTypeKey: 'action', payload: { title: 'X' } }));
    expect(unknown.code).toBe('NOT_FOUND');
  }, 60_000);

  it('écriture de service (opération « assistant ») : Gus (portée objet sur Copil) acceptée (garde) ; Direct (aucun droit `meetings`) refusée (rouge)', async () => {
    const w = await world();
    const s = w.app.requireSession();
    const gus = w.accounts['Gus']!;
    const p = s.runServiceOperation({ kind: 'assistant', operationId: randomUUID(), accountId: gus.id, accountName: gus.name }, () =>
      s.proposals.create({ projectId: w.alpha, sourceKind: 'ai', sourceId: w.copil.id, targetTypeKey: 'action', payload: { title: 'Action de l’assistant de Gus' } }),
    );
    expect(p).toMatchObject({ status: 'pending', sourceId: w.copil.id, createdBy: 'Gus' });
    // Même opération de service pour Direct (aucun droit `meetings`) : refusée par la règle 3 (rouge).
    const direct = w.accounts['Direct']!;
    let refused: unknown = null;
    try {
      s.runServiceOperation({ kind: 'assistant', operationId: randomUUID(), accountId: direct.id, accountName: direct.name }, () =>
        s.proposals.create({ projectId: w.alpha, sourceKind: 'ai', sourceId: w.copil.id, targetTypeKey: 'action', payload: { title: 'Action de Direct' } }),
      );
    } catch (e) {
      refused = e;
    }
    expect(refused).toMatchObject({ code: 'FORBIDDEN', message: SOURCE_REFUSED });
  }, 60_000);

  it('assistant direct (fournisseur simulé) : Direct, source Copil — refusé FORBIDDEN avant l’envoi, aucune requête (rouge) ; sans source — propositions créées (garde)', async () => {
    const w = await world();
    await w.as('Camille');
    const d = PROVIDER_CATALOG.find((x) => x.capability === 'assistant' && x.protocol === 'openai')!;
    let c = await w.app.call('providers.create', { providerId: d.id, baseUrl: server.base.openai });
    c = await w.app.call('providers.setKey', { id: c.id, key: 'cle-factice' });
    c = await w.app.call('providers.update', { id: c.id, rev: (await w.app.call('providers.get', { id: c.id })).rev, model: 'modele-simule-a' });
    expect((await w.app.call('providers.test', { id: c.id })).ok).toBe(true);
    c = await w.app.call('providers.enable', { id: c.id, rev: (await w.app.call('providers.get', { id: c.id })).rev, consent: true });
    await w.as('Direct');
    const input = { configId: c.id, projectId: w.alpha, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Compte rendu : une action.' };
    const withSource = { ...input, sourceItemId: w.copil.id };
    // E2 seule : la requête partait, puis chaque proposition était refusée par la règle 3. E2-b avance ce refus avant
    // l'envoi (`providers.run`, avant `prepare`) : même code, même message, et aucune requête au fournisseur simulé.
    const chats = () => server.requests.filter((r) => r.path.endsWith('/chat/completions')).length;
    const fingerprint = (await w.app.call('providers.preview', withSource)).fingerprint;
    const sent = chats();
    expect(await failure(w.app.call('providers.run', { ...withSource, fingerprint }))).toEqual({ code: 'FORBIDDEN', message: SOURCE_REFUSED, details: { reason: 'proposal_source' } });
    expect(chats()).toBe(sent);
    const plain = await w.app.call('providers.run', { ...input, fingerprint: (await w.app.call('providers.preview', input)).fingerprint });
    expect(plain.proposals.map((p) => [p.payload.title, p.sourceId])).toEqual([['Action de l’assistant', null]]);
  }, 60_000);

  it('garde : Obs (Observateur), providers.preview avec la source Copil passe le contrôle d’accès (NOT_FOUND sur la connexion)', async () => {
    const w = await world();
    await w.as('Obs');
    const preview = await failure(
      w.app.call('providers.preview', { configId: newId(), projectId: w.alpha, assistant: 'meeting-actions', targetTypeKey: 'action', text: 'Texte.', sourceItemId: w.copil.id }),
    );
    expect(preview.code).toBe('NOT_FOUND');
  }, 60_000);

  it('relevé : proposition rattachée à Copil reçue d’un point ancien (rejeu reçu, aucun contrôle), acceptée après E2 — lien `produced_by` créé, Gil lit l’objet (limite écrite)', async () => {
    const w = await world();
    const tia = w.accounts['Tia']!;
    const proposalId = newId();
    const op = {
      id: newId(),
      method: 'proposals.create',
      params: { projectId: w.alpha, sourceKind: 'bidon', sourceId: w.copil.id, targetTypeKey: 'action', payload: { title: 'Venue d’un point ancien' } },
      createdIds: [proposalId],
      accountId: tia.id,
      accountName: tia.name,
      source: 'received' as const,
      scopes: [{ kind: 'project' as const, projectId: w.alpha }],
    };
    expect(await w.sync().capture.replay(op)).toMatchObject({ ok: true });
    await w.as('Camille');
    const { item } = await w.app.call('proposals.accept', { id: proposalId });
    expect(linksOf(w, item.id)).toEqual([{ to_id: w.copil.id, kind: 'produced_by' }]);
    await w.as('Gil');
    expect(await w.app.call('items.get', { id: item.id })).toMatchObject({ title: 'Venue d’un point ancien' });
  }, 60_000);
});

/* ------------------------------------------------------------------ Règle 1 : genre `produced_by` réservé (chemin 3) */

describe('règle 1 : links.create de genre produced_by refusé par l’API en équipe', () => {
  it('chaîne rev12 : Lia relie SECRETE-S à Copil — VALIDATION, aucun lien, Gil toujours refusé (rouge) ; `relates_to` depuis SECRETE-S, qu’elle ne lit pas : « introuvable » (décision (i), 1b-suite) ; `relates_to` entre deux réunions qu’elle lit : accepté (garde)', async () => {
    const w = await world();
    await w.as('Lia');
    const refused = await failure(w.app.call('links.create', { projectId: w.alpha, fromId: w.secrete.id, toId: w.copil.id, kind: 'produced_by' }));
    expect(refused).toMatchObject({ code: 'VALIDATION', message: RESERVED_KIND });
    expect(linksOf(w, w.secrete.id)).toEqual([]);
    await w.as('Gil');
    expect((await failure(w.app.call('items.get', { id: w.secrete.id }))).code).toBe('FORBIDDEN');
    await w.as('Lia');
    // Intégration de 1b-suite (R1, 1b-S-D6) : ancienne attente « lien posé » ; la source non lue répond comme un identifiant inconnu.
    const hidden = await failure(w.app.call('links.create', { projectId: w.alpha, fromId: w.secrete.id, toId: w.copil.id, kind: 'relates_to' }));
    expect(hidden).toMatchObject({ code: 'NOT_FOUND', message: 'Élément introuvable.' });
    expect(linksOf(w, w.secrete.id)).toEqual([]);
    await w.as('Camille');
    const suivant = (await w.app.call('meetings.schedule', { projectId: w.alpha, title: 'Copil suivant', date: '2026-10-17' })).meeting;
    await w.as('Lia');
    const other = await w.app.call('links.create', { projectId: w.alpha, fromId: w.copil.id, toId: suivant.id, kind: 'relates_to' });
    expect(other).toMatchObject({ kind: 'relates_to', toId: suivant.id });
    await w.as('Gil');
    expect((await failure(w.app.call('items.get', { id: w.secrete.id }))).code).toBe('FORBIDDEN');
  }, 60_000);

  it('l’administratrice non plus ne crée pas ce genre à la main (rouge) ; la décision ordinaire reste faite d’abord : Gil (aucun rôle) reçoit le refus du catalogue', async () => {
    const w = await world();
    await w.as('Camille');
    expect(await failure(w.app.call('links.create', { projectId: w.alpha, fromId: w.autre.id, toId: w.copil.id, kind: 'produced_by' }))).toMatchObject({
      code: 'VALIDATION',
      message: RESERVED_KIND,
    });
    await w.as('Gil');
    const gil = await failure(w.app.call('links.create', { projectId: w.alpha, fromId: w.autre.id, toId: w.copil.id, kind: 'produced_by' }));
    expect(gil.code).toBe('FORBIDDEN');
    expect(gil.message).not.toBe(RESERVED_KIND);
  }, 60_000);

  it('mode individuel inchangé : links.create de genre produced_by accepté, source inconnue d’une proposition « introuvable » (garde)', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Solo' });
    const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const copil = (await app.call('meetings.schedule', { projectId: alpha, title: 'Copil', date: '2026-10-10' })).meeting;
    const a = await app.call('items.create', { projectId: alpha, typeKey: 'action', title: 'A' });
    expect(await app.call('links.create', { projectId: alpha, fromId: a.id, toId: copil.id, kind: 'produced_by' })).toMatchObject({ kind: 'produced_by' });
    const link = (await app.call('links.list', { projectId: alpha, itemId: a.id, kind: 'produced_by' }))[0]!;
    expect(await app.call('links.delete', { id: link.id })).toBeNull();
    expect((await failure(app.call('proposals.create', { projectId: alpha, sourceKind: 'bidon', sourceId: newId(), targetTypeKey: 'action', payload: { title: 'X' } }))).code).toBe('NOT_FOUND');
    expect(await app.call('proposals.create', { projectId: alpha, sourceKind: 'meeting', sourceId: copil.id, targetTypeKey: 'action', payload: { title: 'Y' } })).toMatchObject({ sourceId: copil.id });
  }, 60_000);
});

/* ------------------------------------------------------------------ Règle 2 : retrait d'un lien `produced_by` */

describe('règle 2 : links.delete d’un lien produced_by vers une réunion exige aussi de pouvoir proposer depuis elle', () => {
  it('Lia (liens sur l’espace, n’écrit pas Copil) : refusée FORBIDDEN avec le message de la règle 2, lien gardé (rouge)', async () => {
    const w = await world();
    const { itemId, linkId } = await producedByCopil(w, 'Produite pour Lia');
    await w.as('Lia');
    const refused = await failure(w.app.call('links.delete', { id: linkId }));
    expect(refused).toEqual({ code: 'FORBIDDEN', message: DETACH_REFUSED, details: { capability: 'meetings.createProposal', reason: 'produced_by_link' } });
    expect(linksOf(w, itemId)).toEqual([{ to_id: w.copil.id, kind: 'produced_by' }]);
    for (const secret of ['Copil secret', w.copil.ref, 'Produite pour Lia']) expect(JSON.stringify(refused)).not.toContain(secret);
  }, 60_000);

  it('relevé : Rémi (portée de type) refusé par la décision ordinaire (« Supprimer un lien »), avant comme après — jamais par le message d’E2', async () => {
    const w = await world();
    const { itemId, linkId } = await producedByCopil(w, 'Produite pour Rémi');
    await w.as('Rémi');
    const refused = await failure(w.app.call('links.delete', { id: linkId }));
    expect(refused.code).toBe('FORBIDDEN');
    expect(refused.message).not.toBe(DETACH_REFUSED);
    expect(refused.details).toMatchObject({ capability: 'links.delete' });
    expect(linksOf(w, itemId)).toHaveLength(1);
  }, 60_000);

  it('gardes : Rémi-L et l’administratrice retirent le lien', async () => {
    const w = await world();
    const one = await producedByCopil(w, 'Produite pour Rémi-L');
    const two = await producedByCopil(w, 'Produite pour Camille');
    await w.as('Rémi-L');
    expect(await w.app.call('links.delete', { id: one.linkId })).toBeNull();
    await w.as('Camille');
    expect(await w.app.call('links.delete', { id: two.linkId })).toBeNull();
    expect([...linksOf(w, one.itemId), ...linksOf(w, two.itemId)]).toEqual([]);
    // Lien introuvable : `NOT_FOUND` du service, comme avant.
    expect((await failure(w.app.call('links.delete', { id: newId() }))).code).toBe('NOT_FOUND');
  }, 60_000);

  it('`to_id` absent de la table des éléments (objet hors de la copie détenue) : Lia refusée FORBIDDEN `produced_by_link`, l’administratrice le retire (rouge contre « if (!to.meeting) return; »)', async () => {
    const w = await world();
    const one = await producedByCopil(w, 'Produite hors copie 1');
    const two = await producedByCopil(w, 'Produite hors copie 2');
    // Lien dont la cible n'est pas dans la table des éléments (copie partielle : `links.to_id` sans clé étrangère).
    const db = w.app.requireSession().db;
    const absentOne = newId();
    const absentTwo = newId();
    db.run('UPDATE links SET to_id = ? WHERE id = ?', absentOne, one.linkId);
    db.run('UPDATE links SET to_id = ? WHERE id = ?', absentTwo, two.linkId);
    expect(db.get('SELECT 1 AS x FROM items WHERE id IN (?, ?)', absentOne, absentTwo)).toBeUndefined();
    // Lia (liens sur l'espace, aucune permission sur tout l'espace pour la cible non résolue) : refus de la règle 2.
    await w.as('Lia');
    const refused = await failure(w.app.call('links.delete', { id: one.linkId }));
    expect(refused).toEqual({ code: 'FORBIDDEN', message: DETACH_REFUSED, details: { capability: 'meetings.createProposal', reason: 'produced_by_link' } });
    expect(linksOf(w, one.itemId)).toEqual([{ to_id: absentOne, kind: 'produced_by' }]);
    // L'administratrice (tout l'espace) passe la décision sur la cible non résolue.
    await w.as('Camille');
    expect(await w.app.call('links.delete', { id: two.linkId })).toBeNull();
    expect(linksOf(w, two.itemId)).toEqual([]);
  }, 60_000);

  it('ligne de réunion corrompue (valeurs hors méthode, puis champs illisibles) : aucune WORKSPACE_INVALID avant la décision — Lia et Wil reçoivent le refus commun, l’administratrice retire le lien', async () => {
    const w = await world();
    const one = await producedByCopil(w, 'Produite avant corruption 1');
    const two = await producedByCopil(w, 'Produite avant corruption 2');
    const s = w.app.requireSession();
    const invalidOf = (id: string): unknown => {
      try {
        s.items.get(id);
      } catch (e) {
        return (e as { code?: unknown }).code;
      }
      return 'lu';
    };
    const unknownSource = async () =>
      failure(w.app.call('proposals.create', { projectId: w.alpha, sourceKind: 'bidon', sourceId: newId(), targetTypeKey: 'action', payload: { title: 'Action de Wil' } }));
    for (const fields of [JSON.stringify({ date_reunion: 42 }), '{ illisible']) {
      s.db.run('UPDATE items SET fields = ? WHERE id = ?', fields, w.copil.id);
      // Précondition : le service ordinaire des éléments refuse cette ligne.
      expect(invalidOf(w.copil.id)).toBe('WORKSPACE_INVALID');
      // Règle 2 : Lia reçoit le refus d'E2, jamais WORKSPACE_INVALID ; le lien reste.
      await w.as('Lia');
      expect(await failure(w.app.call('links.delete', { id: one.linkId }))).toEqual({
        code: 'FORBIDDEN',
        message: DETACH_REFUSED,
        details: { capability: 'meetings.createProposal', reason: 'produced_by_link' },
      });
      expect(linksOf(w, one.itemId)).toEqual([{ to_id: w.copil.id, kind: 'produced_by' }]);
      // Règle 3 : Wil reçoit le refus commun, identique à celui d'une source inconnue.
      await w.as('Wil');
      const copil = await failure(w.app.call('proposals.create', { projectId: w.alpha, sourceKind: 'bidon', sourceId: w.copil.id, targetTypeKey: 'action', payload: { title: 'Action de Wil' } }));
      expect(copil).toEqual({ code: 'FORBIDDEN', message: SOURCE_REFUSED, details: { reason: 'proposal_source' } });
      expect(await unknownSource()).toEqual(copil);
    }
    // L'administratrice passe la décision ; le lien est retiré (le service des liens ne relit pas la réunion).
    await w.as('Camille');
    expect(await w.app.call('links.delete', { id: two.linkId })).toBeNull();
    expect(linksOf(w, two.itemId)).toEqual([]);
    // Après une décision accordée, la ligne corrompue est signalée par le service ordinaire (proposition de Rémi).
    await w.as('Rémi');
    expect((await failure(w.app.call('proposals.create', { projectId: w.alpha, sourceKind: 'meeting', sourceId: w.copil.id, targetTypeKey: 'reunion', payload: { title: 'Suivi' } }))).code).toBe(
      'WORKSPACE_INVALID',
    );
  }, 60_000);

  it('garde : lien produced_by vers un élément qui n’est pas une réunion (AUTRE) — Lia le retire, Gil ne lit l’objet ni avant ni après', async () => {
    const w = await world();
    await w.as('Tia');
    const prop = await w.app.call('proposals.create', { projectId: w.alpha, sourceKind: 'bidon', sourceId: w.autre.id, targetTypeKey: 'action', payload: { title: 'Issue de AUTRE' } });
    await w.as('Camille');
    const { item } = await w.app.call('proposals.accept', { id: prop.id });
    expect(linksOf(w, item.id)).toEqual([{ to_id: w.autre.id, kind: 'produced_by' }]);
    await w.as('Gil');
    expect((await failure(w.app.call('items.get', { id: item.id }))).code).toBe('FORBIDDEN');
    await w.as('Lia');
    const link = w.app.requireSession().db.get<{ id: string }>('SELECT id FROM links WHERE from_id = ?', item.id)!;
    expect(await w.app.call('links.delete', { id: link.id })).toBeNull();
    await w.as('Gil');
    expect((await failure(w.app.call('items.get', { id: item.id }))).code).toBe('FORBIDDEN');
  }, 60_000);
});

/* ------------------------------------------------------------------ Limite : type qui a perdu le trait « réunion » */

describe('limite écrite : une ancienne réunion dont le type a perdu le trait `meeting` (EC-22) n’est plus traitée comme une réunion', () => {
  it('réunion encore typée : Direct refusé (rouge) ; trait retiré par migration : Direct y rattache (seule la lecture est demandée), Gil lit l’objet, Lia retire le lien sans décision de plus (relevé)', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const base = (await app.call('projects.create', { name: 'Gabarit', methodKey: 'builtin.simple' })).methodVersion;
    const v1 = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: base }, key: 'user.e2_trait', name: 'Essai E2' });
    await app.call('methods.publish', { key: v1.key, version: v1.version });
    const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: v1.key })).id;
    const old = (await app.call('meetings.schedule', { projectId: alpha, title: 'Ancien copil', date: '2026-10-10' })).meeting;
    const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const gil = await app.call('access.createAccount', { name: 'Gil' });
    await app.call('meetings.addParticipant', { meetingId: old.id, accountId: gil.id });
    const mk = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc;
    };
    const direct = await mk('Direct', [
      { grant: READ, scope: project(alpha) },
      { grant: group('proposals', 'write'), scope: project(alpha) },
    ]);
    const lia = await mk('Lia', [
      { grant: READ, scope: type('reunion') },
      { grant: group('links', 'write'), scope: WS },
    ]);
    // Réunion encore « réunion » : Direct ne peut pas y rattacher (règle 3).
    await app.call('access.selectAccount', { accountId: direct.id });
    expect((await failure(app.call('proposals.create', { projectId: alpha, sourceKind: 'bidon', sourceId: old.id, targetTypeKey: 'action', payload: { title: 'Avant' } }))).message).toBe(SOURCE_REFUSED);
    // Nouvelle version de la méthode : le type « reunion » perd le trait `meeting` (conservé, éléments gardés).
    await app.call('access.selectAccount', { accountId: camille.id });
    const v2 = await app.call('methods.createDraft', { from: { key: v1.key, version: v1.version } });
    const def: MethodDefinition = structuredClone(v2.definition);
    const reunion = def.objectTypes.find((t) => t.key === 'reunion')!;
    reunion.traits = reunion.traits.filter((t) => t !== 'meeting');
    if (def.modules) delete (def.modules as Record<string, unknown>)['meetings'];
    await app.call('methods.updateDraft', { key: v2.key, version: v2.version, definition: def });
    await app.call('methods.publish', { key: v2.key, version: v2.version });
    const p = (await app.call('projects.get', { id: alpha })).project;
    await app.call('projects.migrate', { id: alpha, rev: p.rev, toVersion: v2.version, acceptDataLoss: true });
    // Après : la règle 3 n'y demande que « Lire un objet » ; la proposition passe, le lien est posé, Gil lit l'objet.
    await app.call('access.selectAccount', { accountId: direct.id });
    const prop = await app.call('proposals.create', { projectId: alpha, sourceKind: 'bidon', sourceId: old.id, targetTypeKey: 'action', payload: { title: 'Après la migration' } });
    await app.call('access.selectAccount', { accountId: camille.id });
    const { item } = await app.call('proposals.accept', { id: prop.id });
    await app.call('access.selectAccount', { accountId: gil.id });
    expect(await app.call('items.get', { id: item.id })).toMatchObject({ title: 'Après la migration' });
    // La règle 2 n'ajoute aucune décision : Lia (liens sur l'espace) retire le lien.
    await app.call('access.selectAccount', { accountId: lia.id });
    const link = app.requireSession().db.get<{ id: string }>('SELECT id FROM links WHERE from_id = ? AND kind = ?', item.id, 'produced_by')!;
    expect(await app.call('links.delete', { id: link.id })).toBeNull();
  }, 60_000);
});

/* ------------------------------------------------------------------ Gardes de la fiche : chemins sans rattachement */

/** Compte supplémentaire créé par l'administratrice (rôle sur tout l'espace, permissions données). */
async function account(w: World, name: string, permissions: AccessPermission[]): Promise<{ id: string; name: string }> {
  await w.as('Camille');
  const acc = await w.app.call('access.createAccount', { name });
  const role = await w.app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await w.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  return acc;
}

/**
 * Connexions (assistant et moteur de transcription simulés) et transcription d'un enregistrement de Copil, faites par
 * l'administratrice : accord d'enregistrement, import, envoi au moteur.
 */
async function transcriptOfCopil(w: World): Promise<{ transcriptId: string; assistantId: string }> {
  await w.as('Camille');
  const d = PROVIDER_CATALOG.find((x) => x.capability === 'assistant' && x.protocol === 'openai')!;
  let a = await w.app.call('providers.create', { providerId: d.id, baseUrl: server.base.openai, model: 'modele-simule-a' });
  a = await w.app.call('providers.setKey', { id: a.id, key: 'cle-factice' });
  await w.app.call('providers.test', { id: a.id });
  a = await w.app.call('providers.enable', { id: a.id, rev: (await w.app.call('providers.get', { id: a.id })).rev, consent: true });
  let e = await w.app.call('providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
  e = await w.app.call('providers.setKey', { id: e.id, key: 'cle-factice' });
  await w.app.call('providers.test', { id: e.id });
  e = await w.app.call('providers.enable', { id: e.id, rev: (await w.app.call('providers.get', { id: e.id })).rev, consent: true });
  await w.app.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await w.app.call('recordings.recordConsent', { meetingId: w.copil.id, decision: 'granted', participantsInformed: true });
  mkdirSync(join(env.root, 'sources'), { recursive: true });
  const audio = join(env.root, 'sources', 'copil.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 1)]));
  const rec = await w.app.call('recordings.importAudio', { meetingId: w.copil.id, sourcePath: audio });
  const pv = await w.app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
  const t = await w.app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true });
  return { transcriptId: t.id, assistantId: a.id };
}

describe('gardes de la fiche : chemins qui ne rattachent rien (inchangés par E2)', () => {
  it('garde : Obs (Observateur), recordings.previewExtraction d’une transcription de Copil passe le contrôle d’accès (NOT_FOUND sur la connexion)', async () => {
    const w = await world();
    const { transcriptId } = await transcriptOfCopil(w);
    await w.as('Obs');
    const preview = await failure(w.app.call('recordings.previewExtraction', { transcriptId, configId: newId(), targetTypeKey: 'action' }));
    expect(preview.code).toBe('NOT_FOUND');
    expect(preview.message).toMatch(/^Connexion à un fournisseur introuvable/);
  }, 60_000);

  it('garde : extracteur sans le groupe meetings (Ext2) — extractActions en équipe crée ses brouillons, publishProposals publie ; relevé : Ext (sans « Créer une proposition ») refusé à la publication', async () => {
    const w = await world();
    const { transcriptId, assistantId } = await transcriptOfCopil(w);
    const base: AccessPermission[] = [
      { grant: READ, scope: project(w.alpha) },
      { grant: group('recordings', 'write'), scope: project(w.alpha) },
      { grant: { kind: 'capability', method: 'providers.run' }, scope: project(w.alpha) },
    ];
    const ext2 = await account(w, 'Ext2', [...base, { grant: group('proposals', 'write'), scope: project(w.alpha) }]);
    const ext = await account(w, 'Ext', base);
    const extract = async (who: { id: string }, confirmRepeat?: boolean) => {
      await w.app.call('access.selectAccount', { accountId: who.id });
      const input = { transcriptId, configId: assistantId, targetTypeKey: 'action' };
      const pv = await w.app.call('recordings.previewExtraction', input);
      const r = await w.app.call('recordings.extractActions', { ...input, fingerprint: pv.assistant.fingerprint, ...(confirmRepeat ? { confirmRepeat } : {}) });
      expect(r.run.outcome).toBe('drafted');
      expect(r.proposals).toEqual([]);
      const extraction = (await w.app.call('recordings.transcript', { id: transcriptId })).extractions.find((x) => x.state === 'to_publish' && x.drafts[0]?.proposalId === r.drafts[0]?.proposalId)!;
      return {
        extractionId: extraction.id,
        projectId: w.alpha,
        proposals: extraction.drafts.map((d) => ({ proposalId: d.proposalId, targetTypeKey: d.targetTypeKey, payload: { title: d.title, fields: d.fields } })),
      };
    };
    const params = await extract(ext2);
    expect(params.proposals.map((p) => p.payload.title)).toEqual(['Action de l’assistant']);
    const published = await w.app.call('recordingShares.publishProposals', params);
    expect(published.proposals.map((p) => [p.sourceKind, p.sourceId, p.status, p.createdBy])).toEqual([['ai', null, 'pending', 'Ext2']]);
    // Relevé : sans « Créer une proposition », la publication est refusée (décision des écritures de service), avant comme après.
    const refused = await failure(w.app.call('recordingShares.publishProposals', await extract(ext, true)));
    expect(refused.code).toBe('FORBIDDEN');
    expect(refused.message).not.toBe(SOURCE_REFUSED);
  }, 60_000);

  it('garde : messagerie et extension (`sourceId: null`) — propositions de Direct (aucun droit sur tout l’espace ni `meetings`) acceptées dans leurs opérations de service', async () => {
    const w = await world();
    const s = w.app.requireSession();
    const direct = w.accounts['Direct']!;
    await w.as('Direct');
    // Messagerie (`connectors/mail-service.ts`) : opération « connector », création par le service, `sourceId: null`.
    const mail = s.runServiceOperation({ kind: 'connector', operationId: randomUUID(), accountId: direct.id, accountName: direct.name, label: 'Messagerie « Essai »' }, () =>
      s.tx(() => s.proposals.create({ projectId: w.alpha, sourceKind: 'mail', sourceId: null, sourceExcerpt: 'Message de a@exemple.invalid', targetTypeKey: 'action', payload: { title: 'Venue d’un message', fields: {} } })),
    );
    expect(mail).toMatchObject({ status: 'pending', sourceKind: 'mail', sourceId: null, createdBy: 'Direct' });
    // Extension (`extensions/broker.ts`) : opération « extension », appel `proposals.create` du dispatcher, `sourceId: null`.
    const ext = await s.runServiceOperation({ kind: 'extension', operationId: randomUUID(), accountId: direct.id, accountName: direct.name, label: 'Extension « Essai » 1.0.0' }, async () =>
      w.app.call('proposals.create', { projectId: w.alpha, sourceKind: 'extension', sourceId: null, sourceExcerpt: 'Extension « Essai »', targetTypeKey: 'action', payload: { title: 'Venue d’une extension' } }),
    );
    expect(ext).toMatchObject({ status: 'pending', sourceKind: 'extension', sourceId: null, createdBy: 'Direct' });
  }, 60_000);
});
