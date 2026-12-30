/**
 * Sources REST « Trello » (fiche CONN-JT2, UC-39) dans l'application réelle, contre le site Trello simulé local
 * (`tests/fixtures/conn-jt2/trello-server.ts`), avec le **catalogue et les descripteurs fournis par la version** (rien n'est
 * injecté) : genre d'authentification « clé et jeton » de bout en bout (création, deux secrets en **une** entrée du coffre,
 * test de connexion, aperçu exact, accord, lecture, relance sans doublon), lecture seule (GET seulement), et **sécurité** :
 * la clé et le jeton ne partent que dans l'en-tête `Authorization: OAuth …`, jamais dans l'adresse, jamais dans un message,
 * jamais dans l'historique ni dans l'espace ; secret absent ou partiel : aucune requête ; redirection jamais suivie.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { unpackKeyToken } from '../../src/core/connectors/key-token';
import { originOf } from '../../src/core/providers/endpoint';
import { bindSecret, rawSecret } from '../../src/core/providers/secret-binding';
import { sourceCreateRequest, type SourceCreateInput } from '../../src/renderer/features/connectors/sources/source-choice';
import { BOARD, LIST_DONE, LIST_TODO, OTHER_BOARD, TRELLO_KEY, TRELLO_TOKEN, startSimulatedTrello, trelloAuthorization, trelloCards, type SimulatedTrello } from '../fixtures/conn-jt2/trello-server';
import { octetsDe } from '../helpers/lire-fichier';
import { useGuardEnvironment } from './connectors-usage-guard-commun';

const g = useGuardEnvironment();
let trello: SimulatedTrello;
beforeAll(async () => {
  trello = await startSimulatedTrello();
});
afterAll(() => trello.close());
beforeEach(() => trello.reset());

const FIELDS = [
  { target: 'title', column: 'Titre' },
  { target: 'state', column: 'Liste (identifiant)' },
];
/** Une carte ne porte que l'identifiant de sa liste : la correspondance avec les états se fait sur cet identifiant. */
const STATES = { state: { [LIST_TODO.id]: 'a_faire', [LIST_DONE.id]: 'terminee' } };
const CARDS = { descriptor: 'trello-board-cards', version: 1, params: { board: BOARD.shortLink } };

const request = (over: Partial<SourceCreateInput> = {}) =>
  sourceCreateRequest({ projectId: g.projectId, label: 'Cartes Trello', typeKey: 'action', kind: 'rest', url: trello.url, auth: 'key-token', allowInsecure: true, source: CARDS, fields: FIELDS, valueMappings: STATES, ...over });

type Secrets = { apiKey?: string; secret: string } | null;
const BOTH = { apiKey: TRELLO_KEY, secret: TRELLO_TOKEN };
async function createSource(secrets: Secrets = BOTH, over: Partial<SourceCreateInput> = {}): Promise<string> {
  const c = await g.app.call('connectors.create', request(over));
  if (secrets !== null) await g.app.call('connectors.setSecret', { id: c.id, ...secrets });
  return c.id;
}
const analyse = (id: string) => g.app.call('connectors.analyse', { id });
const refusal = async (id: string): Promise<string> => analyse(id).then((a) => JSON.stringify(a.problems), (e: Error) => e.message);
const thrown = (p: Promise<unknown>): Promise<string> => p.then(() => '', (e: Error) => e.message);
const items = () => g.app.call('items.list', { projectId: g.projectId });
const AUTH = trelloAuthorization(TRELLO_KEY, TRELLO_TOKEN);

/** Tout ce que l'application rend ou garde d'une connexion : résumé, liste, synchronisations, historique du projet. */
async function everythingKept(id: string): Promise<string> {
  const syncs = await g.app.call('connectors.syncs', { connectionId: id });
  const details = await Promise.all(syncs.map((s) => g.app.call('connectors.getSync', { id: s.id })));
  return JSON.stringify([await g.app.call('connectors.get', { id }), await g.app.call('connectors.list', { projectId: g.projectId }), syncs, details, await g.app.call('history.list', { projectId: g.projectId, limit: 1000 })]);
}

