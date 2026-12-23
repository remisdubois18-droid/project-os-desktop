/**
 * TL3 — filtres complets du Kanban et filtre gardé pendant la session (UC-16 partiel ; D-66, D-84). Le filtre ne change aucune
 * donnée : le Journal du projet et les marques « Terminé » sont les mêmes avant et après. Il est gardé tant que l'application reste
 * ouverte et que la personne reste dans le projet (autre vue, fiche ouverte), et oublié en ouvrant un autre projet, sous un autre
 * compte (dès le premier rendu) et à la relance. Les cases du filtre se pilotent par clic puis attente de l'état.
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { isoToday, launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const shown = (page: Page) => page.locator('.kanban-card .ref').allTextContents();
const banner = (page: Page) => page.getByTestId('kanban-filter-banner');
const eventsOf = async (page: Page, projectId: string) => (await api<unknown[]>(page, 'history.list', { projectId, limit: 500 })).length;
const doneRowsOf = (page: Page, projectId: string) => api<unknown>(page, 'board.getDone', { projectId });

const filterOpen = async (page: Page) => {
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: 'Filtrer les cartes' });
  await expect(dlg).toBeVisible();
  return dlg;
};
const filterClose = async (page: Page) => {
  await page.getByRole('dialog', { name: 'Filtrer les cartes' }).locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByRole('dialog', { name: 'Filtrer les cartes' })).toBeHidden();
};
/** Coche ou décoche une case du filtre : on clique puis on attend l'état (jamais `check()` ni `uncheck()`). */
const setBox = async (page: Page, id: string, on: boolean) => {
  const box = page.getByTestId(id);
  if ((await box.isChecked()) !== on) await box.click();
  if (on) await expect(box).toBeChecked();
  else await expect(box).not.toBeChecked();
};
/** Ouvre la fenêtre, applique `fn`, la ferme et rend les cartes affichées. */
async function withFilter(page: Page, fn: (dlg: ReturnType<Page['getByRole']>) => Promise<void>) {
  const dlg = await filterOpen(page);
  await fn(dlg);
  await filterClose(page);
}
const clearAll = async (page: Page) => {
  if ((await banner(page).count()) > 0) await page.getByTestId('kanban-filter-clear').click();
  await expect(banner(page)).toHaveCount(0);
};

async function start(s: Sandbox) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Filtres');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Filtres'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  return { app, page };
}

async function createBoard(page: Page, name: string, cards: { title: string; fields?: Record<string, string> }[]) {
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
  for (const c of cards) await api(page, 'items.create', { projectId, typeKey: 'carte', title: c.title, fields: c.fields ?? {} });
  return projectId;
}

