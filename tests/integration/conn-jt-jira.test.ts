/**
 * Source REST « Jira Cloud » (fiche CONN-JT, UC-39) dans l'application réelle, contre le site Jira simulé local
 * (`tests/fixtures/conn-jt/jira-server.ts`), avec le **catalogue et le descripteur fournis par la version** (rien n'est
 * injecté) : création, test de connexion, analyse sur 2 pages par `nextPageToken`, application confirmée, relance sans
 * doublon, lecture seule (GET seulement), authentification Basic adresse:jeton d'API (jeton au coffre, jamais dans
 * l'adresse), jeton absent ou refusé, quota (429), aucun nom de statut codé en dur.
 * CONN-JT2 (D-255) : **projet Jira exigé** (descripteur en version 2 ; une connexion sans projet est refusée avant toute
 * requête), requête JQL **ajoutée au projet** par le descripteur `jira-cloud-issues-jql` (Q-JT2-1, choix d'attente),
 * authentification hors du descripteur refusée avant toute requête (D-JT-3), message du secret absent (D-JT-4).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CONNECTOR_CATALOG, connectorActivatable, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { descriptorHeaders, parseDescriptor } from '../../src/core/connectors/descriptor';
import { JIRA_DESCRIPTOR, JIRA_JQL_DESCRIPTOR } from '../../src/core/connectors/descriptors/jira';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { availableDescriptors } from '../../src/backend/modules/connectors/descriptor-source';
import { sourceCreateRequest, type SourceCreateInput } from '../../src/renderer/features/connectors/sources/source-choice';
import { JIRA_DONE, JIRA_EMAIL, JIRA_TOKEN, jiraIssues, startSimulatedJira, type SimulatedJira } from '../fixtures/conn-jt/jira-server';
import { storeForm, useGuardEnvironment } from './connectors-usage-guard-commun';

const g = useGuardEnvironment();
let jira: SimulatedJira;
beforeAll(async () => {
  jira = await startSimulatedJira();
});
afterAll(() => jira.close());
beforeEach(() => jira.reset());

const FIELDS = [
  { target: 'title', column: 'Titre' },
  { target: 'state', column: 'Statut' },
];
/** Noms rendus par le site simulé : lus, jamais codés par le descripteur. */
const STATES = { state: { 'À étudier': 'a_faire', 'Livré': 'terminee' } };
const SOURCE = { descriptor: 'jira-cloud-issues', version: 2, params: { projet: 'INTRA' } };
/** Même lecture, requête JQL ajoutée au projet. */
const withJql = (requete: string, projet = 'INTRA') => ({ descriptor: 'jira-cloud-issues-jql', version: 1, params: { projet, requete } });

const request = (over: Partial<SourceCreateInput> = {}) =>
  sourceCreateRequest({ projectId: g.projectId, label: 'Tickets Jira', typeKey: 'action', kind: 'rest', url: jira.url, auth: 'basic', username: JIRA_EMAIL, allowInsecure: true, source: SOURCE, fields: FIELDS, valueMappings: STATES, ...over });

async function createSource(secret: string | null = JIRA_TOKEN, over: Partial<SourceCreateInput> = {}): Promise<string> {
  const c = await g.app.call('connectors.create', request(over));
  if (secret !== null) await g.app.call('connectors.setSecret', { id: c.id, secret });
  return c.id;
}
const analyse = (id: string) => g.app.call('connectors.analyse', { id });
const refusal = async (id: string): Promise<string> => analyse(id).then((a) => JSON.stringify(a.problems), (e: Error) => e.message);
const items = () => g.app.call('items.list', { projectId: g.projectId });
const thrown = (p: Promise<unknown>): Promise<string> => p.then(() => '', (e: Error) => e.message);
const jqlOf = (path: string) => new URL(path, 'http://x').searchParams.get('jql');
const basic = `Basic ${Buffer.from(`${JIRA_EMAIL}:${JIRA_TOKEN}`, 'utf8').toString('base64')}`;

