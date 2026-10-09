/**
 * Lot L3.3 — rejeu reçu « le point fait foi » (arbitrage REP-20261009-0940 §1-3) : sur le poste qui reçoit une
 * opération tirée (déjà décidée par le point), `check()` court-circuite décision, délégation et résolution
 * d'existence quand la **portée transmise par l'opération** (`ReplayRequest.scopes`, champ `scopes` de
 * `pulledOperationV2Schema`, propagée au contexte de rejeu) couvre la cible — jamais déduite du nom de méthode.
 * Cas cible : `access.assign` faite par un administrateur de projet sur un projet que le poste ne détient pas
 * (tables `access_*` de portée espace : l'opération arrive avec la portée « espace ») ; les mêmes paramètres en
 * rejeu local, au point, ou sans portée couvrante gardent tous leurs contrôles.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import type { AccessPermission, AssignmentScope } from '../../src/core/contracts/api/access';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
const contexts = new Map<string, ModuleContext>();
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const ALL: AccessPermission = { grant: { kind: 'all' }, scope: WS };

function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            contexts.set(m.id, ctx);
            return m.createHandlers!(ctx);
          },
        }
      : m,
  );
}

/** Espace d'équipe : propriétaire ; Lou administrateur du projet Alpha seulement ; Max en lecture seule sur Alpha. */
async function world() {
  env = testEnv();
  contexts.clear();
  const app = env.makeApp({
    settingsDir: join(env.root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Camille',
    modules: withContexts(),
  });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await app.call('access.createAccount', { name: 'Lou' });
  const admin = await app.call('access.createRole', { name: 'Admin Alpha', permissions: [ALL] });
  await app.call('access.assign', { accountId: lou.id, roleId: admin.id, scope: { kind: 'project', projectId: alpha.id } });
  const max = await app.call('access.createAccount', { name: 'Max' });
  const reader = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }] });
  await app.call('access.assign', { accountId: max.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha.id } });
  // Le poste garde le propriétaire comme compte actif : le rejeu décide pour l'auteur (Lou), pas pour lui.
  await app.call('access.selectAccount', { accountId: owner.id });
  return { app, alpha, owner, lou, max, reader, s: app.requireSession(), sync: contexts.get('sync')! };
}

const assignParams = (accountId: string, roleId: string, scope: AssignmentScope) => ({ accountId, roleId, scope });
const denials = (app: BackendApp) => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;

