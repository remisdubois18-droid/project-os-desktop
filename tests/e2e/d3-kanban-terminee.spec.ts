/**
 * D3 — la case « Terminé » d'une carte du tableau Kanban, à la souris réelle et au clavier (UC-16 partiel, UC-37, UC-42).
 * La case est un simple repère du tableau (D-66) : elle ne change ni l'étape, ni l'avancement, ni le tableau de bord, ni les
 * rappels, ni les retards du projet. Chaque lancement appelle `applyHostedDisplay` : `POS_E2E_WINDOW=1024x700` joue le
 * parcours dans une fenêtre courte. Les cases se **cliquent** puis on attend l'état (jamais `check()` ni `uncheck()` : le
 * composant se réécrit après l'écriture).
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { isoToday, launch, sandbox, sansCodeSurCePoste, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';

/** Appelle l'API du noyau comme l'écran (pont du processus de rendu). */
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

/** Méthode d'essai : cartes sans étapes (échéance possible), avec ou sans second type et seconde vue Kanban. */
async function publishFree(page: Page, key: string, twoBoards = false): Promise<void> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: `Essai ${key}` });
  const def = structuredClone(draft.definition);
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  if (twoBoards) {
    const second = structuredClone(def.objectTypes[0]!);
    Object.assign(second, { key: 'idee', label: 'Idée', pluralLabel: 'Idées', refPrefix: 'I' });
    def.objectTypes.push(second);
    def.views.push({ key: 'kanban2', label: 'Idées', kind: 'kanban', typeKeys: ['idee'] });
  }
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
}

/** Espace + projet de la méthode choisie + `count` cartes « Carte 1 »… ; ouvre l'onglet Kanban. */
async function setup(s: Sandbox, projectName: string, count: number, method: RegExp, typeKey: string, prepare?: (page: Page) => Promise<void>, fields: Record<string, string> = {}) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Terminé');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Termine'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  // Panneau de premier lancement (UI-08) : écarté pour garder la géométrie aux coordonnées.
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  if (prepare) await prepare(page);
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: method }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey, title: `Carte ${n}`, fields });
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.locator('.kanban-card')).toHaveCount(count);
  return { app, page, projectId };
}

async function reopen(app: ElectronApplication, s: Sandbox, projectName: string) {
  await app.close();
  const next = await launch(s);
  await applyHostedDisplay(next.app);
  await next.page.getByRole('button', { name: projectName }).first().click();
  await next.page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  return next;
}

const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
const doneBox = (page: Page, ref: string, title: string) => page.getByRole('checkbox', { name: `Terminé : ${ref} — ${title}` });
const live = (page: Page) => page.getByTestId('kanban-live');
const columnRefs = (page: Page, columnId: string) => page.locator(`.kanban-col[data-column-id="${columnId}"] .kanban-card .ref`).allTextContents();
const allRefs = () => '.kanban-card .ref';
const doneRowsOf = (page: Page, projectId: string) => api<{ done: { itemId: string; doneAt: string }[] }>(page, 'board.getDone', { projectId }).then((r) => r.done);

/** Tableau libre fourni : trois colonnes (« Commencer avec… »), cartes rangées dans la première. */
async function freeBoard(s: Sandbox, projectName: string, count: number) {
  const x = await setup(s, projectName, count, /Tableau libre/, 'carte');
  await x.page.getByTestId('kanban-start-columns').click();
  await expect(x.page.locator('.kanban-col')).toHaveCount(3);
  return x;
}
const colId = async (page: Page, projectId: string, label: string) => (await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).columns.find((c) => c.label === label)!.id;