test('filtres complets : mots, échéances, mes cartes, terminées ; gardé d’une vue à l’autre, oublié ailleurs ; aucune écriture', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const today = isoToday();
  const projectId = await createBoard(page, 'Plan d’été', [
    { title: 'Rapport budget annuel', fields: { responsable: 'Camille', echeance: addDays(today, -5) } }, // C-1 : échéance passée
    { title: 'Budget prévisionnel', fields: { responsable: 'Alex', echeance: addDays(today, 40) } }, // C-2 : loin
    { title: 'Réunion équipe', fields: { responsable: 'Camille', echeance: today } }, // C-3 : aujourd'hui
    { title: 'Rapport sans date', fields: { description: 'chiffrage détaillé' } }, // C-4 : sans échéance, description
    { title: 'Livrer le lot', fields: { echeance: addDays(today, 3) } }, // C-5 : dans les 7 jours
  ]);
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(5);
  const eventsBefore = await eventsOf(page, projectId);

  // 1. Plusieurs mots : tous requis, ordre libre, sans casse ni accents, dans le titre, la référence et la description.
  await withFilter(page, async (dlg) => {
    await expect(dlg).toContainText('Mots (titre, référence ou description)');
    await dlg.locator('#kanban-filter-text').fill('rapport  budget');
  });
  await expect.poll(() => shown(page)).toEqual(['C-1']);
  await expect(banner(page)).toContainText('4 cartes masquées par le filtre');
  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('BUDGET rapport'));
  await expect.poll(() => shown(page)).toEqual(['C-1']);
  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('reunion'));
  await expect.poll(() => shown(page)).toEqual(['C-3']);
  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('chiffrage'));
  await expect.poll(() => shown(page)).toEqual(['C-4']);
  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('rapport inexistant'));
  await expect.poll(() => shown(page)).toEqual([]);
  await clearAll(page);

  // 2. Plages d’échéance : OU dans le critère.
  const ranges: [string, string[]][] = [
    ['kanban-filter-none', ['C-4']],
    ['kanban-filter-overdue', ['C-1']],
    ['kanban-filter-today', ['C-3']],
    ['kanban-filter-days7', ['C-3', 'C-5']],
  ];
  for (const [id, expected] of ranges) {
    await withFilter(page, async () => setBox(page, id, true));
    await expect.poll(() => shown(page), id).toEqual(expected);
    await withFilter(page, async () => setBox(page, id, false));
    await expect(banner(page)).toHaveCount(0);
  }
  await withFilter(page, async () => {
    await setBox(page, 'kanban-filter-none', true);
    await setBox(page, 'kanban-filter-today', true);
  });
  await expect.poll(() => shown(page)).toEqual(['C-3', 'C-4']);
  await expect(banner(page)).toContainText('échéance : sans échéance ou aujourd’hui');
  await withFilter(page, async () => setBox(page, 'kanban-filter-month', true));
  expect(await shown(page)).toContain('C-3');
  expect(await shown(page)).toContain('C-4');
  await clearAll(page);

  // 3. « Mes cartes » : le responsable porte exactement le nom de la session.
  await withFilter(page, async (dlg) => {
    await expect(dlg).toContainText('Mes cartes (responsable : Camille)');
    await setBox(page, 'kanban-filter-mine', true);
  });
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-3']);
  await expect(banner(page)).toContainText('mes cartes');
  await clearAll(page);

  expect(await eventsOf(page, projectId)).toBe(eventsBefore); // mots, échéances, « Mes cartes » : rien écrit

  // 4. Terminées : « seulement » et « masquer » s’excluent.
  const box5 = page.getByRole('checkbox', { name: 'Terminé : C-5 — Livrer le lot' });
  await box5.click();
  await expect(box5).toBeChecked();
  await withFilter(page, async () => setBox(page, 'kanban-filter-done-only', true));
  await expect.poll(() => shown(page)).toEqual(['C-5']);
  await withFilter(page, async () => {
    await setBox(page, 'kanban-filter-hide-done', true);
    await expect(page.getByTestId('kanban-filter-done-only')).not.toBeChecked();
  });
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-2', 'C-3', 'C-4']);
  await clearAll(page);
  await box5.click();
  await expect(box5).not.toBeChecked();
  const eventsMarks = await eventsOf(page, projectId);
  const doneMarks = JSON.stringify(await doneRowsOf(page, projectId));

  // 5. Le filtre est gardé : autre vue, fiche ouverte, autre rubrique du projet.
  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('rapport'));
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-4']);
  await ongletProjet(page, 'Calendrier', { exact: true });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-4']);
  await expect(banner(page)).toContainText('3 cartes masquées par le filtre');
  await ongletProjet(page, 'Tableau de bord');
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-4']);
  await page.locator('.kanban-card[data-item-ref="C-1"] .kanban-card-open').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-4']);
  await withFilter(page, async () => undefined);
  await shot(page, 'tl3-filtre-complet-kanban');

  // 6. Aucune écriture : Journal et marques identiques avant et après les filtres, les changements de vue et la fiche ouverte.
  expect(await eventsOf(page, projectId)).toBe(eventsMarks);
  expect(JSON.stringify(await doneRowsOf(page, projectId))).toBe(doneMarks);

  // 7. Un autre projet efface le filtre : le retour dans le premier le trouve vide.
  await rubrique(page, 'Projets');
  const second = await createBoard(page, 'Autre projet', [{ title: 'Seule carte' }]);
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(1);
  await expect(banner(page)).toHaveCount(0);
  expect(second).not.toBe(projectId);
  await rubrique(page, 'Projets');
  await page.locator('.project-card', { hasText: 'Plan d’été' }).click();
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(5);
  await expect(banner(page)).toHaveCount(0);

  // 8. Relance complète : plus de filtre (rien n’a été écrit sur le disque).
  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('rapport'));
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-4']);
  await app.close();
  const next = await launch(s);
  await applyHostedDisplay(next.app);
  await next.page.getByRole('button', { name: 'Plan d’été' }).first().click();
  await ongletProjet(next.page, 'Kanban', { exact: true });
  await expect(next.page.locator('.kanban-card')).toHaveCount(5);
  await expect(banner(next.page)).toHaveCount(0);
  await next.app.close();
});

