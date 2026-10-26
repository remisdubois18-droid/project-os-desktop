/**
 * Choix « Depuis un outil », requête de création d'une source et sous-formulaire REST (fiche `connecteurs-familles` §3.2,
 * CF1a, point 11), essai R-11 : fonctions pures (`source-choice.ts`) et vue rendue en statique (`renderToStaticMarkup`),
 * sans document simulé. La liste des descripteurs fournis de la version (vide en CF1a) est remplacée par un descripteur
 * d'essai (`vi.mock` de `descriptors/index.ts`) : sans lui, `RestSourceForm` ne pourrait rien rendre et le défaut
 * « descripteurs fournis rendus sans lire le catalogue » resterait invisible (R-11 d).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ConnectorCatalogEntry } from '../../src/core/contracts/api/connectors';
import { CONNECTOR_CATALOG, connectorActivatable, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { parseDescriptor, SOURCE_ID_COLUMN, type RestSourceDescriptor } from '../../src/core/connectors/descriptor';
import { RestSourceForm, RestSourceFormView } from '../../src/renderer/features/connectors/sources/RestSourceForm';
import { offeredSourceKinds, restDescriptorsOffered, sourceAddressHint, sourceCreateRequest } from '../../src/renderer/features/connectors/sources/source-choice';
import connectionFormSource from '../../src/renderer/features/connectors/ConnectionForm.tsx?raw';

const ESSAI = vi.hoisted(
  (): RestSourceDescriptor => ({
    format: 'project-os/connector-descriptor',
    formatVersion: 1,
    id: 'essai-tickets',
    version: 1,
    label: 'Tickets d’essai',
    family: 'Gestion de projet',
    baseUrl: { suggested: null, hint: 'Adresse de l’API' },
    auth: ['bearer'],
    tokenHint: 'Jeton en lecture seule.',
    resource: { path: 'projets/{projet}/tickets', params: [{ key: 'projet', label: 'Projet de l’outil', pattern: '^[a-z0-9\\-]+$' }], query: { state: 'all' } },
    pagination: { kind: 'link-header', pageSize: 100 },
    records: { at: '', id: '/id', columns: [{ label: 'Titre', pointer: '/title', as: 'text' }] },
    docsUrl: 'https://outil.exemple.test/docs',
    checkedAgainst: 'essai',
  }),
);
vi.mock('../../src/core/connectors/descriptors/index', () => ({ PROVIDED_DESCRIPTORS: [ESSAI] }));
// Pas de document dans cette suite : l'effet de `RestSourceForm` est exécuté tout de suite au rendu statique.
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), useEffect: (f: () => void) => f() }));

const entry = (over: Partial<ConnectorCatalogEntry> = {}): ConnectorCatalogEntry => ({
  id: 'essai-rest',
  label: 'Outil d’essai',
  family: 'Gestion de projet',
  standard: 'API REST',
  transport: 'network',
  capabilities: [],
  status: 'simulated',
  evidence: null,
  descriptor: { id: 'essai-tickets', version: 1 },
  statusLabel: 'testé sur serveur simulé',
  activatable: true,
  ...over,
});
/** Catalogue de la version, tel que le rend `connectors.catalog`. */
const versionCatalog: ConnectorCatalogEntry[] = CONNECTOR_CATALOG.map((d) => ({ ...d, statusLabel: connectorStatusLabel(d), activatable: connectorActivatable(d.id) }));
const designed = (over: Partial<ConnectorCatalogEntry> = {}) => entry({ status: 'designed', statusLabel: 'conçu', activatable: false, ...over });
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
const form = (catalog: ConnectorCatalogEntry[]) => renderToStaticMarkup(createElement(RestSourceForm, { catalog, value: null, onChange: () => undefined, idBase: 's' }));

