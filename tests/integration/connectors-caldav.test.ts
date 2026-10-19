/**
 * Chantier M, mission 4 (b) — connecteur **CalDAV** (RFC 4791) de l'agenda sortant, contre un serveur CalDAV simulé
 * local (aucun identifiant réel ; R-26 : jamais « vérifié » sans compte réel). Preuve de l'état « testé sur serveur
 * simulé » de `caldav` (`src/core/connectors/catalog.ts`). Vérifie : création contrôlée (agenda seulement, collection),
 * test sans écriture, première publication (une ressource par événement, créations conditionnelles), nouvel export sans
 * changement, modification d'un seul événement (If-Match), retrait (DELETE conditionnel), événements d'autres sources
 * jamais modifiés ni supprimés, événement modifié dans l'agenda signalé puis remplacé, modification concurrente
 * refusée et écritures du passage défaites, serveur sans ETag refusé, accès refusé, secret hors de l'espace.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ConnectorAnalysis } from '../../src/core/contracts/api/connectors';
import { parseIcs } from '../../src/core/connectors/ics';
import { startSimulatedCaldav, type SimulatedCaldav } from '../helpers/simulated/caldav-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const PASSWORD = 'mot-de-passe-application-CALDAV-SIMULE';
const COLL = '/cal/equipe/projet/';
let cal: SimulatedCaldav;
let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;

beforeAll(async () => {
  cal = await startSimulatedCaldav();
});
afterAll(() => cal.close());

beforeEach(async () => {
  cal.resources.clear();
  cal.log.length = 0;
  cal.set({ auth: `basic:alice:${PASSWORD}`, failNext: {}, noEtag: false, plainCollections: ['/cal/equipe/fichiers/'], hooks: {}, extraHrefs: [] });
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

async function connect(opts: { secret?: boolean; path?: string } = {}) {
  let c = await app.call('connectors.create', {
    projectId,
    kind: 'calendar',
    label: 'Agenda CalDAV',
    remote: { kind: 'caldav', url: `${cal.url}${opts.path ?? COLL}`, auth: 'basic', username: 'alice' },
    calendar: { calendarName: 'Projet', include: { actions: true, milestones: true, meetings: true } },
  });
  if (opts.secret !== false) c = await app.call('connectors.setSecret', { id: c.id, secret: PASSWORD });
  return c;
}
const action = (title: string, fields: Record<string, string> = {}) => app.call('items.create', { projectId, typeKey: 'action', title, fields });
const analyse = (id: string) => app.call('connectors.analyse', { id });
const apply = (id: string, a: ConnectorAnalysis) => app.call('connectors.apply', { id, fingerprint: a.fingerprint });
const writes = () => cal.log.filter((l) => l.method === 'PUT' || l.method === 'DELETE');
const owned = () => [...cal.resources.keys()].filter((k) => k.includes('%40project-os') || k.includes('@project-os')).sort();
const eventOf = (path: string) => parseIcs(cal.text(path)!).events[0]!;

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });
}

describe('connecteur CalDAV', () => {
  it('catalogue : CalDAV testé sur serveur simulé, activable ; toute entrée non activable est « conçue »', async () => {
    const cat = await app.call('connectors.catalog');
    expect(cat.find((c) => c.id === 'caldav')).toMatchObject({ statusLabel: 'testé sur serveur simulé', activatable: true, transport: 'network' });
    // Témoin sans entrée nommée (tranche CF0) : il reste vrai quand une tranche rend une entrée activable.
    const designed = cat.filter((c) => !c.activatable);
    expect(designed.length).toBeGreaterThan(0);
    for (const c of designed) expect(c, c.id).toMatchObject({ status: 'designed', statusLabel: 'conçu' });
  });

  it('création contrôlée : agenda seulement, collection terminée par « / » ; test sans écriture', async () => {
    await expect(
      app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'X', remote: { kind: 'caldav', url: `${cal.url}${COLL}`, auth: 'none' }, spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] } }),
    ).rejects.toMatchObject({ code: 'VALIDATION', details: expect.arrayContaining([expect.objectContaining({ message: expect.stringMatching(/porte un agenda/) })]) });
    await expect(
      app.call('connectors.create', { projectId, kind: 'calendar', label: 'Y', remote: { kind: 'caldav', url: `${cal.url}/cal/equipe/projet`, auth: 'none' }, calendar: { calendarName: 'P', include: { actions: true, milestones: false, meetings: false } } }),
    ).rejects.toMatchObject({ code: 'VALIDATION', details: expect.arrayContaining([expect.objectContaining({ message: expect.stringMatching(/terminée par « \/ »/) })]) });
    const c = await connect();
    expect(c).toMatchObject({ transport: 'webdav', remote: { kind: 'caldav', auth: 'basic', username: 'alice' }, hasSecret: true });
    const t = await app.call('connectors.testRemote', { id: c.id });
    expect(t).toMatchObject({ ok: true, error: null });
    expect(t.steps.at(-1)!.detail).toMatch(/Collection d’agenda accessible/);
    const plain = await connect({ path: '/cal/equipe/fichiers/' });
    expect((await app.call('connectors.testRemote', { id: plain.id })).steps.at(-1)).toMatchObject({ ok: false, detail: expect.stringMatching(/pas une collection d’agenda/) });
    const absent = await connect({ path: '/cal/equipe/absent/' });
    expect((await app.call('connectors.testRemote', { id: absent.id })).steps.at(-1)).toMatchObject({ ok: false, detail: expect.stringMatching(/absente/) });
    expect(writes()).toHaveLength(0);
  });

  it('première publication : une ressource par événement (If-None-Match), puis rien à écrire ; secret hors de l’espace', async () => {
    await action('Recenser les besoins', { echeance: '2026-10-01' });
    await action('Valider le cahier des charges', { echeance: '2026-11-15' });
    const c = await connect();
    const a = await analyse(c.id);
    expect(a.problems).toEqual([]);
    expect(a.first).toBe(true);
    const sync = await apply(c.id, a);
    expect(sync.outcome).toBe('applied');
    expect(owned()).toHaveLength(2);
    for (const p of owned()) {
      expect(p.startsWith(COLL)).toBe(true);
      const parsed = parseIcs(cal.text(p)!);
      expect(parsed.problems).toEqual([]);
      expect(parsed.events).toHaveLength(1);
    }
    expect(owned().map(eventOf).map((e) => [e.summary, e.date]).sort()).toEqual([
      ['A-1 — Recenser les besoins', '2026-10-01'],
      ['A-2 — Valider le cahier des charges', '2026-11-15'],
    ]);
    expect(writes().every((w) => w.method === 'PUT' && w.headers['if-none-match'] === '*')).toBe(true);
    cal.log.length = 0;
    const again = await analyse(c.id);
    expect(again.nothingToDo).toBe(true);
    expect(again.file.changedOutside).toBe(false);
    await app.call('workspace.close');
    for (const f of filesUnder(wsDir)) expect(readFileSync(f).includes(Buffer.from(PASSWORD)), f).toBe(false);
  });

  it('modification d’un seul objet : un seul PUT (If-Match) ; retrait : DELETE conditionnel ; autres sources intactes', async () => {
    const a1 = await action('Recenser les besoins', { echeance: '2026-10-01' });
    await action('Valider le cahier des charges', { echeance: '2026-11-15' });
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    const foreign = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Autre//FR\r\nBEGIN:VEVENT\r\nUID:reunion-externe@autre\r\nDTSTART:20261005T090000Z\r\nSUMMARY:Réunion externe\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
    cal.put(`${COLL}externe.ics`, foreign);
    await app.call('items.update', { id: a1.id, rev: a1.rev, fields: { echeance: '2026-10-08' } });
    cal.log.length = 0;
    const a = await analyse(c.id);
    expect(a.warnings.join('\n')).toMatch(/1 événement\(s\) d’autres sources dans l’agenda : lus, jamais modifiés ni supprimés/);
    await apply(c.id, a);
    expect(writes()).toHaveLength(1);
    expect(writes()[0]).toMatchObject({ method: 'PUT', headers: expect.objectContaining({ 'if-match': expect.any(String) }) });
    expect(owned().map(eventOf).find((e) => e.summary.endsWith('Recenser les besoins'))!.date).toBe('2026-10-08');
    expect(cal.text(`${COLL}externe.ics`)).toBe(foreign);
    // Retrait : l'objet supprimé disparaît de l'agenda par un DELETE conditionnel ; l'événement externe reste.
    const cur = (await app.call('items.list', { projectId })).find((i: { title: string }) => i.title === 'Recenser les besoins')!;
    await app.call('items.delete', { id: cur.id, rev: cur.rev });
    cal.log.length = 0;
    await apply(c.id, await analyse(c.id));
    expect(writes()).toHaveLength(1);
    expect(writes()[0]).toMatchObject({ method: 'DELETE', headers: expect.objectContaining({ 'if-match': expect.any(String) }) });
    expect(owned().map(eventOf).map((e) => e.summary)).toEqual(['A-2 — Valider le cahier des charges']);
    expect(cal.text(`${COLL}externe.ics`)).toBe(foreign);
  });

  it('événement de Project OS modifié dans l’agenda : signalé (non repris), puis remplacé', async () => {
    await action('Recenser les besoins', { echeance: '2026-10-01' });
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    const [path] = owned();
    cal.put(path!, cal.text(path!)!.replace('DTSTART;VALUE=DATE:20261001', 'DTSTART;VALUE=DATE:20261003'));
    const a = await analyse(c.id);
    expect(a.warnings.join('\n')).toMatch(/1 événement\(s\) de Project OS modifié\(s\) dans l’agenda depuis le dernier export \(« A-1 — Recenser les besoins » le 2026-10-03\)[\s\S]*ne sont pas reprises/);
    expect(a.file.changedOutside).toBe(true);
    const items = await app.call('items.list', { projectId });
    expect(items[0]!.fields.echeance).toBe('2026-10-01'); // rien de repris dans Project OS
    await apply(c.id, a);
    expect(eventOf(path!).date).toBe('2026-10-01');
  });

  it('modification concurrente pendant l’écriture : refus (412), écritures du passage défaites, rien dans le projet', async () => {
    const a1 = await action('Recenser les besoins', { echeance: '2026-10-01' });
    const a2 = await action('Valider le cahier des charges', { echeance: '2026-11-15' });
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    const before = new Map([...cal.resources].map(([k, v]) => [k, Buffer.from(v).toString('utf8')]));
    await app.call('items.update', { id: a1.id, rev: a1.rev, fields: { echeance: '2026-10-02' } });
    await app.call('items.update', { id: a2.id, rev: a2.rev, fields: { echeance: '2026-11-16' } });
    const a = await analyse(c.id);
    // Le deuxième PUT trouve une ressource modifiée par un autre agenda entre la lecture et l'écriture.
    const second = owned().find((p) => eventOf(p).summary.endsWith('Valider le cahier des charges'))!;
    cal.set({ failNext: { 'PUT#2': 412 } });
    cal.log.length = 0;
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/412/) });
    expect(writes().filter((w) => w.method === 'PUT')).toHaveLength(3); // deux écritures, puis la remise en état de la première
    // Le premier événement écrit a été remis dans son état d'avant (If-Match sur l'ETag écrit).
    for (const [k, v] of before) expect(cal.text(k), k).toBe(v);
    expect(eventOf(second).date).toBe('2026-11-15');
    const syncs = await app.call('connectors.syncs', { connectionId: c.id });
    expect(syncs[0]).toMatchObject({ outcome: 'failed' });
  });

  it('serveur sans ETag : refusé avant toute écriture ; accès refusé : dit, rien écrit', async () => {
    await action('Recenser les besoins', { echeance: '2026-10-01' });
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    cal.set({ noEtag: true });
    cal.log.length = 0;
    const a = await analyse(c.id);
    expect(a.problems.join(' ')).toMatch(/ne donne pas d’ETag/);
    expect(writes()).toHaveLength(0);
    cal.set({ noEtag: false });
    await app.call('connectors.setSecret', { id: c.id, secret: 'faux' });
    const b = await analyse(c.id);
    expect(b.problems.join(' ')).toMatch(/accès refusé par le serveur \(401\)/);
    expect(writes()).toHaveLength(0);
  });
});

describe('import .ics (fichier local) : lecture et rapport, rien de repris', () => {
  it('événement de Project OS modifié et événement d’une autre source signalés ; objets inchangés ; fichier remplacé à l’application', async () => {
    await action('Recenser les besoins', { echeance: '2026-10-01' });
    const file = join(env.root, 'agenda.ics');
    const c = await app.call('connectors.create', { projectId, kind: 'calendar', label: 'Agenda fichier', filePath: file, calendar: { calendarName: 'Projet', include: { actions: true, milestones: true, meetings: true } } });
    await apply(c.id, await analyse(c.id));
    const edited = readFileSync(file, 'utf8')
      .replace('DTSTART;VALUE=DATE:20261001', 'DTSTART;VALUE=DATE:20261004')
      .replace('END:VCALENDAR', 'BEGIN:VEVENT\r\nUID:autre@ailleurs\r\nDTSTART;VALUE=DATE:20261009\r\nSUMMARY:Autre\r\nEND:VEVENT\r\nEND:VCALENDAR');
    writeFileSync(file, edited);
    const a = await analyse(c.id);
    const w = a.warnings.join('\n');
    expect(w).toMatch(/1 événement\(s\) de Project OS modifié\(s\) dans l’agenda[\s\S]*« A-1 — Recenser les besoins » le 2026-10-04/);
    expect(w).toMatch(/1 événement\(s\) d’autres sources dans le fichier : il est remplacé/);
    expect((await app.call('items.list', { projectId }))[0]!.fields.echeance).toBe('2026-10-01');
    await apply(c.id, a);
    const after = parseIcs(readFileSync(file, 'utf8'));
    expect(after.events.map((e) => [e.summary, e.date])).toEqual([['A-1 — Recenser les besoins', '2026-10-01']]);
  });
});

describe('MC10-M-1 : adresses désignées par le serveur', () => {
  it('ressource d’une autre origine (même poste) : refusée avant tout envoi, le secret ne part pas', async () => {
    const other = await startSimulatedCaldav();
    try {
      await action('Recenser les besoins', { echeance: '2026-10-01' });
      const c = await connect();
      cal.set({ extraHrefs: [`${other.url}/vol.ics`] });
      const a = await analyse(c.id);
      expect(a.problems.join(' ')).toMatch(/adresse refusée \(autre serveur/);
      expect(other.log).toEqual([]);
      expect(writes()).toHaveLength(0);
    } finally {
      await other.close();
    }
  });

  it('adresse http vers un autre poste (liaison non accordée) : refusée, aucune requête', async () => {
    const c = await connect();
    cal.set({ extraHrefs: ['http://10.0.0.9/cal/equipe/projet/x.ics'] });
    const a = await analyse(c.id);
    expect(a.problems.join(' ')).toMatch(/adresse refusée \(autre serveur « http:\/\/10\.0\.0\.9 »\)/);
  });

  it('ressource hors de la collection (même serveur) : ni lue ni supprimée ; adresse mal formée : message clair', async () => {
    await action('Recenser les besoins', { echeance: '2026-10-01' });
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    cal.collections.add('/cal/equipe/autre/');
    cal.put('/cal/equipe/autre/y@project-os.ics', 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:y@project-os\r\nDTSTART;VALUE=DATE:20261001\r\nSUMMARY:Autre\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n');
    cal.set({ extraHrefs: ['/cal/equipe/autre/y@project-os.ics', '/cal/equipe/projet/../autre/y@project-os.ics'] });
    cal.log.length = 0;
    const a = await analyse(c.id);
    expect(a.problems.join(' ')).toMatch(/adresse refusée \(hors de la collection configurée\)/);
    await expect(apply(c.id, a)).rejects.toBeTruthy();
    expect(cal.log.filter((l) => l.path.startsWith('/cal/equipe/autre/'))).toEqual([]);
    expect(cal.text('/cal/equipe/autre/y@project-os.ics')).not.toBeNull();
    cal.set({ extraHrefs: ['/cal/equipe/projet/%E0%A4%A.ics'] });
    expect((await analyse(c.id)).problems.join(' ')).toMatch(/adresse\(s\) de ressource mal formée\(s\)/);
    cal.set({ extraHrefs: ['/cal/equipe/projet/&#99999999;.ics'] });
    expect((await analyse(c.id)).problems.join(' ')).not.toMatch(/RangeError|Invalid code point/);
  });
});

describe('titre modifié dans l’agenda (MP10)', () => {
  it('signalé comme modification de l’agenda, puis remplacé', async () => {
    await action('Recenser les besoins', { echeance: '2026-10-01' });
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    const [path] = owned();
    cal.put(path!, cal.text(path!)!.replace('SUMMARY:A-1 — Recenser les besoins', 'SUMMARY:Titre changé ailleurs'));
    const a = await analyse(c.id);
    expect(a.warnings.join('\n')).toMatch(/1 événement\(s\) de Project OS modifié\(s\) dans l’agenda[\s\S]*« Titre changé ailleurs »/);
    await apply(c.id, a);
    expect(eventOf(path!).summary).toBe('A-1 — Recenser les besoins');
  });
});

describe('MA4 : identifiant dans une adresse désignée', () => {
  it('même serveur mais identifiant dans l’adresse : refusée, aucune requête', async () => {
    const c = await connect();
    const port = new URL(cal.url).port;
    cal.set({ extraHrefs: [`http://pirate:x@127.0.0.1:${port}/cal/equipe/projet/x.ics`] });
    cal.log.length = 0;
    const a = await analyse(c.id);
    expect(a.problems.join(' ')).toMatch(/adresse refusée \(identifiant dans l’adresse\)/);
    expect(cal.log.filter((l) => l.method === 'GET')).toEqual([]);
  });
});
