/**
 * Images du guide, thème « suivi » : risques, budget et charge d'un projet (chapitre 6), puis vue d'ensemble, charge partagée,
 * dépendances, demande acceptée et arbitrage du portefeuille (chapitre 7). Une seule application, données posées par le pont.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addDays } from '../../src/core/domain/dates';
import { holidayDates } from '../../src/core/domain/public-holidays';
import { cinqTemps_2_4_0, cycleV_2_4_0 } from '../../src/core/methods/library';
import { launch, sandbox } from './app';
import { montrerMenu, ouvrirProjet, rubrique } from './helpers/espaces';
import { cadrer, CAMILLE, creerMesProjets, HUGO, INES, jour, NADIA, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';
import { vuePortefeuille } from './helpers/vues-portefeuille';

interface Fiche {
  id: string;
  rev: number;
}
type Statut = 'a_faire' | 'en_cours' | 'bloquee' | 'terminee';

const semaine = (d: string): number => new Date(`${d}T12:00:00`).getDay();
const ferie = (d: string): boolean => holidayDates(Number(d.slice(0, 4))).includes(d);
/** Le jour de travail le plus proche de `jour(n)`, en s'éloignant d'aujourd'hui : ni jalon ni comité un dimanche. */
const ouvre = (n: number): string => {
  let d = jour(n);
  while (semaine(d) % 6 === 0 || ferie(d)) d = addDays(d, n < 0 ? -1 : 1);
  return d;
};
/** Le prochain lundi qui ouvre deux semaines sans jour férié : la charge et les dépendances s'y lisent sans exception. */
const LUNDI = ((): string => {
  let lundi = jour(1);
  while (semaine(lundi) !== 1) lundi = addDays(lundi, 1);
  while (Array.from({ length: 12 }, (_, i) => addDays(lundi, i)).some(ferie)) lundi = addDays(lundi, 7);
  return lundi;
})();
/** Jour à `n` jours de ce lundi. */
const apres = (n: number): string => addDays(LUNDI, n);
const LUNDI_FR = LUNDI.split('-').reverse().join('/');

async function projet(page: Page, name: string, methodKey: string, fields: Record<string, unknown> = {}) {
  const { id } = await appelPont<Fiche>(page, 'projects.create', { name, methodKey, fields: { chef_projet: CAMILLE, ...fields } });
  const creer = (typeKey: string, title: string, valeurs: Record<string, unknown>): Promise<Fiche> => appelPont<Fiche>(page, 'items.create', { projectId: id, typeKey, title, fields: valeurs });
  const passer = (e: Fiche, to: string): Promise<Fiche> => appelPont<Fiche>(page, 'items.transition', { id: e.id, rev: e.rev, to });
  return {
    id,
    creer,
    passer,
    action: async (title: string, responsable: string, echeance: string, statut: Statut = 'a_faire', plus: Record<string, unknown> = {}): Promise<Fiche> => {
      const a = await creer('action', title, { responsable, echeance, ...plus });
      return statut === 'a_faire' ? a : passer(a, statut);
    },
    lier: (de: Fiche, vers: Fiche, kind: 'relates' | 'depends_on') => appelPont(page, 'links.create', { projectId: id, fromId: de.id, toId: vers.id, kind }),
    jalon: async (n: number): Promise<void> => {
      const { currentPhase: phaseKey } = (await appelPont<{ project: { currentPhase: string } }>(page, 'projects.get', { id })).project;
      await appelPont(page, 'phases.plan', { projectId: id, phaseKey, plannedEnd: ouvre(n), previousPlannedEnd: null });
    },
  };
}
type Projet = Awaited<ReturnType<typeof projet>>;

async function risques(p: Projet): Promise<void> {
  const risque = (titre: string, proprietaire: string, probabilite: string, impact: string, plus: Record<string, unknown> = {}) =>
    p.creer('risque', titre, { proprietaire, probabilite, impact, ...plus });
  const contenus = await risque('Contenus livrés trop tard', HUGO, 'probable', 'critique', { strategie: 'reduire', plan_traitement: 'Fixer une date par rubrique.' });
  await p.passer(contenus, 'en_traitement');
  const relance = await p.action('Relancer les auteurs', HUGO, jour(6), 'en_cours');
  await p.lier(relance, contenus, 'relates');
  await risque('Prestataire indisponible', CAMILLE, 'possible', 'critique');
  await risque('Liens cassés à l’ouverture', INES, 'probable', 'modere');
  await risque('Panne de l’hébergement', NADIA, 'rare', 'fort');
}

