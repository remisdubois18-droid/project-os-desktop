/**
 * D-740 à D-743 : Claude et ChatGPT lisent les projets choisis. Vraies demandes HTTP sur l'adresse locale, vrai programme joint au fichier pour Claude,
 * vrai fichier de réglages de ChatGPT dans un dossier d'essai. Non essayé ici : les applications Claude et ChatGPT elles-mêmes.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, request, type Server } from 'node:http';
import { connect, type Socket } from 'node:net';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { build } from 'esbuild';
import { unzipSync } from 'fflate';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { setBridgeFileForTests } from '../../src/backend/modules/providers/reading/claude-file';
import { DOOR } from '../../src/backend/modules/providers/reading/door';
import type { DataClassKey } from '../../src/core/providers/data-classes';
import { BLOCK_START, KEY_HEADER } from '../../src/core/providers/reading/codex-config';
import type { ReaderApp } from '../../src/core/providers/reading/tools';
import { hybride_1_0_0 as hybride } from '../../src/core/methods/library/hybride-1.0.0';
import { testEnv, type TestEnv } from '../helpers/backend';

let outils: TestEnv;
let env: TestEnv;
let app: BackendApp;
let codex: string;
const before = process.env.CODEX_HOME;
const lances: ChildProcess[] = [];
const ecoutes: Server[] = [];

beforeAll(async () => {
  outils = testEnv();
  mkdirSync(outils.root, { recursive: true });
  const bridge = join(outils.root, 'claude-bridge.js');
  await build({ entryPoints: ['src/backend/modules/providers/reading/claude-bridge.ts'], outfile: bridge, bundle: true, platform: 'node', format: 'cjs', target: 'node18', logLevel: 'error' });
  setBridgeFileForTests(bridge);
});
afterAll(() => outils.cleanup());

let paie: string;
let site: string;
beforeEach(async () => {
  env = testEnv();
  codex = join(env.root, 'reglages-chatgpt');
  process.env.CODEX_HOME = codex;
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride });
  await app.call('people.add', { name: 'Mia Durand' });
  const projet = async (name: string, code: string) => (await app.call('projects.create', { name, code, methodKey: hybride.key, methodVersion: hybride.version })).id;
  paie = await projet('Nouvelle paie', 'PAIE');
  site = await projet('Site ZXQ', 'SITE');
  await app.call('items.create', {
    projectId: paie,
    typeKey: 'action',
    title: 'Appeler Mia Durand au 06 12 34 56 78',
    fields: { description: 'Voir mia@maison.example pour 12 500 €. Mot rare : héliotrope.', responsable: 'Mia Durand', echeance: '2020-01-10' },
  });
  await app.call('items.create', { projectId: paie, typeKey: 'decision', title: 'Choisir l’éditeur', fields: {} });
  await app.call('items.create', { projectId: site, typeKey: 'action', title: 'Action cachée KWZ', fields: {} });
});
afterEach(async () => {
  for (const c of lances.splice(0)) c.kill('SIGKILL');
  for (const s of ecoutes.splice(0)) await new Promise((r) => s.close(r));
  env.cleanup();
  if (before === undefined) delete process.env.CODEX_HOME;
  else process.env.CODEX_HOME = before;
});

const portOf = () => Object.values(app.settings.get().assistantReading)[0]!.port;
async function ouvrir(lecteur: ReaderApp = 'claude', projectIds = [paie], classes: DataClassKey[] = []) {
  await app.call('assistantReading.open', { app: lecteur, projectIds, classes, consent: true });
  if (lecteur === 'claude') return (await app.call('assistantReading.newCode', { app: 'claude' })).code;
  const { text } = await app.call('assistantReading.chatGptText');
  return /"([A-Za-z0-9_-]{43})"/.exec(text)![1]!;
}

interface Demande {
  headers?: Record<string, string>;
  method?: string;
  path?: string;
  port?: number;
}
function poster(body: unknown, d: Demande = {}): Promise<{ status: number; json: any }> {
  const port = d.port ?? portOf();
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path: d.path ?? '/mcp', method: d.method ?? 'POST', headers: { 'Content-Type': 'application/json', ...d.headers } }, (res) => {
      let t = '';
      res.on('data', (c) => (t += c));
      res.on('end', () => resolve({ status: res.statusCode!, json: t ? JSON.parse(t) : null }));
    });
    req.on('error', reject);
    req.end(typeof body === 'string' ? body : JSON.stringify(body));
  });
}
const cle = (code: string) => ({ Authorization: `Bearer ${code}` });
const demande = (name: string, args: unknown = {}) => ({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name, arguments: args } });
async function lire(code: string, name: string, args: unknown = {}): Promise<{ text: string; isError: boolean }> {
  const { status, json } = await poster(demande(name, args), { headers: cle(code) });
  expect(status, JSON.stringify(json)).toBe(200);
  return { text: json.result.content[0].text, isError: json.result.isError };
}
async function archiver(id: string): Promise<void> {
  const { rev } = (await app.call('projects.get', { id })).project;
  const clos = await app.call('projects.close', { id, rev, kind: 'derogation', comment: 'Fin de l’essai' });
  await app.call('projects.archive', { id, rev: clos.rev });
}
const trace = () => app.call('assistantReading.reads');

describe('coupé par défaut', () => {
  it('rien n’écoute, rien n’est ouvert ; ouvrir sans code ne laisse entrer personne', async () => {
    const s = await app.call('assistantReading.state');
    expect(s).toMatchObject({ door: 'off', chatGptFound: false, access: [{ app: 'claude', on: false, projectIds: [], classes: [] }, { app: 'chatgpt', on: false }] });
    expect(app.settings.get().assistantReading).toEqual({});
    const ouvert = await app.call('assistantReading.open', { app: 'claude', projectIds: [paie], classes: [], consent: true });
    expect(ouvert.door).toBe('off');
    expect(ouvert.access[0]).toMatchObject({ on: true, hasCode: false });
    await expect(poster(demande('projets'))).rejects.toThrow();
  });

  it('un accord explicite et un projet au moins sont exigés', async () => {
    await expect(app.call('assistantReading.open', { app: 'claude', projectIds: [paie], classes: [], consent: false as true })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('assistantReading.open', { app: 'claude', projectIds: [], classes: [], consent: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    await archiver(site);
    await expect(app.call('assistantReading.open', { app: 'claude', projectIds: [paie, site], classes: [], consent: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(app.settings.get().assistantReading).toEqual({});
  });

  it('le code n’est gardé nulle part, ni dans les réglages, ni dans l’Espace de travail', async () => {
    const code = await ouvrir();
    expect(readFileSync(app.settings.file, 'utf8')).not.toContain(code);
    const { db } = app.requireSession();
    const tout = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((t) => JSON.stringify(db.all(`SELECT * FROM "${t.name}"`))).join();
    expect(tout).not.toContain(code);
  });
});

describe('ce qui est lu', () => {
  it('le minimum : les projets ouverts, sans nom, numéro, courriel ni montant ; le projet fermé n’existe pas', async () => {
    const code = await ouvrir();
    const projets = await lire(code, 'projets');
    expect(projets.text).toContain('Nouvelle paie');
    expect(projets.text).toContain(paie);
    expect(projets.text).toContain('Non ouvert par la personne : textes longs, personnes, montants.');
    const element = await lire(code, 'element', { projet: paie, reference: 'a-1' });
    expect(element.text).toContain('Appeler Personne 1 au Téléphone 1');
    expect(element.text).toContain('2020-01-10');
    expect(element.text).toContain('en retard');
    const elements = await lire(code, 'elements', { projet: paie });
    const projet = await lire(code, 'projet', { projet: paie });
    expect(projet.text).toMatch(/Éléments en retard : 1/);
    for (const { text } of [projets, element, elements, projet]) for (const cache of ['ZXQ', 'KWZ', 'Mia', 'Durand', '06 12', 'maison.example', '12 500', 'héliotrope', site]) expect(text, cache).not.toContain(cache);
    const ferme = await lire(code, 'projet', { projet: site });
    const absent = await lire(code, 'projet', { projet: 'inconnu' });
    expect(ferme).toEqual(absent);
    expect(ferme.isError).toBe(true);
  });

  it('les textes longs permis restent masqués ; la même personne garde son étiquette', async () => {
    const code = await ouvrir('claude', [paie], ['project.long-text']);
    const { text } = await lire(code, 'element', { projet: paie, reference: 'A-1' });
    expect(text).toContain('héliotrope');
    expect(text).toContain('Courriel 1');
    expect(text).toContain('Montant 1');
    for (const cache of ['Mia', 'Durand', 'maison.example', '12 500']) expect(text, cache).not.toContain(cache);
    await app.call('items.create', { projectId: paie, typeKey: 'action', title: 'Avec Paul Vidal puis Mia Durand', fields: { responsable: 'Paul Vidal' } });
    expect((await lire(code, 'element', { projet: paie, reference: 'A-2' })).text).toContain('Avec Personne 2 puis Personne 1');
  });

  it('personnes et montants permis sont lisibles ; courriel et téléphone jamais', async () => {
    const code = await ouvrir('claude', [paie], ['project.long-text', 'project.people', 'project.amounts']);
    const { text } = await lire(code, 'element', { projet: paie, reference: 'A-1' });
    expect(text).toContain('Responsable : Mia Durand');
    expect(text).toContain('12 500 €');
    for (const cache of ['maison.example', '06 12']) expect(text, cache).not.toContain(cache);
  });

  it('une réunion n’est jamais lue, quelles que soient les données ouvertes', async () => {
    const code = await ouvrir('claude', [paie], ['project.long-text', 'project.people', 'project.amounts']);
    const r = await app.call('items.create', { projectId: paie, typeKey: 'reunion', title: 'Entretien QVX', fields: { date_reunion: '2020-01-11' } });
    const lus = [await lire(code, 'projet', { projet: paie }), await lire(code, 'elements', { projet: paie, etat: 'tous' }), await lire(code, 'chercher', { texte: 'entretien' }), await lire(code, 'element', { projet: paie, reference: r.ref }), await lire(code, 'elements', { projet: paie, type: 'Réunion' })];
    expect(lus.map((l) => l.isError)).toEqual([false, false, false, true, true]);
    expect(lus.map((l) => l.text).join('\n')).not.toMatch(/QVX|Réunion/);
  });

  it('une personne ajoutée à la liste est masquée dès la lecture suivante', async () => {
    const code = await ouvrir();
    await app.call('items.create', { projectId: paie, typeKey: 'action', title: 'Voir Zoé Kerouac', fields: {} });
    expect((await lire(code, 'elements', { projet: paie })).text).toContain('Kerouac');
    await app.call('people.add', { name: 'Zoé Kerouac' });
    expect((await lire(code, 'elements', { projet: paie })).text).not.toContain('Kerouac');
  });

  it('les signes particuliers de Word ou d’un PDF ne font passer ni numéro ni nom', async () => {
    const code = await ouvrir('claude', [paie], ['project.long-text']);
    const textes = ['06\u200912\u200934\u200956\u200978', '06\u201112\u201134\u201156\u201178', '06  12  34  56  78', '06/12/34/56/78', '０６１２３４５６７８', 'mia@mai\u200Bson.example', 'mia＠maison.example', 'Mia Du\u00ADrand', 'FR76\u20093000\u20096000\u20090112\u20093456\u20097890\u2009189', '12\u2009500 €'];
    const item = await app.call('items.create', { projectId: paie, typeKey: 'action', title: 'Signes', fields: { description: textes.join(' ; ') } });
    const { text } = await lire(code, 'element', { projet: paie, reference: item.ref });
    const lu = /Description : (.*)/.exec(text)![1]!;
    expect(lu.split(' ; ')).toHaveLength(textes.length);
    for (const v of lu.split(' ; ')) expect(v).toMatch(/^(Téléphone|Courriel|Personne|IBAN|Montant) \d+$/);
  });

  it('montants d’une ligne de budget et total : seulement avec l’accord', async () => {
    const ligne = await app.call('items.create', { projectId: paie, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 918273 } });
    let code = await ouvrir('claude', [paie], ['project.long-text', 'project.people']);
    const tout = async () => [await lire(code, 'projet', { projet: paie }), await lire(code, 'elements', { projet: paie }), await lire(code, 'element', { projet: paie, reference: ligne.ref })].map((r) => r.text.replace(/[\s\u00A0\u202F]/g, '')).join('\n');
    const sans = await tout();
    expect(sans).not.toContain('918273');
    expect(sans).not.toContain('Budget:');
    await app.call('assistantReading.change', { app: 'claude', projectIds: [paie], classes: ['project.amounts'], consent: true });
    expect((await tout()).split('918273').length).toBeGreaterThan(3);
  });

  it('un projet partagé n’est ouvert que par sa personne responsable', async () => {
    const code = await ouvrir('claude', [paie, site]);
    const session = app.requireSession();
    Object.defineProperty(session, 'teamRightsOf', { value: (_s: unknown, id: string) => (id === site ? { owner: false, closed: false } : null) });
    expect((await lire(code, 'projets')).text).not.toContain('ZXQ');
    expect((await lire(code, 'projet', { projet: site })).isError).toBe(true);
    await expect(app.call('assistantReading.change', { app: 'claude', projectIds: [site], classes: [], consent: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('un projet effacé définitivement quitte l’accès et la trace', async () => {
    const code = await ouvrir('claude', [paie, site]);
    await lire(code, 'projets');
    const p = (await app.call('projects.get', { id: site })).project;
    await app.call('projects.delete', { id: site, rev: p.rev });
    await app.call('trash.purgeProject', { projectId: site, confirmName: p.name });
    expect((await app.call('assistantReading.state')).access[0]!.projectIds).toEqual([paie]);
    expect(JSON.stringify(app.requireSession().db.all('SELECT * FROM provider_reading_log'))).not.toContain(site);
    expect((await lire(code, 'projets')).text).toContain('Projets ouverts à Claude : 1');
  });

  it('la recherche ne permet pas de deviner un nom masqué', async () => {
    const code = await ouvrir('claude', [paie], ['project.long-text']);
    expect((await lire(code, 'chercher', { texte: 'heliotrope' })).text).toMatch(/Résultats : 1.*\n.*\n- A-1/);
    for (const texte of ['Durand', 'maison.example', '12 500', 'KWZ']) expect((await lire(code, 'chercher', { texte })).text, texte).toContain('Résultats : 0');
  });

  it('corbeille, commentaires et projet archivé ne sortent pas', async () => {
    const code = await ouvrir('claude', [paie, site], ['project.long-text', 'project.people', 'project.amounts']);
    const [item] = await app.call('items.list', { projectId: site });
    await app.call('comment.add', { itemId: item!.id, text: 'Commentaire QJX' });
    expect((await lire(code, 'element', { projet: site, reference: item!.ref })).text).not.toContain('QJX');
    expect((await lire(code, 'chercher', { texte: 'QJX' })).text).toContain('Résultats : 0');
    await app.call('items.delete', { id: item!.id, rev: item!.rev });
    expect((await lire(code, 'elements', { projet: site, etat: 'tous' })).text).toContain('Éléments trouvés : 0');
    await archiver(site);
    expect((await lire(code, 'projets')).text).not.toContain('ZXQ');
    expect((await lire(code, 'projet', { projet: site })).isError).toBe(true);
  });

  it('une demande mal formée est refusée sans rien dire de plus', async () => {
    const code = await ouvrir();
    expect(await lire(code, 'elements', { projet: paie, page: 0 })).toEqual({ isError: true, text: 'Demande refusée : vérifiez « page ».' });
    expect((await lire(code, 'elements', { projet: paie, type: 'Licorne' })).isError).toBe(true);
    expect((await poster(demande('supprimer'), { headers: cle(code) })).json.error.code).toBe(-32602);
  });
});

describe('qui peut entrer', () => {
  it('refuse un code absent ou faux, une page web, un autre nom d’hôte, un autre format, un corps trop gros', async () => {
    const code = await ouvrir();
    const p = demande('projets');
    const bon = cle(code);
    expect((await poster(p)).status).toBe(401);
    expect((await poster(p, { headers: cle('x'.repeat(43)) })).status).toBe(401);
    expect((await poster(p, { headers: { ...bon, Origin: 'http://127.0.0.1' } })).status).toBe(403);
    expect((await poster(p, { headers: { ...bon, Origin: 'null' } })).status).toBe(403);
    expect((await poster(p, { headers: { ...bon, Host: 'exemple.test' } })).status).toBe(403);
    expect((await poster(p, { headers: { ...bon, 'Content-Type': 'text/plain' } })).status).toBe(415);
    expect((await poster('', { headers: bon, method: 'GET' })).status).toBe(405);
    expect((await poster(p, { headers: bon, path: '/autre' })).status).toBe(404);
    expect((await poster([p], { headers: bon })).status).toBe(400);
    expect((await poster('{', { headers: bon })).status).toBe(400);
    expect((await poster({ ...p, trop: 'x'.repeat(70_000) }, { headers: bon }).catch(() => ({ status: 413 }))).status).toBe(413);
    expect(await trace()).toEqual([]);
  });

  it('chaque application a son code et ses projets ; un nouveau code éteint l’ancien', async () => {
    const claude = await ouvrir('claude', [paie]);
    const chatgpt = await ouvrir('chatgpt', [site]);
    expect((await lire(claude, 'projets')).text).not.toContain('ZXQ');
    const { json } = await poster(demande('projets'), { headers: { [KEY_HEADER]: chatgpt } });
    expect(json.result.content[0].text).toContain('ZXQ');
    expect(json.result.content[0].text).not.toContain('Nouvelle paie');
    const neuf = (await app.call('assistantReading.newCode', { app: 'claude' })).code;
    expect((await poster(demande('projets'), { headers: cle(claude) })).status).toBe(401);
    expect((await lire(neuf, 'projets')).isError).toBe(false);
  });

  it('parle les deux époques du protocole', async () => {
    const h = cle(await ouvrir());
    const init = await poster({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'essai', version: '1' } } }, { headers: h });
    expect(init.json.result).toMatchObject({ protocolVersion: '2025-06-18', serverInfo: { name: 'project-os' }, capabilities: { tools: {} } });
    expect((await poster({ jsonrpc: '2.0', method: 'notifications/initialized' }, { headers: h })).status).toBe(202);
    const tools = (await poster({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { headers: { ...h, 'MCP-Protocol-Version': '2025-06-18' } })).json.result.tools;
    expect(tools.map((t: { name: string }) => t.name)).toEqual(['projets', 'projet', 'elements', 'element', 'chercher', 'proposer']);
    expect(tools.filter((t: { annotations: { readOnlyHint: boolean } }) => !t.annotations.readOnlyHint).map((t: { name: string }) => t.name)).toEqual(['proposer']);
    const V = '2026-07-28';
    const moderne = (method: string, extra: object = {}, version = V) => ({ jsonrpc: '2.0', id: 3, method, params: { ...extra, _meta: { 'io.modelcontextprotocol/protocolVersion': version } } });
    const entetes = (method: string, version = V) => ({ ...h, 'MCP-Protocol-Version': version, 'Mcp-Method': method });
    expect((await poster(moderne('server/discover'), { headers: entetes('server/discover') })).json.result).toMatchObject({ resultType: 'complete', supportedVersions: [V], cacheScope: 'private' });
    const lu = await poster(moderne('tools/call', { name: 'projets', arguments: {} }), { headers: { ...entetes('tools/call'), 'Mcp-Name': 'projets' } });
    expect(lu.json.result).toMatchObject({ resultType: 'complete', isError: false });
    expect(await poster(moderne('tools/call', { name: 'projets' }), { headers: { ...entetes('tools/call'), 'Mcp-Name': 'projet' } })).toMatchObject({ status: 400, json: { error: { code: -32020 } } });
    expect(await poster(moderne('tools/list', {}, '2030-01-01'), { headers: entetes('tools/list', '2030-01-01') })).toMatchObject({ status: 400, json: { error: { code: -32022, data: { supported: [V] } } } });
    expect(await poster(moderne('autre'), { headers: entetes('autre') })).toMatchObject({ status: 404, json: { error: { code: -32601 } } });
  });
});

describe('arrêt et trace', () => {
  it('couper arrête tout d’un geste, et l’application reste coupée après réouverture', async () => {
    const code = await ouvrir();
    await ouvrir('chatgpt', [site]);
    const port = portOf();
    const { state, leftInChatGpt } = await app.call('assistantReading.close', {});
    expect(state.door).toBe('off');
    expect(state.access.every((a) => !a.on && a.projectIds.length === 0)).toBe(true);
    expect(leftInChatGpt).toBe(false);
    await expect(poster(demande('projets'), { port, headers: cle(code) })).rejects.toThrow();
    expect(app.settings.get().assistantReading).toEqual({});
  });

  it('une lecture commencée avant la coupure, ou avant un changement de choix, ne rend rien', async () => {
    const code = await ouvrir('claude', [paie, site]);
    const appel = app.call.bind(app);
    let pendant: (() => Promise<unknown>) | null = () => appel('assistantReading.change', { app: 'claude', projectIds: [paie], classes: [], consent: true });
    (app as { call: unknown }).call = async (m: string, p: unknown) => {
      const r = await (appel as (m: string, p: unknown) => Promise<unknown>)(m, p);
      if (m === 'projects.get' && pendant) {
        const f = pendant;
        pendant = null;
        await f();
      }
      return r;
    };
    const r = await lire(code, 'projets');
    expect(r.isError).toBe(true);
    expect(r.text).not.toContain('ZXQ');
    expect((await lire(code, 'projets')).text).toContain('Nouvelle paie');
  });

  it('fermer l’Espace de travail ferme l’adresse ; le rouvrir la rouvre', async () => {
    const code = await ouvrir();
    const port = portOf();
    await app.call('workspace.close');
    await expect(poster(demande('projets'), { port, headers: cle(code) })).rejects.toThrow();
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    await expect.poll(async () => (await app.call('assistantReading.state')).door).toBe('on');
    expect((await lire(code, 'projets')).text).toContain('Nouvelle paie');
  });

  it('l’adresse prise par un autre programme est dite, et rien ne s’ouvre ailleurs', async () => {
    await ouvrir();
    const port = portOf();
    await app.call('workspace.close');
    const autre = createServer((_q, r) => r.end('non'));
    ecoutes.push(autre);
    await new Promise<void>((r) => autre.listen(port, '127.0.0.1', r));
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    await expect.poll(async () => (await app.call('assistantReading.state')).door).toBe('blocked');
  });

  it('chaque lecture est inscrite sans contenu, refus compris ; le Journal garde les réglages', async () => {
    const code = await ouvrir('claude', [paie], ['project.long-text']);
    await lire(code, 'element', { projet: paie, reference: 'A-1' });
    await lire(code, 'projet', { projet: site });
    const lues = await trace();
    expect(lues.map((r) => [r.app, r.tool, r.outcome, r.items, r.projects.map((p) => p.name)])).toEqual([
      ['claude', 'projet', 'refused', 0, []],
      ['claude', 'element', 'read', 1, ['Nouvelle paie']],
    ]);
    const { db } = app.requireSession();
    const brut = JSON.stringify(db.all('SELECT * FROM provider_reading_log'));
    for (const mot of ['héliotrope', 'Appeler', site]) expect(brut).not.toContain(mot);
    const journal = db.all<{ action: string }>("SELECT action FROM events WHERE entity_id = 'lecture' ORDER BY seq").map((e) => e.action);
    expect(journal).toEqual(['providers.reading_opened', 'providers.reading_code']);
  });

  it('une suite de refus n’efface pas les lectures faites, et les demandes sont bornées', async () => {
    const code = await ouvrir();
    await lire(code, 'projets');
    for (let i = 0; i < 119; i += 1) await lire(code, 'projet', { projet: 'inconnu' });
    expect((await lire(code, 'projets')).text).toContain('Trop de lectures');
    expect(app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM provider_reading_log WHERE outcome = 'read'")!.n).toBe(1);
  });

  it('sans trace possible, rien n’est rendu', async () => {
    const code = await ouvrir();
    app.requireSession().db.exec('ALTER TABLE provider_reading_log RENAME TO ailleurs');
    const r = await lire(code, 'projets');
    expect(r.isError).toBe(true);
    expect(r.text).not.toContain('Nouvelle paie');
  });

  it('un ancien choix restauré dans l’Espace de travail ne rouvre rien', async () => {
    const code = await ouvrir();
    app.requireSession().db.run("UPDATE provider_reading_access SET at = '2020-01-01T00:00:00.000Z', projects = ?", JSON.stringify([paie, site]));
    expect((await poster(demande('projets'), { headers: cle(code) })).status).toBe(401);
    expect((await app.call('assistantReading.state')).access[0]!.on).toBe(false);
  });
});

describe('fichier pour Claude', () => {
  async function pont(code: string, port?: number) {
    const cible = join(env.root, `Project OS ${lances.length}.mcpb`);
    await app.call('assistantReading.saveClaudeFile', { targetPath: cible });
    const contenu = unzipSync(readFileSync(cible));
    const manifeste = JSON.parse(new TextDecoder().decode(contenu['manifest.json']));
    const programme = join(env.root, `index-${lances.length}.js`);
    writeFileSync(programme, contenu['server/index.js']!);
    const { env: variables } = manifeste.server.mcp_config;
    const enfant = spawn(process.execPath, [programme], { env: { ...process.env, ...variables, ...(port ? { PROJECT_OS_PORT: String(port) } : {}), PROJECT_OS_CODE: code }, stdio: ['pipe', 'pipe', 'inherit'] });
    lances.push(enfant);
    const lignes = createInterface({ input: enfant.stdout! })[Symbol.asyncIterator]();
    const dire = async (m: unknown) => {
      enfant.stdin!.write(`${JSON.stringify(m)}\n`);
      return JSON.parse((await lignes.next()).value!);
    };
    return { manifeste, fichier: readFileSync(cible), dire };
  }

  it('ne contient pas le code ; Claude le demande et le garde à part ; le programme lit', async () => {
    const code = await ouvrir();
    const p = await pont(code);
    expect(p.manifeste).toMatchObject({ manifest_version: '0.3', server: { type: 'node', entry_point: 'server/index.js' }, user_config: { code: { sensitive: true, required: true } } });
    expect(JSON.stringify(p.manifeste)).not.toContain(code);
    expect((await p.dire({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } })).result.serverInfo.name).toBe('project-os');
    expect((await p.dire(demande('projets'))).result).toMatchObject({ isError: false, content: [{ text: expect.stringContaining('Nouvelle paie') }] });
    await app.call('assistantReading.newCode', { app: 'claude' });
    expect((await p.dire(demande('projets'))).result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('ne reconnaît pas ce code') }] });
    await app.call('workspace.close');
    expect((await p.dire(demande('projets'))).result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('Ouvrez Project OS') }] });
    // Les lectures offertes se montrent même Project OS fermé.
    expect((await p.dire({ jsonrpc: '2.0', id: 9, method: 'tools/list' })).result.tools).toHaveLength(6);
  });

  it('ne donne pas le code à un autre programme qui tient l’adresse', async () => {
    const code = await ouvrir();
    let recu = '';
    const faux = createServer((q, r) => {
      recu += JSON.stringify(q.headers);
      q.on('data', (c) => (recu += c));
      q.on('end', () => r.end(JSON.stringify({ preuve: 'a'.repeat(64) })));
    });
    ecoutes.push(faux);
    const port = await new Promise<number>((r) => faux.listen(0, '127.0.0.1', () => r((faux.address() as { port: number }).port)));
    const p = await pont(code, port);
    expect((await p.dire(demande('projets'))).result.isError).toBe(true);
    expect(recu).toContain('nonce');
    expect(recu).not.toContain(code);
  });
});

describe('accès très demandé (D-849)', () => {
  it('une application reconnue lit même quand beaucoup de liaisons sont ouvertes', async () => {
    const code = await ouvrir();
    const muettes: Socket[] = [];
    try {
      for (let i = 0; i < DOOR.connectionsMax + 8; i += 1) {
        const s = connect(portOf(), '127.0.0.1');
        s.on('error', () => undefined);
        muettes.push(s);
        await new Promise((r) => s.once('connect', r));
      }
      expect((await lire(code, 'projets')).isError).toBe(false);
    } finally {
      for (const s of muettes) s.destroy();
    }
  });
});

describe('réglages de ChatGPT', () => {
  const fichier = () => join(codex, 'config.toml');
  it('ajoute son seul passage, le remplace, puis le retire ; le reste ne bouge pas', async () => {
    await app.call('assistantReading.open', { app: 'chatgpt', projectIds: [paie], classes: [], consent: true });
    await expect(app.call('assistantReading.connectChatGpt')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    mkdirSync(codex);
    const avant = 'model = "x"\r\n# commentaire é\r\n[mcp_servers.autre]\r\ncommand = "a"\r\n';
    writeFileSync(fichier(), avant);
    await app.call('assistantReading.connectChatGpt');
    const un = readFileSync(fichier(), 'utf8');
    expect(un.startsWith(avant)).toBe(true);
    const code = /"([A-Za-z0-9_-]{43})"/.exec(un)![1]!;
    expect((await poster(demande('projets'), { headers: { [KEY_HEADER]: code } })).json.result.isError).toBe(false);
    await app.call('assistantReading.connectChatGpt');
    const deux = readFileSync(fichier(), 'utf8');
    expect(deux.split(BLOCK_START)).toHaveLength(2);
    expect(deux).not.toContain(code);
    expect((await app.call('assistantReading.close', { app: 'chatgpt' })).leftInChatGpt).toBe(false);
    expect(readFileSync(fichier(), 'utf8').trimEnd()).toBe(avant.trimEnd());
  });

  const codeEcrit = () => /"([A-Za-z0-9_-]{43})"/.exec(readFileSync(fichier(), 'utf8'))![1]!;
  const statut = async (code: string) => (await poster(demande('projets'), { headers: { [KEY_HEADER]: code } })).status;
  async function rouvrir(): Promise<void> {
    const { directory } = app.currentSession!.info;
    await app.call('workspace.close');
    await app.call('workspace.open', { directory });
    await expect.poll(async () => (await app.call('assistantReading.state')).door).not.toBe('blocked');
    await expect.poll(async () => (await app.call('assistantReading.state')).access[1]!.at).not.toBeNull();
  }

  it('le code ne vaut que pour une ouverture : il change seul dans les réglages de ChatGPT (D-849)', async () => {
    mkdirSync(codex);
    writeFileSync(fichier(), 'model = "x"\n');
    await app.call('assistantReading.open', { app: 'chatgpt', projectIds: [paie], classes: [], consent: true });
    await app.call('assistantReading.connectChatGpt');
    const ancien = codeEcrit();
    expect(await statut(ancien)).toBe(200);
    await rouvrir();
    await expect.poll(codeEcrit).not.toBe(ancien);
    expect(await statut(ancien)).toBe(401);
    expect(await statut(codeEcrit())).toBe(200);
    expect(readFileSync(fichier(), 'utf8')).toMatch(/^model = "x"\n/);
  });

  it('passage retiré par la personne : aucun code ne vaut, rien n’est remis, l’écran le demande (D-849)', async () => {
    mkdirSync(codex);
    await app.call('assistantReading.open', { app: 'chatgpt', projectIds: [paie], classes: [], consent: true });
    await app.call('assistantReading.connectChatGpt');
    writeFileSync(fichier(), 'model = "x"\n');
    await rouvrir();
    await expect.poll(async () => (await app.call('assistantReading.state')).access[1]!.hasCode).toBe(false);
    expect((await app.call('assistantReading.state')).door).toBe('off');
    expect(readFileSync(fichier(), 'utf8')).toBe('model = "x"\n');
  });

  it('adresse tenue par un autre programme : aucun code n’est écrit (D-849)', async () => {
    mkdirSync(codex);
    await app.call('assistantReading.open', { app: 'chatgpt', projectIds: [paie], classes: [], consent: true });
    const autre = createServer();
    ecoutes.push(autre);
    await new Promise<void>((r) => autre.listen(portOf(), '127.0.0.1', () => r()));
    await expect(app.call('assistantReading.connectChatGpt')).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(existsSync(fichier())).toBe(false);
  });

  it.each([
    ['un autre réglage du même nom', '[mcp_servers.project_os]\nurl = "http://a"\n'],
    ['une table sur une ligne', 'mcp_servers = { a = { command = "a" } }\n'],
    ['une marque abîmée', `${BLOCK_START}\n`],
  ])('%s : rien n’est écrit, et aucun code ne vaut', async (_quoi, texte) => {
    mkdirSync(codex);
    writeFileSync(fichier(), texte);
    await app.call('assistantReading.open', { app: 'chatgpt', projectIds: [paie], classes: [], consent: true });
    await expect(app.call('assistantReading.connectChatGpt')).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(fichier(), 'utf8')).toBe(texte);
    expect((await app.call('assistantReading.state')).access[1]!.hasCode).toBe(false);
  });

  it.skipIf(process.platform === 'win32')('un raccourci n’est ni suivi ni remplacé', async () => {
    mkdirSync(codex);
    symlinkSync(join(env.root, 'ailleurs.toml'), fichier());
    await app.call('assistantReading.open', { app: 'chatgpt', projectIds: [paie], classes: [], consent: true });
    await expect(app.call('assistantReading.connectChatGpt')).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(env.root, 'ailleurs.toml'))).toBe(false);
  });
});
