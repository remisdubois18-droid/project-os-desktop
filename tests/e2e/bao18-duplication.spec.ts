/**
 * BAO-18, étape B — dupliquer un projet géré par une méthode, sur le produit construit, à la souris réelle puis au clavier (UC-04, UC-05). Parcours : un
 * projet « par phases » avec un livrable, une action rangée sous lui, une dépendance « début → début, 2 jours » et une décision ; « Dupliquer un projet… »
 * sur la page des projets ; décocher les décisions, décaler les dates de 7 jours ; le bilan le dit ; « Ouvrir le projet » ; le projet neuf a la même
 * méthode et la même version, le parent et la dépendance réécrits, les dates décalées, les éléments au statut de départ ; le projet d'origine est
 * inchangé. Un tableau libre renvoie vers « Copier le tableau ». Au clavier : Échap ferme la fenêtre, le focus revient au bouton. Aucun essai ne dépend
 * du jour (dates fixes).
 */
import { expect, test, type Page } from '@playwright/test';
import { sandbox } from './app';
import { api, setupFree } from './helpers/t6-colonnes';
import { rubrique } from './helpers/espaces';
import { autresGestes } from './helpers/autres-gestes';

interface Item {
  id: string;
  title: string;
  typeKey: string;
  state: string | null;
  rev: number;
  parentId?: string;
  fields: Record<string, unknown>;
}
interface Link {
  fromId: string;
  toId: string;
  kind: string;
  dependencyType?: string;
  lagDays?: number;
}
const toProjects = (page: Page) => rubrique(page, 'Projets');
const footprint = async (page: Page, projectId: string) => JSON.stringify([await api(page, 'items.list', { projectId }), await api(page, 'links.list', { projectId })]);

test('dupliquer un projet par phases : types choisis, dates décalées, parent et dépendance réécrits ; tableau libre renvoyé ; clavier', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { page, projectId } = await setupFree(s, 'Refonte', 0, false, /par phases/i, 'action');
  const L1 = await api<Item>(page, 'items.create', { projectId, typeKey: 'livrable', title: 'Note de cadrage', fields: { echeance: '2026-02-20' } });
  const A1 = await api<Item>(page, 'items.create', { projectId, typeKey: 'action', title: 'Recenser', parentId: L1.id, fields: { echeance: '2026-01-20' } });
  const A2 = await api<Item>(page, 'items.create', { projectId, typeKey: 'action', title: 'Rédiger' });
  await api(page, 'items.create', { projectId, typeKey: 'decision', title: 'Choix du prestataire' });
  await api(page, 'links.create', { projectId, fromId: A2.id, toId: A1.id, kind: 'depends_on', dependencyType: 'ss', lagDays: 2 });
  const cur = await api<Item>(page, 'items.get', { id: A1.id });
  await api(page, 'items.transition', { id: A1.id, rev: cur.rev, to: 'terminee' });
  await api(page, 'projects.create', { name: 'Tableau libre', methodKey: 'builtin.board' });
  const before = await footprint(page, projectId);

  await toProjects(page);
  await autresGestes(page, 'Autres façons de créer');
  const entry = page.getByTestId('project-copy-open-dialog');
  await expect(entry).toHaveText('Dupliquer un projet…');

  // 1. Au clavier : ouvrir, le focus va au choix du projet ; Échap ferme et rend le focus au bouton.
  await entry.focus();
  await page.keyboard.press('Enter');
  let dialog = page.getByRole('dialog', { name: 'Dupliquer un projet' });
  await expect(dialog.getByTestId('project-copy-source')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(entry).toBeFocused();

  // 2. Un tableau libre : la fenêtre renvoie vers « Copier le tableau », « Dupliquer » reste inactif.
  await entry.click();
  dialog = page.getByRole('dialog', { name: 'Dupliquer un projet' });
  await dialog.getByTestId('project-copy-source').selectOption({ label: 'Tableau libre' });
  await expect(dialog.getByRole('alert')).toContainText('Ce projet est un tableau libre');
  await expect(dialog.getByTestId('project-copy-submit')).toBeDisabled();

  // 3. Le projet par phases : nom proposé, ce qui n'est jamais copié dit avant le clic ; décocher les décisions, décaler de 7 jours.
  await dialog.getByTestId('project-copy-source').selectOption({ label: 'Refonte' });
  await expect(dialog.getByTestId('project-copy-name')).toHaveValue('Copie de Refonte');
  await expect(dialog.getByTestId('project-copy-never')).toContainText('Les statuts et l’avancement réel : chaque élément part au statut de départ.');
  await expect(dialog.getByTestId('project-copy-type-reunion')).toHaveCount(0);
  const decisions = dialog.getByTestId('project-copy-type-decision');
  await expect(decisions).toBeChecked();
  await decisions.click();
  await expect(decisions).not.toBeChecked();
  await dialog.getByTestId('project-copy-days').fill('7');
  await expect(dialog.getByTestId('project-copy-dates-shift')).toBeChecked();
  await dialog.getByTestId('project-copy-submit').click();
  const outcome = dialog.getByTestId('project-copy-outcome');
  await expect(outcome).toContainText('Le projet « Copie de Refonte » est créé : 3 éléments, 1 dépendance');
  await expect(outcome).toContainText('1 élément d’un type non coché (ou réunion) n’est pas dupliqué.');
  const open = dialog.getByTestId('project-copy-open');
  await expect(open).toBeFocused();
  await open.click();
  await expect(dialog).toBeHidden();

  // 4. Le projet neuf : même méthode et version, éléments au statut de départ, parent et dépendance réécrits, dates décalées.
  const projects = await api<{ id: string; name: string; methodKey: string; methodVersion: string; code: string | null }[]>(page, 'projects.list', {});
  const source = projects.find((p) => p.id === projectId)!;
  const copy = projects.find((p) => p.name === 'Copie de Refonte')!;
  expect(copy).toMatchObject({ methodKey: source.methodKey, methodVersion: source.methodVersion, code: null });
  const items = await api<Item[]>(page, 'items.list', { projectId: copy.id });
  const by = (title: string) => items.find((i) => i.title === title)!;
  expect(items.map((i) => i.title).sort()).toEqual(['Note de cadrage', 'Recenser', 'Rédiger']);
  expect(by('Recenser').state).toBe('a_faire');
  expect(by('Recenser').parentId).toBe(by('Note de cadrage').id);
  expect(by('Recenser').fields.echeance).toBe('2026-01-27');
  expect(by('Note de cadrage').fields.echeance).toBe('2026-02-27');
  const links = await api<Link[]>(page, 'links.list', { projectId: copy.id });
  expect(links).toHaveLength(1);
  expect(links[0]).toMatchObject({ fromId: by('Rédiger').id, toId: by('Recenser').id, kind: 'depends_on', dependencyType: 'ss', lagDays: 2 });
  expect(await footprint(page, projectId)).toBe(before);
});