describe('R-11 a : le choix suit les entrées activables du catalogue', () => {
  it('catalogue de la version : seuls les descripteurs fournis (Redmine, GitLab, OpenProject, Azure DevOps Server) sont offerts ; le descripteur d’essai, absent du catalogue, ne l’est pas ; entrée « conçue » : rien', async () => {
    const { PROVIDED_DESCRIPTORS: real } = await vi.importActual<typeof import('../../src/core/connectors/descriptors/index')>('../../src/core/connectors/descriptors/index');
    const provided = ['redmine-issues', 'gitlab-project-issues', 'openproject-work-packages', 'azure-devops-server-work-items'];
    const without = (...ids: string[]) => versionCatalog.map((e) => (ids.includes(e.id) ? { ...e, activatable: false } : e));
    expect(real.map((d) => d.id)).toEqual(provided);
    expect(offeredSourceKinds(versionCatalog, real)).toEqual(['rest']);
    expect(restDescriptorsOffered(versionCatalog, real).map((d) => d.id)).toEqual(provided);
    expect(offeredSourceKinds(versionCatalog, [ESSAI])).toEqual([]);
    expect(offeredSourceKinds([designed()], [ESSAI])).toEqual([]);
    expect(offeredSourceKinds(without('redmine'), real)).toEqual(['rest']);
    expect(restDescriptorsOffered(without('redmine'), real).map((d) => d.id)).toEqual(['gitlab-project-issues', 'openproject-work-packages', 'azure-devops-server-work-items']);
    expect(offeredSourceKinds(without('redmine', 'gitlab', 'openproject', 'azure-devops-server'), real)).toEqual([]);
    // Genres standard : leur entrée est « conçue » dans la version, donc rien.
    expect(offeredSourceKinds([designed({ id: 'carddav', descriptor: undefined })], [ESSAI])).toEqual([]);
  });
});

describe('R-11 b : entrée activable de même identifiant et de même version', () => {
  it('→ `[\'rest\']`, et `restDescriptorsOffered` rend ce descripteur ; version différente → rien', () => {
    expect(offeredSourceKinds([entry()], [ESSAI])).toEqual(['rest']);
    expect(restDescriptorsOffered([entry()], [ESSAI]).map((d) => d.id)).toEqual(['essai-tickets']);
    expect(offeredSourceKinds([entry({ descriptor: { id: 'essai-tickets', version: 2 } })], [ESSAI])).toEqual([]);
    expect(restDescriptorsOffered([entry({ descriptor: { id: 'essai-tickets', version: 2 } })], [ESSAI])).toEqual([]);
  });
});

