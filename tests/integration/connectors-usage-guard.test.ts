/**
 * Règle d'usage des connexions et barrière de version (tranche CF0 de la fiche `connecteurs-familles`, §2.18 et §2.19),
 * dans l'application réelle, contre un serveur WebDAV simulé local qui enregistre chaque requête. Inverse les sondes de
 * conception G1 à G3 et H4 : à la tête 583f3d9c, une connexion rangée `remote.kind = 'rest'` est lue comme un fichier
 * WebDAV (l'analyse envoie un `GET`, le test un `PROPFIND`) et un tableur « entrant » s'applique comme un tableur ordinaire.
 * Genres `rest` et tableur entrant seulement : les cas CardDAV, LDAP, flux et Git sont chacun dans leur fichier
 * (`connectors-usage-guard-<genre>.test.ts`), que leur tranche inverse. Ce fichier est repris par CF1a puis CF-W.
 * CF1a (essai R-9 a) : le genre `rest` est traité par la version (module `sources/rest.ts`) et le sens `incoming` aussi ;
 * aucune entrée du catalogue de la version ne porte de descripteur : une source `gitlab-issues` est refusée par la règle 5,
 * et une source rangée sans sens par la règle 2 (motifs exacts du §2.18).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { connectorsMigrations } from '../../src/backend/modules/connectors/migrations';
import type { IncomingCalendarConfig } from '../../src/core/contracts/api/connectors';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { PATH, SOURCE_CONFIG, expectRefusedEverywhere, storeForm, storeSource, useGuardEnvironment, webdavConnection } from './connectors-usage-guard-commun';

const g = useGuardEnvironment();
const BARRIER = 'connectors.0006_barriere_familles';
const PROJECT_MASTERED = { ...SOURCE_CONFIG, fields: SOURCE_CONFIG.fields.map((f) => ({ ...f, master: 'project' as const })) };

describe('règle d’usage : création', () => {
  it('source REST refusée avec son motif (forme admise par le contrat, refusée à l’usage), rien n’est rangé ni envoyé', async () => {
    await expect(
      g.app.call('connectors.create', {
        projectId: g.projectId,
        kind: 'spreadsheet',
        label: 'Tickets',
        remote: { kind: 'rest', url: `${g.dav.url}/api/v4/`, auth: 'bearer', source: { descriptor: 'gitlab-issues', version: 1, params: { project: 'groupe/projet' } } },
        spreadsheet: { ...SOURCE_CONFIG, direction: 'incoming' },
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: 'Ce connecteur n’est pas encore testé : il ne peut pas être utilisé. Rien n’est lu ni écrit.' });
    expect(await g.app.call('connectors.list', { projectId: g.projectId })).toEqual([]);
    expect(g.dav.log).toEqual([]);
  });

  it('tableur « entrant » refusé avec son motif, en fichier local comme sur WebDAV', async () => {
    const file = join(g.env.root, 'echange.csv');
    const motive = /^Un sens d’échange \(« incoming »\) ne vaut que pour une source d’enregistrements/;
    await expect(
      g.app.call('connectors.create', { projectId: g.projectId, kind: 'spreadsheet', label: 'Local entrant', filePath: file, spreadsheet: { ...SOURCE_CONFIG, direction: 'incoming' } }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(motive) });
    await expect(
      g.app.call('connectors.create', {
        projectId: g.projectId,
        kind: 'spreadsheet',
        label: 'WebDAV entrant',
        remote: { kind: 'webdav', url: `${g.dav.url}${PATH}`, auth: 'basic', username: 'alice' },
        spreadsheet: { ...SOURCE_CONFIG, direction: 'incoming' },
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(motive) });
    expect(await g.app.call('connectors.list', { projectId: g.projectId })).toEqual([]);
    expect(g.dav.log).toEqual([]);
  });

  it('WebDAV qui désigne un descripteur refusé (seule une source REST en désigne un)', async () => {
    await expect(
      g.app.call('connectors.create', {
        projectId: g.projectId,
        kind: 'spreadsheet',
        label: 'X',
        remote: { kind: 'webdav', url: `${g.dav.url}${PATH}`, auth: 'basic', username: 'alice', source: { descriptor: 'gitlab-issues', version: 1, params: {} } },
        spreadsheet: PROJECT_MASTERED,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Seule une source REST désigne un descripteur/) });
  });
});

describe('règle d’usage : connexion rangée sous une forme non traitée (version plus récente, copie restaurée)', () => {
  it('connexion `rest` rangée : refusée partout, 0 requête (à la tête : un seul `GET` à l’analyse), fichier intact ; retrait permis', async () => {
    const id = await webdavConnection(g);
    storeSource(g, id, 'rest', { source: { descriptor: 'gitlab-issues', version: 1, params: { project: 'groupe/projet' } } });
    await expectRefusedEverywhere(g, id, /^Ce connecteur n’est pas encore testé : il ne peut pas être utilisé\. Rien n’est lu ni écrit\.$/);
  });

  it('connexion `rest` rangée après une synchronisation : historique, détail de la synchronisation et secret restent permis, sans requête', async () => {
    const id = await webdavConnection(g);
    const a = await g.app.call('connectors.analyse', { id });
    const sync = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    storeSource(g, id, 'rest', { source: { descriptor: 'gitlab-issues', version: 1, params: { project: 'groupe/projet' } } });
    await expectRefusedEverywhere(g, id, /^Ce connecteur n’est pas encore testé : il ne peut pas être utilisé\. Rien n’est lu ni écrit\.$/, { syncId: sync.id });
  });

  it('connexion `rest` rangée sans sens ni descripteur : refusée partout, 0 requête', async () => {
    const id = await webdavConnection(g);
    storeForm(g, id, { remote: (r) => ({ ...r, kind: 'rest' }) });
    await expectRefusedEverywhere(g, id, /^Une source « rest » est toujours entrante : connexion inutilisable\. Rien n’est lu ni écrit\.$/);
  });

  it('genre inconnu de cette version : refusé partout, 0 requête', async () => {
    const id = await webdavConnection(g);
    storeForm(g, id, { remote: (r) => ({ ...r, kind: 'smb' }) });
    await expectRefusedEverywhere(g, id, /^Le connecteur « smb » n’est pas encore testé/);
  });

  it('tableur WebDAV rangé « entrant » : refusé partout (sens jamais traité hors d’une source), 0 requête', async () => {
    const id = await webdavConnection(g);
    storeForm(g, id, { config: (c) => ({ spreadsheet: { ...(c.spreadsheet as object), direction: 'incoming' } }) });
    await expectRefusedEverywhere(g, id, /^Un sens d’échange \(« incoming »\)/);
  });

  it('tableur WebDAV rangé avec une valeur de sens future (« both ») : refusé partout, comparaison exacte, 0 requête', async () => {
    const id = await webdavConnection(g);
    storeForm(g, id, { config: (c) => ({ spreadsheet: { ...(c.spreadsheet as object), direction: 'both' } }) });
    await expectRefusedEverywhere(g, id, /^Un sens d’échange \(« both »\)/);
  });

  it('WebDAV rangé avec un descripteur : refusé partout, 0 requête', async () => {
    const id = await webdavConnection(g);
    storeForm(g, id, { remote: (r) => ({ ...r, source: { descriptor: 'gitlab-issues', version: 1, params: {} } }) });
    await expectRefusedEverywhere(g, id, /^Seule une source REST désigne un descripteur/);
  });

  it('tableur local rangé « entrant » : refusé partout, fichier local intact', async () => {
    const file = join(g.env.root, 'echange.csv');
    const content = CSV_BOM + csvLines([['Référence', 'Titre', 'Statut'], ['', 'Ligne locale', '']]);
    writeFileSync(file, content);
    const c = await g.app.call('connectors.create', { projectId: g.projectId, kind: 'spreadsheet', label: 'Échange local', filePath: file, spreadsheet: PROJECT_MASTERED });
    storeForm(g, c.id, { config: (cfg) => ({ spreadsheet: { ...(cfg.spreadsheet as object), direction: 'incoming' } }) });
    const refused = { code: 'VALIDATION', message: expect.stringMatching(/^Un sens d’échange \(« incoming »\)/) };
    const rev = async () => (await g.app.call('connectors.get', { id: c.id })).rev;
    await expect(g.app.call('connectors.analyse', { id: c.id })).rejects.toMatchObject(refused);
    await expect(g.app.call('connectors.apply', { id: c.id, fingerprint: 'empreinte-quelconque' })).rejects.toMatchObject(refused);
    await expect(g.app.call('connectors.run', { id: c.id })).rejects.toMatchObject(refused);
    await expect(g.app.call('connectors.setPolicy', { id: c.id, rev: await rev(), policy: { mode: 'confirm' } })).rejects.toMatchObject(refused);
    await expect(g.app.call('connectors.update', { id: c.id, rev: await rev(), label: 'Autre nom' })).rejects.toMatchObject(refused);
    expect(readFileSync(file, 'utf8')).toBe(content);
    expect(await g.app.call('items.list', { projectId: g.projectId })).toEqual([]);
  });

  it('modification qui corrige la forme rangée : acceptée (liens gardés), puis la connexion se lit de nouveau', async () => {
    const id = await webdavConnection(g);
    storeSource(g, id, 'rest', { source: { descriptor: 'gitlab-issues', version: 1, params: {} } });
    const c = await g.app.call('connectors.get', { id });
    const fixed = await g.app.call('connectors.update', {
      id,
      rev: c.rev,
      remote: { kind: 'webdav', url: `${g.dav.url}${PATH}`, auth: 'basic', username: 'alice' },
      spreadsheet: PROJECT_MASTERED,
    });
    expect(fixed).toMatchObject({ remote: { kind: 'webdav' }, spreadsheet: { fields: PROJECT_MASTERED.fields }, hasSecret: true });
    expect(fixed.spreadsheet).not.toHaveProperty('direction');
    g.dav.log.length = 0;
    const a = await g.app.call('connectors.analyse', { id });
    expect(a.problems).toEqual([]);
    expect(g.dav.log.map((l) => l.method)).toEqual(['GET']);
  });

  it('modification qui laisse la forme invalide : refusée, même en fournissant la configuration du tableur', async () => {
    const id = await webdavConnection(g);
    storeSource(g, id, 'rest', { source: { descriptor: 'gitlab-issues', version: 1, params: {} } });
    const c = await g.app.call('connectors.get', { id });
    await expect(g.app.call('connectors.update', { id, rev: c.rev, spreadsheet: PROJECT_MASTERED })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/^Une source « rest » est toujours entrante : connexion inutilisable\. Rien n’est lu ni écrit\.$/),
    });
    expect((await g.app.call('connectors.get', { id })).rev).toBe(c.rev);
  });
});

describe('règle d’usage : formes traitées inchangées', () => {
  it('WebDAV et fichier local : création, analyse, application permises', async () => {
    const id = await webdavConnection(g);
    const a = await g.app.call('connectors.analyse', { id });
    expect(a.problems).toEqual([]);
    await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint });
    const file = join(g.env.root, 'local.csv');
    const local = await g.app.call('connectors.create', { projectId: g.projectId, kind: 'spreadsheet', label: 'Local', filePath: file, spreadsheet: PROJECT_MASTERED });
    const b = await g.app.call('connectors.analyse', { id: local.id });
    expect(b.problems).toEqual([]);
    await g.app.call('connectors.apply', { id: local.id, fingerprint: b.fingerprint });
  });

  it('agenda ICS entrant local (`calendar.direction = incoming`, hors de la règle 2) : création, analyse et application permises', async () => {
    const file = join(g.env.root, 'agenda.ics');
    writeFileSync(file, readFileSync(join(import.meta.dirname, '../fixtures/connectors/agenda-entrant.ics')));
    const calendar: IncomingCalendarConfig = { direction: 'incoming', typeKey: 'action', fields: [{ target: 'title', column: 'Titre' }] };
    const c = await g.app.call('connectors.create', { projectId: g.projectId, kind: 'calendar', label: 'Agenda entrant', filePath: file, calendar });
    const a = await g.app.call('connectors.analyse', { id: c.id });
    expect(a).toMatchObject({ problems: [], counts: { toProject: 2 } });
    const sync = await g.app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint });
    expect(sync.outcome).toBe('applied');
    expect((await g.app.call('items.list', { projectId: g.projectId })).length).toBe(2);
  });
});

describe('barrière de version (§2.19)', () => {
  const withoutBarrier = BACKEND_MODULES.map((m) => (m.id === 'connectors' ? { ...m, migrations: m.migrations!.filter((x) => x.id !== BARRIER) } : m));

  it('la migration de barrière existe et ne touche aucune donnée (index seul)', () => {
    const barrier = connectorsMigrations.find((m) => m.id === BARRIER);
    expect(barrier, 'migration de barrière').toBeDefined();
    const statements: string[] = [];
    barrier!.up({ exec: (sql: string) => void statements.push(sql), run: () => ({ changes: 0, lastInsertRowid: 0 }) } as never);
    const sql = statements.join('\n').replace(/--.*$/gm, '');
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS connector_connections_transport ON connector_connections \(transport\)/);
    expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|ALTER)\b/i);
  });

  it('un espace ouvert par cette version est refusé par la version précédente (WORKSPACE_TOO_NEW), sa sauvegarde aussi', async () => {
    const ws = join(g.env.workspacesDir, 'ws');
    const archive = join(g.env.root, 'sauvegarde.zip');
    await g.app.call('backup.create', { destination: archive });
    g.app.dispose();
    const older = g.env.makeApp({ modules: withoutBarrier });
    await expect(older.call('workspace.open', { directory: ws })).rejects.toMatchObject({ code: 'WORKSPACE_TOO_NEW', details: { unknownMigrations: [BARRIER] } });
    await older.call('workspace.create', { directory: join(g.env.workspacesDir, 'ancien'), name: 'Version précédente' });
    await expect(older.call('backup.inspect', { path: archive })).rejects.toMatchObject({ code: 'WORKSPACE_TOO_NEW', details: { unknownMigrations: [BARRIER] } });
    await expect(older.call('backup.restore', { path: archive, directory: join(g.env.root, 'restauration') })).rejects.toMatchObject({ code: 'WORKSPACE_TOO_NEW' });
  });
});