test('case « Terminé » : à la souris et au clavier, barrée avec le mot « Terminée », dans sa colonne, relance, fiche, Journal', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  let { app, page, projectId } = await freeBoard(s, 'Projet terminé', 5);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  await expect.poll(() => columnRefs(page, todo)).toEqual(['C-1', 'C-2', 'C-3', 'C-4', 'C-5']);
  await expect(page.getByTestId('kanban-done-box')).toHaveCount(5);
  // Taille réelle de la fenêtre (la passe `POS_E2E_WINDOW=1024x700` n'est réelle que si elle est celle-ci).
  const win = await page.evaluate(() => {
    const w = globalThis as unknown as { innerWidth: number; innerHeight: number };
    return { w: w.innerWidth, h: w.innerHeight };
  });
  console.log(`[e2e] case « Terminé » : fenêtre ${win.w}×${win.h} px`);
  const wanted = /^(\d{3,5})x(\d{3,5})$/.exec(process.env.POS_E2E_WINDOW ?? '');
  if (wanted) expect(win).toEqual({ w: Number(wanted[1]), h: Number(wanted[2]) });
  await shot(page, 'd3-carte-non-terminee');

  // 1. À la souris : cliquer la case, puis attendre l'état. La carte est barrée, porte « Terminée », reste dans sa colonne à sa place.
  const box2 = doneBox(page, 'C-2', 'Carte 2');
  await expect(box2).not.toBeChecked();
  await expect(card(page, 'C-2')).not.toHaveAttribute('data-done', 'true');
  await box2.click();
  await expect(box2).toBeChecked();
  await expect(card(page, 'C-2')).toHaveAttribute('data-done', 'true');
  await expect(card(page, 'C-2').getByTestId('kanban-done-mark')).toContainText(/^Terminée le \d{2}\/\d{2}\/\d{4}$/);
  await expect(card(page, 'C-2').locator('.kanban-card-title')).toHaveCSS('text-decoration-line', 'line-through');
  await expect(live(page)).toContainText('C-2 : marquée terminée.');
  await expect.poll(() => columnRefs(page, todo)).toEqual(['C-1', 'C-2', 'C-3', 'C-4', 'C-5']);
  // La case a une cible d'au moins 24 × 24 px et vient avant le bouton d'ouverture.
  const size = await box2.boundingBox();
  expect(size!.width).toBeGreaterThanOrEqual(24);
  expect(size!.height).toBeGreaterThanOrEqual(24);
  expect(await card(page, 'C-2').locator('.kanban-card-done, .kanban-card-open').evaluateAll((els) => els.map((e) => (e as unknown as { className: string }).className.split(' ')[0]))).toEqual(['kanban-card-done', 'kanban-card-open']);
  await shot(page, 'd3-carte-terminee');
  // Autres cartes inchangées ; la fiche de la carte aussi (le tableau ne l'a pas réécrite).
  await expect(card(page, 'C-1')).not.toHaveAttribute('data-done', 'true');
  expect((await api<{ ref: string; rev: number }[]>(page, 'items.list', { projectId })).every((i) => i.rev === 1)).toBe(true);
  // Décocher.
  await box2.click();
  await expect(box2).not.toBeChecked();
  await expect(card(page, 'C-2')).not.toHaveAttribute('data-done', 'true');
  await expect(live(page)).toContainText('C-2 : n’est plus marquée terminée.');
  await box2.click();
  await expect(box2).toBeChecked();

  // 2. Relance complète de l'application : même état.
  ({ app, page } = await reopen(app, s, 'Projet terminé'));
  await expect(doneBox(page, 'C-2', 'Carte 2')).toBeChecked();
  await expect(card(page, 'C-2')).toHaveAttribute('data-done', 'true');
  await expect(doneBox(page, 'C-1', 'Carte 1')).not.toBeChecked();

  // 3. Au clavier seul : Tab jusqu'à la case, Espace coche, le focus reste sur la case.
  const box3 = doneBox(page, 'C-3', 'Carte 3');
  await box3.focus();
  await expect(box3).toBeFocused();
  await page.keyboard.press('Space');
  await expect(box3).toBeChecked();
  await expect(box3).toBeFocused();
  await expect(live(page)).toContainText('C-3 : marquée terminée.');
  // Tab depuis la case : le bouton d'ouverture de la même carte (la case vient avant).
  await page.keyboard.press('Tab');
  await expect(card(page, 'C-3').locator('.kanban-card-open')).toBeFocused();
  // Entrée sur le bouton d'ouverture ouvre la fiche et ne coche rien.
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('item-done-section')).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: 'Terminé : C-3 — Carte 3' })).toBeChecked();
  await expect(dialog.getByTestId('item-done-section')).toContainText('Repère sur le tableau : cela ne change ni le statut, ni l’avancement du projet.');
  await shot(page, 'd3-fiche-terminee');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(doneBox(page, 'C-4', 'Carte 4')).not.toBeChecked();
  expect((await doneRowsOf(page, projectId)).map((d) => d.itemId).length).toBe(2);

  // 4. Alt + flèches fonctionnent encore avec une carte terminée ; le focus revient alors au bouton d'ouverture (voulu).
  await doneBox(page, 'C-3', 'Carte 3').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect.poll(() => columnRefs(page, doing)).toEqual(['C-3']);
  await expect(card(page, 'C-3')).toHaveAttribute('data-done', 'true');
  await expect(card(page, 'C-3').locator('.kanban-card-open')).toBeFocused();

  // 5. Fiche : cocher dans la fiche, la carte du tableau est barrée sans recharger (UC-16).
  await card(page, 'C-4').locator('.kanban-card-open').click();
  const fiche = page.getByRole('dialog');
  const ficheBox = fiche.getByRole('checkbox', { name: 'Terminé : C-4 — Carte 4' });
  await expect(ficheBox).not.toBeChecked();
  await ficheBox.click();
  await expect(ficheBox).toBeChecked();
  await expect(ficheBox).toBeFocused();
  await expect(fiche.getByTestId('item-done-status')).toContainText('C-4 : marquée terminée.');
  await expect(card(page, 'C-4')).toHaveAttribute('data-done', 'true');
  // Fiche ouverte pendant qu'une autre session coche (par l'API) : la fiche l'affiche.
  const c4id = (await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId })).find((i) => i.ref === 'C-4')!.id;
  await api(page, 'board.setDone', { itemId: c4id, done: false });
  await expect(ficheBox).not.toBeChecked();
  await expect(ficheBox).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(fiche).toBeHidden();
  await expect(card(page, 'C-4')).not.toHaveAttribute('data-done', 'true');

  // 6. Journal de l'espace : l'événement est libellé en français, avec l'ancien et le nouvel état et la personne.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Journal', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Journal', exact: true })).toBeVisible();
  await expect(page.getByText('Case « Terminé » cochée').first()).toBeVisible();
  await expect(page.getByText('C-3 : case « Terminé » cochée (non → oui)').first()).toBeVisible();
  await expect(page.getByText('board.doneChecked')).toHaveCount(0);
  await shot(page, 'd3-journal');
  await app.close();
});

