/**
 * Descripteur d'une source REST (fiche `connecteurs-familles` §2.4 et §2.3, tranche CF1a) : essai R-10 (schéma, pointeurs,
 * adresse de la première page, règle 6) et essai R-3 b (forme canonique, empreinte d'une source : relecture v13, tour 3,
 * défaut 3 — la sensibilité de la forme canonique est prouvée là où rien d'autre ne la masque).
 */
import { describe, expect, it } from 'vitest';
import {
  canonicalSource,
  descriptorHeaders,
  parseDescriptor,
  pointerGet,
  recordsOfPage,
  resourceUrl,
  restSourceDescriptorSchema,
  sourceTable,
  sourceValuesProblem,
  SOURCE_ID_COLUMN,
  type RestSourceDescriptor,
} from '../../src/core/connectors/descriptor';

const BASE: RestSourceDescriptor = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'essai-tickets',
  version: 3,
  label: 'Tickets d’essai',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: 'Adresse de l’API' },
  auth: ['bearer'],
  tokenHint: 'Jeton',
  resource: {
    path: 'projects/{projet}/issues',
    params: [{ key: 'projet', label: 'Projet', pattern: '[a-z0-9.%-]+' }],
    query: { state: 'all' },
    filters: [{ key: 'labels', label: 'Étiquette', pattern: '[a-z-]*' }],
  },
  pagination: { kind: 'link-header', pageSize: 100 },
  records: {
    at: '/items',
    id: '/iid',
    skipIf: ['/pull_request'],
    columns: [
      { label: 'Titre', pointer: '/title', as: 'text' },
      { label: 'Statut', pointer: '/state', as: 'text' },
      { label: 'Étiquettes', pointer: '/labels', as: 'list', listItem: '/name' },
      { label: 'Échéance', pointer: '/due', as: 'date' },
    ],
  },
  docsUrl: 'https://outil.exemple.test/docs',
  checkedAgainst: 'essai',
};
const base = 'https://outil.exemple.test/api/v4/';
const values = (projet: string) => ({ params: { projet } });

describe('R-10 : schéma du descripteur', () => {
  it('témoin : le descripteur d’essai est accepté', () => {
    expect(parseDescriptor(JSON.stringify(BASE))).toEqual(BASE);
  });

  it('`write` refusé (lecture seule), par la lecture et par le schéma strict', () => {
    expect(() => parseDescriptor({ ...BASE, write: { update: {} } })).toThrow(/l’écriture vers une source \(« write »\) n’est pas traitée/);
    expect(restSourceDescriptorSchema.safeParse({ ...BASE, write: { update: {} } }).success).toBe(false);
  });

  it('`oauth2` refusé avec son motif', () => {
    expect(() => parseDescriptor({ ...BASE, auth: ['bearer', 'oauth2'] })).toThrow(/« oauth2 » n’est pas encore traitée par cette version/);
  });

  for (const [upper, lower] of [
    ['Authorization', 'authorization'],
    ['Cookie', 'cookie'],
    ['Proxy-Authorization', 'proxy-authorization'],
    ['Host', 'host'],
  ] as const) {
    it(`en-tête interdit refusé sous les deux formes : « ${upper} » et « ${lower} »`, () => {
      for (const name of [upper, lower]) {
        expect(() => parseDescriptor({ ...BASE, headers: { [name]: 'x' } }), name).toThrow(/En-tête interdit dans un descripteur/);
      }
    });
  }

  it('témoin : un en-tête ordinaire est permis', () => {
    expect(parseDescriptor({ ...BASE, headers: { 'X-Api-Version': '2022-11-28' } }).headers).toEqual({ 'X-Api-Version': '2022-11-28' });
  });

  it('pointeur invalide (« ~2 ») et paramètre de chemin non déclaré refusés', () => {
    expect(() => parseDescriptor({ ...BASE, records: { ...BASE.records, id: '/a~2b' } })).toThrow(/Pointeur JSON invalide/);
    expect(() => parseDescriptor({ ...BASE, resource: { ...BASE.resource, path: 'projects/{autre}/issues' } })).toThrow(/Paramètre « autre » du chemin non déclaré/);
  });
});

describe('R-10 : pointeurs JSON (RFC 6901)', () => {
  const doc = { 'a/b': { 'm~n': 7 }, list: [{ x: 1 }, { x: 2 }], vide: null };
  it('`~1` vaut « / », `~0` vaut « ~ », index de tableau, absent = undefined', () => {
    expect(pointerGet(doc, '/a~1b/m~0n')).toBe(7);
    expect(pointerGet(doc, '/list/1/x')).toBe(2);
    expect(pointerGet(doc, '')).toBe(doc);
    expect(pointerGet(doc, '/list/01')).toBeUndefined();
    expect(pointerGet(doc, '/absent/x')).toBeUndefined();
    expect(pointerGet(doc, '/vide')).toBeNull();
  });
});

