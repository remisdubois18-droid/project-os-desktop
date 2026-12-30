/**
 * Chantier M — lot P2 : transport réseau du moteur de synchronisation existant, connecteur standard WebDAV (UC-39),
 * contre un serveur WebDAV simulé local (aucun identifiant réel). Preuve de l'état « testé sur serveur simulé » du
 * connecteur `webdav` (`src/core/connectors/catalog.ts`). Vérifie : test de connexion sans écriture, secret dans le
 * coffre du poste (jamais dans l'espace), première synchronisation confirmée (fichier créé sur le serveur), analyse sans
 * écriture, maître par champ, conflit tranché, modification concurrente sur le serveur jamais écrasée (ETag), pannes
 * (erreur, délai, injoignable, redirection, accès refusé) → rien d'écrit, cause lisible, reprise ; version précédente
 * conservée ; agenda ICS publié ; politique d'écriture (RC-04) : application sans confirmation dans le périmètre
 * accordé, opérations sensibles renvoyées à la confirmation ; connexion gardée ouverte coupée par le serveur : lecture
 * reprise une fois, écriture jamais renvoyée, premier échange jamais repris.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { REMOTE_KINDS, type ConnectorAnalysis, type RemoteKind, type SpreadsheetConfig, type SyncChoices } from '../../src/core/contracts/api/connectors';
import { CSV_BOM, csvLines, readCsvCell } from '../../src/core/domain/csv';
import { dateStyles, decodeBytes, readSheet as readXlsxSheet, readTable, sharedStrings, workbookSheets } from '../../src/core/imports';
import { ZipReader } from '../../src/backend/util/zip';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { remoteGet, type RemoteSnapshot } from '../../src/backend/modules/connectors/remote';
import { startSimulatedWebdav, type SimulatedWebdav } from '../helpers/simulated/webdav-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const PASSWORD = 'mot-de-passe-application-SIMULE';
const PATH = '/dav/equipe/suivi.csv';
let dav: SimulatedWebdav;
let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;

const CONFIG: SpreadsheetConfig = {
  typeKey: 'action',
  idColumn: 'Référence',
  fields: [
    { target: 'title', column: 'Titre', master: 'project' },
    { target: 'field:responsable', column: 'Responsable', master: 'project' },
    { target: 'field:echeance', column: 'Échéance', master: 'file' },
    { target: 'state', column: 'Statut', master: 'file' },
  ],
};

beforeAll(async () => {
  dav = await startSimulatedWebdav();
});
afterAll(() => dav.close());

beforeEach(async () => {
  dav.files.clear();
  dav.log.length = 0;
  dav.set({ auth: `basic:alice:${PASSWORD}`, failNext: {}, delayMs: 0, noEtag: false, redirect: false, slowBodyMs: 0, hooks: {} });
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

function sheet(path = PATH): string[][] {
  const t = readTable(decodeBytes(dav.files.get(path)!).text, ';');
  return [t.headers, ...t.rows.map((r) => r.cells.map(readCsvCell))];
}
function editRemote(fn: (rows: string[][]) => string[][], path = PATH): void {
  dav.put(path, CSV_BOM + csvLines(fn(sheet(path))));
}

async function connect(opts: { secret?: boolean; kind?: 'spreadsheet' | 'calendar'; path?: string } = {}) {
  const kind = opts.kind ?? 'spreadsheet';
  let c = await app.call('connectors.create', {
    projectId,
    kind,
    label: kind === 'spreadsheet' ? 'Suivi sur Nextcloud' : 'Agenda publié',
    remote: { kind: 'webdav', url: `${dav.url}${opts.path ?? PATH}`, auth: 'basic', username: 'alice' },
    ...(kind === 'spreadsheet' ? { spreadsheet: CONFIG } : { calendar: { calendarName: 'Projet', include: { actions: true, milestones: true, meetings: true } } }),
  });
  if (opts.secret !== false) c = await app.call('connectors.setSecret', { id: c.id, secret: PASSWORD });
  return c;
}
const action = (title: string, fields: Record<string, string> = {}) => app.call('items.create', { projectId, typeKey: 'action', title, fields });
const analyse = (id: string, choices?: SyncChoices) => app.call('connectors.analyse', { id, ...(choices ? { choices } : {}) });
const apply = (id: string, a: ConnectorAnalysis, choices?: SyncChoices) => app.call('connectors.apply', { id, fingerprint: a.fingerprint, ...(choices ? { choices } : {}) });
const writes = () => dav.log.filter((l) => l.method === 'PUT' || l.method === 'DELETE').length;

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });
}

describe('connexion WebDAV', () => {
  it('catalogue : WebDAV testé sur serveur simulé ; toute entrée non activable est « conçue » et jamais choisie', async () => {
    const cat = await app.call('connectors.catalog');
    expect(cat.find((c) => c.id === 'webdav')).toMatchObject({ statusLabel: 'à essayer avec votre compte', activatable: true, transport: 'network' });
    expect(cat.find((c) => c.id === 'file-spreadsheet')).toMatchObject({ statusLabel: 'à essayer sur ce poste' });
    // Témoin sans entrée nommée (tranche CF0) : il reste vrai quand une tranche rend une entrée activable.
    const designed = cat.filter((c) => !c.activatable);
    expect(designed.length).toBeGreaterThan(0);
    for (const c of designed) {
      expect(c, c.id).toMatchObject({ status: 'designed', statusLabel: 'conçu' });
      // Jamais choisie : une connexion de ce genre réseau est refusée à la création, avant toute requête.
      if ((REMOTE_KINDS as readonly string[]).includes(c.id)) {
        await expect(
          app.call('connectors.create', { projectId, kind: 'spreadsheet', label: c.label, remote: { kind: c.id as RemoteKind, url: `${dav.url}/dav/${c.id}/`, auth: 'none' }, spreadsheet: { ...CONFIG, direction: 'incoming' } }),
          c.id,
        ).rejects.toMatchObject({ code: 'VALIDATION' });
      }
    }
    expect(await app.call('connectors.list', { projectId })).toEqual([]);
    expect(dav.log).toEqual([]);
  });

  it('création contrôlée ; secret dans le coffre, jamais dans l’espace ; test sans écriture', async () => {
    await expect(
      app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'X', remote: { kind: 'webdav', url: 'http://192.0.2.1/dav/x.csv', auth: 'basic' }, spreadsheet: CONFIG }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    const noSecret = await connect({ secret: false });
    expect(noSecret).toMatchObject({ transport: 'webdav', fileName: 'suivi.csv', hasSecret: false, remote: { auth: 'basic', username: 'alice' } });
    const a = await analyse(noSecret.id);
    expect(a.problems.join(' ')).toMatch(/mot de passe d’application/);
    const c = await app.call('connectors.setSecret', { id: noSecret.id, secret: PASSWORD });
    expect(c.hasSecret).toBe(true);
    expect(JSON.stringify(c)).not.toContain(PASSWORD);
    const t = await app.call('connectors.testRemote', { id: c.id });
    expect(t).toMatchObject({ ok: true, error: null });
    expect(t.steps.at(-1)!.detail).toMatch(/Absent : il sera créé/);
    expect(writes()).toBe(0);
    await app.call('workspace.close');
    for (const f of filesUnder(wsDir)) expect(readFileSync(f).includes(Buffer.from(PASSWORD)), f).toBe(false);
  });

  it('accès refusé : test et analyse le disent, rien n’est écrit', async () => {
    const c = await connect();
    await app.call('connectors.setSecret', { id: c.id, secret: 'faux' });
    const t = await app.call('connectors.testRemote', { id: c.id });
    expect(t.ok).toBe(false);
    expect(t.error).toMatch(/accès refusé.*401/);
    expect((await analyse(c.id)).problems.join(' ')).toMatch(/accès refusé/);
    expect(writes()).toBe(0);
  });
});

describe('synchronisation par WebDAV (même moteur que les fichiers locaux)', () => {
  it('première synchronisation confirmée : analyse sans écriture, fichier créé sur le serveur, trace', async () => {
    const a1 = await action('Recenser les besoins', { responsable: 'Camille', echeance: '2026-10-01' });
    const c = await connect();
    const a = await analyse(c.id);
    expect(a).toMatchObject({ first: true, problems: [], file: { exists: false, fileName: 'suivi.csv' }, counts: { toFile: 1 } });
    expect(writes()).toBe(0);
    const sync = await apply(c.id, a);
    expect(sync).toMatchObject({ outcome: 'applied', mode: 'confirmed', policy: null, fileBefore: null, previousCopy: null });
    expect(sheet()).toEqual([
      ['Référence', 'Titre', 'Responsable', 'Échéance', 'Statut'],
      [a1.ref, 'Recenser les besoins', 'Camille', '01/10/2026', 'À faire'],
    ]);
    expect(dav.log.find((l) => l.method === 'PUT')!.headers['if-none-match']).toBe('*');
    expect((await analyse(c.id)).nothingToDo).toBe(true);
  });

  it('maître par champ, conflit tranché, ligne nouvelle ; PUT conditionnel ; version précédente conservée', async () => {
    const a1 = await action('Recenser les besoins', { echeance: '2026-10-01' });
    const a2 = await action('Choisir le prestataire', { echeance: '2026-10-10' });
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    await app.call('items.update', { id: a2.id, rev: a2.rev, fields: { echeance: '2026-10-12' } });
    editRemote((rows) => [rows[0]!, [a1.ref, 'Recenser les besoins', '', '15/10/2026', 'En cours'], [a2.ref, 'Choisir le prestataire', '', '20/10/2026', 'À faire'], ['', 'Former les agents', 'Dominique', '02/11/2026', 'À faire']]);
    const before = dav.files.get(PATH)!;
    const a = await analyse(c.id);
    const conflict = a.rows.find((r) => r.ref === a2.ref)!.changes[0]!;
    expect(conflict).toMatchObject({ direction: 'conflict', resolution: null });
    const choices = { conflicts: { [conflict.conflictId!]: 'file' as const } };
    const sync = await apply(c.id, await analyse(c.id, choices), choices);
    const items = await app.call('items.list', { projectId });
    expect(items.find((i) => i.id === a1.id)).toMatchObject({ state: 'en_cours', fields: { echeance: '2026-10-15' } });
    expect(items.find((i) => i.id === a2.id)!.fields.echeance).toBe('2026-10-20');
    const created = items.find((i) => i.title === 'Former les agents')!;
    expect(created.origin).toMatchObject({ kind: 'connector', connectionId: c.id, syncId: sync.id });
    expect(sheet().at(-1)).toEqual([created.ref, 'Former les agents', 'Dominique', '02/11/2026', 'À faire']);
    expect(readFileSync(join(wsDir, sync.previousCopy!))).toEqual(Buffer.from(before));
    expect(dav.log.filter((l) => l.method === 'PUT').at(-1)!.headers['if-match']).toMatch(/^"/);
  });

  it('modification sur le serveur après l’analyse : refus, rien n’est modifié ni écrasé', async () => {
    const a1 = await action('Recenser les besoins');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    await app.call('items.update', { id: a1.id, rev: a1.rev, title: 'Titre changé' });
    const a = await analyse(c.id);
    editRemote((rows) => [...rows, ['', 'Ajout concurrent', '', '', 'À faire']]);
    const remoteNow = dav.text(PATH);
    const writesBefore = writes();
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(dav.text(PATH)).toBe(remoteNow);
    expect(writes()).toBe(writesBefore);
    expect((await app.call('items.get', { id: a1.id })).title).toBe('Titre changé');
  });

  it('écriture refusée par le serveur (412 entre lecture et écriture) : rien n’est modifié, échec tracé, reprise', async () => {
    await action('Recenser les besoins');
    const c = await connect();
    const a = await analyse(c.id);
    const itemsBefore = await app.call('items.list', { projectId });
    dav.set({ failNext: { PUT: 412 } });
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/modifié sur le serveur/) });
    expect(dav.files.has(PATH)).toBe(false);
    expect(await app.call('items.list', { projectId })).toEqual(itemsBefore);
    const syncs = await app.call('connectors.syncs', { connectionId: c.id });
    expect(syncs[0]).toMatchObject({ outcome: 'failed', fileOutcome: 'intact' });
    expect((await apply(c.id, await analyse(c.id))).outcome).toBe('applied');
  });

  it('projet modifié pendant l’écriture distante : fichier distant remis en état, projet inchangé, échec tracé, reprise', async () => {
    const a1 = await action('Recenser les besoins');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    const previous = dav.text(PATH);
    await app.call('items.update', { id: a1.id, rev: a1.rev, title: 'Titre A' });
    const a = await analyse(c.id);
    // Pendant le PUT : une autre modification du projet (autre fenêtre, autre action).
    dav.set({ hooks: { PUT: async () => void (await app.call('items.update', { id: a1.id, rev: (await app.call('items.get', { id: a1.id })).rev, title: 'Titre B' })) } });
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(dav.text(PATH)).toBe(previous);
    expect((await app.call('items.get', { id: a1.id })).title).toBe('Titre B');
    const [failed] = await app.call('connectors.syncs', { connectionId: c.id });
    expect(failed).toMatchObject({ outcome: 'failed', fileOutcome: 'intact' });
    // Aucune copie orpheline de la version précédente.
    const copies = join(wsDir, 'files', 'connectors', c.id);
    expect(existsSync(copies) ? readdirSync(copies) : []).toEqual([]);
    const again = await analyse(c.id);
    expect((await apply(c.id, again)).outcome).toBe('applied');
    expect(sheet()[1]![1]).toBe('Titre B');
  });

  const outages: [string, Parameters<SimulatedWebdav['set']>[0], RegExp][] = [
    ['erreur du serveur', { failNext: { GET: 503 } }, /erreur du serveur \(503\)/],
    ['redirection', { redirect: true }, /redirection/],
  ];
  for (const [label, o, message] of outages) {
    it(`${label} à la lecture : cause lisible dans l’analyse, rien d’écrit, reprise`, async () => {
      await action('Recenser les besoins');
      const c = await connect();
      dav.set(o);
      const a = await analyse(c.id);
      expect(a.problems.join(' ')).toMatch(message);
      expect(a.rows).toEqual([]);
      // Panne ponctuelle : l'application relit le fichier, l'analyse montrée n'est plus la même → refus sans écriture.
      await expect(apply(c.id, a)).rejects.toMatchObject({ code: expect.stringMatching(/^(VALIDATION|CONFLICT)$/) });
      expect(writes()).toBe(0);
      dav.set({ redirect: false });
      const again = await analyse(c.id);
      expect(again.problems).toEqual([]);
      expect((await apply(c.id, again)).outcome).toBe('applied');
    });
  }

  it('serveur injoignable : cause lisible, rien de modifié', async () => {
    const other = await startSimulatedWebdav();
    const url = other.url;
    await other.close();
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Hors ligne', remote: { kind: 'webdav', url: `${url}${PATH}`, auth: 'none' }, spreadsheet: CONFIG });
    const a = await analyse(c.id);
    expect(a.problems.join(' ')).toMatch(/injoignable/);
    expect((await app.call('connectors.testRemote', { id: c.id })).ok).toBe(false);
  });

  it('serveur sans ETag : relecture avant écriture, fichier inchangé : écrit', async () => {
    dav.set({ noEtag: true });
    const a1 = await action('Recenser les besoins');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    await app.call('items.update', { id: a1.id, rev: a1.rev, title: 'Autre titre' });
    const a = await analyse(c.id);
    expect((await apply(c.id, a)).outcome).toBe('applied');
    expect(sheet()[1]![1]).toBe('Autre titre');
  });

  it('agenda ICS publié sur le serveur ; nouvel export sans changement : rien à écrire', async () => {
    await action('Recenser les besoins', { echeance: '2026-10-01' });
    const c = await connect({ kind: 'calendar', path: '/dav/equipe/projet.ics' });
    const a = await analyse(c.id);
    const sync = await apply(c.id, a);
    expect(sync.outcome).toBe('applied');
    expect(dav.text('/dav/equipe/projet.ics')).toMatch(/BEGIN:VCALENDAR[\s\S]*Recenser les besoins/);
    expect((await analyse(c.id)).nothingToDo).toBe(true);
  });

  it('retrait de la connexion : secret effacé du coffre, historique conservé', async () => {
    const c = await connect();
    const archived = await app.call('connectors.archive', { id: c.id, rev: c.rev, reason: 'Fin du projet' });
    expect(archived.hasSecret).toBe(false);
  });
});

describe('politique d’écriture (RC-01, RC-04)', () => {
  it('sans politique : `run` n’écrit rien', async () => {
    await action('A');
    const c = await connect();
    const r = await app.call('connectors.run', { id: c.id });
    expect(r).toMatchObject({ applied: false, sync: null });
    expect(r.reasons[0]).toMatch(/Aucune politique/);
    expect(writes()).toBe(0);
  });

  it('application par politique dans le périmètre accordé ; opérations sensibles et périmètre modifié renvoyés à la confirmation', async () => {
    const a1 = await action('Recenser les besoins', { echeance: '2026-10-01' });
    const a2 = await action('Choisir le prestataire', { echeance: '2026-10-10' });
    let c = await connect();
    c = await app.call('connectors.setPolicy', { id: c.id, rev: c.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: false } });
    expect(c.policy).toMatchObject({ mode: 'policy', configuredBy: 'Testeur', current: true });

    // Première synchronisation : premier envoi hors du poste → confirmation.
    let r = await app.call('connectors.run', { id: c.id });
    expect(r.applied).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/premier envoi de données hors du poste/);
    expect(writes()).toBe(0);
    await apply(c.id, r.analysis);

    // Modifications ordinaires dans le périmètre : appliquées sans confirmation, tracées comme telles.
    editRemote((rows) => rows.map((row) => (row[0] === a1.ref ? [row[0]!, row[1]!, row[2]!, '15/10/2026', 'En cours'] : row)));
    await app.call('items.update', { id: a2.id, rev: a2.rev, title: 'Choisir le prestataire retenu' });
    r = await app.call('connectors.run', { id: c.id });
    expect(r.applied, r.reasons.join(' ')).toBe(true);
    expect(r.sync).toMatchObject({ outcome: 'applied', mode: 'policy', policy: { configuredBy: 'Testeur' } });
    expect(await app.call('items.get', { id: a1.id })).toMatchObject({ state: 'en_cours', fields: { echeance: '2026-10-15' } });
    expect(sheet().find((row) => row[0] === a2.ref)![1]).toBe('Choisir le prestataire retenu');
    const events = await app.call('history.list', { projectId, limit: 10 });
    expect(events.find((e) => e.correlationId === r.sync!.id && e.entityKind === 'connector_sync')!.data).toMatchObject({ summary: expect.stringMatching(/sans confirmation selon la politique configurée par Testeur/), mode: 'policy' });

    // Création d'objet non autorisée par la politique : rien n'est écrit.
    editRemote((rows) => [...rows, ['', 'Nouvelle ligne', '', '', 'À faire']]);
    const itemsBefore = await app.call('items.list', { projectId });
    r = await app.call('connectors.run', { id: c.id });
    expect(r.applied).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/création d’objet : la politique ne l’autorise pas/);
    expect(await app.call('items.list', { projectId })).toEqual(itemsBefore);

    // Conflit (valeur modifiée des deux côtés) : jamais écrasé par la politique.
    editRemote((rows) => rows.filter((row) => row[1] !== 'Nouvelle ligne').map((row) => (row[0] === a2.ref ? [row[0]!, row[1]!, row[2]!, '20/10/2026', row[4]!] : row)));
    const fresh = await app.call('items.get', { id: a2.id });
    await app.call('items.update', { id: a2.id, rev: fresh.rev, fields: { echeance: '2026-10-12' } });
    r = await app.call('connectors.run', { id: c.id });
    expect(r.applied).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/conflit/);

    // Périmètre modifié (correspondances) : la politique ne s'applique plus sans être reconfirmée.
    c = await app.call('connectors.get', { id: c.id });
    c = await app.call('connectors.update', { id: c.id, rev: c.rev, spreadsheet: { ...CONFIG, fields: CONFIG.fields.map((f) => (f.target === 'field:echeance' ? { ...f, master: 'project' as const } : f)) } });
    expect(c.policy).toMatchObject({ mode: 'policy', current: false });
    r = await app.call('connectors.run', { id: c.id });
    expect(r.reasons.join(' ')).toMatch(/périmètre de la connexion/);

    // Retour à la confirmation.
    c = await app.call('connectors.setPolicy', { id: c.id, rev: c.rev, policy: { mode: 'confirm' } });
    expect(c.policy).toEqual({ mode: 'confirm' });
  });

  it('politique qui n’autorise pas l’écriture du fichier : refus lisible', async () => {
    const a1 = await action('A');
    let c = await connect();
    await apply(c.id, await analyse(c.id));
    c = await app.call('connectors.get', { id: c.id });
    c = await app.call('connectors.setPolicy', { id: c.id, rev: c.rev, policy: { mode: 'policy', toProject: true, toFile: false, createItems: false } });
    await app.call('items.update', { id: a1.id, rev: a1.rev, title: 'A bis' });
    const r = await app.call('connectors.run', { id: c.id });
    expect(r.applied).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/ligne réécrirait le fichier/);
  });
});

describe('relance 1 (revue du moment C)', () => {
  const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const XLSX = '/dav/equipe/suivi.xlsx';
  function workbookRows(bytes: Uint8Array, sheetName: string): string[][] {
    const zip = ZipReader.fromBytes(bytes);
    const parts = new Map(zip.entries.map((e) => [e.name, zip.read(e).toString('utf8')] as const));
    const { sheets, date1904 } = workbookSheets(parts.get('xl/workbook.xml')!, parts.get('xl/_rels/workbook.xml.rels')!);
    const sheet = sheets.find((x) => x.name === sheetName)!;
    const strings = parts.get('xl/sharedStrings.xml');
    const styles = parts.get('xl/styles.xml');
    return readXlsxSheet(parts.get(sheet.path)!, strings ? sharedStrings(strings) : [], styles ? dateStyles(styles) : new Set(), date1904).records.map((r) => r.cells);
  }

  it('B1 : classeur XLSX sur WebDAV, écriture distante lente (plus de 2 s entre passage à blanc et application) : création puis réécriture réussies', async () => {
    const a1 = await action('Recenser les besoins');
    let c = await app.call('connectors.create', {
      projectId,
      kind: 'spreadsheet',
      label: 'Classeur distant',
      remote: { kind: 'webdav', url: `${dav.url}${XLSX}`, auth: 'basic', username: 'alice' },
      spreadsheet: { ...CONFIG, sheet: 'Suivi' },
    });
    c = await app.call('connectors.setSecret', { id: c.id, secret: PASSWORD });
    dav.set({ hooks: { PUT: () => sleep(2500) } });
    const first = await apply(c.id, await analyse(c.id));
    expect(first.outcome).toBe('applied');
    expect(workbookRows(dav.files.get(XLSX)!, 'Suivi')[1]).toEqual([a1.ref, 'Recenser les besoins', '', '', 'À faire']);
    await app.call('items.update', { id: a1.id, rev: a1.rev, title: 'Recenser tous les besoins' });
    dav.set({ hooks: { PUT: () => sleep(2500) } });
    const second = await apply(c.id, await analyse(c.id));
    expect(second.outcome).toBe('applied');
    expect(workbookRows(dav.files.get(XLSX)!, 'Suivi')[1]![1]).toBe('Recenser tous les besoins');
    expect((await analyse(c.id)).nothingToDo).toBe(true);
  }, 30_000);

  it('C1 : corps de réponse trop lent → délai appliqué au corps, cause lisible, rien d’écrit', async () => {
    await action('A');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    const fresh = await app.call('connectors.get', { id: c.id });
    await app.call('connectors.update', { id: c.id, rev: fresh.rev, remote: { ...fresh.remote!, timeoutSeconds: 1 } });
    dav.set({ slowBodyMs: 2500 });
    const a = await analyse(c.id);
    expect(a.problems.join(' ')).toMatch(/n’a pas répondu entièrement dans le délai de 1 s/);
    dav.set({ slowBodyMs: 0 });
  }, 15_000);

  it('C2 : échec d’une application par politique tracé avec `mode: policy` et la provenance de la politique', async () => {
    const a1 = await action('A', { echeance: '2026-10-01' });
    let c = await connect();
    await apply(c.id, await analyse(c.id));
    c = await app.call('connectors.get', { id: c.id });
    c = await app.call('connectors.setPolicy', { id: c.id, rev: c.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: false } });
    await app.call('items.update', { id: a1.id, rev: a1.rev, title: 'A modifié' });
    dav.set({ failNext: { PUT: 500 } });
    await expect(app.call('connectors.run', { id: c.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    const [failed] = await app.call('connectors.syncs', { connectionId: c.id });
    expect(failed).toMatchObject({ outcome: 'failed', mode: 'policy', policy: { configuredBy: 'Testeur' } });
    const events = await app.call('history.list', { projectId, limit: 5 });
    expect(events.find((e) => e.entityId === failed!.id)!.data).toMatchObject({ mode: 'policy', summary: expect.stringMatching(/échouée.*application par la politique configurée par Testeur/) });
  });

  it('C3 et m7 : le secret n’apparaît ni dans les messages conservés, ni dans l’historique, la sauvegarde ou l’export', async () => {
    await action('A');
    const c = await connect();
    dav.set({ auth: 'basic:alice:autre-mot-de-passe' });
    const t = await app.call('connectors.testRemote', { id: c.id });
    expect(t.ok).toBe(false);
    await expect(apply(c.id, await analyse(c.id))).rejects.toBeTruthy();
    dav.set({ auth: `basic:alice:${PASSWORD}` });
    await apply(c.id, await analyse(c.id));
    const backup = join(env.root, 'sauvegarde.zip');
    await app.call('backup.create', { destination: backup });
    const exported = join(env.root, 'export.json');
    await app.call('backup.exportData', { destination: exported, password: 'mot-de-passe-de-test' });
    const visible = JSON.stringify([t, await app.call('connectors.syncs', { connectionId: c.id }), await app.call('history.list', { limit: 1000 }), await app.call('connectors.list')]);
    for (const fragment of [PASSWORD, PASSWORD.slice(0, 8), PASSWORD.slice(-8)]) expect(visible).not.toContain(fragment);
    // Export chiffré (SEC-01) : le secret n'apparaît ni dans l'enveloppe ni dans le contenu déchiffré.
    expect(readFileSync(exported).includes(Buffer.from(PASSWORD))).toBe(false);
    expect((await decryptPayload(exported, { password: 'mot-de-passe-de-test' })).plain.includes(Buffer.from(PASSWORD))).toBe(false);
    const zip = ZipReader.open(backup);
    try {
      for (const e of zip.entries) expect(zip.read(e).includes(Buffer.from(PASSWORD)), e.name).toBe(false);
    } finally {
      zip.close();
    }
    await app.call('workspace.close');
    for (const f of filesUnder(wsDir)) expect(readFileSync(f).includes(Buffer.from(PASSWORD)), f).toBe(false);
  });

  it('m2 : le secret ne suit pas un changement d’hôte ou d’identifiant ; un changement de chemin le garde', async () => {
    let c = await connect();
    c = await app.call('connectors.update', { id: c.id, rev: c.rev, remote: { ...c.remote!, url: `${dav.url}/dav/equipe/autre.csv` } });
    expect(c.hasSecret).toBe(true);
    c = await app.call('connectors.update', { id: c.id, rev: c.rev, remote: { ...c.remote!, url: `http://localhost:${new URL(dav.url).port}/dav/equipe/autre.csv` } });
    expect(c.hasSecret).toBe(false);
    c = await app.call('connectors.setSecret', { id: c.id, secret: PASSWORD });
    c = await app.call('connectors.update', { id: c.id, rev: c.rev, remote: { ...c.remote!, username: 'bob' } });
    expect(c.hasSecret).toBe(false);
  });

  it('m3 : la première synchronisation rappelle le serveur et l’envoi hors du poste', async () => {
    await action('A');
    const c = await connect();
    const a = await analyse(c.id);
    expect(a.warnings[0]).toMatch(/Première synchronisation avec le serveur 127\.0\.0\.1:\d+ \(sur ce poste\)/);
  });

  it('m4 : adresse avec un « % » isolé → erreur de validation lisible', async () => {
    await expect(
      app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'X', remote: { kind: 'webdav', url: `${dav.url}/dav/equipe/100%.csv`, auth: 'none' }, spreadsheet: CONFIG }),
    ).rejects.toMatchObject({ code: 'VALIDATION', details: expect.arrayContaining([expect.objectContaining({ message: expect.stringMatching(/« % » doit être suivi/) })]) });
  });
});

describe('relance 2 (revue du moment C de la relance 1)', () => {
  /** Arme un crochet sur la n-ième requête d'une méthode (1 = la prochaine). */
  const onNth = (method: string, n: number, fn: () => void | Promise<void>) => {
    const arm = (k: number): void => dav.set({ hooks: { [method]: k === 1 ? fn : (): void => arm(k - 1) } });
    arm(n);
  };

  it('R1-M-1 : changement d’hôte fait sur un autre poste → le secret de ce poste n’est jamais envoyé au nouvel hôte', async () => {
    await action('A');
    const c = await connect();
    await app.call('workspace.close');
    // Autre poste (autre coffre), même espace : l'adresse change d'origine.
    const other = env.makeApp();
    await other.call('workspace.open', { directory: wsDir });
    const seen = await other.call('connectors.get', { id: c.id });
    expect(seen.hasSecret).toBe(false);
    await other.call('connectors.update', { id: c.id, rev: seen.rev, remote: { ...seen.remote!, url: `http://localhost:${new URL(dav.url).port}${PATH}` } });
    await other.call('workspace.close');
    // Retour sur le premier poste : son secret est lié à l'ancienne origine.
    await app.call('workspace.open', { directory: wsDir });
    const back = await app.call('connectors.get', { id: c.id });
    expect(back).toMatchObject({ hasSecret: false, secretToReEnter: true });
    dav.log.length = 0;
    // D-1200 : l'adresse a changé sur un autre poste ; ce poste ne l'a pas choisie, il ne la contacte pas (ni lecture ni essai) et aucun secret ne part.
    await expect(analyse(c.id)).rejects.toMatchObject({ code: 'FORBIDDEN', details: { reason: 'connectorOtherStation' } });
    await expect(app.call('connectors.testRemote', { id: c.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(dav.log.filter((l) => l.headers.authorization)).toEqual([]);
    // Enregistrée de nouveau sur ce poste : l'adresse est désormais choisie ici ; le secret, lié à l'ancienne origine, reste à ressaisir.
    const reaffirm = await app.call('connectors.get', { id: c.id });
    await app.call('connectors.update', { id: c.id, rev: reaffirm.rev, label: reaffirm.label });
    expect((await app.call('connectors.get', { id: c.id })).secretToReEnter).toBe(true);
    const a = await analyse(c.id);
    expect(a.problems.join(' ')).toMatch(/saisi pour une autre adresse/);
    expect(dav.log.filter((l) => l.headers.authorization)).toEqual([]);
    // Ressaisi pour la nouvelle adresse : de nouveau envoyé.
    expect((await app.call('connectors.setSecret', { id: c.id, secret: PASSWORD })).hasSecret).toBe(true);
    expect((await app.call('connectors.testRemote', { id: c.id })).ok).toBe(true);
  });

  it('R1-M-2 : authentification par jeton — test, analyse, application ; jeton absent de l’espace', async () => {
    const TOKEN = 'jeton-simule-ABCDEFGHIJ-0123';
    dav.set({ auth: `bearer:${TOKEN}` });
    await action('A');
    let c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Jeton', remote: { kind: 'webdav', url: `${dav.url}${PATH}`, auth: 'bearer' }, spreadsheet: CONFIG });
    expect((await analyse(c.id)).problems.join(' ')).toMatch(/Aucun jeton/);
    c = await app.call('connectors.setSecret', { id: c.id, secret: TOKEN });
    expect((await app.call('connectors.testRemote', { id: c.id })).ok).toBe(true);
    expect((await apply(c.id, await analyse(c.id))).outcome).toBe('applied');
    expect(dav.log.find((l) => l.method === 'PUT')!.headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(JSON.stringify(await app.call('history.list', { limit: 1000 }))).not.toContain(TOKEN);
    await app.call('workspace.close');
    for (const f of filesUnder(wsDir)) expect(readFileSync(f).includes(Buffer.from(TOKEN)), f).toBe(false);
  });

  it('R1-M-5 : serveur sans ETag, modification sur le serveur entre la lecture et l’écriture → détectée à la relecture, rien d’écrit', async () => {
    dav.set({ noEtag: true });
    const a1 = await action('A');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    await app.call('items.update', { id: a1.id, rev: a1.rev, title: 'A bis' });
    const a = await analyse(c.id);
    // 1er GET : lecture de l'application ; 2e GET : relecture juste avant l'écriture (le fichier vient d'être modifié).
    onNth('GET', 2, () => editRemote((rows) => [...rows, ['', 'Ajout concurrent', '', '', 'À faire']]));
    const writes0 = writes();
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/modifié depuis sa lecture/) });
    expect(writes()).toBe(writes0);
    expect(dav.text(PATH)).toContain('Ajout concurrent');
    expect((await app.call('items.get', { id: a1.id })).title).toBe('A bis');
  });

  it('R1-M-4 : sans ETag, remise en état seulement si le fichier distant est encore celui écrit', async () => {
    dav.set({ noEtag: true });
    const a1 = await action('A');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    await app.call('items.update', { id: a1.id, rev: (await app.call('items.get', { id: a1.id })).rev, title: 'Titre A' });
    const a = await analyse(c.id);
    // Pendant l'écriture, le projet change (échec après l'écriture) ; puis, avant la remise en état, quelqu'un modifie le fichier.
    dav.set({ hooks: { PUT: async () => void (await app.call('items.update', { id: a1.id, rev: (await app.call('items.get', { id: a1.id })).rev, title: 'Titre B' })) } });
    onNth('GET', 3, () => editRemote((rows) => [...rows, ['', 'Modifié entre-temps', '', '', 'À faire']]));
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'INTERNAL', message: expect.stringMatching(/n’a pas été remis en état, pour ne pas écraser cette modification/) });
    expect(dav.text(PATH)).toContain('Modifié entre-temps');
  });

  it('R1-M-6 : serveur changé depuis la dernière synchronisation appliquée → rappel avant confirmation', async () => {
    await action('A');
    let c = await connect();
    await apply(c.id, await analyse(c.id));
    c = await app.call('connectors.get', { id: c.id });
    c = await app.call('connectors.update', { id: c.id, rev: c.rev, remote: { ...c.remote!, url: `http://localhost:${new URL(dav.url).port}${PATH}` } });
    await app.call('connectors.setSecret', { id: c.id, secret: PASSWORD });
    const a = await analyse(c.id);
    expect(a.warnings[0]).toMatch(/Serveur changé depuis la dernière synchronisation avec le serveur localhost:\d+/);
  });

  it('R1-M-7 : changer le délai ne change pas le périmètre accordé à la politique', async () => {
    let c = await connect();
    c = await app.call('connectors.setPolicy', { id: c.id, rev: c.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: false } });
    c = await app.call('connectors.update', { id: c.id, rev: c.rev, remote: { ...c.remote!, timeoutSeconds: 45 } });
    expect(c.policy).toMatchObject({ mode: 'policy', current: true });
  });
});