/** Octets de tous les fichiers de l'essai (espace, réglages) : la base, ses journaux, les sauvegardes éventuelles. */
function filesUnder(dir: string): Buffer[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? filesUnder(p) : [octetsDe(p)];
  });
}

/** Ni la clé, ni le jeton, ni un fragment reconnaissable (12 premiers ou 12 derniers caractères). */
function expectNoSecret(text: string, where: string, key = TRELLO_KEY, token = TRELLO_TOKEN): void {
  for (const s of [key, token, key.slice(0, 12), key.slice(-12), token.slice(0, 12), token.slice(-12)]) expect(text.includes(s), `${where} : « ${s.slice(0, 4)}… » présent`).toBe(false);
}

describe('Trello de bout en bout (clé et jeton)', () => {
  it('création, deux secrets en une entrée du coffre, test de connexion, analyse, application confirmée, relance sans doublon, GET seulement', async () => {
    trello.cards.push(...trelloCards(120), ...trelloCards(1, 121, LIST_DONE), ...trelloCards(4, 1, LIST_TODO, OTHER_BOARD));
    const id = await createSource(null);
    expect((await g.app.call('connectors.get', { id })).hasSecret).toBe(false);
    const saved = await g.app.call('connectors.setSecret', { id, ...BOTH });
    expect(saved.hasSecret).toBe(true);
    expect(saved.remote).toMatchObject({ kind: 'rest', auth: 'key-token' });
    // Une seule entrée au coffre pour la connexion ; elle porte les deux parties, liées à l'adresse.
    expect(g.secrets.get(`connectors/${id}`)).not.toBeNull();
    expect(unpackKeyToken(rawSecret(g.secrets.get(`connectors/${id}`)))).toEqual({ apiKey: TRELLO_KEY, token: TRELLO_TOKEN });
    expect(g.secrets.keys()).toEqual([`connectors/${id}`]);

    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok, JSON.stringify(t)).toBe(true);
    expect(trello.log).toHaveLength(1);
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toEqual({ kind: 'rest', descriptor: { id: 'trello-board-cards', version: 1 }, pages: 1, records: 121, quotaRemaining: null });
    expect(a.first).toBe(true);
    // Rien n'est écrit avant l'accord.
    expect(await items()).toHaveLength(0);
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    expect(done.outcome).toBe('applied');
    const list = await items();
    expect(list).toHaveLength(121);
    expect(list.find((i) => i.title === 'Carte 5')!.state).toBe('a_faire');
    expect(list.find((i) => i.title === 'Carte 121')!.state).toBe('terminee');
    const again = await analyse(id);
    expect(again).toMatchObject({ problems: [], nothingToDo: true, first: false });
    expect(await items()).toHaveLength(121);

    // Journal du site : GET des cartes du tableau seulement ; en-tête exact ; jamais la clé ni le jeton dans l'adresse.
    expect(new Set(trello.log.map((l) => l.method))).toEqual(new Set(['GET']));
    expect(trello.log.every((l) => l.path.startsWith(`/1/boards/${BOARD.shortLink}/cards?`))).toBe(true);
    expect(trello.log.every((l) => l.headers.authorization === AUTH)).toBe(true);
    expect(trello.leakedInUrl).toBe(0);
    for (const l of trello.log) {
      expectNoSecret(l.path, 'adresse');
      expect(l.path).not.toMatch(/[?&](key|token|oauth_[a-z_]+)=/i);
      // Les deux secrets ne sont dans aucun autre en-tête.
      expectNoSecret(JSON.stringify({ ...l.headers, authorization: '' }), 'autres en-têtes');
    }
    expect(new URL(trello.log[0]!.path, 'http://x').searchParams.get('fields')).toBe('name,desc,idList,due,dueComplete,start,closed,dateLastActivity,labels,shortUrl');
    // Ni l'historique, ni les résumés, ni aucun fichier de l'espace ou des réglages ne portent la clé ou le jeton.
    expectNoSecret(await everythingKept(id), 'résumés et historique');
    // La base est chiffrée (D-315) : son contenu en clair, table par table, est fouillé avec les fichiers.
    const db = g.app.requireSession().db;
    const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((t) => t.name);
    const plain = Buffer.from(JSON.stringify(tables.map((t) => db.all(`SELECT * FROM "${t.replaceAll('"', '""')}"`))), 'utf8');
    const bytes = [...filesUnder(g.env.root), plain];
    // Témoin : la recherche lit bien le contenu de l'espace (un titre appliqué s'y trouve).
    expect(bytes.some((b) => b.toString('latin1').includes('Carte 121'))).toBe(true);
    for (const b of bytes) expectNoSecret(b.toString('latin1'), 'fichiers de l’Espace de travail');
  }, 60_000);

  it('aperçu exact, cellule par cellule : description, étiquettes nommées, échéance, adresse ; carte sans échéance : cellule vide', async () => {
    trello.cards.push(...trelloCards(3));
    let n = 0;
    // Une source n'appartient qu'à une connexion : l'identifiant long et l'identifiant court du tableau les distinguent.
    const boards = [BOARD.shortLink, BOARD.id];
    const cells = async (column: string, target: string): Promise<Record<string, string>> => {
      const id = await createSource(BOTH, { label: `Trello ${column}`, source: { ...CARDS, params: { board: boards[n++ % 2]! } }, fields: [{ target: 'title', column: 'Titre' }, { target, column }], valueMappings: {} });
      const a = await analyse(id);
      expect(a.problems, column).toEqual([]);
      expect(a.rows.flatMap((r) => r.errors), column).toEqual([]);
      const out = Object.fromEntries(a.rows.map((r) => [r.title, r.changes.find((c) => c.target === target)?.file ?? '']));
      await g.app.call('connectors.archive', { id, rev: (await g.app.call('connectors.get', { id })).rev, reason: 'essai' });
      return out;
    };
    expect(await cells('Description', 'field:description')).toEqual({ 'Carte 1': 'Description de la carte 1', 'Carte 2': '', 'Carte 3': 'Description de la carte 3' });
    // Étiquettes : les noms seulement, joints par « ; » ; une étiquette sans nom (couleur seule) n'ajoute rien.
    expect(await cells('Étiquettes', 'field:description')).toEqual({ 'Carte 1': 'web; urgent', 'Carte 2': '', 'Carte 3': '' });
    expect(await cells('Échéance', 'field:echeance')).toEqual({ 'Carte 1': '15/11/2026', 'Carte 2': '', 'Carte 3': '15/11/2026' });
    expect(await cells('Adresse', 'field:description')).toEqual({ 'Carte 1': 'https://trello.example.test/c/c1', 'Carte 2': 'https://trello.example.test/c/c2', 'Carte 3': 'https://trello.example.test/c/c3' });
    expect(await cells('Liste (identifiant)', 'field:description')).toEqual({ 'Carte 1': LIST_TODO.id, 'Carte 2': LIST_TODO.id, 'Carte 3': LIST_TODO.id });
    expect(await items()).toHaveLength(0);
  }, 60_000);

  it('cartes archivées : écartées même si le site les rend (skipIf) ; tableau inconnu : 404 lisible', async () => {
    trello.cards.push(...trelloCards(3));
    trello.cards[2]!.closed = true;
    trello.archivedToo = true;
    const id = await createSource();
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.rows.map((r) => r.title).sort()).toEqual(['Carte 1', 'Carte 2']);
    expect(a.rows.some((r) => 'remoteId' in r)).toBe(false);
    const lost = await createSource(BOTH, { label: 'Tableau inconnu', source: { ...CARDS, params: { board: 'Inconnu99' } } });
    expect(await refusal(lost)).toContain('ressource introuvable (404)');
  });

  it('listes d’un tableau et tableaux du compte : lus par leurs descripteurs', async () => {
    const fields = [{ target: 'title', column: 'Titre' }];
    const lists = await createSource(BOTH, { label: 'Listes', source: { descriptor: 'trello-board-lists', version: 1, params: { board: BOARD.shortLink } }, fields, valueMappings: {} });
    const l = await analyse(lists);
    expect(l.problems).toEqual([]);
    expect(l.rows.map((r) => r.title).sort()).toEqual(['Livré', 'À étudier']);
    // G-connecteurs-1 : l'identifiant que les cartes portent seul est rendu à côté du nom de la liste.
    expect(l.rows.find((r) => r.title === 'À étudier')?.remoteId).toBe(LIST_TODO.id);
    expect(l.rows.every((r) => r.remoteId)).toBe(true);
    const boards = await createSource(BOTH, { label: 'Tableaux', source: { descriptor: 'trello-boards', version: 1, params: {} }, fields, valueMappings: {} });
    const b = await analyse(boards);
    expect(b.problems).toEqual([]);
    expect(b.rows.map((r) => r.title).sort()).toEqual(['Autre', 'Intranet']);
    expect(trello.log.map((x) => x.path.split('?')[0])).toEqual([`/1/boards/${BOARD.shortLink}/lists`, '/1/members/me/boards']);
    expect(trello.log.every((x) => x.headers.authorization === AUTH && x.method === 'GET')).toBe(true);
    expect(trello.leakedInUrl).toBe(0);
  });

  it('quota (429, Retry-After court) : une seule attente, puis lecture complète', async () => {
    trello.cards.push(...trelloCards(3));
    const id = await createSource();
    trello.limitNext = 1;
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.rows).toHaveLength(3);
    expect(trello.log).toHaveLength(2);
  });
});

