/**
 * Aide de `mise-a-jour-version.spec.ts` : poser une version (installateur sous Windows, sources construites ailleurs), peupler un Espace de
 * travail comme le ferait une personne de la version principale, le relever en entier, et comparer deux relevés champ par champ.
 * Tout passe par le pont de l'application ouverte : le même code lit les deux versions.
 */
import type { Page } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import type { AuditIntegrity } from '../../../src/core/contracts/api/backup';
import { pilotageSimpleMethod } from '../../fixtures/example-methods';
import { completer } from './mise-a-jour-complements';
import { appelPont } from './pont';

export const empreinte = (octets: Buffer | string): string => createHash('sha256').update(octets).digest('hex');
export const empreinteFichier = (chemin: string): string => empreinte(readFileSync(chemin));

/** Vrai quand l'essai pose de vrais installateurs. */
export const INSTALLEE = !!process.env.PROJECT_OS_E2E_EXECUTABLE;

/**
 * Pose une version et rend son programme principal (sources) ou rien (application installée : le même exécutable pour les deux versions).
 * `chemin` : installateur `.exe`, lancé en silence avec le vrai profil du compte, ou dossier de sources construites.
 */
export async function poser(chemin: string): Promise<string | undefined> {
  if (!INSTALLEE) {
    const principal = join(chemin, 'dist/main/main.js');
    if (!existsSync(principal)) throw new Error(`Version non construite : ${principal} (node scripts/build.mjs).`);
    return principal;
  }
  await lancerInstallateur(chemin, 8 * 60_000, () => quiTientLesFichiers(dirname(process.env.PROJECT_OS_E2E_EXECUTABLE!)));
  return undefined;
}

/**
 * Lance un installateur en silence et attend sa fin. Même en silence, il peut montrer une fenêtre et attendre un clic s'il n'arrive pas à
 * retirer la version en place : au bout du délai, `constat` est relevé AVANT de l'arrêter, tant que cette fenêtre est encore là.
 */
export function lancerInstallateur(chemin: string, delai: number, constat: () => string): Promise<void> {
  return new Promise((fait, refus) => {
    const installateur = spawn(chemin, ['/S'], { stdio: 'ignore', windowsHide: true });
    const minuterie = setTimeout(() => {
      installateur.removeAllListeners('exit');
      refus(new Error(`Installateur ${chemin} : pas fini en ${delai / 1000} s, arrêté.\n${constat()}`));
      installateur.kill();
    }, delai);
    installateur.once('error', (e) => {
      clearTimeout(minuterie);
      refus(e);
    });
    installateur.once('exit', (code, signal) => {
      clearTimeout(minuterie);
      if (code === 0) fait();
      else refus(new Error(`Installateur ${chemin} : ${code === null ? `arrêté par ${String(signal)}` : `code ${code}`}.\n${constat()}`));
    });
  });
}

/** Programmes lancés depuis le dossier d'installation et fenêtres ouvertes (Windows) : dit ce qui a bloqué l'installateur. */
export const CONSTAT_PROCESSUS =
  "Get-Process | Where-Object { $_.MainWindowTitle -or ($_.Path -and $_.Path.StartsWith($env:POS_DOSSIER, 'OrdinalIgnoreCase')) } | ForEach-Object { \"$($_.Id) $($_.ProcessName) | fenêtre : $($_.MainWindowTitle) | $($_.Path)\" }";
function quiTientLesFichiers(dossier: string): string {
  const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', CONSTAT_PROCESSUS], { encoding: 'utf8', timeout: 60_000, windowsHide: true, env: { ...process.env, POS_DOSSIER: dossier } });
  return `Programmes de ${dossier} et fenêtres ouvertes :\n${r.stdout?.trim() || r.stderr?.trim() || r.error?.message || 'aucun'}`;
}

/** Empreinte du code posé (`app.asar` de l'application installée, `main.js` des sources) : prouve quelle version va être lancée. */
export const codePose = (principal: string | undefined): string =>
  empreinteFichier(principal ?? join(process.env.PROJECT_OS_E2E_EXECUTABLE!, '..', 'resources', 'app.asar'));

/** Verrou d'un Espace de travail ouvert : un fichier par ouverture, retiré à la fermeture. */
export const VERROU = '.project-os.lock';

