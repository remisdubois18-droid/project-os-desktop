/**
 * Contrats additifs des familles de connecteurs (tranche CF0 de la fiche `connecteurs-familles`, §2.4 et §2.14) :
 * genres réseau nouveaux, forme complète de `remote.source`, sens d'une source (`spreadsheet.direction`), et catalogue
 * rangé par outil (`src/core/connectors/catalog/<outil>.ts`), ordre d'affichage historique gardé. Formes admises par le
 * contrat, refusées à l'usage par la règle d'usage (essais `connectors-usage-guard*`).
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  REMOTE_KINDS,
  SOURCE_REMOTE_KINDS,
  calendarConfigSchema,
  connectorsParams,
  remoteConfigSchema,
  spreadsheetConfigSchema,
} from '../../src/core/contracts/api/connectors';
import { CONNECTOR_CATALOG, type ConnectorCatalogDescriptor } from '../../src/core/connectors/catalog';

const URL = 'https://outil.example.invalid/api/v4/';
const rest = (source: unknown) => ({ kind: 'rest', url: URL, auth: 'bearer', source });
const SOURCE = { descriptor: 'gitlab-issues', version: 1, params: { project: 'groupe/projet' }, filters: { state: 'all' } };
const SHEET = { typeKey: 'action', idColumn: 'Identifiant', fields: [{ target: 'title', column: 'Titre', master: 'file' }] };

describe('genres réseau (REMOTE_KINDS)', () => {
  it('sept genres, dont cinq sources ; WebDAV et CalDAV gardés', () => {
    expect([...REMOTE_KINDS]).toEqual(['webdav', 'caldav', 'rest', 'carddav', 'git', 'ldap', 'feed']);
    expect([...SOURCE_REMOTE_KINDS]).toEqual(['rest', 'carddav', 'git', 'ldap', 'feed']);
    for (const kind of REMOTE_KINDS) expect(remoteConfigSchema.safeParse({ kind, url: URL, auth: 'none' }).success, kind).toBe(true);
    expect(remoteConfigSchema.safeParse({ kind: 'smb', url: URL, auth: 'none' }).success).toBe(false);
  });
});

describe('remote.source (forme complète)', () => {
  it('admise sous sa forme complète ; filtres facultatifs', () => {
    expect(remoteConfigSchema.parse(rest(SOURCE)).source).toEqual(SOURCE);
    const { filters: _f, ...noFilters } = SOURCE;
    expect(remoteConfigSchema.safeParse(rest(noFilters)).success).toBe(true);
  });

  it('clé hors motif, valeur trop longue, plus de 20 valeurs, clé en trop : refusées', () => {
    expect(remoteConfigSchema.safeParse(rest({ ...SOURCE, params: { Projet: 'x' } })).success, 'majuscule').toBe(false);
    expect(remoteConfigSchema.safeParse(rest({ ...SOURCE, params: { '1projet': 'x' } })).success, 'chiffre initial').toBe(false);
    expect(remoteConfigSchema.safeParse(rest({ ...SOURCE, params: { ['a'.repeat(65)]: 'x' } })).success, '65 caractères').toBe(false);
    expect(remoteConfigSchema.safeParse(rest({ ...SOURCE, params: { project: 'x'.repeat(501) } })).success, 'valeur de 501').toBe(false);
    const many = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`p${i}`, 'v']));
    expect(remoteConfigSchema.safeParse(rest({ ...SOURCE, params: many })).success, '21 paramètres').toBe(false);
    expect(remoteConfigSchema.safeParse(rest({ ...SOURCE, filters: many })).success, '21 filtres').toBe(false);
    const twenty = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`p${i}`, 'v']));
    expect(remoteConfigSchema.safeParse(rest({ ...SOURCE, params: twenty })).success, '20 paramètres').toBe(true);
    expect(remoteConfigSchema.safeParse(rest({ ...SOURCE, secret: 'jeton' })).success, 'clé en trop').toBe(false);
    expect(remoteConfigSchema.safeParse(rest({ ...SOURCE, descriptor: 'GitLab' })).success, 'descripteur hors motif').toBe(false);
    expect(remoteConfigSchema.safeParse(rest({ ...SOURCE, version: 0 })).success, 'version 0').toBe(false);
    expect(remoteConfigSchema.safeParse(rest({ ...SOURCE, version: 1.5 })).success, 'version non entière').toBe(false);
    expect(remoteConfigSchema.safeParse(rest({ descriptor: 'x', version: 1 })).success, 'paramètres absents').toBe(false);
  });
});

describe('sens d’une source (spreadsheet.direction)', () => {
  it('« incoming » seul admis par le contrat ; aucune autre valeur', () => {
    expect(spreadsheetConfigSchema.parse({ ...SHEET, direction: 'incoming' }).direction).toBe('incoming');
    expect(spreadsheetConfigSchema.safeParse(SHEET).success).toBe(true);
    for (const v of ['both', 'outgoing', 'INCOMING', '']) expect(spreadsheetConfigSchema.safeParse({ ...SHEET, direction: v }).success, v).toBe(false);
  });

  it('`calendar.direction` inchangé (agenda sortant ou ICS entrant)', () => {
    expect(calendarConfigSchema.safeParse({ calendarName: 'P', include: { actions: true, milestones: false, meetings: false } }).success).toBe(true);
    expect(calendarConfigSchema.safeParse({ direction: 'incoming', typeKey: 'action', fields: [{ target: 'title', column: 'Titre' }] }).success).toBe(true);
    expect(calendarConfigSchema.safeParse({ direction: 'both', typeKey: 'action', fields: [{ target: 'title', column: 'Titre' }] }).success).toBe(false);
  });

  it('paramètres de `connectors.create` : source entrante admise par le contrat (refusée à l’usage)', () => {
    const p = connectorsParams['connectors.create'].safeParse({ projectId: 'p1', kind: 'spreadsheet', label: 'Tickets', remote: rest(SOURCE), spreadsheet: { ...SHEET, direction: 'incoming' } });
    expect(p.success).toBe(true);
  });
});

describe('catalogue rangé par outil', () => {
  const dir = join(import.meta.dirname, '../../src/core/connectors/catalog');
  const TOOLS = ['azure-devops-server', 'caldav', 'carddav', 'confluence', 'file-calendar', 'file-spreadsheet', 'github', 'gitlab', 'google', 'imap-smtp', 'jira', 'ldap', 'microsoft-graph', 'notion', 'openproject', 'redmine', 'trello', 'webdav'];

  // Ce qu'un outil ajouté plus tard (`feed`, `git`, une forge séparée) ne rend pas faux : fichiers de CF0 présents,
  // chaque entrée dans un seul fichier, ordre relatif des entrées de CF0 gardé.
  it('un fichier par outil ; chaque entrée vient d’un seul fichier ; ordre d’affichage historique gardé', async () => {
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
    for (const tool of TOOLS) expect(files, tool).toContain(tool);
    const byFile = new Map<string, string[]>();
    for (const tool of files) {
      const lists = Object.values((await import(join(dir, `${tool}.ts`))) as Record<string, readonly ConnectorCatalogDescriptor[]>);
      expect(lists, `${tool} : une seule liste exportée`).toHaveLength(1);
      byFile.set(tool, lists[0]!.map((e) => e.id));
    }
    const fromFiles = [...byFile.values()].flat();
    expect(new Set(fromFiles).size, 'aucune entrée dans deux fichiers').toBe(fromFiles.length);
    expect([...fromFiles].sort()).toEqual(CONNECTOR_CATALOG.map((e) => e.id).sort());
    const HISTORICAL = ['file-spreadsheet', 'file-calendar', 'webdav', 'caldav', 'imap-smtp', 'carddav', 'ldap', 'microsoft-graph', 'google', 'jira', 'trello', 'github-gitlab', 'confluence-notion'];
    expect(CONNECTOR_CATALOG.map((e) => e.id).filter((id) => HISTORICAL.includes(id))).toEqual(HISTORICAL.filter((id) => fromFiles.includes(id)));
    expect(fromFiles.filter((id) => HISTORICAL.includes(id)).length, 'entrées de CF0 toutes présentes').toBe(HISTORICAL.length);
    // Rangs combinés affichés tels quels, chacun dans l'un de ses deux fichiers (CF0).
    expect(byFile.get('github')).toContain('github-gitlab');
    expect(byFile.get('confluence')).toContain('confluence-notion');
  });

  it('import entrant de l’agenda ICS déclaré (seul changement visible des entrées existantes)', () => {
    expect(CONNECTOR_CATALOG.find((e) => e.id === 'file-calendar')!.capabilities).toContain('import (entrant) : événements d’un fichier ICS de ce poste, confirmation de chaque synchronisation');
  });
});