describe('R-10 : adresse de la première page (`resourceUrl`)', () => {
  it('la valeur `../../../x` est encodée : l’adresse reste sous le chemin de base', () => {
    const u = new URL(resourceUrl(base, BASE, values('../../../x')));
    expect(u.pathname).toBe('/api/v4/projects/..%2F..%2F..%2Fx/issues');
    expect(u.searchParams.get('state')).toBe('all');
  });

  it('valeur « .. », valeur « . » et deux valeurs « . » accolées refusées (seconde défense)', () => {
    expect(() => resourceUrl(base, BASE, values('..'))).toThrow(/un segment du chemin vaut « \. » ou « \.\. »/);
    expect(() => resourceUrl(base, BASE, values('.'))).toThrow(/un segment du chemin vaut « \. » ou « \.\. »/);
    const twin = { resource: { path: 'p/{a}{b}/x', params: [], query: {} } };
    expect(() => resourceUrl(base, twin, { params: { a: '.', b: '.' } })).toThrow(/un segment du chemin vaut « \. » ou « \.\. »/);
  });

  it('« ... », « a..b » et « %2e%2e » gardés, sous le chemin de base', () => {
    for (const v of ['...', 'a..b', '%2e%2e']) {
      expect(new URL(resourceUrl(base, BASE, values(v))).pathname, v).toBe(`/api/v4/projects/${encodeURIComponent(v)}/issues`);
    }
  });

  it('base sans « / » final : l’adresse est construite sous `/api/v4/` ; filtre renseigné ajouté à la requête', () => {
    const u = new URL(resourceUrl('https://outil.exemple.test/api/v4', BASE, { params: { projet: 'x' }, filters: { labels: 'urgent' } }));
    expect(u.pathname).toBe('/api/v4/projects/x/issues');
    expect(u.searchParams.get('labels')).toBe('urgent');
  });
});

describe('R-10 : règle 6 (`sourceValuesProblem`)', () => {
  const ok = { descriptor: 'essai-tickets', version: 3, params: { projet: 'equipe' } };
  it('témoin : valeurs conformes', () => {
    expect(sourceValuesProblem(BASE, ok)).toBeNull();
    expect(sourceValuesProblem(BASE, { ...ok, filters: { labels: 'urgent' } })).toBeNull();
  });
  it('valeur « .. » refusée avec son motif (alors que le motif du paramètre admet les points)', () => {
    expect(sourceValuesProblem(BASE, { ...ok, params: { projet: '..' } })).toBe('Valeur refusée pour « Projet » : « . » et « .. » désignent un autre chemin. Rien n’est lu ni écrit.');
    expect(sourceValuesProblem(BASE, { ...ok, params: { projet: '.' } })).toBe('Valeur refusée pour « Projet » : « . » et « .. » désignent un autre chemin. Rien n’est lu ni écrit.');
    expect(sourceValuesProblem(BASE, { ...ok, params: { projet: 'a..b' } })).toBeNull();
  });
  it('version différente, clé inconnue, valeur manquante, valeur hors motif, filtre inconnu : refus avec motif', () => {
    expect(sourceValuesProblem(BASE, { ...ok, version: 2 })).toMatch(/^Le connecteur a changé : vérifiez les correspondances/);
    expect(sourceValuesProblem(BASE, { ...ok, params: { projet: 'equipe', autre: 'x' } })).toMatch(/^Paramètre « autre » inconnu/);
    expect(sourceValuesProblem(BASE, { ...ok, params: {} })).toMatch(/^Valeur manquante pour « Projet »/);
    expect(sourceValuesProblem(BASE, { ...ok, params: { projet: 'Équipe' } })).toMatch(/^Valeur de « Projet » hors de la forme attendue/);
    expect(sourceValuesProblem(BASE, { ...ok, filters: { autre: 'x' } })).toMatch(/^Filtre « autre » inconnu/);
    expect(sourceValuesProblem(BASE, null)).toMatch(/^Valeurs de la source illisibles/);
  });
});

describe('lecture d’une page (`recordsOfPage`)', () => {
  it('liste désignée, `skipIf`, identifiant numérique en texte, liste et date converties', () => {
    const body = { items: [{ iid: 4, title: 'A', state: 'opened', labels: [{ name: 'x' }, { name: 'y' }], due: '2026-11-02T10:00:00Z' }, { iid: 5, pull_request: { url: 'u' }, title: 'B' }] };
    expect(recordsOfPage(BASE, body)).toEqual({ rows: [['4', 'A', 'opened', 'x; y', '2026-11-02']], skipped: 1, cut: 0 });
    expect(descriptorHeaders(BASE)).toEqual([SOURCE_ID_COLUMN, 'Titre', 'Statut', 'Étiquettes', 'Échéance']);
  });
  it('réponse sans liste ou enregistrement sans identifiant : refus, rien n’est conclu', () => {
    expect(() => recordsOfPage(BASE, { autre: [] })).toThrow(/aucune liste d’enregistrements à « \/items »/);
    expect(() => recordsOfPage(BASE, { items: [{ title: 'sans identifiant' }] })).toThrow(/n’a pas d’identifiant lisible/);
  });
});

describe('R-3 b : forme canonique d’une source (empreinte)', () => {
  const headers = [SOURCE_ID_COLUMN, 'Titre', 'Mis à jour'];
  const linked = ['Titre'];
  const page1 = [['7', 'Sept', '2026-10-01'], ['10', 'Dix', '2026-10-01']];
  const page2 = [['2', 'Deux', '2026-10-01']];
  const reference = canonicalSource(headers, [...page1, ...page2], linked);

  it('pages rendues dans un autre ordre → forme égale', () => {
    expect(canonicalSource(headers, [...page2, ...[...page1].reverse()], linked)).toBe(reference);
  });
  it('colonne non reliée (`updated_at`) changée → forme égale', () => {
    expect(canonicalSource(headers, [...page1, ['2', 'Deux', '2026-10-19']], linked)).toBe(reference);
  });
  it('colonne reliée changée → forme différente', () => {
    expect(canonicalSource(headers, [...page1, ['2', 'Deux (renommé)', '2026-10-01']], linked)).not.toBe(reference);
  });
  it('tableau dans l’ordre canonique (code de caractère), rang = rang dans cet ordre', () => {
    const { table, canonical } = sourceTable(headers, [...page2, ...page1], linked);
    expect(table.rows.map((r) => [r.line, r.cells[0]])).toEqual([[2, '10'], [3, '2'], [4, '7']]);
    expect(canonical).toBe(reference);
  });
});
