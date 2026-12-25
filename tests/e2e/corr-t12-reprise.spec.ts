/**
 * CORR-T12-REPRISE (UC-16, UC-37 ; D-132 (5)) — au vrai produit assemblé : règle d'échéance active, pause posée, ouverture du projet : rien n'agit ;
 * pause levée dans « Règles des cartes sans statut… » : l'effet est là **sans rouvrir l'application**, une seule fois ; rouvrir : rien de plus. 1280×813 inchangé.
 * Échéance calculée à partir de l'horloge de l'application (jamais une date écrite en dur) ; on attend l'état, jamais de `check()`.
 */
import { expect, test, type Page } from '@playwright/test';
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

/** Tours d'échéance finis dans la fenêtre (`data-tours-echeance`, QA-N06) : attendre la fin d'un tour plutôt qu'une durée fixe. */
const toursFinis = (page: Page): Promise<number> => page.evaluate('Number(document.documentElement.dataset.toursEcheance || 0)') as Promise<number>;

async function reopen(s: Sandbox, name: string, old: { close: () => Promise<void> }, cards: number) {
  await old.close();
  const next = await launch(s);
  // Taille de page de l'essai (1280×813) imposée, comme cal-cadence-jours et cal-echeances-jours : sous Windows, la fenêtre est ramenée à la zone de travail (1008×663 sur l'ouvrier).
  await next.page.setViewportSize({ width: 1280, height: 813 });
  await next.page.clock.install();
  await ouvrirProjet(next.page, name);
  await ongletProjet(next.page, 'Kanban', { exact: true });
  await expect(next.page.locator('.kanban-card')).toHaveCount(cards, { timeout: 30_000 });
  return next;
}

test('pause posée : rien n’agit ; pause levée dans la fenêtre : l’effet est là sans rouvrir, une seule fois ; rouvrir : rien de plus', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const first = await setupFree(s, 'Reprise', 2);
  const projectId = first.projectId;
  const items = await api<{ id: string; title: string; rev: number }[]>(first.page, 'items.list', { projectId });
  const c1 = items.find((i) => i.title === 'Carte 1')!;
  await api(first.page, 'items.update', { id: c1.id, rev: c1.rev, fields: { echeance: await dayOf(first.page, 0) } });
  await api(first.page, 'rule.create', { projectId, viewKey: 'kanban', name: 'Du jour', spec: { when: { kind: 'dueToday' }, only: [], then: [{ kind: 'comment', text: 'Reprise faite' }] } });
  await api(first.page, 'automation.setPaused', { projectId, paused: true });

  const run = await reopen(s, 'Reprise', first.app, 2);
  const page = run.page;
  await expect(page.getByText('Règles d’échéance non appliquées sur 1 carte : les automatismes sont en pause.')).toBeVisible({ timeout: 30_000 });
  expect(await comments(page, c1.id)).toEqual([]);
  const col = page.locator('.kanban-col').first();
  const before = (await col.boundingBox())!;
  expect(await page.evaluate(() => { const w = globalThis as unknown as { innerWidth: number; innerHeight: number }; return [w.innerWidth, w.innerHeight]; })).toEqual([1280, 813]);

  // Lever la pause dans « Règles des cartes sans statut… » : l'effet est là sans rouvrir l'application.
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: /^Règles des cartes sans statut/ }).click();
  await expect(page.getByTestId('rules-dialog')).toBeVisible();
  const toursAvant = await toursFinis(page); // le tour de l'ouverture (bloqué par la pause) est fini : sa phrase est affichée
  await page.getByTestId('rules-pause').click();
  await expect(page.getByTestId('rules-pause')).toHaveText('Mettre les automatismes en pause');
  await expect.poll(() => comments(page, c1.id), { timeout: 30_000 }).toEqual(['Reprise faite']);
  await expect.poll(() => toursFinis(page), { timeout: 30_000 }).toBeGreaterThan(toursAvant); // le tour de la reprise est fini
  expect(await comments(page, c1.id)).toEqual(['Reprise faite']); // une seule fois
  await page.keyboard.press('Escape');
  const after = (await col.boundingBox())!;
  expect(after.width).toBe(before.width); // la hauteur suit le contenu des cartes (un commentaire vient d’être ajouté) : seule la largeur est comparée

  // Rouvrir l'application : rien de plus.
  const again = await reopen(s, 'Reprise', run.app, 2);
  await expect.poll(() => toursFinis(again.page), { timeout: 30_000 }).toBeGreaterThan(0); // le tour de l'ouverture est fini
  expect(await comments(again.page, c1.id)).toEqual(['Reprise faite']);
  expect((await api<{ fired: unknown[] }>(again.page, 'rule.listFired', { projectId })).fired).toHaveLength(1);
  await again.app.close();
});