describe('R-11 c : requête de création d’une source', () => {
  it('objet exact : tableur, `rest` avec `source`, colonne des identifiants distants, sens entrant, maîtres « la source »', () => {
    const r = sourceCreateRequest({
      projectId: 'p1',
      label: 'Tickets',
      typeKey: 'action',
      kind: 'rest',
      url: 'https://outil.exemple.test/api/',
      auth: 'bearer',
      source: { descriptor: 'essai-tickets', version: 1, params: { projet: 'equipe' } },
      fields: [{ target: 'title', column: 'Titre' }],
    });
    expect(r).toEqual({
      projectId: 'p1',
      kind: 'spreadsheet',
      label: 'Tickets',
      remote: { kind: 'rest', url: 'https://outil.exemple.test/api/', auth: 'bearer', source: { descriptor: 'essai-tickets', version: 1, params: { projet: 'equipe' } } },
      spreadsheet: { typeKey: 'action', idColumn: SOURCE_ID_COLUMN, direction: 'incoming', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
    });
  });
});

describe('R-11 d : sous-formulaire REST', () => {
  it('vue rendue en statique : libellé du descripteur, paramètre, motif affiché et attribut `pattern`', () => {
    const html = renderToStaticMarkup(createElement(RestSourceFormView, { descriptors: [ESSAI], value: null, onChange: () => undefined, idBase: 's' }));
    expect(text(html)).toContain('Tickets d’essai');
    expect(text(html)).toContain('Projet de l’outil');
    expect(text(html)).toContain('Forme attendue : ^[a-z0-9\\-]+$');
    expect(html).toContain('pattern="^[a-z0-9\\-]+$"');
  });

  it('motif rendu permis par le navigateur (relecture 1, défaut 7) : le descripteur passe le schéma, et chaque attribut `pattern` se compile comme le navigateur le compile (`^(?:motif)$`, drapeau `v`)', () => {
    expect(parseDescriptor(JSON.parse(JSON.stringify(ESSAI)))).toEqual(ESSAI);
    const html = renderToStaticMarkup(createElement(RestSourceFormView, { descriptors: [ESSAI], value: null, onChange: () => undefined, idBase: 's' }));
    const patterns = [...html.matchAll(/pattern="([^"]*)"/g)].map((m) => m[1]!.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
    expect(patterns).toEqual(['^[a-z0-9\\-]+$']);
    for (const p of patterns) expect(() => new RegExp(`^(?:${p})$`, 'v'), p).not.toThrow();
    // Valeur hors motif : le navigateur la refuse (même compilation) ; la règle 6 du service aussi.
    expect(new RegExp(`^(?:${patterns[0]})$`, 'v').test('ABC')).toBe(false);
  });

  it('`RestSourceForm` lit le catalogue : rien avec une entrée « conçue » ; le descripteur avec une entrée activable', () => {
    expect(form([designed()])).toBe('');
    expect(text(form([entry()]))).toContain('Tickets d’essai');
  });
});

describe('Redmine : écran du connecteur fourni', () => {
  it('le formulaire du catalogue de la version nomme Redmine, explique l’adresse et la clé d’API, et dit « lecture seule »', async () => {
    const { REDMINE_DESCRIPTOR } = await vi.importActual<typeof import('../../src/core/connectors/descriptors/redmine')>('../../src/core/connectors/descriptors/redmine');
    const html = renderToStaticMarkup(createElement(RestSourceFormView, { descriptors: [REDMINE_DESCRIPTOR], value: null, onChange: () => undefined, idBase: 's' }));
    const t = text(html);
    expect(t).toContain('Depuis un outil : Redmine : demandes');
    expect(t).toContain('Lecture seule : rien n’est jamais écrit dans l’outil.');
    expect(t).toContain('par exemple https://redmine.mon-organisation.fr');
    expect(t).toContain('clé d’API Redmine');
    expect(t).toContain('API REST');
    for (const p of [...html.matchAll(/pattern="([^"]*)"/g)].map((m) => m[1]!)) expect(() => new RegExp(`^(?:${p})$`, 'v'), p).not.toThrow();
  });
});

describe('CONN-S2d : valeur initiale, transport coché, aide de l’adresse', () => {
  it('(a) un descripteur sans paramètre obligatoire émet sa valeur initiale au choix, sans toucher un champ', async () => {
    const { REDMINE_DESCRIPTOR } = await vi.importActual<typeof import('../../src/core/connectors/descriptors/redmine')>('../../src/core/connectors/descriptors/redmine');
    expect(REDMINE_DESCRIPTOR.resource.params).toEqual([]);
    const seen: unknown[] = [];
    renderToStaticMarkup(createElement(RestSourceFormView, { descriptors: [REDMINE_DESCRIPTOR], value: null, onChange: (v) => seen.push(v), idBase: 's' }));
    expect(seen).toEqual([{ descriptor: REDMINE_DESCRIPTOR.id, version: REDMINE_DESCRIPTOR.version, params: {} }]);
    // Valeur déjà posée pour ce descripteur : rien n'est ré-émis (pas de boucle de rendu).
    const again: unknown[] = [];
    renderToStaticMarkup(createElement(RestSourceFormView, { descriptors: [REDMINE_DESCRIPTOR], value: { descriptor: REDMINE_DESCRIPTOR.id, version: REDMINE_DESCRIPTOR.version, params: {} }, onChange: (v) => again.push(v), idBase: 's' }));
    expect(again).toEqual([]);
  });

  it('(b) un seul bouton de transport coché à la fois : « Depuis un outil » décoche WebDAV', () => {
    const webdav = connectionFormSource.split('\n').find((l: string) => l.includes('Sur un serveur WebDAV (dont Nextcloud)'))!;
    expect(webdav).toMatch(/checked=\{transport === 'webdav' && !isSource && /);
  });

  it('(c) l’aide de l’adresse d’une source vient du descripteur, rien s’il n’en a pas', () => {
    expect(sourceAddressHint([entry()], null)).toBe('Adresse de l’API');
    expect(sourceAddressHint([entry()], { descriptor: 'essai-tickets', version: 1, params: {} })).toBe('Adresse de l’API');
    expect(sourceAddressHint([designed()], null)).toBeUndefined();
    expect(sourceAddressHint([entry()], { descriptor: 'inconnu', version: 1, params: {} })).toBeUndefined();
    expect(connectionFormSource).toContain('sourceAddressHint(');
  });
});
