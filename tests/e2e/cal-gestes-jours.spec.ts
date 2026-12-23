/**
 * CAL-f sur l'application assemblée (D-136 Q1, Q4 (a), D-164) — le bouton « échéance dans N jours de travail » et l'échéance « N jours de travail après » d'une carte qui
 * se répète. L'essai part du **jour réel** et pose lui-même son calendrier autour de ce jour : sept jours sur sept, fériés de métropole retirés (année précédente, courante,
 * suivante), l'équipe fermée aujourd'hui, J+1 et J+2, Paul absent J+3. Ni le jour de la semaine ni un férié n'y changent rien, et l'attendu est écrit d'après ce calendrier
 * (jamais recalculé par la fonction essayée). Compté en jours du calendrier, « dans 1 jour » serait J+1 ; en jours de travail, J+3 pour l'équipe et J+4 pour Paul.
 * Les phrases dites : l'origine des jours, « tombe un jour non travaillé » (N = 0 un jour fermé). Écran de 1280×813.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { addDays, formatDateFr } from '../../src/core/domain/dates';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { isoToday, launch, sandbox, type Sandbox } from './app';
import { api } from './helpers/t6-colonnes';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';
import { deplierPlusOptions } from './helpers/blocs-replies';

const METROPOLE_KEYS = frenchHolidays(2000).map((h) => h.key);
const VIEW = 'kanban';

interface Item {
  id: string;
  ref: string;
  title: string;
  rev: number;
  fields: Record<string, unknown>;
}
const items = (page: Page, projectId: string) => api<Item[]>(page, 'items.list', { projectId });
const itemOf = async (page: Page, projectId: string, title: string) => (await items(page, projectId)).find((i) => i.title === title)!;
const dueOf = async (page: Page, projectId: string, title: string) => ((await itemOf(page, projectId, title)).fields.echeance ?? null) as string | null;

/** Espace, méthode publiée (type « action » sans étapes, rôles échéance et responsable), projet à colonnes, calendrier posé autour du jour réel. */
async function prepare(s: Sandbox) {
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Gestes jours');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'GestesJours'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const today = isoToday();
  const year = Number(today.slice(0, 4));
  const [p1, p2, p3] = [1, 2, 3].map((n) => addDays(today, n)) as [string, string, string];
  await api(page, 'workcal.setTeam', {
    rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' }))], anchor: null },
    closed: [{ from: today, to: p2, part: 'day' }],
    worked: [],
    alsaceMoselle: false,
    holidaysOff: [year - 1, year, year + 1].flatMap((y) => METROPOLE_KEYS.map((key) => ({ year: y, key }))),
  });
  await api(page, 'workcal.setPerson', { account: null, name: 'Paul', rhythms: [], off: [{ from: p3, to: p3, part: 'day' }], worked: [] });

  const draft = await api<{ definition: { objectTypes: { key: string; workflow?: string; fields: unknown[]; roles?: Record<string, string> }[]; workflows: unknown[] }; version: string }>(page, 'methods.createDraft', {
    from: { key: 'builtin.blank', version: '1.0.0' },
    key: 'essai.jours',
    name: 'Essai jours',
  });
  const def = structuredClone(draft.definition);
  delete def.objectTypes[0]!.workflow;
  def.workflows = [];
  const action = def.objectTypes.find((t) => t.key === 'action')!;
  action.fields.push({ key: 'responsable', label: 'Responsable', type: 'person' });
  action.roles = { ...(action.roles ?? {}), assignee: 'responsable' };
  await api(page, 'methods.updateDraft', { key: 'essai.jours', version: draft.version, definition: def });
  await api(page, 'methods.publish', { key: 'essai.jours', version: draft.version });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Tableau jours', methodKey: 'essai.jours' });
  await api(page, 'board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }] });
  return { app, page, projectId: project.id, today, p1, p2, p3, p4: addDays(today, 4) };
}

async function openBoard(page: Page, name: string) {
  await ouvrirProjet(page, name);
  await ongletProjet(page, 'Kanban', { exact: true });
}

test('bouton de carte « dans N jours de travail » : jours de l’équipe, jours de Paul, « tombe un jour non travaillé »', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const w = await prepare(s);
  const { page, projectId } = w;
  await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Carte équipe', fields: {} });
  await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Carte Paul', fields: { responsable: 'Paul' } });
  const save = (title: string, days: number) => api(page, 'automation.saveButton', { projectId, viewKey: VIEW, scope: 'card', title, spec: { target: { kind: 'card' }, steps: [{ kind: 'due', days }] } });
  await save('Dans un jour', 1);
  await save('Le jour même', 0);
  await openBoard(page, 'Tableau jours');
  const press = async (card: string, button: string) => {
    await page.locator('.kanban-card[data-item-ref]').filter({ hasText: card }).locator('.kanban-card-open').click();
    await deplierPlusOptions(page.getByRole('dialog')); // NOV-17 (audit du 21/12) : automatismes sous « Plus d’options »
    const section = page.getByTestId('card-automations');
    await expect(section).toBeVisible();
    await section.getByRole('button', { name: `Appuyer : ${button}`, exact: true }).click();
    const message = section.getByTestId('automation-message');
    await expect(message).toContainText(`${button} : 1 carte modifiée.`);
    return message;
  };
  // Équipe : aujourd'hui, J+1 et J+2 fermés ; « dans 1 jour de travail » = J+3 (J+1 en jours du calendrier).
  const team = await press('Carte équipe', 'Dans un jour');
  await expect(team).toContainText('Échéance comptée avec les jours de l’équipe.');
  expect(await dueOf(page, projectId, 'Carte équipe')).toBe(w.p3);
  await page.keyboard.press('Escape');
  // Paul : absent J+3, donc « dans 1 jour de travail » = J+4.
  await page.locator('.kanban-card[data-item-ref]').filter({ hasText: 'Carte Paul' }).waitFor();
  const paul = await press('Carte Paul', 'Dans un jour');
  await expect(paul).toContainText('Échéance comptée avec les jours de Paul.');
  expect(await dueOf(page, projectId, 'Carte Paul')).toBe(w.p4);
  await page.keyboard.press('Escape');
  // N = 0 : aujourd'hui (fermé), tel quel, la phrase le dit et rien n'est déplacé.
  const same = await press('Carte équipe', 'Le jour même');
  await expect(same).toContainText(`l’échéance du ${formatDateFr(w.today)} tombe un jour non travaillé.`);
  expect(await dueOf(page, projectId, 'Carte équipe')).toBe(w.today);
  // Aucun nombre du projet n'a bougé : le projet n'a aucune carte de plus.
  expect((await items(page, projectId)).map((i) => i.title).sort()).toEqual(['Carte Paul', 'Carte équipe']);
  await w.app.close();
});

