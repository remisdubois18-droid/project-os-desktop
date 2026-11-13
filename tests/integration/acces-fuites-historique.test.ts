/**
 * Chantier `fuites-historique-listes` (sécurité ; UC-08, UC-36, UC-37, UC-42) — historique. Un événement gardé parce
 * que le compte lit **son objet** (lecture limitée à un type, à un objet, à une règle) ne rend pas ce que ses données
 * citent d'un autre objet, ou de la fiche du projet, que le compte ne lit pas (constat M1-f des relectures v3 : sondes
 * H1, H2, H3). Même filtre sur le poste (`history.list`) et au point (`GET /v1/history`, servi par
 * `sync.remoteHistory`).
 *
 * - Réunion (troisième tour, aligné sur les décisions du propriétaire du 18 octobre 2026) : le titre d'un élément
 *   repris à l'ordre du jour ou visé par une proposition reste visible au lecteur de la réunion (D-UC08-8 (b)), comme
 *   le titre des éléments créés ou modifiés par la réunion (D-UC08-7 (1)) — événements de l'ordre du jour et
 *   `proposal_accepted` rendus tels quels ; l'élément n'est pas ouvert pour autant (`items.get` refusé). Seules les
 *   cibles d'une alerte de similarité (objets ou propositions du projet, pas des éléments de la réunion) que le compte
 *   ne lit pas sont retirées de `alertsAtDecision` et du compte du résumé (comme `meetings.get`). Le reste est le contenu
 *   de la réunion (notes, propositions, comptes rendus : décision 10A), rendu tel quel.
 * - Document : report d'un écart (`divergence_applied`) — sans lecture de tout le projet, ni la provenance, ni la
 *   valeur de référence, ni l'emplacement, ni la valeur reportée ne sont rendus (même règle que `documents.divergences`).
 * - Simulation de T1a : l'historique entier du projet passé par `filterResult` pour ce compte ne rend aucun secret.
 *
 * Non-régression : mode individuel, administrateur et lecteur de tout l'espace reçoivent exactement les mêmes
 * événements (`toEqual`).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { Actor, HistoryEvent } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { EXAMPLE_MEETINGS_CONFIG } from '../../src/core/meetings/examples';
import { editDocx, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  env?.cleanup();
});

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const object = (objectId: string) => ({ kind: 'object', objectId }) as const;
const type = (typeKey: string) => ({ kind: 'type', typeKey }) as const;

/** Compte créé par l'administrateur, avec un rôle à ces permissions sur tout l'espace, puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

const leaks = (value: unknown, secrets: string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};
const dataOf = (e: HistoryEvent) => (e.data ?? {}) as Record<string, unknown>;
const byAction = (events: HistoryEvent[], action: string) => events.filter((e) => e.action === action);
const profileOf = (app: BackendApp): Actor => (app as unknown as { profile: () => Actor }).profile();

/* ------------------------------------------------------------------ Réunion (H1) */

/** Titres de la réunion visibles à son lecteur (D-UC08-8 (b), D-UC08-7 (1)). */
const MEETING_TITLES = ['SECRETE-AGENDA', 'SECRETE-PRODUITE', 'SECRETE-ALERTE'];
const AGENDA_ACTIONS = ['meetings.agenda_added', 'meetings.agenda_updated', 'meetings.agenda_moved', 'meetings.agenda_removed'];
/** Résumé d'origine sans le nombre d'alertes final (vocabulaire du module), puis avec le nombre d'alertes rendues. */
const withAlerts = (summary: unknown, before: number, after: number) => {
  const text = String(summary);
  const suffix = (n: number) => (n > 0 ? ` malgré ${n} ${n > 1 ? 'alertes' : 'alerte'} à vérifier` : '');
  return `${text.slice(0, text.length - suffix(before).length)}${suffix(after)}`;
};

/**
 * Réunion d'Alpha (méthode simple) : un point repris d'une action illisible (ajouté, annoté, déplacé, retiré), un point
 * libre, deux propositions acceptées (la seconde avec une alerte de similarité sur une action existante), des notes.
 * Historique de la réunion relevé en mode individuel, avant le mode d'équipe.
 */
