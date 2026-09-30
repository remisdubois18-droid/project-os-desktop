/**
 * Mission 3 de K, points 4 et suites de revue (LIV-20260929-1120-K) :
 * - point 4 (D3-3, EC-44) : décision des écritures de service installée par `access` : compte de l'opération, cible
 *   résolue par le noyau, décision à blanc ; mode individuel inchangé ;
 * - P31-5 : pendant un rejeu, la garde et le filtre décident pour le **compte auteur**, pas pour le compte du poste ;
 * - P36-1, P36-2 : propositions évaluées sur l'objet visé (création : objet à créer).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
const contexts = new Map<string, ModuleContext>();
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
const WRITE: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };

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

async function setup() {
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
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  return { app, alpha, beta, s: app.requireSession() };
}

async function team(app: BackendApp) {
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const make = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string }) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    return acc;
  };
  return { owner, make };
}

describe('point 4 : écritures de service décidées pour le compte de l’opération', () => {
  it('mode individuel : tout est permis ; équipe : projet, type, compte inconnu, décision à blanc', async () => {
    const { app, alpha, beta, s } = await setup();
    const op = (accountId: string | null, accountName = 'x') => ({ kind: 'import' as const, operationId: newId(), accountId, accountName });
    // Mode individuel : comportement inchangé.
    expect(s.runServiceOperation(op(null), () => s.items.create({ projectId: beta.id, typeKey: 'action', title: 'Individuel' })).title).toBe('Individuel');

    const { owner, make } = await team(app);
    const lou = await make('Lou', [READ, WRITE], { kind: 'project', projectId: alpha.id });
    const tia = await make('Tia', [READ, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey: 'action' } }], WS);
    await app.call('access.selectAccount', { accountId: owner.id });

    // Lou : écrit dans Alpha, pas dans Bêta (même si le compte actif du poste est le propriétaire).
    expect(s.runServiceOperation(op(lou.id, 'Lou'), () => s.items.create({ projectId: alpha.id, typeKey: 'action', title: 'Par import' })).title).toBe('Par import');
    const refused = (() => {
      try {
        s.runServiceOperation(op(lou.id, 'Lou'), () => s.items.create({ projectId: beta.id, typeKey: 'action', title: 'Refusée' }));
        return null;
      } catch (e) {
        return e as PosError;
      }
    })();
    expect(refused?.code).toBe('FORBIDDEN');
    expect(refused!.message).toMatch(/^Écriture refusée pendant l’import : le compte « Lou » n’a pas la permission « Créer un objet »/);
    expect(refused!.message).not.toContain('Bêta');
    expect((await app.call('items.list', { projectId: beta.id })).map((i) => i.title)).toEqual(['Individuel']);

    // Tia : écriture limitée au type « action » (cible résolue par le noyau : type et valeurs de l'objet à créer).
    expect(s.runServiceOperation(op(tia.id, 'Tia'), () => s.items.create({ projectId: beta.id, typeKey: 'action', title: 'Action de Tia' })).typeKey).toBe('action');
    expect(() => s.runServiceOperation(op(tia.id, 'Tia'), () => s.items.create({ projectId: beta.id, typeKey: 'decision', title: 'Décision de Tia' }))).toThrow(/Écriture refusée/);

    // Décision à blanc (analyse) : même réponse, rien n'est écrit.
    const dry = s.checkServiceWrite({ operation: op(lou.id, 'Lou'), action: 'create', method: 'items.create', target: { projectId: beta.id, typeKey: 'action', subject: { title: 'X', state: null, fields: {} } } });
    expect(dry).toMatchObject({ allowed: false });
    expect(s.checkServiceWrite({ operation: op(lou.id, 'Lou'), action: 'create', method: 'items.create', target: { projectId: alpha.id, typeKey: 'action' } })).toEqual({ allowed: true });
    // Compte inconnu de l'espace, ou aucun compte : refus prudent.
    expect(s.checkServiceWrite({ operation: op(null, 'Inconnu'), action: 'create', method: 'items.create', target: { projectId: alpha.id } })).toMatchObject({ allowed: false, message: expect.stringContaining('« Inconnu »') });
    expect(s.checkServiceWrite({ operation: op(newId(), 'Fantôme'), action: 'create', method: 'items.create', target: { projectId: alpha.id } })).toMatchObject({ allowed: false });
    // Compte désactivé.
    const row = (await app.call('access.accounts')).find((a) => a.id === lou.id)!;
    await app.call('access.updateAccount', { id: lou.id, rev: row.rev, active: false });
    expect(s.checkServiceWrite({ operation: op(lou.id, 'Lou'), action: 'create', method: 'items.create', target: { projectId: alpha.id, typeKey: 'action' } })).toMatchObject({ allowed: false });
  });
});

describe('P31-5 : rejeu décidé pour le compte auteur', () => {
  it('garde, trace du refus et filtre des résultats : compte auteur, pas le compte du poste', async () => {
    const { app, alpha, beta } = await setup();
    const { owner, make } = await team(app);
    const lou = await make('Lou', [READ, WRITE], { kind: 'project', projectId: alpha.id });
    const max = await make('Max', [READ], { kind: 'project', projectId: alpha.id });
    const sync = contexts.get('sync')!;

    // Poste : Max (lecture seule) ; le rejeu d'une création par Lou passe (droits de Lou).
    await app.call('access.selectAccount', { accountId: max.id });
    const id1 = newId();
    const ok = await sync.capture.replay({ id: newId(), method: 'items.create', params: { projectId: alpha.id, typeKey: 'action', title: 'Rejouée pour Lou' }, createdIds: [id1], accountId: lou.id, accountName: 'Lou' });
    expect(ok).toMatchObject({ ok: true });
    expect((await app.call('items.get', { id: id1 })).title).toBe('Rejouée pour Lou');

    // Poste : propriétaire (tous les droits) ; le rejeu par Max est refusé (droits de Max), trace au nom de Max.
    await app.call('access.selectAccount', { accountId: owner.id });
    const refused = await sync.capture.replay({ id: newId(), method: 'items.create', params: { projectId: alpha.id, typeKey: 'action', title: 'Refusée' }, createdIds: [newId()], accountId: max.id, accountName: 'Max' });
    expect(refused).toMatchObject({ ok: false, error: { code: 'FORBIDDEN', message: expect.stringContaining('le compte « Max »') } });
    const denials = (await app.call('history.list', { limit: 50 })).filter((e) => e.action === 'access.denied');
    expect(denials.at(0)).toMatchObject({ data: expect.objectContaining({ accountId: max.id }) });

    // Filtre des résultats : un rejeu de lecture pour Lou (Alpha seulement) rend la liste de Lou.
    const list = await sync.capture.replay({ id: newId(), method: 'projects.list', params: undefined, createdIds: [], accountId: lou.id, accountName: 'Lou' });
    expect(list).toMatchObject({ ok: true });
    expect((list as { data: { id: string }[] }).data.map((p) => p.id)).toEqual([alpha.id]);
    expect((await app.call('projects.list')).map((p) => p.id).sort()).toEqual([alpha.id, beta.id].sort());

    // Compte auteur inconnu de cet espace : refus prudent.
    const ghost = await sync.capture.replay({ id: newId(), method: 'items.create', params: { projectId: alpha.id, typeKey: 'action', title: 'Fantôme' }, createdIds: [newId()], accountId: newId(), accountName: 'Fantôme' });
    expect(ghost).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
  });
});

describe('P36-1, P36-2 : propositions évaluées sur l’objet visé', () => {
  it('création sur le type proposé ; modification sur l’objet courant ; acceptation par un valideur limité à un type', async () => {
    const { app, alpha } = await setup();
    const action = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Rédiger le cahier des charges' });
    const decision = await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Choisir le prestataire' });
    const { owner, make } = await team(app);
    const typeScope = { kind: 'type', typeKey: 'action' } as const;
    const pia = await make('Pia', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, { grant: { kind: 'capability', method: 'proposals.create' }, scope: typeScope }], WS);
    const val = await make('Val', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, { grant: { kind: 'capability', method: 'proposals.accept' }, scope: typeScope }, { grant: { kind: 'capability', method: 'proposals.reject' }, scope: typeScope }], WS);
    const src = { sourceKind: 'manual', sourceExcerpt: 'Essai' };

    await app.call('access.selectAccount', { accountId: pia.id });
    // P36-1 : modification évaluée sur l'objet visé (type « action ») : permise ; sur une décision : refusée.
    const onAction = await app.call('proposals.create', { projectId: alpha.id, ...src, kind: 'update', itemId: action.id, baseRev: action.rev, payload: { title: 'Rédiger et valider' } } as never);
    await expect(app.call('proposals.create', { projectId: alpha.id, ...src, kind: 'update', itemId: decision.id, baseRev: decision.rev, payload: { title: 'Autre' } } as never)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Création : évaluée sur l'objet à créer (type proposé).
    const create = await app.call('proposals.create', { projectId: alpha.id, ...src, targetTypeKey: 'action', payload: { title: 'Nouvelle action' } } as never);
    await expect(app.call('proposals.create', { projectId: alpha.id, ...src, targetTypeKey: 'decision', payload: { title: 'Nouvelle décision' } } as never)).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // Une proposition sur la décision, créée par le propriétaire.
    await app.call('access.selectAccount', { accountId: owner.id });
    const onDecision = await app.call('proposals.create', { projectId: alpha.id, ...src, kind: 'update', itemId: decision.id, baseRev: decision.rev, payload: { title: 'Choisir le prestataire retenu' } } as never);

    // P36-2 : Val accepte ou rejette sur le type « action » (objet visé ou objet à créer), pas sur une décision.
    await app.call('access.selectAccount', { accountId: val.id });
    await expect(app.call('proposals.accept', { id: onAction.id })).resolves.toMatchObject({ item: { title: 'Rédiger et valider' } });
    await expect(app.call('proposals.accept', { id: create.id })).resolves.toMatchObject({ item: { typeKey: 'action' } });
    await expect(app.call('proposals.accept', { id: onDecision.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('proposals.reject', { id: onDecision.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
