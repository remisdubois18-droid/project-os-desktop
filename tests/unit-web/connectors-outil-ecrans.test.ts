/**
 * Connexion à un outil à l'écran (UC-39, relevé du guide) : un outil se choisit dès le départ, porte son nom, et l'écran n'appelle
 * pas « fichier » ce qu'il lit. Rendu statique : `useQuery` rend les données de l'essai.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConnectorSummary, ConnectorSyncRow } from '../../src/core/contracts/api/connectors';

let answers: unknown[] = [];
vi.mock('../../src/renderer/api/hooks', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useQuery: () => ({ data: answers.shift(), error: null, loading: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/shell/navigation', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), useNavigation: () => ({ navigate: () => undefined }) }));
vi.mock('../../src/renderer/features/connectors/agenda/AgendaPanel', () => ({ AgendaPanel: () => null }));
const { ConnectionForm, genreHint } = await import('../../src/renderer/features/connectors/ConnectionForm');
const { ProjectConnectorsTab } = await import('../../src/renderer/features/connectors/ProjectConnectorsTab');
const { SyncHistory } = await import('../../src/renderer/features/connectors/SyncHistory');
const { NothingToDoNotice, SyncRowsTable } = await import('../../src/renderer/features/connectors/SyncPanel');

const none = () => undefined;
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
beforeEach(() => {
  answers = [];
});

const file = { id: 'c1', projectId: 'p1', projectName: 'Refonte', kind: 'spreadsheet', label: 'Suivi', transport: 'file', filePath: '/essai/suivi.csv', fileName: 'suivi.csv', remote: null, calendar: null, spreadsheet: { idColumn: 'Référence', fields: [] }, lastSync: null, archivedAt: null, pendingConflicts: 0 } as unknown as ConnectorSummary;
const tool = (descriptor: string) =>
  ({ ...file, label: 'Demandes', transport: 'webdav', fileName: 'api', filePath: 'https://outil.exemple.test/api', remote: { kind: 'rest', url: 'https://outil.exemple.test/api', auth: 'bearer', source: { descriptor, version: 1, params: {} } } }) as unknown as ConnectorSummary;
const row = (over: Partial<ConnectorSyncRow> = {}): ConnectorSyncRow => ({ id: 'line:2', kind: 'new_in_file', line: 2, itemId: null, ref: null, title: 'À étudier', status: 'create', changes: [], state: null, decision: 'create', allowed: ['create', 'skip'], errors: [], warnings: [], decisionTaken: false, ...over });

describe('nouvelle connexion à un outil', () => {
  it('ni genre de fichier, ni emplacement : l’adresse de l’outil tout de suite ; un fichier ne propose pas d’outil', () => {
    const t = text(renderToStaticMarkup(createElement(ConnectionForm, { tool: true, onDone: none, onCancel: none })));
    expect(t).toContain('Adresse de base de l’outil (API)');
    expect(t).not.toMatch(/Genre de connecteur|Emplacement du fichier|Sur ce poste|Colonne des références/);
    const f = text(renderToStaticMarkup(createElement(ConnectionForm, { onDone: none, onCancel: none })));
    expect(f).toContain('Emplacement du fichier');
    expect(f).not.toContain('Depuis un outil');
  });

  it('l’outil n’est jamais modifié sans accord : le renvoi existe pour plusieurs outils', () => {
    expect(genreHint('spreadsheet', false, true)).toContain('jamais modifié sans votre accord');
  });
});

describe('onglet du projet', () => {
  const tab = (list: ConnectorSummary[]) => {
    answers = [list];
    return text(renderToStaticMarkup(createElement(ProjectConnectorsTab, { ctx: { project: { id: 'p1' } } as never })));
  };

  it('un outil porte son nom ; un fichier garde son genre et son nom', () => {
    expect(tab([tool('glpi-tickets')])).toContain('Demandes — GLPI : tickets d’un projet');
    expect(tab([tool('glpi-tickets')])).not.toMatch(/Tableur|« api »/);
    expect(tab([tool('inconnu')])).toContain('Demandes — Connexion à un outil');
    expect(tab([file])).toContain('Suivi — Tableur d’échange (CSV ou Excel) — « suivi.csv »');
  });

  it('rien de relié : l’aide cite aussi comptes, canaux, dossiers et outils', () => {
    const t = tab([]);
    expect(t).toContain('Aucun fichier ni outil relié à ce projet');
    expect(t).toMatch(/fichiers et outils reliés à ce projet.*Comptes, canaux et dossiers/);
  });
});

describe('suivi d’un outil : rien n’est appelé « fichier »', () => {
  const sync = { id: 's1', at: '2026-12-01T08:00:00.000Z', by: 'Camille', fileName: 'GLPI : tickets d’un projet', outcome: 'applied', fileOutcome: 'intact', mode: 'confirm', policy: null, error: null, cause: null, decisionConfirmation: null, counts: { toProject: 2, toFile: 0, unchanged: 1, conflicts: 0, unresolved: 0, errors: 0, signals: 0 } };
  const history = (fromTool: boolean) => {
    answers = [[sync], null];
    return text(renderToStaticMarkup(createElement(SyncHistory, { connectionId: 'c1', fromTool })));
  };

  it('historique : aucun compte « vers le fichier » ; gardé pour un fichier', () => {
    expect(history(true)).toContain('2 vers le projet, 0 conflit');
    expect(history(true)).not.toContain('fichier');
    expect(history(false)).toContain('2 vers le projet, 0 vers le fichier, 0 conflit');
  });

  it('analyse sans écriture : à jour, ou à corriger dans l’outil', () => {
    const notice = (rows: ConnectorSyncRow[]) => text(renderToStaticMarkup(createElement(NothingToDoNotice, { rows, fromTool: true })));
    expect(notice([row({ status: 'unchanged' })])).toContain('Rien à synchroniser : le projet est à jour avec l’outil.');
    expect(notice([row({ status: 'signal' })])).toContain('attend votre choix ou une correction dans l’outil.');
  });

  it('listes d’un tableau : l’identifiant est à côté du nom, avec « Copier » ; absent des autres lectures', () => {
    const table = (r: ConnectorSyncRow) => renderToStaticMarkup(createElement(SyncRowsTable, { connection: tool('trello-board-lists'), rows: [r], choices: {}, onResolve: none, onDecide: none }));
    const html = table(row({ remoteId: '5f0a1b2c3d4e5f6071829303' }));
    expect(text(html)).toMatch(/À étudier Identifiant : 5f0a1b2c3d4e5f6071829303 Copier/);
    expect(html).toContain('aria-label="Copier l’identifiant de « À étudier »"');
    expect(text(table(row()))).not.toMatch(/Identifiant|Copier/);
  });
});
