/**
 * D-585 (UC-39) : Jira Data Center, Azure DevOps en ligne, Asana et Todoist, lus par l'API réelle du backend contre un serveur
 * simulé local qui répond comme la documentation de chacun. Aucun compte réel. Pour chaque outil : adresse et jeton envoyés,
 * plusieurs pages, valeurs lues, application, relance sans doublon, jeton absent de toute sortie, jeton refusé.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { availableDescriptors } from '../../src/backend/modules/connectors/descriptor-source';
import { parseDescriptor } from '../../src/core/connectors/descriptor';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { sourceCreateRequest, type SourceCreateInput } from '../../src/renderer/features/connectors/sources/source-choice';
import { useGuardEnvironment } from './connectors-usage-guard-commun';

const TOKEN = 'jeton-outil-essai-4417';
const N = 230;
const ids = Array.from({ length: N }, (_, i) => i + 1);

interface Tool {
  descriptor: string;
  auth: 'bearer' | 'basic';
  path: string;
  params: Record<string, string>;
  pages: number;
  /** Colonnes reliées et valeurs attendues de la première tâche. */
  columns: Record<string, string>;
  expected: { title: string; echeance?: string };
  answer(q: URLSearchParams): unknown;
}

const slice = (start: number, size: number) => ids.slice(start, start + size);
const TOOLS: Tool[] = [
  {
    descriptor: 'jira-data-center-issues', auth: 'bearer', path: '/rest/api/2/search', params: { projet: 'ABC' }, pages: 5, columns: { title: 'Titre', 'field:echeance': 'Échéance' }, expected: { title: 'Ticket 1', echeance: '2026-12-20' },
    // L'administrateur a plafonné la page à 50 : le décalage suit le nombre de tickets reçus.
    answer: (q) => {
      expect(q.get('jql')).toBe('project = "ABC" ORDER BY created ASC');
      const start = Number(q.get('startAt') ?? 0);
      return { startAt: start, maxResults: 50, total: N, issues: slice(start, 50).map((id) => ({ id: String(id), key: `ABC-${id}`, fields: { summary: `Ticket ${id}`, status: { name: 'Ouvert' }, duedate: '2026-12-20' } })) };
    },
  },
  {
    descriptor: 'azure-devops-services-work-items', auth: 'basic', path: '/Intranet/_apis/wit/reporting/workitemrevisions', params: { project: 'Intranet' }, pages: 3, columns: { title: 'Titre' }, expected: { title: 'Élément 1' },
    // Le jeton de suite est rendu aussi sur la dernière page : la page vide qui suit est la fin.
    answer: (q) => {
      expect([q.get('api-version'), q.get('includeLatestOnly')]).toEqual(['7.1', 'true']);
      const start = Number(q.get('continuationToken') ?? 0);
      const got = slice(start, 200);
      return { values: got.map((id) => ({ id, rev: 1, fields: { 'System.Title': `Élément ${id}`, 'System.State': 'Active' } })), continuationToken: String(start + got.length), isLastBatch: start + got.length >= N };
    },
  },
  {
    descriptor: 'asana-project-tasks', auth: 'bearer', path: '/api/1.0/projects/1331/tasks', params: { projet: '1331' }, pages: 3, columns: { title: 'Titre', 'field:echeance': 'Échéance' }, expected: { title: 'Tâche 1', echeance: '2026-12-21' },
    answer: (q) => {
      expect(q.get('opt_fields')).toContain('due_on');
      const start = Number((q.get('offset') ?? 'suite0').slice(5));
      return { data: slice(start, 100).map((id) => ({ gid: `12${id}`, name: `Tâche ${id}`, completed: id % 2 === 0, due_on: '2026-12-21', assignee: null, memberships: [{ section: { name: 'En revue' } }], tags: [] })), next_page: start + 100 < N ? { offset: `suite${start + 100}`, path: '/x', uri: 'https://ailleurs.test/x' } : null };
    },
  },
  {
    descriptor: 'todoist-project-tasks', auth: 'bearer', path: '/api/v1/tasks', params: { projet: '6X7fqH39MwjmwV4q' }, pages: 2, columns: { title: 'Titre', 'field:echeance': 'Échéance' }, expected: { title: 'À faire 1', echeance: '2026-12-22' },
    answer: (q) => {
      expect(q.get('project_id')).toBe('6X7fqH39MwjmwV4q');
      const start = Number((q.get('cursor') ?? 'c0').slice(1));
      return { results: slice(start, 200).map((id) => ({ id: `T${id}`, content: `À faire ${id}`, priority: 4, labels: ['réseau'], due: { date: '2026-12-22T09:00:00', is_recurring: false }, deadline: null, is_deleted: false })), next_cursor: start + 200 < N ? `c${start + 200}` : null };
    },
  },
];