describe('mission 2 : correctifs courts (R3-K, R2-M)', () => {

  it('R3-K (demande 4) : tableur sans correspondances ou agenda sans événements → VALIDATION expliquée, jamais INTERNAL', async () => {
    await expect(app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'X', filePath: join(env.root, 'x.csv') })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/correspondances/) });
    await expect(app.call('connectors.create', { projectId, kind: 'calendar', label: 'Y', filePath: join(env.root, 'y.ics') })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/événements/) });
  });

  it('R2-M-1 : sans ETag, fichier distant inchangé depuis l’écriture → version précédente remise en place, rien de modifié', async () => {
    dav.set({ noEtag: true });
    const a1 = await action('A');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    const previous = dav.text(PATH);
    await app.call('items.update', { id: a1.id, rev: a1.rev, title: 'Titre A' });
    const a = await analyse(c.id);
    dav.set({ hooks: { PUT: async () => void (await app.call('items.update', { id: a1.id, rev: (await app.call('items.get', { id: a1.id })).rev, title: 'Titre B' })) } });
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(dav.text(PATH)).toBe(previous);
    const [failed] = await app.call('connectors.syncs', { connectionId: c.id });
    expect(failed).toMatchObject({ outcome: 'failed', fileOutcome: 'intact' });
  });

  it('R2-M-2 et R2-M-6 : identifiant ou mode d’authentification changé sur un autre poste → secret de ce poste à ressaisir, jamais envoyé', async () => {
    const c = await connect();
    for (const change of [{ username: 'bob' }, { auth: 'bearer' as const }]) {
      await app.call('workspace.close');
      const other = env.makeApp();
      await other.call('workspace.open', { directory: wsDir });
      const seen = await other.call('connectors.get', { id: c.id });
      await other.call('connectors.update', { id: c.id, rev: seen.rev, remote: { ...seen.remote!, ...change } });
      await other.call('workspace.close');
      await app.call('workspace.open', { directory: wsDir });
      expect(await app.call('connectors.get', { id: c.id })).toMatchObject({ hasSecret: false, secretToReEnter: true });
      dav.log.length = 0;
      expect((await app.call('connectors.testRemote', { id: c.id })).ok).toBe(false);
      expect(dav.log.filter((l) => l.headers.authorization)).toEqual([]);
      // Remise dans l'état de départ pour le cas suivant.
      await app.call('workspace.close');
      const again = env.makeApp();
      await again.call('workspace.open', { directory: wsDir });
      const cur = await again.call('connectors.get', { id: c.id });
      await again.call('connectors.update', { id: c.id, rev: cur.rev, remote: { ...cur.remote!, username: 'alice', auth: 'basic' } });
      await again.call('workspace.close');
      await app.call('workspace.open', { directory: wsDir });
      expect((await app.call('connectors.get', { id: c.id })).hasSecret).toBe(true);
    }
  });
});

