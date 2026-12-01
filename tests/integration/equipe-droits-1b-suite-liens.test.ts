/**
 * EQUIPE-DROITS, étape 1b-suite, point 4, décision (i) de la coordination (D-274 ; UC-08, UC-21, UC-36) : **poser un lien exige aussi de
 * lire l'élément source**. `links.create`, appelé par l'API, répond pour une source que le compte ne lit pas (`items.get`) exactement
 * comme pour un identifiant inconnu : `NOT_FOUND`, « Élément introuvable. », avec l'identifiant de la source — quelle que soit la cible.
 * Avant : une source d'un autre projet répondait « L’élément source doit appartenir au projet du lien. » (l'identifiant existe), et une
 * source non lue du même projet était reliée. Contrôlé à l'origine et au point, jamais au rejeu d'une opération reçue ; les appels
 * internes du noyau (acceptation d'une proposition, ordre du jour d'une réunion) sont inchangés.
 * Prénoms : Eve (écrit dans « Fermé », y lit sous « @moi » : pas l'action de Bruno ; rien de « Secret »), Léa (lit et écrit les deux),
 * Ida (actions de « Fermé » sous « @moi »), Ada (inscrit un point à l'ordre du jour d'une réunion qu'elle lit), Zoé (ne lit pas la réunion).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Condition } from '../../src/core/contracts/method';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const cap = (method: string): AccessPermission['grant'] => ({ kind: 'capability', method });
const ME = (field: string): Condition => ({ op: 'eq', field, value: '@moi' });
const inProject = (projectId: string) => ({ kind: 'project', projectId }) as const;

/** `internal` : pendant un appel `items.get`, le noyau pose lui-même le lien de `trap.params` (appel interne, sans l'option de l'API). */
async function world(opts: { internal?: boolean } = {}) {
  env = testEnv();
  const contexts = new Map<string, ModuleContext>();
  const trap: { params: { projectId: string; fromId: string; toId: string; kind: string } | null; made: unknown; error: unknown } = { params: null, made: null, error: null };
  const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
    m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            contexts.set(m.id, ctx);
            const handlers = m.createHandlers!(ctx) as Record<string, (p: unknown) => unknown>;
            if (m.id !== 'core' || !opts.internal) return handlers as ReturnType<NonNullable<BackendModule['createHandlers']>>;
            const get = handlers['items.get']!;
            handlers['items.get'] = (p: unknown) => {
              if (trap.params) {
                try {
                  trap.made = ctx.requireSession().links.create(trap.params);
                } catch (e) {
                  trap.error = e;
                }
                trap.params = null;
              }
              return get(p);
            };
            return handlers as ReturnType<NonNullable<BackendModule['createHandlers']>>;
          },
        }
      : m,
  );
  const app = env.makeApp({ modules });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const ferme = await app.call('projects.create', { name: 'Fermé', methodKey: 'builtin.simple' });
  const secret = await app.call('projects.create', { name: 'Secret', methodKey: 'builtin.simple' });
  const mine = await app.call('items.create', { projectId: ferme.id, typeKey: 'action', title: 'Livrer le local', fields: { responsable: 'Eve' } });
  const second = await app.call('items.create', { projectId: ferme.id, typeKey: 'action', title: 'Poser les cloisons', fields: { responsable: 'Eve' } });
  const bruno = await app.call('items.create', { projectId: ferme.id, typeKey: 'action', title: 'SECRET-ACTION-DE-BRUNO', fields: { responsable: 'Bruno' } });
  const hidden = await app.call('items.create', { projectId: secret.id, typeKey: 'action', title: 'SECRET-AMONT' });
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[], projectIds: string[]) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    for (const projectId of projectIds) await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: inProject(projectId) });
    return acc;
  };
  // Eve : « Créer un lien » (et toute écriture) sur « Fermé » ; elle n'y lit que les éléments qui la nomment (« @moi »).
  const eve = await member('Eve', [{ grant: READ, scope: WS, rule: ME('responsable') }, { grant: WRITE, scope: WS }], [ferme.id]);
  const lea = await member('Léa', [{ grant: READ, scope: WS }, { grant: WRITE, scope: WS }], [ferme.id, secret.id]);
  const as = (accountId: string) => app.call('access.selectAccount', { accountId });
  return { app, contexts, trap, ferme, secret, mine, second, bruno, hidden, owner, eve, lea, member, as };
}

