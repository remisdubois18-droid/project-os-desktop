/**
 * Tranche `uc08-LIRE` (UC-08, UC-36 ; décisions UC08-E1-LIRE, UC08-DESIGNE-LIT, REV-DR-8 ; fiche `uc08-visibilite` v18
 * §3.1 et §2.6 ; relecture hostile v18, M8) : « pour modifier, il faut voir », pour tout compte. En mode équipe, une
 * écriture accordée sur un élément enregistré exige que le compte lise cet élément par la décision ordinaire de sa
 * lecture (`items.get` ; `meetings.get` pour une réunion, `documents.get` pour un document) — à l'appel direct, pour
 * l'élément tenu par un module (point d'ordre du jour → sa réunion) et pour une écriture de service (point (2)).
 *
 * Chaque refus : `FORBIDDEN`, `readRequired: true`, aucun contenu de l'élément dans la réponse d'erreur (message et
 * détails), l'élément inchangé, relu par l'administrateur. Le refus n'est jamais refait au rejeu reçu.
 *
 * Rouges avant LIRE : Wil, WilP, WilR, Wo (notes et point d'ordre du jour), Rex (`proposals.reject`, P4 de FRR), Zoé
 * désignée qui ne lit pas l'action, écriture de service de Wil (SECRET-E1 dans les détails, M8).
 * Gardes : Lea (lit et écrit tout), WilR sur son action, Sec (réunion lue par son module), création par Wil, rejeu reçu.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const cap = (method: string): AccessPermission['grant'] => ({ kind: 'capability', method });
const group = (g: string, nature?: 'read' | 'write'): AccessPermission['grant'] => (nature ? { kind: 'group', group: g, nature } : { kind: 'group', group: g });
const type = (typeKey: string) => ({ kind: 'type', typeKey }) as const;
const object = (objectId: string) => ({ kind: 'object', objectId }) as const;
const MINE: AccessPermission['rule'] = { op: 'eq', field: 'responsable', value: '@moi' };

/** Contenus de l'élément qu'un refus ne doit jamais porter. */
const SECRETS = ['SECRET-E1', 'Commander en secret', 'SECRET-ZOE', 'Copil secret', 'NOTES-SECRETES', 'Point secret', 'Titre proposé secret', 'Proposition de réunion secrète', 'Participant secret', 'SECRET-H', 'SECRET-N', 'SECRET-DEL', 'priorite', 'haute'];
const leaks = (value: unknown) => SECRETS.filter((s) => JSON.stringify(value).includes(s));

async function failure(call: Promise<unknown>): Promise<{ code: unknown; message: unknown; details: unknown }> {
  try {
    await call;
  } catch (e) {
    const x = e as { code?: unknown; message?: unknown; details?: unknown };
    return { code: x.code, message: x.message, details: x.details };
  }
  throw new Error('Appel accepté : un refus était attendu.');
}

/** Refus de LIRE : `FORBIDDEN`, `readRequired`, message commun, rien de l'élément. */
function expectReadRequired(f: { code: unknown; message: unknown; details: unknown }, account: string) {
  expect(f.code).toBe('FORBIDDEN');
  expect(f.details).toMatchObject({ readRequired: true });
  expect(String(f.message)).toContain(`le compte « ${account} » ne peut pas lire cet élément ; pour modifier, il faut voir`);
  expect(leaks(f)).toEqual([]);
  // Jamais l'identifiant de l'élément (relecture LHB : objet visé par une proposition, réunion d'un point).
  expect(f.details).not.toHaveProperty('objectId');
}

