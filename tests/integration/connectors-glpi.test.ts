/**
 * Source REST « GLPI » (US-042, D-347 ; CF-FINALISATION E7-1) dans l'application réelle, contre le serveur GLPI simulé
 * local (`rest-profiles/glpi.ts`), avec le **catalogue et le descripteur fournis par la version** (rien n'est injecté) :
 * tickets d'un projet GLPI importés sans fichier (critère d'acceptation de l'US-042), session ouverte puis fermée à chaque
 * lecture et à chaque test (échec compris), clé envoyée seulement à l'ouverture, jeton d'application, refus lisibles par le
 * code d'erreur de GLPI (jamais son texte ni un secret), page partielle (206), page tronquée refusée, liste vide, aucune
 * donnée de personne ni texte libre lu.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CONNECTOR_CATALOG, connectorActivatable, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { parseDescriptor } from '../../src/core/connectors/descriptor';
import { GLPI_DESCRIPTOR } from '../../src/core/connectors/descriptors/glpi';
import { availableDescriptors } from '../../src/backend/modules/connectors/descriptor-source';
import { sourceCreateRequest, type SourceCreateInput } from '../../src/renderer/features/connectors/sources/source-choice';
import { GLPI_APP_TOKEN, GLPI_USER_TOKEN, glpiTickets, startSimulatedGlpi, type SimulatedGlpi } from '../helpers/simulated/rest-profiles/glpi';
import { useGuardEnvironment } from './connectors-usage-guard-commun';

const g = useGuardEnvironment();
let glpi: SimulatedGlpi;
beforeAll(async () => {
  glpi = await startSimulatedGlpi();
});
afterAll(() => glpi.close());
beforeEach(() => glpi.reset());

const FIELDS = [
  { target: 'title', column: 'Titre' },
  { target: 'state', column: 'Statut' },
];
/** Libellés écrits par le descripteur à partir des codes de GLPI (2 = « En cours (Attribué) », 6 = « Clos »). */
const STATES = { state: { 'En cours (Attribué)': 'a_faire', Clos: 'terminee' } };
const SOURCE = { descriptor: 'glpi-tickets', version: 1, params: { projet: '12' } };

const request = (over: Partial<SourceCreateInput> = {}) =>
  sourceCreateRequest({ projectId: g.projectId, label: 'Tickets GLPI', typeKey: 'action', kind: 'rest', url: glpi.url, auth: 'session-key', allowInsecure: true, source: SOURCE, fields: FIELDS, valueMappings: STATES, ...over });

let created = 0;
async function createSource(secret: string | null = GLPI_USER_TOKEN, appToken?: string): Promise<string> {
  const c = await g.app.call('connectors.create', request({ label: `Tickets GLPI ${++created}` }));
  if (secret !== null) await g.app.call('connectors.setSecret', { id: c.id, secret, ...(appToken ? { appToken } : {}) });
  return c.id;
}
const analyse = (id: string) => g.app.call('connectors.analyse', { id });
const refusal = async (id: string): Promise<string> => analyse(id).then((a) => JSON.stringify(a.problems), (e: Error) => e.message);
const items = () => g.app.call('items.list', { projectId: g.projectId });
const paths = () => glpi.log.map((l) => new URL(l.path, 'http://x').pathname);

describe('descripteur et catalogue fournis', () => {
  it('descripteur valide (fourni), entrée « testé sur serveur simulé », offert par la version', () => {
    expect(parseDescriptor(JSON.parse(JSON.stringify(GLPI_DESCRIPTOR)), { origin: 'fourni' })).toEqual(GLPI_DESCRIPTOR);
    // Un descripteur de l'espace ne pourrait pas porter de session.
    expect(() => parseDescriptor(JSON.parse(JSON.stringify(GLPI_DESCRIPTOR)))).toThrow(/réservé aux connecteurs fournis/);
    const entry = CONNECTOR_CATALOG.find((e) => e.descriptor?.id === 'glpi-tickets')!;
    expect(entry).toMatchObject({ id: 'glpi', status: 'simulated' });
    expect(connectorActivatable('glpi')).toBe(true);
    expect(connectorStatusLabel(entry)).toBe('à essayer avec votre compte');
    expect(availableDescriptors(null).map((a) => [a.descriptor.id, a.entryId, a.activatable])).toContainEqual(['glpi-tickets', 'glpi', true]);
  });

  it('aucune colonne de personne ni texte libre demandée à GLPI (options 4, 5, 8, 21 absentes)', () => {
    const asked = Object.entries(GLPI_DESCRIPTOR.resource.query).filter(([k]) => k.startsWith('forcedisplay')).map(([, v]) => v);
    for (const personal of ['4', '5', '6', '8', '21', '22', '66']) expect(asked).not.toContain(personal);
    expect(GLPI_DESCRIPTOR.records.columns.map((c) => c.pointer)).not.toContain('/4');
  });
});