const denials = (app: BackendApp) => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
const linksFrom = (app: BackendApp, fromId: string) => app.requireSession().db.all<{ id: string }>('SELECT id FROM links WHERE from_id = ?', fromId).length;
/** Refus d'un appel, tel que le compte le reçoit : code, message **et** détails (rien d'autre ne distingue deux réponses). */
const refusal = async (p: Promise<unknown>): Promise<{ code: string; message: string; details: unknown }> =>
  p.then(
    () => ({ code: 'aucun refus', message: '', details: undefined }),
    (e: { code: string; message: string; details?: unknown }) => ({ code: e.code, message: e.message, details: e.details }),
  );
const notFound = (id: string) => ({ code: 'NOT_FOUND', message: 'Élément introuvable.', details: { id } });

describe('1b-suite, (i) : poser un lien exige aussi de lire l’élément source', () => {
  it('Eve : une source de « Secret » reçoit la réponse d’un identifiant inconnu (code, message, détails) ; rien n’est posé ; aucun refus tracé de plus', async () => {
    const w = await world();
    await w.as(w.eve.id);
    // Témoins : Eve ne lit ni l'élément de « Secret », ni l'action de Bruno ; elle lit la sienne.
    await expect(w.app.call('items.get', { id: w.hidden.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('items.get', { id: w.bruno.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await w.app.call('items.get', { id: w.mine.id })).toMatchObject({ title: 'Livrer le local' });
    const create = (fromId: string, toId: string, kind = 'depends_on') => refusal(w.app.call('links.create', { projectId: w.ferme.id, fromId, toId, kind }));
    const before = denials(w.app);
    const unknownId = newId();
    const unknown = await create(unknownId, w.mine.id);
    const afterUnknown = denials(w.app);
    const unread = await create(w.hidden.id, w.mine.id);
    expect(unknown).toEqual(notFound(unknownId));
    expect(unread).toEqual(notFound(w.hidden.id));
    // Aucun `access.denied` de plus que pour un identifiant inconnu.
    expect(denials(w.app) - afterUnknown).toBe(afterUnknown - before);
    expect(linksFrom(w.app, w.hidden.id)).toBe(0);
    // Jamais « L’élément source doit appartenir au projet du lien. », quel que soit le genre.
    expect(await create(w.hidden.id, w.mine.id, 'relates')).toEqual(notFound(w.hidden.id));
  });

  it('Eve : l’action de Bruno, dans « Fermé » (« @moi » ne la nomme pas), n’est pas une source ; même réponse', async () => {
    const w = await world();
    await w.as(w.eve.id);
    const before = denials(w.app);
    expect(await refusal(w.app.call('links.create', { projectId: w.ferme.id, fromId: w.bruno.id, toId: w.mine.id, kind: 'depends_on' }))).toEqual(notFound(w.bruno.id));
    expect(await refusal(w.app.call('links.create', { projectId: w.ferme.id, fromId: w.bruno.id, toId: w.mine.id, kind: 'relates' }))).toEqual(notFound(w.bruno.id));
    expect(linksFrom(w.app, w.bruno.id)).toBe(0);
    expect(denials(w.app)).toBe(before);
    // Ce qu'Eve lit reste permis.
    expect(await w.app.call('links.create', { projectId: w.ferme.id, fromId: w.mine.id, toId: w.second.id, kind: 'depends_on' })).toMatchObject({ fromId: w.mine.id, toId: w.second.id });
  });

  it('Eve : la source est jugée avant la cible — source non lue et cible inconnue répondent comme source inconnue et cible inconnue ; source lue et cible non lue : réponse de (d), inchangée', async () => {
    const w = await world();
    await w.as(w.eve.id);
    const create = (fromId: string, toId: string) => refusal(w.app.call('links.create', { projectId: w.ferme.id, fromId, toId, kind: 'depends_on' }));
    const unknownFrom = newId();
    expect(await create(unknownFrom, newId())).toEqual(notFound(unknownFrom));
    expect(await create(w.hidden.id, newId())).toEqual(notFound(w.hidden.id));
    expect(await create(w.bruno.id, newId())).toEqual(notFound(w.bruno.id));
    // Source et cible non lues : la source d'abord.
    expect(await create(w.bruno.id, w.hidden.id)).toEqual(notFound(w.bruno.id));
    // Décision (d), inchangée : source lue, cible non lue ou inconnue.
    const unknownTo = newId();
    expect(await create(w.mine.id, unknownTo)).toEqual(notFound(unknownTo));
    expect(await create(w.mine.id, w.hidden.id)).toEqual(notFound(w.hidden.id));
    expect(await create(w.mine.id, w.bruno.id)).toEqual(notFound(w.bruno.id));
  });

  it('Léa, qui lit tout « Fermé », et l’administrateur posent le lien depuis l’action de Bruno ; le poste seul (mode individuel) est inchangé', async () => {
    const w = await world();
    await w.as(w.lea.id);
    expect(await w.app.call('links.create', { projectId: w.ferme.id, fromId: w.bruno.id, toId: w.mine.id, kind: 'depends_on' })).toMatchObject({ fromId: w.bruno.id, toId: w.mine.id });
    // Une source d'un autre projet qu'elle lit : la phrase d'avant, inchangée.
    expect(await refusal(w.app.call('links.create', { projectId: w.ferme.id, fromId: w.hidden.id, toId: w.mine.id, kind: 'depends_on' }))).toMatchObject({
      code: 'VALIDATION',
      message: 'L’élément source doit appartenir au projet du lien.',
    });
    await w.as(w.owner.id);
    expect(await w.app.call('links.create', { projectId: w.ferme.id, fromId: w.bruno.id, toId: w.second.id, kind: 'depends_on' })).toMatchObject({ fromId: w.bruno.id });
    // Les liens déjà posés ne changent pas pour Eve (R-48) : le lien de Léa depuis l'action de Bruno reste en base.
    await w.as(w.eve.id);
    expect(linksFrom(w.app, w.bruno.id)).toBe(2);

    const solo = testEnv();
    try {
      const app = solo.makeApp();
      await app.call('workspace.create', { directory: join(solo.workspacesDir, 'seul'), name: 'Seul' });
      const a = await app.call('projects.create', { name: 'A', methodKey: 'builtin.simple' });
      const b = await app.call('projects.create', { name: 'B', methodKey: 'builtin.simple' });
      const from = await app.call('items.create', { projectId: a.id, typeKey: 'action', title: 'Aval' });
      const to = await app.call('items.create', { projectId: a.id, typeKey: 'action', title: 'Amont' });
      const other = await app.call('items.create', { projectId: b.id, typeKey: 'action', title: 'Ailleurs' });
      expect(await app.call('links.create', { projectId: a.id, fromId: from.id, toId: to.id, kind: 'depends_on' })).toMatchObject({ fromId: from.id });
      expect(await refusal(app.call('links.create', { projectId: a.id, fromId: other.id, toId: to.id, kind: 'depends_on' }))).toMatchObject({
        code: 'VALIDATION',
        message: 'L’élément source doit appartenir au projet du lien.',
      });
      const unknownId = newId();
      expect(await refusal(app.call('links.create', { projectId: a.id, fromId: unknownId, toId: to.id, kind: 'depends_on' }))).toEqual(notFound(unknownId));
    } finally {
      solo.cleanup();
    }
  });

  it('rejeu : un lien d’Eve reçu d’un poste est appliqué ; le même, rejoué au point ou sans source, est refusé comme un identifiant inconnu', async () => {
    const w = await world();
    await w.as(w.owner.id);
    const sync = w.contexts.get('sync')!;
    const op = (fromId: string, linkId: string) => ({
      id: newId(),
      method: 'links.create',
      params: { projectId: w.ferme.id, fromId, toId: w.mine.id, kind: 'depends_on' },
      createdIds: [linkId],
      accountId: w.eve.id,
      accountName: 'Eve',
    });
    const atPoint = await sync.capture.replay({ ...op(w.bruno.id, newId()), source: 'point' });
    expect(atPoint).toMatchObject({ ok: false, error: { code: 'NOT_FOUND', message: 'Élément introuvable.' } });
    const unknownId = newId();
    expect(await sync.capture.replay({ ...op(unknownId, newId()), source: 'point' })).toMatchObject({ ok: false, error: { code: 'NOT_FOUND', message: 'Élément introuvable.' } });
    expect(await sync.capture.replay(op(w.bruno.id, newId()))).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    expect(linksFrom(w.app, w.bruno.id)).toBe(0);
    // Reçu d'un poste : jamais recontrôlé (un point ancien a pu l'accepter).
    const linkId = newId();
    const received = await sync.capture.replay({ ...op(w.bruno.id, linkId), source: 'received', scopes: [{ kind: 'project', projectId: w.ferme.id }] });
    expect(received).toMatchObject({ ok: true });
    expect(w.app.requireSession().db.get<{ from_id: string }>('SELECT from_id FROM links WHERE id = ?', linkId)).toEqual({ from_id: w.bruno.id });
  });

  it('appel imbriqué d’un module (chemin d’une extension ou d’un assistant) : `links.create` refuse de même une source non lue', async () => {
    const w = await world();
    await w.as(w.eve.id);
    const nested = w.contexts.get('extensions')!.app;
    expect(await refusal(nested.call('links.create', { projectId: w.ferme.id, fromId: w.bruno.id, toId: w.mine.id, kind: 'depends_on' }))).toEqual(notFound(w.bruno.id));
    expect(await refusal(nested.call('links.create', { projectId: w.ferme.id, fromId: w.hidden.id, toId: w.mine.id, kind: 'depends_on' }))).toEqual(notFound(w.hidden.id));
    expect(linksFrom(w.app, w.bruno.id) + linksFrom(w.app, w.hidden.id)).toBe(0);
  });

  it('appel interne du noyau, sans l’option de l’API : inchangé, même quand le compte de l’appel ne lit pas la source (Eve, action de Bruno)', async () => {
    // Aujourd'hui, aucun appel interne ne pose un lien dont le compte ne lit pas la source : l'acceptation d'une proposition exige de lire
    // l'élément créé, et l'ordre du jour exige de lire la réunion (témoins ci-dessous). La garde ne doit pourtant porter que sur la méthode
    // d'API (`opts.targetRead`) : un appel du noyau fait ici pendant un appel d'Eve, sans l'option, pose le lien comme avant.
    const w = await world({ internal: true });
    await w.as(w.eve.id);
    w.trap.params = { projectId: w.ferme.id, fromId: w.bruno.id, toId: w.mine.id, kind: 'relates' };
    await w.app.call('items.get', { id: w.mine.id });
    expect(w.trap.error).toBeNull();
    expect(w.trap.made).toMatchObject({ fromId: w.bruno.id, toId: w.mine.id });
    expect(linksFrom(w.app, w.bruno.id)).toBe(1);
  });

  it('acceptation d’une proposition par Ida (actions de « Fermé » sous « @moi ») : le lien de provenance part de l’élément créé, comme avant', async () => {
    const w = await world();
    await w.as(w.owner.id);
    const ida = await w.member(
      'Ida',
      [
        { grant: READ, scope: { kind: 'type', typeKey: 'action' }, rule: ME('responsable') },
        { grant: WRITE, scope: { kind: 'type', typeKey: 'action' } },
      ],
      [w.ferme.id],
    );
    await w.as(w.owner.id);
    const propose = async (responsable: string) => {
      const made = await w.app.call('proposals.create', { projectId: w.ferme.id, sourceKind: 'manual', kind: 'create', targetTypeKey: 'action', payload: { title: `Proposée pour ${responsable}`, fields: { responsable } } });
      // Source posée hors de l'API (proposition d'avant E2, ou reçue d'un point ancien : limite écrite de `proposals.ts`) : l'action de Bruno, qu'Ida ne lit pas.
      w.app.requireSession().db.run('UPDATE proposals SET source_id = ? WHERE id = ?', w.bruno.id, made.id);
      return made;
    };
    const forIda = await propose('Ida');
    const forBruno = await propose('Bruno');
    await w.as(ida.id);
    const accepted = await w.app.call('proposals.accept', { id: forIda.id });
    expect(w.app.requireSession().db.get<{ kind: string }>('SELECT kind FROM links WHERE from_id = ? AND to_id = ?', accepted.item.id, w.bruno.id)).toEqual({ kind: 'produced_by' });
    // Témoin : Ida n'accepte pas une proposition dont elle ne lirait pas l'élément créé — la source d'un lien de provenance est donc toujours lue par qui accepte.
    await expect(w.app.call('proposals.accept', { id: forBruno.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('ordre du jour d’une réunion par Ada : le lien part de la réunion, comme avant ; sans lire la réunion, elle n’y écrit pas', async () => {
    const w = await world();
    await w.as(w.owner.id);
    const scheduled = await w.app.call('meetings.schedule', { projectId: w.ferme.id, title: 'Point de chantier', date: '2026-12-10' });
    const meetingId = scheduled.meeting.id;
    const agenda = (reads: string[]): AccessPermission[] => [{ grant: cap('meetings.addAgendaPoint'), scope: WS }, ...reads.map((objectId) => ({ grant: cap('items.get'), scope: { kind: 'object', objectId } as const }))];
    const ada = await w.member('Ada', agenda([w.mine.id, meetingId]), [w.ferme.id]);
    const zoe = await w.member('Zoé', agenda([w.mine.id]), [w.ferme.id]);
    await w.as(ada.id);
    await w.app.call('meetings.addAgendaPoint', { meetingId, itemId: w.mine.id });
    expect(w.app.requireSession().db.all<{ to_id: string }>('SELECT to_id FROM links WHERE from_id = ?', meetingId).map((r) => r.to_id)).toContain(w.mine.id);
    // Témoin : Zoé, qui ne lit pas la réunion, n'y inscrit rien (« pour modifier, il faut voir ») — la source de ce lien est toujours lue.
    await w.as(zoe.id);
    await expect(w.app.call('meetings.addAgendaPoint', { meetingId, itemId: w.second.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