describe('connexion gardée ouverte coupée par le serveur (recette Windows 38948936384)', () => {
  /** Serveurs propres à ces essais, fermés à la fin seulement : leurs ports restent pris (aucune origine réutilisée). */
  const extra: SimulatedWebdav[] = [];
  afterAll(async () => {
    for (const s of extra) await s.close();
  });
  // Codes d'une coupure avant toute réponse, ceux que la lecture reprend (`remote.ts`). Un autre code sous un autre
  // système ferait échouer ces essais en le nommant (diagnostic fermé : un code système, aucune valeur du poste).
  const CUT = /injoignable \((ECONNRESET|EPIPE|UND_ERR_SOCKET)\)/;

  it('lecture sur une connexion réutilisée coupée avant toute réponse : une seule reprise, analyse juste, rien d’écrit', async () => {
    await action('Recenser les besoins');
    let c = await connect();
    c = await app.call('connectors.setPolicy', { id: c.id, rev: c.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: false } });
    // Échange abouti : la connexion reste ouverte (keep-alive), la lecture suivante la réutilise.
    expect((await app.call('connectors.testRemote', { id: c.id })).ok).toBe(true);
    dav.log.length = 0;
    dav.set({ failNext: { GET: 'reset' } });
    const r = await app.call('connectors.run', { id: c.id });
    expect(r.analysis.problems).toEqual([]);
    expect(r.applied).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/premier envoi de données hors du poste/);
    // La lecture coupée (sur la connexion réutilisée), puis sa reprise unique.
    expect(dav.log.map((l) => l.method)).toEqual(['GET', 'GET']);
    expect(dav.log[0]!.reused).toBe(true);
    expect(writes()).toBe(0);
  });

  it('écriture coupée de la même façon : jamais renvoyée, échec dit et tracé, rien d’écrit ; reprise par la personne', async () => {
    await action('Recenser les besoins');
    const c = await connect();
    const a = await analyse(c.id);
    const itemsBefore = await app.call('items.list', { projectId });
    dav.log.length = 0;
    dav.set({ failNext: { PUT: 'reset' } });
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(CUT) });
    expect(dav.log.filter((l) => l.method === 'PUT')).toHaveLength(1);
    expect(dav.files.has(PATH)).toBe(false);
    expect(await app.call('items.list', { projectId })).toEqual(itemsBefore);
    expect((await app.call('connectors.syncs', { connectionId: c.id }))[0]).toMatchObject({ outcome: 'failed', fileOutcome: 'intact' });
    expect((await apply(c.id, await analyse(c.id))).outcome).toBe('applied');
  });

  it('premier échange avec un serveur, coupé : jamais repris, cause dite', async () => {
    const fresh = await startSimulatedWebdav({ failNext: { PROPFIND: 'reset' } });
    extra.push(fresh);
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Neuf', remote: { kind: 'webdav', url: `${fresh.url}${PATH}`, auth: 'none' }, spreadsheet: CONFIG });
    const t = await app.call('connectors.testRemote', { id: c.id });
    expect(t.ok).toBe(false);
    expect(t.error).toMatch(CUT);
    expect(fresh.log.map((l) => [l.method, l.reused])).toEqual([['PROPFIND', false]]);
  });

  it('course réelle : processus occupé au-delà de la fermeture d’une connexion inactive par le serveur, lecture reprise une fois', async () => {
    // Le serveur ferme une connexion inactive après 300 ms (il en annonce 60 s) ; le processus est occupé par un
    // travail synchrone (base, `icacls` sous Windows…) jusqu'après cette fermeture, puis lit aussitôt : la requête part
    // sur la connexion gardée et le serveur la ferme sans l'avoir lue (RST). Le point de départ de la lecture (après
    // une réponse, un délai ou `setImmediate`) décide, selon la version de undici, si la requête part avant la fermeture.
    const busy = (ms: number) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        /* travail synchrone : la boucle d'événements ne tourne pas */
      }
    };
    const starts: [string, () => Promise<void>][] = [
      ['après une réponse', async () => undefined],
      ['après un délai', () => new Promise<void>((r) => setTimeout(r, 1))],
      ['après setImmediate', () => new Promise<void>((r) => setImmediate(r))],
    ];
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const resumed: string[] = [];
    try {
      for (const [label, start] of starts) {
        const srv = await startSimulatedWebdav({ idleCloseMs: 300 });
        extra.push(srv);
        srv.put(PATH, 'Référence;Titre\n');
        const remote = { kind: 'webdav' as const, url: `${srv.url}${PATH}`, auth: 'none' as const };
        const calls = () => fetchSpy.mock.calls.filter(([u]) => String(u).startsWith(srv.url)).length;
        await remoteGet(remote, null);
        await start();
        busy(srv.idleDeadlineMs! + 200);
        const before = calls();
        const got: RemoteSnapshot | Error = await remoteGet(remote, null).catch((e: Error) => e);
        expect(got instanceof Error ? got.message : null, label).toBeNull();
        expect((got as RemoteSnapshot).bytes, label).toEqual(srv.files.get(PATH));
        expect(calls() - before, label).toBeLessThanOrEqual(2);
        if (calls() - before === 2) resumed.push(label);
      }
    } finally {
      fetchSpy.mockRestore();
    }
    // La course a bien eu lieu au moins une fois : sinon l'essai ne prouverait rien.
    expect(resumed.length, 'aucune course reproduite').toBeGreaterThan(0);
  }, 30_000);
});
