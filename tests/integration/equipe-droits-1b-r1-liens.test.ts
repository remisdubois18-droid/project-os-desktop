/**
 * EQUIPE-DROITS, étape 1b, relance 1, décision (d) de la coordination (D-274 ; UC-08, UC-21, UC-36) : **poser une dépendance exige de
 * lire l'élément visé**. `links.create`, appelé par l'API, refuse une cible que le compte ne lit pas (`items.get`), avec exactement la
 * réponse d'un identifiant inconnu (« Élément introuvable. ») ; sans cela, un lien posé par le compte lui-même lui rendrait une
 * extrémité réduite (référence, titre, état) d'un élément qu'il ne lit pas (B1 de la relecture du moment C).
 * Contrôlé à l'origine et au point, jamais au rejeu d'une opération reçue ; les appels internes du noyau (acceptation d'une proposition)
 * sont inchangés.
 * Prénoms : Eve (lit et écrit « Fermé », rien de « Secret »), Léa (lit et écrit les deux).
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
const inProject = (projectId: string) => ({ kind: 'project', projectId }) as const;

async function world() {
  env = testEnv();
  const contexts = new Map<string, ModuleContext>();
  const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
    m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
  );
  const app = env.makeApp({ modules });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const ferme = await app.call('projects.create', { name: 'Fermé', methodKey: 'builtin.simple' });
  const secret = await app.call('projects.create', { name: 'Secret', methodKey: 'builtin.simple' });
  const mine = await app.call('items.create', { projectId: ferme.id, typeKey: 'action', title: 'Livrer le local' });
  const second = await app.call('items.create', { projectId: ferme.id, typeKey: 'action', title: 'Poser les cloisons' });
  const hidden = await app.call('items.create', { projectId: secret.id, typeKey: 'action', title: 'SECRET-AMONT', fields: { echeance: '2026-01-10' } });
  const gone = await app.call('items.create', { projectId: secret.id, typeKey: 'action', title: 'SECRET-SUPPRIME' });
  await app.call('items.delete', { id: gone.id, rev: gone.rev });
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const member = async (name: string, projectIds: string[]) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', {
      name: `Rôle de ${name}`,
      permissions: [
        { grant: READ, scope: WS },
        { grant: WRITE, scope: WS },
      ],
    });
    for (const projectId of projectIds) await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: inProject(projectId) });
    return acc;
  };
  const eve = await member('Eve', [ferme.id]);
  const lea = await member('Léa', [ferme.id, secret.id]);
  const as = (accountId: string) => app.call('access.selectAccount', { accountId });
  return { app, contexts, ferme, secret, mine, second, hidden, gone, owner, eve, lea, as };
}

const denials = (app: BackendApp) => app.requireSession().db.get<{ n: number }>(`SELECT COALESCE(SUM(1), 0) AS n FROM events WHERE action = 'access.denied'`)!.n;
const linksTo = (app: BackendApp, toId: string) => app.requireSession().db.all<{ id: string }>('SELECT id FROM links WHERE to_id = ?', toId).length;
/** Refus d'un appel, réduit à ce que le compte en reçoit (code et message) : la comparaison des deux réponses ne doit rien laisser passer. */
const refusal = async (p: Promise<unknown>): Promise<{ code: string; message: string }> =>
  p.then(
    () => ({ code: 'aucun refus', message: '' }),
    (e: { code: string; message: string }) => ({ code: e.code, message: e.message }),
  );