async function budget(p: Projet): Promise<void> {
  const ligne = (titre: string, categorie: string, prevu: number, commande?: number, paye?: number) =>
    p.creer('ligne_budgetaire', titre, { categorie, montant_prevu: prevu, ...(commande ? { montant_engage: commande } : {}), ...(paye ? { montant_realise: paye } : {}) });
  // Quatre dépenses d'un mot : une rangée chacune, toutes visibles sous les totaux et l'alerte.
  await p.passer(await p.passer(await ligne('Maquettes', 'prestation', 6_000, 6_000, 6_000), 'commandee'), 'payee');
  await p.passer(await ligne('Réalisation', 'prestation', 14_000, 14_000, 5_000), 'commandee');
  await p.passer(await ligne('Hébergement', 'materiel', 4_000, 4_600, 2_300), 'commandee');
  await ligne('Formation', 'prestation', 6_000);
}

type Exemple = Record<'site' | 'accueil' | 'outil' | 'salle', Projet>;

/** Quatre projets : l'un en retard, un autre bloqué ; leurs dépendances et leur charge. */
async function preparer(page: Page): Promise<Exemple> {
  for (const name of [CAMILLE, NADIA, HUGO, INES]) {
    const { people } = await appelPont<{ people: { id: string; name: string }[] }>(page, 'people.add', { name });
    if (name !== INES) await appelPont(page, 'resources.setCapacity', { personId: people.find((p) => p.name === name)!.id, unit: 'j', period: 'week', capacity: 5 });
  }
  for (const definition of [cycleV_2_4_0, cinqTemps_2_4_0]) await appelPont(page, 'methods.importDefinition', { definition });

  const site = await projet(page, 'Refonte du site', 'builtin.phases', { enveloppe_budgetaire: 40_000 });
  const accueil = await projet(page, 'Nouvel accueil', cinqTemps_2_4_0.key, { enveloppe_budgetaire: 26_000 });
  const outil = await projet(page, 'Outil de suivi', cycleV_2_4_0.key, { enveloppe_budgetaire: 9_000 });
  const salle = await projet(page, 'Salle de réunion', 'builtin.phases');
  await risques(site);
  await budget(site);

  await site.action('Écrire le cahier des charges', CAMILLE, jour(-20), 'terminee');
  await site.action('Réserver l’adresse du site', NADIA, jour(-15), 'terminee');
  await site.action('Valider la maquette', CAMILLE, jour(-4), 'en_cours', { priorite: 'haute' });
  await site.action('Choisir les photos', HUGO, jour(-2), 'en_cours');
  const relire = await site.action('Relire les pages d’aide', INES, apres(16), 'a_faire', { debut: apres(14) });
  const formulaire = await site.action('Brancher le formulaire de contact', HUGO, apres(10), 'a_faire', { debut: apres(7) });
  const ouverture = await site.action('Annoncer l’ouverture', CAMILLE, apres(24), 'a_faire', { debut: apres(21) });

  const charge = (jours: number, debut: string) => ({ charge: jours, debut });
  await accueil.action('Dessiner le plan des lieux', INES, jour(-11), 'terminee');
  await accueil.action('Commander le mobilier', INES, apres(2), 'bloquee');
  const horaires = await accueil.action('Fixer les nouveaux horaires', CAMILLE, apres(3), 'a_faire', charge(1, LUNDI));
  const panneau = await accueil.action('Afficher l’adresse du site à l’entrée', INES, apres(30), 'a_faire', { debut: apres(28) });

  await outil.action('Recenser les besoins', NADIA, jour(-8), 'terminee');
  await outil.action('Comparer trois outils', CAMILLE, apres(4), 'en_cours', charge(4, LUNDI));
  await outil.action('Écrire le guide d’utilisation', CAMILLE, apres(4), 'a_faire', charge(3, LUNDI));
  await outil.action('Reprendre les anciens tableaux', NADIA, apres(11), 'a_faire', charge(6, LUNDI));
  const acces = await outil.action('Ouvrir les accès', HUGO, apres(9), 'a_faire', charge(3, apres(7)));
  await outil.action('Former les utilisateurs', CAMILLE, apres(11), 'a_faire', charge(3, apres(7)));

  await salle.action('Mesurer la pièce', INES, jour(-6), 'terminee');
  await salle.action('Choisir l’écran', HUGO, apres(8));

  await site.lier(formulaire, acces, 'depends_on');
  await site.lier(relire, horaires, 'depends_on');
  await accueil.lier(panneau, ouverture, 'depends_on');

  await site.jalon(12);
  await accueil.jalon(33);
  await outil.jalon(26);
  await salle.jalon(47);
  return { site, accueil, outil, salle };
}