// ---------------------------------------------------------------------------------------------- Étape 3 : les trois autres vues

const dialogOf = (page: Page, what: string) => page.getByRole('dialog', { name: `Filtrer les ${what}` });
async function openFilterIn(page: Page, what: string) {
  await page.getByTestId('kanban-filter-open').click();
  const dlg = dialogOf(page, what);
  await expect(dlg).toBeVisible();
  return dlg;
}
async function closeFilterIn(page: Page, what: string) {
  await dialogOf(page, what).locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dialogOf(page, what)).toBeHidden();
}
async function withFilterIn(page: Page, what: string, fn: (dlg: ReturnType<Page['getByRole']>) => Promise<void>) {
  const dlg = await openFilterIn(page, what);
  await fn(dlg);
  await closeFilterIn(page, what);
}
const listRefs = (page: Page) => page.locator('table.table tbody tr[data-item-ref]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-item-ref')));
const planningRefs = (page: Page) => page.locator('.timeline-row').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-item-ref')));
const unplannedRefs = (page: Page) => page.locator('.unplanned li .ref').allTextContents();
const calendarRefs = (page: Page) => page.locator('.calendar-chip .ref').allTextContents();
async function exportRefs(page: Page, s: Sandbox, viewKey: string) {
  const csv = join(s.root, `export-${viewKey}.csv`);
  return { csv, run: async (app: Awaited<ReturnType<typeof launch>>['app']) => {
    await app.evaluate(({ dialog }, p) => {
      (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
    }, csv);
    await page.locator(`[data-view-export="${viewKey}"]`).click();
    const exportDialog = page.getByRole('dialog', { name: /Exporter la vue/ });
    await exportDialog.getByLabel('Format').selectOption('csv');
    await exportDialog.getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
    await expect(exportDialog).toBeHidden();
    expect(existsSync(csv)).toBe(true);
    return readFileSync(csv, 'utf8');
  } };
}
/** Le calendrier montre le mois de la date demandée (au plus un mois d'écart). */
async function showMonthOf(page: Page, iso: string) {
  for (let k = 0; k < 2 && (await page.locator(`td[data-date="${iso}"]`).count()) === 0; k++) {
    await page.getByRole('button', { name: iso < isoToday() ? 'Mois précédent' : 'Mois suivant' }).click();
  }
  await expect(page.locator(`td[data-date="${iso}"]`)).toHaveCount(1);
}

test('filtre complet dans la Liste, le Calendrier et le Planning : mêmes critères, même « En retard », bandeau, vide dit, export entier, aucune écriture', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const today = isoToday();
  const projectId = await createBoard(page, 'Vues filtrées', [
    { title: 'Rapport budget annuel', fields: { responsable: 'Camille', echeance: addDays(today, -1) } }, // C-1 : en retard
    { title: 'Budget prévisionnel', fields: { responsable: 'Alex', echeance: addDays(today, 40) } }, // C-2 : loin
    { title: 'Réunion équipe', fields: { responsable: 'Camille', echeance: today } }, // C-3 : aujourd'hui
    { title: 'Rapport sans date', fields: { description: 'chiffrage détaillé' } }, // C-4 : sans échéance
    { title: 'Livrer le lot', fields: { echeance: addDays(today, 3) } }, // C-5 : dans les 7 jours
  ]);
  const eventsBefore = await eventsOf(page, projectId);
  const marksBefore = JSON.stringify(await doneRowsOf(page, projectId));
  const all = ['C-1', 'C-2', 'C-3', 'C-4', 'C-5'];

  // Liste : tous les critères changent les lignes ; le compteur et le bandeau comptent les éléments ; la recherche propre s'ajoute.
  await ongletProjet(page, 'Liste', { exact: true });
  await expect.poll(() => listRefs(page)).toEqual(all);
  await withFilterIn(page, 'éléments', async (dlg) => {
    await expect(dlg).toContainText('Mots (titre, référence ou description)');
    await dlg.locator('#kanban-filter-text').fill('rapport');
    await expect(dlg).toContainText('Les cartes terminées sont celles cochées sur le tableau ; cette vue ne montre pas la case.');
  });
  await expect.poll(() => listRefs(page)).toEqual(['C-1', 'C-4']);
  await expect(banner(page)).toContainText('3 éléments masqués par le filtre');
  await expect(page.locator('.view-toolbar')).toContainText('2 éléments');
  await page.getByLabel('Rechercher').fill('sans date');
  await expect.poll(() => listRefs(page)).toEqual(['C-4']);
  await page.getByLabel('Rechercher').fill('');
  await clearAll(page);
  await expect.poll(() => listRefs(page)).toEqual(all);
  const ranges: [string, string[]][] = [
    ['kanban-filter-none', ['C-4']],
    ['kanban-filter-overdue', ['C-1']],
    ['kanban-filter-today', ['C-3']],
    ['kanban-filter-days7', ['C-3', 'C-5']],
  ];
  for (const [id, expected] of ranges) {
    await withFilterIn(page, 'éléments', async () => setBox(page, id, true));
    await expect.poll(() => listRefs(page), id).toEqual(expected);
    await withFilterIn(page, 'éléments', async () => setBox(page, id, false));
    await expect(banner(page)).toHaveCount(0);
  }
  await withFilterIn(page, 'éléments', async () => setBox(page, 'kanban-filter-mine', true));
  await expect.poll(() => listRefs(page)).toEqual(['C-1', 'C-3']);
  await clearAll(page);
  await withFilterIn(page, 'éléments', async (dlg) => dlg.locator('#kanban-filter-text').fill('rien de tel'));
  await expect.poll(() => listRefs(page)).toEqual([]);
  await expect(page.getByText('Aucun élément ne correspond au filtre.')).toBeVisible();
  await clearAll(page);

  // Le même « En retard » partout : la carte à échéance passée est C-1 dans les quatre vues.
  await withFilterIn(page, 'éléments', async () => setBox(page, 'kanban-filter-overdue', true));
  await expect.poll(() => listRefs(page)).toEqual(['C-1']);
  await ongletProjet(page, 'Planning', { exact: true });
  await expect.poll(() => planningRefs(page)).toEqual(['C-1']);
  await expect(banner(page)).toContainText('4 éléments masqués par le filtre');
  await expect(page.locator('.unplanned')).toHaveCount(0);
  await ongletProjet(page, 'Calendrier', { exact: true });
  await showMonthOf(page, addDays(today, -1));
  await expect.poll(() => calendarRefs(page)).toEqual(['C-1']);
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect.poll(() => shown(page)).toEqual(['C-1']);
  await expect(banner(page)).toContainText('4 cartes masquées par le filtre');
  await clearAll(page);

  // Calendrier : « Sans échéance » seul le laisse vide et il le dit ; « Aujourd’hui » ne place que C-3.
  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect.poll(() => calendarRefs(page)).toContain('C-3');
  await withFilterIn(page, 'éléments', async () => setBox(page, 'kanban-filter-none', true));
  await expect.poll(() => calendarRefs(page)).toEqual([]);
  await expect(page.getByTestId('view-filter-empty')).toContainText('Aucun élément daté ne correspond au filtre.');
  await expect(page.locator('.calendar .view-toolbar')).toContainText('1 élément sans date non affiché');
  await withFilterIn(page, 'éléments', async () => {
    await setBox(page, 'kanban-filter-none', false);
    await setBox(page, 'kanban-filter-today', true);
  });
  await expect.poll(() => calendarRefs(page)).toEqual(['C-3']);
  await expect(page.locator('.calendar .view-toolbar')).not.toContainText('sans date');
  await clearAll(page);

  // Planning : « Non planifiés » ne liste que les éléments gardés.
  await ongletProjet(page, 'Planning', { exact: true });
  await expect.poll(() => unplannedRefs(page)).toEqual(['C-4']);
  await withFilterIn(page, 'éléments', async () => setBox(page, 'kanban-filter-none', true));
  await expect.poll(() => planningRefs(page)).toEqual([]);
  await expect.poll(() => unplannedRefs(page)).toEqual(['C-4']);
  await expect(page.locator('.unplanned h3')).toContainText('Non planifiés (1)');
  await withFilterIn(page, 'éléments', async () => {
    await setBox(page, 'kanban-filter-none', false);
    await setBox(page, 'kanban-filter-days7', true);
  });
  await expect.poll(() => planningRefs(page)).toEqual(['C-3', 'C-5']);
  await expect(page.locator('.unplanned')).toHaveCount(0);
  await expect(page.getByTestId('kanban-filter-banner')).toContainText('3 éléments masqués par le filtre');
  await shot(page, 'tl3-filtre-planning');

  // Un seul filtre : posé ici, il est dans la Liste et le Kanban ; l’export de chaque vue contient toutes les cartes.
  for (const [tab, key] of [['Planning', 'planning'], ['Calendrier', 'calendrier'], ['Liste', 'liste'], ['Kanban', 'kanban']] as const) {
    await ongletProjet(page, tab, { exact: true });
    await expect(banner(page)).toContainText('masqué');
    const ex = await exportRefs(page, s, key);
    const csv = await ex.run(app);
    for (const title of ['Rapport budget annuel', 'Budget prévisionnel', 'Réunion équipe', 'Rapport sans date', 'Livrer le lot']) expect(csv, `${key} : ${title}`).toContain(title);
  }
  await ongletProjet(page, 'Liste', { exact: true });
  await expect.poll(() => listRefs(page)).toEqual(['C-3', 'C-5']);

  // Aucune écriture : Journal et marques identiques.
  expect(await eventsOf(page, projectId)).toBe(eventsBefore);
  expect(JSON.stringify(await doneRowsOf(page, projectId))).toBe(marksBefore);
  await app.close();
});