describe('tickets d’un projet GLPI importés sans fichier', () => {
  it('test de connexion, analyse sur 2 pages (206 puis 200), application, relance sans doublon ; session fermée à chaque fois', async () => {
    glpi.tickets.push(...glpiTickets(59, 1, 12, 2), ...glpiTickets(1, 60, 12, 6), ...glpiTickets(5, 100, 99, 2));
    const id = await createSource();
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok, JSON.stringify(t)).toBe(true);
    expect(t.steps.map((s) => s.label)).toEqual(['Adresse', 'Session', 'Source']);
    expect(glpi.openSessions.size).toBe(0);

    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toEqual({ kind: 'rest', descriptor: { id: 'glpi-tickets', version: 1 }, pages: 2, records: 60, quotaRemaining: null });
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    expect(done.outcome).toBe('applied');
    const list = await items();
    expect(list).toHaveLength(60);
    expect(list.find((i) => i.title === 'Ticket 5')!.state).toBe('a_faire');
    expect(list.find((i) => i.title === 'Ticket 60')!.state).toBe('terminee');
    expect(list.some((i) => i.title === 'Ticket 100')).toBe(false); // autre projet GLPI
    const again = await analyse(id);
    expect(again).toMatchObject({ problems: [], nothingToDo: true, first: false });
    expect(await items()).toHaveLength(60);

    // Toutes les sessions ouvertes ont été fermées ; GET seulement ; tout sous la racine saisie.
    expect(glpi.openSessions.size).toBe(0);
    expect(glpi.sessionsOpened).toBeGreaterThanOrEqual(3);
    expect(new Set(glpi.log.map((l) => l.method))).toEqual(new Set(['GET']));
    expect(paths().every((p) => p.startsWith('/glpi/apirest.php/'))).toBe(true);
    expect(paths().filter((p) => p.endsWith('/initSession/')).length).toBe(paths().filter((p) => p.endsWith('/killSession/')).length);
    // La clé ne part qu'à l'ouverture, dans `Authorization` ; jamais dans une adresse ; jamais ailleurs.
    for (const l of glpi.log) {
      expect(l.path).not.toContain(GLPI_USER_TOKEN);
      if (l.path.includes('/initSession/')) expect(l.headers.authorization).toBe(`user_token ${GLPI_USER_TOKEN}`);
      else {
        expect(l.headers.authorization).toBeUndefined();
        expect(typeof l.headers['session-token']).toBe('string');
        expect(JSON.stringify(l.headers)).not.toContain(GLPI_USER_TOKEN);
      }
    }
    // Fenêtre posée par le moteur dès la première page, tri stable par numéro, critère du projet.
    const searches = glpi.log.filter((l) => l.path.includes('/search/Ticket/')).map((l) => new URL(l.path, 'http://x').searchParams);
    expect(searches.map((q) => q.get('range'))).toEqual(expect.arrayContaining(['0-49', '50-99']));
    expect(searches.every((q) => q.get('criteria[0][field]') === '450' && q.get('criteria[0][value]') === '12' && q.get('sort') === '2')).toBe(true);
    // Aucune donnée de personne ni texte libre dans ce qui est montré.
    expect(JSON.stringify(a)).not.toContain('Camille Durand');
    expect(JSON.stringify(a)).not.toContain('Texte libre du ticket');
  }, 60_000);

  it('statut, priorité et type lus en nombre puis écrits avec les mots de GLPI', async () => {
    glpi.tickets.push(...glpiTickets(1, 1, 12, 4));
    const id = await createSource();
    const a = await analyse(id);
    const text = JSON.stringify(a.rows);
    expect(text).toContain('En attente');
    expect(a.problems).toEqual([]);
  });

  it('D-1267 : titres et catégories de GLPI 10, codés, lus comme ils s’affichent ; un titre de GLPI 11 reste tel quel', async () => {
    const [a, b, c] = glpiTickets(3, 1, 12, 2);
    glpi.tickets.push(
      { ...a!, name: 'Imprimante &#60;b&#62;bloquée&#60;/b&#62; &#38; "réseau"', category: 'Achats > R&#38;D' },
      { ...b!, name: 'Afficher « &#38; » & « < » dans la page' },
      { ...c!, name: 'Écran &amp; clavier' },
    );
    const id = (await g.app.call('connectors.create', request({ fields: [...FIELDS, { target: 'field:description', column: 'Catégorie' }] }))).id;
    await g.app.call('connectors.setSecret', { id, secret: GLPI_USER_TOKEN });
    const { fingerprint } = await analyse(id);
    await g.app.call('connectors.apply', { id, fingerprint, confirmDecisionsTaken: true });
    const lus = await items();
    expect(lus.map((i) => i.title).sort()).toEqual(['Afficher « &#38; » & « < » dans la page', 'Imprimante <b>bloquée</b> & "réseau"', 'Écran &amp; clavier']);
    expect(lus.find((i) => i.title.startsWith('Imprimante'))!.fields.description).toBe('Achats > R&D');
  });

  it('D-1267 : l’adresse copiée avec une page de GLPI est gardée sans elle', async () => {
    glpi.tickets.push(...glpiTickets(1));
    for (const page of ['/apirest.php', '/apirest.php/', '/front/central.php', '/plugins/essai/front/page.php', '/index.php', '']) {
      const c = await g.app.call('connectors.create', request({ label: `Adresse ${page}`, url: `${glpi.url}${page}` }));
      expect(c.remote!.url, page).toBe(glpi.url);
      await g.app.call('connectors.setSecret', { id: c.id, secret: GLPI_USER_TOKEN });
      expect(await g.app.call('connectors.testRemote', { id: c.id }), page).toMatchObject({ ok: true });
      const now = await g.app.call('connectors.get', { id: c.id });
      const moved = await g.app.call('connectors.update', { id: c.id, rev: now.rev, remote: { ...now.remote!, url: `${glpi.url}/front/ticket.php` } });
      expect(moved).toMatchObject({ remote: { url: glpi.url }, hasSecret: true });
      await g.app.call('connectors.archive', { id: c.id, rev: moved.rev, reason: 'Essai' });
    }
  });

  it('D-1267 : un numéro de projet inconnu donne « rien trouvé, vérifiez »', async () => {
    const id = await createSource();
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok).toBe(true);
    expect(t.steps.at(-1)!.detail).toContain('Rien n’a été trouvé : si ce n’est pas attendu, vérifiez « Numéro du projet GLPI ».');
    glpi.tickets.push(...glpiTickets(1));
    expect((await g.app.call('connectors.testRemote', { id })).steps.at(-1)!.detail).not.toContain('vérifiez');
  });

  it('projet sans ticket : GLPI omet la liste, lue comme vide (aucun refus)', async () => {
    glpi.tickets.push(...glpiTickets(3, 1, 99));
    const id = await createSource();
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ records: 0, pages: 1 });
    expect(glpi.openSessions.size).toBe(0);
  });

  it('jeton d’application exigé : absent → message clair ; présent → envoyé à chaque requête', async () => {
    glpi.appToken = GLPI_APP_TOKEN;
    glpi.tickets.push(...glpiTickets(2));
    const id = await createSource();
    expect(await refusal(id)).toContain('GLPI exige un jeton d’application');
    // Une source n'appartient qu'à une connexion : le jeton d'application est ajouté à la même connexion.
    await g.app.call('connectors.setSecret', { id, secret: GLPI_USER_TOKEN, appToken: GLPI_APP_TOKEN });
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    const after = glpi.log.slice(glpi.log.findIndex((l) => l.headers['app-token'] !== undefined));
    expect(after.every((l) => l.headers['app-token'] === GLPI_APP_TOKEN)).toBe(true);
    expect(glpi.openSessions.size).toBe(0);
  });
});

