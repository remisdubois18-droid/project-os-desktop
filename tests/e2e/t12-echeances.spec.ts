/**
 * T12c — règles d'échéance à l'ouverture de l'application, au vrai produit assemblé (UC-37, UC-42 partiels). Cartes à échéance explicite, calculée **à partir du
 * jour de l'application** (jamais une date ni un jour de la semaine écrits en dur) : ouvrir l'application sur le projet → l'effet est là, **une fois** ; la
 * rouvrir → rien de plus ; changer l'échéance → la règle peut agir de nouveau ; le jour change application ouverte (horloge de l'application avancée, comme
 * `tl1b-*`) → la carte du lendemain reçoit sa règle ; pause → une phrase, rien d'écrit ; l'éditeur propose les trois échéances et le nombre de jours, au clavier.
 * 1280×813 : la disposition ne bouge pas. Les contrôles dont l'état suit l'écriture au serveur se cliquent puis on attend l'état (jamais `check()`).
 */
import { expect, test, type Page } from '@playwright/test';
import { launch, sandbox, type Sandbox } from './app';
import { frenchHolidays } from '../../src/core/domain/public-holidays';

/** Clés des fériés de métropole (le serveur refuse de retirer un férié d'Alsace-Moselle quand la case n'est pas cochée). */
const METROPOLE_KEYS = frenchHolidays(2000).map((h) => h.key);
import { api, setupFree } from './helpers/t6-colonnes';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';

