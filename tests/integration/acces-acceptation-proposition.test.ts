/**
 * Tranche `uc08-ACCEPT` (sécurité ; UC-08, UC-33 ; décisions REV-RE-1, REV-DR-8, UC08-E1-LIRE ; plan de reprise du
 * 2026-10-20, §a « Accepter une proposition sans le droit de créer l'action »).
 *
 * Fuite relevée à la tête `4f14dcde` : `meetings.acceptProposal` est décidée sur la proposition (`entity()`, résolue au
 * projet par l'historique), donc accordée à tout compte qui écrit les réunions du projet ; l'écriture qu'elle porte
 * (`items.create`, `items.update`, `items.transition`) est faite comme écriture de service hors opération de service,
 * donc **sans décision** (`session.authorizeServiceWrite` ne contrôle rien hors d'une opération). Un rédacteur de
 * réunion crée ainsi une action qu'il ne peut pas créer, ou modifie un élément qu'il ne lit pas et reçoit l'élément
 * entier en réponse.
 *
 * Règle (`assertAcceptance`, `core/proposals.ts` ; REV-RE-1 : « Valider » ou « Modifier ») : accepter une proposition de
 * réunion n'est accordé que si le compte lit l'élément tel qu'il est et tel qu'il serait écrit (« Lire un objet » ;
 * création : élément à créer avec les valeurs retenues — REV-DR-8, « Modifier comprend Voir ») et a, selon ses rôles,
 * ou bien « Accepter une proposition » (`proposals.accept`) sur sa cible du catalogue **et** sur l'élément tel qu'il serait
 * écrit (valeurs retenues, modifications de l'acceptation comprises), ou bien l'écriture qu'elle porte (création :
 * « Créer un objet » ; modification : « Modifier un objet » ; transition : « Changer l'état d'un objet », sur l'élément
 * tel qu'il est et tel qu'il serait) — décision ordinaire, à blanc, avant toute écriture. La voie du noyau
 * (`proposals.accept`) applique la même règle sans la branche écriture (déjà décidée sur « Accepter une proposition »
 * par le dispatcher). Refus `FORBIDDEN`, un seul message par voie, sans rien de l'élément (aucun oracle). Fait à
 * l'origine et au point ; jamais refait au rejeu d'une opération reçue (le point fait foi). Le rejet ne change pas.
 *
 * Classement : « rouge » (échoue à la tête), « garde » (verte à la tête, échoue après une modification fautive),
 * « relevé » (comportement constaté, dit pour la suite). Comptes de la relecture hostile de `91c19b20` (S1 à S6) et de
 * la fiche (Cara) : voir `world()`.
 *
 * Comptes (rôles attribués sur tout l'espace) : Camille (administratrice) ; Rémi (lit et écrit le type « reunion »,
 * écrit les réunions du projet Alpha — groupe « Réunions » ; aucun droit sur les actions) ; Wil (Rémi, plus l'écriture
 * du type « action », sans le lire) ; Tia (Rémi, plus la lecture et l'écriture du type « action ») ; Tor (Rémi, plus la
 * lecture du type « action » et le seul « Changer l'état d'un objet » sur ce type) ; Pia (Rémi, plus la lecture des
 * actions et leur création sous la règle « priorité haute ») ; Val (préréglage Valideur) ; Vic (Rémi, plus le seul
 * « Accepter une proposition » sur le type « action », sans le lire). Rémi n'a ni « Accepter une proposition » ni
 * « Créer un objet » sur les actions (groupe « Réunions » et nature sur le seul type « reunion »). Wil a « Accepter une
 * proposition » sur les actions (nature « écriture » sur ce type) mais ne les lit pas.
 *
 * Proposition de modification ou de transition rattachée à une réunion : `meetings.createProposal` ne propose que des
 * créations ; la ligne `meeting_proposals` est donc posée ici directement, comme elle arriverait d'un point par la table
 * répliquée (`replicatedTables` du module). C'est le seul chemin par lequel `meetings.acceptProposal` porte une
 * modification ; la règle la couvre quand même.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { findPreset } from '../../src/core/access/presets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const type = (typeKey: string) => ({ kind: 'type', typeKey }) as const;
const project = (projectId: string) => ({ kind: 'project', projectId }) as const;

/** Refus unique de la règle (mot pour mot). */
const REFUSED = {
  code: 'FORBIDDEN',
  message:
    'Acceptation refusée : accepter cette proposition demande « Accepter une proposition » ou de pouvoir faire soi-même l’écriture qu’elle porte (créer, modifier ou changer l’état de l’élément), et de pouvoir lire cet élément. Demandez ces permissions à une personne qui gère les droits de l’espace.',
  details: { reason: 'proposal_acceptance' },
};
/** Refus unique de la voie du noyau (`proposals.accept`). */
const REFUSED_CORE = {
  code: 'FORBIDDEN',
  message:
    'Acceptation refusée : accepter cette proposition demande « Accepter une proposition » sur l’élément tel qu’il est et tel qu’il sera écrit, et de pouvoir le lire. Demandez ces permissions à une personne qui gère les droits de l’espace.',
  details: { reason: 'proposal_acceptance' },
};