/** Le comité de suivi : des critères, un programme, un arbitrage, puis une demande notée et acceptée. */
async function arbitrer(page: Page, { site, accueil, outil, salle }: Exemple): Promise<void> {
  const pont = (methode: string, params: unknown): Promise<Fiche> => appelPont<Fiche>(page, methode, params);
  const valeur = await pont('portfolio.saveCriterion', { name: 'Valeur', weight: 3, direction: 'higher_better', position: 0 });
  const urgence = await pont('portfolio.saveCriterion', { name: 'Urgence', weight: 2, direction: 'higher_better', position: 1 });
  const programme = await pont('portfolio.saveProgram', { name: 'Mieux accueillir', sponsor: 'Comité de suivi', owner: CAMILLE });
  for (const [p, direction, programId, notes] of [
    [site, 'Communication', programme.id, [5, 4]],
    [accueil, 'Accueil', programme.id, [4, 3]],
    [outil, 'Support', null, [4, 5]],
    [salle, 'Support', null, [2, 2]],
  ] as const) {
    await pont('portfolio.classifyProject', { projectId: p.id, programId, direction });
    await pont('portfolio.setScore', { projectId: p.id, criterionId: valeur.id, score: notes[0] });
    await pont('portfolio.setScore', { projectId: p.id, criterionId: urgence.id, score: notes[1] });
  }
  await pont('portfolio.recordArbitration', {
    title: 'Comité de suivi : priorités du trimestre',
    decidedOn: ouvre(-1),
    decision: 'L’outil de suivi passe avant la salle de réunion.',
    rationale: 'La refonte du site attend l’ouverture des accès.',
    projects: [
      { projectId: outil.id, note: 'Prioritaire' },
      { projectId: site.id, note: 'Date d’ouverture maintenue' },
      { projectId: salle.id, note: 'Reporté de deux mois' },
    ],
  });

  let demande = await pont('portfolio.createRequest', {
    title: 'Prendre rendez-vous en ligne',
    requester: INES,
    direction: 'Accueil',
    owner: CAMILLE,
    need: 'Les visiteurs appellent aux heures de pointe et attendent.',
    answerBy: ouvre(5),
    desiredDate: ouvre(80),
    cost: 12_000,
    currency: '€',
    urgency: 'high',
    programId: programme.id,
  });
  for (const [criterionId, score] of [[valeur.id, 5], [urgence.id, 4]] as const) demande = await pont('portfolio.setRequestScore', { id: demande.id, criterionId, score });
  await pont('portfolio.decideRequest', { id: demande.id, rev: demande.rev, outcome: 'accepted', note: 'Attendu par tous les services, coût tenable.' });
}

/** Le sujet amené en haut de l'écran, avec un peu d'air au-dessus. */
async function amener(page: Page, cible: Locator, air = 12): Promise<void> {
  await cadrer(cible);
  await page.locator('main').evaluate((el, n) => (el as unknown as { scrollBy(x: number, y: number): void }).scrollBy(0, -n), air);
  await reposer(page);
}

/** Replie le menu de gauche ; `ongletProjet`, `rubrique` et `montrerMenu` le rouvrent. */
async function masquerMenu(page: Page): Promise<void> {
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
}

