/**
 * Images `img-*` des chapitres 4 et 5 du guide : tableau de bord, export, statut refusé, références, Fiche projet, Historique, éléments
 * supprimés, étapes, décision d'un jalon, clôture. L'horloge des essais recule la partie locale : l'exemple se construit sur deux mois.
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { addDays, dayNumber } from '../../src/core/domain/dates';
import { phasesMethod } from '../../src/core/methods/builtin';
import { isoToday, launch, sandbox } from './app';
import { ouvrirProjet, partie } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';
import { cadrer, CAMILLE, creerMesProjets, HUGO, INES, NADIA, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';

interface Fiche {
  id: string;
  rev: number;
}
type Champs = Readonly<Record<string, string | number>>;

/** Le jour ouvré à `n` jours ouvrés d'aujourd'hui (AAAA-MM-JJ) : rien n'arrive ni n'échoit un samedi. */
const ouvre = (n: number): string => {
  let date = isoToday();
  for (let reste = Math.abs(n); reste > 0; ) {
    date = addDays(date, Math.sign(n));
    if ((dayNumber(date) + 3) % 7 < 5) reste -= 1;
  }
  return date;
};

/** Fait passer la partie locale à `n` jours ouvrés d'aujourd'hui, à l'heure dite (0 : maintenant), au nom de la personne qui agit ce jour-là. */
type AuJour = (n: number, heure: string, qui: string) => Promise<void>;

/** Un projet, et les gestes qui le font vivre. */
async function projet(page: Page, name: string, code: string, methodKey: string, description: string, fields: Champs) {
  const pont = <T = Fiche>(methode: string, params: unknown): Promise<T> => appelPont<T>(page, methode, params);
  const { id } = await pont('projects.create', { name, code, methodKey, description, fields });
  const fiche = async (): Promise<Fiche> => (await pont<{ project: Fiche }>('projects.get', { id })).project;
  return {
    creer: (typeKey: string, title: string, valeurs: Champs = {}) => pont('items.create', { projectId: id, typeKey, title, fields: valeurs }),
    /** Le statut change depuis la dernière version de l'élément. */
    passer: async (e: Fiche, to: string, comment?: string) => {
      const { rev } = await pont('items.get', { id: e.id });
      return pont('items.transition', { id: e.id, rev, to, ...(comment ? { comment } : {}) });
    },
    modifier: async (e: Fiche, valeurs: Champs) => {
      const { rev } = await pont('items.get', { id: e.id });
      return pont('items.update', { id: e.id, rev, fields: valeurs });
    },
    supprimer: async (e: Fiche) => {
      const { rev } = await pont('items.get', { id: e.id });
      return pont('items.delete', { id: e.id, rev });
    },
    commenter: (e: Fiche, text: string) => pont('comment.add', { itemId: e.id, text }),
    dater: (phaseKey: string, plannedEnd: string, previousPlannedEnd: string | null = null) => pont('phases.plan', { projectId: id, phaseKey, plannedEnd, previousPlannedEnd }),
    decider: async (phaseKey: string, comment: string) => pont('phases.decide', { projectId: id, rev: (await fiche()).rev, phaseKey, kind: 'approved', comment }),
    regler: async (valeurs: Champs) => pont('projects.update', { id, rev: (await fiche()).rev, fields: valeurs }),
    reference: (label: string, change?: Fiche) => pont('baselines.capture', { projectId: id, label, ...(change ? { changeId: change.id } : {}) }),
  };
}

/** « Outil de suivi » : toutes les étapes passées, deux risques encore ouverts ; il ne reste qu'à clôturer. */
async function outilDeSuivi(page: Page, auJour: AuJour): Promise<void> {
  await auJour(-62, '09:20', CAMILLE);
  const p = await projet(page, 'Outil de suivi', 'OUTIL', 'builtin.phases', '', { chef_projet: CAMILLE });
  await p.passer(await p.creer('livrable', 'Note de cadrage', { responsable: CAMILLE }), 'valide');
  await p.decider('cadrage', 'Accord du Comité de suivi');
  for (const titre of ['Comparer trois outils', 'Reprendre les anciens tableaux', 'Former les équipes']) await p.passer(await p.creer('action', titre, { responsable: NADIA }), 'terminee');
  for (const titre of ['Une seule personne formée', 'Hausse du prix des licences']) await p.creer('risque', titre, { proprietaire: NADIA, probabilite: 'possible' });
  await p.decider('realisation', 'Outil ouvert à toutes les équipes');
  await p.decider('cloture', 'Rien ne reste à livrer');
}

