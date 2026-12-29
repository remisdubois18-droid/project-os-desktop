/**
 * Images du guide, thème « piloter » : livrables, changements, décisions, courbe des dépenses, feuille de temps, marché, analyse en
 * dessin (chapitres 5 et 6). Une seule application, données posées par le pont, une photo par écran.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addDays } from '../../src/core/domain/dates';
import { cycleV_2_4_0 } from '../../src/core/methods/library';
import { launch, sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { cadrer, CAMILLE, creerMesProjets, HUGO, INES, jour, NADIA, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';

interface Element {
  id: string;
  ref: string;
  rev: number;
}
/** `jour(n)`, porté au lundi s'il tombe un samedi ou un dimanche. */
const jourOuvre = (n: number): string => {
  const d = jour(n);
  const semaine = new Date(`${d}T12:00:00`).getDay();
  return semaine === 6 ? addDays(d, 2) : semaine === 0 ? addDays(d, 1) : d;
};

/** Un projet et de quoi y poser des éléments. */
async function projet(page: Page, name: string, methodKey: string, fields: Record<string, unknown> = {}) {
  const { id } = await appelPont<{ id: string }>(page, 'projects.create', { name, methodKey, fields });
  return {
    id,
    creer: (typeKey: string, title: string, valeurs: Record<string, unknown> = {}) => appelPont<Element>(page, 'items.create', { projectId: id, typeKey, title, fields: valeurs }),
    lier: (de: Element, vers: Element, kind: string) => appelPont(page, 'links.create', { projectId: id, fromId: de.id, toId: vers.id, kind }),
    passer: (e: Element, to: string, comment?: string) => appelPont<Element>(page, 'items.transition', { id: e.id, rev: e.rev, to, ...(comment ? { comment } : {}) }),
  };
}
type Projet = Awaited<ReturnType<typeof projet>>;

/** Étape « Cadrage » décidée une fois ses livrables validés ; les suivants naissent en « Réalisation ». */
async function livrables(page: Page, p: Projet): Promise<Element> {
  await p.passer(await p.creer('livrable', 'Note de cadrage', { responsable: CAMILLE, valideur: NADIA, echeance: jour(-45) }), 'valide');
  const charte = await p.creer('livrable', 'Charte graphique', { responsable: INES, valideur: CAMILLE, echeance: jour(-12) });
  await p.passer(charte, 'valide');
  const reserve = await p.creer('reserve', 'Prévoir une version sombre du logo');
  await p.lier(reserve, charte, 'reserve_on');
  const { project } = await appelPont<{ project: Element }>(page, 'projects.get', { id: p.id });
  await appelPont(page, 'phases.decide', { projectId: p.id, rev: project.rev, phaseKey: 'cadrage', kind: 'approved', comment: 'Accord du comité de suivi' });
  await p.passer(await p.creer('livrable', 'Plan de reprise des contenus', { responsable: INES, valideur: NADIA, echeance: jour(-4) }), 'en_redaction');
  await p.passer(await p.creer('livrable', 'Maquette du site', { responsable: HUGO, valideur: CAMILLE, echeance: jourOuvre(3), criteres_validation: 'Lisible au téléphone.' }), 'a_valider');
  return p.creer('livrable', 'Guide d’utilisation', { responsable: NADIA, valideur: CAMILLE, echeance: jourOuvre(30) });
}