test('carte qui se répète : « N jours de travail après » la date, jours de Paul ou de l’équipe, dits dans le bandeau d’ouverture ; une seule carte par date', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const w = await prepare(s);
  const { page, projectId } = w;
  const enCours = (await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: VIEW })).columns.find((c) => c.label === 'En cours')!.id;
  const tplPaul = await api<{ id: string }>(page, 'board.saveTemplate', { projectId, typeKey: 'action', title: 'Point Paul', fields: { responsable: 'Paul' }, labelNames: [], entries: [] });
  const tplTeam = await api<{ id: string }>(page, 'board.saveTemplate', { projectId, typeKey: 'action', title: 'Bilan équipe', fields: {}, labelNames: [], entries: [] });
  const repeat = (templateId: string, dueOffset: number) =>
    api(page, 'automation.saveRepeat', { projectId, viewKey: VIEW, templateId, column: enCours, unit: 'week', every: 1, firstOn: w.today, dueOffset });
  await repeat(tplPaul.id, 1); // aujourd'hui exclu : J+1 et J+2 fermés, J+3 absent de Paul : J+4
  await repeat(tplTeam.id, 0); // le jour même : aujourd'hui, fermé
  // Nouvelle session d'écran : le tableau s'ouvre, les répétitions dont la date est venue créent leur carte.
  await w.app.close();
  const next = await launch(s);
  await ouvrirProjet(next.page, 'Tableau jours');
  await ongletProjet(next.page, 'Kanban', { exact: true });
  const banner = next.page.getByTestId('automation-open-banner');
  await expect(banner).toContainText('2 cartes ont été créées à l’ouverture');
  await expect(banner).toContainText(`L’échéance de « Point Paul » est le ${formatDateFr(w.p4)} (jours de Paul).`);
  await expect(banner).toContainText(`L’échéance de « Bilan équipe » est le ${formatDateFr(w.today)} (jours de l’équipe) : elle tombe un jour non travaillé.`);
  expect(await dueOf(next.page, projectId, 'Point Paul')).toBe(w.p4);
  expect(await dueOf(next.page, projectId, 'Bilan équipe')).toBe(w.today);
  // Les dates de la cadence restent des dates du calendrier : la carte est datée d'aujourd'hui malgré la fermeture, et rouvrir ne crée rien de plus.
  await next.app.close();
  const again = await launch(s);
  await ouvrirProjet(again.page, 'Tableau jours');
  await ongletProjet(again.page, 'Kanban', { exact: true });
  await expect(again.page.locator('.kanban-card[data-item-ref]')).toHaveCount(2);
  expect((await items(again.page, projectId)).map((i) => i.title).sort()).toEqual(['Bilan équipe', 'Point Paul']);
  await expect(again.page.getByTestId('automation-open-banner')).toHaveText(''); // la zone annoncée est là, vide : rien n'a été créé de plus
  await again.app.close();
});