/** « Refonte du site » : deux mois de vie, deux références, un changement accepté, et la semaine en cours à deux personnes. */
async function refonteDuSite(page: Page, auJour: AuJour): Promise<void> {
  await auJour(-43, '10:05', CAMILLE);
  const p = await projet(page, 'Refonte du site', 'SITE', 'builtin.phases', 'Remplacer le site actuel par un site plus simple, tenu à jour par les équipes.', {
    objectifs: 'Trouver une information en moins de trois clics.\nRépondre aux demandes en ligne, sans papier.',
    chef_projet: CAMILLE,
    date_debut: ouvre(-43),
    date_fin: ouvre(48),
    contexte: 'Le site actuel a huit ans et se lit mal sur un téléphone.',
    besoin: 'Un site clair, que chaque équipe met à jour elle-même.',
    enveloppe_budgetaire: 22_000,
  });
  await p.dater('cadrage', ouvre(-28));
  await p.dater('realisation', ouvre(8));
  await p.dater('cloture', ouvre(28));
  await p.passer(await p.creer('livrable', 'Note de cadrage', { responsable: CAMILLE, echeance: ouvre(-30) }), 'valide');

  await auJour(-28, '14:30', CAMILLE);
  await p.decider('cadrage', 'Accord du Comité de suivi');
  const pages = await p.creer('ligne_budgetaire', 'Création des pages', { categorie: 'prestation', montant_prevu: 14_000 });
  const hebergement = await p.creer('ligne_budgetaire', 'Hébergement', { categorie: 'logiciel', montant_prevu: 3_000, montant_engage: 2_800 });
  await p.creer('ligne_budgetaire', 'Formation', { categorie: 'prestation', montant_prevu: 2_000 });
  const charte = await p.creer('livrable', 'Charte graphique', { responsable: INES, echeance: ouvre(-4) });
  const guide = await p.creer('livrable', 'Guide de mise à jour', { responsable: HUGO, echeance: ouvre(6) });
  const action = (titre: string, qui: string, debut: number, fin: number) => p.creer('action', titre, { responsable: qui, debut: ouvre(debut), echeance: ouvre(fin) });
  const prestataire = await action('Choisir le prestataire', NADIA, -27, -14);
  const pagesActuelles = await action('Trier les pages actuelles', INES, -12, -4);
  const maquette = await action('Finir la maquette', CAMILLE, -8, -2);
  const acces = await action('Ouvrir les accès', HUGO, -4, 2);
  const textes = await action('Écrire les textes d’accueil', NADIA, -1, 4);
  const photos = await action('Choisir les photos', INES, 2, 6);
  await action('Relire toutes les pages', CAMILLE, 6, 11);
  const achat = await action('Acheter des photos', NADIA, -6, 3);
  const logos = await p.creer('decision', 'Changer de logo', { decideur: CAMILLE });
  const anglais = await p.creer('livrable', 'Version anglaise du site', { responsable: INES, echeance: ouvre(22) });
  await p.reference('Planning de départ');

  // Un changement accepté : dix jours de travail et 2 500 € de plus, puis la seconde référence.
  await auJour(-14, '11:15', CAMILLE);
  await p.passer(prestataire, 'terminee');
  await p.modifier(pages, { montant_engage: 14_000, montant_realise: 4_200 });
  await p.modifier(hebergement, { montant_realise: 2_800 });
  const rendezVous = await p.creer('changement', 'Prendre rendez-vous en ligne', { demandeur: NADIA, decideur: CAMILLE, impact_delai: 10, impact_cout: 2_500, urgence: 'normale' });
  await p.passer(rendezVous, 'en_instruction');
  await p.passer(rendezVous, 'approuvee', 'Accord du Comité de suivi');
  await p.creer('ligne_budgetaire', 'Prise de rendez-vous', { categorie: 'prestation', montant_prevu: 2_500 });
  await p.regler({ enveloppe_budgetaire: 24_500 });
  await p.dater('realisation', ouvre(18), ouvre(8));
  await p.dater('cloture', ouvre(38), ouvre(28));
  await p.modifier(guide, { echeance: ouvre(14) });
  await p.reference('Après le changement C-1', rendezVous);

  // La semaine en cours, à deux personnes.
  await auJour(-6, '09:40', NADIA);
  await p.supprimer(achat);
  await p.passer(pagesActuelles, 'en_cours');
  await auJour(-5, '16:10', CAMILLE);
  await p.passer(charte, 'valide');
  await p.supprimer(logos);
  await auJour(-4, '10:25', CAMILLE);
  await p.passer(maquette, 'en_cours');
  await auJour(-3, '14:05', NADIA);
  await p.creer('reunion', 'Comité de suivi', { date_reunion: ouvre(4), lieu: 'Salle 2' });
  await p.supprimer(anglais);
  await auJour(-2, '09:15', NADIA);
  await p.commenter(acces, 'Le prestataire attend toujours les codes.');
  await p.passer(acces, 'bloquee');
  await auJour(-1, '11:30', CAMILLE);
  await p.modifier(photos, { echeance: ouvre(8) });
  await p.creer('decision', 'Choisir l’outil de mesure des visites', {
    description: 'Savoir quelles pages servent vraiment.',
    date_limite: ouvre(5),
    options_etudiees: 'Outil libre : gratuit, à installer.\nOutil en ligne : prêt, payant.',
  });
  await auJour(-1, '15:50', NADIA);
  await p.passer(textes, 'en_cours');
}