async function world() {
  const contexts = new Map<string, ModuleContext>();
  const modules: BackendModule[] = BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
  env = testEnv();
  const a = env.makeApp({ modules });
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await a.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
  const secret = await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Commander en secret', fields: { description: 'SECRET-E1', responsable: 'Bruno' } });
  const sienne = await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action de WilR', fields: { responsable: 'WilR' } });
  const zoe = await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Commander les matériaux', fields: { description: 'SECRET-ZOE', responsable: 'Zoé' } });
  const sched = await a.call('meetings.schedule', { projectId: p.id, title: 'Copil secret', date: '2026-10-10' });
  const meetingId = sched.meeting.id;
  await a.call('meetings.updateNotes', { meetingId, generalNotes: 'NOTES-SECRETES' });
  const point = await a.call('meetings.addAgendaPoint', { meetingId, title: 'Point secret' });
  const participant = await a.call('meetings.addParticipant', { meetingId, name: 'Participant secret' });
  const mprop = (await a.call('meetings.createProposal', { meetingId, targetTypeKey: 'action', title: 'Proposition de réunion secrète' })).proposal;
  const prop = await a.call('proposals.create', { projectId: p.id, sourceKind: 'manual', kind: 'update', itemId: secret.id, baseRev: secret.rev, payload: { title: 'Titre proposé secret' } });
  // Oracle n-1 (relecture LHB, M1) : deux actions qui ne diffèrent que par la valeur visée par la règle d'Ora et d'OraV.
  const haute = await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action H', fields: { description: 'SECRET-H', priorite: 'haute' } });
  const normale = await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action N', fields: { description: 'SECRET-N', priorite: 'normale' } });
  const propH = await a.call('proposals.create', { projectId: p.id, sourceKind: 'manual', kind: 'update', itemId: haute.id, baseRev: haute.rev, payload: { title: 'Action H 2' } });
  const propN = await a.call('proposals.create', { projectId: p.id, sourceKind: 'manual', kind: 'update', itemId: normale.id, baseRev: normale.rev, payload: { title: 'Action N 2' } });
  // Élément supprimé (ligne gardée, suppression logique) : son rétablissement est une écriture sur lui.
  const del0 = await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action supprimée', fields: { description: 'SECRET-DEL' } });
  const deleted = await a.call('items.delete', { id: del0.id, rev: del0.rev });
  const owner = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const accounts: Record<string, { id: string; name: string }> = {};
  const mk = async (name: string, permissions: AccessPermission[]) => {
    await a.call('access.selectAccount', { accountId: owner.id });
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    accounts[name] = acc;
  };
  await mk('Wil', [{ grant: WRITE, scope: type('action') }]);
  await mk('WilP', [{ grant: cap('projects.get'), scope: WS }, { grant: WRITE, scope: type('action') }]);
  await mk('WilR', [{ grant: cap('items.get'), scope: WS, rule: MINE }, { grant: WRITE, scope: type('action') }]);
  await mk('Wo', [{ grant: group('meetings', 'write'), scope: object(meetingId) }]);
  await mk('WoP', [{ grant: group('meetings', 'write'), scope: { kind: 'project', projectId: p.id } }]);
  await mk('Rex', [{ grant: group('meetings', 'read'), scope: WS }, { grant: group('proposals'), scope: WS }]);
  await mk('Zoé', [{ grant: group('meetings', 'read'), scope: WS }, { grant: cap('items.transition'), scope: type('action'), rule: MINE }]);
  await mk('Sec', [{ grant: group('meetings'), scope: WS }]);
  await mk('Lea', [{ grant: READ, scope: WS }, { grant: WRITE, scope: WS }]);
  const HIGH: AccessPermission['rule'] = { op: 'eq', field: 'priorite', value: 'haute' };
  await mk('Ora', [{ grant: group('meetings', 'read'), scope: WS }, { grant: cap('items.update'), scope: type('action'), rule: HIGH }]);
  await mk('OraV', [{ grant: group('meetings', 'read'), scope: WS }, { grant: cap('proposals.accept'), scope: type('action'), rule: HIGH }]);
  await mk('Nob', [{ grant: group('meetings', 'read'), scope: WS }]);
  await mk('Gui', [{ grant: group('meetings', 'write'), scope: object(meetingId) }]);
  await mk('Lec', [{ grant: READ, scope: WS }]);
  const as = (name: string) => a.call('access.selectAccount', { accountId: name === 'Marc' ? owner.id : accounts[name]!.id });
  /** Relu par l'administrateur. */
  const adminGet = async (id: string) => {
    await as('Marc');
    return a.call('items.get', { id });
  };
  return { a, p, secret, sienne, zoe, haute, normale, propH, propN, deleted, meetingId, point, participant, mprop, prop, owner, accounts, as, adminGet, sync: () => contexts.get('sync')! };
}