/** Marqueurs des éléments cachés (aucun n'est contenu dans un autre). */
const M = { SECRET_TITLE: 'SECRETEZK', SECRET_DESC: 'DESCZKQW', SECRET_REF_HINT: 'ACT-' };

async function failure(call: Promise<unknown>): Promise<{ code: unknown; message: unknown; details: unknown }> {
  let result: unknown;
  try {
    result = await call;
  } catch (e) {
    const x = e as { code?: unknown; message?: unknown; details?: unknown };
    return { code: x.code, message: x.message, details: x.details ?? null };
  }
  // La réponse acceptée est citée (preuve rouge : ce qu'elle rend de l'élément).
  throw new Error(`Appel accepté : un refus était attendu. Réponse : ${JSON.stringify(result).slice(0, 600)}`);
}

function makeApp(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

/**
 * Projet Alpha (méthode simple), réunion Copil, action cachée SECRETE (titre et description marqués) ; propositions de
 * Copil : CREA (création d'une action), MAJ (modification de SECRETE), TRANS (transition de SECRETE vers « en cours »).
 */
async function world() {
  env = testEnv();
  const a = makeApp('A');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const copil = (await a.call('meetings.schedule', { projectId: alpha, title: 'Copil', date: '2026-10-10' })).meeting;
  const secrete = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: `Action ${M.SECRET_TITLE}`, fields: { description: M.SECRET_DESC } });

  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const accounts: Record<string, { id: string; name: string }> = { Camille: camille };
  const assignments: Record<string, string> = {};
  const MEET: AccessPermission[] = [
    { grant: READ, scope: type('reunion') },
    { grant: WRITE, scope: type('reunion') },
    { grant: { kind: 'group', group: 'meetings', nature: 'write' }, scope: project(alpha) },
  ];
  const add = async (name: string, roles: Record<string, AccessPermission[]>) => {
    await a.call('access.selectAccount', { accountId: camille.id });
    const acc = await a.call('access.createAccount', { name });
    for (const [label, permissions] of Object.entries(roles)) {
      const role = await a.call('access.createRole', { name: `${label} (${name})`, permissions });
      assignments[`${name}/${label}`] = (await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS })).id;
    }
    accounts[name] = acc;
  };
  await add('Rémi', { Réunions: MEET });
  await add('Wil', { Réunions: MEET, Actions: [{ grant: WRITE, scope: type('action') }] });
  await add('Tia', {
    Réunions: [...MEET, { grant: READ, scope: project(alpha) }],
    Actions: [{ grant: WRITE, scope: type('action') }],
  });
  await add('Tor', { Réunions: MEET, Actions: [{ grant: READ, scope: type('action') }, { grant: { kind: 'capability', method: 'items.transition' }, scope: type('action') }] });
  await add('Val', { Valideur: [...findPreset('valideur')!.permissions] });
  await add('Vic', { Réunions: MEET, Valider: [{ grant: { kind: 'capability', method: 'proposals.accept' }, scope: type('action') }] });
  // Pia : crée seulement des actions de priorité haute (permission à règle) ; la décision porte sur les valeurs retenues.
  await add('Pia', {
    Réunions: MEET,
    Actions: [
      { grant: READ, scope: type('action') },
      { grant: { kind: 'capability', method: 'items.create' }, scope: type('action'), rule: { op: 'eq', field: 'priorite', value: 'haute' } },
    ],
  });
  // Comptes de la relecture hostile (S1 à S5) et de la fiche (Cara). SECRETE est de priorité « normale », à l'état « à faire » ;
  // MAJ la passe en « haute », TRANS en « en cours ».
  const READ_ALPHA: AccessPermission = { grant: READ, scope: project(alpha) };
  const ruled = (method: string, field: string, value: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: type('action'), rule: { op: 'eq', field, value } });
  await add('Uma', { Contributeur: [...findPreset('contributeur')!.permissions] });
  await add('Upd', { Réunions: [...MEET, READ_ALPHA], Actions: [{ grant: { kind: 'capability', method: 'items.update' }, scope: type('action') }] });
  await add('Ana', { Réunions: [...MEET, READ_ALPHA], Valider: [ruled('proposals.accept', 'priorite', 'haute')] });
  await add('Rul', { Réunions: [...MEET, READ_ALPHA], Actions: [ruled('items.update', 'priorite', 'haute')] });
  await add('Rno', { Réunions: [...MEET, READ_ALPHA], Actions: [ruled('items.update', 'priorite', 'normale')] });
  await add('Rtr', { Réunions: [...MEET, READ_ALPHA], Actions: [ruled('items.transition', 'state', 'en_cours')] });
  await add('Cara', { Réunions: MEET, Actions: [{ ...ruled('items.get', 'priorite', 'haute'), grant: READ }, { grant: { kind: 'capability', method: 'items.create' }, scope: type('action') }] });
  await add('Nor', { Réunions: MEET, Actions: [{ ...ruled('items.get', 'priorite', 'normale'), grant: READ }, { grant: { kind: 'capability', method: 'items.update' }, scope: type('action') }] });
  // Seconde relecture (n-2, n-3).
  await add('Sta', { Réunions: [...MEET, READ_ALPHA], Actions: [ruled('items.transition', 'state', 'a_faire')] });
  await add('Sto', { Réunions: [...MEET, READ_ALPHA], Valider: [ruled('proposals.accept', 'state', 'a_faire')] });
  await add('Hid', { Réunions: MEET, Actions: [{ ...ruled('items.get', 'priorite', 'haute'), grant: READ }, { grant: { kind: 'capability', method: 'items.update' }, scope: type('action') }] });
  await add('Avw', { Réunions: [...MEET, READ_ALPHA], Actions: [ruled('proposals.accept', 'priorite', 'normale'), { grant: { kind: 'capability', method: 'items.update' }, scope: type('action') }] });
  await add('Ini', { Réunions: MEET, Actions: [{ ...ruled('items.get', 'state', 'a_faire'), grant: READ }, { grant: { kind: 'capability', method: 'items.create' }, scope: type('action') }] });
  // Relecture d'ACCEPT-f (mineur B7) : lit seulement les actions « à faire », en change l'état.
  await add('Rht', { Réunions: MEET, Actions: [{ ...ruled('items.get', 'state', 'a_faire'), grant: READ }, { grant: { kind: 'capability', method: 'items.transition' }, scope: type('action') }] });
  await a.call('access.selectAccount', { accountId: camille.id });

  const crea = (await a.call('meetings.createProposal', { meetingId: copil.id, targetTypeKey: 'action', title: 'Action proposée en Copil', fields: { priorite: 'haute' } })).proposal;
  const src = { projectId: alpha, sourceKind: 'meeting', sourceId: copil.id };
  const maj = await a.call('proposals.create', { ...src, kind: 'update', itemId: secrete.id, baseRev: secrete.rev, payload: { fields: { priorite: 'haute' } } });
  const trans = await a.call('proposals.create', { ...src, kind: 'transition', itemId: secrete.id, baseRev: secrete.rev, to: 'en_cours' });
  // Rattachement à Copil tel qu'il arriverait par la table répliquée (voir l'en-tête).
  for (const p of [maj, trans]) a.requireSession().db.run('INSERT INTO meeting_proposals (proposal_id, meeting_id, agenda_id) VALUES (?, ?, NULL)', p.id, copil.id);

  const as = (name: string) => a.call('access.selectAccount', { accountId: accounts[name]!.id });
  return { a, alpha, copil, secrete, camille, accounts, assignments, crea, maj, trans, as };
}
type World = Awaited<ReturnType<typeof world>>;

