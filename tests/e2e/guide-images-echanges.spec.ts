/**
 * Images du guide, chapitre 12 : un tableur partagé (colonnes, conflit), un agenda relié, la messagerie, un message de canal, ce qui
 * part vers l'IA et les actions qu'elle propose. Tous les services sont ceux, simulés, des essais ; leurs adresses sont remplacées.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { rmSync } from 'node:fs';
import { connect, createServer, type AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import type { AgendaAnalysis, AgendaConnection } from '../../src/core/contracts/api/connectors-agenda';
import type { ConnectorAnalysis, ConnectorSummary, MailAccount, MailListing } from '../../src/core/contracts/api/connectors';
import type { AssistantConnection, ProviderConfig } from '../../src/core/contracts/api/providers';
import type { Item } from '../../src/core/contracts/entities';
import { formatDateFr } from '../../src/core/domain/dates';
import { excelSerial, writeXlsx, type XlsxCell } from '../fixtures/imports/xlsx-builder';
import { startAgendaCaldav, vevent } from '../helpers/simulated/agenda-caldav';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { startSimulatedChannels } from '../helpers/simulated/channel-server';
import { startSimulatedMail, type SimMessage } from '../helpers/simulated/mail-server';
import { ensureTestVault, launch, sandbox } from './app';
import { nouvelleConnexion } from './helpers/connecteurs';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { cadrer, CAMILLE, creerMesProjets, HUGO, INES, jour, NADIA, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';

const date = (n: number): XlsxCell => ({ date: excelSerial(jour(n)) });
const FUSEAU = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Actions du projet : titre, responsable, échéance, statut. Les cinq premières sont dans le classeur partagé. */
const ACTIONS = [
  ['Valider la maquette', CAMILLE, 4, 'en_cours'],
  ['Préparer les contenus', HUGO, 11, 'en_cours'],
  ['Choisir les photos', INES, -3, 'a_faire'],
  ['Relire les pages d’aide', NADIA, 18, 'a_faire'],
  ['Écrire le cahier des charges', CAMILLE, -16, 'terminee'],
] as const;
const STATUTS = { a_faire: 'À faire', en_cours: 'En cours', terminee: 'Terminée' } as const;
const COLONNES = ['Référence', 'Tâche', 'Responsable', 'Échéance', 'Statut'];

const COMPTE_RENDU = [
  'Maquette : le comité retient la version à deux colonnes.',
  `Contenus : Hugo Bernard demande les textes manquants aux services avant le ${formatDateFr(jour(6))}.`,
  `Photos : Inès Petit loue un studio, à faire avant le ${formatDateFr(jour(12))}.`,
  'Hébergement : le choix de l’offre reste à trancher au prochain comité.',
].join('\n');
const PROPOSITIONS = JSON.stringify({
  points: [
    { point: 'Contenus', propositions: [{ nature: 'action', title: 'Demander les textes manquants', assignee: HUGO, due: jour(6), excerpt: 'Hugo Bernard demande les textes manquants aux services' }] },
    { point: 'Photos', propositions: [{ nature: 'action', title: 'Louer un studio photo', assignee: INES, due: jour(12), excerpt: 'Inès Petit loue un studio' }] },
    { point: 'Maquette', propositions: [{ nature: 'decision', title: 'Retenir la maquette à deux colonnes', assignee: null, due: null, excerpt: 'le comité retient la version à deux colonnes' }] },
    { point: 'Hébergement', propositions: [{ nature: 'question', title: 'Choisir l’offre d’hébergement', assignee: null, due: null, excerpt: 'le choix de l’offre reste à trancher au prochain comité' }] },
  ],
});

