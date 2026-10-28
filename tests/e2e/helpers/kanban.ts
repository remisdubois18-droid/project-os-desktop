/**
 * Glisser-déposer d'une carte du Kanban piloté comme le ferait une personne : souris réelle, glisser HTML5 natif
 * de Chromium (`dragstart`, `dragover`, `drop`), sans événement simulé.
 *
 * Pourquoi ne pas appeler `locator.dragTo` : Playwright appuie sur le bouton, puis fait défiler la cible dans la
 * zone visible, *puis* déplace la souris. Quand la fenêtre est courte et que la colonne cible déborde du bas, ce
 * défilement se produit entre l'appui et le premier mouvement ; pour lancer le glissement, Chromium refait le test de
 * collision à la position d'appui, dans la mise en page défilée : il tombe dans la colonne, sous la carte, et ne lance
 * aucun glissement (ni `dragstart`, ni dépôt). Marge de la carte : la moitié de sa hauteur (le pointeur est à son
 * centre) ; une carte plus courte a moins de marge. Relevé sous Linux lors du correctif (non remesuré depuis) : dans
 * la fenêtre de 1280×813 px utiles (écran xvfb de 1440×900), le défilement n'est que de 5 px, le pointeur reste sur la
 * carte et `dragTo` réussit ; à 1024×733, il est de 102 px et `dragTo` échoue. Avec `POS_E2E_WINDOW=1024x700` (voir
 * `applyHostedDisplay`), `dragTo` échoue comme sous Windows ; ce module y réussit. **Hypothèse, non mesurée** : l'écran
 * du poste Windows hébergé (1024×768 supposé) raccourcit ainsi la fenêtre ; seule la signature de l'échec Windows a été
 * reproduite. La ligne `[e2e] glisser … fenêtre W×H px` imprimée à chaque glissement donnera la taille réelle au
 * prochain passage.
 *
 * Ici, les deux points (carte, dépôt) sont calculés **avant** d'appuyer, vérifiés atteignables par la souris
 * (`elementFromPoint` : fenêtre, rognage du tableau, notification qui masquerait la cible) et tenus à distance des bords
 * (zone de défilement automatique de Chromium et du tableau) ; rien ne défile entre l'appui et le dépôt. Le glissement
 * est ensuite parcouru en plusieurs pas, comme une main. Un échec dit où il s'est arrêté (fenêtre, points, événements vus).
 *
 * Le test garde la charge de vérifier le résultat (carte dans la colonne, notification de refus, persistance) :
 * ce module garantit seulement que la carte a été lâchée sur la colonne visée.
 */
import { test, type ElectronApplication, type Page } from '@playwright/test';

/** Types du navigateur décrits ici : les tests sont compilés sans la bibliothèque DOM. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export interface El {
  contains(other: unknown): boolean;
  closest(selector: string): El | null;
  getBoundingClientRect(): Box;
  dataset: Record<string, string | undefined>;
  scrollWidth: number;
  clientWidth: number;
}
export interface Doc {
  querySelector(selector: string): El | null;
  elementFromPoint(x: number, y: number): El | null;
  addEventListener(type: string, listener: (e: { target: unknown }) => void, capture: boolean): void;
}
export interface Win {
  document: Doc;
  innerWidth: number;
  innerHeight: number;
  __posDnd?: Seen;
}

export interface Point {
  x: number;
  y: number;
}
/** Événements de glisser-déposer vus par la page depuis l'armement (`dragstart`, colonnes ayant reçu un `drop`). */
export interface Seen {
  dragstart: number;
  drops: string[];
}
export interface Layout {
  win: { w: number; h: number };
  card: Point | null;
  target: Point | null;
}

/** Zone de défilement automatique des bords pendant un glisser : le pointeur reste en deçà (px). */
export const EDGE = 48;

/**
 * Écran court simulé (hypothèse de l'écran hébergé, voir l'en-tête) : `POS_E2E_WINDOW=1024x700` fixe la taille utile
 * (zone de la page, en px) de la fenêtre principale ; sans cette variable, ne fait rien. À appeler après chaque
 * `launch`. Honorée seulement par les parcours qui l'appellent (`tranche1.spec.ts`, `studio.spec.ts`) : sur le reste
 * de la suite, la variable est sans effet.
 */