/** Une méthode à étapes avec des durées : elle suggère la date du prochain jalon. */
const AMENAGEMENT = {
  ...structuredClone(phasesMethod),
  key: 'guide.amenagement',
  version: '1.0.0',
  name: 'Aménagement',
  // Un nom court pour le premier jalon : le planning des jalons tient dans l'image.
  phases: phasesMethod.phases.map((p) => ({ ...p, suggestedDurationDays: 21, ...(p.key === 'cadrage' && p.exit ? { exit: { ...p.exit, label: 'Plan accepté' } } : {}) })),
};

/** « Nouvel accueil » : la réalisation en cours, un jalon à moitié prêt. Rend le geste qui termine la dernière action. */
async function nouvelAccueil(page: Page, auJour: AuJour): Promise<() => Promise<unknown>> {
  await auJour(-25, '09:00', CAMILLE);
  await appelPont(page, 'methods.importDefinition', { definition: AMENAGEMENT });
  const p = await projet(page, 'Nouvel accueil', 'ACCUEIL', AMENAGEMENT.key, '', { chef_projet: CAMILLE });
  await p.dater('cadrage', ouvre(-10));
  await p.passer(await p.creer('livrable', 'Plan des lieux', { responsable: INES, echeance: ouvre(-11) }), 'valide');
  await auJour(-10, '15:00', CAMILLE);
  await p.decider('cadrage', 'Plan accepté par le Comité de suivi');
  await p.passer(await p.creer('livrable', 'Liste du mobilier', { responsable: HUGO, echeance: ouvre(-5) }), 'valide');
  await p.passer(await p.creer('action', 'Commander le mobilier', { responsable: HUGO, echeance: ouvre(-4) }), 'terminee');
  const peinture = await p.creer('action', 'Repeindre la salle', { responsable: HUGO, echeance: ouvre(3) });
  await p.passer(peinture, 'en_cours');
  return () => p.passer(peinture, 'terminee');
}