/** État relu en base (sans passer par les droits) : actions du projet, SECRETE, statut des propositions, historique. */
function snapshot(w: World) {
  const db = w.a.requireSession().db;
  return {
    actions: db.all<{ id: string }>("SELECT id FROM items WHERE project_id = ? AND type_key = 'action' ORDER BY id", w.alpha).map((r) => r.id),
    secrete: db.get<{ rev: number; state: string; fields: string }>('SELECT rev, state, fields FROM items WHERE id = ?', w.secrete.id),
    proposals: db.all<{ id: string; status: string }>('SELECT id, status FROM proposals ORDER BY id'),
    accepted: db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'meeting' AND action = 'meetings.proposal_accepted'")!.n,
    links: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM links')!.n,
  };
}

const leaks = (x: unknown, w: World): string[] => {
  const text = JSON.stringify(x);
  return [M.SECRET_TITLE, M.SECRET_DESC, w.secrete.ref, w.secrete.id].filter((m) => text.includes(m));
};

describe('uc08-ACCEPT : accepter une proposition de réunion exige le droit de faire l’écriture et de voir l’élément', () => {
  it('rouge : Rémi (écrit les réunions, ne crée pas d’action) accepte la création d’une action — FORBIDDEN, rien n’est créé', async () => {
    const w = await world();
    const before = snapshot(w);
    await w.as('Rémi');
    const f = await failure(w.a.call('meetings.acceptProposal', { id: w.crea.id }));
    expect(f).toEqual(REFUSED);
    // Acceptation avec modification : même refus (décision sur les valeurs retenues).
    expect(await failure(w.a.call('meetings.acceptProposal', { id: w.crea.id, overrides: { title: 'Autre titre' } }))).toEqual(REFUSED);
    expect(snapshot(w)).toEqual(before);
    expect(before.proposals.find((p) => p.id === w.crea.id)!.status).toBe('pending');
  }, 60_000);

  it('rouge : Wil (écrit la réunion et les actions, ne lit pas SECRETE) accepte sa modification ou sa transition — FORBIDDEN, rien n’est rendu ni écrit', async () => {
    const w = await world();
    const before = snapshot(w);
    await w.as('Wil');
    // Wil ne lit pas SECRETE (témoin).
    expect((await failure(w.a.call('items.get', { id: w.secrete.id }))).code).toBe('FORBIDDEN');
    const maj = await failure(w.a.call('meetings.acceptProposal', { id: w.maj.id }));
    expect(maj).toEqual(REFUSED);
    expect(leaks(maj, w)).toEqual([]);
    const trans = await failure(w.a.call('meetings.acceptProposal', { id: w.trans.id }));
    expect(trans).toEqual(REFUSED);
    expect(leaks(trans, w)).toEqual([]);
    expect(snapshot(w)).toEqual(before);
  }, 60_000);

  it('rouge : Rémi accepte la modification de SECRETE (ni lecture ni écriture) — même refus, aucun oracle entre les cas', async () => {
    const w = await world();
    const before = snapshot(w);
    await w.as('Rémi');
    const maj = await failure(w.a.call('meetings.acceptProposal', { id: w.maj.id }));
    const trans = await failure(w.a.call('meetings.acceptProposal', { id: w.trans.id }));
    const crea = await failure(w.a.call('meetings.acceptProposal', { id: w.crea.id }));
    // Élément visible mais non modifiable (Tor lit SECRETE, ne la modifie pas) : même refus.
    await w.as('Tor');
    const torMaj = await failure(w.a.call('meetings.acceptProposal', { id: w.maj.id }));
    for (const f of [maj, trans, crea, torMaj]) expect(f).toEqual(REFUSED);
    expect(leaks([maj, trans], w)).toEqual([]);
    expect(snapshot(w)).toEqual(before);
  }, 60_000);

  it('rouge : refus posé avant toute écriture — SECRETE modifiée depuis la proposition (périmée) : Wil et Rémi reçoivent le même refus, jamais « périmée »', async () => {
    const w = await world();
    await w.as('Camille');
    await w.a.call('items.update', { id: w.secrete.id, rev: w.secrete.rev, title: `Action ${M.SECRET_TITLE} revue` });
    const before = snapshot(w);
    for (const name of ['Wil', 'Rémi']) {
      await w.as(name);
      // Le contrôle fait après l'écriture laisserait passer le refus de l'écriture (« Proposition périmée »), qui dit à
      // un compte qui ne lit pas SECRETE qu'elle a changé.
      expect(await failure(w.a.call('meetings.acceptProposal', { id: w.maj.id }))).toEqual(REFUSED);
      expect(await failure(w.a.call('meetings.acceptProposal', { id: w.trans.id }))).toEqual(REFUSED);
    }
    expect(snapshot(w)).toEqual(before);
    // Témoin : l'administratrice reçoit la péremption.
    await w.as('Camille');
    expect((await failure(w.a.call('meetings.acceptProposal', { id: w.maj.id }))).code).toBe('CONFLICT');
  }, 60_000);

  it('rouge et garde : Pia (crée seulement des actions de priorité haute) — décision sur les valeurs retenues à l’acceptation', async () => {
    const w = await world();
    await w.as('Pia');
    const before = snapshot(w);
    expect(await failure(w.a.call('meetings.acceptProposal', { id: w.crea.id, overrides: { fields: { priorite: 'basse' } } }))).toEqual(REFUSED);
    expect(snapshot(w)).toEqual(before);
    const { item } = await w.a.call('meetings.acceptProposal', { id: w.crea.id });
    expect(item.fields).toMatchObject({ priorite: 'haute' });
  }, 60_000);

  it('garde : Tia (écrit la réunion, lit et crée les actions) accepte la création, puis la modification de SECRETE', async () => {
    const w = await world();
    await w.as('Tia');
    const { item, proposal } = await w.a.call('meetings.acceptProposal', { id: w.crea.id, overrides: { title: 'Action retenue par Tia' } });
    expect(proposal.status).toBe('accepted');
    expect(item).toMatchObject({ typeKey: 'action', title: 'Action retenue par Tia', fields: { priorite: 'haute' } });
    const links = w.a.requireSession().db.all<{ kind: string; to_id: string }>('SELECT kind, to_id FROM links WHERE from_id = ?', item.id);
    expect(links).toEqual([{ kind: 'produced_by', to_id: w.copil.id }]);
    const updated = await w.a.call('meetings.acceptProposal', { id: w.maj.id });
    expect(updated.item).toMatchObject({ id: w.secrete.id, fields: { priorite: 'haute', description: M.SECRET_DESC } });
    const history = await w.a.call('history.list', { entityId: w.copil.id });
    expect(history.filter((e) => e.action === 'meetings.proposal_accepted')).toHaveLength(2);
  }, 60_000);

  it('rouge et garde : Tor (lit les actions, n’en change que l’état) — modification refusée (rouge), transition acceptée (garde)', async () => {
    const w = await world();
    await w.as('Tor');
    expect(await failure(w.a.call('meetings.acceptProposal', { id: w.maj.id }))).toEqual(REFUSED);
    const { item } = await w.a.call('meetings.acceptProposal', { id: w.trans.id });
    expect(item).toMatchObject({ id: w.secrete.id, state: 'en_cours' });
  }, 60_000);

  it('garde : l’administratrice accepte la création et la modification ; Rémi rejette toujours une proposition (création)', async () => {
    const w = await world();
    await w.as('Camille');
    expect((await w.a.call('meetings.acceptProposal', { id: w.crea.id })).item.typeKey).toBe('action');
    expect((await w.a.call('meetings.acceptProposal', { id: w.maj.id })).item.fields).toMatchObject({ priorite: 'haute' });
    const other = (await w.a.call('meetings.createProposal', { meetingId: w.copil.id, targetTypeKey: 'action', title: 'À écarter' })).proposal;
    await w.as('Rémi');
    expect(await w.a.call('meetings.rejectProposal', { id: other.id, reason: 'Hors sujet' })).toMatchObject({ status: 'rejected' });
  }, 60_000);

  it('garde : mode individuel — acceptation inchangée', async () => {
    env = testEnv();
    const a = makeApp('Seul');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'Seul'), name: 'Seul' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const copil = (await a.call('meetings.schedule', { projectId: alpha, title: 'Copil', date: '2026-10-10' })).meeting;
    const p = await a.call('meetings.createProposal', { meetingId: copil.id, targetTypeKey: 'action', title: 'Action' });
    expect((await a.call('meetings.acceptProposal', { id: p.proposal.id })).proposal.status).toBe('accepted');
  }, 60_000);

  it('garde : Val (préréglage Valideur : lit tout, « Accepter une proposition », sans « Créer un objet » ni « Modifier un objet ») accepte la création et la modification par `meetings.acceptProposal`, comme par `proposals.accept`', async () => {
    const w = await world();
    await w.as('Val');
    expect((await w.a.call('meetings.acceptProposal', { id: w.crea.id })).item.typeKey).toBe('action');
    expect((await w.a.call('meetings.acceptProposal', { id: w.maj.id })).item.fields).toMatchObject({ priorite: 'haute' });
    // Voie du noyau, même décision (P36-2) : une seconde création acceptée par `proposals.accept`.
    await w.as('Camille');
    const other = (await w.a.call('meetings.createProposal', { meetingId: w.copil.id, targetTypeKey: 'action', title: 'Autre action' })).proposal;
    await w.as('Val');
    expect((await w.a.call('proposals.accept', { id: other.id })).item.typeKey).toBe('action');
  }, 60_000);

  it('rouge : Vic (« Accepter une proposition » sur les actions, sans les lire) — création, modification et transition refusées, rien n’est écrit', async () => {
    const w = await world();
    await w.as('Vic');
    expect((await failure(w.a.call('items.get', { id: w.secrete.id }))).code).toBe('FORBIDDEN');
    const before = snapshot(w);
    const maj = await failure(w.a.call('meetings.acceptProposal', { id: w.maj.id }));
    const trans = await failure(w.a.call('meetings.acceptProposal', { id: w.trans.id }));
    const crea = await failure(w.a.call('meetings.acceptProposal', { id: w.crea.id }));
    expect([maj, trans, crea]).toEqual([REFUSED, REFUSED, REFUSED]);
    expect(leaks([maj, trans], w)).toEqual([]);
    expect(snapshot(w)).toEqual(before);
  }, 60_000);

  it('rouge : Wil (« Créer un objet » sur les actions, sans les lire) accepte une création — refusé, rien n’est créé (REV-DR-8)', async () => {
    const w = await world();
    await w.as('Wil');
    const before = snapshot(w);
    expect(await failure(w.a.call('meetings.acceptProposal', { id: w.crea.id }))).toEqual(REFUSED);
    expect(snapshot(w)).toEqual(before);
    // Témoin : Wil crée bien des actions par l'API (droit d'écriture, sans lecture).
    expect((await w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'Créée par Wil' })).typeKey).toBe('action');
  }, 60_000);
});

