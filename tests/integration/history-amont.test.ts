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
});

describe('lecture par index (D-665) et par plusieurs éléments (D-666)', () => {
  const plan = (sql: string, ...p: unknown[]) => app.currentSession!.db.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`, ...p).map((r) => r.detail).join(' ; ');

  it('les liens entrants et ceux du projet se rangent ensemble ; la borne porte sur l’ensemble, page après page', async () => {
    const serveurs = await app.call('items.create', { projectId: amont, typeKey: 'action', title: 'A0' });
    for (let n = 1; n <= 4; n++) {
      const b = await app.call('items.create', { projectId: aval, typeKey: 'action', title: `B${n}` });
      await app.call('links.create', { projectId: aval, fromId: b.id, toId: serveurs.id, kind: 'depends_on' });
      await app.call('items.create', { projectId: amont, typeKey: 'action', title: `A${n}` });
    }
    const db = app.currentSession!.db;
    // Ce que la lecture doit rendre, dit par une seule requête sans index particulier.
    const expected = db
      .all<{ seq: number }>(`SELECT seq FROM events WHERE project_id = ? OR (entity_kind = 'link' AND project_id <> ? AND data LIKE '%"toProjectId":"' || ? || '"%') ORDER BY seq DESC`, amont, amont, amont)
      .map((r) => Number(r.seq));
    const seqs = (p: object) => history().list({ projectId: amont, includeIncomingLinks: true, ...p }).map((e) => e.seq);
    expect(seqs({})).toEqual(expected);
    const pages: number[] = [];
    for (let before: number | undefined; ; before = pages.at(-1)) {
      const page = seqs({ limit: 3, beforeSeq: before });
      pages.push(...page);
      if (page.length < 3) break;
    }
    expect(pages).toEqual(expected);
    expect(seqs({ kinds: ['link'] })).toHaveLength(4);
  });

  it('plusieurs éléments en une lecture : les événements de chacun, et d’aucun autre', async () => {
    const [a, b, c] = await Promise.all(['A', 'B', 'C'].map((title) => app.call('items.create', { projectId: amont, typeKey: 'action', title })));
    await app.call('items.update', { id: a!.id, rev: a!.rev, title: 'A2' });
    const each = [a!, b!].flatMap((i) => history().list({ projectId: amont, entityId: i.id })).sort((x, y) => y.seq - x.seq);
    expect(each).toHaveLength(3);
    expect(await app.call('history.list', { projectId: amont, entityIds: [a!.id, b!.id] })).toEqual(each);
    expect(history().list({ entityIds: [c!.id] })).toHaveLength(1);
    await expect(app.call('history.list', { projectId: amont, entityIds: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('ni les liens entrants, ni le compte par statut, ni le dernier réglage du dossier ne parcourent toute la table', () => {
    expect(plan(`SELECT * FROM events WHERE entity_kind = 'link' AND json_extract(data, '$.toProjectId') = ? AND project_id <> ? ORDER BY seq DESC LIMIT 200`, 'a', 'a')).toContain('events_incoming_links');
    expect(plan('SELECT project_id, type_key, state, COUNT(*) AS n FROM items WHERE deleted_at IS NULL GROUP BY project_id, type_key, state')).toMatch(/items_states(?!.*TEMP B-TREE)/);
    expect(plan(`SELECT data FROM events WHERE project_id IS NULL AND action = 'documents.folder.changed' ORDER BY seq DESC LIMIT 1`)).toContain('events_project');
  });
});