test('images du guide : tableau de bord, références, fiche, historique, étapes, jalon, clôture', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : l’horloge des essais ne peut pas y être décalée');
  test.setTimeout(150_000);
  const s = sandbox();
  const horloge = join(s.root, 'horloge.txt');
  const decaler = (n: number, heure: string): void => {
    const vise = new Date(`${ouvre(n)}T${heure}:00`).getTime();
    writeFileSync(horloge, String(n === 0 ? 0 : vise - Date.now()));
  };
  decaler(-62, '09:00');
  // `LANGUAGE` : une date vide s'écrit « jj/mm/aaaa », comme sur un ordinateur en français.
  const { app, page } = await launch(s, { env: { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: horloge, LANGUAGE: 'fr' } });
  const auJour: AuJour = async (n, heure, qui) => {
    decaler(n, heure);
    // L'horloge des essais se relit toutes les 50 ms.
    await new Promise((r) => setTimeout(r, 150));
    await appelPont(page, 'profile.update', { name: qui });
  };
  const photo = async (nom: string): Promise<void> => {
    await reposer(page);
    await photoGuide(page, nom);
  };
  try {
    await creerMesProjets(page);
    await page.locator('[data-recovery-offer]').getByRole('button', { name: 'Plus tard' }).click();
    for (const name of [NADIA, HUGO, INES]) await appelPont(page, 'people.add', { name });
    await outilDeSuivi(page, auJour);
    await refonteDuSite(page, auJour);
    const terminerAccueil = await nouvelAccueil(page, auJour);
    await auJour(0, '00:00', CAMILLE);
    await page.reload();
    // Un Espace de travail de trois mois sans sauvegarde le rappelle en haut de chaque écran.
    const sauvegarde = page.getByRole('button', { name: 'Me le rappeler dans 30 jours' });
    await sauvegarde.click();
    await expect(sauvegarde).toHaveCount(0);

    // Le tableau de bord d'un projet vivant.
    await ouvrirProjet(page, 'Refonte du site');
    await ongletProjet(page, 'Tableau de bord', { exact: true });
    const encart = (cle: string) => page.locator(`[data-cockpit="${cle}"]`);
    await expect(encart('blocages')).toContainText('Ouvrir les accès');
    await expect(encart('retards')).toContainText(/\d+ jours? de travail de retard|En retard/);
    await expect(encart('decisions')).toContainText('Choisir l’outil de mesure');
    await expect(encart('prochaine-reunion')).toContainText('Comité de suivi');
    await expect(encart('prochain-jalon')).toContainText('sur 2');
    await photo('img-tableau-bord');

    // L'export d'une liste filtrée : la question, ses deux réponses, le format.
    await ongletProjet(page, 'Actions', { exact: true });
    await page.getByTestId('kanban-filter-open').click();
    const filtre = page.getByRole('dialog', { name: 'Filtrer les éléments' });
    await filtre.locator('#kanban-filter-text').fill('pages');
    await filtre.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
    await expect(filtre).toBeHidden();
    await page.locator('[data-view-export]').click();
    const fenetreExport = page.getByRole('dialog', { name: /^Exporter la vue/ });
    await expect(fenetreExport.getByRole('group', { name: 'Que voulez-vous exporter ?' })).toBeVisible();
    await fenetreExport.getByRole('radio', { name: /^Seulement ce qui est affiché/ }).click();
    await photo('img-exporter-vue');
    await fenetreExport.getByRole('button', { name: 'Annuler' }).click();
    await expect(fenetreExport).toBeHidden();

    // Un statut refusé : ce qui manque est écrit sous le bouton.
    await ongletProjet(page, 'Registre des décisions', { exact: true });
    await page.getByRole('button', { name: /Choisir l’outil de mesure des visites/ }).first().click();
    const fiche = page.getByRole('dialog');
    await expect(fiche.getByText('Le champ « Décideur » doit être renseigné.')).toBeVisible();
    await expect(fiche.getByRole('button', { name: 'Enregistrer la décision' })).toBeDisabled();
    await expect(fiche.locator('[contenteditable="true"]').first()).toContainText('Savoir quelles pages');
    await photo('img-condition');
    await fermerFiche(fiche);

    // La Fiche projet, l'Historique, les éléments supprimés.
    await ongletProjet(page, 'Fiche projet', { exact: true });
    await expect(page.getByLabel('Objectifs')).toHaveValue(/trois clics/);
    // Le bouton d'enregistrement en bas de l'écran, entier.
    await page.getByRole('button', { name: 'Enregistrer la fiche' }).evaluate((el) => {
      const bouton = el as unknown as { style: { scrollMarginBottom: string }; scrollIntoView(o: { block: 'end' }): void };
      bouton.style.scrollMarginBottom = '16px';
      bouton.scrollIntoView({ block: 'end' });
    });
    await photo('img-fiche-projet');
    await ongletProjet(page, 'Historique', { exact: true });
    // Date et auteur : la partie locale suivait bien l'horloge reculée.
    await expect(page.getByRole('table', { name: 'Historique' }).getByRole('row').nth(1)).toContainText(/15:50.*Nadia Leroy/);
    await photo('img-historique');
    await ongletProjet(page, 'Éléments supprimés', { exact: true });
    await expect(page.getByTestId('trash').locator('tr[data-item-ref]')).toHaveCount(3);
    await photo('img-corbeille');

    // Deux références, et les écarts depuis la première.
    await ongletProjet(page, 'Références du planning', { exact: true });
    await page.getByRole('button', { name: 'Comparer à la référence n° 1' }).click();
    await expect(page.locator('[data-baseline="jalons"] [data-phase="realisation"]')).toContainText('jours de travail');
    await expect(page.locator('[data-baseline="budget"] [data-measure="planned"]')).toContainText('+2 500');
    await cadrer(page.getByRole('region', { name: 'Références du projet' }));
    await photo('img-references');

    // Les étapes : l'étape en cours, ce que son jalon attend, les dates prévues.
    await partie(page, 'Ma journée');
    await ouvrirProjet(page, 'Nouvel accueil');
    await ongletProjet(page, 'Étapes et jalons', { exact: true });
    const etape = page.getByRole('region', { name: /^Étape en cours/ });
    await expect(etape.getByText(/^Non rempli/)).toHaveCount(1);
    // Sous Windows, les lettres sont un peu plus hautes : le bouton peut commencer sous le bas de la fenêtre.
    const suggeree = page.getByRole('button', { name: 'Utiliser cette date pour le jalon « Fin de réalisation »' });
    await suggeree.scrollIntoViewIfNeeded();
    await expect(suggeree).toBeInViewport({ ratio: 1 });
    await photo('img-etapes');

    // Tout est rempli : le jalon se décide, avec une réserve.
    await terminerAccueil();
    await expect(etape.getByText(/^Non rempli/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Décider le jalon…' }).click();
    const jalon = page.getByRole('dialog', { name: /^Jalon «\s/ });
    await jalon.getByRole('radio', { name: 'Validé avec réserves' }).check();
    await jalon.getByRole('textbox', { name: 'Réserves' }).fill('Remplacer le plan affiché à l’entrée.');
    await jalon.getByLabel('Commentaire').fill('Accord du Comité de suivi : l’accueil peut ouvrir.');
    await photo('img-jalon-decision');
    await jalon.getByRole('button', { name: 'Annuler' }).click();
    await expect(jalon).toBeHidden();

    // La clôture : la décision et le bilan, avec ce qui reste ouvert.
    await partie(page, 'Ma journée');
    await ouvrirProjet(page, 'Outil de suivi');
    await ongletProjet(page, 'Fiche projet', { exact: true });
    const cloture = page.getByRole('region', { name: 'Clôture du projet' });
    await expect(cloture).toContainText('Aucune action ne reste ouverte.');
    await cadrer(cloture);
    await cloture.getByRole('button', { name: 'Clôturer le projet…' }).click();
    const fin = page.getByRole('dialog', { name: 'Clôturer le projet' });
    await fin.getByLabel('Bilan de clôture').fill('L’outil sert à toutes les équipes depuis un mois. À refaire : former deux personnes dès le début.');
    await photo('img-cloture');
  } finally {
    await app.close().catch(() => undefined);
  }
});
