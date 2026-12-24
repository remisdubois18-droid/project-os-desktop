/**
 * Outils simulés **en écriture** (D-589) : un serveur local (127.0.0.1) par outil, avec la liste que lit la source, un
 * enregistrement seul, sa modification et une création, dans la forme que décrit la documentation citée en tête de chaque
 * adaptateur (`src/core/connectors/writeback/`). Aucun service réel. Les pannes se posent par `sim.next` (une fois) et `sim.ignore`.
 */
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';

export type RenvoiTool = 'jira' | 'gitlab' | 'openproject' | 'redmine' | 'github' | 'trello' | 'azure';

export interface SimRecord {
  id: string;
  title: string;
  status: string;
  due: string | null;
  start: string | null;
  labels: string[];
  desc: string;
  logins: string[];
  rev: number;
}
export interface SimWrite {
  method: string;
  path: string;
  body: unknown;
  type: string;
}
/** Panne de la prochaine écriture : `cut` (enregistrée, puis connexion coupée), `cut-before` (coupée sans rien garder), statut, ou `race` (changée par un autre juste avant). */
export type SimFault = 'cut' | 'cut-before' | 'race' | number;

export interface SimulatedRenvoi {
  tool: RenvoiTool;
  url: string;
  records: SimRecord[];
  /** Statuts de l'outil : texte lu et identifiant. */
  statuses: { id: string; name: string }[];
  /** Statuts atteignables (transitions Jira, `allowed_statuses` Redmine). */
  reachable: Set<string>;
  log: { method: string; path: string; auth: string }[];
  writes: SimWrite[];
  next: SimFault | null;
  /** Champs ignorés sans erreur (droit manquant). */
  ignore: Set<keyof SimRecord>;
  /** Échec de toute lecture d'un enregistrement seul. */
  readStatus: number | null;
  reset(): void;
  close(): Promise<void>;
}

export const RENVOI_TOKEN = 'jeton-de-renvoi-SIMULE-0123456789';
export const RENVOI_KEY = 'cle-de-renvoi-SIMULEE-0123456789';
const BOARD = 'TABLEAU1';
const STATUSES: Record<RenvoiTool, [string, string][]> = {
  jira: [['11', 'À étudier'], ['12', 'Livré']],
  gitlab: [['opened', 'opened'], ['closed', 'closed']],
  openproject: [['1', 'Nouveau'], ['2', 'Clos']],
  redmine: [['1', 'Nouveau'], ['5', 'Fermé']],
  github: [['open', 'open'], ['closed', 'closed']],
  trello: [['5f0000000000000000000001', 'À faire'], ['5f0000000000000000000002', 'Fait']],
  azure: [['Nouveau', 'Nouveau'], ['Fermé', 'Fermé']],
};
export const renvoiRecord = (id: string, title: string, over: Partial<SimRecord> = {}): SimRecord => ({ id, title, status: '', due: null, start: null, labels: [], desc: '', logins: [], rev: 1, ...over });

const bodyOf = (req: IncomingMessage) => new Promise<string>((resolve) => {
  let t = '';
  req.on('data', (c: Buffer) => (t += c.toString('utf8')));
  req.on('end', () => resolve(t));
});
type Json = Record<string, any>;

