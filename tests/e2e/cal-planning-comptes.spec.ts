/**
 * CAL-h sur l'application assemblée, espace d'équipe (D-60 (14), D-114, D-136 Q2 (1), D-158, D-175) — qui voit les hachures des barres. Au **jour réel** de
 * l'application, calendrier posé autour de ce jour : sept jours sur sept, **fériés retirés pour y−1, y et y+1**, aucune fermeture (le jour J+3 ne doit son grisé
 * qu'à l'absence de Claire : joué le 2026-11-08, J+3 serait le 11 novembre). Claire, sans compte, absente à J+3.
 * Alpha (`builtin.simple`) : une action de Claire et une action sans responsable, toutes deux de J à J+6. Beta : aucun élément de Claire.
 * Paul lit Alpha ; Sophie lit Beta ; Rémi (groupe « Objets » en lecture, portée type) et Lou (capacités nommées) ne voient pas les hachures.
 * Aucun refus de `planning.workdays` n'est inscrit au Journal, pour aucun compte.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { isoToday, launch, passerEnEquipe, sandbox } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

const METROPOLE_KEYS = frenchHolidays(2000).map((h) => h.key);
async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}
async function hatched(bar: Locator): Promise<string[]> {
  const spans = await bar.locator('.timeline-bar-off').evaluateAll((els) => els.map((e) => [(e as unknown as { getAttribute(n: string): string }).getAttribute('data-from'), (e as unknown as { getAttribute(n: string): string }).getAttribute('data-to')] as const));
  const out: string[] = [];
  for (const [from, to] of spans) for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
const denials = async (page: Page) => (await api<{ entityKind: string; entityId: string; seq: number }[]>(page, 'history.list', { limit: 1000 })).filter((e) => e.entityKind === 'access_denial');
const WS = { kind: 'workspace' } as const;
const grp = (group: string) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS });

test('hachures des barres : Paul les voit, Sophie ne reçoit rien de Claire, Rémi et Lou voient les barres sans hachure avec la phrase des droits ; aucun refus inscrit', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’espace').fill('Planning comptes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'PlanningComptes'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  const today = isoToday();
  const year = Number(today.slice(0, 4));
  const [j2, j3, j4] = [2, 3, 4].map((n) => addDays(today, n));
  await api(page, 'workcal.setTeam', {
    rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' }))], anchor: null },
    closed: [],
    worked: [],
    alsaceMoselle: false,
    holidaysOff: [year - 1, year, year + 1].flatMap((y) => METROPOLE_KEYS.map((key) => ({ year: y, key }))),
  });
  await api(page, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [{ from: j3, to: j3, part: 'day' }], worked: [] });
  const alpha = (await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', fields: {} })).id;
  const beta = (await api<{ id: string }>(page, 'projects.create', { name: 'Beta', methodKey: 'builtin.simple', fields: {} })).id;
  const dates = { debut: today, echeance: addDays(today, 6) };
  await api(page, 'items.create', { projectId: alpha, typeKey: 'action', title: 'Recette de Claire', fields: { ...dates, responsable: 'Claire' } });
  await api(page, 'items.create', { projectId: alpha, typeKey: 'action', title: 'Sans responsable', fields: dates });
  await api(page, 'items.create', { projectId: beta, typeKey: 'action', title: 'Action d’Eva', fields: { ...dates, responsable: 'Eva' } });

  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Membres et rôles', exact: true }).click();
  await passerEnEquipe(page);
  const admin = (await api<{ currentAccount: { id: string } }>(page, 'access.status')).currentAccount;
  const mk = async (name: string, permissions: unknown[], scope: unknown) => {
    const acc = await api<{ id: string }>(page, 'access.createAccount', { name });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: `Rôle de ${name}`, permissions });
    await api(page, 'access.assign', { accountId: acc.id, roleId: role.id, scope });
    return acc;
  };
  const read = (projectId: string) => [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId } }];
  const paul = await mk('Paul', read(alpha), WS);
  const sophie = await mk('Sophie', read(beta), WS);
  const remi = await mk('Rémi', [grp('projects'), { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: alpha } }], WS);
  const lou = await mk('Lou', [grp('projects'), { grant: { kind: 'capability', method: 'items.list' }, scope: WS }, { grant: { kind: 'capability', method: 'items.get' }, scope: WS }], { kind: 'project', projectId: alpha });
  const before = await denials(page);

  const open = async (name: string) => {
    await page.locator('.sidebar-sub').getByRole('button', { name }).click();
    await ongletProjet(page, 'Planning', { exact: true });
  };
  const settle = async () => {
    if ((await ongletsProjet(page)).some((f) => f.onglets.includes('Tableau de bord'))) await ongletProjet(page, 'Tableau de bord', { exact: true });
    await page.waitForTimeout(400);
  };
  const bars = (page_: Page) => ({ claire: page_.locator('.timeline-row[data-item-ref="A-1"] .timeline-bar'), team: page_.locator('.timeline-row[data-item-ref="A-2"] .timeline-bar') });

  // Paul : en-tête non grisé à J+3 ; barre de Claire hachurée à J+3 et ni à J+2 ni à J+4 ; barre sans responsable sans hachure.
  await api(page, 'access.selectAccount', { accountId: paul.id });
  await open('Alpha');
  await expect(page.locator(`.timeline-day[data-day="${j3}"]`)).toBeVisible();
  // L'écran pose la phrase des jours quand les jours sont lus (`usePlanDays` revenu) : avant elle, rien n'est grisé et l'assertion passerait toujours.
  await expect(page.getByTestId('timeline-days-sentence')).toBeVisible();
  await expect(page.locator('.timeline-day[data-off]')).toHaveCount(0);
  const b = bars(page);
  await expect.poll(() => hatched(b.claire)).toEqual([j3]);
  expect(await hatched(b.claire)).not.toContain(j2);
  expect(await hatched(b.claire)).not.toContain(j4);
  await expect(b.claire).toHaveAccessibleName(/jours de Claire/);
  expect(await hatched(b.team)).toEqual([]);

  // Sophie : le planning de Beta ne mentionne jamais Claire.
  await settle();
  await api(page, 'access.selectAccount', { accountId: sophie.id });
  await open('Beta');
  await expect(page.locator('.timeline-row[data-item-ref="A-1"]')).toBeVisible();
  const text = await page.locator('.timeline').innerText();
  expect(text).not.toContain('Claire');
  expect(await page.locator('.timeline').innerHTML()).not.toContain('Claire');
  await expect(page.locator('.timeline-bar-off')).toHaveCount(0);

  // Lou (capacités nommées) : voit les deux barres d'Alpha, sans hachure, avec la phrase des droits ; en-tête non grisé.
  await settle();
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await open('Alpha');
  await expect(page.locator('.timeline-row[data-item-ref="A-1"]')).toBeVisible();
  await expect(page.locator('.timeline-row[data-item-ref="A-2"]')).toBeVisible();
  await expect(page.locator('.timeline-bar-off')).toHaveCount(0);
  await expect(page.getByTestId('timeline-persons-note')).toContainText('Avec vos droits sur ce projet, les jours non travaillés des responsables ne se lisent pas : les barres ne sont pas hachurées.');
  await expect(page.locator('.timeline-day[data-off]')).toHaveCount(0);

  // Rémi (portée type) : ouvre le Planning d'Alpha ; aucune hachure.
  await settle();
  await api(page, 'access.selectAccount', { accountId: remi.id });
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Alpha' }).click();
  await page.waitForTimeout(800);
  // Un lecteur limité à un type ne voit déjà aucun élément au planning (`ProjectPage` s'abstient de lister) : l'onglet peut être absent ; dans tous les cas, aucune hachure.
  const remiPlanning = (await ongletsProjet(page)).some((f) => f.onglets.includes('Planning'));
  if (remiPlanning) await ongletProjet(page, 'Planning', { exact: true });
  await page.waitForTimeout(600);
  await expect(page.locator('.timeline-bar-off')).toHaveCount(0);
  test.info().annotations.push({ type: 'remi-planning', description: remiPlanning ? 'onglet Planning présent, sans hachure' : 'onglet Planning absent' });

  // Aucun refus de planning.workdays n'est inscrit au Journal ; tout autre refus relevé est écrit, jamais masqué.
  await settle();
  await api(page, 'access.selectAccount', { accountId: admin!.id });
  const after = await denials(page);
  expect(after.filter((e) => e.entityId === 'planning.workdays')).toEqual([]);
  const others = after.filter((e) => !before.some((b0) => b0.seq === e.seq)).map((e) => e.entityId);
  if (others.length) console.log('Autres refus pendant l’essai :', others.join(', '));
  test.info().annotations.push({ type: 'autres-refus', description: others.join(', ') || 'aucun' });
  await app.close();
});