export async function applyHostedDisplay(app: ElectronApplication): Promise<void> {
  const m = /^(\d{3,5})x(\d{3,5})$/.exec(process.env.POS_E2E_WINDOW ?? '');
  if (!m) return;
  await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setContentSize(size.w, size.h), { w: Number(m[1]), h: Number(m[2]) });
}

/** Arme l'enregistreur d'événements de la page et le remet à zéro. */
export async function arm(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = globalThis as unknown as Win;
    if (w.__posDnd) {
      w.__posDnd.dragstart = 0;
      w.__posDnd.drops = [];
      return;
    }
    const seen: Seen = { dragstart: 0, drops: [] };
    w.__posDnd = seen;
    w.document.addEventListener('dragstart', () => void seen.dragstart++, true);
    w.document.addEventListener('drop', (e) => void seen.drops.push((e.target as El).closest('.kanban-col')?.dataset.state ?? '?'), true);
  });
}

export const seenBy = (page: Page): Promise<Seen> => page.evaluate(() => ({ ...(globalThis as unknown as Win).__posDnd! }));

/**
 * Points d'appui (carte) et de dépôt (colonne), ou `null` quand le point n'est pas atteignable par la souris :
 * hors fenêtre, rogné par le tableau, masqué par un autre élément (notification, dialogue) ou trop près d'un bord.
 */
function layout(page: Page, ref: string, state: string): Promise<Layout> {
  return page.evaluate(
    ({ ref, state, edge }) => {
      const w = globalThis as unknown as Win;
      const d = w.document;
      const card = d.querySelector(`.kanban-card[data-item-ref="${ref}"]`);
      const col = d.querySelector(`.kanban-col[data-state="${state}"]`);
      const board = col?.closest('.kanban') ?? null;
      const win = { w: w.innerWidth, h: w.innerHeight };
      if (!card || !col || !board) return { win, card: null, target: null };
      const mid = (lo: number, hi: number) => (hi > lo ? (lo + hi) / 2 : null);
      const reach = (el: El, x: number | null, y: number | null): Point | null => {
        if (x === null || y === null) return null;
        const hit = d.elementFromPoint(x, y);
        return hit && el.contains(hit) ? { x: Math.round(x), y: Math.round(y) } : null;
      };
      const c = card.getBoundingClientRect();
      const t = col.getBoundingClientRect();
      const b = board.getBoundingClientRect();
      // Tableau plus large que la fenêtre : l'application le fait défiler près de ses bords pendant un glisser
      // (KanbanView `autoScroll`, demande B-6) ; le point de dépôt reste hors de cette zone, sinon la mise en page
      // bougerait sous le pointeur.
      const inset = board.scrollWidth > board.clientWidth ? Math.min(96, (b.right - b.left) / 4) + 4 : 0;
      const cardX = mid(Math.max(c.left, b.left + inset), Math.min(c.right, b.right - inset, win.w - edge));
      const cardY = mid(Math.max(c.top, edge), Math.min(c.bottom, win.h - edge));
      // Dépôt dans le haut de la colonne (en-tête et premières cartes), la partie la plus souvent visible.
      const lo = Math.max(t.top + 24, edge);
      const hi = Math.min(t.bottom - 16, win.h - edge);
      const targetY = hi > lo ? Math.min(Math.max(t.top + 60, lo), hi) : null;
      const targetX = mid(Math.max(t.left, b.left + inset), Math.min(t.right, b.right - inset, win.w - edge));
      return { win, card: reach(card, cardX, cardY), target: reach(col, targetX, targetY) };
    },
    { ref, state, edge: EDGE },
  );
}

export const describe = (l: Layout): string =>
  `fenêtre ${l.win.w}×${l.win.h} px, carte ${l.card ? `atteignable en (${l.card.x}, ${l.card.y})` : 'non atteignable'}, ` +
  `colonne cible ${l.target ? `atteignable en (${l.target.x}, ${l.target.y})` : 'non atteignable'}`;