async function changements(p: Projet, guide: Element): Promise<void> {
  const paiement = await p.creer('changement', 'Ajouter le paiement en ligne', { impact_cout: 2500, impact_delai: 14, urgence: 'normale', demandeur: NADIA, decideur: CAMILLE });
  await p.passer(await p.passer(paiement, 'en_instruction'), 'approuvee', 'Accord du comité de suivi');
  await p.lier(paiement, await p.creer('action', 'Installer le paiement en ligne', { responsable: HUGO, echeance: jourOuvre(20) }), 'relates');
  const anglais = await p.creer('changement', 'Traduire le site en anglais', { impact_cout: 4000, impact_delai: 10, urgence: 'haute', reponse_avant: jour(-4), demandeur: INES, decideur: CAMILLE });
  await p.lier(anglais, guide, 'changes.affects');
  await p.passer(await p.creer('changement', 'Ajouter une lettre d’information', { impact_cout: 1200, impact_delai: 3, urgence: 'normale', reponse_avant: jourOuvre(6), demandeur: HUGO, decideur: NADIA }), 'en_instruction');
  await p.passer(await p.creer('changement', 'Ouvrir un forum', { impact_cout: 3000, impact_delai: 15, urgence: 'normale', demandeur: HUGO, decideur: CAMILLE }), 'rejetee', 'Trop long à animer.');
}

/** Les trois mentions du registre : en retard, à prendre dans 2 jours, à relire. */
async function decisions(p: Projet): Promise<void> {
  await p.creer('decision', 'Choisir l’outil de mesure des visites', {
    date_limite: jour(-3),
    decideur: NADIA,
    options_etudiees: 'Outil libre : gratuit, limité\nOutil en ligne : prêt, payant',
    consequences: 'Formation à prévoir.',
  });
  await p.creer('decision', 'Garder l’ancien site en lecture', { date_limite: jour(2), decideur: CAMILLE });
  await p.passer(await p.creer('decision', 'Héberger le site chez un prestataire', { decideur: CAMILLE, motif: 'Seule solution prête avant l’ouverture.', date_decision: jour(-60), date_revue: jour(-1) }), 'prise');
}

async function budget(p: Projet): Promise<void> {
  const ligne = (titre: string, categorie: string, prevu: number, commande: number, paye: number, commandeLe: number | null, prevueLe: number) =>
    p.creer('ligne_budgetaire', titre, {
      categorie,
      montant_prevu: prevu,
      ...(commande ? { montant_engage: commande } : {}),
      ...(paye ? { montant_realise: paye } : {}),
      ...(commandeLe === null ? {} : { date_commande: jour(commandeLe) }),
      date_prevue: jour(prevueLe),
    });
  await ligne('Étude des besoins', 'prestation', 6000, 5500, 5500, -150, -150);
  await ligne('Maquettes', 'prestation', 8000, 8500, 7000, -110, -110);
  await ligne('Hébergement', 'materiel', 7000, 6000, 3000, -75, -75);
  await ligne('Réalisation, première partie', 'prestation', 14000, 12000, 5000, -40, -40);
  await ligne('Réalisation, seconde partie', 'prestation', 11000, 0, 0, null, 25);
  await ligne('Photos et textes', 'autre', 5000, 0, 0, null, 60);
  await ligne('Formation', 'prestation', 4000, 0, 0, null, 90);
}

async function marche(p: Projet): Promise<void> {
  const titulaire = await p.creer('fournisseur', 'Prestataire du site');
  const m = await p.creer('marche', 'Maintenance du site', { numero: '2026-07', titulaire: titulaire.id, gestionnaire: CAMILLE, montant_initial: 9000, plafond: 12000, date_debut: jour(-300), date_fin: jourOuvre(65), preavis_jours: 60 });
  await p.passer(m, 'en_cours');
  const lien = { marche: m.id, fournisseur: titulaire.id };
  await p.passer(await p.creer('avenant', 'Ajout d’un espace de presse', { marche: m.id, montant: 900, date_avenant: jour(-120) }), 'en_cours');
  const devis = await p.creer('devis', 'Devis de la première année', { ...lien, montant: 6000, date_piece: jour(-290) });
  await p.passer(devis, 'close');
  const commande = await p.creer('commande', 'Maintenance, première année', { ...lien, devis: devis.id, montant: 6000, date_piece: jour(-280) });
  await p.passer(await p.passer(await p.passer(commande, 'accord_demande'), 'accordee'), 'en_cours');
  const semestre = await p.creer('facture', 'Premier semestre', { ...lien, commande: commande.id, montant: 3000, date_piece: jour(-110), date_echeance: jour(-80), date_paiement: jour(-85) });
  await p.passer(await p.passer(semestre, 'bon_a_payer'), 'close');
  await p.creer('facture', 'Dépannage urgent', { ...lien, montant: 450, date_piece: jour(-15), date_echeance: jour(15) });
}

