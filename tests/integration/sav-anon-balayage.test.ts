/**
 * Chantier SAV-ANON-COURRIELS, R6 — balayage du fichier exporté **entier**.
 *
 * Un espace d'équipe est rempli **par l'API réelle** (serveurs simulés existants : Microsoft 365, IMAP/SMTP, assistant,
 * Jira, plus une connexion WebDAV et une connexion à un fichier local) avec toutes les données nominatives des tables de
 * l'inventaire (`sav-anon-inventaire.test.ts`). L'export est fait par un troisième compte : le profil du poste et Bernard
 * sont « les autres ». Deux listes séparées :
 * - `DISPARAIT` : noms, adresses, libellés, identifiants de connexion rangés en JSON, identifiants de comptes ; aucune ne
 *   doit rester dans le texte brut de l'export anonymisé, sous aucune casse ;
 * - `LIMITES` : valeurs **déclarées limite** (nom venu de Jira rangé dans un champ de texte, question Q3 ; nom de session
 *   dans le chemin d'un fichier local), dont l'essai **constate la présence**.
 * Témoin : l'export en clair contient chaque valeur des deux listes.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { sourceCreateRequest } from '../../src/renderer/features/connectors/sources/source-choice';
import { JIRA_EMAIL, JIRA_TOKEN, jiraIssues, startSimulatedJira, type SimulatedJira } from '../fixtures/conn-jt/jira-server';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';
import { FICTITIOUS, PERSON, assistantServerOptions, expectAbsent, linkM365, listOf, m365Invite, m365Mail, mailAccount, mailSend, openSpace, resetMail, seedAssistant, seedPeople, type Exported, type Space } from './sav-anon-commun';

let sim: SimulatedM365;
let mail: SimulatedMail;
let assistant: SimulatedAssistantServer;
let jira: SimulatedJira;
let sp: Space;
let clear: Exported;
let anon: Exported;
/** Valeurs qui doivent disparaître de l'export anonymisé. */
let DISPARAIT: string[];
/** Valeurs déclarées limite : présentes dans l'export anonymisé (constat). */
let LIMITES: string[];
let m365AccountId: string;

const M365_USER = { displayName: 'Camille Essai', mail: 'camille.essai@exemple.test', userPrincipalName: 'camille.essai@exemple.test' };
const WEBDAV_URL = 'https://nuage.exemple.test/remote.php/dav/files/h.lemoine/Projets/suivi.csv';