/** Attend deux relevés identiques et atteignables (mise en page stable, notification éventuelle disparue). */
async function settled(page: Page, ref: string, state: string): Promise<{ card: Point; target: Point; text: string }> {
  const deadline = Date.now() + 10_000;
  let previous = '';
  let last: Layout = await layout(page, ref, state);
  for (;;) {
    const key = JSON.stringify(last);
    if (last.card && last.target && key === previous) return { card: last.card, target: last.target, text: describe(last) };
    if (Date.now() > deadline) {
      throw new Error(
        `Glisser-déposer de ${ref} vers « ${state} » impossible avant l'appui : ${describe(last)}. ` +
          'Si la colonne et la carte ne tiennent pas ensemble dans la fenêtre, utiliser le défilement automatique (kanban-scroll.spec.ts).',
      );
    }
    previous = key;
    await page.waitForTimeout(100);
    last = await layout(page, ref, state);
  }
}

/**
 * Glisse la carte `ref` jusqu'à la colonne `state` à la souris. Échoue si Chromium ne lance pas le glissement ou si
 * le dépôt n'atteint pas la colonne. Quand aucun `dragstart` n'a été vu (rien n'a alors été déplacé), une seconde
 * tentative est faite pour le diagnostic : hors Windows, un glissement qui ne démarre qu'au second geste fait échouer
 * le parcours (défaut de l'application ou de l'essai, jamais une réussite) ; sous Windows seulement, il est toléré et
 * tracé (annotation `dnd-seconde-tentative`, console), le glisser natif n'y ayant pas encore été éprouvé — tolérance
 * de précaution, sans constat qui la prouve nécessaire. Un glissement lancé dont le dépôt échoue n'est jamais rejoué.
 */
export async function dragCardToColumn(page: Page, ref: string, state: string): Promise<void> {
  // La carte et la colonne sont amenées dans la fenêtre *avant* l'appui (jamais de défilement pendant le glissement).
  await page.locator(`.kanban-col[data-state="${state}"]`).scrollIntoViewIfNeeded();
  await page.locator(`.kanban-card[data-item-ref="${ref}"]`).scrollIntoViewIfNeeded();
  let report = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    await arm(page);
    const where = await settled(page, ref, state);
    const distance = Math.hypot(where.target.x - where.card.x, where.target.y - where.card.y);
    await page.mouse.move(where.card.x, where.card.y);
    await page.mouse.down();
    try {
      await page.mouse.move(where.target.x, where.target.y, { steps: Math.min(30, Math.max(6, Math.ceil(distance / 24))) });
    } finally {
      await page.mouse.up();
    }
    const seen = await seenBy(page);
    console.log(`[e2e] glisser ${ref} → « ${state} » : ${where.text}`);
    if (seen.dragstart > 0) {
      if (!seen.drops.includes(state)) {
        throw new Error(`Glisser-déposer de ${ref} vers « ${state} » : le glissement a démarré mais le dépôt n'a pas atteint la colonne (dépôts vus : ${seen.drops.join(', ') || 'aucun'} ; ${where.text}).`);
      }
      if (attempt > 1) {
        if (process.platform !== 'win32') {
          throw new Error(`${report} Le glissement n'a démarré qu'au second geste : toléré sous Windows seulement, refusé ici.`);
        }
        test.info().annotations.push({ type: 'dnd-seconde-tentative', description: report });
        console.warn(`[e2e] ${report}`);
      }
      return;
    }
    report = `Glissement de ${ref} vers « ${state} » : aucun dragstart à la tentative ${attempt} (${where.text}).`;
  }
  throw new Error(`${report} Chromium n'a pas lancé le glissement HTML5 de la carte, deux fois de suite.`);
}

/** Où lâcher la carte dans la colonne `state` : juste avant une carte, juste après une carte, ou en bas de la colonne. */
export type DropSpot = { state: string } & ({ before: string } | { after: string } | { bottom: true });

/**
 * Points d'appui (carte) et de dépôt (position demandée dans la colonne), vérifiés atteignables comme `layout`.
 * « Avant X » vise le haut de la carte X, « après X » son bas, « en bas » juste sous la dernière carte de la colonne (hors
 * la carte glissée) ; une colonne vide se vise dans son haut.
 */
