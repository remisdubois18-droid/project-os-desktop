/**
 * Chantier SAV-ANON-COURRIELS (UC-03, UC-39) — export anonymisé : adresses des destinataires, adresses et identifiants
 * de connexion rangés en JSON, libellés des comptes et des connexions. Par l'API réelle, contre les serveurs simulés
 * (Microsoft 365, IMAP/SMTP) ; l'export est déchiffré et relu. Un cas par table traitée (R7) : `connector_m365_accounts`,
 * `connector_m365_sends`, `connector_mail_accounts`, `connector_mail_sends`, `connector_connections`.
 *
 * Résultats de la fiche : R1 (destinataires Microsoft 365), R2 (messagerie), R2 bis (identifiants en JSON), R3 (adresses
 * enregistrées relevées telles quelles), R3 bis (même personne, même numéro), R3 ter (l'adresse l'emporte sur le nom
 * qu'elle contient), R3 quater (`owner_id`), R4 (libellés).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';
import { FICTITIOUS, PSEUDONYM, anonymizerOver, dump, expectAbsent, linkM365, listOf, m365Invite, m365Mail, mailAccount, mailSend, openSpace, resetMail, type Space } from './sav-anon-commun';
import { escapeRegExp } from '../helpers/texte-html';

let sim: SimulatedM365;
let mail: SimulatedMail;
let sp: Space;
const M365_USER = { displayName: 'Camille Essai', mail: 'camille.essai@exemple.test', userPrincipalName: 'camille.essai@exemple.test' };

beforeAll(async () => {
  sim = await startSimulatedM365();
  mail = await startSimulatedMail();
});
afterAll(async () => {
  await sim.close();
  await mail.close();
});
beforeEach(async () => {
  sim.reset();
  sim.user = { ...M365_USER };
  resetMail(mail);
  sp = await openSpace();
});
afterEach(() => sp.env.cleanup());

const numberOf = (v: unknown): string => /(\d+)/.exec(String(v))![1]!;

describe('connector_m365_sends : destinataires Microsoft 365 (R1)', () => {
  const MAIL_TO = ['alice@exemple.test', 'bruno@exemple.test'];
  const INVITED = ['chloe@exemple.test', 'alice@exemple.test'];

  beforeEach(async () => {
    const a = await linkM365(sp.app, sim, 'Boîte de Noémie Durand');
    await m365Mail(sp.app, { id: a.id, projectId: sp.projectId, to: MAIL_TO, subject: 'Point du projet' });
    await m365Invite(sp.app, { id: a.id, projectId: sp.projectId, attendees: INVITED, subject: 'Comité de pilotage' });
  });

  it('témoin : en clair, la table et les résumés des deux envois citent les adresses', async () => {
    const { table, eventsOf } = await sp.exported(false);
    expect(table('connector_m365_sends').rows.map((r) => listOf(r.recipients))).toEqual([MAIL_TO, INVITED]);
    const summaries = eventsOf('m365_send').map((e) => e.data.summary!);
    expect(summaries).toHaveLength(2);
    expect(summaries[0]).toContain('alice@exemple.test, bruno@exemple.test');
    expect(summaries[1]).toContain('chloe@exemple.test, alice@exemple.test');
  });

  it('la colonne reste une liste JSON de même longueur et de même ordre ; chaque adresse est une adresse fictive, la même partout', async () => {
    const { table, raw } = await sp.exported(true);
    const [first, second] = table('connector_m365_sends').rows.map((r) => listOf(r.recipients));
    expect(first).toHaveLength(2);
    expect(second).toHaveLength(2);
    for (const address of [...first!, ...second!]) expect(address).toMatch(FICTITIOUS);
    // « alice » est première du courriel et seconde de l'invitation : même adresse fictive ; les trois personnes restent distinctes.
    expect(second![1]).toBe(first![0]);
    expect(new Set([...first!, ...second!]).size).toBe(3);
    expectAbsent(raw, [...MAIL_TO, ...INVITED, M365_USER.mail]);
  });

  it('résumé et titre des événements `m365_send` (courriel et invitation) : les mêmes adresses fictives, dans le même ordre', async () => {
    const { table, eventsOf } = await sp.exported(true);
    const lists = table('connector_m365_sends').rows.map((r) => listOf(r.recipients));
    const account = String(table('connector_m365_accounts').rows[0]!.username);
    const events = eventsOf('m365_send');
    expect(events).toHaveLength(2);
    expect(events[0]!.data.summary).toBe(`Courriel « Point du projet » envoyé à ${lists[0]!.join(', ')} depuis ${account} par Microsoft 365 (accord explicite ; texte non conservé)`);
    expect(events[1]!.data.summary).toBe(`Invitation « Comité de pilotage » envoyée par Outlook à ${lists[1]!.join(', ')} depuis ${account} (accord explicite ; texte non conservé)`);
    expect(events.map((e) => e.data.title)).toEqual(['Point du projet', 'Comité de pilotage']);
    expectAbsent(JSON.stringify(events), [...MAIL_TO, ...INVITED, M365_USER.mail, 'Bernard']);
  });

  it('« Nom <adresse> » est refusé à l’entrée (courriel et invitation) : aucune liaison n’est bâtie sur cette forme', async () => {
    const a = (await sp.app.call('connectors.m365Accounts'))[0]!;
    await expect(sp.app.call('connectors.m365MailPreview', { id: a.id, projectId: sp.projectId, to: ['Alice Martin <alice@exemple.test>'], subject: 's', body: 'b' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(
      sp.app.call('connectors.m365InvitePreview', { id: a.id, projectId: sp.projectId, attendees: ['Alice Martin <alice@exemple.test>'], subject: 's', body: 'b', start: '2026-11-20T09:30', end: '2026-11-20T10:30', timeZone: 'Europe/Paris' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('connector_m365_accounts : une personne Microsoft, un seul numéro (R3 bis, R3 quater, R4)', () => {
  it('adresse, nom, ligne du compte et `account_id` de ses envois portent le même numéro ; le libellé est remplacé dans la colonne, le titre et les résumés', async () => {
    const a = await linkM365(sp.app, sim, 'Boîte de Noémie Durand');
    await m365Mail(sp.app, { id: a.id, projectId: sp.projectId, to: ['alice@exemple.test'], subject: 'Point' });
    const clear = await sp.exported(false);
    expect(clear.table('connector_m365_accounts').rows[0]).toMatchObject({ id: a.id, username: M365_USER.mail, display_name: 'Camille Essai', label: 'Boîte de Noémie Durand', owner_id: sp.creator.id });
    expect(clear.eventsOf('m365_account').length).toBeGreaterThan(0);
    for (const e of clear.eventsOf('m365_account')) expect(e.data.title).toBe('Boîte de Noémie Durand');

    const { table, eventsOf, raw } = await sp.exported(true);
    const row = table('connector_m365_accounts').rows[0]!;
    expect(row.display_name).toMatch(PSEUDONYM);
    const n = numberOf(row.display_name);
    expect(row.username).toBe(`personne-${n}@anonyme.invalid`);
    expect(row.id).toBe(`Personne ${n}`);
    expect(table('connector_m365_sends').rows[0]!.account_id).toBe(`Personne ${n}`);
    // Le profil du poste qui a relié est l'exportateur : son identifiant et son nom restent, distincts de la personne Microsoft.
    expect(row.owner_id).toBe(sp.creator.id);
    expect(row.created_by).toBe(sp.creator.name);
    expect(row.owner_id).not.toBe(row.id);
    // Libellé : colonne, titre et résumés des événements du compte.
    expect(row.label).toMatch(PSEUDONYM);
    const events = eventsOf('m365_account');
    for (const e of events) {
      expect(e.data.title).toBe(row.label);
      expect(e.data.summary).toContain(String(row.label));
    }
    expectAbsent(raw, [M365_USER.mail, 'Camille Essai', 'Boîte de Noémie Durand', 'Noémie', a.id]);
  });

  it('le nom Microsoft est celui de l’exportateur : il reste, mais l’adresse et la ligne du compte reçoivent un numéro à elles et sont remplacées', async () => {
    sim.user = { ...M365_USER, displayName: sp.exporter.name };
    const a = await linkM365(sp.app, sim, 'Boîte partagée');
    const { table, raw } = await sp.exported(true);
    const row = table('connector_m365_accounts').rows[0]!;
    expect(row.display_name).toBe(sp.exporter.name);
    expect(row.username).toMatch(FICTITIOUS);
    expect(row.id).toMatch(PSEUDONYM);
    expect(numberOf(row.username)).toBe(numberOf(row.id));
    expectAbsent(raw, [M365_USER.mail, a.id]);
  });

  it('`owner_id` d’un compte Project OS retiré de l’annuaire reste remplacé (R3 quater)', async () => {
    const gone = newId();
    const row = { id: newId(), label: 'Boîte', username: null, display_name: null, owner_id: gone, created_by: 'Bernard', updated_by: 'Bernard' };
    const anonymizer = anonymizerOver(sp.app, [dump('connector_m365_accounts', [row])]);
    const out = anonymizer.deep(row);
    expect(out.owner_id).toMatch(PSEUDONYM);
    expect(JSON.stringify(out)).not.toContain(gone);
  });
});

describe('connector_mail_sends : destinataires de la messagerie (R2, R3, R3 ter)', () => {
  // Formes admises à l'entrée (`validAddress`) que la règle de découverte des textes libres ne reconnaît pas toutes.
  const ODD = ['dora@exemple.test', 'x@localhost', "o'brien@exemple.test", 'r&d@exemple.test'];

  it('témoin puis export anonymisé : liste JSON de même longueur et de même ordre, adresses fictives, mêmes adresses dans le résumé de l’envoi', async () => {
    const a = await mailAccount(sp.app, mail, sp.projectId, 'Boîte du projet');
    await mailSend(sp.app, { id: a.id, to: ODD, subject: 'Compte rendu du comité' });
    expect(mail.received).toHaveLength(1);
    const clear = await sp.exported(false);
    expect(listOf(clear.table('connector_mail_sends').rows[0]!.recipients)).toEqual(ODD);
    expect(clear.eventsOf('mail_account').find((e) => e.action === 'sent')!.data.summary).toContain(ODD.join(', '));

    const { table, eventsOf, raw } = await sp.exported(true);
    const list = listOf(table('connector_mail_sends').rows[0]!.recipients);
    expect(list).toHaveLength(ODD.length);
    for (const address of list) expect(address).toMatch(FICTITIOUS);
    expect(new Set(list).size).toBe(ODD.length);
    const sent = eventsOf('mail_account').find((e) => e.action === 'sent')!;
    expect(sent.data.summary).toBe(`Message « Compte rendu du comité » envoyé à ${list.join(', ')} par 127.0.0.1 (accord explicite ; texte non conservé)`);
    // Aucune adresse, entière ou en partie (« brien@exemple.test », « d@exemple.test »), sous aucune casse.
    expectAbsent(raw, [...ODD, 'brien@exemple.test', 'd@exemple.test', '@localhost']);
  });

  it('adresses enregistrées relevées telles quelles : la même adresse écrite sous une autre casse dans un texte libre reçoit la même adresse fictive', async () => {
    const a = await mailAccount(sp.app, mail, sp.projectId, 'Boîte du projet');
    await mailSend(sp.app, { id: a.id, to: ODD, subject: 'Relance' });
    await sp.app.call('items.create', { projectId: sp.projectId, typeKey: 'action', title: 'Écrire à DORA@Exemple.Test', fields: { description: 'Copie à X@LocalHost, à O\'Brien@exemple.test et à R&D@EXEMPLE.TEST.' } });
    const { table, doc, raw } = await sp.exported(true);
    const [dora, local, obrien, rd] = listOf(table('connector_mail_sends').rows[0]!.recipients);
    const item = doc.items.find((i) => i.title.startsWith('Écrire à'))!;
    expect(item.title).toBe(`Écrire à ${dora}`);
    expect(item.fields.description).toBe(`Copie à ${local}, à ${obrien} et à ${rd}.`);
    expectAbsent(raw, ODD);
  });

  it('l’adresse l’emporte sur le nom qu’elle contient : « Bernard.Martin@exemple-sa.fr » ne devient jamais « Personne N.Martin@exemple-sa.fr » (R3 ter)', async () => {
    // « Bernard » est une personne de la liste des personnes ; l'envoi est fait par le profil du poste (l'exportateur).
    await sp.app.call('people.add', { name: 'Bernard' });
    const a = await mailAccount(sp.app, mail, sp.projectId, 'Boîte du projet');
    await mailSend(sp.app, { id: a.id, to: ['Bernard.Martin@exemple-sa.fr'], subject: 'Relance' });
    await sp.app.call('items.create', { projectId: sp.projectId, typeKey: 'action', title: 'Voir avec Bernard', fields: { description: 'Bernard (bernard.martin@exemple-sa.fr) relance. Autre adresse : Bernard@exemple-sa.fr.' } });
    const { table, doc, eventsOf, raw } = await sp.exported(true);
    const [address] = listOf(table('connector_mail_sends').rows[0]!.recipients);
    expect(address).toMatch(FICTITIOUS);
    expect(table('connector_mail_sends').rows[0]!.by_name).toBe(sp.exporter.name);
    const bernard = String(table('people').rows[0]!.name);
    expect(bernard).toMatch(PSEUDONYM);
    expect(eventsOf('mail_account').find((e) => e.action === 'sent')!.data.summary).toContain(`envoyé à ${address} par`);
    const item = doc.items.find((i) => i.title.startsWith('Voir avec'))!;
    expect(item.title).toBe(`Voir avec ${bernard}`);
    // Le nom seul est remplacé par son pseudonyme ; l'adresse entière par son adresse fictive ; une autre adresse par la sienne.
    expect(item.fields.description).toMatch(new RegExp(`^${bernard} \\(${escapeRegExp(address!)}\\) relance\\. Autre adresse : personne-\\d+@anonyme\\.invalid\\.$`));
    expect(raw.match(/.{0,60}Personne \d+(?:\.Martin|@).{0,40}/g) ?? []).toEqual([]);
    expectAbsent(raw, ['Martin@exemple-sa.fr', '@exemple-sa.fr', 'Bernard']);
  });

  it('une adresse sans personne connue reçoit un numéro à elle, pris après ceux des personnes', async () => {
    const a = await mailAccount(sp.app, mail, sp.projectId, 'Boîte du projet');
    await mailSend(sp.app, { id: a.id, to: ['dora@exemple.test'], subject: 'Relance' });
    const { table, raw } = await sp.exported(true);
    const n = Number(numberOf(listOf(table('connector_mail_sends').rows[0]!.recipients)[0]));
    expect(raw).not.toMatch(new RegExp(`Personne ${n}(?!\\d)`));
    const persons = [...raw.matchAll(/Personne (\d+)/g)].map((m) => Number(m[1]));
    expect(n).toBeGreaterThan(Math.max(...persons));
  });
});

describe('connector_mail_accounts : libellé, identifiants et expéditeur rangés en JSON (R2 bis, R4)', () => {
  it('`imap.username`, `smtp.username` et `smtp.from` deviennent des adresses fictives dans un JSON toujours lisible ; l’hôte reste ; le libellé est remplacé dans la colonne, le titre et les résumés', async () => {
    const a = await mailAccount(sp.app, mail, sp.projectId, 'Boîte Hervé Lemoine');
    await mailSend(sp.app, { id: a.id, to: ['dora@exemple.test'], subject: 'Relance' });
    const clear = await sp.exported(false);
    const before = clear.table('connector_mail_accounts').rows[0]!;
    expect(JSON.parse(String(before.imap))).toMatchObject({ username: mail.user, host: '127.0.0.1' });
    expect(JSON.parse(String(before.smtp))).toMatchObject({ username: mail.user, from: 'expediteur.projet@exemple.test' });
    expect(clear.eventsOf('mail_account').map((e) => e.data.title)).toEqual(['Boîte Hervé Lemoine', 'Boîte Hervé Lemoine', 'Boîte Hervé Lemoine']);

    const { table, eventsOf, raw } = await sp.exported(true);
    const row = table('connector_mail_accounts').rows[0]!;
    const imap = JSON.parse(String(row.imap)) as Record<string, unknown>;
    const smtp = JSON.parse(String(row.smtp)) as Record<string, unknown>;
    expect(imap.username).toMatch(FICTITIOUS);
    expect(smtp.username).toBe(imap.username);
    expect(smtp.from).toMatch(FICTITIOUS);
    expect(smtp.from).not.toBe(smtp.username);
    expect(imap).toMatchObject({ host: '127.0.0.1', port: mail.imapPort, mailbox: 'INBOX' });
    expect(row.label).toMatch(PSEUDONYM);
    const events = eventsOf('mail_account');
    expect(events).toHaveLength(3);
    for (const e of events) expect(e.data.title).toBe(row.label);
    expect(events[0]!.data.summary).toContain(`Compte de messagerie « ${String(row.label)} » (127.0.0.1`);
    expectAbsent(raw, [mail.user, 'expediteur.projet@exemple.test', 'Boîte Hervé Lemoine', 'Lemoine']);
  });

  it('un libellé qui a la forme d’une adresse devient une adresse fictive, la même que cette adresse ailleurs', async () => {
    const a = await mailAccount(sp.app, mail, sp.projectId, 'herve.lemoine@exemple.test');
    await mailSend(sp.app, { id: a.id, to: ['Herve.Lemoine@exemple.test'], subject: 'Relance' });
    const { table, eventsOf, raw } = await sp.exported(true);
    const row = table('connector_mail_accounts').rows[0]!;
    expect(row.label).toMatch(FICTITIOUS);
    expect(listOf(table('connector_mail_sends').rows[0]!.recipients)).toEqual([row.label]);
    for (const e of eventsOf('mail_account')) expect(e.data.title).toBe(row.label);
    expectAbsent(raw, ['herve.lemoine@exemple.test']);
  });
});

describe('connector_connections : libellé, identifiant de connexion et chemin de l’adresse (R2 bis, R4)', () => {
  const CONFIG = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' as const }] };
  const create = (label: string, url: string, username: string) => sp.app.call('connectors.create', { projectId: sp.projectId, kind: 'spreadsheet', label, remote: { kind: 'webdav', url, auth: 'basic', username }, spreadsheet: CONFIG });

  it('identifiant qui n’est pas une adresse : « Personne N » dans `remote.username`, dans le chemin de `remote.url` et dans `file_path` ; l’hôte reste ; libellé remplacé partout', async () => {
    const url = 'https://nuage.exemple.test/remote.php/dav/files/h.lemoine/Projets/suivi.csv';
    const c = await create('Tableur de Hervé Lemoine', url, 'h.lemoine');
    const clear = await sp.exported(false);
    const before = clear.table('connector_connections').rows.find((r) => r.id === c.id)!;
    expect(before).toMatchObject({ label: 'Tableur de Hervé Lemoine', file_path: url });
    expect(JSON.parse(String(before.remote))).toMatchObject({ url, username: 'h.lemoine' });
    expect(clear.eventsOf('connector')[0]!.data).toMatchObject({ title: 'Tableur de Hervé Lemoine' });

    const { table, eventsOf, raw } = await sp.exported(true);
    const row = table('connector_connections').rows[0]!;
    const remote = JSON.parse(String(row.remote)) as { url: string; username: string };
    expect(remote.username).toMatch(PSEUDONYM);
    expect(remote.url).toBe(`https://nuage.exemple.test/remote.php/dav/files/${remote.username}/Projets/suivi.csv`);
    expect(row.file_path).toBe(remote.url);
    expect(row.label).toMatch(PSEUDONYM);
    expect(row.label).not.toBe(remote.username);
    const created = eventsOf('connector')[0]!;
    expect(created.data.title).toBe(row.label);
    expect(created.data.summary).toBe(`Connexion « ${String(row.label)} » créée (tableur d’échange : suivi.csv sur le serveur nuage.exemple.test)`);
    expectAbsent(raw, ['h.lemoine', 'Tableur de Hervé Lemoine', 'Lemoine']);
  });

  it('identifiant qui est une adresse : adresse fictive, y compris sous sa forme d’URL (« %40 ») dans le chemin', async () => {
    const url = 'https://nuage.exemple.test/remote.php/dav/files/sophie.roy%40exemple.test/suivi.csv';
    await create('Suivi partagé', url, 'Sophie.Roy@exemple.test');
    const { table, raw } = await sp.exported(true);
    const row = table('connector_connections').rows[0]!;
    const remote = JSON.parse(String(row.remote)) as { url: string; username: string };
    expect(remote.username).toMatch(FICTITIOUS);
    expect(remote.url).toBe(`https://nuage.exemple.test/remote.php/dav/files/${encodeURIComponent(remote.username)}/suivi.csv`);
    expect(row.file_path).toBe(remote.url);
    expectAbsent(raw, ['sophie.roy@exemple.test', 'sophie.roy%40exemple.test', 'sophie.roy']);
  });

  it('limite écrite : le nom de session Windows d’un `file_path` local reste (le constat est gardé par cet essai)', async () => {
    const row = { id: newId(), label: 'Suivi local', file_path: 'C:\\Users\\hlemoine\\Documents\\suivi.csv', remote: null, config: '{}', created_by: 'Bernard' };
    const out = anonymizerOver(sp.app, [dump('connector_connections', [row])]).deep(row);
    expect(out.file_path).toBe('C:\\Users\\hlemoine\\Documents\\suivi.csv');
    expect(out.label).toMatch(PSEUDONYM);
    expect(out.created_by).toMatch(PSEUDONYM);
  });
});

describe('formes que l’API ne produit pas (tables données à l’aide, session réelle)', () => {
  it('liste de destinataires illisible : relevée entière et remplacée (dans le doute, remplacer)', async () => {
    const row = { id: newId(), account_id: newId(), by_name: 'Bernard', recipients: 'alice@exemple.test; bob@exemple.test', subject: 's', error: null };
    const out = anonymizerOver(sp.app, [dump('connector_mail_sends', [row])]).deep(row);
    expectAbsent(JSON.stringify(out), ['alice@exemple.test', 'bob@exemple.test']);
  });

  it('adresse enregistrée avec un guillemet : la liste JSON rangée en texte reste une liste après remplacement', async () => {
    const stored = JSON.stringify(['a"b@exemple.test', 'c\\d@exemple.test']);
    const row = { id: newId(), account_id: newId(), by_name: 'Bernard', recipients: stored, subject: 's', error: null };
    const out = anonymizerOver(sp.app, [dump('connector_mail_sends', [row])]).deep(row);
    const list = listOf(out.recipients);
    expect(list).toHaveLength(2);
    for (const address of list) expect(address).toMatch(FICTITIOUS);
  });

  it('adresse écrite en accents décomposés dans un texte : découverte et remplacée', async () => {
    const decomposed = 'he\u0301le\u0300ne@maison.exemple.test';
    const a = anonymizerOver(sp.app, []);
    const out = a.text(`Écrire à ${decomposed} demain.`);
    expect(out).toMatch(/^Écrire à personne-\d+@anonyme\.invalid demain\.$/);
    // Même adresse en forme composée : même adresse fictive.
    expect(a.text(`Écrire à ${decomposed.normalize('NFC')} demain.`)).toBe(out);
  });

  it('lien `mailto:` et adresse entre chevrons : seule l’adresse est remplacée, le texte autour reste', async () => {
    const a = anonymizerOver(sp.app, []);
    expect(a.text('[écrire](mailto:paul.roux@exemple.test?subject=Point) ou <paul.roux@exemple.test>.')).toMatch(/^\[écrire\]\(mailto:(personne-\d+@anonyme\.invalid)\?subject=Point\) ou <\1>\.$/);
    // Un texte sans adresse et sans valeur connue est rendu tel quel.
    expect(a.text('Réunion à 14 h @ la maison.')).toBe('Réunion à 14 h @ la maison.');
  });

  it('coût mesuré : une longue transcription qui cite des adresses est lue en un temps borné', async () => {
    const line = 'Bernard explique que le prestataire répondra avant vendredi 12 décembre, pour un montant de 12 500 € ; contact : support@prestataire.exemple.test ou 04 65 71 55 00.\n';
    const long = line.repeat(4000);
    await sp.app.call('people.add', { name: 'Bernard' });
    const a = anonymizerOver(sp.app, []);
    const t0 = performance.now();
    const out = a.text(long);
    const ms = performance.now() - t0;
    console.info(`[sav-anon] transcription de ${long.length} caractères (4000 adresses citées) : ${Math.round(ms)} ms`);
    expect(out).not.toContain('support@prestataire.exemple.test');
    expect(out).not.toContain('Bernard');
    expect(ms).toBeLessThan(20_000);
  });
});
