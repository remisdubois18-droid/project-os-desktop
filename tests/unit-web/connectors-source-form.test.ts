/**
 * Choix d'un outil, requête de création d'une source et sous-formulaire REST (fiche `connecteurs-familles` §3.2,
 * CF1a, point 11), essai R-11 : fonctions pures (`source-choice.ts`) et vue rendue en statique (`renderToStaticMarkup`),
 * sans document simulé. La liste des descripteurs fournis de la version (vide en CF1a) est remplacée par un descripteur
 * d'essai (`vi.mock` de `descriptors/index.ts`) : sans lui, `RestSourceForm` ne pourrait rien rendre et le défaut
 * « descripteurs fournis rendus sans lire le catalogue » resterait invisible (R-11 d).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SOURCE_REMOTE_KINDS, type ConnectorCatalogEntry } from '../../src/core/contracts/api/connectors';
import { CONNECTOR_CATALOG, connectorActivatable, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { parseDescriptor, SOURCE_ID_COLUMN, type RestSourceDescriptor } from '../../src/core/connectors/descriptor';
import { RestSourceForm, RestSourceFormView } from '../../src/renderer/features/connectors/sources/RestSourceForm';
import { offeredSourceKinds, restDescriptorsOffered, sourceAddressHint, sourceCreateRequest } from '../../src/renderer/features/connectors/sources/source-choice';
import connectionFormSource from '../../src/renderer/features/connectors/ConnectionForm.tsx?raw';
import { connectionIntro, genreHint, rowsFrom, transportHint } from '../../src/renderer/features/connectors/ConnectionForm';
import { ConnectionAccess } from '../../src/renderer/features/connectors/ConnectionAccess';
import { analysisLine, SyncRowView } from '../../src/renderer/features/connectors/SyncPanel';
import { descriptorHeaders } from '../../src/core/connectors/descriptor';
import { decodeEntities } from '../helpers/texte-html';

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
// Bandeau d'équipe : lit l'application (`useQuery`), hors sujet ici.
vi.mock('../../src/renderer/features/connectors/TeamNotice', () => ({ TeamNotice: () => null }));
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
  statusLabel: 'à essayer avec votre compte',
  activatable: true,
  ...over,
});
/** Catalogue de la version, tel que le rend `connectors.catalog`. */
const versionCatalog: ConnectorCatalogEntry[] = CONNECTOR_CATALOG.map((d) => ({ ...d, statusLabel: connectorStatusLabel(d), activatable: connectorActivatable(d.id) }));
const designed = (over: Partial<ConnectorCatalogEntry> = {}) => entry({ status: 'designed', statusLabel: 'conçu', activatable: false, ...over });
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
const form = (catalog: ConnectorCatalogEntry[]) => renderToStaticMarkup(createElement(RestSourceForm, { catalog, value: null, onChange: () => undefined, idBase: 's' }));