function spotLayout(page: Page, ref: string, spot: DropSpot): Promise<Layout> {
  return page.evaluate(
    ({ ref, spot, edge }) => {
      const w = globalThis as unknown as Win;
      const d = w.document;
      const card = d.querySelector(`.kanban-card[data-item-ref="${ref}"]`);
      const col = d.querySelector(`.kanban-col[data-state="${spot.state}"]`);
      const board = col?.closest('.kanban') ?? null;
      const win = { w: w.innerWidth, h: w.innerHeight };
      if (!card || !col || !board) return { win, card: null, target: null };
      const mid = (lo: number, hi: number) => (hi > lo ? (lo + hi) / 2 : null);
      const reach = (el: El, x: number | null, y: number | null): Point | null => {
        if (x === null || y === null) return null;
        const hit = d.elementFromPoint(x, y);
        return hit && el.contains(hit) ? { x: Math.round(x), y: Math.round(y) } : null;
      };
      const c = card.getBoundingClientRect();
      const t = col.getBoundingClientRect();
      const b = board.getBoundingClientRect();
      const inset = board.scrollWidth > board.clientWidth ? Math.min(96, (b.right - b.left) / 4) + 4 : 0;
      const cardX = mid(Math.max(c.left, b.left + inset), Math.min(c.right, b.right - inset, win.w - edge));
      const cardY = mid(Math.max(c.top, edge), Math.min(c.bottom, win.h - edge));
      const targetX = mid(Math.max(t.left, b.left + inset), Math.min(t.right, b.right - inset, win.w - edge));
      const other = (r: string) => d.querySelector(`.kanban-col[data-state="${spot.state}"] .kanban-card[data-item-ref="${r}"]`);
      let targetY: number | null = null;
      if ('before' in spot) {
        const o = other(spot.before);
        if (o) targetY = o.getBoundingClientRect().top + 6;
      } else if ('after' in spot) {
        const o = other(spot.after);
        if (o) targetY = o.getBoundingClientRect().bottom - 6;
      } else {
        const cards = Array.from((col as unknown as { querySelectorAll(s: string): El[] }).querySelectorAll('.kanban-card')).filter((e) => e.dataset.itemRef !== ref);
        const last = cards[cards.length - 1];
        if (!last) targetY = t.top + 60;
        else {
          const r = last.getBoundingClientRect();
          targetY = r.bottom + 14 < t.bottom - 4 ? r.bottom + 14 : r.bottom - 6;
        }
      }
      if (targetY !== null && (targetY < edge || targetY > win.h - edge)) targetY = null;
      return { win, card: reach(card, cardX, cardY), target: reach(col, targetX, targetY) };
    },
    { ref, spot, edge: EDGE },
  );
}

const spotText = (spot: DropSpot): string => `${'before' in spot ? `avant ${spot.before}` : 'after' in spot ? `après ${spot.after}` : 'en bas'} de « ${spot.state} »`;

/**
 * Glisse la carte `ref` à la souris jusqu'à une position précise d'une colonne. Même rigueur que `dragCardToColumn` (points
 * calculés avant l'appui, vérifiés atteignables, rien ne défile pendant le glissement, même rapport d'échec) ; une seule
 * tentative de diagnostic en plus. `onHold` s'exécute pendant le maintien, juste avant le lâcher (capture d'écran du trait
 * d'insertion). Le test garde la charge de vérifier le résultat.
 */