/** Jour de l'application (AAAA-MM-JJ, local) décalé de `n` jours : l'horloge du navigateur, jamais une date écrite en dur. */
const dayOf = (page: Page, n = 0): Promise<string> =>
  page.evaluate((k) => {
    const d = new Date();
    d.setDate(d.getDate() + k);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, n);
/**
 * CAL-d : « dans N jours » compte les jours de travail. L'essai part du jour réel de l'application et **pose lui-même son calendrier** : sept jours sur sept,
 * aucun férié proposé retenu pour l'année précédente, l'année en cours et la suivante. Le résultat ne dépend alors ni du jour de la semaine ni d'un férié ;
 * l'attendu est écrit d'après ce calendrier (chaque jour compte 1), jamais recalculé par la fonction essayée.
 */
const sevenDays = async (page: Page): Promise<void> => {
  const year = Number((await dayOf(page, 0)).slice(0, 4));
  await api(page, 'workcal.setTeam', {
    rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' }))], anchor: null },
    closed: [],
    worked: [],
    alsaceMoselle: false,
    holidaysOff: [year - 1, year, year + 1].flatMap((y) => METROPOLE_KEYS.map((key) => ({ year: y, key }))),
  });
};
const itemOf = async (page: Page, projectId: string, title: string) => (await api<{ id: string; title: string; rev: number }[]>(page, 'items.list', { projectId })).find((i) => i.title === title)!;
const setDue = async (page: Page, projectId: string, title: string, due: string) => {
  const it = await itemOf(page, projectId, title);
  await api(page, 'items.update', { id: it.id, rev: it.rev, fields: { echeance: due } });
};
const comments = async (page: Page, itemId: string) => (await api<{ comments: { text: string }[] }>(page, 'comment.list', { itemId })).comments.map((c) => c.text);
const firstCol = (page: Page) => page.locator('.kanban-col').first();

/** Tours d'échéance finis dans la fenêtre (`data-tours-echeance`, QA-N06) : attendre la fin d'un tour plutôt qu'une durée fixe. */
const toursFinis = (page: Page): Promise<number> => page.evaluate('Number(document.documentElement.dataset.toursEcheance || 0)') as Promise<number>;

/** Relance l'application (nouvelle session d'écran, donc nouvelle ouverture du projet) ; l'horloge de l'application est installée avant d'ouvrir le tableau. */
async function reopen(s: Sandbox, name: string, old: { close: () => Promise<void> }, cards: number) {
  await old.close();
  const next = await launch(s);
  await next.page.clock.install();
  await ouvrirProjet(next.page, name);
  await ongletProjet(next.page, 'Kanban', { exact: true });
  await expect(next.page.locator('.kanban-card')).toHaveCount(cards, { timeout: 30_000 });
  return next;
}

test('à l’ouverture : l’effet est là une fois ; rouvrir ne refait rien ; échéance changée, la règle agit de nouveau ; le jour change application ouverte ; disposition inchangée', async () => {
  test.setTimeout(480_000);
  const s = sandbox();
  const first = await setupFree(s, 'Échéances', 3);
  const projectId = first.projectId;
  const today = await dayOf(first.page, 0);
  const c1 = await itemOf(first.page, projectId, 'Carte 1');
  const c2 = await itemOf(first.page, projectId, 'Carte 2');
  const c3 = await itemOf(first.page, projectId, 'Carte 3');
  await sevenDays(first.page);
  await setDue(first.page, projectId, 'Carte 1', today);
  await setDue(first.page, projectId, 'Carte 2', await dayOf(first.page, 2));
  await setDue(first.page, projectId, 'Carte 3', await dayOf(first.page, 1)); // demain : « aujourd'hui » après minuit
  await api(first.page, 'rule.create', { projectId, viewKey: 'kanban', name: 'Du jour', spec: { when: { kind: 'dueToday' }, only: [], then: [{ kind: 'comment', text: 'Pour aujourd’hui' }] } });
  await api(first.page, 'rule.create', { projectId, viewKey: 'kanban', name: 'Bientôt', spec: { when: { kind: 'dueIn', days: 3 }, only: [], then: [{ kind: 'comment', text: 'Bientôt dû' }] } });

  // Ouvrir l'application sur le projet → l'effet est là, une fois par carte et par règle.
  let run = await reopen(s, 'Échéances', first.app, 3);
  const page = () => run.page;
  // Disposition mesurée dès que les cartes sont là, avant l'effet des règles (même fenêtre, même session).
  // Disposition = position et largeur des colonnes (rien d'inséré au-dessus du tableau, aucune colonne élargie). La hauteur suit le contenu
  // des cartes : la ligne « 2 commentaires » apparaît quand la règle a commenté, avant ou après cette mesure selon la vitesse du poste (D-163).
  // Après l'entrée de la page (D-374 : glissement de 6 px en 0,18 s) : mesurée pendant, la colonne était 0,6 px plus bas (GitHub, D-383).
  await page().evaluate('Promise.all(document.getAnimations().filter((a) => a.timeline === document.timeline).map((a) => a.finished)).then(() => true)');
  const boxBefore = (await firstCol(page()).boundingBox())!;
  // Sept jours sur sept : l'échéance du jour compte 1 jour de travail (CAL-d, PD-3), donc « dans 3 jours de travail ou moins » agit aussi sur la carte 1.
  await expect.poll(() => comments(page(), c1.id), { timeout: 30_000 }).toEqual(['Pour aujourd’hui', 'Bientôt dû']);
  await expect.poll(() => comments(page(), c2.id)).toEqual(['Bientôt dû']); // dans 2 jours : 3 jours de travail, aujourd'hui compris
  await expect.poll(() => comments(page(), c3.id)).toEqual(['Bientôt dû']); // demain : 2 jours de travail
  const done = () => api<{ runs: { status: string }[] }>(page(), 'rule.list', { projectId }).then((r) => r.runs.filter((x) => x.status === 'done').length);
  const fired = () => api<{ fired: unknown[] }>(page(), 'rule.listFired', { projectId }).then((r) => r.fired.length);
  await expect.poll(done).toBe(4);
  expect(await fired()).toBe(4);
  // La mise en page n'a pas bougé d'un pixel.
  const boxAfter = (await firstCol(page()).boundingBox())!;
  expect({ x: boxAfter.x, y: boxAfter.y, width: boxAfter.width }).toEqual({ x: boxBefore.x, y: boxBefore.y, width: boxBefore.width });

  // Rouvrir l'application : rien de plus.
  run = await reopen(s, 'Échéances', run.app, 3);
  await expect.poll(() => toursFinis(page()), { timeout: 30_000 }).toBeGreaterThan(0); // le tour de l'ouverture est fini
  expect(await comments(page(), c1.id)).toEqual(['Pour aujourd’hui', 'Bientôt dû']);
  expect(await comments(page(), c2.id)).toEqual(['Bientôt dû']);
  expect(await fired()).toBe(4);
  expect(await done()).toBe(4);

  // Changer l'échéance de la carte 2 (dans 3 jours : 4 jours de travail, hors de « 3 ou moins » : rien) puis demain (2 jours de travail) : nouvelle échéance, nouvelle marque.
  await setDue(page(), projectId, 'Carte 2', await dayOf(page(), 3));
  run = await reopen(s, 'Échéances', run.app, 3);
  await expect.poll(() => toursFinis(page()), { timeout: 30_000 }).toBeGreaterThan(0); // le tour de l'ouverture est fini
  expect(await comments(page(), c2.id)).toEqual(['Bientôt dû']);
  await setDue(page(), projectId, 'Carte 2', await dayOf(page(), 1));
  run = await reopen(s, 'Échéances', run.app, 3);
  await expect.poll(() => comments(page(), c2.id), { timeout: 30_000 }).toEqual(['Bientôt dû', 'Bientôt dû']);
  expect(await comments(page(), c1.id)).toEqual(['Pour aujourd’hui', 'Bientôt dû']);
  expect(await fired()).toBe(5);

  // Le jour change application ouverte : la carte 3 (échéance de demain) devient « aujourd'hui » → la règle du jour agit, sans rouvrir.
  await page().clock.fastForward(24 * 60 * 60 * 1000 + 60_000);
  await expect.poll(() => comments(page(), c3.id), { timeout: 30_000 }).toEqual(['Bientôt dû', 'Pour aujourd’hui']);
  expect(await comments(page(), c1.id)).toEqual(['Pour aujourd’hui', 'Bientôt dû']); // la carte 1 est maintenant « dépassée » : aucune règle de ce nom ; sa marque « dans 3 jours » tient, rien de plus
  await run.app.close();
});

test('en pause : une phrase, rien d’écrit ; l’éditeur propose les trois échéances et le nombre de jours, au clavier', async () => {
  test.setTimeout(360_000);
  const s = sandbox();
  const first = await setupFree(s, 'Pause', 2);
  const projectId = first.projectId;
  const c1 = await itemOf(first.page, projectId, 'Carte 1');
  await setDue(first.page, projectId, 'Carte 1', await dayOf(first.page, 1)); // demain : dans 4 jours ou moins
  // Écrire la règle par l'éditeur, avec le nombre de jours.
  const page0 = first.page;
  await page0.getByTestId('kanban-board-menu').click();
  await page0.getByRole('menuitem', { name: /^Règles des cartes sans statut/ }).click();
  await expect(page0.getByTestId('rules-dialog')).toBeVisible();
  await page0.getByTestId('rules-add').click();
  const when = page0.getByTestId('rule-editor-when');
  await expect(when.locator('option')).toHaveText([
    'Une carte arrive dans une colonne',
    'Une étiquette est posée sur une carte',
    'Une carte est cochée « Terminé »',
    'L’échéance d’une carte est dans N jours de travail ou moins',
    'L’échéance d’une carte est aujourd’hui',
    'L’échéance d’une carte est dépassée',
  ]);
  await when.selectOption('dueIn');
  await page0.getByTestId('rule-editor-days').fill('4');
  await expect(page0.getByTestId('rule-editor-due-note')).toContainText('Cette règle agit quand vous ouvrez l’application, une fois par carte et par échéance.');
  await page0.getByRole('combobox', { name: 'Alors… 1' }).selectOption('comment');
  await page0.getByRole('textbox', { name: 'Texte du commentaire' }).fill('Relance');
  await page0.getByTestId('rule-editor-save').click();
  await expect(page0.getByTestId('rule-editor')).toBeHidden();
  await expect(page0.getByTestId('rules-row')).toContainText('Quand l’échéance d’une carte est dans 4 jours de travail ou moins, alors ajouter un commentaire');
  await expect(page0.getByTestId('rules-dialog')).toContainText('Une règle d’échéance agit, elle, quand vous ouvrez l’application.');
  await page0.keyboard.press('Escape');
  await expect(page0.getByTestId('kanban-board-menu')).toBeFocused();
  // Pause (celle de T11) puis ouverture de l'application : phrase, rien d'écrit.
  await api(page0, 'automation.setPaused', { projectId, paused: true });
  let run = await reopen(s, 'Pause', first.app, 2);
  await expect(run.page.getByText('Règles d’échéance non appliquées sur 1 carte : les automatismes sont en pause.')).toBeVisible({ timeout: 30_000 });
  expect(await comments(run.page, c1.id)).toEqual([]);
  expect((await api<{ fired: unknown[] }>(run.page, 'rule.listFired', { projectId })).fired).toEqual([]);
  // Reprise puis ouverture de l'application : la règle agit.
  await api(run.page, 'automation.setPaused', { projectId, paused: false });
  run = await reopen(s, 'Pause', run.app, 2);
  await expect.poll(() => comments(run.page, c1.id), { timeout: 30_000 }).toEqual(['Relance']);
  await run.app.close();
});