describe('sécurité : secrets absents, partiels, refusés, jamais dans une sortie', () => {
  it('secret absent du coffre : aucune requête, message qui nomme la clé d’API et le jeton', async () => {
    trello.cards.push(...trelloCards(2));
    const id = await createSource(null);
    expect(await refusal(id)).toContain('Aucune clé d’API ni aucun jeton enregistrés dans le coffre du poste pour cette connexion.');
    const test = JSON.stringify(await g.app.call('connectors.testRemote', { id }).catch((e: Error) => ({ thrown: e.message })));
    expect(test).toContain('Aucune clé d’API ni aucun jeton');
    expect(trello.log).toHaveLength(0);
    expect(await items()).toHaveLength(0);
  });

  it('une seule partie saisie : refus lisible, rien au coffre, aucune requête', async () => {
    trello.cards.push(...trelloCards(2));
    const id = await createSource(null);
    const only = await thrown(g.app.call('connectors.setSecret', { id, secret: TRELLO_TOKEN }));
    expect(only).toContain('la clé d’API et le jeton');
    expect(only).toContain('Rien n’est enregistré.');
    expectNoSecret(only, 'refus');
    // Clé seule : le contrat exige le jeton (champ `secret`).
    expect(await thrown(g.app.call('connectors.setSecret', { id, apiKey: TRELLO_KEY } as never))).not.toBe('');
    expect(g.secrets.get(`connectors/${id}`)).toBeNull();
    expect((await g.app.call('connectors.get', { id })).hasSecret).toBe(false);
    expect(await refusal(id)).toContain('Aucune clé d’API ni aucun jeton');
    expect(trello.log).toHaveLength(0);
  });

  it('clé ou jeton de moins de 4 caractères, ou non envoyable (retour à la ligne, guillemet) : refus avant toute écriture au coffre', async () => {
    const id = await createSource(null);
    for (const p of [{ apiKey: 'abc', secret: TRELLO_TOKEN }, { apiKey: TRELLO_KEY, secret: 'abc' }, { apiKey: `${TRELLO_KEY}\nX-Autre: 1`, secret: TRELLO_TOKEN }, { apiKey: TRELLO_KEY, secret: `${TRELLO_TOKEN}", oauth_x="1` }]) {
      const m = await thrown(g.app.call('connectors.setSecret', { id, ...p }));
      expect(m, JSON.stringify(Object.keys(p))).not.toBe('');
      expectNoSecret(m, 'refus');
    }
    // Message exact de chaque refus (relance 1) : il nomme la partie en cause, jamais sa valeur. Moins de 4 caractères : le
    // contrat refuse avant le service (« Paramètres invalides. », le motif lisible est dans le détail, par champ).
    const refused = (p: { apiKey: string; secret: string }) => g.app.call('connectors.setSecret', { id, ...p }).then(() => null, (e: { code?: string; message: string; details?: unknown }) => ({ code: e.code, message: e.message, details: e.details }));
    expect(await refused({ apiKey: 'abc', secret: TRELLO_TOKEN })).toEqual({ code: 'VALIDATION', message: 'Paramètres invalides.', details: [{ path: 'apiKey', message: 'La clé d’API fait moins de 4 caractères : elle ne pourrait pas être masquée dans les messages du serveur.' }] });
    expect(await refused({ apiKey: TRELLO_KEY, secret: 'abc' })).toEqual({ code: 'VALIDATION', message: 'Paramètres invalides.', details: [{ path: 'secret', message: 'Le secret fait moins de 4 caractères : il ne pourrait pas être masqué dans les messages du serveur.' }] });
    const UNSENDABLE = 'contient un caractère qui ne peut pas être envoyé (retour à la ligne, espace, guillemet, barre oblique inverse ou caractère accentué) : vérifiez la valeur copiée. Rien n’est enregistré.';
    expect(await thrown(g.app.call('connectors.setSecret', { id, apiKey: `${TRELLO_KEY}\nX-Autre: 1`, secret: TRELLO_TOKEN }))).toBe(`La clé d’API ${UNSENDABLE}`);
    expect(await thrown(g.app.call('connectors.setSecret', { id, apiKey: TRELLO_KEY, secret: `${TRELLO_TOKEN}", oauth_x="1` }))).toBe(`Le jeton ${UNSENDABLE}`);
    expect(g.secrets.get(`connectors/${id}`)).toBeNull();
    expect(trello.log).toHaveLength(0);
  });

  it('« apiKey » refusé pour une connexion qui n’est pas « clé et jeton » ; son secret d’avant reste en place', async () => {
    const c = await g.app.call('connectors.create', { projectId: g.projectId, kind: 'spreadsheet', label: 'Fichier', remote: { kind: 'webdav', url: `${g.dav.url}/dav/f.csv`, auth: 'bearer' }, spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] } });
    await g.app.call('connectors.setSecret', { id: c.id, secret: 'jeton-webdav-SIMULE' });
    const before = g.secrets.get(`connectors/${c.id}`);
    const m = await thrown(g.app.call('connectors.setSecret', { id: c.id, ...BOTH }));
    expect(m).toContain('Rien n’est enregistré.');
    expectNoSecret(m, 'refus');
    expect(g.secrets.get(`connectors/${c.id}`)).toBe(before);
  });

  it('clé refusée puis jeton refusé (401) : test de connexion et analyse en échec ; ni la clé ni le jeton (ni un fragment) dans le résultat, le refus, l’historique', async () => {
    trello.cards.push(...trelloCards(2));
    const wrongKey = 'mauva1sec1e0tre11o0faux0conn0jt2';
    const wrongToken = 'mauva1sjet0n0tre11o0faux0conn0jt2x0123456789abcdef0123456789abcd';
    for (const [n, secrets] of [{ apiKey: wrongKey, secret: TRELLO_TOKEN }, { apiKey: TRELLO_KEY, secret: wrongToken }].entries()) {
      trello.log.length = 0;
      const id = await createSource(secrets, { label: `Refus ${n}`, source: { ...CARDS, params: { board: [BOARD.shortLink, BOARD.id][n]! } } });
      const test = JSON.stringify(await g.app.call('connectors.testRemote', { id }).catch((e: Error) => ({ thrown: e.message })));
      expect(test).toContain('"ok":false');
      expect(test).toContain('401');
      const out = await refusal(id);
      expect(out).toContain('accès refusé par l’outil (401)');
      // Précondition : le site a bien reçu ces valeurs, dans l'en-tête seulement.
      expect(trello.log.length).toBeGreaterThan(0);
      expect(trello.log.every((l) => l.headers.authorization === trelloAuthorization(secrets.apiKey, secrets.secret))).toBe(true);
      expect(trello.leakedInUrl).toBe(0);
      for (const [where, text] of [['test de connexion', test], ['refus de l’analyse', out], ['résumés et historique', await everythingKept(id)]] as const) {
        expectNoSecret(text, where, secrets.apiKey, secrets.secret);
      }
    }
    expect(await items()).toHaveLength(0);
  });

  it('message du site qui reprend la clé et le jeton (adresse de page suivante hostile) : chaque partie est masquée, rien n’y est envoyé', async () => {
    trello.cards.push(...trelloCards(2));
    const id = await createSource();
    // Le site désigne une page suivante sur un autre serveur, dont le nom reprend la clé puis le jeton : l'adresse est
    // refusée avant tout envoi, et le motif (qui cite l'origine refusée) ne doit montrer aucune des deux parties.
    for (const part of [TRELLO_KEY, TRELLO_TOKEN.slice(0, 40)]) {
      trello.linkNext = `http://${part}.example.test:8080/1/boards/x/cards`;
      const out = await refusal(id);
      expect(out).toContain('adresse refusée');
      expect(out).toContain('••••');
      expectNoSecret(out, 'refus de l’analyse');
      expectNoSecret(await everythingKept(id), 'résumés et historique');
    }
    // Seules la clé et le jeton sont masqués : un mot de la forme rangée au coffre n'est pas pris pour un secret.
    trello.linkNext = 'http://project-os.example.test:8080/1/boards/x/cards';
    expect(await refusal(id)).toContain('autre serveur « http://project-os.example.test:8080 »');
    expect(await items()).toHaveLength(0);
  });

  it('redirection (302) : jamais suivie ; l’en-tête ne part pas vers l’autre adresse', async () => {
    trello.cards.push(...trelloCards(2));
    const id = await createSource();
    trello.redirectNext = `${g.dav.url}/ailleurs`;
    const out = await refusal(id);
    expect(out).toContain('redirection (302), jamais suivie');
    expect(trello.log).toHaveLength(1);
    expect(g.dav.log).toHaveLength(0);
    expectNoSecret(out, 'refus');
  });

  it('changement d’adresse : le secret lié à l’ancienne adresse n’est jamais envoyé à la nouvelle', async () => {
    trello.cards.push(...trelloCards(2));
    const id = await createSource();
    // Même forme rangée, autre origine (comme une copie restaurée ou un réglage venu d'un autre poste) : l'adresse
    // n'a pas été choisie sur ce poste, donc rien n'est contacté (garde D-1200), et le secret ne part donc nulle part.
    const db = g.context.requireSession().db;
    const row = db.get<{ remote: string }>('SELECT remote FROM connector_connections WHERE id = ?', id)!;
    db.run('UPDATE connector_connections SET remote = ? WHERE id = ?', JSON.stringify({ ...(JSON.parse(row.remote) as object), url: g.dav.url }), id);
    const out = await refusal(id);
    expect(out).toContain('pas encore été choisie sur cet ordinateur');
    expect(g.dav.log).toHaveLength(0);
    expect(trello.log).toHaveLength(0);
    expectNoSecret(out, 'refus');
    expect((await g.app.call('connectors.get', { id })).secretToReEnter).toBe(true);
  });

  it('valeur du coffre qui n’a pas la forme « clé et jeton » (secret simple lié à la même adresse) : « à ressaisir », jamais « secret dans le coffre » ; aucune requête', async () => {
    trello.cards.push(...trelloCards(2));
    const id = await createSource(null);
    // Un secret simple, lié à la bonne adresse et au bon compte : la liaison est « ok », la forme ne l'est pas.
    g.secrets.set(`connectors/${id}`, bindSecret('jeton-simple-SIMULE-0001', originOf(trello.url)!, 'key-token:'));
    const c = await g.app.call('connectors.get', { id });
    expect(c.hasSecret).toBe(false);
    expect(c.secretToReEnter).toBe(true);
    const listed = (await g.app.call('connectors.list', { projectId: g.projectId })).find((x) => x.id === id)!;
    expect([listed.hasSecret, listed.secretToReEnter]).toEqual([false, true]);
    expect(await refusal(id)).toContain('n’a pas la forme « clé d’API et jeton »');
    expect(trello.log).toHaveLength(0);
    // Les deux parties ressaisies : de nouveau « dans le coffre », et la lecture passe.
    const saved = await g.app.call('connectors.setSecret', { id, ...BOTH });
    expect([saved.hasSecret, saved.secretToReEnter]).toEqual([true, false]);
    expect((await analyse(id)).problems).toEqual([]);
  });

  it('effacer le secret : l’unique entrée du coffre disparaît (aucune clé laissée) ; retirer la connexion aussi', async () => {
    const id = await createSource();
    expect(g.secrets.get(`connectors/${id}`)).not.toBeNull();
    await g.app.call('connectors.clearSecret', { id });
    expect(g.secrets.keys()).toEqual([]);
    expect((await g.app.call('connectors.get', { id })).hasSecret).toBe(false);
    await g.app.call('connectors.setSecret', { id, ...BOTH });
    await g.app.call('connectors.archive', { id, rev: (await g.app.call('connectors.get', { id })).rev, reason: 'essai' });
    expect(g.secrets.keys()).toEqual([]);
  });
});

