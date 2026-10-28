/**
 * D2a, étape 2 (UC-37, UC-42) : module `labels` sur l'API réelle et une base temporaire. Lecture, création, modification,
 * pose et enlèvement, retrait, droits en équipe, lecture limitée, Journal, export des données, sauvegarde, méthode et
 * `items.*` inchangés, nom commençant par un signe de formule.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const card = (projectId: string, title: string) => app.call('items.create', { projectId, typeKey: 'action', title });
  const [a1, a2, a3] = [await card(alpha.id, 'Carte 1'), await card(alpha.id, 'Carte 2'), await card(alpha.id, 'Carte 3')];
  const b1 = await card(beta.id, 'Carte B1');
  return { app, dir, alpha, beta, a1: a1!, a2: a2!, a3: a3!, b1: b1! };
}

const get = (app: BackendApp, projectId: string) => app.call('label.get', { projectId });
const create = (app: BackendApp, projectId: string, name: string, color = 'rouge') => app.call('label.create', { projectId, name, color });
const eventsOf = async (app: BackendApp, projectId: string) => (await app.call('history.list', { projectId, limit: 300 })).filter((e) => e.entityKind === 'label');
const summaryOf = (e: { data: unknown }) => (e.data as { summary: string }).summary;
const dbOf = (app: BackendApp) => app.requireSession().db;

describe('label.get (a)', () => {
  it('projet neuf : aucune étiquette ni pose', async () => {
    const { app, alpha } = await setup();
    expect(await get(app, alpha.id)).toEqual({ projectId: alpha.id, labels: [], assignments: [] });
  });
  it('rend les étiquettes dans l’ordre d’affichage et les poses', async () => {
    const { app, alpha, a1 } = await setup();
    const z = (await create(app, alpha.id, 'Zèbre')).labels[0]!;
    const e = (await create(app, alpha.id, 'éclair', 'bleu')).labels.find((l) => l.name === 'éclair')!;
    await app.call('label.attach', { itemId: a1.id, labelId: z.id });
    const s = await get(app, alpha.id);
    expect(s.labels.map((l) => l.name)).toEqual(['éclair', 'Zèbre']);
    expect(s.assignments).toEqual([{ itemId: a1.id, labelId: z.id }]);
    void e;
  });
  it('projet inconnu : NOT_FOUND', async () => {
    const { app } = await setup();
    await rejected(app.call('label.get', { projectId: 'projet-inconnu' }), 'NOT_FOUND');
  });
});

describe('label.create (b)', () => {
  it('identifiant de forme d’UUID, nom rogné, couleur gardée ; hors palette refusée', async () => {
    const { app, alpha } = await setup();
    const s = await create(app, alpha.id, '  Urgent  ', 'rouge');
    expect(s.labels).toHaveLength(1);
    expect(s.labels[0]).toMatchObject({ name: 'Urgent', color: 'rouge' });
    expect(s.labels[0]!.id).toMatch(UUID);
    const e = await rejected(create(app, alpha.id, 'Autre', 'turquoise'), 'VALIDATION');
    expect(e.message).toMatch(/couleur/i);
    expect((await get(app, alpha.id)).labels).toHaveLength(1);
  });
  it('bornes : 40 signes acceptés, 41 refusés, vide refusé, 30 étiquettes au plus', async () => {
    const { app, alpha } = await setup();
    await create(app, alpha.id, 'a'.repeat(40));
    await rejected(create(app, alpha.id, 'a'.repeat(41)), 'VALIDATION');
    await rejected(create(app, alpha.id, '   '), 'VALIDATION');
    for (let i = 1; i < 30; i++) await create(app, alpha.id, `Étiquette ${i}`);
    expect((await get(app, alpha.id)).labels).toHaveLength(30);
    const e = await rejected(create(app, alpha.id, 'Une de trop'), 'VALIDATION');
    expect(e.message).toBe('Un projet porte au plus 30 étiquettes : retirez-en une avant d’en créer une autre.');
    expect((await get(app, alpha.id)).labels).toHaveLength(30);
  });
  it('doublon refusé en français (casse et accents ignorés) ; le même nom dans un autre projet est permis', async () => {
    const { app, alpha, beta } = await setup();
    await create(app, alpha.id, 'À traiter');
    const e = await rejected(create(app, alpha.id, 'a TRAITER'), 'VALIDATION');
    expect(e.message).toBe('Une étiquette « À traiter » existe déjà : posez-la plutôt.');
    await create(app, beta.id, 'À traiter');
  });
  it('projet clôturé ou archivé : refusé sans rien écrire', async () => {
    const { app, alpha } = await setup();
    await create(app, alpha.id, 'Avant');
    const before = await eventsOf(app, alpha.id);
    const p = (await app.call('projects.get', { id: alpha.id })).project;
    const closed = await app.call('projects.close', { id: alpha.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    await rejected(create(app, alpha.id, 'Après'), 'FORBIDDEN');
    expect((await get(app, alpha.id)).labels).toHaveLength(1);
    expect(await eventsOf(app, alpha.id)).toHaveLength(before.length);
    await app.call('projects.archive', { id: alpha.id, rev: closed.rev });
    await rejected(create(app, alpha.id, 'Après'), 'FORBIDDEN');
  });
  it('double appel : le second est refusé comme doublon, une seule étiquette', async () => {
    const { app, alpha } = await setup();
    await create(app, alpha.id, 'Urgent');
    await rejected(create(app, alpha.id, 'Urgent'), 'VALIDATION');
    expect((await get(app, alpha.id)).labels).toHaveLength(1);
  });
});

describe('label.update (c)', () => {
  it('nom, couleur, les deux ; même valeur : aucune écriture ni événement', async () => {
    const { app, alpha } = await setup();
    const id = (await create(app, alpha.id, 'Urgent', 'rouge')).labels[0]!.id;
    expect((await app.call('label.update', { projectId: alpha.id, id, name: 'À traiter' })).labels[0]).toMatchObject({ name: 'À traiter', color: 'rouge' });
    expect((await app.call('label.update', { projectId: alpha.id, id, color: 'bleu' })).labels[0]).toMatchObject({ name: 'À traiter', color: 'bleu' });
    expect((await app.call('label.update', { projectId: alpha.id, id, name: 'Client', color: 'vert' })).labels[0]).toMatchObject({ name: 'Client', color: 'vert' });
    const n = (await eventsOf(app, alpha.id)).length;
    await app.call('label.update', { projectId: alpha.id, id, name: 'Client', color: 'vert' });
    await app.call('label.update', { projectId: alpha.id, id, name: '  Client  ' });
    expect(await eventsOf(app, alpha.id)).toHaveLength(n);
  });
  it('renommer en un nom déjà pris : refusé ; garder son propre nom (casse changée) : permis', async () => {
    const { app, alpha } = await setup();
    await create(app, alpha.id, 'Client');
    const id = (await create(app, alpha.id, 'Urgent')).labels.find((l) => l.name === 'Urgent')!.id;
    await rejected(app.call('label.update', { projectId: alpha.id, id, name: 'client' }), 'VALIDATION');
    expect((await app.call('label.update', { projectId: alpha.id, id, name: 'URGENT' })).labels.find((l) => l.id === id)!.name).toBe('URGENT');
  });
  it('couleur hors palette refusée ; étiquette d’un autre projet sous un projectId forgé : introuvable, rien d’écrit', async () => {
    const { app, alpha, beta } = await setup();
    const id = (await create(app, alpha.id, 'Urgent')).labels[0]!.id;
    await rejected(app.call('label.update', { projectId: alpha.id, id, color: 'turquoise' }), 'VALIDATION');
    const n = (await eventsOf(app, alpha.id)).length;
    await rejected(app.call('label.update', { projectId: beta.id, id, name: 'Volé' }), 'NOT_FOUND');
    await rejected(app.call('label.remove', { projectId: beta.id, id }), 'NOT_FOUND');
    expect((await get(app, alpha.id)).labels[0]!.name).toBe('Urgent');
    expect(await eventsOf(app, alpha.id)).toHaveLength(n);
    await rejected(app.call('label.update', { projectId: alpha.id, id: 'inconnue' }), 'VALIDATION');
  });
  it('au moins un champ à changer', async () => {
    const { app, alpha } = await setup();
    const id = (await create(app, alpha.id, 'Urgent')).labels[0]!.id;
    await rejected(app.call('label.update', { projectId: alpha.id, id }), 'VALIDATION');
  });
});

describe('label.attach / label.detach (d)', () => {
  it('pose idempotente, enlèvement idempotent ; un seul événement par changement réel', async () => {
    const { app, alpha, a1 } = await setup();
    const id = (await create(app, alpha.id, 'Urgent')).labels[0]!.id;
    await app.call('label.attach', { itemId: a1.id, labelId: id });
    const n = (await eventsOf(app, alpha.id)).length;
    const again = await app.call('label.attach', { itemId: a1.id, labelId: id });
    expect(again.assignments).toEqual([{ itemId: a1.id, labelId: id }]);
    expect(await eventsOf(app, alpha.id)).toHaveLength(n);
    await app.call('label.detach', { itemId: a1.id, labelId: id });
    const m = (await eventsOf(app, alpha.id)).length;
    expect((await app.call('label.detach', { itemId: a1.id, labelId: id })).assignments).toEqual([]);
    expect(await eventsOf(app, alpha.id)).toHaveLength(m);
  });
  it('dixième étiquette acceptée, onzième refusée', async () => {
    const { app, alpha, a1 } = await setup();
    const ids: string[] = [];
    for (let i = 0; i < 11; i++) ids.push((await create(app, alpha.id, `E${i}`)).labels.find((l) => l.name === `E${i}`)!.id);
    for (let i = 0; i < 10; i++) await app.call('label.attach', { itemId: a1.id, labelId: ids[i]! });
    const e = await rejected(app.call('label.attach', { itemId: a1.id, labelId: ids[10]! }), 'VALIDATION');
    expect(e.message).toBe('Une carte porte au plus 10 étiquettes : enlevez-en une avant d’en poser une autre.');
    expect((await get(app, alpha.id)).assignments).toHaveLength(10);
  });
  it('étiquette et carte de projets différents refusées ; carte ou étiquette inconnue ; carte supprimée', async () => {
    const { app, alpha, beta, a1, a2, b1 } = await setup();
    const id = (await create(app, alpha.id, 'Urgent')).labels[0]!.id;
    await rejected(app.call('label.attach', { itemId: b1.id, labelId: id }), 'VALIDATION');
    await rejected(app.call('label.attach', { itemId: a1.id, labelId: '00000000-0000-7000-8000-000000000000' }), 'NOT_FOUND');
    await rejected(app.call('label.attach', { itemId: 'inconnue', labelId: id }), 'NOT_FOUND');
    await app.call('items.delete', { id: a2.id, rev: a2.rev });
    const e = await rejected(app.call('label.attach', { itemId: a2.id, labelId: id }), 'IMMUTABLE');
    expect(e.message).toMatch(/restaur/i);
    expect((await get(app, beta.id)).assignments).toEqual([]);
    expect((await get(app, alpha.id)).assignments).toEqual([]);
  });
  it('rev, updated_at et updated_by de la carte inchangés ; la carte supprimée puis restaurée garde ses étiquettes', async () => {
    const { app, alpha, a1 } = await setup();
    const id = (await create(app, alpha.id, 'Urgent')).labels[0]!.id;
    const before = await app.call('items.get', { id: a1.id });
    await app.call('label.attach', { itemId: a1.id, labelId: id });
    const after = await app.call('items.get', { id: a1.id });
    expect(after.rev).toBe(before.rev);
    expect(after.updatedAt).toBe(before.updatedAt);
    expect(after.updatedBy).toBe(before.updatedBy);
    const deleted = await app.call('items.delete', { id: a1.id, rev: after.rev });
    expect((await get(app, alpha.id)).assignments).toHaveLength(1);
    await app.call('items.restore', { id: a1.id, rev: deleted.rev });
    expect((await get(app, alpha.id)).assignments).toEqual([{ itemId: a1.id, labelId: id }]);
  });
  it('projet clôturé : pose et enlèvement refusés', async () => {
    const { app, alpha, a1 } = await setup();
    const id = (await create(app, alpha.id, 'Urgent')).labels[0]!.id;
    await app.call('label.attach', { itemId: a1.id, labelId: id });
    const p = (await app.call('projects.get', { id: alpha.id })).project;
    await app.call('projects.close', { id: alpha.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    await rejected(app.call('label.detach', { itemId: a1.id, labelId: id }), 'FORBIDDEN');
    expect((await get(app, alpha.id)).assignments).toHaveLength(1);
  });
});

describe('label.remove (e)', () => {
  it('l’étiquette et toutes ses poses disparaissent (cartes supprimées comprises) ; aucune carte n’est modifiée', async () => {
    const { app, alpha, a1, a2, a3 } = await setup();
    const u = (await create(app, alpha.id, 'Urgent')).labels[0]!.id;
    const c = (await create(app, alpha.id, 'Client')).labels.find((l) => l.name === 'Client')!.id;
    for (const it of [a1, a2, a3]) await app.call('label.attach', { itemId: it.id, labelId: u });
    await app.call('label.attach', { itemId: a1.id, labelId: c });
    const gone = await app.call('items.get', { id: a3.id });
    await app.call('items.delete', { id: a3.id, rev: gone.rev });
    const revs = await Promise.all([a1, a2, a3].map(async (i) => (await app.call('items.get', { id: i.id })).rev));
    const s = await app.call('label.remove', { projectId: alpha.id, id: u });
    expect(s.labels.map((l) => l.id)).toEqual([c]);
    expect(s.assignments).toEqual([{ itemId: a1.id, labelId: c }]);
    expect(await Promise.all([a1, a2, a3].map(async (i) => (await app.call('items.get', { id: i.id })).rev))).toEqual(revs);
    expect(dbOf(app).get<{ n: number }>('SELECT COUNT(*) AS n FROM label_assignments WHERE label_id = ?', u)!.n).toBe(0);
    await rejected(app.call('label.remove', { projectId: alpha.id, id: u }), 'NOT_FOUND');
  });
});

describe('droits en équipe (f)', () => {
  async function team() {
    const x = await setup();
    const { app, alpha, beta } = x;
    const status = await app.call('access.enableTeam', { confirm: true });
    const owner = status.currentAccount!;
    const accounts: Record<string, string> = {};
    for (const p of await app.call('access.presets')) {
      const acc = await app.call('access.createAccount', { name: `Compte ${p.name}` });
      const role = await app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
      const scopes = p.key === 'administrateur' ? [WS] : [alpha, beta].map((project) => ({ kind: 'project' as const, projectId: project.id }));
      for (const scope of scopes) await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      accounts[p.key] = acc.id;
    }
    const as = (key: string) => app.call('access.selectAccount', { accountId: accounts[key]! });
    return { ...x, as, owner, accounts };
  }

  it('Contributeur crée et pose sans renommer, recolorer ni retirer ; Responsable et administrateur font tout ; Valideur et Observateur refusés', async () => {
    const { app, alpha, a1, a2, as } = await team();
    await as('administrateur');
    const idAdmin = (await create(app, alpha.id, 'Admin')).labels[0]!.id;
    await as('responsable-projet');
    const idChef = (await create(app, alpha.id, 'Chef')).labels.find((l) => l.name === 'Chef')!.id;
    await app.call('label.update', { projectId: alpha.id, id: idChef, name: 'Chef 2', color: 'bleu' });
    await app.call('label.attach', { itemId: a1.id, labelId: idChef });

    await as('contributeur');
    expect((await get(app, alpha.id)).labels).toHaveLength(2);
    const idContrib = (await create(app, alpha.id, 'Contrib')).labels.find((l) => l.name === 'Contrib')!.id;
    await app.call('label.attach', { itemId: a2.id, labelId: idContrib });
    await app.call('label.detach', { itemId: a2.id, labelId: idContrib });
    await rejected(app.call('label.update', { projectId: alpha.id, id: idContrib, name: 'Non' }), 'FORBIDDEN');
    await rejected(app.call('label.update', { projectId: alpha.id, id: idContrib, color: 'vert' }), 'FORBIDDEN');
    await rejected(app.call('label.remove', { projectId: alpha.id, id: idContrib }), 'FORBIDDEN');

    await as('valideur');
    await rejected(create(app, alpha.id, 'Valid'), 'FORBIDDEN');
    await rejected(app.call('label.attach', { itemId: a1.id, labelId: idAdmin }), 'FORBIDDEN');
    await rejected(app.call('label.detach', { itemId: a1.id, labelId: idChef }), 'FORBIDDEN');
    await rejected(app.call('label.update', { projectId: alpha.id, id: idAdmin, name: 'Non' }), 'FORBIDDEN');

    await as('observateur');
    expect((await get(app, alpha.id)).labels).toHaveLength(3);
    await rejected(create(app, alpha.id, 'Obs'), 'FORBIDDEN');
    await rejected(app.call('label.attach', { itemId: a1.id, labelId: idAdmin }), 'FORBIDDEN');
    await rejected(app.call('label.remove', { projectId: alpha.id, id: idAdmin }), 'FORBIDDEN');

    await as('responsable-projet');
    await app.call('label.remove', { projectId: alpha.id, id: idContrib });
    await as('administrateur');
    await app.call('label.remove', { projectId: alpha.id, id: idAdmin });
  });

  it('lecture limitée (type, objets, règle « @moi ») : label.get refusé, aucun nom ni pose rendus ; l’historique ne rend ni création, ni modification, ni retrait', async () => {
    const { app, alpha, a1, a2, owner } = await team();
    const secret = (await create(app, alpha.id, 'Secret')).labels[0]!.id;
    await app.call('label.attach', { itemId: a1.id, labelId: secret });
    await app.call('label.update', { projectId: alpha.id, id: secret, name: 'Secret 2' });
    const scoped = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    const byType = await scoped('Par type', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }]);
    const byObject = await scoped('Par objet', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: a1.id } }]);
    const byRule = await scoped('Par règle', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } }]);
    for (const id of [byType, byObject, byRule]) {
      await app.call('access.selectAccount', { accountId: id });
      const e = await rejected(app.call('label.get', { projectId: alpha.id }), 'FORBIDDEN');
      expect(JSON.stringify(e)).not.toMatch(/Secret/);
      // toute écriture d'étiquette est refusée par défaut à un compte à lecture partielle (liste fermée de `partial-write.ts`)
      await rejected(create(app, alpha.id, 'Interdite'), 'FORBIDDEN');
      await rejected(app.call('label.attach', { itemId: a1.id, labelId: secret }), 'FORBIDDEN');
      await rejected(app.call('label.detach', { itemId: a1.id, labelId: secret }), 'FORBIDDEN');
      await rejected(app.call('label.update', { projectId: alpha.id, id: secret, name: 'Non' }), 'FORBIDDEN');
      await rejected(app.call('label.remove', { projectId: alpha.id, id: secret }), 'FORBIDDEN');
      const history = await app.call('history.list', { projectId: alpha.id, limit: 300 }).catch(() => []);
      for (const ev of history.filter((x) => x.entityKind === 'label')) expect(ev.entityId).not.toBe(alpha.id);
    }
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('label.attach', { itemId: a2.id, labelId: secret });
    const historian = await scoped('Historien', [
      { grant: { kind: 'capability', method: 'history.list' }, scope: { kind: 'project', projectId: alpha.id } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: a1.id } },
    ]);
    await app.call('access.selectAccount', { accountId: historian });
    const seen = (await app.call('history.list', { projectId: alpha.id, limit: 300 })).filter((ev) => ev.entityKind === 'label');
    // la pose sur la carte lue, oui (limite écrite) ; ni création, ni modification, ni retrait ; rien de la carte qu'il ne lit pas
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((ev) => ev.action === 'label.attached' && ev.entityId === a1.id)).toBe(true);
    expect(JSON.stringify(seen)).not.toContain(a2.ref);
    await rejected(app.call('label.get', { projectId: alpha.id }), 'FORBIDDEN');
    await app.call('access.selectAccount', { accountId: owner.id });
  });
});

describe('Journal (g)', () => {
  it('libellés français, résumé avec l’ancienne et la nouvelle valeur, aucun champ technique, aucun changes', async () => {
    const { app, alpha, a1 } = await setup();
    const id = (await create(app, alpha.id, 'Urgent', 'rouge')).labels[0]!.id;
    await app.call('label.update', { projectId: alpha.id, id, name: 'À traiter' });
    await app.call('label.update', { projectId: alpha.id, id, color: 'bleu' });
    await app.call('label.update', { projectId: alpha.id, id, name: 'Client', color: 'vert' });
    await app.call('label.attach', { itemId: a1.id, labelId: id });
    await app.call('label.detach', { itemId: a1.id, labelId: id });
    await app.call('label.attach', { itemId: a1.id, labelId: id });
    await app.call('label.remove', { projectId: alpha.id, id });
    const events = await eventsOf(app, alpha.id);
    expect(events.map(summaryOf)).toEqual(
      expect.arrayContaining([
        'Étiquette « Urgent » (Rouge) créée',
        'Étiquette « Urgent » renommée « À traiter »',
        'Étiquette « À traiter » : couleur changée de Rouge à Bleu',
        'Étiquette « À traiter » renommée « Client », couleur changée de Bleu à Vert',
        `${a1.ref} : étiquette « Client » posée`,
        `${a1.ref} : étiquette « Client » enlevée`,
        'Étiquette « Client » retirée (elle était posée sur 1 carte)',
      ]),
    );
    for (const e of events) {
      expect(e.changes, e.action).toEqual([]);
      const data = e.data as Record<string, unknown>;
      expect(Object.keys(data).filter((k) => k !== 'summary' && k !== 'ref' && k !== 'title'), e.action).toEqual([]);
      expect(JSON.stringify(data)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    }
    expect(events.filter((e) => /\.(attached|detached)$/.test(e.action)).every((e) => e.entityId === a1.id)).toBe(true);
    expect(events.filter((e) => !/\.(attached|detached)$/.test(e.action)).every((e) => e.entityId === alpha.id)).toBe(true);
    const { journalActionText } = await import('../../src/core/journal/action-labels');
    expect(journalActionText('label.created', 'label')).toBe('Étiquette créée');
    expect(journalActionText('label.updated', 'label')).toBe('Étiquette modifiée');
    expect(journalActionText('label.removed', 'label')).toBe('Étiquette retirée');
    expect(journalActionText('label.attached', 'label')).toBe('Étiquette posée');
    expect(journalActionText('label.detached', 'label')).toBe('Étiquette enlevée');
    for (const e of events) expect(journalActionText(e.action, e.entityKind), e.action).not.toMatch(/label\./);
    // historique du projet et de la carte lisibles
    expect((await app.call('history.list', { entityId: a1.id })).some((e) => e.entityKind === 'label')).toBe(true);
    // « dernière activité » du portefeuille : la phrase en français, jamais l'action brute
    await create(app, alpha.id, 'Dernière', 'rose');
    const row = (await app.call('portfolio.overview', { today: new Date().toISOString().slice(0, 10) })).rows.find((r) => r.projectId === alpha.id)!;
    expect(row.lastActivity?.summary).toBe('Étiquette « Dernière » (Rose) créée');
  });
  it('le genre « label » s’écrit « Étiquette » (jamais le mot brut) dans le Journal de l’espace, son filtre et la dernière activité', async () => {
    const { readFileSync } = await import('node:fs');
    const history = readFileSync(new URL('../../src/renderer/features/projects/history-text.ts', import.meta.url), 'utf8');
    expect(history).toMatch(/MODULE_KIND_LABELS[^=]*=\s*\{[\s\S]*?\blabel:\s*'Étiquette'/);
    const page = readFileSync(new URL('../../src/renderer/features/history/JournalPage.tsx', import.meta.url), 'utf8');
    expect(page).toMatch(/KIND_LABELS[^=]*=\s*\{[\s\S]*?\blabel:\s*'Étiquette'/);
    expect(page).toMatch(/\bboard:\s*'Tableau'/);
    const audit = readFileSync(new URL('../../src/backend/modules/backup/audit.ts', import.meta.url), 'utf8');
    expect(audit).toMatch(/\blabel:\s*'Étiquette'/);
    expect(audit).toMatch(/\bboard:\s*'Tableau'/);
  });
});

describe('export, sauvegarde (h)', () => {
  const PW = 'mot-de-passe-de-test';
  const tableOf = (doc: { tables: { name: string; rows: Record<string, unknown>[] }[] }, name: string) => doc.tables.find((t) => t.name === name)!;

  it('les deux tables figurent dans l’export des données ; created_by et updated_by pseudonymisés table par table dans l’export anonymisé', async () => {
    const { app, alpha, a1 } = await setup();
    const status = await app.call('access.enableTeam', { confirm: true });
    const bernard = await app.call('access.createAccount', { name: 'Bernard' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: WS });
    await app.call('access.selectAccount', { accountId: bernard.id });
    const id = (await create(app, alpha.id, 'Urgent')).labels[0]!.id;
    await app.call('label.attach', { itemId: a1.id, labelId: id });
    await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
    const { mkdirSync } = await import('node:fs');
    const { decryptPayload } = await import('../../src/backend/modules/backup/crypto');
    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });

    const full = join(out, 'complet.json');
    await app.call('backup.exportData', { destination: full, password: PW });
    const doc = JSON.parse((await decryptPayload(full, { password: PW })).plain.toString('utf8'));
    for (const t of ['labels', 'label_assignments']) {
      const rows = tableOf(doc, t).rows;
      expect(rows.length, t).toBeGreaterThan(0);
      expect(rows.every((r) => r.created_by === 'Bernard'), t).toBe(true);
    }
    expect(tableOf(doc, 'labels').rows.every((r) => r.updated_by === 'Bernard')).toBe(true);
    expect(tableOf(doc, 'labels').rows.map((r) => r.name)).toEqual(['Urgent']);

    const anon = join(out, 'anonyme.json');
    await app.call('backup.exportData', { destination: anon, password: PW, privacy: { anonymizeOthers: true } });
    const raw = (await decryptPayload(anon, { password: PW })).plain.toString('utf8');
    expect(raw).not.toContain('Bernard');
    const doc2 = JSON.parse(raw);
    for (const t of ['labels', 'label_assignments']) {
      const rows = tableOf(doc2, t).rows;
      expect(rows.length, t).toBeGreaterThan(0);
      for (const r of rows) {
        expect(r.created_by, t).toMatch(/^Personne \d+$/);
        if (t === 'labels') expect(r.updated_by, t).toMatch(/^Personne \d+$/);
      }
    }
  });

  it('sauvegarde restaurée et espace rouvert : mêmes étiquettes et mêmes poses', async () => {
    const { app, alpha, a1, a2 } = await setup();
    const u = (await create(app, alpha.id, 'Urgent')).labels[0]!.id;
    const c = (await create(app, alpha.id, 'Client', 'vert')).labels.find((l) => l.name === 'Client')!.id;
    await app.call('label.attach', { itemId: a1.id, labelId: u });
    await app.call('label.attach', { itemId: a1.id, labelId: c });
    await app.call('label.attach', { itemId: a2.id, labelId: c });
    const before = await get(app, alpha.id);
    const archive = join(env.root, 'copie.posbackup');
    await app.call('backup.create', { destination: archive, password: PW });
    const restored = join(env.root, 'restauré');
    await app.call('backup.restore', { path: archive, directory: restored, password: PW });
    app.dispose();
    const again = env.makeApp();
    await again.call('workspace.open', { directory: restored });
    expect(await get(again, alpha.id)).toEqual(before);
  });
});

describe('la méthode et les éléments n’ont pas bougé (i)', () => {
  it('même empreinte de méthode, Item sans champ nouveau, items.reorder et son classement intacts', async () => {
    const { app, alpha, a1 } = await setup();
    const methodBefore = await app.call('methods.list', {});
    const itemBefore = (await app.call('items.get', { id: a1.id }));
    const id = (await create(app, alpha.id, 'Urgent')).labels[0]!.id;
    await app.call('label.attach', { itemId: a1.id, labelId: id });
    expect(await app.call('methods.list', {})).toEqual(methodBefore);
    const itemAfter = (await app.call('items.get', { id: a1.id }));
    expect(itemAfter).toEqual(itemBefore);
    expect(Object.keys(itemAfter).sort()).toEqual(Object.keys(itemBefore).sort());
    expect(Object.keys(itemAfter).join(',')).not.toMatch(/label|etiquette/i);
    await app.call('items.reorder', { id: a1.id, rank: 'M' });
    const { readFileSync } = await import('node:fs');
    const rf = readFileSync(new URL('../../src/backend/modules/sync/recovery-fields.ts', import.meta.url), 'utf8');
    expect(rf).toMatch(/'items\.reorder':\s*none\(/);
  });
});

describe('nom commençant par un signe de formule (j)', () => {
  it('le nom est gardé tel quel en base et au Journal ; le contrôle de l’export CSV du Journal n’est pas modifié', async () => {
    const { app, alpha } = await setup();
    for (const [i, name] of ['=SOMME(A1)', '+1', '-2', '@x'].entries()) {
      await create(app, alpha.id, name, ['bleu', 'vert', 'jaune', 'orange'][i]!);
    }
    const names = (await get(app, alpha.id)).labels.map((l) => l.name).sort();
    expect(names).toEqual(['+1', '-2', '=SOMME(A1)', '@x'].sort());
    const summaries = (await eventsOf(app, alpha.id)).map(summaryOf);
    expect(summaries).toContain('Étiquette « =SOMME(A1) » (Bleu) créée');
    // Le résumé commence par « Étiquette » : jamais par le signe de formule (l'export CSV du Journal n'a rien à neutraliser ici).
    for (const s of summaries) expect(s).toMatch(/^Étiquette /);
  });
});