export async function dragCardToPosition(page: Page, ref: string, spot: DropSpot, onHold?: () => Promise<void>): Promise<void> {
  // La carte et la colonne visée sont amenées dans la fenêtre *avant* l'appui : le haut de la colonne en haut de la zone
  // visible (la colonne est plus haute que la fenêtre quand elle compte beaucoup de cartes : voir `kanban-scroll.spec.ts`
  // pour le défilement pendant le glissement).
  await page.locator(`.kanban-col[data-state="${spot.state}"]`).evaluate((el) => (el as unknown as { scrollIntoView(o: unknown): void }).scrollIntoView({ block: 'start' }));
  await page.locator(`.kanban-card[data-item-ref="${ref}"]`).scrollIntoViewIfNeeded();
  let report = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    await arm(page);
    const deadline = Date.now() + 10_000;
    let previous = '';
    let last = await spotLayout(page, ref, spot);
    while (!(last.card && last.target && JSON.stringify(last) === previous)) {
      if (Date.now() > deadline) {
        throw new Error(`Glisser-déposer de ${ref} ${spotText(spot)} impossible avant l'appui : ${describe(last)}.`);
      }
      previous = JSON.stringify(last);
      await page.waitForTimeout(100);
      last = await spotLayout(page, ref, spot);
    }
    const from = last.card;
    const to = last.target;
    const text = describe(last);
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    try {
      await page.mouse.move(to.x, to.y, { steps: Math.min(30, Math.max(6, Math.ceil(distance / 24))) });
      // Une main ne s'arrête jamais net : quelques petits mouvements sur place font arriver `dragover` à la position finale
      // (le dernier pas d'un déplacement synthétique n'en produit pas toujours un avant le lâcher).
      for (const dy of [1, 0, 1, 0]) {
        await page.mouse.move(to.x, to.y + dy);
        await page.waitForTimeout(60);
      }
      if (onHold) await onHold();
    } finally {
      await page.mouse.up();
    }
    const seen = await seenBy(page);
    console.log(`[e2e] glisser ${ref} → ${spotText(spot)} : ${text}`);
    if (seen.dragstart > 0) {
      if (!seen.drops.includes(spot.state)) {
        throw new Error(`Glisser-déposer de ${ref} ${spotText(spot)} : le glissement a démarré mais le dépôt n'a pas atteint la colonne (dépôts vus : ${seen.drops.join(', ') || 'aucun'} ; ${text}).`);
      }
      if (attempt > 1) {
        if (process.platform !== 'win32') throw new Error(`${report} Le glissement n'a démarré qu'au second geste : toléré sous Windows seulement, refusé ici.`);
        test.info().annotations.push({ type: 'dnd-seconde-tentative', description: report });
        console.warn(`[e2e] ${report}`);
      }
      return;
    }
    report = `Glissement de ${ref} ${spotText(spot)} : aucun dragstart à la tentative ${attempt} (${text}).`;
  }
  throw new Error(`${report} Chromium n'a pas lancé le glissement HTML5 de la carte, deux fois de suite.`);
}

/* ------------------------------------------------------------------------------------------ Colonnes libres (D1B) */

/** Où lâcher la carte dans une colonne libre (`data-column-id`) : avant une carte, après une carte, ou en bas. */
export type FreeSpot = { column: string } & ({ before: string } | { after: string } | { bottom: true });

const freeSpotText = (spot: FreeSpot): string => `${'before' in spot ? `avant ${spot.before}` : 'after' in spot ? `après ${spot.after}` : 'en bas'} de la colonne libre ${spot.column}`;

/** Même calcul que `spotLayout`, pour une colonne libre : elle se vise par `data-column-id`, jamais par `data-state`. */
function freeSpotLayout(page: Page, ref: string, spot: FreeSpot): Promise<Layout> {
  return page.evaluate(
    ({ ref, spot, edge }) => {
      const w = globalThis as unknown as Win;
      const d = w.document;
      const card = d.querySelector(`.kanban-card[data-item-ref="${ref}"]`);
      const col = d.querySelector(`.kanban-col[data-column-id="${spot.column}"]`);
      const board = col?.closest('.kanban') ?? null;
      const win = { w: w.innerWidth, h: w.innerHeight };
      if (!card || !col || !board) return { win, card: null, target: null };
      const mid = (lo: number, hi: number) => (hi > lo ? (lo + hi) / 2 : null);
      const reach = (el: El, x: number | null, y: number | null): Point | null => {
        if (x === null || y === null) return null;
        const hit = d.elementFromPoint(x, y);
        return hit && el.contains(hit) ? { x: Math.round(x), y: Math.round(y) } : null;
      };
      const c = card.getBoundingClientRect();
      const t = col.getBoundingClientRect();
      const b = board.getBoundingClientRect();
      const inset = board.scrollWidth > board.clientWidth ? Math.min(96, (b.right - b.left) / 4) + 4 : 0;
      const cardX = mid(Math.max(c.left, b.left + inset), Math.min(c.right, b.right - inset, win.w - edge));
      const cardY = mid(Math.max(c.top, edge), Math.min(c.bottom, win.h - edge));
      const targetX = mid(Math.max(t.left, b.left + inset), Math.min(t.right, b.right - inset, win.w - edge));
      const other = (r: string) => d.querySelector(`.kanban-col[data-column-id="${spot.column}"] .kanban-card[data-item-ref="${r}"]`);
      let targetY: number | null = null;
      if ('before' in spot) {
        const o = other(spot.before);
        if (o) targetY = o.getBoundingClientRect().top + 6;
      } else if ('after' in spot) {
        const o = other(spot.after);
        if (o) targetY = o.getBoundingClientRect().bottom - 6;
      } else {
        const cards = Array.from((col as unknown as { querySelectorAll(s: string): El[] }).querySelectorAll('.kanban-card')).filter((e) => e.dataset.itemRef !== ref);
        const last = cards[cards.length - 1];
        if (!last) targetY = t.top + 60;
        else {
          const r = last.getBoundingClientRect();
          targetY = r.bottom + 14 < t.bottom - 4 ? r.bottom + 14 : r.bottom - 6;
        }
      }
      if (targetY !== null && (targetY < edge || targetY > win.h - edge)) targetY = null;
      return { win, card: reach(card, cardX, cardY), target: reach(col, targetX, targetY) };
    },
    { ref, spot, edge: EDGE },
  );
}

