/**
 * Écrans des valeurs reçues d'une source (UC-39, D-CF-12 ; tranche CF-Ta de la fiche `connecteurs-familles`, §3.5, essais
 * W-1 à W-3 c, W-1 b). Rendu statique des composants exportés (`renderToStaticMarkup`), comme `connectors-lignes-signalees.test.ts`.
 * Historique : un détail `valuesWithheld` ne montre aucune valeur. Analyse : pour une source, « dernier état : non
 * conservé », « source », maître « Source », deux choix ; l'état « source » est calculé par le tableau des lignes à partir
 * de la connexion (`syncPeer`) et transmis à chaque ligne. Tableur local ou WebDAV, agenda entrant, agenda CalDAV : écran de
 * la tête (W-3 c ; relecture 3 de la vague 3, défaut 1 : le genre compte, pas seulement le transport).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ConnectorFieldChange, ConnectorSummary, ConnectorSyncRow } from '../../src/core/contracts/api/connectors';
import { SyncDetailRows } from '../../src/renderer/features/connectors/SyncHistory';
import { SyncRowView, SyncRowsTable, syncPeer } from '../../src/renderer/features/connectors/SyncPanel';

const plain = (html: string) =>
  html
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
const radios = (html: string) => [...html.replace(/<!-- -->/g, '').matchAll(/<label><input type="radio"[^>]*\/?>\s*([^<]*)<\/label>/g)].map((m) => m[1]!.trim());

const change = (over: Partial<ConnectorFieldChange> = {}): ConnectorFieldChange =>
  ({ target: 'title', label: 'Titre', master: 'file', direction: 'conflict', base: null, project: 'Local', file: 'Distant', result: '', note: null, conflictId: 'line:2|title', resolution: null, ...over }) as ConnectorFieldChange;
const conflict = (over: Partial<ConnectorSyncRow> = {}): ConnectorSyncRow =>
  ({
    id: 'line:2',
    kind: 'linked',
    line: 2,
    itemId: 'i-1',
    ref: 'A-1',
    title: 'Objet',
    status: 'conflict',
    changes: [change()],
    state: null,
    decision: null,
    allowed: [],
    errors: [],
    warnings: [],
    decisionTaken: false,
    ...over,
  }) as ConnectorSyncRow;
const noop = () => undefined;
const summary = (over: Partial<ConnectorSummary>): ConnectorSummary => ({ id: 'c1', transport: 'file', remote: null, calendar: null, ...over }) as ConnectorSummary;
const SOURCE = summary({ transport: 'webdav', remote: { kind: 'rest', url: 'https://outil.example.invalid/api/', auth: 'none' } as ConnectorSummary['remote'] });
const LOCAL = summary({});
const AGENDA = summary({ calendar: { direction: 'incoming', typeKey: 'action', fields: [] } as never });
const WEBDAV_SHEET = summary({ transport: 'webdav', remote: { kind: 'webdav', url: 'https://dav.example.invalid/f.csv', auth: 'none' } as ConnectorSummary['remote'] });
const CALDAV = summary({ kind: 'calendar', transport: 'webdav', remote: { kind: 'caldav', url: 'https://dav.example.invalid/cal/', auth: 'none' } as ConnectorSummary['remote'], calendar: { typeKey: 'action' } as never });
const FILE_LABELS = ['Garder la valeur de Project OS', 'Prendre la valeur du fichier', 'Ignorer (rien n’est écrit)'];
const SOURCE_LABELS = ['Prendre la valeur de la source', 'Ignorer (rien n’est écrit)'];
const table = (connection: ConnectorSummary, row: ConnectorSyncRow) =>
  renderToStaticMarkup(createElement(SyncRowsTable, { connection, rows: [row], choices: {}, onResolve: noop, onDecide: noop }));
const sourceRow = (row: ConnectorSyncRow) =>
  renderToStaticMarkup(createElement('table', null, createElement('tbody', null, createElement(SyncRowView, { row, choices: {}, onResolve: noop, onDecide: noop, peer: 'source' }))));

describe('CF-Ta : historique d’une source', () => {
  it('W-1 : détail valuesWithheld → la phrase et « valeur non conservée », aucune valeur ; détail ordinaire → la valeur, aucune phrase', () => {
    const row = conflict({ status: 'update', changes: [change({ direction: 'to_project', result: 'TEMOIN', conflictId: undefined })] });
    const withheld = plain(renderToStaticMarkup(createElement(SyncDetailRows, { detail: { rows: [row], valuesWithheld: true } })));
    expect(withheld).toContain('Valeurs reçues non conservées : seuls le champ, le sens et l’issue sont gardés.');
    expect(withheld).toContain('Titre : valeur non conservée');
    expect(withheld).not.toContain('TEMOIN');
    const ordinary = plain(renderToStaticMarkup(createElement(SyncDetailRows, { detail: { rows: [row] } })));
    expect(ordinary).toContain('Titre : TEMOIN');
    expect(ordinary).not.toContain('non conservée');
  });

  it('W-1 b : conflit tranché « source » d’un détail valuesWithheld → « choix : source », jamais « choix : fichier » ; détail ordinaire → « choix : fichier »', () => {
    const row = conflict({ status: 'update', changes: [change({ project: '', file: '', resolution: 'file' })] });
    const withheld = plain(renderToStaticMarkup(createElement(SyncDetailRows, { detail: { rows: [row], valuesWithheld: true } })));
    expect(withheld).toContain('Titre : conflit (choix : source)');
    expect(withheld).not.toContain('choix : fichier');
    const ordinary = plain(renderToStaticMarkup(createElement(SyncDetailRows, { detail: { rows: [row] } })));
    expect(ordinary).toContain('Titre : conflit (choix : fichier)');
  });
});

describe('CF-Ta : analyse d’une source', () => {
  it('W-2 : conflit d’une source → « dernier état : non conservé », « source », maître « Source » ; ni « fichier « », ni « dernier état « »', () => {
    const text = plain(sourceRow(conflict()));
    expect(text).toContain('dernier état : non conservé ; Project OS « Local » ; source « Distant »');
    expect(text).toContain('(maître : Source)');
    expect(text).not.toContain('fichier «');
    expect(text).not.toContain('dernier état «');
  });

  it('W-3 : conflit d’une source → exactement deux choix, libellés de la source', () => {
    expect(radios(sourceRow(conflict()))).toEqual(SOURCE_LABELS);
  });

  it('W-3 b : tableau des lignes d’une connexion source → la ligne reçoit l’état « source »', () => {
    expect(syncPeer(SOURCE)).toBe('source');
    const html = table(SOURCE, conflict());
    expect(radios(html)).toEqual(SOURCE_LABELS);
    expect(plain(html)).toContain('dernier état : non conservé');
  });
});

describe('CF-Ta : hors des sources, écran de la tête', () => {
  it('W-3 c (tableur local) : trois choix « fichier », dernier état montré', () => {
    const html = table(LOCAL, conflict({ changes: [change({ base: 'Ancien', master: 'project' })] }));
    expect(radios(html)).toEqual(FILE_LABELS);
    expect(plain(html)).toContain('dernier état « Ancien » ; Project OS « Local » ; fichier « Distant »');
  });

  it('W-3 c (agenda entrant) : deux choix « fichier », maître « Fichier », dernier état montré', () => {
    const html = table(AGENDA, conflict({ changes: [change({ base: 'Ancien' })] }));
    expect(radios(html)).toEqual(['Prendre la valeur du fichier', 'Ignorer (rien n’est écrit)']);
    expect(plain(html)).toContain('(maître : Fichier)');
    expect(plain(html)).toContain('dernier état « Ancien » ; Project OS « Local » ; fichier « Distant »');
  });

  it('W-3 c (tableur WebDAV) : trois choix « fichier », maître « Fichier », dernier état montré', () => {
    expect(syncPeer(WEBDAV_SHEET)).toBe('file');
    const html = table(WEBDAV_SHEET, conflict({ changes: [change({ base: 'Ancien' })] }));
    expect(radios(html)).toEqual(FILE_LABELS);
    expect(plain(html)).toContain('(maître : Fichier)');
    expect(plain(html)).toContain('dernier état « Ancien » ; Project OS « Local » ; fichier « Distant »');
  });

  it('W-3 c (agenda CalDAV) : trois choix « fichier », maître « Fichier », dernier état montré', () => {
    expect(syncPeer(CALDAV)).toBe('file');
    const html = table(CALDAV, conflict({ changes: [change({ base: 'Ancien' })] }));
    expect(radios(html)).toEqual(FILE_LABELS);
    expect(plain(html)).toContain('(maître : Fichier)');
    expect(plain(html)).toContain('dernier état « Ancien » ; Project OS « Local » ; fichier « Distant »');
  });
});