test('« Créer aussi les cartes manquées » : le bandeau dit l’échéance et l’origine des jours, l’échéance de chaque carte est posée en jours de travail', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const w = await prepare(s);
  const { page, projectId } = w;
  const enCours = (await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: VIEW })).columns.find((c) => c.label === 'En cours')!.id;
  const tpl = await api<{ id: string }>(page, 'board.saveTemplate', { projectId, typeKey: 'action', title: 'Bilan équipe', fields: {}, labelNames: [], entries: [] });
  // Répétition de l'équipe, 14 jours avant aujourd'hui : la date d'aujourd'hui est créée à l'ouverture, les deux d'avant sont manquées. Calendrier explicite : sept jours
  // sur sept ouverts avant aujourd'hui, donc « 1 jour de travail après » une date passée est le lendemain de cette date.
  const first = addDays(w.today, -14);
  await api(page, 'automation.saveRepeat', { projectId, viewKey: VIEW, templateId: tpl.id, column: enCours, unit: 'week', every: 1, firstOn: first, dueOffset: 1 });
  await w.app.close();
  const next = await launch(s);
  await ouvrirProjet(next.page, 'Tableau jours');
  await ongletProjet(next.page, 'Kanban', { exact: true });
  const banner = next.page.getByTestId('automation-open-banner');
  await expect(banner).toContainText('1 carte a été créée à l’ouverture');
  await next.page.getByTestId('automation-open-missed').click();
  await expect(banner).toContainText(`L’échéance de « Bilan équipe » est le ${formatDateFr(addDays(w.today, -13))} (jours de l’équipe).`);
  await expect(banner).toContainText(`L’échéance de « Bilan équipe » est le ${formatDateFr(addDays(w.today, -6))} (jours de l’équipe).`);
  const dues = (await items(next.page, projectId)).filter((i) => i.title === 'Bilan équipe').map((i) => i.fields.echeance as string).sort();
  expect(dues).toEqual([addDays(w.today, -13), addDays(w.today, -6), w.p3]);
  await next.app.close();
});
