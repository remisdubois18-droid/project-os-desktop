/**
 * CAL-d sur l'application assemblée (D-132 (1), D-136 Q1, D-158) — la règle « dans N jours de travail ou moins » compte les jours de travail, selon le
 * calendrier de la personne nommée responsable de la carte, sinon celui de l'équipe. L'essai part du **jour réel** de l'application et pose lui-même son
 * calendrier autour de ce jour : sept jours sur sept, fermés à J+1 et J+2, aucun férié proposé retenu pour trois années ; Paul est absent à J+3 et J+4.
 * Le résultat ne dépend donc ni du jour de la semaine ni d'un férié, et l'attendu est écrit d'après ce calendrier (jamais recalculé par la fonction essayée).
 * Écran de 1280×813. Compté en jours du calendrier, J+3 serait « dans 3 jours » : c'est ce qui distingue les deux comptes.
 */
import { expect, test, type Page } from '@playwright/test';
import { frenchHolidays } from '../../src/core/domain/public-holidays';

/** Clés des fériés de métropole (le serveur refuse de retirer un férié d'Alsace-Moselle quand la case n'est pas cochée). */
const METROPOLE_KEYS = frenchHolidays(2000).map((h) => h.key);
import { launch, sandbox, type Sandbox } from './app';
import { api, setupFree } from './helpers/t6-colonnes';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';

const dayOf = (page: Page, n = 0): Promise<string> =>
  page.evaluate((k) => {
    const d = new Date();
    d.setDate(d.getDate() + k);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, n);
const comments = async (page: Page, itemId: string) => (await api<{ comments: { text: string }[] }>(page, 'comment.list', { itemId })).comments.map((c) => c.text);
const itemOf = async (page: Page, projectId: string, title: string) => (await api<{ id: string; title: string; rev: number }[]>(page, 'items.list', { projectId })).find((i) => i.title === title)!;
const setCard = async (page: Page, projectId: string, title: string, fields: Record<string, unknown>) => {
  const it = await itemOf(page, projectId, title);
  await api(page, 'items.update', { id: it.id, rev: it.rev, fields });
};

/** Tours d'échéance finis dans la fenêtre (`data-tours-echeance`, QA-N06) : attendre la fin d'un tour plutôt qu'une durée fixe. */
const toursFinis = (page: Page): Promise<number> => page.evaluate('Number(document.documentElement.dataset.toursEcheance || 0)') as Promise<number>;

async function reopen(s: Sandbox, name: string, old: { close: () => Promise<void> }, cards: number) {
  await old.close();
  const next = await launch(s);
  await next.page.setViewportSize({ width: 1280, height: 813 });
  await ouvrirProjet(next.page, name);
  await ongletProjet(next.page, 'Kanban', { exact: true });
  await expect(next.page.locator('.kanban-card')).toHaveCount(cards, { timeout: 30_000 });
  return next;
}

test('« dans 2 jours de travail ou moins » : fermetures de l’équipe et absence de la personne responsable comptées, ni le jour de la semaine ni un férié n’y changent rien', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const first = await setupFree(s, 'Jours', 3);
  const page0 = first.page;
  await page0.setViewportSize({ width: 1280, height: 813 });
  const projectId = first.projectId;
  const year = Number((await dayOf(page0, 0)).slice(0, 4));
  const [j1, j2, j3, j4] = [await dayOf(page0, 1), await dayOf(page0, 2), await dayOf(page0, 3), await dayOf(page0, 4)];
  // Le calendrier posé par l'essai : sept jours sur sept, fermé à J+1 et J+2, aucun férié retenu ; Paul est absent à J+3 et J+4.
  await api(page0, 'workcal.setTeam', {
    rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' }))], anchor: null },
    closed: [{ from: j1, to: j2, part: 'day' }],
    worked: [],
    alsaceMoselle: false,
    holidaysOff: [year - 1, year, year + 1].flatMap((y) => METROPOLE_KEYS.map((key) => ({ year: y, key }))),
  });
  await api(page0, 'workcal.setPerson', { account: null, name: 'Paul', rhythms: [], off: [{ from: j3, to: j4, part: 'day' }], worked: [] });
  await setCard(page0, projectId, 'Carte 1', { echeance: j3 }); // équipe : aujourd'hui (1) + J+3 (1) = 2 jours de travail
  await setCard(page0, projectId, 'Carte 2', { echeance: j4 }); // équipe : aujourd'hui, J+3, J+4 = 3 jours de travail
  await setCard(page0, projectId, 'Carte 3', { echeance: j4, responsable: 'Paul' }); // Paul : aujourd'hui seulement (absent J+3 et J+4) = 1
  await api(page0, 'rule.create', { projectId, viewKey: 'kanban', name: 'Dans 2 jours', spec: { when: { kind: 'dueIn', days: 2 }, only: [], then: [{ kind: 'comment', text: 'Alerte' }] } });
  const c1 = await itemOf(page0, projectId, 'Carte 1');
  const c2 = await itemOf(page0, projectId, 'Carte 2');
  const c3 = await itemOf(page0, projectId, 'Carte 3');

  const run = await reopen(s, 'Jours', first.app, 3);
  const page = run.page;
  await expect.poll(() => comments(page, c1.id), { timeout: 30_000 }).toEqual(['Alerte']);
  await expect.poll(() => comments(page, c3.id), { timeout: 30_000 }).toEqual(['Alerte']);
  await expect.poll(() => toursFinis(page), { timeout: 30_000 }).toBeGreaterThan(0); // le tour de l'ouverture est fini
  expect(await comments(page, c2.id)).toEqual([]); // 3 jours de travail : pas encore « dans 2 jours ou moins »
  const fired = (await api<{ fired: { itemId: string; fireKey: string }[] }>(page, 'rule.listFired', { projectId })).fired;
  expect(fired.map((f) => [f.itemId, f.fireKey]).sort()).toEqual([[c1.id, `${j3}:in2`], [c3.id, `${j4}:in2`]].sort());
  await run.app.close();
});