describe('LIRE : appel direct', () => {
  it('Wil (écrit les actions, ne lit rien) : items.update, items.transition, items.delete refusés sans rien de l’action (rouge) ; création inchangée (garde)', async () => {
    const w = await world();
    await w.as('Wil');
    expectReadRequired(await failure(w.a.call('items.update', { id: w.secret.id, rev: w.secret.rev, title: 'Changé' })), 'Wil');
    expectReadRequired(await failure(w.a.call('items.transition', { id: w.secret.id, rev: w.secret.rev, to: 'en_cours' })), 'Wil');
    expectReadRequired(await failure(w.a.call('items.delete', { id: w.secret.id, rev: w.secret.rev })), 'Wil');
    // Garde : la création n'est pas couverte (aucun élément enregistré).
    const created = await w.a.call('items.create', { projectId: w.p.id, typeKey: 'action', title: 'Action de Wil' });
    expect(created.title).toBe('Action de Wil');
    const after = await w.adminGet(w.secret.id);
    expect({ rev: after.rev, title: after.title, state: after.state, deletedAt: after.deletedAt }).toEqual({ rev: w.secret.rev, title: w.secret.title, state: w.secret.state, deletedAt: w.secret.deletedAt });
    // Le refus est tracé au journal des refus.
    const denials = w.a.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'access.denied'");
    expect(denials.some((d) => d.data.includes('Modifier un objet') && d.data.includes('Wil'))).toBe(true);
  }, 60_000);

  it('Wil : items.restore d’une action supprimée refusé (rouge) ; détails sans le projet, absent de sa liste (L3, L4)', async () => {
    const w = await world();
    await w.as('Wil');
    const f = await failure(w.a.call('items.restore', { id: w.deleted.id, rev: w.deleted.rev }));
    expectReadRequired(f, 'Wil');
    expect(f.details).toMatchObject({ projectId: null });
    expect((await w.adminGet(w.deleted.id)).deletedAt).not.toBeNull();
  }, 60_000);

  it('Ora et OraV (permission à règle « priorité = haute », ne lisent rien) : même refus de LIRE sur l’action haute et sur la normale — aucun oracle par la règle (rouge, relecture LHB M1)', async () => {
    const w = await world();
    await w.as('Ora');
    const h = await failure(w.a.call('items.update', { id: w.haute.id, rev: w.haute.rev, title: 'X' }));
    const n = await failure(w.a.call('items.update', { id: w.normale.id, rev: w.normale.rev, title: 'X' }));
    expectReadRequired(h, 'Ora');
    expect(n).toEqual(h);
    await w.as('OraV');
    const ph = await failure(w.a.call('proposals.accept', { id: w.propH.id }));
    const pn = await failure(w.a.call('proposals.accept', { id: w.propN.id }));
    expectReadRequired(ph, 'OraV');
    expect(pn).toEqual(ph);
    await w.as('Marc');
    expect((await w.a.call('proposals.list', { projectId: w.p.id })).filter((x) => [w.propH.id, w.propN.id].includes(x.id)).map((x) => x.status)).toEqual(['pending', 'pending']);
  }, 60_000);

  it('Gui (écrit la réunion, invité relié à son compte, sans lecture ordinaire) : notes refusées — la permission dérivée « invité » ne tient pas lieu de lecture (rouge, L1)', async () => {
    const w = await world();
    await w.as('Marc');
    await w.a.call('meetings.addParticipant', { meetingId: w.meetingId, accountId: w.accounts['Gui']!.id });
    await w.as('Gui');
    expectReadRequired(await failure(w.a.call('meetings.updateNotes', { meetingId: w.meetingId, generalNotes: 'Notes de Gui' })), 'Gui');
  }, 60_000);

  it('WilP (« Lire un projet », écrit les actions sans les lire) : refusé (rouge) — lire le projet ne tient pas lieu de lire l’élément ; projet listé nommé, jamais l’élément', async () => {
    const w = await world();
    await w.as('WilP');
    const f = await failure(w.a.call('items.update', { id: w.secret.id, rev: w.secret.rev, title: 'Changé' }));
    expectReadRequired(f, 'WilP');
    // COORD-FUITES-D268, fuite 4 (m2) : le refus « LIRE » ne rend plus le projet, même listé (un identifiant inexistant n'en a pas).
    expect(f.details).toMatchObject({ projectId: null });
    expect((await w.adminGet(w.secret.id)).rev).toBe(w.secret.rev);
  }, 60_000);

  it('WilR (lit sous « @moi », écrit les actions) : action qui ne le nomme pas refusée (rouge) ; la sienne acceptée, réponse entière (garde)', async () => {
    const w = await world();
    await w.as('WilR');
    expectReadRequired(await failure(w.a.call('items.update', { id: w.secret.id, rev: w.secret.rev, title: 'Changé' })), 'WilR');
    const own = await w.a.call('items.update', { id: w.sienne.id, rev: w.sienne.rev, title: 'Action de WilR modifiée' });
    expect(own).toMatchObject({ id: w.sienne.id, title: 'Action de WilR modifiée', fields: { responsable: 'WilR' } });
    expect((await w.adminGet(w.secret.id)).title).toBe('Commander en secret');
  }, 60_000);

  it('Wo (écrit la réunion sans la lire) : notes et point d’ordre du jour (élément tenu par le module) refusés (rouge)', async () => {
    const w = await world();
    await w.as('Wo');
    expectReadRequired(await failure(w.a.call('meetings.updateNotes', { meetingId: w.meetingId, generalNotes: 'Notes de Wo' })), 'Wo');
    expectReadRequired(await failure(w.a.call('meetings.updateAgendaPoint', { id: w.point.id, title: 'Point modifié' })), 'Wo');
    await w.as('Marc');
    const detail = await w.a.call('meetings.get', { meetingId: w.meetingId });
    expect(detail.generalNotes).toBe('NOTES-SECRETES');
    expect(detail.agenda.map((x) => x.title)).toEqual(['Point secret']);
  }, 60_000);

  it('WoP (écrit les réunions du projet sans les lire) : participant et proposition de réunion — éléments tenus par le module, résolus à leur réunion — refusés (rouge)', async () => {
    const w = await world();
    await w.as('WoP');
    expectReadRequired(await failure(w.a.call('meetings.removeParticipant', { id: w.participant.id })), 'WoP');
    expectReadRequired(await failure(w.a.call('meetings.rejectProposal', { id: w.mprop.id, reason: 'Non' })), 'WoP');
    expectReadRequired(await failure(w.a.call('meetings.updateAgendaPoint', { id: w.point.id, title: 'Point modifié' })), 'WoP');
    await w.as('Marc');
    const detail = await w.a.call('meetings.get', { meetingId: w.meetingId });
    expect(detail.participants.map((x) => x.name)).toEqual(['Participant secret']);
    expect(detail.proposals.find((x) => x.proposal.id === w.mprop.id)!.proposal.status).toBe('pending');
  }, 60_000);

  it('Rex (lit les réunions, groupe propositions) : proposals.reject d’une modification d’un élément qu’il ne lit pas refusé (rouge, P4 de FRR)', async () => {
    const w = await world();
    await w.as('Rex');
    expectReadRequired(await failure(w.a.call('proposals.reject', { id: w.prop.id, note: 'non' })), 'Rex');
    await w.as('Marc');
    expect((await w.a.call('proposals.list', { projectId: w.p.id })).find((x) => x.id === w.prop.id)!.status).toBe('pending');
  }, 60_000);

  it('Zoé désignée responsable, qui ne lit que les réunions : changer l’état de son action refusé (rouge) ; avec la lecture « @moi », accepté (UC08-DESIGNE-LIT)', async () => {
    const w = await world();
    await w.as('Zoé');
    expectReadRequired(await failure(w.a.call('items.transition', { id: w.zoe.id, rev: w.zoe.rev, to: 'en_cours' })), 'Zoé');
    expect((await w.adminGet(w.zoe.id)).state).toBe(w.zoe.state);
    // L'administrateur lui donne la lecture de ce qui la nomme : elle modifie, et lit ce qu'elle reçoit.
    const role = await w.a.call('access.createRole', { name: 'Lecture @moi', permissions: [{ grant: cap('items.get'), scope: WS, rule: MINE }] });
    await w.a.call('access.assign', { accountId: w.accounts['Zoé']!.id, roleId: role.id, scope: WS });
    await w.as('Zoé');
    expect(await w.a.call('items.transition', { id: w.zoe.id, rev: w.zoe.rev, to: 'en_cours' })).toMatchObject({ id: w.zoe.id, state: 'en_cours' });
  }, 60_000);

  it('gardes : Lea (lit et écrit tout) — réponse entière ; Sec (groupe réunions entier, sans items.get) — notes acceptées (lecture de la réunion par son module)', async () => {
    const w = await world();
    await w.as('Lea');
    const updated = await w.a.call('items.update', { id: w.secret.id, rev: w.secret.rev, title: 'Commander en secret (Lea)' });
    expect(updated).toMatchObject({ title: 'Commander en secret (Lea)', fields: { description: 'SECRET-E1' } });
    await w.as('Sec');
    const noted = await w.a.call('meetings.updateNotes', { meetingId: w.meetingId, generalNotes: 'Notes de Sec' });
    expect(noted.generalNotes).toBe('Notes de Sec');
    expect((await w.a.call('meetings.updateAgendaPoint', { id: w.point.id, title: 'Point de Sec' })).title).toBe('Point de Sec');
  }, 60_000);
});

