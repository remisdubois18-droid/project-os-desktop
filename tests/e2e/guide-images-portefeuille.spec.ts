/**
 * Images `img-*` du chapitre « Portefeuille » du guide (`docs/guide/07-portefeuille.md`) : toutes les tâches, demandes, programmes et
 * objectifs, rapport, choix selon le budget. Un même exemple de trois projets, préparé par le pont, puis une photo par écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';
import { vuePortefeuille } from './helpers/vues-portefeuille';

const PHRASE = 'girafe cartable orage velours';
const CAMILLE = 'Camille Martin';
const NADIA = 'Nadia Leroy';
const HUGO = 'Hugo Bernard';
const INES = 'Inès Petit';

/** Jour à `delta` jours d'aujourd'hui, au format AAAA-MM-JJ. */
const jour = (delta: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

interface Fiche {
  id: string;
  rev: number;
}
type Tache = readonly [titre: string, responsable: string, echeance: number, statut: 'a_faire' | 'en_cours' | 'bloquee' | 'terminee', priorite: 'normale' | 'haute'];
/** `taches` : montrées dans « Toutes les tâches ». `suite` : ajoutées ensuite, pour que programmes et rapport aient des chiffres parlants. */
interface Projet {
  nom: string;
  code: string;
  direction: string;
  budget: readonly [string, number];
  notes: readonly [number, number];
  taches: readonly Tache[];
  suite: readonly Tache[];
}

const PROJETS: readonly Projet[] = [
  {
    nom: 'Refonte du site',
    code: 'SITE',
    direction: 'Communication',
    budget: ['Création du site', 18_000],
    notes: [4, 4],
    taches: [
      ['Écrire le cahier des charges', CAMILLE, -20, 'terminee', 'normale'],
      ['Valider la maquette', CAMILLE, -3, 'en_cours', 'haute'],
      ['Préparer les contenus', HUGO, 6, 'a_faire', 'normale'],
      ['Relire les pages d’aide', INES, 9, 'en_cours', 'normale'],
    ],
    suite: [
      ['Choisir les photos', HUGO, -2, 'en_cours', 'normale'],
      ['Réserver l’adresse du site', NADIA, -15, 'terminee', 'normale'],
      ['Écrire la page de contact', INES, -9, 'terminee', 'normale'],
    ],
  },
  {
    nom: 'Nouvel accueil',
    code: 'ACCUEIL',
    direction: 'Accueil',
    budget: ['Mobilier et travaux', 26_000],
    notes: [4, 3],
    taches: [
      ['Dessiner le plan des lieux', INES, -11, 'terminee', 'normale'],
      ['Commander le mobilier', HUGO, 2, 'bloquee', 'haute'],
      ['Former l’équipe d’accueil', NADIA, 13, 'a_faire', 'normale'],
    ],
    suite: [['Afficher les horaires', INES, -5, 'a_faire', 'normale']],
  },
  {
    nom: 'Outil de suivi',
    code: 'OUTIL',
    direction: 'Support',
    budget: ['Licences et reprise', 9_000],
    notes: [4, 5],
    taches: [
      ['Recenser les besoins', NADIA, -8, 'terminee', 'normale'],
      ['Comparer trois outils', NADIA, 5, 'en_cours', 'normale'],
      ['Reprendre les anciens tableaux', CAMILLE, 16, 'a_faire', 'normale'],
    ],
    suite: [
      ['Ouvrir les accès', HUGO, 4, 'bloquee', 'normale'],
      ['Rencontrer les futurs utilisateurs', CAMILLE, -6, 'terminee', 'normale'],
    ],
  },
];

type Demande = readonly [titre: string, direction: string, responsable: string, reponse: number, cout: number, urgence: 'low' | 'normal' | 'high', notes: readonly [number, number], suite: 'recue' | 'qualification' | 'postponed' | 'accepted' | 'simple'];
const DEMANDES: readonly Demande[] = [
  ['Prendre rendez-vous en ligne', 'Accueil', CAMILLE, -4, 12_000, 'high', [5, 4], 'recue'],
  ['Badges pour les visiteurs', 'Accueil', HUGO, 6, 3_500, 'normal', [2, 3], 'recue'],
  ['Réserver une salle en ligne', 'Support', NADIA, 8, 6_000, 'normal', [4, 3], 'qualification'],
  ['Archiver les anciens dossiers', 'Support', INES, 12, 8_000, 'low', [3, 2], 'qualification'],
  ['Refaire la signalétique', 'Communication', HUGO, 40, 7_500, 'low', [2, 2], 'postponed'],
  ['Lettre d’information', 'Accueil', NADIA, 3, 4_000, 'normal', [4, 4], 'accepted'],
  ['Écran d’affichage à l’entrée', 'Accueil', HUGO, 0, 900, 'normal', [3, 3], 'simple'],
];
const MOTIFS = { postponed: 'À revoir au printemps, avec le nouvel accueil.', accepted: 'Attendue par tous les services.', simple: 'Un achat suffit.' } as const;

async function ajouterTaches(page: Page, projectId: string, taches: readonly Tache[]): Promise<void> {
  for (const [title, responsable, echeance, statut, priorite] of taches) {
    const t = await appelPont<Fiche>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { responsable, echeance: jour(echeance), priorite } });
    if (statut !== 'a_faire') await appelPont(page, 'items.transition', { id: t.id, rev: t.rev, to: statut });
  }
}

