/**
 * Genre d'authentification « clé et jeton » et paramètre substitué dans la requête (fiche CONN-JT2, UC-39) : aide pure
 * `key-token.ts`, schéma du descripteur (`key-token`, D-JT-5), règle d'usage (D-JT-3), contrat (`apiKey`), descripteurs
 * Trello et Jira fournis. Remplace `conn-jt-trello-faisabilite.test.ts` (CONN-JT) : son essai rouge « descripteur Trello
 * souhaité » est devenu l'essai ordinaire « key-token accepté » ci-dessous ; ses refus 2 et 4 sont gardés ici.
 */
import { describe, expect, it } from 'vitest';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api/index';
import { WEBDAV_AUTHS } from '../../src/core/contracts/api/connectors';
import { SECRET_PARAM } from '../../src/core/contracts/capture';
import { CONNECTOR_CATALOG, connectorActivatable, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { parseDescriptor, resourceUrl, sourceValuesProblem, type RestSourceDescriptor } from '../../src/core/connectors/descriptor';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { JIRA_DESCRIPTOR, JIRA_JQL_DESCRIPTOR } from '../../src/core/connectors/descriptors/jira';
import { TRELLO_BOARDS_DESCRIPTOR } from '../../src/core/connectors/descriptors/trello-boards';
import { TRELLO_CARDS_DESCRIPTOR } from '../../src/core/connectors/descriptors/trello-cards';
import { TRELLO_LISTS_DESCRIPTOR } from '../../src/core/connectors/descriptors/trello-lists';
import { keyTokenAuthorization, keyTokenPartsProblem, packKeyToken, secretsToMask, unpackKeyToken } from '../../src/core/connectors/key-token';
import { scrubSecrets } from '../../src/core/providers/transport';
import { bindSecret, rawSecret, readBoundSecret } from '../../src/core/providers/secret-binding';
import { usageProblem, type UsageContext } from '../../src/backend/modules/connectors/usable';
import { availableDescriptors, usageContextFor } from '../../src/backend/modules/connectors/descriptor-source';

const KEY = 'cle-trello-FICTIVE-0000';
const TOKEN = 'jeton-trello-FICTIF-1111';

const message = (fn: () => unknown): string => {
  try {
    fn();
    return '';
  } catch (e) {
    return (e as Error).message;
  }
};

describe('aide « clé et jeton » (key-token.ts)', () => {
  it('une seule valeur porte les deux parties ; elle se relit ; toute autre valeur est illisible', () => {
    const packed = packKeyToken(KEY, TOKEN);
    expect(typeof packed).toBe('string');
    expect(unpackKeyToken(packed)).toEqual({ apiKey: KEY, token: TOKEN });
    for (const other of [null, '', TOKEN, '{}', '[]', 'null', JSON.stringify({ apiKey: KEY, token: TOKEN }), JSON.stringify({ form: 'project-os/key-token', v: 2, apiKey: KEY, token: TOKEN }), JSON.stringify({ form: 'project-os/key-token', v: 1, apiKey: KEY }), JSON.stringify({ form: 'project-os/key-token', v: 1, apiKey: 3, token: TOKEN })]) {
      expect(unpackKeyToken(other), String(other)).toBeNull();
    }
  });

  it('la valeur traverse la liaison à l’adresse (bindSecret) sans changement', () => {
    const stored = bindSecret(packKeyToken(KEY, TOKEN), 'https://api.trello.com', 'key-token:');
    const read = readBoundSecret(stored, 'https://api.trello.com', 'key-token:');
    expect(read.state).toBe('ok');
    expect(unpackKeyToken(read.secret)).toEqual({ apiKey: KEY, token: TOKEN });
    expect(readBoundSecret(stored, 'https://ailleurs.example', 'key-token:').state).toBe('other-address');
  });

  it('en-tête exact : Authorization: OAuth oauth_consumer_key="<clé>", oauth_token="<jeton>"', () => {
    expect(keyTokenAuthorization(packKeyToken(KEY, TOKEN))).toBe(`OAuth oauth_consumer_key="${KEY}", oauth_token="${TOKEN}"`);
  });

  it('secret absent, illisible, partie manquante ou non envoyable : refus lisible, qui ne cite jamais une partie', () => {
    expect(message(() => keyTokenAuthorization(null))).toBe('Aucune clé d’API ni aucun jeton enregistrés dans le coffre du poste pour cette connexion.');
    // Un secret simple (rangé avant un changement d'authentification, ou forme inconnue) : jamais envoyé tel quel.
    const alone = message(() => keyTokenAuthorization(TOKEN));
    expect(alone).toContain('Ressaisissez la clé d’API et le jeton');
    expect(alone).not.toContain(TOKEN);
    for (const [k, t] of [['', TOKEN], [KEY, ''], [`${KEY}\n`, TOKEN], [KEY, `${TOKEN}\r\nX-Autre: 1`], [`a"${KEY}`, TOKEN], [KEY, `${TOKEN}", oauth_x="1`], [`${KEY} `, TOKEN], [KEY, `jétön-${TOKEN}`], [KEY, `${TOKEN}\\`]] as const) {
      const m = message(() => keyTokenAuthorization(packKeyToken(k, t)));
      expect(m, JSON.stringify([k, t])).toMatch(/Rien n’est lu ni écrit\.$/);
      expect(m).not.toContain(KEY);
      expect(m).not.toContain(TOKEN);
      expect(keyTokenPartsProblem(k, t), JSON.stringify([k, t])).not.toBeNull();
    }
    expect(keyTokenPartsProblem(KEY, TOKEN)).toBeNull();
    // Plancher de 4 caractères (SEC-C-3) : en dessous, le masquage ne tient pas.
    expect(keyTokenPartsProblem('abc', TOKEN)).toContain('moins de 4 caractères');
    expect(keyTokenPartsProblem(KEY, 'abc')).toContain('moins de 4 caractères');
  });

  it('parties à masquer : chacune des deux, jamais la valeur rangée entière ; un secret simple reste lui-même', () => {
    const packed = packKeyToken(KEY, TOKEN);
    expect(secretsToMask(packed)).toEqual([KEY, TOKEN]);
    expect(secretsToMask(rawSecret(bindSecret(packed, 'https://api.trello.com', 'key-token:')))).toEqual([KEY, TOKEN]);
    expect(secretsToMask(TOKEN)).toEqual([TOKEN]);
    expect(secretsToMask(null)).toEqual([]);
    const leak = `invalid key ${KEY} ; token ${TOKEN.slice(0, 12)}… refusé ; forme rangée project-os/key-token`;
    const scrubbed = scrubSecrets(leak, secretsToMask(packed));
    expect(scrubbed).not.toContain(KEY);
    expect(scrubbed).not.toContain(TOKEN.slice(0, 12));
    // La valeur rangée n'est pas un secret à masquer : un mot du texte n'est pas pris pour un fragment de sa forme.
    expect(scrubbed).toContain('project-os/key-token');
    // Masquer la valeur rangée entière masquerait à tort les mots de sa forme (et tout texte qui les reprend).
    expect(scrubSecrets(leak, [packed])).not.toContain('project-os/key-token');
  });
});

describe('contrat : genre « key-token » et champ « apiKey »', () => {
  it('« key-token » après les trois premiers genres, inchangés ; puis les genres d’E7-0 (CF-FINALISATION)', () => {
    expect([...WEBDAV_AUTHS]).toEqual(['none', 'basic', 'bearer', 'key-token', 'session-key', 'oauth2']);
  });

  it('connectors.setSecret : apiKey facultatif, même plancher (4) et même plafond (4000) que secret ; nom reconnu comme secret', () => {
    const schema = API_PARAM_SCHEMAS['connectors.setSecret']!;
    const id = '01HZZZZZZZZZZZZZZZZZZZZZZZ';
    const ok = (p: unknown) => schema.safeParse(p).success;
    const base = ok({ id, secret: TOKEN });
    expect(base, 'forme d’avant acceptée').toBe(true);
    expect(ok({ id, secret: TOKEN, apiKey: KEY })).toBe(true);
    expect(ok({ id, secret: TOKEN, apiKey: 'abc' })).toBe(false);
    expect(ok({ id, secret: TOKEN, apiKey: 'a'.repeat(4000) })).toBe(true);
    expect(ok({ id, secret: TOKEN, apiKey: 'a'.repeat(4001) })).toBe(false);
    expect(ok({ id, apiKey: KEY })).toBe(false);
    expect(SECRET_PARAM.test('apiKey')).toBe(true);
  });
});

const base = {
  format: 'project-os/connector-descriptor',
  formatVersion: 1,
  id: 'essai-cle-jeton',
  version: 1,
  label: 'Essai',
  family: 'Gestion de projet',
  baseUrl: { suggested: null, hint: '' },
  auth: ['key-token'],
  tokenHint: '',
  resource: { path: '1/boards/{board}/cards', params: [{ key: 'board', label: 'Tableau', pattern: '[A-Za-z0-9]{8,24}' }], query: {} },
  pagination: { kind: 'link-header', pageSize: 100 },
  records: { at: '', id: '/id', columns: [{ label: 'Titre', pointer: '/name', as: 'text' }] },
  docsUrl: '',
  checkedAgainst: '',
} as const;
const refusal = (d: unknown): string => message(() => parseDescriptor(d));
/** Tous les écarts d'un descripteur refusé (le message n'en cite que le premier). */
const refusals = (d: unknown): string => {
  try {
    parseDescriptor(d);
    return '';
  } catch (e) {
    return JSON.stringify((e as { details?: unknown }).details ?? (e as Error).message);
  }
};

describe('descripteur : genre « key-token »', () => {
  it('accepté par le schéma (ancien essai rouge de faisabilité de CONN-JT)', () => {
    expect(parseDescriptor(base).auth).toEqual(['key-token']);
    expect(refusal({ ...base, auth: ['oauth2'] })).toContain('« oauth2 » n’est pas encore traitée');
    expect(refusal({ ...base, auth: ['cle-et-jeton'] })).toMatch(/^Descripteur de connecteur refusé : auth/);
  });

  it('jamais d’en-tête de jeton avec « key-token » : l’en-tête est composé par l’échange', () => {
    expect(refusals({ ...base, tokenHeader: 'X-Trello-Token' })).toContain('« key-token »');
    expect(refusal({ ...base, auth: ['bearer', 'key-token'], tokenHeader: 'X-Trello-Token' })).toContain('« key-token »');
    expect(parseDescriptor({ ...base, auth: ['bearer'], tokenHeader: 'X-Trello-Token' }).tokenHeader).toBe('X-Trello-Token');
  });

  it('Authorization reste interdit comme en-tête fixe et comme porteur du jeton ; aucun gabarit d’en-tête dans un descripteur', () => {
    expect(refusal({ ...base, headers: { Authorization: `OAuth oauth_consumer_key="${KEY}"` } })).toContain('En-tête interdit dans un descripteur');
    expect(refusal({ ...base, auth: ['bearer'], tokenHeader: 'Authorization' })).toContain('En-tête interdit pour porter le jeton');
    expect(refusal({ ...base, tokenFormat: 'OAuth oauth_consumer_key="{key}", oauth_token="{token}"' })).toMatch(/Descripteur de connecteur refusé/);
  });
});

describe('descripteur : paramètre déclaré substitué dans une valeur de la requête (D-JT-5)', () => {
  const withQuery = (query: Record<string, string>, params: readonly { key: string; label: string; pattern: string }[] = [{ key: 'projet', label: 'Projet', pattern: '[A-Z][A-Z0-9_]{1,9}' }]) => ({ ...base, auth: ['basic'], resource: { path: 'rest/api/3/search/jql', params, query } });

  it('« {clé} » d’un paramètre déclaré : valeur brute substituée, encodée une seule fois', () => {
    const d = parseDescriptor(withQuery({ jql: 'project = "{projet}" ORDER BY created ASC', fields: 'summary' }));
    const url = resourceUrl('https://site.example/', d, { params: { projet: 'INTRA_2' } });
    expect(new URL(url).searchParams.get('jql')).toBe('project = "INTRA_2" ORDER BY created ASC');
    expect(url).toContain('jql=project+%3D+%22INTRA_2%22+ORDER+BY+created+ASC');
    expect(url).not.toContain('%2522');
    // Une valeur qui demande un encodage : une seule passe (pas de « %2520 »).
    const free = parseDescriptor(withQuery({ q: 'a {x} b' }, [{ key: 'x', label: 'X', pattern: '.{1,50}' }]));
    const u2 = resourceUrl('https://site.example/', free, { params: { x: 'é &=%20' } });
    expect(new URL(u2).searchParams.get('q')).toBe('a é &=%20 b');
    expect(u2).toContain('q=a+%C3%A9+%26%3D%2520+b');
  });

  it('paramètre non déclaré dans la requête : descripteur refusé', () => {
    expect(refusal(withQuery({ jql: 'project = "{autre}"' }))).toContain('Paramètre « autre » de la requête non déclaré.');
    expect(refusal(withQuery({ jql: 'project = "{projet}"' }, []))).toContain('Paramètre « projet » de la requête non déclaré.');
  });

  it('une valeur saisie n’est jamais relue comme un gabarit ; des accolades qui ne sont pas « {clé} » restent telles quelles', () => {
    const d = parseDescriptor(withQuery({ q: '{a}-{b}', filters: '[{"status":{"operator":"*"}}]' }, [{ key: 'a', label: 'A', pattern: '.{1,50}' }, { key: 'b', label: 'B', pattern: '.{1,50}' }]));
    const q = new URL(resourceUrl('https://site.example/', d, { params: { a: '{b}', b: 'deux' } })).searchParams;
    expect(q.get('q')).toBe('{b}-deux');
    expect(q.get('filters')).toBe('[{"status":{"operator":"*"}}]');
  });

  it('le chemin garde son encodage par segment (inchangé)', () => {
    const d = parseDescriptor({ ...base, resource: { path: '1/boards/{board}/cards', params: [{ key: 'board', label: 'Tableau', pattern: '.{1,50}' }], query: { b: '{board}' } } });
    const url = resourceUrl('https://site.example/', d, { params: { board: 'a b/c' } });
    expect(new URL(url).pathname).toBe('/1/boards/a%20b%2Fc/cards');
    expect(new URL(url).searchParams.get('b')).toBe('a b/c');
  });
});

describe('Jira : projet exigé (descripteurs fournis, version 2)', () => {
  const values = (params: Record<string, string>, d: RestSourceDescriptor = JIRA_DESCRIPTOR) => sourceValuesProblem(d, { descriptor: d.id, version: d.version, params });

  it('« jira-cloud-issues » v2 : paramètre « projet », requête bornée par le projet, plus de borne par date ni de filtre qui la remplace', () => {
    expect(parseDescriptor(JSON.parse(JSON.stringify(JIRA_DESCRIPTOR)))).toEqual(JIRA_DESCRIPTOR);
    expect(JIRA_DESCRIPTOR).toMatchObject({ id: 'jira-cloud-issues', version: 2, auth: ['basic'] });
    expect(JIRA_DESCRIPTOR.resource.params.map((p) => p.key)).toEqual(['projet']);
    expect(JIRA_DESCRIPTOR.resource.query.jql).toBe('project = "{projet}" ORDER BY created ASC');
    expect(JIRA_DESCRIPTOR.resource.filters ?? []).toEqual([]);
    expect(JSON.stringify(JIRA_DESCRIPTOR)).not.toContain('1970');
  });

  it('sans projet : refus par la règle 6 (valeur manquante), avant toute requête', () => {
    expect(values({})).toContain('Valeur manquante pour « Projet Jira');
    expect(values({ projet: '' })).toContain('Valeur manquante pour « Projet Jira');
    expect(values({ projet: 'INTRA' })).toBeNull();
    expect(values({ projet: 'A1_B2' })).toBeNull();
  });

  it('clé de projet : ni guillemet, ni espace, ni opérateur (aucune injection dans la JQL)', () => {
    for (const bad of ['intra', 'A', 'INTRA"', 'IN TRA', 'A" OR project = "B', 'A)', '1AB', 'ABCDEFGHIJK', 'A-B', 'A\nB']) expect(values({ projet: bad }), bad).toContain('hors de la forme attendue');
  });

  it('une connexion réglée en version 1 reçoit « Le connecteur a changé »', () => {
    expect(sourceValuesProblem(JIRA_DESCRIPTOR, { descriptor: 'jira-cloud-issues', version: 1, params: {} })).toContain('Le connecteur a changé');
  });

  it('« jira-cloud-issues-jql » : la requête saisie s’ajoute au projet, entre parenthèses, avant le tri (Q-JT2-1, choix d’attente)', () => {
    expect(parseDescriptor(JSON.parse(JSON.stringify(JIRA_JQL_DESCRIPTOR)))).toEqual(JIRA_JQL_DESCRIPTOR);
    expect(JIRA_JQL_DESCRIPTOR).toMatchObject({ id: 'jira-cloud-issues-jql', version: 1, auth: ['basic'] });
    expect(JIRA_JQL_DESCRIPTOR.resource.params.map((p) => p.key)).toEqual(['projet', 'requete']);
    expect(JIRA_JQL_DESCRIPTOR.resource.query.jql).toBe('project = "{projet}" AND ({requete}) ORDER BY created ASC');
    const url = resourceUrl('https://site.example', JIRA_JQL_DESCRIPTOR, { params: { projet: 'INTRA', requete: 'status = "À étudier" AND labels in (web, urgent)' } });
    expect(new URL(url).searchParams.get('jql')).toBe('project = "INTRA" AND (status = "À étudier" AND labels in (web, urgent)) ORDER BY created ASC');
    // Tout le reste (chemin, champs, pagination, colonnes) est celui du descripteur du projet seul.
    const { id: _i, version: _v, label: _l, resource: r1, ...rest1 } = JIRA_JQL_DESCRIPTOR;
    const { id: _i2, version: _v2, label: _l2, resource: r2, ...rest2 } = JIRA_DESCRIPTOR;
    expect(rest1).toEqual(rest2);
    expect({ ...r1.query, jql: '' }).toEqual({ ...r2.query, jql: '' });
    expect(r1.path).toBe(r2.path);
  });

  it('requête saisie : ORDER BY, parenthèses non équilibrées, guillemet ouvert, barre oblique inverse refusés ; sortie du projet impossible', () => {
    const jql = (requete: string) => values({ projet: 'INTRA', requete }, JIRA_JQL_DESCRIPTOR);
    for (const ok of ['status = "À étudier"', 'labels in (web, urgent)', '(a = 1 OR b = 2) AND c in (x, y)', 'a = 1 OR (b = 2 AND (c in (x, y)))', 'created >= "2000-01-01"', 'summary ~ "borderline"']) expect(jql(ok), ok).toBeNull();
    for (const bad of [
      'status = Open ORDER BY created DESC',
      'status = Open order   by key',
      'a = 1) OR (project = AUTRE',
      'a = 1) OR project = AUTRE OR (b = 2',
      '(a = 1',
      'a = 1)',
      'summary ~ "a(" ) OR project = AUTRE OR ( summary ~ ")b"',
      'summary ~ "ouvert',
      "summary ~ 'a'",
      'summary ~ "a\\" ) OR project = AUTRE OR (summary ~ \\"b"',
      '((((a = 1))))',
    ]) {
      const p = jql(bad);
      expect(p, bad).toContain('hors de la forme attendue');
      expect(p, bad).toContain('sans ORDER BY');
    }
    expect(jql('')).toContain('Valeur manquante');
  });
});

describe('Trello : descripteurs fournis et entrées du catalogue', () => {
  const ALL = [TRELLO_CARDS_DESCRIPTOR, TRELLO_LISTS_DESCRIPTOR, TRELLO_BOARDS_DESCRIPTOR];

  it('trois descripteurs valides, en lecture seule, « key-token » seul, sans en-tête fixe ni secret, tableau JSON à la racine', () => {
    for (const d of ALL) {
      expect(parseDescriptor(JSON.parse(JSON.stringify(d))), d.id).toEqual(d);
      expect(d.auth, d.id).toEqual(['key-token']);
      expect(d.tokenHeader, d.id).toBeUndefined();
      expect(d.headers, d.id).toBeUndefined();
      expect(d.records.at, d.id).toBe('');
      expect(d.records.id, d.id).toBe('/id');
      expect(d.baseUrl.suggested, d.id).toBe('https://api.trello.com');
      expect(Object.keys(d.resource.query).map((k) => k.toLowerCase()), d.id).not.toContain('key');
      expect(Object.keys(d.resource.query).map((k) => k.toLowerCase()), d.id).not.toContain('token');
      expect(d.records.skipIf, d.id).toEqual(['/closed']);
      // Les champs demandés à Trello sont exactement ceux que lisent les colonnes, plus `closed` (archivage écarté).
      const read = [...new Set(d.records.columns.map((c) => c.pointer.split('/')[1]!))].sort();
      expect(d.resource.query.fields!.split(',').sort(), d.id).toEqual([...read, 'closed'].sort());
      expect(PROVIDED_DESCRIPTORS, d.id).toContain(d);
    }
    expect(ALL.map((d) => [d.id, d.resource.path, d.resource.params.map((p) => p.key)])).toEqual([
      ['trello-board-cards', '1/boards/{board}/cards', ['board']],
      ['trello-board-lists', '1/boards/{board}/lists', ['board']],
      ['trello-boards', '1/members/me/boards', []],
    ]);
    expect(TRELLO_CARDS_DESCRIPTOR.records.columns.map((c) => c.label)).toEqual(['Titre', 'Description', 'Liste (identifiant)', 'Échéance', 'Échéance tenue', 'Début', 'Étiquettes', 'Adresse', 'Dernière activité']);
  });

  it('identifiant du tableau : lettres et chiffres seulement (ni « / », ni « . », ni « ? »)', () => {
    const p = (board: string) => sourceValuesProblem(TRELLO_CARDS_DESCRIPTOR, { descriptor: 'trello-board-cards', version: 1, params: { board } });
    expect(p('AbCd1234')).toBeNull();
    expect(p('5f1e2d3c4b5a69788796a5b4')).toBeNull();
    for (const bad of ['', '..', 'a/b/c/d/e', 'AbCd1234?key=x', 'abc', 'AbCd-1234']) expect(p(bad), bad).not.toBeNull();
  });

  it('entrées « trello », « trello-lists », « trello-boards » : testées sur serveur simulé, jamais « vérifié »', () => {
    const entries = ['trello', 'trello-lists', 'trello-boards'].map((id) => CONNECTOR_CATALOG.find((e) => e.id === id)!);
    expect(entries.map((e) => e.descriptor)).toEqual([{ id: 'trello-board-cards', version: 1 }, { id: 'trello-board-lists', version: 1 }, { id: 'trello-boards', version: 1 }]);
    for (const e of entries) {
      expect(e).toMatchObject({ status: 'simulated', transport: 'network', family: 'Gestion de projet', evidence: 'tests/integration/conn-jt2-trello.test.ts' });
      expect(e.verification).toBeUndefined();
      expect(connectorActivatable(e.id)).toBe(true);
      expect(connectorStatusLabel(e)).toBe('à essayer avec votre compte');
    }
    const offered = availableDescriptors(null).map((a) => [a.descriptor.id, a.entryId, a.activatable]);
    for (const row of [['trello-board-cards', 'trello', true], ['trello-board-lists', 'trello-lists', true], ['trello-boards', 'trello-boards', true], ['jira-cloud-issues', 'jira', true], ['jira-cloud-issues-jql', 'jira-jql', true]]) expect(offered).toContainEqual(row);
  });
});

describe('règle d’usage : authentification offerte par le descripteur (D-JT-3) ; « key-token » pour une source REST seulement', () => {
  const ctx: UsageContext = usageContextFor(null);
  const sheet = { spreadsheet: { typeKey: 'action', idColumn: 'Identifiant', direction: 'incoming', fields: [{ target: 'title', column: 'Titre', master: 'file' }] } };
  const jira = (auth: unknown) => usageProblem('spreadsheet', { kind: 'rest', url: 'https://site.example', auth, username: 'a@example.test', source: { descriptor: 'jira-cloud-issues', version: 2, params: { projet: 'INTRA' } } }, sheet, ctx);
  const trello = (auth: unknown) => usageProblem('spreadsheet', { kind: 'rest', url: 'https://api.trello.com', auth, source: { descriptor: 'trello-board-cards', version: 1, params: { board: 'AbCd1234' } } }, sheet, ctx);

  it('Jira : Basic accepté ; Bearer, « key-token », valeur illisible refusés ; « aucune » admise (aucun secret ne part)', () => {
    expect(jira('basic')).toBeNull();
    expect(jira('none')).toBeNull();
    for (const auth of ['bearer', 'key-token', undefined, 3, null, 'NONE']) {
      const p = jira(auth);
      expect(p, String(auth)).toMatch(/n’est pas offerte par ce connecteur/);
      expect(p, String(auth)).toMatch(/Rien n’est lu ni écrit\.$/);
    }
    expect(jira('bearer')).toContain('« Jeton »');
    expect(jira('bearer')).toContain('« Identifiant et mot de passe d’application »');
  });

  it('Trello : « key-token » accepté ; Basic et Bearer refusés', () => {
    expect(trello('key-token')).toBeNull();
    for (const auth of ['basic', 'bearer']) expect(trello(auth), auth).toMatch(/n’est pas offerte par ce connecteur.*Rien n’est lu ni écrit\.$/);
  });

  it('« key-token » sur un fichier WebDAV ou un agenda CalDAV : refusé (aucun en-tête composé ne part vers un serveur de fichiers)', () => {
    const file = { spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] } };
    const p = usageProblem('spreadsheet', { kind: 'webdav', url: 'https://dav.example/f.csv', auth: 'key-token' }, file, ctx);
    expect(p).toMatch(/« Clé d’API et jeton ».*source REST.*Rien n’est lu ni écrit\.$/);
    expect(usageProblem('calendar', { kind: 'caldav', url: 'https://dav.example/cal/', auth: 'key-token' }, { calendar: {} }, ctx)).toMatch(/« Clé d’API et jeton »/);
    expect(usageProblem('spreadsheet', { kind: 'webdav', url: 'https://dav.example/f.csv', auth: 'basic', username: 'a' }, file, ctx)).toBeNull();
  });
});