/** Empreinte de chaque fichier d'un dossier, par chemin relatif ; le verrou d'ouverture, qui va et vient, n'en est pas. */
export function empreintesDuDossier(dossier: string): Record<string, string> {
  const fichiers = readdirSync(dossier, { recursive: true }).map((f) => join(dossier, String(f))).filter((f) => statSync(f).isFile());
  return Object.fromEntries(fichiers.map((f) => [relative(dossier, f).replaceAll('\\', '/'), empreinteFichier(f)] as const).filter(([f]) => !f.startsWith(VERROU)).sort());
}

/* ------------------------------------------------------------------------------------------------ Peuplement */

export interface Reperes {
  portail: string;
  demenagement: string;
  tache: string;
  document: string;
  /** Empreintes des fichiers donnés par la personne : la pièce jointe, puis les deux versions du document. */
  piece: string;
  versions: string[];
}
type Fiche = { id: string; rev: number };

/** Contenus reconnaissables, avec des accents et des octets quelconques. */
const contenu = (titre: string): Buffer => Buffer.concat([Buffer.from(`${titre}\nÉté, façade, œuvre.\n`, 'utf8'), Buffer.from(Array.from({ length: 512 }, (_, i) => (i * 37) % 251))]);

export async function peupler(page: Page, fichiers: string): Promise<Reperes> {
  const api = <T = Fiche>(methode: string, params?: unknown) => appelPont<T>(page, methode, params);
  mkdirSync(fichiers, { recursive: true });
  const fichier = (nom: string, octets: Buffer) => {
    writeFileSync(join(fichiers, nom), octets);
    return join(fichiers, nom);
  };
  const plan = contenu('Plan des salles');
  const [v1, v2] = [Buffer.from('Note de cadrage\n\nObjectif : ouvrir dix démarches en ligne.\n'), Buffer.from('Note de cadrage\n\nObjectif : ouvrir douze démarches en ligne.\n')];

  for (const nom of ['Camille Martin', 'Léa Dubois', 'Hugo Bernard']) await api('people.add', { name: nom });

  // Méthode simple : tâches, tableau, budget, décision, réunion.
  const { id: portail } = await api('projects.create', {
    name: 'Refonte du portail', code: 'PORTAIL', description: 'Démarches en ligne.', methodKey: 'builtin.simple',
    fields: { objectifs: 'Ouvrir dix démarches.', chef_projet: 'Léa Dubois', date_debut: '2026-09-01', date_fin: '2027-03-31', enveloppe_budgetaire: 85_000 },
  });
  const creer = (projectId: string, typeKey: string, title: string, fields: Record<string, unknown> = {}) => api('items.create', { projectId, typeKey, title, fields });
  const passer = async (fiche: Fiche, ...etats: string[]) => {
    for (const to of etats) fiche = await api('items.transition', { id: fiche.id, rev: fiche.rev, to });
    return fiche;
  };
  const cahier = await creer(portail, 'action', 'Écrire le cahier des charges', { responsable: 'Léa Dubois', priorite: 'haute', debut: '2026-09-01', echeance: '2026-09-18', description: 'Avec les services.' });
  const hebergeur = await creer(portail, 'action', 'Choisir l’hébergeur', { responsable: 'Hugo Bernard', priorite: 'normale', debut: '2026-09-21', echeance: '2026-10-09' });
  const former = await creer(portail, 'action', 'Former les agents', { responsable: 'Camille Martin', priorite: 'basse', echeance: '2027-01-29' });
  await passer(cahier, 'en_cours', 'terminee');
  await passer(hebergeur, 'en_cours');
  await api('items.setProgress', { id: hebergeur.id, percentComplete: 40, actualStart: '2026-09-22', actualEnd: null });
  await api('links.create', { projectId: portail, fromId: hebergeur.id, toId: cahier.id, kind: 'depends_on', dependencyType: 'fs', lagDays: 2 });
  await api('comment.add', { itemId: hebergeur.id, text: 'Trois offres reçues, réponse attendue vendredi.' });
  await api('cardfile.add', { itemId: hebergeur.id, sourcePath: fichier('plan des salles — été.bin', plan) });
  const cases = await api<{ lists: { id: string }[]; entries: { id: string }[] }>('checklist.add', { itemId: hebergeur.id, text: 'Demander trois devis' });
  await api('checklist.add', { itemId: hebergeur.id, text: 'Vérifier la sauvegarde', listId: cases.lists[0]!.id });
  await api('checklist.toggle', { id: cases.entries[0]!.id, done: true });
  const { labels } = await api<{ labels: { id: string }[] }>('label.create', { projectId: portail, name: 'Urgent', color: 'rouge' });
  await api('label.attach', { itemId: hebergeur.id, labelId: labels[0]!.id });

  // Tableau : une colonne ajoutée, une limite, et une carte déplacée hors de son statut.
  await api('board.setStatusChoice', { projectId: portail, followsStatus: false });
  const tableau = await api<{ columns: { id: string; label: string }[] }>('board.createColumn', { projectId: portail, viewKey: 'kanban', label: 'À relire', rank: 'm' });
  const relire = tableau.columns.find((c) => c.label === 'À relire')!.id;
  await api('board.placeCard', { itemId: former.id, viewKey: 'kanban', columnId: relire });
  await api('board.setLimit', { projectId: portail, viewKey: 'kanban', columnKey: relire, limit: 4 });
  await api('rule.create', { projectId: portail, viewKey: 'kanban', name: 'Relu', spec: { when: { kind: 'arrives', column: relire }, only: [], then: [{ kind: 'comment', text: 'À relire cette semaine' }] }, enabled: true });

  const { item } = await api<{ item: Fiche }>('documents.importFile', { projectId: portail, typeKey: 'document', title: 'Note de cadrage', sourcePath: fichier('note de cadrage.txt', v1) });
  await api('documents.importVersion', { documentId: item.id, sourcePath: fichier('note de cadrage, relue.txt', v2), note: 'Relue par les services' });

  const risque = await creer(portail, 'risque', 'Retard du prestataire', { probabilite: 'probable', impact: 'fort', strategie: 'reduire', plan_traitement: 'Point chaque semaine.', proprietaire: 'Hugo Bernard', echeance_traitement: '2026-11-30' });
  await passer(risque, 'en_traitement');
  await creer(portail, 'ligne_budgetaire', 'Hébergement, première année', { categorie: 'prestation', montant_prevu: 12_000, montant_engage: 9_500.5, montant_realise: 3_000, fournisseur: 'Société Exemple', date_commande: '2026-10-12' });
  const decision = await creer(portail, 'decision', 'Retenir un hébergeur français', { decideur: 'Léa Dubois', date_decision: '2026-10-09' });
  await passer(decision, 'prise');
  const { meeting } = await api<{ meeting: { id: string } }>('meetings.schedule', { projectId: portail, title: 'Comité de lancement', date: '2026-09-30', fields: { lieu: 'Salle bleue' }, hours: { start: '09:30', end: '11:00', timeZone: 'Europe/Paris' } });
  await api('meetings.addParticipant', { meetingId: meeting.id, name: 'Léa Dubois', role: 'Cheffe de projet', attendance: 'present' });
  await api('meetings.addParticipant', { meetingId: meeting.id, name: 'Hugo Bernard', attendance: 'excused' });
  const point = await api('meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Budget de la première année' });
  await api('meetings.updateAgendaPoint', { id: point.id, notes: 'Enveloppe confirmée.' });
  await api('meetings.addAgendaPoint', { meetingId: meeting.id, itemId: decision.id });
  await api('meetings.updateNotes', { meetingId: meeting.id, generalNotes: 'Le comité confirme le lancement.' });
  await api('meetings.generateMinutes', { meetingId: meeting.id });
  await api('meetings.publishMinutes', { meetingId: meeting.id });
  await api('baselines.capture', { projectId: portail, label: 'Référence de septembre' });
  await api('report.create', { projectId: portail, reportDate: '2026-10-30', weather: 'watch', weatherNote: 'Réponse de l’hébergeur attendue.', pieces: [item.id] });
  const erreur = await creer(portail, 'action', 'Créée par erreur');
  await api('items.delete', { id: erreur.id, rev: erreur.rev });

  // Méthode par phases : un livrable validé, une étape passée, une demande de changement.
  const { id: demenagement } = await api('projects.create', {
    name: 'Déménagement des archives', code: 'ARCHIVES', methodKey: 'builtin.phases',
    fields: { objectifs: 'Libérer deux salles.', chef_projet: 'Hugo Bernard', date_debut: '2026-06-01', date_fin: '2027-06-30', enveloppe_budgetaire: 40_000, perimetre: 'Deux salles.' },
  });
  const livrable = await creer(demenagement, 'livrable', 'Inventaire des boîtes', { responsable: 'Camille Martin', echeance: '2026-07-15' });
  await passer(livrable, 'en_redaction', 'a_valider', 'valide');
  const trier = await creer(demenagement, 'action', 'Trier les dossiers', { responsable: 'Hugo Bernard', priorite: 'haute', debut: '2026-07-01', echeance: '2026-07-31' });
  await api('links.create', { projectId: demenagement, fromId: livrable.id, toId: trier.id, kind: 'produced_by' });
  await creer(demenagement, 'changement', 'Ajouter une troisième salle', { demandeur: 'Léa Dubois', justification: 'Place insuffisante.', impact_delai: 10, impact_cout: 2_500 });
  const phases = await api<{ current: string; canApprove: boolean }>('phases.overview', { projectId: demenagement });
  const { project } = await api<{ project: Fiche }>('projects.get', { id: demenagement });
  await api('phases.decide', { projectId: demenagement, rev: project.rev, phaseKey: phases.current, kind: phases.canApprove ? 'approved' : 'derogation', comment: 'Accepté en comité.' });

  // Portefeuille : un programme, un critère noté, une demande acceptée, un arbitrage.
  const programme = await api('portfolio.saveProgram', { name: 'Services en ligne', description: 'Démarches et portail.' });
  await api('portfolio.classifyProject', { projectId: portail, programId: programme.id, direction: 'Direction des services' });
  const critere = await api('portfolio.saveCriterion', { name: 'Utilité pour les habitants', weight: 3, direction: 'higher_better', position: 0 });
  await api('portfolio.setScore', { projectId: portail, criterionId: critere.id, score: 4 });
  const demande = await api('portfolio.createRequest', { title: 'Prendre rendez-vous en ligne', requester: 'Camille Martin', direction: 'Direction des services', need: 'Moins d’attente au guichet.', desiredDate: '2027-03-01', urgency: 'high', programId: programme.id });
  const notee = await api('portfolio.setRequestScore', { id: demande.id, criterionId: critere.id, score: 5 });
  await api('portfolio.decideRequest', { id: demande.id, rev: notee.rev, outcome: 'accepted', note: 'Utile dès le printemps.' });
  await api('portfolio.recordArbitration', { title: 'Priorité au portail', decidedOn: '2026-10-20', decision: 'Le portail passe avant les archives.', rationale: 'Échéance de mars.', projects: [{ projectId: portail, note: 'Prioritaire' }] });

  // Autour du projet : relecture avec visa, sondage nominatif, sondage anonyme ouvert, communication, analyse, propositions, note privée.
  const { versions } = await api<{ versions: { id: string; version: number }[] }>('documents.get', { documentId: item.id });
  const derniere = versions.reduce((a, b) => (b.version > a.version ? b : a));
  const { circuits } = await api<{ circuits: { reviewers: { id: string }[] }[] }>('docReview.open', { documentId: item.id, versionId: derniere.id, version: derniere.version, reviewers: [{ accountId: null, name: 'Camille Martin' }, { accountId: null, name: 'Hugo Bernard' }], dueOn: '2026-11-20' });
  await api('docReview.inscribeVisa', { reviewerId: circuits[0]!.reviewers[0]!.id, verdict: 'favorable_with_reserves', reason: 'Préciser le calendrier.', source: 'Courriel du 12 novembre' });
  const question = { field: { key: 'note', label: 'La réunion a-t-elle été utile ?', type: 'number', min: 1, max: 5, required: true }, display: 'scale' };
  const nominatif = await api('survey.create', { projectId: portail, mode: 'named', meetingId: meeting.id, questionnaire: { title: 'Après le comité', intro: '', info: '', questions: [question] } });
  await api('survey.open', { id: nominatif.id, rev: nominatif.rev });
  await api('survey.answer', { surveyId: nominatif.id, respondentName: 'Léa Dubois', answers: { note: 4 } });
  const anonyme = await api('survey.create', { projectId: portail, mode: 'anonymous', questionnaire: { title: 'Avis des agents', intro: '', info: '', questions: [question] } });
  await api('survey.open', { id: anonyme.id, rev: anonyme.rev });
  await api('survey.castBallot', { id: anonyme.id, answers: { note: 3 } });
  await api('communications.create', { projectId: portail, title: 'Annonce aux agents', subject: 'Le portail change', body: 'Bonjour,\n\nLe nouveau portail ouvre en mars.' });
  await api('analysis.create', { projectId: portail, kind: 'swot', title: 'Forces et faiblesses', data: { strengths: ['Équipe expérimentée'], weaknesses: ['Peu de temps'], opportunities: [], threats: ['Retard du prestataire'] } });
  await api('proposals.create', { projectId: portail, sourceKind: 'import', targetTypeKey: 'action', payload: { title: 'Prévenir l’accueil' } });
  const proposee = await api('proposals.create', { projectId: portail, sourceKind: 'import', targetTypeKey: 'action', payload: { title: 'Réserver la salle' } });
  await api('proposals.accept', { id: proposee.id });
  await api('meetings.savePrivateNotes', { meetingId: meeting.id, agendaId: null, text: 'Rappeler Hugo avant le prochain comité.' });
  // Adresse fictive, sans mot de passe : rien n'est relevé ni envoyé.
  await api('connectors.mailCreate', { projectId: portail, label: 'Boîte du projet', imap: { host: 'imap.exemple.invalid', port: 993, security: 'tls', username: 'portail', mailbox: 'INBOX' } });

  // Méthode importée, avec une charge : temps saisis et visés, affectation, capacité ; une autre écriture d'un nom ; un jour fermé.
  await api('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const { id: suivi } = await api('projects.create', { name: 'Suivi des temps', code: 'TEMPS', methodKey: 'exemple.simple_pilotage' });
  const migration = await creer(suivi, 'action', 'Migration', { charge: 10 });
  const { people } = await api<{ people: { id: string; name: string }[] }>('people.merge', { keep: 'Léa Dubois', absorb: 'L. Dubois', confirmed: true });
  const lea = people.find((x) => x.name === 'Léa Dubois')!.id;
  await api('timesheets.setFor', { projectId: suivi, personId: lea, entries: [{ itemId: migration.id, day: '2026-10-05', quantity: 1, note: 'Préparation' }, { itemId: migration.id, day: '2026-10-06', quantity: 0.5 }] });
  await api('timesheets.setRemaining', { projectId: suivi, itemId: migration.id, remaining: 7 });
  await api('timesheets.setReviewSettings', { projectId: suivi, mode: 'visa', period: 'month' });
  await api('timesheets.approve', { projectId: suivi, personId: lea, start: '2026-10-01', end: '2026-10-31' });
  await api('resources.assign', { projectId: suivi, itemId: migration.id, parts: [{ personId: lea, percent: 60 }] });
  await api('resources.setCapacity', { personId: lea, unit: 'jours', period: 'week', capacity: 4 });
  await api('resources.setRate', { personId: lea, amount: 350, currency: 'EUR', unit: 'jours' });
  await api('mailsend.setProjectPhrase', { projectId: portail, body: 'Bonjour, voici le compte rendu.', rev: 0 });
  await api('workcal.setTeam', { rhythm: null, closed: [{ from: '2026-12-28', to: '2026-12-31', part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] });

  const methodes = await api<{ key: string; version: string; name: string }[]>('methods.list', {});
  // La 0.9.1 n'a pas encore ces rubriques. Une version qui les a et resterait vide fait échouer l'essai (`COMPLETEES`).
  const connues = await api('flow.list', { projectId: portail }).then(() => true, () => false);
  if (connues) await completer(api, fichiers, { portail, suivi, tache: hebergeur.id, former: former.id, colonne: relire, reunion: meeting.id, document: item.id, demande: demande.id, programme: programme.id, lea, methodes });

  // Réglages de la personne : favori, rappel du matin, thème.
  await api('ui.setPreferences', { scope: 'projects', data: { format: 'project-os/ui-projects', version: 1, favorites: [demenagement], recent: [] } });
  await api('shell.setReminderSettings', { enabled: true, frequency: 'daily', hour: 7 });
  return { portail, demenagement, tache: hebergeur.id, document: item.id, piece: empreinte(plan), versions: [empreinte(v1), empreinte(v2)] };
}

/* ------------------------------------------------------------------------------------------------ Relevé */

export type Releve = Record<string, unknown>;
/** Jour fixe des lectures qui en demandent un. */
const JOUR = '2026-10-15';

/**
 * Ce qui change d'une lecture à l'autre sans que rien n'ait changé : la date de la lecture, celle de la dernière visite de la personne, et l'emplacement de l'Espace de travail (une
 * sauvegarde restaurée est ailleurs).
 */
function neutre(x: unknown, dossier: string): unknown {
  if (typeof x === 'string') return x.replaceAll(dossier, '<Espace>');
  if (Array.isArray(x)) return x.map((v) => neutre(v, dossier));
  if (!objet(x)) return x;
  return Object.fromEntries(Object.entries(x).filter(([k]) => !['asOf', 'today', 'last_seen_at'].includes(k)).map(([k, v]) => [k, neutre(v, dossier)]));
}

/** Trace d'un export de données : chaque relevé en laisse une au Journal, elle n'est donc pas comparée. */
const duReleve = (e: unknown): boolean => objet(e) && e.action === 'data.exported';

/**
 * Export complet des données (Paramètres), rangé par section : tables ligne à ligne comprises, c'est ce que la base contient vraiment, même
 * là où aucune liste ne le montre. Le Journal est relevé à part ; les données propres au poste n'y sont pas (`STATION_ONLY_TABLES`).
 */
async function exporter(page: Page): Promise<Record<string, unknown>> {
  const dossier = mkdtempSync(join(tmpdir(), 'releve-'));
  try {
    const destination = join(dossier, 'releve.json');
    await appelPont(page, 'backup.exportData', { destination, plain: true });
    const lu = JSON.parse(readFileSync(destination, 'utf8')) as Record<string, unknown> & { tables: { name: string; rows: unknown[] }[]; methods: { key: string; version: string }[]; files: { path: string }[] };
    const sections = Object.fromEntries(['projects', 'items', 'links', 'proposals'].map((s) => [s, lu[s]]));
    // Un contenu du magasin posé par une restauration garde un temps son ancien nom (docs/formats/MAGASIN.md) : il est comparé en l'ouvrant.
    const fichiers = lu.files.filter((f) => !f.path.startsWith('files/.contents/'));
    return { ...sections, fichiers: Object.fromEntries(fichiers.map((f) => [f.path, f])), methods: Object.fromEntries(lu.methods.map((m) => [`${m.key} ${m.version}`, m])), tables: Object.fromEntries(lu.tables.map((t) => [t.name, t.rows])) };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Lignes de chaque table relevée : dit ce que l'essai compare vraiment, et ce qu'il compare à vide. */
export const lignesParTable = (releve: Releve): Record<string, number> =>
  Object.fromEntries(Object.entries((releve['export'] as { tables: Record<string, unknown[]> }).tables).map(([nom, lignes]) => [nom, lignes.length]));

/** Relève l'Espace de travail ouvert : listes du pont, fichiers ouverts, Journal et son scellement, puis export complet des données. */
export async function relever(page: Page): Promise<Releve> {
  const releve: Releve = {};
  const lire = async <T>(nom: string, methode: string, params?: unknown): Promise<T> => {
    releve[nom] = await appelPont<T>(page, methode, params);
    return releve[nom] as T;
  };
  // Le Journal d'abord : les autres lectures n'y écrivent rien, et une différence s'y verrait au relevé suivant.
  releve['journal'] = (await appelPont<unknown[]>(page, 'history.list', { limit: 1000 })).filter((e) => !duReleve(e));
  // Contrôle fait par le logiciel : numéros sans lacune, protections en place, aucune ligne réécrite ou hors de la chaîne d'empreintes.
  const { ok, missing, protections, chain } = await appelPont<AuditIntegrity>(page, 'backup.auditIntegrity');
  releve['scellement'] = { ok, missing, protections, altered: chain?.altered, unchained: chain?.unchained, purged: chain?.purged };
  const espace = await lire<{ directory: string; modules: string[] }>('espace', 'workspace.current');
  // Les parties du logiciel, par leur nom : une partie ajoutée n'est pas un écart, une partie perdue en est un.
  releve['espace'] = { ...espace, modules: Object.fromEntries(espace.modules.map((m) => [m, 'présent'])) };
  await lire('personne', 'profile.get');
  await lire('personnes', 'people.list');
  await lire('jours de travail', 'workcal.get');
  await lire('capacités', 'resources.capacities');
  await lire('préférences', 'ui.getPreferences');
  await lire('rappels', 'shell.getReminderSettings');
  await lire('rappels du tableau', 'shell.getBoardReminderSettings');
  await lire('conservation', 'retention.state');
  await lire('demandes', 'portfolio.requests');
  await lire('programmes', 'portfolio.programs');
  await lire('arbitrages', 'portfolio.arbitrations');
  await lire('priorités', 'portfolio.priorities', {});
  await lire('messageries', 'connectors.mailAccounts');
  await lire('portefeuille', 'portfolio.overview', { today: JOUR, includeClosed: true });
  await lire('registre des décisions', 'decisions.register', {});
  releve['thème'] = await page.evaluate(() => (globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem('projectos.ui.theme'));
  const projets = await lire<{ id: string; code: string }[]>('projets', 'projects.list', { status: ['active', 'closed', 'archived'], deleted: 'include' });
  for (const { id: projectId, code } of projets) {
    const du = (quoi: string) => `${code} · ${quoi}`;
    await lire(du('projet'), 'projects.get', { id: projectId });
    const fiches = await lire<{ id: string; ref: string; typeKey: string; deletedAt: string | null }[]>(du('fiches'), 'items.list', { projectId, includeDeleted: true });
    for (const [quoi, methode, params] of [
      ['liens', 'links.list', {}], ['étapes', 'phases.overview', {}], ['références', 'baselines.list', {}], ['tableau', 'board.get', { viewKey: 'kanban' }],
      ['cartes terminées', 'board.getDone', {}], ['cartes archivées', 'board.getArchive', {}], ['étiquettes', 'label.get', {}], ['règles', 'rule.list', {}],
      ['automatismes', 'automation.list', {}], ['risques', 'risks.register', {}], ['réglage du budget', 'finance.config', {}], ['budget', 'finance.budget', {}],
      ['charge', 'finance.workload', {}], ['ressources', 'resources.project', {}], ['comptes rendus d’avancement', 'report.list', {}], ['corbeille', 'trash.list', {}],
      ['analyses', 'analysis.list', { includeArchived: true }], ['sondages', 'survey.list', {}], ['communications', 'communications.list', { includeArchived: true }],
      ['temps', 'timesheets.summary', {}], ['visas des temps', 'timesheets.reviewSettings', {}], ['propositions', 'proposals.list', {}],
    ] as const) await lire(du(quoi), methode, { projectId, ...params });
    // Le contenu, pas seulement la liste : un point d'avancement vidé ou une référence aux dates changées gardent leur ligne.
    for (const [i, r] of (releve[du('comptes rendus d’avancement')] as { id: string }[]).entries()) await lire(du(`compte rendu d’avancement ${i + 1}`), 'report.get', { id: r.id });
    for (const [i, b] of (releve[du('références')] as { id: string }[]).entries()) await lire(du(`référence ${i + 1}`), 'baselines.compare', { projectId, baselineId: b.id });
    for (const [i, x] of (releve[du('sondages')] as { id: string }[]).entries()) await lire(du(`sondage ${i + 1}`), 'survey.results', { id: x.id });
    for (const f of fiches.filter((x) => x.deletedAt === null)) {
      await lire(du(`${f.ref} commentaires`), 'comment.list', { itemId: f.id });
      // Seules des tâches ont des cases à cocher : un autre genre de fiche les refuse.
      if (f.typeKey === 'action') await lire(du(`${f.ref} cases`), 'checklist.list', { itemId: f.id });
      const { files } = await lire<{ files: { fileName: string; absolutePath: string }[] }>(du(`${f.ref} pièces`), 'cardfile.list', { itemId: f.id });
      for (const p of files) {
        const { path } = await appelPont<{ path: string }>(page, 'documents.prepareFileOpen', { path: p.absolutePath });
        releve[du(`${f.ref} pièce « ${p.fileName} »`)] = empreinteFichier(path);
      }
    }
    const reunions = await lire<{ item: { id: string } }[]>(du('réunions'), 'meetings.list', { projectId });
    for (const [i, r] of reunions.entries()) {
      await lire(du(`réunion ${i + 1}`), 'meetings.get', { meetingId: r.item.id });
      await lire(du(`réunion ${i + 1}, notes privées`), 'meetings.privateNotes', { meetingId: r.item.id });
    }
    const documents = await lire<{ item: { id: string; ref: string } }[]>(du('documents'), 'documents.list', { projectId, includeArchived: true });
    for (const { item } of documents) {
      const { versions } = await lire<{ versions: { id: string }[] }>(du(`document ${item.ref}`), 'documents.get', { documentId: item.id });
      for (const [i, v] of versions.entries()) {
        const { path } = await appelPont<{ path: string }>(page, 'documents.pathToOpen', { documentId: item.id, versionId: v.id });
        releve[du(`document ${item.ref}, fichier ${i + 1}`)] = empreinteFichier(path);
      }
      await lire(du(`document ${item.ref}, relectures`), 'docReview.list', { documentId: item.id });
    }
  }
  // En dernier : il laisse sa trace au Journal.
  releve['export'] = await exporter(page);
  return neutre(releve, espace.directory) as Releve;
}

/* ------------------------------------------------------------------------------------------------ Comparaison */

export interface Ecart {
  /** Chemin du champ, éléments de liste désignés par leur identifiant ou leur clé. */
  ou: string;
  avant: unknown;
  apres: unknown;
}
const objet = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
/** Ce qui désigne un élément d'une liste d'une version à l'autre. */
const cle = (x: unknown): string | null => {
  if (!objet(x)) return null;
  const k = x.id ?? x.key ?? x.scope ?? (objet(x.item) ? x.item.id : undefined) ?? (objet(x.project) ? x.project.id : undefined);
  return typeof k === 'string' ? k : null;
};

/**
 * Écarts entre deux relevés. Un champ absent d'avant est une nouveauté de l'autre version : il n'est rendu que si `strict` (deux relevés
 * de la même version). Tout le reste est rendu : valeur changée, champ perdu, élément de liste perdu, ajouté ou déplacé.
 */
export function comparer(avant: unknown, apres: unknown, strict = false, ou = ''): Ecart[] {
  if (Object.is(avant, apres)) return [];
  if (objet(avant) && objet(apres)) {
    const cles = new Set([...Object.keys(avant), ...(strict ? Object.keys(apres) : [])]);
    return [...cles].flatMap((k) => comparer(avant[k], apres[k], strict, ou ? `${ou} / ${k}` : k));
  }
  if (Array.isArray(avant) && Array.isArray(apres)) {
    const designe = (l: unknown[]) => l.length > 0 && l.every((x) => cle(x) !== null) && new Set(l.map(cle)).size === l.length;
    if (!designe(avant) || (apres.length > 0 && !designe(apres))) {
      return Array.from({ length: Math.max(avant.length, apres.length) }, (_, i) => comparer(avant[i], apres[i], strict, `${ou}[${i}]`)).flat();
    }
    const parCle = new Map(apres.map((x) => [cle(x), x]));
    const communs = (l: unknown[], autre: unknown[]) => l.map(cle).filter((k) => autre.some((x) => cle(x) === k));
    const ordre = [communs(avant, apres), communs(apres, avant)].map((l) => l.join(' '));
    return [
      ...avant.flatMap((x) => comparer(x, parCle.get(cle(x)), strict, `${ou}[${cle(x)}]`)),
      ...apres.filter((x) => !avant.some((y) => cle(y) === cle(x))).map((x) => ({ ou: `${ou}[+${cle(x)}]`, avant: undefined, apres: x })),
      ...(ordre[0] === ordre[1] ? [] : [{ ou: `${ou} (ordre)`, avant: ordre[0], apres: ordre[1] }]),
    ];
  }
  return [{ ou, avant, apres }];
}

/** Écarts en une ligne chacun, pour un message d'échec lisible dans le journal de la recette. */
export const dire = (ecarts: Ecart[]): string[] =>
  ecarts.map(({ ou, avant, apres }) => `${ou} : ${[avant, apres].map((x) => (JSON.stringify(x) ?? 'absent').slice(0, 300)).join(' → ')}`);

/** Réglage de l'écran gardé hors de l'Espace de travail (stockage de l'interface) : le thème. */
export const choisirTheme = (page: Page, theme: string) =>
  page.evaluate((t) => (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('projectos.ui.theme', t), theme);

/** Suit, dès maintenant, les phases montrées par l'écran « Mise à jour de l'Espace de travail » ; la fonction rendue les lit. */
export async function suivreOuverture(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(`(() => {
    const vues = (globalThis.__ouverture = []);
    const noter = () => {
      const t = document.querySelector('[data-opening]')?.textContent;
      if (t && vues.at(-1) !== t) vues.push(t);
    };
    new MutationObserver(noter).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    noter();
  })()`);
  return () => page.evaluate(() => (globalThis as unknown as { __ouverture: string[] }).__ouverture);
}