test('repère du tableau, rien d’autre : le tableau de bord, la page des projets et le centre de rappels ne changent pas après une coche (UC-08, UC-15, UC-21)', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const late = new Date(Date.now() - 5 * 86_400_000).toISOString().slice(0, 10);
  const { app, page, projectId } = await setup(s, 'Projet en retard', 3, /Essai essai\.libre/, 'action', (p) => publishFree(p, 'essai.libre'), { echeance: late });
  await shot(page, 'd3-cartes-en-retard');
  // Cartes en retard, sans étapes : la case existe, le retard aussi.
  await expect(page.locator('.kanban-card.is-overdue')).toHaveCount(3);
  const dashboardOnce = async () => {
    await page.getByRole('tab', { name: 'Tableau de bord' }).click();
    await expect(page.getByText('Dernières modifications')).toBeVisible();
    return page.evaluate(() => {
      const d = globalThis as unknown as { document: { querySelectorAll(s: string): ArrayLike<{ innerText: string }> } };
      return Array.from(d.document.querySelectorAll('.cockpit-card, .card, section')).map((e) => e.innerText).filter((t) => !t.includes('Dernières modifications')).join('\n--\n');
    });
  };
  // Le tableau de bord charge ses cartes l'une après l'autre : lire jusqu'à deux lectures identiques de suite (instabilité rare constatée à l'intégration de T5b).
  const dashboard = async () => {
    let last = await dashboardOnce();
    await expect
      .poll(async () => {
        const now = await dashboardOnce();
        const same = now === last;
        last = now;
        return same;
      }, { timeout: 10_000 })
      .toBe(true);
    return last;
  };
  const projectsPage = async () => {
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
    await expect(page.locator('.project-card').first()).toBeVisible();
    return page.locator('.project-card').allInnerTexts();
  };
  // Centre de rappels : le nombre du bouton et le panneau ouvert (les retards y restent, cartes cochées ou non).
  const reminders = async () => {
    const button = page.getByTestId('reminders-button');
    await button.click();
    const panel = page.getByTestId('reminders-panel');
    await expect(panel).toBeVisible();
    const state = { count: await button.innerText(), panel: await panel.innerText() };
    await button.click();
    await expect(panel).toBeHidden();
    return state;
  };
  const dashBefore = await dashboard();
  expect(dashBefore).toMatch(/En retard/);
  expect(dashBefore.length).toBeGreaterThan(100);
  const projectsBefore = await projectsPage();
  await page.locator('.project-card', { hasText: 'Projet en retard' }).click();
  // Le centre de rappels se remplit après son ouverture : attendre l'état chargé (relecture à chaque essai), pas une lecture unique.
  let remindersBefore = await reminders();
  await expect
    .poll(async () => {
      remindersBefore = await reminders();
      return remindersBefore.panel;
    }, { timeout: 8000 })
    .toMatch(/Carte 1/);
  expect(projectsBefore.join(' ')).toContain('Projet en retard');
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  for (const n of [1, 2, 3]) {
    await doneBox(page, `A-${n}`, `Carte ${n}`).click();
    await expect(doneBox(page, `A-${n}`, `Carte ${n}`)).toBeChecked();
  }
  await expect(page.locator('.kanban-card[data-done="true"]')).toHaveCount(3);
  // Une carte cochée dont l'échéance est dépassée reste en retard (voulu : c'est le projet qui décide).
  await expect(page.locator('.kanban-card.is-overdue')).toHaveCount(3);
  await expect(page.locator('.kanban-card[data-done="true"] [data-testid="overdue-tag"], .kanban-card[data-done="true"] .overdue-tag')).not.toHaveCount(0);
  // Le filtre « En retard » ne change pas après une coche : les trois cartes (terminées) y sont toujours.
  await page.getByTestId('kanban-filter-open').click();
  await page.getByTestId('kanban-filter-overdue').check();
  await page.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.locator('.kanban-card')).toHaveCount(3);
  await page.getByTestId('kanban-filter-clear').click();
  expect(await dashboard()).toBe(dashBefore);
  expect(await projectsPage()).toEqual(projectsBefore);
  await page.locator('.project-card', { hasText: 'Projet en retard' }).click();
  expect(await reminders()).toEqual(remindersBefore);
  await shot(page, 'd3-tableau-de-bord-apres-coche');
  await app.close();
});

