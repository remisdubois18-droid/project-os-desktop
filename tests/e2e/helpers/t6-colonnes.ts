/**
 * Aides d'essai de T6a : monter un tableau libre à trois colonnes, et glisser une colonne par son en-tête à la souris réelle
 * (glisser natif de Chromium). `helpers/kanban.ts` ne glisse que des cartes. Le test garde la charge de vérifier le résultat.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { launch, type Sandbox } from '../app';
import { applyHostedDisplay } from './kanban';
import { ongletProjet } from './onglets-projet';

export async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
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

export interface Col {
  id: string;
  label: string;
  rank: string;
}
export const boardOf = (page: Page, projectId: string) => api<{ columns: Col[]; placements: { itemId: string; columnId: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' });
/** Noms des colonnes dans l'ordre du tableau lu (rang puis identifiant). */
export async function orderOf(page: Page, projectId: string): Promise<string[]> {
  const b = await boardOf(page, projectId);
  return [...b.columns].sort((x, y) => (x.rank < y.rank ? -1 : x.rank > y.rank ? 1 : x.id < y.id ? -1 : 1)).map((c) => c.label);
}
export const colId = async (page: Page, projectId: string, label: string) => (await boardOf(page, projectId)).columns.find((c) => c.label === label)!.id;

export const col = (page: Page, columnId: string): Locator => page.locator(`.kanban-col[data-column-id="${columnId}"]`);
export const header = (page: Page, columnId: string): Locator => col(page, columnId).locator('.kanban-col-header');
export const colMenu = (page: Page, columnId: string): Locator => col(page, columnId).getByTestId('kanban-col-menu');
export const live = (page: Page): Locator => page.getByTestId('kanban-live');
/** Noms affichés des colonnes, de gauche à droite (colonnes dépliées : titre ; repliées : le nom de la bande). */
export const shownOrder = (page: Page) =>
  page.locator('.kanban-col').evaluateAll((els) => els.map((e) => (e.querySelector('.kanban-col-header > span:first-child') ?? e.querySelector('.kanban-fold-label'))?.textContent?.trim() ?? ''));

/** Espace + projet « Tableau libre » avec `count` cartes « Carte n » ; les trois colonnes de départ sont créées. */
export async function setupFree(s: Sandbox, projectName: string, count: number, withColumns = true, method: RegExp = /Tableau libre/, typeKey = 'carte') {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Colonnes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Colonnes'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: method }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey, title: `Carte ${n}` });
  await ongletProjet(page, 'Kanban', { exact: true });
  if (count > 0) await expect(page.locator('.kanban-card')).toHaveCount(count);
  if (withColumns) {
    await page.getByTestId('kanban-start-columns').click();
    await expect(page.locator('.kanban-col')).toHaveCount(3);
  }
  return { app, page, projectId };
}

/** Types du navigateur décrits ici : les essais sont compilés sans la bibliothèque DOM. */
type Box = { x: number; y: number; width: number; height: number };

/**
 * Glisse la colonne `fromId` par son en-tête et la lâche sur le côté `side` de la colonne `toId` (moitié gauche ou droite). Les deux points
 * sont calculés avant d'appuyer ; la souris parcourt le trajet en plusieurs pas. La prise est le bord gauche de l'en-tête (jamais « Menu »).
 */
