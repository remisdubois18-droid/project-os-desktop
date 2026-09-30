/**
 * EC-14 (lot R1 du chantier R) : une dépendance entre projets apparaît aussi dans l'historique du projet amont,
 * lue depuis l'événement unique du projet aval (`data.toProjectId`), sans second événement stocké.
 *
 * Lecture par le service (`HistoryService.list`) et par l'API (`history.list` avec `includeIncomingLinks`, contrat
 * ajouté par R, LIV-20260930-1845-R), droits d'un espace d'équipe compris.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let amont: string;
let aval: string;
let tiers: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  amont = (await app.call('projects.create', { name: 'Infrastructure', methodKey: 'builtin.simple' })).id;
  aval = (await app.call('projects.create', { name: 'Messagerie', methodKey: 'builtin.simple' })).id;
  tiers = (await app.call('projects.create', { name: 'Téléphonie', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const history = () => app.currentSession!.history;
const countEvents = () => app.currentSession!.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;

describe('trace d’une dépendance dans l’historique du projet amont (EC-14)', () => {
  it('création et suppression d’une dépendance entrante lues dans le projet amont, sans événement en double', async () => {
    const serveurs = await app.call('items.create', { projectId: amont, typeKey: 'action', title: 'Installer les serveurs' });
    const bascule = await app.call('items.create', { projectId: aval, typeKey: 'action', title: 'Basculer la messagerie' });
    const before = countEvents();
    const link = await app.call('links.create', { projectId: aval, fromId: bascule.id, toId: serveurs.id, kind: 'depends_on' });
    expect(countEvents()).toBe(before + 1); // un seul événement stocké, dans le projet aval

    // Sans le paramètre : comportement inchangé (F-9), rien dans le projet amont.
    expect(history().list({ projectId: amont }).filter((e) => e.entityKind === 'link')).toEqual([]);

    await app.call('links.delete', { id: link.id });
    const incoming = history().list({ projectId: amont, includeIncomingLinks: true }).filter((e) => e.entityKind === 'link');
    expect(incoming.map((e) => e.action)).toEqual(['deleted', 'created']); // du plus récent au plus ancien
    for (const e of incoming) {
      expect(e.projectId).toBe(aval); // l'événement reste celui du projet aval
      expect(e.data).toMatchObject({ fromId: bascule.id, toId: serveurs.id, kind: 'depends_on', toProjectId: amont });
    }
    // Les événements du projet amont lui-même sont toujours là, dans l'ordre global.
    const all = history().list({ projectId: amont, includeIncomingLinks: true });
    expect(all.some((e) => e.entityId === serveurs.id && e.action === 'created')).toBe(true);
    expect(all.map((e) => e.seq)).toEqual([...all.map((e) => e.seq)].sort((a, b) => b - a));
  });

  it('ne mêle ni les liens internes d’un autre projet, ni ceux qui visent un troisième projet', async () => {
    const a = await app.call('items.create', { projectId: amont, typeKey: 'action', title: 'A' });
    const b = await app.call('items.create', { projectId: aval, typeKey: 'action', title: 'B' });
    const c = await app.call('items.create', { projectId: aval, typeKey: 'action', title: 'C' });
    const t = await app.call('items.create', { projectId: tiers, typeKey: 'action', title: 'T' });
    await app.call('links.create', { projectId: aval, fromId: c.id, toId: b.id, kind: 'depends_on' }); // interne à l'aval
    await app.call('links.create', { projectId: aval, fromId: b.id, toId: t.id, kind: 'depends_on' }); // vers le tiers
    const own = await app.call('links.create', { projectId: amont, fromId: a.id, toId: t.id, kind: 'depends_on' }); // sortant de l'amont
    const incoming = await app.call('links.create', { projectId: aval, fromId: b.id, toId: a.id, kind: 'depends_on' });

    const links = history()
      .list({ projectId: amont, includeIncomingLinks: true })
      .filter((e) => e.entityKind === 'link');
    expect(links.map((e) => e.entityId).sort()).toEqual([own.id, incoming.id].sort());
    // Le projet tiers voit les deux liens qui le visent, et pas les autres.
    const tiersLinks = history()
      .list({ projectId: tiers, includeIncomingLinks: true })
      .filter((e) => e.entityKind === 'link');
    expect(tiersLinks).toHaveLength(2);
    expect(tiersLinks.every((e) => (e.data as { toProjectId?: string }).toProjectId === tiers)).toBe(true);
  });

  it('respecte limit, beforeSeq et entityId ; sans projectId le paramètre est sans effet', async () => {
    const a = await app.call('items.create', { projectId: amont, typeKey: 'action', title: 'A' });
    const b = await app.call('items.create', { projectId: aval, typeKey: 'action', title: 'B' });
    const link = await app.call('links.create', { projectId: aval, fromId: b.id, toId: a.id, kind: 'depends_on' });

    const [latest] = history().list({ projectId: amont, includeIncomingLinks: true, limit: 1 });
    expect(latest).toMatchObject({ entityId: link.id, action: 'created' });
    const older = history().list({ projectId: amont, includeIncomingLinks: true, beforeSeq: latest!.seq });
    expect(older.some((e) => e.entityKind === 'link')).toBe(false);
    expect(history().list({ projectId: amont, includeIncomingLinks: true, entityId: link.id })).toHaveLength(1);
    expect(history().list({ includeIncomingLinks: true })).toEqual(history().list({}));
  });

  it('par l’API ; en équipe, une dépendance venue d’un projet non lisible reste masquée', async () => {
    const a = await app.call('items.create', { projectId: amont, typeKey: 'action', title: 'Serveurs' });
    const b = await app.call('items.create', { projectId: aval, typeKey: 'action', title: 'Bascule confidentielle' });
    const link = await app.call('links.create', { projectId: aval, fromId: b.id, toId: a.id, kind: 'depends_on' });
    const viaApi = await app.call('history.list', { projectId: amont, includeIncomingLinks: true });
    expect(viaApi.filter((e) => e.entityKind === 'link').map((e) => e.entityId)).toEqual([link.id]);

    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const reader = await app.call('access.createAccount', { name: 'Lou' });
    const read: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }];
    const role = await app.call('access.createRole', { name: 'Lecture', permissions: read });
    await app.call('access.assign', { accountId: reader.id, roleId: role.id, scope: { kind: 'project', projectId: amont } });
    // Le propriétaire voit la dépendance entrante ; Lou (lecture du seul projet amont) ne la voit pas.
    expect((await app.call('history.list', { projectId: amont, includeIncomingLinks: true })).some((e) => e.entityId === link.id)).toBe(true);
    await app.call('access.selectAccount', { accountId: reader.id });
    const seen = await app.call('history.list', { projectId: amont, includeIncomingLinks: true });
    expect(seen.some((e) => e.entityKind === 'item' && e.entityId === a.id)).toBe(true);
    expect(seen.some((e) => e.entityKind === 'link')).toBe(false);
    void owner;
  });
});