/** Trois projets, leurs tâches et leur budget ; deux critères, deux programmes, quatre objectifs, sept demandes. */
async function preparer(page: Page): Promise<{ projets: readonly string[]; criteres: readonly string[]; demandes: readonly Fiche[] }> {
  const pont = <T = Fiche>(methode: string, params: unknown): Promise<T> => appelPont<T>(page, methode, params);
  for (const name of [NADIA, HUGO, INES]) await pont('people.add', { name });
  const valeur = await pont('portfolio.saveCriterion', { name: 'Valeur', weight: 3, direction: 'higher_better', position: 0 });
  const urgence = await pont('portfolio.saveCriterion', { name: 'Urgence', weight: 2, direction: 'higher_better', position: 1 });
  const accueillir = await pont('portfolio.saveProgram', { name: 'Mieux accueillir', sponsor: 'Comité de suivi', owner: CAMILLE, startsOn: jour(-90), endsOn: jour(150), envelope: 40_000, currency: '€' });
  const outils = await pont('portfolio.saveProgram', { name: 'Outils internes', sponsor: 'Comité de suivi', owner: NADIA, startsOn: jour(-60), endsOn: jour(210), envelope: 25_000, currency: '€' });

  const ids: string[] = [];
  for (const p of PROJETS) {
    const { id } = await pont('projects.create', { name: p.nom, code: p.code, methodKey: 'builtin.simple', fields: { chef_projet: CAMILLE } });
    ids.push(id);
    await ajouterTaches(page, id, p.taches);
    await pont('items.create', { projectId: id, typeKey: 'ligne_budgetaire', title: p.budget[0], fields: { montant_prevu: p.budget[1] } });
    await pont('portfolio.classifyProject', { projectId: id, programId: p.code === 'OUTIL' ? outils.id : accueillir.id, direction: p.direction });
    await pont('portfolio.setScore', { projectId: id, criterionId: valeur.id, score: p.notes[0] });
    await pont('portfolio.setScore', { projectId: id, criterionId: urgence.id, score: p.notes[1] });
  }

  const [site, accueil, outil] = ids as [string, string, string];
  const objectif = async (programId: string, title: string, owner: string, unit: string, start: number, target: number, dates: readonly [number, number], projectIds: string[], mesures: readonly (readonly [number, number])[]) => {
    const g = await pont('portfolio.saveGoal', { programId, title, owner, kind: 'number', unit, start, target, startsOn: jour(dates[0]), dueOn: jour(dates[1]), projectIds });
    for (const [quand, value] of mesures) await pont('portfolio.measureGoal', { id: g.id, on: jour(quand), value });
  };
  await objectif(accueillir.id, 'Répondre en moins de deux jours', CAMILLE, '%', 40, 90, [-90, 45], [site, accueil], [[-60, 45], [-7, 55]]);
  await objectif(outils.id, 'Tableaux repris dans l’outil', NADIA, 'tableaux', 0, 30, [-60, 90], [outil], [[-30, 6], [-2, 14]]);
  await objectif(accueillir.id, 'Pages du site réécrites', HUGO, 'pages', 0, 60, [-60, 120], [site], [[-20, 12], [-1, 26]]);
  await objectif(accueillir.id, 'Visiteurs satisfaits', INES, '%', 60, 80, [-90, 30], [accueil], [[-40, 72], [-5, 82]]);

  const criteres = [valeur.id, urgence.id];
  const demandes: Fiche[] = [];
  for (const [title, direction, owner, reponse, cost, urgency, notes, suite] of DEMANDES) {
    let d = await pont('portfolio.createRequest', { title, direction, owner, answerBy: jour(reponse), cost, currency: '€', urgency });
    if (suite !== 'recue') {
      for (const [i, criterionId] of criteres.entries()) d = await pont('portfolio.setRequestScore', { id: d.id, criterionId, score: notes[i] });
      if (suite !== 'qualification') d = await pont('portfolio.decideRequest', { id: d.id, rev: d.rev, outcome: suite, note: MOTIFS[suite] });
    }
    demandes.push(d);
  }
  return { projets: ids, criteres, demandes };
}