export async function startSimulatedRenvoi(tool: RenvoiTool): Promise<SimulatedRenvoi> {
  const statuses = STATUSES[tool].map(([id, name]) => ({ id, name }));
  const sim: SimulatedRenvoi = {
    tool, url: '', records: [], statuses, reachable: new Set(), log: [], writes: [], next: null, ignore: new Set(), readStatus: null,
    reset: () => {
      Object.assign(sim, { records: [], reachable: new Set(statuses.map((s) => s.id)), next: null, ignore: new Set(), readStatus: null });
      sim.log.length = 0;
      sim.writes.length = 0;
    },
    close: async () => undefined,
  };
  sim.reset();
  const st = (r: SimRecord) => statuses.find((s) => s.id === r.status) ?? statuses[0]!;
  const set = (r: SimRecord, v: Partial<SimRecord>) => {
    for (const [k, x] of Object.entries(v)) if (x !== undefined && !sim.ignore.has(k as keyof SimRecord)) (r as Json)[k] = x;
    r.rev++;
  };

  /** Forme d'un enregistrement, la même dans la liste et seul. */
  const show = (r: SimRecord): Json => {
    switch (tool) {
      case 'jira': return { id: r.id, key: `ABC-${r.id}`, fields: { summary: r.title, status: { name: st(r).name }, duedate: r.due, labels: r.labels, project: { key: 'ABC' }, issuetype: { name: 'Tâche' } } };
      case 'gitlab': return { iid: Number(r.id), title: r.title, state: st(r).id, due_date: r.due, start_date: r.start, labels: r.labels, lock_version: r.rev };
      case 'openproject': return { id: Number(r.id), subject: r.title, startDate: r.start, dueDate: r.due, lockVersion: r.rev, _links: { status: { title: st(r).name, href: `/api/v3/statuses/${st(r).id}` } } };
      case 'redmine': return { id: Number(r.id), subject: r.title, start_date: r.start, due_date: r.due, status: { id: Number(st(r).id), name: st(r).name } };
      case 'github': return { number: Number(r.id), title: r.title, state: st(r).id, labels: r.labels.map((name) => ({ name })), assignee: r.logins[0] ? { login: r.logins[0] } : null, assignees: r.logins.map((login) => ({ login })) };
      case 'trello': return { id: r.id, name: r.title, desc: r.desc, idList: st(r).id, due: r.due, start: r.start, closed: false, labels: [] };
      case 'azure': return { id: Number(r.id), rev: r.rev, fields: { 'System.Title': r.title, 'System.State': st(r).id, 'System.Tags': r.labels.join('; ') } };
    }
  };
  /** Champs modifiés par un corps de requête ; `null` : refus 422. */
  const patchOf = (b: Json, r: SimRecord): Partial<SimRecord> | null => {
    switch (tool) {
      case 'jira': return { title: b.fields?.summary, due: b.fields?.duedate, labels: b.fields?.labels };
      case 'gitlab': return { title: b.title, due: b.due_date === '' ? null : b.due_date, start: b.start_date === '' ? null : b.start_date, status: b.state_event === 'close' ? 'closed' : b.state_event === 'reopen' ? 'opened' : undefined, labels: b.add_labels || b.remove_labels ? [...r.labels.filter((l) => !(b.remove_labels ?? '').split(',').includes(l)), ...(b.add_labels ? b.add_labels.split(',') : [])] : b.labels ? String(b.labels).split(',') : undefined };
      case 'openproject': return { title: b.subject, start: b.startDate, due: b.dueDate, status: b._links?.status?.href?.split('/').pop() };
      case 'redmine': return { title: b.issue?.subject, start: b.issue?.start_date === '' ? null : b.issue?.start_date, due: b.issue?.due_date === '' ? null : b.issue?.due_date, status: b.issue?.status_id === undefined ? undefined : String(b.issue.status_id) };
      case 'github': return { title: b.title, status: b.state, labels: b.labels, logins: b.assignees };
      case 'trello': return { title: b.name, desc: b.desc, status: b.idList, due: b.due, start: b.start };
      case 'azure': {
        const f = (p: string) => (b as unknown as Json[]).find((o) => o.op === 'add' && o.path === `/fields/${p}`)?.value;
        const tags = f('System.Tags');
        return { title: f('System.Title'), status: f('System.State'), labels: tags === undefined ? undefined : String(tags).split('; ').filter(Boolean) };
      }
    }
  };
  const PREFIX: Record<RenvoiTool, string> = { jira: '/rest/api/3/issue', gitlab: '/api/v4/projects/groupe%2Fprojet/issues', openproject: '/api/v3/work_packages', redmine: '/issues', github: '/repos/equipe/depot/issues', trello: '/1/cards', azure: '/Projet/_apis/wit/workitems' };
  const LIST: Record<RenvoiTool, string> = { ...PREFIX, jira: '/rest/api/3/search/jql', redmine: '/issues.json', trello: `/1/boards/${BOARD}/cards`, azure: '/Projet/_apis/wit/reporting/workitemrevisions' };
  const all = (): unknown => {
    const rows = sim.records.map(show);
    switch (tool) {
      case 'jira': return { issues: rows };
      case 'openproject': return { total: rows.length, count: rows.length, _links: {}, _embedded: { elements: rows } };
      case 'redmine': return { issues: rows, total_count: rows.length, offset: 0, limit: 100 };
      case 'azure': return { values: rows, isLastBatch: true };
      default: return rows;
    }
  };
  const options = (path: string): unknown => {
    const el = (rows: unknown[]) => ({ total: rows.length, _embedded: { elements: rows } });
    switch (path) {
      case '/rest/api/3/project/ABC/statuses': return [{ id: '10001', name: 'Tâche', subtask: false, statuses }, { id: '10002', name: 'Sous-tâche', subtask: true, statuses }];
      case '/api/v3/statuses': return el(statuses);
      case '/api/v3/projects': return el([{ id: 3, name: 'Intranet' }]);
      case '/api/v3/types': return el([{ id: 1, name: 'Tâche' }]);
      case '/issue_statuses.json': return { issue_statuses: statuses.map((s) => ({ id: Number(s.id), name: s.name })) };
      case '/projects.json': return { projects: [{ id: 3, name: 'Intranet' }], total_count: 1 };
      case '/trackers.json': return { trackers: [{ id: 1, name: 'Tâche' }] };
      case `/1/boards/${BOARD}/lists`: return statuses.map((s) => ({ ...s, closed: false }));
      case '/Projet/_apis/wit/workitemtypes': return { value: [{ name: 'Task', isDisabled: false, transitions: { '': [], Nouveau: [], 'Fermé': [] } }] };
      default: return undefined;
    }
  };

  const server = createServer((req, res) => {
    void (async () => {
      const u = new URL(req.url ?? '/', 'http://x');
      const auth = String(req.headers['private-token'] ?? req.headers['x-redmine-api-key'] ?? req.headers.authorization ?? '');
      const method = req.method ?? 'GET';
      sim.log.push({ method, path: `${u.pathname}${u.search}`, auth });
      const text = await bodyOf(req);
      const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
        res.writeHead(status, { 'content-type': 'application/json', ...headers });
        res.end(body === null ? undefined : JSON.stringify(body));
      };
      const secret = auth.startsWith('Basic ') ? Buffer.from(auth.slice(6), 'base64').toString('utf8') : auth;
      if (!secret.includes(RENVOI_TOKEN)) return send(401, { message: 'refus' });
      if (method === 'GET') {
        if (u.pathname === LIST[tool]) return send(200, all());
        const o = options(u.pathname);
        if (o !== undefined) return send(200, o);
      }
      const tail = u.pathname.startsWith(`${PREFIX[tool]}/`) ? decodeURIComponent(u.pathname.slice(PREFIX[tool].length + 1)) : '';
      const transitions = tail.endsWith('/transitions');
      const id = tail.replace(/\/transitions$|\.json$/, '');
      const rec = sim.records.find((r) => r.id === id);
      if (method === 'GET') {
        if (sim.readStatus) return send(sim.readStatus, { message: 'panne' });
        if (!rec) return send(404, {});
        if (transitions) return send(200, { transitions: statuses.filter((s) => s.id !== st(rec).id && sim.reachable.has(s.id)).map((s) => ({ id: `t${s.id}`, name: `Vers ${s.name}`, isAvailable: true, hasScreen: false, to: { name: s.name } })) });
        const shown = show(rec);
        return send(200, tool === 'redmine' ? { issue: { ...shown, allowed_statuses: statuses.filter((s) => sim.reachable.has(s.id)).map((s) => ({ id: Number(s.id), name: s.name })) } } : shown);
      }
      const body = JSON.parse(text || 'null') as Json;
      sim.writes.push({ method, path: u.pathname, body, type: String(req.headers['content-type'] ?? '') });
      const fault = sim.next;
      sim.next = null;
      if (fault === 'cut-before') return void req.socket.destroy();
      if (typeof fault === 'number') return send(fault, { message: `texte interne ${RENVOI_TOKEN}` }, fault === 429 ? { 'retry-after': '60' } : {});
      const reply = (status: number, value: unknown) => (fault === 'cut' ? void req.socket.destroy() : send(status, value));
      const creating = tool === 'redmine' ? u.pathname === '/issues.json' : tool === 'azure' ? tail.startsWith('$') : u.pathname === PREFIX[tool];
      if (creating && method === 'POST') {
        const made = renvoiRecord(tool === 'trello' ? `6a00000000000000000000${10 + sim.records.length}` : String(900 + sim.records.length), '', { status: statuses[0]!.id });
        set(made, patchOf(body, made) ?? {});
        made.rev = 1;
        sim.records.push(made);
        const shown = show(made);
        return reply(201, tool === 'jira' ? { id: made.id, key: `ABC-${made.id}` } : tool === 'redmine' ? { issue: shown } : shown);
      }
      if (!rec) return send(404, {});
      if (fault === 'race') set(rec, { title: 'Changé par quelqu’un d’autre' });
      if (transitions) {
        set(rec, { status: String(body.transition.id).slice(1) });
        return reply(204, null);
      }
      if (tool === 'openproject' && body.lockVersion !== rec.rev) return send(409, {});
      if (tool === 'gitlab' && body.lock_version !== undefined && body.lock_version !== rec.rev) return send(409, {});
      if (tool === 'azure' && (body as unknown as Json[])[0]?.value !== rec.rev) return send(412, {});
      set(rec, patchOf(body, rec) ?? {});
      if (tool === 'jira' || tool === 'redmine') return reply(204, null);
      return reply(200, show(rec));
    })();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  sim.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  sim.close = () => new Promise<void>((r) => {
    server.closeAllConnections();
    server.close(() => r());
  });
  return sim;
}

/** Réglages de la source pour chaque outil simulé, avec la correspondance de lecture des statuts. */
export const RENVOI_SOURCES: Record<RenvoiTool, { auth: 'basic' | 'bearer' | 'key-token'; username?: string; source: { descriptor: string; version: number; params: Record<string, string> }; status: string; create: Record<string, string> }> = {
  jira: { auth: 'basic', username: 'compte@exemple.test', source: { descriptor: 'jira-cloud-issues', version: 2, params: { projet: 'ABC' } }, status: 'Statut', create: { type: '10001' } },
  gitlab: { auth: 'bearer', source: { descriptor: 'gitlab-project-issues', version: 1, params: { project: 'groupe/projet' } }, status: 'Statut', create: {} },
  openproject: { auth: 'basic', username: 'apikey', source: { descriptor: 'openproject-work-packages', version: 1, params: {} }, status: 'Statut', create: { project: '3', type: '1' } },
  redmine: { auth: 'bearer', source: { descriptor: 'redmine-issues', version: 1, params: {} }, status: 'Statut', create: { project: '3', tracker: '1' } },
  github: { auth: 'bearer', source: { descriptor: 'github-repo-issues', version: 1, params: { owner: 'equipe', repo: 'depot' } }, status: 'Statut', create: {} },
  trello: { auth: 'key-token', source: { descriptor: 'trello-board-cards', version: 1, params: { board: BOARD } }, status: 'Liste (identifiant)', create: {} },
  azure: { auth: 'basic', username: 'pat', source: { descriptor: 'azure-devops-server-work-items', version: 1, params: { project: 'Projet' } }, status: 'Statut', create: { type: 'Task' } },
};