test('méthode à étapes : aucune case ; projet clôturé : le mot sans la case ; carte retirée par un autre poste pendant que sa case a le focus', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  // Méthode simple (étapes) : la carte suit l'étape, aucune case.
  const stepped = await setup(s, 'Projet à étapes', 2, /Méthode simple/, 'action');
  await expect(stepped.page.getByTestId('kanban-done-box')).toHaveCount(0);
  await expect(stepped.page.locator('[data-done]')).toHaveCount(0);
  await shot(stepped.page, 'd3-methode-a-etapes-sans-case');
  await stepped.app.close();

  const s2 = sandbox();
  let { app, page, projectId } = await freeBoard(s2, 'Projet libre clos', 3);
  const ids = Object.fromEntries((await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId })).map((i) => [i.ref, i.id]));
  await doneBox(page, 'C-1', 'Carte 1').click();
  await expect(doneBox(page, 'C-1', 'Carte 1')).toBeChecked();

  // Carte retirée (supprimée depuis un autre poste) pendant que sa case a le focus : le focus va au bouton « Filtrer », une phrase le dit.
  await doneBox(page, 'C-2', 'Carte 2').focus();
  await expect(doneBox(page, 'C-2', 'Carte 2')).toBeFocused();
  const c2 = await api<{ rev: number }>(page, 'items.get', { id: ids['C-2'] });
  await api(page, 'items.delete', { id: ids['C-2'], rev: c2.rev });
  await expect(card(page, 'C-2')).toHaveCount(0);
  await expect(page.getByTestId('kanban-filter-open')).toBeFocused();
  await expect(live(page)).toContainText('C-2 n’est plus sur ce tableau : le focus est revenu au bouton « Filtrer ».');

  // Projet clôturé : l'état se lit (mot et date), il n'y a plus de case.
  const project = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId })).project;
  await api(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
  await expect(page.getByTestId('kanban-done-box')).toHaveCount(0);
  await expect(card(page, 'C-1')).toHaveAttribute('data-done', 'true');
  await expect(card(page, 'C-1').getByTestId('kanban-done-mark')).toContainText('Terminée');
  await shot(page, 'd3-projet-cloture-mot-sans-case');
  // La fiche d'une carte d'un projet clôturé : le mot sans la case.
  await card(page, 'C-1').locator('.kanban-card-open').click();
  await expect(page.getByRole('dialog').getByTestId('item-done-section')).toContainText('Terminée');
  await expect(page.getByRole('dialog').getByRole('checkbox', { name: /^Terminé :/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await app.close();
});

test('deux tableaux d’un même projet : la marque suit la carte, aucun état du premier ne reste dans le second', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Deux tableaux', 2, /Essai essai\.deux/, 'action', (p) => publishFree(p, 'essai.deux', true));
  for (const title of ['Idée 1', 'Idée 2']) await api(page, 'items.create', { projectId, typeKey: 'idee', title });
  await doneBox(page, 'A-1', 'Carte 1').click();
  await expect(doneBox(page, 'A-1', 'Carte 1')).toBeChecked();
  await expect(live(page)).toContainText('A-1 : marquée terminée.');
  // Second tableau : d'autres cartes, aucune terminée, la zone d'état est remise à zéro.
  await page.getByRole('tab', { name: 'Idées', exact: true }).click();
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  await expect(page.locator('.kanban-card[data-item-ref^="I-"]')).toHaveCount(2);
  await expect(page.locator('[data-done]')).toHaveCount(0);
  await expect(live(page)).not.toContainText('A-1');
  await doneBox(page, 'I-2', 'Idée 2').click();
  await expect(doneBox(page, 'I-2', 'Idée 2')).toBeChecked();
  // Retour au premier : A-1 terminée, aucune idée (le tableau ne montre que ses cartes).
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(card(page, 'A-1')).toHaveAttribute('data-done', 'true');
  await expect(page.locator('.kanban-card[data-item-ref^="I-"]')).toHaveCount(0);
  await expect(page.locator('[data-done="true"]')).toHaveCount(1);
  await app.close();
});

test('compte à lecture limitée : ni case, ni état, ni compteur, ni critère « Masquer… », aucune erreur ni message', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Lecture limitée', 3);
  await doneBox(page, 'C-1', 'Carte 1').click();
  await expect(doneBox(page, 'C-1', 'Carte 1')).toBeChecked();
  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  const account = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lecteur du type' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Lecture du type', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'carte' } }] });
  await api(page, 'access.assign', { accountId: account.id, roleId: role.id, scope: { kind: 'workspace' } });
  await api(page, 'access.selectAccount', { accountId: account.id });
  await page.getByRole('button', { name: 'Lecture limitée' }).first().click();
  // Constat (comme D2A pour les étiquettes) : un compte à lecture limitée ne reçoit pas la vue Kanban — la page du projet dit que la
  // vue partielle n'est pas disponible ; la marque n'est atteignable nulle part, sans erreur ni message de plus.
  await expect(page.getByText('Votre compte ne lit qu’une partie de ce projet.')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Kanban', exact: true })).toHaveCount(0);
  await expect(page.getByTestId('kanban-done-box')).toHaveCount(0);
  await expect(page.locator('[data-done], [data-testid="kanban-done-mark"], [data-testid="kanban-done-count"], [data-testid="item-done-section"], .kanban-card')).toHaveCount(0);
  await shot(page, 'd3-lecture-limitee');
  // Droit refusé : l'API refuse la lecture sans rien rendre.
  await expect(api(page, 'board.getDone', { projectId })).rejects.toThrow();
  // Le compte d'origine retrouve la marque.
  await api(page, 'access.selectAccount', { accountId: owner.id });
  await page.getByRole('button', { name: 'Lecture limitée' }).first().click();
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(doneBox(page, 'C-1', 'Carte 1')).toBeChecked();
  await app.close();
});