beforeAll(async () => {
  [sim, mail, assistant, jira] = await Promise.all([startSimulatedM365(), startSimulatedMail(), startSimulatedAssistantServer(assistantServerOptions), startSimulatedJira()]);
  sim.reset();
  sim.user = { ...M365_USER };
  resetMail(mail);
  jira.reset();
  // Avant le passage en équipe, par le profil du poste : liste des personnes, remplissage, formule, réglage et accord de l'IA.
  sp = await openSpace({
    exporter: 'third',
    before: async (app, projectId) => {
      await seedPeople(app);
      await seedAssistant(app, assistant, projectId);
    },
  });
  const { app, projectId } = sp;

  // Microsoft 365 (Bernard) : courriel, invitation, courriel avec le compte rendu joint, envoi en échec dont la cause cite une adresse.
  const a = await linkM365(app, sim, 'Boîte de Noémie Durand');
  m365AccountId = a.id;
  await m365Mail(app, { id: a.id, projectId, to: ['alice@exemple.test', 'bruno@exemple.test'], subject: 'Point du projet' });
  await m365Invite(app, { id: a.id, projectId, attendees: ['chloe@exemple.test', 'alice@exemple.test'], subject: 'Comité de pilotage' });
  const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Atelier de Gaspard Lenoir', date: '2026-11-17' })).meeting.id;
  await app.call('meetings.generateMinutes', { meetingId });
  await app.call('meetings.publishMinutes', { meetingId });
  const joined = { id: a.id, projectId, meetingId, to: ['fanny@exemple.test'], subject: 'Compte rendu', body: 'Bonjour.', minutes: { version: 1, format: 'docx' as const } };
  const joinedPreview = await app.call('connectors.m365MailPreview', joined);
  await app.call('connectors.m365MailSend', { ...joined, fingerprint: joinedPreview.fingerprint, consent: true });
  sim.options.graphRespond.push({ status: 400, body: JSON.stringify({ error: { code: 'ErrorInvalidRecipients', message: 'Destinataire refusé : dora.refusee@exemple.test' } }) });
  await expect(m365Mail(app, { id: a.id, projectId, to: ['dora.refusee@exemple.test'], subject: 'Relance' })).rejects.toMatchObject({ code: expect.any(String) });

  // Messagerie (Bernard) : compte, message reçu transformé en proposition, envoi.
  mail.inbox.push({ uid: 11, headers: 'From: Zoé Lambert <zoe.lambert@exemple.test>\r\nSubject: Relance du prestataire\r\nDate: Mon, 28 Sep 2026 09:00:00 +0200\r\nMessage-ID: <a1@exemple.test>\r\nContent-Type: text/plain; charset=utf-8', body: 'Merci de rappeler zoe.lambert@exemple.test avant vendredi.\r\n' });
  const box = await mailAccount(app, mail, projectId, 'Boîte Hervé Lemoine');
  const messages = await app.call('connectors.mailMessages', { id: box.id });
  await app.call('connectors.mailPropose', { id: box.id, key: messages.messages[0]!.key, targetTypeKey: 'action' });
  await mailSend(app, { id: box.id, to: ['emma@exemple.test', 'x@localhost', "o'brien@exemple.test"], subject: 'Compte rendu du comité' });

  // Jira (Bernard) : « Auteur » relié à un champ de texte (limite, Q3), « Responsable » relié à un champ « personne » (remplacé).
  jira.issues.push(...jiraIssues(3));
  const source = await app.call(
    'connectors.create',
    sourceCreateRequest({
      projectId,
      label: 'Tickets de Zoé Lambert',
      typeKey: 'action',
      kind: 'rest',
      url: jira.url,
      auth: 'basic',
      username: JIRA_EMAIL,
      allowInsecure: true,
      source: { descriptor: 'jira-cloud-issues', version: 2, params: { projet: 'INTRA' } },
      fields: [
        { target: 'title', column: 'Titre' },
        { target: 'field:description', column: 'Auteur' },
        { target: 'field:responsable', column: 'Responsable' },
      ],
    }),
  );
  await app.call('connectors.setSecret', { id: source.id, secret: JIRA_TOKEN });
  const analysis = await app.call('connectors.analyse', { id: source.id });
  expect(analysis.problems).toEqual([]);
  await app.call('connectors.apply', { id: source.id, fingerprint: analysis.fingerprint, confirmDecisionsTaken: true });

  // Connexion WebDAV (identifiant dans le chemin de l'adresse) et connexion à un fichier local (nom de session dans le chemin).
  const config = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' as const }] };
  await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Tableur de Hervé Lemoine', remote: { kind: 'webdav', url: WEBDAV_URL, auth: 'basic', username: 'h.lemoine' }, spreadsheet: config });
  const local = join(sp.env.root, 'Users', 'session-hlemoine', 'echange');
  mkdirSync(local, { recursive: true });
  writeFileSync(join(local, 'suivi.csv'), CSV_BOM + csvLines([['Référence', 'Titre']]));
  await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi local de Hervé', filePath: join(local, 'suivi.csv'), spreadsheet: config });

  // Texte libre : lien `mailto:`, adresse sous une autre casse, nom d'un compte.
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Écrire à Paul', fields: { description: 'Voir [le contact](mailto:paul.roux@exemple.test?subject=Point) ; copie à ALICE@EXEMPLE.TEST ; Bernard relance.' } });

  DISPARAIT = [
    // noms
    'Bernard',
    sp.creator.name,
    'Camille Essai',
    PERSON,
    'Ana Prestataire',
    'A. Prestataire',
    'Jean Martin',
    'J. Martin',
    'Bruno Petit',
    // nom de l'expéditeur d'un message reçu, rangé devant son adresse dans l'extrait de la proposition (relance 1)
    'Zoé Lambert',
    // adresses
    M365_USER.mail,
    'alice@exemple.test',
    'bruno@exemple.test',
    'chloe@exemple.test',
    'fanny@exemple.test',
    'dora.refusee@exemple.test',
    'zoe.lambert@exemple.test',
    'expediteur.projet@exemple.test',
    'emma@exemple.test',
    'x@localhost',
    "o'brien@exemple.test",
    'brien@exemple.test',
    JIRA_EMAIL,
    'paul.roux@exemple.test',
    // libellés
    'Boîte de Noémie Durand',
    'Boîte Hervé Lemoine',
    'Tickets de Zoé Lambert',
    'Tableur de Hervé Lemoine',
    'Suivi local de Hervé',
    // identifiant de connexion rangé en JSON, et dans le chemin de l'adresse
    'h.lemoine',
    // identifiants de comptes et ligne du compte Microsoft 365
    sp.bernardId,
    sp.creator.id,
    m365AccountId,
  ];
  LIMITES = ['Alice Martin', 'session-hlemoine'];
  clear = await sp.exported(false);
  anon = await sp.exported(true);
}, 240_000);
afterAll(async () => {
  sp?.env.cleanup();
  await Promise.all([sim?.close(), mail?.close(), assistant?.close(), jira?.close()]);
});

