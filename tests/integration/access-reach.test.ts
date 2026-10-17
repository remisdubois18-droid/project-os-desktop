/**
 * Réception d'un projet par le poste (R-48, lot L3 ; arbitrage REP-20261008-1700-K-L3), sur les API réelles :
 * `reach` par projet dans l'aperçu `access.effective` / `access.myPermissions` (nom masqué hors liste du compte),
 * conséquence « partie en lecture seule », et permission dérivée « invité » accordée par le port `guestsOf`
 * simulé (le vrai port vient du module des réunions, lot L4) — lecture seule, portée « objet », jamais le projet.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const cap = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });

/** Invitations simulées : comptes invités par objet (le vrai port lit `meeting_participants`, en L4). */
const guests = new Map<string, string[]>();
const guestsStub: BackendModule = {
  id: 'meetings-guests-stub',
  migrations: [],
  meetingGuests: {
    guestsOf: (_session, objectId) => guests.get(objectId) ?? [],
    guestDocument: () => null,
  },
};

async function setup(withGuests = true) {
  guests.clear();
  env = testEnv();
  // Le bouchon en tête : `guestPort` d'access lit le premier module déclarant `meetingGuests` — depuis L4.3 le
  // vrai module des réunions en fournit un ; le bouchon doit donc le précéder pour rester celui lu ici.
  const app = env.makeApp(withGuests ? { modules: [guestsStub, ...BACKEND_MODULES] } : {});
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const status = await app.call('access.enableTeam', { confirm: true });
  return { app, dir, alpha, beta, owner: status.currentAccount! };
}

async function forbidden(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code).toBe('FORBIDDEN');
    return e as PosError;
  }
  throw new Error('Refus attendu');
}

describe('aperçu d’accès : réception par projet (reach)', () => {
  it('projet entier, partie, rien ; nom masqué hors de la liste du compte ; vide en mode individuel', async () => {
    const { app, alpha, beta, owner } = await setup(false);
    // Sans port (avant L4) : jamais « invité ».
    const view = await app.call('access.effective', { accountId: owner.id });
    expect(view.reach).toEqual([
      { projectId: alpha.id, projectName: 'Alpha', reach: 'entire' },
      { projectId: beta.id, projectName: 'Bêta', reach: 'entire' },
    ]);

    // Lecture limitée à un type du projet : « partie en lecture seule » ; l'autre projet : rien, et masqué → non listé.
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const role = await app.call('access.createRole', {
      name: 'Actions d’Alpha',
      permissions: [cap('items.list', { kind: 'type', typeKey: 'action', projectId: alpha.id }), cap('items.get', { kind: 'type', typeKey: 'action', projectId: alpha.id })],
    });
    await app.call('access.assign', { accountId: bob.id, roleId: role.id, scope: WS });
    // Une action existe dans Alpha : Bob la lit, Alpha figure dans sa liste et y est nommé (chantier
    // `acces-resume-projet` : un projet sans élément lisible n'est ni listé ni nommé, comme au point).
    await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action d’Alpha' });
    const bobView = await app.call('access.effective', { accountId: bob.id });
    expect(bobView.reach).toEqual([{ projectId: alpha.id, projectName: 'Alpha', reach: 'partial' }]);
    expect(bobView.consequences.join(' ')).toMatch(/1 projet reçu en partie, en lecture seule/);
    expect(JSON.stringify(bobView.reach)).not.toContain(beta.id);

    // Lecture du projet sous règle « @moi » : partie, mais projet hors de la liste → ligne masquée.
    const rue = await app.call('access.createAccount', { name: 'Rue' });
    const ruled = await app.call('access.createRole', {
      name: 'Projets à moi',
      permissions: [{ grant: { kind: 'capability', method: 'projects.get' }, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } }],
    });
    await app.call('access.assign', { accountId: rue.id, roleId: ruled.id, scope: WS });
    const rueView = await app.call('access.effective', { accountId: rue.id });
    expect(rueView.reach).toEqual([
      { projectId: null, projectName: '(projet non visible)', reach: 'partial' },
      { projectId: null, projectName: '(projet non visible)', reach: 'partial' },
    ]);
    expect(JSON.stringify(rueView.reach)).not.toContain(alpha.id);

    // Mode individuel (autre espace) : pas de réception par compte.
    const solo = env.makeApp();
    const dir2 = join(env.workspacesDir, 'solo');
    await solo.call('workspace.create', { directory: dir2, name: 'Solo' });
    await solo.call('projects.create', { name: 'Seul', methodKey: 'builtin.simple' });
    expect((await solo.call('access.myPermissions')).reach).toEqual([]);
  });

  it('invité : permission dérivée par le port simulé — lecture de l’objet seul, jamais le projet ; reach « invité »', async () => {
    const { app, beta, owner } = await setup();
    const meeting = await app.call('items.create', { projectId: beta.id, typeKey: 'reunion', title: 'Réunion', fields: { date_reunion: '2026-10-09' } });
    const other = await app.call('items.create', { projectId: beta.id, typeKey: 'reunion', title: 'Autre réunion', fields: { date_reunion: '2026-10-10' } });
    const eve = await app.call('access.createAccount', { name: 'Ève' });
    guests.set(meeting.id, [eve.id]);

    // Aperçu : Bêta reçu « en invité » — projet invisible, masqué ; Alpha non reçu et invisible → absent.
    const view = await app.call('access.effective', { accountId: eve.id });
    expect(view.reach).toEqual([{ projectId: null, projectName: '(projet non visible)', reach: 'guest' }]);
    expect(JSON.stringify(view.reach)).not.toContain(beta.id);
    expect(view.consequences.join(' ')).toMatch(/en invité/);

    // Décision dérivée : l'invitée lit l'objet de sa réunion ; ni autre objet, ni le projet, ni l'écriture.
    await app.call('access.selectAccount', { accountId: eve.id });
    const got = await app.call('items.get', { id: meeting.id });
    expect(got.id).toBe(meeting.id);
    await forbidden(app.call('items.get', { id: other.id }));
    const e = await forbidden(app.call('items.list', { projectId: beta.id }));
    expect(e.message).toContain('(projet non visible)');
    await forbidden(app.call('items.update', { id: meeting.id, rev: got.rev, title: 'Écriture refusée' }));
    // Invitation retirée : la lecture dérivée disparaît aussitôt.
    guests.delete(meeting.id);
    await forbidden(app.call('items.get', { id: meeting.id }));
    guests.set(meeting.id, [eve.id]);

    // Compte désactivé : aucune dérivation (le port ne devrait déjà plus le nommer — le contrôle reste prudent).
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('access.updateAccount', { id: eve.id, rev: eve.rev, active: false });
    guests.set(meeting.id, [eve.id]);
    const disabledView = await app.call('access.effective', { accountId: eve.id });
    expect(disabledView.reach).toEqual([]);
  });
});