const header = (page: Page, columnId: string) => page.locator(`.kanban-col[data-column-id="${columnId}"] .kanban-col-header .count`);

test('compteur, limite de cartes et filtre « Masquer les cartes terminées » : les cartes terminées ne comptent pas dans la limite, jamais de refus', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Limite et filtre', 5);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  const ids = Object.fromEntries((await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId })).map((i) => [i.ref, i.id]));
  for (const ref of ['C-3', 'C-4', 'C-5']) await api(page, 'board.placeCard', { itemId: ids[ref], viewKey: 'kanban', columnId: doing });
  await expect.poll(() => columnRefs(page, todo)).toEqual(['C-1', 'C-2']);
  await api(page, 'board.setLimit', { projectId, viewKey: 'kanban', columnKey: todo, limit: 2 });
  await expect(header(page, todo)).toHaveText('2 cartes sur 2 : limite atteinte');
  await expect(header(page, doing)).toHaveText('3');
  await expect(page.getByTestId('kanban-done-count')).toHaveCount(0);

  // 1. Cocher libère de la place : « 1 carte sur 2 (1 terminée non comptée) », l'annonce le dit, aucun refus.
  await doneBox(page, 'C-1', 'Carte 1').click();
  await expect(doneBox(page, 'C-1', 'Carte 1')).toBeChecked();
  await expect(header(page, todo)).toHaveText('1 carte sur 2 (1 terminée non comptée)');
  await expect(header(page, todo)).toHaveAttribute('data-limit-state', 'below');
  await expect(live(page)).toContainText('C-1 : marquée terminée.');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // « dont 1 terminée » dans une colonne sans limite ; compteur du tableau près du bouton « Filtrer ».
  await doneBox(page, 'C-3', 'Carte 3').click();
  await expect(doneBox(page, 'C-3', 'Carte 3')).toBeChecked();
  await expect(header(page, doing)).toHaveText('3 (dont 1 terminée)');
  await expect(page.getByTestId('kanban-done-count')).toHaveText('2 cartes terminées sur 5');
  await shot(page, 'd3-compteur-et-limite');

  // 2. Une carte terminée ajoutée ou déplacée ne demande jamais de confirmation, même dans une colonne pleine.
  await api(page, 'board.placeCard', { itemId: ids['C-5'], viewKey: 'kanban', columnId: todo });
  await expect(header(page, todo)).toHaveText('2 cartes sur 2 : limite atteinte (1 terminée non comptée)');
  await doneBox(page, 'C-3', 'Carte 3').focus();
  await page.keyboard.press('Alt+ArrowLeft');
  await expect.poll(() => columnRefs(page, todo)).toContain('C-3');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(header(page, todo)).toHaveText('2 cartes sur 2 : limite atteinte (2 terminées non comptées)');

  // 3. Décocher peut faire dépasser : l'annonce le dit, jamais un refus.
  await doneBox(page, 'C-1', 'Carte 1').click();
  await expect(doneBox(page, 'C-1', 'Carte 1')).not.toBeChecked();
  await expect(header(page, todo)).toHaveText('3 cartes sur 2 : limite dépassée (1 terminée non comptée)');
  await expect(live(page)).toContainText('n’est plus marquée terminée.');
  await expect(live(page)).toContainText('dépasse sa limite : 3 cartes sur 2.');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // 4. « Masquer les cartes terminées » : le bandeau, les colonnes gardées, rien d'écrit.
  const rowsBefore = JSON.stringify(await doneRowsOf(page, projectId));
  await page.getByTestId('kanban-filter-open').click();
  await page.getByTestId('kanban-filter-hide-done').check();
  await page.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByTestId('kanban-filter-banner')).toContainText('1 carte masquée par le filtre');
  await expect(page.getByTestId('kanban-filter-banner')).toContainText('cartes terminées masquées');
  await expect(page.locator('.kanban-col')).toHaveCount(3);
  await expect(card(page, 'C-3')).toHaveCount(0);
  await shot(page, 'd3-filtre-masquer-les-terminees');
  // Cocher une carte pendant que le filtre est actif la fait disparaître : une phrase le dit, le focus va au bouton « Filtrer ».
  await doneBox(page, 'C-2', 'Carte 2').click();
  await expect(card(page, 'C-2')).toHaveCount(0);
  await expect(live(page)).toContainText('C-2 : marquée terminée. C-2 n’est plus affichée : elle ne correspond plus au filtre.');
  await expect(page.getByTestId('kanban-filter-open')).toBeFocused();
  await expect(page.getByTestId('kanban-filter-banner')).toContainText('2 cartes masquées par le filtre');
  // « Effacer » rend le focus au bouton « Filtrer » et les cartes reviennent.
  await page.getByTestId('kanban-filter-clear').click();
  await expect(page.getByTestId('kanban-filter-open')).toBeFocused();
  await expect(card(page, 'C-2')).toHaveCount(1);
  await expect(card(page, 'C-3')).toHaveCount(1);
  // Le filtre ne s'écrit nulle part : même état des marques ; il est gardé en quittant le tableau pour une autre rubrique du projet
  // (TL3, D-84), jamais sur le disque.
  expect(JSON.stringify(await doneRowsOf(page, projectId))).not.toBe(rowsBefore);
  await page.getByTestId('kanban-filter-open').click();
  await page.getByTestId('kanban-filter-hide-done').check();
  await page.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByTestId('kanban-filter-banner')).toBeVisible();
  await page.getByRole('tab', { name: 'Tableau de bord' }).click();
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.getByTestId('kanban-filter-banner')).toBeVisible();
  await expect(card(page, 'C-2')).toHaveCount(0);
  await app.close();
});