describe('uc08-ACCEPT : relecture hostile (S1 à S6, cas Cara) — valeurs retenues, élément tel qu’il est et tel qu’il serait', () => {
  it('garde (S1, S2) : Contributeur (Uma) accepte création, modification et transition ; Upd (lit, « Modifier un objet » seul) accepte la modification par la branche écriture', async () => {
    const w = await world();
    await w.as('Uma');
    expect((await w.a.call('meetings.acceptProposal', { id: w.crea.id })).item.typeKey).toBe('action');
    expect((await w.a.call('meetings.acceptProposal', { id: w.trans.id })).item.state).toBe('en_cours');
    const w2 = await world();
    await w2.as('Uma');
    expect((await w2.a.call('meetings.acceptProposal', { id: w2.maj.id })).item.fields).toMatchObject({ priorite: 'haute' });
    const w3 = await world();
    await w3.as('Upd');
    expect((await w3.a.call('meetings.acceptProposal', { id: w3.maj.id })).item.fields).toMatchObject({ priorite: 'haute' });
  }, 120_000);

  it('rouge (MAJ-1, S3) : Ana (« Accepter une proposition » sous la règle priorité haute, sans « Créer ») — valeurs retenues hors de sa règle refusées sur les deux voies ; sans modification, acceptée', async () => {
    const w = await world();
    await w.as('Ana');
    expect((await failure(w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'x', fields: { priorite: 'basse' } }))).code).toBe('FORBIDDEN');
    await w.as('Camille');
    const other = (await w.a.call('meetings.createProposal', { meetingId: w.copil.id, targetTypeKey: 'action', title: 'Autre', fields: { priorite: 'haute' } })).proposal;
    await w.as('Ana');
    const before = snapshot(w);
    expect(await failure(w.a.call('meetings.acceptProposal', { id: w.crea.id, overrides: { fields: { priorite: 'basse' } } }))).toEqual(REFUSED);
    expect(await failure(w.a.call('proposals.accept', { id: other.id, overrides: { fields: { priorite: 'basse' } } }))).toEqual(REFUSED_CORE);
    expect(snapshot(w)).toEqual(before);
    // Garde : sans modification, dans sa règle, sur les deux voies.
    expect((await w.a.call('meetings.acceptProposal', { id: w.crea.id })).item.fields).toMatchObject({ priorite: 'haute' });
    expect((await w.a.call('proposals.accept', { id: other.id })).item.fields).toMatchObject({ priorite: 'haute' });
  }, 60_000);

  it('rouge à la tête, garde de la tranche (min-2, N7) : Ana valide la modification de SECRETE de « normale » à « haute » — refusée (élément tel qu’il est hors de sa règle) sur les deux voies', async () => {
    const w = await world();
    await w.as('Ana');
    const before = snapshot(w);
    expect(await failure(w.a.call('meetings.acceptProposal', { id: w.maj.id }))).toEqual(REFUSED);
    // Voie du noyau : déjà refusée par le dispatcher (cible du catalogue : élément tel qu'il est).
    expect((await failure(w.a.call('proposals.accept', { id: w.maj.id }))).code).toBe('FORBIDDEN');
    expect(snapshot(w)).toEqual(before);
  }, 60_000);

  it('rouge (min-2, S4, S5) : Rul (modifie les actions « haute »), Rno (modifie les actions « normale »), Rtr (change l’état des actions « en cours ») — refusés, comme leur appel direct ou l’élément tel qu’il serait', async () => {
    const w = await world();
    const before = snapshot(w);
    await w.as('Rul');
    expect((await failure(w.a.call('items.update', { id: w.secrete.id, rev: w.secrete.rev, fields: { priorite: 'haute' } }))).code).toBe('FORBIDDEN');
    expect(await failure(w.a.call('meetings.acceptProposal', { id: w.maj.id }))).toEqual(REFUSED);
    await w.as('Rno');
    expect(await failure(w.a.call('meetings.acceptProposal', { id: w.maj.id }))).toEqual(REFUSED);
    await w.as('Rtr');
    expect((await failure(w.a.call('items.transition', { id: w.secrete.id, rev: w.secrete.rev, to: 'en_cours' }))).code).toBe('FORBIDDEN');
    expect(await failure(w.a.call('meetings.acceptProposal', { id: w.trans.id }))).toEqual(REFUSED);
    expect(snapshot(w)).toEqual(before);
  }, 60_000);

  it('rouge et garde (cas Cara de la fiche, REV-DR-8) : Cara lit seulement les actions « haute » et en crée — création « haute » acceptée, création modifiée en « basse » refusée ; Nor (lit les « normale », modifie) — modification en « haute » refusée', async () => {
    const w = await world();
    await w.as('Cara');
    const before = snapshot(w);
    expect(await failure(w.a.call('meetings.acceptProposal', { id: w.crea.id, overrides: { fields: { priorite: 'basse' } } }))).toEqual(REFUSED);
    expect(snapshot(w)).toEqual(before);
    await w.as('Nor');
    expect((await w.a.call('items.get', { id: w.secrete.id })).id).toBe(w.secrete.id);
    expect(await failure(w.a.call('meetings.acceptProposal', { id: w.maj.id }))).toEqual(REFUSED);
    expect(snapshot(w)).toEqual(before);
    await w.as('Cara');
    expect((await w.a.call('meetings.acceptProposal', { id: w.crea.id })).item.fields).toMatchObject({ priorite: 'haute' });
  }, 60_000);

  it('rouge (min-4, S6) : voie du noyau — Vic (« Accepter une proposition » sans lecture) refusé sur la modification et la création par `proposals.accept`, rien n’est rendu', async () => {
    const w = await world();
    await w.as('Vic');
    const before = snapshot(w);
    const maj = await failure(w.a.call('proposals.accept', { id: w.maj.id }));
    const crea = await failure(w.a.call('proposals.accept', { id: w.crea.id }));
    // Tranche uc08-LIRE (annonce P-6, relecture LHB B1) : la modification vise SECRETE, que Vic ne lit pas — « pour modifier,
    // il faut voir » la refuse avant `assertAcceptance` (refus `readRequired`, sans rien de l'élément) ; la création n'a pas
    // d'élément enregistré et garde le refus unique d'ACCEPT.
    expect(maj).toMatchObject({ code: 'FORBIDDEN', details: { capability: 'proposals.accept', readRequired: true } });
    expect(String(maj.message)).toContain('le compte « Vic » ne peut pas lire cet élément ; pour modifier, il faut voir');
    expect(maj.details).not.toHaveProperty('objectId');
    expect(crea).toEqual(REFUSED_CORE);
    expect(leaks([maj, crea], w)).toEqual([]);
    expect(snapshot(w)).toEqual(before);
  }, 60_000);
});