test('images du portefeuille : tâches, demandes, programmes, rapport, choix selon le budget', async () => {
  test.setTimeout(120_000);
  const { app, page } = await launch(sandbox());
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
    await page.getByLabel('Votre nom').fill(CAMILLE);
    await page.locator('#ws-password').fill(PHRASE);
    await page.locator('#ws-password2').fill(PHRASE);
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
    const { projets, criteres, demandes } = await preparer(page);
    const contenu = page.locator('main');
    /** Souris hors de l'écran : aucune ligne surlignée sur la photo. */
    const ecarter = () => page.mouse.move(0, 0);

    await rubrique(page, 'Toutes les tâches');
    const colonne = (nom: string) => contenu.getByRole('region', { name: `Colonne ${nom}`, exact: true });
    await expect(colonne('Bloqué')).toContainText('Commander le mobilier');
    await expect(colonne('En cours')).toContainText(/\d+ jours? de travail de retard|En retard/);
    await expect(colonne('Terminé')).toContainText('Recenser les besoins');
    await ecarter();
    await photoGuide(page, 'img-toutes-taches');
    const affichage = async (nom: string) => {
      const choix = contenu.getByRole('radio', { name: nom, exact: true });
      await choix.check();
      await choix.blur();
    };
    await affichage('Calendrier');
    await expect(contenu.locator('.calendar-chip').first()).toBeVisible();
    await ecarter();
    await photoGuide(page, 'img-toutes-calendrier');
    await affichage('Planning');
    await expect(contenu.getByRole('region', { name: 'Planning de tous les projets' })).toContainText('Commander le mobilier');
    await ecarter();
    await photoGuide(page, 'img-toutes-planning');
    await affichage('Kanban');
    for (const [i, id] of projets.entries()) await ajouterTaches(page, id, PROJETS[i]!.suite);

    await rubrique(page, 'Demandes');
    await contenu.getByRole('button', { name: 'Tableau', exact: true }).click();
    // À la taille de départ de la fenêtre, la cinquième colonne dépasse : le menu de gauche se masque par son bouton (`rubrique` le remontre ensuite).
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(contenu.getByRole('region', { name: 'Reçues', exact: true })).toContainText(/\d+ jours? de travail de retard|En retard/);
    await expect(contenu.getByRole('region', { name: 'Terminées', exact: true })).toContainText('Écran d’affichage à l’entrée');
    await menu.blur();
    await ecarter();
    await photoGuide(page, 'img-demandes');

    await rubrique(page, 'Vue d’ensemble');
    await vuePortefeuille(page, 'Programmes et objectifs');
    await expect(contenu.getByRole('region', { name: 'Programmes', exact: true })).toContainText('3 en retard');
    await expect(contenu.getByRole('region', { name: 'Objectifs', exact: true })).toContainText('À surveiller');
    await ecarter();
    await photoGuide(page, 'img-programmes');

    // Un objectif qui suit ses projets, son gain noté ; puis les mises en production et une période interdite.
    const gain = await appelPont<Fiche>(page, 'portfolio.saveGoal', { programId: null, title: 'Moins de courriers à l’accueil', owner: CAMILLE, kind: 'number', source: 'projects', unit: '%', start: 0, target: 100, startsOn: jour(-60), dueOn: jour(120), projectIds: projets.slice(0, 2), gainPlanned: 40_000, gainUnit: '€' });
    await appelPont(page, 'portfolio.recordGain', { id: gain.id, on: jour(-6), amount: 12_000, note: 'Premiers envois évités' });
    await contenu.locator('[data-objectif="Moins de courriers à l’accueil"]').getByRole('button').first().click();
    const objectif = page.getByRole('dialog');
    await expect(objectif.locator('.goal-gain-now')).toContainText('obtenus sur');
    await ecarter();
    await photoGuide(page, 'img-gain-objectif');
    await objectif.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    for (const [i, title, quand] of [[0, 'Ouverture du nouveau site', 41], [1, 'Ouverture du nouvel accueil', 41], [2, 'Bascule vers le nouvel outil', 68]] as const)
      await appelPont(page, 'items.create', { projectId: projets[i], typeKey: 'mise_en_production', title, fields: { debut: jour(quand) } });
    await appelPont(page, 'portfolio.saveFreeze', { title: 'Clôture des comptes', startsOn: jour(62), endsOn: jour(72), reason: 'Paie de fin de mois', projectIds: null });
    await vuePortefeuille(page, 'Mises en production');
    await expect(contenu.locator('[data-portfolio="mises-en-production"]')).toContainText('3 mises en production à venir');
    await expect(contenu).toContainText('Pendant « Clôture des comptes »');
    await ecarter();
    await photoGuide(page, 'img-mises-en-production');

    // Les deux demandes reçues, une fois notées, entrent aussi dans le calcul.
    for (const [i, d] of demandes.entries()) {
      const [, , , , , , notes, suite] = DEMANDES[i]!;
      if (suite === 'recue') for (const [n, criterionId] of criteres.entries()) await appelPont(page, 'portfolio.setRequestScore', { id: d.id, criterionId, score: notes[n] });
    }
    await vuePortefeuille(page, 'Choix selon le budget');
    await contenu.getByRole('button', { name: 'Créer un essai' }).click();
    const resultat = contenu.getByRole('status').filter({ hasText: 'du score total' });
    await expect(resultat).toContainText('9 retenus sur 9');
    await contenu.getByLabel('Nom de l’essai').fill('Budget de l’année');
    await contenu.getByLabel('Budget', { exact: true }).fill('46000');
    await contenu.getByLabel('Budget', { exact: true }).blur();
    await contenu.getByLabel('Votre choix pour Nouvel accueil').selectOption({ label: 'Toujours retenir' });
    await expect(resultat).toContainText('4 retenus sur 9');
    await ecarter();
    await photoGuide(page, 'img-choix-budget');

    await rubrique(page, 'Rapports');
    await contenu.getByRole('button', { name: /^Santé des projets/ }).click();
    await expect(contenu.getByRole('button', { name: /^Éléments en retard\s: 3/ })).toBeVisible();
    await expect(contenu.getByRole('table', { name: 'Par programme' })).toContainText('Outils internes');
    // Le dessin des graphiques se charge à part : la photo attend les deux.
    await expect(contenu.locator('[data-chart-status="ready"]')).toHaveCount(2);
    await ecarter();
    await photoGuide(page, 'img-rapport');
  } finally {
    await app.close().catch(() => undefined);
  }
});
