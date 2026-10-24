/**
 * Tranche SEC-2f (chantier SEC, UC-06/UC-36 imports) — décision SEC-9 du propriétaire (2026-10-24) : l'aperçu d'import
 * (`imports.preview`) AFFICHE le nom d'un projet que le compte voit dans sa liste des projets (`projects.list`), même
 * s'il ne peut pas l'ouvrir (`projects.get` refusé) ; le nom reste masqué « (projet non visible) » pour un projet que le
 * compte ne liste pas. Règle du module : `ImportService.listedProject` (même décision que `projects.list`, plus étroite
 * en cas de doute — jamais plus large).
 *
 * Chaque compte est confronté à la liste réelle (`projects.list` appelée par ce compte) : nom affiché ⇔ projet listé,
 * sauf écart prudent documenté (nom masqué d'un projet listé). Mode individuel, administrateur et lecteur de tout :
 * aperçu strictement inchangé (`toEqual`).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ImportPreview } from '../../src/core/contracts/api/imports';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const group = (g: string, nature: 'read' | 'write' = 'read'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });
const cap = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
const IMPORTS_ONLY = [group('imports'), group('imports', 'write')];
const UNREAD_PROJECT = '(projet non visible)';
const SECRET = 'SECRET-PNAME';

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return String((e as { code?: unknown }).code);
  }
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  const alpha = await app.call('projects.create', { name: `Alpha ${SECRET}`, methodKey: 'builtin.simple' });
  const action = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action SECRET-ACTION' });
  // Action supprimée : jamais une preuve de liste (objets vivants seulement).
  const gone = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action supprimée' });
  await app.call('items.delete', { id: gone.id, rev: gone.rev });
  const { meeting } = await app.call('meetings.schedule', { projectId: alpha.id, title: 'Copil invité', date: '2026-10-10' });
  const beta = await app.call('projects.create', { name: 'Beta témoin', methodKey: 'builtin.simple' });
  const betaAction = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action Beta' });
  const csv = join(env.root, 'import.csv');
  writeFileSync(csv, ['Référence;Titre', `${action.ref};Action réimportée`, 'ZZ-999;Inexistant'].join('\n'));
  const params = { target: { projectId: alpha.id }, sourcePath: csv, typeKey: 'action' };
  const individual: ImportPreview = await app.call('imports.preview', params);
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { app, alpha, action, gone, meetingId: meeting.id, beta, betaAction, params, individual, owner };
}

async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[], invitedTo: string | null = null) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  if (invitedTo) await app.call('meetings.addParticipant', { meetingId: invitedTo, accountId: acc.id });
  return acc;
}
const as = (app: BackendApp, accountId: string) => app.call('access.selectAccount', { accountId });

/** Vue du compte actif : Alpha figure-t-il dans sa liste des projets, lit-il sa fiche, et l'aperçu d'Alpha. */
async function look(app: BackendApp, alphaId: string, params: unknown) {
  let listed: boolean;
  try {
    listed = ((await app.call('projects.list', undefined)) as { id: string }[]).some((p) => p.id === alphaId);
  } catch (e) {
    expect((e as { code?: unknown }).code).toBe('FORBIDDEN');
    listed = false;
  }
  const opens = (await code(app.call('projects.get', { id: alphaId }))) === 'OK';
  const preview: ImportPreview = await app.call('imports.preview', params as never);
  return { listed, opens, preview };
}