const g = useGuardEnvironment();
let server: Server;
let url = '';
let tool: Tool;
let log: { method: string; path: string; authorization: string }[] = [];
let failure: unknown = null;
const header = (t: Tool, token: string) => (t.auth === 'bearer' ? `Bearer ${token}` : `Basic ${Buffer.from(`pat:${token}`).toString('base64')}`);

beforeAll(async () => {
  server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    log.push({ method: req.method ?? '', path: u.pathname + u.search, authorization: req.headers.authorization ?? '' });
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.headers.authorization !== header(tool, TOKEN)) return send(401, { message: 'refusé' });
    if (u.pathname !== tool.path) return send(404, {});
    try {
      send(200, tool.answer(u.searchParams));
    } catch (e) {
      failure = e;
      send(500, {});
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => {
  server.closeAllConnections();
  server.close(() => resolve());
}));
beforeEach(() => {
  log = [];
  failure = null;
});

const create = async (secret: string) => {
  const c = await g.app.call('connectors.create', sourceCreateRequest({
    projectId: g.projectId, label: 'Outil', typeKey: 'action', kind: 'rest', url, auth: tool.auth, ...(tool.auth === 'basic' ? { username: 'pat' } : {}), allowInsecure: true,
    source: { descriptor: tool.descriptor, version: 1, params: tool.params }, fields: Object.entries(tool.columns).map(([target, column]) => ({ target, column })),
  } as SourceCreateInput));
  await g.app.call('connectors.setSecret', { id: c.id, secret });
  return c.id;
};

describe.each(TOOLS)('$descriptor', (t) => {
  beforeEach(() => {
    tool = t;
  });

  it('valide, fourni et offert par le catalogue', () => {
    const d = PROVIDED_DESCRIPTORS.find((x) => x.id === t.descriptor)!;
    expect(parseDescriptor(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(availableDescriptors(null).find((a) => a.descriptor.id === t.descriptor)).toMatchObject({ activatable: true });
  });

  it('lit toutes les pages, applique, ne crée pas de doublon, n’écrit rien dans l’outil', async () => {
    const id = await create(TOKEN);
    expect(await g.app.call('connectors.testRemote', { id })).toMatchObject({ ok: true });
    log = [];
    const a = await g.app.call('connectors.analyse', { id });
    expect(failure).toBeNull();
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ records: N });
    expect(log).toHaveLength(t.pages);
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    const items = await g.app.call('items.list', { projectId: g.projectId });
    expect(items).toHaveLength(N);
    const first = items.find((i) => i.title === t.expected.title)!;
    if (t.expected.echeance) expect(first.fields.echeance).toBe(t.expected.echeance);
    expect(await g.app.call('connectors.analyse', { id })).toMatchObject({ problems: [], nothingToDo: true });
    expect(log.every((l) => l.method === 'GET' && !l.path.includes(TOKEN))).toBe(true);
    expect(JSON.stringify([a, await g.app.call('connectors.get', { id })])).not.toContain(TOKEN);
  }, 60_000);

  it('jeton refusé : message clair, sans le jeton ; rien n’est créé', async () => {
    const id = await create('mauvais-jeton-FAUX');
    const out = await g.app.call('connectors.analyse', { id }).then((a) => JSON.stringify(a.problems), (e: Error) => e.message);
    expect(out).toContain('accès refusé par l’outil (401)');
    expect(out).not.toContain('mauvais-jeton-FAUX');
    expect(await g.app.call('items.list', { projectId: g.projectId })).toHaveLength(0);
  });
});