describe('refus lisibles, sans secret, rien n’est créé', () => {
  it('aucune clé au coffre : refus avant toute requête', async () => {
    glpi.tickets.push(...glpiTickets(2));
    const id = await createSource(null);
    expect(await refusal(id)).toContain('Aucune clé d’accès enregistrée');
    expect(glpi.log).toHaveLength(0);
  });

  it('clé refusée par GLPI (401) : texte du descripteur, jamais celui de GLPI ni la clé', async () => {
    glpi.tickets.push(...glpiTickets(2));
    const id = await createSource('mauvaiseCLEfausse123');
    const out = await refusal(id);
    expect(out).toContain('GLPI ne reconnaît pas la clé d’accès');
    expect(out).not.toContain('mauvaiseCLEfausse123');
    expect(out).not.toContain('seems invalid');
    expect(await items()).toHaveLength(0);
    // Le test de connexion dit l'étape en échec.
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok).toBe(false);
    expect(t.steps.find((s) => s.label === 'Session')).toMatchObject({ ok: false });
  });

  it('connexion par jeton désactivée par l’administrateur', async () => {
    glpi.tokenLoginEnabled = false;
    const id = await createSource();
    expect(await refusal(id)).toContain('« Activer la connexion avec un jeton externe »');
  });

  it('GLPI 9.5 (critère « Projet » inconnu) : refus qui le dit ; session fermée', async () => {
    glpi.legacy95 = true;
    glpi.tickets.push(...glpiTickets(2));
    const id = await createSource();
    expect(await refusal(id)).toContain('GLPI 9.5');
    expect(glpi.openSessions.size).toBe(0);
    expect(paths().at(-1)).toBe('/glpi/apirest.php/killSession/');
  });

  it('erreur de GLPI pendant la lecture (500) : session fermée quand même', async () => {
    glpi.tickets.push(...glpiTickets(2));
    glpi.searchRespond.push({ status: 500, body: ['ERROR_SQL', 'boom'] });
    const id = await createSource();
    expect(await refusal(id)).toContain('erreur de l’outil (500)');
    expect(glpi.openSessions.size).toBe(0);
    expect(paths().at(-1)).toBe('/glpi/apirest.php/killSession/');
  });

  it('page tronquée par GLPI : refus (jamais un saut silencieux)', async () => {
    glpi.tickets.push(...glpiTickets(70));
    glpi.truncate = 1;
    const id = await createSource();
    expect(await refusal(id)).toContain('moins d’enregistrements que la page demandée');
    expect(await items()).toHaveLength(0);
    expect(glpi.openSessions.size).toBe(0);
  });

  it('jeton de session illisible : aucune recherche envoyée', async () => {
    glpi.sessionTokenOverride = 12345;
    glpi.tickets.push(...glpiTickets(2));
    const id = await createSource();
    expect(await refusal(id)).toContain('pas rendu de jeton de session lisible');
    expect(paths().some((p) => p.includes('/search/'))).toBe(false);
  });

  it('jeton d’application refusé pour une autre authentification ; clé trop courte refusée', async () => {
    const id = await createSource(null);
    await expect(g.app.call('connectors.setSecret', { id, secret: 'abc' })).rejects.toMatchObject({ code: 'VALIDATION', details: expect.arrayContaining([expect.objectContaining({ message: expect.stringMatching(/moins de 4 caractères/) })]) });
    await expect(g.app.call('connectors.setSecret', { id, secret: GLPI_USER_TOKEN, appToken: 'ab c' })).rejects.toThrow(/jeton d’application contient un caractère/);
    await expect(g.app.call('connectors.setSecret', { id, secret: 'cle avec espace' })).rejects.toThrow(/ne peut pas être envoyé/);
    await expect(g.app.call('connectors.setSecret', { id, secret: GLPI_USER_TOKEN, apiKey: 'abcd1234' })).rejects.toThrow(/Seule une connexion « clé d’API et jeton »/);
  });
});