describe('SEC-2f — nom d’un projet listé affiché dans l’aperçu d’import (décision SEC-9)', () => {
  it('compte qui liste sans lire la fiche (portée type, portée objet) → nom affiché ; projects.get toujours refusé', async () => {
    const s = await setup();
    const actions = { kind: 'type' as const, typeKey: 'action', projectId: s.alpha.id };
    const ivy = await member(s.app, s.owner.id, 'Ivy', [...IMPORTS_ONLY, { grant: READ, scope: actions }, { grant: WRITE, scope: actions }]);
    const kim = await member(s.app, s.owner.id, 'Kim', [...IMPORTS_ONLY, { grant: READ, scope: { kind: 'object', objectId: s.action.id } }]);
    for (const acc of [ivy, kim]) {
      await as(s.app, acc.id);
      const v = await look(s.app, s.alpha.id, s.params);
      expect({ listed: v.listed, opens: v.opens }).toEqual({ listed: true, opens: false });
      expect(v.preview.project).toEqual(s.individual.project);
      expect(v.preview.project.name).toBe(`Alpha ${SECRET}`);
      // La ligne est rapprochée de l'action lue (compte partiel, objets lus seulement).
      expect(v.preview.rows[0]!.match?.itemId).toBe(s.action.id);
    }
    // Ivy écrit les actions : l'empreinte de l'aperçu (nom réel compris) vaut à l'exécution.
    await as(s.app, ivy.id);
    const pv: ImportPreview = await s.app.call('imports.preview', s.params);
    await s.app.call('imports.execute', { ...s.params, fingerprint: pv.fingerprint });
    await as(s.app, s.owner.id);
    expect((await s.app.call('items.get', { id: s.action.id })).title).toBe('Action réimportée');
  }, 60_000);

  it('compte qui ne liste pas le projet → nom masqué (liste d’un autre projet, type sans objet vivant, objet supprimé, règle, lecture des objets sans la fiche, lecture étroite sans la liste)', async () => {
    const s = await setup();
    // Ole : lit les actions de Beta seulement (liste Beta, pas Alpha).
    const ole = await member(s.app, s.owner.id, 'Ole', [...IMPORTS_ONLY, { grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: s.beta.id } }]);
    // Ned : lit les décisions d'Alpha, qui n'en a aucune (projects.list exige un objet vivant lu).
    const ned = await member(s.app, s.owner.id, 'Ned', [...IMPORTS_ONLY, { grant: READ, scope: { kind: 'type', typeKey: 'decision', projectId: s.alpha.id } }]);
    // Dee : lit l'action SUPPRIMÉE d'Alpha seulement (objet supprimé : aucune preuve), et les actions de Beta.
    const dee = await member(s.app, s.owner.id, 'Dee', [
      ...IMPORTS_ONLY,
      { grant: READ, scope: { kind: 'object', objectId: s.gone.id } },
      { grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: s.beta.id } },
    ]);
    // Rob : lecture à règle de portée espace qui vise l'action d'Alpha, plus la liste des projets (capacité seule).
    const rob = await member(s.app, s.owner.id, 'Rob', [...IMPORTS_ONLY, cap('projects.list'), { grant: READ, scope: WS, rule: { op: 'eq', field: 'title', value: 'Action SECRET-ACTION' } }]);
    // Pia : lit tous les objets d'Alpha (capacité `items.get` de portée projet) sans « Lire un projet ».
    const pia = await member(s.app, s.owner.id, 'Pia', [...IMPORTS_ONLY, cap('projects.list'), cap('items.get', { kind: 'project', projectId: s.alpha.id })]);
    // Tia : lit (capacité `items.get`) et écrit les actions d'Alpha, sans « Lister les projets » : aucune liste.
    // Point ouvert P-2 (module `access`, hors zone) : SANS l'écriture, le refus de simulation de la ligne nomme Alpha
    // (`listsProject` ne demande pas « Lister les projets ») alors que `projects.list` lui est refusée et que
    // `project.name` est neutre ; l'écriture accordée ici isole la règle du module.
    const tiaActions = { kind: 'type' as const, typeKey: 'action', projectId: s.alpha.id };
    const tia = await member(s.app, s.owner.id, 'Tia', [...IMPORTS_ONLY, cap('items.get', tiaActions), { grant: WRITE, scope: tiaActions }]);
    const expected = { ole: [false, false], ned: [false, false], dee: [false, false], rob: [false, false], pia: [false, false], tia: [false, false] };
    const seen: Record<string, [boolean, boolean]> = {};
    for (const [n, acc] of Object.entries({ ole, ned, dee, rob, pia, tia })) {
      await as(s.app, acc.id);
      const v = await look(s.app, s.alpha.id, s.params);
      seen[n] = [v.listed, v.opens];
      expect(v.preview.project).toEqual({ ...s.individual.project, name: UNREAD_PROJECT });
      expect(JSON.stringify(v.preview)).not.toContain(SECRET);
    }
    expect(seen).toEqual(expected);
    // Témoin : Ole et Dee voient bien le nom de Beta, qu'ils listent sans en lire la fiche.
    const csvBeta = join(env.root, 'beta.csv');
    writeFileSync(csvBeta, ['Référence;Titre', `${s.betaAction.ref};Action Beta réimportée`].join('\n'));
    for (const acc of [ole, dee]) {
      await as(s.app, acc.id);
      expect((await s.app.call('imports.preview', { target: { projectId: s.beta.id }, sourcePath: csvBeta, typeKey: 'action' })).project.name).toBe('Beta témoin');
    }
  }, 60_000);

  it('invité de réunion seul → nom masqué, même s’il liste d’autres projets ; invité qui a aussi un vrai droit étroit → nom affiché', async () => {
    const s = await setup();
    const betaActions = { grant: READ, scope: { kind: 'type' as const, typeKey: 'action', projectId: s.beta.id } };
    // Gil : invité seul. Gus : invité, et liste des projets accordée par sa lecture des actions de Beta.
    const gil = await member(s.app, s.owner.id, 'Gil', IMPORTS_ONLY, s.meetingId);
    const gus = await member(s.app, s.owner.id, 'Gus', [...IMPORTS_ONLY, betaActions], s.meetingId);
    // Hal : invité, et lecteur des actions d'Alpha (vrai droit de portée type).
    const hal = await member(s.app, s.owner.id, 'Hal', [...IMPORTS_ONLY, { grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: s.alpha.id } }], s.meetingId);
    for (const acc of [gil, gus]) {
      await as(s.app, acc.id);
      // L'invitation ouvre bien la réunion (sinon l'essai ne prouverait rien).
      expect((await s.app.call('items.get', { id: s.meetingId })).id).toBe(s.meetingId);
      const v = await look(s.app, s.alpha.id, s.params);
      expect({ listed: v.listed, opens: v.opens }).toEqual({ listed: false, opens: false });
      expect(v.preview.project).toEqual({ ...s.individual.project, name: UNREAD_PROJECT });
      expect(JSON.stringify(v.preview)).not.toContain(SECRET);
    }
    await as(s.app, gus.id);
    expect(((await s.app.call('projects.list', undefined)) as { id: string }[]).map((p) => p.id)).toEqual([s.beta.id]);
    await as(s.app, hal.id);
    const v = await look(s.app, s.alpha.id, s.params);
    expect({ listed: v.listed, opens: v.opens }).toEqual({ listed: true, opens: false });
    expect(v.preview.project).toEqual(s.individual.project);
  }, 60_000);

  it('empreinte d’un compte qui ne liste pas le projet indépendante du nom réel ; témoin : compte qui liste → nom suivi', async () => {
    const s = await setup();
    const ole = await member(s.app, s.owner.id, 'Ole', [...IMPORTS_ONLY, { grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: s.beta.id } }]);
    const gil = await member(s.app, s.owner.id, 'Gil', IMPORTS_ONLY, s.meetingId);
    const ivy = await member(s.app, s.owner.id, 'Ivy', [...IMPORTS_ONLY, { grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: s.alpha.id } }]);
    const previews = async () => {
      const out: Record<string, ImportPreview> = {};
      for (const [n, id] of [['ole', ole.id], ['gil', gil.id], ['ivy', ivy.id], ['owner', s.owner.id]] as const) {
        await as(s.app, id);
        out[n] = await s.app.call('imports.preview', s.params);
      }
      return out;
    };
    const before = await previews();
    // Nom changé à révision égale (écriture directe : seule la donnée nommée varie).
    const db = s.app.requireSession().db;
    const rev = db.get<{ rev: number }>('SELECT rev FROM projects WHERE id = ?', s.alpha.id)!.rev;
    db.run('UPDATE projects SET name = ? WHERE id = ?', 'Alpha AUTRE-NOM', s.alpha.id);
    expect(db.get<{ rev: number }>('SELECT rev FROM projects WHERE id = ?', s.alpha.id)!.rev).toBe(rev);
    const after = await previews();
    for (const n of ['owner', 'ivy']) {
      expect(after[n]!.project.name).toBe('Alpha AUTRE-NOM');
      expect(after[n]!.fingerprint).not.toBe(before[n]!.fingerprint);
    }
    for (const n of ['ole', 'gil']) {
      expect(after[n]!.project.name).toBe(UNREAD_PROJECT);
      expect(after[n]).toEqual(before[n]);
    }
  }, 60_000);

  it('mode individuel, administrateur et lecteur de tout (invité compris) → aperçu strictement inchangé', async () => {
    const s = await setup();
    expect(s.individual.project.name).toBe(`Alpha ${SECRET}`);
    const lou = await member(s.app, s.owner.id, 'Lou', [...IMPORTS_ONLY, { grant: READ, scope: WS }, { grant: WRITE, scope: WS }], s.meetingId);
    await as(s.app, s.owner.id);
    await s.app.call('meetings.addParticipant', { meetingId: s.meetingId, accountId: s.owner.id });
    expect(await s.app.call('imports.preview', s.params)).toEqual(s.individual);
    await as(s.app, lou.id);
    expect(await s.app.call('imports.preview', s.params)).toEqual(s.individual);
    await as(s.app, s.owner.id);
    await s.app.call('access.disableTeam', { reason: 'Retour au mode individuel (essai SEC-2f)' });
    expect(await s.app.call('imports.preview', s.params)).toEqual(s.individual);
  }, 60_000);

  it('fiche lue sans « Lister les projets » → nom montré (règle SEC-2e inchangée : projects.get rend déjà le nom)', async () => {
    const s = await setup();
    const quinn = await member(s.app, s.owner.id, 'Quinn', [...IMPORTS_ONLY, cap('projects.get', { kind: 'project', projectId: s.alpha.id })]);
    await as(s.app, quinn.id);
    const v = await look(s.app, s.alpha.id, s.params);
    expect({ listed: v.listed, opens: v.opens }).toEqual({ listed: false, opens: true });
    expect((await s.app.call('projects.get', { id: s.alpha.id })).project.name).toBe(`Alpha ${SECRET}`);
    expect(v.preview.project).toEqual(s.individual.project);
  }, 60_000);

  it('écart prudent documenté : invité ET lecteur de la réunion par une permission d’objet → listé par projects.list, nom masqué (moins vu, jamais plus)', async () => {
    const s = await setup();
    const max = await member(s.app, s.owner.id, 'Max', [...IMPORTS_ONLY, { grant: READ, scope: { kind: 'object', objectId: s.meetingId } }], s.meetingId);
    await as(s.app, max.id);
    const v = await look(s.app, s.alpha.id, s.params);
    expect({ listed: v.listed, opens: v.opens }).toEqual({ listed: true, opens: false });
    expect(v.preview.project.name).toBe(UNREAD_PROJECT);
  }, 60_000);
});