describe('descripteur et catalogue fournis', () => {
  it('le descripteur est valide, fourni, porté par l’entrée « jira » testée sur serveur simulé (jamais « vérifié »)', () => {
    expect(parseDescriptor(JSON.parse(JSON.stringify(JIRA_DESCRIPTOR)))).toEqual(JIRA_DESCRIPTOR);
    expect(PROVIDED_DESCRIPTORS.map((d) => d.id)).toContain('jira-cloud-issues');
    const entry = CONNECTOR_CATALOG.find((e) => e.descriptor?.id === 'jira-cloud-issues')!;
    expect(entry).toMatchObject({ id: 'jira', status: 'simulated', evidence: 'tests/integration/conn-jt-jira.test.ts', descriptor: { id: 'jira-cloud-issues', version: 2 } });
    expect(entry.verification).toBeUndefined();
    expect(connectorActivatable('jira')).toBe(true);
    expect(connectorStatusLabel(entry)).toBe('à essayer avec votre compte');
    expect(availableDescriptors(null).map((a) => [a.descriptor.id, a.entryId, a.activatable])).toContainEqual(['jira-cloud-issues', 'jira', true]);
    // Requête JQL ajoutée au projet : second descripteur, porté par l'entrée « jira-jql », même état.
    expect(parseDescriptor(JSON.parse(JSON.stringify(JIRA_JQL_DESCRIPTOR)))).toEqual(JIRA_JQL_DESCRIPTOR);
    const jql = CONNECTOR_CATALOG.find((e) => e.descriptor?.id === 'jira-cloud-issues-jql')!;
    expect(jql).toMatchObject({ id: 'jira-jql', status: 'simulated', evidence: 'tests/integration/conn-jt-jira.test.ts', descriptor: { id: 'jira-cloud-issues-jql', version: 1 } });
    expect(jql.verification).toBeUndefined();
    expect(connectorStatusLabel(jql)).toBe('à essayer avec votre compte');
    expect(availableDescriptors(null).map((a) => [a.descriptor.id, a.entryId, a.activatable])).toContainEqual(['jira-cloud-issues-jql', 'jira-jql', true]);
  });

  it('Basic seulement, sans en-tête de jeton ; recherche /rest/api/3/search/jql ; curseur nextPageToken ; aucun nom de statut codé', () => {
    expect(JIRA_DESCRIPTOR).toMatchObject({
      auth: ['basic'],
      resource: { path: 'rest/api/3/search/jql' },
      pagination: { kind: 'body-cursor', cursorPointer: '/nextPageToken', cursorParam: 'nextPageToken', pageSize: 100 },
      records: { at: '/issues', id: '/id' },
    });
    expect(JIRA_DESCRIPTOR.tokenHeader).toBeUndefined();
    expect(JIRA_DESCRIPTOR.headers).toBeUndefined();
    expect(JIRA_DESCRIPTOR.baseUrl.suggested).toBeNull();
    const text = JSON.stringify(JIRA_DESCRIPTOR);
    for (const name of ['To Do', 'In Progress', 'Done', 'À faire', 'En cours', 'Terminé', 'Highest', 'High', 'Medium', 'Low', 'Lowest', 'Bug', 'Task', 'Story']) expect(text, name).not.toContain(`"${name}"`);
    expect(text).not.toMatch(/atlassian\.net"/);
    expect(JIRA_DESCRIPTOR.records.columns.map((c) => c.label)).toEqual(['Clé', 'Titre', 'Statut', 'Catégorie de statut', 'Type', 'Priorité Jira', 'Auteur', 'Responsable', 'Projet', 'Étiquettes', 'Échéance', 'Mis à jour']);
    // Les champs demandés à Jira sont exactement ceux que lisent les colonnes (rien de plus n'est rapatrié).
    const asked = JIRA_DESCRIPTOR.resource.query.fields!.split(',').sort();
    const read = [...new Set(JIRA_DESCRIPTOR.records.columns.map((c) => c.pointer.split('/')[2]).filter((f): f is string => !!f))].sort();
    expect(asked).toEqual(read);
  });
});

describe('Jira Cloud de bout en bout', () => {
  it('création, test de connexion, analyse sur 2 pages, application confirmée, relance sans doublon, GET seulement', async () => {
    // Les tickets d'un autre projet que voit le compte ne sont pas lus : le projet borne la requête.
    jira.issues.push(...jiraIssues(120), ...jiraIssues(1, 121, JIRA_DONE), ...jiraIssues(4, 1, undefined, 'AUTRE'));
    const id = await createSource();
    const t = await g.app.call('connectors.testRemote', { id });
    expect(t.ok, JSON.stringify(t)).toBe(true);
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toEqual({ kind: 'rest', descriptor: { id: 'jira-cloud-issues', version: 2 }, pages: 2, records: 121, quotaRemaining: null });
    expect(a.first).toBe(true);
    // Rien n'est écrit avant l'accord.
    expect(await items()).toHaveLength(0);
    const done = await g.app.call('connectors.apply', { id, fingerprint: a.fingerprint, confirmDecisionsTaken: true });
    expect(done.outcome).toBe('applied');
    const list = await items();
    expect(list).toHaveLength(121);
    expect(list.find((i) => i.title === 'Ticket 5')!.state).toBe('a_faire');
    expect(list.find((i) => i.title === 'Ticket 121')!.state).toBe('terminee');
    const again = await analyse(id);
    expect(again).toMatchObject({ problems: [], nothingToDo: true, first: false });
    expect(await items()).toHaveLength(121);
    // Journal : GET de la recherche seulement, Basic adresse:jeton, jamais le jeton dans l'adresse.
    expect(new Set(jira.log.map((l) => l.method))).toEqual(new Set(['GET']));
    expect(jira.log.every((l) => l.path.startsWith('/rest/api/3/search/jql?'))).toBe(true);
    expect(jira.log.every((l) => l.headers.authorization === basic)).toBe(true);
    expect(jira.log.some((l) => l.path.includes(JIRA_TOKEN) || l.path.includes(encodeURIComponent(JIRA_EMAIL)))).toBe(false);
    const tokens = jira.log.map((l) => new URL(l.path, 'http://x').searchParams.get('nextPageToken'));
    expect(tokens).toContain('p100');
    const q = new URL(jira.log[0]!.path, 'http://x').searchParams;
    expect(q.get('maxResults')).toBe('100');
    expect(q.get('fields')).toBe(JIRA_DESCRIPTOR.resource.query.fields);
    // Projet substitué dans la requête, encodé une seule fois ; même requête à chaque page.
    expect(new Set(jira.log.map((l) => jqlOf(l.path)))).toEqual(new Set(['project = "INTRA" ORDER BY created ASC']));
    expect(jira.log[0]!.path).toContain('jql=project+%3D+%22INTRA%22+ORDER+BY+created+ASC');
  }, 60_000);

  it('aperçu exact : colonnes lues (clé, catégorie, étiquettes, échéance) ; ticket sans responsable ni priorité lu sans erreur', async () => {
    jira.issues.push(...jiraIssues(3));
    const id = await createSource();
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.rows).toHaveLength(3);
    expect(a.rows.map((r) => r.title).sort()).toEqual(['Ticket 1', 'Ticket 2', 'Ticket 3']);
  });

  it('aperçu exact, cellule par cellule (relance 1, I1) : ticket 1 = INTRA-1, new, web; urgent, 2026-11-15, Bruno Petit ; ticket 2 sans étiquette ni responsable : cellules vides', async () => {
    jira.issues.push(...jiraIssues(3));
    // Seules les colonnes reliées sont lues : chaque colonne est reliée tour à tour à un champ de l'action, sur une connexion
    // distincte (une source n'appartient qu'à une connexion : la requête ajoutée, bornée sur une date propre, les distingue), et l'aperçu
    // (valeur « fichier » de la ligne nouvelle) est relu. Rien n'est appliqué.
    let n = 0;
    const cells = async (column: string, target: string): Promise<Record<string, string>> => {
      const id = await createSource(JIRA_TOKEN, { label: `Jira ${column}`, source: withJql(`created >= "2000-01-0${++n}"`), fields: [...FIELDS, { target, column }] });
      const a = await analyse(id);
      expect(a.problems, column).toEqual([]);
      expect(a.rows.flatMap((r) => r.errors), column).toEqual([]);
      // Cellule vide : aucune valeur à écrire, donc aucun changement de ce champ sur la ligne (rendu ici par « »).
      return Object.fromEntries(a.rows.map((r) => [r.title, r.changes.find((c) => c.target === target)?.file ?? '']));
    };
    const key = await cells('Clé', 'field:description');
    const category = await cells('Catégorie de statut', 'field:description');
    const labels = await cells('Étiquettes', 'field:description');
    const due = await cells('Échéance', 'field:echeance');
    const owner = await cells('Responsable', 'field:responsable');
    expect(key).toEqual({ 'Ticket 1': 'INTRA-1', 'Ticket 2': 'INTRA-2', 'Ticket 3': 'INTRA-3' });
    expect(category).toEqual({ 'Ticket 1': 'new', 'Ticket 2': 'new', 'Ticket 3': 'new' });
    // Liste jointe par « ; » ; le ticket 2 (et le 3) n'a aucune étiquette.
    expect(labels).toEqual({ 'Ticket 1': 'web; urgent', 'Ticket 2': '', 'Ticket 3': '' });
    // Échéance lue « 2026-11-15 » (date Jira), montrée à l'aperçu sous la forme française.
    expect(due).toEqual({ 'Ticket 1': '15/11/2026', 'Ticket 2': '15/11/2026', 'Ticket 3': '15/11/2026' });
    // Le ticket 2 n'a pas de responsable (`assignee: null`) : cellule vide, sans erreur.
    expect(owner).toEqual({ 'Ticket 1': 'Bruno Petit', 'Ticket 2': '', 'Ticket 3': 'Bruno Petit' });
    expect(await items()).toHaveLength(0);
  });

  it('correspondances proposées d’office (relance 1, I2) : « Priorité Jira » n’est pas reliée à la priorité de l’action ; avec les seules cases cochées d’office, aucune ligne refusée', async () => {
    jira.issues.push(...jiraIssues(3));
    // Règle du formulaire (`rowsFrom` de `ConnectionForm.tsx`, non importable ici : rendu typé pour le navigateur) : un champ
    // est coché d'office quand une colonne lue porte son libellé, sauf le statut (D-50). Les priorités d'un site Jira
    // (« Moyenne »…) ne sont jamais des valeurs de la méthode : la colonne ne porte pas le nom du champ et n'est donc pas
    // reliée d'office (décision réversible de l'orchestrateur, relance 1 de CONN-JT). L'e2e vérifie la case à l'écran.
    const inspection = await g.app.call('connectors.inspect', { projectId: g.projectId, typeKey: 'action' });
    const headers = descriptorHeaders(JIRA_DESCRIPTOR);
    expect(inspection.targets.find((t) => t.key === 'field:priorite')?.label).toBe('Priorité');
    const offered = inspection.targets.filter((t) => t.key !== 'state' && headers.includes(t.label));
    expect(offered.map((t) => [t.key, t.label])).toEqual([['title', 'Titre'], ['field:responsable', 'Responsable'], ['field:echeance', 'Échéance']]);
    const id = await createSource(JIRA_TOKEN, { fields: offered.map((t) => ({ target: t.key, column: t.label })), valueMappings: {} });
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.rows.flatMap((r) => r.errors)).toEqual([]);
    expect(a.rows.map((r) => r.status)).toEqual(['create', 'create', 'create']);
  });

  it('projet choisi : seuls ses tickets sont lus (un autre projet, une autre requête)', async () => {
    jira.issues.push(...jiraIssues(2), ...jiraIssues(3, 1, undefined, 'AUTRE'));
    const id = await createSource(JIRA_TOKEN, { source: { ...SOURCE, params: { projet: 'AUTRE' } } });
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ records: 3 });
    expect(jqlOf(jira.log[0]!.path)).toBe('project = "AUTRE" ORDER BY created ASC');
  });

  it('requête JQL saisie : elle s’ajoute au projet, entre parenthèses, avant le tri ; la lecture reste dans le projet (Q-JT2-1, choix d’attente)', async () => {
    // Deux tickets « Livré » dans INTRA, trois dans AUTRE : la requête saisie ne sort pas du projet choisi.
    jira.issues.push(...jiraIssues(4), ...jiraIssues(2, 5, JIRA_DONE), ...jiraIssues(3, 1, JIRA_DONE, 'AUTRE'));
    const id = await createSource(JIRA_TOKEN, { source: withJql('status = "Livré"') });
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toEqual({ kind: 'rest', descriptor: { id: 'jira-cloud-issues-jql', version: 1 }, pages: 1, records: 2, quotaRemaining: null });
    expect(a.rows.map((r) => r.title).sort()).toEqual(['Ticket 5', 'Ticket 6']);
    expect(jqlOf(jira.log[0]!.path)).toBe('project = "INTRA" AND (status = "Livré") ORDER BY created ASC');
  });
});

