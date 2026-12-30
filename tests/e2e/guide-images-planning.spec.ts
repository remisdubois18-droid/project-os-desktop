/**
 * Images du guide, chapitres 19 (Kanban) et 20 (Planning et calendrier) : le Kanban, ses lignes et son filtre ; la frise, le Gantt et le plan
 * de l'équipe ; le calendrier du mois. L'exemple est préparé par le pont, en jours de travail comptés de la semaine en cours.
 */
import { expect, test } from '@playwright/test';
import type { BoardViewConfig } from '../../src/core/contracts/api/boards';
import type { WorkcalState } from '../../src/core/contracts/api/workcal';
import type { Item } from '../../src/core/contracts/entities';
import { DEFAULT_DISPLAY } from '../../src/core/domain/board-display';
import { weekOf } from '../../src/core/domain/calendar-weeks';
import { addDays } from '../../src/core/domain/dates';
import { shiftWorkdays } from '../../src/core/domain/link-timing';
import { calendarFor, calendarsOf } from '../../src/core/domain/workcal-resolve';
import { isoToday, launch, sandbox } from './app';
import { ouvrirAffichage } from './helpers/affichage-planning';
import { setPersonCapacity } from './helpers/capacite';
import { ouvrirProjet, partie } from './helpers/espaces';
import { CAMILLE, creerMesProjets, HUGO, INES, NADIA, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';

interface Tache {
  titre: string;
  qui: string;
  /** Jours de travail : 0 est le premier de la semaine en cours, -1 le dernier de la semaine d'avant. */
  debut: number;
  fin: number;
  statut?: 'en_cours' | 'terminee';
  priorite?: 'basse' | 'haute';
  /** Part déjà faite, en %. */
  fait?: number;
  /** Titres des tâches attendues, plus haut dans la liste. */
  apres?: readonly string[];
  etiquette?: 'Achats' | 'Travaux' | 'Urgent';
}

/** Un chemin critique du cahier des charges à la formation de l'équipe, un retard, et trois tâches de Nadia qui se chevauchent. */
const SITE: readonly Tache[] = [
  { titre: 'Écrire le cahier des charges', qui: CAMILLE, debut: -10, fin: -6, statut: 'terminee', fait: 100 },
  { titre: 'Choisir le prestataire', qui: CAMILLE, debut: -5, fin: -1, statut: 'terminee', fait: 100, apres: ['Écrire le cahier des charges'] },
  { titre: 'Trier les pages', qui: INES, debut: -5, fin: -2, statut: 'en_cours', fait: 70, apres: ['Écrire le cahier des charges'] },
  { titre: 'Dessiner les maquettes', qui: NADIA, debut: 0, fin: 4, statut: 'en_cours', fait: 40, apres: ['Choisir le prestataire'] },
  { titre: 'Rédiger les contenus', qui: NADIA, debut: 2, fin: 7, apres: ['Trier les pages'] },
  { titre: 'Choisir les photos', qui: NADIA, debut: 3, fin: 7 },
  { titre: 'Développer les pages', qui: HUGO, debut: 5, fin: 13, apres: ['Dessiner les maquettes'] },
  { titre: 'Relire les contenus', qui: CAMILLE, debut: 8, fin: 12, apres: ['Rédiger les contenus', 'Choisir les photos'] },
  { titre: 'Faire les essais', qui: INES, debut: 14, fin: 19, apres: ['Développer les pages', 'Relire les contenus'] },
  { titre: 'Former l’équipe', qui: CAMILLE, debut: 14, fin: 22, apres: ['Développer les pages'] },
];

const ACCUEIL: readonly Tache[] = [
  { titre: 'Prévenir les visiteurs', qui: CAMILLE, debut: 5, fin: 6, etiquette: 'Urgent' },
  { titre: 'Poser la signalétique', qui: HUGO, debut: 8, fin: 9, etiquette: 'Travaux' },
  { titre: 'Écrire le mode d’emploi', qui: NADIA, debut: 6, fin: 8, priorite: 'basse' },
  { titre: 'Comparer les devis', qui: CAMILLE, debut: -6, fin: -2, statut: 'en_cours', priorite: 'haute', etiquette: 'Achats' },
  { titre: 'Repeindre la salle', qui: HUGO, debut: -1, fin: 5, statut: 'en_cours', etiquette: 'Travaux' },
  { titre: 'Valider le plan des lieux', qui: NADIA, debut: 0, fin: 6, statut: 'en_cours', etiquette: 'Urgent' },
  { titre: 'Recueillir les besoins', qui: CAMILLE, debut: -10, fin: -7, statut: 'terminee' },
  { titre: 'Choisir les couleurs', qui: HUGO, debut: -8, fin: -5, statut: 'terminee', etiquette: 'Travaux' },
];
const ETIQUETTES = [
  ['Achats', 'violet'],
  ['Travaux', 'bleu'],
  ['Urgent', 'rouge'],
] as const;

test('images du guide : le Kanban, ses lignes et son filtre, la frise, le Gantt, le plan de l’équipe, le calendrier', async () => {
  test.setTimeout(150_000);
  const { app, page } = await launch(sandbox());
  try {
    await creerMesProjets(page);
    for (const name of [NADIA, HUGO, INES]) await appelPont(page, 'people.add', { name });

    const { monday } = weekOf(isoToday());
    const { calendar } = calendarFor(null, calendarsOf(await appelPont<WorkcalState>(page, 'workcal.get')));
    const jour = (n: number): string => (n >= 0 ? shiftWorkdays(calendar, addDays(monday, -1), n + 1) : shiftWorkdays(calendar, monday, n))!;
    /** Une date réelle n'est jamais après aujourd'hui. */
    const reel = (n: number): string => (jour(n) < isoToday() ? jour(n) : isoToday());
    const absence = (name: string, du: number, au: number) =>
      appelPont(page, 'workcal.setPerson', { account: null, name, rhythms: [], off: [{ from: jour(du), to: jour(au), part: 'day' }], worked: [] });
    await absence(HUGO, 15, 16);
    await absence(INES, -1, -1);

    const lier = (projectId: string, id: string, attendue: string) => appelPont(page, 'links.create', { projectId, fromId: id, toId: attendue, kind: 'depends_on' });
    const creer = async (projectId: string, taches: readonly Tache[]): Promise<Map<string, string>> => {
      const crees = new Map<string, string>();
      for (const t of taches) {
        const fields = { responsable: t.qui, debut: jour(t.debut), echeance: jour(t.fin), priorite: t.priorite ?? 'normale' };
        const { id, rev } = await appelPont<Item>(page, 'items.create', { projectId, typeKey: 'action', title: t.titre, fields });
        if (t.statut) await appelPont(page, 'items.transition', { id, rev, to: t.statut });
        if (t.fait) await appelPont(page, 'items.setProgress', { id, percentComplete: t.fait, actualStart: reel(t.debut), actualEnd: t.fait === 100 ? reel(t.fin) : null });
        for (const titre of t.apres ?? []) await lier(projectId, id, crees.get(titre)!);
        crees.set(t.titre, id);
      }
      return crees;
    };
    const projet = async (name: string) => (await appelPont<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.simple', fields: {} })).id;

    const site = await projet('Refonte du site');
    const taches = await creer(site, SITE);
    const jalon = await appelPont<Item>(page, 'items.create', { projectId: site, typeKey: 'mise_en_production', title: 'Mise en ligne', fields: { debut: jour(20), responsable_bascule: CAMILLE } });
    await lier(site, jalon.id, taches.get('Faire les essais')!);
    for (const n of [-7, 3, 13]) await appelPont(page, 'items.create', { projectId: site, typeKey: 'reunion', title: 'Comité de suivi', fields: { date_reunion: jour(n) } });

    const accueil = await projet('Nouvel accueil');
    const cartes = await creer(accueil, ACCUEIL);
    const etiquettes = new Map<string, string>();
    for (const [name, color] of ETIQUETTES) {
      const { labels } = await appelPont<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId: accueil, name, color });
      etiquettes.set(name, labels.find((l) => l.name === name)!.id);
    }
    for (const t of ACCUEIL) if (t.etiquette) await appelPont(page, 'label.attach', { itemId: cartes.get(t.titre)!, labelId: etiquettes.get(t.etiquette)! });
    for (const text of ['Protéger le sol', 'Passer la première couche', 'Passer la seconde couche']) await appelPont(page, 'checklist.add', { itemId: cartes.get('Repeindre la salle')!, text });
    // Trois colonnes, dont une limitée : les colonnes qui ne servent pas sont archivées.
    const tableau = { projectId: accueil, viewKey: 'kanban' };
    const { columns } = await appelPont<{ columns: { id: string; label: string }[] }>(page, 'board.get', tableau);
    const colonne = (nom: string): string => columns.find((c) => c.label === nom)!.id;
    const limiter = (limit: number | null) => appelPont(page, 'board.setLimit', { ...tableau, columnKey: colonne('En cours'), limit });
    await limiter(5);
    for (const nom of ['Bloquée', 'Annulée']) await appelPont(page, 'board.archiveColumn', { ...tableau, id: colonne(nom) });

    // Le Kanban, puis une ligne par personne.
    await page.reload();
    await ouvrirProjet(page, 'Nouvel accueil');
    await ongletProjet(page, 'Kanban', { exact: true });
    const carte = page.locator('[data-item-ref]');
    await expect(carte).toHaveCount(8);
    await expect(page.locator('[data-column-id]')).toHaveCount(3);
    await reposer(page);
    await photoGuide(page, 'img-kanban');
    await page.getByTestId('kanban-display-open').click();
    const affichage = page.getByRole('dialog', { name: 'Affichage du tableau' });
    await affichage.getByTestId('kanban-display-lanes').selectOption({ label: 'Responsable' });
    await affichage.getByTestId('kanban-display-compact').check();
    await affichage.getByRole('button', { name: 'Fermer' }).last().click();
    await expect(affichage).toBeHidden();
    await expect(page.getByRole('group', { name: NADIA, exact: true }).locator('[data-item-ref]')).toHaveCount(2);
    await reposer(page);
    await photoGuide(page, 'img-kanban-lignes');

    // Le filtre, repris d'un affichage gardé ; sans limite, le haut de la colonne dit « 2 sur 3 ».
    await limiter(null);
    const garder = (name: string, config: BoardViewConfig) => appelPont(page, 'board.saveView', { ...tableau, name, config });
    const filtre = { text: '', labelIds: [], noLabel: false, people: [], noPerson: false, due: [], done: 'all' as const, mine: false };
    await garder('Retards par personne', { display: { ...DEFAULT_DISPLAY, lanes: 'person' }, filter: { ...filtre, due: ['late'] } });
    await garder('Travaux et achats', { display: DEFAULT_DISPLAY, filter: { ...filtre, labelIds: [etiquettes.get('Travaux')!, etiquettes.get('Achats')!] } });
    await page.getByTestId('kanban-views').getByRole('button', { name: 'Travaux et achats' }).click();
    await expect(page.getByTestId('kanban-filter-banner')).toContainText('4 cartes masquées par le filtre');
    await expect(page.getByLabel('Colonne En cours', { exact: true })).toContainText('2 sur 3');
    await expect(carte).toHaveCount(4);
    await reposer(page);
    await photoGuide(page, 'img-kanban-filtre');

    // Le planning : la frise et le Gantt, en semaines pour tout voir, puis le plan de l'équipe.
    await partie(page, 'Ma journée');
    await ouvrirProjet(page, 'Refonte du site');
    await ongletProjet(page, 'Planning', { exact: true });
    await expect(page.locator('[data-item-ref]')).toHaveCount(11);
    const presentation = page.getByTestId('planning-switch');
    const gantt = page.getByRole('region', { name: 'Diagramme de Gantt' });
    await presentation.getByText('Gantt', { exact: true }).click();
    await page.getByTestId('gantt-scale-select').selectOption({ label: 'Par semaine' });
    for (let n = 0; n < 5; n++) await page.getByRole('separator', { name: 'Largeur du tableau du planning' }).press('ArrowLeft');
    // Passer par la frise retire l'annonce de l'échelle ; le Gantt garde ses réglages.
    await presentation.getByText('Frise', { exact: true }).click();
    await ouvrirAffichage(page);
    await page.getByRole('radiogroup', { name: 'Échelle du temps' }).getByRole('radio', { name: 'Par semaine' }).check();
    await page.getByTestId('timeline-display').click();
    await expect(page.getByTestId('timeline-display')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('[data-item-ref]')).toHaveCount(11);
    await reposer(page);
    await photoGuide(page, 'img-frise');
    await presentation.getByText('Gantt', { exact: true }).click();
    await expect(gantt).toHaveAttribute('data-scale', 'week');
    await expect(gantt.locator('[data-pos-critical]')).toHaveCount(11);
    await expect(gantt.locator('[data-pos-critical="true"]')).toHaveCount(5);
    await page.getByTestId('gantt-today').click();
    await reposer(page);
    await photoGuide(page, 'img-gantt');
    // Ce que le Gantt sait dire : le planning vérifié, la chance de tenir la date, une variante comparée, la charge des personnes.
    const plusDuGantt = async (geste: string) => {
      await page.getByTestId('plan-analyse').click();
      await page.getByTestId(geste).click();
    };
    const fenetre = page.getByRole('dialog');
    const fermer = async () => {
      await fenetre.getByRole('button', { name: 'Fermer', exact: true }).last().click();
      await expect(fenetre).toHaveCount(0);
    };
    await plusDuGantt('gantt-check');
    await expect(fenetre).toContainText('à regarder');
    await reposer(page);
    await photoGuide(page, 'img-verifier-planning', { plis: false });
    await fermer();
    await plusDuGantt('gantt-chance');
    await expect(page.getByTestId('chance-answer')).toContainText('de chances de finir au plus tard le');
    await expect(page.locator('[data-chart="chance-fins"]')).toHaveAttribute('data-chart-status', 'ready');
    await reposer(page);
    await photoGuide(page, 'img-chance');
    await fermer();
    await page.getByTestId('plan-variants').click();
    await page.getByTestId('plan-variant-new').click();
    await page.getByLabel('Nom de la variante').fill('Développement plus tard');
    await page.getByTestId('variant-name-save').click();
    await expect(page.getByTestId('variant-summary')).toHaveText('Aucun changement pour l’instant.');
    const barre = page.locator(`.wx-bar[data-task-id=":${taches.get('Développer les pages')!}"]`);
    await barre.scrollIntoViewIfNeeded();
    const place = (await barre.boundingBox())!;
    await page.mouse.move(place.x + place.width / 2, place.y + place.height / 2);
    await page.mouse.down();
    await page.mouse.move(place.x + place.width / 2 + 60, place.y + place.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect(page.getByTestId('variant-summary')).toContainText(/\d+ changements/);
    await page.getByTestId('variant-open-compare').click();
    await expect(page.getByTestId('variant-compare').locator('tbody tr').first()).toBeVisible();
    await reposer(page);
    await photoGuide(page, 'img-variante');
    await fermer();
    await page.getByTestId('variant-close').click();
    for (const name of [CAMILLE, NADIA, HUGO, INES]) await setPersonCapacity(page, name, 5);
    for (const t of SITE) {
      if (t.statut === 'terminee') continue;
      const { id, rev } = await appelPont<Item>(page, 'items.get', { id: taches.get(t.titre)! });
      await appelPont(page, 'items.update', { id, rev, fields: { charge: t.fin - t.debut + 1 } });
    }
    await plusDuGantt('gantt-load');
    await expect(page.getByTestId('plan-load-title')).toContainText('surcharge');
    await page.getByTestId('gantt-today').click();
    await reposer(page);
    await photoGuide(page, 'img-charge-gantt');
    await plusDuGantt('gantt-load');
    await presentation.getByText('Réseau', { exact: true }).click();
    await expect(page.locator('[data-network-box]')).toHaveCount(11);
    await page.getByRole('button', { name: 'Tout afficher' }).click();
    await reposer(page);
    await photoGuide(page, 'img-reseau');
    await presentation.getByText('Équipe', { exact: true }).click();
    await expect(page.getByRole('region', { name: NADIA, exact: true })).toContainText('j à plusieurs tâches');
    await expect(page.getByRole('region', { name: INES, exact: true })).toContainText('1 tâche en retard');
    await reposer(page);
    await photoGuide(page, 'img-planning-equipe');

    // Le calendrier du mois.
    await ongletProjet(page, 'Calendrier', { exact: true });
    const caseDu = (date: string) => page.locator(`td[data-date="${date}"]`);
    await expect(caseDu(isoToday())).toBeVisible();
    // La première semaine d'un mois, le retard et l'absence sont sur la page du mois d'avant.
    if ((await caseDu(jour(-2)).count()) === 0) await page.getByRole('button', { name: 'Mois précédent' }).click();
    await expect(caseDu(jour(-2))).toContainText(/\d+ jours? de travail de retard|En retard/);
    await expect(caseDu(jour(-1))).toContainText(`${INES} ne travaille pas`);
    await reposer(page);
    await photoGuide(page, 'img-calendrier');
  } finally {
    await app.close();
  }
});
