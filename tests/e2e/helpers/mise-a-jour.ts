/**
 * Aide de `mise-a-jour-version.spec.ts` : poser une version (installateur sous Windows, sources construites ailleurs), peupler un Espace de
 * travail comme le ferait une personne de la version principale, le relever en entier, et comparer deux relevés champ par champ.
 * Tout passe par le pont de l'application ouverte : le même code lit les deux versions.
 */
import type { Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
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
  const [code] = (await once(spawn(chemin, ['/S'], { stdio: 'ignore', windowsHide: true, timeout: 8 * 60_000 }), 'exit')) as [number | null];
  if (code !== 0) throw new Error(`Installateur ${chemin} : code ${String(code)}.`);
  return undefined;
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
 * Ce qui change d'une lecture à l'autre sans que rien n'ait changé : la date de la lecture, et l'emplacement de l'Espace de travail (une
 * sauvegarde restaurée est ailleurs).
 */
function neutre(x: unknown, dossier: string): unknown {
  if (typeof x === 'string') return x.replaceAll(dossier, '<Espace>');
  if (Array.isArray(x)) return x.map((v) => neutre(v, dossier));
  if (!objet(x)) return x;
  return Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'asOf' && k !== 'today').map(([k, v]) => [k, neutre(v, dossier)]));
}

/** Lit tout ce qu'une personne de la version principale peut avoir saisi : listes du pont, fichiers ouverts, Journal. */
export async function relever(page: Page): Promise<Releve> {
  const releve: Releve = {};
  const lire = async <T>(nom: string, methode: string, params?: unknown): Promise<T> => {
    releve[nom] = await appelPont<T>(page, methode, params);
    return releve[nom] as T;
  };
  // Le Journal d'abord : les autres lectures n'y écrivent rien, et une différence s'y verrait au relevé suivant.
  await lire('journal', 'history.list', { limit: 1000 });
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
      ['temps', 'timesheets.summary', {}], ['propositions', 'proposals.list', {}],
    ] as const) await lire(du(quoi), methode, { projectId, ...params });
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
    for (const [i, r] of reunions.entries()) await lire(du(`réunion ${i + 1}`), 'meetings.get', { meetingId: r.item.id });
    const documents = await lire<{ item: { id: string; ref: string } }[]>(du('documents'), 'documents.list', { projectId, includeArchived: true });
    for (const { item } of documents) {
      const { versions } = await lire<{ versions: { id: string }[] }>(du(`document ${item.ref}`), 'documents.get', { documentId: item.id });
      for (const [i, v] of versions.entries()) {
        const { path } = await appelPont<{ path: string }>(page, 'documents.pathToOpen', { documentId: item.id, versionId: v.id });
        releve[du(`document ${item.ref}, fichier ${i + 1}`)] = empreinteFichier(path);
      }
    }
  }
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