describe('balayage de l’export entier (R6)', () => {
  it('témoin : l’export en clair contient chaque valeur des deux listes, et toutes les tables de l’inventaire ont des lignes', () => {
    const missing = [...DISPARAIT, ...LIMITES].filter((v) => !clear.raw.includes(v) && !clear.raw.includes(JSON.stringify(v).slice(1, -1)));
    expect(missing, 'valeurs absentes de l’export en clair (jeu d’essai à corriger)').toEqual([]);
    const TABLES = [
      'connector_m365_accounts',
      'connector_m365_sends',
      'connector_connections',
      'connector_links',
      'connector_syncs',
      'connector_mail_accounts',
      'connector_mail_proposals',
      'connector_mail_sends',
      'people',
      'people_aliases',
      'people_distinct',
      'provider_data_settings',
      'provider_data_consents',
      'provider_fills',
      'provider_formula_runs',
    ];
    expect(TABLES.filter((t) => clear.table(t).rows.length === 0)).toEqual([]);
    // Envois Microsoft 365 : courriel, invitation, pièce jointe, échec dont la cause cite l'adresse.
    const sends = clear.table('connector_m365_sends').rows;
    expect(sends.map((r) => [r.kind, r.outcome])).toEqual([['mail', 'sent'], ['invitation', 'sent'], ['mail', 'sent'], ['mail', 'failed']]);
    expect(String(sends[2]!.attachment_name)).toMatch(/\.docx$/);
    expect(String(sends[3]!.error)).toContain('dora.refusee@exemple.test');
  });

  it('export anonymisé : aucune valeur à faire disparaître dans le texte brut du fichier, sous aucune casse', () => {
    expect(anon.doc.anonymized).toBe(true);
    expectAbsent(anon.raw, DISPARAIT);
  });

  it('aucune adresse ne reste : tout ce qui a la forme d’une adresse dans le fichier est une adresse fictive', () => {
    const shaped = [...new Set(anon.raw.match(/[^\s"'<>()\[\],;:«»]+@[^\s"'<>()\[\],;:«»\\]+/g) ?? [])];
    const left = shaped.filter((a) => !/^personne-\d+@anonyme\.invalid[.?]?/.test(a) && !/^personne-\d+%40anonyme\.invalid/.test(a));
    expect(left).toEqual([]);
    expect(shaped.length).toBeGreaterThan(8);
    // Témoin de ce contrôle : le même relevé trouve les adresses dans l'export en clair.
    expect((clear.raw.match(/[^\s"'<>()\[\],;:«»]+@[^\s"'<>()\[\],;:«»\\]+/g) ?? []).length).toBeGreaterThan(20);
  });

  it('le document reste lisible : JSON relu, mêmes tables et mêmes nombres de lignes qu’en clair, chaque `recipients` reste une liste de même longueur', () => {
    expect(anon.doc.tables.map((t) => [t.name, t.rows.length])).toEqual(clear.doc.tables.map((t) => [t.name, t.rows.length]));
    for (const name of ['connector_m365_sends', 'connector_mail_sends']) {
      const before = clear.table(name).rows.map((r) => listOf(r.recipients));
      const after = anon.table(name).rows.map((r) => listOf(r.recipients));
      expect(after.map((l) => l.length)).toEqual(before.map((l) => l.length));
      for (const address of after.flat()) expect(address).toMatch(FICTITIOUS);
    }
    // « alice » : destinataire du courriel, invitée, citée en majuscules dans un texte libre et identifiant de la boîte — une seule adresse fictive.
    const alice = listOf(anon.table('connector_m365_sends').rows[0]!.recipients)[0]!;
    expect(listOf(anon.table('connector_m365_sends').rows[1]!.recipients)[1]).toBe(alice);
    expect((JSON.parse(String(anon.table('connector_mail_accounts').rows[0]!.imap)) as { username: string }).username).toBe(alice);
    const item = anon.doc.items.find((i) => i.title.startsWith('Écrire à'))!;
    expect(item.fields.description).toMatch(new RegExp(`^Voir \\[le contact\\]\\(mailto:personne-\\d+@anonyme\\.invalid\\?subject=Point\\) ; copie à ${alice.replace(/\./g, '\\.')} ; Personne \\d+ relance\\.$`));
    // Les JSON rangés en texte se relisent toujours.
    for (const r of anon.table('connector_connections').rows) {
      expect(() => JSON.parse(String(r.config))).not.toThrow();
      if (r.remote !== null) expect(() => JSON.parse(String(r.remote))).not.toThrow();
    }
    for (const r of anon.table('connector_links').rows) expect(() => JSON.parse(String(r.base))).not.toThrow();
    for (const r of anon.table('connector_syncs').rows) expect(() => JSON.parse(String(r.details))).not.toThrow();
  });

  it('limites déclarées : leur présence est constatée (nom venu de Jira dans un champ de texte, nom de session d’un chemin local)', () => {
    for (const v of LIMITES) expect(anon.raw, v).toContain(v);
    // Le même nom venu de Jira, relié à un champ « personne », est remplacé (il est dans `DISPARAIT`).
    expect(anon.raw).not.toContain('Bruno Petit');
  });

  it('le texte de la documentation embarquée annonce les adresses fictives', () => {
    expect(JSON.stringify(anon.doc.documentation)).toContain('anonyme.invalid');
  });
});