test('suivi : risques, budget, charge, portefeuille, dépendances, demande et arbitrage', async () => {
  test.setTimeout(150_000);
  const { app, page } = await launch(sandbox(), { depliages: false });
  try {
    await creerMesProjets(page);
    const exemple = await preparer(page);
    const contenu = page.locator('main');

    await ouvrirProjet(page, 'Refonte du site');
    await ongletProjet(page, 'RAID', { exact: true });
    const risquesOuverts = page.locator('[data-raid-section="risks"]');
    await expect(risquesOuverts.locator('tr[data-item-ref="RQ-1"]')).toContainText('Relancer les auteurs');
    await expect(page.locator('td[data-probability="probable"][data-impact="critique"]')).toHaveAttribute('data-count', '1');
    // La liste amenée en haut : la matrice se voit en entier dessous.
    await amener(page, risquesOuverts.getByRole('table').first());
    await photoGuide(page, 'img-risques');

    await ongletProjet(page, 'Dépendances', { exact: true });
    await expect(page.locator('[data-portfolio="conflits-projet"]')).toContainText('dont 1 en conflit');
    await expect(page.locator('[data-portfolio="necessaire-a"]')).toContainText('Afficher l’adresse du site');
    await reposer(page);
    await photoGuide(page, 'img-dependances');

    await ongletProjet(page, 'Budget', { exact: true });
    await expect(page.locator('[data-finance="alertes"]')).toContainText('Hébergement');
    // Menu de gauche masqué : les montants prévu, commandé et payé des lignes tiennent dans la largeur.
    await masquerMenu(page);
    await expect(page.getByRole('table', { name: 'Lignes du budget' })).toContainText('Formation');
    await reposer(page);
    await photoGuide(page, 'img-budget');

    await ouvrirProjet(page, 'Outil de suivi');
    await ongletProjet(page, 'Charge', { exact: true });
    await expect(page.locator('[data-finance="surcharges"]')).toContainText(`${CAMILLE} — Semaine du ${LUNDI_FR} : 7 j pour une capacité de 5 j`);
    await reposer(page);
    await photoGuide(page, 'img-charge');

    await rubrique(page, 'Vue d’ensemble');
    const synthese = page.locator('[data-portfolio="priorites"]');
    await expect(synthese.locator('tr[data-synthese="Refonte du site"]')).toContainText('1 dépendance en conflit');
    await expect(synthese.locator('tr[data-synthese="Salle de réunion"]')).toBeVisible();
    await reposer(page);
    await photoGuide(page, 'img-portefeuille');

    await vuePortefeuille(page, 'Charge partagée');
    await expect(page.locator('[data-portfolio="surcharges"]')).toContainText(`${CAMILLE} — Semaine du ${LUNDI_FR} : 8 j sur 2 projets`);
    const detail = page.locator(`[data-detail="${CAMILLE}"]`);
    await detail.getByText(`Détail de ${CAMILLE}`).click();
    await expect(detail).toContainText('Fixer les nouveaux horaires');
    await masquerMenu(page);
    await amener(page, page.locator('[data-portfolio-unit]'));
    await photoGuide(page, 'img-charge-partagee', { plis: false });

    await arbitrer(page, exemple);
    await montrerMenu(page);
    await vuePortefeuille(page, 'Arbitrages');
    await contenu.getByRole('button', { name: 'Voir les données d’entrée' }).click();
    await expect(page.locator('[data-arbitrage-entrees]')).toContainText('Urgence (×2)');
    await reposer(page);
    await photoGuide(page, 'img-arbitrage');

    await rubrique(page, 'Demandes');
    await contenu.getByRole('button', { name: /Prendre rendez-vous en ligne/ }).click();
    const fiche = page.getByRole('dialog');
    await expect(fiche.getByRole('button', { name: 'Créer le projet' })).toBeVisible();
    await expect(fiche.getByText('Attendu par tous les services')).toBeVisible();
    await reposer(page);
    await photoGuide(page, 'img-demande');
  } finally {
    await app.close().catch(() => undefined);
  }
});