async function meetingSetup(app = (env = testEnv()).makeApp()) {
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const act = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action SECRETE-AGENDA', fields: { responsable: 'Dan' } });
  const voisine = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action SECRETE-ALERTE', fields: { responsable: 'Dan' } });
  const { meeting } = await app.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });
  const repris = await app.call('meetings.addAgendaPoint', { meetingId: meeting.id, itemId: act.id });
  await app.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Point libre' });
  await app.call('meetings.updateAgendaPoint', { id: repris.id, notes: 'Notes du point' });
  await app.call('meetings.moveAgendaPoint', { id: repris.id, direction: 'down' });
  const prop = await app.call('meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'action', title: 'Action SECRETE-PRODUITE', fields: { responsable: 'Dan' } });
  const produced = (await app.call('meetings.acceptProposal', { id: prop.proposal.id })).item;
  const near = await app.call('meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'action', title: 'Action SECRETE-ALERTE', fields: { responsable: 'Dan' } });
  const second = (await app.call('meetings.acceptProposal', { id: near.proposal.id })).item;
  await app.call('meetings.updateNotes', { meetingId: meeting.id, generalNotes: 'Notes générales' });
  await app.call('meetings.removeAgendaPoint', { id: repris.id });
  const individual = await app.call('history.list', { entityId: meeting.id });
  const typeKey = (await app.call('items.get', { id: meeting.id })).typeKey;
  return { app, alpha, act, voisine, meeting, produced, second, typeKey, individual };
}

describe('historique d’une réunion lue par son seul type (H1)', () => {
  it('lecteur du type « réunion » : titres des points et des éléments de la réunion visibles (D-UC08-8, D-UC08-7) ; cibles d’alerte illisibles retirées', async () => {
    const s = await meetingSetup();
    // Sonde de départ : titres repris et produits, et la cible d'alerte (action voisine), dans l'historique de la réunion.
    expect(leaks(s.individual, [...MEETING_TITLES, s.voisine.id])).toEqual([...MEETING_TITLES, s.voisine.id]);
    const alertsOf = (e: HistoryEvent) => (dataOf(e).alertsAtDecision as { targetId: string }[]).map((a) => a.targetId);
    expect(alertsOf(byAction(s.individual, 'meetings.proposal_accepted')[0]!)).toContain(s.voisine.id);
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Mia', [{ grant: READ, scope: type(s.typeKey) }]);
    const hist = await s.app.call('history.list', { entityId: s.meeting.id });
    // Aucun événement retiré : mêmes identifiants, même ordre.
    expect(hist.map((e) => [e.id, e.action])).toEqual(s.individual.map((e) => [e.id, e.action]));
    // D-UC08-8 (b) : le point repris et son titre font partie de la réunion — événements de l'ordre du jour inchangés
    // (troisième tour : le masquage du second tour contredisait la décision) ; contenu de la réunion inchangé.
    for (const action of [...AGENDA_ACTIONS, 'meetings.scheduled', 'meetings.notes_updated']) expect(byAction(hist, action)).toEqual(byAction(s.individual, action));
    expect(byAction(hist, 'meetings.agenda_added').map((e) => String(dataOf(e).summary))).toContainEqual(expect.stringContaining('SECRETE-AGENDA'));
    // … sans ouvrir l'élément (D-UC08-8 : « il n'ouvre pas l'élément ») : ni l'action reprise, ni les objets produits.
    for (const id of [s.act.id, s.produced.id, s.second.id]) await expect(s.app.call('items.get', { id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // D-UC08-7 (1) : référence et titre des éléments créés par la réunion visibles ; cibles d'alerte (actions du
    // projet, toutes illisibles pour Mia) retirées, et retirées du compte du résumé.
    const accepted = byAction(hist, 'meetings.proposal_accepted');
    const original = byAction(s.individual, 'meetings.proposal_accepted');
    expect(accepted).toHaveLength(2);
    accepted.forEach((e, i) => {
      const o = dataOf(original[i]!);
      expect(dataOf(e)).toEqual({ ...o, alertsAtDecision: [], summary: withAlerts(o.summary, (o.alertsAtDecision as unknown[]).length, 0) });
    });
    expect(leaks(hist, MEETING_TITLES)).toEqual(MEETING_TITLES);
    expect(leaks(hist, [s.voisine.id, `"targetRef":"${s.voisine.ref}"`])).toEqual([]);
  }, 60_000);

  it('lecteur de la réunion et des cibles d’alerte (portées « type », pas tout l’espace) : événements rendus tels quels ; une partie seulement : le reste retiré', async () => {
    const s = await meetingSetup();
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Lia', [
      { grant: READ, scope: type(s.typeKey) },
      { grant: READ, scope: type('action') },
    ]);
    expect(await s.app.call('history.list', { entityId: s.meeting.id })).toEqual(s.individual);
    // Noa lit la réunion et l'action voisine seule : seules les alertes qui la visent restent, et le compte suit.
    await member(s.app, owner.id, 'Noa', [
      { grant: READ, scope: type(s.typeKey) },
      { grant: READ, scope: object(s.voisine.id) },
    ]);
    const hist = await s.app.call('history.list', { entityId: s.meeting.id });
    const accepted = byAction(hist, 'meetings.proposal_accepted');
    byAction(s.individual, 'meetings.proposal_accepted').forEach((o, i) => {
      const all = dataOf(o).alertsAtDecision as { targetId: string }[];
      const kept = all.filter((a) => a.targetId === s.voisine.id);
      expect(dataOf(accepted[i]!)).toEqual({ ...dataOf(o), alertsAtDecision: kept, summary: withAlerts(dataOf(o).summary, all.length, kept.length) });
    });
    expect(byAction(hist, 'meetings.proposal_accepted').some((e) => (dataOf(e).alertsAtDecision as unknown[]).length > 0)).toBe(true);
  }, 60_000);

  it('cible d’alerte qui est une proposition en attente : gardée si le compte la lit, retirée sinon (mutation R6)', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const { meeting } = await app.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });
    const pending = await app.call('meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'action', title: 'Action Doublon en attente', fields: { responsable: 'Dan' } });
    const dup = await app.call('meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'action', title: 'Action Doublon en attente', fields: { responsable: 'Dan' } });
    await app.call('meetings.acceptProposal', { id: dup.proposal.id });
    const individual = await app.call('history.list', { entityId: meeting.id });
    const original = dataOf(byAction(individual, 'meetings.proposal_accepted')[0]!);
    // Sonde de départ : la proposition en attente (pas un objet) est une cible d'alerte de l'acceptation.
    const targets = (original.alertsAtDecision as { targetId: string }[]).map((a) => a.targetId);
    expect(targets).toContain(pending.proposal.id);
    const typeKey = (await app.call('items.get', { id: meeting.id })).typeKey;
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Lia lit la réunion et les actions (donc la proposition d'action en attente), pas tout l'espace : rien de retiré.
    await member(app, owner.id, 'Lia', [{ grant: READ, scope: type(typeKey) }, { grant: READ, scope: type('action') }]);
    expect(await app.call('history.list', { entityId: meeting.id })).toEqual(individual);
    // Mia ne lit que la réunion : la cible (proposition d'action) retirée, et retirée du compte du résumé.
    await member(app, owner.id, 'Mia', [{ grant: READ, scope: type(typeKey) }]);
    const reduced = dataOf(byAction(await app.call('history.list', { entityId: meeting.id }), 'meetings.proposal_accepted')[0]!);
    expect(reduced).toEqual({ ...original, alertsAtDecision: [], summary: withAlerts(original.summary, targets.length, 0) });
  }, 60_000);

  it('mode individuel, administrateur et lecteur de tout l’espace : mêmes événements', async () => {
    const s = await meetingSetup();
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await s.app.call('history.list', { entityId: s.meeting.id })).toEqual(s.individual);
    await member(s.app, owner.id, 'Lou', [{ grant: READ, scope: WS }]);
    expect(await s.app.call('history.list', { entityId: s.meeting.id })).toEqual(s.individual);
  }, 60_000);

  it('simulation de T1a : l’historique entier du projet filtré pour ce compte ne rend aucun secret', async () => {
    const s = await meetingSetup();
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const all = await s.app.call('history.list', { projectId: s.alpha.id, limit: 500 });
    await member(s.app, owner.id, 'Mia', [{ grant: READ, scope: type(s.typeKey) }]);
    const simulated = accessService(s.app.requireSession()).filterResult('history.list', all, profileOf(s.app)) as HistoryEvent[];
    expect(simulated.length).toBeGreaterThan(0);
    expect(new Set(simulated.map((e) => e.entityId))).toEqual(new Set([s.meeting.id]));
    expect(leaks(simulated, [s.voisine.id])).toEqual([]);
    expect(leaks(simulated, MEETING_TITLES)).toEqual(MEETING_TITLES);
  }, 60_000);
});

describe('points du type de réunion et points repris (D-UC08-8 ; mutations R2 et R11 du second tour)', () => {
  it('points posés à la planification et points repris d’un élément illisible : rendus tels quels, historique incomplet compris', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.reunions', name: 'Méthode réunions' });
    const def = structuredClone(draft.definition) as MethodDefinition & { modules?: Record<string, unknown> };
    def.modules = { ...(def.modules ?? {}), meetings: EXAMPLE_MEETINGS_CONFIG };
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: draft.key });
    const act = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRETE-AGENDA' });
    const { meeting, agenda } = await app.call('meetings.schedule', { projectId: p.id, title: 'Copil', date: '2026-10-10', meetingType: 'point_equipe' });
    // Sonde de départ : les points du type de réunion n'ont pas d'élément (et pas d'événement `agenda_added`).
    expect(agenda.length).toBeGreaterThan(0);
    expect(agenda.every((a) => a.itemId === null)).toBe(true);
    await app.call('meetings.updateAgendaPoint', { id: agenda[0]!.id, notes: 'Notes du point type' });
    await app.call('meetings.moveAgendaPoint', { id: agenda[0]!.id, direction: 'down' });
    // Point repris d'une action illisible, pour contrôle : son titre reste visible au lecteur de la réunion (D-UC08-8 (b),
    // assertions plus bas) ; l'action elle-même reste fermée (`items.get` refusé).
    const repris = await app.call('meetings.addAgendaPoint', { meetingId: meeting.id, itemId: act.id });
    await app.call('meetings.moveAgendaPoint', { id: repris.id, direction: 'up' });
    const individual = await app.call('history.list', { entityId: meeting.id });
    const typeKey = (await app.call('items.get', { id: meeting.id })).typeKey;
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Mia', [{ grant: READ, scope: type(typeKey) }]);
    await expect(app.call('items.get', { id: act.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const hist = await app.call('history.list', { entityId: meeting.id });
    const ofPoint = (events: HistoryEvent[], id: string) => events.filter((e) => dataOf(e).agendaId === id);
    // Point du type de réunion : événements identiques (intitulé « Tour de table » etc., contenu de la réunion).
    expect(ofPoint(hist, agenda[0]!.id)).toHaveLength(2);
    expect(ofPoint(hist, agenda[0]!.id).map((e) => dataOf(e).summary)).toEqual([`Point « ${agenda[0]!.title} » déplacé vers le bas`, `Point « ${agenda[0]!.title} » : notes`]);
    // Point repris d'un élément illisible : titre visible (D-UC08-8 (b)), événements identiques.
    expect(ofPoint(hist, repris.id)).toHaveLength(2);
    expect(leaks(ofPoint(hist, repris.id), ['SECRETE-AGENDA'])).toEqual(['SECRETE-AGENDA']);
    expect(hist).toEqual(individual);
    // Historique incomplet (poste à copie, purge) : sans la planification ni l'ajout des points, et ajout sans élément
    // (`itemId` absent) — rendu tel quel (second tour : refus prudent, sans objet depuis D-UC08-8).
    const incomplete = individual
      .filter((e) => e.action !== 'meetings.scheduled' && !(e.action === 'meetings.agenda_added' && dataOf(e).agendaId === repris.id))
      .concat([{ ...individual.find((e) => e.action === 'meetings.agenda_added')!, id: 'evt-sans-element', data: { agendaId: 'pt-x', summary: 'Point ajouté à l’ordre du jour : A-9 — Titre repris' } }]);
    expect(accessService(app.requireSession()).filterResult('history.list', incomplete, profileOf(app))).toEqual(incomplete);
  }, 60_000);
});

describe('actions inconnues et objets détenus en copie (second tour, mutations M5 et M18)', () => {
  const event = (over: Partial<HistoryEvent>): HistoryEvent =>
    ({ id: `evt-${Math.random().toString(36).slice(2)}`, at: '2026-10-17T10:00:00Z', actorId: null, actorName: 'Camille', projectId: null, entityKind: 'extension', entityId: '', action: 'ext.lien', changes: [], data: null, correlationId: null, ...over }) as HistoryEvent;

  it('action inconnue sur un objet lu par son type : neutre si elle désigne un objet illisible, sinon inchangée ; objet détenu en copie : même réduction', async () => {
    const s = await meetingSetup();
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Objet détenu en copie seulement (projet jamais copié), comme `acces-copies.test.ts`.
    s.app.requireSession().db.run(
      'INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)',
      'item',
      'itm-copie',
      1,
      JSON.stringify({ id: 'itm-copie', projectId: 'p-autre', ref: 'C-1', typeKey: 'action', title: 'Objet copié', fields: {}, rev: 1, updatedAt: '2026-10-09T07:00:00Z' }),
      '2026-10-09T10:00:00Z',
    );
    await member(s.app, owner.id, 'Mia', [{ grant: READ, scope: type(s.typeKey) }]);
    await expect(s.app.call('items.get', { id: s.act.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const onMeeting = (data: Record<string, unknown>) => event({ projectId: s.alpha.id, entityKind: 'meeting', entityId: s.meeting.id, data });
    const events = [
      onMeeting({ summary: 'Lien vers SECRETE-AGENDA', targetId: s.act.id }),
      onMeeting({ summary: 'Lien vers la réunion elle-même', targetId: s.meeting.id }),
      onMeeting({ summary: 'Texte libre', note: 'aucun identifiant connu' }),
      event({ projectId: 'p-autre', entityKind: 'item', entityId: 'itm-copie', data: { summary: 'Copie liée à SECRETE-AGENDA', targetId: s.act.id } }),
    ];
    const out = accessService(s.app.requireSession()).filterResult('history.list', events, profileOf(s.app)) as HistoryEvent[];
    expect(out.map((e) => e.id)).toEqual(events.map((e) => e.id));
    expect(leaks(out, ['SECRETE-AGENDA', s.act.id])).toEqual([]);
    const neutral = { summary: 'Événement « ext.lien » : détail non présenté (il désigne un élément que ce compte ne lit pas)' };
    expect(out[0]!.data).toEqual(neutral);
    expect(out[1]).toEqual(events[1]);
    expect(out[2]).toEqual(events[2]);
    expect(out[3]!.data).toEqual(neutral);
    // Lecteur de tout l'espace : inchangés.
    await member(s.app, owner.id, 'Lou', [{ grant: READ, scope: WS }]);
    expect(accessService(s.app.requireSession()).filterResult('history.list', events, profileOf(s.app))).toEqual(events);
  }, 60_000);
});

/* ------------------------------------------------------------------ Document (H2) */

describe('historique d’un document lu seul (H2)', () => {
  async function documentSetup() {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const p = await app.call('projects.create', { name: 'P', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Objectif initial', responsable: 'Zed' } });
    const a1 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRETE-A1' });
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const g = await app.call('documents.generate', { projectId: p.id, templateId: t.id, title: 'Doc' });
    const documentId = g.document.item.id;
    const cur = await app.call('projects.get', { id: p.id });
    await app.call('projects.update', { id: p.id, rev: cur.project.rev, fields: { objectif: 'Objectif SECRETE-FICHE' } });
    editDocx(g.document.workingPath!, (x, name) =>
      name === 'word/document.xml' ? setControlText(setControlText(x, 'pos:objectif', 'Objectif du document'), 'pos:actions[A-1].titre', 'Titre du document') : x,
    );
    await app.call('documents.syncExternal', { documentId });
    const versionId = (await app.call('documents.get', { documentId })).versions.at(-1)!.id;
    // Deux reports : la fiche du projet et le titre de A-1.
    for (const key of ['objectif', `actions[${a1.ref}].titre`]) await app.call('documents.applyDivergence', { documentId, versionId, key });
    const individual = await app.call('history.list', { entityId: documentId });
    return { app, p, a1, documentId, individual };
  }
  const DOC_SECRETS = ['SECRETE-FICHE', 'SECRETE-A1'];

  it('lecteur du seul document : reports présents, ni valeur de la fiche, ni titre d’élément, ni emplacement', async () => {
    const s = await documentSetup();
    expect(leaks(s.individual, DOC_SECRETS)).toEqual(DOC_SECRETS);
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Doc', [{ grant: READ, scope: object(s.documentId) }]);
    await expect(s.app.call('projects.get', { id: s.p.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(s.app.call('items.get', { id: s.a1.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const hist = await s.app.call('history.list', { entityId: s.documentId });
    expect(leaks(hist, DOC_SECRETS)).toEqual([]);
    expect(hist.map((e) => [e.id, e.action])).toEqual(s.individual.map((e) => [e.id, e.action]));
    const reports = byAction(hist, 'documents.divergence_applied');
    expect(reports).toHaveLength(2);
    for (const e of reports) {
      const version = dataOf(e).version;
      expect(dataOf(e)).toEqual({
        ref: dataOf(byAction(s.individual, 'documents.divergence_applied')[0]!).ref,
        version,
        summary: `Valeur du document v${String(version)} reportée dans la donnée de référence (détail non présenté : ce compte ne lit pas tout le projet)`,
      });
    }
    // Contenu du document (génération, versions) : inchangé.
    for (const e of hist.filter((x) => x.action !== 'documents.divergence_applied')) expect(e).toEqual(s.individual.find((x) => x.id === e.id));
  }, 60_000);

  it('lecteur de la fiche et de chaque type d’objet (portées « type ») : reports inchangés (second tour, S2)', async () => {
    const s = await documentSetup();
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Tom', [{ grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS }, ...noteMethod().objectTypes.map((t) => ({ grant: READ, scope: type(t.key) }))]);
    // Sans « Lire l'historique » du projet : événements gardés par la lecture de l'objet (voie réduite).
    await expect(s.app.call('history.list', { projectId: s.p.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await s.app.call('history.list', { entityId: s.documentId })).toEqual(s.individual);
    // Objet supprimé d'un type que ce compte ne lit pas (aucun objet vivant de ce type) : il ne lit plus « tout le
    // projet » au sens de l'historique (une donnée passée peut citer l'objet supprimé) — reports réduits (refus prudent).
    await s.app.call('access.selectAccount', { accountId: owner.id });
    const gone = await s.app.call('items.create', { projectId: s.p.id, typeKey: 'decision', title: 'Décision supprimée' });
    await s.app.call('items.delete', { id: gone.id, rev: gone.rev });
    await member(s.app, owner.id, 'Tia', [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS },
      ...noteMethod()
        .objectTypes.filter((t) => t.key !== 'decision')
        .map((t) => ({ grant: READ, scope: type(t.key) })),
    ]);
    const tia = await s.app.call('history.list', { entityId: s.documentId });
    expect(byAction(tia, 'documents.divergence_applied').map((e) => Object.keys(dataOf(e)).sort())).toEqual([
      ['ref', 'summary', 'version'],
      ['ref', 'summary', 'version'],
    ]);
  }, 60_000);

  it('lecteur de chaque type d’objet sans « Lire un projet » : reports réduits (décision I-2 ; mutation R4)', async () => {
    const s = await documentSetup();
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Lit chaque objet (supprimés compris : il n'y en a pas), pas la fiche du projet.
    await member(s.app, owner.id, 'Ugo', noteMethod().objectTypes.map((t) => ({ grant: READ, scope: type(t.key) })));
    await expect(s.app.call('projects.get', { id: s.p.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await s.app.call('items.get', { id: s.a1.id })).id).toBe(s.a1.id);
    const hist = await s.app.call('history.list', { entityId: s.documentId });
    expect(leaks(hist, ['SECRETE-FICHE'])).toEqual([]);
    expect(byAction(hist, 'documents.divergence_applied').map((e) => Object.keys(dataOf(e)).sort())).toEqual([
      ['ref', 'summary', 'version'],
      ['ref', 'summary', 'version'],
    ]);
  }, 60_000);

  it('mode individuel, administrateur et lecteur de tout l’espace : mêmes événements', async () => {
    const s = await documentSetup();
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await s.app.call('history.list', { entityId: s.documentId })).toEqual(s.individual);
    await member(s.app, owner.id, 'Lou', [{ grant: READ, scope: WS }]);
    expect(await s.app.call('history.list', { entityId: s.documentId })).toEqual(s.individual);
  }, 60_000);
});

/* ------------------------------------------------------------------ Par le point (H3) */

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

describe('historique servi par le point (GET /v1/history, H3)', () => {
  it('Mia sur son poste, point réel : sync.remoteHistory sans secret ; lecteur de tout l’espace : événements du point inchangés', { timeout: 180_000 }, async () => {
    env = testEnv();
    const app = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
    const a = app('Camille');
    const s = await meetingSetup(a);
    await a.call('access.enableTeam', { confirm: true });
    const mia = await a.call('access.createAccount', { name: 'Mia' });
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const meetingsRole = await a.call('access.createRole', { name: 'Réunions', permissions: [{ grant: READ, scope: type(s.typeKey) }] });
    const readerRole = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: READ, scope: WS }] });
    await a.call('access.assign', { accountId: mia.id, roleId: meetingsRole.id, scope: WS });
    await a.call('access.assign', { accountId: lou.id, roleId: readerRole.id, scope: WS });
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(env.root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    const authority = new PointAuthority(p, pointDir);
    authorities.push(authority);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    const token = async (accountId: string) =>
      ((await (await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId }) })).json()) as { token: string }).token;
    const station = async (name: string, accountId: string) => {
      const b = app(name);
      await b.call('sync.join', { url, profile: 'poste', token: await token(accountId), directory: join(env.root, 'espaces', name) });
      await b.call('access.selectAccount', { accountId });
      await b.call('sync.syncNow');
      return b;
    };
    type Remote = { source: string; events: HistoryEvent[] };
    const b = await station('B-mia', mia.id);
    const ofProject = (await b.call('sync.remoteHistory', { projectId: s.alpha.id })) as Remote;
    const ofMeeting = (await b.call('sync.remoteHistory', { projectId: s.alpha.id, entityId: s.meeting.id })) as Remote;
    expect(ofProject.source).toBe('point');
    expect(ofMeeting.source).toBe('point');
    // Mêmes événements de la réunion que l'administrateur, réduits.
    expect(ofMeeting.events.map((e) => e.id)).toEqual(s.individual.map((e) => e.id));
    expect(ofProject.events.filter((e) => e.entityId === s.meeting.id).map((e) => e.id)).toEqual(s.individual.map((e) => e.id));
    // Cible d'alerte illisible retirée ; titres de la réunion visibles (D-UC08-8 (b), D-UC08-7 (1)).
    expect(leaks(ofProject, [s.voisine.id])).toEqual([]);
    expect(leaks(ofMeeting, [s.voisine.id])).toEqual([]);
    expect(byAction(ofMeeting.events, 'meetings.agenda_added').map((e) => dataOf(e).summary)).toEqual(byAction(s.individual, 'meetings.agenda_added').map((e) => dataOf(e).summary));
    expect(leaks(ofMeeting, MEETING_TITLES)).toEqual(MEETING_TITLES);
    // Lecteur de tout l'espace : les événements du point, tels quels (même filtre, aucune réduction).
    const c = await station('C-lou', lou.id);
    const full = (await c.call('sync.remoteHistory', { projectId: s.alpha.id, entityId: s.meeting.id })) as Remote;
    expect(full.source).toBe('point');
    expect(full.events).toEqual(JSON.parse(JSON.stringify(p.requireSession().history.list({ entityId: s.meeting.id }))));
    expect(full.events.map((e) => e.id)).toEqual(s.individual.map((e) => e.id));
    expect(leaks(full, [...MEETING_TITLES, s.voisine.id])).toEqual([...MEETING_TITLES, s.voisine.id]);
  });
});
