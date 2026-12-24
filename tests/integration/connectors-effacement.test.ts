/**
 * Effacement définitif et connecteurs (D-326, D-379, D-586) : un projet s'efface avec ses liaisons, jalons compris, et ses clés du
 * coffre ; un élément effacé reste reconnu dans l'agenda et dans l'outil, sans rien garder de son contenu.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AgendaChoices } from '../../src/core/connectors/agenda/plan';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startAgendaCaldav, type AgendaCaldav } from '../helpers/simulated/agenda-caldav';

let env: TestEnv;
let app: BackendApp;
let dav: AgendaCaldav;
let store: MemorySecretStore;

beforeEach(async () => {
  dav = await startAgendaCaldav();
  env = testEnv();
  store = new MemorySecretStore();
  app = env.makeApp({ secrets: store, clock: () => new Date('2026-11-02T08:00:00.000Z') });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(async () => {
  env.cleanup();
  await dav.close();
});

const db = () => app.requireSession().db;
const newProject = async (methodKey: string) => (await app.call('projects.create', { name: 'Refonte intranet', methodKey })).id;
const agendaOf = (projectId: string) =>
  app.call('connectors.agendaCreate', {
    projectId, provider: 'caldav', server: { url: dav.url, auth: 'basic', username: dav.username }, secret: dav.password, calendarId: dav.calendar, label: 'Agenda commun',
    include: { actions: true, meetings: true, milestones: true }, proposeNew: true, backDays: 7, aheadDays: 90,
  });
const analyse = (id: string) => app.call('connectors.agendaAnalyse', { id });
const exchange = async (id: string, choices: AgendaChoices = {}) => {
  const a = await analyse(id);
  return app.call('connectors.agendaApply', { id, fingerprint: a.fingerprint, choices, consent: true });
};
const action = (projectId: string, title: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: { echeance: '2026-11-12' } });
const eraseItem = async (projectId: string, id: string) => {
  await app.call('items.delete', { id, rev: (await app.call('items.get', { id })).rev });
  await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id }] });
};
const eraseProject = async (id: string) => {
  await app.call('projects.delete', { id, rev: (await app.call('projects.get', { id })).project.rev });
  return app.call('trash.purgeProject', { projectId: id, confirmName: 'Refonte intranet' });
};
const plan = async (projectId: string, plannedEnd: string) => {
  const phase = (await app.call('phases.overview', { projectId })).phases[0]!;
  await app.call('phases.plan', { projectId, phaseKey: phase.key, plannedEnd, previousPlannedEnd: phase.plannedEnd });
};

describe('projet effacé définitivement', () => {
  it('un jalon suivi dans un agenda, ou exporté, ne l’empêche pas ; aucun lien ne reste', async () => {
    const projectId = await newProject('builtin.phases');
    await plan(projectId, '2026-11-20');
    const c = await agendaOf(projectId);
    expect((await exchange(c.id)).counts.done).toBe(1);
    const ics = await app.call('connectors.create', { projectId, kind: 'calendar', label: 'Export', filePath: join(env.root, 'agenda.ics'), calendar: { calendarName: 'P', include: { actions: true, milestones: true, meetings: true } } });
    await app.call('connectors.apply', { id: ics.id, fingerprint: (await app.call('connectors.analyse', { id: ics.id })).fingerprint });
    expect(existsSync(join(env.root, 'agenda.ics'))).toBe(true);
    await eraseProject(projectId);
    for (const t of ['connector_agenda_connections', 'connector_agenda_links', 'connector_agenda_runs', 'connector_connections', 'connector_links', 'connector_syncs']) expect(db().all(`SELECT * FROM ${t}`), t).toEqual([]);
  });

  it('ses clés quittent le coffre, celles des autres projets restent ; coffre fermé : repris plus tard', async () => {
    const [mine, other] = [await newProject('builtin.simple'), await newProject('builtin.simple')];
    const [a, b] = [await agendaOf(mine), await agendaOf(other)];
    const mail = await app.call('connectors.mailCreate', { projectId: mine, label: 'Boîte', imap: { host: '127.0.0.1', port: 9, security: 'none', username: 'alice', mailbox: 'INBOX' } } as never);
    await app.call('connectors.mailSetSecret', { id: (mail as { id: string }).id, secret: 'mot-de-passe-essai' });
    expect(store.keys()).toHaveLength(3);
    const remove = store.delete.bind(store);
    store.delete = () => {
      throw new PosError('FORBIDDEN', 'Coffre verrouillé.', { vaultLocked: true });
    };
    await eraseProject(mine);
    expect(store.keys()).toHaveLength(3);
    // Coffre hors service : rien n'est retiré, rien n'est oublié non plus.
    store.delete = () => false;
    store.available = () => false;
    await action(other, 'Entre-temps');
    expect(db().all('SELECT * FROM connector_secrets_to_forget').length).toBeGreaterThan(0);
    store.available = () => true;
    expect(JSON.stringify(db().all('SELECT * FROM connector_secrets_to_forget'))).not.toMatch(/mot-de-passe/);
    store.delete = remove;
    await action(other, 'Suite');
    expect(store.keys()).toEqual([`connectors/agenda-${b.id}`]);
    expect(store.keys()).not.toContain(`connectors/agenda-${a.id}`);
    expect(db().all('SELECT * FROM connector_secrets_to_forget')).toEqual([]);
  });

  it('effacement annulé en cours de route : le coffre garde tout', async () => {
    const projectId = await newProject('builtin.simple');
    await agendaOf(projectId);
    db().exec("CREATE TRIGGER essai_panne BEFORE DELETE ON projects BEGIN SELECT RAISE(ABORT, 'panne simulée'); END;");
    await expect(eraseProject(projectId)).rejects.toBeTruthy();
    db().exec('DROP TRIGGER essai_panne');
    await newProject('builtin.simple');
    expect(store.keys()).toHaveLength(1);
    expect(db().all('SELECT * FROM connector_secrets_to_forget')).toEqual([]);
  });
});

describe('élément effacé définitivement', () => {
  it('l’historique d’un tableur ne garde plus sa ligne ; celles des autres restent', async () => {
    const projectId = await newProject('builtin.simple');
    const gone = await action(projectId, 'Titre à oublier');
    await action(projectId, 'Titre gardé');
    const c = await app.call('connectors.create', {
      projectId, kind: 'spreadsheet', label: 'Suivi', filePath: join(env.root, 'suivi.csv'),
      spreadsheet: { typeKey: 'action', idColumn: 'Identifiant', fields: [{ target: 'title', column: 'Titre', master: 'project' }] },
    } as never) as { id: string };
    await app.call('connectors.apply', { id: c.id, fingerprint: (await app.call('connectors.analyse', { id: c.id })).fingerprint });
    const details = () => JSON.stringify(db().all('SELECT details FROM connector_syncs'));
    expect(details()).toContain('Titre à oublier');
    // Trace d'un essai échoué : la ligne ne dit pas de quel élément il s'agit.
    db().run("INSERT INTO connector_syncs SELECT 'echec', connection_id, project_id, at, by_name, 'failed', error, file_name, file_before, file_after, previous_copy, counts, pending_conflicts, ?, decision_confirmation, mode, policy FROM connector_syncs LIMIT 1", JSON.stringify({ rows: [{ id: 'line:2', itemId: null, title: 'Titre à oublier' }] }));
    const cal = await agendaOf(projectId);
    await exchange(cal.id);
    const ref = (await app.call('items.get', { id: gone.id })).ref;
    const runs = () => db().all<{ lines: string }>('SELECT lines FROM connector_agenda_runs').map((r) => r.lines).join();
    expect(runs()).toContain(`"${ref}"`);
    await eraseItem(projectId, gone.id);
    expect(runs()).not.toContain(`"${ref}"`);
    expect(details()).not.toContain('Titre à oublier');
    expect(details()).toContain('Titre gardé');
  });

  it('son événement est toujours proposé au retrait, sans que rien de l’élément soit gardé', async () => {
    const projectId = await newProject('builtin.simple');
    const x = await action(projectId, 'Relire le cahier');
    const c = await agendaOf(projectId);
    await exchange(c.id);
    await eraseItem(projectId, x.id);
    expect(db().all('SELECT item_id, base FROM connector_agenda_links')).toEqual([{ item_id: null, base: null }]);
    const a = await analyse(c.id);
    expect(a).toMatchObject({ otherProjects: 0, rows: [{ kind: 'gone_in_project', title: 'Relire le cahier', decision: 'skip', allowed: ['skip', 'remove', 'unfollow'] }] });
    expect(a.rows[0]!.notes.join(' ')).toMatch(/effacé définitivement/);
    await exchange(c.id, { rows: { [a.rows[0]!.id]: 'remove' } });
    expect(dav.resources.size).toBe(0);
    expect(db().all('SELECT * FROM connector_agenda_links')).toEqual([]);
    expect(await analyse(c.id)).toMatchObject({ rows: [], otherProjects: 0 });
  });

  it('un événement reçu, repris puis effacé du projet, n’est pas recréé sans choix ; le choix reste possible', async () => {
    const projectId = await newProject('builtin.simple');
    const file = join(env.root, 'recu.ics');
    writeFileSync(file, ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//essai//FR', 'BEGIN:VEVENT', 'UID:ticket-1', 'DTSTAMP:20261101T080000Z', 'DTSTART;VALUE=DATE:20261112', 'SUMMARY:Relire le cahier', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n'));
    const c = await app.call('connectors.create', {
      projectId, kind: 'calendar', label: 'Reçu', filePath: file,
      calendar: { direction: 'incoming', typeKey: 'action', fields: [{ target: 'title', column: 'Titre' }, { target: 'field:echeance', column: 'Début' }] },
    });
    const run = async (choices = {}) => {
      const a = await app.call('connectors.analyse', { id: c.id, choices });
      return { a, sync: await app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint, choices }).catch((e: unknown) => e) };
    };
    await run();
    const [item] = await app.call('items.list', { projectId });
    await eraseItem(projectId, item!.id);
    expect(db().all('SELECT item_id, base FROM connector_links')).toEqual([{ item_id: null, base: '{}' }]);
    expect((await app.call('connectors.get', { id: c.id })).linked).toBe(0);
    const { a } = await run();
    expect(a.rows).toMatchObject([{ kind: 'new_in_file', status: 'skip', decision: 'skip', allowed: ['create', 'skip'] }]);
    expect(a.rows[0]!.warnings.join(' ')).toMatch(/effacé définitivement/);
    expect(await app.call('items.list', { projectId })).toEqual([]);
    await run({ rows: { [a.rows[0]!.id]: 'create' } });
    const [again] = await app.call('items.list', { projectId });
    expect(again).toMatchObject({ title: 'Relire le cahier' });
    expect(db().all('SELECT item_id FROM connector_links')).toEqual([{ item_id: again!.id }]);
  });
});