export async function dragColumn(page: Page, fromId: string, toId: string, side: 'left' | 'right', onHold?: () => Promise<void>): Promise<void> {
  // D-226 : dans une fenêtre courte (1008×663 sur l'ouvrier Windows), l'en-tête pouvait être hors de la zone visible du
  // contenu défilé (1 px au-dessus) : l'appui ne lançait pas le glisser. En-tête puis cible amenés à l'écran avant la mesure.
  const gripLocator = col(page, fromId).locator('.kanban-col-header, [data-testid="kanban-fold-open"]').first();
  // Point réellement atteignable : dans la fenêtre, dans la zone visible du contenu défilé (`.content`) et du tableau.
  const reachable = async (pt: { x: number; y: number }) =>
    page.evaluate((q) => {
      const g = globalThis as unknown as { innerWidth: number; innerHeight: number; document: { querySelector(s: string): { getBoundingClientRect(): { left: number; right: number; top: number; bottom: number } } | null } };
      const c = g.document.querySelector('.content')?.getBoundingClientRect();
      const b = g.document.querySelector('.view.kanban[data-board-mode="free"]')?.getBoundingClientRect();
      const inWin = q.x >= 1 && q.y >= 1 && q.x <= g.innerWidth - 1 && q.y <= g.innerHeight - 1;
      const inContent = !c || (q.y >= c.top + 1 && q.y <= c.bottom - 1);
      const inBoard = !b || (q.x >= b.left + 1 && q.x <= b.right - 1);
      return inWin && inContent && inBoard;
    }, pt);
  // Défilement automatique du produit pendant le glisser (KanbanView `autoScroll`) : à moins de min(96, largeur/4) px d'un bord
  // du tableau, chaque survol le fait défiler — le point de dépôt glisserait d'une colonne. Le tableau est placé (scrollLeft)
  // pour que l'appui et le dépôt soient hors de ces bandes, ou dans une bande sans effet (bord gauche à 0, droit au maximum).
  // Appui : n'importe où sur l'en-tête (10 px des bords) ; dépôt : n'importe où dans la moitié choisie de la cible (8 px du
  // milieu et des bords) — l'index ne dépend que des milieux des autres colonnes (core/domain/board-arrange `columnDropIndex`).
  const measure = async () => {
    const g = (await gripLocator.boundingBox()) as Box;
    const t = (await col(page, toId).boundingBox()) as Box;
    const mid = t.x + t.width / 2;
    return {
      grip: g,
      y: { from: g.y + g.height / 2, to: t.y + 40 },
      fromRange: [g.x + 10, g.x + g.width - 10] as const,
      toRange: (side === 'left' ? [t.x + 8, mid - 8] : [mid + 8, t.x + t.width - 8]) as readonly [number, number],
      prefer: { from: g.x + 10, to: side === 'left' ? t.x + 12 : t.x + t.width - 12 },
    };
  };
  const board = page.locator('.view.kanban[data-board-mode="free"]');
  const geo: { left: number; right: number; edge: number; s: number; max: number } = await board.evaluate((e) => {
    const el = e as unknown as { scrollLeft: number; scrollWidth: number; clientWidth: number; getBoundingClientRect(): { left: number; right: number; width: number } };
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, edge: Math.min(96, r.width / 4), s: el.scrollLeft, max: el.scrollWidth - el.clientWidth };
  });
  // Point de [lo, hi] le plus proche de `want` dans une partie sûre pour le défilement `sl`, ou null.
  const pick = (lo: number, hi: number, want: number, sl: number): number | null => {
    const safe: [number, number][] = [[geo.left + geo.edge, geo.right - geo.edge]];
    if (sl === 0) safe.push([geo.left + 1, geo.left + geo.edge]);
    if (sl === geo.max) safe.push([geo.right - geo.edge, geo.right - 1]);
    let best: number | null = null;
    for (const [a, b] of safe) {
      const l = Math.max(lo, a);
      const h = Math.min(hi, b);
      if (l > h) continue;
      const x = Math.min(Math.max(want, l), h);
      if (best === null || Math.abs(x - want) < Math.abs(best - want)) best = x;
    }
    return best;
  };
  type Scrolls = { board: number; content: number };
  const scrolls = (): Promise<Scrolls> =>
    page.evaluate(() => {
      const d = (globalThis as unknown as { document: { querySelector(q: string): { scrollLeft: number; scrollTop: number } | null } }).document;
      return { board: d.querySelector('.view.kanban[data-board-mode="free"]')?.scrollLeft ?? 0, content: d.querySelector('.content')?.scrollTop ?? 0 };
    });
  const restore = (v: Scrolls) =>
    page.evaluate((x) => {
      const d = (globalThis as unknown as { document: { querySelector(q: string): { scrollLeft: number; scrollTop: number } | null } }).document;
      const b = d.querySelector('.view.kanban[data-board-mode="free"]');
      const c = d.querySelector('.content');
      if (b) b.scrollLeft = x.board;
      if (c) c.scrollTop = x.content;
    }, v);
  let m = await measure();
  let from = { x: m.prefer.from, y: m.y.from };
  let to = { x: m.prefer.to, y: m.y.to };
  // 1. Geste d'origine, inchangé, quand il est déjà sûr (en-tête visible, appui et dépôt hors des bandes actives).
  const safeNow = (await reachable(from)) && (await reachable(to)) && (geo.max === 0 || (pick(from.x, from.x, from.x, geo.s) !== null && pick(to.x, to.x, to.x, geo.s) !== null));
  if (!safeNow) {
    // 2. En-tête (et cible) amenés à l'écran, puis défilement du tableau choisi pour des points sûrs.
    const original = await scrolls();
    await gripLocator.scrollIntoViewIfNeeded();
    if (!(await reachable({ x: m.prefer.to, y: m.y.to }))) {
      await col(page, toId).scrollIntoViewIfNeeded();
      await gripLocator.scrollIntoViewIfNeeded();
    }
    m = await measure();
    geo.s = (await scrolls()).board;
    let chosen: { sl: number; f: number; t: number } | null = null;
    if (geo.max > 0) {
      for (let sl = 0; sl <= geo.max; sl++) {
        const d = geo.s - sl;
        const f = pick(m.fromRange[0] + d, m.fromRange[1] + d, m.prefer.from + d, sl);
        const t = pick(m.toRange[0] + d, m.toRange[1] + d, m.prefer.to + d, sl);
        if (f !== null && t !== null && (chosen === null || Math.abs(sl - geo.s) < Math.abs(chosen.sl - geo.s))) chosen = { sl, f, t };
      }
    } else chosen = { sl: 0, f: m.prefer.from, t: m.prefer.to };
    if (chosen === null) {
      // 3. Aucun placement sûr (déplacement plus long que la bande sûre) : geste d'origine, défilement horizontal d'origine
      // rétabli (le défilement automatique du produit joue alors, comme avant ce correctif) ; le défilement vertical qui a
      // rendu l'en-tête visible est gardé (revue adverse de D-226).
      await restore({ board: original.board, content: (await scrolls()).content });
      m = await measure();
      from = { x: m.prefer.from, y: m.y.from };
      to = { x: m.prefer.to, y: m.y.to };
    } else {
      if (chosen.sl !== geo.s) await board.evaluate((e, v) => { (e as unknown as { scrollLeft: number }).scrollLeft = v; }, chosen.sl);
      // Nouvelle mesure après défilement : les points prévus doivent tomber dans les plages relevées, sinon ils sont repris
      // sur la mesure réelle (le défilement effectif peut différer d'un pixel).
      m = await measure();
      const inside = (x: number, r: readonly [number, number]) => x >= r[0] - 1 && x <= r[1] + 1;
      const f = inside(chosen.f, m.fromRange) ? chosen.f : pick(m.fromRange[0], m.fromRange[1], m.prefer.from, chosen.sl);
      const t = inside(chosen.t, m.toRange) ? chosen.t : pick(m.toRange[0], m.toRange[1], m.prefer.to, chosen.sl);
      if (f === null || t === null) throw new Error('Glisser de colonne impossible : la mesure après défilement ne laisse plus de point sûr.');
      from = { x: f, y: m.y.from };
      to = { x: t, y: m.y.to };
      if (!(await reachable(from))) throw new Error(`Glisser de colonne impossible : l'appui (${Math.round(from.x)}, ${Math.round(from.y)}) reste hors de la zone visible.`);
    }
  }
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 6, from.y + 4, { steps: 3 });
  await page.mouse.move((from.x + to.x) / 2, to.y, { steps: 8 });
  await page.mouse.move(to.x, to.y, { steps: 8 });
  if (onHold) await onHold();
  await page.mouse.up();
}