/**
 * Glisse la carte `ref` à la souris jusqu'à une position précise d'une colonne **libre** (D1B). Même rigueur que
 * `dragCardToPosition` (points calculés avant l'appui et vérifiés atteignables, rien ne défile pendant le glissement) ; le
 * dépôt est reconnu par `data-column-id`. `onHold` s'exécute pendant le maintien (capture d'écran). Le test garde la charge de
 * vérifier le résultat.
 */
export async function dragCardToFreeSpot(page: Page, ref: string, spot: FreeSpot, onHold?: () => Promise<void>): Promise<void> {
  await page.locator(`.kanban-col[data-column-id="${spot.column}"]`).evaluate((el) => (el as unknown as { scrollIntoView(o: unknown): void }).scrollIntoView({ block: 'start' }));
  await page.locator(`.kanban-card[data-item-ref="${ref}"]`).scrollIntoViewIfNeeded();
  for (let attempt = 1; attempt <= 2; attempt++) {
    await page.evaluate(() => {
      const w = globalThis as unknown as Win & { __posDndFree?: { dragstart: number; drops: string[] } };
      if (w.__posDndFree) {
        w.__posDndFree.dragstart = 0;
        w.__posDndFree.drops = [];
        return;
      }
      const seen = { dragstart: 0, drops: [] as string[] };
      w.__posDndFree = seen;
      w.document.addEventListener('dragstart', () => void seen.dragstart++, true);
      w.document.addEventListener('drop', (e) => void seen.drops.push((e.target as El).closest('.kanban-col')?.dataset.columnId ?? '?'), true);
    });
    const deadline = Date.now() + 10_000;
    let previous = '';
    let last = await freeSpotLayout(page, ref, spot);
    while (!(last.card && last.target && JSON.stringify(last) === previous)) {
      if (Date.now() > deadline) throw new Error(`Glisser-déposer de ${ref} ${freeSpotText(spot)} impossible avant l'appui : ${describe(last)}.`);
      previous = JSON.stringify(last);
      await page.waitForTimeout(100);
      last = await freeSpotLayout(page, ref, spot);
    }
    const from = last.card;
    const to = last.target;
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    try {
      await page.mouse.move(to.x, to.y, { steps: Math.min(30, Math.max(6, Math.ceil(distance / 24))) });
      for (const dy of [1, 0, 1, 0]) {
        await page.mouse.move(to.x, to.y + dy);
        await page.waitForTimeout(60);
      }
      if (onHold) await onHold();
    } finally {
      await page.mouse.up();
    }
    const seen = await page.evaluate(() => ({ ...(globalThis as unknown as { __posDndFree: { dragstart: number; drops: string[] } }).__posDndFree }));
    console.log(`[e2e] glisser ${ref} → ${freeSpotText(spot)} : ${describe(last)}`);
    if (seen.dragstart > 0) {
      if (!seen.drops.includes(spot.column)) {
        throw new Error(`Glisser-déposer de ${ref} ${freeSpotText(spot)} : le glissement a démarré mais le dépôt n'a pas atteint la colonne (dépôts vus : ${seen.drops.join(', ') || 'aucun'}).`);
      }
      if (attempt > 1) {
        if (process.platform !== 'win32') throw new Error(`Glissement de ${ref} ${freeSpotText(spot)} : il n'a démarré qu'au second geste, toléré sous Windows seulement.`);
        test.info().annotations.push({ type: 'dnd-seconde-tentative', description: freeSpotText(spot) });
      }
      return;
    }
  }
  throw new Error(`Glissement de ${ref} ${freeSpotText(spot)} : Chromium n'a pas lancé le glissement HTML5 de la carte, deux fois de suite.`);
}