describe('uc08-ACCEPT-f : finitions de la seconde relecture (n-2, n-3)', () => {
  it('garde (n-2) : transition décidée sur l’élément tel qu’il est — Sto (« Accepter une proposition » sous « état = à faire ») accepte par les deux voies, Sta (« Changer l’état » sous « état = à faire ») accepte en réunion, comme leur appel direct', async () => {
    const w = await world();
    await w.as('Sta');
    expect((await w.a.call('meetings.acceptProposal', { id: w.trans.id })).item.state).toBe('en_cours');
    const w2 = await world();
    await w2.as('Sto');
    expect((await w2.a.call('meetings.acceptProposal', { id: w2.trans.id })).item.state).toBe('en_cours');
    const w3 = await world();
    await w3.as('Sto');
    expect((await w3.a.call('proposals.accept', { id: w3.trans.id })).item.state).toBe('en_cours');
  }, 120_000);

  it('rouge à la tête, garde (n-3, A2) : Hid (lit seulement les actions « haute », modifie les actions) accepte le passage de SECRETE de « normale » à « haute » — refusé : l’élément tel qu’il est n’est pas lu', async () => {
    const w = await world();
    await w.as('Hid');
    expect((await failure(w.a.call('items.get', { id: w.secrete.id }))).code).toBe('FORBIDDEN');
    const before = snapshot(w);
    const f = await failure(w.a.call('meetings.acceptProposal', { id: w.maj.id }));
    expect(f).toEqual(REFUSED);
    expect(leaks(f, w)).toEqual([]);
    expect(snapshot(w)).toEqual(before);
  }, 60_000);

  it('garde (n-3, A3) : Avw (« Accepter une proposition » sous « priorité normale », « Modifier un objet ») — la voie du noyau refuse la modification vers « haute » (pas de branche écriture), la voie des réunions l’accepte (branche écriture)', async () => {
    const w = await world();
    await w.as('Avw');
    const before = snapshot(w);
    expect(await failure(w.a.call('proposals.accept', { id: w.maj.id }))).toEqual(REFUSED_CORE);
    expect(snapshot(w)).toEqual(before);
    expect((await w.a.call('meetings.acceptProposal', { id: w.maj.id })).item.fields).toMatchObject({ priorite: 'haute' });
  }, 60_000);

  it('garde (n-3, A7) : Ini (lit seulement les actions « à faire », en crée) accepte une création — lecture décidée avec l’état initial du workflow', async () => {
    const w = await world();
    await w.as('Ini');
    expect((await w.a.call('meetings.acceptProposal', { id: w.crea.id })).item.state).toBe('a_faire');
  }, 60_000);

  it('garde (relecture d’ACCEPT-f, B7) : Rht (lit seulement les actions « à faire », change l’état des actions) accepte en réunion le passage de SECRETE de « à faire » à « en cours », comme son appel direct `items.transition` — lecture décidée sur l’élément tel qu’il est', async () => {
    const w = await world();
    await w.as('Rht');
    expect((await w.a.call('items.get', { id: w.secrete.id })).state).toBe('a_faire');
    expect((await w.a.call('items.transition', { id: w.secrete.id, rev: w.secrete.rev, to: 'en_cours' })).state).toBe('en_cours');
    const w2 = await world();
    await w2.as('Rht');
    const before = snapshot(w2);
    expect((await w2.a.call('meetings.acceptProposal', { id: w2.trans.id })).item.state).toBe('en_cours');
    const after = snapshot(w2);
    expect(after.secrete?.state).toBe('en_cours');
    expect(after.secrete?.rev).toBe(before.secrete!.rev + 1);
    expect(after.accepted).toBe(before.accepted + 1);
  }, 120_000);
});

