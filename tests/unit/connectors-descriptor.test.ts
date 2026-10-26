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
import { GENERIC_DESCRIPTOR } from '../helpers/simulated/rest-profiles/generique';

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
    params: [{ key: 'projet', label: 'Projet', pattern: '[a-z0-9.%\\-]+' }],
    query: { state: 'all' },
    filters: [{ key: 'labels', label: 'Étiquette', pattern: '[a-z\\-]*' }],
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

  describe('`tokenHeader` (CONN-S2c) : nom de l’en-tête qui porte le jeton', () => {
    it('accepté : un nom ordinaire avec `bearer`, sous deux casses', () => {
      expect(parseDescriptor({ ...BASE, tokenHeader: 'X-Redmine-API-Key' }).tokenHeader).toBe('X-Redmine-API-Key');
      expect(parseDescriptor({ ...BASE, tokenHeader: 'PRIVATE-TOKEN', auth: ['basic', 'bearer'] }).tokenHeader).toBe('PRIVATE-TOKEN');
    });

    for (const name of ['Authorization', 'authorization', 'Cookie', 'Host', 'Proxy-Authorization', 'proxy-x', 'Content-Length', 'Transfer-Encoding', 'Connection', 'Upgrade', 'Content-Type', 'Accept', 'User-Agent', 'user-agent']) {
      it(`refusé : « ${name} »`, () => {
        expect(() => parseDescriptor({ ...BASE, tokenHeader: name })).toThrow(/En-tête interdit pour porter le jeton/);
      });
    }

    it('refusé : nom invalide (espace, retour à la ligne, deux-points, trop long, vide)', () => {
      for (const name of ['X Key', 'X-Key\r\nX-Evil: 1', 'X-Key:', 'X'.repeat(65), '']) {
        expect(() => parseDescriptor({ ...BASE, tokenHeader: name }), JSON.stringify(name)).toThrow(/Nom d’en-tête invalide/);
      }
    });

    it('refusé : doublon d’un en-tête fixe du descripteur (sans casse)', () => {
      expect(() => parseDescriptor({ ...BASE, tokenHeader: 'X-Api-Key', headers: { 'x-api-key': 'fixe' } })).toThrow(/déjà un en-tête fixe/);
    });

    it('refusé : sans authentification `bearer`', () => {
      expect(() => parseDescriptor({ ...BASE, tokenHeader: 'X-Api-Key', auth: ['basic'] })).toThrow(/suppose l’authentification « bearer »/);
    });

    it('un descripteur qui porte une valeur de secret reste refusé (schéma strict) ; la valeur ne tient pas dans `tokenHeader`', () => {
      expect(restSourceDescriptorSchema.safeParse({ ...BASE, token: 'jeton-secret' }).success).toBe(false);
      expect(restSourceDescriptorSchema.safeParse({ ...BASE, tokenValue: 'jeton-secret' }).success).toBe(false);
      expect(restSourceDescriptorSchema.safeParse({ ...BASE, tokenHeader: 'X-Key: jeton-secret' }).success).toBe(false);
    });
  });

  it('motif invalide sous le drapeau `v` du navigateur refusé (relecture 1, défaut 7) : `[a-z0-9-]*`, permis en `u`, refusé avec son motif ; `[a-z0-9\\-]*` permis', () => {
    const withPattern = (pattern: string) => ({ ...BASE, resource: { ...BASE.resource, params: [{ key: 'projet', label: 'Projet', pattern }] } });
    expect(() => new RegExp('^(?:[a-z0-9-]*)$', 'u')).not.toThrow();
    expect(() => parseDescriptor(withPattern('[a-z0-9-]*'))).toThrow(/Motif invalide : expression régulière attendue, compilable avec le drapeau « v »/);
    expect(() => parseDescriptor({ ...BASE, resource: { ...BASE.resource, filters: [{ key: 'labels', label: 'Étiquette', pattern: '[a-z-]*' }] } })).toThrow(/drapeau « v »/);
    expect(parseDescriptor(withPattern('[a-z0-9\\-]*')).resource.params[0]!.pattern).toBe('[a-z0-9\\-]*');
  });

  it('témoin : le descripteur générique des essais d’intégration passe le schéma', () => {
    expect(parseDescriptor(JSON.parse(JSON.stringify(GENERIC_DESCRIPTOR)))).toEqual(GENERIC_DESCRIPTOR);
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
  it('motif propre au drapeau `v` (`[\\w--\\d]+`, différence de classes) : accepté par le schéma, appliqué par la règle 6 comme par le navigateur (relecture 1, défaut 7)', () => {
    const d = parseDescriptor({ ...BASE, resource: { ...BASE.resource, params: [{ key: 'projet', label: 'Projet', pattern: '[\\w--\\d]+' }] } });
    expect(sourceValuesProblem(d, { ...ok, params: { projet: 'equipe' } })).toBeNull();
    expect(sourceValuesProblem(d, { ...ok, params: { projet: 'equipe1' } })).toMatch(/^Valeur de « Projet » hors de la forme attendue/);
  });
});

describe('lecture d’une page (`recordsOfPage`)', () => {
  it('liste désignée, `skipIf`, identifiant numérique en texte, liste et date converties', () => {
    const body = { items: [{ iid: 4, title: 'A', state: 'opened', labels: [{ name: 'x' }, { name: 'y' }], due: '2026-11-02T10:00:00Z' }, { iid: 5, pull_request: { url: 'u' }, title: 'B' }] };
    expect(recordsOfPage(BASE, body, ['Titre'])).toEqual({ rows: [['4', 'A', 'opened', 'x; y', '2026-11-02']], skipped: 1, cut: 0 });
    expect(descriptorHeaders(BASE)).toEqual([SOURCE_ID_COLUMN, 'Titre', 'Statut', 'Étiquettes', 'Échéance']);
  });
  it('réponse sans liste ou enregistrement sans identifiant : refus, rien n’est conclu', () => {
    expect(() => recordsOfPage(BASE, { autre: [] }, [])).toThrow(/aucune liste d’enregistrements à « \/items »/);
    expect(() => recordsOfPage(BASE, { items: [{ title: 'sans identifiant' }] }, [])).toThrow(/n’a pas d’identifiant lisible/);
  });
  it('cellules de plus de 10 000 caractères : toutes coupées ; seules celles des colonnes reliées comptées (relecture 3, défaut 2)', () => {
    const long = (c: string) => c.repeat(12_000);
    const body = { items: [{ iid: 1, title: long('a'), state: long('b'), labels: [{ name: long('c') }] }, { iid: 2, title: long('d'), state: 'x'.repeat(10_000) }] };
    const page = recordsOfPage(BASE, body, ['Titre', 'Statut']);
    expect(page.rows.map((r) => r.map((c) => c.length))).toEqual([[1, 10_000, 10_000, 10_000, 0], [1, 10_000, 10_000, 0, 0]]);
    expect(page.rows.map((r) => r.slice(1, 4).map((c) => c === '' || c.endsWith('…')))).toEqual([[true, true, true], [true, false, true]]);
    expect(page.cut, 'Titre ×2 et Statut ×1 comptés ; Étiquettes (non reliée) coupée sans compte ; Statut à 10 000 tout juste non coupé').toBe(3);
    expect(recordsOfPage(BASE, body, []).cut, 'aucune colonne reliée').toBe(0);
    expect(recordsOfPage(BASE, body, ['Étiquettes']).cut).toBe(1);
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
