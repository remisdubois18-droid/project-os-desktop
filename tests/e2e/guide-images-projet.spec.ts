/**
 * Images du guide, chapitre 4 (`docs/guide/04-projets-vues.md`) : la liste des actions, la fiche d'une action, les gestes en lot, l'arbre,
 * les points d'avancement et les automatismes d'un projet. L'exemple est préparé par le pont ; chaque écran est ouvert comme une personne.
 */
import { expect, test } from '@playwright/test';
import type { LabelState } from '../../src/core/contracts/api/labels';
import type { Item } from '../../src/core/contracts/entities';
import { addDays } from '../../src/core/domain/dates';
import { launch, sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';
import { cadrer, CAMILLE, creerMesProjets, HUGO, INES, jour, NADIA, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';
import { cocher } from './helpers/cocher';

/** Jour à `n` jours d'aujourd'hui ; un samedi ou un dimanche devient le vendredi d'avant. */
const jourOuvre = (n: number): string => {
  const jourSemaine = new Date(`${jour(n)}T00:00:00Z`).getUTCDay();
  return addDays(jour(n), jourSemaine === 6 ? -1 : jourSemaine === 0 ? -2 : 0);
};

interface Tache {
  titre: string;
  qui: string;
  debut: number;
  fin: number;
  priorite?: 'basse' | 'haute';
  statut?: 'en_cours' | 'terminee';
  description?: string;
  sous?: readonly Tache[];
}

const SITE: readonly Tache[] = [
  { titre: 'Écrire le cahier des charges', qui: CAMILLE, debut: -30, fin: -16, priorite: 'haute', statut: 'terminee' },
  { titre: 'Choisir le prestataire', qui: NADIA, debut: -15, fin: -4, priorite: 'haute', statut: 'en_cours' },
  { titre: 'Dessiner les maquettes', qui: HUGO, debut: -2, fin: 5, statut: 'en_cours' },
  {
    titre: 'Préparer les contenus',
    qui: CAMILLE,
    debut: -6,
    fin: 12,
    priorite: 'haute',
    statut: 'en_cours',
    description: 'Reprendre les textes du site actuel et garder seulement ce qui sert encore.\n\nChaque page a une personne qui la relit avant la mise en ligne.',
    sous: [
      { titre: 'Trier les pages actuelles', qui: INES, debut: -6, fin: -1, statut: 'terminee' },
      { titre: 'Écrire la page d’accueil', qui: CAMILLE, debut: -1, fin: 6, statut: 'en_cours' },
      { titre: 'Faire relire les textes', qui: INES, debut: 7, fin: 11, priorite: 'basse' },
    ],
  },
  { titre: 'Mettre le site en ligne', qui: NADIA, debut: 27, fin: 28, priorite: 'haute' },
];

const ACCUEIL: readonly Tache[] = [
  {
    titre: 'Concevoir',
    qui: CAMILLE,
    debut: -20,
    fin: 5,
    statut: 'en_cours',
    sous: [
      { titre: 'Recueillir les besoins', qui: CAMILLE, debut: -20, fin: -8, statut: 'terminee' },
      { titre: 'Choisir les couleurs', qui: NADIA, debut: -7, fin: 5, statut: 'en_cours' },
    ],
  },
  {
    titre: 'Aménager',
    qui: HUGO,
    debut: -10,
    fin: 26,
    priorite: 'haute',
    statut: 'en_cours',
    sous: [
      { titre: 'Commander les meubles', qui: HUGO, debut: -10, fin: -3, statut: 'terminee' },
      { titre: 'Repeindre la salle', qui: HUGO, debut: 8, fin: 16 },
      { titre: 'Poser les panneaux', qui: INES, debut: 18, fin: 26 },
    ],
  },
  { titre: 'Ouvrir au public', qui: NADIA, debut: 32, fin: 33, priorite: 'haute' },
];

test('images du guide : la liste, la fiche, les gestes en lot, l’arbre, les points d’avancement, les automatismes', async () => {
  test.setTimeout(120_000);
  const { app, page } = await launch(sandbox());
  try {
    await creerMesProjets(page);
    for (const name of [NADIA, HUGO, INES]) await appelPont(page, 'people.add', { name });

    const crees = new Map<string, string>();
    const creer = async (projectId: string, taches: readonly Tache[], parentId?: string): Promise<void> => {
      for (const t of taches) {
        const fields = { responsable: t.qui, debut: jourOuvre(t.debut), echeance: jourOuvre(t.fin), priorite: t.priorite ?? 'normale', description: t.description ?? null };
        const fait = await appelPont<Item>(page, 'items.create', { projectId, typeKey: 'action', title: t.titre, fields, ...(parentId ? { parentId } : {}) });
        if (t.statut) await appelPont(page, 'items.transition', { id: fait.id, rev: fait.rev, to: t.statut });
        crees.set(t.titre, fait.id);
        await creer(projectId, t.sous ?? [], fait.id);
      }
    };
    const projet = (name: string) => appelPont<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.simple', fields: {} });
    const site = await projet('Refonte du site');
    const accueil = await projet('Nouvel accueil');
    await creer(site.id, SITE);
    await creer(accueil.id, ACCUEIL);

    const contenus = crees.get('Préparer les contenus')!;
    const attend = (fromId: string, toId: string) => appelPont(page, 'links.create', { projectId: site.id, fromId, toId, kind: 'depends_on' });
    await attend(contenus, crees.get('Dessiner les maquettes')!);
    await attend(crees.get('Mettre le site en ligne')!, contenus);
    await appelPont(page, 'comment.add', { itemId: contenus, text: 'Hugo Bernard montre une première maquette cette semaine.' });
    await appelPont(page, 'report.create', { projectId: site.id, reportDate: jourOuvre(-14), weather: 'good', weatherNote: 'Le cahier des charges est écrit. Trois prestataires ont répondu.' });

    // La liste des actions, puis plusieurs lignes choisies.
    await page.reload();
    await ouvrirProjet(page, 'Refonte du site');
    await ongletProjet(page, 'Actions', { exact: true });
    const ligne = (titre: string) => page.getByRole('row').filter({ hasText: titre });
    await expect(ligne('Mettre le site en ligne')).toBeVisible();
    await expect(ligne('Choisir le prestataire')).toContainText('de retard');
    await reposer(page);
    await photoGuide(page, 'img-liste-actions');

    for (const titre of ['Dessiner les maquettes', 'Faire relire les textes', 'Mettre le site en ligne']) {
      // La case de gauche paraît au passage de la souris.
      await ligne(titre).hover();
      await ligne(titre).getByRole('checkbox', { name: /^Choisir/ }).check();
    }
    const gestes = page.getByTestId('list-bulk');
    await expect(gestes).toContainText('3 lignes choisies');
    await reposer(page);
    await photoGuide(page, 'img-actions-lot');
    await gestes.getByRole('button', { name: 'Ne plus choisir' }).click();

    // Un bloc de cases choisi à la souris, puis les conditions d'un filtre et une couleur selon la priorité.
    const caseDe = (titre: string, champ: string) => ligne(titre).locator(`[data-cell$=" ${champ}"]`);
    await caseDe('Dessiner les maquettes', 'responsable').hover();
    await page.mouse.down();
    await caseDe('Écrire la page d’accueil', 'priorite').hover();
    await page.mouse.up();
    await expect(page.getByTestId('list-block')).toContainText('cases choisies');
    await page.mouse.move(0, 0);
    await photoGuide(page, 'img-bloc-cases');
    await page.keyboard.press('Escape');
    const reglage = page.getByRole('dialog');
    const fermerReglage = () => reglage.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    await page.getByTestId('kanban-filter-open').click();
    await reglage.getByRole('button', { name: 'Ajouter une condition' }).click();
    await reglage.getByLabel('Condition 1 : information').selectOption({ label: 'Titre' });
    await reglage.getByLabel('Condition 1 : valeur').fill('page');
    await reglage.getByRole('button', { name: 'Ajouter une condition' }).click();
    await reglage.getByLabel('Condition 2 : information').selectOption({ label: 'Priorité' });
    await reglage.getByRole('checkbox', { name: 'Haute', exact: true }).check();
    await reglage.getByLabel('Garder ce qui remplit').selectOption('any');
    await cadrer(reglage.getByText('Conditions sur les autres informations'));
    await reposer(page);
    await photoGuide(page, 'img-conditions');
    await fermerReglage();
    await page.getByTestId('kanban-filter-clear').click();
    await page.getByTestId('item-colors-open').click();
    await reglage.getByRole('button', { name: 'Ajouter une couleur' }).click();
    await cocher(reglage.getByRole('radio', { name: 'Rouge' }));
    await reglage.getByRole('button', { name: 'Ajouter une condition' }).click();
    await reglage.getByLabel('Condition 1 : information').selectOption({ label: 'Priorité' });
    await reglage.getByRole('checkbox', { name: 'Haute', exact: true }).check();
    await fermerReglage();
    await expect(page.getByTestId('item-colors-legend')).toContainText('Priorité est Haute');
    await reposer(page);
    await photoGuide(page, 'img-couleurs');
    await page.getByTestId('item-colors-open').click();
    await reglage.getByRole('button', { name: 'Retirer la couleur Rouge' }).click();
    await fermerReglage();

    // La fiche d'une action : le haut, puis ses sous-éléments et ce qu'elle attend, plus bas. L'étiquette vient après les photos de la liste.
    const { labels } = await appelPont<LabelState>(page, 'label.create', { projectId: site.id, name: 'Textes', color: 'vert' });
    await appelPont(page, 'label.attach', { itemId: contenus, labelId: labels[0]!.id });
    await expect(ligne('Préparer les contenus')).toContainText('Textes');
    await ligne('Préparer les contenus').getByRole('button', { name: 'Préparer les contenus' }).click();
    const fiche = page.getByRole('dialog');
    await expect(fiche.getByText('Hugo Bernard montre une première maquette')).toBeVisible();
    await expect(fiche.getByTestId('wbs-progress')).toContainText('1 sur 3');
    // L'éditeur de la description s'ouvre après la fiche.
    await expect(fiche.locator('#item-f-description [contenteditable="true"]')).toContainText('Reprendre les textes');
    await reposer(page);
    await photoGuide(page, 'img-fiche-action');
    await cadrer(fiche.getByTestId('wbs-section'));
    await expect(fiche.getByTestId('item-links')).toContainText('Dessiner les maquettes');
    await expect(fiche.getByTestId('item-links')).toContainText('Mettre le site en ligne');
    await photoGuide(page, 'img-fiche-decoupage');
    await fermerFiche(fiche);

    // Un point d'avancement en cours d'écriture, avec une pièce ; le point précédent est dessous.
    await appelPont(page, 'documents.createPage', { projectId: site.id, typeKey: 'document', title: 'Réponses des prestataires', blocks: [{ kind: 'text', text: 'Trois réponses reçues.' }], fields: { redacteur: CAMILLE } });
    await ongletProjet(page, 'Points d’avancement', { exact: true });
    const points = page.getByTestId('reports-tab');
    await page.getByRole('button', { name: '+ Point d’avancement' }).click();
    const formulaire = page.getByRole('form', { name: 'Enregistrer le point' });
    await formulaire.getByRole('radio', { name: 'À surveiller' }).check();
    await formulaire.getByLabel('Commentaire').fill('Le choix du prestataire a pris du retard. Les maquettes avancent comme prévu.');
    await formulaire.getByRole('checkbox', { name: /Réponses des prestataires/ }).check();
    await expect(points).toContainText('Trois prestataires ont répondu.');
    await reposer(page);
    await photoGuide(page, 'img-points-avancement');
    await formulaire.getByRole('button', { name: 'Enregistrer le point' }).click();
    await expect(formulaire).toBeHidden();
    await expect(points).toContainText('Les maquettes avancent comme prévu.');

    // Les automatismes : deux modèles prêts ajoutés, et leur effet.
    await ongletProjet(page, 'Automatismes', { exact: true });
    const automatismes = page.getByTestId('flows');
    await appelPont(page, 'items.create', { projectId: site.id, typeKey: 'action', title: 'Choisir les photos', fields: { responsable: NADIA } });
    for (const modele of ['Donner une échéance de 7 jours à ce qui n’en a pas', 'Me prévenir 3 jours avant une échéance']) {
      await automatismes.getByRole('button', { name: modele }).click();
      const fenetre = page.getByRole('dialog', { name: 'Nouvel automatisme' });
      if (modele.startsWith('Donner')) {
        // Une action sans échéance : l'essai dit ce qu'il ferait, rien n'est changé.
        await fenetre.getByRole('button', { name: 'Essayer sans rien changer' }).click();
        await expect(fenetre.getByTestId('flow-trial')).toContainText('Il agirait sur 1 élément');
        await cadrer(fenetre.getByTestId('flow-trial'));
        await reposer(page);
        await photoGuide(page, 'img-essai-automatisme', { plis: false });
      }
      await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
      await expect(fenetre).toHaveCount(0);
    }
    await expect(automatismes.locator('[data-flow]')).toHaveCount(2);
    await appelPont(page, 'items.create', { projectId: site.id, typeKey: 'action', title: 'Vérifier les liens entre les pages', fields: { responsable: INES } });
    await expect(automatismes.locator('[data-flow-run="done"]').filter({ hasText: 'Vérifier les liens entre les pages' })).toBeVisible();
    await reposer(page);
    await photoGuide(page, 'img-automatismes');

    // L'arbre d'un projet découpé en étapes de travail.
    await ouvrirProjet(page, 'Nouvel accueil');
    await ongletProjet(page, 'Actions', { exact: true });
    await page.getByRole('radiogroup', { name: 'Affichage de la liste' }).getByRole('radio', { name: 'Arbre' }).check();
    const arbre = page.getByRole('treegrid', { name: 'Découpage du projet' });
    await expect(arbre.getByRole('row').filter({ hasText: 'Ouvrir au public' })).toBeVisible();
    // À la taille de départ de la fenêtre, les noms et les dates passent à la ligne : le menu de gauche se masque par son bouton.
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await reposer(page);
    await photoGuide(page, 'img-arbre');
  } finally {
    await app.close();
  }
});