describe('R-11 a : le choix suit les entrées activables du catalogue', () => {
  it('catalogue de la version : seuls les descripteurs fournis (Redmine, GitLab, OpenProject, Azure DevOps Server, Jira Cloud, Jira par requête, Trello, GitHub, GLPI par clé ou par sa page, Jira Data Center, Azure DevOps en ligne, Asana, Todoist) sont offerts ; le descripteur d’essai, absent du catalogue, ne l’est pas ; entrée « conçue » : rien', async () => {
    const { PROVIDED_DESCRIPTORS: real } = await vi.importActual<typeof import('../../src/core/connectors/descriptors/index')>('../../src/core/connectors/descriptors/index');
    const provided = ['redmine-issues', 'gitlab-project-issues', 'openproject-work-packages', 'azure-devops-server-work-items', 'jira-cloud-issues', 'jira-cloud-issues-jql', 'trello-board-cards', 'trello-board-lists', 'trello-boards', 'github-repo-issues', 'glpi-tickets', 'glpi-tickets-connexion', 'jira-data-center-issues', 'azure-devops-services-work-items', 'asana-project-tasks', 'todoist-project-tasks'];
    const without = (...ids: string[]) => versionCatalog.map((e) => (ids.includes(e.id) ? { ...e, activatable: false } : e));
    expect(real.map((d) => d.id)).toEqual(provided);
    expect(offeredSourceKinds(versionCatalog, real)).toEqual(['rest']);
    expect(restDescriptorsOffered(versionCatalog, real).map((d) => d.id)).toEqual(provided);
    expect(offeredSourceKinds(versionCatalog, [ESSAI])).toEqual([]);
    expect(offeredSourceKinds([designed()], [ESSAI])).toEqual([]);
    expect(offeredSourceKinds(without('redmine'), real)).toEqual(['rest']);
    expect(restDescriptorsOffered(without('redmine'), real).map((d) => d.id)).toEqual(['gitlab-project-issues', 'openproject-work-packages', 'azure-devops-server-work-items', 'jira-cloud-issues', 'jira-cloud-issues-jql', 'trello-board-cards', 'trello-board-lists', 'trello-boards', 'github-repo-issues', 'glpi-tickets', 'glpi-tickets-connexion', 'jira-data-center-issues', 'azure-devops-services-work-items', 'asana-project-tasks', 'todoist-project-tasks']);
    expect(offeredSourceKinds(without('redmine', 'gitlab', 'openproject', 'azure-devops-server', 'jira', 'jira-jql', 'trello', 'trello-lists', 'trello-boards', 'github', 'glpi', 'glpi-connexion', 'jira-data-center', 'azure-devops-services', 'asana', 'todoist'), real)).toEqual([]);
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
    expect(text(html)).toContain('Caractères admis : lettres minuscules, chiffres et tiret.');
    expect(text(html)).not.toContain('^[a-z0-9');
    expect(html).toContain('pattern="^[a-z0-9\\-]+$"');
  });

  it('motif rendu permis par le navigateur (relecture 1, défaut 7) : le descripteur passe le schéma, et chaque attribut `pattern` se compile comme le navigateur le compile (`^(?:motif)$`, drapeau `v`)', () => {
    expect(parseDescriptor(JSON.parse(JSON.stringify(ESSAI)))).toEqual(ESSAI);
    const html = renderToStaticMarkup(createElement(RestSourceFormView, { descriptors: [ESSAI], value: null, onChange: () => undefined, idBase: 's' }));
    const patterns = [...html.matchAll(/pattern="([^"]*)"/g)].map((m) => decodeEntities(m[1]!));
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
  it('le formulaire du catalogue de la version nomme Redmine, explique l’adresse et la clé d’API, et dit que la lecture n’écrit rien', async () => {
    const { REDMINE_DESCRIPTOR } = await vi.importActual<typeof import('../../src/core/connectors/descriptors/redmine')>('../../src/core/connectors/descriptors/redmine');
    const html = renderToStaticMarkup(createElement(RestSourceFormView, { descriptors: [REDMINE_DESCRIPTOR], value: null, onChange: () => undefined, idBase: 's' }));
    const t = text(html);
    expect(t).toContain('Depuis un outil : Redmine : demandes');
    expect(t).toContain('La lecture n’écrit jamais rien dans l’outil.');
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

  it('(b) le choix d’un outil et l’emplacement d’un fichier ne sont jamais ensemble à l’écran (essai rendu : `connectors-outil-ecrans.test.ts`)', () => {
    const place = connectionFormSource.slice(0, connectionFormSource.indexOf('<legend>Emplacement du fichier</legend>'));
    expect(place.slice(place.lastIndexOf('{!existing'))).toMatch(/^\{!existing && !tool && \(/);
  });

  it('(c) l’aide de l’adresse d’une source vient du descripteur, rien s’il n’en a pas', () => {
    expect(sourceAddressHint([entry()], null)).toBe('Adresse de l’API');
    expect(sourceAddressHint([entry()], { descriptor: 'essai-tickets', version: 1, params: {} })).toBe('Adresse de l’API');
    expect(sourceAddressHint([designed()], null)).toBeUndefined();
    expect(sourceAddressHint([entry()], { descriptor: 'inconnu', version: 1, params: {} })).toBeUndefined();
    expect(connectionFormSource).toContain('sourceAddressHint(');
  });
});


/** Descripteurs réellement fournis (le module est remplacé plus haut par le descripteur d'essai). */
const { PROVIDED_DESCRIPTORS: REAL_DESCRIPTORS } = await vi.importActual<typeof import('../../src/core/connectors/descriptors/index')>('../../src/core/connectors/descriptors/index');

/** CORR-UC39-ECRAN : l'écran d'une source parle comme un outil, jamais comme le connecteur de fichiers. */
const FILE_WORDS = /WebDAV|Tableur|fichier sera créé|Colonne du fichier|Nouvelle ligne du fichier|aucun réseau|lu et écrit/i;

describe('CORR-UC39-ECRAN défauts 1 et 2 : vocabulaire d’un outil', () => {
  it('introduction et aide de l’emplacement : pour une source, ni « fichier », ni « aucun réseau », ni « lu et écrit »', () => {
    for (const t of [connectionIntro(true), transportHint('webdav', true)]) {
      expect(t).not.toMatch(FILE_WORDS);
      expect(t).not.toMatch(/fichier/i);
    }
    expect(connectionIntro(true)).toMatch(/outil/);
    expect(transportHint('webdav', true)).toContain('L’outil n’est lu qu’à l’analyse et à l’application.');
    expect(genreHint('spreadsheet', false, true)).not.toMatch(/bidirectionnel|fichier/i);
    expect(genreHint('spreadsheet', false, false)).toContain('Bidirectionnel');
    // Les textes du connecteur de fichiers restent ceux d'avant.
    expect(connectionIntro(false)).toContain('Échange par un fichier que vous choisissez');
    expect(transportHint('file', false)).toBe('Aucun réseau ni compte.');
    expect(transportHint('webdav', false)).toContain('lu et écrit par le réseau');
  });

  it('fiche d’accès d’une source : « Accès à l’outil », jeton ou clé d’API, « rien n’est écrit dans l’outil » ; fichier : « Serveur WebDAV » et « Mot de passe d’application » inchangés', () => {
    const base = { id: 'c1', rev: 1, transport: 'webdav', hasSecret: false, secretToReEnter: false, kind: 'spreadsheet', policy: { mode: 'confirm' }, filePath: 'https://redmine.test' };
    const source = { ...base, remote: { kind: 'rest', url: 'https://redmine.test', auth: 'basic', username: 'pat', source: { descriptor: 'redmine-issues', version: 1, params: {} } } };
    const file = { ...base, remote: { kind: 'webdav', url: 'https://nc.test/f.csv', auth: 'basic', username: 'moi' } };
    const t = (c: unknown) => text(renderToStaticMarkup(createElement(ConnectionAccess, { connection: c as never, onChanged: () => undefined })));
    const s = t(source);
    expect(s).toContain('Accès à l’outil');
    expect(s).toContain('Jeton d’accès ou clé d’API');
    expect(s).toContain('Lecture seule : rien n’est écrit dans l’outil.');
    expect(s).not.toMatch(/WebDAV|mot de passe d’application|aucun fichier/i);
    const f = t(file);
    expect(f).toContain('Serveur WebDAV');
    expect(f).toContain('Mot de passe d’application');
    expect(f).toContain('Lecture seule : aucun fichier n’est écrit.');
  });

  it('politique d’écriture : jamais proposée là où le service la refuse (outil lu, agenda reçu) ; gardée pour un fichier et un agenda exporté', () => {
    const base = { id: 'c1', rev: 1, transport: 'file', hasSecret: false, secretToReEnter: false, kind: 'spreadsheet', policy: { mode: 'confirm' }, filePath: '/essai/suivi.csv' };
    const remote = (kind: string) => ({ ...base, transport: 'webdav', remote: { kind, url: 'https://outil.exemple.test', auth: 'none' } });
    const calendar = (over: object) => ({ ...base, kind: 'calendar', calendar: { calendarName: 'Projet', include: { actions: true, milestones: true, meetings: true }, ...over } });
    const t = (c: unknown) => text(renderToStaticMarkup(createElement(ConnectionAccess, { connection: c as never, onChanged: () => undefined })));
    for (const kind of SOURCE_REMOTE_KINDS) {
      expect(t(remote(kind)), kind).not.toMatch(/Politique d’écriture|Enregistrer la politique|fichier/);
      expect(t(remote(kind)), kind).toContain('Chaque lecture de l’outil est confirmée par vous.');
    }
    const incoming = t(calendar({ direction: 'incoming' }));
    expect(incoming).not.toMatch(/Politique d’écriture|Enregistrer la politique/);
    expect(incoming).toContain('Chaque lecture de l’agenda est confirmée par vous.');
    for (const c of [base, remote('webdav'), calendar({}), { ...calendar({}), transport: 'webdav', remote: { kind: 'caldav', url: 'https://agenda.exemple.test/projet/', auth: 'none' } }]) {
      expect(t(c)).toContain('Enregistrer la politique');
      expect(t(c)).not.toContain('est confirmée par vous');
    }
  });

  it('analyse d’une source : « lecture de l’outil », jamais « le fichier sera créé » ; fichier inchangé', () => {
    const a = (exists: boolean) => ({ first: true, file: { fileName: 'redmine.test', sheet: null, exists, dataRows: 120 } }) as never;
    expect(analysisLine(a(false), 'source')).not.toMatch(FILE_WORDS);
    expect(analysisLine(a(false), 'source')).toContain('l’outil « redmine.test »');
    expect(analysisLine(a(true), 'source')).toContain('120 enregistrements lus');
    expect(analysisLine(a(false), 'file')).toContain('(le fichier sera créé)');
  });

  it('ligne analysée d’une source : « Nouvelle ligne de l’outil » ; ancienne valeur vide dite « vide », pas « « » »', () => {
    const row = {
      id: 'r1', line: 1, ref: null, title: 'Demande 101', kind: 'new_in_file', status: 'create', errors: [], warnings: [], state: null, allowed: ['create', 'skip'], decision: 'create', decisionTaken: false, itemId: null,
      changes: [{ target: 'title', label: 'Titre', master: 'file', direction: 'to_project', project: '', file: 'Demande 101', result: 'Demande 101', base: null }],
    };
    const html = renderToStaticMarkup(createElement('table', null, createElement('tbody', null, createElement(SyncRowView, { row: row as never, choices: {}, onResolve: () => undefined, onDecide: () => undefined, peer: 'source' }))));
    const t = text(html);
    expect(t).toContain('Nouvelle ligne de l’outil');
    expect(t).not.toContain('Nouvelle ligne du fichier');
    expect(t).not.toContain('« » →');
    expect(t).toContain('(vide) → « Demande 101 »');
  });
});

describe('CORR-UC39-ECRAN défaut 3 : correspondances proposées d’office', () => {
  it('pour chacun des seize descripteurs fournis, toute colonne cochée d’office est lue par le descripteur (« Description », « Priorité », « Début », « Échéance » décochées si absentes)', () => {
    const labels = ['Titre', 'Description', 'Statut', 'Priorité', 'Début', 'Échéance', 'Responsable'];
    const inspection = {
      targets: labels.map((l) => ({ key: l, label: l })),
      suggestion: { idColumn: 'Référence', fields: labels.map((l) => ({ target: l, column: l, master: 'project' })) },
      problems: [],
    } as never;
    expect(REAL_DESCRIPTORS).toHaveLength(16);
    for (const d of REAL_DESCRIPTORS) {
      const headers = descriptorHeaders(d);
      const rows = rowsFrom(inspection, null, headers);
      expect(rows.filter((r) => r.enabled).every((r) => headers.includes(r.column)), d.id).toBe(true);
      expect(rows.filter((r) => !headers.includes(r.column)).every((r) => !r.enabled), d.id).toBe(true);
      expect(rows.find((r) => r.target === 'Titre')!.enabled, d.id).toBe(true);
    }
    // Sans liste de colonnes (fichier) : tout reste coché comme avant.
    expect(rowsFrom(inspection, null).every((r) => r.enabled)).toBe(true);
  });

  it('un refus possible est dit à côté du champ fautif (colonne inconnue de l’outil), pas seulement en bas', () => {
    expect(connectionFormSource).toContain('n’existe pas dans l’outil');
  });
});

describe('CORR-UC39-ECRAN défauts 5 et 7 : forme attendue en phrase, libellés en gras', () => {
  it('plus aucune expression régulière brute montrée ; les motifs compliqués ne montrent rien', () => {
    for (const d of [...REAL_DESCRIPTORS, ESSAI]) {
      const html = renderToStaticMarkup(createElement(RestSourceFormView, { descriptors: [d], value: null, onChange: () => undefined, idBase: 's' }));
      expect(text(html), d.id).not.toMatch(/Forme attendue|\[A-Za-z|\(\?:|\\/);
    }
    const redmine = REAL_DESCRIPTORS.find((d) => d.id === 'redmine-issues')!;
    expect(text(renderToStaticMarkup(createElement(RestSourceFormView, { descriptors: [redmine], value: null, onChange: () => undefined, idBase: 's' })))).toContain('Caractères admis : lettres, chiffres, tiret bas et tiret.');
  });

  it('les libellés « Connecteur » et de paramètre passent par le champ de formulaire (même gras que les autres)', () => {
    const redmine = REAL_DESCRIPTORS.find((d) => d.id === 'redmine-issues')!;
    const two = [redmine, REAL_DESCRIPTORS[1]!];
    const html = renderToStaticMarkup(createElement(RestSourceFormView, { descriptors: two, value: null, onChange: () => undefined, idBase: 's' }));
    expect(html).toMatch(/class="form-field[^"]*"><label[^>]*>Connecteur/);
    expect(html).toMatch(/class="form-field[^"]*"><label[^>]*>Projet Redmine/);
  });
});