describe('projet exigé ; requête saisie contrôlée : refus avant toute requête', () => {
  it('connexion sans projet : création refusée, rien de créé, aucune requête', async () => {
    jira.issues.push(...jiraIssues(2));
    const without: Record<string, string>[] = [{}, { projet: '' }];
    for (const params of without) {
      expect(await thrown(g.app.call('connectors.create', request({ source: { ...SOURCE, params } })))).toMatch(/^Valeur manquante pour « Projet Jira \(clé, par exemple ABC\) » : connexion inutilisable\. Rien n’est lu ni écrit\.$/);
    }
    // Une clé qui porterait une autre clause (guillemet, espace, opérateur) : hors de la forme attendue.
    for (const projet of ['intra', 'INTRA" OR project = "AUTRE', 'IN TRA', 'INTRA)']) {
      expect(await thrown(g.app.call('connectors.create', request({ source: { ...SOURCE, params: { projet } } }))), projet).toContain('Valeur de « Projet Jira (clé, par exemple ABC) » hors de la forme attendue');
    }
    expect(await g.app.call('connectors.list', { projectId: g.projectId })).toHaveLength(0);
    expect(jira.log).toHaveLength(0);
  });

  it('connexion rangée sans projet (forme d’une version antérieure ou d’une copie) : test, analyse refusés, aucune requête', async () => {
    jira.issues.push(...jiraIssues(2));
    const id = await createSource();
    // Version 1 (CONN-JT) : aucune valeur, filtre JQL libre ; le descripteur a changé.
    storeForm(g, id, { remote: (r) => ({ ...r, source: { descriptor: 'jira-cloud-issues', version: 1, params: {}, filters: { jql: 'ORDER BY created ASC' } } }) });
    expect(await thrown(g.app.call('connectors.testRemote', { id }))).toContain('Le connecteur a changé : vérifiez les correspondances (descripteur en version 2, connexion réglée en version 1)');
    expect(await thrown(analyse(id))).toContain('Le connecteur a changé');
    // Version 2 sans projet.
    storeForm(g, id, { remote: (r) => ({ ...r, source: { descriptor: 'jira-cloud-issues', version: 2, params: {} } }) });
    expect(await thrown(analyse(id))).toContain('Valeur manquante pour « Projet Jira');
    // L'ancien filtre qui remplaçait la requête n'existe plus : il ne peut pas lire hors du projet.
    storeForm(g, id, { remote: (r) => ({ ...r, source: { ...SOURCE, filters: { jql: 'project = AUTRE ORDER BY created ASC' } } }) });
    expect(await thrown(analyse(id))).toContain('Filtre « jql » inconnu de ce connecteur');
    expect(jira.log).toHaveLength(0);
    expect(await items()).toHaveLength(0);
  });

  it('connexion réglée en version 1 : réglée de nouveau par une modification qui donne le projet ; le formulaire n’envoie plus l’ancien filtre « jql », qu’un appel direct fait toujours refuser', async () => {
    jira.issues.push(...jiraIssues(2), ...jiraIssues(3, 1, undefined, 'AUTRE'));
    const id = await createSource();
    const remoteOf = async () => (await g.app.call('connectors.get', { id })).remote!;
    const update = async (source: Record<string, unknown>) => g.app.call('connectors.update', { id, rev: (await g.app.call('connectors.get', { id })).rev, remote: { ...(await remoteOf()), source } as never });
    storeForm(g, id, { remote: (r) => ({ ...r, source: { descriptor: 'jira-cloud-issues', version: 1, params: {}, filters: { jql: 'project = AUTRE ORDER BY created ASC' } } }) });
    // Appel direct qui garderait l'ancien filtre (ce qu'envoyait le formulaire avant la relance 1) : toujours refusé.
    expect(await thrown(update({ ...SOURCE, filters: { jql: 'project = AUTRE ORDER BY created ASC' } }))).toContain('Filtre « jql » inconnu de ce connecteur');
    expect(jira.log).toHaveLength(0);
    // Ce qu'envoie le formulaire depuis la relance 1 (D-JT2-3) pour cette connexion, une fois le projet saisi : les seules
    // clés que le descripteur déclare, à sa version — soit `SOURCE`, sans l'ancien filtre (prouvé sur la vue par
    // `tests/unit-web/conn-jt2-ecrans.test.ts`). Acceptée, et la lecture reste dans le projet donné.
    await update(SOURCE);
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.source).toMatchObject({ descriptor: { id: 'jira-cloud-issues', version: 2 }, records: 2 });
    expect(new Set(jira.log.map((l) => jqlOf(l.path)))).toEqual(new Set(['project = "INTRA" ORDER BY created ASC']));
  });

  it('requête saisie avec ORDER BY, parenthèses non équilibrées ou qui tenterait de sortir du projet : refus lisible, rien de créé, aucune requête', async () => {
    jira.issues.push(...jiraIssues(2), ...jiraIssues(3, 1, undefined, 'AUTRE'));
    for (const requete of ['status = "Livré" ORDER BY created DESC', 'status = "Livré") OR (project = AUTRE', '(status = "Livré"', 'summary ~ "a(" ) OR project = AUTRE OR ( summary ~ ")b"']) {
      const m = await thrown(g.app.call('connectors.create', request({ source: withJql(requete) })));
      expect(m, requete).toContain('Valeur de « Requête JQL ajoutée au projet (sans ORDER BY ; parenthèses équilibrées ; guillemets doubles) » hors de la forme attendue');
      expect(m, requete).toMatch(/Rien n’est lu ni écrit\.$/);
    }
    expect(await thrown(g.app.call('connectors.create', request({ source: withJql('') })))).toContain('Valeur manquante pour « Requête JQL ajoutée au projet');
    expect(await g.app.call('connectors.list', { projectId: g.projectId })).toHaveLength(0);
    expect(jira.log).toHaveLength(0);
  });
});