/** Une semaine fixe, sans jour férié : la feuille est la même à chaque passage. */
const LUNDI = '2026-12-14';
async function semaine(page: Page, p: Projet): Promise<void> {
  const taches: [string, number, number[]][] = [
    ['Comparer les outils du marché', 4, [1, 0.5, 0, 0, 0]],
    ['Rédiger le cahier des charges', 6, [0, 0.5, 1, 0.5, 0]],
    ['Préparer les ateliers', 3, [0, 0, 0, 0.5, 0.5]],
    // Sa demi-journée du vendredi est tapée à l'écran, juste avant la photo.
    ['Former les utilisateurs', 5, []],
  ];
  const poses: { itemId: string; temps: number[] }[] = [];
  for (const [titre, charge, temps] of taches) poses.push({ itemId: (await p.creer('action', titre, { responsable: CAMILLE, charge, debut: '2026-12-07', echeance: '2027-01-29' })).id, temps });
  const entries = poses.flatMap(({ itemId, temps }) => temps.flatMap((quantity, i) => (quantity ? [{ itemId, day: addDays(LUNDI, i), quantity }] : [])));
  await appelPont(page, 'timesheets.set', { projectId: p.id, entries });
}

const ISHIKAWA = {
  effect: 'Mises en ligne en retard',
  families: [
    { label: 'Méthodes', causes: ['Relecture en plusieurs fois', 'Pas de date limite'] },
    { label: 'Matériel', causes: ['Outil lent le matin', 'Pas de copie de travail'] },
    { label: 'Main-d’œuvre', causes: ['Une seule personne formée', 'Congés non prévus'] },
    { label: 'Matières', causes: ['Photos reçues trop tard', 'Textes incomplets'] },
  ],
};
async function analyse(page: Page, p: Projet): Promise<void> {
  const cible = { projectId: p.id, title: 'Pourquoi les mises en ligne prennent du retard' };
  const a = await appelPont<Element>(page, 'analysis.create', { ...cible, kind: 'ishikawa' });
  await appelPont(page, 'analysis.update', { ...cible, id: a.id, rev: a.rev, data: ISHIKAWA });
  await appelPont(page, 'analysis.create', { projectId: p.id, title: 'Quel outil choisir', kind: 'decision_matrix' });
}

/** Le bloc à montrer mené en haut de l'écran (à `marge` points du bord), l'écran au repos, puis la photo, blocs dépliés gardés. */
async function photo(page: Page, nom: string, haut?: Locator, marge = 0): Promise<void> {
  if (haut) {
    await haut.evaluate((el, m) => void ((el as unknown as { style: { scrollMarginTop: string } }).style.scrollMarginTop = `${m}px`), marge);
    await cadrer(haut);
  }
  await reposer(page);
  await photoGuide(page, nom, { plis: false });
}

/** Replie le menu de gauche ; `ongletProjet` le rouvre à l'écran suivant. */
async function masquerMenu(page: Page): Promise<void> {
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
}