describe('relance 1 de 1b, (d) : poser une dépendance exige de lire l’élément visé', () => {
  it('Eve : même refus pour un élément de « Secret » qu’elle ne lit pas et pour un identifiant inconnu ; rien n’est posé ; aucun refus tracé de plus', async () => {
    const w = await world();
    await w.as(w.eve.id);
    const before = denials(w.app);
    const unknownId = newId();
    const unknown = await refusal(w.app.call('links.create', { projectId: w.ferme.id, fromId: w.mine.id, toId: unknownId, kind: 'depends_on' }));
    const afterUnknown = denials(w.app);
    const unread = await refusal(w.app.call('links.create', { projectId: w.ferme.id, fromId: w.mine.id, toId: w.hidden.id, kind: 'depends_on' }));
    expect(unknown).toEqual({ code: 'NOT_FOUND', message: 'Élément introuvable.' });
    expect(unread).toEqual(unknown);
    expect(linksTo(w.app, w.hidden.id)).toBe(0);
    // Aucun `access.denied` de plus que pour un identifiant inconnu.
    expect(denials(w.app) - afterUnknown).toBe(afterUnknown - before);
    // Élément supprimé non lu : même réponse (jamais « Impossible de lier un élément supprimé »).
    expect(await refusal(w.app.call('links.create', { projectId: w.ferme.id, fromId: w.mine.id, toId: w.gone.id, kind: 'depends_on' }))).toEqual(unknown);
    // Ce qu'Eve lit reste permis.
    expect(await w.app.call('links.create', { projectId: w.ferme.id, fromId: w.mine.id, toId: w.second.id, kind: 'depends_on' })).toMatchObject({ toId: w.second.id });
  });

  it('Eve : un genre réservé au même projet ou un genre invalide ne dit rien de plus sur une cible non lue que sur un identifiant inconnu', async () => {
    const w = await world();
    await w.as(w.eve.id);
    const call = (toId: string, kind: string) => refusal(w.app.call('links.create', { projectId: w.ferme.id, fromId: w.mine.id, toId, kind }));
    // Genre qui ne traverse pas les projets : jamais « Les deux éléments doivent appartenir au même projet » pour un élément non lu.
    const unknownSame = await call(newId(), 'relates');
    expect(unknownSame).toEqual({ code: 'NOT_FOUND', message: 'Élément introuvable.' });
    expect(await call(w.hidden.id, 'relates')).toEqual(unknownSame);
    // Genre invalide : refusé avant toute lecture, même réponse dans les deux cas.
    const unknownBad = await call(newId(), 'Genre Invalide !');
    expect(unknownBad.code).toBe('VALIDATION');
    expect(await call(w.hidden.id, 'Genre Invalide !')).toEqual(unknownBad);
    // Type ou décalage sur une dépendance vers un autre projet : jamais dit pour un élément non lu.
    const unknownLag = await refusal(w.app.call('links.create', { projectId: w.ferme.id, fromId: w.mine.id, toId: newId(), kind: 'depends_on', lagDays: 2 }));
    expect(await refusal(w.app.call('links.create', { projectId: w.ferme.id, fromId: w.mine.id, toId: w.hidden.id, kind: 'depends_on', lagDays: 2 }))).toEqual(unknownLag);
    expect(linksTo(w.app, w.hidden.id)).toBe(0);
  });

  it('Léa, qui lit « Fermé » et « Secret », pose la dépendance ; l’administrateur aussi ; le poste seul (mode individuel) est inchangé', async () => {
    const w = await world();
    await w.as(w.lea.id);
    expect(await w.app.call('links.create', { projectId: w.ferme.id, fromId: w.mine.id, toId: w.hidden.id, kind: 'depends_on' })).toMatchObject({ fromId: w.mine.id, toId: w.hidden.id });
    await w.as(w.owner.id);
    expect(await w.app.call('links.create', { projectId: w.ferme.id, fromId: w.second.id, toId: w.hidden.id, kind: 'depends_on' })).toMatchObject({ toId: w.hidden.id });
    // Les liens déjà posés ne changent pas pour Eve (R-48) : gardés dans sa liste, identifiants seuls.
    await w.as(w.eve.id);
    expect((await w.app.call('links.list', { projectId: w.ferme.id })).map((l) => l.toId).sort()).toEqual([w.hidden.id, w.hidden.id].sort());

    const solo = testEnv();
    try {
      const app = solo.makeApp();
      await app.call('workspace.create', { directory: join(solo.workspacesDir, 'seul'), name: 'Seul' });
      const a = await app.call('projects.create', { name: 'A', methodKey: 'builtin.simple' });
      const b = await app.call('projects.create', { name: 'B', methodKey: 'builtin.simple' });
      const from = await app.call('items.create', { projectId: a.id, typeKey: 'action', title: 'Aval' });
      const to = await app.call('items.create', { projectId: b.id, typeKey: 'action', title: 'Amont' });
      expect(await app.call('links.create', { projectId: a.id, fromId: from.id, toId: to.id, kind: 'depends_on' })).toMatchObject({ toId: to.id });
    } finally {
      solo.cleanup();
    }
  });

  it('rejeu : un lien d’Eve reçu d’un poste (déjà accepté par le point) est appliqué ; le même lien rejoué au point est refusé comme un identifiant inconnu', async () => {
    const w = await world();
    await w.as(w.owner.id);
    const sync = w.contexts.get('sync')!;
    const op = (toId: string, linkId: string) => ({
      id: newId(),
      method: 'links.create',
      params: { projectId: w.ferme.id, fromId: w.mine.id, toId, kind: 'depends_on' },
      createdIds: [linkId],
      accountId: w.eve.id,
      accountName: 'Eve',
    });
    // Au point (le point fait foi : contrôle refait) et en rejeu local sans source : refus, rien n'est posé.
    const atPoint = await sync.capture.replay({ ...op(w.hidden.id, newId()), source: 'point' });
    expect(atPoint).toMatchObject({ ok: false, error: { code: 'NOT_FOUND', message: 'Élément introuvable.' } });
    const atPointUnknown = await sync.capture.replay({ ...op(newId(), newId()), source: 'point' });
    expect(atPointUnknown).toMatchObject({ ok: false, error: { code: 'NOT_FOUND', message: 'Élément introuvable.' } });
    expect(await sync.capture.replay(op(w.hidden.id, newId()))).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    expect(linksTo(w.app, w.hidden.id)).toBe(0);
    // Reçu d'un poste : jamais recontrôlé (un point ancien a pu l'accepter).
    const linkId = newId();
    const received = await sync.capture.replay({ ...op(w.hidden.id, linkId), source: 'received', scopes: [{ kind: 'project', projectId: w.ferme.id }] });
    expect(received).toMatchObject({ ok: true });
    expect(w.app.requireSession().db.get<{ to_id: string }>('SELECT to_id FROM links WHERE id = ?', linkId)).toEqual({ to_id: w.hidden.id });
  });

  it('appel interne du noyau inchangé : Ida, qui ne lit que les actions, accepte une proposition dont la source est une décision qu’elle ne lit pas ; le lien de provenance est posé', async () => {
    const w = await world();
    await w.as(w.owner.id);
    const dec = await w.app.call('items.create', { projectId: w.ferme.id, typeKey: 'decision', title: 'SECRET-DEC' });
    const ida = await w.app.call('access.createAccount', { name: 'Ida' });
    const role = await w.app.call('access.createRole', {
      name: 'Actions seulement',
      permissions: [
        { grant: READ, scope: { kind: 'type', typeKey: 'action' } },
        { grant: WRITE, scope: { kind: 'type', typeKey: 'action' } },
      ],
    });
    await w.app.call('access.assign', { accountId: ida.id, roleId: role.id, scope: inProject(w.ferme.id) });
    const made = await w.app.call('proposals.create', {
      projectId: w.ferme.id,
      sourceKind: 'manual',
      kind: 'create',
      targetTypeKey: 'action',
      payload: { title: 'Proposée depuis une décision', fields: {} },
    });
    // Source posée hors de l'API (proposition d'avant E2, ou reçue d'un point ancien : limite écrite de `proposals.ts`).
    w.app.requireSession().db.run('UPDATE proposals SET source_id = ? WHERE id = ?', dec.id, made.id);
    await w.as(ida.id);
    // Témoin : par l'API, Ida ne peut pas viser cette décision.
    await expect(w.app.call('items.get', { id: dec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const accepted = await w.app.call('proposals.accept', { id: made.id });
    expect(accepted.item).toMatchObject({ title: 'Proposée depuis une décision' });
    expect(w.app.requireSession().db.get<{ kind: string }>('SELECT kind FROM links WHERE from_id = ? AND to_id = ?', accepted.item.id, dec.id)).toEqual({ kind: 'produced_by' });
  });
});