const mime = (t: string): string => `=?UTF-8?B?${Buffer.from(t, 'utf8').toString('base64')}?=`;
const message = (uid: number, nom: string, adresse: string, objet: string, recu: string, body: string): SimMessage => ({
  uid,
  headers: `From: ${mime(nom)} <${adresse}@exemple.fr>\r\nSubject: ${mime(objet)}\r\nDate: ${new Date(recu).toUTCString()}\r\nMessage-ID: <m${uid}@exemple.fr>\r\nContent-Type: text/plain; charset=utf-8`,
  body: `${body}\r\n`,
});
const MESSAGES = [
  message(11, HUGO, 'hugo.bernard', 'Textes prêts', `${jour(-3)}T11:37`, 'Peux-tu les relire avant vendredi ?'),
  message(12, 'Studio Lumen', 'contact', 'Maquette', `${jour(-2)}T14:20`, 'Voici la nouvelle version.'),
  message(13, NADIA, 'nadia.leroy', 'Devis reçu', `${jour(-1)}T09:05`, 'Il faut répondre avant la fin du mois.'),
  message(14, INES, 'ines.petit', 'Photos du site', `${jour(-1)}T16:42`, 'Qui peut réserver la salle ?'),
];

/** L'IA simulée n'écoute que sur ce poste : un relais la rend à l'adresse réseau de la machine, « hors du poste » pour l'application. */
async function relaisReseau(port: number): Promise<{ hote: string; fermer: () => void }> {
  const adresse = Object.values(networkInterfaces()).flat().find((i) => i && !i.internal && i.family === 'IPv4')?.address;
  if (!adresse) throw new Error('Aucune adresse réseau sur cette machine : l’envoi vers une IA en ligne ne peut pas être montré.');
  const relais = createServer((entree) => {
    const sortie = connect(port, '127.0.0.1');
    entree.on('error', () => sortie.destroy()).pipe(sortie);
    sortie.on('error', () => entree.destroy()).pipe(entree);
  });
  await new Promise<void>((fait) => relais.listen(0, adresse, fait));
  return { hote: `${adresse}:${(relais.address() as AddressInfo).port}`, fermer: () => void relais.close() };
}

/** Le prochain dialogue « ouvrir un fichier » du système rend ce fichier. */
const repondreFichier = (app: ElectronApplication, chemin: string): Promise<void> =>
  app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, chemin);

/** Amène le bas de la cible au bas de l'écran : ce qui la suit reste hors de la photo. */
const cadrerBas = (cible: Locator): Promise<void> => cible.evaluate((el) => (el as unknown as { scrollIntoView(o: { block: 'end' }): void }).scrollIntoView({ block: 'end' }));

const creer = (page: Page, projectId: string, typeKey: string, title: string, fields: Record<string, unknown>) => appelPont<Item>(page, 'items.create', { projectId, typeKey, title, fields });