describe('plafond de Trello : une lecture peut-être tronquée ne passe jamais pour complète (D-JT2-2)', () => {
  const CAP = 1000;
  const REFUSAL = 'La source a rendu le plafond de 1\u202f000 enregistrements sans annoncer de page suivante : la lecture est peut-être incomplète. Lecture arrêtée, rien n’est conclu ni écrit.';

  it('réponse au plafond (1 000 cartes) sans page suivante : analyse refusée avec un message lisible, rien d’écrit ; cartes archivées comptées', async () => {
    trello.cards.push(...trelloCards(CAP));
    const id = await createSource();
    expect(await refusal(id)).toContain(REFUSAL);
    expect(await items()).toHaveLength(0);
    expect(trello.log).toHaveLength(1);
    // Le plafond porte sur ce que Trello rend, pas sur ce que le descripteur garde : 999 cartes ouvertes et une archivée rendue.
    trello.reset();
    trello.archivedToo = true;
    trello.cards.push(...trelloCards(CAP - 1), { ...trelloCards(1, CAP)[0]!, closed: true });
    expect(await refusal(id)).toContain(REFUSAL);
    expectNoSecret(await everythingKept(id), 'tout ce qui est gardé');
  });

  it('juste sous le plafond (999 cartes) : lecture complète, aucune alerte', async () => {
    trello.cards.push(...trelloCards(CAP - 1));
    const id = await createSource();
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ descriptor: { id: 'trello-board-cards', version: 1 }, records: CAP - 1, pages: 1 });
  });

  it('listes et tableaux : même refus au plafond', async () => {
    const lists = Array.from({ length: CAP }, (_, i) => ({ ...LIST_TODO, id: `liste${String(i).padStart(19, '0')}`, name: `Liste ${i}` }));
    trello.lists.push(...lists);
    const id = await createSource(BOTH, { label: 'Listes', source: { descriptor: 'trello-board-lists', version: 1, params: { board: BOARD.shortLink } }, fields: [{ target: 'title', column: 'Titre' }], valueMappings: {} });
    expect(await refusal(id)).toContain(REFUSAL);
  });
});