describe('jeton absent, refusé, mauvaise authentification, quota', () => {
  it('jeton absent du coffre : aucune requête', async () => {
    jira.issues.push(...jiraIssues(2));
    const id = await createSource(null);
    // D-JT-4 (CONN-JT2) : une source REST en Basic garde un jeton d'accès ou une clé d'API, pas un mot de passe d'application.
    expect(await refusal(id)).toContain('Aucun jeton d’accès ni clé d’API enregistré dans le coffre du poste pour cette connexion.');
    expect(jira.log).toHaveLength(0);
    expect(await items()).toHaveLength(0);
  });

  it('jeton refusé par Jira (401) : test de connexion et analyse en échec, message clair ; ni le jeton ni la forme Base64 « adresse:jeton » n’apparaissent', async () => {
    jira.issues.push(...jiraIssues(2));
    const wrong = 'ATATT-mauvais-jeton-FAUX';
    const id = await createSource(wrong);
    const sent = Buffer.from(`${JIRA_EMAIL}:${wrong}`, 'utf8').toString('base64');
    const test = JSON.stringify(await g.app.call('connectors.testRemote', { id }).catch((e: Error) => ({ thrown: e.message })));
    expect(test).toContain('"ok":false');
    expect(test).toContain('401');
    const out = await refusal(id);
    expect(out).toContain('accès refusé par l’outil (401). Vérifiez le jeton');
    // Le serveur a bien reçu la forme Base64 (précondition) ; elle ne ressort dans aucun message.
    expect(jira.log.every((l) => l.headers.authorization === `Basic ${sent}`)).toBe(true);
    for (const text of [test, out]) {
      expect(text).not.toContain(wrong);
      expect(text).not.toContain(sent);
      expect(text).not.toContain(sent.slice(0, 24));
    }
    expect(await items()).toHaveLength(0);
  });

  it('jeton seul (« Bearer »), authentification que le descripteur n’offre pas : refusé avant toute requête, rien n’est créé (D-JT-3)', async () => {
    // Le formulaire n'offre que Basic (`auth` du descripteur) ; un appel direct ne le contourne plus.
    jira.issues.push(...jiraIssues(1));
    for (const over of [{ auth: 'bearer' as const, username: undefined }, { auth: 'key-token' as const, username: undefined }]) {
      const m = await thrown(g.app.call('connectors.create', request(over)));
      expect(m, over.auth).toMatch(/^L’authentification « .+ » n’est pas offerte par ce connecteur \(offerte : « Identifiant et mot de passe d’application »\) : connexion inutilisable\. Rien n’est lu ni écrit\.$/);
    }
    expect(await g.app.call('connectors.list', { projectId: g.projectId })).toHaveLength(0);
    // Forme rangée (copie restaurée, version plus récente) : refusée de même au test et à l'analyse ; le jeton ne part pas.
    const id = await createSource();
    storeForm(g, id, { remote: (r) => ({ ...r, auth: 'bearer' }) });
    expect(await thrown(g.app.call('connectors.testRemote', { id }))).toContain('L’authentification « Jeton » n’est pas offerte par ce connecteur');
    expect(await thrown(analyse(id))).toContain('L’authentification « Jeton » n’est pas offerte par ce connecteur');
    expect(jira.log).toHaveLength(0);
    expect(await items()).toHaveLength(0);
  });

  it('quota (429, Retry-After court) : une seule attente, puis lecture complète', async () => {
    jira.issues.push(...jiraIssues(3));
    const id = await createSource();
    jira.limitNext = 1;
    const a = await analyse(id);
    expect(a.problems).toEqual([]);
    expect(a.rows).toHaveLength(3);
    expect(jira.log).toHaveLength(2);
  });
});