/** Élément qui a le focus : dans la fenêtre « Filtrer », ou le bouton « Filtrer » ? */
const focusIs = (page: Page, testId: string) => expect(page.getByTestId(testId)).toBeFocused();
const dialogs = (page: Page) => page.locator('[role="dialog"]');
/** Donne le focus au cadre de la vue (rien d'autre n'a le focus dans la vue). */
const focusFrame = (page: Page) => page.locator('[data-filter-frame]').first().focus();
/**
 * EFC-02 : chaque vue relit au montage le réglage « touches f et x » du poste (`useFilterKeys`, lecture asynchrone) ; jusque-là les
 * touches sont coupées. Un f tapé juste après l'ouverture de la vue pouvait donc ne rien faire (passage 50353799076, vue Liste). On
 * attend l'état : cadre focalisé, f, fenêtre ouverte ; f est retapé tant que la fenêtre n'est pas là.
 */
const openWithF = (page: Page, name: string, why?: string) =>
  expect(async () => {
    // Fenêtre déjà ouverte par l'essai précédent (ouverte juste après sa seconde d'attente) : on ne retape pas, le focus y reste.
    if (!(await page.getByRole('dialog', { name }).isVisible())) {
      await focusFrame(page);
      await page.keyboard.press('f');
    }
    await expect(page.getByRole('dialog', { name }), why).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });

test('touches f et x : ouvrent et effacent le filtre dans chaque vue, jamais dans un champ ni un menu ; focus rendu ; interrupteur gardé au poste', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const today = isoToday();
  const projectId = await createBoard(page, 'Touches', [
    { title: 'Rapport budget', fields: { responsable: 'Camille', echeance: today } },
    { title: 'Réunion équipe', fields: { echeance: addDays(today, 2) } },
    { title: 'Sans date' },
  ]);
  const eventsBefore = await eventsOf(page, projectId);
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(3);

  // Kanban : f ouvre la fenêtre, le focus y entre ; Échap la ferme et le focus revient à « Filtrer ».
  await openWithF(page, 'Filtrer les cartes');
  await expect(page.getByRole('dialog', { name: 'Filtrer les cartes' }).locator(':focus')).toHaveCount(1);
  // f tapé dans le champ de texte : le caractère est écrit, aucune autre fenêtre ne s'ouvre.
  await page.locator('#kanban-filter-text').fill('');
  await page.locator('#kanban-filter-text').pressSequentially('rapport f');
  await expect(page.locator('#kanban-filter-text')).toHaveValue('rapport f');
  await expect(dialogs(page)).toHaveCount(1);
  await page.locator('#kanban-filter-text').fill('rapport');
  await page.keyboard.press('Escape');
  await expect(dialogs(page)).toHaveCount(0);
  await focusIs(page, 'kanban-filter-open');
  await expect.poll(() => shown(page)).toEqual(['C-1']);

  // x efface (le bandeau disparaît), le focus va à « Filtrer », l'annonce est dite dans une région status.
  await focusFrame(page);
  await page.keyboard.press('x');
  await expect(banner(page)).toHaveCount(0);
  await expect.poll(() => shown(page)).toEqual(['C-1', 'C-2', 'C-3']);
  await focusIs(page, 'kanban-filter-open');
  await expect(page.getByTestId('kanban-filter-notice')).toHaveText('Filtre effacé : toutes les cartes sont affichées.');
  expect(await page.getByTestId('kanban-filter-notice').getAttribute('role')).toBe('status');
  // x sans filtre actif : annonce, le focus ne bouge pas.
  await page.keyboard.press('X');
  await expect(page.getByTestId('kanban-filter-notice')).toHaveText('Aucun filtre à effacer.');
  await focusIs(page, 'kanban-filter-open');

  // f dans le champ d'ajout rapide d'une carte : rien ne s'ouvre, le caractère est écrit.
  await page.locator('[id^="kanban-quick-"][id$="-open"]').first().click();
  const quick = page.locator('.kanban-quick-add input, .kanban-quick-add textarea').first();
  await quick.pressSequentially('f x');
  await expect(quick).toHaveValue('f x');
  await expect(dialogs(page)).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Avec un menu du tableau ouvert, f et x n'ouvrent ni n'effacent rien.
  await withFilter(page, async (dlg) => dlg.locator('#kanban-filter-text').fill('budget'));
  await expect.poll(() => shown(page)).toEqual(['C-1']);
  await page.getByTestId('kanban-board-menu').click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('f');
  await page.keyboard.press('x');
  await expect(dialogs(page)).toHaveCount(0);
  await expect(banner(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await clearAll(page);

  // Un parcours par vue : cadre focalisé, f ouvre ; x efface ; focus hors de la vue, rien.
  for (const tab of ['Liste', 'Calendrier', 'Planning']) {
    await ongletProjet(page, tab, { exact: true });
    await expect(page.locator('[data-filter-frame]').first()).toBeVisible();
    await openWithF(page, 'Filtrer les éléments', tab);
    await page.locator('#kanban-filter-text').fill('budget');
    await page.keyboard.press('Escape');
    await expect(dialogs(page)).toHaveCount(0);
    await focusIs(page, 'kanban-filter-open');
    await expect(banner(page), tab).toHaveCount(1);
    await focusFrame(page);
    await page.keyboard.press('x');
    await expect(banner(page), tab).toHaveCount(0);
    await focusIs(page, 'kanban-filter-open');
    await expect(page.getByTestId('kanban-filter-notice')).toHaveText('Filtre effacé : tous les éléments sont affichés.');
    // Focus hors de la vue : f n'ouvre rien. Vérifié après coup, quand les touches sont prouvées actives dans cette vue (EFC-02).
    await rubriqueProjet(page, tab, { exact: true }).focus();
    await page.keyboard.press('f');
    await expect(dialogs(page), `${tab} : focus hors de la vue`).toHaveCount(0);
  }

  // Interrupteur : coché au départ ; décocher (cliquer puis attendre l'état) coupe f et x ; la relance garde le choix.
  await ongletProjet(page, 'Kanban', { exact: true });
  await filterOpen(page);
  const box = page.getByTestId('kanban-filter-keys');
  await expect(box).toBeChecked();
  await expect(page.getByRole('dialog', { name: 'Filtrer les cartes' })).toContainText('Décochez-la si vous utilisez un lecteur d’écran ou une dictée vocale.');
  await shot(page, 'tl3-fenetre-filtrer-touches');
  await box.click();
  await expect(box).not.toBeChecked();
  await filterClose(page);
  await focusFrame(page);
  await page.keyboard.press('f');
  await expect(dialogs(page)).toHaveCount(0);
  expect(await api<{ enabled: boolean }>(page, 'shell.getShortcutSettings', {})).toEqual({ enabled: false });
  await app.close();
  const next = await launch(s);
  await applyHostedDisplay(next.app);
  await next.page.getByRole('button', { name: 'Touches' }).first().click();
  await ongletProjet(next.page, 'Kanban', { exact: true });
  await expect(next.page.locator('.kanban-card')).toHaveCount(3);
  await focusFrame(next.page);
  await next.page.keyboard.press('f');
  await expect(dialogs(next.page)).toHaveCount(0);
  await filterOpen(next.page);
  await expect(next.page.getByTestId('kanban-filter-keys')).not.toBeChecked();
  await next.page.getByTestId('kanban-filter-keys').click();
  await expect(next.page.getByTestId('kanban-filter-keys')).toBeChecked();
  await filterClose(next.page);
  await focusFrame(next.page);
  await next.page.keyboard.press('f');
  await expect(next.page.getByRole('dialog', { name: 'Filtrer les cartes' })).toBeVisible();
  await next.page.keyboard.press('Escape');
  expect(await eventsOf(next.page, projectId)).toBe(eventsBefore);
  await next.app.close();
});