describe('règle d’usage dans l’application : authentification offerte par le descripteur', () => {
  it('Trello en Basic ou en Bearer : création refusée avant toute requête, rien de créé', async () => {
    for (const over of [{ auth: 'basic' as const, username: 'quelqu-un' }, { auth: 'bearer' as const }]) {
      const m = await thrown(g.app.call('connectors.create', request(over)));
      expect(m, over.auth).toMatch(/n’est pas offerte par ce connecteur.*Rien n’est lu ni écrit\.$/);
    }
    expect(await g.app.call('connectors.list', { projectId: g.projectId })).toHaveLength(0);
    expect(trello.log).toHaveLength(0);
  });

  it('« clé et jeton » sur un fichier WebDAV : création refusée, aucune requête', async () => {
    const m = await thrown(g.app.call('connectors.create', { projectId: g.projectId, kind: 'spreadsheet', label: 'Fichier', remote: { kind: 'webdav', url: `${g.dav.url}/dav/f.csv`, auth: 'key-token' }, spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] } }));
    expect(m).toBe('L’authentification « Clé d’API et jeton » ne vaut que pour une source REST dont le connecteur l’offre : connexion inutilisable. Rien n’est lu ni écrit.');
    expect(g.dav.log).toHaveLength(0);
  });
});