test('piloter : livrables, changements, décisions, dépenses, temps, marché et analyse', async () => {
  test.setTimeout(150_000);
  const { app, page } = await launch(sandbox(), { depliages: false });
  try {
    await creerMesProjets(page);
    for (const name of [CAMILLE, NADIA, HUGO, INES]) await appelPont(page, 'people.add', { name });
    await appelPont(page, 'methods.importDefinition', { definition: cycleV_2_4_0 });

    const site = await projet(page, 'Refonte du site', 'builtin.phases', { enveloppe_budgetaire: 60000 });
    await changements(site, await livrables(page, site));
    await decisions(site);
    await budget(site);
    await marche(site);
    const outil = await projet(page, 'Outil de suivi', cycleV_2_4_0.key);
    await semaine(page, outil);
    await analyse(page, outil);

    await ouvrirProjet(page, 'Refonte du site');
    await ongletProjet(page, 'Suivi des livrables', { exact: true });
    await expect(page.locator('[data-figures="livrables"] [data-figure="reserves"]')).toContainText('1');
    await expect(page.getByText(/^\d+ jours? de travail de retard$/)).toBeVisible();
    await photo(page, 'img-livrables');

    await ongletProjet(page, 'Suivi des changements', { exact: true });
    await expect(page.locator('[data-figures="changements"] [data-figure="pending"]')).toContainText('1 en retard');
    await expect(page.getByText(/^Réponse en retard( de \d+ jours? de travail)?$/)).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'Ouvrir un forum' })).toContainText('Rejetée');
    await photo(page, 'img-changements');

    await ongletProjet(page, 'Registre des décisions', { exact: true });
    await expect(page.getByText(/^\d+ jours? de travail de retard$|^En retard$/).first()).toBeVisible();
    const enRetard = page.getByRole('row').filter({ hasText: 'Choisir l’outil de mesure des visites' });
    await enRetard.getByText('Détail').click();
    await expect(enRetard.getByText('Formation à prévoir.')).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'Garder l’ancien site' })).toContainText('À prendre dans 2 jours');
    await expect(page.getByRole('row').filter({ hasText: 'Héberger le site' })).toContainText('À relire');
    await photo(page, 'img-decisions');

    await ongletProjet(page, 'Budget', { exact: true });
    await page.locator('[data-finance="detail-calculs"] > summary').click();
    const courbe = page.locator('[data-finance="courbe"]');
    await expect(courbe.locator('svg').getByText('Dépenses à venir')).toBeVisible();
    await photo(page, 'img-budget-courbe', courbe);

    await ongletProjet(page, 'Marchés et achats', { exact: true });
    const fiche = page.locator('[data-procurement="marche"]');
    await expect(fiche.locator('[data-procurement="pieces-marche"]')).toContainText('Dépannage urgent');
    await photo(page, 'img-marches', page.locator('[data-procurement="onglet"]'), 48);

    await ouvrirProjet(page, 'Outil de suivi');
    await ongletProjet(page, 'Temps', { exact: true });
    await page.getByLabel('Aller à la semaine du').fill(LUNDI);
    await page.getByLabel('Aller à la semaine du').blur();
    // Menu de gauche masqué : les sept jours tiennent dans la largeur, comme le dessin de l'analyse.
    await masquerMenu(page);
    const total = page.locator('[data-timesheets="total-semaine"]');
    await expect(total).toHaveText('4,5');
    await page.getByRole('textbox', { name: /Former les utilisateurs, vendredi 18 décembre/ }).fill('0,5');
    await expect(total).toHaveText('5');
    const enregistrer = page.getByRole('button', { name: 'Enregistrer la semaine' });
    await expect(enregistrer).toBeEnabled();
    await photo(page, 'img-feuille-temps', page.locator('[data-timesheets="semaine"]'), 12);
    await enregistrer.click();
    await expect(page.getByText('Temps de la semaine enregistrés (1 case modifiée)')).toBeVisible();

    await ongletProjet(page, 'Analyses', { exact: true });
    await masquerMenu(page);
    await page.locator('[data-analyses="liste"]').getByRole('button', { name: /Pourquoi les mises en ligne/ }).click();
    await page.getByRole('group', { name: 'Affichage de l’Ishikawa' }).getByRole('button', { name: 'Dessin' }).click();
    await expect(page.locator('[data-ishikawa="dessin"]').getByRole('img')).toBeVisible();
    await cadrer(page.locator('[data-ishikawa="dessin"]'));
    await photo(page, 'img-analyse');
  } finally {
    await app.close().catch(() => undefined);
  }
});