/** Point réel ouvert sur l'état du poste A (inscrit sous le jeton de l'administratrice) ; `station` joint un poste. */
async function withPoint(w: World) {
  const root = env.root;
  const archive = join(root, 'etat-initial.zip');
  await w.as('Camille');
  await w.a.call('backup.create', { destination: archive });
  const p = makeApp('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await w.a.call('sync.configure', { url, profile: 'poste' });
  await w.a.call('sync.setToken', { token: (await w.a.call('sync.issueAccountToken', { accountId: w.camille.id, bootstrapToken: BOOT })).token });
  await w.a.call('sync.register');
  const station = async (name: string, accountId: string) => {
    const token = (await w.a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    const s = makeApp(name);
    await s.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', name) });
    await s.call('access.selectAccount', { accountId });
    return s;
  };
  return { p, station };
}

describe('uc08-ACCEPT : rejeu à deux postes et un point réels', () => {
  it('rouge à la tête, garde de la tranche (MAJ-2, N2) : le point refuse — rôle d’écriture des actions retiré à Tia au point avant l’envoi de son acceptation : `refused: 1`, FORBIDDEN, la proposition reste en attente au point, aucune action créée au point', async () => {
    const w = await world();
    const { p, station } = await withPoint(w);
    const t = await station('T', w.accounts['Tia']!.id);
    // Retrait au point (par le poste A), avant que T ne le reçoive : T décide encore avec l'ancien rôle.
    await w.as('Camille');
    await w.a.call('access.unassign', { id: w.assignments['Tia/Actions']! });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    const actionsAtPoint = () => p.requireSession().db.all<{ id: string }>("SELECT id FROM items WHERE type_key = 'action'").length;
    const before = actionsAtPoint();
    const { item } = await t.call('meetings.acceptProposal', { id: w.crea.id });
    const run = await t.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 0, refused: 1 });
    const op = t.requireSession().db.get<{ state: string; error: string }>("SELECT state, error FROM sync_ops WHERE method = 'meetings.acceptProposal'")!;
    expect(op.state).toBe('refused');
    expect(JSON.parse(op.error)).toEqual({ code: 'FORBIDDEN', message: REFUSED.message });
    expect(p.requireSession().db.get<{ status: string }>('SELECT status FROM proposals WHERE id = ?', w.crea.id)).toEqual({ status: 'pending' });
    expect(p.requireSession().db.get('SELECT 1 AS x FROM items WHERE id = ?', item.id)).toBeUndefined();
    expect(actionsAtPoint()).toBe(before);
    // Limite (min-5, hors des fichiers de la tranche : `sync/service.ts`) : sur T, la proposition reste « acceptée »
    // localement ; la remise « en attente » de MC18-K-1 ne vise que `proposals.accept`.
  }, 180_000);

  it('garde (rouge sur ses deux refus à l’origine) : Tia accepte sur son poste ; le point refait la décision (accordée) ; le poste B, où l’administratrice a retiré localement l’écriture des actions à Tia, applique l’opération reçue sans échec', async () => {
    const w = await world();
    const { p, station } = await withPoint(w);
    const b = await station('B', w.camille.id);
    const t = await station('T', w.accounts['Tia']!.id);

    // Rémi, sur le poste détenteur : refus à l'origine (rien n'est envoyé).
    await w.as('Rémi');
    expect(await failure(w.a.call('meetings.acceptProposal', { id: w.crea.id }))).toEqual(REFUSED);

    const { item } = await t.call('meetings.acceptProposal', { id: w.crea.id });
    expect(await t.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    // Acceptée au point (décision refaite pour Tia, accordée).
    expect(p.requireSession().db.get<{ status: string }>('SELECT status FROM proposals WHERE id = ?', w.crea.id)).toEqual({ status: 'accepted' });
    expect(p.requireSession().db.get<{ type_key: string }>('SELECT type_key FROM items WHERE id = ?', item.id)).toEqual({ type_key: 'action' });

    // Poste B : retrait local de l'écriture des actions à Tia, puis réception.
    await b.call('access.unassign', { id: w.assignments['Tia/Actions']! });
    const run = await b.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(run.realigned ?? false).toBe(false);
    expect(b.requireSession().db.all(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`)).toEqual([]);
    expect(b.requireSession().db.get<{ status: string }>('SELECT status FROM proposals WHERE id = ?', w.crea.id)).toEqual({ status: 'accepted' });
    expect(b.requireSession().db.get<{ type_key: string }>('SELECT type_key FROM items WHERE id = ?', item.id)).toEqual({ type_key: 'action' });
    // À l'origine, sur B, la même acceptation serait refusée à Tia (témoin de la différence tenue au seul rejeu reçu).
    await b.call('access.selectAccount', { accountId: w.accounts['Tia']!.id });
    const again = (await b.call('meetings.createProposal', { meetingId: w.copil.id, targetTypeKey: 'action', title: 'Seconde' })).proposal;
    expect(await failure(b.call('meetings.acceptProposal', { id: again.id }))).toEqual(REFUSED);
  }, 180_000);
});