test('images du guide : tableur partagé, agenda, messagerie, canal, envoi à l’IA et propositions', async () => {
  test.setTimeout(150_000);
  const ia = await startSimulatedAssistantServer({ models: ['mistral-small'], reply: () => PROPOSITIONS });
  const relais = await relaisReseau(Number(new URL(ia.url).port));
  const [dav, courrier, canaux] = [await startAgendaCaldav(), await startSimulatedMail(), await startSimulatedChannels()];
  courrier.inbox.push(...MESSAGES);
  const s = sandbox();
  const classeur = join(s.root, 'Suivi du site.xlsx');
  const { app, page } = await launch(s);
  try {
    await creerMesProjets(page);
    await ensureTestVault(page);
    const pont = <T = { id: string; rev: number }>(methode: string, params: unknown): Promise<T> => appelPont<T>(page, methode, params);
    for (const name of [NADIA, HUGO, INES]) await pont('people.add', { name });
    const site = (await pont('projects.create', { name: 'Refonte du site', methodKey: 'builtin.simple', fields: { chef_projet: CAMILLE } })).id;
    const actions: Item[] = [];
    for (const [titre, responsable, fin, statut] of ACTIONS) {
      const a = await creer(page, site, 'action', titre, { responsable, echeance: jour(fin) });
      actions.push(statut === 'a_faire' ? a : await pont<Item>('items.transition', { id: a.id, rev: a.rev, to: statut }));
    }
    const lignes = (refs: boolean): XlsxCell[][] => ACTIONS.map(([titre, responsable, fin, statut], i) => [refs ? actions[i]!.ref : '', titre, responsable, date(fin), STATUTS[statut]]);
    const ecrire = (rows: XlsxCell[][]) => {
      rmSync(classeur, { force: true });
      writeXlsx(classeur, [{ name: 'Suivi', rows: [COLONNES, ...rows] }]);
    };
    ecrire(lignes(false));

    // Deux IA, accordées chacune à un seul assistant : l'une en ligne pour les questions, l'autre sur ce poste pour les comptes rendus.
    const enLigne = await pont<ProviderConfig>('providers.create', { providerId: 'generic', label: 'Mon service IA', baseUrl: `http://${relais.hote}${new URL(ia.base.openai).pathname}`, model: 'mistral-small', options: { allowInsecure: true } });
    const activer = async (id: string, assistants: string[]) => {
      const { config } = await pont<AssistantConnection>('providers.chooseModel', { id, model: 'mistral-small' });
      await pont('providers.enable', { id, rev: config.rev, consent: true, assistants });
    };
    await activer(enLigne.id, ['project']);
    const donnees = ['project.people'];
    await pont('assistantSettings.setDataClasses', { classes: donnees });
    await pont('assistantSettings.acceptDataClasses', { configId: enLigne.id, classes: donnees, consent: true });
    const locale = await pont<ProviderConfig>('providers.create', { providerId: 'ollama', label: 'Ollama', baseUrl: ia.base.openai, model: 'mistral-small' });
    await activer(locale.id, ['meeting-actions']);
    await page.reload(); // l'écran relu ne propose plus la clé de secours

    // 1. La connexion à un classeur partagé : les colonnes, et qui a raison pour chacune.
    await rubrique(page, 'Connecteurs');
    await nouvelleConnexion(page);
    await page.getByLabel('Nom de la connexion').fill('Suivi partagé');
    await repondreFichier(app, classeur);
    await page.getByRole('button', { name: 'Fichier existant…' }).click();
    await expect(page.getByText(`Colonnes lues dans le fichier : ${COLONNES.join(', ')} (5 lignes)`)).toBeVisible();
    await expect(page.getByLabel('Colonne de « Titre »')).toHaveValue('Tâche');
    for (const champ of ['Description', 'Début', 'Priorité']) await page.getByLabel(`Synchroniser « ${champ} »`).uncheck();
    for (const champ of ['Échéance', 'Statut']) await page.getByLabel(`Maître de « ${champ} »`).selectOption('file');
    await cadrer(page.getByText('Feuille synchronisée'));
    await reposer(page);
    await photoGuide(page, 'img-echange-colonnes');

    // 2. Après un premier échange, le classeur et le projet ont changé chacun de leur côté.
    await page.getByRole('button', { name: 'Créer la connexion' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion « Suivi partagé »' })).toBeVisible();
    const tableur = (await pont<ConnectorSummary[]>('connectors.list', {}))[0]!;
    const { fingerprint } = await pont<ConnectorAnalysis>('connectors.analyse', { id: tableur.id });
    await pont('connectors.apply', { id: tableur.id, fingerprint });
    const change = lignes(true);
    change[0]![3] = date(9);
    ecrire([...change, ['', 'Réserver la salle', '', '', '']]);
    const modifier = async (i: number, fields: Item['fields']) => {
      const a = await pont<Item>('items.get', { id: actions[i]!.id });
      await pont('items.update', { id: a.id, rev: a.rev, fields });
    };
    await modifier(0, { echeance: jour(6) });
    await modifier(1, { responsable: INES });
    await page.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    await expect(page.locator('tr[data-status="conflict"]')).toContainText('Valider la maquette');
    await expect(page.getByLabel('Décision pour « Réserver la salle »')).toHaveValue('create');
    await cadrerBas(page.getByRole('region', { name: 'Analyse de la synchronisation' }));
    await reposer(page);
    await photoGuide(page, 'img-echange-conflit', { chemins: [[classeur, 'D:\\Partage\\Suivi du site.xlsx']] });

    // 3. Un agenda relié : ce qui a changé depuis le premier échange, des deux côtés.
    const comite = (await pont<{ meeting: Item }>('meetings.schedule', { projectId: site, title: 'Comité de suivi', date: jour(7), hours: { start: '10:00', end: '11:00', timeZone: FUSEAU } })).meeting;
    const agenda = await pont<AgendaConnection>('connectors.agendaCreate', {
      projectId: site,
      label: 'Agenda de l’équipe',
      provider: 'caldav',
      server: { url: dav.url, auth: 'basic', username: dav.username },
      secret: dav.password,
      calendarId: dav.calendar,
      include: { actions: true, meetings: true, milestones: true },
      proposeNew: true,
      backDays: 7,
      aheadDays: 90,
    });
    const envoi = await pont<AgendaAnalysis>('connectors.agendaAnalyse', { id: agenda.id });
    await pont('connectors.agendaApply', { id: agenda.id, fingerprint: envoi.fingerprint, choices: {}, consent: true });
    const reunion = [...dav.resources].find(([, r]) => r.text.includes('Comité de suivi'))![0];
    dav.put(reunion, dav.eventOf(reunion).replaceAll('T100000', 'T140000').replaceAll('T110000', 'T150000'));
    await pont('meetings.setAccess', { meetingId: comite.id, hours: { start: '11:00', end: '12:00', timeZone: FUSEAU } });
    await modifier(3, { echeance: jour(25) });
    const quand = (heure: string) => `;TZID=${FUSEAU}:${jour(13).replaceAll('-', '')}T${heure}`;
    dav.put('atelier.ics', vevent({ uid: 'atelier', summary: 'Atelier avec les rédacteurs', start: quand('140000'), end: quand('160000') }));
    const relie = page.locator('[data-agenda="Agenda de l’équipe"]');
    await relie.getByRole('button', { name: 'Comparer l’agenda « Agenda de l’équipe »' }).click();
    const revue = relie.locator('[data-agenda-review]');
    await revue.locator('[data-agenda-row="Atelier avec les rédacteurs"]').getByRole('checkbox').check();
    await expect(revue.locator('[data-agenda-group="attention"]')).toContainText('changé des deux côtés');
    await revue.getByLabel('Prendre l’agenda').check();
    await revue.getByLabel('J’ai lu ces changements et je les accepte.').check();
    await expect(revue.getByRole('button', { name: 'Appliquer' })).toBeEnabled();
    await cadrer(revue.locator('[data-agenda-summary]'));
    await reposer(page);
    await photoGuide(page, 'img-agenda');

    // 4. La messagerie du projet, reliée : les derniers messages, dont un déjà proposé comme action.
    const imap = { host: '127.0.0.1', port: courrier.imapPort, security: 'none', username: courrier.user, mailbox: 'INBOX' };
    const boite = await pont<MailAccount>('connectors.mailCreate', { projectId: site, label: 'Boîte du projet', imap });
    await pont('connectors.mailSetSecret', { id: boite.id, secret: courrier.password });
    const { messages } = await pont<MailListing>('connectors.mailMessages', { id: boite.id });
    await pont('connectors.mailPropose', { id: boite.id, key: messages.find((m) => m.subject === 'Devis reçu')!.key, targetTypeKey: 'action' });
    const carte = page.locator('[data-mail-account="Boîte du projet"]');
    await carte.getByRole('button', { name: 'Lire les derniers messages' }).click();
    await expect(carte.locator('[data-mail-message="Devis reçu"]')).toContainText('Déjà proposé');
    await cadrer(page.getByText('Un message reçu devient une proposition à valider'));
    await reposer(page);
    await photoGuide(page, 'img-messagerie', { chemins: [[`127.0.0.1:${courrier.imapPort} (none)`, 'imap.exemple.fr:993 (tls)']] });

    // 5. Un point d'avancement relu avant de partir dans un canal.
    for (const [titre, n] of [['Première version en ligne', 21], ['Ouverture du nouveau site', 40]] as const) await creer(page, site, 'mise_en_production', titre, { debut: jour(n) });
    const acces = await creer(page, site, 'action', 'Recevoir les accès au serveur', { responsable: HUGO, echeance: jour(5) });
    await pont('items.transition', { id: acces.id, rev: acces.rev, to: 'bloquee' });
    await pont('connectors.channelCreate', { projectId: site, label: 'Équipe du site', tool: 'slack', address: canaux.address('slack') });
    await partie(page, 'Ma journée');
    await ouvrirProjet(page, 'Refonte du site');
    await ongletProjet(page, 'Communications', { exact: true });
    await page.getByRole('button', { name: 'Envoyer dans un canal…' }).click();
    const canal = page.getByRole('dialog', { name: 'Envoyer dans un canal' });
    await canal.getByRole('button', { name: 'Voir le message' }).click();
    await expect(canal.locator('[data-channel-readable]')).toContainText('Ouverture du nouveau site');
    await canal.getByLabel(/J’accepte/).check();
    await reposer(page);
    await photoGuide(page, 'img-canal', { chemins: [[`127.0.0.1:${canaux.port}`, 'hooks.slack.com'], ['127.0.0.1', 'hooks.slack.com']] });
    await canal.getByRole('button', { name: 'Fermer' }).first().click();
    const poste = [new URL(ia.url).host, 'localhost:11434'] as const;

    // 6. Une question à une IA en ligne : le texte exact qui part, les noms remplacés par des étiquettes.
    await ongletProjet(page, 'Assistant IA', { exact: true });
    const assistant = page.locator('[data-project-assistant]');
    await assistant.getByLabel('Votre question').fill('Que doit finir Hugo Bernard cette semaine ?');
    await assistant.getByRole('button', { name: 'Envoyer', exact: true }).click();
    const apercu = assistant.locator('[data-pending-preview]');
    await expect(apercu.locator('[data-anonymized-preview="masque"]')).toContainText('Personne 1');
    await cadrer(apercu.locator('[data-sent-text] mark').filter({ hasText: /^Personnes$/ }).last()); // la fin du texte : les données du projet, puis la question
    await cadrer(apercu.locator('[data-anonymized-preview]'));
    await reposer(page);
    await photoGuide(page, 'img-ia-envoi', { chemins: [[`http://${relais.hote}`, 'https://ia.exemple.fr'], [relais.hote, 'ia.exemple.fr'], poste] });

    // 7. Les actions tirées d'un compte rendu par une IA de ce poste, à valider.
    for (const title of ['Maquette', 'Contenus', 'Photos', 'Hébergement']) await pont('meetings.addAgendaPoint', { meetingId: comite.id, title });
    await pont('meetings.updateNotes', { meetingId: comite.id, generalNotes: COMPTE_RENDU });
    await page.getByLabel('Réunion source (facultatif)').selectOption({ label: `${comite.ref} — Comité de suivi` });
    await expect(page.getByLabel('Compte rendu (texte envoyé)')).toHaveValue(COMPTE_RENDU);
    await page.getByRole('button', { name: 'Voir les données envoyées' }).click();
    await page.getByLabel('Données envoyées').getByRole('button', { name: 'Envoyer à Ollama' }).click();
    await expect(page.locator('[data-proposal]')).toHaveCount(4);
    await cadrer(page.getByRole('heading', { name: /^Propositions des assistants à valider/ }));
    await reposer(page);
    await photoGuide(page, 'img-ia-propositions', { chemins: [poste] });
  } finally {
    await app.close().catch(() => undefined);
    relais.fermer();
    await Promise.all([ia.close(), dav.close(), courrier.close(), canaux.close()]);
  }
});