describe('LIRE : écriture de service (point 2) et rejeu', () => {
  it('écriture de service de Wil : décision à blanc et écriture refusées, readRequired, sans SECRET-E1 dans les détails (rouge, M8) ; Lea accordée (garde)', async () => {
    const w = await world();
    await w.as('Marc');
    const s = w.a.requireSession();
    const wil = w.accounts['Wil']!;
    const op = (acc: { id: string; name: string }) => ({ kind: 'import' as const, operationId: newId(), accountId: acc.id, accountName: acc.name });
    const target = { projectId: w.p.id, typeKey: 'action', objectId: w.secret.id, subject: { title: 'Changé', state: w.secret.state, fields: w.secret.fields } };
    const blank = s.checkServiceWrite({ operation: op(wil), action: 'update', method: 'items.update', target });
    expect(blank).toMatchObject({ allowed: false, details: { capability: 'items.update', operation: 'import', readRequired: true } });
    expect(leaks(blank)).toEqual([]);
    let thrown: { code?: unknown; message?: unknown; details?: unknown } | null = null;
    try {
      s.runServiceOperation(op(wil), () => s.items.update({ id: w.secret.id, rev: w.secret.rev, title: 'Changé' }));
    } catch (e) {
      thrown = e as typeof thrown;
    }
    expect(thrown).toMatchObject({ code: 'FORBIDDEN', details: { method: 'items.update', target: null, details: { readRequired: true } } });
    expect(String(thrown!.message)).toContain('Écriture refusée pendant l’import : le compte « Wil » ne peut pas lire cet élément');
    expect(leaks({ message: thrown!.message, details: thrown!.details })).toEqual([]);
    expect((await w.adminGet(w.secret.id)).rev).toBe(w.secret.rev);
    // Garde : Lea lit et écrit tout — accordée, écrite.
    expect(s.checkServiceWrite({ operation: op(w.accounts['Lea']!), action: 'update', method: 'items.update', target })).toEqual({ allowed: true });
    const written = s.runServiceOperation(op(w.accounts['Lea']!), () => s.items.update({ id: w.secret.id, rev: w.secret.rev, title: 'Changé par import' }));
    expect(written.title).toBe('Changé par import');
  }, 60_000);

  it('écritures de service de Wil : transition, suppression et rétablissement refusés par LIRE (rouge, L2) ; Nob (ne lit ni n’écrit) refusé sans SECRET-N, Ora sur « haute » et « normale » : même refus (M1, M2)', async () => {
    const w = await world();
    await w.as('Marc');
    const s = w.a.requireSession();
    const op = (name: string) => ({ kind: 'import' as const, operationId: newId(), accountId: w.accounts[name]!.id, accountName: name });
    const thrown = (name: string, fn: () => unknown) => {
      try {
        s.runServiceOperation(op(name), fn);
      } catch (e) {
        return e as { code?: unknown; message?: unknown; details?: { target?: unknown; details?: { readRequired?: unknown } } };
      }
      throw new Error('Écriture de service accordée : un refus était attendu.');
    };
    for (const fn of [
      () => s.items.transition({ id: w.secret.id, rev: w.secret.rev, to: 'en_cours' }),
      () => s.items.delete({ id: w.secret.id, rev: w.secret.rev }),
      () => s.items.restore({ id: w.deleted.id, rev: w.deleted.rev }),
    ]) {
      const e = thrown('Wil', fn);
      expect(e).toMatchObject({ code: 'FORBIDDEN', details: { target: null, details: { readRequired: true } } });
      expect(leaks(e)).toEqual([]);
    }
    const nob = thrown('Nob', () => s.items.update({ id: w.normale.id, rev: w.normale.rev, title: 'Changé' }));
    expect(nob).toMatchObject({ code: 'FORBIDDEN', details: { target: null, details: { readRequired: true } } });
    expect(leaks(nob)).toEqual([]);
    const oraH = thrown('Ora', () => s.items.update({ id: w.haute.id, rev: w.haute.rev, title: 'Changé' }));
    const oraN = thrown('Ora', () => s.items.update({ id: w.normale.id, rev: w.normale.rev, title: 'Changé' }));
    expect(leaks([oraH, oraN])).toEqual([]);
    expect({ m: oraN.message, d: { ...oraN.details, operation: null } }).toEqual({ m: oraH.message, d: { ...oraH.details, operation: null } });
    expect((await w.adminGet(w.secret.id)).rev).toBe(w.secret.rev);
  }, 60_000);

  it('écriture de service `proposals.*` de Wil (proposition de modification, rejet) sur une action qu’il ne lit pas : refus de LIRE (relecture LH2, LM4)', async () => {
    const w = await world();
    await w.as('Marc');
    const s = w.a.requireSession();
    const operation = { kind: 'import' as const, operationId: newId(), accountId: w.accounts['Wil']!.id, accountName: 'Wil' };
    const target = { projectId: w.p.id, typeKey: 'action', objectId: w.secret.id, proposalKind: 'update' as const };
    for (const [action, method] of [['propose', 'proposals.create'], ['decide', 'proposals.reject']] as const) {
      const d = s.checkServiceWrite({ operation, action, method, target });
      expect(d).toMatchObject({ allowed: false, details: { capability: method, readRequired: true } });
      expect(leaks(d)).toEqual([]);
    }
  }, 60_000);

  it('Lec (lit tout, n’écrit rien) : refus ordinaire d’une écriture de service — la cible n’est plus jointe (M2) ; le message reste', async () => {
    const w = await world();
    await w.as('Marc');
    const s = w.a.requireSession();
    let e: { code?: unknown; message?: unknown; details?: { target?: unknown; details?: unknown } } | null = null;
    try {
      s.runServiceOperation({ kind: 'import', operationId: newId(), accountId: w.accounts['Lec']!.id, accountName: 'Lec' }, () => s.items.update({ id: w.secret.id, rev: w.secret.rev, title: 'Changé' }));
    } catch (x) {
      e = x as typeof e;
    }
    expect(e).toMatchObject({ code: 'FORBIDDEN', details: { method: 'items.update', target: null } });
    expect(e!.details!.details).not.toHaveProperty('readRequired');
    expect(String(e!.message)).toMatch(/^Écriture refusée pendant l’import : /);
    expect(JSON.stringify(e)).not.toContain('SECRET-E1');
  }, 60_000);

  it('rejeu : local (décidé pour l’auteur) refusé ; reçu du point — avec ou sans portée transmise — appliqué, LIRE non refaite (garde)', async () => {
    const w = await world();
    await w.as('Marc');
    const wil = w.accounts['Wil']!;
    const op = (rev: number, title: string) => ({ id: newId(), method: 'items.update', params: { id: w.secret.id, rev, title }, createdIds: [], accountId: wil.id, accountName: wil.name });
    const local = await w.sync().capture.replay(op(w.secret.rev, 'Rejeu local'));
    expect(local).toMatchObject({ ok: false, error: { code: 'FORBIDDEN', details: { readRequired: true } } });
    expect(leaks(local)).toEqual([]);
    expect(await w.sync().capture.replay({ ...op(w.secret.rev, 'Rejeu reçu sans portée'), source: 'received' })).toMatchObject({ ok: true });
    const mid = await w.adminGet(w.secret.id);
    expect(mid.title).toBe('Rejeu reçu sans portée');
    expect(await w.sync().capture.replay({ ...op(mid.rev, 'Rejeu reçu'), source: 'received', scopes: [{ kind: 'project', projectId: w.p.id }] })).toMatchObject({ ok: true });
    expect((await w.adminGet(w.secret.id)).title).toBe('Rejeu reçu');
  }, 60_000);

  it('mode individuel : inchangé (aucune décision)', async () => {
    env = testEnv();
    const a: BackendApp = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Seul' });
    const p = await a.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    const it0 = await a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action', fields: { description: 'SECRET-E1' } });
    expect(await a.call('items.update', { id: it0.id, rev: it0.rev, title: 'Action 2' })).toMatchObject({ title: 'Action 2', fields: { description: 'SECRET-E1' } });
  }, 60_000);
});