describe('L3.3 : rejeu reçu « le point fait foi »', () => {
  it('access.assign reçue d’un administrateur de projet, sur un projet absent du poste : appliquée', async () => {
    const { app, lou, max, reader, s, sync } = await world();
    const phantom = newId(); // le projet cible n'est pas dans la copie détenue par ce poste.
    const asgId = newId();
    const deniedBefore = denials(app);

    // Portée transmise par l'opération tirée : espace (les tables access_* sont déclarées de portée espace).
    const res = await sync.capture.replay({
      id: newId(),
      method: 'access.assign',
      params: assignParams(max.id, reader.id, { kind: 'project', projectId: phantom }),
      createdIds: [asgId],
      accountId: lou.id,
      accountName: 'Lou',
      at: '2026-10-09T10:00:00Z',
      source: 'received',
      scopes: [{ kind: 'workspace' }],
    });
    expect(res).toMatchObject({ ok: true });

    // Attribution appliquée avec l'identifiant imposé, portée projet « fantôme » (décidée au point).
    const row = s.db.get<{ id: string; account_id: string; role_id: string; scope_kind: string; project_id: string }>(
      'SELECT id, account_id, role_id, scope_kind, project_id FROM access_assignments WHERE id = ?',
      asgId,
    );
    expect(row).toEqual({ id: asgId, account_id: max.id, role_id: reader.id, scope_kind: 'project', project_id: phantom });
    // L'attribution est visible dans la liste lue par le compte actif du poste (propriétaire).
    const listed = (await app.call('access.assignments')).find((a: { id: string }) => a.id === asgId);
    expect(listed).toMatchObject({ accountId: max.id, roleId: reader.id, scope: { kind: 'project', projectId: phantom } });
    // Aucun refus supplémentaire au journal : décision, délégation et existence n'ont pas été refaites.
    expect(denials(app)).toBe(deniedBefore);
  });

  it('même opération en rejeu local (source absente) : contrôles maintenus — FORBIDDEN tracé', async () => {
    const { app, lou, max, reader, sync } = await world();
    const phantom = newId();
    const deniedBefore = denials(app);
    const res = await sync.capture.replay({
      id: newId(),
      method: 'access.assign',
      params: assignParams(max.id, reader.id, { kind: 'project', projectId: phantom }),
      createdIds: [newId()],
      accountId: lou.id,
      accountName: 'Lou',
      scopes: [{ kind: 'workspace' }],
    });
    // Sans source « received », la portée ne dispense de rien : refus tracé au nom de l'auteur.
    expect(res).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(denials(app)).toBe(deniedBefore + 1);
    const refusal = app
      .requireSession()
      .db.get<{ actor_name: string }>(`SELECT actor_name FROM events WHERE action = 'access.denied' ORDER BY seq DESC LIMIT 1`)!;
    expect(refusal.actor_name).toBe('Lou');
  });

  it('rejeu reçu sans portée couvrante : contrôles maintenus — jamais déduit du nom de la méthode', async () => {
    const { app, alpha, lou, max, reader, sync } = await world();
    const phantom = newId();
    const base = { method: 'access.assign', params: assignParams(max.id, reader.id, { kind: 'project', projectId: phantom }), createdIds: [newId()], accountId: lou.id, accountName: 'Lou' };
    const deniedBefore = denials(app);

    // Portée projet d'un autre projet : la cible (espace, projet « fantôme » non résolu) n'est pas couverte.
    const wrongProject = await sync.capture.replay({ id: newId(), ...base, source: 'received', scopes: [{ kind: 'project', projectId: alpha.id }] });
    expect(wrongProject).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    // Portée transmise mais vide (« origine seule » au point) : aucune couverture.
    const empty = await sync.capture.replay({ id: newId(), ...base, source: 'received', scopes: [] });
    expect(empty).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    // Portée non transmise du tout : contrôles intacts.
    const absent = await sync.capture.replay({ id: newId(), ...base, source: 'received' });
    expect(absent).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    // Rejeu AU POINT (source 'point') avec portée espace : les contrôles de l'origine sont refaits — refus.
    const atPoint = await sync.capture.replay({ id: newId(), ...base, source: 'point', scopes: [{ kind: 'workspace' }] });
    expect(atPoint).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    // Quatre refus identiques (même compte, méthode, cible) : le journal les regroupe en une trace répétée.
    expect(denials(app)).toBe(deniedBefore + 1);

    // La forme du fil est exigée : une portée malformée refuse le rejeu avant tout contrôle.
    const malformed = await sync.capture.replay({ id: newId(), ...base, source: 'received', scopes: 'workspace' as never });
    expect(malformed).toMatchObject({ ok: false, error: { code: 'VALIDATION', message: expect.stringContaining('Portée du rejeu invalide') } });
    expect(denials(app)).toBe(deniedBefore + 1);
  });

  it('portée « projet » couvrant la cible : écriture d’un compte sans droit local — appliquée ; en local : refusée', async () => {
    const { app, alpha, max, s, sync } = await world();
    const itemId = newId();
    const params = { projectId: alpha.id, typeKey: 'action', title: 'Décidée au point' };

    // Max n'a que la lecture sur Alpha : localement, items.create y est refusé (témoin du contrôle).
    const local = await sync.capture.replay({ id: newId(), method: 'items.create', params, createdIds: [newId()], accountId: max.id, accountName: 'Max', scopes: [{ kind: 'project', projectId: alpha.id }] });
    expect(local).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });

    // Reçue du point avec la portée du projet visé : le point l'a décidée — appliquée malgré l'absence de droit local.
    const received = await sync.capture.replay({ id: newId(), method: 'items.create', params, createdIds: [itemId], accountId: max.id, accountName: 'Max', source: 'received', scopes: [{ kind: 'project', projectId: alpha.id }] });
    expect(received).toMatchObject({ ok: true });
    expect(s.db.get<{ title: string }>('SELECT title FROM items WHERE id = ?', itemId)).toEqual({ title: 'Décidée au point' });
    expect(await app.call('items.get', { id: itemId })).toMatchObject({ title: 'Décidée au point' });
  });

  it('décision, délégation et existence couvertes ensemble : createRole reçue d’un admin de projet appliquée', async () => {
    const { lou, owner, s, sync } = await world();
    const phantom = newId();
    const permissions = [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: phantom } }];
    const roleId = newId();
    const params = { name: 'Rôle venu du point', permissions };

    // Même opération en rejeu local : la décision refuse d'abord (Lou n'administre que le projet Alpha).
    const local = await sync.capture.replay({ id: newId(), method: 'access.createRole', params, createdIds: [roleId], accountId: lou.id, accountName: 'Lou' });
    expect(local).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(s.db.get('SELECT 1 AS x FROM access_roles WHERE id = ?', roleId)).toBeUndefined();
    // Par l'administrateur de l'espace, la décision passe : c'est le contrôle d'existence qui refuse alors
    // (« Projet introuvable ») — il reste en place hors rejeu reçu couvrant.
    const byOwner = await sync.capture.replay({ id: newId(), method: 'access.createRole', params, createdIds: [roleId], accountId: owner.id, accountName: 'Camille' });
    expect(byOwner).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
    expect(s.db.get('SELECT 1 AS x FROM access_roles WHERE id = ?', roleId)).toBeUndefined();

    // Reçue du point avec la portée espace : ni la décision (droit espace de Lou), ni la délégation (permission
    // que Lou ne détient pas), ni l'existence du projet cité (absent du poste) ne sont refaites.
    const received = await sync.capture.replay({ id: newId(), method: 'access.createRole', params, createdIds: [roleId], accountId: lou.id, accountName: 'Lou', source: 'received', scopes: [{ kind: 'workspace' }] });
    expect(received).toMatchObject({ ok: true });
    const row = s.db.get<{ id: string; name: string; permissions: string }>('SELECT id, name, permissions FROM access_roles WHERE id = ?', roleId)!;
    expect(row.name).toBe('Rôle venu du point');
    expect(JSON.parse(row.permissions)).toEqual(permissions);
  });
});
